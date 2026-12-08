/** Managed timer dispatch. The durable managed timer claim must precede all
 * provider reads/writes; this scheduler never creates or uses a private bot
 * row. A claimed occurrence is not retried, even when dispatch is uncertain.
 */
import type { Env } from "../types/env.ts";
import { managedTenantRuntimeAllowed } from "./twitch-managed-bot-tenant-policy.ts";
import { decideChatbotTimerRun } from "./chatbot-timers.ts";
import { managedTimerFeatureReady, managedTimerSupported, managedTimerActivityReady, managedTimerLocalPolicy, managedTimerProvisionalPolicy, managedTimerNeedsStream, renderManagedTimerText, resolveManagedTimerRotationItem } from "./twitch-managed-bot-timer-capability.ts";
import { readChatbotStreamContext, isFreshChatbotStreamContext, type ChatbotStreamContext } from "./chatbot-stream-context.ts";
import { readManagedTimerTenantContext, managedTimerTenantContextFinalFence } from "./chatbot-tenant-context.ts";
import { managedRegistrationAvailability } from "./twitch-managed-bot-registration-service.ts";
import { verifyManagedRegistrationCurrentGrant } from "./twitch-managed-bot-registration-recovery.ts";
import { readManagedRegistrationPreflight } from "./twitch-managed-bot-registration-preflight.ts";
import { getTwitchBotAppToken, readTwitchBotChatSubscription } from "./twitch-chatbot-oauth.ts";
import { sendTwitchChatbotMessage } from "./twitch-chatbot-sender.ts";
import {
  readDueManagedTimers, reserveManagedTimerRun, confirmManagedTimerSendCurrent, finalizeManagedTimerSend,
  type ManagedDueTimer,
} from "./twitch-managed-bot-timer-store.ts";

const MAX_BATCH = 3;
const MAX_RUN_MS = 20_000;
const clock = (value: number): boolean => Number.isSafeInteger(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER - 86_400_000;
const enabled = (env: Env): boolean => managedTimerFeatureReady(env) && managedRegistrationAvailability(env) === "ready";
type Outcome = "sent" | "skipped" | "failed";
type SendStatus = "sent" | "dropped" | "rejected" | "rate_limited" | "uncertain" | "cancelled";
export type ManagedTimerRunSummary = Readonly<{ considered: number; sent: number; skipped: number; failed: number; remaining: boolean }>;

async function processTimer(env: Env, siteId: string, row: ManagedDueTimer, actualNow: () => number, deadline: number): Promise<Outcome> {
  const registration = row.activation.registration;
  const fresh = () => enabled(env) && managedTenantRuntimeAllowed(env,siteId) && (!row.timer.activity||managedTimerActivityReady(env)) && actualNow() < deadline && !!env.TWITCH_CLIENT_ID &&
    registration.siteId === siteId && registration.clientId === env.TWITCH_CLIENT_ID &&
    registration.botUserId === env.TWITCH_MANAGED_BOT_USER_ID && registration.callback === env.TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL;
  if (!fresh() || registration.state !== "verified" || !registration.subscriptionId || !managedTimerSupported(row.timer,row.activation.config,managedTimerActivityReady(env))) return "skipped";
  // Use one random sample throughout (including post-authorization recheck).
  const random = Math.random();
  const claim = await reserveManagedTimerRun(env, row, actualNow(), random);
  if (!claim.claimed || !claim.reservation) return "skipped";
  const reservation = claim.reservation;
  let status: SendStatus = "cancelled";
  try {
    const ready = () => fresh() && actualNow() < reservation.leaseUntilMs;
    if (!ready() || !claim.message) return "skipped";
    // The store consumes both misses and legitimate claims, but a successful
    // claim alone isn't permission to send after time/quiet hours/rotation drift.
    const currentTemplate = (stream?:ChatbotStreamContext, provisional=false) => {
      const now=actualNow(),evidence=stream&&isFreshChatbotStreamContext(stream,now)?stream:undefined;
      const decision = decideChatbotTimerRun(provisional?managedTimerProvisionalPolicy(row.timer):managedTimerLocalPolicy(row.timer), {
        now, activeRevision: row.activation.draftRevision, killSwitch: false,
        channelId: registration.channelUserId, liveState: evidence?.liveState??"unknown",gameId:evidence?.gameId??null,titleExact:evidence?.titleExact??null, lastProcessedScheduledAt: row.lastProcessedAt,
        lastSuccessAt: row.lastSuccessAt, remainingMessages: 1, rotationState: row.rotationState, random,
      });
      if (decision.decision !== "run" || decision.occurrence.scheduledAt !== reservation.scheduledAt || decision.occurrence.occurrenceKey !== reservation.occurrenceKey) return null;
      const resolved = resolveManagedTimerRotationItem(row.timer, decision.message, row.activation.config);
      return resolved && resolved.commandId === claim.commandId && resolved.itemId === claim.itemId && resolved.message === claim.message ? resolved.message : null;
    };
    if (!currentTemplate(undefined,true)) return "skipped";
    // Give preflight and the final POST the same monotonic scheduler deadline.
    // The shared OAuth helpers have their own bounded request timeouts; if one
    // finishes too late the checks below prevent any subsequent chat effect.
    const boundedFetch: typeof fetch = (input, init) => {
      const remaining = Math.min(deadline, reservation.leaseUntilMs) - actualNow();
      if (!ready() || remaining <= 0) throw new Error("MANAGED_TIMER_DEADLINE");
      const hardLimit = AbortSignal.timeout(Math.max(1, remaining));
      return fetch(input, { ...init, signal: init?.signal ? AbortSignal.any([init.signal, hardLimit]) : hardLimit });
    };
    const proof = await readManagedRegistrationPreflight(env, siteId, boundedFetch, actualNow());
    if (!proof.ok || !ready() || !await verifyManagedRegistrationCurrentGrant(env.DB, registration, proof.snapshot, proof.grant, actualNow())) return "skipped";
    const appToken = await getTwitchBotAppToken(env);
    if (!ready()) return "skipped";
    const provider = await readTwitchBotChatSubscription({ env, broadcasterId: registration.channelUserId, botUserId: registration.botUserId,
      callback: registration.callback, subscriptionId: registration.subscriptionId });
    if (provider?.status !== "enabled" || !ready() || !currentTemplate(undefined,true)) return "skipped";
    // Exactly one bounded, cache-aware stream observation after reservation
    // and current identity/permission checks. Omission is not offline proof.
    const needsStream=managedTimerNeedsStream(row.timer,claim.message);
    const stream=needsStream?Object.freeze(await readChatbotStreamContext(env,siteId,registration.channelUserId,{now:actualNow,verifyCategory:true,verifyTitle:row.timer.titleEquals!==undefined})):undefined;
    const template=currentTemplate(stream);
    if(!ready()||!template||(needsStream&&(!stream||!isFreshChatbotStreamContext(stream,actualNow()))))return "skipped";
    const context=await readManagedTimerTenantContext(env,siteId,registration.channelUserId,registration.callback,template,actualNow());
    if(!context||!ready())return "skipped";
    const contextFresh=()=>managedTimerTenantContextFinalFence(env,context,siteId,registration.channelUserId,registration.callback,template,actualNow(),reservation.leaseUntilMs).sql!=="0";
    const message=renderManagedTimerText(template,stream,actualNow(),context.variables);
    if(!message||!contextFresh()||!await verifyManagedRegistrationCurrentGrant(env.DB,registration,proof.snapshot,proof.grant,actualNow())||!ready())return "skipped";
    // The local activation+receipt+tenant context+stream contradiction gate is the LAST
    // awaited operation before POST; never send if the sample aged during it.
    if(!await confirmManagedTimerSendCurrent(env,row,reservation,actualNow(),stream,context)||!ready()||!contextFresh()||
      currentTemplate(stream)!==template||renderManagedTimerText(template,stream,actualNow(),context.variables)!==message||
      (needsStream&&(!stream||!isFreshChatbotStreamContext(stream,actualNow()))))return "skipped";
    // One source-channel-only POST (sender sets for_source_only). Never replay
    // uncertainty, never interpret timer text as an action/command/reply.
    status = "uncertain";
    const result = await sendTwitchChatbotMessage({ clientId: registration.clientId, accessToken: appToken,
      broadcasterId: registration.channelUserId, botId: registration.botUserId, botScopes: proof.grant.botScopes,
      broadcasterScopes: proof.grant.channelScopes, message }, boundedFetch);
    status = result.status;
    return status === "sent" ? "sent" : "failed";
  } catch {
    // Do not leak credentials, provider payloads or timer message text.
    return status === "uncertain" ? "failed" : "skipped";
  } finally {
    try { await finalizeManagedTimerSend(env, row, reservation, status, actualNow()); }
    catch { /* irreversible claim remains a dedup fence */ }
  }
}

/** A bounded batch for one explicitly selected site, never a global scan.
 * Disabled or missing migration gates must return before even a DB read.
 */
export async function runDueManagedChatbotTimers(env: Env, siteId: string, now = Date.now()): Promise<ManagedTimerRunSummary> {
  const summary = { considered: 0, sent: 0, skipped: 0, failed: 0, remaining: false };
  if (!enabled(env) || !managedTenantRuntimeAllowed(env,siteId) || !clock(now)) return summary;
  const wallStart = Date.now(), monotonicStart = performance.now();
  const actualNow = () => now + Math.max(0, Date.now() - wallStart, Math.floor(performance.now() - monotonicStart));
  const deadline = now + MAX_RUN_MS;
  try {
    const due = await readDueManagedTimers(env, siteId, actualNow(), MAX_BATCH);
    summary.remaining = due.length >= MAX_BATCH;
    for (const row of due.slice(0, MAX_BATCH)) {
      if (!enabled(env) || !managedTenantRuntimeAllowed(env,siteId) || actualNow() >= deadline) { summary.remaining = true; break; }
      summary.considered++;
      try { summary[await processTimer(env, siteId, row, actualNow, deadline)]++; }
      catch { summary.failed++; }
    }
  } catch { summary.failed++; }
  return summary;
}
