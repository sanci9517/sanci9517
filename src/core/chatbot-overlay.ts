import type {GiveawayPublicProjection} from "./community-giveaway-public";
import type {QuizPublicProjection} from "./community-quiz-public";
import type {PollPublicProjection} from "./community-poll-public";
import {siteMotionPolicy,SITE_MOTION_POLICIES} from '../../public/editor-v2/core/site-motion-policy.js';
import type {CommunitySlotProjection} from "./community-participation";
import type {PointDropOverlayProjection} from "./community-point-drop-runtime";
// CB-08: read-only browser-source contract. An OBS page can keep the
// one-time token in its URL fragment and send it as a Bearer header. Never
// support credentials in path/query/cookies and never log requests here.
export const CHATBOT_OVERLAY_EVENT_KINDS = ["raid", "follow", "sub", "cheer", "reward", "milestone", "custom", "resub", "online", "offline"] as const;
export type ChatbotOverlayEventKind = typeof CHATBOT_OVERLAY_EVENT_KINDS[number];
// Separate synthetic signal; never accepted by the legacy/provider producer.
export const MANAGED_OBS_TEST_KIND = "managed-test" as const;
const TOKEN_FORMAT = /^cbov1_[0-9a-f]{64}$/u;
const HASH_FORMAT = /^[0-9a-f]{64}$/u;
const ID = /^[A-Za-z0-9_-]{1,128}$/u;
const EVENT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;
const MINUTE_MS = 60_000;
const MAX_READS_PER_MINUTE = 30;
const MAX_EVENTS = 20;
const DEFAULT_TOKEN_TTL_MS = 30 * 86400_000;
const MAX_TOKEN_TTL_MS = 90 * 86400_000;
const DEFAULT_EVENT_TTL_MS = 30_000;
const MAX_EVENT_TTL_MS = 300_000;

export type ChatbotOverlaySettings = { sound: "off" | "chime"; tts: boolean; muted: boolean; volume: number; durationMs: number; locale: "hu-HU" | "en-US" };
export const DEFAULT_CHATBOT_OVERLAY_SETTINGS: Readonly<ChatbotOverlaySettings> = Object.freeze({ sound: "off", tts: false, muted: false, volume: 35, durationMs: 5000, locale: "hu-HU" });
export type ChatbotOverlayDetails = { text?: string; amount?: number };
export type OverlayEvent = { id: string; kind: ChatbotOverlayEventKind | typeof MANAGED_OBS_TEST_KIND; occurredAtMs: number; expiresAtMs: number; details?: ChatbotOverlayDetails };
type OverlayRow = {
  site_id: string; overlay_id: string; rate_count?: number; motion_policy?: unknown;
  event_id: string | null; kind: string | null; occurred_at_ms: number | null; expires_at_ms: number | null;
  display_text: string | null; amount: number | null; sound: string | null; tts: number | null; muted: number | null; volume: number | null; duration_ms: number | null; locale: string | null;
};
function safeClock(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER - MAX_TOKEN_TTL_MS;
}
function validTtl(value: unknown, maximum: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1000 && value <= maximum;
}
function validId(value: unknown): value is string { return typeof value === "string" && ID.test(value); }
function validKind(value: unknown): value is ChatbotOverlayEventKind {
  return typeof value === "string" && (CHATBOT_OVERLAY_EVENT_KINDS as readonly string[]).includes(value);
}
function record(raw: unknown): raw is Record<string, unknown> {
  return !!raw && typeof raw === "object" && !Array.isArray(raw);
}
function integerBetween(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}
export function normalizeChatbotOverlaySettings(raw: unknown): ChatbotOverlaySettings | null {
  if (!record(raw) || Object.keys(raw).length !== 6 || !["sound", "tts", "muted", "volume", "durationMs", "locale"].every(k => Object.hasOwn(raw, k)) ||
      (raw.sound !== "off" && raw.sound !== "chime") || typeof raw.tts !== "boolean" || typeof raw.muted !== "boolean" ||
      !integerBetween(raw.volume, 0, 100) || !integerBetween(raw.durationMs, 3000, 10000) || (raw.locale !== "hu-HU" && raw.locale !== "en-US")) return null;
  return { sound: raw.sound, tts: raw.tts, muted: raw.muted, volume: raw.volume, durationMs: raw.durationMs, locale: raw.locale };
}
function settingsFromRow(row: unknown): ChatbotOverlaySettings {
  if (record(row) && (row.tts === 0 || row.tts === 1) && (row.muted === 0 || row.muted === 1)) {
    const settings = normalizeChatbotOverlaySettings({ sound: row.sound, tts: row.tts === 1, muted: row.muted === 1, volume: row.volume, durationMs: row.duration_ms, locale: row.locale });
    if (settings) return settings;
  }
  return { ...DEFAULT_CHATBOT_OVERLAY_SETTINGS };
}
export async function readChatbotOverlaySettings(db: D1Database, siteId: string, overlayId: string): Promise<ChatbotOverlaySettings> {
  if (!validId(siteId) || !validId(overlayId)) throw Error("CHATBOT_OVERLAY_INVALID_SETTINGS");
  const row = await db.prepare(`SELECT sound,tts,muted,volume,duration_ms,locale FROM chatbot_overlay_settings WHERE site_id=? AND overlay_id=?`).bind(siteId, overlayId).first();
  return settingsFromRow(row);
}
export async function writeChatbotOverlaySettings(db: D1Database, siteId: string, overlayId: string, raw: unknown, now = Date.now()): Promise<ChatbotOverlaySettings> {
  const settings = normalizeChatbotOverlaySettings(raw);
  if (!validId(siteId) || !validId(overlayId) || !safeClock(now) || !settings) throw Error("CHATBOT_OVERLAY_INVALID_SETTINGS");
  const result = await db.prepare(`INSERT INTO chatbot_overlay_settings(site_id,overlay_id,sound,tts,muted,volume,duration_ms,locale,updated_at_ms)
    VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(site_id,overlay_id) DO UPDATE SET sound=excluded.sound,tts=excluded.tts,muted=excluded.muted,
    volume=excluded.volume,duration_ms=excluded.duration_ms,locale=excluded.locale,updated_at_ms=excluded.updated_at_ms`
  ).bind(siteId, overlayId, settings.sound, Number(settings.tts), Number(settings.muted), settings.volume, settings.durationMs, settings.locale, now).run();
  if (!result.success || result.meta.changes !== 1) throw Error("CHATBOT_OVERLAY_SETTINGS_UNAVAILABLE");
  return settings;
}
// Only approved producer-authored text and bounded counts, never raw chat or
// provider payloads. Reject markup, URLs, social handles, controls and bidi.
export function normalizeChatbotOverlayDetails(raw: unknown): ChatbotOverlayDetails | null {
  if (!record(raw) || !Object.keys(raw).length || Object.keys(raw).some(k => k !== "text" && k !== "amount")) return null;
  const details: ChatbotOverlayDetails = {};
  if (Object.hasOwn(raw, "text")) {
    if (typeof raw.text !== "string" || raw.text.length > 240 || /[\p{C}\p{Zl}\p{Zp}]/u.test(raw.text)) return null;
    const value = raw.text.normalize("NFC").trim();
    if (!value || Array.from(value).length > 120 || !/^[\p{L}\p{M}\p{N} .,!?:;()'’–…-]+$/u.test(value) || /(?:www\.|(?:[\p{L}\p{N}-]+\.)+[\p{L}]{2,}|https?:)/iu.test(value)) return null;
    details.text = value;
  }
  if (Object.hasOwn(raw, "amount")) {
    if (!integerBetween(raw.amount, 0, 1_000_000_000)) return null;
    details.amount = raw.amount;
  }
  return details;
}
function hex(bytes: Uint8Array): string {
  return Array.from(bytes, v => v.toString(16).padStart(2, "0")).join("");
}

export async function hashChatbotOverlayToken(token: unknown): Promise<string | null> {
  if (typeof token !== "string" || !TOKEN_FORMAT.test(token)) return null;
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token))));
}

// The token is returned ONCE to authorized provisioning UI. Only persist
// tokenHash/expiresAtMs, not token, and leave the new row disabled by default.
export async function createChatbotOverlayToken(now = Date.now(), ttlMs = DEFAULT_TOKEN_TTL_MS): Promise<{ token: string; tokenHash: string; expiresAtMs: number }> {
  if (!safeClock(now) || !validTtl(ttlMs, MAX_TOKEN_TTL_MS)) throw Error("CHATBOT_OVERLAY_INVALID_TTL");
  const token = "cbov1_" + hex(crypto.getRandomValues(new Uint8Array(32)));
  return { token, tokenHash: (await hashChatbotOverlayToken(token))!, expiresAtMs: now + ttlMs };
}

// Trusted producer only; no raw chat, URL, Twitch message ID or other
// provider payload. Details are optional; ID is our independent UUID.
export function createChatbotOverlayEvent(kind: ChatbotOverlayEventKind, now = Date.now(), ttlMs = DEFAULT_EVENT_TTL_MS, details?: ChatbotOverlayDetails): OverlayEvent | null {
  if (!validKind(kind) || !safeClock(now) || !validTtl(ttlMs, MAX_EVENT_TTL_MS)) return null;
  const safeDetails = details === undefined ? undefined : normalizeChatbotOverlayDetails(details);
  if (details !== undefined && !safeDetails) return null;
  return { id: crypto.randomUUID(), kind, occurredAtMs: now, expiresAtMs: now + ttlMs, ...(safeDetails ? { details: safeDetails } : {}) };
}

// Include this optional statement in the same D1 batch as the base event
// INSERT. The composite FK prevents an orphaned or cross-tenant detail.
export function chatbotOverlayDetailsStatement(db: D1Database, siteId: string, overlayId: string, event: OverlayEvent): D1PreparedStatement | null {
  if (!event.details) return null;
  const safe = normalizeChatbotOverlayDetails(event.details);
  if (!safe || !validId(siteId) || !validId(overlayId) || !EVENT_ID.test(event.id)) throw Error("CHATBOT_OVERLAY_INVALID_DETAILS");
  return db.prepare(`INSERT INTO chatbot_overlay_event_details(site_id,overlay_id,event_id,display_text,amount)
    SELECT site_id,overlay_id,event_id,?,? FROM chatbot_overlay_events
    WHERE site_id=? AND overlay_id=? AND event_id=? AND kind=? AND occurred_at_ms=? AND expires_at_ms=?`)
    .bind(safe.text ?? null, safe.amount ?? null, siteId, overlayId, event.id, event.kind, event.occurredAtMs, event.expiresAtMs);
}

// Defense in depth: no database row is spread into a public payload; only
// the exact tenant/overlay, bounded kind, local UUID and valid TTL survive.
export function projectChatbotOverlayEvents(rows: readonly unknown[], siteId: string, overlayId: string, now = Date.now(), allowManagedTest=false): OverlayEvent[] {
  if (!validId(siteId) || !validId(overlayId) || !safeClock(now) || !Array.isArray(rows)) return [];
  const output: OverlayEvent[] = [], seen = new Set<string>();
  for (const candidate of rows.slice(0, MAX_EVENTS)) {
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) continue;
    const row = candidate as Record<string, unknown>;
    if (row.site_id !== siteId || row.overlay_id !== overlayId ||
        typeof row.event_id !== "string" || !EVENT_ID.test(row.event_id) || seen.has(row.event_id) ||
        (!validKind(row.kind) && row.kind!==MANAGED_OBS_TEST_KIND) || !safeClock(row.occurred_at_ms) || !safeClock(row.expires_at_ms) ||
        row.occurred_at_ms > now || row.expires_at_ms <= now ||
        !validTtl(row.expires_at_ms - row.occurred_at_ms, MAX_EVENT_TTL_MS)) continue;
    if(row.kind===MANAGED_OBS_TEST_KIND&&(!allowManagedTest||row.display_text!==null||row.amount!==null||row.expires_at_ms-row.occurred_at_ms!==60_000))continue;
    seen.add(row.event_id);
    const details = normalizeChatbotOverlayDetails({ ...(row.display_text == null ? {} : { text: row.display_text }), ...(row.amount == null ? {} : { amount: row.amount }) });
    output.push({ id: row.event_id, kind: row.kind, occurredAtMs: row.occurred_at_ms, expiresAtMs: row.expires_at_ms, ...(details ? { details } : {}) });
  }
  return output.sort((a, b) => a.occurredAtMs - b.occurredAtMs || a.id.localeCompare(b.id));
}

function response(payload: Record<string, unknown>, status: number, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(payload), { status, headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, private, max-age=0",
    "CDN-Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Vary": "Authorization",
    ...extra
  } });
}
const missing = () => response({ ok: false, code: "OVERLAY_NOT_AVAILABLE" }, 404);
function projectPointDrop(value:unknown):PointDropOverlayProjection|null{
 if(!record(value)||typeof value.command!=="string"||!/^[!?.#$%&*+:-][a-z][a-z0-9_-]{1,23}$/u.test(value.command)||!integerBetween(value.amount,1,100)||!integerBetween(value.maxClaims,1,100)||!integerBetween(value.claimed,0,value.maxClaims as number)||(value.audience!=="viewer"&&value.audience!=="subscriber")||!integerBetween(value.remainingMs,1,600000))return null;
 return {command:value.command,amount:value.amount as number,maxClaims:value.maxClaims as number,claimed:value.claimed as number,audience:value.audience,remainingMs:value.remainingMs as number};
}


export async function readChatbotOverlay(request: Request, db: D1Database, siteId: string, overlayId: string, now = Date.now(), community?:()=>Promise<CommunitySlotProjection|null>, motionSource?:'scoped'|'legacy',pointDrop?:()=>Promise<PointDropOverlayProjection|null>,quiz?:()=>Promise<QuizPublicProjection|null>,giveaway?:()=>Promise<GiveawayPublicProjection|null>,poll?:()=>Promise<PollPublicProjection|null>,mediaOBS?:()=>Promise<{state:string;version:number;expiresInMs:number}|null>,mediaOBSFaster=false,ttsSpeech?:()=>Promise<{grantId:string;grantVersion:number;claimed:boolean;validForMs:number;voiceLocale:string;voiceMatch:string|null;transportVersion?:number;desiredState?:"playing"|"paused"}|null>,subathon?:()=>Promise<{version:number;state:"running"|"paused"|"ended";remainingMs:number;clockVersion:number;expiresInMs:number}|null>,allowManagedTest=false,testReceiptStorageReady?:()=>Promise<boolean>,visual?: (hash:string,now:number)=>Promise<{preset:"compact-contrast"|"large-contrast";validForMs:number}|null>): Promise<Response> {
  const started=Date.now();
  if (request.method !== "GET") return response({ ok: false, code: "METHOD_NOT_ALLOWED" }, 405, { Allow: "GET" });
  // Reject all query parameters, even when valid Authorization is present.
  // The trusted browser HTML should exchange the fragment into the header.
  if (new URL(request.url).search || !validId(siteId) || !validId(overlayId) || !safeClock(now)) return missing();
  const token = /^Bearer (cbov1_[0-9a-f]{64})$/iu.exec(request.headers.get("Authorization") ?? "")?.[1];
  if (!token) return missing();
  try {
    const hash = await hashChatbotOverlayToken(token);
    if (!hash || !HASH_FORMAT.test(hash)) return missing();
    const window = Math.floor(now / MINUTE_MS) * MINUTE_MS;
    // Atomically consume the durable per-token allowance before any event read.
    // The full token hash and tenant are required for every database access.
    const written = await db.prepare(`
      UPDATE chatbot_overlay_tokens
      SET rate_count=CASE WHEN rate_window_start_ms<? THEN 1 ELSE rate_count+1 END,
          rate_window_start_ms=?
      WHERE site_id=? AND overlay_id=? AND token_hash=? AND enabled=1 AND revoked_at_ms IS NULL AND expires_at_ms>?
        AND (rate_window_start_ms<? OR (rate_window_start_ms=? AND rate_count<?))
    `).bind(window, window, siteId, overlayId, hash, now, window, window, MAX_READS_PER_MINUTE).run();
    if (!written.success) throw Error("OVERLAY_STORAGE_UNAVAILABLE");
    if (written.meta.changes !== 1) {
      // Wrong, absent, disabled, expired and revoked token failures have the
      // same response. Only the exact live credential may receive a 429.
      const current = await db.prepare(`
        SELECT 1 AS authorized FROM chatbot_overlay_tokens
        WHERE site_id=? AND overlay_id=? AND token_hash=? AND enabled=1 AND revoked_at_ms IS NULL AND expires_at_ms>?
      `).bind(siteId, overlayId, hash, now).first<{ authorized: number }>();
      if (!current) return missing();
      const retryAfterSeconds = Math.ceil((window + MINUTE_MS - now) / 1000);
      return response({ ok: false, code: "OVERLAY_RATE_LIMITED", retryAfterSeconds }, 429, { "Retry-After": String(retryAfterSeconds) });
    }
    // LEFT JOIN distinguishes a valid overlay with no current events from
    // revoked/disabled credentials. Recheck auth in the data query itself.
    // Reuse the published, site-owned Brand Kit policy in the existing
    // authorized event read. Only a three-value scalar can leave the row;
    // no draft, account preset, settings JSON, extra per-poll query or write.
    const scope=motionSource==='scoped'?'$.presentation':motionSource==='legacy'&&siteId==='site-default'?'$':null;
    const motionJoin=scope==='$.presentation'?"LEFT JOIN site_scoped_settings p ON p.site_id=t.site_id AND p.key='site'":scope==='$'?"LEFT JOIN site_settings p ON p.key='design-system' AND t.site_id='site-default'":'';
    const motionField=scope?`,CASE
      WHEN p.value_json IS NULL THEN 'system'
      WHEN NOT json_valid(p.value_json) THEN 'static'
      WHEN json_type(p.value_json,'${scope}') IS NULL THEN 'system'
      WHEN json_extract(p.value_json,'${scope}.schemaVersion') IS NOT 1 OR json_extract(p.value_json,'${scope}.draft.siteId') IS NOT t.site_id THEN 'static'
      WHEN json_type(p.value_json,'${scope}.published') IS NULL OR json_type(p.value_json,'${scope}.published')='null' THEN 'system'
      WHEN json_extract(p.value_json,'${scope}.published.siteId') IS NOT t.site_id OR json_extract(p.value_json,'${scope}.published.status') IS NOT 'published' THEN 'static'
      ELSE COALESCE(json_extract(p.value_json,'${scope}.published.tokens.motion.policy'),'system') END AS motion_policy`:'';
    const queried = await db.prepare(`
      SELECT t.site_id,t.overlay_id,t.rate_count,e.event_id,e.kind,e.occurred_at_ms,e.expires_at_ms,d.display_text,d.amount,
        s.sound,s.tts,s.muted,s.volume,s.duration_ms,s.locale${motionField}
      FROM chatbot_overlay_tokens t
      LEFT JOIN chatbot_overlay_events e ON e.site_id=t.site_id AND e.overlay_id=t.overlay_id
        AND e.occurred_at_ms<=? AND e.expires_at_ms>? AND e.occurred_at_ms>=?
      LEFT JOIN chatbot_overlay_settings s ON s.site_id=t.site_id AND s.overlay_id=t.overlay_id
      LEFT JOIN chatbot_overlay_event_details d ON d.site_id=e.site_id AND d.overlay_id=e.overlay_id AND d.event_id=e.event_id
      ${motionJoin}
      WHERE t.site_id=? AND t.overlay_id=? AND t.token_hash=? AND t.enabled=1 AND t.revoked_at_ms IS NULL AND t.expires_at_ms>?
      ORDER BY e.occurred_at_ms DESC,e.event_id DESC LIMIT ?
    `).bind(now, now, now - MAX_EVENT_TTL_MS, siteId, overlayId, hash, now, MAX_EVENTS).all<OverlayRow>();
    if (!queried.success) throw Error("OVERLAY_STORAGE_UNAVAILABLE");
    if (!queried.results.length) return missing();
    const sample=queried.results[0].rate_count;
    const communitySnapshot=community&&typeof sample==="number"&&(sample===1||sample===11||sample===21)?{community:await community().catch(()=>null)}:{};
    // Point-drop consent is independent of ordinary community state. Sample
    // at most six times per minute, after the token's durable allowance.
    const sampled=pointDrop&&typeof sample==="number"&&[1,6,11,16,21,26].includes(sample);
    const pointDropSnapshot=sampled?{pointDrop:projectPointDrop(await pointDrop().catch(()=>null))}:{};
    const quizSampled=quiz&&typeof sample==="number"&&[1,6,11,16,21,26].includes(sample);
    const quizSnapshot=quizSampled?{quiz:await quiz().catch(()=>null)}:{};
    const pollSampled=poll&&typeof sample==="number"&&[1,6,11,16,21,26].includes(sample);
    const pollSnapshot=pollSampled?{poll:await poll().catch(()=>null)}:{};
    const mediaOBSSampled=mediaOBS&&typeof sample==="number"&&(mediaOBSFaster?sample%2===1:[1,6,11,16,21,26].includes(sample));
    const mediaOBSSnapshot=mediaOBSSampled?{mediaOBS:await mediaOBS().catch(()=>null)}:{};
    const ttsSampled=ttsSpeech&&typeof sample==="number"&&sample%2===1;
    const ttsSnapshot=ttsSampled?{ttsSpeech:await ttsSpeech().catch(()=>null)}:{};
    const subathonSampled=subathon&&typeof sample==="number"&&[1,6,11,16,21,26].includes(sample);
    const subathonSnapshot=subathonSampled?{subathon:await subathon().catch(()=>null)}:{};
    const giveawaySampled=giveaway&&typeof sample==="number"&&[1,6,11,16,21,26].includes(sample);
    const giveawaySnapshot=giveawaySampled?{giveawayResult:await giveaway().catch(()=>null)}:{};
    const visualSampled=visual&&typeof sample==="number"&&[1,6,11,16,21,26].includes(sample);
    const visualSnapshot=visualSampled?{visual:await visual(hash,now+Math.max(0,Date.now()-started)).catch(()=>null)}:{};
    if(sampled||quizSampled||giveawaySampled||pollSampled||mediaOBSSampled||ttsSampled||subathonSampled||visualSampled){
      const current=await db.prepare("SELECT 1 AS authorized FROM chatbot_overlay_tokens WHERE site_id=? AND overlay_id=? AND token_hash=? AND enabled=1 AND revoked_at_ms IS NULL AND expires_at_ms>?").bind(siteId,overlayId,hash,now+Math.max(0,Date.now()-started)).first<{authorized:number}>();
      if(!current)return missing();
    }
    const rawPolicy=queried.results[0].motion_policy;
    const motion=scope?{motionPolicy:typeof rawPolicy==='string'&&Object.hasOwn(SITE_MOTION_POLICIES,rawPolicy)?siteMotionPolicy({motion:{policy:rawPolicy}}):'static'}:{};
    const events=projectChatbotOverlayEvents(queried.results,siteId,overlayId,now,allowManagedTest);
    const testReceipt=events.some(e=>e.kind===MANAGED_OBS_TEST_KIND)&&testReceiptStorageReady&&await testReceiptStorageReady().catch(()=>false);
    if(testReceipt){const current=await db.prepare("SELECT 1 AS authorized FROM chatbot_overlay_tokens WHERE site_id=? AND overlay_id=? AND token_hash=? AND enabled=1 AND revoked_at_ms IS NULL AND expires_at_ms>?").bind(siteId,overlayId,hash,now+Math.max(0,Date.now()-started)).first<{authorized:number}>();if(!current)return missing();}
    return response({ ...communitySnapshot, ...pointDropSnapshot, ...quizSnapshot, ...giveawaySnapshot, ...pollSnapshot, ...mediaOBSSnapshot, ...ttsSnapshot, ...subathonSnapshot, ...visualSnapshot, ...motion, ok: true, events: testReceipt?events.map(e=>e.kind===MANAGED_OBS_TEST_KIND?{...e,displayReceipt:true}:e):events, pollAfterMs: 2000, settings: settingsFromRow(queried.results[0]) }, 200);
  } catch {
    // Don't expose SQL errors, hashed credentials, or request details.
    return response({ ok: false, code: "OVERLAY_STORAGE_UNAVAILABLE" }, 503);
  }
}
