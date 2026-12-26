/**
 * CB05 durable coordination. This layer plans and reserves one effect per call;
 * the only outbound boundary is a trusted, typed, allowlisted host adapter.
 * Never call create from an unsigned or user-claimed provider occurrence.
 */
import {
  CHATBOT_FLOW_CAPABILITIES, CHATBOT_FLOW_LIMITS, CHATBOT_WORKSPACE_FLOW_LIMIT, compileChatbotFlow, planChatbotFlow,
  type ChatbotFlowConfig, type FlowCapability, type FlowIntent, type FlowRunContext,
  type FlowVariable, type FlowCheckpoint,
} from "./chatbot-flows";
import { CHATBOT_KEYWORD_COOLDOWN_MS, normalizeChatbotKeyword } from "./chatbot-keywords";

export const CHATBOT_FLOW_RUNTIME_LIMITS = Object.freeze({
  eventAgeMs: 600_000, leaseMs: 60_000, staleReservationMs: 120_000,
  runsPerSiteDay: 100, actionsPerSiteMinute: 10, actionsPerSiteDay: 300,
  retryReadMs: 60_000, retainedMs: 7 * 86400000, maxDue: 20,
});
type RunStatus = "active" | "complete" | "blocked" | "cancelled" | "expired";
type EffectState = "scheduled" | "reserved" | "succeeded" | "failed" | "uncertain";
type RunRow = {
  site_id: string; run_id: string; flow_id: string; revision: number; channel_id: string; bot_user_id: string;
  occurrence_id: string; trigger_json: string; flow_json: string; variables_json: string;
  occurred_at: number; created_at: number; expires_at: number; next_at: number;
  status: RunStatus; lease_token: string | null; lease_until: number | null;
};
type EffectRow = {
  node_id: string; effect_key: string; kind: "action" | "delay"; capability: FlowCapability | null;
  state: EffectState; due_at: number; created_at: number; updated_at: number; reservation_token: string | null;
};
type ActiveRow = { active_revision: number; active_json: string; channel_id: string; bot_user_id: string };
export type ChatbotFlowRunEvent = {
  siteId: string; channelId: string; flowId: string; verified: boolean;
  trigger: FlowRunContext["trigger"]; occurrenceId: string; occurredAtMs: number;
  variables?: FlowRunContext["variables"];
  expectedRevision?: number;
  keywordInbox?: Readonly<{ deliveryId: string; subscriptionId: string }>;
};
export type FlowRuntimeIdentity = Readonly<{
  siteId: string; runId: string; flowId: string; revision: number; channelId: string;
  botUserId: string; occurrenceId: string; expiresAtMs: number;
}>;
export type FlowActionIntent = Extract<FlowIntent, { kind: "action" }>;
export type FlowDispatchOutcome = "succeeded" | "failed" | "uncertain";
export interface ChatbotFlowExecutor {
  /** Trusted adapter derives current grants, roles and site resource ownership itself. */
  capabilities(identity: FlowRuntimeIdentity): Promise<readonly FlowCapability[]>;
  /** Only approved actions; failed means provider definitely did NOT perform it. Ambiguous writes are uncertain. */
  dispatch(identity: FlowRuntimeIdentity, intent: Readonly<FlowActionIntent>): Promise<FlowDispatchOutcome>;
}
type CreateResult = { status: "created"; runId: string } | { status: "duplicate" | "blocked"; reason: string };
type AdvanceResult = { status: RunStatus | "busy" | "missing"; nextAtMs?: number; reason?: string };
type RunKey = { siteId: string; runId: string };

const CAPABILITIES = new Set<FlowCapability>(Object.values(CHATBOT_FLOW_CAPABILITIES));
const DAY = 86400000;
function id(value: unknown): value is string { return typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value) && !["__proto__", "prototype", "constructor"].includes(value); }
function channel(value: unknown): value is string { return typeof value === "string" && /^[1-9][0-9]{0,31}$/.test(value); }
function time(value: unknown): value is number { return typeof value === "number" && Number.isSafeInteger(value) && value >= 0; }
function json(value: string): unknown { try { return JSON.parse(value); } catch { return undefined; } }
function record(value: unknown): value is Record<string, unknown> { return typeof value === "object" && value !== null && !Array.isArray(value); }

const ACTIVE_QUERY = `SELECT c.active_revision,c.active_json,b.channel_id,b.bot_user_id
 FROM chatbot_configs AS c JOIN bot_connections AS b ON b.site_id=c.site_id
 WHERE c.site_id=? AND c.paused=0 AND c.active_revision IS NOT NULL AND c.active_json IS NOT NULL
 AND b.status='connected' AND b.channel_id=?`;
async function active(db: D1Database, siteId: string, channelId: string): Promise<ActiveRow | null> {
  const row = await db.prepare(ACTIVE_QUERY).bind(siteId, channelId).first<ActiveRow>();
  return row && channel(row.bot_user_id) && row.bot_user_id !== channelId && time(row.active_revision) ? row : null;
}
function publishedFlow(row: ActiveRow, siteId: string, flowId: string): ChatbotFlowConfig | null {
  const raw = json(row.active_json);
  if (!record(raw) || !Array.isArray(raw.flows) || raw.flows.length > CHATBOT_WORKSPACE_FLOW_LIMIT) return null;
  const matches = raw.flows.filter(f => record(f) && f.id === flowId);
  if (matches.length !== 1) return null;
  const compiled = compileChatbotFlow({ ...matches[0], siteId, channelId: row.channel_id, platform: "twitch", revision: row.active_revision });
  return compiled.ok && compiled.config.enabled ? compiled.config : null;
}
function references(config: ChatbotFlowConfig): Set<FlowVariable> {
  const refs = new Set<FlowVariable>();
  for (const node of config.nodes) {
    if (node.kind === "condition") refs.add(node.variable);
    if (node.kind !== "action") continue;
    const a = node.action;
    if ("text" in a && typeof a.text === "string") for (const match of a.text.matchAll(/\{\{([a-z0-9_.]+)\}\}/g)) refs.add(match[1] as FlowVariable);
    if (a.kind === "twitch.shoutout" && "variable" in a.target) refs.add(a.target.variable);
    if (a.kind === "community.join" || a.kind === "loyalty.credit") refs.add("user.id");
  }
  return refs;
}
function context(run: RunRow, now: number, capabilities: FlowCapability[], checkpoints: Record<string, FlowCheckpoint>): FlowRunContext {
  return {
    siteId: run.site_id, platform: "twitch", channelId: run.channel_id, verified: true,
    activeRevision: run.revision, paused: false, mode: "plan", trigger: json(run.trigger_json) as FlowRunContext["trigger"],
    runId: run.run_id, occurrenceId: run.occurrence_id, occurredAtMs: run.occurred_at, nowMs: now,
    expiresAtMs: run.expires_at, capabilities, variables: json(run.variables_json) as FlowRunContext["variables"], checkpoints,
  };
}
const block = (reason: string): CreateResult => ({ status: "blocked", reason });

/** Bind only a fresh verified occurrence to the current published immutable graph. */
export async function createChatbotFlowRun(db: D1Database, event: ChatbotFlowRunEvent, now = Date.now()): Promise<CreateResult> {
  if (!event || event.verified !== true || !id(event.siteId) || !channel(event.channelId) || !id(event.flowId) ||
      !id(event.occurrenceId) || !time(event.occurredAtMs) || !time(now) || event.occurredAtMs > now ||
      now - event.occurredAtMs > CHATBOT_FLOW_RUNTIME_LIMITS.eventAgeMs) return block("INVALID_OR_UNVERIFIED_EVENT");
  if (event.expectedRevision!==undefined&&(!time(event.expectedRevision)||event.expectedRevision<1)) return block("INVALID_EXPECTED_REVISION");
  if(event.trigger?.kind==="chat.welcome")return block("MANAGED_WELCOME_ONLY");
  if(event.trigger?.kind==="chat.keyword.any")return block("MANAGED_KEYWORD_ALIASES_ONLY");
  const keyword = event.trigger?.kind === "chat.keyword";
  if (keyword && (!event.keywordInbox || !id(event.keywordInbox.deliveryId) || !id(event.keywordInbox.subscriptionId) || event.expectedRevision===undefined || normalizeChatbotKeyword(event.trigger.reference)!==event.trigger.reference)) return block("KEYWORD_INBOX_REQUIRED");
  const row = await active(db, event.siteId, event.channelId);
  const config = row && publishedFlow(row, event.siteId, event.flowId);
  if (!row || !config) return block("NO_ACTIVE_FLOW");
  if(event.expectedRevision!==undefined&&event.expectedRevision!==row.active_revision) return block("REVISION_CHANGED");
  const refs = references(config);
  // Raw chat/argument retention is not authorized by this runtime. Such graphs
  // can still be simulated; a later privacy-reviewed strategy can support them.
  if (refs.has("message.text") || refs.has("args.text")) return block("RAW_CHAT_SNAPSHOT_UNSUPPORTED");
  const runId = crypto.randomUUID();
  const expiresAt = event.occurredAtMs + CHATBOT_FLOW_LIMITS.runLifetimeMs;
  if (!time(expiresAt) || expiresAt <= now) return block("EXPIRED");
  const validation = planChatbotFlow(config, {
    siteId: event.siteId, platform: "twitch", channelId: event.channelId, verified: true, activeRevision: row.active_revision,
    paused: false, mode: "plan", trigger: event.trigger, runId, occurrenceId: event.occurrenceId,
    occurredAtMs: event.occurredAtMs, nowMs: now, expiresAtMs: expiresAt, capabilities: [],
    variables: event.variables ?? {},
  });
  if (validation.reason) return block(validation.reason);
  const values: Record<string, string | boolean | number> = Object.create(null);
  for (const ref of refs) {
    if (ref === "channel.id" || ref === "platform") continue;
    const value = event.variables?.[ref];
    if (value !== undefined) values[ref] = value;
  }
  const variablesJson = JSON.stringify(values);
  const flowJson = JSON.stringify(config);
  const triggerJson = JSON.stringify(event.trigger);
  if (variablesJson.length > 16384 || flowJson.length > 65536) return block("SNAPSHOT_TOO_LARGE");
  // Active JSON equality covers a revision/data race, and the per-site budget
  // and occurrence key are checked in the same INSERT as the snapshot.
  const result = await db.prepare(`INSERT INTO chatbot_flow_runs
    (site_id,run_id,flow_id,revision,channel_id,bot_user_id,occurrence_id,trigger_json,flow_json,variables_json,
     occurred_at,created_at,expires_at,next_at,status)
    SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,'active'
    WHERE EXISTS(SELECT 1 FROM chatbot_configs c JOIN bot_connections b USING(site_id)
      WHERE c.site_id=? AND c.active_revision=? AND c.active_json=? AND c.paused=0
        AND b.status='connected' AND b.channel_id=? AND b.bot_user_id=?)
    AND (SELECT count(*) FROM chatbot_flow_runs WHERE site_id=? AND created_at>=?)<?
    ${keyword?`AND EXISTS(SELECT 1 FROM chatbot_chat_inbox x
      JOIN chatbot_subscriptions s USING(site_id) JOIN bot_connections q USING(site_id) JOIN site_twitch_connections t USING(site_id)
      WHERE x.site_id=? AND x.message_id=? AND x.delivery_id=? AND x.subscription_id=? AND x.revision=? AND x.broadcaster_id=? AND x.bot_id=?
        AND x.state='processing' AND x.lease_until_ms>? AND x.expires_at_ms>? AND x.accepted_at_ms<=?
        AND s.status='enabled' AND s.subscription_id=x.subscription_id AND s.broadcaster_id=x.broadcaster_id AND s.bot_id=x.bot_id AND s.callback=x.callback
        AND q.status='connected' AND q.id=x.bot_connection_id AND q.channel_id=x.broadcaster_id AND q.bot_user_id=x.bot_id
        AND t.status='connected' AND t.id=x.channel_connection_id AND t.broadcaster_id=x.broadcaster_id)
      AND NOT EXISTS(SELECT 1 FROM chatbot_flow_runs r WHERE r.site_id=? AND r.flow_id=? AND r.created_at>?)
      AND NOT EXISTS(SELECT 1 FROM chatbot_flow_runs r WHERE r.site_id=? AND r.occurrence_id=? AND json_extract(r.trigger_json,'$.kind')='chat.keyword')`:""}
    ON CONFLICT DO NOTHING`).bind(
    event.siteId, runId, event.flowId, row.active_revision, event.channelId, row.bot_user_id, event.occurrenceId, triggerJson, flowJson, variablesJson,
    event.occurredAtMs, now, expiresAt, now, event.siteId, row.active_revision, row.active_json, event.channelId, row.bot_user_id,
    event.siteId, now - DAY, CHATBOT_FLOW_RUNTIME_LIMITS.runsPerSiteDay,
    ...(keyword?[event.siteId,event.occurrenceId,event.keywordInbox!.deliveryId,event.keywordInbox!.subscriptionId,row.active_revision,event.channelId,row.bot_user_id,now,now,now,event.siteId,event.flowId,now-CHATBOT_KEYWORD_COOLDOWN_MS,event.siteId,event.occurrenceId]:[]),
  ).run();
  if (result.meta.changes === 1) return { status: "created", runId };
  const duplicate = await db.prepare("SELECT 1 FROM chatbot_flow_runs WHERE site_id=? AND flow_id=? AND occurrence_id=?")
    .bind(event.siteId, event.flowId, event.occurrenceId).first();
  return duplicate ? { status: "duplicate", reason: "OCCURRENCE_ALREADY_BOUND" } : block("RUN_NOT_RESERVED");
}
function checkpointRows(rows: EffectRow[]): Record<string, FlowCheckpoint> {
  const result: Record<string, FlowCheckpoint> = Object.create(null);
  for (const row of rows) result[row.node_id] = {
    effectKey: row.effect_key, state: row.state === "scheduled" || row.state === "reserved" ? "pending" : row.state,
    atMs: row.updated_at,
  };
  return result;
}
function nodeEffectKey(run: RunRow, nodeId: string): string {
  return [run.site_id, run.flow_id, run.revision, run.run_id, nodeId, run.occurrence_id].join(":");
}
function grants(value: unknown): FlowCapability[] | null {
  // Reject malformed grants instead of interpreting them as a provider denial.
  if (!Array.isArray(value) || value.length > CAPABILITIES.size || !value.every(c => CAPABILITIES.has(c))) return null;
  return [...new Set(value)];
}
function samePublished(run: RunRow, row: ActiveRow | null): boolean {
  const flow = row && row.active_revision === run.revision && row.bot_user_id === run.bot_user_id ? publishedFlow(row, run.site_id, run.flow_id) : null;
  return !!flow && JSON.stringify(flow) === run.flow_json;
}
function identity(run: RunRow): FlowRuntimeIdentity {
  return Object.freeze({ siteId: run.site_id, runId: run.run_id, flowId: run.flow_id, revision: run.revision,
    channelId: run.channel_id, botUserId: run.bot_user_id, occurrenceId: run.occurrence_id, expiresAtMs: run.expires_at });
}
async function leaseCurrent(db: D1Database, run: RunRow, lease: string, row: ActiveRow, now: number, capability?: FlowCapability): Promise<boolean> {
  return !!await db.prepare(`SELECT 1 FROM chatbot_flow_runs r JOIN chatbot_configs c USING(site_id) JOIN bot_connections b USING(site_id)
    WHERE r.site_id=? AND r.run_id=? AND r.status='active' AND r.lease_token=? AND r.lease_until>?
      AND r.expires_at>? AND c.active_revision=r.revision AND c.active_json=? AND c.paused=0
      AND b.status='connected' AND b.channel_id=r.channel_id AND b.bot_user_id=r.bot_user_id AND b.bot_user_id=?
      AND (? IS NULL OR ? NOT LIKE 'twitch.%' OR NOT EXISTS(SELECT 1 FROM chatbot_rate_limits WHERE site_id=r.site_id AND until_at>?))`)
    .bind(run.site_id, run.run_id, lease, now, now, row.active_json, row.bot_user_id, capability ?? null, capability ?? null, now).first();
}
async function finishRun(db: D1Database, key: RunKey, lease: string, status: RunStatus, nextAt: number, reason?: string): Promise<AdvanceResult> {
  const changed = await db.prepare(`UPDATE chatbot_flow_runs SET status=?,next_at=?,lease_token=NULL,lease_until=NULL
    WHERE site_id=? AND run_id=? AND status='active' AND lease_token=?`)
    .bind(status, nextAt, key.siteId, key.runId, lease).run();
  if (changed.meta.changes !== 1) return { status: "busy", reason: "LEASE_LOST" };
  return { status, ...(status === "active" ? { nextAtMs: nextAt } : {}), ...(reason ? { reason } : {}) };
}
async function reserveEffect(db: D1Database, run: RunRow, lease: string, row: ActiveRow, input: {
  nodeId: string; effectKey: string; kind: "action" | "delay"; capability: FlowCapability | null;
  state: "scheduled" | "reserved" | "failed"; dueAt: number; token: string | null; now: number;
}): Promise<boolean> {
  // The SQL coordinator checks publish/kill/tenant/lease at reservation time.
  // Count both reserved and final external action attempts. Local denied
  // checkpoints have no reservation_token and do not consume send budgets.
  const result = await db.prepare(`INSERT INTO chatbot_flow_effects
    (site_id,run_id,node_id,effect_key,kind,capability,state,due_at,created_at,updated_at,reservation_token)
    SELECT ?,?,?,?,?,?,?,?,?,?,?
    WHERE EXISTS(SELECT 1 FROM chatbot_flow_runs r JOIN chatbot_configs c USING(site_id) JOIN bot_connections b USING(site_id)
      WHERE r.site_id=? AND r.run_id=? AND r.status='active' AND r.lease_token=? AND r.lease_until>? AND r.expires_at>?
        AND c.active_revision=r.revision AND c.active_json=? AND c.paused=0
        AND b.status='connected' AND b.channel_id=r.channel_id AND b.bot_user_id=r.bot_user_id AND b.bot_user_id=?)
    AND (?<>'reserved' OR (
      (? NOT LIKE 'twitch.%' OR NOT EXISTS(SELECT 1 FROM chatbot_rate_limits WHERE site_id=? AND until_at>?))
      AND (SELECT count(*) FROM chatbot_flow_effects WHERE site_id=? AND kind='action' AND reservation_token IS NOT NULL AND created_at>=?)<?
      AND (SELECT count(*) FROM chatbot_flow_effects WHERE site_id=? AND kind='action' AND reservation_token IS NOT NULL AND created_at>=?)<?
    )) ON CONFLICT DO NOTHING`).bind(
    run.site_id, run.run_id, input.nodeId, input.effectKey, input.kind, input.capability, input.state,
    input.dueAt, input.now, input.now, input.token,
    run.site_id, run.run_id, lease, input.now, input.now, row.active_json, row.bot_user_id,
    input.state, input.capability, run.site_id, input.now,
    run.site_id, input.now - 60000, CHATBOT_FLOW_RUNTIME_LIMITS.actionsPerSiteMinute,
    run.site_id, input.now - DAY, CHATBOT_FLOW_RUNTIME_LIMITS.actionsPerSiteDay,
  ).run();
  return result.meta.changes === 1;
}
async function settle(db: D1Database, run: RunRow, nodeId: string, token: string, state: FlowDispatchOutcome, now: number): Promise<boolean> {
  const changed = await db.prepare(`UPDATE chatbot_flow_effects SET state=?,updated_at=?
    WHERE site_id=? AND run_id=? AND node_id=? AND kind='action' AND state='reserved' AND reservation_token=?`)
    .bind(state, now, run.site_id, run.run_id, nodeId, token).run();
  return changed.meta.changes === 1;
}
/**
 * One bounded frontier step. No lease permits reclaiming an action; the unique
 * effect reservation survives worker crashes and timeouts. Safe delay records
 * alone may be completed by any current lease after their durable due time.
 */
export async function advanceChatbotFlowRun(db: D1Database, key: RunKey, executor: ChatbotFlowExecutor, clock: () => number = Date.now): Promise<AdvanceResult> {
  const now = clock();
  if (!id(key?.siteId) || !id(key.runId) || !time(now)) return { status: "missing", reason: "INVALID_KEY" };
  const lease = crypto.randomUUID();
  const claimed = await db.prepare(`UPDATE chatbot_flow_runs SET lease_token=?,lease_until=?
    WHERE site_id=? AND run_id=? AND status='active' AND (next_at<=? OR expires_at<=?) AND (lease_until IS NULL OR lease_until<=?)`)
    .bind(lease, now + CHATBOT_FLOW_RUNTIME_LIMITS.leaseMs, key.siteId, key.runId, now, now, now).run();
  if (claimed.meta.changes !== 1) {
    const found = await db.prepare("SELECT status,next_at FROM chatbot_flow_runs WHERE site_id=? AND run_id=?").bind(key.siteId, key.runId).first<Pick<RunRow, "status" | "next_at">>();
    return found ? { status: found.status === "active" ? "busy" : found.status, ...(found.status === "active" ? { nextAtMs: found.next_at } : {}) } : { status: "missing" };
  }
  const run = await db.prepare("SELECT * FROM chatbot_flow_runs WHERE site_id=? AND run_id=? AND lease_token=?").bind(key.siteId, key.runId, lease).first<RunRow>();
  if (!run) return { status: "busy", reason: "LEASE_LOST" };
  const finish = (status: RunStatus, nextAt = now, reason?: string) => finishRun(db, key, lease, status, nextAt, reason);
  const later = (reason: string, at = clock()) => finish("active", Math.min(run.expires_at, at + CHATBOT_FLOW_RUNTIME_LIMITS.retryReadMs), reason);
  if (now >= run.expires_at) return finish("expired");
  const row = await active(db, run.site_id, run.channel_id);
  if (!row || !samePublished(run, row)) return finish("cancelled", now, "PUBLISH_OR_CONNECTION_CHANGED");
  const compiled = compileChatbotFlow(json(run.flow_json));
  if (!compiled.ok) return finish("blocked", now, "INVALID_SNAPSHOT");
  const all = await db.prepare(`SELECT node_id,effect_key,kind,capability,state,due_at,created_at,updated_at,reservation_token
    FROM chatbot_flow_effects WHERE site_id=? AND run_id=? ORDER BY node_id LIMIT 33`).bind(run.site_id, run.run_id).all<EffectRow>();
  if (all.results.length > CHATBOT_FLOW_LIMITS.nodes) return finish("blocked", now, "EFFECT_LIMIT");
  // Uncertain effects stop the run; an expired reservation may never be resent.
  if (all.results.some(e => e.state === "uncertain")) return finish("blocked", now, "UNCERTAIN_EFFECT");
  const outstanding = all.results.find(e => e.state === "reserved");
  if (outstanding) {
    if (now - outstanding.updated_at < CHATBOT_FLOW_RUNTIME_LIMITS.staleReservationMs)
      return finish("active", Math.min(run.expires_at, outstanding.updated_at + CHATBOT_FLOW_RUNTIME_LIMITS.staleReservationMs), "RESERVED_EFFECT");
    if (outstanding.reservation_token) {
      const changed = await settle(db, run, outstanding.node_id, outstanding.reservation_token, "uncertain", now);
      // The original owner may have just recorded a definitive outcome.
      if (!changed) return finish("active", now, "RESERVATION_CHANGED");
    }
    return finish("blocked", now, "STALE_RESERVATION");
  }
  const who = identity(run);
  let available: FlowCapability[] | null;
  try { available = grants(await executor.capabilities(who)); } catch { available = null; }
  if (!available) return later("CAPABILITIES_UNAVAILABLE");
  const planAt = clock();
  if (!time(planAt) || planAt >= run.expires_at) return finish("expired");
  const flow = compiled.config;
  const plan = planChatbotFlow(flow, context(run, planAt, available, checkpointRows(all.results)));
  if (plan.reason) return finish("blocked", planAt, plan.reason);
  // Record deterministic local denial before progressing down failure edges;
  // subsequent grants cannot retroactively redirect the run to success.
  const denied = plan.trace.find(t => t.state === "blocked" && ["CAPABILITY_UNAVAILABLE", "ACTION_INPUT_UNAVAILABLE"].includes(t.reason ?? ""));
  if (denied) {
    const node = flow.nodes.find(n => n.id === denied.nodeId);
    if (!node || node.kind !== "action") return finish("blocked", planAt, "INVALID_DENIAL");
    const ok = await reserveEffect(db, run, lease, row, { nodeId: node.id, effectKey: nodeEffectKey(run, node.id), kind: "action",
      capability: CHATBOT_FLOW_CAPABILITIES[node.action.kind], state: "failed", dueAt: planAt, now: planAt, token: null });
    return ok ? finish("active", planAt, denied.reason) : later("DENIAL_NOT_RESERVED", planAt);
  }
  // Existing delay may finish safely after its due time, but only if the
  // validated plan accepts its pending checkpoint and active lease/revision.
  const due = all.results.find(e => e.state === "scheduled" && e.kind === "delay" && e.due_at <= planAt);
  if (due) {
    if (!await leaseCurrent(db, run, lease, row, planAt)) return finish("cancelled", planAt, "ACTIVE_GATE_CHANGED");
    const result = await db.prepare(`UPDATE chatbot_flow_effects SET state='succeeded',updated_at=? WHERE site_id=? AND run_id=? AND node_id=?
      AND state='scheduled' AND kind='delay' AND due_at<=?
      AND EXISTS(SELECT 1 FROM chatbot_flow_runs r JOIN chatbot_configs c USING(site_id) JOIN bot_connections b USING(site_id)
        WHERE r.site_id=? AND r.run_id=? AND r.lease_token=? AND r.lease_until>? AND r.expires_at>? AND r.status='active'
          AND c.active_revision=r.revision AND c.active_json=? AND c.paused=0 AND b.status='connected' AND b.channel_id=r.channel_id AND b.bot_user_id=r.bot_user_id AND b.bot_user_id=?)`)
      .bind(planAt, run.site_id, run.run_id, due.node_id, planAt, run.site_id, run.run_id, lease, planAt, planAt, row.active_json, row.bot_user_id).run();
    return result.meta.changes === 1 ? finish("active", planAt, "DELAY_COMPLETED") : later("DELAY_NOT_COMPLETED", planAt);
  }
  const intent = plan.intents[0];
  if (!intent) {
    const scheduled = all.results.filter(e => e.state === "scheduled").map(e => e.due_at);
    if (scheduled.length) return finish("active", Math.min(run.expires_at, ...scheduled), "WAITING_DELAY");
    return finish(plan.status === "complete" ? "complete" : "blocked", planAt, plan.status.toUpperCase());
  }
  if (!intent.executable || intent.dueAtMs > planAt && intent.kind === "action") return finish("blocked", planAt, "INVALID_FRONTIER");
  if (intent.kind === "delay") {
    const ok = await reserveEffect(db, run, lease, row, { ...intent, capability: null, state: "scheduled", dueAt: intent.dueAtMs, now: planAt, token: null });
    // Immediately plan another frontier step if parallel paths are ready;
    // otherwise the scheduler will wake at this durable deadline.
    return ok ? finish("active", plan.intents.length > 1 ? planAt : Math.min(run.expires_at, intent.dueAtMs), "DELAY_SCHEDULED") : later("DELAY_NOT_RESERVED", planAt);
  }
  if (!CAPABILITIES.has(intent.capability) || CHATBOT_FLOW_CAPABILITIES[intent.action.kind] !== intent.capability) return finish("blocked", planAt, "INVALID_CAPABILITY");
  const token = crypto.randomUUID();
  const reserved = await reserveEffect(db, run, lease, row, { ...intent, state: "reserved", dueAt: intent.dueAtMs, now: planAt, token });
  if (!reserved) return later("ACTION_NOT_RESERVED", planAt);
  // Re-resolve the exact grant and current DB state immediately before the
  // permitted callback. No callback is invoked after a gate fails.
  let final: FlowDispatchOutcome = "failed";
  let gate = false;
  try {
    const freshGrants = grants(await executor.capabilities(who));
    const dispatchAt = clock();
    gate = !!freshGrants?.includes(intent.capability) && time(dispatchAt) && await leaseCurrent(db, run, lease, row, dispatchAt, intent.capability);
    if (gate) {
      final = "uncertain"; // exceptions and invalid replies are ambiguous
      const result = await executor.dispatch(who, Object.freeze(intent));
      if (result === "succeeded" || result === "failed" || result === "uncertain") final = result;
    }
  } catch { /* No retry, regardless of thrown failure category. */ }
  const finishedAt = clock();
  if (!await settle(db, run, intent.nodeId, token, final, Math.max(planAt, finishedAt))) return { status: "busy", reason: "EFFECT_SETTLEMENT_LOST" };
  if (final === "uncertain") return finish("blocked", finishedAt, "UNCERTAIN_EFFECT");
  // If the active lease/gate has disappeared, never advance an old revision.
  if (!gate && !await leaseCurrent(db, run, lease, row, finishedAt)) return finish("cancelled", finishedAt, "ACTIVE_GATE_CHANGED");
  return finish("active", Math.min(run.expires_at, finishedAt), final.toUpperCase());
}

/** Bounded internal cron inventory only; never expose this cross-site list to clients. */
export async function listDueChatbotFlowRuns(db: D1Database, now = Date.now(), limit = 10): Promise<RunKey[]> {
  if (!time(now) || !Number.isSafeInteger(limit) || limit < 1 || limit > CHATBOT_FLOW_RUNTIME_LIMITS.maxDue) return [];
  const found = await db.prepare(`SELECT site_id,run_id FROM chatbot_flow_runs
    WHERE status='active' AND (next_at<=? OR expires_at<=?) AND (lease_until IS NULL OR lease_until<=?)
    ORDER BY next_at,site_id,run_id LIMIT ?`).bind(now, now, now, limit).all<{ site_id: string; run_id: string }>();
  return found.results.map(r => ({ siteId: r.site_id, runId: r.run_id }));
}

/** Bounded retention; invoke only under the repository's authorized data policy. */
export async function purgeExpiredChatbotFlowRuns(db: D1Database, now = Date.now()): Promise<number> {
  if (!time(now)) return 0;
  // Retain occurrence dedupe metadata for seven days, far beyond admission age.
  // Each cascade is bounded to a maximum of 32 effects.
  const result = await db.prepare(`DELETE FROM chatbot_flow_runs WHERE rowid IN
    (SELECT rowid FROM chatbot_flow_runs WHERE expires_at<? AND status<>'active' AND (lease_until IS NULL OR lease_until<=?) LIMIT 50)`)
    .bind(now - CHATBOT_FLOW_RUNTIME_LIMITS.retainedMs, now).run();
  return result.meta.changes;
}
