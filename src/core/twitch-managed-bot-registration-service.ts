/** Explicitly gated managed EventSub registration coordinator.
 * Site-admin authentication and same-origin action confirmation belong to
 * the caller. No activation, runtime bot sending, token exposure or replay.
 * https://dev.twitch.tv/docs/api/reference/eventsub/
 * https://dev.twitch.tv/docs/eventsub/handling-webhook-events/
 */
import type {ManagedLifecycleActor,ManagedLifecycleFenceEnv} from "./twitch-managed-bot-admin-authorization";
import { TWITCH_BOT_EVENTSUB_CALLBACK_PATH,createTwitchBotChatSubscription,readTwitchBotChatSubscription } from "./twitch-chatbot-oauth.ts";
import { deriveManagedTwitchEventSubSecret } from "./twitch-managed-bot-eventsub-correlation.ts";
import { readManagedRegistrationPreflight } from "./twitch-managed-bot-registration-preflight.ts";
import type { ManagedRegistrationPreflightEnv } from "./twitch-managed-bot-registration-preflight.ts";
import { readManagedRegistrationRecoveryCandidate,validManagedRecoveryGrant,verifyManagedRegistrationCurrentGrant,attestManagedRegistrationRecovery,sameManagedEpochPair,type ManagedRegistrationEpochPair } from "./twitch-managed-bot-registration-recovery.ts";
import type { ManagedRegistrationRecord } from "./twitch-managed-bot-registration.ts";
import {
  readCurrentManagedRegistration,readManagedRegistrationAttempt,readManagedRegistrationCorrelation,reserveManagedRegistration,
  submitManagedRegistration,persistCorrelatedManagedRegistrationObservation,finalizeManagedCorrelation,
  freezeManagedRegistration,cancelExpiredManagedReservation,isManagedRegistrationCorrelationComplete,managedRegistrationSubmitStillCurrent
} from "./twitch-managed-bot-registration-store.ts";

type AvailabilityEnv = {
  TWITCH_MANAGED_BOT_ENABLED?:string;TWITCH_MANAGED_BOT_SCHEMA_READY?:string;TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE?:string;
  TWITCH_MANAGED_BOT_REGISTRATION_READY?:string;TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL?:string;
  TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET?:string;TWITCH_CHATBOT_EVENTSUB_SECRET?:string;TWITCH_EVENTSUB_SECRET?:string;
  TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY?:string;TWITCH_TOKEN_ENCRYPTION_KEY?:string;
};
export type ManagedRegistrationServiceEnv = ManagedRegistrationPreflightEnv & AvailabilityEnv & ManagedLifecycleFenceEnv;
type Availability = "ready"|"disabled"|"configuration_invalid";
export type ManagedRegistrationPhase = "none"|ManagedRegistrationRecord["state"];
export type ManagedRegistrationServiceCode = Exclude<Availability,"ready">|"not_registered"|"existing_attempt"|"registration_pending"|"reconcile_required"|"recovery_required"|"recovered"|"provider_enabled"|"provider_not_enabled"|"operator_recovery_required"|"storage_unavailable"|"storage_conflict"|"connection_changed"|"channel_disconnected"|"channel_conflict"|"channel_grant_invalid"|"operator_grant_invalid"|"provider_unavailable"|"cancelled";
export type ManagedRegistrationServiceResult = Readonly<{code:ManagedRegistrationServiceCode;phase:ManagedRegistrationPhase;active:false}>;
const result=(code:ManagedRegistrationServiceCode,phase:ManagedRegistrationPhase="none"):ManagedRegistrationServiceResult=>Object.freeze({code,phase,active:false});
// Internal-only provider-validated epoch; never serialized to the admin UI.
const reconciledEpochs=new WeakMap<ManagedRegistrationServiceResult,ManagedRegistrationEpochPair>();
export const managedReconciledEpoch=(r:ManagedRegistrationServiceResult)=>reconciledEpochs.get(r);
const SITE=/^[A-Za-z0-9_-]{1,128}$/u,ROOT=/^[\x21-\x7e]{32,2048}$/u;
const time=(v:unknown):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0&&v<=Number.MAX_SAFE_INTEGER-120000;
function callback(value:unknown):value is string {
  if(typeof value!=="string"||value.length>2048)return false;
  try{const u=new URL(value);return u.protocol==="https:"&&u.pathname===TWITCH_BOT_EVENTSUB_CALLBACK_PATH&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&u.toString()===value;}catch{return false;}
}
/** Shared pure gate: no grant lookup or provider I/O. Revocation callbacks
 * may still record signed evidence after the operator user token expires.
 */
export function managedRegistrationAvailability(env:AvailabilityEnv):Availability{
  if(env.TWITCH_MANAGED_BOT_ENABLED!=="enabled"||env.TWITCH_MANAGED_BOT_SCHEMA_READY!=="enabled"||env.TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE!=="d1"||env.TWITCH_MANAGED_BOT_REGISTRATION_READY!=="enabled")return "disabled";
  const root=env.TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET;
  if(!callback(env.TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL)||typeof root!=="string"||!ROOT.test(root)||
    [env.TWITCH_CHATBOT_EVENTSUB_SECRET,env.TWITCH_EVENTSUB_SECRET,env.TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY,env.TWITCH_TOKEN_ENCRYPTION_KEY].includes(root))return "configuration_invalid";
  return "ready";
}
type AuthorizationGuard=()=>Promise<boolean>;
async function authorized(guard?:AuthorizationGuard):Promise<boolean>{
 try{return !guard||await guard();}catch{return false;}
}
function gate(env:ManagedRegistrationServiceEnv,siteId:string,now:number):ManagedRegistrationServiceResult|null{
  const availability=managedRegistrationAvailability(env);
  if(availability!=="ready")return result(availability);
  return typeof siteId==="string"&&SITE.test(siteId)&&time(now)?null:result("configuration_invalid");
}
function sameAttempt(a:ManagedRegistrationRecord,b:ManagedRegistrationRecord):boolean {
  return a.attemptId===b.attemptId&&a.siteId===b.siteId&&a.channelConnectionId===b.channelConnectionId&&a.channelUserId===b.channelUserId&&a.channelGeneration===b.channelGeneration&&
    a.operatorGeneration===b.operatorGeneration&&a.botUserId===b.botUserId&&a.clientId===b.clientId&&a.callback===b.callback&&a.createdAtMs===b.createdAtMs&&a.expiresAtMs===b.expiresAtMs;
}
function exactRecord(a:ManagedRegistrationRecord,b:ManagedRegistrationRecord):boolean {
  return sameAttempt(a,b)&&a.version===b.version&&a.state===b.state&&a.subscriptionId===b.subscriptionId&&a.updatedAtMs===b.updatedAtMs;
}
function attemptId():string {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,"0")).join("");
}
async function statusForRecord(env:ManagedRegistrationServiceEnv,r:ManagedRegistrationRecord,now:number):Promise<ManagedRegistrationServiceResult>{
  if(r.callback!==env.TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL)return result("connection_changed",r.state);
  const correlation=await readManagedRegistrationCorrelation(env.DB,r.siteId,r.attemptId);
  if(!correlation.ok||!correlation.evidence)return result("storage_unavailable",r.state);
  if(correlation.evidence.revoked)return result("operator_recovery_required","revoked");
  if(correlation.evidence.conflict)return result("operator_recovery_required","uncertain");
  if(r.state==="uncertain"||r.state==="revoked")return result("operator_recovery_required",r.state);
  if(r.state==="cancelled")return result("cancelled","cancelled");
  if(r.state==="verified"){
    // Local HMAC proof is not a provider enabled check or bot activation.
    if(await isManagedRegistrationCorrelationComplete(env.DB,r,now))return result("reconcile_required","verified");
    const candidate=await readManagedRegistrationRecoveryCandidate(env.DB,r,now);
    return candidate.ok&&candidate.pair?result("recovery_required","verified"):result(candidate.ok?"connection_changed":"storage_unavailable","verified");
  }
  if(now>=r.expiresAtMs)return result(r.state==="reserved"?"existing_attempt":"operator_recovery_required",r.state);
  return result("registration_pending",r.state);
}
/** Local status only; never polls Twitch or writes a registration. */
export async function readManagedBotRegistrationStatus(env:ManagedRegistrationServiceEnv,siteId:string,now=Date.now()):Promise<ManagedRegistrationServiceResult>{
  const blocked=gate(env,siteId,now);if(blocked)return blocked;
  const current=await readCurrentManagedRegistration(env.DB,siteId);
  if(!current.ok)return result("storage_unavailable");
  if(!current.record)return result("not_registered");
  return statusForRecord(env,current.record,now);
}
/** An ambiguous submitted/pending attempt remains a uniqueness blocker.
 * If persistence is unavailable or another writer has advanced the exact
 * row, do not overwrite it; no path here replays the create request.
 */
async function freezeAfterEffect(env:ManagedRegistrationServiceEnv,original:ManagedRegistrationRecord,now:number):Promise<ManagedRegistrationServiceResult>{
  const read=await readManagedRegistrationAttempt(env.DB,original.siteId,original.attemptId);
  const current=read.ok&&read.record&&sameAttempt(read.record,original)?read.record:original;
  if(current.state==="submitted"||current.state==="pending_verification"){
    const frozen=await freezeManagedRegistration(env.DB,current,Math.max(now,current.updatedAtMs));
    if(frozen.ok)return result("operator_recovery_required","uncertain");
  }
  if(read.ok&&read.record&&sameAttempt(read.record,original)){
    if(current.state==="uncertain"||current.state==="revoked")return result("operator_recovery_required",current.state);
    // Verified may have won concurrently; still require explicit reconcile
    // and do not claim a provider-enabled result after ambiguity.
    if(current.state==="verified")return result("reconcile_required","verified");
  }
  return result("operator_recovery_required",current.state);
}
/** Explicit site-admin action. Own only a new reservation; never resume a
 * submitted or expired pre-dispatch record automatically. A durable submit
 * wins before the single Helix create call. The app token and per-attempt
 * secret exist only in process, never in the response or registration row.
 */
export async function startManagedBotRegistration(env:ManagedRegistrationServiceEnv,siteId:string,now=Date.now(),authorize?:AuthorizationGuard,actor?:ManagedLifecycleActor):Promise<ManagedRegistrationServiceResult>{
  const blocked=gate(env,siteId,now);if(blocked)return blocked;
  const started=Date.now(),actualNow=()=>now+Math.max(0,Date.now()-started);
  const current=await readCurrentManagedRegistration(env.DB,siteId);
  if(!current.ok)return result("storage_unavailable");
  if(current.record){
    const status=await statusForRecord(env,current.record,actualNow());
    return status.code==="registration_pending"?result("existing_attempt",current.record.state):status;
  }
  // Verify candidate 0057 proof tables before any provider request or
  // reservation. The random unused attempt also checks for an ID collision.
  const id=attemptId(),correlation=await readManagedRegistrationCorrelation(env.DB,siteId,id);
  if(!correlation.ok)return result("storage_unavailable");
  if(correlation.evidence)return result("storage_conflict");
  const proof=await readManagedRegistrationPreflight(env,siteId,fetch,actualNow());
  if(!proof.ok)return result(proof.code);
  if(!await authorized(authorize))return result("connection_changed");
  const reserved=await reserveManagedRegistration(env.DB,proof.snapshot,proof.grant,id,actualNow(),actor,env);
  if(!reserved.ok)return result(!await authorized(authorize)?"connection_changed":reserved.code==="storage_unavailable"?"storage_unavailable":reserved.code==="storage_conflict"?"storage_conflict":"connection_changed");
  let secret:string;
  try{secret=await deriveManagedTwitchEventSubSecret(env.TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET!,reserved.record);}
  catch{return result("configuration_invalid","reserved");}
  if(!await authorized(authorize))return result("connection_changed","reserved");
  const submitted=await submitManagedRegistration(env.DB,reserved.record,proof.snapshot,proof.grant,actualNow(),actor,env);
  if(!submitted.ok){
    // No create has happened in this invocation. An ambiguous DB submit
    // must not be retried; preserve whichever durable state actually won.
    return result(!await authorized(authorize)?"connection_changed":submitted.code==="storage_unavailable"?"storage_unavailable":submitted.code==="storage_conflict"?"storage_conflict":"connection_changed","reserved");
  }
  const record=submitted.record,intent=submitted.intent;
  if(!await authorized(authorize))return freezeAfterEffect(env,record,actualNow());
  try{
    const observed=await createTwitchBotChatSubscription({env,broadcasterId:intent.broadcasterId,botUserId:intent.botUserId,callback:intent.callback,secret,beforeProviderRequest:async()=>await authorized(authorize)&&await managedRegistrationSubmitStillCurrent(env.DB,record,actualNow(),actor,env)});
    if(observed.status!=="webhook_callback_verification_pending"&&observed.status!=="enabled")return freezeAfterEffect(env,record,actualNow());
    const persisted=await persistCorrelatedManagedRegistrationObservation(env.DB,record,proof.snapshot,{
      attemptId:record.attemptId,id:observed.id,type:observed.type,version:observed.version,
      broadcasterId:observed.condition.broadcaster_user_id,botId:observed.condition.user_id,callback:intent.callback,status:observed.status
    },actualNow());
    if(!persisted.ok)return freezeAfterEffect(env,record,actualNow());
    return statusForRecord(env,persisted.record,actualNow());
  }catch{return freezeAfterEffect(env,record,actualNow());}
}
/** Explicit reconciliation, not a create retry. No provider write or runtime
 * activation. Only a locally correlated exact provider ID is queried, and
 * the exact record and current grants are rechecked after its GET.
 * An expired reservation may be cancelled only while still pre-dispatch;
 * a new explicit start would then be required.
 */
export async function reconcileManagedBotRegistration(env:ManagedRegistrationServiceEnv,siteId:string,now=Date.now(),authorize?:AuthorizationGuard,actor?:ManagedLifecycleActor):Promise<ManagedRegistrationServiceResult>{
  const blocked=gate(env,siteId,now);if(blocked)return blocked;
  const started=Date.now(),actualNow=()=>now+Math.max(0,Date.now()-started);
  const read=await readCurrentManagedRegistration(env.DB,siteId);
  if(!read.ok)return result("storage_unavailable");
  if(!read.record)return result("not_registered");
  let record=read.record;
  const status=await statusForRecord(env,record,actualNow());
  if(status.phase==="revoked"||status.phase==="uncertain"||status.code==="storage_unavailable"||status.code==="recovery_required"||record.callback!==env.TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL)return status;
  if(!await authorized(authorize))return result("connection_changed",record.state);
  if(record.state==="reserved"){
    if(actualNow()<record.expiresAtMs)return result("existing_attempt","reserved");
    const cancelled=await cancelExpiredManagedReservation(env.DB,record,actualNow(),actor,env);
    return cancelled.ok?result("cancelled","cancelled"):result(!await authorized(authorize)?"connection_changed":cancelled.code==="storage_unavailable"?"storage_unavailable":"storage_conflict","reserved");
  }
  if(record.state==="submitted")return actualNow()>=record.expiresAtMs?freezeAfterEffect(env,record,actualNow()):result("registration_pending","submitted");
  if(record.state==="pending_verification"){
    if(actualNow()>=record.expiresAtMs)return freezeAfterEffect(env,record,actualNow());
    const confirmed=await finalizeManagedCorrelation(env.DB,record,actualNow());
    if(!confirmed.ok)return freezeAfterEffect(env,record,actualNow());
    record=confirmed.record;
    if(record.state!=="verified")return result("registration_pending",record.state);
  }
  if(record.state!=="verified"||!record.subscriptionId)return result("operator_recovery_required",record.state);
  const proof=await readManagedRegistrationPreflight(env,siteId,fetch,actualNow());
  if(!proof.ok)return result(proof.code,record.state);
  if(!await verifyManagedRegistrationCurrentGrant(env.DB,record,proof.snapshot,proof.grant,actualNow())||!await isManagedRegistrationCorrelationComplete(env.DB,record,actualNow()))return result("connection_changed","verified");
  if(!await authorized(authorize))return result("connection_changed",record.state);
  try{
    const provider=await readTwitchBotChatSubscription({env,broadcasterId:record.channelUserId,botUserId:record.botUserId,callback:record.callback,subscriptionId:record.subscriptionId,beforeProviderRequest:()=>authorized(authorize)});
    const latest=await readManagedRegistrationAttempt(env.DB,siteId,record.attemptId);
    if(!latest.ok)return result("storage_unavailable","verified");
    if(!latest.record||!exactRecord(record,latest.record)||!await verifyManagedRegistrationCurrentGrant(env.DB,latest.record,proof.snapshot,proof.grant,actualNow())||!await isManagedRegistrationCorrelationComplete(env.DB,latest.record,actualNow()))return result("connection_changed","verified");
    if(!await authorized(authorize))return result("connection_changed","verified");
    const checked=result(provider?.status==="enabled"?"provider_enabled":"provider_not_enabled","verified");
    if(checked.code==="provider_enabled")reconciledEpochs.set(checked,Object.freeze({channelGeneration:proof.snapshot.channelGeneration,operatorGeneration:proof.snapshot.operatorGeneration}));
    return checked;
  }catch{return result("provider_unavailable","verified");}
}

/** Explicit re-attestation; no create/delete/role change or live dispatch.
 * Keep historical signed proof immutable and stop the previous command
 * release atomically with the new proof. A failed/uncertain write is not replayed. */
export async function recoverManagedBotRegistration(env:ManagedRegistrationServiceEnv,siteId:string,now=Date.now(),authorize?:AuthorizationGuard,actor?:ManagedLifecycleActor):Promise<ManagedRegistrationServiceResult>{
 const blocked=gate(env,siteId,now);if(blocked)return blocked;
 const started=Date.now(),actualNow=()=>now+Math.max(0,Date.now()-started);
 const read=await readCurrentManagedRegistration(env.DB,siteId);
 if(!read.ok)return result("storage_unavailable");
 const r=read.record;if(!r)return result("not_registered");
 const status=await statusForRecord(env,r,actualNow());
 if(status.code!=="recovery_required"||r.state!=="verified"||!r.subscriptionId)return status;
 const candidate=await readManagedRegistrationRecoveryCandidate(env.DB,r,actualNow());
 if(!candidate.ok)return result("storage_unavailable",r.state);
 if(!candidate.pair)return result("connection_changed",r.state);
 const proof=await readManagedRegistrationPreflight(env,siteId,fetch,actualNow());
 if(!proof.ok)return result(proof.code,r.state);
 if(!sameManagedEpochPair(proof.snapshot,candidate.pair)||!validManagedRecoveryGrant(r,proof.snapshot,proof.grant,actualNow()))return result("connection_changed",r.state);
 if(!await authorized(authorize))return result("connection_changed",r.state);
 try{
  const provider=await readTwitchBotChatSubscription({env,broadcasterId:r.channelUserId,botUserId:r.botUserId,callback:r.callback,subscriptionId:r.subscriptionId,beforeProviderRequest:()=>authorized(authorize)});
  if(provider?.status!=="enabled")return result("provider_not_enabled",r.state);
  const latest=await readManagedRegistrationAttempt(env.DB,siteId,r.attemptId);
  if(!latest.ok)return result("storage_unavailable",r.state);
  if(!latest.record||!exactRecord(r,latest.record))return result("connection_changed",r.state);
  if(!await authorized(authorize))return result("connection_changed",r.state);
  const recovered=await attestManagedRegistrationRecovery(env.DB,r,proof.snapshot,proof.grant,actualNow(),actor,env);
  return result(recovered,r.state);
 }catch{return result("provider_unavailable",r.state);}
}
