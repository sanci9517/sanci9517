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
      WHERE t.site_id=?`).bind(siteId).first<ChannelSnapshot>();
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
async function mutate(db:DB,r:ManagedRegistrationRecord,next:ManagedRegistrationRecord,requireLiveFence:boolean):Promise<Outcome>{
  if(!validPersisted(r)||!validPersisted(next))return bad("invalid");
  try{
    const result=await db.prepare(`UPDATE twitch_managed_bot_registrations SET version=?,state=?,subscription_id=?,updated_at_ms=?
      WHERE site_id=? AND attempt_id=? AND version=? AND state=? AND subscription_id IS ?
      AND channel_connection_id=? AND channel_user_id=? AND channel_generation=? AND operator_generation=? AND bot_user_id=? AND client_id=? AND callback=?
      AND created_at_ms=? AND expires_at_ms=? AND updated_at_ms=?`+(requireLiveFence?" AND "+LIVE_FENCE:""))
      .bind(next.version,next.state,next.subscriptionId,next.updatedAtMs,r.siteId,r.attemptId,r.version,r.state,r.subscriptionId,r.channelConnectionId,r.channelUserId,r.channelGeneration,r.operatorGeneration,r.botUserId,r.clientId,r.callback,r.createdAtMs,r.expiresAtMs,r.updatedAtMs,...(requireLiveFence?liveValues(r,next.updatedAtMs):[])).run();
    return result.meta.changes===1?Object.freeze({ok:true,record:next}):bad("storage_conflict");
  }catch{return bad("storage_unavailable");}
}
/** Perform the exact plan and atomically reserve. Only a true insert permits
 * subsequent submission; unique collisions must not be retried automatically. */
export async function reserveManagedRegistration(db:DB,s:ManagedRegistrationSnapshot,g:ManagedRegistrationGrant,attemptId:string,now=Date.now()):Promise<Outcome>{
  const plan=prepareManagedRegistration(s,g,attemptId,now);if(!plan.ok)return plan;
  const r=plan.record;if(!validPersisted(r))return bad("invalid");
  try{
    const result=await db.prepare(`INSERT INTO twitch_managed_bot_registrations(attempt_id,site_id,channel_connection_id,channel_user_id,channel_generation,operator_generation,bot_user_id,client_id,callback,version,state,created_at_ms,expires_at_ms,updated_at_ms,subscription_id)
      SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,? WHERE `+LIVE_FENCE+" ON CONFLICT DO NOTHING")
      .bind(r.attemptId,r.siteId,r.channelConnectionId,r.channelUserId,r.channelGeneration,r.operatorGeneration,r.botUserId,r.clientId,r.callback,r.version,r.state,r.createdAtMs,r.expiresAtMs,r.updatedAtMs,r.subscriptionId,...liveValues(r,now)).run();
    return result.meta.changes===1?plan:bad("storage_conflict");
  }catch{return bad("storage_unavailable");}
}
type StoreSubmit=ManagedRegistrationSubmit|StorageFailure;
/** Only the winner of the complete CAS receives the single POST intent. */
export async function submitManagedRegistration(db:DB,r:ManagedRegistrationRecord,s:ManagedRegistrationSnapshot,g:ManagedRegistrationGrant,now=Date.now()):Promise<StoreSubmit>{
  const plan=prepareManagedRegistrationSubmit(r,s,g,now);if(!plan.ok)return plan;
  const write=await mutate(db,r,plan.record,true);return write.ok?plan:write;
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
export async function cancelExpiredManagedReservation(db:DB,r:ManagedRegistrationRecord,now=Date.now()):Promise<Outcome>{
  if(!validPersisted(r)||!safeMs(now))return bad("invalid");
  if(r.state!=="reserved"||r.subscriptionId!==null)return bad("state_conflict");
  if(now<r.expiresAtMs)return bad("stale");
  const next:ManagedRegistrationRecord=Object.freeze({schema:1,attemptId:r.attemptId,siteId:r.siteId,channelConnectionId:r.channelConnectionId,channelUserId:r.channelUserId,channelGeneration:r.channelGeneration,operatorGeneration:r.operatorGeneration,botUserId:r.botUserId,clientId:r.clientId,callback:r.callback,createdAtMs:r.createdAtMs,expiresAtMs:r.expiresAtMs,subscriptionId:null,state:"cancelled",version:r.version+1,updatedAtMs:now});
  return mutate(db,r,next,false);
}
