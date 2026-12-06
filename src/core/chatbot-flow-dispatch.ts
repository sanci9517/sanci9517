import {advanceChatbotFlowRun,createChatbotFlowRun,listDueChatbotFlowRuns,type ChatbotFlowExecutor,type FlowRuntimeIdentity} from "./chatbot-flow-runtime";
import {compileDraft,readWorkspace} from "./chatbot-workspace";
import {parseChatbotCommand} from "./chatbot-commands";
import {compileChatbotFlow,type FlowCapability} from "./chatbot-flows";
import {readSubscription,broadcasterGrant,type SubscriptionRow} from "./chatbot-runtime";
import {ensureValidTwitchBotConnection,getTwitchBotAppToken} from "./twitch-chatbot-oauth";
import {sendTwitchChatbotMessage} from "./twitch-chatbot-sender";
import {createChatbotOverlayEvent,chatbotOverlayDetailsStatement} from "./chatbot-overlay";
import {providerEventFlowAuthorized} from "./chatbot-provider-events";
import type {TwitchChatbotInboundEvent} from "./twitch-chatbot-eventsub";
import type {Env} from "../types/env";
const readySql="SELECT 1 FROM chatbot_configs c JOIN chatbot_subscriptions s USING(site_id) JOIN bot_connections b USING(site_id) WHERE c.site_id=? AND c.active_revision=? AND c.paused=0 AND s.status='enabled' AND s.broadcaster_id=? AND s.bot_id=? AND b.status='connected' AND b.channel_id=s.broadcaster_id AND b.bot_user_id=s.bot_id";
const current=async(env:Env,i:FlowRuntimeIdentity)=>Boolean(await env.DB.prepare(readySql+" AND EXISTS(SELECT 1 FROM chatbot_flow_runs r WHERE r.site_id=c.site_id AND r.run_id=? AND r.status='active' AND r.revision=c.active_revision)").bind(i.siteId,i.revision,i.channelId,i.botUserId,i.runId).first())&&await providerEventFlowAuthorized(env,i);
const executor=(env:Env):ChatbotFlowExecutor=>({
 async capabilities(i){
  if(!(await current(env,i)))return [];
  const c:FlowCapability[]=["twitch.chat.send"];
  const overlay=await env.DB.prepare("SELECT 1 FROM chatbot_overlay_tokens WHERE site_id=? AND overlay_id='main' AND enabled=1 AND revoked_at_ms IS NULL AND expires_at_ms>?").bind(i.siteId,Date.now()).first();
  if(overlay)c.push("overlay.emit");
  return c;
 },
 async dispatch(i,intent){
  const now=Date.now();if(now>intent.expiresAtMs||!(await current(env,i)))return "failed";
  const action=intent.action;
  if(action.kind==="overlay.emit"){
   if(action.overlayId!=="main")return "failed";
   const event=createChatbotOverlayEvent(action.event,now,undefined,action.text?{text:action.text}:undefined);if(!event)return "failed";
   try{
    const insert=env.DB.prepare(`INSERT INTO chatbot_overlay_events(site_id,overlay_id,event_id,kind,occurred_at_ms,expires_at_ms)
    SELECT ?,'main',?,?,?,? WHERE EXISTS(${readySql})
     AND EXISTS(SELECT 1 FROM chatbot_flow_runs WHERE site_id=? AND run_id=? AND status='active' AND revision=?)
     AND EXISTS(SELECT 1 FROM chatbot_overlay_tokens WHERE site_id=? AND overlay_id='main' AND enabled=1 AND revoked_at_ms IS NULL AND expires_at_ms>?)
     AND (SELECT count(*) FROM chatbot_overlay_events WHERE site_id=? AND overlay_id='main' AND occurred_at_ms>?)<10`).bind(i.siteId,event.id,event.kind,event.occurredAtMs,event.expiresAtMs,i.siteId,i.revision,i.channelId,i.botUserId,i.siteId,i.runId,i.revision,i.siteId,now,i.siteId,now-60000);
    const detail=chatbotOverlayDetailsStatement(env.DB,i.siteId,"main",event);
    const written=await env.DB.batch([insert,...(detail?[detail]:[])]);
    return written[0].meta.changes===1&&(!detail||written[1].meta.changes===1)?"succeeded":"failed";
   }catch{return "uncertain";}
  }
  if(action.kind!=="chat.reply"||action.text.startsWith("/")||!env.TWITCH_CLIENT_ID)return "failed";
  const sub=await readSubscription(env,i.siteId);
  if(!sub||sub.status!=="enabled"||sub.bot_id!==i.botUserId||sub.broadcaster_id!==i.channelId)return "failed";
  let token,bot,grant;
  try{bot=await ensureValidTwitchBotConnection(env,i.siteId);if(bot.botUserId!==i.botUserId||bot.channelId!==i.channelId)return "failed";grant=await broadcasterGrant(env,i.siteId,i.channelId,i.botUserId);token=await getTwitchBotAppToken(env);}catch{return "failed";}
  const key="flow:"+intent.effectKey;let status="cancelled",claimedHere=false;
  try{
   const claimed=await env.DB.prepare(`INSERT INTO chatbot_outbox(site_id,message_id,revision,command_id,user_id,created_at,status)
    SELECT ?,?,?,?,?,?,'reserved' WHERE EXISTS(${readySql}) AND
    (SELECT count(*) FROM chatbot_outbox WHERE site_id=? AND created_at>=?)<10 AND
    (SELECT count(*) FROM chatbot_outbox WHERE site_id=? AND created_at>=?)<500 AND
    NOT EXISTS(SELECT 1 FROM chatbot_rate_limits WHERE site_id=? AND until_at>?) ON CONFLICT DO NOTHING`)
    .bind(i.siteId,key,i.revision,"flow:"+i.flowId,i.botUserId,now,i.siteId,i.revision,i.channelId,i.botUserId,i.siteId,now-60000,i.siteId,now-86400000,i.siteId,now).run();
   if(claimed.meta.changes!==1)return "failed";claimedHere=true;
   if(!(await current(env,i))||Date.now()>intent.expiresAtMs)return "failed";
   status="uncertain";
   const send=await sendTwitchChatbotMessage({clientId:env.TWITCH_CLIENT_ID,accessToken:token,broadcasterId:i.channelId,botId:i.botUserId,botScopes:bot.scopes,...grant,message:action.text});
   status=send.status;
   if(send.status==="rate_limited")await env.DB.prepare("INSERT INTO chatbot_rate_limits(site_id,until_at) VALUES(?,?) ON CONFLICT(site_id) DO UPDATE SET until_at=max(chatbot_rate_limits.until_at,excluded.until_at)").bind(i.siteId,Date.now()+Math.min(3600,Math.max(60,send.retryAfterSeconds??60))*1000).run();
   return send.status==="sent"?"succeeded":send.status==="uncertain"?"uncertain":"failed";
  }catch{return "uncertain";}finally{if(claimedHere)await env.DB.prepare("UPDATE chatbot_outbox SET status=? WHERE site_id=? AND message_id=? AND status='reserved'").bind(status,i.siteId,key).run();}
 }
});
// Trigger only after a normal command has passed its durable reservation gate.
export async function startChatbotCommandFlows(env:Env,evt:TwitchChatbotInboundEvent,sub:SubscriptionRow,expectedRevision?:number){
 const row=await readWorkspace(env,evt.siteId);if(!row||row.paused||!row.active_revision||!row.active_json||(expectedRevision!==undefined&&row.active_revision!==expectedRevision))return;
 const compiled=compileDraft(JSON.parse(row.active_json),{siteId:evt.siteId,channelId:evt.channelId,botUserId:sub.bot_id},row.active_revision);
 if(!compiled.ok)return;
 const parsed=parseChatbotCommand(evt.text,compiled.commands.prefix);if(!parsed)return;
 const command=compiled.commands.commands.find(c=>c.trigger===parsed.trigger||c.aliases.includes(parsed.trigger));if(!command)return;
 const accepted=await env.DB.prepare("SELECT 1 FROM chatbot_outbox WHERE site_id=? AND message_id=? AND revision=? AND command_id=? AND user_id=?").bind(evt.siteId,evt.messageId,row.active_revision,command.id,evt.userId).first();
 if(!accepted)return;
 let count=0;
 for(const raw of compiled.draft.flows){
  const r=compileChatbotFlow({...raw as object,siteId:evt.siteId,platform:"twitch",channelId:evt.channelId,revision:row.active_revision});
  if(!r.ok||!r.config.enabled||r.config.trigger.kind!=="chat.command"||r.config.trigger.reference!==command.id||count>=2)continue;
  count++;
  await createChatbotFlowRun(env.DB,{siteId:evt.siteId,channelId:evt.channelId,flowId:r.config.id,verified:true,trigger:r.config.trigger,occurrenceId:evt.messageId,occurredAtMs:evt.occurredAtMs,variables:{"user.id":evt.userId,"role.owner":evt.userId===evt.channelId,"role.moderator":evt.badges.includes("moderator"),"role.vip":evt.badges.includes("vip"),"role.subscriber":evt.badges.includes("subscriber")||evt.badges.includes("founder")}});
 }
}
export async function runDueChatbotFlows(env:Env){
 const keys=await listDueChatbotFlowRuns(env.DB,Date.now(),1),dispatch=executor(env);
 for(const key of keys)await advanceChatbotFlowRun(env.DB,key,dispatch);
}
