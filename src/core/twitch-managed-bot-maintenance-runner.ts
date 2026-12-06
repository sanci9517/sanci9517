import type { Env } from "../types/env.ts";
import { createManagedBotOperatorGrantStore } from "./twitch-managed-bot-operator-store.ts";
import { maintainStoredManagedBotGrant } from "./twitch-managed-bot-renewal.ts";
/** Reuse the existing worker minute trigger; no new cron, storage or provider
 * I/O while the platform has not explicitly enabled managed D1 credentials.
 * Scheduled time selects the five-minute slot; actual wall clock determines
 * validity and expiry even when the platform delivers a delayed cron. */
export async function runScheduledManagedOperatorMaintenance(env:Env,scheduledTime:number,fetcher:typeof fetch=fetch,now=Date.now()){
  if(!Number.isSafeInteger(scheduledTime)||scheduledTime<0||Math.floor(scheduledTime/60000)%5!==0||
    env.TWITCH_MANAGED_BOT_MAINTENANCE_READY!=="enabled"||env.TWITCH_MANAGED_BOT_SCHEMA_READY!=="enabled"||env.TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE!=="d1")return "skipped" as const;
  const report=await maintainStoredManagedBotGrant(env,createManagedBotOperatorGrantStore(env.DB),fetcher,now);
  return report.code;
}
