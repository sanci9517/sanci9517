import type {Env} from '../types/env';

type Credentials=Pick<Env,'TWITCH_CLIENT_ID'|'TWITCH_CLIENT_SECRET'>;
export type RecentTwitchClip={id:string;title:string;createdAt:string;duration:number;url:string;thumbnail:string|null};
export type RecentClipsResult={state:'ready'|'stale';clips:RecentTwitchClip[];observedAt:string;windowDays:180}|{state:'unavailable';clips:[];observedAt:null;windowDays:180};
export type RecentClipsReader={readRecentClips(env:Credentials,broadcasterId:string):Promise<RecentClipsResult>};
const WINDOW_DAYS=180;
const DAY=86_400_000;
const MINUTE=60_000;
const HAPPY_TTL=5*MINUTE;
const FAIL_TTL=MINUTE;
const STALE_LIMIT=30*MINUTE;
const PAGE_SIZE=100;
const HELIX='https://api.twitch.tv/helix/clips';
const curatedIds=new Set(['PuzzledHappyBeanCeilingCat-HB0y02o5Tcs2fMWa','TenaciousCooperativeLatteOptimizePrime-PjGofm09MWKCo9t7']);
const CDN=new Set(['clips-media-assets2.twitch.tv','static-cdn.jtvnw.net']);
const clipId=/^[A-Za-z0-9_-]{1,120}$/;
const iso=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|\+00:00)$/;
const credential=(a:unknown):a is string=>typeof a==='string'&&/^[A-Za-z0-9_-]{1,512}$/.test(a);
export const unavailableRecentClips=():RecentClipsResult=>({state:'unavailable',clips:[],observedAt:null,windowDays:WINDOW_DAYS});
function thumbnailValue(raw:unknown){
 if(typeof raw!=='string'||raw.length>500)return null;
 try{
  const u=new URL(raw);
  return u.protocol==='https:'&&CDN.has(u.hostname)&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&
   /^\/[A-Za-z0-9_/.%-]+\.(?:png|jpe?g|webp)$/i.test(u.pathname)?u.href:null;
 }catch{return null}
}
function normalize(raw:unknown,broadcasterId:string,from:number,to:number):RecentTwitchClip|null{
 if(!raw||typeof raw!=='object')return null;
 const x=raw as Record<string,unknown>;
 if(x.broadcaster_id!==broadcasterId||typeof x.id!=='string'||!clipId.test(x.id)||curatedIds.has(x.id)||
    typeof x.created_at!=='string'||!iso.test(x.created_at)||typeof x.duration!=='number'||
    !Number.isFinite(x.duration)||x.duration<=0||x.duration>180||
    typeof x.title!=='string'||x.title.length>200)return null;
 const timestamp=Date.parse(x.created_at);
 if(!Number.isFinite(timestamp)||timestamp<from||timestamp>to)return null;
 const title=x.title.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,'').trim();
 if(!title)return null;
 return {id:x.id,title,createdAt:new Date(timestamp).toISOString(),duration:Math.round(x.duration*10)/10,
  url:'https://www.twitch.tv/sanci9517/clip/'+x.id,thumbnail:thumbnailValue(x.thumbnail_url)};
}

/** Read-only app credentials. No grant changes, user tokens or downloads. */
export function createRecentClipsReader({fetchImpl=globalThis.fetch,now=Date.now,appToken,permit}:{
 fetchImpl?:typeof fetch;now?:()=>number;
 appToken:(clientId:string,clientSecret:string)=>Promise<string|null>;
 permit:()=>boolean;
}):RecentClipsReader{
 let snapshot:{at:number;clips:RecentTwitchClip[]}|null=null;
 let key='',pending=false,retryAt=0;
 const readSnapshot=(at:number):RecentClipsResult=>snapshot&&at>=snapshot.at&&at-snapshot.at<=STALE_LIMIT?
  {state:at-snapshot.at<HAPPY_TTL?'ready':'stale',clips:snapshot.clips,observedAt:new Date(snapshot.at).toISOString(),windowDays:WINDOW_DAYS}:unavailableRecentClips();
 return {async readRecentClips(env,broadcasterId){
  const client=env.TWITCH_CLIENT_ID,secret=env.TWITCH_CLIENT_SECRET;
  if(!credential(client)||!credential(secret)||!/^\d{1,32}$/.test(broadcasterId))return unavailableRecentClips();
  const next=client+':'+broadcasterId,time=now();
  if(pending)return key===next?readSnapshot(time):unavailableRecentClips();
  if(key!==next){key=next;snapshot=null;retryAt=0}
  if(time<retryAt&&time>=retryAt-STALE_LIMIT)return readSnapshot(time);
  pending=true;retryAt=time+FAIL_TTL;
  try{
   const token=await appToken(client,secret);
   if(!token)return readSnapshot(time);
   // Helix sorts by views, not by date. A partial response must not be
   // advertised as the newest. Walk at most two complete provider pages.
   const minute=Math.floor(time/MINUTE)*MINUTE;
   const from=minute-WINDOW_DAYS*DAY,to=minute+MINUTE;
   const entries=new Map<string,RecentTwitchClip>();
   let cursor='';
   for(let page=0;page<2;page++){
    if(!permit())return readSnapshot(time);
    const query=new URLSearchParams({broadcaster_id:broadcasterId,started_at:new Date(from).toISOString(),
     ended_at:new Date(to).toISOString(),first:String(PAGE_SIZE)});
    if(cursor)query.set('after',cursor);
    const response=await fetchImpl(HELIX+'?'+query,{headers:{'Client-Id':client,Authorization:'Bearer '+token},
     redirect:'manual',signal:AbortSignal.timeout(3500)});
    if(!response.ok)return readSnapshot(time);
    const value=await response.json() as {data?:unknown;pagination?:{cursor?:unknown}};
    if(!value||!Array.isArray(value.data)||value.data.length>PAGE_SIZE)return readSnapshot(time);
    for(const entry of value.data){
     const x=normalize(entry,broadcasterId,from,time);
     if(x)entries.set(x.id,x);
    }
    const nextCursor=value.pagination?.cursor;
    if(nextCursor===undefined||nextCursor===''){
     const observed=now(),clips=[...entries.values()].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||a.id.localeCompare(b.id)).slice(0,3);
     snapshot={at:observed,clips};retryAt=observed+HAPPY_TTL;
     return readSnapshot(observed);
    }
    if(typeof nextCursor!=='string'||cursor===nextCursor||!/^[A-Za-z0-9_+=/-]{1,2048}$/.test(nextCursor))return readSnapshot(time);
    cursor=nextCursor;
   }
   return readSnapshot(time);
  }catch{return readSnapshot(time)}
  finally{pending=false}
 }};
}
