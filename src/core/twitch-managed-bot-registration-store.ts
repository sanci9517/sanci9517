import {managedLifecycleStoreFence,type ManagedLifecycleActor,type ManagedLifecycleFenceEnv} from "./twitch-managed-bot-admin-authorization";
import { readManagedVerifiedEpochPair } from "./twitch-managed-bot-registration-recovery.ts";
/**
 * Manual-only candidate 0054/0055. D1 storage for the managed bot registration
 * planner, not a route or live registration transport. All callers must be
 * authenticated/authorized separately. Never expose this to browser input.
 */
import type { Env } from "../types/env.ts";
import {
  prepareManagedRegistration, prepareManagedRegistrationSubmit, recordManagedRegistrationObservation,
  acceptManagedRegistrationChallenge, markManagedRegistrationUncertain,
  type ManagedRegistrationRecord, type ManagedRegistrationSnapshot, type ManagedRegistrationGrant,
  type ManagedRegistrationObservation, type ManagedRegistrationSubmit, type ManagedRegistrationChallenge
} from "./twitch-managed-bot-registration.ts";
import {isCorrelatedManagedChallenge,isCorrelatedManagedRevocation,managedTwitchChallengeResponse,type CorrelatedManagedChallenge,type CorrelatedManagedRevocation} from "./twitch-managed-bot-eventsub-correlation.ts";
import type { VerifiedTwitchChatbotEventSub } from "./twitch-chatbot-eventsub.ts";

type DB=Env["DB"];
type Outcome=ReturnType<typeof prepareManagedRegistration>|Readonly<{ok:false;code:"storage_conflict"|"storage_unavailable"}>;
type StorageFailure=Extract<Outcome,{ok:false}>;
const bad=<C extends StorageFailure["code"]>(code:C):Readonly<{ok:false;code:C}>=>Object.freeze({ok:false,code});
const SITE=/^[A-Za-z0-9_-]{1,128}$/u;
const ATTEMPT=/^[A-Za-z0-9_-]{32,128}$/u;
const EPOCH=/^[0-9a-f]{32}$/u;
const safeId=(value:unknown,re=SITE):value is string=>typeof value==="string"&&re.test(value);
const safeMs=(value:unknown):value is number=>typeof value==="number"&&Number.isSafeInteger(value)&&value>=0;
const epoch=(value:unknown):value is string=>typeof value==="string"&&/^[1-9]\d{0,15}$/u.test(value)&&Number.isSafeInteger(Number(value));
const RECORD_COLUMNS="attempt_id AS attemptId,site_id AS siteId,channel_connection_id AS channelConnectionId,channel_user_id AS channelUserId,channel_generation AS channelGeneration,operator_generation AS operatorGeneration,bot_user_id AS botUserId,client_id AS clientId,callback,version,state,created_at_ms AS createdAtMs,expires_at_ms AS expiresAtMs,updated_at_ms AS updatedAtMs,subscription_id AS subscriptionId,1 AS schema";
type ReadResult=Readonly<{ok:true;record:ManagedRegistrationRecord|null}>|Readonly<{ok:false;code:"invalid"|"storage_unavailable"}>;
function readResult(record:ManagedRegistrationRecord|null):ReadResult {
  return Object.freeze({ok:true,record:record===null?null:Object.freeze({...record})});
}
const VALID_SITE=(siteId:unknown):siteId is string=>safeId(siteId);
/** Site-scoped immutable record, including historical or uncertain attempts. */
export async function readManagedRegistrationAttempt(db:DB,siteId:string,attemptId:string):Promise<ReadResult>{
  if(!VALID_SITE(siteId)||!safeId(attemptId,ATTEMPT))return bad("invalid");
  try{
    const r=await db.prepare("SELECT "+RECORD_COLUMNS+" FROM twitch_managed_bot_registrations WHERE site_id=? AND attempt_id=?").bind(siteId,attemptId).first<ManagedRegistrationRecord>();
    return readResult(r);
  }catch{return bad("storage_unavailable");}
}
export async function readCurrentManagedRegistration(db:DB,siteId:string):Promise<ReadResult>{
  if(!VALID_SITE(siteId))return bad("invalid");
  try{
    const r=await db.prepare("SELECT "+RECORD_COLUMNS+" FROM twitch_managed_bot_registrations WHERE site_id=? AND state NOT IN ('cancelled','revoked')").bind(siteId).first<ManagedRegistrationRecord>();
    return readResult(r);
  }catch{return bad("storage_unavailable");}
}
/** Internal ingress candidate, NOT tenant authorization. 0054's partial
 * unique pair index bounds the read, even when every site uses one callback
 * and shared bot. Never try other tenants/secrets if the candidate is absent,
 * ambiguous or fails signature verification. The caller must authenticate
 * the exact tuple and retain all existing mutation/dispatch fences. */
export async function readManagedRegistrationIngressCandidate(db:DB,input:{clientId:string;channelUserId:string;botUserId:string;callback:string}):Promise<ReadResult>{
  if(!input||!safeId(input.clientId)||!safeId(input.channelUserId,/^\d{1,32}$/u)||!safeId(input.botUserId,/^\d{1,32}$/u)||
    input.channelUserId===input.botUserId||typeof input.callback!=="string"||input.callback.length>2048)return bad("invalid");
  try{
    const rows=await db.prepare("SELECT "+RECORD_COLUMNS+" FROM twitch_managed_bot_registrations WHERE client_id=? AND channel_user_id=? AND bot_user_id=? AND state NOT IN ('cancelled','revoked') LIMIT 2")
      .bind(input.clientId,input.channelUserId,input.botUserId).all<ManagedRegistrationRecord>();
    if(!Array.isArray(rows.results)||rows.results.length>1)return bad("storage_unavailable");
    const r=rows.results[0];
    if(!r)return readResult(null);
    if(!validPersisted(r)||r.clientId!==input.clientId||r.channelUserId!==input.channelUserId||r.botUserId!==input.botUserId||r.callback!==input.callback||r.state==="cancelled"||r.state==="revoked")return bad("invalid");
    return readResult(r);
  }catch{return bad("storage_unavailable");}
}
type ChannelSnapshot=Readonly<{connectionId:string;channelUserId:string;generation:string;status:string;conflict:number}>;
/** Read-only, credential-free channel state. The operator generation and
 * provider grants are obtained from trusted operator/validation services. */
export async function readManagedRegistrationChannel(db:DB,siteId:string):Promise<Readonly<{ok:true;channel:ChannelSnapshot|null}>|Readonly<{ok:false;code:"invalid"|"storage_unavailable"}>>{
  if(!VALID_SITE(siteId))return Object.freeze({ok:false,code:"invalid"});
  try{
    const row=await db.prepare(`SELECT t.id AS connectionId,t.broadcaster_id AS channelUserId,g.generation,t.status,
      CASE WHEN EXISTS(SELECT 1 FROM bot_connections b WHERE b.site_id=t.site_id AND b.status<>'revoked')
      OR EXISTS(SELECT 1 FROM chatbot_subscriptions s WHERE s.site_id=t.site_id) THEN 1 ELSE 0 END AS conflict
      FROM site_twitch_connections t JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id
      WHERE t.site_id=? AND EXISTS(SELECT 1 FROM sites WHERE id=t.site_id AND status='active')`).bind(siteId).first<ChannelSnapshot>();
    return Object.freeze({ok:true,channel:row===null?null:Object.freeze({...row})});
  }catch{return Object.freeze({ok:false,code:"storage_unavailable"});}
}
// All normal provider-effect transitions are fenced by current durable tenant
// and operator generation, same app/bot, ready status, valid future grant and
// absence of legacy bindings. Legacy routes must eventually reciprocate the
// guard (not changed here); do not enable live managed registration before then.
// SQLite's immediate write lock makes these checks part of the same mutation.
const LIVE_FENCE=`EXISTS(SELECT 1 FROM site_twitch_connections t
  JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id
  WHERE t.site_id=? AND t.id=? AND t.broadcaster_id=? AND g.generation=? AND t.status='connected'
    AND EXISTS(SELECT 1 FROM sites WHERE id=t.site_id AND status='active')
    AND t.refresh_lock_token IS NULL
    AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0
    AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>?
    AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot')
    AND NOT EXISTS(SELECT 1 FROM bot_connections b WHERE b.site_id=t.site_id AND b.status<>'revoked')
    AND NOT EXISTS(SELECT 1 FROM chatbot_subscriptions s WHERE s.site_id=t.site_id))
  AND EXISTS(SELECT 1 FROM twitch_managed_bot_operator_grant o
  WHERE o.id=1 AND o.generation=? AND o.client_id=? AND o.bot_user_id=? AND o.status='ready'
  AND o.verified_at<=? AND o.next_validation_due_at>? AND o.expires_at>?)`;
function liveValues(r:ManagedRegistrationRecord,now:number) {
  return [r.siteId,r.channelConnectionId,r.channelUserId,r.channelGeneration,Math.ceil((now+60000)/1000),Number(r.operatorGeneration),r.clientId,r.botUserId,now,now,now+60000] as const;
}
function validPersisted(r:ManagedRegistrationRecord):boolean {
  return !!r&&r.schema===1&&VALID_SITE(r.siteId)&&safeId(r.attemptId,ATTEMPT)&&safeId(r.channelGeneration,EPOCH)&&epoch(r.operatorGeneration)&&safeMs(r.version)&&r.version>=1&&safeMs(r.createdAtMs)&&safeMs(r.expiresAtMs)&&r.expiresAtMs===r.createdAtMs+120000&&safeMs(r.updatedAtMs)&&r.updatedAtMs>=r.createdAtMs&&r.updatedAtMs<=Number.MAX_SAFE_INTEGER-60000;
}
async function mutate(db:DB,r:ManagedRegistrationRecord,next:ManagedRegistrationRecord,requireLiveFence:boolean,actor?:ManagedLifecycleActor,authorizationEnv?:ManagedLifecycleFenceEnv):Promise<Outcome>{
  if(!validPersisted(r)||!validPersisted(next))return bad("invalid");
  try{
    const authorization=managedLifecycleStoreFence(r.siteId,actor,next.updatedAtMs,authorizationEnv);
    const result=await db.prepare(`UPDATE twitch_managed_bot_registrations SET version=?,state=?,subscription_id=?,updated_at_ms=?
      WHERE site_id=? AND attempt_id=? AND version=? AND state=? AND subscription_id IS ?
      AND channel_connection_id=? AND channel_user_id=? AND channel_generation=? AND operator_generation=? AND bot_user_id=? AND client_id=? AND callback=?
      AND created_at_ms=? AND expires_at_ms=? AND updated_at_ms=?`+(requireLiveFence?" AND "+LIVE_FENCE:"")+" AND "+authorization.sql)
      .bind(next.version,next.state,next.subscriptionId,next.updatedAtMs,r.siteId,r.attemptId,r.version,r.state,r.subscriptionId,r.channelConnectionId,r.channelUserId,r.channelGeneration,r.operatorGeneration,r.botUserId,r.clientId,r.callback,r.createdAtMs,r.expiresAtMs,r.updatedAtMs,...(requireLiveFence?liveValues(r,next.updatedAtMs):[]),...authorization.values).run();
    return result.meta.changes===1?Object.freeze({ok:true,record:next}):bad("storage_conflict");
  }catch{return bad("storage_unavailable");}
}
/** Perform the exact plan and atomically reserve. Only a true insert permits
 * subsequent submission; unique collisions must not be retried automatically. */
export async function reserveManagedRegistration(db:DB,s:ManagedRegistrationSnapshot,g:ManagedRegistrationGrant,attemptId:string,now=Date.now(),actor?:ManagedLifecycleActor,authorizationEnv?:ManagedLifecycleFenceEnv):Promise<Outcome>{
  const plan=prepareManagedRegistration(s,g,attemptId,now);if(!plan.ok)return plan;
  const r=plan.record;if(!validPersisted(r))return bad("invalid");
  try{
    const authorization=managedLifecycleStoreFence(r.siteId,actor,now,authorizationEnv);
    const result=await db.prepare(`INSERT INTO twitch_managed_bot_registrations(attempt_id,site_id,channel_connection_id,channel_user_id,channel_generation,operator_generation,bot_user_id,client_id,callback,version,state,created_at_ms,expires_at_ms,updated_at_ms,subscription_id)
      SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE `+LIVE_FENCE+" AND "+authorization.sql+" ON CONFLICT DO NOTHING")
      .bind(r.attemptId,r.siteId,r.channelConnectionId,r.channelUserId,r.channelGeneration,r.operatorGeneration,r.botUserId,r.clientId,r.callback,r.version,r.state,r.createdAtMs,r.expiresAtMs,r.updatedAtMs,r.subscriptionId,...liveValues(r,now),...authorization.values).run();
    return result.meta.changes===1?plan:bad("storage_conflict");
  }catch{return bad("storage_unavailable");}
}
type StoreSubmit=ManagedRegistrationSubmit|StorageFailure;
/** Only the winner of the complete CAS receives the single POST intent. */
export async function submitManagedRegistration(db:DB,r:ManagedRegistrationRecord,s:ManagedRegistrationSnapshot,g:ManagedRegistrationGrant,now=Date.now(),actor?:ManagedLifecycleActor,authorizationEnv?:ManagedLifecycleFenceEnv):Promise<StoreSubmit>{
  const plan=prepareManagedRegistrationSubmit(r,s,g,now);if(!plan.ok)return plan;
  const write=await mutate(db,r,plan.record,true,actor,authorizationEnv);return write.ok?plan:write;
}
export async function persistManagedRegistrationObservation(db:DB,r:ManagedRegistrationRecord,s:ManagedRegistrationSnapshot,o:ManagedRegistrationObservation,now=Date.now()):Promise<Outcome>{
  const plan=recordManagedRegistrationObservation(r,s,o,now);return plan.ok?mutate(db,r,plan.record,true):plan;
}
type StoreChallenge=ManagedRegistrationChallenge|StorageFailure;
/** The verified plaintext challenge is returned only to the winning write.
 * Never serve an early unbound challenge or an uncommitted acknowledgement. */
export async function persistManagedRegistrationChallenge(db:DB,r:ManagedRegistrationRecord,s:ManagedRegistrationSnapshot,event:VerifiedTwitchChatbotEventSub,now=Date.now()):Promise<StoreChallenge>{
  const plan=acceptManagedRegistrationChallenge(r,s,event,now);if(!plan.ok)return plan;
  const write=await mutate(db,r,plan.record,true);return write.ok?plan:write;
}
/** Freezing an ambiguous submission is safe even if a credential has since
 * drifted. Do not clear the uniqueness blocker automatically. */
export async function freezeManagedRegistration(db:DB,r:ManagedRegistrationRecord,now=Date.now()):Promise<Outcome>{
  const plan=markManagedRegistrationUncertain(r,now);return plan.ok?mutate(db,r,plan.record,false):plan;
}
/** Only pre-dispatch, expired reservations may be cancelled automatically.
 * Submitted/unknown/provider-bound attempts require separate reconciliation. */
export async function cancelExpiredManagedReservation(db:DB,r:ManagedRegistrationRecord,now=Date.now(),actor?:ManagedLifecycleActor,authorizationEnv?:ManagedLifecycleFenceEnv):Promise<Outcome>{
  if(!validPersisted(r)||!safeMs(now))return bad("invalid");
  if(r.state!=="reserved"||r.subscriptionId!==null)return bad("state_conflict");
  if(now<r.expiresAtMs)return bad("stale");
  const next:ManagedRegistrationRecord=Object.freeze({schema:1,attemptId:r.attemptId,siteId:r.siteId,channelConnectionId:r.channelConnectionId,channelUserId:r.channelUserId,channelGeneration:r.channelGeneration,operatorGeneration:r.operatorGeneration,botUserId:r.botUserId,clientId:r.clientId,callback:r.callback,createdAtMs:r.createdAtMs,expiresAtMs:r.expiresAtMs,subscriptionId:null,state:"cancelled",version:r.version+1,updatedAtMs:now});
  return mutate(db,r,next,false,actor,authorizationEnv);
}

// Candidate 0057 correlation ledger. Proof insertion is fenced against the
// complete registration record and live grants; immutable proof identity is
// independent of whether the create response or webhook arrives first.
const EXACT_RECORD=`EXISTS(SELECT 1 FROM twitch_managed_bot_registrations r
  WHERE r.site_id=? AND r.attempt_id=? AND r.version=? AND r.state=? AND r.subscription_id IS ?
    AND r.channel_connection_id=? AND r.channel_user_id=? AND r.channel_generation=? AND r.operator_generation=?
    AND r.bot_user_id=? AND r.client_id=? AND r.callback=? AND r.created_at_ms=? AND r.expires_at_ms=? AND r.updated_at_ms=?)`;
function exactRecordValues(r:ManagedRegistrationRecord){
 return [r.siteId,r.attemptId,r.version,r.state,r.subscriptionId,r.channelConnectionId,r.channelUserId,r.channelGeneration,r.operatorGeneration,r.botUserId,r.clientId,r.callback,r.createdAtMs,r.expiresAtMs,r.updatedAtMs] as const;
}
/** Last pre-provider POST fence, after app-token acquisition. No new
 * reservation is created and a changed connection cannot be dispatched. */
export async function managedRegistrationSubmitStillCurrent(db:DB,r:ManagedRegistrationRecord,now=Date.now(),actor?:ManagedLifecycleActor,authorizationEnv?:ManagedLifecycleFenceEnv):Promise<boolean>{
 if(!validPersisted(r)||!safeMs(now)||r.state!=="submitted"||now<r.updatedAtMs||now>=r.expiresAtMs)return false;
 try{
  const authorization=managedLifecycleStoreFence(r.siteId,actor,now,authorizationEnv);
  return Boolean(await db.prepare("SELECT 1 WHERE "+EXACT_RECORD+" AND "+LIVE_FENCE+" AND "+authorization.sql).bind(...exactRecordValues(r),...liveValues(r,now),...authorization.values).first());
 }catch{return false;}
}
type Evidence=Readonly<{challengeSubscriptionId:string|null;revoked:boolean;conflict:boolean}>;
type EvidenceResult=Readonly<{ok:true;evidence:Evidence|null}>|Readonly<{ok:false;code:"invalid"|"storage_unavailable"}>;
export async function readManagedRegistrationCorrelation(db:DB,siteId:string,attemptId:string):Promise<EvidenceResult>{
 if(!VALID_SITE(siteId)||!safeId(attemptId,ATTEMPT))return bad("invalid");
 try{
  const result=await db.prepare(`SELECT p.subscription_id AS challengeSubscriptionId,CASE WHEN v.attempt_id IS NULL THEN 0 ELSE 1 END AS revoked,CASE WHEN c.attempt_id IS NULL THEN 0 ELSE 1 END AS conflict
    FROM twitch_managed_bot_registrations r
    LEFT JOIN twitch_managed_registration_challenge_proofs p ON p.attempt_id=r.attempt_id AND p.site_id=r.site_id
    LEFT JOIN twitch_managed_registration_revocation_proofs v ON v.attempt_id=r.attempt_id AND v.site_id=r.site_id
    LEFT JOIN twitch_managed_registration_conflicts c ON c.attempt_id=r.attempt_id AND c.site_id=r.site_id
    WHERE r.site_id=? AND r.attempt_id=?`).bind(siteId,attemptId).first<{challengeSubscriptionId:string|null;revoked:number;conflict:number}>();
  return Object.freeze({ok:true,evidence:result===null?null:Object.freeze({challengeSubscriptionId:result.challengeSubscriptionId,revoked:result.revoked!==0,conflict:result.conflict!==0})});
 }catch{return bad("storage_unavailable");}
}
function copiedRecord(r:ManagedRegistrationRecord,state:ManagedRegistrationRecord["state"],version:number,updatedAtMs:number):ManagedRegistrationRecord{
 return Object.freeze({schema:1,attemptId:r.attemptId,siteId:r.siteId,channelConnectionId:r.channelConnectionId,channelUserId:r.channelUserId,channelGeneration:r.channelGeneration,operatorGeneration:r.operatorGeneration,botUserId:r.botUserId,clientId:r.clientId,callback:r.callback,createdAtMs:r.createdAtMs,expiresAtMs:r.expiresAtMs,subscriptionId:r.subscriptionId,state,version,updatedAtMs});
}
/** Promote only if both proofs are durably present. The 0057 trigger also
 * enforces this for every other writer. Still not activation: an exact live
 * provider GET reporting enabled and runtime grant checks are separate. */
export async function finalizeManagedCorrelation(db:DB,r:ManagedRegistrationRecord,now=Date.now()):Promise<Outcome>{
 if(r.state!=="pending_verification"||r.subscriptionId===null||!validPersisted(r)||!safeMs(now)||now<r.updatedAtMs||now>=r.expiresAtMs||now>Number.MAX_SAFE_INTEGER-60000)return bad("state_conflict");
 const evidence=await readManagedRegistrationCorrelation(db,r.siteId,r.attemptId);
 if(!evidence.ok)return evidence;
 if(!evidence.evidence||evidence.evidence.revoked||evidence.evidence.conflict)return bad("storage_conflict");
 if(evidence.evidence.challengeSubscriptionId===null)return Object.freeze({ok:true,record:r});
 if(evidence.evidence.challengeSubscriptionId!==r.subscriptionId)return bad("provider_mismatch");
 return mutate(db,r,copiedRecord(r,"verified",r.version+1,now),true);
}

/** Preserve a mismatch even if another isolate already advanced the base
 * version. The attempt identity is immutable, and the original proof is
 * checked durably. A stale record cannot mark another attempt/site. */
async function recordManagedCorrelationConflict(db:DB,r:ManagedRegistrationRecord,expected:string,observed:string,source:"challenge"|"create",now:number):Promise<boolean>{
 try{
  const result=await db.prepare(`INSERT INTO twitch_managed_registration_conflicts(attempt_id,site_id,expected_subscription_id,observed_subscription_id,source,recorded_at_ms)
    SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM twitch_managed_bot_registrations x WHERE x.attempt_id=? AND x.site_id=?
    AND x.channel_connection_id=? AND x.channel_user_id=? AND x.channel_generation=? AND x.operator_generation=? AND x.bot_user_id=? AND x.client_id=? AND x.callback=? AND x.created_at_ms=? AND x.expires_at_ms=?)
    AND EXISTS(SELECT 1 FROM twitch_managed_registration_challenge_proofs p WHERE p.attempt_id=? AND p.site_id=? AND p.subscription_id=? AND p.recorded_at_ms<=?)
    ON CONFLICT(attempt_id) DO NOTHING`)
    .bind(r.attemptId,r.siteId,expected,observed,source,now,r.attemptId,r.siteId,r.channelConnectionId,r.channelUserId,r.channelGeneration,r.operatorGeneration,r.botUserId,r.clientId,r.callback,r.createdAtMs,r.expiresAtMs,r.attemptId,r.siteId,expected,now).run();
  if(result.meta.changes===1)return true;
  const evidence=await readManagedRegistrationCorrelation(db,r.siteId,r.attemptId);
  return evidence.ok&&evidence.evidence?.conflict===true;
 }catch{return false;}
}

/** A late create response must match the early HMAC proof. If it disagrees,
 * preserve the submitted attempt as uncertain and never replay the POST. */
export async function persistCorrelatedManagedRegistrationObservation(db:DB,r:ManagedRegistrationRecord,s:ManagedRegistrationSnapshot,o:ManagedRegistrationObservation,now=Date.now()):Promise<Outcome>{
 const plan=recordManagedRegistrationObservation(r,s,o,now);if(!plan.ok)return plan;
 const stored=await mutate(db,r,plan.record,true);
 if(!stored.ok){
  const evidence=await readManagedRegistrationCorrelation(db,r.siteId,r.attemptId);
  if(evidence.ok&&evidence.evidence?.challengeSubscriptionId&&evidence.evidence.challengeSubscriptionId!==o.id){
   const marked=await recordManagedCorrelationConflict(db,r,evidence.evidence.challengeSubscriptionId,o.id,"create",now);
   await freezeManagedRegistration(db,r,now);
   return bad(marked?"provider_mismatch":"storage_unavailable");
  }
  return stored;
 }
 return finalizeManagedCorrelation(db,stored.record,now);
}
/** The early challenge only persists evidence; it never binds the provider
 * ID to the registration before the independently decoded create response.
 * A retry can only acknowledge the identical attempt/provider subscription. */
export async function persistCorrelatedManagedRegistrationChallenge(db:DB,r:ManagedRegistrationRecord,proof:CorrelatedManagedChallenge,now=Date.now()):Promise<StoreChallenge>{
 if(!validPersisted(r)||!safeMs(now)||now<r.updatedAtMs||now>=r.expiresAtMs||now>Number.MAX_SAFE_INTEGER-60000||!isCorrelatedManagedChallenge(proof,r)||!["submitted","pending_verification","verified"].includes(r.state)||proof.occurredAtMs>now||now-proof.occurredAtMs>120000)return bad("invalid");
 try{
  const inserted=await db.prepare(`INSERT INTO twitch_managed_registration_challenge_proofs(attempt_id,site_id,subscription_id,delivery_id,record_version,occurred_at_ms,recorded_at_ms)
    SELECT ?,?,?,?,?,?,? WHERE `+EXACT_RECORD+" AND "+LIVE_FENCE+` AND NOT EXISTS(SELECT 1 FROM twitch_managed_registration_revocation_proofs WHERE attempt_id=?)
    AND NOT EXISTS(SELECT 1 FROM twitch_managed_registration_conflicts WHERE attempt_id=?)
    ON CONFLICT(attempt_id) DO UPDATE SET attempt_id=excluded.attempt_id
    WHERE twitch_managed_registration_challenge_proofs.subscription_id=excluded.subscription_id AND twitch_managed_registration_challenge_proofs.site_id=excluded.site_id`)
    .bind(r.attemptId,r.siteId,proof.subscriptionId,proof.deliveryId,r.version,proof.occurredAtMs,now,...exactRecordValues(r),...liveValues(r,now),r.attemptId,r.attemptId).run();
  if(inserted.meta.changes!==1){
   // Two authenticated IDs under one attempt secret are an ambiguous
   // provider effect. Keep the original proof and freeze the attempt.
   const evidence=await readManagedRegistrationCorrelation(db,r.siteId,r.attemptId);
   if(evidence.ok&&evidence.evidence?.challengeSubscriptionId&&evidence.evidence.challengeSubscriptionId!==proof.subscriptionId){
    const marked=await recordManagedCorrelationConflict(db,r,evidence.evidence.challengeSubscriptionId,proof.subscriptionId,"challenge",now);
    await freezeManagedRegistration(db,r,now);
    return bad(marked?"provider_mismatch":"storage_unavailable");
   }
   return bad("storage_conflict");
  }
  let current:ManagedRegistrationRecord=r;
  if(r.state==="pending_verification"){
   const confirmed=await finalizeManagedCorrelation(db,r,now);if(!confirmed.ok)return confirmed;
   if(confirmed.record.state!=="verified")return bad("storage_conflict");
   current=confirmed.record;
  }
  return Object.freeze({ok:true,record:current,challenge:managedTwitchChallengeResponse(proof,r)});
 }catch{return bad("storage_unavailable");}
}
/** Signed revocation gets a durable terminal marker even after credential
 * expiry, generation drift, or the setup lease. It never removes uniqueness
 * or claims the provider subscription was deleted. */
export async function persistCorrelatedManagedRegistrationRevocation(db:DB,r:ManagedRegistrationRecord,proof:CorrelatedManagedRevocation,now=Date.now()):Promise<Outcome>{
 if(!validPersisted(r)||!safeMs(now)||now<r.updatedAtMs||!isCorrelatedManagedRevocation(proof,r)||proof.occurredAtMs>now||now-proof.occurredAtMs>120000||!["submitted","pending_verification","verified","uncertain"].includes(r.state))return bad("invalid");
 try{
  const inserted=await db.prepare(`INSERT INTO twitch_managed_registration_revocation_proofs(attempt_id,site_id,subscription_id,delivery_id,record_version,occurred_at_ms,recorded_at_ms)
    SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM twitch_managed_bot_registrations r
    WHERE r.site_id=? AND r.attempt_id=? AND r.version>=? AND r.channel_connection_id=? AND r.channel_user_id=? AND r.channel_generation=? AND r.operator_generation=?
    AND r.bot_user_id=? AND r.client_id=? AND r.callback=? AND r.created_at_ms=? AND r.expires_at_ms=? AND r.updated_at_ms<=?
    AND r.state IN ('submitted','pending_verification','verified','uncertain'))
    AND (EXISTS(SELECT 1 FROM twitch_managed_bot_registrations WHERE attempt_id=? AND subscription_id=?)
      OR EXISTS(SELECT 1 FROM twitch_managed_registration_challenge_proofs WHERE attempt_id=? AND site_id=? AND subscription_id=?))
    ON CONFLICT(attempt_id) DO UPDATE SET attempt_id=excluded.attempt_id
    WHERE twitch_managed_registration_revocation_proofs.subscription_id=excluded.subscription_id AND twitch_managed_registration_revocation_proofs.site_id=excluded.site_id`)
    .bind(r.attemptId,r.siteId,proof.subscriptionId,proof.deliveryId,r.version,proof.occurredAtMs,now,r.siteId,r.attemptId,r.version,r.channelConnectionId,r.channelUserId,r.channelGeneration,r.operatorGeneration,r.botUserId,r.clientId,r.callback,r.createdAtMs,r.expiresAtMs,now,r.attemptId,proof.subscriptionId,r.attemptId,r.siteId,proof.subscriptionId).run();
  if(inserted.meta.changes!==1)return bad("storage_conflict");
  const current=await readManagedRegistrationAttempt(db,r.siteId,r.attemptId);
  return current.ok&&current.record?Object.freeze({ok:true,record:current.record}):bad("storage_unavailable");
 }catch{return bad("storage_unavailable");}
}
/** Correlation readiness is fail-closed and site/record/identity/epoch
 * specific. Require both proofs and no revocation, independent of status
 * cached by a previous caller. Not a dispatch or automation gate on its own. */
export async function isManagedRegistrationCorrelationComplete(db:DB,r:ManagedRegistrationRecord,now=Date.now()):Promise<boolean>{
 if(!validPersisted(r)||!safeMs(now)||now<r.updatedAtMs||now>Number.MAX_SAFE_INTEGER-60000||r.state!=="verified"||!r.subscriptionId)return false;
 return await readManagedVerifiedEpochPair(db,r,now)!==null;
}
