/** A deliberately bounded welcome for the first *eligible* non-command
 * chat occurrence the managed bot can reserve in a rolling 24-hour window.
 * EventSub does not expose a documented lifetime first-chat tag. Existing
 * durable command receipts, not an extra profile/history table, enforce
 * cooldown across successive activations and flow IDs. */
import {compileChatbotFlow} from "./chatbot-flows";
import type {ChatbotConfig} from "./chatbot-commands";
import type {TwitchChatbotInboundEvent} from "./twitch-chatbot-eventsub";
import {normalizeTwitchChatMessage} from "./twitch-chat-message";

export const MANAGED_WELCOME_RECEIPT_ID="builtin-welcome-24h";
export const MANAGED_WELCOME_GLOBAL_COOLDOWN_SECONDS=60;
export const MANAGED_WELCOME_USER_COOLDOWN_SECONDS=86400;
export type ManagedWelcomeRule=Readonly<{id:string;message:string}>;
const ID=/^[A-Za-z0-9_-]{1,123}$/u;
const USER=/^[0-9]{1,32}$/u;
const EVENT=/^[A-Za-z0-9_-]{1,128}$/u;
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);
const exact=(x:Record<string,unknown>,keys:string[])=>Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const literal=(x:unknown):string|null=>{
 if(typeof x!=="string"||/[{}\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(x))return null;
 const text=normalizeTwitchChatMessage(x);return text&&!text.startsWith("/")?text:null;
};
export function compileManagedWelcomeRule(raw:unknown,binding:ChatbotConfig):ManagedWelcomeRule|null{
 try{
  if(!object(raw))return null;
  for(const [key,value] of [["siteId",binding.siteId],["channelId",binding.channelId],["platform","twitch"],["revision",binding.revision]] as const)
   if(Object.hasOwn(raw,key)&&raw[key]!==value)return null;
  const r=compileChatbotFlow({...raw,siteId:binding.siteId,channelId:binding.channelId,platform:"twitch",revision:binding.revision});
  if(!r.ok||!r.config.enabled||!ID.test(r.config.id)||r.config.trigger.kind!=="chat.welcome"||r.config.trigger.reference!==undefined||r.config.nodes.length!==1||r.config.edges.length!==0)return null;
  const n=r.config.nodes[0];if(n.kind!=="action"||n.id!==r.config.entry||n.action.kind!=="chat.reply")return null;
  const message=literal(n.action.text);return message?Object.freeze({id:"flow:"+r.config.id,message}):null;
 }catch{return null;}
}
export function decodeManagedWelcomeRule(raw:unknown):ManagedWelcomeRule|null{
 if(!object(raw)||!exact(raw,["id","message"])||typeof raw.id!=="string"||!raw.id.startsWith("flow:")||!ID.test(raw.id.slice(5))||typeof raw.message!=="string"||literal(raw.message)!==raw.message)return null;
 return Object.freeze({id:raw.id,message:raw.message});
}
export function resolveManagedWelcome(rule:ManagedWelcomeRule|undefined,binding:ChatbotConfig,event:TwitchChatbotInboundEvent,now:number):string|undefined{
 try{
  if(!rule||!decodeManagedWelcomeRule(rule)||!binding.enabled||binding.platform!=="twitch"||event.verified!==true||event.platform!=="twitch"||
   event.siteId!==binding.siteId||event.channelId!==binding.channelId||(event.sourceChannelId!==null&&event.sourceChannelId!==binding.channelId)||
   !USER.test(event.userId)||event.userId===binding.channelId||event.userId===binding.botUserId||binding.automationUserIds.includes(event.userId)||!EVENT.test(event.messageId)||
   !Number.isSafeInteger(now)||!Number.isSafeInteger(event.occurredAtMs)||event.occurredAtMs<0||event.occurredAtMs>now||now-event.occurredAtMs>=60000||
   typeof event.text!=="string"||!event.text.trim()||event.text.trimStart().startsWith(binding.prefix)||event.text.trimStart().startsWith("/"))return undefined;
  return rule.message;
 }catch{return undefined;}
}
