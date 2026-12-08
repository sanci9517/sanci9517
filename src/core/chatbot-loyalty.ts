/**
 * CB-06 — SANCI's virtual community points, NOT Twitch Channel Points and not
 * measured watch time. The ledger contains no chat text or access tokens.
 *
 * All operations are server-side, authenticated services. A caller must bind
 * `siteId` to the authorized workspace, resolve the user ID from verified
 * Twitch events or an authorized administrator, and enforce the active kill
 * switch. This module never executes or retries a provider-side action.
 *
 * The migration's insert guards/AFTER INSERT trigger make ledger + balance
 * one atomic SQLite write. Neither a read followed by a separate balance
 * update nor a mutable transaction record is used. A D1 transport error is
 * deliberately propagated (the caller must treat the result as uncertain).
 */
import type { ChatbotCommandEvent } from "./chatbot-commands";
import {privateExecutionFence,type PrivateChatbotExecutionBinding} from "./chatbot-private-execution-fence";

export const CHATBOT_POINTS_BALANCE_LIMIT = 1_000_000;
export const CHATBOT_POINTS_DAILY_EARN_LIMIT = 1000;
export const CHATBOT_POINTS_SITE_DAILY_EARN_ENTRIES_LIMIT = 2000;
export const CHATBOT_POINTS_KIND = "sanci_virtual" as const;
const DAY_MS = 86400000;
const MAX_NOW = Number.MAX_SAFE_INTEGER - DAY_MS;
const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/u;
const USER_ID = /^\d{1,32}$/u;
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u;

export type ChatbotPointsAccount = { siteId: string; platform: "twitch"; userId: string };
export type ChatbotLoyaltyScope = { siteId: string; platform: "twitch"; channelId: string; botUserId: string; activeRevision: number; automationUserIds?: string[] };
export type ChatbotLoyaltyPolicy = { enabled: boolean; award: number; dailyCap: number; minIntervalSeconds: number };
export const disabledChatbotLoyaltyPolicy: ChatbotLoyaltyPolicy = { enabled: false, award: 1, dailyCap: 50, minIntervalSeconds: 60 };
type EntryKind = "earn" | "spend" | "refund" | "adjust";
export type ChatbotLoyaltyEntry = {
  source_key: string; kind: EntryKind; delta: number; balance_after: number; created_at_ms: number;
  earn_day: number | null; reversal_of: string | null; actor_id: string | null; reason: string | null;
};
export type ChatbotLoyaltyResult =
  | { status: "applied" | "duplicate"; pointsKind: typeof CHATBOT_POINTS_KIND; entry: ChatbotLoyaltyEntry }
  | { status: "blocked"; reason: string };

type Candidate = ChatbotLoyaltyEntry & { account: ChatbotPointsAccount };
/** Internal SQL proof derived from the exact authenticated browser session. */
type AdjustmentAuthority = {sql:string;args:string[]};
const blocked = (reason: string): ChatbotLoyaltyResult => ({ status: "blocked", reason });
const success = (status: "applied" | "duplicate", entry: ChatbotLoyaltyEntry): ChatbotLoyaltyResult => ({ status, pointsKind: CHATBOT_POINTS_KIND, entry });
const isInteger = (value: unknown, min: number, max: number): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
const isId = (v: unknown): v is string => typeof v === "string" && SAFE_ID.test(v);
const isUserId = (v: unknown): v is string => typeof v === "string" && USER_ID.test(v);
const validTime = (v: unknown): v is number => isInteger(v, 0, MAX_NOW);
function validAccount(account: ChatbotPointsAccount): boolean {
  return !!account && isId(account.siteId) && account.platform === "twitch" && isUserId(account.userId);
}
function validScope(scope: ChatbotLoyaltyScope): boolean {
  return !!scope && isId(scope.siteId) && scope.platform === "twitch" && isUserId(scope.channelId) && isUserId(scope.botUserId) && scope.channelId !== scope.botUserId && isInteger(scope.activeRevision,1,Number.MAX_SAFE_INTEGER) &&
    (scope.automationUserIds === undefined || (Array.isArray(scope.automationUserIds) && scope.automationUserIds.length <= 100 && scope.automationUserIds.every(isUserId)));
}
/** An omitted policy is disabled by default; malformed policies are rejected. */
export function normalizeChatbotLoyaltyPolicy(raw: unknown): ChatbotLoyaltyPolicy | null {
  if (raw === undefined) return { ...disabledChatbotLoyaltyPolicy };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (Object.keys(r).some(k => !["enabled", "award", "dailyCap", "minIntervalSeconds"].includes(k))) return null;
  if (typeof r.enabled !== "boolean" || !isInteger(r.award, 1, 100) || !isInteger(r.dailyCap, 1, CHATBOT_POINTS_DAILY_EARN_LIMIT) ||
      r.award > r.dailyCap || !isInteger(r.minIntervalSeconds, 30, 86400)) return null;
  return { enabled: r.enabled, award: r.award, dailyCap: r.dailyCap, minIntervalSeconds: r.minIntervalSeconds };
}

const ENTRY_FIELDS = "source_key,kind,delta,balance_after,created_at_ms,earn_day,reversal_of,actor_id,reason";
function makeCandidate(account: ChatbotPointsAccount, sourceKey: string, kind: EntryKind, delta: number, nowMs: number, extras: Partial<Pick<Candidate,"earn_day"|"reversal_of"|"actor_id"|"reason">> = {}): Candidate {
  return { account, source_key: sourceKey, kind, delta, balance_after: 0, created_at_ms: nowMs, earn_day: null, reversal_of: null, actor_id: null, reason: null, ...extras };
}
/**
 * Candidate predicates and aggregate checks are executed in the SAME INSERT
 * statement that appends the ledger and invokes the balance trigger. The
 * hard upper bound is also enforced by the migration independently of policy.
 */
function prepareInsert(db: D1Database, c: Candidate, policy?: ChatbotLoyaltyPolicy, commandGuard?: { messageId: string; revision: number; commandId: string }, activityGuard?: ChatbotLoyaltyScope,executionBinding?:PrivateChatbotExecutionBinding,authority?:AdjustmentAuthority): D1PreparedStatement {
  const earnCondition = c.kind === "earn" ? `
    AND COALESCE((SELECT SUM(e.delta) FROM chatbot_loyalty_ledger e WHERE e.site_id=c.site_id AND e.platform=c.platform AND e.user_id=c.user_id AND e.kind='earn' AND e.earn_day=c.earn_day),0)+c.delta<=?
    AND NOT EXISTS(SELECT 1 FROM chatbot_loyalty_ledger e WHERE e.site_id=c.site_id AND e.platform=c.platform AND e.user_id=c.user_id AND e.kind='earn' AND e.created_at_ms>?)
    AND (SELECT COUNT(*) FROM chatbot_loyalty_ledger e WHERE e.site_id=c.site_id AND e.platform=c.platform AND e.kind='earn' AND e.earn_day=c.earn_day)<${CHATBOT_POINTS_SITE_DAILY_EARN_ENTRIES_LIMIT}` : "";
  const refundCondition = c.kind === "refund" ? `
    AND EXISTS(SELECT 1 FROM chatbot_loyalty_ledger e WHERE e.site_id=c.site_id AND e.platform=c.platform AND e.user_id=c.user_id AND e.kind='spend' AND e.source_key=c.reversal_of AND e.delta=-c.delta)
    AND NOT EXISTS(SELECT 1 FROM chatbot_loyalty_ledger e WHERE e.site_id=c.site_id AND e.platform=c.platform AND e.user_id=c.user_id AND e.reversal_of=c.reversal_of)` : "";
  const commandCondition = commandGuard ? `
    AND EXISTS(SELECT 1 FROM chatbot_outbox o WHERE o.site_id=c.site_id AND o.user_id=c.user_id AND o.message_id=? AND o.revision=? AND o.command_id=? AND o.created_at=c.created_at_ms AND o.status='reserved')` : "";
  const activityCondition = activityGuard ? `
    AND EXISTS(SELECT 1 FROM chatbot_configs cfg JOIN chatbot_subscriptions sub USING(site_id)
      WHERE cfg.site_id=c.site_id AND cfg.paused=0 AND cfg.active_revision=? AND sub.status='enabled' AND sub.broadcaster_id=? AND sub.bot_id=?
        AND json_type(cfg.active_json,'$.loyalty.enabled')='true' AND json_extract(cfg.active_json,'$.loyalty.award')=c.delta
        AND json_extract(cfg.active_json,'$.loyalty.dailyCap')=? AND json_extract(cfg.active_json,'$.loyalty.minIntervalSeconds')=?)` : "";
  const execution=executionBinding?privateExecutionFence(executionBinding):null;
  const sql = `WITH candidate(site_id,platform,user_id,source_key,kind,delta,created_at_ms,earn_day,reversal_of,actor_id,reason) AS (VALUES(?,?,?,?,?,?,?,?,?,?,?))
    INSERT INTO chatbot_loyalty_ledger(site_id,platform,user_id,${ENTRY_FIELDS})
    SELECT c.site_id,c.platform,c.user_id,c.source_key,c.kind,c.delta,COALESCE(b.balance,0)+c.delta,c.created_at_ms,c.earn_day,c.reversal_of,c.actor_id,c.reason
    FROM candidate c LEFT JOIN chatbot_loyalty_balances b ON b.site_id=c.site_id AND b.platform=c.platform AND b.user_id=c.user_id
    WHERE COALESCE(b.balance,0)+c.delta BETWEEN 0 AND ${CHATBOT_POINTS_BALANCE_LIMIT}
      AND NOT EXISTS(SELECT 1 FROM chatbot_loyalty_ledger e WHERE e.site_id=c.site_id AND e.platform=c.platform AND e.user_id=c.user_id AND e.source_key=c.source_key)
      ${earnCondition}${refundCondition}${commandCondition}${activityCondition}${execution?" AND "+execution.sql:""}${authority?" AND ("+authority.sql+")":""}
    ON CONFLICT DO NOTHING RETURNING ${ENTRY_FIELDS}`;
  return db.prepare(sql).bind(c.account.siteId,c.account.platform,c.account.userId,c.source_key,c.kind,c.delta,c.created_at_ms,c.earn_day,c.reversal_of,c.actor_id,c.reason,
    ...(policy ? [policy.dailyCap, c.created_at_ms - policy.minIntervalSeconds*1000] : []),
    ...(commandGuard ? [commandGuard.messageId,commandGuard.revision,commandGuard.commandId] : []),
    ...(activityGuard && policy ? [activityGuard.activeRevision,activityGuard.channelId,activityGuard.botUserId,policy.dailyCap,policy.minIntervalSeconds] : []),...(execution?.args??[]),...(authority?.args??[]));
}
function findEntry(db: D1Database, a: ChatbotPointsAccount, sourceKey: string, authority?:AdjustmentAuthority): Promise<ChatbotLoyaltyEntry|null> {
  return db.prepare(`SELECT ${ENTRY_FIELDS} FROM chatbot_loyalty_ledger WHERE site_id=? AND platform=? AND user_id=? AND source_key=?${authority?" AND ("+authority.sql+")":""}`).bind(a.siteId,a.platform,a.userId,sourceKey,...(authority?.args??[])).first<ChatbotLoyaltyEntry>();
}
function sameOperation(c: Candidate, entry: ChatbotLoyaltyEntry): boolean {
  // Replayed verified activity remains the already-awarded amount even if
  // the streamer changed the policy in the meantime. Other key reuse with a
  // different amount, actor, or reason is a conflict, not a second mutation.
  return entry.kind === c.kind && (c.kind === "earn" || (entry.delta === c.delta && entry.reversal_of === c.reversal_of && entry.actor_id === c.actor_id && entry.reason === c.reason));
}
async function apply(db: D1Database, c: Candidate, policy?: ChatbotLoyaltyPolicy, activityGuard?: ChatbotLoyaltyScope,executionBinding?:PrivateChatbotExecutionBinding,authority?:AdjustmentAuthority): Promise<ChatbotLoyaltyResult> {
  const inserted = await prepareInsert(db,c,policy,undefined,activityGuard,executionBinding,authority).first<ChatbotLoyaltyEntry>();
  if (inserted) return success("applied",inserted);
  const previous = await findEntry(db,c.account,c.source_key,authority);
  if (previous) return sameOperation(c,previous) ? success("duplicate",previous) : blocked("SOURCE_CONFLICT");
  // Conditions may change concurrently; do not make a misleading precise
  // assertion from a later read. The candidate was not inserted.
  return blocked(c.kind === "earn" ? "ACTIVITY_LIMIT_OR_INACTIVE" : c.delta < 0 ? "INSUFFICIENT_POINTS" : "BALANCE_LIMIT_REACHED");
}

/** A missing row is a real zero. Invalid account input returns null. */
export async function readChatbotPoints(db: D1Database, account: ChatbotPointsAccount): Promise<number|null> {
  if (!validAccount(account)) return null;
  const row = await db.prepare("SELECT balance FROM chatbot_loyalty_balances WHERE site_id=? AND platform=? AND user_id=?").bind(account.siteId,account.platform,account.userId).first<{balance:number}>();
  return row ? row.balance : 0;
}

/**
 * Award only authenticated, local-channel, non-automation chat activity.
 * The caller resolves the verified EventSub event and the active policy; no
 * raw chat, inferred minutes watched, or provider point IDs are stored.
 * Budget is per UTC calendar day plus a minimum interval across day bounds.
 */
export async function awardChatbotActivity(db: D1Database, scope: ChatbotLoyaltyScope, rawPolicy: unknown, event: ChatbotCommandEvent, nowMs: number,executionBinding?:PrivateChatbotExecutionBinding): Promise<ChatbotLoyaltyResult> {
  const policy = normalizeChatbotLoyaltyPolicy(rawPolicy);
  if (!validScope(scope) || !validTime(nowMs) || !policy) return blocked("INVALID_INPUT");
  if(executionBinding&&(executionBinding.siteId!==scope.siteId||executionBinding.broadcasterId!==scope.channelId||executionBinding.botId!==scope.botUserId||executionBinding.revision!==scope.activeRevision||privateExecutionFence(executionBinding).sql==="0"))return blocked("SCOPE_MISMATCH");
  if (!event || event.verified !== true) return blocked("UNVERIFIED_ACTIVITY");
  if (event.siteId !== scope.siteId || event.platform !== scope.platform || event.channelId !== scope.channelId) return blocked("SCOPE_MISMATCH");
  if (!isUserId(event.userId) || !isId(event.messageId)) return blocked("INVALID_INPUT");
  if (event.sourceChannelId != null && (!isUserId(event.sourceChannelId) || event.sourceChannelId !== scope.channelId)) return blocked("SHARED_CHAT_EXTERNAL");
  if (event.userId === scope.botUserId || scope.automationUserIds?.includes(event.userId)) return blocked("BOT_LOOP");
  if (!validTime(event.occurredAtMs) || event.occurredAtMs > nowMs+5000 || event.occurredAtMs < nowMs-600000 ||
      typeof event.text !== "string" || event.text.length > 1000 || !event.text.trim() || CONTROL.test(event.text) || [...event.text].length > 500) return blocked("ACTIVITY_INELIGIBLE");
  if (!policy.enabled) return blocked("POLICY_DISABLED");
  return apply(db,makeCandidate({siteId:scope.siteId,platform:scope.platform,userId:event.userId},`activity:${event.messageId}`,"earn",policy.award,nowMs,{earn_day:Math.floor(nowMs/DAY_MS)}),policy,scope,executionBinding);
}

export type ChatbotSpendInput = { sourceId: string; amount: number; nowMs: number };
function validSpend(account: ChatbotPointsAccount, input: ChatbotSpendInput): boolean {
  return validAccount(account) && !!input && isId(input.sourceId) && isInteger(input.amount,1,CHATBOT_POINTS_BALANCE_LIMIT) && validTime(input.nowMs);
}
/** Only server-authenticated, site-scoped callers may reserve points. */
export async function spendChatbotPoints(db: D1Database, account: ChatbotPointsAccount, input: ChatbotSpendInput): Promise<ChatbotLoyaltyResult> {
  if (!validSpend(account,input)) return blocked("INVALID_INPUT");
  return apply(db,makeCandidate(account,`spend:${input.sourceId}`,"spend",-input.amount,input.nowMs));
}

/**
 * Runtime integration helper: place in the same D1 batch as the outbox
 * reservation. The outbox INSERT must itself enforce sufficient balance;
 * the runner must check that BOTH the outbox and this statement inserted.
 * Never send on a missing spend row, and never retry an uncertain send.
 * `sourceId` is the verified incoming message ID; no client-supplied SQL.
 */
export function prepareChatbotCommandSpend(db: D1Database, account: ChatbotPointsAccount, input: ChatbotSpendInput & { revision:number; commandId:string }): D1PreparedStatement | null {
  if (!validSpend(account,input) || !isInteger(input.revision,1,Number.MAX_SAFE_INTEGER) || !isId(input.commandId)) return null;
  return prepareInsert(db,makeCandidate(account,`spend:${input.sourceId}`,"spend",-input.amount,input.nowMs),undefined,{messageId:input.sourceId,revision:input.revision,commandId:input.commandId});
}

/** Only an objectively confirmed failure can be compensated; unknown send results stay reserved. */
export async function refundChatbotPoints(db: D1Database, account: ChatbotPointsAccount, input: { spendSourceId: string; nowMs: number; confirmedFailure: boolean }): Promise<ChatbotLoyaltyResult> {
  if (!validAccount(account) || !input || !isId(input.spendSourceId) || !validTime(input.nowMs)) return blocked("INVALID_INPUT");
  if (input.confirmedFailure !== true) return blocked("FAILURE_NOT_CONFIRMED");
  const original = await findEntry(db,account,`spend:${input.spendSourceId}`);
  if (!original || original.kind !== "spend" || original.delta >= 0) return blocked("SPEND_NOT_FOUND");
  return apply(db,makeCandidate(account,`refund:${input.spendSourceId}`,"refund",-original.delta,input.nowMs,{reversal_of:original.source_key}));
}

/** Manual correction is a new compensating record, not a ledger rewrite. */
export async function adjustChatbotPoints(db: D1Database, account: ChatbotPointsAccount, input: { sourceId: string; delta: number; actorId: string; reason: string; nowMs: number },authority?:AdjustmentAuthority): Promise<ChatbotLoyaltyResult> {
  if (!validAccount(account) || !input || !isId(input.sourceId) || !isId(input.actorId) || !validTime(input.nowMs) ||
      !isInteger(input.delta,-CHATBOT_POINTS_BALANCE_LIMIT,CHATBOT_POINTS_BALANCE_LIMIT) || input.delta === 0 || typeof input.reason !== "string" ||
      input.reason.length > 512 || CONTROL.test(input.reason)) return blocked("INVALID_INPUT");
  const reason = input.reason.normalize("NFC").trim();
  if (!reason || [...reason].length > 256) return blocked("INVALID_INPUT");
  return apply(db,makeCandidate(account,`adjust:${input.sourceId}`,"adjust",input.delta,input.nowMs,{actor_id:input.actorId,reason}),undefined,undefined,undefined,authority);
}

/** Private, account-scoped history/export page. Actor/reason is admin-only. */
export async function readChatbotPointsHistory(db: D1Database, account: ChatbotPointsAccount, options: { limit?:number; before?:{createdAtMs:number;sourceKey:string} } = {}): Promise<ChatbotLoyaltyEntry[]|null> {
  const limit = options?.limit ?? 50, before = options?.before;
  if (!validAccount(account) || !isInteger(limit,1,100) || (before && (!validTime(before.createdAtMs) || typeof before.sourceKey !== "string" || !/^(?:activity|spend|refund|adjust):[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/u.test(before.sourceKey)))) return null;
  const q = db.prepare(`SELECT ${ENTRY_FIELDS} FROM chatbot_loyalty_ledger WHERE site_id=? AND platform=? AND user_id=? ${before ? "AND (created_at_ms<? OR (created_at_ms=? AND source_key<?))" : ""} ORDER BY created_at_ms DESC, source_key DESC LIMIT ?`);
  const result = await q.bind(account.siteId,account.platform,account.userId,...(before?[before.createdAtMs,before.createdAtMs,before.sourceKey]:[]),limit).all<ChatbotLoyaltyEntry>();
  return result.results;
}

/** Private admin leaderboard; exposing provider user IDs publicly requires opt-in. */
export async function readChatbotPointsLeaderboard(db: D1Database, scope: {siteId:string;platform:"twitch"}, limit=50): Promise<{user_id:string;balance:number}[]|null> {
  if (!scope || !isId(scope.siteId) || scope.platform !== "twitch" || !isInteger(limit,1,100)) return null;
  const result = await db.prepare("SELECT user_id,balance FROM chatbot_loyalty_balances WHERE site_id=? AND platform=? AND balance>0 ORDER BY balance DESC,user_id ASC LIMIT ?").bind(scope.siteId,scope.platform,limit).all<{user_id:string;balance:number}>();
  return result.results;
}
