/** Independent managed timer capability. A timer may be saved in any draft;
 * admission to managed execution is deliberately narrower than private mode.
 * Both explicit gates are required, plus the parent command runtime gate. */
import type {ChatbotTimer} from "./chatbot-timers";
import {normalizeTwitchChatMessage} from "./twitch-chat-message";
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
/** Requires a normalized enabled timer and sendable literal text in every
 * rotation item. No provider context or dependencies can be silently added. */
export function managedTimerSupported(timer:ChatbotTimer):boolean{
 return timer.enabled===true&&timer.livePolicy==="always"&&timer.gameIds.length===0&&
  timer.activity===null&&timer.rotation.items.length>0&&timer.rotation.items.every(item=>{
   if(item.kind!=="text"||/\{\{|\}\}/u.test(item.value))return false;
   const text=normalizeTwitchChatMessage(item.value);
   return text!==null&&!text.startsWith("/")&&!/[\p{Cc}\p{Cs}\u2028\u2029]/u.test(text);
  });
}
