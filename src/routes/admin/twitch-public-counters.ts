import {error,ok} from '../../core/response';
import type {Env} from '../../types/env';
import {requireSiteGrant} from '../../core/auth/site-access';
import {getSessionToken} from '../../core/auth/session';
import {sessionLookupHash} from '../../core/auth/require-auth';
import {
 COUNTER_GRANT_COLUMNS,COUNTER_GRANT_JOIN,PUBLIC_COUNTER_REFRESH_COOLDOWN_MS,counterHostFence,counterIdentity,counterSettingsKey,
 parseCounterRecord,projectCounter,publicCounterReader,sameCounterGrant,validCounterGrant,type CounterGrant,type CounterRecord,type CounterReader,type CounterSelection,type CounterRow
} from '../../core/twitch-public-counters';

const disabled:CounterSelection={followers:false,subscriptions:false};
const sameSelection=(a:CounterSelection,b:CounterSelection)=>a.followers===b.followers&&a.subscriptions===b.subscriptions;
const enabled=(s:CounterSelection)=>s.followers||s.subscriptions;
type Fence={sql:string;args:string[]};
function adminFence(siteId:string,userId:string,sessionHash:string,host:Fence):Fence{
 // A new privacy-changing feature has NO legacy global-role compatibility.
 // Exact tenant membership, current session, and host hold in every effect.
 return {sql:`EXISTS(SELECT 1 FROM sites s JOIN site_memberships m ON m.site_id=s.id AND m.status='active' AND m.role='admin'
  JOIN users u ON u.id=m.user_id AND u.is_active=1 JOIN sessions sess ON sess.user_id=u.id
  WHERE s.id=? AND s.status='active' AND u.id=? AND sess.token_hash=? AND julianday(sess.expires_at)>julianday('now')) AND ${host.sql}`,
 args:[siteId,userId,sessionHash,...host.args]};
}
function grantFence(siteId:string,grant:CounterGrant):Fence{
 return {sql:`EXISTS(SELECT 1 FROM sites s ${COUNTER_GRANT_JOIN}
   WHERE s.id=? AND s.status='active' AND c.id=? AND c.broadcaster_id=? AND lower(c.broadcaster_login)=? AND g.generation=? AND c.scopes_json=? AND c.access_token_expires_at=? AND julianday(c.access_token_expires_at)>julianday('now'))`,args:[siteId,grant.connectionId,grant.broadcasterId,grant.login,grant.generation,grant.scopesJson,grant.expiresAt]};
}
function combined(a:Fence,b:Fence):Fence{return {sql:`(${a.sql}) AND (${b.sql})`,args:[...a.args,...b.args]};}
const leftGrantJoin=COUNTER_GRANT_JOIN.replace('JOIN site_twitch_connections','LEFT JOIN site_twitch_connections').replace('JOIN twitch_managed_channel_generations','LEFT JOIN twitch_managed_channel_generations');
async function readContext(env:Env,siteId:string,fence:Fence):Promise<CounterRow|null>{
 return env.DB.prepare(`SELECT t.value_json AS valueJson,${COUNTER_GRANT_COLUMNS} FROM sites s ${leftGrantJoin}
 LEFT JOIN site_settings t ON t.key=? WHERE s.id=? AND s.status='active' AND ${fence.sql} LIMIT 1`)
 .bind(counterSettingsKey(siteId),siteId,...fence.args).first<CounterRow>();
}
function status(record:CounterRecord|null,grant:CounterGrant|null,now=Date.now()){
 const authorized=Boolean(record&&sameCounterGrant(record.grant,grant));
 return {followers:{enabled:authorized&&record!.selection.followers&&validCounterGrant(grant,{followers:true,subscriptions:false},now),...projectCounter(record,grant,'followers',now)},subscriptions:{enabled:authorized&&record!.selection.subscriptions&&validCounterGrant(grant,{followers:false,subscriptions:true},now),...projectCounter(record,grant,'subscriptions',now)}};
}
async function readSelection(request:Request):Promise<CounterSelection|null>{
 if(!request.body||Number(request.headers.get('Content-Length')??0)>512)return null;
 const reader=request.body.getReader(),buffer=new Uint8Array(512);let offset=0;
 try{
  while(true){const {done,value}=await reader.read();if(done)break;if(offset+value.length>512){await reader.cancel();return null;}buffer.set(value,offset);offset+=value.length;}
  const body=JSON.parse(new TextDecoder('utf-8',{fatal:true,ignoreBOM:false}).decode(buffer.subarray(0,offset)));
  return body&&typeof body==='object'&&!Array.isArray(body)&&Object.keys(body).length===3&&typeof body.followers==='boolean'&&typeof body.subscriptions==='boolean'&&body.confirm===true?{followers:body.followers,subscriptions:body.subscriptions}:null;
 }catch{return null;}finally{reader.releaseLock();}
}
/** CAS plus audit intent in a D1 transaction. Inactive/missing sessions and
 * concurrent settings writes cannot acquire a marker or resurrect a sample. */
async function store(env:Env,siteId:string,userId:string,fence:Fence,expected:string|null,record:CounterRecord,audit:boolean):Promise<boolean>{
 const key=counterSettingsKey(siteId),json=JSON.stringify(record);
 const write=env.DB.prepare(`INSERT INTO site_settings (key,value_json,updated_at)
 SELECT ?,?,CURRENT_TIMESTAMP WHERE ${fence.sql} AND (SELECT value_json FROM site_settings WHERE key=? LIMIT 1) IS ?
 ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=CURRENT_TIMESTAMP RETURNING key`)
 .bind(key,json,...fence.args,key,expected);
 const statements=[write];
 if(audit)statements.push(env.DB.prepare(`INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json)
  SELECT ?,?,?,?,?,? WHERE changes()=1`).bind(crypto.randomUUID(),userId,'twitch.public-counters.preferences','site',siteId,JSON.stringify(record.selection)));
 const result=await env.DB.batch<{key:string}>(statements);
 return result.length===statements.length&&result.every(r=>r.success)&&result[0].results?.length===1&&result[0].results[0].key===key;
}
export async function adminTwitchPublicCountersRoute(request:Request,env:Env,siteId:string,reader:CounterReader=publicCounterReader):Promise<Response>{
 const url=new URL(request.url);
 if(request.method!=='GET'&&request.method!=='PUT')return error('METHOD_NOT_ALLOWED',405);
 if(url.searchParams.size!==0)return error('INVALID_PUBLIC_COUNTERS_REQUEST',400);
 if(request.method==='PUT'&&(request.headers.get('Origin')!==url.origin||request.headers.get('Sec-Fetch-Site')==='cross-site'))return error('CSRF_ORIGIN_INVALID',403);
 const host=counterHostFence(request,env,siteId);if(!host)return error('SITE_ACCESS_DENIED',403);
 const grant=await requireSiteGrant(request,env,siteId,'admin');if(grant instanceof Response)return grant;
 const token=getSessionToken(request),sessionHash=token?await sessionLookupHash(request,env,token,siteId):null;
 if(!sessionHash)return error('UNAUTHORIZED',401);
 const actor=adminFence(siteId,grant.user.id,sessionHash,host);
 try{
  const selection=request.method==='PUT'?await readSelection(request):null;
  if(request.method==='PUT'&&!selection)return error('INVALID_PUBLIC_COUNTERS_REQUEST',400);
  const current=await readContext(env,siteId,actor);if(!current)return error('SITE_ACCESS_DENIED',403);
  const old=parseCounterRecord(current.valueJson,siteId);
  if(request.method==='GET')return ok(status(old,current));
  const requested=selection!,now=Date.now(),attemptedAt=old?.attemptedAt??0,shouldPublish=enabled(requested),hasGrant=validCounterGrant(current,requested,now);
  const cooling=shouldPublish&&now-attemptedAt<PUBLIC_COUNTER_REFRESH_COOLDOWN_MS;
  // Repeated identical refresh cannot burn budget/erase a current snapshot.
  // Any changed or withdrawn selection still immediately removes old counts,
  // including when the provider is unavailable or the sample is rate-limited.
  if(cooling&&old&&sameSelection(old.selection,requested)&&sameCounterGrant(old.grant,current)&&hasGrant)return error('PUBLIC_COUNTERS_REFRESH_COOLDOWN',429);
  const mark:CounterRecord={version:1,siteId,revision:crypto.randomUUID(),selection:shouldPublish&&hasGrant?requested:disabled,
   attemptedAt:shouldPublish&&hasGrant&&!cooling?now:attemptedAt,state:shouldPublish&&hasGrant?'pending':'disabled',grant:shouldPublish&&hasGrant?counterIdentity(current):null};
  // The pending marker is conditional on the actual local grant as well as
  // the exact session. Withdrawal always works even without a connection.
  const markFence=shouldPublish&&hasGrant?combined(actor,grantFence(siteId,current)):actor;
  if(!await store(env,siteId,grant.user.id,markFence,current.valueJson,mark,true))return error('PUBLIC_COUNTERS_CHANGED',409);
  if(!shouldPublish)return ok(status(mark,current));
  if(!hasGrant)return error('PUBLIC_COUNTERS_REFRESH_UNAVAILABLE',503);
  if(cooling)return error('PUBLIC_COUNTERS_REFRESH_COOLDOWN',429);
  const raw=JSON.stringify(mark),sameGrant=grantFence(siteId,current),finalFence=combined(actor,sameGrant);
  // Only an authenticated admin's explicit, current pending marker permits a
  // credential read. No public route, refresh-token or OAuth write is involved.
  const credential=await env.DB.prepare(`SELECT c.access_token_ciphertext AS ciphertext,c.access_token_iv AS iv FROM site_twitch_connections c
    WHERE c.site_id=? AND c.id=? AND ${finalFence.sql} AND EXISTS(SELECT 1 FROM site_settings WHERE key=? AND value_json=?) LIMIT 1`)
    .bind(siteId,current.connectionId,...finalFence.args,counterSettingsKey(siteId),raw).first<{ciphertext:string;iv:string}>();
  if(!credential)return error('PUBLIC_COUNTERS_CHANGED',409);
  const sample=await reader.sample(env,current,credential,requested);
  if(!sample)return error('PUBLIC_COUNTERS_REFRESH_UNAVAILABLE',503);
  const sampled:CounterRecord={...mark,state:'sample',grant:counterIdentity(current),observedAt:sample.observedAt,validUntil:sample.validUntil,totals:sample.totals};
  if(!parseCounterRecord(JSON.stringify(sampled),siteId)||sample.validUntil<=Date.now())return error('PUBLIC_COUNTERS_REFRESH_UNAVAILABLE',503);
  if(!await store(env,siteId,grant.user.id,finalFence,raw,sampled,false))return error('PUBLIC_COUNTERS_CHANGED',409);
  // A read fence prevents an already withdrawn/replaced result appearing in
  // the actor's UI. A future visitor likewise checks exact current D1 state.
  const after=await readContext(env,siteId,actor);
  if(!after||after.valueJson!==JSON.stringify(sampled)||!sameCounterGrant(sampled.grant,after))return error('PUBLIC_COUNTERS_CHANGED',409);
  return ok(status(sampled,after));
 }catch{return error('PUBLIC_COUNTERS_UNAVAILABLE',503);}
}
