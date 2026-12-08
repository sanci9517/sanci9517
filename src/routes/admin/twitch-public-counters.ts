import {error,ok} from '../../core/response';
import type {Env} from '../../types/env';
import {requireSiteGrant} from '../../core/auth/site-access';
import {getSessionToken} from '../../core/auth/session';
import {sessionLookupHash} from '../../core/auth/require-auth';
import {
 automaticCounterRefreshReady,combineCounterFences,counterAutomaticConsentFence,counterCredential,counterGrantFence,counterRecordWrite,counterQueueUpdate,validAutomaticConsent,
 COUNTER_GRANT_COLUMNS,COUNTER_GRANT_JOIN,PUBLIC_COUNTER_REFRESH_COOLDOWN_MS,counterHostFence,counterIdentity,counterSettingsKey,
 parseCounterRecord,projectCounter,publicCounterReader,sameCounterGrant,validCounterGrant,type CounterAutomaticConsent,type CounterGrant,type CounterRecord,type CounterReader,type CounterSelection,type CounterRow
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
const leftGrantJoin=COUNTER_GRANT_JOIN.replace('JOIN site_twitch_connections','LEFT JOIN site_twitch_connections').replace('JOIN twitch_managed_channel_generations','LEFT JOIN twitch_managed_channel_generations');
type AdminRow=CounterRow&{automaticConsentCurrent:number};
async function readContext(env:Env,siteId:string,fence:Fence):Promise<AdminRow|null>{
 // The consent actor proof and the initiating admin's session/host fence
 // hold in this same SELECT. Corrupt/oversized JSON cannot authorize work.
 return env.DB.prepare(`SELECT t.value_json AS valueJson,${COUNTER_GRANT_COLUMNS},
 CASE WHEN length(t.value_json)<=2048 AND json_valid(t.value_json) THEN EXISTS(
  SELECT 1 FROM site_memberships am JOIN users au ON au.id=am.user_id AND au.is_active=1
  WHERE am.site_id=s.id AND am.user_id=json_extract(t.value_json,'$.automatic.userId') AND am.role='admin' AND am.status='active'
  AND am.created_at=json_extract(t.value_json,'$.automatic.membershipCreatedAt') AND am.updated_at=json_extract(t.value_json,'$.automatic.membershipUpdatedAt')
  AND au.created_at=json_extract(t.value_json,'$.automatic.userCreatedAt') AND au.updated_at=json_extract(t.value_json,'$.automatic.userUpdatedAt')) ELSE 0 END AS automaticConsentCurrent
 FROM sites s ${leftGrantJoin} LEFT JOIN site_settings t ON t.key=? WHERE s.id=? AND s.status='active' AND ${fence.sql} LIMIT 1`)
 .bind(counterSettingsKey(siteId),siteId,...fence.args).first<AdminRow>();
}
function status(env:Env,siteId:string,record:CounterRecord|null,grant:CounterGrant|null,automaticConsentCurrent=false,now=Date.now()){
 const authorized=Boolean(record&&sameCounterGrant(record.grant,grant));
 const automaticRefreshAvailable=automaticCounterRefreshReady(env,siteId);
 return {followers:{enabled:authorized&&record!.selection.followers&&validCounterGrant(grant,{followers:true,subscriptions:false},now),...projectCounter(record,grant,'followers',now)},subscriptions:{enabled:authorized&&record!.selection.subscriptions&&validCounterGrant(grant,{followers:false,subscriptions:true},now),...projectCounter(record,grant,'subscriptions',now)},
  automaticRefreshAvailable,automaticRefresh:Boolean(automaticRefreshAvailable&&authorized&&record?.automatic&&automaticConsentCurrent&&record.automatic.consentedAt<=now&&validCounterGrant(grant,record.selection,now))};
}
async function readActorConsent(env:Env,siteId:string,userId:string,fence:Fence,now:number):Promise<CounterAutomaticConsent|null>{
 const row=await env.DB.prepare(`SELECT m.user_id AS userId,m.created_at AS membershipCreatedAt,m.updated_at AS membershipUpdatedAt,u.created_at AS userCreatedAt,u.updated_at AS userUpdatedAt
   FROM site_memberships m JOIN users u ON u.id=m.user_id AND u.is_active=1 WHERE m.site_id=? AND m.user_id=? AND m.status='active' AND m.role='admin' AND ${fence.sql} LIMIT 1`)
 .bind(siteId,userId,...fence.args).first<Omit<CounterAutomaticConsent,'consentedAt'>>();
 const consent=row?{...row,consentedAt:now}:null;return validAutomaticConsent(consent)?consent:null;
}
type CounterIntent={kind:'manual';selection:CounterSelection}|{kind:'automatic-off'}|{kind:'automatic-on';selection:CounterSelection};
async function readIntent(request:Request):Promise<CounterIntent|null>{
 if(!request.body||Number(request.headers.get('Content-Length')??0)>512)return null;
 const reader=request.body.getReader(),buffer=new Uint8Array(512);let offset=0;
 try{
  while(true){const {done,value}=await reader.read();if(done)break;if(offset+value.length>512){await reader.cancel();return null;}buffer.set(value,offset);offset+=value.length;}
  const body=JSON.parse(new TextDecoder('utf-8',{fatal:true,ignoreBOM:false}).decode(buffer.subarray(0,offset)));
  if(!body||typeof body!=='object'||Array.isArray(body)||body.confirm!==true)return null;
  const keys=Object.keys(body);
  if(keys.length===2&&body.automaticRefresh===false)return {kind:'automatic-off'};
  if(typeof body.followers!=='boolean'||typeof body.subscriptions!=='boolean')return null;
  const selection={followers:body.followers,subscriptions:body.subscriptions};
  if(keys.length===3&&keys.every(k=>['followers','subscriptions','confirm'].includes(k)))return {kind:'manual',selection};
  if(keys.length===4&&body.automaticRefresh===true&&keys.every(k=>['followers','subscriptions','confirm','automaticRefresh'].includes(k)))return {kind:'automatic-on',selection};
  return null;
 }catch{return null;}finally{reader.releaseLock();}
}
/** CAS plus audit intent in a D1 transaction. Inactive/missing sessions and
 * concurrent settings writes cannot acquire a marker or resurrect a sample. */
async function store(env:Env,siteId:string,userId:string,fence:Fence,expected:string|null,record:CounterRecord,audit:boolean|'automatic'):Promise<boolean>{
 const key=counterSettingsKey(siteId),write=counterRecordWrite(env,siteId,fence,expected,record);
 const statements=[write];
 if(audit)statements.push(env.DB.prepare(`INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json)
  SELECT ?,?,?,?,?,? WHERE changes()=1`).bind(crypto.randomUUID(),userId,audit==='automatic'?'twitch.public-counters.automatic-refresh':'twitch.public-counters.preferences','site',siteId,JSON.stringify(audit==='automatic'?{...record.selection,automaticRefresh:Boolean(record.automatic)}:record.selection)));
 // Atomic derived queue membership: auto enable inserts it, explicit
 // auto revoke or changed/manual-withdrawn selection removes it. Normal
 // refresh retaining the same consent does not rewrite the queue.
 if(audit==='automatic'||audit===true&&!record.automatic)statements.push(counterQueueUpdate(env,siteId,record));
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
  const intent=request.method==='PUT'?await readIntent(request):null;
  if(request.method==='PUT'&&!intent)return error('INVALID_PUBLIC_COUNTERS_REQUEST',400);
  const current=await readContext(env,siteId,actor);if(!current)return error('SITE_ACCESS_DENIED',403);
  const old=parseCounterRecord(current.valueJson,siteId);
  if(request.method==='GET')return ok(status(env,siteId,old,current,current.automaticConsentCurrent===1));
  const now=Date.now();
  if(intent!.kind==='automatic-off'||intent!.kind==='automatic-on'){
   const adding=intent!.kind==='automatic-on';
   // Withdrawal is metadata-only, works even if no live token/feature, and
   // invalidates any running scheduler's exact record CAS immediately.
   if(!adding&&(!old||!old.automatic))return ok(status(env,siteId,old,current));
   if(!old||old.state==='disabled')return error('PUBLIC_COUNTERS_AUTOMATIC_UNAVAILABLE',503);
   let next:CounterRecord,fence=actor;
   const {automatic:previousAuto,...withoutAuto}=old;
   if(adding){
    const expected=(intent as Extract<CounterIntent,{kind:'automatic-on'}>).selection;
    if(!sameSelection(old.selection,expected))return error('PUBLIC_COUNTERS_CHANGED',409);
    if(!automaticCounterRefreshReady(env,siteId)||!enabled(old.selection)||!sameCounterGrant(old.grant,current)||!validCounterGrant(current,old.selection,now))return error('PUBLIC_COUNTERS_AUTOMATIC_UNAVAILABLE',503);
    const consent=await readActorConsent(env,siteId,grant.user.id,actor,now);if(!consent)return error('PUBLIC_COUNTERS_CHANGED',409);
    fence=combineCounterFences(combineCounterFences(actor,counterGrantFence(siteId,current)),counterAutomaticConsentFence(siteId,consent));
    next={...withoutAuto,revision:crypto.randomUUID(),automatic:consent};
   }else next={...withoutAuto,revision:crypto.randomUUID()};
   if(!await store(env,siteId,grant.user.id,fence,current.valueJson,next,'automatic'))return error('PUBLIC_COUNTERS_CHANGED',409);
   const after=await readContext(env,siteId,actor);if(!after||after.valueJson!==JSON.stringify(next))return error('PUBLIC_COUNTERS_CHANGED',409);
   return ok(status(env,siteId,next,after,after.automaticConsentCurrent===1));
  }
  const requested=(intent as Extract<CounterIntent,{kind:'manual'}>).selection,attemptedAt=old?.attemptedAt??0,shouldPublish=enabled(requested),hasGrant=validCounterGrant(current,requested,now);
  const cooling=shouldPublish&&now-attemptedAt<PUBLIC_COUNTER_REFRESH_COOLDOWN_MS;
  // Repeated identical refresh cannot burn budget/erase a current snapshot.
  // Any changed or withdrawn selection still immediately removes old counts,
  // including when the provider is unavailable or the sample is rate-limited.
  if(cooling&&old&&sameSelection(old.selection,requested)&&sameCounterGrant(old.grant,current)&&hasGrant)return error('PUBLIC_COUNTERS_REFRESH_COOLDOWN',429);
  const preservedAuto=shouldPublish&&hasGrant&&old?.automatic&&current.automaticConsentCurrent===1&&sameSelection(old.selection,requested)&&sameCounterGrant(old.grant,current)?old.automatic:undefined;
  const mark:CounterRecord={version:1,siteId,revision:crypto.randomUUID(),selection:shouldPublish&&hasGrant?requested:disabled,
   attemptedAt:shouldPublish&&hasGrant&&!cooling?now:attemptedAt,state:shouldPublish&&hasGrant?'pending':'disabled',grant:shouldPublish&&hasGrant?counterIdentity(current):null,...(preservedAuto?{automatic:preservedAuto}:{})};
  // The pending marker is conditional on the actual local grant as well as
  // the exact session. Withdrawal always works even without a connection.
  const markFence=shouldPublish&&hasGrant?combineCounterFences(actor,counterGrantFence(siteId,current)):actor;
  if(!await store(env,siteId,grant.user.id,markFence,current.valueJson,mark,true))return error('PUBLIC_COUNTERS_CHANGED',409);
  if(!shouldPublish)return ok(status(env,siteId,mark,current));
  if(!hasGrant)return error('PUBLIC_COUNTERS_REFRESH_UNAVAILABLE',503);
  if(cooling)return error('PUBLIC_COUNTERS_REFRESH_COOLDOWN',429);
  const raw=JSON.stringify(mark),sameGrant=counterGrantFence(siteId,current),finalFence=combineCounterFences(actor,sameGrant);
  // Only an authenticated admin's explicit, current pending marker permits a
  // credential read. No public route, refresh-token or OAuth write is involved.
  const credential=await counterCredential(env,siteId,current,finalFence,raw);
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
  return ok(status(env,siteId,sampled,after,after.automaticConsentCurrent===1));
 }catch{return error('PUBLIC_COUNTERS_UNAVAILABLE',503);}
}
