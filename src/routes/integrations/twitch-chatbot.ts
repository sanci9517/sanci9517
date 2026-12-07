import {DEFAULT_SITE_ID} from "../../core/site-context.ts";
import {routeManagedTwitchChatbotWebhook} from "./twitch-managed-bot-webhook.ts";
import {assertPrivateTwitchBotAllowed} from "../../core/twitch-managed-bot-private-fence.ts";
import {verifyTwitchChatbotEventSub,projectTwitchChatbotEventSub} from "../../core/twitch-chatbot-eventsub";
import {readSubscription,handleChatbotCommand} from "../../core/chatbot-runtime";
import {exchangeTwitchBotAuthorizationCode,TWITCH_BOT_OAUTH_CALLBACK_PATH} from "../../core/twitch-chatbot-oauth";
import {requireSiteAdminAccess} from "../../core/auth/schedule-editor-access";
import {getOwnedTwitchConnection} from "../../core/twitch-site-ownership";
import {recordChatbotTimerActivity} from "../../core/chatbot-timer-runtime";
import {handleChatbotModeration} from "../../core/chatbot-moderation-runtime";
import {handleTwitchChatbotCommunityEvent} from "../../core/chatbot-community";
import {awardVerifiedActivity} from "../../core/chatbot-runtime";
import {startChatbotCommandFlows,startChatbotKeywordFlows} from "../../core/chatbot-flow-dispatch";
import {admitChatbotNotification,processChatbotInbox,inboxActivationMatches,type InboxProcessor} from "../../core/chatbot-ingress";
import {handleChatbotViewerReward} from "../../core/chatbot-viewer-rewards";
import type {Env} from "../../types/env";
export async function twitchChatbotCallback(request:Request,env:Env,siteId:string){
 const user=await requireSiteAdminAccess(request,env,siteId);if(user instanceof Response)return user;
 const url=new URL(request.url);const code=url.searchParams.get("code"),state=url.searchParams.get("state");
 try{
  if(request.method!=="GET"||!code||!state||await readSubscription(env,siteId))throw Error("INVALID_CALLBACK");
  const owner=await getOwnedTwitchConnection(env,siteId,user.id);if(!owner||owner.status!=="connected")throw Error("CHANNEL_NOT_CONNECTED");
  await exchangeTwitchBotAuthorizationCode({env,siteId,userId:user.id,broadcasterId:owner.broadcasterId,redirectUri:new URL(TWITCH_BOT_OAUTH_CALLBACK_PATH,url).toString(),code,state});
  return Response.redirect(new URL("/admin/chatbot?connected=1",url).toString(),303);
 }catch{return Response.redirect(new URL("/admin/chatbot?connection_error=1",url).toString(),303);}
}
export const chatbotInboxProcessor=(env:Env):InboxProcessor=>async(event,verified,sub,revision)=>{
 const current=()=>inboxActivationMatches(env,{siteId:event.siteId,sub,revision});
 if(!await current())return "cancelled";
 const observation=await handleChatbotModeration(env,event,verified.deliveryId,sub,Date.now(),revision);
 if(observation.suppressDownstream)return "suppressed";
 if(!await current())return "cancelled";
 // All downstream operations are idempotent and fenced by the accepted revision.
 const [,community]=await Promise.all([recordChatbotTimerActivity(env,event,sub,Date.now(),revision),handleTwitchChatbotCommunityEvent(env,event.siteId,verified,revision,{acceptedSub:sub}),awardVerifiedActivity(env,event,sub,revision)]);
 if(!await current())return "cancelled";
 if(community.handled){if(community.send)await community.send();return "done";}
 const viewer=await handleChatbotViewerReward(env,event,verified.deliveryId,sub,{suppressDownstream:false,expectedRevision:revision});
 if(viewer.handled){if(viewer.send)await viewer.send();return "done";}
 const send=await handleChatbotCommand(env,event,verified.deliveryId,sub,revision);
 if(send)await Promise.all([send(),startChatbotCommandFlows(env,event,sub,revision)]);
 else await startChatbotKeywordFlows(env,event,sub,revision,verified);
 return "done";
};
export async function twitchChatbotWebhook(request:Request,env:Env,siteId:string,ctx:ExecutionContext,managedAlreadyChecked=false):Promise<Response>{
 if(siteId!==DEFAULT_SITE_ID)return new Response(null,{status:403});
 if(request.method!=="POST")return new Response(null,{status:405});
 // Select the durable managed binding before reading the request body or
 // trying a legacy signature. Never fall back after selecting managed.
 // Shared ingress may have already performed the managed check before
 // canonical host resolution. A byte-identical unclaimed handoff still
 // requires the independent legacy signature and durable private fence.
 if(!managedAlreadyChecked){
  const managed=await routeManagedTwitchChatbotWebhook(request,env,siteId,ctx);
  if(managed instanceof Response)return managed;
  if(managed instanceof Request)request=managed;
 }
 const secret=env.TWITCH_CHATBOT_EVENTSUB_SECRET||env.TWITCH_EVENTSUB_SECRET;if(!secret)return new Response(null,{status:503});
 let verified;try{verified=await verifyTwitchChatbotEventSub(request,secret);}catch{return new Response(null,{status:403});}
 try{
  try{await assertPrivateTwitchBotAllowed(env,siteId);}catch(err){return new Response(null,{status:err instanceof Error&&err.message==="TWITCH_BOT_MANAGED_BINDING_EXISTS"?403:503});}
  const sub=await readSubscription(env,siteId);if(!sub)return new Response(null,{status:403});
  const pending=sub.status==="registering"&&Date.now()-sub.updated_at<120000;
  const subscriptionId=sub.subscription_id??(pending&&verified.kind==="challenge"?verified.subscriptionId:"");
  const projection=projectTwitchChatbotEventSub(verified,{siteId,subscriptionId,broadcasterId:sub.broadcaster_id,botId:sub.bot_id,callback:sub.callback});
  if(projection.kind==="challenge"){
   if(!pending&&sub.status!=="webhook_callback_verification_pending"&&sub.status!=="enabled")return new Response(null,{status:403});
   const result=await env.DB.prepare("UPDATE chatbot_subscriptions SET subscription_id=?,status='enabled',updated_at=? WHERE site_id=? AND broadcaster_id=? AND bot_id=? AND callback=? AND (subscription_id IS NULL OR subscription_id=?) AND status IN ('registering','webhook_callback_verification_pending','enabled')").bind(subscriptionId,Date.now(),siteId,sub.broadcaster_id,sub.bot_id,sub.callback,subscriptionId).run();
   return result.meta.changes===1?new Response(projection.challenge,{headers:{"Content-Type":"text/plain","Cache-Control":"no-store"}}):new Response(null,{status:403});
  }
  if(projection.kind==="revocation"){
   await env.DB.batch([env.DB.prepare("UPDATE chatbot_subscriptions SET status='revoked',updated_at=? WHERE site_id=? AND subscription_id=?").bind(Date.now(),siteId,subscriptionId),env.DB.prepare("UPDATE chatbot_configs SET paused=1,updated_at=? WHERE site_id=?").bind(Date.now(),siteId),env.DB.prepare("UPDATE chatbot_flow_runs SET status='cancelled',lease_token=NULL,lease_until=NULL WHERE site_id=? AND status='active'").bind(siteId),env.DB.prepare("UPDATE chatbot_chat_inbox SET state='cancelled',lease_token=NULL,lease_until_ms=NULL,sealed_text=NULL,sealed_iv=NULL,finalized_at_ms=? WHERE site_id=? AND state IN ('queued','leased')").bind(Date.now(),siteId)]);
  }else if(projection.kind==="event"&&sub.status==="enabled"){
   // Only acknowledge actionable notifications after an atomic durable admission.
   // Duplicate and intentionally capped/inactive messages receive a 2xx without
   // invoking effects. Pending work can be recovered by the existing cron.
   const accepted=await admitChatbotNotification(env,siteId,verified,sub);
   if(accepted.status==="queued"||accepted.status==="duplicate"){
    ctx.waitUntil(processChatbotInbox(env,siteId,accepted.messageId,chatbotInboxProcessor(env)).catch(()=>console.error("Chatbot inbox processing unavailable")));
   }
  }
  return new Response(null,{status:204});
 }catch{return new Response(null,{status:503});}
}
