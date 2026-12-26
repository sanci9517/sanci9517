import {purgeManagedStreamReceipts} from "./twitch-managed-bot-stream-runtime";
import type {Env} from "../types/env";
import {isSiteId,DEFAULT_SITE_ID} from "./site-context";
import {managedTenantRuntimeAllowed} from "./twitch-managed-bot-tenant-policy";
import {runDueManagedChatbotTimers} from "./twitch-managed-bot-timer-runtime";
import {purgeManagedCommandReceipts} from "./twitch-managed-bot-command-activation";
import {purgeManagedTimerReceipts,purgeManagedTimerActivity} from "./twitch-managed-bot-timer-store";
import {purgeManagedLoyaltyReceipts} from "./twitch-managed-bot-loyalty";

/** Bounded deterministic round-robin, not the first N sites forever.
 * With a stable site set every site is selected once per cycle. One active
 * timer site per minute retains the existing Worker run/send ceiling; with
 * more tenants due timers may be delayed, never sent under the wrong site.
 * Retention also covers disabled/inactive sites because expiry is not a
 * provider effect and must not depend on a site's access status. */
export async function managedCronSites(env:Env,kind:"timers"|"retention",scheduledTime:number):Promise<string[]>{
 if(!Number.isSafeInteger(scheduledTime)||scheduledTime<0)return [];
 const allTenants=env.TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY==="enabled"&&
  env.SITE_TENANT_ADMIN_ENABLED==="enabled"&&env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled"&&env.SITE_SCOPED_SETTINGS_ENABLED==="enabled";
 if(kind==="timers"&&!allTenants)return [DEFAULT_SITE_ID];
 const selection=kind==="timers"?"FROM twitch_managed_chatbot_timer_activations a JOIN sites s ON s.id=a.site_id WHERE s.status='active' AND a.paused=0":"FROM sites s";
 const count=await env.DB.prepare("SELECT count(*) AS n "+selection).first<{n:number}>();
 const n=count?.n;
 if(!Number.isSafeInteger(n)||!n||n<1)return [];
 const size=kind==="timers"?1:4;
 const slots=Math.ceil(n/size),interval=kind==="timers"?60000:1800000;
 const offset=(Math.floor(scheduledTime/interval)%slots)*size;
 const rows=await env.DB.prepare("SELECT s.id AS siteId "+selection+" ORDER BY s.id LIMIT ? OFFSET ?").bind(size,offset).all<{siteId:string}>();
 return rows.results.map(r=>r.siteId).filter(isSiteId).filter(id=>kind==="retention"||managedTenantRuntimeAllowed(env,id));
}
export async function runManagedTenantTimers(env:Env,scheduledTime:number):Promise<void>{
 for(const siteId of await managedCronSites(env,"timers",scheduledTime)){
  try{const summary=await runDueManagedChatbotTimers(env,siteId);if(summary.failed)console.warn("Managed timer runner needs attention");}
  catch{console.error("Managed timer runner unavailable");}
 }
}
export async function maintainManagedTenantRetention(env:Env,scheduledTime:number):Promise<void>{
 for(const siteId of await managedCronSites(env,"retention",scheduledTime)){
  if(env.TWITCH_MANAGED_BOT_SCHEMA_READY==="enabled")await purgeManagedCommandReceipts(env.DB,siteId,scheduledTime);
  await purgeManagedStreamReceipts(env,siteId,scheduledTime);
  if(env.TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY==="enabled")await purgeManagedTimerReceipts(env.DB,siteId,scheduledTime);
  if(env.TWITCH_MANAGED_BOT_TIMER_ACTIVITY_SCHEMA_READY==="enabled")await purgeManagedTimerActivity(env.DB,siteId,scheduledTime);
  if(env.TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY==="enabled")await purgeManagedLoyaltyReceipts(env.DB,siteId,scheduledTime);
 }
}
