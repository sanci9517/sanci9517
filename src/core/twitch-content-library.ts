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
type Context={clientId:string;accessToken:string;broadcasterId:string};
const invalid=()=>new Error("TWITCH_CONTENT_LIBRARY_INVALID_REQUEST"),malformed=()=>new Error("TWITCH_CONTENT_LIBRARY_INVALID_RESPONSE");
const PAGE=20,MAX_BODY=524288;
function record(v:unknown):Record<string,unknown>{if(!v||typeof v!=="object"||Array.isArray(v))throw malformed();return v as Record<string,unknown>;}
function day(v:unknown):string|null{if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/u.test(v))return null;const d=new Date(v+"T00:00:00Z");return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===v?v:null;}
function str(v:unknown,max:number):v is string{return typeof v==="string"&&v.length>0&&v.length<=max&&!CONTROL.test(v);}
function stamp(v:unknown):string{if(!str(v,64)||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|\+00:00)$/u.test(v)||!Number.isFinite(Date.parse(v)))throw malformed();return new Date(v).toISOString();}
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
async function boundedBody(response:Response):Promise<Record<string,unknown>>{
 if(!response.body)throw malformed();
 const length=response.headers.get("content-length");if(length&&(!/^\d+$/u.test(length)||Number(length)>MAX_BODY))throw malformed();
 const r=response.body.getReader(),d=new TextDecoder("utf-8",{fatal:true,ignoreBOM:false});let size=0,s="";
 try{for(;;){const x=await r.read();if(x.done)break;size+=x.value.byteLength;if(size>MAX_BODY)throw malformed();s+=d.decode(x.value,{stream:true});}return record(JSON.parse(s+d.decode()));}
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
     if(!["archive","highlight","upload","past_premiere","premiere_upload"].includes(String(row.type))||q.type&&q.type!=="all"&&row.type!==q.type)throw malformed();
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
