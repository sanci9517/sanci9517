import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import {
  createChatbotOverlayToken, hashChatbotOverlayToken, createChatbotOverlayEvent, projectChatbotOverlayEvents, readChatbotOverlay
} from "../src/core/chatbot-overlay.ts";

const NOW = Math.floor(Date.parse("2026-12-06T15:00:00Z") / 60000) * 60000;
const SITE = "site-alpha", OVERLAY = "stream-overlay";
function fixture(t) {
  const sql = new DatabaseSync(":memory:"); t.after(() => sql.close());
  sql.exec(`
    CREATE TABLE chatbot_overlay_tokens(
      site_id TEXT NOT NULL, overlay_id TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE,
      enabled INTEGER NOT NULL DEFAULT 0, expires_at_ms INTEGER NOT NULL, revoked_at_ms INTEGER,
      rate_window_start_ms INTEGER NOT NULL DEFAULT 0, rate_count INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY(site_id,overlay_id)
    );
    CREATE TABLE chatbot_overlay_events(
      site_id TEXT NOT NULL, overlay_id TEXT NOT NULL, event_id TEXT NOT NULL,
      kind TEXT NOT NULL, occurred_at_ms INTEGER NOT NULL, expires_at_ms INTEGER NOT NULL,
      PRIMARY KEY(site_id,overlay_id,event_id)
    );
    CREATE INDEX overlay_event_lookup ON chatbot_overlay_events(site_id,overlay_id,occurred_at_ms,event_id);
  `);
  const db = { prepare(query) {
    const statement = sql.prepare(query); let params = [];
    return {
      bind(...values) { params = values; return this; },
      async run() { return { success: true, meta: { changes: Number(statement.run(...params).changes) } }; },
      async all() { return { success: true, results: statement.all(...params) }; },
      async first() { return statement.get(...params) ?? null; }
    };
  } };
  const provision = async (site = SITE, overlay = OVERLAY) => {
    const result = await createChatbotOverlayToken(NOW);
    sql.prepare("INSERT INTO chatbot_overlay_tokens(site_id,overlay_id,token_hash,expires_at_ms) VALUES(?,?,?,?)").run(site, overlay, result.tokenHash, result.expiresAtMs);
    return result;
  };
  const enable = (site = SITE, overlay = OVERLAY) => sql.prepare("UPDATE chatbot_overlay_tokens SET enabled=1 WHERE site_id=? AND overlay_id=?").run(site, overlay);
  const event = (kind = "sub", time = NOW, ttl = 30000, site = SITE, overlay = OVERLAY) => {
    const row = createChatbotOverlayEvent(kind, time, ttl);
    sql.prepare("INSERT INTO chatbot_overlay_events VALUES(?,?,?,?,?,?)").run(site, overlay, row.id, row.kind, row.occurredAtMs, row.expiresAtMs);
    return row;
  };
  return { sql, db, provision, enable, event };
}
function request(token, method = "GET", suffix = "", authOverride) {
  return new Request("https://example.test/overlay/site-alpha/stream-overlay" + suffix, {
    method, headers: authOverride === undefined ? token ? { Authorization: "Bearer " + token } : {} : authOverride
  });
}
const read = (db, token, site = SITE, overlay = OVERLAY, now = NOW) => readChatbotOverlay(request(token), db, site, overlay, now);

test("generates independent 256-bit token, persistable hash, bounded expiration and local event IDs", async () => {
  const first = await createChatbotOverlayToken(NOW);
  const second = await createChatbotOverlayToken(NOW);
  assert.match(first.token, /^cbov1_[0-9a-f]{64}$/);
  assert.notEqual(first.token, second.token);
  assert.notEqual(first.token, first.tokenHash);
  assert.equal(first.tokenHash, createHash("sha256").update(first.token).digest("hex"));
  assert.equal(await hashChatbotOverlayToken(first.token), first.tokenHash);
  assert.equal(await hashChatbotOverlayToken(first.token + "x"), null);
  assert.equal(await hashChatbotOverlayToken("guess"), null);
  assert.equal(first.expiresAtMs - NOW, 30 * 86400000);
  await assert.rejects(createChatbotOverlayToken(NOW, 90 * 86400000 + 1), /INVALID_TTL/);
  const event = createChatbotOverlayEvent("follow", NOW);
  assert.match(event.id, /^[0-9a-f-]{36}$/);
  assert.notEqual(event.id, createChatbotOverlayEvent("follow", NOW).id);
  assert.deepEqual(Object.keys(event), ["id", "kind", "occurredAtMs", "expiresAtMs"]);
  assert.equal(createChatbotOverlayEvent("untrusted-kind", NOW), null);
  assert.equal(createChatbotOverlayEvent("custom", NOW, 300001), null);
});
test("projection filters tenants, provider IDs, unsupported event types, expired/future rows, duplicates and extra fields", () => {
  const event = createChatbotOverlayEvent("follow", NOW - 1000);
  const row = { site_id: SITE, overlay_id: OVERLAY, event_id: event.id, kind: event.kind,
    occurred_at_ms: event.occurredAtMs, expires_at_ms: event.expiresAtMs,
    twitch_user_id: "7654321", message: "private-message", display_name: "private-name", token_hash: "private-hash" };
  const rows = [
    null, { ...row, site_id: "site-other" }, { ...row, overlay_id: "other" },
    { ...row, event_id: "7654321" }, { ...row, kind: "<script>" },
    { ...row, expires_at_ms: NOW }, { ...row, occurred_at_ms: NOW + 1000 },
    { ...row, expires_at_ms: NOW + 300001 }, row, row
  ];
  assert.deepEqual(projectChatbotOverlayEvents(rows, SITE, OVERLAY, NOW), [event]);
  assert.doesNotMatch(JSON.stringify(projectChatbotOverlayEvents(rows, SITE, OVERLAY, NOW)), /private-|7654321|site-alpha|stream-overlay/);
});
test("fresh token disabled by default; valid token reads only its event scope; credentials absent from query and output", async t => {
  const { db, sql, provision, enable, event } = fixture(t);
  const { token, tokenHash } = await provision();
  const other = await provision("site-other");
  const secondOverlay = await provision(SITE, "other");
  assert.equal((await read(db, token)).status, 404);
  enable(); enable("site-other"); enable(SITE, "other");
  const expected = event("sub", NOW - 10);
  event("follow", NOW, 30000, "site-other"); event("milestone", NOW, 30000, SITE, "other");
  event("cheer", NOW - 300000, 30000); event("sub", NOW + 1000);
  const result = await read(db, token);
  assert.equal(result.status, 200);
  assert.match(result.headers.get("Cache-Control"), /no-store/);
  assert.equal(result.headers.get("CDN-Cache-Control"), "no-store");
  assert.equal(result.headers.get("Referrer-Policy"), "no-referrer");
  assert.equal(result.headers.get("Access-Control-Allow-Origin"), null);
  const payload = await result.text();
  assert.deepEqual(JSON.parse(payload), { ok: true, events: [expected], pollAfterMs: 2000 });
  for (const secret of [token, tokenHash, other.token, secondOverlay.token, SITE, OVERLAY]) assert.equal(payload.includes(secret), false);
  assert.equal((await read(db, token, "site-other")).status, 404);
  assert.equal((await read(db, token, SITE, "other")).status, 404);
  assert.equal((await read(db, other.token)).status, 404);
  assert.equal((await readChatbotOverlay(request(undefined, "GET", "?token=" + token), db, SITE, OVERLAY, NOW)).status, 404);
  assert.equal((await readChatbotOverlay(request(token, "GET", "?token=" + token), db, SITE, OVERLAY, NOW)).status, 404);
  assert.equal((await readChatbotOverlay(request(token, "POST"), db, SITE, OVERLAY, NOW)).status, 405);
  const stored = sql.prepare("SELECT * FROM chatbot_overlay_tokens WHERE site_id=? AND overlay_id=?").get(SITE, OVERLAY);
  assert.equal(stored.token_hash, tokenHash);
  assert.doesNotMatch(JSON.stringify(stored), new RegExp(token));
});
test("disabled, expired, wrong and revoked tokens are indistinguishable and never return event content", async t => {
  const { db, sql, provision, enable, event } = fixture(t);
  const { token } = await provision();
  event();
  const missing = await read(db, null);
  const absentPayload = await missing.text();
  assert.equal(missing.status, 404);
  for (const trial of ["bad-token", (await createChatbotOverlayToken(NOW)).token, token]) {
    const result = await read(db, trial);
    assert.equal(result.status, 404);
    assert.equal(await result.text(), absentPayload);
  }
  enable();
  const expired = await read(db, token, SITE, OVERLAY, NOW + 30 * 86400000);
  assert.equal(expired.status, 404);
  assert.equal(await expired.text(), absentPayload);
  sql.prepare("UPDATE chatbot_overlay_tokens SET revoked_at_ms=? WHERE site_id=? AND overlay_id=?").run(NOW, SITE, OVERLAY);
  const revoked = await read(db, token);
  assert.equal(revoked.status, 404);
  assert.equal(await revoked.text(), absentPayload);
});
test("durably atomically limits concurrent reads, resets next window, returns latest twenty and stable chronological order", async t => {
  const { db, sql, provision, enable, event } = fixture(t);
  const { token } = await provision();
  enable();
  const events = Array.from({ length: 25 }, (_, i) => event("raid", NOW - 25 + i, 120000));
  const results = await Promise.all(Array.from({ length: 40 }, () => read(db, token)));
  const successful = results.filter(r => r.status === 200), limited = results.filter(r => r.status === 429);
  assert.equal(successful.length, 30);
  assert.equal(limited.length, 10);
  const data = await successful[0].json();
  assert.equal(data.events.length, 20);
  assert.deepEqual(data.events, events.slice(-20));
  assert.equal(limited[0].headers.get("Retry-After"), "60");
  const count = sql.prepare("SELECT rate_count FROM chatbot_overlay_tokens WHERE site_id=? AND overlay_id=?").get(SITE, OVERLAY);
  assert.equal(count.rate_count, 30);
  const next = await read(db, token, SITE, OVERLAY, NOW + 60000);
  assert.equal(next.status, 200);
});
test("valid empty overlay succeeds and failures are sanitized without logging credentials", async t => {
  const { db, provision, enable } = fixture(t);
  const { token } = await provision(); enable();
  assert.deepEqual(await (await read(db, token)).json(), { ok: true, events: [], pollAfterMs: 2000 });
  const result = await read({ prepare() { throw Error("database-failed " + token); } }, token);
  assert.equal(result.status, 503);
  assert.deepEqual(await result.json(), { ok: false, code: "OVERLAY_STORAGE_UNAVAILABLE" });
});
