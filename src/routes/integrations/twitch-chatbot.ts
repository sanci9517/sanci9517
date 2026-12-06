import {verifyTwitchChatbotEventSub,projectTwitchChatbotEventSub} from "../../core/twitch-chatbot-eventsub";
import {readSubscription,handleChatbotCommand} from "../../core/chatbot-runtime";
import {exchangeTwitchBotAuthorizationCode,TWITCH_BOT_OAUTH_CALLBACK_PATH} from "../../core/twitch-chatbot-oauth";
import {requireSiteAdminAccess} from "../../core/auth/schedule-editor-access";
import {getOwnedTwitchConnection} from "../../core/twitch-site-ownership";
import {recordChatbotTimerActivity} from "../../core/chatbot-timer-runtime";
import {handleChatbotModeration} from "../../core/chatbot-moderation-runtime";
import {acceptTwitchChatbotCommunityEvent} from "../../core/chatbot-community";
import {awardVerifiedActivity} from "../../core/chatbot-runtime";
import {startChatbotCommandFlows} from "../../core/chatbot-flow-dispatch";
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
export async function twitchChatbotWebhook(request:Request,env:Env,siteId:string,ctx:ExecutionContext):Promise<Response>{
 if(request.method!=="POST")return new Response(null,{status:405});
 const secret=env.TWITCH_CHATBOT_EVENTSUB_SECRET||env.TWITCH_EVENTSUB_SECRET;if(!secret)return new Response(null,{status:503});
 let verified;try{verified=await verifyTwitchChatbotEventSub(request,secret);}catch{return new Response(null,{status:403});}
 try{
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
   await env.DB.batch([env.DB.prepare("UPDATE chatbot_subscriptions SET status='revoked',updated_at=? WHERE site_id=? AND subscription_id=?").bind(Date.now(),siteId,subscriptionId),env.DB.prepare("UPDATE chatbot_configs SET paused=1,updated_at=? WHERE site_id=?").bind(Date.now(),siteId),env.DB.prepare("UPDATE chatbot_flow_runs SET status='cancelled',lease_token=NULL,lease_until=NULL WHERE site_id=? AND status='active'").bind(siteId)]);
  }else if(projection.kind==="event"&&sub.status==="enabled"){
   // A moderation write can require multiple bounded provider requests. ACK
   // the signed/bound delivery promptly and use the Workers lifetime extension.
   // A punished or uncertain message must not trigger rewards/commands.
   const event=projection.event,deliveryId=projection.deliveryId;
   ctx.waitUntil((async()=>{
    const observation=await handleChatbotModeration(env,event,deliveryId,sub);
    if(observation.suppressDownstream)return;
    await Promise.all([recordChatbotTimerActivity(env,event,sub),acceptTwitchChatbotCommunityEvent(env,siteId,verified),awardVerifiedActivity(env,event,sub)]);
    const send=await handleChatbotCommand(env,event,deliveryId,sub);
    if(send)await Promise.all([send(),startChatbotCommandFlows(env,event,sub)]);
   })().catch(()=>console.error("Chatbot event processing failed")));
  }
  return new Response(null,{status:204});
 }catch{return new Response(null,{status:503});}
}
