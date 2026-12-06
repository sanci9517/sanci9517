import {compileDraft,readWorkspace} from "./chatbot-workspace";
import {evaluateChatbotCommand,parseChatbotCommand} from "./chatbot-commands";
import {ensureValidTwitchBotConnection,getTwitchBotAppToken} from "./twitch-chatbot-oauth";
import {getValidTwitchAccessToken} from "./twitch-oauth";
import {sendTwitchChatbotMessage} from "./twitch-chatbot-sender";
import type {TwitchChatbotInboundEvent} from "./twitch-chatbot-eventsub";
import {readChatbotPoints,prepareChatbotCommandSpend,refundChatbotPoints,awardChatbotActivity} from "./chatbot-loyalty";
import {creatorLiveReader} from "./creator-live";
import type {Env} from "../types/env";
export type SubscriptionRow={subscription_id:string|null;broadcaster_id:string;bot_id:string;callback:string;status:string;updated_at:number};
export const readSubscription=(env:Env,siteId:string)=>env.DB.prepare("SELECT subscription_id,broadcaster_id,bot_id,callback,status,updated_at FROM chatbot_subscriptions WHERE site_id=?").bind(siteId).first<SubscriptionRow>();
export async function broadcasterGrant(env:Env,siteId:string,broadcasterId:string,botId:string){
 const row=await env.DB.prepare("SELECT id,scopes_json FROM site_twitch_connections WHERE site_id=? AND broadcaster_id=? AND status='connected'").bind(siteId,broadcasterId).first<{id:string;scopes_json:string}>();
 if(!row||!env.TWITCH_CLIENT_ID)throw Error("CHATBOT_CHANNEL_GRANT_REQUIRED");
 const token=await getValidTwitchAccessToken(env,siteId,"",row.id);
 const fresh=await env.DB.prepare("SELECT scopes_json FROM site_twitch_connections WHERE site_id=? AND id=? AND broadcaster_id=? AND status='connected'").bind(siteId,row.id,broadcasterId).first<{scopes_json:string}>();
 const scopes:unknown=JSON.parse(fresh?.scopes_json??"[]");
 if(!Array.isArray(scopes)||scopes.some(x=>typeof x!=="string"))throw Error("CHATBOT_CHANNEL_GRANT_REQUIRED");
 if(scopes.includes("channel:bot"))return {broadcasterScopes:scopes as string[],botIsModerator:false};
 if(!scopes.includes("moderation:read")&&!scopes.includes("channel:manage:moderators"))throw Error("CHATBOT_CHANNEL_GRANT_REQUIRED");
 const url=new URL("https://api.twitch.tv/helix/moderation/moderators");url.searchParams.set("broadcaster_id",broadcasterId);url.searchParams.set("user_id",botId);
 const response=await fetch(url,{headers:{"Client-Id":env.TWITCH_CLIENT_ID,Authorization:"Bearer "+token},redirect:"error",signal:AbortSignal.timeout(4000)});
 if(!response.ok)throw Error("CHATBOT_CHANNEL_GRANT_REQUIRED");
 const data=await response.json() as {data?:{user_id?:string}[]};if(!Array.isArray(data.data)||!data.data.some(x=>x.user_id===botId))throw Error("CHATBOT_CHANNEL_GRANT_REQUIRED");
 return {broadcasterScopes:scopes as string[],botIsModerator:true};
}
// Receipts and send reservations are atomic, with rolling minute/day budgets.
// No chat text or access token is persisted. An ambiguous send is never retried.
export async function handleChatbotCommand(env:Env,evt:TwitchChatbotInboundEvent,deliveryId:string,sub:SubscriptionRow,expectedRevision?:number){
 const row=await readWorkspace(env,evt.siteId);
 if(!row||row.paused||!row.active_json||!row.active_revision||sub.status!=="enabled"||(expectedRevision!==undefined&&row.active_revision!==expectedRevision))return;
 const compiled=compileDraft(JSON.parse(row.active_json),{siteId:evt.siteId,channelId:sub.broadcaster_id,botUserId:sub.bot_id},row.active_revision);
 if(!compiled.ok)return;
 const parsed=parseChatbotCommand(evt.text,compiled.commands.prefix);if(!parsed)return;
 const command=compiled.commands.commands.find(c=>c.trigger===parsed.trigger||c.aliases.includes(parsed.trigger));if(!command)return;
 const now=Date.now(),nonce=crypto.randomUUID();
 const account={siteId:evt.siteId,platform:"twitch" as const,userId:evt.userId};
 if(command.pointsCost>0&&!compiled.draft.loyalty.enabled)return;
 const balance=command.pointsCost>0?await readChatbotPoints(env.DB,account):0;
 let liveStatus:"live"|"offline"|"unknown"="unknown";
 if(command.availability!=="always"){
  const reading=await creatorLiveReader.read(env,evt.siteId,sub.broadcaster_id);
  if(reading.state==="fresh"&&reading.streamStatus==="live")liveStatus="live";
  else{const last=await env.DB.prepare("SELECT event_type,occurred_at,received_at FROM twitch_eventsub_events WHERE site_id=? AND broadcaster_id=? AND event_type IN ('stream.online','stream.offline') ORDER BY received_at DESC LIMIT 1").bind(evt.siteId,sub.broadcaster_id).first<{event_type:string;occurred_at:string;received_at:string}>();if(last?.event_type==="stream.offline"&&Date.parse(last.received_at)>=now-30000&&Date.parse(last.occurred_at)>=now-30000)liveStatus="offline";}
 }
 const decision=evaluateChatbotCommand(compiled.commands,evt,{nowMs:now,liveStatus,remainingMessageBudget:1,pointsBalance:balance??undefined});
 if(decision.status!=="ready"||!decision.intent.message||decision.intent.actionRef)return;
 const {intent}=decision;
 const spend=intent.pointsCost>0?prepareChatbotCommandSpend(env.DB,account,{sourceId:evt.messageId,amount:intent.pointsCost,nowMs:now,revision:intent.revision,commandId:intent.commandId}):null;
 if(intent.pointsCost>0&&!spend)return;
 const results=await env.DB.batch([
  env.DB.prepare("INSERT INTO chatbot_receipts(site_id,message_id,delivery_id,nonce,received_at) SELECT ?,?,?,?,? WHERE (SELECT count(*) FROM chatbot_receipts WHERE site_id=? AND received_at>=?)<2000 ON CONFLICT DO NOTHING").bind(evt.siteId,evt.messageId,deliveryId,nonce,now,evt.siteId,now-86400000),
  env.DB.prepare(`INSERT INTO chatbot_outbox(site_id,message_id,revision,command_id,user_id,created_at,status)
    SELECT ?,?,?,?,?,?,'reserved'
    WHERE EXISTS(SELECT 1 FROM chatbot_receipts WHERE site_id=? AND message_id=? AND nonce=?)
      AND EXISTS(SELECT 1 FROM chatbot_configs WHERE site_id=? AND active_revision=? AND paused=0 AND updated_at=?)
      AND EXISTS(SELECT 1 FROM chatbot_subscriptions WHERE site_id=? AND subscription_id=? AND status='enabled')
      AND (SELECT count(*) FROM chatbot_outbox WHERE site_id=? AND created_at>=?)<10
      AND (SELECT count(*) FROM chatbot_outbox WHERE site_id=? AND created_at>=?)<500
      AND NOT EXISTS(SELECT 1 FROM chatbot_outbox WHERE site_id=? AND command_id=? AND created_at>?)
      AND NOT EXISTS(SELECT 1 FROM chatbot_outbox WHERE site_id=? AND command_id=? AND user_id=? AND created_at>?)
      AND NOT EXISTS(SELECT 1 FROM chatbot_outbox WHERE site_id=? AND status='rate_limited' AND created_at>=?)
      AND NOT EXISTS(SELECT 1 FROM chatbot_rate_limits WHERE site_id=? AND until_at>?)
      AND (?=0 OR EXISTS(SELECT 1 FROM chatbot_loyalty_balances WHERE site_id=? AND platform='twitch' AND user_id=? AND balance>=?))
    ON CONFLICT DO NOTHING`).bind(evt.siteId,evt.messageId,intent.revision,intent.commandId,evt.userId,now,
    evt.siteId,evt.messageId,nonce,evt.siteId,intent.revision,row.updated_at,evt.siteId,sub.subscription_id,
    evt.siteId,now-60000,evt.siteId,now-86400000,
    evt.siteId,intent.commandId,now-intent.globalCooldownSeconds*1000,
    evt.siteId,intent.commandId,evt.userId,now-intent.userCooldownSeconds*1000,evt.siteId,now-60000,evt.siteId,now,intent.pointsCost,evt.siteId,evt.userId,intent.pointsCost),
  ...(spend?[spend]:[])
 ]);
 if(results[1].meta.changes!==1)return;
 if(spend&&results[2].results.length!==1){await env.DB.prepare("UPDATE chatbot_outbox SET status='cancelled' WHERE site_id=? AND message_id=? AND status='reserved'").bind(evt.siteId,evt.messageId).run();return;}
 return async()=>{
 let status="cancelled";
 try{
  const bot=await ensureValidTwitchBotConnection(env,evt.siteId);
  if(bot.botUserId!==sub.bot_id||bot.channelId!==sub.broadcaster_id)return;
  const grant=await broadcasterGrant(env,evt.siteId,sub.broadcaster_id,sub.bot_id);
  const appToken=await getTwitchBotAppToken(env);
  const ready=await env.DB.prepare("SELECT 1 FROM chatbot_configs c JOIN chatbot_subscriptions s USING(site_id) JOIN bot_connections b USING(site_id) WHERE c.site_id=? AND c.active_revision=? AND c.paused=0 AND c.updated_at=? AND s.subscription_id=? AND s.status='enabled' AND b.status='connected' AND b.bot_user_id=s.bot_id AND b.channel_id=s.broadcaster_id").bind(evt.siteId,intent.revision,row.updated_at,sub.subscription_id).first();
  if(!ready||!env.TWITCH_CLIENT_ID)return;
  status="uncertain";
  const sent=await sendTwitchChatbotMessage({clientId:env.TWITCH_CLIENT_ID,accessToken:appToken,broadcasterId:sub.broadcaster_id,botId:sub.bot_id,botScopes:bot.scopes,...grant,message:intent.message!,...(intent.replyMode==="reply"?{replyParentMessageId:evt.messageId}:{})});
  status=sent.status;
  if(sent.status==="rate_limited"){const until=Date.now()+Math.min(3600,Math.max(60,sent.retryAfterSeconds??60))*1000;await env.DB.prepare("INSERT INTO chatbot_rate_limits(site_id,until_at) VALUES(?,?) ON CONFLICT(site_id) DO UPDATE SET until_at=max(chatbot_rate_limits.until_at,excluded.until_at)").bind(evt.siteId,until).run();}
 }catch{}finally{
  await env.DB.prepare("UPDATE chatbot_outbox SET status=? WHERE site_id=? AND message_id=? AND status='reserved'").bind(status,evt.siteId,evt.messageId).run();
  if(intent.pointsCost>0&&["cancelled","dropped","rejected","rate_limited"].includes(status))await refundChatbotPoints(env.DB,account,{spendSourceId:evt.messageId,nowMs:Date.now(),confirmedFailure:true});
 }
 };
}
export async function awardVerifiedActivity(env:Env,evt:TwitchChatbotInboundEvent,sub:SubscriptionRow,expectedRevision?:number){
 const row=await readWorkspace(env,evt.siteId);if(!row||row.paused||!row.active_revision||!row.active_json||sub.status!=="enabled"||(expectedRevision!==undefined&&row.active_revision!==expectedRevision))return;
 const compiled=compileDraft(JSON.parse(row.active_json),{siteId:evt.siteId,channelId:sub.broadcaster_id,botUserId:sub.bot_id},row.active_revision);
 if(!compiled.ok||!compiled.draft.loyalty.enabled)return;
 await awardChatbotActivity(env.DB,{siteId:evt.siteId,platform:"twitch",channelId:sub.broadcaster_id,botUserId:sub.bot_id,activeRevision:row.active_revision,automationUserIds:compiled.commands.automationUserIds},compiled.draft.loyalty,evt,Date.now());
}
export async function purgeChatbotData(env:Env,now=Date.now()){
 // Retain only minimal IDs/outcomes for seven days, no content. Limited batches avoid a large daily write spike.
 const deadline=now-7*86400000;
 // Recover only definitely unperformed sends with a matching spend; never refund uncertainty.
 const failed=await env.DB.prepare("SELECT o.site_id,o.message_id,o.user_id FROM chatbot_outbox o JOIN chatbot_loyalty_ledger l ON l.site_id=o.site_id AND l.user_id=o.user_id AND l.platform='twitch' AND l.source_key='spend:'||o.message_id WHERE o.status IN ('cancelled','dropped','rate_limited','rejected') AND NOT EXISTS(SELECT 1 FROM chatbot_loyalty_ledger r WHERE r.site_id=l.site_id AND r.platform=l.platform AND r.user_id=l.user_id AND r.reversal_of=l.source_key) LIMIT 10").all<{site_id:string;message_id:string;user_id:string}>();
 for(const o of failed.results)await refundChatbotPoints(env.DB,{siteId:o.site_id,platform:"twitch",userId:o.user_id},{spendSourceId:o.message_id,nowMs:now,confirmedFailure:true});
 await env.DB.batch([
  env.DB.prepare("UPDATE chatbot_outbox SET status='uncertain' WHERE rowid IN (SELECT rowid FROM chatbot_outbox WHERE status='reserved' AND created_at<? LIMIT 1000)").bind(now-1800000),
  env.DB.prepare("DELETE FROM chatbot_overlay_events WHERE rowid IN (SELECT rowid FROM chatbot_overlay_events WHERE expires_at_ms<? LIMIT 1000)").bind(now),
  env.DB.prepare("DELETE FROM chatbot_receipts WHERE rowid IN (SELECT rowid FROM chatbot_receipts WHERE received_at<? LIMIT 3000)").bind(deadline),
  env.DB.prepare("DELETE FROM chatbot_outbox WHERE rowid IN (SELECT o.rowid FROM chatbot_outbox o WHERE o.created_at<? AND o.status<>'reserved' AND NOT (o.status IN ('cancelled','dropped','rate_limited','rejected') AND EXISTS(SELECT 1 FROM chatbot_loyalty_ledger l WHERE l.site_id=o.site_id AND l.user_id=o.user_id AND l.platform='twitch' AND l.source_key='spend:'||o.message_id AND NOT EXISTS(SELECT 1 FROM chatbot_loyalty_ledger r WHERE r.site_id=l.site_id AND r.user_id=l.user_id AND r.platform=l.platform AND r.reversal_of=l.source_key))) LIMIT 1000)").bind(deadline),
  env.DB.prepare("DELETE FROM twitch_bot_oauth_states WHERE rowid IN (SELECT rowid FROM twitch_bot_oauth_states WHERE julianday(expires_at)<julianday('now') LIMIT 1000)")
 ]);
}
