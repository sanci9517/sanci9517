// CB-08: minimal, read-only browser-source contract. An OBS page can keep the
// one-time token in its URL fragment and send it as a Bearer header. Never
// support credentials in path/query/cookies and never log requests here.
export const CHATBOT_OVERLAY_EVENT_KINDS = ["raid", "follow", "sub", "cheer", "reward", "milestone", "custom"] as const;
export type ChatbotOverlayEventKind = typeof CHATBOT_OVERLAY_EVENT_KINDS[number];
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

type OverlayEvent = { id: string; kind: ChatbotOverlayEventKind; occurredAtMs: number; expiresAtMs: number };
type OverlayRow = {
  site_id: string; overlay_id: string;
  event_id: string | null; kind: string | null; occurred_at_ms: number | null; expires_at_ms: number | null;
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

// Must be called by a trusted producer, with no arbitrary text, URL, actor,
// Twitch message ID or other provider payload. ID is our independent UUID.
export function createChatbotOverlayEvent(kind: ChatbotOverlayEventKind, now = Date.now(), ttlMs = DEFAULT_EVENT_TTL_MS): OverlayEvent | null {
  if (!validKind(kind) || !safeClock(now) || !validTtl(ttlMs, MAX_EVENT_TTL_MS)) return null;
  return { id: crypto.randomUUID(), kind, occurredAtMs: now, expiresAtMs: now + ttlMs };
}

// Defense in depth: no database row is spread into a public payload; only
// the exact tenant/overlay, bounded kind, local UUID and valid TTL survive.
export function projectChatbotOverlayEvents(rows: readonly unknown[], siteId: string, overlayId: string, now = Date.now()): OverlayEvent[] {
  if (!validId(siteId) || !validId(overlayId) || !safeClock(now) || !Array.isArray(rows)) return [];
  const output: OverlayEvent[] = [], seen = new Set<string>();
  for (const candidate of rows.slice(0, MAX_EVENTS)) {
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) continue;
    const row = candidate as Record<string, unknown>;
    if (row.site_id !== siteId || row.overlay_id !== overlayId ||
        typeof row.event_id !== "string" || !EVENT_ID.test(row.event_id) || seen.has(row.event_id) ||
        !validKind(row.kind) || !safeClock(row.occurred_at_ms) || !safeClock(row.expires_at_ms) ||
        row.occurred_at_ms > now || row.expires_at_ms <= now ||
        !validTtl(row.expires_at_ms - row.occurred_at_ms, MAX_EVENT_TTL_MS)) continue;
    seen.add(row.event_id);
    output.push({ id: row.event_id, kind: row.kind, occurredAtMs: row.occurred_at_ms, expiresAtMs: row.expires_at_ms });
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

export async function readChatbotOverlay(request: Request, db: D1Database, siteId: string, overlayId: string, now = Date.now()): Promise<Response> {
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
    const queried = await db.prepare(`
      SELECT t.site_id,t.overlay_id,e.event_id,e.kind,e.occurred_at_ms,e.expires_at_ms
      FROM chatbot_overlay_tokens t
      LEFT JOIN chatbot_overlay_events e ON e.site_id=t.site_id AND e.overlay_id=t.overlay_id
        AND e.occurred_at_ms<=? AND e.expires_at_ms>? AND e.occurred_at_ms>=?
      WHERE t.site_id=? AND t.overlay_id=? AND t.token_hash=? AND t.enabled=1 AND t.revoked_at_ms IS NULL AND t.expires_at_ms>?
      ORDER BY e.occurred_at_ms DESC,e.event_id DESC LIMIT ?
    `).bind(now, now, now - MAX_EVENT_TTL_MS, siteId, overlayId, hash, now, MAX_EVENTS).all<OverlayRow>();
    if (!queried.success) throw Error("OVERLAY_STORAGE_UNAVAILABLE");
    if (!queried.results.length) return missing();
    return response({ ok: true, events: projectChatbotOverlayEvents(queried.results, siteId, overlayId, now), pollAfterMs: 2000 }, 200);
  } catch {
    // Don't expose SQL errors, hashed credentials, or request details.
    return response({ ok: false, code: "OVERLAY_STORAGE_UNAVAILABLE" }, 503);
  }
}
