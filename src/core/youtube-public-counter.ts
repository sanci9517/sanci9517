import {YOUTUBE_CHANNEL_ID} from './youtube-public-feed';

// Foundation only: no route, credential refresh or scheduled task is enabled by
// importing this module. The caller must be an authorized admin or bounded cron.
export const YOUTUBE_COUNTER_SCOPE='https://www.googleapis.com/auth/youtube.readonly';
export const YOUTUBE_COUNTER_FRESH_MS=15*60_000;
export const YOUTUBE_COUNTER_MAX_AGE_MS=60*60_000;
const MAX_BYTES=8192, WINDOW=60_000, LOCAL_BUDGET=8, LOCAL_CONCURRENT=2;
const opaque=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const stamp=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
export type YoutubeCounterIdentity={siteId:string;connectionId:string;channelId:string;consentRevision:string};
export type YoutubeCounterGrant=YoutubeCounterIdentity&{status:string;scopesJson:string;expiresAt:string;consentEnabled:boolean};
export type YoutubeCounterSample=YoutubeCounterIdentity&{observedAt:number;subscriberCount:number};
export type YoutubeCounterProjection={state:'fresh'|'stale';observedAt:string;subscriberCount:number;rounded:boolean}|{state:'unavailable';observedAt:null;subscriberCount:null;rounded:null};
export const unavailableYoutubeCounter=():YoutubeCounterProjection=>({state:'unavailable',observedAt:null,subscriberCount:null,rounded:null});
function identity(v:unknown):v is YoutubeCounterIdentity{return object(v)&&opaque(v.siteId)&&opaque(v.connectionId)&&typeof v.channelId==='string'&&YOUTUBE_CHANNEL_ID.test(v.channelId)&&opaque(v.consentRevision);}
function same(a:YoutubeCounterIdentity,b:YoutubeCounterIdentity){return a.siteId===b.siteId&&a.connectionId===b.connectionId&&a.channelId===b.channelId&&a.consentRevision===b.consentRevision;}
export function validYoutubeCounterGrant(v:YoutubeCounterGrant|null,now=Date.now()):v is YoutubeCounterGrant{
 if(!v||!identity(v)||v.status!=='connected'||v.consentEnabled!==true||typeof v.expiresAt!=='string'||!Number.isFinite(Date.parse(v.expiresAt))||Date.parse(v.expiresAt)<=now||typeof v.scopesJson!=='string'||v.scopesJson.length>8192)return false;
 try{const scopes=JSON.parse(v.scopesJson);return Array.isArray(scopes)&&scopes.length<=64&&scopes.every(x=>typeof x==='string'&&x.length<=256)&&new Set(scopes).size===scopes.length&&scopes.includes(YOUTUBE_COUNTER_SCOPE)}catch{return false;}
}
// Official subscriberCount is a decimal string rounded down to three significant
// digits by YouTube. A hidden count is never returned even if OAuth reveals it.
function parseCount(v:unknown):number|null{
 if(typeof v!=='string'||!/^(?:0|[1-9]\d{0,14})$/.test(v))return null;
 const n=Number(v);if(!stamp(n))return null;
 // Require the documented rounding policy rather than deriving or exposing fine-grained
 // private details if the upstream representation unexpectedly changes.
 const unit=10**Math.max(0,v.length-3);return n%unit===0?n:null;
}
export function parseYoutubePublicSubscriberCount(body:unknown,channelId:string):number|null{
 if(!YOUTUBE_CHANNEL_ID.test(channelId)||!object(body)||Object.hasOwn(body,'error')||Object.hasOwn(body,'nextPageToken')||!Array.isArray(body.items)||body.items.length!==1)return null;
 const item=body.items[0];if(!object(item)||item.id!==channelId||!object(item.statistics)||item.statistics.hiddenSubscriberCount!==false)return null;
 return parseCount(item.statistics.subscriberCount);
}
export function projectYoutubeCounter(sample:YoutubeCounterSample|null,grant:YoutubeCounterGrant|null,now=Date.now()):YoutubeCounterProjection{
 if(!sample||!identity(sample)||!validYoutubeCounterGrant(grant,now)||!same(sample,grant)||!stamp(sample.observedAt)||!stamp(sample.subscriberCount)||sample.subscriberCount>999_999_999_999_999||parseCount(String(sample.subscriberCount))!==sample.subscriberCount||now<sample.observedAt||now-sample.observedAt>=YOUTUBE_COUNTER_MAX_AGE_MS)return unavailableYoutubeCounter();
 return {state:now-sample.observedAt<YOUTUBE_COUNTER_FRESH_MS?'fresh':'stale',observedAt:new Date(sample.observedAt).toISOString(),subscriberCount:sample.subscriberCount,rounded:sample.subscriberCount>=1000};
}
async function boundedJSON(response:Response):Promise<unknown>{
 if(!response.ok||!response.body||Number(response.headers.get('content-length')||0)>MAX_BYTES)return null;
 const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:false});let text='',bytes=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>MAX_BYTES){await reader.cancel();return null}text+=decoder.decode(value,{stream:true})}return JSON.parse(text+decoder.decode())}finally{reader.releaseLock()}
}
/** Caller must provide a durable, atomic global+tenant quota reservation and an
 * exact authorized grant/consent read. The access token getter cannot be passed
 * through an anonymous route, refresh or widen scopes. No token is persisted. */
export type YoutubeCounterReadContext={
 reserve:(identity:YoutubeCounterIdentity,now:number)=>Promise<boolean>;
 current:(identity:YoutubeCounterIdentity)=>Promise<YoutubeCounterGrant|null>;
 token:(identity:YoutubeCounterIdentity)=>Promise<string|null>;
};
export function createYoutubeCounterSampler(fetchImpl:typeof fetch=fetch,clock=Date.now){
 let started:number[]=[];let inFlight=0;const keys=new Set<string>();
 return async (expected:YoutubeCounterIdentity,ctx:YoutubeCounterReadContext):Promise<YoutubeCounterSample|null>=>{
  const start=clock();if(!identity(expected)||!stamp(start))return null;
  started=started.filter(time=>start>=time&&start-time<WINDOW);
  const key=JSON.stringify([expected.siteId,expected.connectionId,expected.channelId,expected.consentRevision]);
  if(inFlight>=LOCAL_CONCURRENT||started.length>=LOCAL_BUDGET||keys.has(key))return null;
  started.push(start);inFlight++;keys.add(key);
  try{
   const eligible=async()=>{const row=await ctx.current(expected);return validYoutubeCounterGrant(row,clock())&&same(expected,row)};
   if(!await eligible()||!await ctx.reserve(expected,start)||!await eligible())return null;
   const token=await ctx.token(expected);if(typeof token!=='string'||!/^[-A-Za-z0-9._~+\/=]{1,4096}$/.test(token)||!await eligible())return null;
   const url=new URL('https://youtube.googleapis.com/youtube/v3/channels');url.searchParams.set('part','statistics');url.searchParams.set('mine','true');url.searchParams.set('maxResults','2');url.searchParams.set('fields','nextPageToken,items(id,statistics(subscriberCount,hiddenSubscriberCount))');
   const response=await fetchImpl(url,{method:'GET',redirect:'error',headers:{Authorization:`Bearer ${token}`,Accept:'application/json','Cache-Control':'no-store'},signal:AbortSignal.timeout(6000)});
   const count=parseYoutubePublicSubscriberCount(await boundedJSON(response),expected.channelId),observedAt=clock();
   if(count===null||!stamp(observedAt)||observedAt<start||!await eligible())return null;
   return {siteId:expected.siteId,connectionId:expected.connectionId,channelId:expected.channelId,consentRevision:expected.consentRevision,observedAt,subscriberCount:count};
  }catch{return null}finally{keys.delete(key);inFlight--;}
 };
}
