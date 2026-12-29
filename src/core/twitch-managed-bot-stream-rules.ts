/** Narrow correlated native stream automation: exactly one literal terminal
 * public chat reply per stream transition. Separate from chat-user commands;
 * no synthetic viewer, overlay, arbitrary effect, delayed action or variable. */
import {compileChatbotFlow} from "./chatbot-flows";
import type {ChatbotConfig} from "./chatbot-commands";
import {normalizeTwitchChatMessage} from "./twitch-chat-message";
import {readNativeEventSubAttempt,readyNativeEventSubAttempt} from "./twitch-native-eventsub-correlation";
import type {Env} from "../types/env";
export type ManagedStreamType="stream.online"|"stream.offline";
export type ManagedStreamRule=Readonly<{id:string;type:ManagedStreamType;message:string}>;
const ID=/^[A-Za-z0-9_-]{1,123}$/u;
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);
const exact=(x:Record<string,unknown>,keys:string[])=>Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
export const managedStreamType=(v:unknown):v is ManagedStreamType=>v==="stream.online"||v==="stream.offline";
const literal=(x:unknown):string|null=>{
 if(typeof x!=="string"||/[{}\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u.test(x))return null;
 const text=normalizeTwitchChatMessage(x);return text&&!text.startsWith("/")?text:null;
};
export function compileManagedStreamRule(raw:unknown,binding:ChatbotConfig):ManagedStreamRule|null{
 try{
  if(!object(raw))return null;
  for(const [key,value] of [["siteId",binding.siteId],["channelId",binding.channelId],["platform","twitch"],["revision",binding.revision]] as const)
   if(Object.hasOwn(raw,key)&&raw[key]!==value)return null;
  const r=compileChatbotFlow({...raw,siteId:binding.siteId,channelId:binding.channelId,platform:"twitch",revision:binding.revision});
  if(!r.ok||!r.config.enabled||!ID.test(r.config.id)||!managedStreamType(r.config.trigger.kind)||r.config.trigger.reference!==undefined||r.config.nodes.length!==1||r.config.edges.length!==0)return null;
  const n=r.config.nodes[0];if(n.kind!=="action"||n.id!==r.config.entry||n.action.kind!=="chat.reply")return null;
  const message=literal(n.action.text);return message?Object.freeze({id:"flow:"+r.config.id,type:r.config.trigger.kind,message}):null;
 }catch{return null;}
}
export function decodeManagedStreamRule(raw:unknown):ManagedStreamRule|null{
 if(!object(raw)||!exact(raw,["id","type","message"])||typeof raw.id!=="string"||!raw.id.startsWith("flow:")||!ID.test(raw.id.slice(5))||!managedStreamType(raw.type)||typeof raw.message!=="string"||literal(raw.message)!==raw.message)return null;
 return Object.freeze({id:raw.id,type:raw.type,message:raw.message});
}
export type ManagedStreamFlags=Pick<Env,"TWITCH_MANAGED_BOT_STREAM_FLOW_READY"|"TWITCH_EVENTSUB_DELIVERY_READY"|"TWITCH_EVENTSUB_CORRELATION_READY">;
export function managedStreamFlowFlag(env:ManagedStreamFlags):boolean{
 return env.TWITCH_MANAGED_BOT_STREAM_FLOW_READY==="enabled"&&env.TWITCH_EVENTSUB_DELIVERY_READY==="enabled"&&env.TWITCH_EVENTSUB_CORRELATION_READY==="enabled";
}
/** Release can only include a stream rule when the reviewed schema and
 * exact already-correlated native subscription match this channel binding.
 * This is a local check; no new OAuth scope or subscription created here. */
export async function managedStreamRuleReady(env:ManagedStreamFlags&Pick<Env,"DB"|"TWITCH_CLIENT_ID">,siteId:string,channelId:string,connectionId:string,type:ManagedStreamType):Promise<boolean>{
 if(!managedStreamFlowFlag(env)||!managedStreamType(type)||!env.TWITCH_CLIENT_ID)return false;
 try{
  const attempt=await readNativeEventSubAttempt(env as Env,siteId,type);
  if(!readyNativeEventSubAttempt(attempt)||attempt.connectionId!==connectionId||attempt.broadcasterId!==channelId||attempt.clientId!==env.TWITCH_CLIENT_ID)return false;
  return await managedStreamSchemaReady(env.DB);
 }catch{return false;}
}

/** Read-only reviewed object inventory used by both authoring and receipt projection. */
export async function managedStreamSchemaReady(db:Env["DB"]):Promise<boolean>{
 try{
  // Detect absent/incomplete reviewed migration (not only its table name).
  const names=["twitch_managed_stream_receipts","twitch_managed_stream_budget","twitch_managed_stream_site_expiry","twitch_managed_stream_throttle","twitch_managed_stream_global_budget","twitch_managed_stream_guard","twitch_managed_stream_state_guard","twitch_managed_stream_command_budget","twitch_managed_stream_timer_budget","twitch_managed_stream_dispatch_throttle","twitch_managed_stream_command_throttle","twitch_managed_stream_timer_throttle"];
  const objects=await db.prepare("SELECT name FROM sqlite_master WHERE name IN ("+names.map(()=>"?").join(",")+")").bind(...names).all<{name:string}>();
  return objects.results.length===names.length&&names.every(n=>objects.results.some(x=>x.name===n));
 }catch{return false;}
}
