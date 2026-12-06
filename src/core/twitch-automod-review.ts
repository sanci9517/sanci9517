// Manual-only held AutoMod review. Twitch remains authoritative; no action is
// retried after reservation, including known provider rejection.
import type { Env } from "../types/env";
import { getValidTwitchAccessToken } from "./twitch-oauth";
import { getTwitchBotAppToken } from "./twitch-chatbot-oauth";
import { manageTwitchHeldAutoModMessage, TWITCH_AUTOMOD_HELD_MANAGE_SCOPE as SCOPE } from "./twitch-moderation-extra";
import { TWITCH_AUTOMOD_REVIEW_TYPES, type AutoModEventType, type VerifiedAutoModReviewEnvelope, isVerifiedReviewEnvelope,
  SAFE_SITE, USER_ID, GENERATION, AUTO_MOD_ID, REVIEW_TTL_MS, REVIEW_RETENTION_MS, deriveTwitchAutoModReviewSecret,
  reviewConfigured, reviewCallback, boundedReviewBytes, parseReviewJson, obj, validateReviewProviderSubscription,
  sealReviewText, openReviewText } from "./twitch-automod-review-eventsub";
export type AutoModReviewEnv=Env & {TWITCH_AUTOMOD_REVIEW_ENABLED?:string};
type Owner={id:string;broadcaster_id:string;status:string;scopes_json:string};
type Sub={site_id:string;event_type:AutoModEventType;connection_id:string;broadcaster_id:string;provider_subscription_id:string|null;
 generation:string;callback:string;status:string;updated_at_ms:number;enabled_at_ms:number|null;blocked_until_ms:number};
type Pair={hold:Sub;update:Sub};
type Inbox={site_id:string;review_id:string;connection_id:string;broadcaster_id:string;provider_message_id:string;hold_generation:string;
 update_generation:string;held_at_ms:number;review_expires_at_ms:number;state:string;reason:string;category:string|null;level:number|null;
 sealed_text:string|null;sealed_iv:string|null;decision_action:"ALLOW"|"DENY"|null;decision_started_at_ms:number|null;decision_nonce:string|null};
export type AutoModReviewPorts={now?:()=>number;
 ownerToken?:(env:Env,site:string,user:string,connection:string)=>Promise<string>;
 appToken?:(env:Env)=>Promise<string>;fetcher?:typeof fetch;manage?:typeof manageTwitchHeldAutoModMessage};
const MAX_DAILY=300,MAX_PENDING=80,RECONCILE_DELAY=120000;
const HOLD=TWITCH_AUTOMOD_REVIEW_TYPES[0],UPDATE=TWITCH_AUTOMOD_REVIEW_TYPES[1];
const SUBS="twitch_automod_review_subscriptions",INBOX="twitch_automod_review_inbox";
const err=(code:string)=>new Error("TWITCH_AUTOMOD_REVIEW_"+code);
const nowOf=(p:AutoModReviewPorts)=>p.now?.()??Date.now();
const changes=(r:D1Result)=>Number(r.meta.changes??0);
const stmt=(env:Env,sql:string,...args:unknown[])=>env.DB.prepare(sql).bind(...args);
const ownerGate=`EXISTS(SELECT 1 FROM site_twitch_connections c JOIN sites site ON site.id=c.site_id AND site.status='active' WHERE c.site_id=? AND c.id=? AND c.broadcaster_id=? AND c.status='connected'
 AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(c.scopes_json) THEN CASE WHEN json_type(c.scopes_json)='array' THEN c.scopes_json ELSE '[]' END ELSE '[]' END) WHERE type='text' AND value='moderator:manage:automod'))`;
const ownerArgs=(site:string,o:Owner)=>[site,o.id,o.broadcaster_id];
const pairGate=`EXISTS(SELECT 1 FROM ${SUBS} h JOIN ${SUBS} u ON u.site_id=h.site_id AND u.connection_id=h.connection_id AND u.broadcaster_id=h.broadcaster_id
 WHERE h.site_id=? AND h.connection_id=? AND h.broadcaster_id=? AND h.event_type='${HOLD}' AND u.event_type='${UPDATE}'
 AND h.generation=? AND u.generation=? AND h.status='enabled' AND u.status='enabled'
 AND h.provider_subscription_id IS NOT NULL AND u.provider_subscription_id IS NOT NULL AND h.enabled_at_ms IS NOT NULL AND u.enabled_at_ms IS NOT NULL AND h.blocked_until_ms<=? AND u.blocked_until_ms<=?)`;
const pairArgs=(site:string,o:Owner,p:Pair,now:number)=>[...ownerArgs(site,o),p.hold.generation,p.update.generation,now,now];
const same=(o:Owner,s:Sub)=>o.id===s.connection_id&&o.broadcaster_id===s.broadcaster_id;
const allowed=(o:Owner|null):o is Owner=>{
 if(!o||o.status!=="connected"||!AUTO_MOD_ID.test(o.id)||!USER_ID.test(o.broadcaster_id))return false;
 try{const scopes=JSON.parse(o.scopes_json);return Array.isArray(scopes)&&scopes.includes(SCOPE);}catch{return false;}
};
export function autoModReviewEnabled(env:AutoModReviewEnv){return env.TWITCH_AUTOMOD_REVIEW_ENABLED==="enabled"&&reviewConfigured(env)&&!!env.TWITCH_CLIENT_ID&&!!env.TWITCH_CLIENT_SECRET;}
function requireEnabled(env:AutoModReviewEnv,site:string){if(!autoModReviewEnabled(env)||!SAFE_SITE.test(site))throw err("NOT_CONFIGURED");}
async function owner(env:Env,site:string){return stmt(env,"SELECT c.id,c.broadcaster_id,c.status,c.scopes_json FROM site_twitch_connections c JOIN sites s ON s.id=c.site_id AND s.status='active' WHERE c.site_id=?",site).first<Owner>();}
async function sub(env:Env,site:string,type:AutoModEventType){return stmt(env,`SELECT * FROM ${SUBS} WHERE site_id=? AND event_type=?`,site,type).first<Sub>();}
async function subs(env:Env,site:string){return (await stmt(env,`SELECT * FROM ${SUBS} WHERE site_id=?`,site).all<Sub>()).results;}
function pair(rows:Sub[],o:Owner|null,now:number):Pair|null{
 if(!allowed(o))return null;
 const h=rows.find(s=>s.event_type===HOLD),u=rows.find(s=>s.event_type===UPDATE);
 if(!h||!u||!same(o,h)||!same(o,u)||[h,u].some(s=>s.status!=="enabled"||!s.provider_subscription_id||s.enabled_at_ms===null||s.blocked_until_ms>now))return null;
 return {hold:h,update:u};
}
async function freshOwner(env:Env,site:string,user:string,o:Owner,ports:AutoModReviewPorts){
 if(!allowed(o))throw err("SCOPE_REQUIRED");
 let token:string;
 try{token=await (ports.ownerToken??((e,s,u,c)=>getValidTwitchAccessToken(e,s,u,c,{forceValidation:true})))(env,site,user,o.id);}
 catch{throw err("AUTHORIZATION_FAILED");}
 const current=await owner(env,site);
 if(!allowed(current)||current.id!==o.id||current.broadcaster_id!==o.broadcaster_id||!token)throw err("AUTHORIZATION_FAILED");
 return token;
}
const isCurrent=(s:Sub,e:VerifiedAutoModReviewEnvelope)=>s.site_id===e.siteId&&s.event_type===e.type&&s.generation===e.generation&&
 s.broadcaster_id===e.broadcasterId&&s.callback===e.callback&&(s.provider_subscription_id===e.subscriptionId||
 (e.kind==="challenge"&&s.status==="registering"&&!s.provider_subscription_id));
function binding(i:Inbox){return {siteId:i.site_id,reviewId:i.review_id,connectionId:i.connection_id,broadcasterId:i.broadcaster_id,
 providerMessageId:i.provider_message_id,holdGeneration:i.hold_generation,updateGeneration:i.update_generation,heldAtMs:i.held_at_ms,expiresAtMs:i.review_expires_at_ms};}
function belongs(i:Inbox,o:Owner,p:Pair){return i.connection_id===o.id&&i.broadcaster_id===o.broadcaster_id&&i.hold_generation===p.hold.generation&&i.update_generation===p.update.generation;}
const scrub=(env:Env,s:Sub,guard:string,...args:unknown[])=>stmt(env,`UPDATE ${INBOX} SET state='expired',sealed_text=NULL,sealed_iv=NULL WHERE site_id=? AND state='pending'
 AND (hold_generation=? OR update_generation=?) AND (${guard})`,s.site_id,s.generation,s.generation,...args);
const capacityGate=`(SELECT COUNT(*) FROM ${INBOX} WHERE site_id=? AND created_at_ms>=?)<?
 AND (SELECT COUNT(*) FROM ${INBOX} WHERE site_id=? AND state='pending' AND review_expires_at_ms>?)<?`;
const capArgs=(site:string,now:number)=>[site,now-REVIEW_RETENTION_MS,MAX_DAILY,site,now,MAX_PENDING];
const duplicate=(site:string,providerId:string)=>[site,providerId];

async function acceptReviewMessage(env:AutoModReviewEnv,e:Extract<VerifiedAutoModReviewEnvelope,{kind:"hold"|"update"}>,s:Sub,o:Owner,p:Pair|null,now:number){
 const update=e.kind==="update";
 // Signed updates may resolve a previous dispatch even if the hold subscription
 // was removed. Scope, update generation and exact event identity are still required.
 const updateStmt=update?stmt(env,`UPDATE OR IGNORE ${INBOX} SET state=?,sealed_text=NULL,sealed_iv=NULL,provider_updated_at_ms=?,last_update_delivery_id=?,decided_at_ms=?
 WHERE site_id=? AND connection_id=? AND broadcaster_id=? AND provider_message_id=? AND update_generation=? AND held_at_ms=?
 AND (provider_updated_at_ms IS NULL OR provider_updated_at_ms<?) AND ${ownerGate}
 AND EXISTS(SELECT 1 FROM ${SUBS} WHERE site_id=? AND event_type=? AND generation=? AND status='enabled' AND provider_subscription_id=?)`,
 e.outcome,e.sentAtMs,e.deliveryId,now,e.siteId,s.connection_id,s.broadcaster_id,e.providerMessageId,e.generation,e.heldAtMs,e.sentAtMs,
 ...ownerArgs(e.siteId,o),e.siteId,e.type,e.generation,e.subscriptionId):null;
 // A signed provider anomaly (held-time mismatch or conflicting delivery ID)
 // must never leave the matching message actionable even if the exact update
 // cannot be stored. Preserve only uncertainty, not the conflicting payload.
 const updateAnomaly=update?stmt(env,`UPDATE ${INBOX} SET state='uncertain',sealed_text=NULL,sealed_iv=NULL,decided_at_ms=?
 WHERE site_id=? AND connection_id=? AND broadcaster_id=? AND provider_message_id=? AND update_generation=? AND state IN ('pending','dispatching') AND ${ownerGate}
 AND EXISTS(SELECT 1 FROM ${SUBS} WHERE site_id=? AND event_type=? AND generation=? AND status='enabled' AND provider_subscription_id=?)`,
 now,e.siteId,s.connection_id,s.broadcaster_id,e.providerMessageId,e.generation,...ownerArgs(e.siteId,o),e.siteId,e.type,e.generation,e.subscriptionId):null;
 const updates=updateStmt&&updateAnomaly?[updateStmt,updateAnomaly]:[];
 if(!p||e.heldAtMs<Math.max(p.hold.enabled_at_ms!,p.update.enabled_at_ms!)||e.heldAtMs+REVIEW_TTL_MS<=now){if(updates.length)await env.DB.batch(updates);return;}
 const expires=Math.min(e.heldAtMs+REVIEW_TTL_MS,now+REVIEW_TTL_MS),reviewId=crypto.randomUUID();
 const b={siteId:e.siteId,reviewId,connectionId:o.id,broadcasterId:o.broadcaster_id,providerMessageId:e.providerMessageId,
 holdGeneration:p.hold.generation,updateGeneration:p.update.generation,heldAtMs:e.heldAtMs,expiresAtMs:expires};
 const cipher=update?null:await sealReviewText(env.TWITCH_TOKEN_ENCRYPTION_KEY!,b,e.messageText);
 const admission=stmt(env,`INSERT INTO ${INBOX}(site_id,review_id,connection_id,broadcaster_id,provider_message_id,hold_generation,update_generation,
 hold_delivery_id,last_update_delivery_id,held_at_ms,created_at_ms,review_expires_at_ms,retain_until_ms,reason,category,level,sealed_text,sealed_iv,state,provider_updated_at_ms,decided_at_ms)
 SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE ${ownerGate} AND ${pairGate} AND ${capacityGate}
 ON CONFLICT DO NOTHING`,e.siteId,reviewId,o.id,o.broadcaster_id,e.providerMessageId,p.hold.generation,p.update.generation,update?null:e.deliveryId,
 update?e.deliveryId:null,e.heldAtMs,now,expires,now+REVIEW_RETENTION_MS,e.reason,e.category,e.level,cipher?.sealedText??null,cipher?.sealedIv??null,
 update?e.outcome:"pending",update?e.sentAtMs:null,update?now:null,...ownerArgs(e.siteId,o),...pairArgs(e.siteId,o,p,now),...capArgs(e.siteId,now));
 // If an update-before-hold tombstone couldn't be admitted, block decisions
 // and new holds for the entire review window. No stale message can become
 // reviewable once that window ends (including timestamp replay).
 const block=stmt(env,`UPDATE ${SUBS} SET blocked_until_ms=MAX(blocked_until_ms,?) WHERE site_id=? AND event_type=? AND generation=? AND status='enabled'
 AND NOT EXISTS(SELECT 1 FROM ${INBOX} WHERE site_id=? AND provider_message_id=?)`,now+REVIEW_TTL_MS+30000,e.siteId,HOLD,p.hold.generation,...duplicate(e.siteId,e.providerMessageId));
 await env.DB.batch([...updates,admission,block]);
}

export async function acceptVerifiedAutoModReview(env:AutoModReviewEnv,e:VerifiedAutoModReviewEnvelope,now=Date.now()):Promise<{challenge?:string}>{
 if(!isVerifiedReviewEnvelope(e))throw err("INVALID_EVENT");
 requireEnabled(env,e.siteId);
 const s=await sub(env,e.siteId,e.type);
 if(!s||!isCurrent(s,e))throw err("INVALID_EVENT");
 if(e.kind==="revocation"){
  await env.DB.batch([stmt(env,`UPDATE ${SUBS} SET status='revoked',updated_at_ms=? WHERE site_id=? AND event_type=? AND generation=? AND provider_subscription_id=? AND status<>'deleting'`,now,e.siteId,e.type,e.generation,e.subscriptionId),
  scrub(env,s,`EXISTS(SELECT 1 FROM ${SUBS} WHERE site_id=? AND generation=? AND status='revoked')`,e.siteId,e.generation)]);return {};
 }
 const o=await owner(env,e.siteId);
 if(e.kind==="challenge"){
  if(!allowed(o)||!same(o,s)||!["registering","webhook_callback_verification_pending","enabled"].includes(s.status)||
    (s.status==="registering"&&s.updated_at_ms<now-RECONCILE_DELAY))throw err("INVALID_EVENT");
  const result=await stmt(env,`UPDATE ${SUBS} SET provider_subscription_id=?,status='enabled',updated_at_ms=?,enabled_at_ms=COALESCE(enabled_at_ms,?)
 WHERE site_id=? AND event_type=? AND generation=? AND connection_id=? AND broadcaster_id=? AND callback=?
 AND (provider_subscription_id IS NULL OR provider_subscription_id=?) AND status IN ('registering','webhook_callback_verification_pending','enabled') AND ${ownerGate}`,
 e.subscriptionId,now,now,e.siteId,e.type,e.generation,o.id,o.broadcaster_id,e.callback,e.subscriptionId,...ownerArgs(e.siteId,o)).run();
 if(changes(result)!==1)throw err("INVALID_EVENT");return {challenge:e.challenge};
 }
 // Stale/disconnected grants are acknowledged and ignored; no plaintext is retained.
 if(s.status!=="enabled")return {};
 if(!allowed(o)||!same(o,s)){
  // An observed scope/connection gap means we may have missed an update.
  // Never reopen the same generation after reauthorization.
  await env.DB.batch([
   stmt(env,`UPDATE ${SUBS} SET status='revoked',updated_at_ms=? WHERE site_id=? AND connection_id=? AND broadcaster_id=? AND status IN ('registering','webhook_callback_verification_pending','enabled') AND NOT (${ownerGate})`,now,e.siteId,s.connection_id,s.broadcaster_id,e.siteId,s.connection_id,s.broadcaster_id),
   stmt(env,`UPDATE ${INBOX} SET state='expired',sealed_text=NULL,sealed_iv=NULL WHERE site_id=? AND connection_id=? AND broadcaster_id=? AND state='pending' AND NOT (${ownerGate})`,
   e.siteId,s.connection_id,s.broadcaster_id,e.siteId,s.connection_id,s.broadcaster_id)]);
  return {};
 }
 const rows=await subs(env,e.siteId),p=pair(rows,o,now);
 await acceptReviewMessage(env,e,s,o,p,now);return {};
}

const helix="https://api.twitch.tv/helix/eventsub/subscriptions";
async function provider(env:Env,ports:AutoModReviewPorts,token:string,method:"GET"|"POST"|"DELETE",url:URL,body?:unknown){
 try{return await (ports.fetcher??fetch)(url,{method,redirect:"manual",signal:AbortSignal.timeout(4000),headers:{"Client-Id":env.TWITCH_CLIENT_ID!,
 Authorization:"Bearer "+token,...(body===undefined?{}:{"Content-Type":"application/json"})},...(body===undefined?{}:{body:JSON.stringify(body)})});}
 catch{throw err("PROVIDER_UNCONFIRMED");}
}
async function app(env:Env,ports:AutoModReviewPorts){try{return await (ports.appToken??getTwitchBotAppToken)(env);}catch{throw err("AUTHORIZATION_FAILED");}}
async function providerList(response:Response){
 const body=parseReviewJson(await boundedReviewBytes(response,262144));
 if(!Array.isArray(body.data)||body.data.length>100)throw err("PROVIDER_UNCONFIRMED");
 const pagination=body.pagination===undefined?{}:obj(body.pagination);
 const cursor=pagination.cursor;
 if(cursor!==undefined&&(typeof cursor!=="string"||!cursor.length||cursor.length>4096||/[\u0000-\u001f\u007f]/u.test(cursor)))throw err("PROVIDER_UNCONFIRMED");
 return {data:body.data as unknown[],cursor:cursor as string|undefined};
}
function providerStatus(status:string){return status==="enabled"?"enabled":status==="webhook_callback_verification_pending"?status:"revoked";}
async function findProvider(env:Env,s:Sub,ports:AutoModReviewPorts,token:string){
 let cursor:string|undefined,seen=new Set<string>(),exact:{id:string;status:string}|null=null;
 for(let i=0;i<5;i++){
  const url=new URL(helix);
  if(s.provider_subscription_id)url.searchParams.set("subscription_id",s.provider_subscription_id);
  else url.searchParams.set("type",s.event_type);
  if(cursor)url.searchParams.set("after",cursor);
  const response=await provider(env,ports,token,"GET",url);if(response.status!==200)throw err("PROVIDER_UNCONFIRMED");
  const result=await providerList(response);
  for(const entry of result.data){
   const raw=obj(entry);
   // Exact ID mismatches fail closed. For list search, callback uniquely
   // identifies the generation; any malformed matching row is an error.
   if(s.provider_subscription_id){if(raw.id!==s.provider_subscription_id)throw err("PROVIDER_UNCONFIRMED");}
   else if(obj(raw.transport).callback!==s.callback)continue;
   if(exact)throw err("PROVIDER_UNCONFIRMED");
   exact=validateReviewProviderSubscription(raw,s.event_type,s.broadcaster_id,s.callback);
  }
  if(!result.cursor)return exact;
  if(seen.has(result.cursor)||s.provider_subscription_id)throw err("PROVIDER_UNCONFIRMED");
  cursor=result.cursor;seen.add(cursor);
 }
 throw err("PROVIDER_UNCONFIRMED");
}
async function removeLocal(env:Env,s:Sub){
 await env.DB.batch([scrub(env,s,`EXISTS(SELECT 1 FROM ${SUBS} WHERE site_id=? AND generation=? AND status=? AND updated_at_ms=?)`,s.site_id,s.generation,s.status,s.updated_at_ms),
 stmt(env,`DELETE FROM ${SUBS} WHERE site_id=? AND generation=? AND status=? AND updated_at_ms=?`,s.site_id,s.generation,s.status,s.updated_at_ms)]);
}
export async function mutateAutoModReviewSubscription(env:AutoModReviewEnv,site:string,user:string,origin:string,action:"subscribe"|"reconcile"|"unsubscribe",type:AutoModEventType,ports:AutoModReviewPorts={}){
 requireEnabled(env,site);const now=nowOf(ports),s=await sub(env,site,type);
 if(action==="subscribe"){
  if(s)throw err("SUBSCRIPTION_EXISTS");
  const o=await owner(env,site);if(!allowed(o))throw err("SCOPE_REQUIRED");
  await freshOwner(env,site,user,o,ports);const token=await app(env,ports);
  const generation=crypto.randomUUID(),callback=reviewCallback(origin,generation),secret=await deriveTwitchAutoModReviewSecret(env,site,type,generation);
  const reserved=await env.DB.batch([stmt(env,`INSERT INTO ${SUBS}(site_id,event_type,connection_id,broadcaster_id,generation,callback,status,updated_at_ms)
 SELECT ?,?,?,?,?,?,'registering',? WHERE ${ownerGate} ON CONFLICT DO NOTHING`,site,type,o.id,o.broadcaster_id,generation,callback,now,...ownerArgs(site,o)),
  stmt(env,`INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,'twitch.automod_review.subscribe','twitch_automod_review_subscription',?,?
   WHERE EXISTS(SELECT 1 FROM ${SUBS} WHERE site_id=? AND generation=? AND status='registering')`,crypto.randomUUID(),user,generation,JSON.stringify({type}),site,generation)]);
  if(changes(reserved[0])!==1||changes(reserved[1])!==1)throw err("SUBSCRIPTION_EXISTS");
  try{
   const response=await provider(env,ports,token,"POST",new URL(helix),{type,version:"2",condition:{broadcaster_user_id:o.broadcaster_id,moderator_user_id:o.broadcaster_id},transport:{method:"webhook",callback,secret}});
   if(response.status!==202)throw err("PROVIDER_UNCONFIRMED");
   const result=await providerList(response);if(result.data.length!==1||result.cursor)throw err("PROVIDER_UNCONFIRMED");
   const received=validateReviewProviderSubscription(result.data[0],type,o.broadcaster_id,callback),status=providerStatus(received.status);
   if(status==="revoked")throw err("PROVIDER_UNCONFIRMED");
   const current=await sub(env,site,type);
   if(!current||current.generation!==generation||(current.provider_subscription_id&&current.provider_subscription_id!==received.id))throw err("PROVIDER_UNCONFIRMED");
   await stmt(env,`UPDATE ${SUBS} SET provider_subscription_id=?,status=CASE WHEN status='enabled' THEN 'enabled' ELSE ? END,updated_at_ms=?,enabled_at_ms=CASE WHEN ?='enabled' THEN COALESCE(enabled_at_ms,?) ELSE enabled_at_ms END
 WHERE site_id=? AND generation=? AND status IN ('registering','webhook_callback_verification_pending','enabled') AND (provider_subscription_id IS NULL OR provider_subscription_id=?)`,
 received.id,status,nowOf(ports),status,nowOf(ports),site,generation,received.id).run();
   return {type,status:(await sub(env,site,type))?.status??"uncertain"};
  }catch{
   await stmt(env,`UPDATE ${SUBS} SET status='uncertain',updated_at_ms=? WHERE site_id=? AND generation=? AND status='registering'`,nowOf(ports),site,generation).run();
   return {type,status:(await sub(env,site,type))?.status??"uncertain"};
  }
 }
 if(!s)throw err("SUBSCRIPTION_NOT_FOUND");
 if(reviewCallback(origin,s.generation)!==s.callback)throw err("INVALID_EVENT");
 if(["registering","deleting","uncertain"].includes(s.status)&&now-s.updated_at_ms<RECONCILE_DELAY)throw err("RECONCILE_LATER");
 const token=await app(env,ports),remote=await findProvider(env,s,ports,token);
 if(action==="reconcile"){
  if(!remote){await removeLocal(env,s);return {type,status:"not_registered"};}
  const status=s.status==="deleting"||s.status==="revoked"?"revoked":providerStatus(remote.status);
  // A GET is authoritative for exact registration, but cannot undo a revocation
  // or interrupted deletion; that row remains locked until deliberate cleanup.
  await env.DB.batch([stmt(env,`UPDATE ${SUBS} SET provider_subscription_id=?,status=?,updated_at_ms=?,enabled_at_ms=CASE WHEN ?='enabled' THEN COALESCE(enabled_at_ms,?) ELSE enabled_at_ms END WHERE site_id=? AND generation=? AND status=? AND updated_at_ms=?`,
  remote.id,status,now,status,now,site,s.generation,s.status,s.updated_at_ms),
  scrub(env,s,`EXISTS(SELECT 1 FROM ${SUBS} WHERE site_id=? AND generation=? AND status='revoked')`,site,s.generation)]);
  return {type,status:(await sub(env,site,type))?.status??"not_registered"};
 }
 // Do not retry an uncertain DELETE. A second explicit action is permitted
 // only after an exact provider GET proves the same registration still exists.
 const claimed=await env.DB.batch([stmt(env,`UPDATE ${SUBS} SET provider_subscription_id=COALESCE(provider_subscription_id,?),status='deleting',updated_at_ms=? WHERE site_id=? AND generation=? AND status=? AND updated_at_ms=?`,remote?.id??null,now,site,s.generation,s.status,s.updated_at_ms),
 stmt(env,`INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,'twitch.automod_review.unsubscribe','twitch_automod_review_subscription',?,?
 WHERE changes()=1 AND EXISTS(SELECT 1 FROM ${SUBS} WHERE site_id=? AND generation=? AND status='deleting' AND updated_at_ms=?)`,
 crypto.randomUUID(),user,s.generation,JSON.stringify({type}),site,s.generation,now),
 scrub(env,s,`EXISTS(SELECT 1 FROM ${SUBS} WHERE site_id=? AND generation=? AND status='deleting')`,site,s.generation)]);
 if(changes(claimed[0])!==1||changes(claimed[1])!==1)throw err("CONFLICT");
 const deleting={...s,status:"deleting",updated_at_ms:now};
 try{
  if(remote){const url=new URL(helix);url.searchParams.set("id",remote.id);const r=await provider(env,ports,token,"DELETE",url);if(r.status!==204&&r.status!==404)throw err("PROVIDER_UNCONFIRMED");}
  await removeLocal(env,deleting);return {type,status:"not_registered"};
 }catch{return {type,status:"deleting"};}
}

export async function readAutoModReview(env:AutoModReviewEnv,site:string,now=Date.now()){
 const configured=autoModReviewEnabled(env)&&SAFE_SITE.test(site);
 if(!configured)return {configured:false,scopeAvailable:false,canReview:false,blockedUntilMs:0,subscriptions:[],items:[]};
 const o=await owner(env,site),rows=await subs(env,site),p=pair(rows,o,now),scopeAvailable=allowed(o);
 const subscriptions=TWITCH_AUTOMOD_REVIEW_TYPES.map(type=>{const s=rows.find(x=>x.event_type===type);return {type,status:s?.status??"not_registered",updatedAtMs:s?.updated_at_ms??null};});
 const blockedUntilMs=Math.max(0,...rows.map(x=>x.blocked_until_ms));
 if(!scopeAvailable)return {configured,scopeAvailable,canReview:false,blockedUntilMs,subscriptions,items:[]};
 const result=await stmt(env,`SELECT * FROM ${INBOX} WHERE site_id=? AND connection_id=? AND broadcaster_id=? AND retain_until_ms>? ORDER BY (state='pending' AND review_expires_at_ms>?) DESC,created_at_ms DESC LIMIT 50`,site,o.id,o.broadcaster_id,now,now).all<Inbox>();
 const items=await Promise.all(result.results.map(async i=>{
  const status=i.state==="pending"&&(i.review_expires_at_ms<=now||!p||!belongs(i,o,p))?"expired":i.state==="dispatching"&&(i.decision_started_at_ms??0)<now-30000?"uncertain":i.state;
  let text:string|undefined;
  if(status==="pending"&&i.sealed_text&&i.sealed_iv)try{text=await openReviewText(env.TWITCH_TOKEN_ENCRYPTION_KEY!,binding(i),i.sealed_text,i.sealed_iv);}catch{/* integrity failure: never expose or dispatch */}
  return {reviewId:i.review_id,status,heldAtMs:i.held_at_ms,expiresAtMs:i.review_expires_at_ms,reason:i.reason,category:i.category,level:i.level,canDecide:text!==undefined,
  ...(text===undefined?{}:{text}),...(i.decision_action?{decision:i.decision_action}:{})};
 }));
 return {configured,scopeAvailable,canReview:!!p,blockedUntilMs,subscriptions,items};
}
async function inbox(env:Env,site:string,id:string){return stmt(env,`SELECT * FROM ${INBOX} WHERE site_id=? AND review_id=?`,site,id).first<Inbox>();}
export async function decideAutoModReview(env:AutoModReviewEnv,site:string,user:string,reviewId:string,decision:"ALLOW"|"DENY",ports:AutoModReviewPorts={}){
 requireEnabled(env,site);if(!GENERATION.test(reviewId)||!["ALLOW","DENY"].includes(decision))throw err("INVALID_REQUEST");
 const o=await owner(env,site);if(!allowed(o))throw err("SCOPE_REQUIRED");
 let now=nowOf(ports),p=pair(await subs(env,site),o,now),i=await inbox(env,site,reviewId);
 if(!p||!i||!belongs(i,o,p)||i.state!=="pending"||i.review_expires_at_ms<=now||!i.sealed_text||!i.sealed_iv)throw err("CONFLICT");
 try{await openReviewText(env.TWITCH_TOKEN_ENCRYPTION_KEY!,binding(i),i.sealed_text,i.sealed_iv);}catch{throw err("CONFLICT");}
 const token=await freshOwner(env,site,user,o,ports);now=nowOf(ports);
 const nonce=crypto.randomUUID();
 const claimed=await env.DB.batch([stmt(env,`UPDATE ${INBOX} SET state='dispatching',sealed_text=NULL,sealed_iv=NULL,decision_action=?,decision_actor_id=?,decision_started_at_ms=?,decision_nonce=?
 WHERE site_id=? AND review_id=? AND connection_id=? AND broadcaster_id=? AND hold_generation=? AND update_generation=? AND state='pending' AND review_expires_at_ms>?
 AND sealed_text=? AND sealed_iv=? AND ${ownerGate} AND ${pairGate}`,decision,user,now,nonce,site,reviewId,o.id,o.broadcaster_id,p.hold.generation,p.update.generation,
 now,i.sealed_text,i.sealed_iv,...ownerArgs(site,o),...pairArgs(site,o,p,now)),
 stmt(env,`INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,'twitch.automod_review.decide','twitch_automod_review',?,?
 WHERE EXISTS(SELECT 1 FROM ${INBOX} WHERE site_id=? AND review_id=? AND decision_nonce=? AND state='dispatching')`,crypto.randomUUID(),user,reviewId,JSON.stringify({decision}),site,reviewId,nonce)]);
 if(changes(claimed[0])!==1||changes(claimed[1])!==1)throw err("CONFLICT");
 let status="rejected";
 // Recheck local grant, both generations, freshness and signed update race
 // immediately before the one-shot provider call.
 now=nowOf(ports);const ready=await stmt(env,`SELECT provider_message_id FROM ${INBOX} WHERE site_id=? AND review_id=? AND decision_nonce=? AND state='dispatching' AND review_expires_at_ms>?
 AND ${ownerGate} AND ${pairGate}`,site,reviewId,nonce,now,...ownerArgs(site,o),...pairArgs(site,o,p,now)).first<{provider_message_id:string}>();
 if(ready&&ready.provider_message_id===i.provider_message_id&&AUTO_MOD_ID.test(ready.provider_message_id)){
  try{await (ports.manage??manageTwitchHeldAutoModMessage)({clientId:env.TWITCH_CLIENT_ID!,accessToken:token,broadcasterId:o.broadcaster_id,moderatorId:o.broadcaster_id,
   held:{broadcasterId:o.broadcaster_id,moderatorId:o.broadcaster_id,messageId:i.provider_message_id},action:decision});status=decision==="ALLOW"?"approved":"denied";}
  catch(cause){const code=cause instanceof Error?cause.message:"";status=/^TWITCH_MODERATION_EXTRA_(AUTHORIZATION_FAILED|FORBIDDEN|NOT_FOUND|CONFLICT|RATE_LIMITED|PROVIDER_REJECTED|INVALID_REQUEST)$/.test(code)?"rejected":"uncertain";}
 }
 await stmt(env,`UPDATE ${INBOX} SET state=?,decided_at_ms=? WHERE site_id=? AND review_id=? AND decision_nonce=? AND state='dispatching'`,status,nowOf(ports),site,reviewId,nonce).run();
 return {reviewId,status:(await inbox(env,site,reviewId))?.state??"uncertain"};
}
export async function purgeTwitchAutoModReview(env:AutoModReviewEnv,now=Date.now()){
 // Cleanup still runs after a feature pause; retention is independent of
 // OAuth readiness. The flag is the schema activation barrier, not a pause.
 if(env.TWITCH_AUTOMOD_REVIEW_ENABLED!=="enabled")return;
 await env.DB.batch([
 stmt(env,`UPDATE ${INBOX} SET state='expired',sealed_text=NULL,sealed_iv=NULL WHERE rowid IN (SELECT rowid FROM ${INBOX} WHERE state='pending' AND review_expires_at_ms<=? ORDER BY review_expires_at_ms LIMIT 500)`,now),
 stmt(env,`UPDATE ${INBOX} SET state='uncertain',decided_at_ms=? WHERE rowid IN (SELECT rowid FROM ${INBOX} WHERE state='dispatching' AND decision_started_at_ms<=? ORDER BY decision_started_at_ms LIMIT 500)`,now,now-30000),
 stmt(env,`DELETE FROM ${INBOX} WHERE rowid IN (SELECT rowid FROM ${INBOX} WHERE retain_until_ms<=? ORDER BY retain_until_ms LIMIT 500)`,now)]);
}
