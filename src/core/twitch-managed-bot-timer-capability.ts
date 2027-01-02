/** Independent managed timer capability. A timer may be saved in any draft;
 * admission to managed execution is deliberately narrower than private mode.
 * Both explicit gates are required, plus the parent command runtime gate. */
import type {ChatbotTimer,ChatbotTimerMessage} from "./chatbot-timers";
import type {ChatbotConfig,ChatbotTemplateVariables} from "./chatbot-commands";
import {chatbotTemplateVariableNames,formatChatbotHumanUptime} from "./chatbot-commands";
import {normalizeTwitchChatMessage} from "./twitch-chat-message";
import {chatbotCategoryFinalFence,chatbotTitleFinalFence,chatbotCommandStreamFinalFence,isFreshChatbotStreamContext,type ChatbotStreamContext} from "./chatbot-stream-context";
import {safeLiveStartedAt} from "../../public/editor-v2/core/authored-live-content.js";
export type ManagedTimerFlags={
 TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY?:string;
 TWITCH_MANAGED_BOT_TIMER_RUNTIME_READY?:string;
 TWITCH_MANAGED_BOT_TIMER_ACTIVITY_SCHEMA_READY?:string;
 TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY?:string;
};
export function managedTimerFeatureReady(env:ManagedTimerFlags):boolean{
 return env.TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY==="enabled"&&
  env.TWITCH_MANAGED_BOT_TIMER_RUNTIME_READY==="enabled"&&
  env.TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY==="enabled";
}
// The optional additive activity schema is independently admitted. Keep the
// existing timers working without the new table or flag.
export const MANAGED_TIMER_ACTIVITY_DAILY_CAP=2000;
export function managedTimerActivityReady(env:ManagedTimerFlags):boolean{
 return managedTimerFeatureReady(env)&&env.TWITCH_MANAGED_BOT_TIMER_ACTIVITY_SCHEMA_READY==="enabled";
}
const STREAM_VARIABLES=new Set(["stream.game","stream.uptime","stream.uptime_human","stream.uptime_human_en"]);
const TENANT_VARIABLES=new Set(["site.url","channel.name","schedule.next"]);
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
 return names.size&&[...names].every(name=>(STREAM_VARIABLES.has(name)||TENANT_VARIABLES.has(name)))?names:null;
}
/** Resolve an exact rotation item against the same normalized active command
 * snapshot. A timer has no viewer, and its receipt cannot enforce a native
 * command's cooldown, so role-, point-, action- and cooldown-bound commands
 * cannot be referenced. A reference renders only a chat message; it never
 * invokes command execution or records a synthetic user event. */
export function resolveManagedTimerRotationItem(timer:ChatbotTimer,item:ChatbotTimerMessage,config?:ChatbotConfig):Readonly<{message:string;commandId:string|null;itemId:string}>|null{
 let template:string|null=item.value,commandId:string|null=null;
 if(item.kind==="command"){
  if(!config?.enabled||config.platform!=="twitch"||config.revision!==timer.revision||
   (timer.channelId!==null&&timer.channelId!==config.channelId))return null;
  const command=config.commands.find(c=>c.id===item.value);
  if(!command?.enabled||command.trigger.includes(" ")||command.replyMode!=="chat"||command.actionRef!==null||command.argumentPolicy!==undefined||command.pointsCost!==0||
   command.globalCooldownSeconds!==0||command.userCooldownSeconds!==0||command.roles.ownerBypass||
   command.roles.anyOf.length||command.roles.allOf.length||command.roles.noneOf.length||
   (command.availability==="live"&&timer.livePolicy!=="live-only")||
   (command.availability==="offline"&&timer.livePolicy!=="offline-only"))return null;
  template=command.template;commandId=command.id;
 }else if(item.kind!=="text")return null;
 if(template===null)return null;
 const names=templateNames(template),message=safeMessage(template);
 if(!message||names===null||([...names].some(name=>STREAM_VARIABLES.has(name))&&timer.livePolicy==="offline-only"))return null;
 return Object.freeze({message,commandId,itemId:item.id});
}
/** All stream conditions and actual substitutions are checked after a durable
 * occurrence claim; unsupported modes never send. */
export function managedTimerSupported(timer:ChatbotTimer,config?:ChatbotConfig,activityReady=false):boolean{
 return timer.enabled===true&&!(timer.livePolicy==="offline-only"&&(timer.gameIds.length>0||timer.titleEquals!==undefined))&&
  timer.gameIds.every(id=>/^[1-9]\d{0,31}$/u.test(id))&&
  (timer.activity===null||(activityReady&&timer.activity.minMessages<=MANAGED_TIMER_ACTIVITY_DAILY_CAP&&timer.activity.minContributors<=MANAGED_TIMER_ACTIVITY_DAILY_CAP))&&timer.rotation.items.length>0&&
  timer.rotation.items.every(item=>resolveManagedTimerRotationItem(timer,item,config)!==null);
}
export function managedTimerNeedsStream(timer:ChatbotTimer,template:string):boolean{
 return timer.livePolicy!=="always"||timer.gameIds.length>0||timer.titleEquals!==undefined||[...(templateNames(template)??[])].some(name=>STREAM_VARIABLES.has(name));
}
/** Only the provisional calendar/quiet-hours/rotation decision is neutralized.
 * This reserves budget and the occurrence, never permission to send. */
export function managedTimerProvisionalPolicy(timer:ChatbotTimer):ChatbotTimer{
 const {titleEquals:_titleEquals,...policy}=timer;
 return {...policy,livePolicy:"always",gameIds:[],activity:null};
}
/** Activity is checked atomically in the SQL reservation and again in the
 * transition to sending. This local decision still checks every other policy;
 * it cannot independently authorize any provider effect. */
export function managedTimerLocalPolicy(timer:ChatbotTimer):ChatbotTimer{
 return {...timer,activity:null};
}
/** A single-pass fixed variable substitution using only trusted tenant
 * variables and freshly verified stream evidence. Uptime is measured at the sample's timestamp, so a
 * later final SQL check cannot accidentally change the message. */
export function renderManagedTimerText(template:string,stream:ChatbotStreamContext|undefined,now:number,variables?:Readonly<ChatbotTemplateVariables>):string|null{
 const names=templateNames(template);
 if(!names)return null;
 if(!names.size)return safeMessage(template);
 if([...names].some(name=>STREAM_VARIABLES.has(name))&&(!stream||stream.liveState!=="live"||stream.observedAt===null||!isFreshChatbotStreamContext(stream,now)))return null;
 const startedAt=stream?.observedAt!=null?safeLiveStartedAt(stream.startedAt,stream.observedAt):null;
 const n=startedAt&&stream?.observedAt!=null?Math.floor((stream.observedAt-Date.parse(startedAt))/1000):NaN;
 const human=Number.isSafeInteger(n)&&n>=0?formatChatbotHumanUptime(n,"hu"):null;
 const humanEn=Number.isSafeInteger(n)&&n>=0?formatChatbotHumanUptime(n,"en"):null;
 let valid=true;
 const text=template.replace(/\{\{([^{}]*)\}\}/gu,(_match,variable:string)=>{
  const name=variable.trim(),value=name==="stream.game"?stream?.gameName:name==="stream.uptime"?(Number.isSafeInteger(n)&&n>=0?String(n):null):name==="stream.uptime_human"?human:name==="stream.uptime_human_en"?humanEn:TENANT_VARIABLES.has(name)&&variables&&Object.hasOwn(variables,name)?variables[name as keyof ChatbotTemplateVariables]:null;
  if(typeof value!=="string"||!value){valid=false;return "";}return value;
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
 if(timer.titleEquals!==undefined){
  if(timer.titleEquals!==stream.titleExact||timer.livePolicy==="offline-only")return deny;
  const requiresCategory=timer.gameIds.length>0||(templateNames(template)?.has("stream.game")??false);
  return chatbotTitleFinalFence(stream,siteId,broadcasterId,now,requiresCategory);
 }
 const availability=timer.livePolicy==="offline-only"?"offline":"live";
 const fence=chatbotCommandStreamFinalFence(stream,{availability,template},siteId,broadcasterId,now);
 if(timer.gameIds.length){
  const category=chatbotCategoryFinalFence(stream,siteId,broadcasterId,now);
  return {sql:"("+fence.sql+") AND ("+category.sql+")",args:[...fence.args,...category.args]};
 }
 return fence;
}
