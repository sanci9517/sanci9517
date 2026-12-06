/** Recovery never changes the original signed registration. Only an explicit
 * admin action with current independently validated grants and exact enabled
 * provider subscription may attest a newer generation of the SAME connection.
 * All runtime fences continue to check current grants and correlation. */
import type {Env} from "../types/env.ts";
import {isManagedRegistrationVerified,type ManagedRegistrationRecord,type ManagedRegistrationSnapshot,type ManagedRegistrationGrant} from "./twitch-managed-bot-registration.ts";
type DB=Env["DB"];
// Alias names r (immutable registration) and g (current generation) are static.
// The time bind prevents an attestation from the future being accepted.
export const MANAGED_VERIFIED_EPOCH_MATCH=`(g.generation=r.channel_generation OR EXISTS(
 SELECT 1 FROM twitch_managed_registration_recovery_proofs p
 WHERE p.attempt_id=r.attempt_id AND p.site_id=r.site_id AND p.registration_version=r.version
 AND p.subscription_id=r.subscription_id AND p.channel_connection_id=r.channel_connection_id
 AND p.current_generation=g.generation AND p.verified_at_ms<=?))`;

const EXACT=`r.attempt_id=? AND r.site_id=? AND r.version=? AND r.state='verified' AND r.subscription_id=?
 AND r.channel_connection_id=? AND r.channel_user_id=? AND r.channel_generation=? AND r.operator_generation=?
 AND r.bot_user_id=? AND r.client_id=? AND r.callback=? AND r.created_at_ms=? AND r.expires_at_ms=? AND r.updated_at_ms=?`;
const values=(r:ManagedRegistrationRecord)=>[r.attemptId,r.siteId,r.version,r.subscriptionId,r.channelConnectionId,r.channelUserId,r.channelGeneration,r.operatorGeneration,r.botUserId,r.clientId,r.callback,r.createdAtMs,r.expiresAtMs,r.updatedAtMs];
const FENCE=`FROM twitch_managed_bot_registrations r
 JOIN site_twitch_connections t ON t.site_id=r.site_id AND t.id=r.channel_connection_id AND t.broadcaster_id=r.channel_user_id
 JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id
 JOIN twitch_managed_bot_operator_grant o ON o.id=1 AND o.generation=CAST(r.operator_generation AS INTEGER) AND o.client_id=r.client_id AND o.bot_user_id=r.bot_user_id
 WHERE ${EXACT}
 AND r.updated_at_ms<=? AND t.status='connected' AND t.refresh_lock_token IS NULL
 AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0
 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>?
 AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot')
 AND o.status='ready' AND o.verified_at<=? AND o.next_validation_due_at>? AND o.expires_at>?
 AND EXISTS(SELECT 1 FROM twitch_managed_registration_challenge_proofs p WHERE p.attempt_id=r.attempt_id AND p.site_id=r.site_id AND p.subscription_id=r.subscription_id)
 AND NOT EXISTS(SELECT 1 FROM twitch_managed_registration_revocation_proofs p WHERE p.attempt_id=r.attempt_id)
 AND NOT EXISTS(SELECT 1 FROM twitch_managed_registration_conflicts p WHERE p.attempt_id=r.attempt_id)
 AND NOT EXISTS(SELECT 1 FROM bot_connections b WHERE b.site_id=r.site_id AND b.status<>'revoked')
 AND NOT EXISTS(SELECT 1 FROM chatbot_subscriptions s WHERE s.site_id=r.site_id)`;
const fenceValues=(r:ManagedRegistrationRecord,now:number)=>[...values(r),now,Math.ceil((now+60000)/1000),now,now,now+60000];
const validClock=(now:number)=>Number.isSafeInteger(now)&&now>=0&&now<Number.MAX_SAFE_INTEGER-120000;
const epoch=(s:unknown):s is string=>typeof s==="string"&&/^[0-9a-f]{32}$/u.test(s);
type Candidate=Readonly<{ok:true;generation:string|null}>|Readonly<{ok:false}>;
export async function readManagedRegistrationRecoveryCandidate(db:DB,r:ManagedRegistrationRecord,now:number):Promise<Candidate>{
 if(r.state!=="verified"||!r.subscriptionId||!validClock(now))return {ok:true,generation:null};
 try{
  const row=await db.prepare(`SELECT g.generation ${FENCE} AND NOT ${MANAGED_VERIFIED_EPOCH_MATCH}`).bind(...fenceValues(r,now),now).first<{generation:string}>();
  return {ok:true,generation:row&&epoch(row.generation)?row.generation:null};
 }catch{return {ok:false};}
}
export async function readManagedRecoveredEpoch(db:DB,r:ManagedRegistrationRecord,now:number):Promise<string|null>{
 if(r.state!=="verified"||!r.subscriptionId||!validClock(now))return null;
 try{
  const row=await db.prepare(`SELECT g.generation ${FENCE} AND g.generation<>r.channel_generation AND ${MANAGED_VERIFIED_EPOCH_MATCH}`).bind(...fenceValues(r,now),now).first<{generation:string}>();
  return row&&epoch(row.generation)?row.generation:null;
 }catch{return null;}
}
/** The temporary projection is used exclusively to compare the live validated
 * grant. Never pass it to signing, receipt binding or registration storage. */
export function validManagedRecoveryGrant(r:ManagedRegistrationRecord,s:ManagedRegistrationSnapshot,g:ManagedRegistrationGrant,now:number):boolean{
 return epoch(r.channelGeneration)&&epoch(s.channelGeneration)&&r.channelGeneration!==s.channelGeneration&&
  isManagedRegistrationVerified({...r,channelGeneration:s.channelGeneration},s,g,now);
}
export async function verifyManagedRegistrationCurrentGrant(db:DB,r:ManagedRegistrationRecord,s:ManagedRegistrationSnapshot,g:ManagedRegistrationGrant,now:number):Promise<boolean>{
 if(isManagedRegistrationVerified(r,s,g,now))return true;
 return validManagedRecoveryGrant(r,s,g,now)&&await readManagedRecoveredEpoch(db,r,now)===s.channelGeneration;
}
/** Called only after an exact enabled provider GET. SQL CAS rechecks the full
 * current local fence and the insert trigger atomically pauses old releases.
 * An uncertain write is never retried automatically. */
export async function attestManagedRegistrationRecovery(db:DB,r:ManagedRegistrationRecord,s:ManagedRegistrationSnapshot,g:ManagedRegistrationGrant,now:number):Promise<"recovered"|"connection_changed"|"storage_unavailable">{
 if(!validClock(now)||!validManagedRecoveryGrant(r,s,g,now)||!r.subscriptionId)return "connection_changed";
 try{
  // Restrict the INSERT to the exact trusted fresh generation; a duplicate
  // or concurrent change cannot re-pause a release or create another proof.
  const row=await db.prepare(`INSERT INTO twitch_managed_registration_recovery_proofs(attempt_id,site_id,registration_version,subscription_id,channel_connection_id,current_generation,validated_at_ms,verified_at_ms,grant_expires_at_ms)
 SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 ${FENCE} AND g.generation=? AND NOT ${MANAGED_VERIFIED_EPOCH_MATCH})
 ON CONFLICT(attempt_id,current_generation) DO NOTHING RETURNING current_generation AS generation`)
   .bind(r.attemptId,r.siteId,r.version,r.subscriptionId,r.channelConnectionId,s.channelGeneration,g.validatedAtMs,now,g.expiresAtMs,...fenceValues(r,now),s.channelGeneration,now).first<{generation:string}>();
  return row?.generation===s.channelGeneration?"recovered":"connection_changed";
 }catch{return "storage_unavailable";}
}
