/**
 * CB-04 durable observation runner. Only the authenticated, tenant-bound
 * EventSub ingress calls this module, never browser-supplied "verified" events.
 *
 * The current bot authorization grants chat-only scopes, and existing native
 * moderation write adapters are broadcaster-token-only. This runner NEVER
 * writes to Twitch, substitutes broadcaster credentials, or expands bot OAuth.
 * Even a previously recorded extra scope is not a validated moderation token/
 * moderator role. Explicit enforce-mode policies are therefore still observations.
 */
import type { Env } from "../types/env";
import type { TwitchChatbotInboundEvent } from "./twitch-chatbot-eventsub";
import type { SubscriptionRow } from "./chatbot-runtime";
import { compileDraft } from "./chatbot-workspace";
import {
  evaluateChatbotModeration, normalizeChatbotModerationText,
  type ChatbotModerationEvent, type ChatbotModerationRole, type ChatbotModerationActionKind,
} from "./chatbot-moderation";
import { TWITCH_WARNINGS_MANAGE_SCOPE } from "./twitch-moderation-controls";
import { TWITCH_CHAT_ACTIONS_MANAGE_SCOPE } from "./twitch-chat-actions";
import { TWITCH_MODERATION_MANAGE_BANS_SCOPE } from "./twitch-moderation";
import { hasTwitchBotScopes } from "./twitch-chatbot-oauth";

const HISTORY_MS = 300_000;
const RECEIPT_MS = 7 * 86_400_000;
const BUDGET_DAY = 2_000;
const BUDGET_MINUTE = 250;
const VERIFIED_AGE_MS = 10 * 60_000;
const ID = /^[A-Za-z0-9_-]{1,128}$/u;
const USER_ID = /^[1-9]\d{0,31}$/u;
const HMAC_HEX = /^[0-9a-f]{64}$/u;

type ObservedStatus = "allow" | "dry_run" | "manual_review" | "scope_missing" |
  "grant_unverified" | "adapter_unavailable" | "cancelled";
type RuntimeStatus = ObservedStatus | "inactive" | "invalid_event" | "invalid_policy" |
  "excluded" | "no_rules" | "deduplicated_or_limited" | "unconfigured" | "unavailable";

export type ChatbotModerationObservation = {
  status: RuntimeStatus;
  revision: number | null;
  matchCount: number;
  ruleId: string | null;
  proposedAction: ChatbotModerationActionKind | null;
  /** This release does not support automated provider moderation. */
  executed: false;
};
type Snapshot = {
  active_revision: number;
  active_json: string;
  bot_connection_id: string;
  channel_connection_id: string;
  scopes_json: string;
  expires_at: string;
  validated_at: string | null;
};
type HistoryRow = { message_id: string; user_key: string; body_digest: string | null; received_at: number };
type BucketDigest = { userKey: string; bodyDigest: string | null };

const result = (status: RuntimeStatus, revision: number | null = null): ChatbotModerationObservation =>
  ({ status, revision, matchCount: 0, ruleId: null, proposedAction: null, executed: false });

function numericId(value: unknown): value is string {
  return typeof value === "string" && USER_ID.test(value);
}
function providerId(value: unknown): value is string {
  return typeof value === "string" && ID.test(value);
}
function projectRoles(badges: readonly string[]): ChatbotModerationRole[] {
  return [
    ...(badges.includes("broadcaster") ? ["broadcaster" as const] : []),
    ...(badges.includes("moderator") ? ["moderator" as const] : []),
    ...(badges.includes("vip") ? ["vip" as const] : []),
    ...(badges.includes("subscriber") || badges.includes("founder") ? ["subscriber" as const] : []),
  ];
  // "Regular" is not inferred from Twitch badges; it needs a separate trusted
  // site-defined membership/loyalty fact. Emote counts likewise are not inferred.
}
function eventValid(evt: TwitchChatbotInboundEvent, sub: SubscriptionRow, deliveryId: string, now: number): boolean {
  return !!evt && !!sub && evt.verified === true && evt.platform === "twitch" && sub.status === "enabled" &&
    providerId(evt.siteId) && providerId(deliveryId) && providerId(evt.messageId) &&
    providerId(sub.subscription_id) && numericId(evt.channelId) && numericId(evt.userId) &&
    numericId(sub.bot_id) && evt.channelId === sub.broadcaster_id && evt.channelId !== sub.bot_id &&
    (evt.sourceChannelId === null || numericId(evt.sourceChannelId)) &&
    Number.isSafeInteger(now) && now >= 0 && Number.isSafeInteger(evt.occurredAtMs) &&
    evt.occurredAtMs >= now - VERIFIED_AGE_MS && evt.occurredAtMs <= now + 30_000 &&
    Array.isArray(evt.badges) && evt.badges.length <= 64 &&
    evt.badges.every(b => typeof b === "string" && /^[a-z0-9_-]{1,64}$/u.test(b));
}

function readSnapshot(env: Env, siteId: string, sub: SubscriptionRow): Promise<Snapshot | null> {
  return env.DB.prepare(
    `SELECT c.active_revision,c.active_json,b.id AS bot_connection_id,t.id AS channel_connection_id,
      b.scopes_json,b.access_token_expires_at AS expires_at,b.last_validated_at AS validated_at
      FROM chatbot_configs c
      JOIN chatbot_subscriptions s ON s.site_id=c.site_id
      JOIN bot_connections b ON b.site_id=c.site_id AND b.channel_id=s.broadcaster_id AND b.bot_user_id=s.bot_id
      JOIN site_twitch_connections t ON t.site_id=c.site_id AND t.broadcaster_id=s.broadcaster_id
      WHERE c.site_id=? AND c.paused=0 AND c.active_revision IS NOT NULL AND c.active_json IS NOT NULL
       AND s.subscription_id=? AND s.callback=? AND s.broadcaster_id=? AND s.bot_id=?
       AND s.status='enabled' AND b.status='connected' AND t.status='connected' LIMIT 1`
  ).bind(siteId, sub.subscription_id, sub.callback, sub.broadcaster_id, sub.bot_id).first<Snapshot>();
}

function sameActivation(a: Snapshot, b: Snapshot | null): b is Snapshot {
  return !!b && a.active_revision === b.active_revision && a.active_json === b.active_json &&
    a.bot_connection_id === b.bot_connection_id && a.channel_connection_id === b.channel_connection_id;
}

const requiredScope = {
  warn: TWITCH_WARNINGS_MANAGE_SCOPE,
  delete: TWITCH_CHAT_ACTIONS_MANAGE_SCOPE,
  timeout: TWITCH_MODERATION_MANAGE_BANS_SCOPE,
} as const;

/** Honest capability observation; presence in storage is not a grant to write. */
function enforcementBlock(action: ChatbotModerationActionKind, snapshot: Snapshot, now: number): ObservedStatus {
  if (action === "ban") return "manual_review";
  let scopes: unknown;
  try { scopes = JSON.parse(snapshot.scopes_json); } catch { return "grant_unverified"; }
  if (!Array.isArray(scopes) || scopes.length > 256 || scopes.some(s => typeof s !== "string" || s.length > 101)) {
    return "grant_unverified";
  }
  if (!scopes.includes(requiredScope[action])) return "scope_missing";
  if (!hasTwitchBotScopes(scopes)) return "grant_unverified";
  const validatedAt = Date.parse(snapshot.validated_at ?? ""), expiresAt = Date.parse(snapshot.expires_at);
  if (!Number.isFinite(validatedAt) || validatedAt > now + 30_000 || validatedAt <= now - 60 * 60_000 ||
    !Number.isFinite(expiresAt) || expiresAt <= now + 60_000) return "grant_unverified";
  return "adapter_unavailable";
}

async function makeDigests(env: Env, event: ChatbotModerationEvent, normalizedText: string,
  duplicateEnabled: boolean): Promise<[BucketDigest, BucketDigest] | null> {
  // A raw SHA digest of common short messages would be trivial to reverse. Use
  // keyed, purpose-separated HMAC, scoped to tenant+channel+bot+viewer and a
  // five-minute bucket. Rotate pseudonyms without retaining an identity map.
  const secret = env.TWITCH_TOKEN_ENCRYPTION_KEY;
  if (typeof secret !== "string" || !secret || secret.length > 2048) return null;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = async (value: unknown) => Array.from(
    new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(JSON.stringify(value)))),
    x => x.toString(16).padStart(2, "0")).join("");
  const bucket = Math.floor(event.receivedAt / HISTORY_MS);
  async function forBucket(n: number): Promise<BucketDigest> {
    const context = ["san-ci:chatbot-moderation:v1", event.siteId, event.broadcasterId, event.botUserId, event.userId, n];
    return {
      userKey: await digest([...context, "user"]),
      bodyDigest: duplicateEnabled ? await digest([...context, "body", normalizedText.toLowerCase()]) : null,
    };
  }
  return Promise.all([forBucket(bucket), forBucket(bucket - 1)]);
}

// Used exclusively at the verified EventSub ingress. One durable observation
// per site/message AND provider delivery, independent of the command outbox.
// The receipt, budget reservation and history read are a single D1 batch;
// history ordering does not depend on isolate-local memory.
export async function handleChatbotModeration(
  env: Env, evt: TwitchChatbotInboundEvent, deliveryId: string, sub: SubscriptionRow, now = Date.now(),
): Promise<ChatbotModerationObservation> {
  if (!eventValid(evt, sub, deliveryId, now)) return result("invalid_event");
  // No storage for shared copies or self/bot, even if a future ingress caller
  // projects such a message by mistake.
  if ((evt.sourceChannelId !== null && evt.sourceChannelId !== evt.channelId) ||
    evt.userId === sub.bot_id || evt.userId === evt.channelId) return result("excluded");
  const text = normalizeChatbotModerationText(evt.text);
  if (!text) return result("invalid_event");

  try {
    const snapshot = await readSnapshot(env, evt.siteId, sub);
    if (!snapshot) return result("inactive");
    let raw: unknown;
    try {
      if (snapshot.active_json.length > 65_536) return result("invalid_policy", snapshot.active_revision);
      raw = JSON.parse(snapshot.active_json);
    } catch { return result("invalid_policy", snapshot.active_revision); }
    const compiled = compileDraft(raw, { siteId: evt.siteId, channelId: sub.broadcaster_id, botUserId: sub.bot_id }, snapshot.active_revision);
    if (!compiled.ok) return result("invalid_policy", snapshot.active_revision);
    const policy = compiled.moderation;
    if (!policy.rules.some(r => r.enabled)) return result("no_rules", policy.revision);

    const event: ChatbotModerationEvent = {
      siteId: evt.siteId, broadcasterId: evt.channelId, sourceBroadcasterId: evt.sourceChannelId ?? undefined,
      botUserId: sub.bot_id, userId: evt.userId, messageId: evt.messageId, text: evt.text,
      roles: projectRoles(evt.badges), receivedAt: now,
      // No emoteCount until verified EventSub fragment counts are projected.
    };
    const prelim = evaluateChatbotModeration({ policy, event });
    if (prelim.status === "skip") return result("excluded", policy.revision);
    const duplicateEnabled = policy.rules.some(r => r.enabled && r.kind === "duplicate");
    const historyEnabled = duplicateEnabled || policy.rules.some(r => r.enabled && r.kind === "flood");
    const keys = historyEnabled ? await makeDigests(env, event, text, duplicateEnabled) : null;
    if (historyEnabled && !keys) return result("unconfigured", policy.revision);
    const nonce = crypto.randomUUID();

    const insert = env.DB.prepare(`
      INSERT INTO chatbot_moderation_events
        (site_id,message_id,delivery_id,revision,user_key,body_digest,received_at,rule_id,match_count,proposed_action,status,nonce)
      SELECT ?,?,?,?,?,?,?,NULL,0,NULL,'pending',?
      WHERE EXISTS (SELECT 1 FROM chatbot_configs c
        JOIN chatbot_subscriptions s ON s.site_id=c.site_id
        JOIN bot_connections b ON b.site_id=c.site_id AND b.channel_id=s.broadcaster_id AND b.bot_user_id=s.bot_id
        JOIN site_twitch_connections t ON t.site_id=c.site_id AND t.broadcaster_id=s.broadcaster_id
        WHERE c.site_id=? AND c.paused=0 AND c.active_revision=? AND c.active_json=?
          AND s.subscription_id=? AND s.callback=? AND s.broadcaster_id=? AND s.bot_id=? AND s.status='enabled'
          AND b.id=? AND b.status='connected' AND t.id=? AND t.status='connected')
        AND (SELECT count(*) FROM chatbot_moderation_events WHERE site_id=? AND received_at>=?)<?
        AND (SELECT count(*) FROM chatbot_moderation_events WHERE site_id=? AND received_at>=?)<?
      ON CONFLICT DO NOTHING
    `).bind(evt.siteId, evt.messageId, deliveryId, policy.revision, keys?.[0].userKey ?? null,
      keys?.[0].bodyDigest ?? null, now, nonce, evt.siteId, policy.revision, snapshot.active_json,
      sub.subscription_id, sub.callback, sub.broadcaster_id, sub.bot_id, snapshot.bot_connection_id,
      snapshot.channel_connection_id, evt.siteId, now - 60_000, BUDGET_MINUTE,
      evt.siteId, now - 86_400_000, BUDGET_DAY);

    // Scrub old pseudonyms even when the scheduled maintenance has not run yet.
    // Receipts/outcomes remain only as count, rule ID, action kind and dedup IDs.
    const scrub = env.DB.prepare(`
      UPDATE chatbot_moderation_events SET user_key=NULL,body_digest=NULL
      WHERE rowid IN (SELECT rowid FROM chatbot_moderation_events
        WHERE site_id=? AND received_at<? AND user_key IS NOT NULL LIMIT 500)
    `).bind(evt.siteId, now - HISTORY_MS);
    const statements = [scrub, insert];
    if (keys) statements.push(env.DB.prepare(`
      SELECT h.message_id,h.user_key,h.body_digest,h.received_at
      FROM chatbot_moderation_events h
      JOIN chatbot_moderation_events current ON current.site_id=h.site_id
      WHERE current.site_id=? AND current.message_id=? AND current.nonce=?
        AND h.rowid<current.rowid AND h.revision=current.revision
        AND h.user_key IN (?,?) AND h.received_at>=? AND h.received_at<=?
      ORDER BY h.received_at DESC,h.rowid DESC LIMIT 100
    `).bind(evt.siteId, evt.messageId, nonce, keys[0].userKey, keys[1].userKey, now - HISTORY_MS, now));
    const batch = await env.DB.batch<HistoryRow>(statements);
    if (batch[1].meta.changes !== 1) return result("deduplicated_or_limited", policy.revision);

    // The pure engine needs equality for duplicate rules and timestamps for
    // flooding, not original messages. Reconstruct only equality-equivalent
    // stand-ins; distinct texts use a guaranteed different normalized value.
    // No original historical text, viewer identity or token was read or stored.
    const history: ChatbotModerationEvent[] = [];
    if (keys) {
      const different = text.toLowerCase() === "•" ? "x" : "•";
      for (const row of batch[2].results ?? []) {
        const key = keys.find(k => k.userKey === row.user_key);
        if (!key || !providerId(row.message_id) || !HMAC_HEX.test(row.user_key) ||
          (row.body_digest !== null && !HMAC_HEX.test(row.body_digest)) ||
          !Number.isSafeInteger(row.received_at) || row.received_at < now - HISTORY_MS || row.received_at > now) continue;
        const sameText = key.bodyDigest !== null && row.body_digest === key.bodyDigest;
        history.push({ ...event, messageId: row.message_id, receivedAt: row.received_at, text: sameText ? evt.text : different, roles: [] });
      }
    }
    const decision = evaluateChatbotModeration({
      policy, event, history,
      // Dry-run matches are not confirmed violations. Never escalate on them.
      priorConfirmedViolations: 0, enforcementEnabled: false, grantedActions: [],
    });

    // Recheck identity, connection, active revision and pause immediately
    // before recording a result. Even exact extra scopes never execute here.
    const fresh = await readSnapshot(env, evt.siteId, sub);
    let status: ObservedStatus;
    if (!sameActivation(snapshot, fresh) || decision.status === "skip") status = "cancelled";
    else if (!decision.proposedAction) status = "allow";
    else if (policy.mode === "dry-run") status = "dry_run";
    else status = enforcementBlock(decision.proposedAction.kind, fresh, now);
    const observation: ChatbotModerationObservation = status === "cancelled" ? result(status, policy.revision) : {
      status, revision: policy.revision, matchCount: decision.matches.length, ruleId: decision.selectedRuleId,
      proposedAction: decision.proposedAction?.kind ?? null, executed: false,
    };
    const updated = await env.DB.prepare(`
      UPDATE chatbot_moderation_events
      SET status=?,rule_id=?,match_count=?,proposed_action=?,
        user_key=CASE WHEN ?='cancelled' THEN NULL ELSE user_key END,
        body_digest=CASE WHEN ?='cancelled' THEN NULL ELSE body_digest END
      WHERE site_id=? AND message_id=? AND nonce=? AND status='pending'
        AND (?='cancelled' OR EXISTS (
          SELECT 1 FROM chatbot_configs c
          JOIN chatbot_subscriptions s ON s.site_id=c.site_id
          JOIN bot_connections b ON b.site_id=c.site_id AND b.channel_id=s.broadcaster_id AND b.bot_user_id=s.bot_id
          JOIN site_twitch_connections t ON t.site_id=c.site_id AND t.broadcaster_id=s.broadcaster_id
          WHERE c.site_id=? AND c.active_revision=? AND c.active_json=? AND c.paused=0
           AND s.subscription_id=? AND s.callback=? AND s.broadcaster_id=? AND s.bot_id=? AND s.status='enabled'
           AND b.id=? AND b.status='connected' AND t.id=? AND t.status='connected'))
    `).bind(observation.status, observation.ruleId, observation.matchCount, observation.proposedAction,
      status, status, evt.siteId, evt.messageId, nonce, status, evt.siteId, policy.revision, snapshot.active_json,
      sub.subscription_id, sub.callback, sub.broadcaster_id, sub.bot_id, snapshot.bot_connection_id,
      snapshot.channel_connection_id).run();
    if (updated.meta.changes === 1) return observation;
    // Keep an idempotency receipt if activation changed between the read and
    // the write, but discard all history/evidence about the cancelled event.
    const cancelled = await env.DB.prepare(`
      UPDATE chatbot_moderation_events SET status='cancelled',user_key=NULL,body_digest=NULL
      WHERE site_id=? AND message_id=? AND nonce=? AND status='pending'
    `).bind(evt.siteId, evt.messageId, nonce).run();
    return result(cancelled.meta.changes === 1 ? "cancelled" : "unavailable", policy.revision);
  } catch {
    // No payloads, exception details, OAuth credentials or chat content in logs
    // or returned errors. A failed reservation can only suppress observations.
    return result("unavailable");
  }
}

/** Hook into scheduled retention AND call the per-event scrub while observing.
 * Bounded cleanup, seven-day receipt retention target as with the bot outbox.
 * Historical pseudonyms are queried only within five minutes regardless of lag.
 * Monitor cleanup backlog and run frequently; expired rows remain unavailable
 * to rule evaluation even before their physical scrub or deletion completes.
 */
export async function purgeChatbotModerationData(env: Env, now = Date.now()): Promise<void> {
  await env.DB.batch([
    env.DB.prepare(`UPDATE chatbot_moderation_events SET user_key=NULL,body_digest=NULL
      WHERE rowid IN (SELECT rowid FROM chatbot_moderation_events
        WHERE received_at<? AND user_key IS NOT NULL LIMIT 3000)`).bind(now - HISTORY_MS),
    env.DB.prepare(`DELETE FROM chatbot_moderation_events
      WHERE rowid IN (SELECT rowid FROM chatbot_moderation_events WHERE received_at<? LIMIT 3000)`).bind(now - RECEIPT_MS),
  ]);
}
