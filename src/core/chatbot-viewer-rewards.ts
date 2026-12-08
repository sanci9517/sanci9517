/**
 * CB-06 — opt-in, viewer-initiated SANCI points and manual reward requests.
 * Only call from signed/bound Twitch EventSub ingress after moderation. No
 * public mutation endpoint, no Twitch Channel Points, no money or provider
 * reward effect. The viewer's own ID is always from the verified envelope.
 */
import type { Env } from "../types/env";
import type { TwitchChatbotInboundEvent } from "./twitch-chatbot-eventsub";
import type { SubscriptionRow } from "./chatbot-runtime";
import {ensureValidTwitchBotConnection,getTwitchBotAppToken} from "./twitch-chatbot-oauth";
import {sendTwitchChatbotMessage,type TwitchChatbotSendResult} from "./twitch-chatbot-sender";
import {normalizeChatbotLoyaltyPolicy} from "./chatbot-loyalty";
import {readPrivateChatbotExecutionBinding,privateExecutionFence} from "./chatbot-private-execution-fence";
import {listChatbotPublicRewards,readChatbotPublicReward,prepareChatbotViewerRewardReservation,type ChatbotRewardRedemption,type ChatbotPublicReward} from "./chatbot-rewards";

export type ChatbotViewerRewardsPolicy={enabled:boolean};
export const disabledChatbotViewerRewardsPolicy:ChatbotViewerRewardsPolicy={enabled:false};
export const CHATBOT_VIEWER_REWARD_TRIGGERS=["pont","jutalmak","bevalt","bevált"] as const;
export const CHATBOT_VIEWER_REWARD_DAILY_LIMIT=100;
export const CHATBOT_VIEWER_REWARD_EVENT_MAX_AGE_MS=120000;
export function normalizeChatbotViewerRewardsPolicy(raw:unknown):ChatbotViewerRewardsPolicy|null{
  if(raw===undefined)return {...disabledChatbotViewerRewardsPolicy};
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
  const r=raw as Record<string,unknown>;
  return Object.keys(r).length===1&&Object.keys(r)[0]==="enabled"&&typeof r.enabled==="boolean"?{enabled:r.enabled}:null;
}
const CONTROL=/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;
const SAFE_ID=/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/u;
const MESSAGE_ID=/^[A-Za-z0-9_-]{1,128}$/u;
const USER_ID=/^[1-9]\d{0,31}$/u;
const REWARD_ID=/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/u;
const DAY=86400000;
export type ViewerCommand={kind:"balance"}|{kind:"catalog"}|{kind:"redeem";rewardId:string}|{kind:"invalid"};
/** The fixed ! shortcuts are separate from configurable custom-command prefixes. */
export function parseChatbotViewerRewardCommand(text:unknown):ViewerCommand|null{
  if(typeof text!=="string")return null;
  const raw=(text.length>1000?text.slice(0,128):text).normalize("NFC").trim();
  const words=raw.split(/\s+/u),first=words[0].toLowerCase();
  if(!CHATBOT_VIEWER_REWARD_TRIGGERS.some(x=>first===`!${x}`))return null;
  if(text.length>1000||[...raw].length>500||CONTROL.test(text))return {kind:"invalid"};
  if(first==="!pont"||first==="!jutalmak")return words.length===1?{kind:first==="!pont"?"balance":"catalog"}:{kind:"invalid"};
  return words.length===2&&REWARD_ID.test(words[1])?{kind:"redeem",rewardId:words[1]}:{kind:"invalid"};
}
const COMMAND_IDS={balance:"builtin-viewer-reward-pont",catalog:"builtin-viewer-reward-catalog",redeem:"builtin-viewer-reward-redeem"} as const;
const CURRENT=`FROM chatbot_configs c JOIN chatbot_subscriptions s USING(site_id) JOIN bot_connections b USING(site_id) JOIN site_twitch_connections t USING(site_id)
 WHERE c.site_id=? AND c.paused=0 AND c.active_revision IS NOT NULL AND json_type(c.active_json,'$.loyalty.enabled')='true' AND json_type(c.active_json,'$.viewerRewards.enabled')='true'
 AND s.subscription_id=? AND s.status='enabled' AND s.broadcaster_id=? AND s.bot_id=? AND s.callback=?
 AND b.status='connected' AND b.channel_id=s.broadcaster_id AND b.bot_user_id=s.bot_id AND t.status='connected' AND t.broadcaster_id=s.broadcaster_id`;
type Snapshot={active_revision:number;active_json:string;updated_at:number};
const currentValues=(evt:TwitchChatbotInboundEvent,sub:SubscriptionRow)=>[evt.siteId,sub.subscription_id,sub.broadcaster_id,sub.bot_id,sub.callback];
const EXACT=`SELECT 1 ${CURRENT} AND c.active_revision=? AND c.updated_at=?`;
const exactValues=(evt:TwitchChatbotInboundEvent,sub:SubscriptionRow,row:Snapshot)=>[...currentValues(evt,sub),row.active_revision,row.updated_at];
function isCurrentEvent(evt:TwitchChatbotInboundEvent,deliveryId:string,sub:SubscriptionRow,now:number):boolean{
  return !!evt&&evt.verified===true&&evt.platform==="twitch"&&typeof evt.siteId==="string"&&SAFE_ID.test(evt.siteId)&&typeof evt.channelId==="string"&&USER_ID.test(evt.channelId)&&typeof evt.userId==="string"&&USER_ID.test(evt.userId)&&
    typeof evt.messageId==="string"&&MESSAGE_ID.test(evt.messageId)&&typeof deliveryId==="string"&&MESSAGE_ID.test(deliveryId)&&!!sub&&sub.status==="enabled"&&typeof sub.subscription_id==="string"&&MESSAGE_ID.test(sub.subscription_id)&&
    typeof sub.broadcaster_id==="string"&&sub.broadcaster_id===evt.channelId&&typeof sub.bot_id==="string"&&USER_ID.test(sub.bot_id)&&sub.bot_id!==evt.channelId&&evt.userId!==sub.bot_id&&
    typeof sub.callback==="string"&&sub.callback.length<=2048&&sub.callback.startsWith("https://")&&(evt.sourceChannelId===null||evt.sourceChannelId===evt.channelId)&&
    Number.isSafeInteger(now)&&now>=0&&now<=Number.MAX_SAFE_INTEGER-DAY&&Number.isSafeInteger(evt.occurredAtMs)&&evt.occurredAtMs<=now+30000&&evt.occurredAtMs>=now-CHATBOT_VIEWER_REWARD_EVENT_MAX_AGE_MS;
}
async function snapshot(env:Env,evt:TwitchChatbotInboundEvent,sub:SubscriptionRow):Promise<Snapshot|null>{
  const row=await env.DB.prepare(`SELECT c.active_revision,c.active_json,c.updated_at ${CURRENT}`).bind(...currentValues(evt,sub)).first<Snapshot>();
  if(!row||!Number.isSafeInteger(row.active_revision)||row.active_revision<1||!Number.isSafeInteger(row.updated_at)||row.updated_at<0)return null;
  try{const raw=JSON.parse(row.active_json);return normalizeChatbotViewerRewardsPolicy(raw?.viewerRewards)?.enabled===true&&normalizeChatbotLoyaltyPolicy(raw?.loyalty)?.enabled===true?row:null;}catch{return null;}
}
export async function stableRedemptionId(evt:TwitchChatbotInboundEvent):Promise<string>{
  // Stable across delivery retries, subscription rotations and isolates.
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(`${evt.siteId}\0${evt.messageId}`));
  return "viewer-"+[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,"0")).join("");
}
const clip=(s:string,max:number)=>[...s].slice(0,max).join("");
const publicTitle=(s:string)=>clip(s.replace(/@/gu,"＠").replace(CONTROL," "),24);
export function formatCatalog(rewards:ChatbotPublicReward[]):string{
  if(!rewards.length)return "Nincs jelenleg listázható SANCI jutalom.";
  const suffix=" | !bevalt <id>: aktuális ár, készlet és cooldown alapján. Kézi teljesítés.";
  let message="SANCI jutalmak: ";let size=0;
  for(const reward of rewards){
    const item=`${size?" | ":""}${reward.reward_id} (${publicTitle(reward.title)}): ${reward.cost} pont`;
    if([...message+item+suffix].length>480)break;
    message+=item;size++;
  }
  return message+suffix;
}
async function authorizeReply(env:Env,evt:TwitchChatbotInboundEvent,sub:SubscriptionRow):Promise<((message:string)=>Promise<TwitchChatbotSendResult>)|null>{
  if(!env.TWITCH_CLIENT_ID)return null;
  const bot=await ensureValidTwitchBotConnection(env,evt.siteId);
  if(bot.botUserId!==sub.bot_id||bot.channelId!==sub.broadcaster_id)return null;
  const {broadcasterGrant}=await import("./chatbot-runtime");
  const grant=await broadcasterGrant(env,evt.siteId,sub.broadcaster_id,sub.bot_id);
  const token=await getTwitchBotAppToken(env);
  const clientId=env.TWITCH_CLIENT_ID;
  return message=>sendTwitchChatbotMessage({clientId,accessToken:token,broadcasterId:sub.broadcaster_id,botId:sub.bot_id,botScopes:bot.scopes,...grant,message,replyParentMessageId:evt.messageId});
}
export type ViewerRewardOptions={suppressDownstream:boolean;expectedRevision?:number;now?:()=>number;authorizeReply?:typeof authorizeReply};
export type ViewerRewardResult={handled:boolean;send?:()=>Promise<void>};
/**
 * Recognition, receipt, outbox claim and reward debit are server-controlled.
 * The reserve statement is in the SAME atomic D1 batch as receipt/outbox.
 * A chat acknowledgement is not reward fulfillment: even definite reply
 * failure (or uncertainty) never causes a refund or provider-side reward.
 */
export async function handleChatbotViewerReward(env:Env,evt:TwitchChatbotInboundEvent,deliveryId:string,sub:SubscriptionRow,options:ViewerRewardOptions):Promise<ViewerRewardResult>{
  const command=parseChatbotViewerRewardCommand(evt?.text);
  if(!command)return {handled:false};
  const handled={handled:true};
  const clock=options?.now??Date.now,now=clock();
  if(options?.suppressDownstream!==false||!isCurrentEvent(evt,deliveryId,sub,now))return handled;
  const row=await snapshot(env,evt,sub);
  // Disabled/omitted policy preserves previously configured custom shortcuts.
  if(!row)return {handled:false};
  if(options.expectedRevision!==undefined&&(!Number.isSafeInteger(options.expectedRevision)||options.expectedRevision<1||row.active_revision!==options.expectedRevision))return handled;
  if(command.kind==="invalid")return handled;
  const account={siteId:evt.siteId,platform:"twitch" as const,userId:evt.userId};
  // !pont must use the same signed self-balance and exact private connection
  // as custom commands, including unresolved holds after a mode switch.
  const balanceBinding=command.kind==="balance"?await readPrivateChatbotExecutionBinding(env,evt.siteId,sub,row.active_revision,row.updated_at,row.active_json):undefined;
  if(command.kind==="balance"&&!balanceBinding)return handled;
  const readBalance=async()=>balanceBinding?(await (await import("./chatbot-runtime")).readPrivateChatbotSpendableBalance(env,evt,sub,balanceBinding))?.balance:undefined;
  const balance=await readBalance();
  if(command.kind==="balance"&&balance===undefined)return handled;
  const balanceFence=balanceBinding?privateExecutionFence(balanceBinding):{sql:"1=1",args:[]};
  const id=COMMAND_IDS[command.kind],nonce=crypto.randomUUID();
  const quote=command.kind==="redeem"?await readChatbotPublicReward(env.DB,account,command.rewardId,now):null;
  const spend=command.kind==="redeem"&&quote?prepareChatbotViewerRewardReservation(env.DB,account,{rewardId:command.rewardId,expectedRewardRevision:quote.revision,redemptionId:await stableRedemptionId(evt),actorId:`viewer:${evt.userId}`,nowMs:now},{messageId:evt.messageId,deliveryId,nonce,activeRevision:row.active_revision,workspaceUpdatedAt:row.updated_at,subscriptionId:sub.subscription_id!,broadcasterId:sub.broadcaster_id,botId:sub.bot_id,callback:sub.callback,commandId:id}):null;
  if(command.kind==="redeem"&&quote&&!spend)return handled;
  const results=await env.DB.batch<ChatbotRewardRedemption>([
    env.DB.prepare(`INSERT INTO chatbot_receipts(site_id,message_id,delivery_id,nonce,received_at) SELECT ?,?,?,?,? WHERE EXISTS(${EXACT}) AND (${balanceFence.sql}) AND (SELECT count(*) FROM chatbot_receipts WHERE site_id=? AND received_at>=?)<2000 ON CONFLICT DO NOTHING`).bind(evt.siteId,evt.messageId,deliveryId,nonce,now,...exactValues(evt,sub,row),...balanceFence.args,evt.siteId,now-DAY),
    env.DB.prepare(`INSERT INTO chatbot_outbox(site_id,message_id,revision,command_id,user_id,created_at,status)
      SELECT ?,?,?,?,?,?,'reserved' WHERE EXISTS(${EXACT}) AND (${balanceFence.sql})
       AND EXISTS(SELECT 1 FROM chatbot_receipts WHERE site_id=? AND message_id=? AND delivery_id=? AND nonce=? AND received_at=?)
       AND (SELECT count(*) FROM chatbot_outbox WHERE site_id=? AND created_at>=?)<10
       AND (SELECT count(*) FROM chatbot_outbox WHERE site_id=? AND created_at>=?)<500
       AND (SELECT count(*) FROM chatbot_outbox WHERE site_id=? AND created_at>=? AND command_id IN ('builtin-viewer-reward-pont','builtin-viewer-reward-catalog','builtin-viewer-reward-redeem'))<${CHATBOT_VIEWER_REWARD_DAILY_LIMIT}
       AND NOT EXISTS(SELECT 1 FROM chatbot_outbox WHERE site_id=? AND command_id=? AND created_at>?)
       AND NOT EXISTS(SELECT 1 FROM chatbot_outbox WHERE site_id=? AND user_id=? AND command_id IN ('builtin-viewer-reward-pont','builtin-viewer-reward-catalog','builtin-viewer-reward-redeem') AND created_at>?)
       AND NOT EXISTS(SELECT 1 FROM chatbot_outbox WHERE site_id=? AND status='rate_limited' AND created_at>=?)
       AND NOT EXISTS(SELECT 1 FROM chatbot_rate_limits WHERE site_id=? AND until_at>?)
      ON CONFLICT DO NOTHING`).bind(evt.siteId,evt.messageId,row.active_revision,id,evt.userId,now,...exactValues(evt,sub,row),...balanceFence.args,evt.siteId,evt.messageId,deliveryId,nonce,now,
      evt.siteId,now-60000,evt.siteId,now-DAY,evt.siteId,now-DAY,evt.siteId,id,now-2000,evt.siteId,evt.userId,now-15000,evt.siteId,now-60000,evt.siteId,now),
    ...(spend?[spend]:[])
  ]);
  if(results[1].meta.changes!==1)return handled;
  const setStatus=(status:string)=>env.DB.prepare("UPDATE chatbot_outbox SET status=? WHERE site_id=? AND message_id=? AND revision=? AND command_id=? AND user_id=? AND created_at=? AND status='reserved'").bind(status,evt.siteId,evt.messageId,row.active_revision,id,evt.userId,now).run();
  let message:string;
  try{
    if(command.kind==="balance"){
      if(balance===undefined){await setStatus("cancelled");return handled;}
      // !pont intentionally requests a public chat reply to the viewer's own
      // command. Never emit their numeric ID, private notes/history or rank.
      message=`SANCI virtuális pontjaid: ${balance}. Ez nem Twitch csatornapont.`;
    }else if(command.kind==="catalog"){
      const rewards=await listChatbotPublicRewards(env.DB,account,now);
      if(!rewards){await setStatus("cancelled");return handled;}
      message=formatCatalog(rewards);
    }else{
      const reserved=spend?results[2]?.results[0]:undefined;
      message=reserved?.status==="reserved"&&reserved.user_id===evt.userId&&reserved.reward_id===command.rewardId?
        `SANCI jutalom lefoglalva: ${reserved.reward_id} (${reserved.cost} pont). Kézi teljesítésre vár.`:
        "A SANCI jutalom most nem váltható be (elérhetőség, készlet, cooldown vagy egyenleg).";
    }
  }catch{await setStatus("cancelled");return handled;}
  let attempted=false;
  const ready=async()=>{
    const fence=balanceBinding?privateExecutionFence(balanceBinding):{sql:"1=1",args:[]};
    return isCurrentEvent(evt,deliveryId,sub,clock())&&!!await env.DB.prepare(`${EXACT} AND (${fence.sql}) AND EXISTS(SELECT 1 FROM chatbot_outbox o WHERE o.site_id=c.site_id AND o.message_id=? AND o.revision=c.active_revision AND o.command_id=? AND o.user_id=? AND o.created_at=? AND o.status='reserved') AND NOT EXISTS(SELECT 1 FROM chatbot_rate_limits rl WHERE rl.site_id=c.site_id AND rl.until_at>?)`).bind(...exactValues(evt,sub,row),...fence.args,evt.messageId,id,evt.userId,now,clock()).first();
  };
  return {handled:true,send:async()=>{
    if(attempted)return;attempted=true;
    let status="cancelled";
    try{
      if(!(await ready()))return;
      const send=await (options.authorizeReply??authorizeReply)(env,evt,sub);
      if(!send||(balanceBinding&&await readBalance()!==balance)||!(await ready()))return;
      status="uncertain";const result=await send(message);status=result.status;
      if(result.status==="rate_limited"){
        const until=clock()+Math.min(3600,Math.max(60,result.retryAfterSeconds??60))*1000;
        await env.DB.prepare("INSERT INTO chatbot_rate_limits(site_id,until_at) VALUES(?,?) ON CONFLICT(site_id) DO UPDATE SET until_at=max(chatbot_rate_limits.until_at,excluded.until_at)").bind(evt.siteId,until).run();
      }
    }catch{/* No content or tokens in logs, no retry or automatic reward refund. */}
    finally{await setStatus(status);}
  }};
}
