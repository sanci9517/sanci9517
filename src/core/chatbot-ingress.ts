import type {Env} from "../types/env";
import {projectTwitchChatbotEventSub,sealTwitchChatbotNotification,openTwitchChatbotNotification,type VerifiedTwitchChatbotEventSub,type TwitchChatbotInboundEvent,type SealedChatbotBinding} from "./twitch-chatbot-eventsub";
import {readSubscription,type SubscriptionRow} from "./chatbot-runtime";
import {privateTwitchBotFence} from "./twitch-managed-bot-private-fence";
import {bindPrivateInboxExecutionScope,privateInboxExecutionScope} from "./chatbot-private-execution-fence";

/** D1 inbox: bounded acceptance before acknowledging the provider; never
 * store raw Twitch JSON, token, or plaintext chat. Pending recovery retains
 * only the sealed validated projection for 90 s, then destroys it. No retry
 * after the state changes to processing (external effects may be uncertain).
 * One recovery item/cron is intentional for the Workers Free subrequest cap.
 */
const TTL=90_000,LEASE=15_000,PROCESS_TIMEOUT=60_000,DAY=86_400_000;
export const CHATBOT_INBOX_DAY_MAX=1500,CHATBOT_INBOX_MINUTE_MAX=60;
const liveJoin=`chatbot_configs c JOIN chatbot_subscriptions s USING(site_id)
 JOIN bot_connections b ON b.site_id=c.site_id AND b.channel_id=s.broadcaster_id AND b.bot_user_id=s.bot_id
 JOIN site_twitch_connections t ON t.site_id=c.site_id AND t.broadcaster_id=s.broadcaster_id AND t.status='connected'`;
const livePredicate=`c.paused=0 AND c.active_revision IS NOT NULL AND c.active_json IS NOT NULL AND s.status='enabled' AND b.status='connected'`;
type Active={revision:number;bot_connection_id:string;channel_connection_id:string;workspace_updated_at:number;subscription_updated_at:number};
type InboxRow={site_id:string;message_id:string;delivery_id:string;subscription_id:string;broadcaster_id:string;bot_id:string;callback:string;revision:number;bot_connection_id:string;channel_connection_id:string;accepted_at_ms:number;expires_at_ms:number;state:string;lease_token:string|null;lease_until_ms:number|null;sealed_text:string|null;sealed_iv:string|null};
export type InboxAdmission={status:"queued"|"duplicate";messageId:string}|{status:"inactive"|"limited"};
export type InboxOutcome="done"|"suppressed"|"cancelled"|"uncertain";
export type InboxProcessor=(evt:TwitchChatbotInboundEvent,verified:VerifiedTwitchChatbotEventSub,sub:SubscriptionRow,expectedRevision:number)=>Promise<"done"|"suppressed"|"cancelled">;

const exactBinding=(siteId:string,sub:SubscriptionRow)=>({siteId,subscriptionId:sub.subscription_id??"",broadcasterId:sub.broadcaster_id,botId:sub.bot_id,callback:sub.callback});
const sealedBinding=(row:InboxRow):SealedChatbotBinding=>({siteId:row.site_id,subscriptionId:row.subscription_id,broadcasterId:row.broadcaster_id,botId:row.bot_id,callback:row.callback,revision:row.revision,acceptedAtMs:row.accepted_at_ms,expiresAtMs:row.expires_at_ms});
export async function admitChatbotNotification(env:Env,siteId:string,verified:VerifiedTwitchChatbotEventSub,sub:SubscriptionRow,now=Date.now()):Promise<InboxAdmission>{
 if(sub.status!=="enabled"||!sub.subscription_id||(sub.site_id!==undefined&&sub.site_id!==siteId)||!Number.isSafeInteger(now)||now<0||now>Number.MAX_SAFE_INTEGER-DAY)return {status:"inactive"};
 const managed=privateTwitchBotFence(env,siteId),mode=managed.predicate?" AND "+managed.predicate:"";
 const binding=exactBinding(siteId,sub),projection=projectTwitchChatbotEventSub(verified,binding);if(projection.kind!=="event")return {status:"inactive"};
 const evt=projection.event,delivery=projection.deliveryId;
 // A duplicate may be received after activation changed. Do not start it
 // under the new revision or allow a conflicting delivery ID to choose a row.
 const duplicate=async()=>env.DB.prepare("SELECT message_id,delivery_id FROM chatbot_chat_inbox WHERE site_id=? AND (message_id=? OR delivery_id=?) LIMIT 2").bind(siteId,evt.messageId,delivery).all<{message_id:string;delivery_id:string}>();
 const prior=await duplicate();if(prior.results.length)return prior.results.length===1&&prior.results[0].message_id===evt.messageId?{status:"duplicate",messageId:evt.messageId}:{status:"limited"};
 const active=await env.DB.prepare(`SELECT c.active_revision AS revision,b.id AS bot_connection_id,t.id AS channel_connection_id,c.updated_at AS workspace_updated_at,s.updated_at AS subscription_updated_at FROM ${liveJoin}
 WHERE c.site_id=? AND ${livePredicate} AND s.subscription_id=? AND s.broadcaster_id=? AND s.bot_id=? AND s.callback=? AND s.updated_at=? AND c.updated_at<=? AND s.updated_at<=?${mode} LIMIT 1`)
 .bind(siteId,sub.subscription_id,sub.broadcaster_id,sub.bot_id,sub.callback,sub.updated_at,now,now,...managed.bindings).first<Active>();
 if(!active)return {status:"inactive"};
 if(!env.TWITCH_TOKEN_ENCRYPTION_KEY)throw Error("CHATBOT_INBOX_KEY_UNAVAILABLE");
 const sealed=await sealTwitchChatbotNotification(verified,{...binding,revision:active.revision,acceptedAtMs:now,expiresAtMs:now+TTL},env.TWITCH_TOKEN_ENCRYPTION_KEY);
 const insert=await env.DB.prepare(`INSERT INTO chatbot_chat_inbox(site_id,message_id,delivery_id,subscription_id,broadcaster_id,bot_id,callback,bot_connection_id,channel_connection_id,revision,accepted_at_ms,expires_at_ms,state,sealed_text,sealed_iv)
 SELECT ?,?,?,?,?,?,?,?,?,?,?,?,'queued',?,?
 WHERE EXISTS(SELECT 1 FROM ${liveJoin} WHERE c.site_id=? AND ${livePredicate} AND c.active_revision=? AND s.subscription_id=? AND s.broadcaster_id=? AND s.bot_id=? AND s.callback=? AND b.id=? AND t.id=? AND c.updated_at=? AND s.updated_at=?${mode})
 AND (SELECT count(*) FROM chatbot_chat_inbox WHERE site_id=? AND accepted_at_ms>=?)<?
 AND (SELECT count(*) FROM chatbot_chat_inbox WHERE site_id=? AND accepted_at_ms>=?)<?
 ON CONFLICT DO NOTHING`).bind(siteId,evt.messageId,delivery,sub.subscription_id,sub.broadcaster_id,sub.bot_id,sub.callback,active.bot_connection_id,active.channel_connection_id,active.revision,now,now+TTL,sealed.ciphertext,sealed.iv,
 siteId,active.revision,sub.subscription_id,sub.broadcaster_id,sub.bot_id,sub.callback,active.bot_connection_id,active.channel_connection_id,active.workspace_updated_at,active.subscription_updated_at,...managed.bindings,
 siteId,now-60_000,CHATBOT_INBOX_MINUTE_MAX,siteId,now-DAY,CHATBOT_INBOX_DAY_MAX).run();
 if(insert.meta.changes===1)return {status:"queued",messageId:evt.messageId};
 const repeated=await duplicate();return repeated.results.length===1&&repeated.results[0].message_id===evt.messageId?{status:"duplicate",messageId:evt.messageId}:{status:"limited"};
}

export async function inboxActivationMatches(env:Env,row:{siteId:string;sub:SubscriptionRow;revision:number;botConnectionId?:string;channelConnectionId?:string;acceptedAtMs?:number}){
 const s=row.sub,original=privateInboxExecutionScope(s),managed=privateTwitchBotFence(env,row.siteId);
 if((s.site_id!==undefined&&s.site_id!==row.siteId)||s.status!=="enabled"||!s.subscription_id||
  (original&&(original.siteId!==row.siteId||original.revision!==row.revision||(row.botConnectionId!==undefined&&row.botConnectionId!==original.botConnectionId)||(row.channelConnectionId!==undefined&&row.channelConnectionId!==original.channelConnectionId)||(row.acceptedAtMs!==undefined&&row.acceptedAtMs!==original.acceptedAtMs))))return false;
 const bot=original?.botConnectionId??row.botConnectionId,channel=original?.channelConnectionId??row.channelConnectionId,accepted=original?.acceptedAtMs??row.acceptedAtMs;
 if(!!bot!==!!channel||(accepted!==undefined&&(!Number.isSafeInteger(accepted)||accepted<0||s.updated_at>accepted)))return false;
 return Boolean(await env.DB.prepare(`SELECT 1 FROM ${liveJoin} WHERE c.site_id=? AND ${livePredicate} AND c.active_revision=?
 AND s.subscription_id=? AND s.broadcaster_id=? AND s.bot_id=? AND s.callback=? AND s.updated_at=?${bot?" AND b.id=? AND t.id=?":""}${accepted===undefined?"":" AND c.updated_at<=?"}${managed.predicate?" AND "+managed.predicate:""} LIMIT 1`)
 .bind(row.siteId,row.revision,s.subscription_id,s.broadcaster_id,s.bot_id,s.callback,s.updated_at,...(bot?[bot,channel]:[]),...(accepted===undefined?[]:[accepted]),...managed.bindings).first());
}
async function finish(env:Env,siteId:string,messageId:string,nonce:string,state:InboxOutcome|"expired",now: number){
 await env.DB.prepare("UPDATE chatbot_chat_inbox SET state=?,lease_token=NULL,lease_until_ms=NULL,sealed_text=NULL,sealed_iv=NULL,finalized_at_ms=? WHERE site_id=? AND message_id=? AND lease_token=? AND state IN ('leased','processing')").bind(state,now,siteId,messageId,nonce).run();
}
export async function processChatbotInbox(env:Env,siteId:string,messageId:string,processor:InboxProcessor,clock=Date.now):Promise<boolean>{
 const now=clock(),nonce=crypto.randomUUID();
 const claimed=await env.DB.prepare(`UPDATE chatbot_chat_inbox SET state='leased',lease_token=?,lease_until_ms=?
 WHERE site_id=? AND message_id=? AND expires_at_ms>? AND (state='queued' OR (state='leased' AND lease_until_ms<=?)) AND sealed_text IS NOT NULL
 RETURNING *`).bind(nonce,now+LEASE,siteId,messageId,now,now).first<InboxRow>();
 if(!claimed)return false;
 let state:InboxOutcome|"expired"="cancelled",processing=false;
 try{
  const sub=await readSubscription(env,siteId);
  if(!sub||sub.status!=="enabled"||sub.subscription_id!==claimed.subscription_id||sub.broadcaster_id!==claimed.broadcaster_id||sub.bot_id!==claimed.bot_id||sub.callback!==claimed.callback||
    !await inboxActivationMatches(env,{siteId,sub,revision:claimed.revision,botConnectionId:claimed.bot_connection_id,channelConnectionId:claimed.channel_connection_id,acceptedAtMs:claimed.accepted_at_ms}))return true;
  if(clock()>=claimed.expires_at_ms){state="expired";return true;}
  if(!env.TWITCH_TOKEN_ENCRYPTION_KEY||!claimed.sealed_text||!claimed.sealed_iv)return true;
  const verified=await openTwitchChatbotNotification({ciphertext:claimed.sealed_text,iv:claimed.sealed_iv},sealedBinding(claimed),env.TWITCH_TOKEN_ENCRYPTION_KEY,clock());
  const projection=projectTwitchChatbotEventSub(verified,exactBinding(siteId,sub));
  if(projection.kind!=="event"||projection.deliveryId!==claimed.delivery_id||projection.event.messageId!==messageId)return true;
  // Irrevocable claim. Erase ciphertext BEFORE the processor may perform a
  // side effect, and fence the exact connections + revision in this UPDATE.
  const at=clock(),managed=privateTwitchBotFence(env,siteId),mode=managed.predicate?" AND "+managed.predicate:"";
  const start=await env.DB.prepare(`UPDATE chatbot_chat_inbox SET state='processing',sealed_text=NULL,sealed_iv=NULL,lease_until_ms=?
  WHERE site_id=? AND message_id=? AND lease_token=? AND state='leased' AND expires_at_ms>? AND lease_until_ms>?
  AND EXISTS(SELECT 1 FROM ${liveJoin} WHERE c.site_id=? AND ${livePredicate} AND c.active_revision=? AND s.subscription_id=? AND s.broadcaster_id=? AND s.bot_id=? AND s.callback=? AND b.id=? AND t.id=? AND c.updated_at<=? AND s.updated_at=? AND s.updated_at<=?${mode})`)
  .bind(at+PROCESS_TIMEOUT,siteId,messageId,nonce,at,at,siteId,claimed.revision,claimed.subscription_id,claimed.broadcaster_id,claimed.bot_id,claimed.callback,claimed.bot_connection_id,claimed.channel_connection_id,claimed.accepted_at_ms,sub.updated_at,claimed.accepted_at_ms,...managed.bindings).run();
  if(start.meta.changes!==1)return true;
  processing=true;state="uncertain";
  const bound=bindPrivateInboxExecutionScope(sub,{siteId,revision:claimed.revision,acceptedAtMs:claimed.accepted_at_ms,botConnectionId:claimed.bot_connection_id,channelConnectionId:claimed.channel_connection_id});
  state=await processor(projection.event,verified,bound,claimed.revision);
  return true;
 }catch{state=processing?"uncertain":"cancelled";return true;}
 finally{await finish(env,siteId,messageId,nonce,state,clock());}
}
export async function maintainChatbotInbox(env:Env,siteId:string,processor:InboxProcessor,now=Date.now()){
 // Erase stale sealed projections, and classify interrupted processing as
 // uncertain. Bounded by admission cap; no automatic side effect retry.
 await env.DB.batch([
  env.DB.prepare(`UPDATE chatbot_chat_inbox SET state='expired',sealed_text=NULL,sealed_iv=NULL,lease_token=NULL,lease_until_ms=NULL,finalized_at_ms=? WHERE rowid IN (SELECT rowid FROM chatbot_chat_inbox WHERE site_id=? AND state IN ('queued','leased') AND expires_at_ms<=? LIMIT 1500)`).bind(now,siteId,now),
  env.DB.prepare(`UPDATE chatbot_chat_inbox SET state='uncertain',lease_token=NULL,lease_until_ms=NULL,finalized_at_ms=? WHERE rowid IN (SELECT rowid FROM chatbot_chat_inbox WHERE site_id=? AND state='processing' AND lease_until_ms<=? LIMIT 1500)`).bind(now,siteId,now),
 ]);
 const due=await env.DB.prepare(`SELECT message_id FROM chatbot_chat_inbox WHERE site_id=? AND expires_at_ms>? AND (state='queued' OR(state='leased' AND lease_until_ms<=?)) ORDER BY accepted_at_ms,message_id LIMIT 1`).bind(siteId,now,now).first<{message_id:string}>();
 return due?await processChatbotInbox(env,siteId,due.message_id,processor):false;
}
export async function purgeChatbotInbox(env:Env,now=Date.now()){
 await env.DB.prepare(`DELETE FROM chatbot_chat_inbox WHERE rowid IN (SELECT rowid FROM chatbot_chat_inbox WHERE accepted_at_ms<? AND state NOT IN ('queued','leased','processing') LIMIT 3000)`).bind(now-DAY).run();
}
