import { parseTwitchVideoDurationSeconds } from "./twitch-clips.ts";
/** Admin-only reader backed by Get Videos and Get Clips. Filters cannot replace
 * the site-owned broadcaster ID; exact ID lookup proves returned ownership.
 * https://dev.twitch.tv/docs/api/reference/videos
 * https://dev.twitch.tv/docs/api/reference/clips
 */
const USER = /^\d{1,32}$/u, CLIP = /^[A-Za-z0-9_-]{1,120}$/u;
const CONTROL = /[\u0000-\u001f\u007f]/u;
const TYPES=["all","archive","highlight","upload"] as const;
const PERIODS=["all","day","week","month"] as const;
const SORTS=["time","views","trending"] as const;
type VideoType=typeof TYPES[number];
type Query={kind:"videos"|"clips";id?:string;cursor?:string;type?:VideoType;period?:typeof PERIODS[number];sort?:typeof SORTS[number];featured?:boolean;start?:string;end?:string};
type Context={clientId:string;accessToken:string;broadcasterId:string;beforeProviderRead?:()=>Promise<void>};
const invalid=()=>new Error("TWITCH_CONTENT_LIBRARY_INVALID_REQUEST"),malformed=()=>new Error("TWITCH_CONTENT_LIBRARY_INVALID_RESPONSE");
const PAGE=20,MAX_BODY=524288;
function record(v:unknown):Record<string,unknown>{if(!v||typeof v!=="object"||Array.isArray(v))throw malformed();return v as Record<string,unknown>;}
function day(v:unknown):string|null{if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/u.test(v))return null;const d=new Date(v+"T00:00:00Z");return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===v?v:null;}
function str(v:unknown,max:number):v is string{return typeof v==="string"&&v.length>0&&v.length<=max&&!CONTROL.test(v);}
function stamp(v:unknown):string{if(!str(v,64)||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|\+00:00)$/u.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,19)!==v.slice(0,19))throw malformed();return new Date(v).toISOString();}
function integer(v:unknown):number{if(typeof v!=="number"||!Number.isSafeInteger(v)||v<0)throw malformed();return v;}
function safeImage(v:unknown):string|null{
 if(typeof v!=="string"||v.length>2048)return null;
 try{const u=new URL(v.replaceAll("%{width}","320").replaceAll("%{height}","180"));
 if(u.protocol!=="https:"||!["static-cdn.jtvnw.net","clips-media-assets.twitch.tv","clips-media-assets2.twitch.tv"].includes(u.hostname)||u.username||u.password||u.port||u.search||u.hash)return null;
 return u.href;}catch{return null;}
}
export function normalizeTwitchContentLibraryQuery(input:Record<string,unknown>,now=Date.now()):Query|null{
 if(Object.keys(input).some(k=>!["kind","query","cursor","type","period","sort","featured","start","end"].includes(k)))return null;
 const {kind,query,cursor,type,period,sort,featured,start,end}=input;
 if(kind!=="videos"&&kind!=="clips")return null;
 if(query!==undefined){
   if(typeof query!=="string"||!(kind==="videos"?USER:CLIP).test(query)||[cursor,type,period,sort,featured,start,end].some(v=>v!==undefined))return null;
   return {kind,id:query};
 }
 if(cursor!==undefined&&!str(cursor,4096))return null;
 const selected:Query={kind,...(cursor!==undefined?{cursor:cursor as string}:{})};
 if(kind==="videos"){
   if([featured,start,end].some(v=>v!==undefined)||type!==undefined&&!TYPES.includes(type as VideoType)||period!==undefined&&!PERIODS.includes(period as typeof PERIODS[number])||sort!==undefined&&!SORTS.includes(sort as typeof SORTS[number]))return null;
   return {...selected,type:(type??"all") as VideoType,period:(period??"all") as typeof PERIODS[number],sort:(sort??"time") as typeof SORTS[number]};
 }
 if([type,period,sort].some(v=>v!==undefined)||featured!==undefined&&featured!=="true"&&featured!=="false"||(start===undefined)!==(end===undefined))return null;
 if(featured!==undefined)selected.featured=featured==="true";
 if(start!==undefined){
   const from=day(start),to=day(end),today=new Date(now).toISOString().slice(0,10);
   if(!from||!to||from>to||to>today||from<"2011-06-01"||(Date.parse(to)-Date.parse(from))/86400000>366)return null;
   selected.start=from;selected.end=to;
 }
 return selected;
}
async function boundedBody(response:Response,maxBody=MAX_BODY):Promise<Record<string,unknown>>{
 if(!response.body)throw malformed();
 const length=response.headers.get("content-length");if(length&&(!/^\d+$/u.test(length)||Number(length)>maxBody))throw malformed();
 const r=response.body.getReader(),d=new TextDecoder("utf-8",{fatal:true,ignoreBOM:false});let size=0,s="";
 try{for(;;){const x=await r.read();if(x.done)break;size+=x.value.byteLength;if(size>maxBody)throw malformed();s+=d.decode(x.value,{stream:true});}return record(JSON.parse(s+d.decode()));}
 catch{try{await r.cancel();}catch{}throw malformed();}finally{r.releaseLock();}
}
export async function readTwitchContentLibrary(input:Context&Query,fetchImpl=globalThis.fetch){
 const q=normalizeTwitchContentLibraryQuery({kind:input.kind,query:input.id,cursor:input.cursor,type:input.type,period:input.period,sort:input.sort,featured:input.featured===undefined?undefined:String(input.featured),start:input.start,end:input.end});
 if(!q||!USER.test(input.broadcasterId)||!str(input.clientId,512)||typeof input.accessToken!=="string"||!/^[A-Za-z0-9_.-]{1,2048}$/u.test(input.accessToken))throw invalid();
 const videos=q.kind==="videos",url=new URL("https://api.twitch.tv/helix/"+q.kind);
 if(q.id)url.searchParams.set("id",q.id);
 else{
   url.searchParams.set(videos?"user_id":"broadcaster_id",input.broadcasterId);url.searchParams.set("first",String(PAGE));
   if(q.cursor)url.searchParams.set("after",q.cursor);
   if(videos){url.searchParams.set("type",q.type!);url.searchParams.set("period",q.period!);url.searchParams.set("sort",q.sort!);}
   else{
     if(q.featured!==undefined)url.searchParams.set("is_featured",String(q.featured));
     if(q.start&&q.end){url.searchParams.set("started_at",q.start+"T00:00:00Z");const next=new Date(Date.parse(q.end)+86400000).toISOString();url.searchParams.set("ended_at",next);}
   }
 }
 await input.beforeProviderRead?.();
 let response:Response;try{response=await fetchImpl(url,{method:"GET",headers:{"Client-Id":input.clientId,Authorization:"Bearer "+input.accessToken},redirect:"manual",signal:AbortSignal.timeout(6000)});}catch(e){throw Error(e instanceof Error&&["TimeoutError","AbortError"].includes(e.name)?"TWITCH_CONTENT_LIBRARY_TIMEOUT":"TWITCH_CONTENT_LIBRARY_UNAVAILABLE");}
 if(response.status!==200){const code=({400:"PROVIDER_REJECTED",401:"AUTHORIZATION_FAILED",403:"FORBIDDEN",404:"NOT_FOUND",429:"RATE_LIMITED"} as Record<number,string>)[response.status]||"UNAVAILABLE";throw Error("TWITCH_CONTENT_LIBRARY_"+code);}
 const body=await boundedBody(response);if(!Array.isArray(body.data)||body.data.length>(q.id?1:PAGE))throw malformed();
 const seen=new Set<string>(),items=body.data.map(raw=>{
   const row=record(raw),id=row.id;
   if(typeof id!=="string"||!(videos?USER:CLIP).test(id)||seen.has(id)||q.id&&q.id!==id||row[videos?"user_id":"broadcaster_id"]!==input.broadcasterId)throw malformed();
   seen.add(id);
   if(!str(row.title,300))throw malformed();
   const base={id,title:row.title,createdAt:stamp(row.created_at),viewCount:integer(row.view_count),thumbnailUrl:safeImage(row.thumbnail_url),url:videos?"https://www.twitch.tv/videos/"+id:"https://clips.twitch.tv/"+id};
   if(videos){
     if(typeof row.type!=="string"||!["archive","highlight","upload","past_premiere","premiere_upload"].includes(row.type)||q.type&&q.type!=="all"&&row.type!==q.type)throw malformed();
     const durationSeconds=parseTwitchVideoDurationSeconds(row.duration);if(durationSeconds===null)throw malformed();
     return {...base,type:String(row.type),durationSeconds};
   }
   if(typeof row.duration!=="number"||!Number.isFinite(row.duration)||row.duration<=0||row.duration>90||typeof row.is_featured!=="boolean"||q.featured!==undefined&&row.is_featured!==q.featured||row.video_id!==""&&!(typeof row.video_id==="string"&&USER.test(row.video_id)))throw malformed();
   const vodOffset=row.vod_offset===null?null:integer(row.vod_offset);
   return {...base,durationSeconds:row.duration,featured:row.is_featured,vodId:row.video_id||null,vodOffset};
 });
 const p=body.pagination===undefined?{}:record(body.pagination),nextCursor=p.cursor===undefined||p.cursor===""?null:p.cursor;
 if(nextCursor!==null&&(!str(nextCursor,4096)||nextCursor===q.cursor||q.id))throw malformed();
 return {items,nextCursor};
}

/** Strict single owned VOD projection for an explicitly reviewed deletion.
 * No title/thumbnail/URL is used as an actor, and no editor-owned VODs or
 * multi-video action is supported by this creator workflow. */
export type TwitchVideoDeletionTarget=Readonly<{id:string;title:string;createdAt:string;type:"archive"|"highlight"|"upload";durationSeconds:number}>;
export function normalizeTwitchVideoDeletionTarget(value:unknown):TwitchVideoDeletionTarget|null{
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const r=value as Record<string,unknown>,keys=["id","title","createdAt","type","durationSeconds"];
 if(Object.keys(r).length!==keys.length||keys.some(k=>!Object.hasOwn(r,k))||typeof r.id!=="string"||!(/^[1-9][0-9]{0,31}$/u.test(r.id))||!str(r.title,300)||/[\u0080-\u009f\u202a-\u202e\u2066-\u2069]/u.test(r.title)||typeof r.createdAt!=="string"||!(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u.test(r.createdAt))||!Number.isFinite(Date.parse(r.createdAt))||new Date(r.createdAt).toISOString()!==r.createdAt||
  typeof r.type!=="string"||!["archive","highlight","upload"].includes(r.type)||typeof r.durationSeconds!=="number"||!Number.isSafeInteger(r.durationSeconds)||r.durationSeconds<0||r.durationSeconds>31_536_000)return null;
 return Object.freeze({id:r.id,title:r.title,createdAt:r.createdAt,type:r.type as TwitchVideoDeletionTarget["type"],durationSeconds:r.durationSeconds});
}
export async function readTwitchVideoDeletionTarget(input:Context&{id:string}):Promise<TwitchVideoDeletionTarget|null>{
 if(!/^[1-9][0-9]{0,31}$/u.test(input.id))throw invalid();
 const page=await readTwitchContentLibrary({...input,kind:"videos",id:input.id});
 if(page.nextCursor!==null||page.items.length>1)throw malformed();
 if(!page.items.length)return null;
 const item=page.items[0];
 if(!("type" in item))throw malformed();
 const target=normalizeTwitchVideoDeletionTarget({id:item.id,title:item.title,createdAt:item.createdAt,type:item.type,durationSeconds:item.durationSeconds});
 if(!target||target.id!==input.id)throw malformed();
 return target;
}

/** Public published-content discovery, intentionally independent of the private
 * own-channel library and all write/download endpoints. The connected user
 * token authorizes reads only; public target filters are never actor IDs.
 * https://dev.twitch.tv/docs/api/reference/videos#get-videos
 * https://dev.twitch.tv/docs/api/reference/clips#get-clips */
export const TWITCH_PUBLIC_MEDIA_KEYS = ["resource","targetKind","target","ids","languages","type","period","sort","featured","start","end","first","after","before"] as const;
type PublicMediaQuery = { resource:"videos"|"clips"; targetKind:"channel"|"game"|"ids"; target?:string; ids?:string[]; languages?:string[]; first?:number; after?:string; before?:string; library?:Query };
function csvIds(value:unknown,pattern:RegExp,max:number,maxLength:number):string[]|null {
  if(typeof value!=="string"||!value||value.length>maxLength)return null;
  const items=value.split(",");
  return items.length<=max&&new Set(items).size===items.length&&items.every(item=>pattern.test(item))?items:null;
}
export function normalizeTwitchPublicMediaQuery(input:Record<string,unknown>,now=Date.now()):PublicMediaQuery|null {
  if(Object.keys(input).some(key=>!(TWITCH_PUBLIC_MEDIA_KEYS as readonly string[]).includes(key)))return null;
  const {resource,targetKind,target,ids,languages,type,period,sort,featured,start,end,first,after,before}=input;
  if((resource!=="videos"&&resource!=="clips")||(targetKind!=="channel"&&targetKind!=="game"&&targetKind!=="ids"))return null;
  if(targetKind==="ids"){
    if([target,languages,type,period,sort,featured,start,end,first,after,before].some(v=>v!==undefined))return null;
    const parsed=csvIds(ids,resource==="videos"?USER:CLIP,100,12099);
    return parsed?{resource,targetKind,ids:parsed}:null;
  }
  if(ids!==undefined||typeof target!=="string"||!USER.test(target)||first!==undefined&&(typeof first!=="string"||!/^(?:[1-9]|[1-9]\d|100)$/u.test(first))||
      after!==undefined&&!str(after,4096)||before!==undefined&&!str(before,4096)||after!==undefined&&before!==undefined||resource==="clips"&&(before!==undefined||languages!==undefined))return null;
  const languageList=languages===undefined?undefined:csvIds(languages,/^(?:[a-z]{2}|other)$/u,30,179);
  if(languageList===null)return null;
  const library=normalizeTwitchContentLibraryQuery({kind:resource,type,period,sort,featured,start,end},now);
  if(!library)return null;
  return {resource,targetKind,target,first:first===undefined?PAGE:Number(first),...(typeof after==="string"?{after}:{}),...(typeof before==="string"?{before}:{}),...(languageList?{languages:languageList}:{}),library};
}
function publicText(value:unknown,max:number):string {
  // Titles and display names are text only, not HTML. Allow line breaks as
  // display whitespace, but reject other control characters.
  if(typeof value!=="string"||value.length>max)throw malformed();
  const result=value.replace(/[\r\n\t ]+/gu," ").trim();
  if(!result||CONTROL.test(result))throw malformed();
  return result;
}
export async function readTwitchPublicMedia(input:Context&{filters:Record<string,unknown>},fetchImpl=globalThis.fetch){
  const q=normalizeTwitchPublicMediaQuery(input.filters);
  if(!q||!USER.test(input.broadcasterId)||!str(input.clientId,512)||typeof input.accessToken!=="string"||!/^[A-Za-z0-9_.-]{1,2048}$/u.test(input.accessToken))throw invalid();
  const videos=q.resource==="videos",url=new URL("https://api.twitch.tv/helix/"+q.resource);
  const exact=q.targetKind==="ids";
  if(exact)for(const id of q.ids!)url.searchParams.append("id",id);
  else{
    url.searchParams.set(q.targetKind==="game"?"game_id":videos?"user_id":"broadcaster_id",q.target!);
    url.searchParams.set("first",String(q.first));
    if(q.after)url.searchParams.set("after",q.after);if(q.before)url.searchParams.set("before",q.before);
    const filters=q.library!;
    if(videos){
      if(q.languages)url.searchParams.set("language",q.languages.join(","));
      url.searchParams.set("type",filters.type!);url.searchParams.set("period",filters.period!);url.searchParams.set("sort",filters.sort!);
    }else{
      if(filters.featured!==undefined)url.searchParams.set("is_featured",String(filters.featured));
      if(filters.start&&filters.end){url.searchParams.set("started_at",filters.start+"T00:00:00Z");url.searchParams.set("ended_at",new Date(Date.parse(filters.end)+86400000).toISOString());}
    }
  }
  await input.beforeProviderRead?.();
  let response:Response;
  try{response=await fetchImpl(url,{method:"GET",headers:{"Client-Id":input.clientId,Authorization:"Bearer "+input.accessToken},redirect:"manual",signal:AbortSignal.timeout(6000)});}
  catch(cause){throw Error(cause instanceof Error&&["TimeoutError","AbortError"].includes(cause.name)?"TWITCH_CONTENT_LIBRARY_TIMEOUT":"TWITCH_CONTENT_LIBRARY_UNAVAILABLE");}
  if(response.status!==200){const code=({400:"PROVIDER_REJECTED",401:"AUTHORIZATION_FAILED",403:"FORBIDDEN",404:"NOT_FOUND",429:"RATE_LIMITED"} as Record<number,string>)[response.status]||"UNAVAILABLE";throw Error("TWITCH_CONTENT_LIBRARY_"+code);}
  const body=await boundedBody(response,1_048_576);
  if(!Array.isArray(body.data)||body.data.length>(exact?q.ids!.length:q.first!))throw malformed();
  const seen=new Set<string>();
  const items=body.data.map(raw=>{
    const row=record(raw),id=row.id,owner=row[videos?"user_id":"broadcaster_id"];
    if(typeof id!=="string"||!(videos?USER:CLIP).test(id)||seen.has(id)||exact&&!q.ids!.includes(id)||typeof owner!=="string"||!USER.test(owner)||q.targetKind==="channel"&&q.target!==owner)throw malformed();
    seen.add(id);
    const language=row.language;
    if(typeof language!=="string"||!/^(?:[a-z]{2}|other)$/u.test(language)||q.languages&&!q.languages.includes(language))throw malformed();
    const base={id,broadcasterId:owner,broadcasterName:publicText(row[videos?"user_name":"broadcaster_name"],128),language,title:publicText(row.title,300),createdAt:stamp(row.created_at),viewCount:integer(row.view_count),thumbnailUrl:safeImage(row.thumbnail_url),url:videos?"https://www.twitch.tv/videos/"+id:"https://clips.twitch.tv/"+id};
    if(videos){
      // Get Videos exposes only published videos; explicitly reject anything
      // contrary to that contract and do not project muted segments/private metadata.
      const type=row.type;
      if(row.viewable!=="public"||typeof type!=="string"||!["archive","highlight","upload",...(exact?["past_premiere","premiere_upload"]:[])].includes(type)||q.library?.type&&q.library.type!=="all"&&q.library.type!==type)throw malformed();
      const durationSeconds=parseTwitchVideoDurationSeconds(row.duration);if(durationSeconds===null)throw malformed();
      if(typeof row.user_login!=="string"||!/^[A-Za-z0-9_]{1,25}$/u.test(row.user_login))throw malformed();
      // The Get Videos response does not return game_id. Only the provider-side
      // game filter identifies category relevance; never invent a row game ID.
      return {...base,broadcasterLogin:row.user_login,type,durationSeconds};
    }
    const gameId=row.game_id===""?null:row.game_id;
    if(gameId!==null&&(typeof gameId!=="string"||!USER.test(gameId))||q.targetKind==="game"&&q.target!==gameId||typeof row.duration!=="number"||!Number.isFinite(row.duration)||row.duration<=0||row.duration>90||typeof row.is_featured!=="boolean"||q.library?.featured!==undefined&&row.is_featured!==q.library.featured)throw malformed();
    if(row.video_id!==""&&!(typeof row.video_id==="string"&&USER.test(row.video_id)))throw malformed();
    const vodOffset=row.vod_offset===null?null:integer(row.vod_offset);
    return {...base,gameId,durationSeconds:row.duration,featured:row.is_featured,vodId:row.video_id||null,vodOffset};
  });
  const page=body.pagination===undefined?{}:record(body.pagination),nextCursor=page.cursor===undefined||page.cursor===""?null:page.cursor;
  if(nextCursor!==null&&(!str(nextCursor,4096)||exact||nextCursor===q.after||nextCursor===q.before))throw malformed();
  return {resource:q.resource,targetKind:q.targetKind,target:q.target??null,items:exact?q.ids!.flatMap(id=>items.filter(item=>item.id===id)):items,nextCursor};
}
