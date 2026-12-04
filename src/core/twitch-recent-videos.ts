import type {Env} from '../types/env';

type Credentials=Pick<Env,'TWITCH_CLIENT_ID'|'TWITCH_CLIENT_SECRET'>;
export type RecentTwitchVideo={id:string;title:string;createdAt:string;durationSeconds:number;viewCount:number;url:string;thumbnail:string|null};
export type RecentVideosResult={state:'ready'|'stale';videos:RecentTwitchVideo[];observedAt:string}|{state:'unavailable';videos:[];observedAt:null};
export type RecentVideosReader={readRecentVideos(env:Credentials,broadcasterId:string):Promise<RecentVideosResult>};

const endpoint='https://api.twitch.tv/helix/videos';
const VIDEO_ID=/^\d{1,32}$/;
const BROADCASTER_ID=/^\d{1,32}$/;
const ISO=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|\+00:00)$/;
const CREDENTIAL=/^[A-Za-z0-9_-]{1,512}$/;
const THUMBNAIL_HOSTS=new Set(['static-cdn.jtvnw.net','clips-media-assets2.twitch.tv']);
const MAX_VIDEOS=6,PAGE_SIZE=12,MAX_CACHE=32;
const FRESH_MS=5*60_000,FAIL_MS=60_000,STALE_MS=30*60_000;
export const unavailableRecentVideos=():RecentVideosResult=>({state:'unavailable',videos:[],observedAt:null});

export function parseTwitchVideoDuration(value:unknown):number|null{
 if(typeof value!=='string'||value.length>32)return null;
 const match=/^(?:(\d{1,3})h)?(?:(\d{1,2})m)?(?:(\d{1,2})s)?$/.exec(value);
 if(!match||!match[0]||!match[1]&&!match[2]&&!match[3])return null;
 const hours=Number(match[1]||0),minutes=Number(match[2]||0),seconds=Number(match[3]||0);
 if(minutes>59||seconds>59)return null;
 const total=hours*3600+minutes*60+seconds;
 return total>0&&total<=48*3600?total:null;
}

function safeThumbnail(raw:unknown):string|null{
 if(typeof raw!=='string'||raw.length>600)return null;
 const normalized=raw.replaceAll('%{width}','640').replaceAll('%{height}','360');
 try{
  const url=new URL(normalized);
  return url.protocol==='https:'&&THUMBNAIL_HOSTS.has(url.hostname)&&!url.username&&!url.password&&!url.port&&!url.search&&!url.hash&&
   /^\/[A-Za-z0-9_/.%-]+\.(?:png|jpe?g|webp)$/i.test(url.pathname)?url.href:null;
 }catch{return null}
}

function normalize(raw:unknown,broadcasterId:string,now:number):RecentTwitchVideo|null{
 if(!raw||typeof raw!=='object')return null;
 const item=raw as Record<string,unknown>;
 if(item.user_id!==broadcasterId||item.type!=='archive'||typeof item.id!=='string'||!VIDEO_ID.test(item.id)||
    typeof item.title!=='string'||item.title.length>200||typeof item.created_at!=='string'||!ISO.test(item.created_at)||
    !Number.isSafeInteger(item.view_count)||Number(item.view_count)<0)return null;
 const created=Date.parse(item.created_at),durationSeconds=parseTwitchVideoDuration(item.duration);
 if(!Number.isFinite(created)||created>now+5*60_000||durationSeconds===null)return null;
 const title=item.title.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,'').trim();
 if(!title)return null;
 return {id:item.id,title,createdAt:new Date(created).toISOString(),durationSeconds,viewCount:Number(item.view_count),
  url:'https://www.twitch.tv/videos/'+item.id,thumbnail:safeThumbnail(item.thumbnail_url)};
}

/** Read-only public archive list. Uses app auth; never reads a stored user token. */
export function createRecentVideosReader({fetchImpl=globalThis.fetch,now=Date.now,appToken,permit}:{
 fetchImpl?:typeof fetch;now?:()=>number;appToken:(clientId:string,clientSecret:string)=>Promise<string|null>;permit:()=>boolean;
}):RecentVideosReader{
 const cache=new Map<string,{at:number;videos:RecentTwitchVideo[]}>();
 const retryAt=new Map<string,number>();
 const inFlight=new Set<string>();
 const readCache=(key:string,time:number):RecentVideosResult=>{
  const value=cache.get(key);
  return value&&time>=value.at&&time-value.at<=STALE_MS?
   {state:time-value.at<FRESH_MS?'ready':'stale',videos:value.videos,observedAt:new Date(value.at).toISOString()}:unavailableRecentVideos();
 };
 return {async readRecentVideos(env,broadcasterId){
  const client=env.TWITCH_CLIENT_ID,secret=env.TWITCH_CLIENT_SECRET;
  if(typeof client!=='string'||!CREDENTIAL.test(client)||typeof secret!=='string'||!CREDENTIAL.test(secret)||!BROADCASTER_ID.test(broadcasterId))return unavailableRecentVideos();
  const key=client+':'+broadcasterId,time=now();
  if(inFlight.has(key)||time<(retryAt.get(key)||0))return readCache(key,time);
  const cached=cache.get(key);
  if(cached&&time>=cached.at&&time-cached.at<FRESH_MS)return readCache(key,time);
  if(!cached&&inFlight.size>=4)return unavailableRecentVideos();
  if(!cached&&cache.size>=MAX_CACHE){const oldest=cache.keys().next().value;if(oldest){cache.delete(oldest);retryAt.delete(oldest);}}
  inFlight.add(key);retryAt.set(key,time+FAIL_MS);
  try{
   const token=await appToken(client,secret);
   if(!token)return readCache(key,time);
   if(!permit())return readCache(key,time);
   const query=new URLSearchParams({user_id:broadcasterId,type:'archive',sort:'time',first:String(PAGE_SIZE)});
   const response=await fetchImpl(endpoint+'?'+query,{method:'GET',redirect:'manual',headers:{'Client-Id':client,Authorization:'Bearer '+token},signal:AbortSignal.timeout(4_000)});
   if(!response.ok)return readCache(key,time);
   const body=await response.json() as {data?:unknown};
   if(!body||!Array.isArray(body.data)||body.data.length>PAGE_SIZE)return readCache(key,time);
   const videos=body.data.map(item=>normalize(item,broadcasterId,time)).filter((item):item is RecentTwitchVideo=>item!==null)
    .sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||b.id.localeCompare(a.id)).slice(0,MAX_VIDEOS);
   const observed=now();cache.set(key,{at:observed,videos});retryAt.set(key,observed+FRESH_MS);
   return readCache(key,observed);
  }catch{return readCache(key,time)}finally{inFlight.delete(key)}
 }};
}
