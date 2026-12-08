// CB-04: deterministic, bounded moderation decisions. This module never sends
// provider requests, changes a channel, persists chat content or writes audit
// records. Event identity/roles/history, prior confirmed violations, activation
// and capability grants MUST come from a verified site-owned server context;
// never pass untrusted browser claims to the enforcement gate.
export const CHATBOT_MODERATION_ROLES = ["broadcaster", "moderator", "vip", "subscriber", "regular"] as const;
export type ChatbotModerationRole = typeof CHATBOT_MODERATION_ROLES[number];
/** Provider badges prove only Twitch roles; regular is a site-defined fact.
 * Simulation can explicitly select its synthetic regular role, never infer it. */
export function chatbotModerationRolesFromBadges(badges: readonly string[],simulation=false):ChatbotModerationRole[]{
 return [...(badges.includes("broadcaster")?["broadcaster" as const]:[]),...(badges.includes("moderator")?["moderator" as const]:[]),
  ...(badges.includes("vip")?["vip" as const]:[]),...(badges.includes("subscriber")||badges.includes("founder")?["subscriber" as const]:[]),
  ...(simulation&&badges.includes("regular")?["regular" as const]:[])];
}
export const CHATBOT_MODERATION_ACTIONS = ["warn", "delete", "timeout", "ban"] as const;
export type ChatbotModerationActionKind = typeof CHATBOT_MODERATION_ACTIONS[number];
export type ChatbotModerationAction =
  | { kind: "warn" | "delete" | "ban" }
  | { kind: "timeout"; durationSeconds: number };

type BaseRule = {
  id: string;
  enabled: boolean;
  exemptRoles: ChatbotModerationRole[];
  action: ChatbotModerationAction;
  steps: { minPriorViolations: number; action: ChatbotModerationAction }[];
};

export type ChatbotModerationRule = BaseRule & (
  | { kind: "link"; allowDomains: string[]; allowSubdomains: boolean; minLinks: number }
  | { kind: "phrase"; terms: string[]; exceptions: string[]; ignoreDiacritics: boolean }
  | { kind: "caps"; minLetters: number; minPercent: number }
  | { kind: "repetition"; minRun: number }
  | { kind: "symbol"; minCharacters: number; minPercent: number }
  | { kind: "emote"; minEmotes: number }
  | { kind: "flood" | "duplicate"; windowSeconds: number; minMessages: number }
  | { kind: "long"; maxCharacters: number }
);
export type ChatbotModerationRuleKind = ChatbotModerationRule["kind"];
export type ChatbotModerationPolicy = {
  siteId: string;
  broadcasterId: string;
  revision: number;
  mode: "dry-run" | "enforce";
  allowUserIds: string[];
  /** Explicit tenant-authored Twitch IDs; grants only rule-specific regular exemptions. */
  regularUserIds?: string[];
  rules: ChatbotModerationRule[];
};
export type ChatbotModerationEvent = {
  siteId: string;
  broadcasterId: string;
  sourceBroadcasterId?: string;
  botUserId: string;
  userId: string;
  messageId: string;
  text: string;
  /** Verified server receipt timestamp in epoch milliseconds, not a chat claim. */
  receivedAt: number;
  roles: ChatbotModerationRole[];
  /** Optional verified Twitch fragment count; never infer emote count from text. */
  emoteCount?: number;
};

type Reason = "invalid_policy" | "invalid_event" | "invalid_history" | "invalid_context" |
  "tenant_mismatch" | "shared_chat" | "self_or_bot" | "protected_role" |
  "allowlisted_user" | "duplicate_message" | "no_match" | "dry_run" |
  "enforcement_paused" | "scope_missing" | "manual_review" | "eligible";

export type ChatbotModerationDecision = {
  status: "skip" | "allow" | "match";
  reason: Reason;
  revision: number | null;
  matches: { ruleId: string; kind: ChatbotModerationRuleKind; count: number; threshold: number }[];
  selectedRuleId: string | null;
  proposedAction: ChatbotModerationAction | null;
  /** Local eligibility only, never evidence of a successful provider action. */
  eligibleAction: ChatbotModerationAction | null;
};
export type ChatbotModerationInput = {
  policy: unknown;
  event: unknown;
  /** Ephemeral, verified recent events; do not retain raw chat in audit logs. */
  history?: unknown;
  /** Server-side count of confirmed prior violations for this tenant/user. */
  priorConfirmedViolations?: number;
  /** Independent activation/kill-switch check, false by default. */
  enforcementEnabled?: boolean;
  /** Capabilities derived from current provider scope and role, empty by default. */
  grantedActions?: readonly ChatbotModerationActionKind[];
};

const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/u;
const USER_ID = /^[1-9]\d{0,31}$/u;
const CONTROLS = /[\u0000-\u001f\u007f-\u009f]/u;
const MAX_RULES = 32;
const MAX_HISTORY = 100;
const MAX_TERMS = 64;
const MAX_MESSAGE_LENGTH = 500;
const MAX_NORMALIZED_LENGTH = 1000;
const ROLE_SET = new Set<string>(CHATBOT_MODERATION_ROLES);
const ACTION_SET = new Set<string>(CHATBOT_MODERATION_ACTIONS);
const RULE_KINDS = new Set<string>(["link", "phrase", "caps", "repetition", "symbol", "emote", "flood", "duplicate", "long"]);

function record(value: unknown): Record<string, unknown> | null {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  const prototype = Object.getPrototypeOf(value);
  return prototype === null || prototype === Object.prototype ? value as Record<string, unknown> : null;
}
function exactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).every(key => keys.includes(key));
}
function integer(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}
function id(value: unknown): value is string { return typeof value === "string" && ID.test(value); }
function userId(value: unknown): value is string { return typeof value === "string" && USER_ID.test(value); }
function boolean(value: unknown, defaultValue: boolean): boolean | null {
  return value === undefined ? defaultValue : typeof value === "boolean" ? value : null;
}
function boundedList<T>(raw: unknown, max: number, normalize: (value: unknown) => T | null): T[] | null {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > max) return null;
  const result: T[] = [];
  for (const entry of raw) {
    const value = normalize(entry);
    if (value === null || result.includes(value)) return null;
    result.push(value);
  }
  return result;
}
function roles(raw: unknown): ChatbotModerationRole[] | null {
  return boundedList(raw, CHATBOT_MODERATION_ROLES.length,
    v => typeof v === "string" && ROLE_SET.has(v) ? v as ChatbotModerationRole : null);
}

/**
 * Unicode compatibility normalization catches e.g. full-width spelling and
 * invisible-format insertion. Case is preserved for caps analysis. Arbitrary
 * confusables, URL obfuscation and unsupported language segmentation remain
 * heuristic gaps, so a moderation policy still needs human dry-run review.
 */
export function normalizeChatbotModerationText(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > MAX_MESSAGE_LENGTH * 2 || CONTROLS.test(raw) ||
    [...raw].length > MAX_MESSAGE_LENGTH) return null;
  // Lone surrogate code units are not valid Unicode scalar values.
  if (/[\uD800-\uDFFF]/u.test(raw)) return null;
  const text = raw.normalize("NFKC").replace(/\p{Cf}/gu, "").replace(/\s+/gu, " ").trim();
  return text && [...text].length <= MAX_NORMALIZED_LENGTH ? text : null;
}

function termTokens(value: string, ignoreDiacritics: boolean): string[] {
  let text = value.toLowerCase();
  if (ignoreDiacritics) text = text.normalize("NFD").replace(/\p{M}/gu, "").normalize("NFC");
  return text.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
}
function normalizeTerm(value: unknown, ignoreDiacritics: boolean): string | null {
  if (typeof value !== "string" || value.length > 200 || [...value].length > 100) return null;
  const normalized = normalizeChatbotModerationText(value);
  if (!normalized) return null;
  const tokens = termTokens(normalized, ignoreDiacritics);
  const term = tokens.join(" ");
  return tokens.length > 0 && tokens.length <= 12 && [...term].length <= 100 && term.length <= 200 ? term : null;
}

// DNS allowlist entries are canonical hostnames, not URL paths, userinfo, IP
// ranges, wildcard patterns or schemes. URL parsing performs IDNA conversion.
function validDomain(host: string): boolean {
  const parts = host.split(".");
  return host.length <= 253 && parts.length >= 2 &&
    /^[a-z][a-z0-9-]{1,62}$/u.test(parts[parts.length - 1]) &&
    parts.every(p => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/u.test(p));
}
function normalizeDomain(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 253 || CONTROLS.test(value) ||
    !/^[\p{L}\p{M}\p{N}.-]+$/u.test(value)) return null;
  try {
    const url = new URL("https://" + value);
    const host = url.hostname.toLowerCase().replace(/\.$/u, "");
    return !url.port && !url.username && !url.password && url.pathname === "/" &&
      !url.search && !url.hash && validDomain(host) ? host : null;
  } catch { return null; }
}

function normalizeAction(value: unknown): ChatbotModerationAction | null {
  const r = record(value);
  if (!r || typeof r.kind !== "string" || !ACTION_SET.has(r.kind)) return null;
  if (r.kind === "timeout") {
    return exactKeys(r, ["kind", "durationSeconds"]) && integer(r.durationSeconds, 1, 86_400)
      ? { kind: "timeout", durationSeconds: r.durationSeconds } : null;
  }
  return exactKeys(r, ["kind"]) ? { kind: r.kind as "warn" | "delete" | "ban" } : null;
}
function severity(action: ChatbotModerationAction): number {
  if (action.kind === "warn") return 1;
  if (action.kind === "delete") return 2;
  if (action.kind === "ban") return 100_000;
  return 3 + ("durationSeconds" in action ? action.durationSeconds : 0);
}
function normalizeSteps(raw: unknown, initial: ChatbotModerationAction): BaseRule["steps"] | null {
  if (raw === undefined) return [];
  if (!Array.isArray(raw) || raw.length > 8) return null;
  const steps: BaseRule["steps"] = [];
  let previousThreshold = 0;
  let previousSeverity = severity(initial);
  for (const item of raw) {
    const row = record(item);
    if (!row || !exactKeys(row, ["minPriorViolations", "action"]) ||
      !integer(row.minPriorViolations, 1, 1000) || row.minPriorViolations <= previousThreshold) return null;
    const action = normalizeAction(row.action);
    if (!action || severity(action) < previousSeverity) return null;
    steps.push({ minPriorViolations: row.minPriorViolations, action });
    previousThreshold = row.minPriorViolations;
    previousSeverity = severity(action);
  }
  return steps;
}

const BASE_KEYS = ["id", "kind", "enabled", "exemptRoles", "action", "steps"];
function normalizeRule(raw: unknown): ChatbotModerationRule | null {
  const r = record(raw);
  if (!r || !id(r.id) || typeof r.kind !== "string" || !RULE_KINDS.has(r.kind)) return null;
  const enabled = boolean(r.enabled, true), exemptRoles = roles(r.exemptRoles), action = normalizeAction(r.action);
  if (enabled === null || exemptRoles === null || !action) return null;
  const steps = normalizeSteps(r.steps, action);
  if (steps === null) return null;
  const base: BaseRule = { id: r.id, enabled, exemptRoles, action, steps };
  const keys = (...extra: string[]) => exactKeys(r, [...BASE_KEYS, ...extra]);
  switch (r.kind) {
    case "link": {
      if (!keys("allowDomains", "allowSubdomains", "minLinks")) return null;
      const allowDomains = boundedList(r.allowDomains, MAX_TERMS, normalizeDomain);
      const allowSubdomains = boolean(r.allowSubdomains, false);
      const minLinks = r.minLinks === undefined ? 1 : r.minLinks;
      return allowDomains !== null && allowSubdomains !== null && integer(minLinks, 1, 20)
        ? { ...base, kind: "link", allowDomains, allowSubdomains, minLinks } : null;
    }
    case "phrase": {
      if (!keys("terms", "exceptions", "ignoreDiacritics")) return null;
      const ignoreDiacritics = boolean(r.ignoreDiacritics, false);
      if (ignoreDiacritics === null) return null;
      const terms = boundedList(r.terms, MAX_TERMS, v => normalizeTerm(v, ignoreDiacritics));
      const exceptions = boundedList(r.exceptions, MAX_TERMS, v => normalizeTerm(v, ignoreDiacritics));
      return terms && terms.length > 0 && exceptions
        ? { ...base, kind: "phrase", terms, exceptions, ignoreDiacritics } : null;
    }
    case "caps": {
      if (!keys("minLetters", "minPercent") || !integer(r.minLetters, 3, 500) || !integer(r.minPercent, 50, 100)) return null;
      return { ...base, kind: "caps", minLetters: r.minLetters, minPercent: r.minPercent };
    }
    case "repetition":
      return keys("minRun") && integer(r.minRun, 3, 500) ? { ...base, kind: "repetition", minRun: r.minRun } : null;
    case "symbol":
      return keys("minCharacters", "minPercent") && integer(r.minCharacters, 3, 500) && integer(r.minPercent, 50, 100)
        ? { ...base, kind: "symbol", minCharacters: r.minCharacters, minPercent: r.minPercent } : null;
    case "emote":
      return keys("minEmotes") && integer(r.minEmotes, 2, 500) ? { ...base, kind: "emote", minEmotes: r.minEmotes } : null;
    case "flood":
    case "duplicate":
      return keys("windowSeconds", "minMessages") && integer(r.windowSeconds, 2, 300) && integer(r.minMessages, 2, MAX_HISTORY + 1)
        ? { ...base, kind: r.kind, windowSeconds: r.windowSeconds, minMessages: r.minMessages } : null;
    case "long":
      return keys("maxCharacters") && integer(r.maxCharacters, 1, MAX_MESSAGE_LENGTH)
        ? { ...base, kind: "long", maxCharacters: r.maxCharacters } : null;
    default: return null;
  }
}

export function normalizeChatbotModerationPolicy(raw: unknown): ChatbotModerationPolicy | null {
  const r = record(raw);
  if (!r || !exactKeys(r, ["siteId", "broadcasterId", "revision", "mode", "allowUserIds", "regularUserIds", "rules"]) ||
    !id(r.siteId) || !userId(r.broadcasterId) || !integer(r.revision, 1, Number.MAX_SAFE_INTEGER) ||
    !Array.isArray(r.rules) || r.rules.length > MAX_RULES) return null;
  const mode = r.mode === undefined ? "dry-run" : r.mode;
  if (mode !== "dry-run" && mode !== "enforce") return null;
  const allowUserIds = boundedList(r.allowUserIds, 200, value => userId(value) ? value : null);
  const regularUserIds = boundedList(r.regularUserIds, 200, value => userId(value) ? value : null);
  if (!allowUserIds || !regularUserIds) return null;
  const rules: ChatbotModerationRule[] = [];
  const ids = new Set<string>();
  for (const rawRule of r.rules) {
    const rule = normalizeRule(rawRule);
    if (!rule || ids.has(rule.id)) return null;
    ids.add(rule.id);
    rules.push(rule);
  }
  return { siteId: r.siteId, broadcasterId: r.broadcasterId, revision: r.revision, mode, allowUserIds, ...(regularUserIds.length?{regularUserIds}:{}), rules };
}

type NormalizedEvent = ChatbotModerationEvent & { normalizedText: string };
function normalizeEvent(raw: unknown): NormalizedEvent | null {
  const r = record(raw);
  if (!r || !exactKeys(r, ["siteId", "broadcasterId", "sourceBroadcasterId", "botUserId", "userId", "messageId", "text", "receivedAt", "roles", "emoteCount"]) ||
    !id(r.siteId) || !userId(r.broadcasterId) || !userId(r.botUserId) || !userId(r.userId) || !id(r.messageId) ||
    !integer(r.receivedAt, 0, Number.MAX_SAFE_INTEGER) || !Array.isArray(r.roles) ||
    (r.sourceBroadcasterId !== undefined && !userId(r.sourceBroadcasterId)) ||
    (r.emoteCount !== undefined && !integer(r.emoteCount, 0, MAX_MESSAGE_LENGTH))) return null;
  const normalizedText = normalizeChatbotModerationText(r.text);
  const eventRoles = roles(r.roles);
  if (!normalizedText || !eventRoles || typeof r.text !== "string") return null;
  return {
    siteId: r.siteId, broadcasterId: r.broadcasterId, sourceBroadcasterId: r.sourceBroadcasterId as string | undefined,
    botUserId: r.botUserId, userId: r.userId, messageId: r.messageId, text: r.text,
    receivedAt: r.receivedAt, roles: eventRoles, emoteCount: r.emoteCount as number | undefined, normalizedText
  };
}
function isShared(event: NormalizedEvent): boolean {
  return event.sourceBroadcasterId !== undefined && event.sourceBroadcasterId !== event.broadcasterId;
}

function disallowedLinks(text: string, rule: Extract<ChatbotModerationRule, { kind: "link" }>): number {
  let count = 0;
  // Fixed, bounded lexical heuristic. No DNS resolution, arbitrary user regex,
  // redirect following or URL fetching. Emails without a scheme aren't links.
  for (const raw of text.split(/[\s<>"'`|(),;{}\[\]]+/u)) {
    const token = raw.replace(/^[!?]+|[.!?:]+$/gu, "");
    if (!token) continue;
    const scheme = /^[a-z][a-z0-9+.-]{0,15}:[/\\]{2}/iu.test(token) || /^https?:/iu.test(token);
    const isBare = /^(?:[\p{L}\p{M}\p{N}-]+\.)+[\p{L}\p{M}\p{N}-]+(?::\d{1,5})?(?:[/?#].*)?$/u.test(token) &&
      /\.[\p{L}][\p{L}\p{M}\p{N}-]+(?=[:/?#]|$)/u.test(token);
    const www = /^www\./iu.test(token);
    if (!scheme && !isBare && !www) continue;
    let permitted = false;
    try {
      const url = new URL(scheme ? token : "https://" + token);
      const host = url.hostname.toLowerCase().replace(/\.$/u, "");
      if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password &&
        !url.port && !token.includes("\\") && validDomain(host)) {
        permitted = rule.allowDomains.some(domain => host === domain ||
          (rule.allowSubdomains && host.endsWith("." + domain)));
      }
    } catch { /* malformed candidates are not allowlisted */ }
    if (!permitted) count++;
  }
  return count;
}

function phraseMatches(text: string, rule: Extract<ChatbotModerationRule, { kind: "phrase" }>): number {
  const tokens = termTokens(text, rule.ignoreDiacritics);
  const excluded = new Set<number>();
  const matchesAt = (term: string[], start: number) =>
    start + term.length <= tokens.length && term.every((token, offset) => token === tokens[start + offset]);
  // Exceptions protect only their matched span. An unrelated occurrence of a
  // forbidden word in the same message is still a hit.
  for (const exception of rule.exceptions) {
    const phrase = exception.split(" ");
    for (let i = 0; i < tokens.length; i++) if (matchesAt(phrase, i)) {
      for (let j = 0; j < phrase.length; j++) excluded.add(i + j);
    }
  }
  let count = 0;
  for (const term of rule.terms) {
    const phrase = term.split(" ");
    for (let i = 0; i < tokens.length; i++) {
      if (matchesAt(phrase, i) && phrase.some((_word, offset) => !excluded.has(i + offset))) count++;
    }
  }
  return count;
}
function longestRun(text: string): number {
  let run = 0, longest = 0, previous = "";
  for (const character of text.toLowerCase()) {
    if (character === " ") { run = 0; previous = ""; continue; }
    run = character === previous ? run + 1 : 1;
    previous = character;
    longest = Math.max(longest, run);
  }
  return longest;
}
function match(rule: ChatbotModerationRule, event: NormalizedEvent, history: NormalizedEvent[]): { count: number; threshold: number } | null {
  const text = event.normalizedText;
  switch (rule.kind) {
    case "link": {
      const count = disallowedLinks(text, rule); return count >= rule.minLinks ? { count, threshold: rule.minLinks } : null;
    }
    case "phrase": {
      const count = phraseMatches(text, rule); return count > 0 ? { count, threshold: 1 } : null;
    }
    case "caps": {
      let upper = 0, cased = 0;
      for (const char of text) {
        if (!/\p{L}/u.test(char) || char.toLowerCase() === char.toUpperCase()) continue;
        cased++;
        if (char === char.toUpperCase()) upper++;
      }
      const percent = cased ? Math.floor(100 * upper / cased) : 0;
      return cased >= rule.minLetters && percent >= rule.minPercent ? { count: percent, threshold: rule.minPercent } : null;
    }
    case "repetition": {
      const count = longestRun(text); return count >= rule.minRun ? { count, threshold: rule.minRun } : null;
    }
    case "symbol": {
      const chars = [...text].filter(c => !/\s/u.test(c));
      const percent = chars.length ? Math.floor(100 * chars.filter(c => /[\p{P}\p{S}]/u.test(c)).length / chars.length) : 0;
      return chars.length >= rule.minCharacters && percent >= rule.minPercent ? { count: percent, threshold: rule.minPercent } : null;
    }
    case "emote":
      return event.emoteCount !== undefined && event.emoteCount >= rule.minEmotes ? { count: event.emoteCount, threshold: rule.minEmotes } : null;
    case "flood":
    case "duplicate": {
      const since = event.receivedAt - rule.windowSeconds * 1000;
      const previous = history.filter(h => h.receivedAt >= since &&
        (rule.kind !== "duplicate" || h.normalizedText.toLowerCase() === text.toLowerCase()));
      const count = previous.length + 1;
      return count >= rule.minMessages ? { count, threshold: rule.minMessages } : null;
    }
    case "long": {
      const count = [...event.text].length;
      return count > rule.maxCharacters ? { count, threshold: rule.maxCharacters } : null;
    }
  }
}

function blank(status: "skip" | "allow", reason: Reason, revision: number | null): ChatbotModerationDecision {
  return { status, reason, revision, matches: [], selectedRuleId: null, proposedAction: null, eligibleAction: null };
}

export function evaluateChatbotModeration(input: ChatbotModerationInput): ChatbotModerationDecision {
  if (!record(input)) return blank("skip", "invalid_context", null);
  const policy = normalizeChatbotModerationPolicy(input.policy);
  if (!policy) return blank("skip", "invalid_policy", null);
  const event = normalizeEvent(input.event);
  if (!event) return blank("skip", "invalid_event", policy.revision);
  if (event.siteId !== policy.siteId || event.broadcasterId !== policy.broadcasterId) return blank("skip", "tenant_mismatch", policy.revision);
  if (isShared(event)) return blank("skip", "shared_chat", policy.revision);
  // Hard safety floor: even an explicitly activated custom rule may not
  // punish the verified broadcaster, moderator or bot identity automatically.
  if (event.userId === event.broadcasterId || event.userId === event.botUserId) return blank("skip", "self_or_bot", policy.revision);
  if (event.roles.includes("broadcaster") || event.roles.includes("moderator")) return blank("skip", "protected_role", policy.revision);
  if (policy.allowUserIds.includes(event.userId)) return blank("skip", "allowlisted_user", policy.revision);
  // Rule-specific regular status is derived only after exact site/channel and
  // hard safety checks; unlike the global allowlist it never skips other rules.
  if(policy.regularUserIds?.includes(event.userId)&&!event.roles.includes("regular"))event.roles.push("regular");
  const prior = input.priorConfirmedViolations === undefined ? 0 : input.priorConfirmedViolations;
  if (!integer(prior, 0, 1000)) return blank("skip", "invalid_context", policy.revision);

  const history: NormalizedEvent[] = [];
  const seen = new Set<string>();
  const rawHistory = input.history === undefined ? [] : input.history;
  if (!Array.isArray(rawHistory) || rawHistory.length > MAX_HISTORY) return blank("skip", "invalid_history", policy.revision);
  for (const raw of rawHistory) {
    const previous = normalizeEvent(raw);
    if (!previous) return blank("skip", "invalid_history", policy.revision);
    if (previous.siteId !== event.siteId || previous.broadcasterId !== event.broadcasterId || previous.userId !== event.userId ||
      previous.botUserId !== event.botUserId || isShared(previous) || previous.receivedAt > event.receivedAt ||
      previous.roles.includes("broadcaster") || previous.roles.includes("moderator")) continue;
    if (previous.messageId === event.messageId) return blank("skip", "duplicate_message", policy.revision);
    // Duplicate prior IDs cannot inflate flood counts.
    if (!seen.has(previous.messageId)) { seen.add(previous.messageId); history.push(previous); }
  }

  const matches: ChatbotModerationDecision["matches"] = [];
  let selectedRuleId: string | null = null;
  let proposedAction: ChatbotModerationAction | null = null;
  for (const rule of policy.rules) {
    if (!rule.enabled || rule.exemptRoles.some(role => event.roles.includes(role))) continue;
    const result = match(rule, event, history);
    if (!result) continue;
    matches.push({ ruleId: rule.id, kind: rule.kind, ...result });
    let action = rule.action;
    for (const step of rule.steps) if (prior >= step.minPriorViolations) action = step.action;
    // One deterministic strongest proposal per event; ties preserve policy order.
    if (!proposedAction || severity(action) > severity(proposedAction)) {
      proposedAction = action;
      selectedRuleId = rule.id;
    }
  }
  if (!proposedAction) return blank("allow", "no_match", policy.revision);

  let reason: Reason = "eligible";
  let eligibleAction: ChatbotModerationAction | null = null;
  if (policy.mode !== "enforce") reason = "dry_run";
  else if (input.enforcementEnabled !== true) reason = "enforcement_paused";
  else if (proposedAction.kind === "ban") reason = "manual_review";
  else if (!Array.isArray(input.grantedActions) || !input.grantedActions.includes(proposedAction.kind)) reason = "scope_missing";
  else eligibleAction = proposedAction;
  return { status: "match", reason, revision: policy.revision, matches, selectedRuleId, proposedAction, eligibleAction };
}
