/** Recovery never changes the original signed registration. Only an explicit
 * admin action with current independently validated grants and exact enabled
 * provider subscription may attest a newer pair of generations for the SAME
 * channel connection, broadcaster, client and bot. Runtime fences check the
 * paired proof, current grants and original signed correlation together. */
import {managedLifecycleStoreFence,type ManagedLifecycleActor,type ManagedLifecycleFenceEnv} from "./twitch-managed-bot-admin-authorization";
import type {Env} from "../types/env.ts";
import {isManagedRegistrationVerified,type ManagedRegistrationRecord,type ManagedRegistrationSnapshot,type ManagedRegistrationGrant} from "./twitch-managed-bot-registration.ts";
type DB=Env["DB"];
// Alias names r (immutable registration), g and o (current grants) are static.
// Three time binds prevent attestations from the future being accepted. Legacy
// channel-only attestation is valid ONLY with the original operator epoch.
export const MANAGED_VERIFIED_EPOCH_MATCH=`((t.id=r.channel_connection_id AND o.generation=CAST(r.operator_generation AS INTEGER) AND
 (g.generation=r.channel_generation OR EXISTS(
 SELECT 1 FROM twitch_managed_registration_recovery_proofs p
 WHERE p.attempt_id=r.attempt_id AND p.site_id=r.site_id AND p.registration_version=r.version
 AND p.subscription_id=r.subscription_id AND p.channel_connection_id=r.channel_connection_id
 AND p.current_generation=g.generation AND p.verified_at_ms<=?)))
 OR (t.id=r.channel_connection_id AND o.generation>CAST(r.operator_generation AS INTEGER) AND EXISTS(
 SELECT 1 FROM twitch_managed_registration_paired_recovery_proofs p
 WHERE p.attempt_id=r.attempt_id AND p.site_id=r.site_id AND p.registration_version=r.version
 AND p.subscription_id=r.subscription_id AND p.channel_connection_id=r.channel_connection_id
 AND p.current_channel_generation=g.generation AND p.current_operator_generation=o.generation AND p.verified_at_ms<=?))
 OR (t.id<>r.channel_connection_id AND EXISTS(
 SELECT 1 FROM twitch_managed_registration_reconnect_recovery_proofs p
 WHERE p.attempt_id=r.attempt_id AND p.site_id=r.site_id AND p.registration_version=r.version
 AND p.subscription_id=r.subscription_id AND p.original_channel_connection_id=r.channel_connection_id
 AND p.current_channel_connection_id=t.id AND p.current_channel_generation=g.generation
 AND p.current_operator_generation=o.generation AND p.verified_at_ms<=?)))`;

const EXACT=`r.attempt_id=? AND r.site_id=? AND r.version=? AND r.state='verified' AND r.subscription_id=?
 AND r.channel_connection_id=? AND r.channel_user_id=? AND r.channel_generation=? AND r.operator_generation=?
 AND r.bot_user_id=? AND r.client_id=? AND r.callback=? AND r.created_at_ms=? AND r.expires_at_ms=? AND r.updated_at_ms=?`;
const values=(r:ManagedRegistrationRecord)=>[r.attemptId,r.siteId,r.version,r.subscriptionId,r.channelConnectionId,r.channelUserId,r.channelGeneration,r.operatorGeneration,r.botUserId,r.clientId,r.callback,r.createdAtMs,r.expiresAtMs,r.updatedAtMs];
const FENCE=`FROM twitch_managed_bot_registrations r
 JOIN site_twitch_connections t ON t.site_id=r.site_id AND t.broadcaster_id=r.channel_user_id
 JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id
 JOIN twitch_managed_bot_operator_grant o ON o.id=1 AND o.client_id=r.client_id AND o.bot_user_id=r.bot_user_id
 WHERE ${EXACT}
 AND r.updated_at_ms<=? AND t.status='connected' AND t.refresh_lock_token IS NULL
 AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0
 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>?
 AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot')
 AND o.generation>=CAST(r.operator_generation AS INTEGER)
 AND o.status='ready' AND o.verified_at<=? AND o.next_validation_due_at>? AND o.expires_at>?
 AND EXISTS(SELECT 1 FROM twitch_managed_registration_challenge_proofs p WHERE p.attempt_id=r.attempt_id AND p.site_id=r.site_id AND p.subscription_id=r.subscription_id)
 AND NOT EXISTS(SELECT 1 FROM twitch_managed_registration_revocation_proofs p WHERE p.attempt_id=r.attempt_id)
 AND NOT EXISTS(SELECT 1 FROM twitch_managed_registration_conflicts p WHERE p.attempt_id=r.attempt_id)
 AND NOT EXISTS(SELECT 1 FROM bot_connections b WHERE b.site_id=r.site_id AND b.status<>'revoked')
 AND NOT EXISTS(SELECT 1 FROM chatbot_subscriptions s WHERE s.site_id=r.site_id)`;
const fenceValues=(r:ManagedRegistrationRecord,now:number)=>[...values(r),now,Math.ceil((now+60000)/1000),now,now,now+60000];
const validClock=(now:number)=>Number.isSafeInteger(now)&&now>=0&&now<Number.MAX_SAFE_INTEGER-120000;
const epoch=(s:unknown):s is string=>typeof s==="string"&&/^[0-9a-f]{32}$/u.test(s);
const operatorEpoch=(s:unknown):s is string=>typeof s==="string"&&/^[1-9]\d{0,15}$/u.test(s)&&Number.isSafeInteger(Number(s));
export type ManagedRegistrationEpochPair=Readonly<{channelGeneration:string;operatorGeneration:string}>;
const validPair=(p:ManagedRegistrationEpochPair|null):p is ManagedRegistrationEpochPair=>!!p&&epoch(p.channelGeneration)&&operatorEpoch(p.operatorGeneration);
export const sameManagedEpochPair=(a:ManagedRegistrationEpochPair|null,b:ManagedRegistrationEpochPair|null):boolean=>validPair(a)&&validPair(b)&&a.channelGeneration===b.channelGeneration&&a.operatorGeneration===b.operatorGeneration;
const SELECT_PAIR="SELECT g.generation AS channelGeneration,CAST(o.generation AS TEXT) AS operatorGeneration";
type Candidate=Readonly<{ok:true;pair:ManagedRegistrationEpochPair|null}>|Readonly<{ok:false}>;
export async function readManagedRegistrationRecoveryCandidate(db:DB,r:ManagedRegistrationRecord,now:number):Promise<Candidate>{
 if(r.state!=="verified"||!r.subscriptionId||!validClock(now))return {ok:true,pair:null};
 try{
  const row=await db.prepare(`${SELECT_PAIR} ${FENCE} AND NOT ${MANAGED_VERIFIED_EPOCH_MATCH}`).bind(...fenceValues(r,now),now,now,now).first<ManagedRegistrationEpochPair>();
  return {ok:true,pair:validPair(row)?Object.freeze(row):null};
 }catch{return {ok:false};}
}
/** Read the verified CURRENT exact pair (original or explicitly re-attested).
 * No independent channel/operator proof composition is ever allowed. */
export async function readManagedVerifiedEpochPair(db:DB,r:ManagedRegistrationRecord,now:number):Promise<ManagedRegistrationEpochPair|null>{
 if(r.state!=="verified"||!r.subscriptionId||!validClock(now))return null;
 try{
  const row=await db.prepare(`${SELECT_PAIR} ${FENCE} AND ${MANAGED_VERIFIED_EPOCH_MATCH}`).bind(...fenceValues(r,now),now,now,now).first<ManagedRegistrationEpochPair>();
  return validPair(row)?Object.freeze(row):null;
 }catch{return null;}
}
/** The temporary projection is used exclusively to compare the live validated
 * grant. Never pass it to signing, receipt binding or registration storage. */
export function validManagedRecoveryGrant(r:ManagedRegistrationRecord,s:ManagedRegistrationSnapshot,g:ManagedRegistrationGrant,now:number):boolean{
 return validPair(r)&&validPair(s)&&(r.channelConnectionId!==s.channelConnectionId||!sameManagedEpochPair(r,s))&&Number(s.operatorGeneration)>=Number(r.operatorGeneration)&&
  isManagedRegistrationVerified({...r,channelConnectionId:s.channelConnectionId,channelGeneration:s.channelGeneration,operatorGeneration:s.operatorGeneration},s,g,now);
}
export async function verifyManagedRegistrationCurrentGrant(db:DB,r:ManagedRegistrationRecord,s:ManagedRegistrationSnapshot,g:ManagedRegistrationGrant,now:number):Promise<boolean>{
 return (isManagedRegistrationVerified(r,s,g,now)||validManagedRecoveryGrant(r,s,g,now))&&
  sameManagedEpochPair(await readManagedVerifiedEpochPair(db,r,now),s);
}
/** Called only after an exact enabled provider GET. SQL CAS rechecks the full
 * current local fence and the insert trigger atomically pauses old releases.
 * An uncertain write is never retried automatically. Original-operator-only
 * channel drift preserves the legacy 0060 proof format; all newer operator
 * epochs require 0061's indivisible exact pair. */
export async function attestManagedRegistrationRecovery(db:DB,r:ManagedRegistrationRecord,s:ManagedRegistrationSnapshot,g:ManagedRegistrationGrant,now:number,actor?:ManagedLifecycleActor,authorizationEnv?:ManagedLifecycleFenceEnv):Promise<"recovered"|"connection_changed"|"storage_unavailable">{
 if(!validClock(now)||!validManagedRecoveryGrant(r,s,g,now)||!r.subscriptionId)return "connection_changed";
 try{
  const authorization=managedLifecycleStoreFence(r.siteId,actor,now,authorizationEnv);
  const common=[r.attemptId,r.siteId,r.version,r.subscriptionId,r.channelConnectionId,s.channelGeneration];
  const proof=[g.validatedAtMs,now,g.expiresAtMs];
  const fence=[...fenceValues(r,now),s.channelConnectionId,s.channelGeneration,Number(s.operatorGeneration),now,now,now];
  if(s.channelConnectionId!==r.channelConnectionId){
   const row=await db.prepare(`INSERT INTO twitch_managed_registration_reconnect_recovery_proofs(attempt_id,site_id,registration_version,subscription_id,original_channel_connection_id,current_channel_connection_id,current_channel_generation,current_operator_generation,validated_at_ms,verified_at_ms,grant_expires_at_ms)
    SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 ${FENCE} AND t.id=? AND g.generation=? AND o.generation=? AND NOT ${MANAGED_VERIFIED_EPOCH_MATCH}) AND ${authorization.sql}
    ON CONFLICT(attempt_id,current_channel_connection_id,current_channel_generation,current_operator_generation) DO NOTHING
    RETURNING current_channel_generation AS channelGeneration,CAST(current_operator_generation AS TEXT) AS operatorGeneration`)
    .bind(r.attemptId,r.siteId,r.version,r.subscriptionId,r.channelConnectionId,s.channelConnectionId,s.channelGeneration,Number(s.operatorGeneration),...proof,...fence,...authorization.values).first<ManagedRegistrationEpochPair>();
   return sameManagedEpochPair(row,s)?"recovered":"connection_changed";
  }
  if(s.operatorGeneration===r.operatorGeneration){
   const row=await db.prepare(`INSERT INTO twitch_managed_registration_recovery_proofs(attempt_id,site_id,registration_version,subscription_id,channel_connection_id,current_generation,validated_at_ms,verified_at_ms,grant_expires_at_ms)
    SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 ${FENCE} AND t.id=? AND g.generation=? AND o.generation=? AND NOT ${MANAGED_VERIFIED_EPOCH_MATCH}) AND ${authorization.sql}
    ON CONFLICT(attempt_id,current_generation) DO NOTHING RETURNING current_generation AS generation`)
    .bind(...common,...proof,...fence,...authorization.values).first<{generation:string}>();
   return row?.generation===s.channelGeneration?"recovered":"connection_changed";
  }
  const row=await db.prepare(`INSERT INTO twitch_managed_registration_paired_recovery_proofs(attempt_id,site_id,registration_version,subscription_id,channel_connection_id,current_channel_generation,current_operator_generation,validated_at_ms,verified_at_ms,grant_expires_at_ms)
   SELECT ?,?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 ${FENCE} AND t.id=? AND g.generation=? AND o.generation=? AND NOT ${MANAGED_VERIFIED_EPOCH_MATCH}) AND ${authorization.sql}
   ON CONFLICT(attempt_id,current_channel_generation,current_operator_generation) DO NOTHING
   RETURNING current_channel_generation AS channelGeneration,CAST(current_operator_generation AS TEXT) AS operatorGeneration`)
   .bind(...common,Number(s.operatorGeneration),...proof,...fence,...authorization.values).first<ManagedRegistrationEpochPair>();
  return sameManagedEpochPair(row,s)?"recovered":"connection_changed";
 }catch{return "storage_unavailable";}
}
