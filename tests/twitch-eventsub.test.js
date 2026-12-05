import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { hashSessionToken } from "../src/core/auth/session.ts";
import { encryptTwitchToken } from "../src/core/twitch-crypto.ts";
import { readTwitchEventSubSubscriptions } from "../src/core/twitch-eventsub.ts";

const TARGET = "123456789";
const stamp = "2026-12-05T18:00:00Z";
function subscription(id, broadcasterId, overrides = {}) {
  return {
    id, status: "enabled", type: "stream.online", version: "1", condition: { broadcaster_user_id: broadcasterId },
    created_at: stamp, transport: { method: "webhook", callback: "https://secret-callback.invalid/hook", secret: "must-not-be-returned" },
    cost: 1, ...overrides
  };
}

test("EventSub app view filters to the connected broadcaster and projects only non-secret status", async t => {
  const calls = [];
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input)); calls.push({ url, init });
    if (url.hostname === "id.twitch.tv") return Response.json({ access_token: "eventsub-app-token", expires_in: 3600, token_type: "Bearer" });
    if (url.pathname === "/helix/eventsub/subscriptions") {
      if (url.searchParams.get("after") === "opaque-next/+==") return Response.json({
        data: [subscription("sub-2", TARGET, { status: "webhook_callback_verification_pending", transport: { method: "conduit", conduit_id: "private-conduit-id" } })],
        pagination: {}
      });
      return Response.json({
        data: [subscription("sub-1", TARGET), subscription("foreign-sub", "999999999")],
        pagination: { cursor: "opaque-next/+==" }
      });
    }
    throw new Error(`unexpected host ${url.hostname}`);
  };
  t.after(() => { globalThis.fetch = oldFetch; });
  const result = await readTwitchEventSubSubscriptions({ TWITCH_CLIENT_ID: "eventsub-test-client", TWITCH_CLIENT_SECRET: "eventsub-test-secret", broadcasterId: TARGET });
  assert.equal(result.total, 2);
  assert.equal(result.totalCost, 2);
  assert.equal(result.truncated, false);
  assert.equal(result.transportScope, "app_webhook_conduit");
  assert.deepEqual(result.subscriptions.map(item => item.id), ["sub-1", "sub-2"]);
  assert.equal(result.subscriptions[1].status, "webhook_callback_verification_pending");
  assert.equal(result.subscriptions[1].transportMethod, "conduit");
  assert.equal(calls.filter(call => call.url.hostname === "id.twitch.tv").length, 1);
  const helix = calls.filter(call => call.url.hostname === "api.twitch.tv");
  assert.equal(helix.length, 2);
  for (const call of helix) {
    assert.equal(call.init.method, "GET");
    assert.equal(call.init.redirect, "manual");
    assert.equal(call.url.searchParams.get("user_id"), TARGET, "query uses the server-derived broadcaster ID only");
    assert.equal(call.init.headers.Authorization, "Bearer eventsub-app-token");
    assert.equal(call.init.headers["Client-Id"], "eventsub-test-client");
    assert.equal(call.init.body, undefined);
  }
  assert.equal(helix[1].url.searchParams.get("after"), "opaque-next/+==");
  assert.doesNotMatch(JSON.stringify(result), /foreign-sub|999999999|secret-callback|must-not-be-returned|private-conduit-id|eventsub-app-token|eventsub-test-secret/u);
});

test("EventSub parser rejects invalid credentials and malformed subscription rows", async t => {
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async input => {
    const url = new URL(String(input));
    if (url.hostname === "id.twitch.tv") return Response.json({ access_token: "eventsub-loop-app-token", expires_in: 3600, token_type: "bearer" });
    return Response.json({ data: [subscription("bad!", TARGET)], pagination: {} });
  };
  t.after(() => { globalThis.fetch = oldFetch; });
  await assert.rejects(readTwitchEventSubSubscriptions({ TWITCH_CLIENT_ID: "", TWITCH_CLIENT_SECRET: "secret", broadcasterId: TARGET }), { message: "TWITCH_EVENTSUB_INVALID_REQUEST" });
  await assert.rejects(readTwitchEventSubSubscriptions({ TWITCH_CLIENT_ID: "eventsub-loop-client", TWITCH_CLIENT_SECRET: "secret", broadcasterId: TARGET }), { message: "TWITCH_EVENTSUB_INVALID_RESPONSE" });
});

test("EventSub pagination rejects repeated cursors", async t => {
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async input => {
    const url = new URL(String(input));
    if (url.hostname === "id.twitch.tv") return Response.json({ access_token: "eventsub-cursor-app-token", expires_in: 3600, token_type: "bearer" });
    return Response.json({ data: [subscription("repeat-sub", TARGET)], pagination: { cursor: "repeat-cursor" } });
  };
  t.after(() => { globalThis.fetch = oldFetch; });
  await assert.rejects(readTwitchEventSubSubscriptions({ TWITCH_CLIENT_ID: "eventsub-cursor-client", TWITCH_CLIENT_SECRET: "secret", broadcasterId: TARGET }), { message: "TWITCH_EVENTSUB_INVALID_RESPONSE" });
});

test("EventSub Admin route is site-admin-only and cannot select a different broadcaster", async t => {
  const db = new DatabaseSync(":memory:"); t.after(() => db.close());
  db.exec(`
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
    CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,expires_at TEXT);
    CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT,connected_by_user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,
      access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,scopes_json TEXT,
      access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT);
    INSERT INTO users VALUES ('admin','admin@example.test','Admin','admin',1),('viewer','viewer@example.test','Viewer','viewer',1);
  `);
  db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(await hashSessionToken("eventsub-admin-cookie"), "admin", "2999-01-01T00:00:00Z");
  db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(await hashSessionToken("eventsub-viewer-cookie"), "viewer", "2999-01-01T00:00:00Z");
  const encryptedAccess = await encryptTwitchToken("eventsub-encryption-key", "eventsub-stored-user-token");
  const encryptedRefresh = await encryptTwitchToken("eventsub-encryption-key", "eventsub-stored-refresh-token");
  db.prepare(`INSERT INTO site_twitch_connections VALUES
    ('eventsub-connection','site-default','admin',?,'fixture',?,?,?,?,?,'2999-01-01T00:00:00Z','connected',?,CURRENT_TIMESTAMP,NULL,NULL)`)
    .run(TARGET, encryptedAccess.ciphertext, encryptedAccess.iv, encryptedRefresh.ciphertext, encryptedRefresh.iv, JSON.stringify(["channel:manage:schedule"]), stamp);
  const calls = [];
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input)); calls.push({ url, init });
    if (url.hostname === "id.twitch.tv") return Response.json({ access_token: "eventsub-route-app-token", expires_in: 3600, token_type: "bearer" });
    if (url.pathname === "/helix/eventsub/subscriptions") return Response.json({ data: [subscription("sub-route", TARGET)], pagination: {} });
    throw new Error(`unexpected Twitch URL ${url.hostname}`);
  };
  t.after(() => { globalThis.fetch = oldFetch; });
  const env = {
    DB: { prepare(sql) { const statement = db.prepare(sql); let binds = []; return { bind(...values) { binds = values; return this; }, async first() { return statement.get(...binds) ?? null; } }; } },
    SITE_MEMBERSHIP_ENFORCEMENT: "disabled", TWITCH_CLIENT_ID: "eventsub-route-client", TWITCH_CLIENT_SECRET: "eventsub-route-secret", TWITCH_TOKEN_ENCRYPTION_KEY: "eventsub-encryption-key"
  };
  const { socialProviderRoute } = await import("../src/routes/integrations/social.ts");
  const request = user => new Request("https://creator.test/api/integrations/twitch/eventsub?user_id=999999999", { headers: { Cookie: `sanci9517_session=eventsub-${user}-cookie` } });
  const denied = await socialProviderRoute(request("viewer"), env, "twitch", "eventsub");
  assert.equal(denied.status, 403);
  assert.equal(calls.length, 0, "non-admins cannot trigger app-token or Helix calls");
  const result = await socialProviderRoute(request("admin"), env, "twitch", "eventsub");
  assert.equal(result.status, 200);
  const payload = await result.json();
  assert.deepEqual(payload.data.subscriptions.map(item => item.id), ["sub-route"]);
  const helix = calls.find(call => call.url.hostname === "api.twitch.tv");
  assert.equal(helix.url.searchParams.get("user_id"), TARGET, "query string cannot override the server-owned broadcaster filter");
  assert.equal(helix.init.headers.Authorization, "Bearer eventsub-route-app-token");
  assert.doesNotMatch(JSON.stringify(payload), /eventsub-stored-user-token|eventsub-stored-refresh-token|eventsub-route-secret|secret-callback|broadcaster_id|user_id/u);
  const notReadOnly = await socialProviderRoute(new Request("https://creator.test/api/integrations/twitch/eventsub", { method: "DELETE", headers: { Cookie: "sanci9517_session=eventsub-admin-cookie" } }), env, "twitch", "eventsub");
  assert.equal(notReadOnly.status, 405, "this slice can never create or delete Twitch subscriptions");
  assert.equal(calls.filter(call => call.url.hostname === "api.twitch.tv").length, 1);
});
