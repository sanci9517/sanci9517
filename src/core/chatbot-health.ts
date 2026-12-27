/**
 * CB-01/10: an on-demand, read-only snapshot of retained site telemetry.
 * No Twitch call/refresh, migration, heartbeat write, or user text/ID leaves
 * this boundary. A quiet chat is not a failed connection; this model cannot
 * prove that a subscription or credential is still valid at Twitch.
 */
import type { Env } from "../types/env";
import { TWITCH_BOT_SCOPES, TWITCH_BOT_MODERATION_SCOPES } from "./twitch-chatbot-oauth";
import { getCanonicalSiteContext } from "./site-context";
import { CHATBOT_FLOW_RUNTIME_LIMITS } from "./chatbot-flow-runtime";
import { CHATBOT_INBOX_DAY_MAX, CHATBOT_INBOX_MINUTE_MAX } from "./chatbot-ingress";
import { readManagedTwitchBotReadiness } from "./twitch-managed-bot";
import { managedRegistrationAvailability, readManagedBotRegistrationStatus } from "./twitch-managed-bot-registration-service";
import { readManagedCommandActivationStatus } from "./twitch-managed-bot-command-activation";
import { managedTenantRuntimeAllowed } from "./twitch-managed-bot-tenant-policy";
import { readManagedActivityTimeline } from "./twitch-managed-bot-activity-timeline";
import { readPrivateActivityTimeline } from "./chatbot-private-activity-timeline";
import {powerEventType} from "./chatbot-provider-power-events";
import {adBreakEventType} from "./chatbot-provider-ad-break";
import {shoutoutEventType} from "./chatbot-provider-shoutouts";
import {hypeProgressType} from "./chatbot-provider-hype-progress";
import {goalEventType} from "./chatbot-provider-goals";

import {readOptionalProviderSchemaStates} from "./chatbot-provider-schema-health";

const DAY = 86_400_000, MINUTE = 60_000, RECENT = 5 * MINUTE, VALIDATION_TTL = 60 * MINUTE;
const OUTBOX_STATES = ["reserved", "sent", "dropped", "rate_limited", "rejected", "uncertain", "cancelled"] as const;
const INBOX_STATES = ["queued", "leased", "processing", "done", "suppressed", "cancelled", "uncertain", "expired"] as const;
const MOD_STATES = ["allow", "dry_run", "manual_review", "scope_missing", "grant_unverified", "enforcement_limited", "stale_event", "cancelled", "pending_enforce", "dispatching", "dispatch_cancelled", "dispatch_grant_unverified", "role_missing", "executed", "provider_rejected", "provider_uncertain", "provider_auth_failed", "provider_rate_limited"] as const;
const PROVIDER_SCOPES = {
  "channel.raid": null, "channel.follow": "moderator:read:followers", "channel.subscribe": "channel:read:subscriptions",
  "channel.subscription.message": "channel:read:subscriptions", "channel.cheer": "bits:read", "channel.subscription.gift":"channel:read:subscriptions", "channel.hype_train.begin":"channel:read:hype_train", "channel.hype_train.end":"channel:read:hype_train", "stream.online": null, "stream.offline": null, "channel.channel_points_custom_reward_redemption.add": "channel:read:redemptions", "channel.bits.use":"bits:read", "channel.custom_power_up_redemption.add":"bits:read", "channel.ad_break.begin":"channel:read:ads", "channel.shoutout.create":"moderator:read:shoutouts","channel.shoutout.receive":"moderator:read:shoutouts", "channel.hype_train.progress":"channel:read:hype_train", "channel.goal.begin":"channel:read:goals","channel.goal.progress":"channel:read:goals","channel.goal.end":"channel:read:goals",
} as const;
export const CHATBOT_HEALTH_LIMITS = Object.freeze({
  sendMinute: 10, sendDay: 500, inboxMinute: CHATBOT_INBOX_MINUTE_MAX, inboxDay: CHATBOT_INBOX_DAY_MAX, commandReceiptDay: 2000, trackedActivityDay: 2000,
  moderationDryRunDay: 2000, moderationEnforceDay: 600, moderationAttemptMinute: 3, moderationAttemptDay: 50,
  providerReceiptMinute: 50, providerReceiptDay: 500,
  flowRunsDay: CHATBOT_FLOW_RUNTIME_LIMITS.runsPerSiteDay, flowActionsMinute: CHATBOT_FLOW_RUNTIME_LIMITS.actionsPerSiteMinute,
  flowActionsDay: CHATBOT_FLOW_RUNTIME_LIMITS.actionsPerSiteDay,
});
type OAuthState = "never_connected" | "connected_recorded" | "needs_consent" | "revocation_pending" | "revoked_recorded" | "unknown";
type ConnectionState = "unconfigured" | "never_connected" | "needs_consent" | "revocation_pending" | "revoked_recorded" | "binding_mismatch" | "grant_unknown" | "connected_recorded" | "unknown";
type SubState = "not_registered" | "pending" | "enabled_recorded" | "provider_revoked" | "binding_mismatch" | "uncertain" | "deleting" | "unknown";
type Readiness = Exclude<ConnectionState,"connected_recorded"> | "provider_revoked" | "eventsub_not_registered" | "eventsub_pending" | "eventsub_unknown" | "no_active_config" | "paused" | "throttled" | "ready_recorded";
type SourceCount = { count: number; saturated: boolean; lastAtMs: number | null };
type ConnRow = {
  broadcaster_status: string | null; bot_status: string | null;
  broadcaster_scopes: string | null; bot_scopes: string | null;
  broadcaster_validated_at: string | null; broadcaster_expires_at: string | null;
  bot_validated_at: string | null; bot_expires_at: string | null;
  account_binding_matches: number | null; subscription_binding_matches: number | null;
  subscription_status: string | null; subscription_updated_at: number | null; subscription_has_id: number | null;
  draft_revision: number | null; active_revision: number | null; paused: number | null;
  timer_tracking: number | null; command_tracking: number | null; moderation_tracking: number | null;
  provider_tracking: number | null; moderation_enforce: number | null;
  rate_limit_until: number | null;
};
type CountRow = { count: number; last_at: number | null };
type SendRow = { sample_count: number; last_reservation_at: number | null; last_sent_reservation_at: number | null; day_count: number; minute_count: number; stale_reserved: number; last_recent_429: number | null } & Record<typeof OUTBOX_STATES[number], number | null>;
type InboxRow = { sample_count: number; minute_count: number | null; last_accepted_at: number | null; expired_pending: number | null; interrupted_processing: number | null } & Record<typeof INBOX_STATES[number], number | null>;
type ModerationRow = { sample_count: number; last_at: number | null } & Record<typeof MOD_STATES[number], number | null>;
type ProviderSubRow = { event_type: string; status: string; updated_at: number; enabled_at: number | null; binding_matches: number | null; has_id: number | null };
type FlowUncertaintyRow = { uncertain_count: number; stale_reserved_count: number; last_confirmed_chat_send_at: number | null };
type FlowUncertainty = { uncertain24h: number; staleReservations24h: number; lastConfirmedChatSendAtMs: number | null; saturated: boolean };
const count = (v: unknown): number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : 0;
const time = (v: unknown, now: number): number | null => typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= now ? v : null;
const revision = (v: unknown): number | null => typeof v === "number" && Number.isSafeInteger(v) && v >= 1 ? v : null;
const bool = (v: unknown): boolean | null => v === 1 ? true : v === 0 ? false : null;
const oauthState = (v: unknown): OAuthState => v === null ? "never_connected" : v === "connected" ? "connected_recorded" : v === "reauthorization_required" ? "needs_consent" : v === "revocation_pending" ? "revocation_pending" : v === "revoked" ? "revoked_recorded" : "unknown";
function utcTimestamp(raw: unknown): number | null {
  if (typeof raw !== "string" || raw.length > 40 || !/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})?$/u.test(raw)) return null;
  // SQLite CURRENT_TIMESTAMP is timezone-less UTC, not the editor's timezone.
  const normalized = raw.replace(" ", "T");
  const ms = Date.parse(/(?:Z|[+-]\d{2}:\d{2})$/u.test(normalized) ? normalized : normalized + "Z");
  return Number.isSafeInteger(ms) && ms >= 0 ? ms : null;
}
function scopeList(raw: unknown): string[] | null {
  if (typeof raw !== "string" || raw.length > 32768) return null;
  try { const parsed: unknown = JSON.parse(raw); return Array.isArray(parsed) && parsed.length <= 256 && parsed.every(s => typeof s === "string" && s.length <= 101) ? parsed : null; }
  catch { return null; }
}
function subState(status: unknown, hasId: boolean | null, binding: boolean | null, updatedAt: number | null, now: number): SubState {
  if (status === null) return "not_registered";
  if (status === "revoked") return "provider_revoked";
  if (status === "deleting") return "deleting";
  if (status === "enabled") return binding === false ? "binding_mismatch" : hasId && binding === true ? "enabled_recorded" : "uncertain";
  if (status === "registering" || status === "webhook_callback_verification_pending") return updatedAt !== null && now - updatedAt <= 120_000 ? "pending" : "uncertain";
  if (status === "uncertain") return "uncertain";
  return "unknown";
}
async function first<T>(env: Env, sql: string, ...args: unknown[]): Promise<T | null> {
  try { return await env.DB.prepare(sql).bind(...args).first<T>(); }
  catch { return null; } // unavailable is never silently rendered as a zero count
}
async function all<T>(env: Env, sql: string, ...args: unknown[]): Promise<T[] | null> {
  try { const result = await env.DB.prepare(sql).bind(...args).all<T>(); return result.results; }
  catch { return null; }
}
const CONNECTION_SQL = `SELECT t.status AS broadcaster_status,b.status AS bot_status,
  t.scopes_json AS broadcaster_scopes,b.scopes_json AS bot_scopes,
  t.last_validated_at AS broadcaster_validated_at,t.access_token_expires_at AS broadcaster_expires_at,
  b.last_validated_at AS bot_validated_at,b.access_token_expires_at AS bot_expires_at,
  CASE WHEN t.site_id IS NULL OR b.site_id IS NULL THEN NULL ELSE t.broadcaster_id=b.channel_id AND b.bot_user_id<>b.channel_id END AS account_binding_matches,
  CASE WHEN s.site_id IS NULL OR b.site_id IS NULL OR t.site_id IS NULL THEN NULL ELSE s.broadcaster_id=t.broadcaster_id AND s.broadcaster_id=b.channel_id AND s.bot_id=b.bot_user_id END AS subscription_binding_matches,
  s.status AS subscription_status,s.updated_at AS subscription_updated_at,(s.subscription_id IS NOT NULL AND length(s.subscription_id)>0) AS subscription_has_id,
  c.draft_revision,c.active_revision,c.paused,
  CASE WHEN c.active_json IS NULL THEN 0 ELSE EXISTS(SELECT 1 FROM json_each(c.active_json,'$.timers') timer WHERE json_extract(timer.value,'$.enabled')=1 AND json_type(timer.value,'$.activity')='object') END AS timer_tracking,
  CASE WHEN c.active_json IS NULL THEN 0 ELSE EXISTS(SELECT 1 FROM json_each(c.active_json,'$.commands') cmd WHERE json_extract(cmd.value,'$.enabled')=1) END AS command_tracking,
  CASE WHEN c.active_json IS NULL THEN 0 ELSE EXISTS(SELECT 1 FROM json_each(c.active_json,'$.moderation.rules') rule WHERE json_extract(rule.value,'$.enabled')=1) END AS moderation_tracking,
  CASE WHEN c.active_json IS NULL THEN 0 ELSE EXISTS(SELECT 1 FROM json_each(c.active_json,'$.flows') flow WHERE json_extract(flow.value,'$.enabled')=1 AND json_extract(flow.value,'$.trigger.kind') IN ('channel.raid','channel.follow','channel.subscribe','channel.subscription.message','channel.cheer','channel.subscription.gift','channel.hype_train.begin','channel.hype_train.end','stream.online','stream.offline','channel.channel_points_custom_reward_redemption.add','channel.bits.use','channel.custom_power_up_redemption.add','channel.ad_break.begin','channel.shoutout.create','channel.shoutout.receive','channel.hype_train.progress','channel.goal.begin','channel.goal.progress','channel.goal.end')) END AS provider_tracking,
  CASE WHEN c.active_json IS NULL THEN 0 ELSE json_extract(c.active_json,'$.moderation.mode')='enforce' END AS moderation_enforce,
  rate.until_at AS rate_limit_until
 FROM (SELECT ? AS site_id) key
 LEFT JOIN site_twitch_connections t USING(site_id) LEFT JOIN bot_connections b USING(site_id)
 LEFT JOIN chatbot_subscriptions s USING(site_id) LEFT JOIN chatbot_configs c USING(site_id)
 LEFT JOIN chatbot_rate_limits rate USING(site_id)`;
// Every dynamic identifier below is fixed in source, never accepted from the route.
type ObservationTable = "chatbot_activity" | "chatbot_receipts" | "chatbot_provider_event_receipts";
async function readObservation(env: Env, table: ObservationTable, siteId: string, now: number, cap: number, retentionDays: number): Promise<SourceCount | null> {
  // Latest timestamp is obtained through the existing (site_id,received_at) index,
  // without reading historical message IDs or counting a full retention window.
  const row = await first<CountRow>(env, `SELECT count(*) AS count,(SELECT received_at FROM ${table} WHERE site_id=? AND received_at BETWEEN ? AND ? ORDER BY received_at DESC LIMIT 1) AS last_at
    FROM (SELECT received_at FROM ${table} WHERE site_id=? AND received_at BETWEEN ? AND ? ORDER BY received_at DESC LIMIT ?)`,
    siteId, Math.max(0, now - retentionDays * DAY), now, siteId, Math.max(0, now - DAY), now, cap + 1);
  return row ? {count: Math.min(cap+1,count(row.count)),saturated: count(row.count)>cap,lastAtMs: time(row.last_at,now)} : null;
}
const SEND_HISTORY_BOUND = CHATBOT_HEALTH_LIMITS.sendDay * 7 + 1;
async function readSends(env: Env, siteId: string, now: number): Promise<SendRow | null> {
  const dayStart = Math.max(0, now-DAY), minuteStart = Math.max(0, now-MINUTE);
  const group = OUTBOX_STATES.map(s => `sum(CASE WHEN created_at>=? AND status='${s}' THEN 1 ELSE 0 END) AS ${s}`).join(",");
  return first<SendRow>(env, `SELECT count(*) AS sample_count,max(created_at) AS last_reservation_at,
    max(CASE WHEN status='sent' THEN created_at END) AS last_sent_reservation_at,
    sum(CASE WHEN created_at>=? THEN 1 ELSE 0 END) AS day_count,
    sum(CASE WHEN created_at>=? THEN 1 ELSE 0 END) AS minute_count,
    sum(CASE WHEN created_at>=? AND created_at<? AND status='reserved' THEN 1 ELSE 0 END) AS stale_reserved,
    max(CASE WHEN status='rate_limited' AND created_at>=? THEN created_at END) AS last_recent_429,${group}
   FROM (SELECT created_at,status FROM chatbot_outbox WHERE site_id=? AND created_at BETWEEN ? AND ? ORDER BY created_at DESC LIMIT ?)`,
   dayStart,minuteStart,dayStart,Math.max(0,now-30*MINUTE),minuteStart,...OUTBOX_STATES.map(()=>dayStart),siteId,Math.max(0,now-7*DAY),now,SEND_HISTORY_BOUND);
}
async function readInbox(env: Env, siteId: string, now: number): Promise<InboxRow | null> {
  // Verified admissions only, including suppressed/cancelled events. Never
  // read sealed projection, lease token, or any of the account/message IDs.
  const group=INBOX_STATES.map(s=>`sum(CASE WHEN state='${s}' THEN 1 ELSE 0 END) AS ${s}`).join(",");
  return first<InboxRow>(env, `SELECT count(*) AS sample_count,
    (SELECT accepted_at_ms FROM chatbot_chat_inbox WHERE site_id=? AND accepted_at_ms BETWEEN ? AND ? ORDER BY accepted_at_ms DESC LIMIT 1) AS last_accepted_at,
    sum(CASE WHEN accepted_at_ms>=? THEN 1 ELSE 0 END) AS minute_count,
    sum(CASE WHEN state IN ('queued','leased') AND expires_at_ms<=? THEN 1 ELSE 0 END) AS expired_pending,
    sum(CASE WHEN state='processing' AND lease_until_ms<=? THEN 1 ELSE 0 END) AS interrupted_processing,${group}
    FROM (SELECT state,accepted_at_ms,expires_at_ms,lease_until_ms FROM chatbot_chat_inbox WHERE site_id=? AND accepted_at_ms BETWEEN ? AND ? ORDER BY accepted_at_ms DESC LIMIT ?)`,
    siteId,Math.max(0,now-2*DAY),now,Math.max(0,now-MINUTE),now,now,siteId,Math.max(0,now-DAY),now,CHATBOT_INBOX_DAY_MAX+1);
}
async function readModeration(env: Env, siteId: string, now: number): Promise<ModerationRow | null> {
  // Unexpected stored status text is not emitted (only allowlisted counters).
  const group = MOD_STATES.map(s=>`sum(CASE WHEN status='${s}' THEN 1 ELSE 0 END) AS ${s}`).join(",");
  return first<ModerationRow>(env, `SELECT count(*) AS sample_count,
    (SELECT received_at FROM chatbot_moderation_events WHERE site_id=? AND received_at BETWEEN ? AND ? ORDER BY received_at DESC LIMIT 1) AS last_at,${group}
    FROM (SELECT status,received_at FROM chatbot_moderation_events WHERE site_id=? AND received_at BETWEEN ? AND ? ORDER BY received_at DESC LIMIT ?)`,
    siteId,Math.max(0,now-7*DAY),now,siteId,Math.max(0,now-DAY),now,CHATBOT_HEALTH_LIMITS.moderationDryRunDay+1);
}
async function readFlowUncertainty(env: Env, siteId: string, now: number): Promise<FlowUncertainty | null> {
  // Each sub-query uses the site's state/time index, fixed upper bound even
  // if retention was delayed. The sent completion time is specific to flows.
  const bound=3001, since=Math.max(0,now-DAY), history=Math.max(0,now-7*DAY);
  const row=await first<FlowUncertaintyRow>(env, `SELECT
    (SELECT count(*) FROM (SELECT 1 FROM chatbot_flow_effects WHERE site_id=? AND state='uncertain' AND updated_at BETWEEN ? AND ? ORDER BY updated_at DESC LIMIT ?)) AS uncertain_count,
    (SELECT count(*) FROM (SELECT 1 FROM chatbot_flow_effects WHERE site_id=? AND state='reserved' AND updated_at BETWEEN ? AND ? ORDER BY updated_at DESC LIMIT ?)) AS stale_reserved_count,
    (SELECT max(CASE WHEN capability='twitch.chat.send' THEN updated_at END) FROM (SELECT capability,updated_at FROM chatbot_flow_effects WHERE site_id=? AND state='succeeded' AND updated_at BETWEEN ? AND ? ORDER BY updated_at DESC LIMIT ?)) AS last_confirmed_chat_send_at`,
    siteId,since,now,bound,siteId,since,Math.max(0,now-CHATBOT_FLOW_RUNTIME_LIMITS.staleReservationMs),bound,siteId,history,now,bound);
  return row ? {uncertain24h:count(row.uncertain_count),staleReservations24h:count(row.stale_reserved_count),lastConfirmedChatSendAtMs:time(row.last_confirmed_chat_send_at,now),saturated:count(row.uncertain_count)>=bound||count(row.stale_reserved_count)>=bound} : null;
}
const maxTime = (...values:(number|null|undefined)[]):number|null => values.reduce<number|null>((a,v)=>typeof v==="number"&&(a===null||v>a)?v:a,null);
type ManagedGrantCode = Awaited<ReturnType<typeof readManagedTwitchBotReadiness>>["code"];
type ManagedRegistration = Pick<Awaited<ReturnType<typeof readManagedBotRegistrationStatus>>, "code" | "phase">;
type ManagedRelease = Pick<Awaited<ReturnType<typeof readManagedCommandActivationStatus>>, "activationVersion" | "draftRevision" | "activeRevision" | "canActivate">;
type ManagedReason = ManagedGrantCode | ManagedRegistration["code"] | "site_unavailable" | "registration_disabled" | "commands_disabled" | "registration_not_ready" | "not_activated" | "no_draft" | "unsupported_draft" | "paused" | "active_recorded" | "older_release_active";
type ManagedHealth = Readonly<{
  source:"stored_managed_setup";liveProviderCheck:false;reason:ManagedReason;
  grantCode:ManagedGrantCode|null;registration:ManagedRegistration|null;release:ManagedRelease|null;
}>;
/** A separate stored setup snapshot, not an activation authorization. Use
 * only the existing read-only status services, stopping at the first blocker.
 * No draft text, tokens, proofs, identities, or arbitrary issue payloads. */
export async function readManagedChatbotHealth(env:Env,siteId:string,now=Date.now()):Promise<ManagedHealth>{
  let grantCode:ManagedGrantCode|null=null,registration:ManagedRegistration|null=null;
  const snapshot=(reason:ManagedReason,release:ManagedRelease|null=null):ManagedHealth=>({source:"stored_managed_setup",liveProviderCheck:false,reason,grantCode,registration,release});
  if(!managedTenantRuntimeAllowed(env,siteId)||env.TWITCH_MANAGED_BOT_ENABLED!=="enabled")return snapshot("disabled");
  if(!Number.isSafeInteger(now)||now<0||now>Number.MAX_SAFE_INTEGER-DAY)return snapshot("storage_unavailable");
  const gate=managedRegistrationAvailability(env);
  if(gate!=="ready")return snapshot(gate==="disabled"?"registration_disabled":gate);
  try{
    if(!await env.DB.prepare("SELECT 1 AS active FROM sites WHERE id=? AND status='active'").bind(siteId).first())return snapshot("site_unavailable");
    // The historical grant preview requires the private EventSub secret,
    // whereas the managed registration service uses a distinct root. Do not
    // manufacture that private configuration or falsely block managed setup
    // when it is legitimately absent; leave the grant preview not checked.
    if(env.TWITCH_CHATBOT_EVENTSUB_SECRET||env.TWITCH_EVENTSUB_SECRET){
      grantCode=(await readManagedTwitchBotReadiness(env,siteId,now)).code;
      if(grantCode!=="verification_required")return snapshot(grantCode);
    }
    const r=await readManagedBotRegistrationStatus(env,siteId,now);
    registration={code:r.code,phase:r.phase};
    if(r.code!=="reconcile_required"||r.phase!=="verified")return snapshot(r.code);
    const a=await readManagedCommandActivationStatus(env,siteId,now);
    const release:ManagedRelease={activationVersion:a.activationVersion,draftRevision:a.draftRevision,activeRevision:a.activeRevision,canActivate:a.canActivate};
    if(a.active)return snapshot(a.activeRevision===a.draftRevision&&a.eligibilityCode==="already_active"?"active_recorded":"older_release_active",release);
    switch(a.code){
      case "disabled":return snapshot("commands_disabled");
      case "not_activated":case "no_draft":case "unsupported_draft":case "paused":case "registration_not_ready":case "connection_changed":return snapshot(a.code,release);
      case "configuration_invalid":case "storage_unavailable":return snapshot(a.code);
      default:return snapshot("storage_unavailable");
    }
  }catch{return snapshot("storage_unavailable");}
}
/** Secondary routes expose only managed setup and activity; do not read
 * historical private-bot tables even when a legacy/orphan row exists. */
export async function readManagedChatbotHealthSnapshot(env:Env,siteId:string,now=Date.now()){
 if(!/^[A-Za-z0-9_-]{1,128}$/u.test(siteId)||!Number.isSafeInteger(now)||now<0||now>Number.MAX_SAFE_INTEGER-DAY)throw Error("INVALID_CHATBOT_HEALTH_CONTEXT");
 const started=Date.now();
 const managed=await readManagedChatbotHealth(env,siteId,now);
 const managedTimeline=await readManagedActivityTimeline(env,siteId,now,now+Math.max(0,Date.now()-started));
 return {sampledAtMs:now,source:"stored_site_telemetry" as const,liveProviderCheck:false as const,managed,managedTimeline};
}
export async function readChatbotHealth(env: Env, siteId: string, now = Date.now()) {
  if (!/^[A-Za-z0-9_-]{1,128}$/u.test(siteId) || !Number.isSafeInteger(now) || now < 0 || now > Number.MAX_SAFE_INTEGER-DAY) throw Error("INVALID_CHATBOT_HEALTH_CONTEXT");
  const started=Date.now();
  const canonical = siteId === getCanonicalSiteContext().siteId;
  const optional=canonical?await readOptionalProviderSchemaStates(env):null,powerReady=optional?.power==="ready",adReady=optional?.ad==="ready",soReady=optional?.shoutout==="ready",hypeReady=optional?.hype==="ready",goalReady=optional?.goal==="ready";
  const credentialsConfigured=Boolean(env.TWITCH_CLIENT_ID&&env.TWITCH_CLIENT_SECRET&&new TextEncoder().encode(env.TWITCH_TOKEN_ENCRYPTION_KEY??"").length>=32&&(env.TWITCH_CHATBOT_EVENTSUB_SECRET||env.TWITCH_EVENTSUB_SECRET));
  const [row,activity,receipts,providerReceipts,sends,moderation,providerRows,timerRow,flowUncertainty,inbox,managed]=await Promise.all([
    first<ConnRow>(env,CONNECTION_SQL,siteId),
    readObservation(env,"chatbot_activity",siteId,now,CHATBOT_HEALTH_LIMITS.trackedActivityDay,1),
    readObservation(env,"chatbot_receipts",siteId,now,CHATBOT_HEALTH_LIMITS.commandReceiptDay,7),
    canonical?readObservation(env,"chatbot_provider_event_receipts",siteId,now,CHATBOT_HEALTH_LIMITS.providerReceiptDay,8):Promise.resolve(null),
    readSends(env,siteId,now),readModeration(env,siteId,now),
    canonical?all<ProviderSubRow>(env,`SELECT p.event_type,p.status,p.updated_at,p.enabled_at,
      CASE WHEN t.site_id IS NULL THEN NULL ELSE t.broadcaster_id=p.broadcaster_id AND t.id=p.connection_id END AS binding_matches,
      (p.provider_subscription_id IS NOT NULL AND length(p.provider_subscription_id)>0) AS has_id
      FROM (${"SELECT site_id,event_type,status,updated_at,enabled_at,broadcaster_id,connection_id,provider_subscription_id FROM "+(powerReady?"chatbot_provider_event_subscriptions_v3":"chatbot_provider_event_subscriptions_v2")+(adReady?" UNION ALL SELECT site_id,event_type,status,updated_at,enabled_at,broadcaster_id,connection_id,provider_subscription_id FROM chatbot_provider_ad_subscriptions":"")+(soReady?" UNION ALL SELECT site_id,event_type,status,updated_at,enabled_at,broadcaster_id,connection_id,provider_subscription_id FROM chatbot_provider_shoutout_subscriptions":"")+(hypeReady?" UNION ALL SELECT site_id,event_type,status,updated_at,enabled_at,broadcaster_id,connection_id,provider_subscription_id FROM chatbot_provider_hype_progress_subscriptions":"")+(goalReady?" UNION ALL SELECT site_id,event_type,status,updated_at,enabled_at,broadcaster_id,connection_id,provider_subscription_id FROM chatbot_provider_goal_subscriptions":"")}) p LEFT JOIN site_twitch_connections t USING(site_id) WHERE p.site_id=? ORDER BY p.event_type LIMIT 20`,siteId):Promise.resolve(null),
    first<{last_success_at:number|null}>(env,"SELECT max(last_success_at) AS last_success_at FROM (SELECT last_success_at FROM chatbot_timer_state WHERE site_id=? AND last_success_at<=? LIMIT 31)",siteId,now),
    readFlowUncertainty(env,siteId,now),readInbox(env,siteId,now),readManagedChatbotHealth(env,siteId,now),
  ]);
  const broadcasterState=row?oauthState(row.broadcaster_status):"unknown", botState=row?oauthState(row.bot_status):"unknown";
  const botValidatedAtMs=utcTimestamp(row?.bot_validated_at), botExpiresAtMs=utcTimestamp(row?.bot_expires_at);
  const broadcasterValidatedAtMs=utcTimestamp(row?.broadcaster_validated_at), broadcasterExpiresAtMs=utcTimestamp(row?.broadcaster_expires_at);
  const botScopes=scopeList(row?.bot_scopes), broadcasterScopes=scopeList(row?.broadcaster_scopes);
  const chatScopesMissing=row?.bot_status===null?[...TWITCH_BOT_SCOPES]:botScopes?TWITCH_BOT_SCOPES.filter(s=>!botScopes.includes(s)):null;
  const moderationScopesMissing=row?.bot_status===null?[...TWITCH_BOT_MODERATION_SCOPES]:botScopes?TWITCH_BOT_MODERATION_SCOPES.filter(s=>!botScopes.includes(s)):null;
  const accountBindingMatches=bool(row?.account_binding_matches),subscriptionBindingMatches=bool(row?.subscription_binding_matches);
  const channelGrantHint=broadcasterScopes===null?"unknown":broadcasterScopes.includes("channel:bot")?"channel_bot_scope_recorded":"moderator_role_requires_check";
  const fresh=(validated:number|null,expires:number|null)=>validated!==null&&validated<=now+30_000&&validated>now-VALIDATION_TTL&&expires!==null&&expires>now+60_000;
  const botValidationFresh=fresh(botValidatedAtMs,botExpiresAtMs),broadcasterValidationFresh=fresh(broadcasterValidatedAtMs,broadcasterExpiresAtMs);
  const connectionState:ConnectionState=!row?"unknown":!credentialsConfigured?"unconfigured":
    [botState,broadcasterState].includes("revoked_recorded")?"revoked_recorded":[botState,broadcasterState].includes("revocation_pending")?"revocation_pending":
    [botState,broadcasterState].includes("needs_consent")?"needs_consent":[botState,broadcasterState].includes("never_connected")?"never_connected":
    [botState,broadcasterState].includes("unknown")?"unknown":accountBindingMatches===false?"binding_mismatch":
    (chatScopesMissing?.length??0)>0?"needs_consent":
    accountBindingMatches!==true||!botValidationFresh||!broadcasterValidationFresh||chatScopesMissing===null||(channelGrantHint==="unknown"||channelGrantHint==="moderator_role_requires_check")?"grant_unknown":"connected_recorded";
  const eventSubUpdated=time(row?.subscription_updated_at,now);
  const eventSubState:SubState=row?subState(row.subscription_status,bool(row.subscription_has_id),subscriptionBindingMatches,eventSubUpdated,now):"unknown";
  const activeRevision=revision(row?.active_revision),draftRevision=revision(row?.draft_revision),paused=row?row.paused!==0:null;
  const outboxCounts=sends?Object.fromEntries(OUTBOX_STATES.map(s=>[s,count(sends[s])])) as Record<typeof OUTBOX_STATES[number],number>:null;
  const dayReservations=sends?count(sends.day_count):null,minuteReservations=sends?count(sends.minute_count):null;
  const storedLimit=typeof row?.rate_limit_until==="number"&&Number.isSafeInteger(row.rate_limit_until)&&row.rate_limit_until>now?row.rate_limit_until:null;
  const recent429=time(sends?.last_recent_429,now);
  const rateLimitedUntilMs=maxTime(storedLimit,recent429!==null&&recent429+MINUTE>now?recent429+MINUTE:null);
  const sendBudgetExhausted=dayReservations!==null&&minuteReservations!==null?(dayReservations>=CHATBOT_HEALTH_LIMITS.sendDay||minuteReservations>=CHATBOT_HEALTH_LIMITS.sendMinute):null;
  const lastVerifiedAcceptedAtMs=time(inbox?.last_accepted_at,now),inboxAccepted=inbox?count(inbox.sample_count):null,inboxMinuteAccepted=inbox?count(inbox.minute_count):null;
  const inboxBudgetExhausted=inboxAccepted!==null&&inboxMinuteAccepted!==null?(inboxAccepted>=CHATBOT_INBOX_DAY_MAX||inboxMinuteAccepted>=CHATBOT_INBOX_MINUTE_MAX):null;
  const inboxCounts=inbox?Object.fromEntries(INBOX_STATES.map(s=>[s,count(inbox[s])])) as Record<typeof INBOX_STATES[number],number>:null;
  const readiness:Readiness=eventSubState==="provider_revoked"?"provider_revoked":connectionState!=="connected_recorded"?connectionState:
    eventSubState==="binding_mismatch"?"binding_mismatch":eventSubState==="not_registered"?"eventsub_not_registered":eventSubState==="pending"?"eventsub_pending":
    eventSubState!=="enabled_recorded"?"eventsub_unknown":activeRevision===null?"no_active_config":paused!==false?"paused":rateLimitedUntilMs!==null||sendBudgetExhausted===true||inboxBudgetExhausted===true?"throttled":"ready_recorded";
  const latestObserved=maxTime(activity?.lastAtMs,receipts?.lastAtMs,time(moderation?.last_at,now),providerReceipts?.lastAtMs,lastVerifiedAcceptedAtMs);
  const tracked=row&&[row.timer_tracking,row.command_tracking,row.moderation_tracking,row.provider_tracking].some(v=>v===1);
  const activeLocally=readiness==="ready_recorded"||readiness==="throttled";
  // Historical receipts are scoped to this site, not proof of present-day
  // binding/revision; there is no raw webhook heartbeat table. `quiet` is only
  // a lack of a recent observation from enabled tracking modules.
  const measured=inbox!==null||tracked&&(activity!==null||receipts!==null||moderation!==null||providerReceipts!==null);
  const ingressState=latestObserved!==null&&latestObserved>=now-RECENT?"observed_recent":activeLocally&&measured?"quiet":activeLocally&&row&&!tracked&&inbox===null?"not_measured":"unknown";
  const providerEvents=Object.entries(PROVIDER_SCOPES).map(([type,scope])=>{
    const stored=providerRows?.find(p=>p.event_type===type),updatedAtMs=time(stored?.updated_at,now);
    const state=providerRows===null||powerEventType(type)&&!powerReady||adBreakEventType(type)&&!adReady||shoutoutEventType(type)&&!soReady||hypeProgressType(type)&&!hypeReady||goalEventType(type)&&!goalReady?"unknown":!stored?"not_registered":subState(stored.status,bool(stored.has_id),bool(stored.binding_matches),updatedAtMs,now);
    return {type,state,requiredScope:scope,scopeRecorded:scope===null?true:broadcasterScopes?(broadcasterScopes.includes(scope)||(type==="channel.channel_points_custom_reward_redemption.add"&&broadcasterScopes.includes("channel:manage:redemptions"))||(type==="channel.custom_power_up_redemption.add"&&broadcasterScopes.includes("channel:manage:power_ups"))||(shoutoutEventType(type)&&broadcasterScopes.includes("moderator:manage:shoutouts"))):null,updatedAtMs,enabledAtMs:time(stored?.enabled_at,now)};
  });
  const moderationCounts=moderation?Object.fromEntries(MOD_STATES.map(s=>[s,count(moderation[s])])) as Record<typeof MOD_STATES[number],number>:null;
  const modCount=moderation?count(moderation.sample_count):null;
  const moderationLimit=row?.moderation_enforce===1?CHATBOT_HEALTH_LIMITS.moderationEnforceDay:CHATBOT_HEALTH_LIMITS.moderationDryRunDay;
  // Read the grant-fenced timeline last; the route immediately performs
  // its existing host/session/member authorization recheck.
  const privateTimeline=canonical?await readPrivateActivityTimeline(env,siteId,now):null;
  const managedTimeline=await readManagedActivityTimeline(env,siteId,now,now+Math.max(0,Date.now()-started));
  return {
    sampledAtMs:now,windowMs:DAY,historyDays:7,source:"stored_site_telemetry" as const,liveProviderCheck:false as const,
    configuration:{credentialsConfigured,draftRevision,activeRevision,paused},readiness,managed,managedTimeline,privateTimeline,
    connection:{state:connectionState,broadcasterState,botState,botValidatedAtMs,botExpiresAtMs,broadcasterValidatedAtMs,broadcasterExpiresAtMs,botValidationFresh,broadcasterValidationFresh,chatScopesMissing,moderationScopesMissing,channelGrantHint,bindingMatches:accountBindingMatches},
    eventSub:{state:eventSubState,updatedAtMs:eventSubUpdated,bindingMatches:subscriptionBindingMatches},
    ingress:{state:ingressState,lastObservedAtMs:latestObserved,lastVerifiedAcceptedAtMs,verifiedChatAccepted24h:inboxAccepted,chatActivity24h:activity?.count??null,commandReceipts24h:receipts?.count??null,providerAccepted24h:providerReceipts?.count??null,
      moderationObservations24h:modCount,lastActivityAtMs:activity?.lastAtMs??null,lastCommandReceiptAtMs:receipts?.lastAtMs??null,lastProviderAcceptedAtMs:providerReceipts?.lastAtMs??null,lastModerationObservationAtMs:time(moderation?.last_at,now),
      tracking:{timerActivity:bool(row?.timer_tracking),commands:bool(row?.command_tracking),moderation:bool(row?.moderation_tracking),providerFlows:bool(row?.provider_tracking)},
      saturated:Boolean(inboxAccepted!==null&&inboxAccepted>CHATBOT_INBOX_DAY_MAX||activity?.saturated||receipts?.saturated||providerReceipts?.saturated||modCount!==null&&modCount>CHATBOT_HEALTH_LIMITS.moderationDryRunDay)},
    inbox:{available:inbox!==null,counts24h:inboxCounts,accepted24h:inboxAccepted,minuteAccepted:inboxMinuteAccepted,lastAcceptedAtMs:lastVerifiedAcceptedAtMs,budgetExhausted:inboxBudgetExhausted,projectionTtlMs:90_000,receiptTargetRetentionMs:DAY,expiredPending24h:inbox?count(inbox.expired_pending):null,interruptedProcessing24h:inbox?count(inbox.interrupted_processing):null,saturated:inboxAccepted!==null?inboxAccepted>CHATBOT_INBOX_DAY_MAX:null},
    sends:{counts24h:outboxCounts,minuteReservations,dayReservations,budgetExhausted:sendBudgetExhausted,rateLimitedUntilMs,lastReservationAtMs:time(sends?.last_reservation_at,now),lastConfirmedSendReservationAtMs:time(sends?.last_sent_reservation_at,now),
      lastTimerConfirmedAtMs:time(timerRow?.last_success_at,now),lastFlowConfirmedAtMs:flowUncertainty?.lastConfirmedChatSendAtMs??null,staleReservations24h:sends?count(sends.stale_reserved):null,saturated:sends?count(sends.sample_count)>=SEND_HISTORY_BOUND:null},
    moderation:{counts24h:moderationCounts,observationBudget:moderationLimit,observationBudgetExhausted:modCount===null?null:modCount>=moderationLimit},flowUncertainty,
    providerEvents:{supported:canonical,available:canonical&&providerRows!==null&&providerReceipts!==null,subscriptions:canonical?providerEvents:[]},
    limits:CHATBOT_HEALTH_LIMITS,
    cautions:["NOT_A_HEARTBEAT","RETAINED_SUBSET_NOT_ALL_CHAT","INBOX_ONLY_VERIFIED_ADMITTED_CHAT","INBOX_PROJECTION_EXPIRES_AFTER_90S_CLEANUP_MAY_LAG","QUIET_NOT_A_CONNECTION_FAILURE","STORED_SCOPES_NOT_LIVE_AUTHORIZATION","SEND_STATUS_TIMESTAMP_IS_RESERVATION","COUNTS_MAY_OVERLAP","LOCAL_LIMITS_NOT_PROVIDER_OR_BILLING_QUOTAS","UNCERTAIN_NEVER_AUTO_RETRY"] as const,
  };
}
export type ChatbotHealth=Awaited<ReturnType<typeof readChatbotHealth>>;
