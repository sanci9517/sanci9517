/** Managed loyalty is separately feature-gated. The canonical community
 * ledger is not a private bot configuration and its existing points history
 * is preserved across explicit bot mode changes. */
import {normalizeChatbotLoyaltyPolicy,type ChatbotLoyaltyPolicy} from "./chatbot-loyalty";
export type ManagedLoyaltyFlags={TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY?:string;TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY?:string};
export const MANAGED_LOYALTY_DAY_LIMIT=500;
export const MANAGED_LOYALTY_RETAINED_LIMIT=1500;
export const MANAGED_LOYALTY_RETENTION_MS=172_800_000;
export function managedLoyaltyReady(env:ManagedLoyaltyFlags):boolean{
 return env.TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY==="enabled"&&env.TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY==="enabled";
}
/** An explicitly enabled normalized policy only. Absent (legacy) is null in
 * the activation; a corrupt/disabled extension is not an allowed snapshot. */
export function normalizeManagedLoyaltyPolicy(raw:unknown):ChatbotLoyaltyPolicy|null{
 const p=normalizeChatbotLoyaltyPolicy(raw);return p?.enabled?p:null;
}
