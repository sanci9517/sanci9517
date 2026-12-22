import type {Env} from '../types/env';
import {YOUTUBE_CHANNEL_ID} from './youtube-public-feed';
import {YOUTUBE_COUNTER_SCOPE,YOUTUBE_COUNTER_FRESH_MS,YOUTUBE_COUNTER_MAX_AGE_MS,createYoutubeCounterSampler,type YoutubeCounterGrant,type YoutubeCounterIdentity,type YoutubeCounterSample} from './youtube-public-counter';
import {decryptIntegrationToken,encryptIntegrationToken} from './integration-crypto';
import {isSiteId,DEFAULT_SITE_ID} from './site-context';

export const COUNTER_PREFIX='youtube-public-counter:v1:';
export const youtubeCounterSettingsKey=(siteId:string)=>COUNTER_PREFIX+siteId;
export const CRON_KEY='youtube-public-counter-scheduler:v1:cursor';
export const tenantCounterBudgetKey=(siteId:string)=>'youtube-public-counter-budget:v1:'+siteId;
const UPPER='youtube-public-counter:v1;',MINUTE=60000,DAILY_LIMIT=240,SCAN_LIMIT=8;
export const allowedYoutubeCounter=(env:Env,siteId:string)=>env.YOUTUBE_PUBLIC_COUNTER_READY==='enabled'&&env.SITE_MEMBERSHIP_ENFORCEMENT==='enabled'&&env.SITE_SCOPED_SETTINGS_ENABLED==='enabled'&&isSiteId(siteId)&&(siteId===DEFAULT_SITE_ID||env.SITE_TENANT_ADMIN_ENABLED==='enabled')&&Boolean(env.YOUTUBE_CLIENT_ID&&env.YOUTUBE_CLIENT_SECRET&&env.INTEGRATIONS_TOKEN_ENCRYPTION_KEY&&env.INTEGRATIONS_TOKEN_ENCRYPTION_KEY.length>=32);
export type Fence={sql:string;args:string[]};
export const andFence=(a:Fence,b:Fence):Fence=>({sql:`(${a.sql}) AND (${b.sql})`,args:[...a.args,...b.args]});
export type ConsentActor={userId:string;membershipCreatedAt:string;membershipUpdatedAt:string;userCreatedAt:string;userUpdatedAt:string};
export type CounterRecord=YoutubeCounterIdentity&{version:1;consent:ConsentActor;consentEnabled:true;attemptedAt:number}&({state:'pending'}|{state:'sample';observedAt:number;subscriberCount:number});
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const time=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const date=(v:unknown):v is string=>typeof v==='string'&&v.length<=64&&Number.isFinite(Date.parse(v));
function actor(v:any):v is ConsentActor{return !!v&&typeof v==='object'&&Object.keys(v).length===5&&id(v.userId)&&date(v.membershipCreatedAt)&&date(v.membershipUpdatedAt)&&date(v.userCreatedAt)&&date(v.userUpdatedAt)}
export function parseYoutubeCounterRecord(raw:unknown,siteId:string):CounterRecord|null{
 if(typeof raw!=='string'||raw.length>2048)return null;try{const v=JSON.parse(raw);if(v?.version!==1||v.siteId!==siteId||!isSiteId(siteId)||!id(v.connectionId)||(typeof v.channelId!=='string'||!YOUTUBE_CHANNEL_ID.test(v.channelId))||!id(v.consentRevision)||v.consentEnabled!==true||!actor(v.consent)||!time(v.attemptedAt)||!['pending','sample'].includes(v.state))return null;if(v.state==='sample'&&(!time(v.observedAt)||v.observedAt<v.attemptedAt||!time(v.subscriberCount)||v.subscriberCount>999_999_999_999_999))return null;return v}catch{return null}
}
export function consentFence(record:CounterRecord):Fence{return {sql:`EXISTS(SELECT 1 FROM sites s JOIN site_memberships m ON m.site_id=s.id AND m.role='admin' AND m.status='active' JOIN users u ON u.id=m.user_id AND u.is_active=1 WHERE s.id=? AND s.status='active' AND m.user_id=? AND m.created_at=? AND m.updated_at=? AND u.created_at=? AND u.updated_at=?)`,args:[record.siteId,record.consent.userId,record.consent.membershipCreatedAt,record.consent.membershipUpdatedAt,record.consent.userCreatedAt,record.consent.userUpdatedAt]}}
function exactRecordFence(record:CounterRecord,raw:string):Fence{return andFence(consentFence(record),{sql:`EXISTS(SELECT 1 FROM site_settings WHERE key=? AND value_json=?)`,args:[youtubeCounterSettingsKey(record.siteId),raw]})}
function connectionFence(record:CounterRecord):Fence{return {sql:`EXISTS(SELECT 1 FROM social_provider_connections WHERE site_id=? AND provider='youtube' AND id=? AND account_id=? AND connected_by_user_id=? AND status='connected' AND CASE WHEN json_valid(scopes_json) THEN EXISTS(SELECT 1 FROM json_each(scopes_json) WHERE value=?) ELSE 0 END)`,args:[record.siteId,record.connectionId,record.channelId,record.consent.userId,YOUTUBE_COUNTER_SCOPE]}}
export function writeRecord(env:Env,siteId:string,expected:string|null,record:CounterRecord,fence:Fence){return env.DB.prepare(`INSERT INTO site_settings (key,value_json,updated_at) SELECT ?,?,CURRENT_TIMESTAMP WHERE ${fence.sql} AND (SELECT value_json FROM site_settings WHERE key=? LIMIT 1) IS ? ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=CURRENT_TIMESTAMP RETURNING key`).bind(youtubeCounterSettingsKey(siteId),JSON.stringify(record),...fence.args,youtubeCounterSettingsKey(siteId),expected)}
export function deleteRecord(env:Env,siteId:string,fence:Fence){return env.DB.prepare(`DELETE FROM site_settings WHERE key=? AND ${fence.sql}`).bind(youtubeCounterSettingsKey(siteId),...fence.args)}
export function grantFence(record:CounterRecord){return andFence(consentFence(record),connectionFence(record))}
export type ConnectionRow={id:string;channel:string;scopes:string;status:string;expires:string;accessCiphertext:string;accessIv:string;refreshCiphertext:string;refreshIv:string;refreshExpires:string|null};
async function readGrant(env:Env,record:CounterRecord,raw:string,credential:'none'|'access'|'refresh'='none',lock?:string):Promise<ConnectionRow|null>{
 const fence=andFence(exactRecordFence(record,raw),connectionFence(record));
 if(credential==='refresh'&&!lock)return null;
 const fields=credential==='access'?',access_token_ciphertext AS accessCiphertext,access_token_iv AS accessIv':credential==='refresh'?',refresh_token_ciphertext AS refreshCiphertext,refresh_token_iv AS refreshIv':'';
 return env.DB.prepare(`SELECT id,account_id AS channel,scopes_json AS scopes,status,access_token_expires_at AS expires,refresh_token_expires_at AS refreshExpires${fields} FROM social_provider_connections WHERE site_id=? AND id=? AND account_id=? AND provider='youtube' AND status='connected' AND ${fence.sql}${credential==='refresh'?' AND refresh_lock_token=?':''} LIMIT 1`).bind(record.siteId,record.connectionId,record.channelId,...fence.args,...(credential==='refresh'?[lock]:[])).first<ConnectionRow>();
}
export function readonlyScope(scopesJson:string){try{const s=JSON.parse(scopesJson);return Array.isArray(s)&&s.length<=64&&s.every(x=>typeof x==='string'&&x.length<=256)&&new Set(s).size===s.length&&s.includes(YOUTUBE_COUNTER_SCOPE)}catch{return false}}
function asGrant(row:ConnectionRow,record:CounterRecord):YoutubeCounterGrant{return {siteId:record.siteId,connectionId:record.connectionId,channelId:record.channelId,consentRevision:record.consentRevision,consentEnabled:true,scopesJson:row.scopes,status:row.status,expiresAt:row.expires}}
const validToken=(v:unknown):v is string=>typeof v==='string'&&/^[-A-Za-z0-9._~+\/=]{1,4096}$/.test(v);
/** Only called by the bounded consent-checked scheduler. Reuses the existing
 * social connection refresh lock; exact consent and OAuth identity checked before
 * and after provider I/O. Failing renewal never widens scope or copies a token. */
async function acquireCounterToken(env:Env,record:CounterRecord,raw:string,fetchImpl:typeof fetch,clock:()=>number):Promise<string|null>{
 const key=env.INTEGRATIONS_TOKEN_ENCRYPTION_KEY,client=env.YOUTUBE_CLIENT_ID,secret=env.YOUTUBE_CLIENT_SECRET;if(!key||!client||!secret)return null;
 const row=await readGrant(env,record,raw);if(!row||!readonlyScope(row.scopes))return null;
 const accessToken=async()=>{const credential=await readGrant(env,record,raw,'access');if(!credential||!readonlyScope(credential.scopes)||Date.parse(credential.expires)<=clock()+60000)return null;const token=await decryptIntegrationToken(key,credential.accessCiphertext,credential.accessIv);return validToken(token)?token:null};
 if(Date.parse(row.expires)>clock()+60000)return accessToken();
 if(row.refreshExpires!==null&&(!date(row.refreshExpires)||Date.parse(row.refreshExpires)<=clock()))return null;
 const lock=crypto.randomUUID(),until=new Date(clock()+45000).toISOString(),fence=andFence(exactRecordFence(record,raw),connectionFence(record));
 const locked=await env.DB.prepare(`UPDATE social_provider_connections SET refresh_lock_token=?,refresh_lock_until=? WHERE site_id=? AND id=? AND provider='youtube' AND account_id=? AND status='connected' AND (refresh_lock_token IS NULL OR julianday(refresh_lock_until)<=julianday('now')) AND ${fence.sql}`).bind(lock,until,record.siteId,record.connectionId,record.channelId,...fence.args).run();if(locked.meta.changes!==1)return null;
 try{
  const current=await readGrant(env,record,raw);if(!current||!readonlyScope(current.scopes))return null;
  if(Date.parse(current.expires)>clock()+60000)return accessToken();
  if(current.refreshExpires!==null&&(!date(current.refreshExpires)||Date.parse(current.refreshExpires)<=clock()))return null;
  const credential=await readGrant(env,record,raw,'refresh',lock);if(!credential||!readonlyScope(credential.scopes))return null;
  const token=await decryptIntegrationToken(key,credential.refreshCiphertext,credential.refreshIv);if(!validToken(token)||!await readGrant(env,record,raw))return null;
  const r=await fetchImpl('https://oauth2.googleapis.com/token',{method:'POST',redirect:'error',headers:{'Content-Type':'application/x-www-form-urlencoded','Cache-Control':'no-store'},body:new URLSearchParams({grant_type:'refresh_token',client_id:client,client_secret:secret,refresh_token:token}),signal:AbortSignal.timeout(6000)});
  if(!r.ok||!r.body||Number(r.headers.get('content-length')||0)>16384)return null;const reader=r.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:false});let text='',bytes=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>16384){await reader.cancel();return null}text+=decoder.decode(value,{stream:true})}text+=decoder.decode()}finally{reader.releaseLock()}
  const renewed=JSON.parse(text);if(!validToken(renewed?.access_token)||typeof renewed?.expires_in!=='number'||!Number.isSafeInteger(renewed.expires_in)||renewed.expires_in<=60||renewed.expires_in>86400||renewed.token_type?.toLowerCase()!=='bearer'||renewed.refresh_token!==undefined&&!validToken(renewed.refresh_token))return null;
  const scopes=typeof renewed.scope==='string'?JSON.stringify([...new Set<string>(renewed.scope.split(/[ ,]+/).filter(Boolean))]):current.scopes;if(!readonlyScope(scopes))return null;
  const access=await encryptIntegrationToken(key,renewed.access_token),nextRefresh=renewed.refresh_token?await encryptIntegrationToken(key,renewed.refresh_token):null;
  const refreshexp=Number.isSafeInteger(renewed.refresh_token_expires_in)&&renewed.refresh_token_expires_in>0&&renewed.refresh_token_expires_in<=315360000?new Date(clock()+renewed.refresh_token_expires_in*1000).toISOString():current.refreshExpires;
  const saved=await env.DB.prepare(`UPDATE social_provider_connections SET access_token_ciphertext=?,access_token_iv=?,refresh_token_ciphertext=COALESCE(?,refresh_token_ciphertext),refresh_token_iv=COALESCE(?,refresh_token_iv),scopes_json=?,access_token_expires_at=?,refresh_token_expires_at=?,last_validated_at=CURRENT_TIMESTAMP,last_error_code=NULL,updated_at=CURRENT_TIMESTAMP WHERE site_id=? AND id=? AND account_id=? AND refresh_lock_token=? AND ${fence.sql}`).bind(access.ciphertext,access.iv,nextRefresh?.ciphertext??null,nextRefresh?.iv??null,scopes,new Date(clock()+renewed.expires_in*1000).toISOString(),refreshexp,record.siteId,record.connectionId,record.channelId,lock,...fence.args).run();
  return saved.meta.changes===1?renewed.access_token:null;
 }catch{return null}finally{await env.DB.prepare(`UPDATE social_provider_connections SET refresh_lock_token=NULL,refresh_lock_until=NULL WHERE site_id=? AND id=? AND refresh_lock_token=?`).bind(record.siteId,record.connectionId,lock).run().catch(()=>undefined)}
}
interface Cursor{version:1;slot:number;key:string;attempts:number}
function cursor(raw:unknown):Cursor|null{if(typeof raw!=='string'||raw.length>512)return null;try{const c=JSON.parse(raw);return c?.version===1&&time(c.slot)&&typeof c.key==='string'&&c.key.startsWith(COUNTER_PREFIX)&&c.key<UPPER&&c.key.length<=256&&time(c.attempts)&&c.attempts<=DAILY_LIMIT?c:null}catch{return null}}
type Setting={key:string;valueJson:string};
async function scan(env:Env,after:string,limit:number,before=UPPER){return (await env.DB.prepare('SELECT key,value_json AS valueJson FROM site_settings WHERE key>? AND key<=? ORDER BY key LIMIT ?').bind(after,before,limit).all<Setting>()).results}
export async function runYoutubeCounterCron(env:Env,scheduledTime:number,{fetchImpl=fetch,clock=Date.now}={}){
 const now=clock(),summary={attempted:0,published:0};if(!allowedYoutubeCounter(env,DEFAULT_SITE_ID)||!time(now)||!time(scheduledTime)||scheduledTime>now||Math.floor(now/MINUTE)!==Math.floor(scheduledTime/MINUTE))return summary;
 const slot=Math.floor(now/MINUTE),oldCursor=await env.DB.prepare('SELECT value_json AS valueJson FROM site_settings WHERE key=? LIMIT 1').bind(CRON_KEY).first<{valueJson:string}>(),previous=oldCursor?cursor(oldCursor.valueJson):null;if(oldCursor&&!previous||previous&&previous.slot>=slot)return summary;
 const attempts=previous&&Math.floor(previous.slot/1440)===Math.floor(slot/1440)?previous.attempts:0;if(attempts>=DAILY_LIMIT)return summary;
 let rows=await scan(env,previous?.key??COUNTER_PREFIX,SCAN_LIMIT);if(rows.length<SCAN_LIMIT&&previous)rows=rows.concat(await scan(env,COUNTER_PREFIX,SCAN_LIMIT-rows.length,previous.key));if(!rows.length)return summary;
 let selected:{row:Setting;record:CounterRecord}|null=null;
 for(const row of rows){const siteId=row.key.slice(COUNTER_PREFIX.length),record=parseYoutubeCounterRecord(row.valueJson,siteId);if(!record||!allowedYoutubeCounter(env,siteId)||now<record.attemptedAt||now-record.attemptedAt<YOUTUBE_COUNTER_FRESH_MS)continue;
  // The per-tenant budget survives disable/re-enable; consent toggling can
  // never create more provider attempts than the ordinary cadence.
  const priorAttempt=await env.DB.prepare('SELECT value_json AS valueJson FROM site_settings WHERE key=? LIMIT 1').bind(tenantCounterBudgetKey(siteId)).first<{valueJson:string}>();
  if(priorAttempt){let last:unknown;try{last=JSON.parse(priorAttempt.valueJson)}catch{continue}if(!time(last)||now<last||now-last<YOUTUBE_COUNTER_FRESH_MS)continue;}
  const current=await readGrant(env,record,row.valueJson);if(!current||!readonlyScope(current.scopes))continue;
  selected={row,record};break;
 }
 if(!selected&&rows.length<SCAN_LIMIT)return summary;
 const next:Cursor={version:1,slot,key:selected?.row.key??rows.at(-1)!.key,attempts:attempts+(selected?1:0)};
 if(!cursor(JSON.stringify(next)))return summary;
 const reserved=await env.DB.prepare(`INSERT INTO site_settings (key,value_json,updated_at) SELECT ?,?,CURRENT_TIMESTAMP WHERE (SELECT value_json FROM site_settings WHERE key=? LIMIT 1) IS ? ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=CURRENT_TIMESTAMP RETURNING key`).bind(CRON_KEY,JSON.stringify(next),CRON_KEY,oldCursor?.valueJson??null).first<{key:string}>();if(reserved?.key!==CRON_KEY||!selected)return summary;
 const {record,row}=selected,siteId=record.siteId,attemptedAt=clock();if(Math.floor(attemptedAt/MINUTE)!==slot)return summary;
 const mark:CounterRecord={version:1,siteId,connectionId:record.connectionId,channelId:record.channelId,consentRevision:record.consentRevision,consent:record.consent,consentEnabled:true,attemptedAt,state:'pending'};
 const fence=grantFence(mark),raw=JSON.stringify(mark),tenantBudget=tenantCounterBudgetKey(siteId);
 const reservedTenant=await env.DB.batch<{key:string}>([writeRecord(env,siteId,row.valueJson,mark,fence),env.DB.prepare(`INSERT INTO site_settings (key,value_json,updated_at) SELECT ?,?,CURRENT_TIMESTAMP WHERE EXISTS(SELECT 1 FROM site_settings WHERE key=? AND value_json=?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=CURRENT_TIMESTAMP RETURNING key`).bind(tenantBudget,JSON.stringify(attemptedAt),row.key,raw)]);
 if(reservedTenant.length!==2||!reservedTenant.every(r=>r.success)||reservedTenant[0].results?.[0]?.key!==row.key||reservedTenant[1].results?.[0]?.key!==tenantBudget)return summary;
 const token=await acquireCounterToken(env,mark,raw,fetchImpl,clock);if(!token)return summary;
 summary.attempted=1;const read=createYoutubeCounterSampler(fetchImpl,clock);let available=true;
 const sample=await read(mark,{reserve:async()=>{if(!available)return false;available=false;return Math.floor(clock()/MINUTE)===slot},current:async()=>{const r=await readGrant(env,mark,raw);return r?asGrant(r,mark):null},token:async()=>token});if(!sample)return summary;
 const sampled:CounterRecord={...mark,state:'sample',observedAt:sample.observedAt,subscriberCount:sample.subscriberCount};if((await writeRecord(env,siteId,raw,sampled,fence).first<{key:string}>())?.key===row.key)summary.published=1;return summary;
}

/** Daily separate retention, even after the refresh flag is turned off. Remove
 * expired API data, preserving only local consent/cooldown so owner opt-out or
 * provider outage never leaves historical counts stored indefinitely. Bounded
 * key-range update; no OAuth or network traffic. */
export async function purgeExpiredYoutubeCounterSamples(env:Env,now=Date.now()):Promise<number>{
 if(env.SITE_MEMBERSHIP_ENFORCEMENT!=='enabled'||env.SITE_SCOPED_SETTINGS_ENABLED!=='enabled'||!time(now)||now<YOUTUBE_COUNTER_MAX_AGE_MS)return 0;
 const result=await env.DB.prepare(`UPDATE site_settings SET value_json=json_remove(json_set(value_json,'$.state','pending'),'$.observedAt','$.subscriberCount'),updated_at=CURRENT_TIMESTAMP WHERE key IN(SELECT key FROM site_settings WHERE key>? AND key<? AND CASE WHEN json_valid(value_json) THEN json_extract(value_json,'$.state')='sample' AND json_type(value_json,'$.observedAt')='integer' AND json_extract(value_json,'$.observedAt')<=? ELSE 0 END ORDER BY key LIMIT 512)`).bind(COUNTER_PREFIX,UPPER,now-YOUTUBE_COUNTER_MAX_AGE_MS).run();
 return result.meta.changes??0;
}
