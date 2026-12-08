/**
 * CB-03 — side-effect-free timer policy and calendar helpers.
 *
 * Timestamps are UTC milliseconds. Local schedules use an IANA zone with the
 * explicit DST policy "skip gaps, choose the earlier instant in a fold".
 * Occurrence keys intentionally identify a scheduled instant, not a revision.
 * A caller MUST persist that key and atomically acquire an occurrence lease,
 * then recheck the active revision, kill switch, and budget before sending.
 */
import type { ChatbotConfig } from "./chatbot-commands";
import { normalizeTwitchChatMessage } from "./twitch-chat-message";
import { exactChatbotStreamTitle } from "./chatbot-stream-title";

const DAY_MS = 86_400_000;
const MIN_TIME = Date.UTC(2000, 0, 1);
const MAX_TIME = Date.UTC(2101, 0, 1) - 1;
export const CHATBOT_TIMER_LIMITS = {
  minIntervalSeconds: 60,
  maxIntervalSeconds: 7 * 24 * 60 * 60,
  maxRotationItems: 20,
  maxLatenessSeconds: 3600,
  maxActivityWindowSeconds: 3600,
  maxActivityAgeSeconds: 60,
} as const;

export type ChatbotTimerSchedule =
  | { kind: "interval"; anchorAt: number; intervalSeconds: number }
  | { kind: "weekly"; weekdays: number[]; minuteOfDay: number } // Sunday = 0
  | { kind: "once"; localDate: string; minuteOfDay: number };

export type ChatbotTimerMessage = { id: string; kind: "text" | "command" | "action"; value: string; weight: number };
export type ChatbotTimerRotation = { mode: "sequential" | "random" | "weighted"; items: ChatbotTimerMessage[] };
export type ChatbotTimer = {
  id: string;
  revision: number;
  enabled: boolean;
  timezone: string;
  schedule: ChatbotTimerSchedule;
  startAt: number | null;
  endAt: number | null;
  livePolicy: "always" | "live-only" | "offline-only";
  channelId: string | null;
  gameIds: string[];
  titleEquals?: string; // exact raw current live title; omitted for compatibility
  quietHours: { startMinute: number; endMinute: number } | null;
  activity: { windowSeconds: number; minMessages: number; minContributors: number } | null;
  cooldownSeconds: number;
  maxLatenessSeconds: number;
  priority: number;
  rotation: ChatbotTimerRotation;
};

export type ChatbotTimerOccurrence = { scheduledAt: number; occurrenceKey: string };
export type ChatbotTimerRotationState = { revision: number; lastId: string | null; usedIds: string[] };
export type ChatbotTimerRunContext = {
  now: number;
  activeRevision: number | null;
  killSwitch: boolean;
  channelId: string;
  liveState: "live" | "offline" | "unknown";
  gameId?: string | null;
  titleExact?: string | null;
  activity?: { observedAt: number; windowSeconds: number; messageCount: number; distinctContributors: number };
  lastProcessedScheduledAt?: number | null;
  lastSuccessAt?: number | null;
  remainingMessages?: number;
  rateLimitUntil?: number | null;
  rotationState?: ChatbotTimerRotationState | null;
  random?: number; // supplied by the caller; in [0,1), never implicit randomness
};

export type ChatbotTimerSkipReason =
  | "invalid-context" | "disabled" | "paused" | "revision-mismatch" | "channel-mismatch"
  | "before-start" | "ended" | "not-due" | "already-processed" | "stale-occurrence"
  | "quiet-hours" | "live-required" | "offline-required" | "game-offline-conflict" | "game-unavailable" | "game-mismatch" | "title-offline-conflict" | "title-unavailable" | "title-mismatch"
  | "activity-unavailable" | "insufficient-messages" | "insufficient-contributors"
  | "cooldown" | "rate-limited" | "budget-unavailable" | "budget-exhausted" | "invalid-rotation";
export type ChatbotTimerDecision = {
  occurrence: ChatbotTimerOccurrence | null;
  nextDueAt: number | null;
  latenessSeconds: number | null;
  priority: number;
} & (
  | { decision: "skip"; reason: ChatbotTimerSkipReason }
  | { decision: "run"; occurrence: ChatbotTimerOccurrence; message: ChatbotTimerMessage; nextRotationState: ChatbotTimerRotationState }
);

export type ChatbotTimerSendIntent = { ok: true; message: string; commandId: string | null; globalCooldownSeconds: number };
type ChatbotTimerMessageFailure = { ok: false; reason: string };

/** Timer execution has no viewer, chat event, arguments, or user roles. Only a
 * literal, unrestricted, public chat command may be referenced by exact ID.
 * The caller must enforce the command's global cooldown in the shared outbox.
 * Live/offline command constraints must already be implied by the timer policy.
 */
export function resolveChatbotTimerMessage(timer: ChatbotTimer, item: ChatbotTimerMessage, commands: ChatbotConfig): ChatbotTimerSendIntent | ChatbotTimerMessageFailure {
  const normalize = (value: string | null) => {
    const message = normalizeTwitchChatMessage(value);
    return message && !message.startsWith("/") && !/[\p{Cc}\p{Cs}\u2028\u2029]/u.test(message) ? message : null;
  };
  if (item.kind === "text") {
    const message = normalize(item.value);
    return message ? { ok: true, message, commandId: null, globalCooldownSeconds: 0 } : { ok: false, reason: "unsupported-message-text" };
  }
  if (item.kind !== "command") return { ok: false, reason: "unsupported-message-kind" };
  if (!commands.enabled || commands.revision !== timer.revision ||
      (timer.channelId !== null && commands.channelId !== timer.channelId)) return { ok: false, reason: "command-config-mismatch" };
  const command = commands.commands.find(c => c.id === item.value);
  if (!command) return { ok: false, reason: "command-not-found" };
  if (!command.enabled) return { ok: false, reason: "command-disabled" };
  const roles = command.roles;
  if (roles.anyOf.length || roles.allOf.length || roles.noneOf.length || roles.ownerBypass) return { ok: false, reason: "command-role-restricted" };
  if (command.pointsCost !== 0) return { ok: false, reason: "command-points-cost" };
  if (command.userCooldownSeconds !== 0) return { ok: false, reason: "command-user-cooldown" };
  if (command.actionRef !== null) return { ok: false, reason: "command-action-ref" };
  if (command.argumentPolicy !== undefined) return { ok:false, reason:"command-argument-policy" };
  if(command.trigger.includes(" "))return {ok:false,reason:"unsupported-message-kind"};
  if (command.replyMode !== "chat") return { ok: false, reason: "command-reply-mode" };
  if (command.availability !== "always" && timer.livePolicy !== (command.availability === "live" ? "live-only" : "offline-only")) {
    return { ok: false, reason: "command-availability-conflict" };
  }
  if (command.template === null || /\{\{|\}\}/u.test(command.template)) return { ok: false, reason: "command-dynamic-template" };
  const message = normalize(command.template);
  if (!message) return { ok: false, reason: "command-template-invalid" };
  return { ok: true, message, commandId: command.id, globalCooldownSeconds: command.globalCooldownSeconds };
}

/** Activation validation deliberately ignores disabled timers, which remain
 * editable drafts. The same resolver is called again at scheduled execution.
 */
export function validateChatbotTimerRuntimeReferences(timers: readonly ChatbotTimer[], commands: ChatbotConfig):
  { ok: true } | { ok: false; timerId: string; itemId: string; reason: string } {
  for (const timer of timers) {
    if (!timer.enabled) continue;
    if (timer.gameIds.length && timer.livePolicy === "offline-only") {
      return { ok: false, timerId: timer.id, itemId: timer.rotation.items[0].id, reason: "game-offline-conflict" };
    }
    if (timer.titleEquals !== undefined && timer.livePolicy === "offline-only") {
      return { ok:false, timerId:timer.id, itemId:timer.rotation.items[0].id, reason:"title-offline-conflict" };
    }
    for (const item of timer.rotation.items) {
      const result = resolveChatbotTimerMessage(timer, item, commands);
      if (!result.ok) return { ok: false, timerId: timer.id, itemId: item.id, reason: result.reason };
    }
  }
  return { ok: true };
}

function record(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}
function keysOnly(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).every(key => keys.includes(key));
}
function int(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}
function timestamp(value: unknown): value is number { return int(value, MIN_TIME, MAX_TIME); }
function identifier(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,63}$/u.test(value);
}
function twitchId(value: unknown): value is string { return typeof value === "string" && /^[1-9]\d{0,31}$/u.test(value); }
function minute(value: unknown): value is number { return int(value, 0, 1439); }
function normalizeText(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2000 || /[\p{Cc}\p{Cs}\u2028\u2029]/u.test(value)) return null;
  const text = value.normalize("NFC").trim();
  return text && [...text].length <= 500 ? text : null;
}

type LocalDate = { year: number; month: number; day: number };
function parseDate(value: unknown): LocalDate | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) return null;
  const [year, month, day] = value.split("-").map(Number);
  if (!int(year, 2000, 2100) || !int(month, 1, 12) || !int(day, 1, 31)) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day
    ? { year, month, day } : null;
}

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(zone: unknown): Intl.DateTimeFormat | null {
  if (typeof zone !== "string" || !/^[A-Za-z][A-Za-z0-9_+./-]{0,79}$/u.test(zone)) return null;
  let result = formatters.get(zone);
  if (result) return result;
  try {
    result = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone, calendar: "gregory", numberingSystem: "latn", hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
    });
    // Only a bounded formatter cache; no operational scheduling state lives here.
    if (formatters.size >= 32) formatters.delete(formatters.keys().next().value!);
    formatters.set(zone, result);
    return result;
  } catch { return null; }
}

type LocalClock = LocalDate & { hour: number; minute: number; second: number };
function localClock(at: number, fmt: Intl.DateTimeFormat): LocalClock {
  const values: Record<string, number> = Object.create(null);
  for (const part of fmt.formatToParts(new Date(at))) if (part.type !== "literal") values[part.type] = Number(part.value);
  return { year: values.year, month: values.month, day: values.day, hour: values.hour, minute: values.minute, second: values.second };
}
function asUtc(clock: LocalClock): number {
  return Date.UTC(clock.year, clock.month - 1, clock.day, clock.hour, clock.minute, clock.second);
}
function localDateAt(at: number, fmt: Intl.DateTimeFormat): LocalDate { return localClock(at, fmt); }
function addDays(date: LocalDate, days: number): LocalDate {
  const d = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}
function weekday(date: LocalDate): number { return new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay(); }

/** Resolves a local minute to a real UTC instant, or null for a DST gap/invalid input.
 * The earlier UTC instant is selected if the same local time occurs twice.
 * Sample both sides of any nearby zone transition, then verify every candidate
 * by an exact roundtrip; no guessed offset is ever accepted.
 */
type LocalResolutionCache = { offsets: Map<number, number>; resolved: Map<number, number|null> };
function resolveLocal(date: LocalDate, minuteOfDay: number, fmt: Intl.DateTimeFormat, cache?:LocalResolutionCache): number | null {
  const naive = Date.UTC(date.year, date.month - 1, date.day, Math.floor(minuteOfDay / 60), minuteOfDay % 60);
  if(cache?.resolved.has(naive)) return cache.resolved.get(naive)!;
  const offsets = new Set<number>();
  for (const days of [-2, -1, 0, 1, 2]) {
    const sample = naive + days * DAY_MS;
    let offset=cache?.offsets.get(sample);
    if(offset===undefined){offset=asUtc(localClock(sample, fmt))-sample;cache?.offsets.set(sample,offset);}
    offsets.add(offset);
  }
  let earliest: number | null = null;
  for (const offset of offsets) {
    const candidate = naive - offset;
    if (timestamp(candidate) && asUtc(localClock(candidate, fmt)) === naive && (earliest === null || candidate < earliest)) earliest = candidate;
  }
  cache?.resolved.set(naive,earliest);
  return earliest;
}
export function resolveChatbotLocalMinute(localDate: unknown, minuteOfDay: unknown, timezone: unknown): number | null {
  const date = parseDate(localDate), fmt = formatter(timezone);
  if (!date || !minute(minuteOfDay) || !fmt) return null;
  return resolveLocal(date, minuteOfDay, fmt);
}

function normalizeSchedule(value: unknown): ChatbotTimerSchedule | null {
  if (!record(value)) return null;
  if (value.kind === "interval" && keysOnly(value, ["kind", "anchorAt", "intervalSeconds"]) &&
      timestamp(value.anchorAt) && int(value.intervalSeconds, CHATBOT_TIMER_LIMITS.minIntervalSeconds, CHATBOT_TIMER_LIMITS.maxIntervalSeconds)) {
    return { kind: "interval", anchorAt: value.anchorAt, intervalSeconds: value.intervalSeconds };
  }
  if (value.kind === "weekly" && keysOnly(value, ["kind", "weekdays", "minuteOfDay"]) &&
      Array.isArray(value.weekdays) && value.weekdays.length >= 1 && value.weekdays.length <= 7 &&
      Array.from(value.weekdays).every(day => int(day, 0, 6)) && new Set(value.weekdays).size === value.weekdays.length &&
      minute(value.minuteOfDay)) {
    return { kind: "weekly", weekdays: [...value.weekdays].sort((a, b) => a - b), minuteOfDay: value.minuteOfDay };
  }
  if (value.kind === "once" && keysOnly(value, ["kind", "localDate", "minuteOfDay"]) &&
      typeof value.localDate === "string" && parseDate(value.localDate) && minute(value.minuteOfDay)) {
    return { kind: "once", localDate: value.localDate, minuteOfDay: value.minuteOfDay };
  }
  return null;
}

function normalizeRotation(value: unknown): ChatbotTimerRotation | null {
  if (!record(value) || !keysOnly(value, ["mode", "items"]) ||
      (value.mode !== "sequential" && value.mode !== "random" && value.mode !== "weighted") ||
      !Array.isArray(value.items) || value.items.length < 1 || value.items.length > CHATBOT_TIMER_LIMITS.maxRotationItems) return null;
  const items: ChatbotTimerMessage[] = [], ids = new Set<string>();
  for (const item of value.items) {
    if (!record(item) || !keysOnly(item, ["id", "kind", "value", "weight"]) ||
        !identifier(item.id) || ids.has(item.id) ||
        (item.kind !== "text" && item.kind !== "command" && item.kind !== "action")) return null;
    const reference = item.kind === "command"
      ? typeof item.value === "string" && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/u.test(item.value)
      : identifier(item.value);
    const message = item.kind === "text" ? normalizeText(item.value) : reference ? item.value as string : null;
    if (!message) return null;
    const weight = item.weight === undefined ? 1 : item.weight;
    if (!int(weight, 1, 100) || (value.mode !== "weighted" && weight !== 1)) return null;
    items.push({ id: item.id, kind: item.kind, value: message, weight });
    ids.add(item.id);
  }
  return { mode: value.mode, items };
}

/** Strict, roundtrippable config normalization. No client-supplied runtime counters,
 * leases, site/owner identity, next_due_at, or provider URLs are accepted here. */
export function normalizeChatbotTimer(value: unknown): ChatbotTimer | null {
  if (!record(value) || !keysOnly(value, [
    "id", "revision", "enabled", "timezone", "schedule", "startAt", "endAt", "livePolicy", "channelId",
    "gameIds", "titleEquals", "quietHours", "activity", "cooldownSeconds", "maxLatenessSeconds", "priority", "rotation",
  ]) || !identifier(value.id) || !int(value.revision, 1, 2_147_483_647) || typeof value.enabled !== "boolean" ||
    typeof value.timezone !== "string" || !formatter(value.timezone)) return null;
  const schedule = normalizeSchedule(value.schedule), rotation = normalizeRotation(value.rotation);
  if (!schedule || !rotation) return null;
  const [startAt, endAt] = [value.startAt ?? null, value.endAt ?? null];
  if ((startAt !== null && !timestamp(startAt)) || (endAt !== null && !timestamp(endAt)) ||
      (startAt !== null && endAt !== null && startAt >= endAt)) return null;
  const livePolicy = value.livePolicy === undefined ? "always" : value.livePolicy;
  if (livePolicy !== "always" && livePolicy !== "live-only" && livePolicy !== "offline-only") return null;
  const channelId = value.channelId ?? null;
  if (channelId !== null && !twitchId(channelId)) return null;
  const gameIds = value.gameIds === undefined ? [] : value.gameIds;
  if (!Array.isArray(gameIds) || gameIds.length > 16 || !Array.from(gameIds).every(twitchId) || new Set(gameIds).size !== gameIds.length) return null;
  const titleEquals=value.titleEquals===undefined?undefined:exactChatbotStreamTitle(value.titleEquals);
  if(titleEquals===null)return null;
  let quietHours: ChatbotTimer["quietHours"] = null;
  if (value.quietHours != null) {
    const q = value.quietHours;
    if (!record(q) || !keysOnly(q, ["startMinute", "endMinute"]) || !minute(q.startMinute) || !minute(q.endMinute) || q.startMinute === q.endMinute) return null;
    quietHours = { startMinute: q.startMinute, endMinute: q.endMinute };
  }
  let activity: ChatbotTimer["activity"] = null;
  if (value.activity != null) {
    const a = value.activity;
    if (!record(a) || !keysOnly(a, ["windowSeconds", "minMessages", "minContributors"]) ||
        !int(a.windowSeconds, 60, CHATBOT_TIMER_LIMITS.maxActivityWindowSeconds) ||
        !int(a.minMessages, 0, 10_000) || !int(a.minContributors, 0, 10_000)) return null;
    if (a.minMessages > 0 || a.minContributors > 0) activity = { windowSeconds: a.windowSeconds, minMessages: a.minMessages, minContributors: a.minContributors };
  }
  const cooldownSeconds = value.cooldownSeconds === undefined ? 0 : value.cooldownSeconds;
  const maxLatenessSeconds = value.maxLatenessSeconds === undefined ? 180 : value.maxLatenessSeconds;
  const priority = value.priority === undefined ? 0 : value.priority;
  if (!int(cooldownSeconds, 0, CHATBOT_TIMER_LIMITS.maxIntervalSeconds) ||
      !int(maxLatenessSeconds, 0, CHATBOT_TIMER_LIMITS.maxLatenessSeconds) || !int(priority, 0, 100)) return null;
  return { id: value.id, revision: value.revision, enabled: value.enabled, timezone: value.timezone, schedule, startAt, endAt,
    livePolicy, channelId, gameIds: [...gameIds], ...(titleEquals!==undefined?{titleEquals}:{}), quietHours, activity, cooldownSeconds, maxLatenessSeconds, priority, rotation };
}

function occurrence(time: number): ChatbotTimerOccurrence { return { scheduledAt: time, occurrenceKey: `occ-${time}` }; }
function within(timer: ChatbotTimer, time: number): boolean {
  return timestamp(time) && (timer.startAt === null || timer.startAt <= time) && (timer.endAt === null || time < timer.endAt);
}

function findOccurrence(timer: ChatbotTimer, bound: number, direction: "next" | "latest", cache?:LocalResolutionCache): ChatbotTimerOccurrence | null {
  const next = direction === "next";
  // Next is exclusive, latest is inclusive. A configured startAt is inclusive;
  // endAt is exclusive.
  const edge = next ? Math.max(bound + 1, timer.startAt ?? MIN_TIME) : Math.min(bound, timer.endAt === null ? MAX_TIME : timer.endAt - 1);
  if (!timestamp(edge) || (next && timer.endAt !== null && edge >= timer.endAt) ||
      (!next && timer.startAt !== null && edge < timer.startAt)) return null;
  const schedule = timer.schedule;
  if (schedule.kind === "interval") {
    const step = schedule.intervalSeconds * 1000;
    let n = next ? Math.ceil((edge - schedule.anchorAt) / step) : Math.floor((edge - schedule.anchorAt) / step);
    if (next) n = Math.max(0, n);
    if (n < 0) return null;
    const t = schedule.anchorAt + n * step;
    return within(timer, t) ? occurrence(t) : null;
  }
  const fmt = formatter(timer.timezone)!;
  if (schedule.kind === "once") {
    const t = resolveLocal(parseDate(schedule.localDate)!, schedule.minuteOfDay, fmt,cache);
    return t !== null && within(timer, t) && (next ? t >= edge : t <= edge) ? occurrence(t) : null;
  }
  // With at least one weekday selected, a valid occurrence is within 2 weeks
  // even when a spring-forward gap removes this week's selected minute.
  const day = localDateAt(edge, fmt);
  for (let i = 0; i <= 14; i++) {
    const date = addDays(day, next ? i : -i);
    if (!schedule.weekdays.includes(weekday(date))) continue;
    const t = resolveLocal(date, schedule.minuteOfDay, fmt,cache);
    if (t !== null && within(timer, t) && (next ? t >= edge : t <= edge)) return occurrence(t);
  }
  return null;
}

/** Returns the next scheduled UTC occurrence strictly after the supplied instant. */
export function nextChatbotTimerOccurrence(timer: ChatbotTimer, afterMs: number): ChatbotTimerOccurrence | null {
  const normalized = normalizeChatbotTimer(timer);
  return normalized && timestamp(afterMs) ? findOccurrence(normalized, afterMs, "next") : null;
}
/** Returns only the newest scheduled occurrence at or before now; no backfill list. */
export function latestChatbotTimerOccurrence(timer: ChatbotTimer, nowMs: number): ChatbotTimerOccurrence | null {
  const normalized = normalizeChatbotTimer(timer);
  return normalized && timestamp(nowMs) ? findOccurrence(normalized, nowMs, "latest") : null;
}

export function selectChatbotTimerMessage(
  timer: ChatbotTimer, state?: ChatbotTimerRotationState | null, random?: number,
): { message: ChatbotTimerMessage; nextRotationState: ChatbotTimerRotationState } | null {
  const normalized = normalizeChatbotTimer(timer);
  if (!normalized) return null;
  return selectRotation(normalized, state, random);
}
function selectRotation(timer: ChatbotTimer, state?: ChatbotTimerRotationState | null, random?: number): {
  message: ChatbotTimerMessage; nextRotationState: ChatbotTimerRotationState;
} | null {
  const { mode, items } = timer.rotation;
  let lastId: string | null = null, usedIds: string[] = [];
  if (state != null) {
    if (!record(state) || !keysOnly(state, ["revision", "lastId", "usedIds"]) || !int(state.revision, 1, 2_147_483_647) ||
        (state.lastId !== null && !identifier(state.lastId)) || !Array.isArray(state.usedIds) ||
        state.usedIds.length > CHATBOT_TIMER_LIMITS.maxRotationItems || !Array.from(state.usedIds).every(identifier) ||
        new Set(state.usedIds).size !== state.usedIds.length) return null;
    if (state.revision === timer.revision) {
      if ((state.lastId !== null && !items.some(item => item.id === state.lastId)) ||
          state.usedIds.some(id => !items.some(item => item.id === id))) return null;
      lastId = state.lastId;
      usedIds = [...state.usedIds];
    }
  }
  let selected: ChatbotTimerMessage;
  if (mode === "sequential") {
    selected = items[(items.findIndex(i => i.id === lastId) + 1) % items.length];
    usedIds = [];
  } else {
    if (typeof random !== "number" || !Number.isFinite(random) || random < 0 || random >= 1) return null;
    if (mode === "weighted") {
      let target = random * items.reduce((sum, i) => sum + i.weight, 0);
      selected = items[items.length - 1];
      for (const i of items) {
        target -= i.weight;
        if (target < 0) { selected = i; break; }
      }
      usedIds = [];
    } else {
      let pool = items.filter(i => !usedIds.includes(i.id));
      if (!pool.length) {
        // Start a new cycle. Avoid an immediate repeat across cycles too, as
        // long as there is more than one item.
        usedIds = [];
        pool = items.length > 1 ? items.filter(i => i.id !== lastId) : items;
      }
      selected = pool[Math.floor(random * pool.length)];
      usedIds.push(selected.id);
    }
  }
  return { message: { ...selected }, nextRotationState: { revision: timer.revision, lastId: selected.id, usedIds } };
}

function inQuietHours(timer: ChatbotTimer, at: number): boolean {
  if (!timer.quietHours) return false;
  const clock = localClock(at, formatter(timer.timezone)!);
  const m = clock.hour * 60 + clock.minute;
  const { startMinute, endMinute } = timer.quietHours;
  return startMinute < endMinute ? m >= startMinute && m < endMinute : m >= startMinute || m < endMinute;
}

/** Pure preflight decision. A run result is NOT permission to send; the
 * persistence layer must claim the occurrence and revalidate runtime gates.
 * Caller stores nextRotationState only on positively confirmed success. */
export function decideChatbotTimerRun(timer: ChatbotTimer, ctx: ChatbotTimerRunContext): ChatbotTimerDecision {
  const normalized = normalizeChatbotTimer(timer);
  if (!normalized || !record(ctx) || !timestamp(ctx.now)) {
    return { decision: "skip", reason: "invalid-context", occurrence: null, nextDueAt: null, latenessSeconds: null, priority: 0 };
  }
  const t = normalized;
  const due = findOccurrence(t, ctx.now, "latest"), next = findOccurrence(t, ctx.now, "next");
  const info = {
    occurrence: due, nextDueAt: next?.scheduledAt ?? null,
    latenessSeconds: due ? Math.floor((ctx.now - due.scheduledAt) / 1000) : null,
    priority: t.priority,
  };
  const skip = (reason: ChatbotTimerSkipReason): ChatbotTimerDecision => ({ ...info, decision: "skip", reason });
  if (!t.enabled) return skip("disabled");
  if (ctx.killSwitch !== false) return skip("paused");
  if (ctx.activeRevision !== t.revision) return skip("revision-mismatch");
  if (!twitchId(ctx.channelId) || (t.channelId !== null && t.channelId !== ctx.channelId)) return skip("channel-mismatch");
  if (t.startAt !== null && ctx.now < t.startAt) return skip("before-start");
  if (t.endAt !== null && ctx.now >= t.endAt) return skip("ended");
  if (!due) return skip("not-due");
  if (ctx.lastProcessedScheduledAt != null) {
    if (!timestamp(ctx.lastProcessedScheduledAt)) return skip("invalid-context");
    if (ctx.lastProcessedScheduledAt >= due.scheduledAt) return skip("already-processed");
  }
  if (info.latenessSeconds === null || ctx.now - due.scheduledAt > t.maxLatenessSeconds * 1000) return skip("stale-occurrence");
  if (inQuietHours(t, ctx.now) || inQuietHours(t, due.scheduledAt)) return skip("quiet-hours");
  if (t.gameIds.length && t.livePolicy === "offline-only") return skip("game-offline-conflict");
  if (t.titleEquals!==undefined && t.livePolicy==="offline-only") return skip("title-offline-conflict");
  if (t.livePolicy === "live-only" && ctx.liveState !== "live") return skip("live-required");
  if (t.livePolicy === "offline-only" && ctx.liveState !== "offline") return skip("offline-required");
  if (t.gameIds.length) {
    if (ctx.liveState !== "live" || !twitchId(ctx.gameId)) return skip("game-unavailable");
    if (!t.gameIds.includes(ctx.gameId)) return skip("game-mismatch");
  }
  if(t.titleEquals!==undefined){
    const title=exactChatbotStreamTitle(ctx.titleExact);
    if(ctx.liveState!=="live"||title===null)return skip("title-unavailable");
    if(title!==t.titleEquals)return skip("title-mismatch");
  }
  if (t.activity) {
    const a = ctx.activity;
    if (!record(a) || !timestamp(a.observedAt) || a.observedAt > ctx.now ||
        ctx.now - a.observedAt > Math.min(t.activity.windowSeconds, CHATBOT_TIMER_LIMITS.maxActivityAgeSeconds) * 1000 ||
        a.windowSeconds !== t.activity.windowSeconds || !int(a.messageCount, 0, 1_000_000) ||
        !int(a.distinctContributors, 0, 1_000_000) || a.distinctContributors > a.messageCount) return skip("activity-unavailable");
    if (a.messageCount < t.activity.minMessages) return skip("insufficient-messages");
    if (a.distinctContributors < t.activity.minContributors) return skip("insufficient-contributors");
  }
  if (ctx.lastSuccessAt != null) {
    if (!timestamp(ctx.lastSuccessAt) || ctx.lastSuccessAt > ctx.now) return skip("invalid-context");
    if (ctx.now - ctx.lastSuccessAt < t.cooldownSeconds * 1000) return skip("cooldown");
    // Prevent repeated scheduling even with a missing occurrence ledger marker.
    if (ctx.lastSuccessAt >= due.scheduledAt) return skip("already-processed");
  }
  if (ctx.rateLimitUntil != null) {
    if (!timestamp(ctx.rateLimitUntil)) return skip("invalid-context");
    if (ctx.rateLimitUntil > ctx.now) return skip("rate-limited");
  }
  if (!int(ctx.remainingMessages, 0, 1_000_000)) return skip("budget-unavailable");
  if (ctx.remainingMessages === 0) return skip("budget-exhausted");
  const selected = selectRotation(t, ctx.rotationState, ctx.random);
  if (!selected) return skip("invalid-rotation");
  return { ...info, occurrence: due, decision: "run", ...selected };
}

/** A bounded agenda of configured future instants, not a send schedule.
 * Runtime uses a durable claim, per-site spacing, eligibility, cron and budget;
 * previewing one draft must not read any of those or observe Twitch. */
export const CHATBOT_MANAGED_TIMER_SPACING_MS = 50_000;
const PREVIEW_DAYS = 7, PREVIEW_PER_TIMER = 4, PREVIEW_MAX_TIMERS = 30, PREVIEW_CALENDAR_PAGE_SIZE = 10;
export type ChatbotTimerPreviewCondition = "disabled" | "quiet-hours" | "live-required" | "offline-required" |
  "game-offline-conflict" | "game-unavailable" | "title-offline-conflict" | "title-unavailable" | "activity-unavailable";
export type ChatbotTimerSchedulePreview = { ok: false; reason: "invalid-context" | "invalid-timers" } | {
  ok: true; simulationOnly: true; generatedAt: number; horizonUntil: number;
  perTimerLimit: number; spacingSeconds: number; liveSample: ChatbotTimerRunContext["liveState"];
  calendarPage: number; calendarPageCount: number; calendarPageSize: number; calendarTotal: number; collisionComplete: boolean;
  timers: {
    id: string; enabled: boolean; timezone: string; scheduleKind: ChatbotTimerSchedule["kind"];
    livePolicy: ChatbotTimer["livePolicy"]; activity: ChatbotTimer["activity"]; cooldownSeconds: number;
    maxLatenessSeconds: number; nextOutsideHorizon: number | null; hasMore: boolean;
    emptyReason: "dst-gap" | "no-future-occurrence" | "outside-horizon" | "calendar-page-excluded" | null;
    occurrences: { at: number; conditions: ChatbotTimerPreviewCondition[]; sameTime: number; nearby: number; peerIds: string[] }[];
  }[];
};

export function previewChatbotTimerSchedule(raw: readonly ChatbotTimer[], now: number,
  liveSample: ChatbotTimerRunContext["liveState"], calendarPage=0): ChatbotTimerSchedulePreview {
  if (!timestamp(now) || !["live", "offline", "unknown"].includes(liveSample) || !int(calendarPage,0,2)) return { ok:false, reason:"invalid-context" };
  if (!Array.isArray(raw) || raw.length > PREVIEW_MAX_TIMERS) return { ok:false, reason:"invalid-timers" };
  const normalized = Array.from(raw, normalizeChatbotTimer);
  if (normalized.some(t => !t) || new Set(normalized.map(t => t?.id)).size !== normalized.length) return { ok:false, reason:"invalid-timers" };
  const timers = normalized as ChatbotTimer[], end = Math.min(MAX_TIME, now + PREVIEW_DAYS * DAY_MS);
  const nearEnd = Math.min(MAX_TIME, end + CHATBOT_MANAGED_TIMER_SPACING_MS);
  // The request only resolves up to ten calendar timers to constrain Intl
  // work on a Worker. All interval timers remain visible on every page.
  const calendarTimers=timers.filter(t=>t.schedule.kind!=="interval");
  const calendarPageCount=Math.max(1,Math.ceil(calendarTimers.length/PREVIEW_CALENDAR_PAGE_SIZE));
  if(calendarPage>=calendarPageCount)return {ok:false,reason:"invalid-context"};
  const selected=new Set(calendarTimers.slice(calendarPage*PREVIEW_CALENDAR_PAGE_SIZE,(calendarPage+1)*PREVIEW_CALENDAR_PAGE_SIZE).map(t=>t.id));
  const inspected=timers.filter(t=>t.schedule.kind==="interval"||selected.has(t.id));
  // Calendar modes have at most one scheduled instant per local day. Keep a
  // bounded full calendar window for collision checks, even when only the
  // first four slots are displayed. Interval collisions are O(1) arithmetic
  // against the same normalized calendar; never enumerate a week's minutes.
  const calendar = new Map<string, {slots:number[];nextAfterWindow:number|null}>();
  const calendarsByZone=new Map<string,LocalResolutionCache>();
  for (const t of inspected) {
    if (t.schedule.kind === "interval") continue;
    const slots:number[] = [];
    let cache=calendarsByZone.get(t.timezone);
    if(!cache){cache={offsets:new Map(),resolved:new Map()};calendarsByZone.set(t.timezone,cache);}
    let bound = now, nextAfterWindow:number|null=null;
    for (let i=0; i<10; i++) {
      const next = findOccurrence(t,bound,"next",cache);
      if (!next) break;
      if (next.scheduledAt > nearEnd) { nextAfterWindow=next.scheduledAt;break; }
      slots.push(next.scheduledAt);bound=next.scheduledAt;
    }
    calendar.set(t.id,{slots,nextAfterWindow});
  }
  function conditions(t:ChatbotTimer,at:number):ChatbotTimerPreviewCondition[] {
    const reasons:ChatbotTimerPreviewCondition[]=[];
    if (!t.enabled) reasons.push("disabled");
    if (inQuietHours(t,at)) reasons.push("quiet-hours");
    if (t.livePolicy==="live-only" && liveSample!=="live") reasons.push("live-required");
    if (t.livePolicy==="offline-only" && liveSample!=="offline") reasons.push("offline-required");
    if (t.gameIds.length) reasons.push(t.livePolicy==="offline-only"?"game-offline-conflict":"game-unavailable");
    if (t.titleEquals!==undefined) reasons.push(t.livePolicy==="offline-only"?"title-offline-conflict":"title-unavailable");
    if (t.activity) reasons.push("activity-unavailable");
    return reasons;
  }
  function collision(t:ChatbotTimer,at:number) {
    let sameTime=0,nearby=0;const peerIds:string[]=[];
    if(t.enabled) for(const other of inspected) {
      if(other.id===t.id || !other.enabled) continue;
      const gap=CHATBOT_MANAGED_TIMER_SPACING_MS,low=Math.max(now+1,at-gap),high=Math.min(MAX_TIME,at+gap);
      let exact=false,close=false;
      if(other.schedule.kind==="interval") {
        const candidate=findOccurrence(other,at,"latest")?.scheduledAt;
        exact=candidate===at;
        const latest=findOccurrence(other,high,"latest")?.scheduledAt;
        close=latest!==undefined && latest>=low;
      } else {
        const {slots}=calendar.get(other.id)!;exact=slots.includes(at);close=slots.some(x=>x>=low&&x<=high);
      }
      if(exact || close) {if(exact)sameTime++;else nearby++;if(peerIds.length<3)peerIds.push(other.id);}
    }
    return {sameTime,nearby,peerIds};
  }
  return {ok:true,simulationOnly:true,generatedAt:now,horizonUntil:end,perTimerLimit:PREVIEW_PER_TIMER,spacingSeconds:CHATBOT_MANAGED_TIMER_SPACING_MS/1000,liveSample,
    calendarPage,calendarPageCount,calendarPageSize:PREVIEW_CALENDAR_PAGE_SIZE,calendarTotal:calendarTimers.length,collisionComplete:calendarPageCount===1,
    timers:timers.map(t=>{
      const metadata={id:t.id,enabled:t.enabled,timezone:t.timezone,scheduleKind:t.schedule.kind,livePolicy:t.livePolicy,activity:t.activity,cooldownSeconds:t.cooldownSeconds,maxLatenessSeconds:t.maxLatenessSeconds};
      if(t.schedule.kind!=="interval"&&!selected.has(t.id))return {...metadata,nextOutsideHorizon:null,hasMore:false,emptyReason:"calendar-page-excluded",occurrences:[]};
      const occurrences:{at:number;conditions:ChatbotTimerPreviewCondition[];sameTime:number;nearby:number;peerIds:string[]}[]=[];
      let nextAt:number|null=null;
      const append=(at:number)=>occurrences.push({at,conditions:conditions(t,at),...collision(t,at)});
      const cached=calendar.get(t.id);
      if (cached) {
        for (const at of cached.slots) {
          if (at>end || occurrences.length>=PREVIEW_PER_TIMER) { nextAt=at;break; }
          append(at);
        }
        nextAt ??= cached.nextAfterWindow;
      } else {
        nextAt=findOccurrence(t,now,"next")?.scheduledAt??null;
        while(nextAt!==null && nextAt<=end && occurrences.length<PREVIEW_PER_TIMER) {
          append(nextAt);nextAt=findOccurrence(t,nextAt,"next")?.scheduledAt??null;
        }
      }
      const nextOutsideHorizon=nextAt!==null&&nextAt>end?nextAt:null;
      const emptyReason=occurrences.length?null:nextOutsideHorizon!==null?"outside-horizon":
        t.schedule.kind==="once"&&resolveChatbotLocalMinute(t.schedule.localDate,t.schedule.minuteOfDay,t.timezone)===null?"dst-gap":"no-future-occurrence";
      return {...metadata,nextOutsideHorizon,hasMore:nextAt!==null&&nextAt<=end,emptyReason,occurrences};
    })};
}
