import type {Env} from '../types/env';
import {DEFAULT_SITE_ID,isSiteId} from './site-context';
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
export const COUNTER_SETTINGS_PREFIX='twitch-public-counters:v1:';
export const counterSettingsKey=(siteId:string)=>COUNTER_SETTINGS_PREFIX+siteId;
export const COUNTER_AUTO_QUEUE_PREFIX='twitch-public-counter-auto:v1:';
export const counterAutoQueueKey=(siteId:string)=>COUNTER_AUTO_QUEUE_PREFIX+siteId;
// The derived queue is routing-only; the current tenant record and consent
// actor/grant fences remain the sole authority to decrypt/read provider data.
export function counterQueueUpdate(env:Env,siteId:string,record:CounterRecord):D1PreparedStatement{
 const key=counterAutoQueueKey(siteId),recordKey=counterSettingsKey(siteId),raw=JSON.stringify(record);
 return record.automatic?env.DB.prepare(`INSERT INTO site_settings (key,value_json,updated_at)
  SELECT ?,?,CURRENT_TIMESTAMP WHERE EXISTS(SELECT 1 FROM site_settings WHERE key=? AND value_json=?)
  ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=CURRENT_TIMESTAMP`)
  .bind(key,JSON.stringify({version:1,siteId}),recordKey,raw):env.DB.prepare(`DELETE FROM site_settings WHERE key=?
  AND EXISTS(SELECT 1 FROM site_settings WHERE key=? AND value_json=?)`).bind(key,recordKey,raw);
}
export const PUBLIC_COUNTER_AUTO_INTERVAL_MS=240_000;
export const PUBLIC_COUNTER_AUTO_FAILURE_BACKOFF_MS=900_000;
export function automaticCounterRefreshReady(env:Env,siteId?:string):boolean{
 return env.TWITCH_PUBLIC_COUNTER_AUTO_REFRESH_READY==='enabled'&&env.SITE_MEMBERSHIP_ENFORCEMENT==='enabled'&&env.SITE_SCOPED_SETTINGS_ENABLED==='enabled'&&Boolean(env.TWITCH_CLIENT_ID&&env.TWITCH_TOKEN_ENCRYPTION_KEY)&&(siteId===undefined||twitchPublicCountersAllowed(env,siteId));
}
export type CounterMetric='followers'|'subscriptions';
export type CounterSelection=Record<CounterMetric,boolean>;
export const counterScopes:Record<CounterMetric,string>={followers:TWITCH_FOLLOWER_READ_SCOPE,subscriptions:TWITCH_SUBSCRIPTION_READ_SCOPE};
export type CounterProjection={state:'fresh'|'stale';observedAt:string;aggregateCount:number}|{state:'unavailable';observedAt:null;aggregateCount:null};
export const counterUnavailable=():CounterProjection=>({state:'unavailable',observedAt:null,aggregateCount:null});
export type CounterGrant={connectionId:string;broadcasterId:string;login:string;generation:string;scopesJson:string;expiresAt:string};
export type CounterAutomaticConsent={userId:string;membershipCreatedAt:string;membershipUpdatedAt:string;userCreatedAt:string;userUpdatedAt:string;consentedAt:number};
type CounterRecordBase={version:1;siteId:string;revision:string;selection:CounterSelection;attemptedAt:number;automatic?:CounterAutomaticConsent};
export type CounterRecord=CounterRecordBase&({state:'pending'|'disabled';grant:CounterIdentity|null}|{state:'sample';grant:CounterIdentity;observedAt:number;validUntil:number;totals:Partial<Record<CounterMetric,number>>});
type CounterIdentity=Pick<CounterGrant,'connectionId'|'broadcasterId'|'login'|'generation'>;
const metrics:CounterMetric[]=['followers','subscriptions'];
const opaqueId=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,128}$/u.test(value);
const broadcasterId=(value:unknown):value is string=>typeof value==='string'&&/^\d{1,32}$/u.test(value);
const login=(value:unknown):value is string=>typeof value==='string'&&/^[a-z0-9_]{1,25}$/u.test(value);
const epoch=(value:unknown):value is string=>typeof value==='string'&&/^[0-9a-f]{32}$/u.test(value);
const count=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0;
const clockStamp=(value:unknown):value is string=>typeof value==='string'&&value.length<=64&&/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}/u.test(value)&&Number.isFinite(Date.parse(value));
export function validAutomaticConsent(value:unknown):value is CounterAutomaticConsent{
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const c=value as CounterAutomaticConsent;return Object.keys(c).length===6&&opaqueId(c.userId)&&clockStamp(c.membershipCreatedAt)&&clockStamp(c.membershipUpdatedAt)&&clockStamp(c.userCreatedAt)&&clockStamp(c.userUpdatedAt)&&count(c.consentedAt);
}
export function counterAutomaticConsentFence(siteId:string,c:CounterAutomaticConsent):{sql:string;args:string[]}{
 // A durable opt-in does not depend on the browser's expiring session, but
 // does depend on the same actor/account and exact membership record.
 return {sql:`EXISTS(SELECT 1 FROM site_memberships m JOIN users u ON u.id=m.user_id AND u.is_active=1
   JOIN sites s ON s.id=m.site_id AND s.status='active' WHERE m.site_id=? AND m.user_id=? AND m.role='admin' AND m.status='active'
   AND m.created_at=? AND m.updated_at=? AND u.created_at=? AND u.updated_at=?)`,
 args:[siteId,c.userId,c.membershipCreatedAt,c.membershipUpdatedAt,c.userCreatedAt,c.userUpdatedAt]};
}
export function counterAutomaticDue(record:CounterRecord,now:number):boolean{
 return Boolean(record.automatic&&record.grant&&record.state!=='disabled'&&now>=record.automatic.consentedAt&&now>=record.attemptedAt&&
  (record.state==='sample'?now>=record.observedAt+PUBLIC_COUNTER_AUTO_INTERVAL_MS:now>=record.attemptedAt+PUBLIC_COUNTER_AUTO_FAILURE_BACKOFF_MS));
}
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
  if(Object.hasOwn(r,'automatic')&&!validAutomaticConsent(r.automatic))return null;
  if(r.state==='disabled')return !r.automatic&&!r.selection.followers&&!r.selection.subscriptions&&r.grant===null?r:null;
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
/** Path-based Creator publication is not a custom-domain hostname grant.
 * Require the exact platform origin, verified platform host, and the same
 * active registered tenant again in the final aggregate SELECT. Never use
 * this fence for admin/sampling or a generic host-based route. */
function creatorCounterPathFence(request:Request,env:Env,siteId:string,slug:string):CounterFence|null{
 if(!isSiteId(siteId)||!siteId.startsWith('creator_')||!twitchPublicCountersAllowed(env,siteId)||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))return null;
 const url=new URL(request.url),binding=requestHostSiteBinding(request,env),resolved=resolvedRequestSite(request,env);
 if(url.protocol!=='https:'||url.origin!==env.CREATOR_SIGNUP_ORIGIN||url.pathname!==`/creator/${slug}/published-live`||!binding||binding.siteId!==DEFAULT_SITE_ID||resolved&&resolved.siteId!==DEFAULT_SITE_ID)return null;
 const host=binding.requiresVerifiedDomain?` AND EXISTS(SELECT 1 FROM site_domains WHERE hostname=? AND site_id=? AND status='verified' AND verified_at IS NOT NULL)` : '';
 return {sql:`s.slug=? AND s.id GLOB 'creator_*' AND EXISTS(SELECT 1 FROM audit_log WHERE entity_id=s.id AND action='creator.register') AND EXISTS(SELECT 1 FROM sites platform WHERE platform.id=? AND platform.status='active')${host}`,args:[slug,DEFAULT_SITE_ID,...(binding.requiresVerifiedDomain?[binding.hostname,DEFAULT_SITE_ID]:[])]};
}
export const COUNTER_GRANT_COLUMNS=`c.id AS connectionId,c.broadcaster_id AS broadcasterId,lower(c.broadcaster_login) AS login,g.generation,c.scopes_json AS scopesJson,c.access_token_expires_at AS expiresAt`;
export const COUNTER_GRANT_JOIN=`JOIN site_twitch_connections c ON c.site_id=s.id AND c.status='connected' AND (c.refresh_lock_token IS NULL OR julianday(c.refresh_lock_until)<=julianday('now')) JOIN twitch_managed_channel_generations g ON g.site_id=c.site_id AND g.connection_id=c.id`;
export type CounterRow=CounterGrant&{valueJson:string|null};
export type CounterFence={sql:string;args:string[]};
export function counterGrantFence(siteId:string,grant:CounterGrant):CounterFence{
 return {sql:`EXISTS(SELECT 1 FROM sites s ${COUNTER_GRANT_JOIN}
  WHERE s.id=? AND s.status='active' AND c.id=? AND c.broadcaster_id=? AND lower(c.broadcaster_login)=? AND g.generation=? AND c.scopes_json=? AND c.access_token_expires_at=? AND julianday(c.access_token_expires_at)>julianday('now'))`,args:[siteId,grant.connectionId,grant.broadcasterId,grant.login,grant.generation,grant.scopesJson,grant.expiresAt]};
}
export function combineCounterFences(a:CounterFence,b:CounterFence):CounterFence{return {sql:`(${a.sql}) AND (${b.sql})`,args:[...a.args,...b.args]};}
/** Shared exact marker CAS used by both admin and scheduler. */
export function counterRecordWrite(env:Env,siteId:string,fence:CounterFence,expected:string|null,record:CounterRecord):D1PreparedStatement{
 const key=counterSettingsKey(siteId);return env.DB.prepare(`INSERT INTO site_settings (key,value_json,updated_at)
 SELECT ?,?,CURRENT_TIMESTAMP WHERE ${fence.sql} AND (SELECT value_json FROM site_settings WHERE key=? LIMIT 1) IS ?
 ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=CURRENT_TIMESTAMP RETURNING key`)
 .bind(key,JSON.stringify(record),...fence.args,key,expected);
}
/** Read a credential only at the exact current, authorized pending marker. */
export async function counterCredential(env:Env,siteId:string,grant:CounterGrant,fence:CounterFence,raw:string){
 return env.DB.prepare(`SELECT c.access_token_ciphertext AS ciphertext,c.access_token_iv AS iv FROM site_twitch_connections c
  WHERE c.site_id=? AND c.id=? AND ${fence.sql} AND EXISTS(SELECT 1 FROM site_settings WHERE key=? AND value_json=?) LIMIT 1`)
 .bind(siteId,grant.connectionId,...fence.args,counterSettingsKey(siteId),raw).first<{ciphertext:string;iv:string}>();
}
/** The EXACT published JSON used to establish the authored node is fenced in
 * the final SELECT. A concurrent unpublish/edit/archive or host reassignment
 * cannot disclose a count under a now-stale page binding. */
export async function publishedCounterProjection(request:Request,env:Env,siteId:string,page:{id:string;published_content_json:string|null},slug:string,channelLogin:string,metric:CounterMetric,creatorSlug?:string):Promise<CounterProjection>{
 const host=creatorSlug===undefined?counterHostFence(request,env,siteId):creatorCounterPathFence(request,env,siteId,creatorSlug);if(!host||!page.published_content_json)return counterUnavailable();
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
