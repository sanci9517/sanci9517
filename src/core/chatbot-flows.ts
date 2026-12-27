import {normalizeChatbotKeyword,normalizeChatbotKeywordAliases} from "./chatbot-keywords";
/**
 * CB-05: bounded, pure chatbot automation compiler and frontier planner.
 *
 * The planner never fetches, sleeps, or mutates provider/site data. An executor
 * must atomically claim each returned effectKey, recheck tenant, revision, kill
 * switch and granted capability, then persist its result. A pending/uncertain
 * checkpoint must be reconciled, not automatically resent.
 */
/** Workspace inventory only; all graph, execution and provider quotas remain independent. */
export const CHATBOT_WORKSPACE_FLOW_LIMIT = 40;
export const CHATBOT_FLOW_LIMITS = Object.freeze({
  nodes: 32, branches: 8, actions: 10, edges: 64, templateLength: 500,
  templateVariables: 16, delaySeconds: 86400, runLifetimeMs: 86400000,
});

export const CHATBOT_FLOW_TRIGGERS = [
  "chat.command", "chat.keyword", "chat.keyword.any", "chat.welcome", "timer", "stream.online", "stream.offline",
  "channel.follow", "channel.subscribe", "channel.subscription.message", "channel.raid",
  "channel.cheer", "channel.subscription.gift", "channel.hype_train.begin", "channel.hype_train.end", "channel.channel_points_custom_reward_redemption.add", "channel.bits.use", "channel.custom_power_up_redemption.add", "channel.ad_break.begin", "channel.shoutout.create", "channel.shoutout.receive", "channel.hype_train.progress", "channel.goal.begin", "channel.goal.progress", "channel.goal.end",
  "community.queue.join", "community.giveaway.close", "admin.manual",
] as const;
export type FlowTriggerKind = typeof CHATBOT_FLOW_TRIGGERS[number];
type Trigger = { kind: FlowTriggerKind; reference?: string };

const requiredReferences = new Set(["chat.command", "chat.keyword", "chat.keyword.any", "timer"]);
const optionalReferences = new Set(["channel.channel_points_custom_reward_redemption.add","channel.custom_power_up_redemption.add", "community.queue.join", "community.giveaway.close"]);

export const CHATBOT_FLOW_VARIABLES = Object.freeze({
  "user.id": "string", "user.display_name": "string", "channel.id": "string",
  "channel.name": "string", "args.text": "string", "stream.game": "string",
  "stream.category_id": "string", "stream.uptime_seconds": "number", "stream.live": "boolean",
  "site.url": "string", "points.balance": "number", "command.count": "number",
  "schedule.next": "string", "event.viewer_count": "number", "event.source_channel_id": "string",
  "event.source_user_id": "string", "event.reward_id": "string", "event.amount": "number", "event.level": "number", "event.is_free":"boolean", "event.power_up_type":"string", "event.ad_duration_seconds":"number", "event.ad_is_automatic":"boolean", "event.shoutout_channel_id":"string", "event.hype_progress":"number", "event.hype_goal":"number", "event.hype_is_shared":"boolean", "event.goal_type":"string", "event.goal_current":"number", "event.goal_target":"number", "event.goal_achieved":"boolean",
  "message.text": "string", "clock.minute": "number", "role.owner": "boolean",
  "role.moderator": "boolean", "role.vip": "boolean", "role.subscriber": "boolean",
  "role.regular": "boolean", "cooldown.ready": "boolean", "platform": "string",
} as const);
export type FlowVariable = keyof typeof CHATBOT_FLOW_VARIABLES;
type Scalar = string | boolean | number;
type TargetVariable = "event.source_channel_id" | "event.source_user_id" | "user.id";
type Target = { literal: string } | { variable: TargetVariable };

export type FlowAction =
  | { kind: "chat.reply"; text: string }
  | { kind: "chat.announcement"; text: string; color: "primary" | "blue" | "green" | "orange" | "purple" }
  | { kind: "twitch.shoutout"; target: Target }
  | { kind: "counter.increment"; counterId: string; delta: number }
  | { kind: "loyalty.credit"; delta: number }
  | { kind: "overlay.emit"; overlayId: string; event: "raid" | "follow" | "sub" | "resub" | "cheer" | "online" | "offline" | "reward" | "milestone" | "custom"; text?: string }
  | { kind: "admin.notify"; text: string }
  | { kind: "community.join"; queueId: string };

export const CHATBOT_FLOW_CAPABILITIES = Object.freeze({
  "chat.reply": "twitch.chat.send",
  "chat.announcement": "twitch.chat.announce",
  "twitch.shoutout": "twitch.shoutout",
  "counter.increment": "counter.write",
  "loyalty.credit": "loyalty.credit",
  "overlay.emit": "overlay.emit",
  "admin.notify": "admin.notify",
  "community.join": "community.join",
} as const);
export type FlowCapability = typeof CHATBOT_FLOW_CAPABILITIES[keyof typeof CHATBOT_FLOW_CAPABILITIES];
/** OAuth scope hints only; a trusted executor also resolves broadcaster, actor and site authorization. */
export const CHATBOT_FLOW_TWITCH_SCOPES = Object.freeze({
  "twitch.chat.send": "user:write:chat",
  "twitch.chat.announce": "moderator:manage:announcements",
  "twitch.shoutout": "moderator:manage:shoutouts",
} as const);

type ConditionOperator = "eq" | "neq" | "lt" | "lte" | "gt" | "gte" | "contains";
export type FlowNode =
  | { id: string; kind: "condition"; variable: FlowVariable; operator: ConditionOperator; value: Scalar }
  | { id: string; kind: "chance"; percent: number }
  | { id: string; kind: "action"; action: FlowAction }
  | { id: string; kind: "delay"; seconds: number }
  | { id: string; kind: "stop" };
export type FlowEdge = { from: string; to: string; when: "true" | "false" | "success" | "failure" | "next" };
export type ChatbotFlowConfig = {
  schemaVersion: 1;
  siteId: string;
  platform: "twitch";
  channelId: string;
  id: string;
  revision: number;
  enabled: boolean;
  trigger: Trigger;
  entry: string;
  nodes: FlowNode[];
  edges: FlowEdge[];
};
export type FlowValidationError = { code: string; path: string };
export type FlowCompilation =
  | { ok: true; config: ChatbotFlowConfig; topologicalOrder: string[]; requiredCapabilities: FlowCapability[] }
  | { ok: false; errors: FlowValidationError[] };

type Obj = Record<string, unknown>;
function object(value: unknown): value is Obj {
  return typeof value === "object" && value !== null && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
}
function has(o: object, key: PropertyKey) { return Object.prototype.hasOwnProperty.call(o, key); }
function exact(value: unknown, required: string[], optional: string[] = []): value is Obj {
  if (!object(value)) return false;
  const keys = Reflect.ownKeys(value);
  return required.every(key => has(value, key)) &&
    keys.every(key => {
      if (typeof key !== "string" || (!required.includes(key) && !optional.includes(key))) return false;
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      return !!descriptor?.enumerable && "value" in descriptor;
    });
}
function array(value: unknown, min: number, max: number): value is unknown[] {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype || value.length < min || value.length > max ||
      Reflect.ownKeys(value).length !== value.length + 1) return false;
  for (let i = 0; i < value.length; i++) {
    const descriptor = Object.getOwnPropertyDescriptor(value, String(i));
    if (!descriptor?.enumerable || !("value" in descriptor)) return false;
  }
  return true;
}
function identifier(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(value) &&
    !["__proto__", "prototype", "constructor"].includes(value);
}
function twitchId(value: unknown): value is string { return typeof value === "string" && /^[1-9][0-9]{0,31}$/.test(value); }
function int(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}
function safeText(value: unknown): value is string {
  return typeof value === "string" && value.length <= CHATBOT_FLOW_LIMITS.templateLength * 2 &&
    [...value].length <= CHATBOT_FLOW_LIMITS.templateLength && !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value);
}
function variable(value: unknown): value is FlowVariable { return typeof value === "string" && has(CHATBOT_FLOW_VARIABLES, value); }
function scalar(name: FlowVariable, value: unknown): value is Scalar {
  switch (CHATBOT_FLOW_VARIABLES[name]) {
    case "number": return int(value, 0, name === "clock.minute" ? 1439 : name === "event.ad_duration_seconds" ? 3600 : Number.MAX_SAFE_INTEGER);
    case "boolean": return typeof value === "boolean";
    case "string":
      if (["user.id", "channel.id", "event.source_channel_id", "event.source_user_id", "stream.category_id", "event.shoutout_channel_id"].includes(name)) return twitchId(value);
      return safeText(value);
  }
}
function validTrigger(value: unknown): value is Trigger {
  if (!exact(value, ["kind"], ["reference"]) || typeof value.kind !== "string" ||
      !(CHATBOT_FLOW_TRIGGERS as readonly string[]).includes(value.kind)) return false;
  if (value.kind === "chat.keyword") return normalizeChatbotKeyword(value.reference) !== null;
  if (value.kind === "chat.keyword.any") return normalizeChatbotKeywordAliases(value.reference) !== null;
  if (requiredReferences.has(value.kind)) return identifier(value.reference);
  if (has(value, "reference")) return optionalReferences.has(value.kind) && identifier(value.reference);
  return true;
}
function template(value: unknown): value is string {
  if (!safeText(value) || !value.trim()) return false;
  let count = 0;
  let valid = true;
  const remainder = value.replace(/\{\{([a-z0-9_.]+)\}\}/g, (_token, name) => {
    if (!variable(name) || ++count > CHATBOT_FLOW_LIMITS.templateVariables) valid = false;
    return "";
  });
  return valid && !/[{}]/.test(remainder);
}
function validTarget(value: unknown): value is Target {
  return (exact(value, ["literal"]) && twitchId(value.literal)) ||
    (exact(value, ["variable"]) && typeof value.variable === "string" && ["event.source_channel_id", "event.source_user_id", "user.id"].includes(value.variable));
}
function validAction(value: unknown): value is FlowAction {
  if (!object(value) || !has(value, "kind") || !("value" in Object.getOwnPropertyDescriptor(value, "kind")!)) return false;
  switch (value.kind) {
    case "chat.reply":
    case "admin.notify": return exact(value, ["kind", "text"]) && template(value.text);
    case "chat.announcement":
      return exact(value, ["kind", "text", "color"]) && template(value.text) &&
        typeof value.color === "string" && ["primary", "blue", "green", "orange", "purple"].includes(value.color);
    case "twitch.shoutout": return exact(value, ["kind", "target"]) && validTarget(value.target);
    case "counter.increment": return exact(value, ["kind", "counterId", "delta"]) && identifier(value.counterId) && int(value.delta, 1, 100);
    case "loyalty.credit": return exact(value, ["kind", "delta"]) && int(value.delta, 1, 1000);
    case "overlay.emit":
      return exact(value, ["kind", "overlayId", "event"], ["text"]) && identifier(value.overlayId) &&
        typeof value.event === "string" && ["raid", "follow", "sub", "resub", "cheer", "online", "offline", "reward", "milestone", "custom"].includes(value.event) &&
        (!has(value, "text") || template(value.text));
    case "community.join": return exact(value, ["kind", "queueId"]) && identifier(value.queueId);
    default: return false;
  }
}
function validNode(value: unknown): value is FlowNode {
  if (!object(value) || !identifier(Object.getOwnPropertyDescriptor(value, "id")?.value) || !has(value, "kind") ||
      !("value" in Object.getOwnPropertyDescriptor(value, "kind")!)) return false;
  switch (value.kind) {
    case "condition":
      if (!exact(value, ["id", "kind", "variable", "operator", "value"]) ||
          !variable(value.variable) || !scalar(value.variable, value.value)) return false;
      return value.operator === "eq" || value.operator === "neq" ||
        (typeof value.value === "number" && ["lt", "lte", "gt", "gte"].includes(value.operator as string)) ||
        (typeof value.value === "string" && value.value.length > 0 && value.operator === "contains");
    case "chance": return exact(value, ["id", "kind", "percent"]) && int(value.percent, 0, 100);
    case "action": return exact(value, ["id", "kind", "action"]) && validAction(value.action);
    case "delay": return exact(value, ["id", "kind", "seconds"]) && int(value.seconds, 1, CHATBOT_FLOW_LIMITS.delaySeconds);
    case "stop": return exact(value, ["id", "kind"]);
    default: return false;
  }
}
function validEdge(value: unknown): value is FlowEdge {
  return exact(value, ["from", "to", "when"]) && identifier(value.from) && identifier(value.to) &&
    typeof value.when === "string" && ["true", "false", "success", "failure", "next"].includes(value.when);
}
function labels(node: FlowNode): FlowEdge["when"][] {
  switch (node.kind) {
    case "condition": case "chance": return ["true", "false"];
    case "action": return ["success", "failure"];
    case "delay": return ["next"];
    default: return [];
  }
}

/** Strict JSON-shaped input with no user-defined expression, action, scope, URL or execution code. */
export function compileChatbotFlow(input: unknown): FlowCompilation {
  const fail = (code: string, path: string): FlowCompilation => ({ ok: false, errors: [{ code, path }] });
  if (!exact(input, ["schemaVersion", "siteId", "platform", "channelId", "id", "revision", "enabled", "trigger", "entry", "nodes", "edges"])) return fail("INVALID_SCHEMA", "$");
  if (input.schemaVersion !== 1 || input.platform !== "twitch" || !identifier(input.siteId) || !twitchId(input.channelId) ||
      !identifier(input.id) || !int(input.revision, 1, Number.MAX_SAFE_INTEGER) || typeof input.enabled !== "boolean" ||
      !validTrigger(input.trigger) || !identifier(input.entry)) return fail("INVALID_FLOW", "$");
  if (!array(input.nodes, 1, CHATBOT_FLOW_LIMITS.nodes)) return fail("NODE_LIMIT", "nodes");
  if (!array(input.edges, 0, CHATBOT_FLOW_LIMITS.edges)) return fail("EDGE_LIMIT", "edges");
  const nodes = new Map<string, FlowNode>();
  const edges: FlowEdge[] = [];
  const capabilities = new Set<FlowCapability>();
  let actions = 0;
  for (const [index, node] of input.nodes.entries()) {
    if (!validNode(node)) return fail("INVALID_NODE", `nodes[${index}]`);
    if (nodes.has(node.id)) return fail("DUPLICATE_NODE", `nodes[${index}].id`);
    nodes.set(node.id, node);
    if (node.kind === "action") { actions++; capabilities.add(CHATBOT_FLOW_CAPABILITIES[node.action.kind]); }
  }
  if (actions > CHATBOT_FLOW_LIMITS.actions) return fail("ACTION_LIMIT", "nodes");
  if (!nodes.has(input.entry)) return fail("UNKNOWN_ENTRY", "entry");
  const incoming = new Map([...nodes.keys()].map(id => [id, 0]));
  const outgoing = new Map<string, FlowEdge[]>([...nodes.keys()].map(id => [id, []]));
  const seen = new Set<string>();
  for (const [index, edge] of input.edges.entries()) {
    const path = `edges[${index}]`;
    if (!validEdge(edge)) return fail("INVALID_EDGE", path);
    if (!nodes.has(edge.from) || !nodes.has(edge.to)) return fail("UNKNOWN_NODE", path);
    if (!labels(nodes.get(edge.from)!).includes(edge.when)) return fail("INVALID_EDGE_LABEL", path);
    const key = `${edge.from}:${edge.to}:${edge.when}`;
    if (seen.has(key)) return fail("DUPLICATE_EDGE", path);
    seen.add(key);
    incoming.set(edge.to, incoming.get(edge.to)! + 1);
    outgoing.get(edge.from)!.push(edge);
    edges.push(edge);
  }
  const fanout = [...outgoing.values()].map(list => list.length);
  if (fanout.some(n => n > CHATBOT_FLOW_LIMITS.branches) ||
      1 + fanout.reduce((sum, n) => sum + Math.max(0, n - 1), 0) > CHATBOT_FLOW_LIMITS.branches) return fail("BRANCH_LIMIT", "edges");
  const roots = [...incoming].filter(([, n]) => n === 0).map(([id]) => id).sort();
  const order: string[] = [];
  while (roots.length) {
    const id = roots.shift()!;
    order.push(id);
    for (const edge of outgoing.get(id)!) {
      const remaining = incoming.get(edge.to)! - 1;
      incoming.set(edge.to, remaining);
      if (remaining === 0) { roots.push(edge.to); roots.sort(); }
    }
  }
  if (order.length !== nodes.size) return fail("CYCLE", "edges");
  const reachable = new Set([input.entry]);
  for (const id of order) if (reachable.has(id)) for (const edge of outgoing.get(id)!) reachable.add(edge.to);
  if (reachable.size !== nodes.size || order[0] !== input.entry) return fail("UNREACHABLE_NODE", "nodes");
  // Return an independent validated snapshot; subsequent caller mutation of input is not a revision.
  const config = JSON.parse(JSON.stringify(input)) as ChatbotFlowConfig;
  if(config.trigger.kind==="chat.keyword")config.trigger.reference=normalizeChatbotKeyword(config.trigger.reference)!;
  if(config.trigger.kind==="chat.keyword.any")config.trigger.reference=normalizeChatbotKeywordAliases(config.trigger.reference)!.join(" | ");
  return { ok: true, config, topologicalOrder: order, requiredCapabilities: [...capabilities].sort() };
}

export type FlowCheckpoint = { effectKey: string; state: "pending" | "succeeded" | "failed" | "uncertain"; atMs: number };
export type FlowRunContext = {
  siteId: string; platform: "twitch"; channelId: string;
  verified: boolean; activeRevision: number; paused: boolean;
  mode?: "dry-run" | "plan"; trigger: Trigger; runId: string; occurrenceId: string;
  occurredAtMs: number; nowMs: number; expiresAtMs: number;
  capabilities: FlowCapability[]; variables?: Partial<Record<FlowVariable, Scalar>>;
  checkpoints?: Record<string, FlowCheckpoint>;
};
type ResolvedAction =
  | Exclude<FlowAction, { kind: "twitch.shoutout" | "community.join" | "loyalty.credit" }>
  | { kind: "twitch.shoutout"; targetChannelId: string }
  | { kind: "community.join"; queueId: string; userId: string }
  | { kind: "loyalty.credit"; delta: number; userId: string };
export type FlowIntent = {
  nodeId: string; effectKey: string; executable: boolean; dueAtMs: number; expiresAtMs: number;
} & ({ kind: "action"; capability: FlowCapability; action: ResolvedAction } | { kind: "delay" });
export type FlowTrace = { nodeId: string; state: "ready" | "simulated" | "succeeded" | "failed" | "waiting" | "skipped" | "stopped" | "blocked"; reason?: string };
export type FlowPlan = {
  status: "ready" | "waiting" | "complete" | "blocked"; mode: "dry-run" | "plan"; reason?: string;
  intents: FlowIntent[]; trace: FlowTrace[];
};
function blocked(reason: string, mode: FlowPlan["mode"] = "dry-run"): FlowPlan {
  return { status: "blocked", mode, reason, intents: [], trace: [] };
}
function contextValid(raw: unknown): raw is FlowRunContext {
  if (!exact(raw, ["siteId", "platform", "channelId", "verified", "activeRevision", "paused", "trigger", "runId", "occurrenceId", "occurredAtMs", "nowMs", "expiresAtMs", "capabilities"], ["mode", "variables", "checkpoints"])) return false;
  if (!identifier(raw.siteId) || raw.platform !== "twitch" || !twitchId(raw.channelId) || typeof raw.verified !== "boolean" || typeof raw.paused !== "boolean" ||
      !int(raw.activeRevision, 1, Number.MAX_SAFE_INTEGER) || !validTrigger(raw.trigger) || !identifier(raw.runId) || !identifier(raw.occurrenceId) ||
      (has(raw, "mode") && raw.mode !== "plan" && raw.mode !== "dry-run") ||
      !int(raw.occurredAtMs, 0, Number.MAX_SAFE_INTEGER) || !int(raw.nowMs, raw.occurredAtMs, Number.MAX_SAFE_INTEGER) ||
      !int(raw.expiresAtMs, raw.occurredAtMs + 1, Math.min(Number.MAX_SAFE_INTEGER, raw.occurredAtMs + CHATBOT_FLOW_LIMITS.runLifetimeMs)) ||
      !array(raw.capabilities, 0, Object.keys(CHATBOT_FLOW_CAPABILITIES).length) ||
      !raw.capabilities.every(c => typeof c === "string" && (Object.values(CHATBOT_FLOW_CAPABILITIES) as readonly string[]).includes(c))) return false;
  if (has(raw, "variables")) {
    if (!object(raw.variables) || Reflect.ownKeys(raw.variables).length > Object.keys(CHATBOT_FLOW_VARIABLES).length ||
        !exact(raw.variables, [], Object.keys(CHATBOT_FLOW_VARIABLES))) return false;
    for (const [name, value] of Object.entries(raw.variables)) if (!variable(name) || !scalar(name, value)) return false;
    if (has(raw.variables, "channel.id") && raw.variables["channel.id"] !== raw.channelId) return false;
    if (has(raw.variables, "platform") && raw.variables.platform !== raw.platform) return false;
  }
  if (has(raw, "checkpoints")) {
    if (!object(raw.checkpoints) || Reflect.ownKeys(raw.checkpoints).length > CHATBOT_FLOW_LIMITS.nodes ||
        !exact(raw.checkpoints, [], Object.keys(raw.checkpoints))) return false;
    for (const [id, cp] of Object.entries(raw.checkpoints)) {
      if (!identifier(id) || !exact(cp, ["effectKey", "state", "atMs"]) || typeof cp.effectKey !== "string" || cp.effectKey.length > 1024 ||
          typeof cp.state !== "string" || !["pending", "succeeded", "failed", "uncertain"].includes(cp.state) || !int(cp.atMs, raw.occurredAtMs, raw.nowMs)) return false;
    }
  }
  return true;
}
function effectKey(config: ChatbotFlowConfig, context: FlowRunContext, nodeId: string): string {
  return [config.siteId, config.id, config.revision, context.runId, nodeId, context.occurrenceId].join(":");
}
function renderTemplate(source: string, vars: Partial<Record<FlowVariable, Scalar>>): string | null {
  let missing = false;
  const result = source.replace(/\{\{([a-z0-9_.]+)\}\}/g, (_match, name: FlowVariable) => {
    const value = vars[name];
    if (value === undefined) { missing = true; return ""; }
    return String(value);
  });
  return !missing && safeText(result) && !!result.trim() ? result : null;
}
function resolveAction(action: FlowAction, vars: Partial<Record<FlowVariable, Scalar>>, channelId: string): ResolvedAction | null {
  switch (action.kind) {
    case "chat.reply": case "admin.notify": case "chat.announcement": {
      const rendered = renderTemplate(action.text, vars);
      return rendered === null ? null : { ...action, text: rendered };
    }
    case "overlay.emit": {
      if (action.text === undefined) return { ...action };
      const rendered = renderTemplate(action.text, vars);
      return rendered === null ? null : { ...action, text: rendered };
    }
    case "twitch.shoutout": {
      const target = "literal" in action.target ? action.target.literal : vars[action.target.variable];
      return twitchId(target) && target !== channelId ? { kind: action.kind, targetChannelId: target } : null;
    }
    case "loyalty.credit": case "community.join": {
      const userId = vars["user.id"];
      return twitchId(userId) ? { ...action, userId } : null;
    }
    case "counter.increment": return { ...action };
  }
}
function condition(node: Extract<FlowNode, { kind: "condition" }>, vars: Partial<Record<FlowVariable, Scalar>>): boolean | null {
  const actual = vars[node.variable];
  if (actual === undefined) return null;
  switch (node.operator) {
    case "eq": return actual === node.value;
    case "neq": return actual !== node.value;
    case "lt": return Number(actual) < Number(node.value);
    case "lte": return Number(actual) <= Number(node.value);
    case "gt": return Number(actual) > Number(node.value);
    case "gte": return Number(actual) >= Number(node.value);
    case "contains": return String(actual).includes(String(node.value));
  }
}
// Stable within a run, not a random draw for giveaways or prizes.
function chance(key: string, percent: number): boolean {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619);
  return ((hash >>> 0) / 4294967296) * 100 < percent;
}

type EdgeDecision = { kind: "yes"; atMs: number } | { kind: "no" | "pending" };

/**
 * Default dry-run projects successful actions, without executable effects. Plan
 * mode exposes only the current frontier; downstream actions wait for a trusted
 * checkpoint. Joins wait for all incoming paths (including skipped paths).
 * Context variables, trigger, run ID and occurrence ID must come from the trusted
 * immutable event/run snapshot. The caller must not rebind a published revision
 * to a different graph. Current kill switch and capabilities are resolved afresh
 * from trusted site/provider state, not from webhook or admin request content.
 */
export function planChatbotFlow(input: unknown, rawContext: unknown): FlowPlan {
  if (!contextValid(rawContext)) return blocked("INVALID_CONTEXT");
  const context = rawContext;
  const mode = context.mode ?? "dry-run";
  const compiled = compileChatbotFlow(input);
  if (!compiled.ok) return blocked("INVALID_FLOW", mode);
  const { config, topologicalOrder } = compiled;
  if (context.siteId !== config.siteId || context.channelId !== config.channelId || context.platform !== config.platform) return blocked("SITE_CHANNEL_MISMATCH", mode);
  if (context.activeRevision !== config.revision) return blocked("STALE_REVISION", mode);
  if (context.paused || (!config.enabled && mode === "plan")) return blocked("KILL_SWITCH", mode);
  if (mode === "plan" && !context.verified) return blocked("UNVERIFIED_EVENT", mode);
  if (context.nowMs >= context.expiresAtMs) return blocked("EXPIRED", mode);
  if (context.trigger.kind !== config.trigger.kind ||
      (config.trigger.reference !== undefined && context.trigger.reference !== config.trigger.reference)) return blocked("TRIGGER_MISMATCH", mode);
  const nodes = new Map(config.nodes.map(node => [node.id, node]));
  const incoming = new Map(config.nodes.map(node => [node.id, config.edges.filter(e => e.to === node.id)]));
  const outgoing = new Map(config.nodes.map(node => [node.id, config.edges.filter(e => e.from === node.id)]));
  const decisions = new Map<FlowEdge, EdgeDecision>();
  const results: FlowPlan = { status: "complete", mode, intents: [], trace: [] };
  const checkpoints = context.checkpoints ?? {};
  for (const [id, cp] of Object.entries(checkpoints)) {
    const node = nodes.get(id);
    if (!node || (node.kind !== "action" && node.kind !== "delay") || cp.effectKey !== effectKey(config, context, id)) return blocked("INVALID_CHECKPOINT", mode);
  }
  const vars = { ...context.variables, "channel.id": config.channelId, platform: config.platform };
  for (const id of topologicalOrder) {
    const node = nodes.get(id)!;
    const inputs = incoming.get(id)!.map(e => decisions.get(e)!);
    let at = id === config.entry ? context.occurredAtMs : 0;
    for (const decision of inputs) if (decision.kind === "yes") at = Math.max(at, decision.atMs);
    const record = (state: FlowTrace["state"], reason?: string) => results.trace.push({ nodeId: id, state, ...(reason ? { reason } : {}) });
    const pass = (when: FlowEdge["when"] | undefined, atMs: number) => outgoing.get(id)!.forEach(e => decisions.set(e, e.when === when ? { kind: "yes", atMs } : { kind: "no" }));
    const wait = () => outgoing.get(id)!.forEach(e => decisions.set(e, { kind: "pending" }));
    const cp = has(checkpoints, id) ? checkpoints[id] : undefined;
    if (inputs.some(d => d.kind === "pending")) { if (cp) return blocked("INVALID_CHECKPOINT_ORDER", mode); record("waiting", "DEPENDENCY"); wait(); continue; }
    if (id !== config.entry && !inputs.some(d => d.kind === "yes")) { if (cp) return blocked("INVALID_CHECKPOINT_ORDER", mode); record("skipped"); pass(undefined, at); continue; }
    if (node.kind === "stop") { record("stopped"); pass(undefined, at); continue; }
    if (node.kind === "condition" || node.kind === "chance") {
      const answer = node.kind === "condition" ? condition(node, vars) : chance(effectKey(config, context, id), node.percent);
      if (answer === null) { record("blocked", "VARIABLE_UNAVAILABLE"); wait(); continue; }
      record("succeeded", answer ? "TRUE" : "FALSE");
      pass(answer ? "true" : "false", at);
      continue;
    }
    const key = effectKey(config, context, id);
    const dueAt = node.kind === "delay" ? at + node.seconds * 1000 : at;
    if (!Number.isSafeInteger(dueAt) || dueAt >= context.expiresAtMs) { if (cp) return blocked("INVALID_CHECKPOINT_ORDER", mode); record("blocked", "DEADLINE"); pass(undefined, at); continue; }
    if (cp) {
      // The scheduler may claim a delay before dueAt, but it cannot finish it early.
      if (cp.atMs < at || (node.kind === "delay" && cp.state === "succeeded" && cp.atMs < dueAt)) return blocked("INVALID_CHECKPOINT_ORDER", mode);
      if (cp.state === "pending" || cp.state === "uncertain") { record("waiting", cp.state === "uncertain" ? "RECONCILE" : "CLAIMED"); wait(); continue; }
      record(cp.state);
      pass(cp.state === "succeeded" ? (node.kind === "delay" ? "next" : "success") : (node.kind === "action" ? "failure" : undefined), cp.atMs);
      continue;
    }
    const base = { nodeId: id, effectKey: key, executable: mode === "plan", dueAtMs: dueAt, expiresAtMs: context.expiresAtMs };
    if (node.kind === "action") {
      const capability = CHATBOT_FLOW_CAPABILITIES[node.action.kind];
      if (!context.capabilities.includes(capability)) { record("blocked", "CAPABILITY_UNAVAILABLE"); pass("failure", at); continue; }
      const action = resolveAction(node.action, vars, config.channelId);
      if (action === null) { record("blocked", "ACTION_INPUT_UNAVAILABLE"); pass("failure", at); continue; }
      results.intents.push({ ...base, kind: "action", capability, action });
    } else results.intents.push({ ...base, kind: "delay" });
    if (mode === "dry-run") {
      record("simulated");
      pass(node.kind === "delay" ? "next" : "success", dueAt);
    } else { record("ready"); wait(); }
  }
  if (results.intents.length) results.status = "ready";
  else if (results.trace.some(t => t.state === "blocked")) results.status = "blocked";
  else if (results.trace.some(t => t.state === "waiting")) results.status = "waiting";
  return results;
}
