import {decodeXML} from 'entities/decode';

export const YOUTUBE_CHANNEL_ID=/^UC[A-Za-z0-9_-]{22}$/;
const VIDEO=/^[A-Za-z0-9_-]{11}$/;
const MAX_BYTES=256*1024, MAX_ITEMS=15, FRESH_MS=5*60_000, CACHE_MAX=64;
export type YoutubePublicItem={id:string;title:string;publishedAt:string;kind:'video'|'short';views:number|null};
export type YoutubePublicFeed={state:'ready';channelId:string;observedAt:string;items:YoutubePublicItem[]}|{state:'unavailable';channelId:string;observedAt:null;items:[]};
const unavailable=(channelId:string):YoutubePublicFeed=>({state:'unavailable',channelId,observedAt:null,items:[]});
function tag(xml:string,name:string){const m=new RegExp(`<${name}>([^<]*)</${name}>`,'g');const matches=[...xml.matchAll(m)];return matches.length===1?decodeXML(matches[0][1]):null}

/** Only consume the official anonymous Atom upload feed. No OAuth secrets,
 * descriptions, arbitrary provider URLs, private metadata or guessed Shorts. */
export function parseYoutubePublicAtom(xml:string,channelId:string,now=Date.now()):YoutubePublicFeed|null{
 if(!YOUTUBE_CHANNEL_ID.test(channelId)||typeof xml!=='string'||new TextEncoder().encode(xml).length>MAX_BYTES||!Number.isFinite(now)||/<!DOCTYPE|<!ENTITY/i.test(xml)||!/<feed\s[^>]*xmlns="http:\/\/www\.w3\.org\/2005\/Atom"[^>]*>/.test(xml)||!/<\/feed>\s*$/.test(xml))return null;
 const head=xml.split(/<entry>/u)[0];
 const headerId=tag(head,'yt:channelId');
 if(headerId!==channelId&&headerId!==channelId.slice(2))return null;
 const entries=[...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/gu)];
 if(entries.length>MAX_ITEMS||entries.length!==(xml.match(/<entry(?:\s|>)/g)||[]).length)return null;
 const items:YoutubePublicItem[]=[],seen=new Set<string>();
 for(const [,entry] of entries){
  const id=tag(entry,'yt:videoId'),owner=tag(entry,'yt:channelId'),title=tag(entry,'title'),published=tag(entry,'published');
  if(!id||!VIDEO.test(id)||owner!==channelId||!title||!title.trim()||[...title].length>200||/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(title)||!published||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|\+00:00)$/.test(published)||seen.has(id))return null;
  const time=Date.parse(published);if(!Number.isFinite(time)||time>now+60_000)return null;
  // The actual public alternate link distinguishes Shorts from other uploads.
  const link=[...entry.matchAll(/<link\s+rel="alternate"\s+href="([^"<>]+)"\s*\/>/g)];
  if(link.length!==1)return null;
  const href=decodeXML(link[0][1]);const kind=href===`https://www.youtube.com/shorts/${id}`?'short':href===`https://www.youtube.com/watch?v=${id}`?'video':null;
  if(!kind)return null;
  const stats=[...entry.matchAll(/<media:statistics\s+views="(\d{1,15})"\s*\/>/g)];const count=stats.length===1?Number(stats[0][1]):null;
  seen.add(id);items.push({id,title:title.trim(),publishedAt:new Date(time).toISOString(),kind,views:Number.isSafeInteger(count)&&Number(count)>=0?count:null});
 }
 items.sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt)||a.id.localeCompare(b.id));
 return {state:'ready',channelId,observedAt:new Date(now).toISOString(),items};
}
async function boundedText(response:Response){
 if(!response.ok||!response.body||Number(response.headers.get('content-length')||0)>MAX_BYTES)return null;
 const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:false});let text='',bytes=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>MAX_BYTES){await reader.cancel();return null}text+=decoder.decode(value,{stream:true})}return text+decoder.decode()}finally{reader.releaseLock()}
}
/** Per-site + connection epoch; never serve stale data on provider failure.
 * Cache misses share one in-flight request per isolate, max 64 keys, no poll. */
export function createYoutubePublicFeedReader(fetchImpl:typeof fetch=fetch,clock=Date.now){
 const cache=new Map<string,{expires:number,promise:Promise<YoutubePublicFeed>}>();
 return async(siteId:string,connectionId:string,channelId:string):Promise<YoutubePublicFeed>=>{
  if(!siteId||!connectionId||!YOUTUBE_CHANNEL_ID.test(channelId))return unavailable(channelId);
  const key=JSON.stringify([siteId,connectionId,channelId]),now=clock(),current=cache.get(key);
  if(current&&current.expires>now)return current.promise;
  if(cache.size>=CACHE_MAX&&!cache.has(key)){for(const [k,v] of cache)if(v.expires<=now)cache.delete(k);if(cache.size>=CACHE_MAX)return unavailable(channelId)}
  const promise=(async()=>{try{
   const url=new URL('https://www.youtube.com/feeds/videos.xml');url.searchParams.set('channel_id',channelId);
   const response=await fetchImpl(url,{method:'GET',redirect:'error',headers:{Accept:'application/atom+xml'},signal:AbortSignal.timeout(8000)});
   const xml=await boundedText(response);return xml===null?unavailable(channelId):parseYoutubePublicAtom(xml,channelId,clock())??unavailable(channelId);
  }catch{return unavailable(channelId)}})();
  cache.set(key,{expires:now+FRESH_MS,promise});return promise;
 };
}
export const readYoutubePublicFeed=createYoutubePublicFeedReader();
