/** Independent managed timer capability. A timer may be saved in any draft;
 * admission to managed execution is deliberately narrower than private mode.
 * Both explicit gates are required, plus the parent command runtime gate. */
import type {ChatbotTimer} from "./chatbot-timers";
import {chatbotTemplateVariableNames} from "./chatbot-commands";
import {normalizeTwitchChatMessage} from "./twitch-chat-message";
import {chatbotCategoryFinalFence,chatbotCommandStreamFinalFence,isFreshChatbotStreamContext,type ChatbotStreamContext} from "./chatbot-stream-context";
import {safeLiveStartedAt} from "../../public/editor-v2/core/authored-live-content.js";
export type ManagedTimerFlags={
 TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY?:string;
 TWITCH_MANAGED_BOT_TIMER_RUNTIME_READY?:string;
 TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY?:string;
};
export function managedTimerFeatureReady(env:ManagedTimerFlags):boolean{
 return env.TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY==="enabled"&&
  env.TWITCH_MANAGED_BOT_TIMER_RUNTIME_READY==="enabled"&&
  env.TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY==="enabled";
}
const STREAM_VARIABLES=new Set(["stream.game","stream.uptime","stream.uptime_human"]);
const DELIMITERS=/\{\{|\}\}/u;
function safeMessage(value:unknown):string|null{
 const text=normalizeTwitchChatMessage(value);
 return text!==null&&!text.startsWith("/")&&!/[\p{Cc}\p{Cs}\u2028\u2029]/u.test(text)?text:null;
}
/** Reuse the bounded command parser for syntax/allowlist validation. Timers
 * have no chat message, viewer, arguments, roles, points or command counter.
 * An invalid template produces no names and is not accepted as literal text. */
function templateNames(template:string):ReadonlySet<string>|null{
 if(!safeMessage(template))return null;
 if(!DELIMITERS.test(template))return new Set();
 const names=chatbotTemplateVariableNames(template);
 return names.size&&[...names].every(name=>STREAM_VARIABLES.has(name))?names:null;
}
/** Context-free admission only. All stream conditions and actual substitutions
 * are checked after a durable occurrence claim; unsupported modes never send. */
export function managedTimerSupported(timer:ChatbotTimer):boolean{
 return timer.enabled===true&&!(timer.livePolicy==="offline-only"&&timer.gameIds.length>0)&&
  timer.gameIds.every(id=>/^[1-9]\d{0,31}$/u.test(id))&&timer.activity===null&&timer.rotation.items.length>0&&timer.rotation.items.every(item=>{
   if(item.kind!=="text")return false;
   const names=templateNames(item.value);
   return names!==null&&!(names.size&&timer.livePolicy==="offline-only");
  });
}
export function managedTimerNeedsStream(timer:ChatbotTimer,template:string):boolean{
 return timer.livePolicy!=="always"||timer.gameIds.length>0||DELIMITERS.test(template);
}
/** Only the provisional calendar/quiet-hours/rotation decision is neutralized.
 * This reserves budget and the occurrence, never permission to send. */
export function managedTimerProvisionalPolicy(timer:ChatbotTimer):ChatbotTimer{
 return {...timer,livePolicy:"always",gameIds:[]};
}
/** A single-pass fixed variable substitution using only freshly verified
 * stream evidence. Uptime is measured at the sample's timestamp, so a
 * later final SQL check cannot accidentally change the message. */
export function renderManagedTimerText(template:string,stream:ChatbotStreamContext|undefined,now:number):string|null{
 const names=templateNames(template);
 if(!names)return null;
 if(!names.size)return safeMessage(template);
 if(!stream||stream.liveState!=="live"||stream.observedAt===null||!isFreshChatbotStreamContext(stream,now))return null;
 const startedAt=safeLiveStartedAt(stream.startedAt,stream.observedAt);
 const n=startedAt?Math.floor((stream.observedAt-Date.parse(startedAt))/1000):NaN;
 const human=Number.isSafeInteger(n)&&n>=0?[Math.floor(n/3600)?Math.floor(n/3600)+" óra":"",Math.floor((n%3600)/60)?Math.floor((n%3600)/60)+" perc":"",n%60||n<60?n%60+" mp":""].filter(Boolean).join(" "):null;
 let valid=true;
 const text=template.replace(/\{\{([^{}]*)\}\}/gu,(_match,variable:string)=>{
  const name=variable.trim(),value=name==="stream.game"?stream.gameName:name==="stream.uptime"?(Number.isSafeInteger(n)&&n>=0?String(n):null):name==="stream.uptime_human"?human:null;
  if(!value){valid=false;return "";}return value;
 });
 return valid?safeMessage(text):null;
}
/** Use the exact same stream/transition SQL as managed commands, with a second
 * category fence for a selected game ID even when no category name is rendered. */
export function managedTimerStreamFinalFence(timer:ChatbotTimer,template:string,stream:ChatbotStreamContext|undefined,siteId:string,broadcasterId:string,now:number):{sql:string;args:string[]}{
 if(!managedTimerNeedsStream(timer,template))return {sql:"1",args:[]};
 const deny={sql:"0",args:[]};
 if(!stream||!isFreshChatbotStreamContext(stream,now))return deny;
 if(timer.gameIds.length&&(!stream.gameId||!timer.gameIds.includes(stream.gameId)))return deny;
 if(!renderManagedTimerText(template,stream,now))return deny;
 const availability=timer.livePolicy==="offline-only"?"offline":"live";
 const fence=chatbotCommandStreamFinalFence(stream,{availability,template},siteId,broadcasterId,now);
 if(timer.gameIds.length){
  const category=chatbotCategoryFinalFence(stream,siteId,broadcasterId,now);
  return {sql:"("+fence.sql+") AND ("+category.sql+")",args:[...fence.args,...category.args]};
 }
 return fence;
}
