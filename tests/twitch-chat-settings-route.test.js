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
    CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT);
    INSERT INTO sites VALUES('site-default','active');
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
  const chatterCalls = [];
  const chatMessageCalls = [];
  const announcementCalls = [];
  let announcementResponse = () => new Response(null, { status: 204 });
  let chatMessageResponse = () => Response.json({ data: [{ message_id: "m-123", is_sent: true, drop_reason: null }] });
  const chattersPage = { data: [{ user_id: "9001", user_login: "viewer_one", user_name: "<img src=x onerror=alert(1)>" }], pagination: { cursor: "next/opaque==" }, total: 34 };
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async (target, init = {}) => {
    const url = new URL(String(target));
    if (url.origin !== "https://api.twitch.tv") throw new Error("Unexpected Twitch origin");
    if (url.pathname.endsWith("/chat/chatters")) { chatterCalls.push({ url, init }); return Response.json(chattersPage); }
    if (url.pathname.endsWith("/shared_chat/session")) { assert.equal(url.searchParams.get("broadcaster_id"), "12345"); return Response.json({data:[]}); }
    if (url.pathname.endsWith("/chat/messages")) { chatMessageCalls.push({ url, init }); return chatMessageResponse(); }
    if (url.pathname.endsWith("/chat/announcements")) { announcementCalls.push({ url, init }); return announcementResponse(); }
    calls.push({ url, init });
    if (!url.pathname.endsWith("/chat/settings")) throw new Error("Unexpected Twitch endpoint");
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
  const makeChattersRequest = (user, method = "GET", query = "") => new Request(`https://creator.test/api/integrations/twitch/chatters${query}`, {
    method, headers: { Cookie: `sanci9517_session=${user}-cookie`, Origin: "https://creator.test" }
  });
  const makeChatMessageRequest = (user, body, origin = "https://creator.test") => new Request("https://creator.test/api/integrations/twitch/chat-message", {
    method: "POST", headers: { Cookie: `sanci9517_session=${user}-cookie`, ...(origin ? { Origin: origin } : {}), "Content-Type": "application/json" }, body: JSON.stringify(body)
  });

  assert.equal((await socialProviderRoute(makeRequest(VIEWER), env, "twitch", "chat-settings", "site-default")).status, 403);
  assert.equal(calls.length, 0, "non-admin site members cannot read channel settings");
  scopes = []; insertConnection();
  assert.equal((await socialProviderRoute(makeRequest(ADMIN), env, "twitch", "chat-settings", "site-default")).status, 403);
  assert.equal(calls.length, 0, "missing OAuth scope is denied before token use or Helix");
  assert.equal((await socialProviderRoute(makeChattersRequest(VIEWER), env, "twitch", "chatters", "site-default")).status, 403);
  assert.equal((await socialProviderRoute(makeChattersRequest(ADMIN), env, "twitch", "chatters", "site-default")).status, 403);
  assert.equal(chatterCalls.length, 0, "chatters access requires both site admin and the provider granted read scope");
  scopes = ["moderator:read:chatters"]; insertConnection();
  const chatters = await socialProviderRoute(makeChattersRequest(ADMIN, "GET", "?broadcaster_id=999&moderator_id=888&first=999&after=page%20one%2F%2B"), env, "twitch", "chatters", "site-default");
  assert.equal(chatters.status, 200);
  const chattersPayload = await chatters.json();
  assert.deepEqual(chattersPayload.data, {
    items: [{ id: "9001", login: "viewer_one", name: "<img src=x onerror=alert(1)>" }], total: 34, nextCursor: "next/opaque=="
  });
  assert.equal(chatterCalls.length, 1);
  assert.equal(chatterCalls[0].url.searchParams.get("broadcaster_id"), "12345", "browser input cannot select another broadcaster");
  assert.equal(chatterCalls[0].url.searchParams.get("moderator_id"), "12345", "moderator identity is derived from the connected broadcaster token");
  assert.equal(chatterCalls[0].url.searchParams.get("first"), "100", "page size is fixed server-side");
  assert.equal(chatterCalls[0].url.searchParams.get("after"), "page one/+");
  assert.equal(chatterCalls[0].init.headers.Authorization, `Bearer ${ACCESS}`);
  assert.doesNotMatch(JSON.stringify(chattersPayload), /broadcaster_id|moderator_id|chat-user-token|chat-route-secret/u);
  assert.equal((await socialProviderRoute(makeChattersRequest(ADMIN, "GET", "?after=one&after=two"), env, "twitch", "chatters", "site-default")).status, 400);
  assert.equal((await socialProviderRoute(makeChattersRequest(ADMIN, "POST"), env, "twitch", "chatters", "site-default")).status, 405);
  assert.equal(chatterCalls.length, 1, "invalid and write requests never reach Helix");

  scopes = []; insertConnection();
  assert.equal((await socialProviderRoute(makeChatMessageRequest(VIEWER, { message: "hello" }), env, "twitch", "chat-message", "site-default")).status, 403);
  assert.equal((await socialProviderRoute(makeChatMessageRequest(ADMIN, { message: "hello" }), env, "twitch", "chat-message", "site-default")).status, 403);
  assert.equal(chatMessageCalls.length, 0, "chat sending requires site admin and the actually granted user:write:chat scope");
  scopes = ["user:write:chat"]; insertConnection();
  assert.equal((await socialProviderRoute(makeChatMessageRequest(ADMIN, { message: "hello", pin: true }), env, "twitch", "chat-message", "site-default")).status, 403);
  assert.equal(chatMessageCalls.length, 0, "pinning requires the separate Twitch chat-message management scope before token use/Helix");
  assert.equal((await socialProviderRoute(makeChatMessageRequest(ADMIN, { message: " hello\n", broadcaster_id: "999", sender_id: "888" }, "https://evil.test"), env, "twitch", "chat-message", "site-default")).status, 403);
  assert.equal((await socialProviderRoute(makeChatMessageRequest(ADMIN, { message: "\n" }), env, "twitch", "chat-message", "site-default")).status, 400);
  assert.equal((await socialProviderRoute(makeChatMessageRequest(ADMIN, { message: "hello", pin: "true" }), env, "twitch", "chat-message", "site-default")).status, 400);
  assert.equal(chatMessageCalls.length, 0, "wrong-origin and invalid writes do not reach Twitch");
  const sent = await socialProviderRoute(makeChatMessageRequest(ADMIN, { message: "  Sziasztok!  ", broadcaster_id: "999", sender_id: "888" }), env, "twitch", "chat-message", "site-default");
  assert.equal(sent.status, 200);
  assert.deepEqual((await sent.json()).data, { sent: true, messageId: "m-123", dropCode: null, pinned: false });
  assert.deepEqual(JSON.parse(chatMessageCalls[0].init.body), { broadcaster_id: "12345", sender_id: "12345", message: "Sziasztok!" });
  assert.equal(chatMessageCalls[0].init.headers.Authorization, `Bearer ${ACCESS}`);
  const sendAudit = db.prepare("SELECT action,metadata_json FROM audit_log ORDER BY rowid DESC LIMIT 1").get();
  assert.equal(sendAudit.action, "integration.twitch.chat_message.send_requested");
  assert.deepEqual(JSON.parse(sendAudit.metadata_json), { messageLength: 10, pinRequested: false });
  assert.doesNotMatch(sendAudit.metadata_json, /Sziasztok|private content|chat-user-token/u);
  scopes = ["user:write:chat", "moderator:manage:chat_messages"]; insertConnection();
  const pinned = await socialProviderRoute(makeChatMessageRequest(ADMIN, { message: "Kiemelt üzenet", pin: true }), env, "twitch", "chat-message", "site-default");
  assert.equal(pinned.status, 200);
  assert.deepEqual((await pinned.json()).data, { sent: true, messageId: "m-123", dropCode: null, pinned: true });
  assert.deepEqual(JSON.parse(chatMessageCalls[1].init.body), { broadcaster_id: "12345", sender_id: "12345", message: "Kiemelt üzenet", pin: true });
  const pinAudit = db.prepare("SELECT action,metadata_json FROM audit_log ORDER BY rowid DESC LIMIT 1").get();
  assert.equal(pinAudit.action, "integration.twitch.chat_message.send_and_pin_requested");
  assert.deepEqual(JSON.parse(pinAudit.metadata_json), { messageLength: 14, pinRequested: true });
  assert.doesNotMatch(pinAudit.metadata_json, /Kiemelt üzenet|chat-user-token/u);
  chatMessageResponse = () => Response.json({ data: [{ is_sent: false, drop_reason: { code: "automod_held", message: "private Twitch detail" } }] });
  const held = await socialProviderRoute(makeChatMessageRequest(ADMIN, { message: "possible hold" }), env, "twitch", "chat-message", "site-default");
  const heldPayload = await held.json();
  assert.deepEqual(heldPayload.data, { sent: false, messageId: null, dropCode: "automod_held", pinned: false });
  assert.doesNotMatch(JSON.stringify(heldPayload), /private Twitch detail/u);
  chatMessageResponse = () => { throw new Error("connection lost after possible provider acceptance"); };
  const uncertain = await socialProviderRoute(makeChatMessageRequest(ADMIN, { message: "uncertain once" }), env, "twitch", "chat-message", "site-default");
  assert.equal(uncertain.status, 502);
  assert.equal((await uncertain.json()).error.code, "TWITCH_CHAT_MESSAGE_RESULT_UNCONFIRMED");
  assert.equal(chatMessageCalls.length, 4, "a network-ambiguous write is sent exactly once with no automatic retry");

  const makeAnnouncementRequest = (user, body, origin = "https://creator.test") => new Request("https://creator.test/api/integrations/twitch/chat-announcement", {
    method: "POST", headers: { Cookie: "sanci9517_session=" + user + "-cookie", ...(origin ? { Origin: origin } : {}), "Content-Type": "application/json" }, body: JSON.stringify(body)
  });
  scopes = []; insertConnection();
  assert.equal((await socialProviderRoute(makeAnnouncementRequest(VIEWER, { message: "hello" }), env, "twitch", "chat-announcement", "site-default")).status, 403);
  assert.equal((await socialProviderRoute(makeAnnouncementRequest(ADMIN, { message: "hello" }), env, "twitch", "chat-announcement", "site-default")).status, 403);
  assert.equal(announcementCalls.length, 0, "announcements require both site-admin and the Twitch-granted announcement scope");
  scopes = ["moderator:manage:announcements"]; insertConnection();
  assert.equal((await socialProviderRoute(makeAnnouncementRequest(ADMIN, { message: "hello" }, "https://evil.test"), env, "twitch", "chat-announcement", "site-default")).status, 403);
  assert.equal((await socialProviderRoute(makeAnnouncementRequest(ADMIN, { message: "", color: "purple" }), env, "twitch", "chat-announcement", "site-default")).status, 400);
  assert.equal((await socialProviderRoute(makeAnnouncementRequest(ADMIN, { message: "hello", color: "red" }), env, "twitch", "chat-announcement", "site-default")).status, 400);
  assert.equal((await socialProviderRoute(makeAnnouncementRequest(ADMIN, { message: "hello", moderator_id: "999" }), env, "twitch", "chat-announcement", "site-default")).status, 400);
  assert.equal(announcementCalls.length, 0, "wrong origin and invalid or client-targeted input never reach Twitch");
  const announcement = await socialProviderRoute(makeAnnouncementRequest(ADMIN, { message: "  indulunk!  ", color: "purple" }), env, "twitch", "chat-announcement", "site-default");
  assert.equal(announcement.status, 200);
  assert.deepEqual((await announcement.json()).data, { sent: true, color: "purple" });
  assert.equal(announcementCalls.length, 1);
  assert.equal(announcementCalls[0].url.searchParams.get("broadcaster_id"), "12345");
  assert.equal(announcementCalls[0].url.searchParams.get("moderator_id"), "12345");
  assert.equal(announcementCalls[0].url.searchParams.has("for_source_only"), false);
  assert.deepEqual(JSON.parse(announcementCalls[0].init.body), { message: "indulunk!", color: "purple" });
  assert.equal(announcementCalls[0].init.headers.Authorization, "Bearer " + ACCESS);
  const announcementAudit = db.prepare("SELECT action,metadata_json FROM audit_log ORDER BY rowid DESC LIMIT 1").get();
  assert.equal(announcementAudit.action, "integration.twitch.chat_announcement.send_requested");
  assert.deepEqual(JSON.parse(announcementAudit.metadata_json), { messageLength: 9, color: "purple" });
  assert.doesNotMatch(announcementAudit.metadata_json, /indulunk|chat-user-token/u);
  announcementResponse = () => new Response(null, { status: 429 });
  assert.equal((await socialProviderRoute(makeAnnouncementRequest(ADMIN, { message: "rate limited" }), env, "twitch", "chat-announcement", "site-default")).status, 429);
  announcementResponse = () => { throw new Error("connection lost after possible provider acceptance"); };
  const ambiguousAnnouncement = await socialProviderRoute(makeAnnouncementRequest(ADMIN, { message: "send once" }), env, "twitch", "chat-announcement", "site-default");
  assert.equal(ambiguousAnnouncement.status, 502);
  assert.equal((await ambiguousAnnouncement.json()).error.code, "TWITCH_CHAT_ANNOUNCEMENT_RESULT_UNCONFIRMED");
  assert.equal(announcementCalls.length, 3, "uncertain announcements are never retried automatically");

  scopes = ["moderator:read:chat_settings"]; insertConnection();
  const read = await socialProviderRoute(makeRequest(ADMIN, "GET", null, "https://creator.test", "?broadcaster_id=999"), env, "twitch", "chat-settings", "site-default");
  assert.equal(read.status, 200);
  const payload = await read.json();
  assert.equal(payload.data.settings.followerMode, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url.searchParams.get("broadcaster_id"), "12345", "query cannot select another broadcaster");
  assert.equal(calls[0].url.searchParams.get("moderator_id"), "12345");
  assert.equal(calls[0].init.headers.Authorization, `Bearer ${ACCESS}`);
  assert.doesNotMatch(JSON.stringify(payload), /broadcaster_id|moderator_id|chat-user-token|chat-route-secret/u);

  assert.equal((await socialProviderRoute(makeRequest(ADMIN, "POST", {}), env, "twitch", "chat-settings", "site-default")).status, 405);
  assert.equal((await socialProviderRoute(makeRequest(ADMIN, "PATCH", { emoteMode: true }, "https://evil.test"), env, "twitch", "chat-settings", "site-default")).status, 403);
  assert.equal(calls.length, 1, "wrong-origin write never calls Twitch");
  assert.equal((await socialProviderRoute(makeRequest(ADMIN, "PATCH", { emoteMode: true }), env, "twitch", "chat-settings", "site-default")).status, 403);
  assert.equal(calls.length, 1, "read-only OAuth never enables writes");

  scopes = ["moderator:manage:chat_settings"]; insertConnection();
  const invalid = await socialProviderRoute(makeRequest(ADMIN, "PATCH", { slowMode: true, slowModeWaitTime: 121 }), env, "twitch", "chat-settings", "site-default");
  assert.equal(invalid.status, 400);
  assert.equal(calls.length, 1, "invalid setting values never call Helix");

  const write = await socialProviderRoute(makeRequest(ADMIN, "PATCH", { emoteMode: true, slowMode: false, privateMessageText: "must not be audited" }), env, "twitch", "chat-settings", "site-default");
  assert.equal(write.status, 400, "unrecognized fields are rejected as a whole");
  const successfulWrite = await socialProviderRoute(makeRequest(ADMIN, "PATCH", { emoteMode: true, slowMode: false }), env, "twitch", "chat-settings", "site-default");
  assert.equal(successfulWrite.status, 200);
  assert.deepEqual(JSON.parse(calls.at(-1).init.body), { emote_mode: true, slow_mode: false });
  const audit = db.prepare("SELECT action,metadata_json FROM audit_log ORDER BY rowid DESC LIMIT 1").get();
  assert.equal(audit.action, "integration.twitch.chat_settings.update_requested");
  assert.deepEqual(JSON.parse(audit.metadata_json).changedFields, ["emoteMode", "slowMode"]);
  assert.doesNotMatch(audit.metadata_json, /privateMessageText|must not be audited|true|false/u, "audit records changed field names, never submitted values");
  assert.doesNotMatch(JSON.stringify(await successfulWrite.json()), /broadcaster_id|moderator_id|chat-user-token|privateMessageText/u);
});
