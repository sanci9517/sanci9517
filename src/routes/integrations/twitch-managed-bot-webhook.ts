/**
 * Gated managed EventSub handshake/revocation routing. The site is resolved
 * by the canonical host router before reaching this function; no request
 * header/body/ID can choose a target or derived secret. Notifications are
 * never dispatched to the private bot. Managed command execution has its own
 * independent, explicit activation gate and durable at-most-once admission.
 */
import type {Env} from "../../types/env.ts";
import {getCanonicalSiteContext} from "../../core/site-context";
import {managedRegistrationAvailability} from "../../core/twitch-managed-bot-registration-service.ts";
import {readCurrentManagedRegistration,readManagedRegistrationCorrelation,persistCorrelatedManagedRegistrationChallenge,persistCorrelatedManagedRegistrationRevocation} from "../../core/twitch-managed-bot-registration-store.ts";
import {verifyTwitchChatbotEventSub,projectTwitchChatbotEventSub} from "../../core/twitch-chatbot-eventsub.ts";
import {prepareManagedBotCommandNotification} from "../../core/twitch-managed-bot-command-runtime.ts";
import {deriveManagedTwitchEventSubSecret,verifyManagedTwitchRegistrationChallenge,verifyManagedTwitchRegistrationRevocation} from "../../core/twitch-managed-bot-eventsub-correlation.ts";

type WebhookEnv=Env & {TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET?:string};
const empty=(status:number)=>new Response(null,{status,headers:{"Cache-Control":"no-store"}});
function denied(code:string):Response {
 // A safe non-2xx asks Twitch to retry a potentially transient CAS/storage
 // failure. Never leak provider payload, credentials, ids or proof details.
 return empty(code==="storage_unavailable"||code==="storage_conflict"?503:403);
}
/** null => only the pre-existing private path may continue. Once an unresolved
 * managed row is observed, all failures terminate this request; never retry
 * with the legacy shared secret. The schema flag is intentionally separate
 * from feature enablement so pausing the feature does not erase its fence. */
export async function routeManagedTwitchChatbotWebhook(request:Request,env:WebhookEnv,siteId:string,ctx?:ExecutionContext):Promise<Response|null>{
 if(env.TWITCH_MANAGED_BOT_SCHEMA_READY!=="enabled")return null;
 if(siteId!==getCanonicalSiteContext().siteId)return empty(403);
 if(request.method!=="POST")return empty(405);
 const current=await readCurrentManagedRegistration(env.DB,siteId);
 if(!current.ok)return empty(503);
 const r=current.record;
 if(!r)return null;
 const callback=env.TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL,root=env.TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET;
 if(managedRegistrationAvailability(env)!=="ready"||!callback||!root||
   root===env.TWITCH_CHATBOT_EVENTSUB_SECRET||root===env.TWITCH_EVENTSUB_SECRET||
   r.siteId!==siteId||r.callback!==callback||request.url!==callback)return empty(503);
 // Header type only chooses the appropriate signature-verified parser.
 // The selected registration is already fixed by trusted site storage.
 const kind=request.headers.get("Twitch-Eventsub-Message-Type");
 if(kind==="notification"){
  if(r.state!=="verified"||!r.subscriptionId)return empty(403);
  if(env.TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY==="enabled"){
   if(!ctx)return empty(503);
   try{
    const admission=await prepareManagedBotCommandNotification(env,siteId,request);
    if(admission.code==="reserved"){
     // No provider calls before the durable admission. Only one dispatch
     // capability is returned, and a crash never replays an uncertain send.
     ctx.waitUntil(admission.dispatch().catch(()=>console.error("Managed chatbot command dispatch unavailable")));
     return empty(204);
    }
    if(admission.code==="invalid")return empty(403);
    if(admission.code==="storage_unavailable")return empty(503);
    return empty(204);
   }catch{return empty(503);}
  }
  // An installed subscription can receive notifications before command mode
  // is enabled. Authenticate exact binding then discard; never invoke private
  // automation or cause Twitch to revoke a healthy idle subscription.
  try{
   const verified=await verifyTwitchChatbotEventSub(request,await deriveManagedTwitchEventSubSecret(root,r));
   if(verified.kind!=="notification")return empty(403);
   const projection=projectTwitchChatbotEventSub(verified,{siteId,subscriptionId:r.subscriptionId,broadcasterId:r.channelUserId,botId:r.botUserId,callback:r.callback});
   return projection.kind==="event"||projection.kind==="ignored"?empty(204):empty(403);
  }catch{return empty(403);}
 }
 if(kind!=="webhook_callback_verification"&&kind!=="revocation")return empty(403);
 const now=Date.now();
 if(kind==="webhook_callback_verification"){
  let proof;
  try{proof=await verifyManagedTwitchRegistrationChallenge(request,root,r,now);}
  catch{return empty(403);}
  const result=await persistCorrelatedManagedRegistrationChallenge(env.DB,r,proof,Date.now());
  if(!result.ok)return denied(result.code);
  // Only after exact durable proof CAS. This is not activation readiness.
  // A later create response still must match the correlated provider ID.
  return new Response(result.challenge,{status:200,headers:{"Content-Type":"text/plain; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
 }
 const evidence=await readManagedRegistrationCorrelation(env.DB,siteId,r.attemptId);
 if(!evidence.ok)return empty(503);
 if(!evidence.evidence)return empty(503);
 let proof;
 try{proof=await verifyManagedTwitchRegistrationRevocation(request,root,r,evidence.evidence.challengeSubscriptionId,now);}
 catch{return empty(403);}
 const result=await persistCorrelatedManagedRegistrationRevocation(env.DB,r,proof,Date.now());
 // Revocations do not require a live/fresh operator or channel grant. The
 // proof ledger denies subsequent correlation readiness, without asserting
 // provider deletion or clearing the unresolved uniqueness blocker.
 return result.ok?empty(204):denied(result.code);
}
