// Minimal public projection of the official Twitch Helix Get Streams API.
// Client credentials grant an *app* token; do not touch stored user OAuth
// tokens (which are scoped to managing the schedule). Official contracts:
// https://dev.twitch.tv/docs/authentication/getting-tokens-oauth/#client-credentials-grant-flow
// https://dev.twitch.tv/docs/api/reference/streams/#get-streams
// An empty app-token response is not proof the broadcaster is offline: streams
// excluded from discovery may not be visible to this token.
import {createRecentClipsReader,type RecentClipsReader} from './twitch-recent-clips';
import {exactChatbotStreamTitle} from './chatbot-stream-title';
import type { Env } from '../types/env';
import {safeLiveDetailText,safeLiveStartedAt} from '../../public/editor-v2/core/authored-live-content.js';
import {createRecentVideosReader,type RecentVideosReader} from './twitch-recent-videos';

export const LIVE_FRESH_MS=30_000;
export const LIVE_STALE_MS=300_000;
export const LIVE_CACHE_MAX=32;
export const LIVE_REQUEST_BUDGET=24;
const BUDGET_WINDOW_MS=60_000;
const MAX_IN_FLIGHT=4;
const REQUEST_TIMEOUT_MS=4000;
const tokenUrl='https://id.twitch.tv/oauth2/token';
const streamsUrl='https://api.twitch.tv/helix/streams';
// This Worker predates fetch_redirect_error. Use the supported manual mode
// and reject non-2xx at each call site so credentials never follow a redirect.
const twitchRedirectMode='manual' as const;
export const broadcasterIdPattern=/^\d{1,32}$/;

type Credentials=Pick<Env,'TWITCH_CLIENT_ID'|'TWITCH_CLIENT_SECRET'>;
// streamGameId and streamTitleExact are internal policy inputs. The public
// creator-live route explicitly projects only the enabled authored fields.
type StreamDetails={streamTitle?:string;streamCategory?:string;streamStartedAt?:string;streamGameId?:string;streamTitleExact?:string};
type Sample={observedAt:number;streamStatus:'live'|'not_listed';viewerCount:number|null}&StreamDetails;
export type LiveReading=({state:'fresh'|'stale';observedAt:string;streamStatus:Sample['streamStatus'];viewerCount:number|null}&StreamDetails)|{state:'unavailable';observedAt:null;streamStatus:null;viewerCount:null};
type CacheEntry={sample:Sample|null;inFlight:boolean;retryAt:number};
type Token={clientId:string;value:string;expiresAt:number};
export type CreatorLiveReader={read(env:Credentials,siteId:string,broadcasterId:string):Promise<LiveReading>} & RecentVideosReader;
const unavailable=():LiveReading=>({state:'unavailable',observedAt:null,streamStatus:null,viewerCount:null});
function reading(sample:Sample|null,now:number,stale:boolean):LiveReading{
 if(!sample||now-sample.observedAt>LIVE_STALE_MS||now<sample.observedAt)return unavailable();
 return {state:stale||now-sample.observedAt>=LIVE_FRESH_MS?'stale':'fresh',observedAt:new Date(sample.observedAt).toISOString(),streamStatus:sample.streamStatus,viewerCount:sample.viewerCount,
  ...(sample.streamStatus==='live'?{...(sample.streamTitle?{streamTitle:sample.streamTitle}:{}),...(sample.streamTitleExact?{streamTitleExact:sample.streamTitleExact}:{}),...(sample.streamCategory?{streamCategory:sample.streamCategory}:{}),...(sample.streamStartedAt?{streamStartedAt:sample.streamStartedAt}:{}),...(sample.streamGameId?{streamGameId:sample.streamGameId}:{})}:{})};
}
function credential(value:unknown):value is string{return typeof value==='string'&&value.length>0&&value.length<=512&&/^[a-zA-Z0-9_\-]+$/.test(value)}

/**
 * Process/isolate-local cache only, never persisted. Entries are scoped by the
 * trusted site and canonical broadcaster ID, after the route revalidates the
 * published binding on EACH request. A sliding provider call budget, endpoint
 * timeout, bounded entries, concurrency and negative cooldown limit local
 * load. Workers can have multiple isolates, so this is not a distributed
 * global quota. No pending fetch promise is shared across request contexts;
 * concurrent requests receive a clearly labelled stale/unknown result.
 */
export function createCreatorLiveReader({fetchImpl=globalThis.fetch,now=Date.now}:{fetchImpl?:typeof fetch;now?:()=>number}={}):CreatorLiveReader&RecentClipsReader{
 const entries=new Map<string,CacheEntry>();
 let starts:number[]=[];
 let token:Token|null=null,inFlight=0;
 const tokenLanes={live:{inFlight:false,retryAt:0},clips:{inFlight:false,retryAt:0},videos:{inFlight:false,retryAt:0}};
 const takeProviderCall=()=>{
  const time=now();starts=starts.filter(start=>time-start<BUDGET_WINDOW_MS&&time>=start);
  if(starts.length>=LIVE_REQUEST_BUDGET)return false;
  starts.push(time);return true;
 };
 async function appToken(clientId:string,clientSecret:string,lane: keyof typeof tokenLanes = "live"):Promise<string|null>{
  const time=now();
  if(token?.clientId===clientId&&token.expiresAt>time)return token.value;
  const laneState=tokenLanes[lane];
  if(laneState.inFlight||time<laneState.retryAt||!takeProviderCall())return null;
  laneState.inFlight=true;
  try{
   const response=await fetchImpl(tokenUrl,{method:'POST',redirect:twitchRedirectMode,headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,grant_type:'client_credentials'}),signal:AbortSignal.timeout(REQUEST_TIMEOUT_MS)});
   if(!response.ok)throw new Error('token request failed');
   const body=await response.json() as {access_token?:unknown;expires_in?:unknown;token_type?:unknown};
   if(typeof body.access_token!=='string'||!/^[A-Za-z0-9_.\-]{1,2048}$/.test(body.access_token)||typeof body.expires_in!=='number'||!Number.isFinite(body.expires_in)||body.expires_in<=0||typeof body.token_type!=='string'||body.token_type.toLowerCase()!=='bearer')throw new Error('bad token response');
   // A conservative maximum one-hour memory lifetime, early expiry to account
   // for network time. No secret is retained in the cache.
   token={clientId,value:body.access_token,expiresAt:now()+Math.max(0,Math.min(3_600_000,body.expires_in*1000-60_000))};
   laneState.retryAt=0;return body.access_token;
  }catch{laneState.retryAt=now()+LIVE_FRESH_MS;return null;}
  finally{laneState.inFlight=false;}
 }
 async function getStream(clientId:string,accessToken:string,broadcasterId:string):Promise<Sample|null>{
  if(!takeProviderCall())return null;
  try{
   const endpoint=new URL(streamsUrl);endpoint.searchParams.set('user_id',broadcasterId);endpoint.searchParams.set('first','1');
   const response=await fetchImpl(endpoint.toString(),{method:'GET',redirect:twitchRedirectMode,headers:{'Client-Id':clientId,Authorization:`Bearer ${accessToken}`},signal:AbortSignal.timeout(REQUEST_TIMEOUT_MS)});
   if(response.status===401){
    // Never auto-retry a rejected token. A subsequent visitor refresh after
    // cooldown can obtain an app token; no user refresh/decryption happens.
    if(token?.value===accessToken)token=null;
   }
   if(!response.ok)return null;
   const body=await response.json() as {data?:unknown};
   if(!Array.isArray(body.data)||body.data.length>1)return null;
   if(body.data.length===0)return {observedAt:now(),streamStatus:'not_listed',viewerCount:null};
   const stream=body.data[0] as {user_id?:unknown;type?:unknown;viewer_count?:unknown;title?:unknown;game_id?:unknown;game_name?:unknown;started_at?:unknown}|null;
   if(!stream||stream.user_id!==broadcasterId||stream.type!=='live'||typeof stream.viewer_count!=='number'||!Number.isSafeInteger(stream.viewer_count)||stream.viewer_count<0)return null;
   // Read only three public metadata fields and internal category/raw title
   // from the same canonical stream. An empty game_id means uncategorized;
   // omit that (or malformed IDs), never derive an ID from game_name.
   // No extra provider request, other identifiers or private fields.
   const observedAt=now(),streamTitle=safeLiveDetailText(stream.title,'streamTitle'),streamCategory=safeLiveDetailText(stream.game_name,'streamCategory'),streamStartedAt=safeLiveStartedAt(stream.started_at,observedAt);
   const streamTitleExact=exactChatbotStreamTitle(stream.title);
   const streamGameId=typeof stream.game_id==='string'&&/^[1-9]\d{0,31}$/u.test(stream.game_id)?stream.game_id:null;
   return {observedAt,streamStatus:'live',viewerCount:stream.viewer_count,...(streamTitle?{streamTitle}:{}),...(streamTitleExact?{streamTitleExact}:{}),...(streamCategory?{streamCategory}:{}),...(streamStartedAt?{streamStartedAt}:{}),...(streamGameId?{streamGameId}:{})};
  }catch{return null;}
 }
 return {...createRecentClipsReader({fetchImpl,now,appToken:(client,secret)=>appToken(client,secret,"clips"),permit:takeProviderCall}),
  ...createRecentVideosReader({fetchImpl,now,appToken:(client,secret)=>appToken(client,secret,"videos"),permit:takeProviderCall}),async read(env,siteId,broadcasterId){
  const clientId=env.TWITCH_CLIENT_ID,clientSecret=env.TWITCH_CLIENT_SECRET;
  if(!credential(clientId)||!credential(clientSecret)||!siteId||siteId.length>180||!broadcasterIdPattern.test(broadcasterId))return unavailable();
  const timestamp=now(),key=JSON.stringify([clientId,siteId,broadcasterId]);
  // Expire only settled entries; an unknown/error gets the same minimum
  // cooldown as successful data. No arbitrary request can grow the map.
  for(const [id,entry] of entries){if(!entry.inFlight&&entry.retryAt<=timestamp&&(!entry.sample||timestamp-entry.sample.observedAt>LIVE_STALE_MS))entries.delete(id);}
  let entry=entries.get(key);
  if(entry?.sample&&timestamp-entry.sample.observedAt<LIVE_FRESH_MS&&timestamp>=entry.sample.observedAt)return reading(entry.sample,timestamp,false);
  if(entry?.inFlight||entry&&timestamp<entry.retryAt||inFlight>=MAX_IN_FLIGHT)return reading(entry?.sample??null,timestamp,true);
  if(!entry){
   if(entries.size>=LIVE_CACHE_MAX)return unavailable();
   entry={sample:null,inFlight:false,retryAt:0};entries.set(key,entry);
  }
  entry.inFlight=true;inFlight++;
  try{
   const accessToken=await appToken(clientId,clientSecret);
   const sample=accessToken?await getStream(clientId,accessToken,broadcasterId):null;
   if(sample)entry.sample=sample;
   entry.retryAt=now()+LIVE_FRESH_MS;
   return reading(entry.sample,now(),!sample);
  }finally{entry.inFlight=false;inFlight--;}
 }};
}
export const creatorLiveReader=createCreatorLiveReader();
