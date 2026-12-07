import type { Env } from "../types/env.ts";
import { DEFAULT_SITE_ID } from "./site-context.ts";
import { privateExecutionFence, readPrivateChatbotExecutionBinding, type PrivateChatbotExecutionBinding } from "./chatbot-private-execution-fence.ts";
import type { SubscriptionRow } from "./chatbot-runtime.ts";
import { commands, readCommand, readCommunityViewerState, readCommunitySlotProjection, type Command, type Kind, type CommunitySlotProjection } from "./community-participation.ts";
import { acceptVerifiedCommunityChat } from "./community-twitch-bridge.ts";
import { projectTwitchChatbotEventSub, type VerifiedTwitchChatbotEventSub, type TwitchChatbotInboundEvent } from "./twitch-chatbot-eventsub.ts";
import { ensureValidTwitchBotConnection, getTwitchBotAppToken } from "./twitch-chatbot-oauth.ts";
import { sendTwitchChatbotMessage, type TwitchChatbotSendResult } from "./twitch-chatbot-sender.ts";

type CommunityEnv = Env & {
  COMMUNITY_PARTICIPATION_ENABLED?: string;
  COMMUNITY_CHAT_INGRESS_READY?: string;
  COMMUNITY_TWITCH_BROADCASTER_ID?: string;
  COMMUNITY_GIVEAWAYS_ENABLED?: string;
};
type BoundLiveBot = {
  subscriptionId: string; broadcasterId: string; botId: string;
  callback: string; activeRevision: number; workspaceUpdatedAt:number;
  botConnectionId:string; channelConnectionId:string;
  subscriptionUpdatedAt:number; activeJson:string; execution:PrivateChatbotExecutionBinding;
};
const ID=/^[A-Za-z0-9_-]{1,128}$/u,USER_ID=/^\d{1,32}$/u;
const DAY=86400000,REPLY_MAX_AGE_MS=120000;
export const CHATBOT_COMMUNITY_TRIGGERS=["kor","kilep","sor","nyeremeny","visszavon"] as const;
type CommunityCommand=Command|"!sor";
const commandOf=(text:unknown):CommunityCommand|null=>typeof text==="string"&&text.length<=30&&text.trim().toLowerCase()==="!sor"?"!sor":readCommand(text);
const kindOf=(command:CommunityCommand):Kind=>command==="!sor"?"game":commands[command][0];
const commandAllowed=(env:CommunityEnv,siteId:string,command:CommunityCommand)=>siteId===DEFAULT_SITE_ID&&env.COMMUNITY_PARTICIPATION_ENABLED==="enabled"&&
  env.COMMUNITY_CHAT_INGRESS_READY==="enabled"&&(kindOf(command)!=="giveaway"||env.COMMUNITY_GIVEAWAYS_ENABLED==="enabled");
const LIVE=`FROM chatbot_configs c JOIN chatbot_subscriptions s ON s.site_id=c.site_id
    JOIN bot_connections b ON b.site_id=s.site_id
    JOIN site_twitch_connections t ON t.site_id=s.site_id AND t.broadcaster_id=s.broadcaster_id
    WHERE c.site_id=? AND s.status='enabled' AND c.paused=0 AND c.active_revision IS NOT NULL AND c.active_json IS NOT NULL
    AND b.bot_user_id=s.bot_id AND b.channel_id=s.broadcaster_id AND b.status='connected' AND s.bot_id<>s.broadcaster_id
    AND t.status='connected'`;
async function liveBinding(env:CommunityEnv,siteId:string,subscriptionId:string|null,acceptedSub?:SubscriptionRow):Promise<BoundLiveBot|null>{
  const binding=await env.DB.prepare(`SELECT s.subscription_id AS subscriptionId,s.broadcaster_id AS broadcasterId,
      s.bot_id AS botId,s.callback,c.active_revision AS activeRevision,c.updated_at AS workspaceUpdatedAt,
      b.id AS botConnectionId,t.id AS channelConnectionId,s.updated_at AS subscriptionUpdatedAt,c.active_json AS activeJson ${LIVE} AND (? IS NULL OR s.subscription_id=?) LIMIT 1`)
    .bind(siteId,subscriptionId,subscriptionId).first<Omit<BoundLiveBot,"execution">>();
  if(!binding||typeof binding.subscriptionId!=="string"||!ID.test(binding.subscriptionId)||
    typeof binding.broadcasterId!=="string"||!USER_ID.test(binding.broadcasterId)||typeof binding.botId!=="string"||!USER_ID.test(binding.botId)||
    binding.botId===binding.broadcasterId||typeof binding.callback!=="string"||!binding.callback.startsWith("https://")||binding.callback.length>2048||
    !Number.isSafeInteger(binding.activeRevision)||binding.activeRevision<1||!Number.isSafeInteger(binding.workspaceUpdatedAt)||binding.workspaceUpdatedAt<0||
    typeof binding.botConnectionId!=="string"||!binding.botConnectionId||typeof binding.channelConnectionId!=="string"||!binding.channelConnectionId||
    (env.COMMUNITY_TWITCH_BROADCASTER_ID!==undefined&&env.COMMUNITY_TWITCH_BROADCASTER_ID!==binding.broadcasterId))return null;
  const execution=await readPrivateChatbotExecutionBinding(env,siteId,acceptedSub??{site_id:siteId,subscription_id:binding.subscriptionId,
    broadcaster_id:binding.broadcasterId,bot_id:binding.botId,callback:binding.callback,updated_at:binding.subscriptionUpdatedAt,status:"enabled"},
    binding.activeRevision,binding.workspaceUpdatedAt,binding.activeJson);
  if(!execution||execution.subscriptionId!==binding.subscriptionId||execution.botConnectionId!==binding.botConnectionId||execution.channelConnectionId!==binding.channelConnectionId)return null;
  return {...binding,execution};
}
type Resolved={binding:BoundLiveBot;event:TwitchChatbotInboundEvent;deliveryId:string};
async function resolveEvent(env:CommunityEnv,siteId:string,verified:VerifiedTwitchChatbotEventSub,now:number,expectedRevision?:number,acceptedSub?:SubscriptionRow):Promise<Resolved|null>{
  if(!verified||verified.kind!=="notification"||typeof verified.subscriptionId!=="string"||!ID.test(verified.subscriptionId)||
    !Number.isSafeInteger(now)||now<0||now>Number.MAX_SAFE_INTEGER-DAY)return null;
  const binding=await liveBinding(env,siteId,verified.subscriptionId,acceptedSub);
  if(!binding||(expectedRevision!==undefined&&expectedRevision!==binding.activeRevision))return null;
  let projection;
  try { projection=projectTwitchChatbotEventSub(verified,{siteId,...binding}); }
  catch{return null;} // Unverified lookalikes, callback or cross-tenant mismatch.
  if(projection.kind!=="event"||!projection.event.login)return null;
  const event=projection.event;
  if(event.userId===binding.botId||event.userId===binding.broadcasterId||!Number.isSafeInteger(event.occurredAtMs)||
    event.occurredAtMs>now+5000||event.occurredAtMs<now-600000)return null;
  return {binding,event,deliveryId:projection.deliveryId};
}
async function applyParticipation(env:CommunityEnv,resolved:Resolved,now:number){
  const {binding,event,deliveryId}=resolved;
  return acceptVerifiedCommunityChat(env,event.siteId,{
    broadcasterId:event.channelId,chatterId:event.userId,chatterLogin:event.login,
    messageId:event.messageId,text:event.text,occurredAt:event.occurredAtMs,badges:event.badges
  },now,{
    activeRevision:binding.activeRevision,subscriptionId:binding.subscriptionId,channelId:binding.broadcasterId,botId:binding.botId,
    deliveryId,callback:binding.callback,workspaceUpdatedAt:binding.workspaceUpdatedAt,
    botConnectionId:binding.botConnectionId,channelConnectionId:binding.channelConnectionId,execution:binding.execution
  });
}
/** Server-only compatibility adapter. Receipts and exact active D1 binding are
 * checked atomically with the domain write; never use client/simulated events. */
export async function acceptTwitchChatbotCommunityEvent(
  env:CommunityEnv,siteId:string,verified:VerifiedTwitchChatbotEventSub,now=Date.now(),expectedRevision?:number
):Promise<boolean>{
  const command=verified?.kind==="notification"?readCommand(verified.notification?.text):null;
  if(!command||!commandAllowed(env,siteId,command))return false;
  const resolved=await resolveEvent(env,siteId,verified,now,expectedRevision);
  return resolved?applyParticipation(env,resolved,now):false;
}

const COMMAND_IDS={"!kor":"builtin-community-kor","!kilep":"builtin-community-kilep","!sor":"builtin-community-sor",
  "!nyeremeny":"builtin-community-nyeremeny","!visszavon":"builtin-community-visszavon"} as const;
const COMMUNITY_IDS="'builtin-community-kor','builtin-community-kilep','builtin-community-sor','builtin-community-nyeremeny','builtin-community-visszavon'";
const replyFresh=(event:TwitchChatbotInboundEvent,now:number)=>Number.isSafeInteger(now)&&now>=0&&now<=Number.MAX_SAFE_INTEGER-DAY&&
  event.occurredAtMs>=now-REPLY_MAX_AGE_MS&&event.occurredAtMs<=now+5000;
type Reply=(message:string)=>Promise<TwitchChatbotSendResult>;
async function authorizeReply(env:CommunityEnv,event:TwitchChatbotInboundEvent,binding:BoundLiveBot):Promise<Reply|null>{
  if(!env.TWITCH_CLIENT_ID)return null;
  const bot=await ensureValidTwitchBotConnection(env,event.siteId);
  if(bot.botUserId!==binding.botId||bot.channelId!==binding.broadcasterId)return null;
  const {broadcasterGrant}=await import("./chatbot-runtime");
  const grant=await broadcasterGrant(env,event.siteId,binding.broadcasterId,binding.botId);
  const token=await getTwitchBotAppToken(env),clientId=env.TWITCH_CLIENT_ID;
  return message=>sendTwitchChatbotMessage({clientId,accessToken:token,broadcasterId:binding.broadcasterId,botId:binding.botId,
    botScopes:bot.scopes,...grant,message,replyParentMessageId:event.messageId});
}
type CommunityReplyPorts={now?:()=>number;authorizeReply?:typeof authorizeReply;acceptedSub?:SubscriptionRow};
export type CommunityReplyResult={handled:boolean;send?:()=>Promise<void>};
type ViewerState=Awaited<ReturnType<typeof readCommunityViewerState>>;
function formatStatus(command:CommunityCommand,row:ViewerState):string{
  const game=kindOf(command)==="game",noun=game?"nézői kör":"nyereményjáték";
  if(!row)return `Jelenleg nincs meghirdetett ${noun}.`;
  const phase=row.state==="closed"?"A jelentkezés lezárva. ":row.state==="paused"?"Az új jelentkezés szünetel. ":"";
  if(game){
    const q=row.queue!;
    const totals=`Férőhely: ${q.seatedCount}/${q.capacity}; várólista: ${q.waitlistCount}.`;
    if(row.status==="waiting"&&row.position!==null){
      const placement=row.position<=q.capacity?`${row.position}. helyen vársz.`:`${row.position-q.capacity}. helyen vagy a várólistán.`;
      return phase+placement+" "+totals;
    }
    if(row.status==="called")return phase+"Már behívtak ebben a körben. "+totals;
    if(command==="!kor"&&row.state==="open"&&!row.roleAllowed)return "A kör részvételi feltétele nem teljesül. "+totals;
    if(command==="!kor"&&row.state==="open")return "Most nem kerültél a sorba. "+totals;
    return phase+"Jelenleg nem szerepelsz a várakozók között. "+totals;
  }
  const total=`Érvényes nevezések: ${row.count}.`;
  if(row.status==="waiting")return phase+"Jelenleg szerepelsz a nevezők között. "+total;
  if(command==="!nyeremeny"&&row.state==="open"&&!row.roleAllowed)return "A nyereményjáték részvételi feltétele nem teljesül. "+total;
  if(command==="!nyeremeny"&&row.state==="open")return "Most nem kerültél a nevezőlistára. "+total;
  return phase+"Jelenleg nem szerepelsz a nevezők között. "+total;
}
/** Only call after moderation and the inbox's exact activation fence. The
 * verified envelope—not a client JSON—is the sole authority. Domain writes
 * precede the optional acknowledgement; exhausted chat budgets or uncertain
 * send outcomes must never roll back participation or trigger another send. */
export async function handleTwitchChatbotCommunityEvent(env:CommunityEnv,siteId:string,verified:VerifiedTwitchChatbotEventSub,expectedRevision?:number,ports:CommunityReplyPorts={}):Promise<CommunityReplyResult>{
  const command=verified?.kind==="notification"?commandOf(verified.notification?.text):null;
  if(!command||!commandAllowed(env,siteId,command))return {handled:false};
  const handled={handled:true};
  const clock=ports.now??Date.now,now=clock();
  const resolved=await resolveEvent(env,siteId,verified,now,expectedRevision,ports.acceptedSub);
  if(!resolved)return handled;
  const {event,binding,deliveryId}=resolved;
  if(command!=="!sor")await applyParticipation(env,resolved,now);
  if(!replyFresh(event,now))return handled;
  const id=COMMAND_IDS[command],nonce=crypto.randomUUID(),fence=privateExecutionFence(binding.execution);
  const result=await env.DB.batch([
    env.DB.prepare(`INSERT INTO chatbot_receipts(site_id,message_id,delivery_id,nonce,received_at) SELECT ?,?,?,?,?
      WHERE ${fence.sql} AND (SELECT count(*) FROM chatbot_receipts WHERE site_id=? AND received_at>=?)<2000
      ON CONFLICT DO NOTHING`).bind(siteId,event.messageId,deliveryId,nonce,now,...fence.args,siteId,now-DAY),
    env.DB.prepare(`INSERT INTO chatbot_outbox(site_id,message_id,revision,command_id,user_id,created_at,status)
      SELECT ?,?,?,?,?,?,'reserved' WHERE ${fence.sql}
      AND EXISTS(SELECT 1 FROM chatbot_receipts WHERE site_id=? AND message_id=? AND delivery_id=? AND nonce=? AND received_at=?)
      AND (SELECT count(*) FROM chatbot_outbox WHERE site_id=? AND created_at>=?)<10
      AND (SELECT count(*) FROM chatbot_outbox WHERE site_id=? AND created_at>=?)<500
      AND (SELECT count(*) FROM chatbot_outbox WHERE site_id=? AND created_at>=? AND command_id IN (${COMMUNITY_IDS}))<100
      AND NOT EXISTS(SELECT 1 FROM chatbot_outbox WHERE site_id=? AND command_id=? AND created_at>?)
      AND NOT EXISTS(SELECT 1 FROM chatbot_outbox WHERE site_id=? AND user_id=? AND command_id IN (${COMMUNITY_IDS}) AND created_at>?)
      AND NOT EXISTS(SELECT 1 FROM chatbot_outbox WHERE site_id=? AND status='rate_limited' AND created_at>=?)
      AND NOT EXISTS(SELECT 1 FROM chatbot_rate_limits WHERE site_id=? AND until_at>?) ON CONFLICT DO NOTHING`)
      .bind(siteId,event.messageId,binding.activeRevision,id,event.userId,now,...fence.args,siteId,event.messageId,deliveryId,nonce,now,
        siteId,now-60000,siteId,now-DAY,siteId,now-DAY,siteId,id,now-2000,siteId,event.userId,now-5000,siteId,now-60000,siteId,now)
  ]);
  if(result[1].meta.changes!==1)return handled;
  const setStatus=(status:string)=>env.DB.prepare(`UPDATE chatbot_outbox SET status=? WHERE site_id=? AND message_id=? AND revision=?
    AND command_id=? AND user_id=? AND created_at=? AND status='reserved'`).bind(status,siteId,event.messageId,binding.activeRevision,id,event.userId,now).run();
  const ready=async()=>{
    const at=clock();
    return commandAllowed(env,siteId,command)&&replyFresh(event,at)&&!!await env.DB.prepare(`SELECT 1 WHERE ${privateExecutionFence(binding.execution).sql}
      AND EXISTS(SELECT 1 FROM chatbot_outbox o WHERE o.site_id=? AND o.message_id=? AND o.revision=?
        AND o.command_id=? AND o.user_id=? AND o.created_at=? AND o.status='reserved')
      AND NOT EXISTS(SELECT 1 FROM chatbot_rate_limits rl WHERE rl.site_id=? AND rl.until_at>?)
      AND NOT EXISTS(SELECT 1 FROM chatbot_outbox rl WHERE rl.site_id=? AND rl.status='rate_limited' AND rl.created_at>=?)`)
      .bind(...privateExecutionFence(binding.execution).args,siteId,event.messageId,binding.activeRevision,id,event.userId,now,siteId,at,siteId,at-60000).first();
  };
  let attempted=false;
  return {handled:true,send:async()=>{
    if(attempted)return;attempted=true;
    let status="cancelled";
    try{
      if(!await ready())return;
      const send=await (ports.authorizeReply??authorizeReply)(env,event,binding);
      if(!send)return;
      const state=await readCommunityViewerState(env.DB,siteId,kindOf(command),event.userId,binding.broadcasterId,event.badges,clock());
      if(!await ready())return;
      status="uncertain";
      const outcome=await send(formatStatus(command,state));status=outcome.status;
      if(outcome.status==="rate_limited"){
        const until=clock()+Math.min(3600,Math.max(60,outcome.retryAfterSeconds??60))*1000;
        await env.DB.prepare("INSERT INTO chatbot_rate_limits(site_id,until_at) VALUES(?,?) ON CONFLICT(site_id) DO UPDATE SET until_at=max(chatbot_rate_limits.until_at,excluded.until_at)").bind(siteId,until).run();
      }
    }catch{/* No content or tokens in logs, no automatic retry. */}
    finally{await setStatus(status);}
  }};
}
/** Read only after the overlay route has authenticated its site-scoped token
 * and consumed its own poll budget. No names, titles, IDs, winner or rules. */
export async function readChatbotCommunityOverlay(env:CommunityEnv,siteId:string,now=Date.now()):Promise<CommunitySlotProjection|null>{
  if(siteId!==DEFAULT_SITE_ID||env.COMMUNITY_PARTICIPATION_ENABLED!=="enabled"||
    !Number.isSafeInteger(now)||now<0||now>Number.MAX_SAFE_INTEGER-DAY)return null;
  const binding=env.COMMUNITY_CHAT_INGRESS_READY==="enabled"&&(env.TWITCH_CHATBOT_EVENTSUB_SECRET||env.TWITCH_EVENTSUB_SECRET)?
    await liveBinding(env,siteId,null):null;
  return readCommunitySlotProjection(env.DB,siteId,binding?.broadcasterId??null,env.COMMUNITY_GIVEAWAYS_ENABLED==="enabled",now);
}
