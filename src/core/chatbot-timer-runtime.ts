/** CB-03 durable scheduled worker. No timer execution in a browser. */
import type { Env } from "../types/env";
import { compileDraft } from "./chatbot-workspace";
import { decideChatbotTimerRun, latestChatbotTimerOccurrence, nextChatbotTimerOccurrence, resolveChatbotTimerMessage, type ChatbotTimer, type ChatbotTimerRunContext, type ChatbotTimerRotationState, type ChatbotTimerSendIntent } from "./chatbot-timers";
import { broadcasterGrant, type SubscriptionRow } from "./chatbot-runtime";
import { ensureValidTwitchBotConnection, getTwitchBotAppToken } from "./twitch-chatbot-oauth";
import { hasTwitchChatbotGrant, sendTwitchChatbotMessage, type TwitchChatbotSendResult } from "./twitch-chatbot-sender";
import type { TwitchChatbotInboundEvent } from "./twitch-chatbot-eventsub";
import { creatorLiveReader } from "./creator-live";
import { chatbotCategoryFinalFence, chatbotTitleFinalFence, isFreshChatbotStreamContext, readChatbotStreamContext, unknownChatbotStreamContext } from "./chatbot-stream-context";
import { getCanonicalSiteContext } from "./site-context";
import {privateTwitchBotFence} from "./twitch-managed-bot-private-fence";
import {privateInboxExecutionScope,subscriptionMatchesChatEvent} from "./chatbot-private-execution-fence";

const MAX_BATCH = 3;
const MAX_RUN_MS = 20_000;
const LEASE_MS = 60_000;
// Shared timer dispatch initiation spacing, deliberately conservative: the
// prior reservation may dispatch any time before its 20-second deadline.
// This is NOT a guarantee of Twitch's eventual message arrival ordering.
export const CHATBOT_TIMER_MIN_DISPATCH_GAP_MS = 30_000;
const TIMER_RESERVATION_GAP_MS = CHATBOT_TIMER_MIN_DISPATCH_GAP_MS + MAX_RUN_MS;
const MINUTE = 60_000;
const DAY = 86_400_000;
const ACTIVITY_CAP = 2000;
const SITE_MINUTE_SENDS = 10;
const SITE_DAILY_SENDS = 500;
const VALID_USER_ID = /^[1-9]\d{0,31}$/u;
const VALID_MESSAGE_ID = /^[A-Za-z0-9_-]{1,128}$/u;

type State = {
  site_id: string; timer_id: string; revision: number; next_due_at: number; priority: number;
  last_processed_at: number | null; last_success_at: number | null; rotation_json: string | null;
  subscription_id: string; broadcaster_id: string; bot_id: string; bot_connection_id: string; channel_connection_id:string; callback:string; subscription_updated_at:number; active_json: string; config_updated_at: number;
};
type RunStatus = "reserved" | "sent" | "dropped" | "rate_limited" | "rejected" | "uncertain" | "cancelled" | "skipped";
type Summary = { considered: number; sent: number; skipped: number; failed: number; remaining: boolean };
// Injectable internal ports are never constructed from HTTP or admin input.
export type ChatbotTimerRuntimePorts = {
  now: () => number;
  random: () => number;
  liveReader: typeof creatorLiveReader.read;
  validateBot: typeof ensureValidTwitchBotConnection;
  channelGrant: typeof broadcasterGrant;
  appToken: typeof getTwitchBotAppToken;
  send: typeof sendTwitchChatbotMessage;
};
const defaults: ChatbotTimerRuntimePorts = {
  now: Date.now, random: () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32,
  liveReader: (env, siteId, broadcasterId) => creatorLiveReader.read(env, siteId, broadcasterId),
  validateBot: ensureValidTwitchBotConnection, channelGrant: broadcasterGrant, appToken: getTwitchBotAppToken,
  send: sendTwitchChatbotMessage,
};

/** Include these statements AFTER the guarded activation UPDATE in the SAME D1
 * batch, with the very same activation timestamp. No past occurrence is scheduled
 * on activation (including reactivation after pause). Retain prior processing
 * markers, cooldown and lease across revisions; removed timers cannot run.
 */
export function chatbotTimerStateStatements(env: Env, siteId: string, revision: number, timers: readonly ChatbotTimer[], activatedAt: number): D1PreparedStatement[] {
  if (!Number.isSafeInteger(revision) || revision < 1 || timers.length > 30 || new Set(timers.map(t => t.id)).size !== timers.length) throw Error("INVALID_TIMER_ACTIVATION");
  const active = "EXISTS(SELECT 1 FROM chatbot_configs WHERE site_id=? AND draft_revision=? AND active_revision=? AND paused=0 AND updated_at=?)";
  const activation = [siteId, revision, revision, activatedAt];
  const statements = timers.map(timer => env.DB.prepare(`INSERT INTO chatbot_timer_state(site_id,timer_id,revision,next_due_at,priority)
    SELECT ?,?,?,?,? WHERE ${active}
    ON CONFLICT(site_id,timer_id) DO UPDATE SET revision=excluded.revision,next_due_at=excluded.next_due_at,priority=excluded.priority`)
    .bind(siteId, timer.id, revision, timer.enabled ? nextChatbotTimerOccurrence(timer, activatedAt)?.scheduledAt ?? null : null, timer.priority, ...activation));
  statements.push(env.DB.prepare(`DELETE FROM chatbot_timer_state WHERE site_id=? AND ${active} AND timer_id NOT IN (SELECT value FROM json_each(?))`)
    .bind(siteId, ...activation, JSON.stringify(timers.map(t => t.id))));
  return statements;
}

/** Call only with a projected, verified local non-bot chat notification and the
 * corresponding canonical subscription. No message/text/badges are stored.
 * Daily cap intentionally fails closed under overload; stale data cannot make
 * a new connection eligible. Nothing is written if no active timer needs it.
 */
export async function recordChatbotTimerActivity(env: Env, evt: TwitchChatbotInboundEvent, sub: SubscriptionRow, now = Date.now(), expectedRevision?:number): Promise<boolean> {
  if (evt.siteId !== getCanonicalSiteContext().siteId || !subscriptionMatchesChatEvent(evt,sub)||!Number.isSafeInteger(now)||now<0||now>Number.MAX_SAFE_INTEGER-DAY||
    (evt.sourceChannelId !== null && evt.sourceChannelId !== evt.channelId) || !VALID_USER_ID.test(evt.userId) ||
    !VALID_MESSAGE_ID.test(evt.messageId) || !Number.isSafeInteger(evt.occurredAtMs) || evt.occurredAtMs < now - MINUTE || evt.occurredAtMs > now + 5000) return false;
  const accepted=privateInboxExecutionScope(sub),managed=privateTwitchBotFence(env,evt.siteId);
  if(accepted&&(accepted.siteId!==evt.siteId||accepted.revision!==expectedRevision||sub.updated_at>accepted.acceptedAtMs))return false;
  const original=accepted?" AND c.updated_at<=? AND b.id=? AND o.id=?":"";
  const result = await env.DB.prepare(`INSERT INTO chatbot_activity(site_id,message_id,user_id,subscription_id,received_at)
    SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM chatbot_configs c JOIN chatbot_subscriptions s USING(site_id) JOIN bot_connections b USING(site_id)
      JOIN site_twitch_connections o ON o.site_id=c.site_id AND o.broadcaster_id=s.broadcaster_id AND o.status='connected'
      WHERE c.site_id=? AND c.paused=0 AND c.active_revision IS NOT NULL AND (? IS NULL OR c.active_revision=?) AND s.subscription_id=? AND s.status='enabled' AND s.broadcaster_id=? AND s.bot_id=? AND s.callback=? AND s.updated_at=?
      AND b.status='connected' AND b.channel_id=s.broadcaster_id AND b.bot_user_id=s.bot_id
      AND EXISTS(SELECT 1 FROM json_each(c.active_json,'$.timers') t WHERE json_extract(t.value,'$.enabled')=1 AND json_type(t.value,'$.activity')='object')${original})${managed.predicate?" AND "+managed.predicate:""}
    AND (SELECT count(*) FROM chatbot_activity WHERE site_id=? AND received_at>=?)<?
    ON CONFLICT(site_id,message_id) DO NOTHING`)
    .bind(evt.siteId, evt.messageId, evt.userId, sub.subscription_id, now, evt.siteId, expectedRevision??null, expectedRevision??null, sub.subscription_id, evt.channelId, sub.bot_id,sub.callback,sub.updated_at,...(accepted?[accepted.acceptedAtMs,accepted.botConnectionId,accepted.channelConnectionId]:[]),...managed.bindings,
      evt.siteId, now - DAY, ACTIVITY_CAP).run();
  return result.meta.changes === 1;
}

const READY_JOIN = `EXISTS(SELECT 1 FROM chatbot_configs c JOIN chatbot_subscriptions s USING(site_id) JOIN bot_connections b USING(site_id)
    JOIN site_twitch_connections o ON o.site_id=c.site_id AND o.broadcaster_id=s.broadcaster_id AND o.status='connected'
    WHERE c.site_id=? AND c.active_revision=? AND c.updated_at=? AND c.active_json=? AND c.paused=0 AND s.subscription_id=? AND s.status='enabled'
    AND s.broadcaster_id=? AND s.bot_id=? AND s.callback=? AND s.updated_at=? AND b.id=? AND o.id=? AND b.status='connected' AND b.channel_id=s.broadcaster_id AND b.bot_user_id=s.bot_id)`;
function readyFence(env:Env,row:State){
 const managed=privateTwitchBotFence(env,row.site_id);
 return {sql:READY_JOIN+(managed.predicate?" AND "+managed.predicate:""),args:[row.site_id,row.revision,row.config_updated_at,row.active_json,row.subscription_id,row.broadcaster_id,row.bot_id,row.callback,row.subscription_updated_at,row.bot_connection_id,row.channel_connection_id,...managed.bindings]};
}
const messageId = (row: State, scheduledAt: number) => `timer:${row.timer_id}:${scheduledAt}`;
// Command IDs require an alphanumeric first character, so the reserved prefix
// cannot collide with user-created command cooldown identifiers.
const timerCommandId = (row: State) => `!timer:${row.timer_id}`;

async function budget(env: Env, row: State, now: number, excludeId = ""): Promise<{ remainingMessages: number; rateLimitUntil: number | null }> {
  const info = await env.DB.prepare(`SELECT count(*) AS day_count,coalesce(sum(CASE WHEN created_at>=? THEN 1 ELSE 0 END),0) AS minute_count,
    max(CASE WHEN status='rate_limited' THEN created_at+60000 ELSE NULL END) AS recent_rate_limit
    FROM chatbot_outbox WHERE site_id=? AND created_at>=? AND message_id<>?`).bind(now - MINUTE, row.site_id, now - DAY, excludeId)
    .first<{ day_count: number; minute_count: number; recent_rate_limit: number | null }>();
  const throttle = await env.DB.prepare("SELECT until_at FROM chatbot_rate_limits WHERE site_id=?").bind(row.site_id).first<{ until_at: number }>();
  const remainingMessages = Math.max(0, Math.min(SITE_MINUTE_SENDS - (info?.minute_count ?? SITE_MINUTE_SENDS), SITE_DAILY_SENDS - (info?.day_count ?? SITE_DAILY_SENDS)));
  return { remainingMessages, rateLimitUntil: Math.max(info?.recent_rate_limit ?? 0, throttle?.until_at ?? 0) || null };
}
async function activity(env: Env, row: State, timer: ChatbotTimer, now: number): Promise<ChatbotTimerRunContext["activity"]> {
  if (!timer.activity) return undefined;
  const { windowSeconds } = timer.activity;
  const sample = await env.DB.prepare(`SELECT count(*) AS messageCount,count(DISTINCT user_id) AS distinctContributors
    FROM chatbot_activity WHERE site_id=? AND subscription_id=? AND received_at>? AND received_at<=?`)
    .bind(row.site_id, row.subscription_id, Math.max(now - windowSeconds * 1000,row.config_updated_at-1,row.subscription_updated_at-1), now).first<{ messageCount: number; distinctContributors: number }>();
  return sample ? { ...sample, windowSeconds, observedAt: now } : undefined;
}
function stateRotation(row: State): ChatbotTimerRotationState | null {
  if (!row.rotation_json) return null;
  return JSON.parse(row.rotation_json) as ChatbotTimerRotationState;
}

/** Atomically advance the durable timer state and consume one occurrence.
 * The outbox shares the command runner's budget. A crash or uncertain write
 * consumes the occurrence permanently, never reclaiming that same send.
 */
async function claim(env: Env, row: State, timer: ChatbotTimer, scheduledAt: number, occurrenceKey: string, nextDueAt: number | null,
  now: number, leaseToken: string, reason: string | null, intent: ChatbotTimerSendIntent | null): Promise<{ claimed: boolean; reserved: boolean }> {
  if (reason === null && intent === null) reason = "unsupported-message-kind";
  const key = messageId(row, scheduledAt),fence=readyFence(env,row);
  const statements: D1PreparedStatement[] = [env.DB.prepare(`UPDATE chatbot_timer_state SET next_due_at=?,last_processed_at=?,lease_token=?,lease_until=?
    WHERE site_id=? AND timer_id=? AND revision=? AND next_due_at=? AND (last_processed_at IS NULL OR last_processed_at<?)
      AND (lease_until IS NULL OR lease_until<=?) AND ${fence.sql}`)
    .bind(nextDueAt, scheduledAt, leaseToken, now + LEASE_MS, row.site_id, row.timer_id, row.revision, row.next_due_at, scheduledAt, now, ...fence.args)];
  const owned = "EXISTS(SELECT 1 FROM chatbot_timer_state WHERE site_id=? AND timer_id=? AND lease_token=? AND last_processed_at=?)";
  const ownership = [row.site_id, row.timer_id, leaseToken, scheduledAt];
  // The timer occurrence key remains stable across revisions, while command
  // references take their real command ID in the shared cooldown index.
  // Match a precise timer prefix plus a numeric suffix (not another timer
  // whose ID happens to contain this ID followed by a colon).
  const timerPrefix = `timer:${row.timer_id}:`;
  const ownTimerCooldown = `EXISTS(SELECT 1 FROM chatbot_outbox WHERE site_id=? AND created_at>?
    AND (command_id=? OR (substr(message_id,1,length(?))=? AND length(message_id)>length(?)
      AND substr(message_id,length(?)+1) NOT GLOB '*[^0-9]*')))`;
  const ownTimerCooldownArgs = [row.site_id, now - timer.cooldownSeconds * 1000,
    timerCommandId(row), timerPrefix, timerPrefix, timerPrefix, timerPrefix];
  const commandCooldown = "EXISTS(SELECT 1 FROM chatbot_outbox WHERE site_id=? AND command_id=? AND created_at>?)";
  const commandCooldownArgs = [row.site_id, intent?.commandId ?? null, now - (intent?.globalCooldownSeconds ?? 0) * 1000];
  // Same atomic D1 batch as the durable claim: every timer (including command
  // references) uses the reserved "timer:" message namespace. All attempted
  // outcomes consume spacing; an outstanding reservation also blocks another
  // timer within the existing abandoned-reservation retention window.
  // Native viewers' message IDs cannot contain a colon.
  const sharedSpacing = `EXISTS(SELECT 1 FROM chatbot_outbox WHERE site_id=? AND message_id<>?
    AND substr(message_id,1,6)='timer:' AND created_at>=?
    AND (created_at>? OR status='reserved'))`;
  const spacingArgs = [row.site_id, key, now - 2 * LEASE_MS, now - TIMER_RESERVATION_GAP_MS];
  if (reason === null && intent !== null) {
    statements.push(env.DB.prepare(`INSERT INTO chatbot_outbox(site_id,message_id,revision,command_id,user_id,created_at,status)
      SELECT ?,?,?,?,?,?,'reserved' WHERE ${owned}
      AND NOT EXISTS(SELECT 1 FROM chatbot_timer_runs WHERE site_id=? AND timer_id=? AND occurrence_key=?)
      AND (SELECT count(*) FROM chatbot_outbox WHERE site_id=? AND created_at>=?)<?
      AND (SELECT count(*) FROM chatbot_outbox WHERE site_id=? AND created_at>=?)<?
      AND NOT ${ownTimerCooldown}
      AND NOT ${commandCooldown}
      AND NOT ${sharedSpacing}
      AND NOT EXISTS(SELECT 1 FROM chatbot_outbox WHERE site_id=? AND status='rate_limited' AND created_at>=?)
      AND NOT EXISTS(SELECT 1 FROM chatbot_rate_limits WHERE site_id=? AND until_at>?) ON CONFLICT DO NOTHING`)
      .bind(row.site_id, key, row.revision, intent.commandId ?? timerCommandId(row), row.bot_id, now, ...ownership,
        row.site_id, row.timer_id, occurrenceKey, row.site_id, now - MINUTE, SITE_MINUTE_SENDS,
        row.site_id, now - DAY, SITE_DAILY_SENDS, ...ownTimerCooldownArgs, ...commandCooldownArgs, ...spacingArgs,
        row.site_id, now - MINUTE, row.site_id, now));
  }
  // In the same transaction, inspect the exact reserved outbox key (rather
  // than relying on connection-local SQLite changes() between D1 statements).
  const reservedKey = "EXISTS(SELECT 1 FROM chatbot_outbox WHERE site_id=? AND message_id=? AND revision=? AND created_at=? AND status='reserved')";
  const reservation = [row.site_id, key, row.revision, now];
  statements.push(env.DB.prepare(`INSERT INTO chatbot_timer_runs(site_id,timer_id,occurrence_key,revision,scheduled_at,created_at,status,reason)
    SELECT ?,?,?,?,?,?,${reason === null ? `CASE WHEN ${reservedKey} THEN 'reserved' ELSE 'skipped' END,CASE WHEN ${reservedKey} THEN NULL WHEN ${commandCooldown} THEN 'command-global-cooldown' WHEN ${ownTimerCooldown} THEN 'cooldown' WHEN ${sharedSpacing} THEN 'shared-timer-spacing' ELSE 'reservation-gate' END` : "'skipped',?"}
    WHERE ${owned} ON CONFLICT DO NOTHING`)
    .bind(row.site_id, row.timer_id, occurrenceKey, row.revision, scheduledAt, now, ...(reason === null ? [...reservation, ...reservation, ...commandCooldownArgs, ...ownTimerCooldownArgs, ...spacingArgs] : [reason]), ...ownership));
  const result = await env.DB.batch(statements);
  const claimed = result[0].meta.changes === 1;
  const reserved = reason === null && claimed && result[1].meta.changes === 1 && result[2].meta.changes === 1;
  if (claimed && !reserved) {
    // This can also clear a newly allocated lease for a deduplicated occurrence.
    await env.DB.prepare("UPDATE chatbot_timer_state SET lease_token=NULL,lease_until=NULL WHERE site_id=? AND timer_id=? AND lease_token=?")
      .bind(row.site_id, row.timer_id, leaseToken).run();
  }
  return { claimed, reserved };
}

async function advanceOnly(env: Env, row: State, nextDueAt: number | null, now: number): Promise<void> {
  const fence=readyFence(env,row);
  await env.DB.prepare(`UPDATE chatbot_timer_state SET next_due_at=? WHERE site_id=? AND timer_id=? AND revision=? AND next_due_at=?
    AND (lease_until IS NULL OR lease_until<=?) AND ${fence.sql}`).bind(nextDueAt, row.site_id, row.timer_id, row.revision, row.next_due_at, now, ...fence.args).run();
}

async function finish(env: Env, row: State, scheduledAt: number, occurrenceKey: string, leaseToken: string,
  status: RunStatus, reason: string | null, now: number, rotation: ChatbotTimerRotationState, provider?: TwitchChatbotSendResult): Promise<void> {
  const statements = [
    env.DB.prepare("UPDATE chatbot_outbox SET status=? WHERE site_id=? AND message_id=? AND status='reserved'").bind(status, row.site_id, messageId(row, scheduledAt)),
    env.DB.prepare("UPDATE chatbot_timer_runs SET status=?,reason=? WHERE site_id=? AND timer_id=? AND occurrence_key=? AND status='reserved'")
      .bind(status, reason, row.site_id, row.timer_id, occurrenceKey),
    env.DB.prepare(`UPDATE chatbot_timer_state SET lease_token=NULL,lease_until=NULL,
      last_success_at=CASE WHEN ?='sent' AND (last_success_at IS NULL OR last_success_at<?) THEN ? ELSE last_success_at END,
      rotation_json=CASE WHEN ?='sent' AND revision=? THEN ? ELSE rotation_json END
      WHERE site_id=? AND timer_id=? AND lease_token=?`)
      .bind(status, now, now, status, row.revision, JSON.stringify(rotation), row.site_id, row.timer_id, leaseToken)
  ];
  if (provider?.status === "rate_limited") {
    const seconds = Math.max(60, Math.min(86400, provider.retryAfterSeconds ?? 60));
    statements.push(env.DB.prepare(`INSERT INTO chatbot_rate_limits(site_id,until_at) VALUES(?,?) ON CONFLICT(site_id)
      DO UPDATE SET until_at=max(chatbot_rate_limits.until_at,excluded.until_at)`).bind(row.site_id, now + seconds * 1000));
  }
  await env.DB.batch(statements);
}

async function processTimer(env: Env, row: State, ports: ChatbotTimerRuntimePorts, deadline: number): Promise<"sent" | "skipped" | "failed"> {
  const initial=readyFence(env,row);
  if(!await env.DB.prepare(`SELECT 1 WHERE ${initial.sql}`).bind(...initial.args).first())return "skipped";
  let compiled;
  try { compiled = compileDraft(JSON.parse(row.active_json), { siteId: row.site_id, channelId: row.broadcaster_id, botUserId: row.bot_id }, row.revision); }
  catch { compiled = null; }
  const timer = compiled?.ok ? compiled.draft.timers.find(t => t.id === row.timer_id) : null;
  if (!compiled?.ok || !timer || !timer.enabled) { await advanceOnly(env, row, null, ports.now()); return "skipped"; }
  const t = { ...timer, channelId: row.broadcaster_id };
  let now = ports.now();
  const latest = latestChatbotTimerOccurrence(t, now), nextDueAt = nextChatbotTimerOccurrence(t, now)?.scheduledAt ?? null;
  if (!latest || latest.scheduledAt < row.next_due_at || (row.last_processed_at !== null && latest.scheduledAt <= row.last_processed_at)) {
    await advanceOnly(env, row, nextDueAt, now); return "skipped";
  }
  // Deterministic stale/quiet/conditions checks should not send or ask for
  // provider grants. Unknown live state is never considered offline.
  const random = ports.random();
  const needsStream = t.livePolicy !== "always" || t.gameIds.length > 0 || t.titleEquals!==undefined;
  const readStream = () => readChatbotStreamContext(env, row.site_id, row.broadcaster_id,
    { now: ports.now, read: ports.liveReader, verifyCategory: t.gameIds.length > 0, verifyTitle:t.titleEquals!==undefined });
  let stream = unknownChatbotStreamContext();
  const withEvidence = (context: ChatbotTimerRunContext): ChatbotTimerRunContext => {
    const now = ports.now(), current = isFreshChatbotStreamContext(stream, now) ? stream : unknownChatbotStreamContext();
    return { ...context, now, liveState: current.liveState, gameId: current.gameId,titleExact:current.titleExact??null };
  };
  const buildContext = async (now: number, excluded = ""): Promise<ChatbotTimerRunContext> => ({
    now, activeRevision: row.revision, killSwitch: false, channelId: row.broadcaster_id, liveState: "unknown", gameId: null,
    activity: await activity(env, row, t, now), lastProcessedScheduledAt: row.last_processed_at,
    lastSuccessAt: row.last_success_at, ...(await budget(env, row, now, excluded)), rotationState: stateRotation(row), random,
  });
  let ctx = withEvidence(await buildContext(now));
  let decision = decideChatbotTimerRun(t, ctx);
  if ((decision.decision === "skip" && (decision.reason === "live-required" || decision.reason === "offline-required" || decision.reason === "game-unavailable" || decision.reason==="title-unavailable")) && ports.now() < deadline) {
    stream = await readStream();
    ctx = withEvidence(await buildContext(ports.now())); decision = decideChatbotTimerRun(t, ctx);
  }
  now = ctx.now;
  if (!decision.occurrence || decision.occurrence.scheduledAt < row.next_due_at ||
    (row.last_processed_at !== null && row.last_processed_at >= decision.occurrence.scheduledAt)) {
    await advanceOnly(env, row, decision.nextDueAt, now); return "skipped";
  }
  const { scheduledAt, occurrenceKey } = decision.occurrence;
  const resolution = decision.decision === "run" ? resolveChatbotTimerMessage(t, decision.message, compiled.commands) : null;
  const intent = resolution?.ok ? resolution : null;
  const reason = decision.decision === "skip" ? decision.reason : resolution && !resolution.ok ? resolution.reason : null;
  if (ports.now() >= deadline) return "skipped"; // leave next_due_at intact for a subsequent bounded cron
  const leaseToken = crypto.randomUUID();
  const result = await claim(env, row, t, scheduledAt, occurrenceKey, decision.nextDueAt, now, leaseToken, reason, intent);
  if (!result.reserved || decision.decision !== "run" || !intent) return "skipped";
  let status: RunStatus = "cancelled", finishReason: string | null = "authorization-or-config";
  let provider: TwitchChatbotSendResult | undefined;
  try {
    const bot = await ports.validateBot(env, row.site_id);
    if (bot.id !== row.bot_connection_id || bot.siteId !== row.site_id || bot.botUserId !== row.bot_id || bot.channelId !== row.broadcaster_id || bot.status !== "connected" || ports.now() >= deadline) return "skipped";
    const grant = await ports.channelGrant(env, row.site_id, row.broadcaster_id, row.bot_id);
    if (!env.TWITCH_CLIENT_ID || !hasTwitchChatbotGrant({ broadcasterId: row.broadcaster_id, botId: row.bot_id, botScopes: bot.scopes, ...grant }, "write") || ports.now() >= deadline) return "skipped";
    const token = await ports.appToken(env);
    if (ports.now() >= deadline) { finishReason = "deadline"; return "skipped"; }
    // Recheck local-time, chat activity, live sample age and the exact rotation
    // occurrence after potentially slow provider authorization. Exclude our own
    // outbox reservation from the still-bounded shared budget.
    if (needsStream) { stream = await readStream(); }
    const finalContext = withEvidence(await buildContext(ports.now(), messageId(row, scheduledAt)));
    now = finalContext.now;
    const recheck = decideChatbotTimerRun(t, finalContext);
    if (recheck.decision !== "run" || recheck.occurrence.occurrenceKey !== occurrenceKey || recheck.message.id !== decision.message.id) { finishReason = recheck.decision === "skip" ? recheck.reason : "occurrence-changed"; return "skipped"; }
    const categoryFence = t.titleEquals!==undefined ? chatbotTitleFinalFence(stream,row.site_id,row.broadcaster_id,now,t.gameIds.length>0) : t.gameIds.length ? chatbotCategoryFinalFence(stream, row.site_id, row.broadcaster_id, now) : { sql: "1", args: [] };
    const fence=readyFence(env,row);
    const ready = await env.DB.prepare(`SELECT ${categoryFence.sql} AS category_ready FROM chatbot_timer_state st JOIN chatbot_outbox a ON a.site_id=st.site_id AND a.message_id=?
      WHERE st.site_id=? AND st.timer_id=? AND st.revision=? AND st.lease_token=? AND st.lease_until>? AND a.status='reserved'
      AND ${fence.sql} AND NOT EXISTS(SELECT 1 FROM chatbot_rate_limits WHERE site_id=? AND until_at>?)
      AND NOT EXISTS(SELECT 1 FROM chatbot_outbox WHERE site_id=? AND status='rate_limited' AND created_at>=?)`)
      .bind(...categoryFence.args, messageId(row, scheduledAt), row.site_id, row.timer_id, row.revision, leaseToken, now, ...fence.args, row.site_id, now, row.site_id, now - MINUTE).first<{ category_ready: number }>();
    if (!ready || ports.now() >= deadline || ports.now() - scheduledAt > t.maxLatenessSeconds * 1000) { finishReason = "final-gate"; return "skipped"; }
    // The local D1 readiness/budget read may itself take time. Do not send
    // on an observation that expired during the final gate.
    if (ready.category_ready !== 1 || (needsStream && !isFreshChatbotStreamContext(stream, ports.now()))) {
      finishReason = t.titleEquals!==undefined ? "title-unavailable" : t.gameIds.length ? "game-unavailable" : t.livePolicy === "live-only" ? "live-required" : "offline-required";
      return "skipped";
    }
    status = "uncertain"; finishReason = "provider-unconfirmed";
    // Exactly one call. Even a 429 conservatively consumes this occurrence;
    // subsequent scheduled messages respect the durable Retry-After gate.
    provider = await ports.send({ clientId: env.TWITCH_CLIENT_ID, accessToken: token, broadcasterId: row.broadcaster_id, botId: row.bot_id, botScopes: bot.scopes, ...grant, message: intent.message });
    status = provider.status; finishReason = status === "sent" ? null : `provider-${status}`;
    return status === "sent" ? "sent" : "failed";
  } catch { return status === "uncertain" ? "failed" : "skipped"; }
  finally {
    await finish(env, row, scheduledAt, occurrenceKey, leaseToken, status, finishReason, ports.now(), decision.nextRotationState, provider);
  }
}

/** Indexed, small fixed batch. Only the canonical site's webhook integration
 * is enabled today. No tenant-wide scanning, implicit retries or unbounded loops.
 */
export async function runDueChatbotTimers(env: Env, overrides: Partial<ChatbotTimerRuntimePorts> = {}): Promise<Summary> {
  const ports = { ...defaults, ...overrides }, now = ports.now(), deadline = now + MAX_RUN_MS;
  const site = getCanonicalSiteContext().siteId,managed=privateTwitchBotFence(env,site);
  const { results } = await env.DB.prepare(`SELECT st.site_id,st.timer_id,st.revision,st.next_due_at,st.priority,st.last_processed_at,st.last_success_at,st.rotation_json,
    s.subscription_id,s.broadcaster_id,s.bot_id,s.callback,s.updated_at AS subscription_updated_at,b.id AS bot_connection_id,o.id AS channel_connection_id,c.active_json,c.updated_at AS config_updated_at
    FROM chatbot_timer_state st JOIN chatbot_configs c USING(site_id) JOIN chatbot_subscriptions s USING(site_id) JOIN bot_connections b USING(site_id)
    JOIN site_twitch_connections o ON o.site_id=st.site_id AND o.broadcaster_id=s.broadcaster_id AND o.status='connected'
    WHERE st.site_id=? AND st.next_due_at IS NOT NULL AND st.next_due_at<=? AND (st.lease_until IS NULL OR st.lease_until<=?)
    AND st.revision=c.active_revision AND c.paused=0 AND s.status='enabled' AND s.subscription_id IS NOT NULL
    AND b.status='connected' AND b.bot_user_id=s.bot_id AND b.channel_id=s.broadcaster_id
    ${managed.predicate?" AND "+managed.predicate:""}
    ORDER BY st.next_due_at,st.priority DESC,st.timer_id LIMIT ?`).bind(site, now, now,...managed.bindings, MAX_BATCH + 1).all<State>();
  const summary: Summary = { considered: 0, sent: 0, skipped: 0, failed: 0, remaining: results.length > MAX_BATCH };
  for (const row of results.slice(0, MAX_BATCH).sort((a, b) => b.priority - a.priority || a.next_due_at - b.next_due_at)) {
    if (ports.now() >= deadline) { summary.remaining = true; break; }
    summary.considered++;
    try { summary[await processTimer(env, row, ports, deadline)]++; }
    catch { summary.failed++; }
  }
  return summary;
}

/** Retention is bounded and fail-closed. Abandoned writes become uncertain,
 * rather than being released for retry; no message content is retained.
 */
export async function purgeChatbotTimerData(env: Env, now = Date.now()): Promise<void> {
  await env.DB.batch([
    env.DB.prepare("UPDATE chatbot_outbox SET status='uncertain' WHERE rowid IN (SELECT rowid FROM chatbot_outbox WHERE status='reserved' AND substr(message_id,1,6)='timer:' AND created_at<? LIMIT 1000)").bind(now - 2 * LEASE_MS),
    env.DB.prepare("UPDATE chatbot_timer_runs SET status='uncertain',reason='abandoned-reservation' WHERE rowid IN (SELECT rowid FROM chatbot_timer_runs WHERE status='reserved' AND created_at<? LIMIT 1000)").bind(now - 2 * LEASE_MS),
    env.DB.prepare("DELETE FROM chatbot_timer_runs WHERE rowid IN (SELECT rowid FROM chatbot_timer_runs WHERE created_at<? LIMIT 5000)").bind(now - 7 * DAY),
    env.DB.prepare("DELETE FROM chatbot_activity WHERE rowid IN (SELECT rowid FROM chatbot_activity WHERE received_at<? LIMIT 3000)").bind(now - DAY),
    env.DB.prepare("DELETE FROM chatbot_rate_limits WHERE until_at<=?").bind(now)
  ]);
}
