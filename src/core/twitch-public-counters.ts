import type {Env} from '../types/env';
import {isSiteId} from './site-context';
import {requestHostSiteBinding,resolvedRequestSite} from './site-domain';
import {decryptTwitchToken} from './twitch-crypto';
import {TWITCH_FOLLOWER_READ_SCOPE,TWITCH_SUBSCRIPTION_READ_SCOPE} from './twitch-insights';
import {twitchPublicCountersAllowed} from './tenant-admin-boundary';

// A manually sampled public aggregate is distinct from permission to manage
// Twitch. A visitor never uses the broadcaster's token and does not trigger a
// provider request. D1 holds one bounded, aggregate-only record per site.
export const PUBLIC_COUNTER_FRESH_MS=60_000;
export const PUBLIC_COUNTER_MAX_AGE_MS=300_000;
export const PUBLIC_COUNTER_REFRESH_COOLDOWN_MS=60_000;
export const PUBLIC_COUNTER_PATH='/api/admin/twitch-public-counters';
export const counterSettingsKey=(siteId:string)=>`twitch-public-counters:v1:${siteId}`;
export type CounterMetric='followers'|'subscriptions';
export type CounterSelection=Record<CounterMetric,boolean>;
export const counterScopes:Record<CounterMetric,string>={followers:TWITCH_FOLLOWER_READ_SCOPE,subscriptions:TWITCH_SUBSCRIPTION_READ_SCOPE};
export type CounterProjection={state:'fresh'|'stale';observedAt:string;aggregateCount:number}|{state:'unavailable';observedAt:null;aggregateCount:null};
export const counterUnavailable=():CounterProjection=>({state:'unavailable',observedAt:null,aggregateCount:null});
export type CounterGrant={connectionId:string;broadcasterId:string;login:string;generation:string;scopesJson:string;expiresAt:string};
export type CounterRecord={version:1;siteId:string;revision:string;selection:CounterSelection;attemptedAt:number;state:'pending'|'disabled';grant:CounterIdentity|null}|{version:1;siteId:string;revision:string;selection:CounterSelection;attemptedAt:number;state:'sample';grant:CounterIdentity;observedAt:number;validUntil:number;totals:Partial<Record<CounterMetric,number>>};
type CounterIdentity=Pick<CounterGrant,'connectionId'|'broadcasterId'|'login'|'generation'>;
const metrics:CounterMetric[]=['followers','subscriptions'];
const opaqueId=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,128}$/u.test(value);
const broadcasterId=(value:unknown):value is string=>typeof value==='string'&&/^\d{1,32}$/u.test(value);
const login=(value:unknown):value is string=>typeof value==='string'&&/^[a-z0-9_]{1,25}$/u.test(value);
const epoch=(value:unknown):value is string=>typeof value==='string'&&/^[0-9a-f]{32}$/u.test(value);
const count=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;
const scopes=(raw:string):Set<string>|null=>{try{const s=JSON.parse(raw);return Array.isArray(s)&&s.length<=256&&s.every((x:unknown)=>typeof x==='string'&&x.length>0&&x.length<=128)&&new Set(s).size===s.length?new Set(s):null}catch{return null}};
export function validCounterGrant(row:CounterGrant|null,selection:CounterSelection,now=Date.now()):row is CounterGrant{
 if(!row||!opaqueId(row.connectionId)||!broadcasterId(row.broadcasterId)||!login(row.login)||!epoch(row.generation)||!Number.isFinite(Date.parse(row.expiresAt))||Date.parse(row.expiresAt)<=now)return false;
 const granted=scopes(row.scopesJson);return Boolean(granted&&metrics.every(metric=>!selection[metric]||granted.has(counterScopes[metric])));
}
export function counterIdentity(grant:CounterGrant):CounterIdentity{return {connectionId:grant.connectionId,broadcasterId:grant.broadcasterId,login:grant.login,generation:grant.generation};}
export function sameCounterGrant(a:CounterIdentity|null,b:CounterGrant|null):boolean{return Boolean(a&&b&&a.connectionId===b.connectionId&&a.broadcasterId===b.broadcasterId&&a.login===b.login&&a.generation===b.generation);}
export function parseCounterRecord(raw:unknown,siteId:string):CounterRecord|null{
 if(typeof raw!=='string'||raw.length>2048||!isSiteId(siteId))return null;
 try{
  const r=JSON.parse(raw);
  if(r?.version!==1||r.siteId!==siteId||!opaqueId(r.revision)||!r.selection||typeof r.selection.followers!=='boolean'||typeof r.selection.subscriptions!=='boolean'||!count(r.attemptedAt)||!['pending','disabled','sample'].includes(r.state))return null;
  if(r.grant!==null&&(!r.grant||!opaqueId(r.grant.connectionId)||!broadcasterId(r.grant.broadcasterId)||!login(r.grant.login)||!epoch(r.grant.generation)))return null;
  if(r.state==='disabled')return !r.selection.followers&&!r.selection.subscriptions&&r.grant===null?r:null;
  if(!r.grant||!r.selection.followers&&!r.selection.subscriptions)return null;
  if(r.state==='pending')return r;
  if(!count(r.observedAt)||!count(r.validUntil)||r.observedAt<r.attemptedAt||r.validUntil<=r.observedAt||r.validUntil-r.observedAt>PUBLIC_COUNTER_MAX_AGE_MS||!r.totals||typeof r.totals!=='object'||Array.isArray(r.totals)||Object.keys(r.totals).some(key=>!metrics.includes(key as CounterMetric)))return null;
  if(metrics.some(metric=>r.selection[metric]?!count(r.totals[metric]):Object.hasOwn(r.totals,metric)))return null;
  return r;
 }catch{return null;}
}
export function projectCounter(record:CounterRecord|null,grant:CounterGrant|null,metric:CounterMetric,now=Date.now()):CounterProjection{
 const selection={followers:metric==='followers',subscriptions:metric==='subscriptions'};
 if(!record||record.state!=='sample'||record.selection[metric]!==true||!sameCounterGrant(record.grant,grant)||!validCounterGrant(grant,selection,now)||now<record.observedAt||now>=record.validUntil||now-record.observedAt>PUBLIC_COUNTER_MAX_AGE_MS)return counterUnavailable();
 const value=record.totals[metric];if(!count(value))return counterUnavailable();
 return {state:now-record.observedAt<PUBLIC_COUNTER_FRESH_MS?'fresh':'stale',observedAt:new Date(record.observedAt).toISOString(),aggregateCount:value};
}

/** Resolve exact host at ingress again at SQL effect/read boundary. A header
 * cannot replace the verified site context; bootstrap is the only explicit
 * first-site domain exception. */
export function counterHostFence(request:Request,env:Env,siteId:string):{sql:string;args:string[]}|null{
 if(!isSiteId(siteId)||!twitchPublicCountersAllowed(env,siteId))return null;
 const binding=requestHostSiteBinding(request,env),resolved=resolvedRequestSite(request,env);
 if(!binding||binding.siteId!==siteId||resolved&&resolved.siteId!==siteId)return null;
 return binding.requiresVerifiedDomain?{sql:`EXISTS(SELECT 1 FROM site_domains WHERE hostname=? AND site_id=? AND status='verified' AND verified_at IS NOT NULL)`,args:[binding.hostname,siteId]}:{sql:'1=1',args:[]};
}
export const COUNTER_GRANT_COLUMNS=`c.id AS connectionId,c.broadcaster_id AS broadcasterId,lower(c.broadcaster_login) AS login,g.generation,c.scopes_json AS scopesJson,c.access_token_expires_at AS expiresAt`;
export const COUNTER_GRANT_JOIN=`JOIN site_twitch_connections c ON c.site_id=s.id AND c.status='connected' AND (c.refresh_lock_token IS NULL OR julianday(c.refresh_lock_until)<=julianday('now')) JOIN twitch_managed_channel_generations g ON g.site_id=c.site_id AND g.connection_id=c.id`;
export type CounterRow=CounterGrant&{valueJson:string|null};
/** The EXACT published JSON used to establish the authored node is fenced in
 * the final SELECT. A concurrent unpublish/edit/archive or host reassignment
 * cannot disclose a count under a now-stale page binding. */
export async function publishedCounterProjection(request:Request,env:Env,siteId:string,page:{id:string;published_content_json:string|null},slug:string,channelLogin:string,metric:CounterMetric):Promise<CounterProjection>{
 const host=counterHostFence(request,env,siteId);if(!host||!page.published_content_json)return counterUnavailable();
 const row=await env.DB.prepare(`SELECT t.value_json AS valueJson,${COUNTER_GRANT_COLUMNS} FROM sites s ${COUNTER_GRANT_JOIN}
   JOIN site_settings t ON t.key=? JOIN pages p ON p.site_id=s.id AND p.id=? AND p.published_slug=? AND p.is_published=1 AND p.archived_at IS NULL AND p.published_content_json=?
   WHERE s.id=? AND s.status='active' AND lower(c.broadcaster_login)=? AND ${host.sql} LIMIT 1`)
  .bind(counterSettingsKey(siteId),page.id,slug,page.published_content_json,siteId,channelLogin,...host.args).first<CounterRow>();
 return row?projectCounter(parseCounterRecord(row.valueJson,siteId),row,metric):counterUnavailable();
}

export type ProviderCounterSample={observedAt:number;validUntil:number;totals:Partial<Record<CounterMetric,number>>};
export type CounterReader={sample(env:Env,grant:CounterGrant,credential:{ciphertext:string;iv:string},selection:CounterSelection):Promise<ProviderCounterSample|null>};
const VALIDATE_URL='https://id.twitch.tv/oauth2/validate';
const endpoints:Record<CounterMetric,string>={followers:'https://api.twitch.tv/helix/channels/followers',subscriptions:'https://api.twitch.tv/helix/subscriptions'};
const WINDOW=60_000, BUDGET=24, CONCURRENT=4;
/** Reuse the repository's exact OAuth decryption and scope constants; keep
 * this narrower reader independent of the broad admin Insight snapshot so
 * opt-in on one metric never fetches other provider datasets. */
export function createPublicCounterReader({fetchImpl=globalThis.fetch,now=Date.now}:{fetchImpl?:typeof fetch;now?:()=>number}={}):CounterReader{
 let starts:number[]=[];let inFlight=0;
 return {async sample(env,grant,credential,selection){
  const start=now(),clientId=env.TWITCH_CLIENT_ID,key=env.TWITCH_TOKEN_ENCRYPTION_KEY,chosen=metrics.filter(metric=>selection[metric]);
  if(!clientId||!opaqueId(clientId)||!key||!chosen.length||!validCounterGrant(grant,selection,start))return null;
  starts=starts.filter(t=>start>=t&&start-t<WINDOW);
  const required=1+chosen.length;if(inFlight>=CONCURRENT||starts.length+required>BUDGET)return null;
  // Reserve the entire validation+selected-count budget before touching a
  // credential. Failed calls consume the reservation, no automatic retries.
  starts.push(...Array(required).fill(start));inFlight++;
  try{
   const token=await decryptTwitchToken(key,credential.ciphertext,credential.iv);
   if(!/^[A-Za-z0-9_.-]{1,2048}$/u.test(token))return null;
   const validation=await fetchImpl(VALIDATE_URL,{method:'GET',redirect:'manual',headers:{Authorization:`OAuth ${token}`},signal:AbortSignal.timeout(4000)});
   if(!validation.ok)return null;
   const auth=await validation.json() as {client_id?:unknown;user_id?:unknown;login?:unknown;scopes?:unknown;expires_in?:unknown};
   const validatedScopes=auth.scopes;
   if(auth.client_id!==clientId||auth.user_id!==grant.broadcasterId||auth.login!==grant.login||!Array.isArray(validatedScopes)||validatedScopes.length>256||!validatedScopes.every(s=>typeof s==='string'&&s.length>0&&s.length<=128)||new Set(validatedScopes).size!==validatedScopes.length||chosen.some(m=>!validatedScopes.includes(counterScopes[m]))||typeof auth.expires_in!=='number'||!Number.isSafeInteger(auth.expires_in)||auth.expires_in<=0)return null;
   const validatedUntil=now()+auth.expires_in*1000;
   const totals:Partial<Record<CounterMetric,number>>={};
   // Explicitly selected metrics only. Request at most one row, ignore the
   // provider's identity array entirely and never inspect/store its contents.
   for(const metric of chosen){
    const url=new URL(endpoints[metric]);url.searchParams.set('broadcaster_id',grant.broadcasterId);url.searchParams.set('first','1');
    const response=await fetchImpl(url,{method:'GET',redirect:'manual',headers:{'Client-Id':clientId,Authorization:`Bearer ${token}`},signal:AbortSignal.timeout(4000)});
    if(!response.ok)return null;
    const body=await response.json() as {total?:unknown};if(!count(body.total))return null;
    totals[metric]=body.total;
   }
   const observedAt=now(),validUntil=observedAt+PUBLIC_COUNTER_MAX_AGE_MS;
   // The public DTO ages its observation using a fixed five-minute maximum;
   // never publish a sample whose known token expiry is earlier.
   return Number.isSafeInteger(observedAt)&&Number.isSafeInteger(validUntil)&&validatedUntil>=validUntil&&Date.parse(grant.expiresAt)>=validUntil?{observedAt,validUntil,totals}:null;
  }catch{return null;}finally{inFlight--;}
 }};
}
export const publicCounterReader=createPublicCounterReader();
