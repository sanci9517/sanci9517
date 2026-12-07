/** Authenticated multi-site ingress prerequisite.
 * One operator callback and bot can represent many channels. The unsigned
 * condition is only an indexed candidate hint; it never grants authority or
 * exposes a tenant identifier until the exact per-attempt HMAC and binding
 * have been verified. This is read-only routing, NOT permission to dispatch,
 * mutate registration, consume a global provider quota or use private mode.
 */
import type {ManagedRegistrationServiceEnv} from "./twitch-managed-bot-registration-service.ts";
import {managedRegistrationAvailability} from "./twitch-managed-bot-registration-service.ts";
import {readManagedRegistrationIngressCandidate,readCurrentManagedRegistration,readManagedRegistrationCorrelation} from "./twitch-managed-bot-registration-store.ts";
import type {ManagedRegistrationRecord} from "./twitch-managed-bot-registration.ts";
import {deriveManagedTwitchEventSubSecret,verifyManagedTwitchRegistrationChallenge,verifyManagedTwitchRegistrationRevocation} from "./twitch-managed-bot-eventsub-correlation.ts";
import {verifyTwitchChatbotEventSub,projectTwitchChatbotEventSub,TWITCH_CHATBOT_SUBSCRIPTION_TYPE,TWITCH_CHATBOT_SUBSCRIPTION_VERSION} from "./twitch-chatbot-eventsub.ts";
const MAX_BYTES=64*1024,ID=/^[A-Za-z0-9_-]{1,128}$/u,USER=/^\d{1,32}$/u;
const text=(value:unknown,re:RegExp):value is string=>typeof value==="string"&&re.test(value);
const obj=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==="object"&&!Array.isArray(value);
const clock=(value:unknown):value is number=>typeof value==="number"&&Number.isSafeInteger(value)&&value>=0&&value<=Number.MAX_SAFE_INTEGER-120000;
export const sameManagedWebhookRegistration=(a:ManagedRegistrationRecord,b:ManagedRegistrationRecord)=>a.schema===b.schema&&a.siteId===b.siteId&&a.attemptId===b.attemptId&&a.channelConnectionId===b.channelConnectionId&&a.channelUserId===b.channelUserId&&a.channelGeneration===b.channelGeneration&&a.operatorGeneration===b.operatorGeneration&&a.botUserId===b.botUserId&&a.clientId===b.clientId&&a.callback===b.callback&&a.createdAtMs===b.createdAtMs&&a.expiresAtMs===b.expiresAtMs&&a.state===b.state&&a.version===b.version&&a.subscriptionId===b.subscriptionId&&a.updatedAtMs===b.updatedAtMs;
type RoutingEnv=Pick<ManagedRegistrationServiceEnv,"DB"|"TWITCH_CLIENT_ID"|"TWITCH_MANAGED_BOT_USER_ID"|"TWITCH_MANAGED_BOT_ENABLED"|"TWITCH_MANAGED_BOT_SCHEMA_READY"|"TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE"|"TWITCH_MANAGED_BOT_REGISTRATION_READY"|"TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL"|"TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET"|"TWITCH_CHATBOT_EVENTSUB_SECRET"|"TWITCH_EVENTSUB_SECRET"|"TWITCH_TOKEN_ENCRYPTION_KEY"|"TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY">;
type Denied=Readonly<{kind:"denied";code:"disabled"|"invalid"|"storage_unavailable"|"registration_changed"}>;
export type AuthenticatedManagedWebhookIngress=Readonly<{kind:"authenticated";messageKind:"challenge"|"revocation"|"notification";record:ManagedRegistrationRecord;request:Request}>;
export type ManagedWebhookIngress=Denied|AuthenticatedManagedWebhookIngress;
// Internal private-path handoff only. The unsigned tuple has no unresolved
// registration under the configured app. It grants NO authorization; the
// canonical-only legacy handler must independently verify its secret and exact
// private subscription, and the canonical managed fence must still be empty.
type Unclaimed=Readonly<{kind:"unclaimed";request:Request}>;
type SharedIngress=ManagedWebhookIngress|Unclaimed;
const deny=(code:Denied["code"]):Denied=>Object.freeze({kind:"denied",code});
async function boundedBytes(request:Request):Promise<Uint8Array<ArrayBuffer>>{
 const declared=request.headers.get("content-length");
 if(declared!==null&&(!/^\d{1,6}$/u.test(declared)||Number(declared)>MAX_BYTES))throw Error("INVALID");
 if(!request.body)throw Error("INVALID");
 const reader=request.body.getReader(),bytes=new Uint8Array(MAX_BYTES);let length=0;
 try{
  while(true){const {done,value}=await reader.read();if(done)break;
   if(length+value.length>MAX_BYTES){void reader.cancel().catch(()=>undefined);throw Error("INVALID");}
   bytes.set(value,length);length+=value.length;
  }
 }finally{reader.releaseLock();}
 return bytes.subarray(0,length);
}
/** Consumes the original body once. A successful result carries a new
 * byte-identical Request only for a later trusted handler, which MUST still
 * re-authenticate, re-read registration, and atomically fence effects. No
 * result is an instruction to try a legacy key. Only the internal canonical
 * shared ingress wrapper may request a handoff for an entirely unclaimed
 * tuple; malformed, ambiguous, stale or failed signatures NEVER hand off.
 */
async function resolveIngress(request:Request,env:RoutingEnv,allowUnclaimed:boolean,now:number):Promise<SharedIngress>{
 if(managedRegistrationAvailability(env)!=="ready")return deny("disabled");
 const clientId=env.TWITCH_CLIENT_ID,botUserId=env.TWITCH_MANAGED_BOT_USER_ID,callback=env.TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL!,root=env.TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET!;
 if(!clock(now)||request.method!=="POST"||request.url!==callback||!text(clientId,ID)||!text(botUserId,USER))return deny("invalid");
 const headers=new Headers(request.headers);
 const kind=headers.get("Twitch-Eventsub-Message-Type");
 if(!["webhook_callback_verification","revocation","notification"].includes(kind??"")||headers.get("Twitch-Eventsub-Subscription-Type")!==TWITCH_CHATBOT_SUBSCRIPTION_TYPE||headers.get("Twitch-Eventsub-Subscription-Version")!==TWITCH_CHATBOT_SUBSCRIPTION_VERSION)return deny("invalid");
 // Pre-validate cheap signature/header structure and then bound the unsigned
 // parser. No attacker-directed tenant ID, callback or key enumeration.
 const delivery=headers.get("Twitch-Eventsub-Message-Id")??"",timestamp=headers.get("Twitch-Eventsub-Message-Timestamp")??"";
 if(!/^sha256=[0-9a-f]{64}$/iu.test(headers.get("Twitch-Eventsub-Message-Signature")??"")||!/^[\x21-\x7e]{1,512}$/u.test(delivery)||delivery.includes(",")||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/u.test(timestamp))return deny("invalid");
 try{
  const bytes=await boundedBytes(request);
  const body:unknown=JSON.parse(new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(bytes));
  if(!obj(body)||!obj(body.subscription))return deny("invalid");
  const sub=body.subscription;
  if(sub.type!==TWITCH_CHATBOT_SUBSCRIPTION_TYPE||sub.version!==TWITCH_CHATBOT_SUBSCRIPTION_VERSION||!text(sub.id,ID)||!obj(sub.condition)||!obj(sub.transport)||sub.transport.method!=="webhook"||sub.transport.callback!==callback||!text(sub.condition.user_id,USER)||!text(sub.condition.broadcaster_user_id,USER)||sub.condition.broadcaster_user_id===sub.condition.user_id)return deny("invalid");
  const candidate=await readManagedRegistrationIngressCandidate(env.DB,{clientId,channelUserId:sub.condition.broadcaster_user_id,botUserId:sub.condition.user_id,callback});
  if(!candidate.ok)return deny(candidate.code==="storage_unavailable"?"storage_unavailable":"invalid");
  const newRequest=()=>new Request(callback,{method:"POST",headers,body:bytes});
  const r=candidate.record;
  if(!r)return allowUnclaimed?Object.freeze({kind:"unclaimed",request:newRequest()}):deny("invalid");
  if(r.botUserId!==botUserId)return deny("invalid");
  let messageKind:AuthenticatedManagedWebhookIngress["messageKind"];
  if(kind==="webhook_callback_verification"){
   await verifyManagedTwitchRegistrationChallenge(newRequest(),root,r,now);
   messageKind="challenge";
  }else if(kind==="revocation"){
   const evidence=await readManagedRegistrationCorrelation(env.DB,r.siteId,r.attemptId);
   if(!evidence.ok)return deny("storage_unavailable");
   if(!evidence.evidence)return deny("registration_changed");
   await verifyManagedTwitchRegistrationRevocation(newRequest(),root,r,evidence.evidence.challengeSubscriptionId,now);
   messageKind="revocation";
  }else{
   if(r.state!=="verified"||!r.subscriptionId)return deny("invalid");
   const envelope=await verifyTwitchChatbotEventSub(newRequest(),await deriveManagedTwitchEventSubSecret(root,r),now);
   if(envelope.kind!=="notification"||envelope.occurredAtMs<r.createdAtMs)return deny("invalid");
   const projection=projectTwitchChatbotEventSub(envelope,{siteId:r.siteId,subscriptionId:r.subscriptionId,broadcasterId:r.channelUserId,botId:r.botUserId,callback:r.callback});
   if(projection.kind!=="event"&&projection.kind!=="ignored")return deny("invalid");
   const evidence=await readManagedRegistrationCorrelation(env.DB,r.siteId,r.attemptId);
   if(!evidence.ok)return deny("storage_unavailable");
   if(!evidence.evidence||evidence.evidence.challengeSubscriptionId!==r.subscriptionId||evidence.evidence.revoked||evidence.evidence.conflict)return deny("registration_changed");
   messageKind="notification";
  }
  const current=await readCurrentManagedRegistration(env.DB,r.siteId);
  if(!current.ok)return deny("storage_unavailable");
  if(!current.record||!sameManagedWebhookRegistration(current.record,r))return deny("registration_changed");
  // A verified terminal revocation is negative evidence, not a grant. Keep
  // accepting it after disconnect/inactivation so reactivation cannot revive
  // a revoked provider object. All positive evidence requires an active site.
  if(messageKind!=="revocation"){
   let active:{id:string}|null;
   try{active=await env.DB.prepare("SELECT id FROM sites WHERE id=? AND status='active'").bind(r.siteId).first<{id:string}>();}
   catch{return deny("storage_unavailable");}
   if(active?.id!==r.siteId)return deny("registration_changed");
  }
  return Object.freeze({kind:"authenticated",messageKind,record:r,request:newRequest()});
 }catch{return deny("invalid");}
}

/** Public-to-module prerequisite: an unclaimed tuple is still denied. */
export async function resolveManagedWebhookIngress(request:Request,env:RoutingEnv,now=Date.now()):Promise<ManagedWebhookIngress>{
 const result=await resolveIngress(request,env,false,now);
 return result.kind==="unclaimed"?deny("invalid"):result;
}
/** Only call from the canonical shared callback after checking the legacy
 * binding fence. Unclaimed is not authentication; the legacy signature and
 * exact canonical subscription are still mandatory. */
export function resolveSharedManagedWebhookIngress(request:Request,env:RoutingEnv,allowUnclaimed:boolean,now=Date.now()):Promise<SharedIngress>{
 return resolveIngress(request,env,allowUnclaimed,now);
}
