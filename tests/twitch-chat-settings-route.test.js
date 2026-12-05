import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { hashSessionToken } from "../src/core/auth/session.ts";
import { encryptTwitchToken } from "../src/core/twitch-crypto.ts";

const SITE = "site-default", ADMIN = "admin", VIEWER = "viewer";
const CLIENT = "chat-route-client", SECRET = "chat-route-secret", ENCRYPTION = "chat-route-encryption";
const ACCESS = "chat-user-token";
function helixSettings(overrides = {}) {
  return {
    broadcaster_id: "12345", moderator_id: "12345", emote_mode: false,
    follower_mode: true, follower_mode_duration: 0, subscriber_mode: false,
    slow_mode: true, slow_mode_wait_time: 30, unique_chat_mode: false,
    non_moderator_chat_delay: true, non_moderator_chat_delay_duration: 4, ...overrides
  };
}

test("chat settings routes enforce site admin, owned broadcaster, scopes, origin, safe audit and no client channel selection", async t => {
  const db = new DatabaseSync(":memory:"); t.after(() => db.close());
  db.exec(`
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
    CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,expires_at TEXT);
    CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT,connected_by_user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,
      access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,scopes_json TEXT,
      access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT);
    CREATE TABLE audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);
    INSERT INTO users VALUES ('admin','admin@test','Admin','admin',1),('viewer','viewer@test','Viewer','viewer',1);
  `);
  const adminHash = await hashSessionToken("admin-cookie"), viewerHash = await hashSessionToken("viewer-cookie");
  db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(adminHash, ADMIN, "2999-01-01T00:00:00Z");
  db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(viewerHash, VIEWER, "2999-01-01T00:00:00Z");
  const encryptedAccess = await encryptTwitchToken(ENCRYPTION, ACCESS), encryptedRefresh = await encryptTwitchToken(ENCRYPTION, "chat-refresh");
  let scopes = [];
  const insertConnection = () => db.prepare(`INSERT OR REPLACE INTO site_twitch_connections VALUES
    ('chat-connection',?,'admin','12345','fixture',?,?,?,?,?,?,'connected',?,CURRENT_TIMESTAMP,NULL,NULL)`)
    .run(SITE, encryptedAccess.ciphertext, encryptedAccess.iv, encryptedRefresh.ciphertext, encryptedRefresh.iv, JSON.stringify(scopes), new Date(Date.now() + 3_600_000).toISOString(), new Date().toISOString());
  insertConnection();
  const env = {
    DB: {
      prepare(sql) {
        const statement = db.prepare(sql); let binds = [];
        return { bind(...values) { binds = values; return this; }, async first() { return statement.get(...binds) ?? null; }, async run() { return statement.run(...binds); } };
      },
      async batch(statements) { return Promise.all(statements.map(statement => statement.run())); }
    }, SITE_MEMBERSHIP_ENFORCEMENT: "disabled", TWITCH_CLIENT_ID: CLIENT,
    TWITCH_CLIENT_SECRET: SECRET, TWITCH_TOKEN_ENCRYPTION_KEY: ENCRYPTION
  };
  const calls = [];
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async (target, init = {}) => {
    const url = new URL(String(target)); calls.push({ url, init });
    if (url.origin !== "https://api.twitch.tv" || !url.pathname.endsWith("/chat/settings")) throw new Error("Unexpected Twitch endpoint");
    if (init.method === "PATCH") {
      const requestBody = JSON.parse(String(init.body));
      return Response.json({ data: [helixSettings({
        emote_mode: requestBody.emote_mode ?? false,
        follower_mode: requestBody.follower_mode ?? true,
        follower_mode_duration: requestBody.follower_mode === false ? null : requestBody.follower_mode_duration ?? 0,
        slow_mode: requestBody.slow_mode ?? true,
        slow_mode_wait_time: requestBody.slow_mode === false ? null : requestBody.slow_mode_wait_time ?? 30,
        non_moderator_chat_delay: requestBody.non_moderator_chat_delay ?? true,
        non_moderator_chat_delay_duration: requestBody.non_moderator_chat_delay === false ? null : requestBody.non_moderator_chat_delay_duration ?? 4
      })] });
    }
    return Response.json({ data: [helixSettings()] });
  };
  t.after(() => { globalThis.fetch = oldFetch; });
  const { socialProviderRoute } = await import("../src/routes/integrations/social.ts");
  const makeRequest = (user, method = "GET", body = null, origin = "https://creator.test", query = "") => new Request(`https://creator.test/api/integrations/twitch/chat-settings${query}`, {
    method, headers: { Cookie: `sanci9517_session=${user}-cookie`, ...(origin ? { Origin: origin } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {})
  });

  assert.equal((await socialProviderRoute(makeRequest(VIEWER), env, "twitch", "chat-settings")).status, 403);
  assert.equal(calls.length, 0, "non-admin site members cannot read channel settings");
  scopes = []; insertConnection();
  assert.equal((await socialProviderRoute(makeRequest(ADMIN), env, "twitch", "chat-settings")).status, 403);
  assert.equal(calls.length, 0, "missing OAuth scope is denied before token use or Helix");
  scopes = ["moderator:read:chat_settings"]; insertConnection();
  const read = await socialProviderRoute(makeRequest(ADMIN, "GET", null, "https://creator.test", "?broadcaster_id=999"), env, "twitch", "chat-settings");
  assert.equal(read.status, 200);
  const payload = await read.json();
  assert.equal(payload.data.settings.followerMode, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url.searchParams.get("broadcaster_id"), "12345", "query cannot select another broadcaster");
  assert.equal(calls[0].url.searchParams.get("moderator_id"), "12345");
  assert.equal(calls[0].init.headers.Authorization, `Bearer ${ACCESS}`);
  assert.doesNotMatch(JSON.stringify(payload), /broadcaster_id|moderator_id|chat-user-token|chat-route-secret/u);

  assert.equal((await socialProviderRoute(makeRequest(ADMIN, "POST", {}), env, "twitch", "chat-settings")).status, 405);
  assert.equal((await socialProviderRoute(makeRequest(ADMIN, "PATCH", { emoteMode: true }, "https://evil.test"), env, "twitch", "chat-settings")).status, 403);
  assert.equal(calls.length, 1, "wrong-origin write never calls Twitch");
  assert.equal((await socialProviderRoute(makeRequest(ADMIN, "PATCH", { emoteMode: true }), env, "twitch", "chat-settings")).status, 403);
  assert.equal(calls.length, 1, "read-only OAuth never enables writes");

  scopes = ["moderator:manage:chat_settings"]; insertConnection();
  const invalid = await socialProviderRoute(makeRequest(ADMIN, "PATCH", { slowMode: true, slowModeWaitTime: 121 }), env, "twitch", "chat-settings");
  assert.equal(invalid.status, 400);
  assert.equal(calls.length, 1, "invalid setting values never call Helix");

  const write = await socialProviderRoute(makeRequest(ADMIN, "PATCH", { emoteMode: true, slowMode: false, privateMessageText: "must not be audited" }), env, "twitch", "chat-settings");
  assert.equal(write.status, 400, "unrecognized fields are rejected as a whole");
  const successfulWrite = await socialProviderRoute(makeRequest(ADMIN, "PATCH", { emoteMode: true, slowMode: false }), env, "twitch", "chat-settings");
  assert.equal(successfulWrite.status, 200);
  assert.deepEqual(JSON.parse(calls.at(-1).init.body), { emote_mode: true, slow_mode: false });
  const audit = db.prepare("SELECT action,metadata_json FROM audit_log ORDER BY rowid DESC LIMIT 1").get();
  assert.equal(audit.action, "integration.twitch.chat_settings.update_requested");
  assert.deepEqual(JSON.parse(audit.metadata_json).changedFields, ["emoteMode", "slowMode"]);
  assert.doesNotMatch(audit.metadata_json, /privateMessageText|must not be audited|true|false/u, "audit records changed field names, never submitted values");
  assert.doesNotMatch(JSON.stringify(await successfulWrite.json()), /broadcaster_id|moderator_id|chat-user-token|privateMessageText/u);
});
