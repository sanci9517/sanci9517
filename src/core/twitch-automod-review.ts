// Manual-only held AutoMod review. Twitch remains authoritative; no action is
// retried after reservation, including known provider rejection.
import type { Env } from "../types/env";
import { getValidTwitchAccessToken } from "./twitch-oauth";
import { decryptTwitchToken } from "./twitch-crypto";
import { managedLifecycleRequestFence,managedLifecycleActorFence,type ManagedLifecycleActor } from "./twitch-managed-bot-admin-authorization";
import { twitchTenantAutoModReviewAllowed } from "./tenant-admin-boundary";
import { DEFAULT_SITE_ID } from "./site-context";
import { requestHostSiteBinding } from "./site-domain";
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
function pair(rows:Sub[],o:Owner|null,now:number,verifiedHostname?:string):Pair|null{
 if(!allowed(o))return null;
 const h=rows.find(s=>s.event_type===HOLD),u=rows.find(s=>s.event_type===UPDATE);
 if(!h||!u||!same(o,h)||!same(o,u)||verifiedHostname&&[h,u].some(s=>!s.callback.startsWith("https://"+verifiedHostname+"/"))||[h,u].some(s=>s.status!=="enabled"||!s.provider_subscription_id||s.enabled_at_ms===null||s.blocked_until_ms>now))return null;
 return {hold:h,update:u};
}
// Browser operations share the exact initiating-session fence. Signed provider
// events and post-dispatch evidence completion deliberately do not use it.
export type AutoModReviewActor=ManagedLifecycleActor & {verifiedHostname?:string};
type CredentialEpoch=Owner & {access_token_ciphertext:string;access_token_iv:string;refresh_token_ciphertext:string;refresh_token_iv:string;access_token_expires_at:string;refresh_lock_token:string|null};
const epochColumns="id,broadcaster_id,status,scopes_json,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,access_token_expires_at,refresh_lock_token";
const actorGate=(env:Env,site:string,actor:AutoModReviewActor)=>{
 if(!twitchTenantAutoModReviewAllowed(env,site))return {sql:"0=1",values:[] as string[]};
 // Native moderation must not depend on managed chatbot runtime readiness.
 // The independently staged secondary route nevertheless uses the same
 // exact membership/session SQL fence and a live host-domain check.
 if(site!==DEFAULT_SITE_ID){
  const host=actor.verifiedHostname&&requestHostSiteBinding(new Request("https://"+actor.verifiedHostname),env);
  if(!host||host.siteId!==site||!host.requiresVerifiedDomain)return {sql:"0=1",values:[] as string[]};
 }
 const a=site===DEFAULT_SITE_ID?managedLifecycleRequestFence(env,site,actor,Date.now()):managedLifecycleActorFence(site,actor,Date.now());
 return actor.verifiedHostname?{sql:`(${a.sql}) AND EXISTS(SELECT 1 FROM site_domains WHERE hostname=? AND site_id=? AND status='verified' AND verified_at IS NOT NULL)`,values:[...a.values,actor.verifiedHostname,site]}:a;
};
const epochGate=(env:Env,site:string,actor:AutoModReviewActor,e:CredentialEpoch)=>{
 const a=actorGate(env,site,actor);
 return {sql:`(${a.sql}) AND ${ownerGate} AND EXISTS(SELECT 1 FROM site_twitch_connections WHERE site_id=? AND id=? AND broadcaster_id=? AND status='connected'
 AND scopes_json=? AND access_token_ciphertext=? AND access_token_iv=? AND refresh_token_ciphertext=? AND refresh_token_iv=? AND access_token_expires_at=? AND julianday(access_token_expires_at)>julianday(?) AND refresh_lock_token IS NULL)`,
 values:[...a.values,...ownerArgs(site,e),...ownerArgs(site,e),e.scopes_json,e.access_token_ciphertext,e.access_token_iv,e.refresh_token_ciphertext,e.refresh_token_iv,e.access_token_expires_at,new Date().toISOString()]};
};
async function authorizedOwner(env:Env,site:string,actor:AutoModReviewActor){
 const a=actorGate(env,site,actor);
 const result=await stmt(env,`SELECT ${epochColumns} FROM site_twitch_connections WHERE site_id=? AND (${a.sql})`,site,...a.values).first<CredentialEpoch>();
 if(!result)throw err("AUTHORIZATION_FAILED");
 return result;
}
function scopeSet(raw:string):string|null{
 try{const parsed=JSON.parse(raw);return Array.isArray(parsed)&&parsed.every(x=>typeof x==="string")?JSON.stringify([...new Set(parsed)].sort()):null;}catch{return null;}
}
function expectedOwner(o:Owner,expected?:string){if(expected!==undefined&&o.broadcaster_id!==expected)throw err("CONFLICT");}
async function freshOwner(env:Env,site:string,actor:AutoModReviewActor,o:Owner,ports:AutoModReviewPorts){
 if(!allowed(o))throw err("SCOPE_REQUIRED");
 const before=await authorizedOwner(env,site,actor);
 if(!allowed(before)||before.id!==o.id||before.broadcaster_id!==o.broadcaster_id)throw err("AUTHORIZATION_FAILED");
 let token:string;
 try{token=await (ports.ownerToken??((e,s,u,c)=>getValidTwitchAccessToken(e,s,u,c,{forceValidation:true})))(env,site,actor.userId,o.id);}
 catch{throw err("AUTHORIZATION_FAILED");}
 const current=await authorizedOwner(env,site,actor);
 if(!allowed(current)||current.id!==o.id||current.broadcaster_id!==o.broadcaster_id||!scopeSet(o.scopes_json)||scopeSet(current.scopes_json)!==scopeSet(o.scopes_json)||!token||
 current.refresh_lock_token!==null||!Number.isFinite(Date.parse(current.access_token_expires_at))||Date.parse(current.access_token_expires_at)<=Date.now())throw err("AUTHORIZATION_FAILED");
 // OAuth refresh may legitimately rotate the token while validating it, but
 // never replace that validated token with a subsequently rebound credential.
 try{if(await decryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY!,current.access_token_ciphertext,current.access_token_iv)!==token)throw Error();}
 catch{throw err("AUTHORIZATION_FAILED");}
 return {token,epoch:current};
}
async function assertEpoch(env:Env,site:string,actor:AutoModReviewActor,e:CredentialEpoch,extra="1=1",values:unknown[]=[]){
 const gate=epochGate(env,site,actor,e);
 if(!await stmt(env,`SELECT 1 AS authorized WHERE ${gate.sql} AND (${extra})`,...gate.values,...values).first())throw err("AUTHORIZATION_FAILED");
}
const exactSub=(s:Sub)=>({sql:`EXISTS(SELECT 1 FROM ${SUBS} WHERE site_id=? AND event_type=? AND connection_id=? AND broadcaster_id=? AND generation=? AND callback=? AND status=? AND provider_subscription_id IS ? AND updated_at_ms=?)`,
 values:[s.site_id,s.event_type,s.connection_id,s.broadcaster_id,s.generation,s.callback,s.status,s.provider_subscription_id,s.updated_at_ms]});
async function assertSub(env:Env,site:string,actor:AutoModReviewActor,e:CredentialEpoch,s:Sub){
 const exact=exactSub(s);await assertEpoch(env,site,actor,e,exact.sql,exact.values);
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

// The verified host must remain bound to this site at every signed receipt
// mutation, not just at initial route resolution (domain reassignment race).
function reviewHostGate(siteId:string,verifiedHostname?:string){
 return verifiedHostname?{sql:"EXISTS(SELECT 1 FROM site_domains WHERE hostname=? AND site_id=? AND status='verified' AND verified_at IS NOT NULL)",args:[verifiedHostname,siteId]}:{sql:"1=1",args:[]};
}
async function acceptReviewMessage(env:AutoModReviewEnv,e:Extract<VerifiedAutoModReviewEnvelope,{kind:"hold"|"update"}>,s:Sub,o:Owner,p:Pair|null,now:number,host:ReturnType<typeof reviewHostGate>){
 const update=e.kind==="update";
 // Signed updates may resolve a previous dispatch even if the hold subscription
 // was removed. Scope, update generation and exact event identity are still required.
 const updateStmt=update?stmt(env,`UPDATE OR IGNORE ${INBOX} SET state=?,sealed_text=NULL,sealed_iv=NULL,provider_updated_at_ms=?,last_update_delivery_id=?,decided_at_ms=?
 WHERE site_id=? AND connection_id=? AND broadcaster_id=? AND provider_message_id=? AND update_generation=? AND held_at_ms=?
 AND (provider_updated_at_ms IS NULL OR provider_updated_at_ms<?) AND ${ownerGate} AND ${host.sql}
 AND EXISTS(SELECT 1 FROM ${SUBS} WHERE site_id=? AND event_type=? AND generation=? AND status='enabled' AND provider_subscription_id=?)`,
 e.outcome,e.sentAtMs,e.deliveryId,now,e.siteId,s.connection_id,s.broadcaster_id,e.providerMessageId,e.generation,e.heldAtMs,e.sentAtMs,
 ...ownerArgs(e.siteId,o),...host.args,e.siteId,e.type,e.generation,e.subscriptionId):null;
 // A signed provider anomaly (held-time mismatch or conflicting delivery ID)
 // must never leave the matching message actionable even if the exact update
 // cannot be stored. Preserve only uncertainty, not the conflicting payload.
 const updateAnomaly=update?stmt(env,`UPDATE ${INBOX} SET state='uncertain',sealed_text=NULL,sealed_iv=NULL,decided_at_ms=?
 WHERE site_id=? AND connection_id=? AND broadcaster_id=? AND provider_message_id=? AND update_generation=? AND state IN ('pending','dispatching') AND ${ownerGate} AND ${host.sql}
 AND EXISTS(SELECT 1 FROM ${SUBS} WHERE site_id=? AND event_type=? AND generation=? AND status='enabled' AND provider_subscription_id=?)`,
 now,e.siteId,s.connection_id,s.broadcaster_id,e.providerMessageId,e.generation,...ownerArgs(e.siteId,o),...host.args,e.siteId,e.type,e.generation,e.subscriptionId):null;
 const updates=updateStmt&&updateAnomaly?[updateStmt,updateAnomaly]:[];
 if(!p||e.heldAtMs<Math.max(p.hold.enabled_at_ms!,p.update.enabled_at_ms!)||e.heldAtMs+REVIEW_TTL_MS<=now){if(updates.length)await env.DB.batch(updates);return;}
 const expires=Math.min(e.heldAtMs+REVIEW_TTL_MS,now+REVIEW_TTL_MS),reviewId=crypto.randomUUID();
 const b={siteId:e.siteId,reviewId,connectionId:o.id,broadcasterId:o.broadcaster_id,providerMessageId:e.providerMessageId,
 holdGeneration:p.hold.generation,updateGeneration:p.update.generation,heldAtMs:e.heldAtMs,expiresAtMs:expires};
 const cipher=update?null:await sealReviewText(env.TWITCH_TOKEN_ENCRYPTION_KEY!,b,e.messageText);
 const admission=stmt(env,`INSERT INTO ${INBOX}(site_id,review_id,connection_id,broadcaster_id,provider_message_id,hold_generation,update_generation,
 hold_delivery_id,last_update_delivery_id,held_at_ms,created_at_ms,review_expires_at_ms,retain_until_ms,reason,category,level,sealed_text,sealed_iv,state,provider_updated_at_ms,decided_at_ms)
 SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE ${ownerGate} AND ${host.sql} AND ${pairGate} AND ${capacityGate}
 AND EXISTS(SELECT 1 FROM ${SUBS} WHERE site_id=? AND event_type=? AND generation=? AND status='enabled' AND provider_subscription_id=? AND callback=?)
 ON CONFLICT DO NOTHING`,e.siteId,reviewId,o.id,o.broadcaster_id,e.providerMessageId,p.hold.generation,p.update.generation,update?null:e.deliveryId,
 update?e.deliveryId:null,e.heldAtMs,now,expires,now+REVIEW_RETENTION_MS,e.reason,e.category,e.level,cipher?.sealedText??null,cipher?.sealedIv??null,
 update?e.outcome:"pending",update?e.sentAtMs:null,update?now:null,...ownerArgs(e.siteId,o),...host.args,...pairArgs(e.siteId,o,p,now),...capArgs(e.siteId,now),e.siteId,e.type,e.generation,e.subscriptionId,e.callback);
 // If an update-before-hold tombstone couldn't be admitted, block decisions
 // and new holds for the entire review window. No stale message can become
 // reviewable once that window ends (including timestamp replay).
 const block=stmt(env,`UPDATE ${SUBS} SET blocked_until_ms=MAX(blocked_until_ms,?) WHERE site_id=? AND event_type=? AND generation=? AND status='enabled'
 AND ${host.sql} AND NOT EXISTS(SELECT 1 FROM ${INBOX} WHERE site_id=? AND provider_message_id=?)`,now+REVIEW_TTL_MS+30000,e.siteId,HOLD,p.hold.generation,...host.args,...duplicate(e.siteId,e.providerMessageId));
 await env.DB.batch([...updates,admission,block]);
}

export async function acceptVerifiedAutoModReview(env:AutoModReviewEnv,e:VerifiedAutoModReviewEnvelope,now=Date.now(),verifiedHostname?:string):Promise<{challenge?:string}>{
 if(!isVerifiedReviewEnvelope(e))throw err("INVALID_EVENT");
 requireEnabled(env,e.siteId);
 if(verifiedHostname&&new URL(e.callback).hostname!==verifiedHostname)throw err("INVALID_EVENT");
 const host=reviewHostGate(e.siteId,verifiedHostname);
 if(!await stmt(env,"SELECT 1 WHERE "+host.sql,...host.args).first())throw err("INVALID_EVENT");
 const s=await sub(env,e.siteId,e.type);
 if(!s||!isCurrent(s,e))throw err("INVALID_EVENT");
 if(e.kind==="revocation"){
  await env.DB.batch([stmt(env,`UPDATE ${SUBS} SET status='revoked',updated_at_ms=? WHERE site_id=? AND event_type=? AND generation=? AND provider_subscription_id=? AND status<>'deleting' AND ${host.sql}`,now,e.siteId,e.type,e.generation,e.subscriptionId,...host.args),
  scrub(env,s,`EXISTS(SELECT 1 FROM ${SUBS} WHERE site_id=? AND generation=? AND status='revoked') AND ${host.sql}`,e.siteId,e.generation,...host.args)]);return {};
 }
 const o=await owner(env,e.siteId);
 if(e.kind==="challenge"){
  if(!allowed(o)||!same(o,s)||!["registering","webhook_callback_verification_pending","enabled"].includes(s.status)||
    (s.status==="registering"&&s.updated_at_ms<now-RECONCILE_DELAY))throw err("INVALID_EVENT");
  const result=await stmt(env,`UPDATE ${SUBS} SET provider_subscription_id=?,status='enabled',updated_at_ms=?,enabled_at_ms=COALESCE(enabled_at_ms,?)
 WHERE site_id=? AND event_type=? AND generation=? AND connection_id=? AND broadcaster_id=? AND callback=?
 AND (provider_subscription_id IS NULL OR provider_subscription_id=?) AND status IN ('registering','webhook_callback_verification_pending','enabled') AND ${ownerGate} AND ${host.sql}`,
 e.subscriptionId,now,now,e.siteId,e.type,e.generation,o.id,o.broadcaster_id,e.callback,e.subscriptionId,...ownerArgs(e.siteId,o),...host.args).run();
 if(changes(result)!==1)throw err("INVALID_EVENT");return {challenge:e.challenge};
 }
 // Stale/disconnected grants are acknowledged and ignored; no plaintext is retained.
 if(s.status!=="enabled")return {};
 if(!allowed(o)||!same(o,s)){
  // An observed scope/connection gap means we may have missed an update.
  // Never reopen the same generation after reauthorization.
  await env.DB.batch([
   stmt(env,`UPDATE ${SUBS} SET status='revoked',updated_at_ms=? WHERE site_id=? AND connection_id=? AND broadcaster_id=? AND status IN ('registering','webhook_callback_verification_pending','enabled') AND NOT (${ownerGate}) AND ${host.sql}`,now,e.siteId,s.connection_id,s.broadcaster_id,e.siteId,s.connection_id,s.broadcaster_id,...host.args),
   stmt(env,`UPDATE ${INBOX} SET state='expired',sealed_text=NULL,sealed_iv=NULL WHERE site_id=? AND connection_id=? AND broadcaster_id=? AND state='pending' AND NOT (${ownerGate}) AND ${host.sql}`,
   e.siteId,s.connection_id,s.broadcaster_id,e.siteId,s.connection_id,s.broadcaster_id,...host.args)]);
  return {};
 }
 const rows=await subs(env,e.siteId),p=pair(rows,o,now,verifiedHostname);
 await acceptReviewMessage(env,e,s,o,p,now,host);return {};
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
async function findProvider(env:Env,s:Sub,ports:AutoModReviewPorts,token:string,guard:()=>Promise<void>){
 let cursor:string|undefined,seen=new Set<string>(),exact:{id:string;status:string}|null=null;
 for(let i=0;i<5;i++){
  const url=new URL(helix);
  if(s.provider_subscription_id)url.searchParams.set("subscription_id",s.provider_subscription_id);
  else url.searchParams.set("type",s.event_type);
  if(cursor)url.searchParams.set("after",cursor);
  await guard();const response=await provider(env,ports,token,"GET",url);if(response.status!==200)throw err("PROVIDER_UNCONFIRMED");
  const result=await providerList(response);await guard();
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
async function removeLocal(env:Env,s:Sub,gate={sql:"1=1",values:[] as unknown[]}){
 const exact=exactSub(s);
 const result=await env.DB.batch([scrub(env,s,`(${exact.sql}) AND (${gate.sql})`,...exact.values,...gate.values),
 stmt(env,`DELETE FROM ${SUBS} WHERE site_id=? AND generation=? AND (${exact.sql}) AND (${gate.sql})`,s.site_id,s.generation,...exact.values,...gate.values)]);
 return changes(result[1])===1;
}
export async function mutateAutoModReviewSubscription(env:AutoModReviewEnv,site:string,actor:AutoModReviewActor,origin:string,action:"subscribe"|"reconcile"|"unsubscribe",type:AutoModEventType,ports:AutoModReviewPorts={},expectedBroadcasterId?:string){
 requireEnabled(env,site);const user=actor.userId,now=nowOf(ports),o=await authorizedOwner(env,site,actor);
 expectedOwner(o,expectedBroadcasterId);
 if(!allowed(o))throw err("SCOPE_REQUIRED");
 const s=await sub(env,site,type);
 if(s&&!same(o,s))throw err("CONFLICT");
 const {epoch}=await freshOwner(env,site,actor,o,ports);
 const token=await app(env,ports);
 const safeStatus=async(generation:string|null,fallback:string)=>{
  // Serialize only an exact site/credential/session and registration snapshot.
  const finalGate=epochGate(env,site,actor,epoch);
  const result=await stmt(env,`SELECT (SELECT status FROM ${SUBS} WHERE site_id=? AND event_type=? AND connection_id=? AND broadcaster_id=? AND generation=?) AS status,
  EXISTS(SELECT 1 FROM ${SUBS} WHERE site_id=? AND event_type=? AND (connection_id<>? OR broadcaster_id<>? OR generation<>?)) AS replaced
  WHERE ${finalGate.sql}`,site,type,o.id,o.broadcaster_id,generation,site,type,o.id,o.broadcaster_id,generation,...finalGate.values).first<{status:string|null;replaced:number}>();
  if(!result)throw err("AUTHORIZATION_FAILED");
  if(result.replaced)throw err("CONFLICT");
  return {type,status:result.status??fallback};
 };
 if(action==="subscribe"){
  if(s)throw err("SUBSCRIPTION_EXISTS");
  const generation=crypto.randomUUID(),callback=reviewCallback(origin,generation),secret=await deriveTwitchAutoModReviewSecret(env,site,type,generation);
  const gate=epochGate(env,site,actor,epoch);
  const reserved=await env.DB.batch([stmt(env,`INSERT INTO ${SUBS}(site_id,event_type,connection_id,broadcaster_id,generation,callback,status,updated_at_ms)
 SELECT ?,?,?,?,?,?,'registering',? WHERE ${gate.sql} ON CONFLICT DO NOTHING`,site,type,o.id,o.broadcaster_id,generation,callback,now,...gate.values),
  stmt(env,`INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,'twitch.automod_review.subscribe','twitch_automod_review_subscription',?,?
   WHERE EXISTS(SELECT 1 FROM ${SUBS} WHERE site_id=? AND generation=? AND status='registering')`,crypto.randomUUID(),user,generation,JSON.stringify({type}),site,generation)]);
  if(changes(reserved[0])!==1||changes(reserved[1])!==1)throw err("SUBSCRIPTION_EXISTS");
  await assertEpoch(env,site,actor,epoch,`EXISTS(SELECT 1 FROM ${SUBS} WHERE site_id=? AND event_type=? AND connection_id=? AND broadcaster_id=? AND generation=? AND callback=? AND status='registering' AND provider_subscription_id IS NULL)`,[site,type,o.id,o.broadcaster_id,generation,callback]);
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
  }catch{
   await stmt(env,`UPDATE ${SUBS} SET status='uncertain',updated_at_ms=? WHERE site_id=? AND generation=? AND status='registering'`,nowOf(ports),site,generation).run();
  }
  return safeStatus(generation,"uncertain");
 }
 if(!s)throw err("SUBSCRIPTION_NOT_FOUND");
 if(reviewCallback(origin,s.generation)!==s.callback)throw err("INVALID_EVENT");
 if(["registering","deleting","uncertain"].includes(s.status)&&now-s.updated_at_ms<RECONCILE_DELAY)throw err("RECONCILE_LATER");
 const remote=await findProvider(env,s,ports,token,()=>assertSub(env,site,actor,epoch,s));
 if(action==="reconcile"){
  if(!remote){if(!await removeLocal(env,s,epochGate(env,site,actor,epoch)))throw err("CONFLICT");return safeStatus(s.generation,"not_registered");}
  const status=s.status==="deleting"||s.status==="revoked"?"revoked":providerStatus(remote.status);
  // A GET is authoritative for exact registration, but cannot undo a revocation
  // or interrupted deletion; that row remains locked until deliberate cleanup.
  const currentGate=epochGate(env,site,actor,epoch),exact=exactSub(s);
  const result=await env.DB.batch([stmt(env,`UPDATE ${SUBS} SET provider_subscription_id=?,status=?,updated_at_ms=?,enabled_at_ms=CASE WHEN ?='enabled' THEN COALESCE(enabled_at_ms,?) ELSE enabled_at_ms END WHERE site_id=? AND generation=? AND (${exact.sql}) AND (${currentGate.sql})`,
  remote.id,status,now,status,now,site,s.generation,...exact.values,...currentGate.values),
  scrub(env,s,`changes()=1 AND EXISTS(SELECT 1 FROM ${SUBS} WHERE site_id=? AND generation=? AND status='revoked')`,site,s.generation)]);
  if(changes(result[0])!==1)throw err("CONFLICT");
  return safeStatus(s.generation,"not_registered");
 }
 // Do not retry an uncertain DELETE. A second explicit action is permitted
 // only after an exact provider GET proves the same registration still exists.
 const claimGate=epochGate(env,site,actor,epoch),exact=exactSub(s);
 const claimed=await env.DB.batch([stmt(env,`UPDATE ${SUBS} SET provider_subscription_id=COALESCE(provider_subscription_id,?),status='deleting',updated_at_ms=? WHERE site_id=? AND generation=? AND (${exact.sql}) AND (${claimGate.sql})`,remote?.id??null,now,site,s.generation,...exact.values,...claimGate.values),
 stmt(env,`INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,'twitch.automod_review.unsubscribe','twitch_automod_review_subscription',?,?
 WHERE changes()=1 AND EXISTS(SELECT 1 FROM ${SUBS} WHERE site_id=? AND generation=? AND status='deleting' AND updated_at_ms=?)`,
 crypto.randomUUID(),user,s.generation,JSON.stringify({type}),site,s.generation,now),
 scrub(env,s,`changes()=1 AND EXISTS(SELECT 1 FROM ${SUBS} WHERE site_id=? AND generation=? AND status='deleting')`,site,s.generation)]);
 if(changes(claimed[0])!==1||changes(claimed[1])!==1)throw err("CONFLICT");
 const deleting={...s,provider_subscription_id:s.provider_subscription_id??remote?.id??null,status:"deleting",updated_at_ms:now};
 await assertSub(env,site,actor,epoch,deleting);
 try{
  if(remote){const url=new URL(helix);url.searchParams.set("id",remote.id);const r=await provider(env,ports,token,"DELETE",url);if(r.status!==204&&r.status!==404)throw err("PROVIDER_UNCONFIRMED");}
  // Completion of the dispatched provider effect is internal evidence, not
  // a second discretionary administrator mutation.
  if(!await removeLocal(env,deleting,remote?undefined:epochGate(env,site,actor,epoch)))throw err("PROVIDER_UNCONFIRMED");
 }catch{return safeStatus(s.generation,"deleting");}
 return safeStatus(s.generation,"not_registered");
}

// Two equivalent bounded SQLite snapshots bracket asynchronous decryption.
 // The final query proves the same session, current connection, subscription
 // generations and exact held rows; no stale plaintext survives logout, a
 // signed update, a scope change or reconnect during decryption.
const jsonRow=(fields:string)=>`json_object(${fields.split(",").map(f=>"'"+f+"',"+f).join(",")})`;
const subFields="site_id,event_type,connection_id,broadcaster_id,provider_subscription_id,generation,callback,status,updated_at_ms,enabled_at_ms,blocked_until_ms";
const inboxFields="site_id,review_id,connection_id,broadcaster_id,provider_message_id,hold_generation,update_generation,held_at_ms,review_expires_at_ms,state,reason,category,level,sealed_text,sealed_iv,decision_action,decision_started_at_ms,decision_nonce";
async function readSnapshot(env:Env,site:string,actor:AutoModReviewActor,now:number){
 const a=actorGate(env,site,actor);
 const result=await stmt(env,`WITH c AS (SELECT ${epochColumns} FROM site_twitch_connections WHERE site_id=?),
 s AS (SELECT ${subFields} FROM ${SUBS} WHERE site_id=? ORDER BY event_type),
 i AS (SELECT ${inboxFields} FROM ${INBOX} WHERE site_id=? AND connection_id=(SELECT id FROM c)
 AND broadcaster_id=(SELECT broadcaster_id FROM c) AND retain_until_ms>? ORDER BY (state='pending' AND review_expires_at_ms>?) DESC,created_at_ms DESC,review_id LIMIT 50)
 SELECT (SELECT ${jsonRow(epochColumns)} FROM c) AS ownerJson,
 (SELECT json_group_array(${jsonRow(subFields)}) FROM s) AS subJson,
 (SELECT json_group_array(${jsonRow(inboxFields)}) FROM i) AS inboxJson WHERE ${a.sql}`,site,site,site,now,now,...a.values)
 .first<{ownerJson:string|null;subJson:string;inboxJson:string}>();
 if(!result)throw err("AUTHORIZATION_FAILED");
 return result;
}
export async function readAutoModReview(env:AutoModReviewEnv,site:string,actor:AutoModReviewActor,now=Date.now(),clock=()=>now){
 const configured=autoModReviewEnabled(env)&&SAFE_SITE.test(site);
 if(!configured){
  const a=actorGate(env,site,actor);
  if(!await stmt(env,"SELECT 1 WHERE "+a.sql,...a.values).first())throw err("AUTHORIZATION_FAILED");
  return {configured:false,broadcasterId:null,scopeAvailable:false,canReview:false,blockedUntilMs:0,subscriptions:[],items:[]};
 }
 const snapshot=await readSnapshot(env,site,actor,now),verify=async()=>{
  const latest=await readSnapshot(env,site,actor,clock());
  if(latest.ownerJson!==snapshot.ownerJson||latest.subJson!==snapshot.subJson||latest.inboxJson!==snapshot.inboxJson)throw err("CONFLICT");
 };
 const o=snapshot.ownerJson?JSON.parse(snapshot.ownerJson) as Owner:null,rows=JSON.parse(snapshot.subJson) as Sub[],p=pair(rows,o,now,actor.verifiedHostname),scopeAvailable=allowed(o);
 const subscriptions=TWITCH_AUTOMOD_REVIEW_TYPES.map(type=>{const s=rows.find(x=>x.event_type===type);const local=s&&(!actor.verifiedHostname||s.callback.startsWith("https://"+actor.verifiedHostname+"/"));return {type,status:s?(local?s.status:"other_host"):"not_registered",updatedAtMs:local?s.updated_at_ms:null};});
 const blockedUntilMs=Math.max(0,...rows.map(x=>x.blocked_until_ms));
 const broadcasterId=o?.status==="connected"&&USER_ID.test(o.broadcaster_id)?o.broadcaster_id:null;
 if(!scopeAvailable){await verify();return {configured,broadcasterId,scopeAvailable,canReview:false,blockedUntilMs,subscriptions,items:[]};}
 const items=await Promise.all((JSON.parse(snapshot.inboxJson) as Inbox[]).map(async i=>{
  const status=i.state==="pending"&&(i.review_expires_at_ms<=now||!p||!belongs(i,o,p))?"expired":i.state==="dispatching"&&(i.decision_started_at_ms??0)<now-30000?"uncertain":i.state;
  let text:string|undefined;
  if(status==="pending"&&i.sealed_text&&i.sealed_iv)try{text=await openReviewText(env.TWITCH_TOKEN_ENCRYPTION_KEY!,binding(i),i.sealed_text,i.sealed_iv);}catch{/* integrity failure: never expose or dispatch */}
  return {reviewId:i.review_id,status,heldAtMs:i.held_at_ms,expiresAtMs:i.review_expires_at_ms,reason:i.reason,category:i.category,level:i.level,canDecide:text!==undefined,
  ...(text===undefined?{}:{text}),...(i.decision_action?{decision:i.decision_action}:{})};
 }));
 if(items.some(i=>i.text!==undefined&&i.expiresAtMs<=clock()))throw err("CONFLICT");
 await verify();return {configured,broadcasterId,scopeAvailable,canReview:!!p,blockedUntilMs,subscriptions,items};
}
async function inbox(env:Env,site:string,id:string){return stmt(env,`SELECT * FROM ${INBOX} WHERE site_id=? AND review_id=?`,site,id).first<Inbox>();}
export async function decideAutoModReview(env:AutoModReviewEnv,site:string,actor:AutoModReviewActor,reviewId:string,decision:"ALLOW"|"DENY",ports:AutoModReviewPorts={},expectedBroadcasterId?:string){
 const user=actor.userId;requireEnabled(env,site);if(!GENERATION.test(reviewId)||!["ALLOW","DENY"].includes(decision))throw err("INVALID_REQUEST");
 const o=await authorizedOwner(env,site,actor);expectedOwner(o,expectedBroadcasterId);if(!allowed(o))throw err("SCOPE_REQUIRED");
 let now=nowOf(ports),p=pair(await subs(env,site),o,now,actor.verifiedHostname),i=await inbox(env,site,reviewId);
 if(!p||!i||!belongs(i,o,p)||i.state!=="pending"||i.review_expires_at_ms<=now||!i.sealed_text||!i.sealed_iv)throw err("CONFLICT");
 try{await openReviewText(env.TWITCH_TOKEN_ENCRYPTION_KEY!,binding(i),i.sealed_text,i.sealed_iv);}catch{throw err("CONFLICT");}
 const {token,epoch}=await freshOwner(env,site,actor,o,ports);now=nowOf(ports);const gate=epochGate(env,site,actor,epoch);
 const nonce=crypto.randomUUID();
 const claimed=await env.DB.batch([stmt(env,`UPDATE ${INBOX} SET state='dispatching',sealed_text=NULL,sealed_iv=NULL,decision_action=?,decision_actor_id=?,decision_started_at_ms=?,decision_nonce=?
 WHERE site_id=? AND review_id=? AND connection_id=? AND broadcaster_id=? AND hold_generation=? AND update_generation=? AND state='pending' AND review_expires_at_ms>?
 AND sealed_text=? AND sealed_iv=? AND ${gate.sql} AND ${pairGate}`,decision,user,now,nonce,site,reviewId,o.id,o.broadcaster_id,p.hold.generation,p.update.generation,
 now,i.sealed_text,i.sealed_iv,...gate.values,...pairArgs(site,o,p,now)),
 stmt(env,`INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,'twitch.automod_review.decide','twitch_automod_review',?,?
 WHERE EXISTS(SELECT 1 FROM ${INBOX} WHERE site_id=? AND review_id=? AND decision_nonce=? AND state='dispatching')`,crypto.randomUUID(),user,reviewId,JSON.stringify({decision}),site,reviewId,nonce)]);
 if(changes(claimed[0])!==1||changes(claimed[1])!==1)throw err("CONFLICT");
 let status="rejected";
 // Recheck local grant, both generations, freshness and signed update race
 // immediately before the one-shot provider call.
 now=nowOf(ports);const dispatchGate=epochGate(env,site,actor,epoch);const ready=await stmt(env,`SELECT provider_message_id FROM ${INBOX} WHERE site_id=? AND review_id=? AND decision_nonce=? AND state='dispatching' AND review_expires_at_ms>?
 AND ${dispatchGate.sql} AND ${pairGate}`,site,reviewId,nonce,now,...dispatchGate.values,...pairArgs(site,o,p,now)).first<{provider_message_id:string}>();
 if(ready&&ready.provider_message_id===i.provider_message_id&&AUTO_MOD_ID.test(ready.provider_message_id)){
  try{await (ports.manage??manageTwitchHeldAutoModMessage)({clientId:env.TWITCH_CLIENT_ID!,accessToken:token,broadcasterId:o.broadcaster_id,moderatorId:o.broadcaster_id,
   held:{broadcasterId:o.broadcaster_id,moderatorId:o.broadcaster_id,messageId:i.provider_message_id},action:decision});status=decision==="ALLOW"?"approved":"denied";}
  catch(cause){const code=cause instanceof Error?cause.message:"";status=/^TWITCH_MODERATION_EXTRA_(AUTHORIZATION_FAILED|FORBIDDEN|NOT_FOUND|CONFLICT|RATE_LIMITED|PROVIDER_REJECTED|INVALID_REQUEST)$/.test(code)?"rejected":"uncertain";}
 }
 await stmt(env,`UPDATE ${INBOX} SET state=?,decided_at_ms=? WHERE site_id=? AND review_id=? AND decision_nonce=? AND state='dispatching'`,status,nowOf(ports),site,reviewId,nonce).run();
 const finalGate=epochGate(env,site,actor,epoch);
 const result=await stmt(env,`SELECT state FROM ${INBOX} WHERE site_id=? AND review_id=? AND decision_nonce=? AND (${finalGate.sql})`,site,reviewId,nonce,...finalGate.values).first<{state:string}>();
 if(!result)throw err("AUTHORIZATION_FAILED");
 return {reviewId,status:result.state};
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
