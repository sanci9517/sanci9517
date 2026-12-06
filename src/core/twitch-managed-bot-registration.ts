/**
 * 49.7.A — managed Twitch registration preparation. Pure, server-internal
 * transition functions. No provider requests, DB writes, credentials or runtime
 * activation. The caller must persist each transition with atomic CAS against
 * the complete previous generation/version before exposing/performing effects.
 * Never accept a browser-supplied snapshot or provider observation.
 */
import { TWITCH_BOT_EVENTSUB_CALLBACK_PATH } from "./twitch-chatbot-oauth.ts";
import { TWITCH_CHATBOT_SUBSCRIPTION_TYPE, TWITCH_CHATBOT_SUBSCRIPTION_VERSION, projectTwitchChatbotEventSub, type VerifiedTwitchChatbotEventSub } from "./twitch-chatbot-eventsub.ts";
import { TWITCH_CHATBOT_CHANNEL_SCOPE, hasTwitchChatbotGrant } from "./twitch-chatbot-sender.ts";

const ID = /^[A-Za-z0-9_-]{1,128}$/u;
const USER = /^\d{1,32}$/u;
const ATTEMPT = /^[A-Za-z0-9_-]{32,128}$/u;
const SCOPE = /^[a-z][a-z0-9_:.-]{1,100}$/u;
const PROOF_TTL_MS = 60_000;
const MIN_VALID_MS = 60_000;
const LEASE_MS = 120_000;

type Fence = Readonly<{
  siteId:string; channelConnectionId:string; channelUserId:string;
  channelGeneration:string; operatorGeneration:string; botUserId:string;
  clientId:string; callback:string;
}>;
/** Trusted read-only snapshot from current tenant connection + operator store. */
export type ManagedRegistrationSnapshot = Fence & Readonly<{
  enabled:boolean; channelConnected:boolean; conflict:boolean;
}>;
/** Internal fresh provider validation proof. Not the public readiness result. */
export type ManagedRegistrationGrant = Fence & Readonly<{
  validatedAtMs:number; expiresAtMs:number; channelScopes:readonly string[]; botScopes:readonly string[];
}>;
type State = "reserved"|"submitted"|"pending_verification"|"verified"|"uncertain"|"revoked"|"cancelled";
export type ManagedRegistrationRecord = Fence & Readonly<{
  schema:1; attemptId:string; version:number; state:State; createdAtMs:number;
  expiresAtMs:number; subscriptionId:string|null; updatedAtMs:number;
}>;
type FailureCode = "invalid"|"stale"|"blocked"|"grant_required"|"state_conflict"|"provider_mismatch"|"challenge_unbound";
type Failure = Readonly<{ok:false; code:FailureCode}>;
type Success = Readonly<{ok:true; record:ManagedRegistrationRecord}>;
type Outcome = Failure|Success;
type Intent = Readonly<{
  broadcasterId:string; botUserId:string; callback:string;
  type:typeof TWITCH_CHATBOT_SUBSCRIPTION_TYPE; version:typeof TWITCH_CHATBOT_SUBSCRIPTION_VERSION;
}>;
export type ManagedRegistrationSubmit = Failure | (Success & Readonly<{intent:Intent}>);
const failure=(code:FailureCode):Failure=>Object.freeze({ok:false,code});
const success=(record:ManagedRegistrationRecord):Success=>Object.freeze({ok:true,record:Object.freeze(record)});
const id=(value:unknown,regex=ID):value is string=>typeof value==="string"&&regex.test(value);
const ms=(value:unknown):value is number=>typeof value==="number"&&Number.isSafeInteger(value)&&value>=0;
const scopes=(value:unknown):value is readonly string[]=>Array.isArray(value)&&value.length<=256&&Array.from(value).every(s=>id(s,SCOPE));
function callback(value:unknown):boolean {
  if(typeof value!=="string"||value.length>2048)return false;
  try {const u=new URL(value);return u.protocol==="https:"&&u.pathname===TWITCH_BOT_EVENTSUB_CALLBACK_PATH&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&u.toString()===value;}catch{return false;}
}
function validFence(v:Fence):boolean {
  return !!v&&id(v.siteId)&&id(v.channelConnectionId)&&id(v.channelGeneration)&&id(v.operatorGeneration)&&id(v.clientId)&&id(v.channelUserId,USER)&&id(v.botUserId,USER)&&v.channelUserId!==v.botUserId&&callback(v.callback);
}
function exact(v:Fence,w:Fence):boolean {
  return v.siteId===w.siteId&&v.channelConnectionId===w.channelConnectionId&&v.channelUserId===w.channelUserId&&v.channelGeneration===w.channelGeneration&&v.operatorGeneration===w.operatorGeneration&&v.botUserId===w.botUserId&&v.clientId===w.clientId&&v.callback===w.callback;
}
function fence(v:Fence):Fence {
  return {siteId:v.siteId,channelConnectionId:v.channelConnectionId,channelUserId:v.channelUserId,channelGeneration:v.channelGeneration,operatorGeneration:v.operatorGeneration,botUserId:v.botUserId,clientId:v.clientId,callback:v.callback};
}
function snapshot(s:ManagedRegistrationSnapshot,now:number):Failure|null {
  if(!ms(now)||!validFence(s)||typeof s.enabled!=="boolean"||typeof s.channelConnected!=="boolean"||typeof s.conflict!=="boolean")return failure("invalid");
  return !s.enabled||!s.channelConnected||s.conflict?failure("blocked"):null;
}
function grant(s:Fence,g:ManagedRegistrationGrant,now:number):boolean {
  if(!validFence(g)||!exact(s,g)||!ms(g.validatedAtMs)||!ms(g.expiresAtMs)||g.validatedAtMs>now||now-g.validatedAtMs>PROOF_TTL_MS||g.expiresAtMs-now<=MIN_VALID_MS||!scopes(g.channelScopes)||!scopes(g.botScopes)||!g.channelScopes.includes(TWITCH_CHATBOT_CHANNEL_SCOPE))return false;
  const facts={broadcasterId:s.channelUserId,botId:s.botUserId,broadcasterScopes:g.channelScopes,botScopes:g.botScopes};
  return hasTwitchChatbotGrant(facts,"read")&&hasTwitchChatbotGrant(facts,"write");
}
function validRecord(r:ManagedRegistrationRecord):boolean {
  return validFence(r)&&r.schema===1&&id(r.attemptId,ATTEMPT)&&Number.isSafeInteger(r.version)&&r.version>=1&&r.version<Number.MAX_SAFE_INTEGER&&ms(r.createdAtMs)&&ms(r.updatedAtMs)&&ms(r.expiresAtMs)&&r.expiresAtMs===r.createdAtMs+LEASE_MS&&r.updatedAtMs>=r.createdAtMs&&["reserved","submitted","pending_verification","verified","uncertain","revoked","cancelled"].includes(r.state)&&(r.subscriptionId===null||id(r.subscriptionId))&&((r.state==="reserved"||r.state==="submitted")?r.subscriptionId===null:(r.state==="pending_verification"||r.state==="verified"||r.state==="revoked")?r.subscriptionId!==null:true);
}
function current(r:ManagedRegistrationRecord,s:ManagedRegistrationSnapshot,now:number):Failure|null {
  const err=snapshot(s,now);if(err)return err;
  if(!validRecord(r))return failure("invalid");
  return !exact(r,s)||now<r.updatedAtMs?failure("stale"):null;
}
function advance(r:ManagedRegistrationRecord,state:State,now:number,subscriptionId=r.subscriptionId):Success{
  // Copy known fields only, including no tokens or unknown input properties.
  return success({...fence(r),schema:1,attemptId:r.attemptId,version:r.version+1,state,subscriptionId,createdAtMs:r.createdAtMs,expiresAtMs:r.expiresAtMs,updatedAtMs:now});
}
/**
 * Reserve exactly one attempt per site and globally unique app/broadcaster/bot
 * pair, using a cryptographically generated server-side attempt ID and an
 * atomic insert that checks competing private/managed bindings. Caller must
 * generate the ID; this pure planner never issues a provider write.
 */
export function prepareManagedRegistration(s:ManagedRegistrationSnapshot,g:ManagedRegistrationGrant,attemptId:string,now:number):Outcome {
  const err=snapshot(s,now);if(err)return err;
  if(!id(attemptId,ATTEMPT)||now>Number.MAX_SAFE_INTEGER-LEASE_MS)return failure("invalid");
  if(!grant(s,g,now))return failure("grant_required");
  return success({...fence(s),schema:1,attemptId,version:1,state:"reserved",subscriptionId:null,createdAtMs:now,expiresAtMs:now+LEASE_MS,updatedAtMs:now});
}
/** CAS "submitted" BEFORE dispatching exactly one app-token POST with this
 * intent. A crash/timeout after CAS is ambiguous; never replay the POST. */
export function prepareManagedRegistrationSubmit(r:ManagedRegistrationRecord,s:ManagedRegistrationSnapshot,g:ManagedRegistrationGrant,now:number):ManagedRegistrationSubmit {
  const err=current(r,s,now);if(err)return err;
  if(r.state!=="reserved")return failure("state_conflict");
  if(now>=r.expiresAtMs)return failure("stale");
  if(!grant(s,g,now))return failure("grant_required");
  const intent=Object.freeze({broadcasterId:r.channelUserId,botUserId:r.botUserId,callback:r.callback,type:TWITCH_CHATBOT_SUBSCRIPTION_TYPE,version:TWITCH_CHATBOT_SUBSCRIPTION_VERSION});
  return Object.freeze({...advance(r,"submitted",now),intent});
}
/** A provider create observation must come from the single attempt's trusted
 * HTTP response decoder; never a browser request or guessed ID. An ambiguous
 * result freezes the attempt for operator reconciliation, not automatic retry. */
export type ManagedRegistrationObservation = Readonly<{
  attemptId:string; id:string; type:string; version:string; broadcasterId:string;
  botId:string; callback:string; status:"webhook_callback_verification_pending"|"enabled";
}>;
export function recordManagedRegistrationObservation(r:ManagedRegistrationRecord,s:ManagedRegistrationSnapshot,o:ManagedRegistrationObservation,now:number):Outcome {
  const err=current(r,s,now);if(err)return err;
  if(r.state!=="submitted")return failure("state_conflict");
  if(now>=r.expiresAtMs)return failure("stale");
  if(!o||o.attemptId!==r.attemptId||!id(o.id)||o.type!==TWITCH_CHATBOT_SUBSCRIPTION_TYPE||o.version!==TWITCH_CHATBOT_SUBSCRIPTION_VERSION||o.broadcasterId!==r.channelUserId||o.botId!==r.botUserId||o.callback!==r.callback||!["webhook_callback_verification_pending","enabled"].includes(o.status))return failure("provider_mismatch");
  // Even an "enabled" create response alone is not our signed callback proof.
  return advance(r,"pending_verification",now,o.id);
}
export function markManagedRegistrationUncertain(r:ManagedRegistrationRecord,now:number):Outcome {
  if(!ms(now)||!validRecord(r)||now<r.updatedAtMs)return failure("invalid");
  if(r.state!=="submitted"&&r.state!=="pending_verification")return failure("state_conflict");
  return advance(r,"uncertain",now);
}
/** Only the existing HMAC-verified branded envelope is accepted. Current
 * transport uses a fixed callback without a generation nonce; a challenge
 * with unknown subscription ID therefore cannot safely bind an attempt.
 * The registration transport needs a provable correlation strategy before
 * live managed registration can be enabled. Never copy a challenge value to
 * a record/log. Return it only after durable CAS succeeds. */
export type ManagedRegistrationChallenge = Failure | (Success & Readonly<{challenge:string}>);
export function acceptManagedRegistrationChallenge(r:ManagedRegistrationRecord,s:ManagedRegistrationSnapshot,event:VerifiedTwitchChatbotEventSub,now:number):ManagedRegistrationChallenge {
  const err=current(r,s,now);if(err)return err;
  if(!r.subscriptionId)return failure("challenge_unbound");
  if(r.state!=="pending_verification"&&r.state!=="verified")return failure("state_conflict");
  if(now>=r.expiresAtMs||!event||event.occurredAtMs<r.createdAtMs||event.occurredAtMs>now)return failure("stale");
  try{
    const p=projectTwitchChatbotEventSub(event,{siteId:r.siteId,subscriptionId:r.subscriptionId,broadcasterId:r.channelUserId,botId:r.botUserId,callback:r.callback});
    if(p.kind!=="challenge")return failure("provider_mismatch");
    // A lost HTTP acknowledgement may cause a legitimate retry. Keep it
    // generation-fenced and accept only the same bound provider object.
    return Object.freeze({...advance(r,"verified",now),challenge:p.challenge});
  }catch{return failure("provider_mismatch");}
}
/** New automation must not use a record merely because it was submitted,
 * provider-enabled, or verified earlier under a different grant generation.
 * This is a gate for subsequent activation checks, not an activation command.
 * A returned challenge can be lost in transit: separately require an exact
 * provider GET reporting enabled before activation, plus runtime binding. */
export function isManagedRegistrationVerified(r:ManagedRegistrationRecord,s:ManagedRegistrationSnapshot,g:ManagedRegistrationGrant,now:number):boolean {
  return current(r,s,now)===null&&r.state==="verified"&&grant(s,g,now);
}
