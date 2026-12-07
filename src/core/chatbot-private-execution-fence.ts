/** Exact server-side private bot execution binding. This is not a request or
 * admin argument: only a live D1 snapshot can mint an immutable binding.
 * Commands/earnings retain the same site, subscription, bot/channel connection
 * and active workspace through their final atomic claim. The managed-mode
 * exclusion applies even if the feature runtime switch is off. */
import type {Env} from "../types/env";
import type {SubscriptionRow} from "./chatbot-runtime";
import type {TwitchChatbotInboundEvent} from "./twitch-chatbot-eventsub";
import {privateTwitchBotFence} from "./twitch-managed-bot-private-fence";
const SITE=/^[A-Za-z0-9_-]{1,128}$/u;
const ID=/^[A-Za-z0-9_-]{1,128}$/u,USER=/^[1-9]\d{0,31}$/u;
const natural=(x:unknown):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>=0;
const text=(x:unknown):x is string=>typeof x==="string"&&x.length>0&&x.length<=2048;
export const PRIVATE_EXECUTION_LIVE_JOIN=`chatbot_configs c JOIN chatbot_subscriptions s USING(site_id)
 JOIN bot_connections b ON b.site_id=c.site_id AND b.channel_id=s.broadcaster_id AND b.bot_user_id=s.bot_id
 JOIN site_twitch_connections t ON t.site_id=c.site_id AND t.broadcaster_id=s.broadcaster_id AND t.status='connected'`;
export const PRIVATE_EXECUTION_LIVE_PREDICATE=`c.paused=0 AND c.active_revision IS NOT NULL AND c.active_json IS NOT NULL AND s.status='enabled' AND b.status='connected'`;
export function subscriptionMatchesChatEvent(event:TwitchChatbotInboundEvent,sub:SubscriptionRow):boolean{
 return !!event&&!!sub&&event.verified===true&&event.platform==="twitch"&&typeof event.siteId==="string"&&SITE.test(event.siteId)&&
  (sub.site_id===undefined||sub.site_id===event.siteId)&&sub.status==="enabled"&&typeof sub.subscription_id==="string"&&ID.test(sub.subscription_id)&&
  typeof event.channelId==="string"&&USER.test(event.channelId)&&event.channelId===sub.broadcaster_id&&
  typeof sub.bot_id==="string"&&USER.test(sub.bot_id)&&sub.bot_id!==sub.broadcaster_id&&
  typeof event.userId==="string"&&USER.test(event.userId)&&event.userId!==sub.bot_id&&
  (event.sourceChannelId==null||event.sourceChannelId===event.channelId);
}
export type PrivateChatbotExecutionBinding=Readonly<{siteId:string;subscriptionId:string;broadcasterId:string;botId:string;callback:string;subscriptionUpdatedAt:number;
 revision:number;workspaceUpdatedAt:number;activeJson:string;botConnectionId:string;channelConnectionId:string}>;
const trusted=new WeakMap<PrivateChatbotExecutionBinding,Env>();
/** The original accepted inbox identity (not a fresh binding after a lease).
 * A server-side object reference carries it to downstream runtime helpers. */
export type PrivateInboxExecutionScope=Readonly<{siteId:string;revision:number;acceptedAtMs:number;botConnectionId:string;channelConnectionId:string}>;
const inboxScopes=new WeakMap<SubscriptionRow,PrivateInboxExecutionScope>();
export function bindPrivateInboxExecutionScope(sub:SubscriptionRow,scope:PrivateInboxExecutionScope):SubscriptionRow{
 const scoped=Object.freeze({...sub,site_id:scope.siteId});inboxScopes.set(scoped,Object.freeze({...scope}));return scoped;
}
export function privateInboxExecutionScope(sub:SubscriptionRow):PrivateInboxExecutionScope|undefined{return inboxScopes.get(sub);}

const exact=`c.site_id=? AND c.active_revision=? AND c.updated_at=? AND c.active_json=? AND s.subscription_id=? AND s.broadcaster_id=? AND s.bot_id=? AND s.callback=? AND s.updated_at=?`;
const values=(b:PrivateChatbotExecutionBinding)=>[b.siteId,b.revision,b.workspaceUpdatedAt,b.activeJson,b.subscriptionId,b.broadcasterId,b.botId,b.callback,b.subscriptionUpdatedAt];
export function privateExecutionFence(b:PrivateChatbotExecutionBinding):{sql:string;args:readonly unknown[]}{
 const env=trusted.get(b);if(!env)return {sql:"0",args:[]};
 const managed=privateTwitchBotFence(env,b.siteId);
 return {sql:`EXISTS(SELECT 1 FROM ${PRIVATE_EXECUTION_LIVE_JOIN} WHERE ${PRIVATE_EXECUTION_LIVE_PREDICATE} AND ${exact} AND b.id=? AND t.id=?)${managed.predicate?" AND "+managed.predicate:""}`,
  args:[...values(b),b.botConnectionId,b.channelConnectionId,...managed.bindings]};
}
export async function readPrivateChatbotExecutionBinding(env:Env,siteId:string,sub:SubscriptionRow,revision:number,workspaceUpdatedAt:number,activeJson:string):Promise<PrivateChatbotExecutionBinding|null>{
 if(typeof siteId!=="string"||!SITE.test(siteId)||(sub.site_id!==undefined&&sub.site_id!==siteId)||sub.status!=="enabled"||!sub.subscription_id||
  !ID.test(sub.subscription_id)||!USER.test(sub.broadcaster_id)||!USER.test(sub.bot_id)||sub.broadcaster_id===sub.bot_id||!text(sub.callback)||
  !natural(sub.updated_at)||!natural(revision)||revision===0||!natural(workspaceUpdatedAt)||typeof activeJson!=="string"||activeJson.length>65536)return null;
 const accepted=privateInboxExecutionScope(sub);
 if(accepted&&(accepted.siteId!==siteId||accepted.revision!==revision||workspaceUpdatedAt>accepted.acceptedAtMs||sub.updated_at>accepted.acceptedAtMs))return null;
 const base={siteId,subscriptionId:sub.subscription_id,broadcasterId:sub.broadcaster_id,botId:sub.bot_id,callback:sub.callback,subscriptionUpdatedAt:sub.updated_at,revision,workspaceUpdatedAt,activeJson};
 try{
  const managed=privateTwitchBotFence(env,siteId);
  const row=await env.DB.prepare(`SELECT b.id AS botConnectionId,t.id AS channelConnectionId FROM ${PRIVATE_EXECUTION_LIVE_JOIN}
   WHERE ${PRIVATE_EXECUTION_LIVE_PREDICATE} AND ${exact}${managed.predicate?" AND "+managed.predicate:""} LIMIT 1`)
   .bind(...values({...base,botConnectionId:"",channelConnectionId:""}),...managed.bindings).first<{botConnectionId:string;channelConnectionId:string}>();
  if(!row||!text(row.botConnectionId)||!text(row.channelConnectionId)||(accepted&&(row.botConnectionId!==accepted.botConnectionId||row.channelConnectionId!==accepted.channelConnectionId)))return null;
  const binding=Object.freeze({...base,botConnectionId:row.botConnectionId,channelConnectionId:row.channelConnectionId});trusted.set(binding,env);return binding;
 }catch{return null;}
}
