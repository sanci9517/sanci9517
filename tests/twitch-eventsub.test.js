import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { hashSessionToken } from "../src/core/auth/session.ts";
import { encryptTwitchToken } from "../src/core/twitch-crypto.ts";
import { createTwitchEventSubSubscription, deleteTwitchEventSubSubscription, readTwitchEventSubSubscriptions, TWITCH_EVENTSUB_CALLBACK_PATH } from "../src/core/twitch-eventsub.ts";

const TARGET = "123456789";
const CALLBACK = `https://creator.test${TWITCH_EVENTSUB_CALLBACK_PATH}`;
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
        data: [subscription("sub-1", TARGET, { transport: { method: "webhook", callback: CALLBACK, secret: "must-not-be-returned" } }), subscription("foreign-sub", "999999999")],
        pagination: { cursor: "opaque-next/+==" }
      });
    }
    throw new Error(`unexpected host ${url.hostname}`);
  };
  t.after(() => { globalThis.fetch = oldFetch; });
  const result = await readTwitchEventSubSubscriptions({ TWITCH_CLIENT_ID: "eventsub-test-client", TWITCH_CLIENT_SECRET: "eventsub-test-secret", broadcasterId: TARGET, callbackUrl: CALLBACK });
  assert.equal(result.total, 2);
  assert.equal(result.totalCost, 2);
  assert.equal(result.truncated, false);
  assert.equal(result.transportScope, "app_webhook_conduit");
  assert.deepEqual(result.subscriptions.map(item => item.id), ["sub-1", "sub-2"]);
  assert.equal(result.subscriptions[0].managedByThisSite, true);
  assert.equal(result.subscriptions[1].managedByThisSite, false);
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
  await assert.rejects(readTwitchEventSubSubscriptions({ TWITCH_CLIENT_ID: "", TWITCH_CLIENT_SECRET: "secret", broadcasterId: TARGET, callbackUrl: CALLBACK }), { message: "TWITCH_EVENTSUB_INVALID_REQUEST" });
  await assert.rejects(readTwitchEventSubSubscriptions({ TWITCH_CLIENT_ID: "eventsub-loop-client", TWITCH_CLIENT_SECRET: "secret", broadcasterId: TARGET, callbackUrl: CALLBACK }), { message: "TWITCH_EVENTSUB_INVALID_RESPONSE" });
});

test("EventSub pagination rejects repeated cursors", async t => {
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async input => {
    const url = new URL(String(input));
    if (url.hostname === "id.twitch.tv") return Response.json({ access_token: "eventsub-cursor-app-token", expires_in: 3600, token_type: "bearer" });
    return Response.json({ data: [subscription("repeat-sub", TARGET)], pagination: { cursor: "repeat-cursor" } });
  };
  t.after(() => { globalThis.fetch = oldFetch; });
  await assert.rejects(readTwitchEventSubSubscriptions({ TWITCH_CLIENT_ID: "eventsub-cursor-client", TWITCH_CLIENT_SECRET: "secret", broadcasterId: TARGET, callbackUrl: CALLBACK }), { message: "TWITCH_EVENTSUB_INVALID_RESPONSE" });
});

test("EventSub create/delete are restricted to allowlisted webhook subscriptions and the connected broadcaster", async t => {
  const oldFetch = globalThis.fetch;
  const calls = [];
  let listedCallback = CALLBACK;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input)); calls.push({ url, init });
    if (url.hostname === "id.twitch.tv") return Response.json({ access_token: "eventsub-write-app-token", expires_in: 3600, token_type: "bearer" });
    if (url.pathname !== "/helix/eventsub/subscriptions") throw new Error(`unexpected endpoint ${url.pathname}`);
    if (init.method === "POST") {
      const requested = JSON.parse(init.body);
      return Response.json({ data: [subscription("created-online", TARGET, { type: requested.type, version: requested.version, transport: requested.transport })] }, { status: 202 });
    }
    if (init.method === "GET") return Response.json({ data: [subscription("delete-online", TARGET, { transport: { method: "webhook", callback: listedCallback } })], pagination: {} });
    if (init.method === "DELETE") return new Response(null, { status: 204 });
    throw new Error(`unexpected method ${init.method}`);
  };
  t.after(() => { globalThis.fetch = oldFetch; });
  const created = await createTwitchEventSubSubscription({ TWITCH_CLIENT_ID: "eventsub-write-client", TWITCH_CLIENT_SECRET: "eventsub-write-secret", broadcasterId: TARGET, type: "stream.online", callback: CALLBACK, secret: "0123456789abcdef" });
  assert.equal(created.id, "created-online");
  assert.equal(created.managedByThisSite, true);
  const post = calls.find(call => call.url.pathname === "/helix/eventsub/subscriptions" && call.init.method === "POST");
  const body = JSON.parse(post.init.body);
  assert.equal(body.version, "1");
  assert.deepEqual(body.condition, { broadcaster_user_id: TARGET });
  assert.deepEqual(body.transport, { method: "webhook", callback: CALLBACK, secret: "0123456789abcdef" });
  const channelUpdate = await createTwitchEventSubSubscription({ TWITCH_CLIENT_ID: "eventsub-write-client", TWITCH_CLIENT_SECRET: "eventsub-write-secret", broadcasterId: TARGET, type: "channel.update", callback: CALLBACK, secret: "0123456789abcdef" });
  assert.equal(channelUpdate.version, "2");
  assert.equal(JSON.parse(calls.filter(call => call.url.pathname === "/helix/eventsub/subscriptions" && call.init.method === "POST")[1].init.body).version, "2");
  await deleteTwitchEventSubSubscription({ TWITCH_CLIENT_ID: "eventsub-write-client", TWITCH_CLIENT_SECRET: "eventsub-write-secret", broadcasterId: TARGET, subscriptionId: "delete-online", callbackUrl: CALLBACK });
  const deletion = calls.find(call => call.init.method === "DELETE");
  assert.equal(deletion.url.searchParams.get("id"), "delete-online");
  assert.equal(deletion.init.headers.Authorization, "Bearer eventsub-write-app-token");
  listedCallback = "https://other.example.test/api/integrations/twitch/eventsub/webhook";
  await assert.rejects(deleteTwitchEventSubSubscription({ TWITCH_CLIENT_ID: "eventsub-write-client", TWITCH_CLIENT_SECRET: "eventsub-write-secret", broadcasterId: TARGET, subscriptionId: "delete-online", callbackUrl: CALLBACK }), { message: "TWITCH_EVENTSUB_SUBSCRIPTION_NOT_FOUND" });
  assert.equal(calls.filter(call => call.init.method === "DELETE").length, 1, "a callback owned by another integration is never deleted");
  await assert.rejects(createTwitchEventSubSubscription({ TWITCH_CLIENT_ID: "eventsub-write-client", TWITCH_CLIENT_SECRET: "eventsub-write-secret", broadcasterId: TARGET, type: "channel.chat.message", callback: CALLBACK, secret: "0123456789abcdef" }), { message: "TWITCH_EVENTSUB_INVALID_REQUEST" });
  await assert.rejects(createTwitchEventSubSubscription({ TWITCH_CLIENT_ID: "eventsub-write-client", TWITCH_CLIENT_SECRET: "eventsub-write-secret", broadcasterId: TARGET, type: "stream.online", callback: "https://creator.test.evil.invalid/hook", secret: "0123456789abcdef" }), { message: "TWITCH_EVENTSUB_INVALID_REQUEST" });
});

test("EventSub Admin route is site-admin-only and cannot select a different broadcaster", async t => {
  const db = new DatabaseSync(":memory:"); t.after(() => db.close());
  db.exec(`
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
    CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,expires_at TEXT);
    CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT NOT NULL,status TEXT NOT NULL);
    CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT NOT NULL,status TEXT NOT NULL,verified_at TEXT);
    INSERT INTO sites VALUES ('site-default','First creator','active');
    INSERT INTO site_domains VALUES ('creator.test','site-default','verified','2026-12-01T00:00:00Z');
    CREATE TABLE audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);
    CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT,connected_by_user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,
      access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,scopes_json TEXT,
      access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT);
    CREATE TABLE twitch_eventsub_events(site_id TEXT,message_id TEXT,event_type TEXT,broadcaster_id TEXT,occurred_at TEXT,received_at TEXT,expires_at INTEGER,event_json TEXT,PRIMARY KEY(site_id,message_id));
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
  const timeline = [];
  let routeCallback = `https://creator.test${TWITCH_EVENTSUB_CALLBACK_PATH}`;
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input)); calls.push({ url, init });
    if (url.hostname === "id.twitch.tv") return Response.json({ access_token: "eventsub-route-app-token", expires_in: 3600, token_type: "bearer" });
    if (url.pathname === "/helix/eventsub/subscriptions" && init.method === "POST") {
      timeline.push("twitch:create");
      const requested = JSON.parse(init.body);
      calls[calls.length - 1].body = requested;
      return Response.json({ data: [subscription("sub-created", TARGET, { type: requested.type, version: requested.version, transport: requested.transport })] }, { status: 202 });
    }
    if (url.pathname === "/helix/eventsub/subscriptions" && init.method === "DELETE") { timeline.push("twitch:delete"); return new Response(null, { status: 204 }); }
    if (url.pathname === "/helix/eventsub/subscriptions") return Response.json({ data: [subscription("sub-route", TARGET, { transport: { method: "webhook", callback: routeCallback } })], pagination: {} });
    throw new Error(`unexpected Twitch URL ${url.hostname}`);
  };
  t.after(() => { globalThis.fetch = oldFetch; });
  const env = {
    DB: { prepare(sql) { const statement = db.prepare(sql); let binds = []; return { bind(...values) { binds = values; return this; }, get values() { return binds; }, async first() { return statement.get(...binds) ?? null; }, async all() { return { results: statement.all(...binds) }; }, async run() { return statement.run(...binds); } }; }, async batch(statements) { timeline.push("audit:" + statements[0].values[2]); return []; } },
    SITE_MEMBERSHIP_ENFORCEMENT: "disabled", SITE_HOST_BINDINGS: JSON.stringify({"creator.test":"site-default"}), TWITCH_CLIENT_ID: "eventsub-route-client", TWITCH_CLIENT_SECRET: "eventsub-route-secret", TWITCH_TOKEN_ENCRYPTION_KEY: "eventsub-encryption-key", TWITCH_EVENTSUB_SECRET: "0123456789abcdef", TWITCH_EVENTSUB_DELIVERY_READY: "enabled"
  };
  const { socialProviderRoute } = await import("../src/routes/integrations/social.ts");
  const request = user => new Request("https://creator.test/api/integrations/twitch/eventsub?user_id=999999999", { headers: { Cookie: `sanci9517_session=eventsub-${user}-cookie` } });
  const denied = await socialProviderRoute(request("viewer"), env, "twitch", "eventsub", "site-default");
  assert.equal(denied.status, 403);
  assert.equal(calls.length, 0, "non-admins cannot trigger app-token or Helix calls");
  const result = await socialProviderRoute(request("admin"), env, "twitch", "eventsub", "site-default");
  assert.equal(result.status, 200);
  const payload = await result.json();
  assert.deepEqual(payload.data.subscriptions.map(item => item.id), ["sub-route"]);
  assert.equal(payload.data.subscriptions[0].managedByThisSite, true);
  assert.deepEqual(payload.data.events, []);
  const helix = calls.find(call => call.url.hostname === "api.twitch.tv");
  assert.equal(helix.url.searchParams.get("user_id"), TARGET, "query string cannot override the server-owned broadcaster filter");
  assert.equal(helix.init.headers.Authorization, "Bearer eventsub-route-app-token");
  assert.doesNotMatch(JSON.stringify(payload), /eventsub-stored-user-token|eventsub-stored-refresh-token|eventsub-route-secret|secret-callback|broadcaster_id|user_id/u);
  const blockedCrossOrigin = await socialProviderRoute(new Request("https://creator.test/api/integrations/twitch/eventsub", { method: "DELETE", headers: { Cookie: "sanci9517_session=eventsub-admin-cookie", Origin: "https://attacker.invalid" }, body: "{}" }), env, "twitch", "eventsub", "site-default");
  assert.equal(blockedCrossOrigin.status, 403, "subscription mutations require exact same-origin protection");
  const create = await socialProviderRoute(new Request("https://creator.test/api/integrations/twitch/eventsub", { method: "POST", headers: { Cookie: "sanci9517_session=eventsub-admin-cookie", Origin: "https://creator.test", "Content-Type": "application/json" }, body: JSON.stringify({ type: "channel.update", confirmed: true }) }), env, "twitch", "eventsub", "site-default");
  assert.equal(create.status, 200);
  const createdPayload = await create.json();
  assert.equal(createdPayload.data.subscription.type, "channel.update");
  assert.equal(createdPayload.data.subscription.version, "2");
  assert.equal(calls.find(call => call.url.pathname === "/helix/eventsub/subscriptions" && call.init.method === "POST").body.version, "2", "Twitch currently requires channel.update v2");
  assert.deepEqual(timeline.slice(-2), ["audit:integration.twitch.eventsub.subscription_create_requested", "twitch:create"], "the intent audit must commit before Twitch receives a create request");
  assert.equal(calls.find(call => call.url.pathname === "/helix/eventsub/subscriptions" && call.init.method === "POST").url.pathname, "/helix/eventsub/subscriptions");
  const beforeAuditFailure = timeline.length;
  const auditUnavailable = await socialProviderRoute(new Request("https://creator.test/api/integrations/twitch/eventsub", { method: "POST", headers: { Cookie: "sanci9517_session=eventsub-admin-cookie", Origin: "https://creator.test", "Content-Type": "application/json" }, body: JSON.stringify({ type: "stream.offline", confirmed: true }) }), { ...env, DB: { ...env.DB, async batch() { throw new Error("audit database unavailable"); } } }, "twitch", "eventsub", "site-default");
  assert.equal(auditUnavailable.status, 503);
  assert.equal(timeline.slice(beforeAuditFailure).includes("twitch:create"), false, "an unavailable audit store must fail closed before creating a Twitch subscription");
  const deleteRequest = await socialProviderRoute(new Request("https://creator.test/api/integrations/twitch/eventsub", { method: "DELETE", headers: { Cookie: "sanci9517_session=eventsub-admin-cookie", Origin: "https://creator.test", "Content-Type": "application/json" }, body: JSON.stringify({ id: "sub-route", confirmed: true }) }), env, "twitch", "eventsub", "site-default");
  assert.equal(deleteRequest.status, 200);
  assert.deepEqual(timeline.slice(-2), ["audit:integration.twitch.eventsub.subscription_delete_requested", "twitch:delete"], "the intent audit must commit before Twitch receives a delete request");
  assert.equal(calls.find(call => call.init.method === "DELETE").url.searchParams.get("id"), "sub-route");
  routeCallback = "https://other.example.test/api/integrations/twitch/eventsub/webhook";
  const beforeConflictCreate = calls.filter(call => call.init.method === "POST").length;
  const conflictCreate = await socialProviderRoute(new Request("https://creator.test/api/integrations/twitch/eventsub", { method: "POST", headers: { Cookie: "sanci9517_session=eventsub-admin-cookie", Origin: "https://creator.test", "Content-Type": "application/json" }, body: JSON.stringify({ type: "stream.online", confirmed: true }) }), env, "twitch", "eventsub", "site-default");
  assert.equal(conflictCreate.status, 409, "the route reports a callback conflict without creating a duplicate subscription");
  assert.equal(calls.filter(call => call.init.method === "POST").length, beforeConflictCreate);
  const beforeForeignDelete = calls.filter(call => call.init.method === "DELETE").length;
  const foreignDelete = await socialProviderRoute(new Request("https://creator.test/api/integrations/twitch/eventsub", { method: "DELETE", headers: { Cookie: "sanci9517_session=eventsub-admin-cookie", Origin: "https://creator.test", "Content-Type": "application/json" }, body: JSON.stringify({ id: "sub-route", confirmed: true }) }), env, "twitch", "eventsub", "site-default");
  assert.equal(foreignDelete.status, 404, "the route refuses to delete a Twitch subscription with another callback URL");
  assert.equal(calls.filter(call => call.init.method === "DELETE").length, beforeForeignDelete);
});

test("EventSub app user filter does not expose a foreign channel's moderator, recipient or arbitrary condition values", async t => {
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    if (url.hostname === "id.twitch.tv") return Response.json({ access_token: "eventsub-owner-app-token", expires_in: 3600, token_type: "bearer" });
    return Response.json({ data: [
      subscription("owned-channel", TARGET, { transport: { method: "webhook", callback: CALLBACK } }),
      subscription("owned-user", TARGET, { type: "user.update", condition: { user_id: TARGET }, transport: { method: "webhook", callback: CALLBACK } }),
      subscription("owned-raid", TARGET, { type: "channel.raid", condition: { to_broadcaster_user_id: TARGET } }),
      subscription("owned-nonlocal-type", TARGET, { type: "channel.follow", version: "2", condition: { broadcaster_user_id: TARGET, moderator_user_id: "999" }, transport: { method: "webhook", callback: CALLBACK } }),
      subscription("owned-invalid-managed-condition", TARGET, { condition: { broadcaster_user_id: TARGET, moderator_user_id: "999" }, transport: { method: "webhook", callback: CALLBACK } }),
      subscription("foreign-moderator", "999", { type: "channel.follow", version: "2", condition: { broadcaster_user_id: "999", moderator_user_id: TARGET } }),
      subscription("foreign-chat-recipient", "999", { type: "channel.chat.message", condition: { broadcaster_user_id: "999", user_id: TARGET } }),
      subscription("foreign-value", "999", { type: "conduit.shard.disabled", condition: { conduit_id: TARGET } }),
      subscription("foreign-ambiguous-raid", "999", { type: "channel.raid", condition: { from_broadcaster_user_id: TARGET, to_broadcaster_user_id: "999" } })
    ], pagination: {} });
  };
  t.after(() => { globalThis.fetch = oldFetch; });
  const result = await readTwitchEventSubSubscriptions({ TWITCH_CLIENT_ID: "eventsub-owner-client", TWITCH_CLIENT_SECRET: "secret", broadcasterId: TARGET, callbackUrl: CALLBACK });
  assert.deepEqual(result.subscriptions.map(item => item.id), ["owned-channel", "owned-invalid-managed-condition", "owned-nonlocal-type", "owned-raid", "owned-user"]);
  assert.deepEqual(result.subscriptions.filter(item => item.managedByThisSite).map(item => item.id), ["owned-channel"], "even the exact callback does not grant management of unsupported types or conditions");
  assert.doesNotMatch(JSON.stringify(result), /foreign-|conduit_id|moderator_user_id|user_id/u);
});

test("EventSub DELETE proves the exact ID and current callback/condition before audit or provider effect", async t => {
  const oldFetch = globalThis.fetch;
  const calls = [];
  let response = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input)); calls.push({url, method: init.method});
    if (url.hostname === "id.twitch.tv") return Response.json({ access_token: "eventsub-exact-delete-token", expires_in: 3600, token_type: "bearer" });
    if (init.method === "GET") return Response.json({ data: response, pagination: {} });
    return new Response(null, {status:204});
  };
  t.after(() => { globalThis.fetch = oldFetch; });
  let fenceCalls=0;
  const input={ TWITCH_CLIENT_ID: "eventsub-exact-delete-client", TWITCH_CLIENT_SECRET: "secret", broadcasterId: TARGET, subscriptionId:"expected", callbackUrl: CALLBACK, beforeWrite:async()=>{fenceCalls++;} };
  const owned = subscription("expected", TARGET, { transport:{method:"webhook",callback:CALLBACK} });
  for (const other of [
    [], [{...owned,id:"wrong-id"}], [{...owned,condition:{broadcaster_user_id:"999",moderator_user_id:TARGET}}],
    [{...owned,condition:{broadcaster_user_id:TARGET,moderator_user_id:TARGET}}], [{...owned,type:"channel.chat.message"}],
    [{...owned,transport:{method:"webhook",callback:"https://other.invalid/api/integrations/twitch/eventsub/webhook"}}],
    [{...owned,is_batching_enabled:true}]
  ]) {
    response = other;
    await assert.rejects(deleteTwitchEventSubSubscription(input), { message:"TWITCH_EVENTSUB_SUBSCRIPTION_NOT_FOUND" });
  }
  response = [owned, owned];
  await assert.rejects(deleteTwitchEventSubSubscription(input), { message:"TWITCH_EVENTSUB_INVALID_RESPONSE" });
  assert.equal(fenceCalls,0);
  assert.equal(calls.filter(call=>call.method==="DELETE").length,0);
  response = [owned];
  await assert.rejects(deleteTwitchEventSubSubscription({...input,beforeWrite:async()=>{throw new Error("stale-owner");}}), {message:"stale-owner"});
  assert.equal(calls.filter(call=>call.method==="DELETE").length,0);
  await deleteTwitchEventSubSubscription(input);
  assert.equal(fenceCalls,1);
  const gets = calls.filter(call=>call.method==="GET");
  assert.ok(gets.length>=8);
  assert.ok(gets.every(call=>call.url.searchParams.get("subscription_id")==="expected"&&!call.url.searchParams.has("user_id")&&!call.url.searchParams.has("id")), "GET uses the documented subscription_id rather than the DELETE id parameter");
  assert.equal(calls.find(call=>call.method==="DELETE").url.searchParams.get("id"),"expected");
});

test("EventSub reads renew a rejected cached app token once; an uncertain provider write is never retried", async t => {
  const oldFetch = globalThis.fetch;
  let tokenCalls=0, reads=0, writes=0, mode="read";
  const owned = subscription("exact", TARGET, { transport:{method:"webhook",callback:CALLBACK} });
  globalThis.fetch=async (input,init={})=>{
    const url=new URL(String(input));
    if(url.hostname==="id.twitch.tv") return Response.json({access_token:`eventsub-rotation-token-${++tokenCalls}`,expires_in:3600,token_type:"bearer"});
    if(init.method==="GET") {
      reads++;
      if(mode==="read"&&reads===1)return new Response(null,{status:401});
      assert.equal(init.headers.Authorization,`Bearer eventsub-rotation-token-${tokenCalls}`);
      return Response.json({data:[owned],pagination:{}});
    }
    writes++;
    if(mode==="lost")throw new Error("provider connection dropped");
    if(mode==="malformed")return Response.json({data:[{...owned,status:"authorization_revoked"}]},{status:202});
    if(mode==="wrong-status")return Response.json({data:[owned]},{status:200});
    if(mode==="rejected")return new Response(null,{status:401});
    throw new Error("unexpected mode");
  };
  t.after(()=>{globalThis.fetch=oldFetch;});
  const env={TWITCH_CLIENT_ID:"eventsub-rotation-client",TWITCH_CLIENT_SECRET:"secret",broadcasterId:TARGET,callbackUrl:CALLBACK};
  await readTwitchEventSubSubscriptions(env);
  assert.equal(tokenCalls,2);
  assert.equal(reads,2);
  for (const next of ["lost","wrong-status","malformed"]) {
    mode=next;
    await assert.rejects(createTwitchEventSubSubscription({...env,type:"stream.online",callback:CALLBACK,secret:"0123456789abcdef"}),{message:"TWITCH_EVENTSUB_WRITE_UNCERTAIN"});
  }
  assert.equal(writes,3);
  mode="wrong-status";
  await assert.rejects(deleteTwitchEventSubSubscription({...env,subscriptionId:"exact"}),{message:"TWITCH_EVENTSUB_WRITE_UNCERTAIN"});
  assert.equal(writes,4);
  mode="rejected";
  await assert.rejects(createTwitchEventSubSubscription({...env,type:"stream.online",callback:CALLBACK,secret:"0123456789abcdef"}),{message:"TWITCH_EVENTSUB_AUTHORIZATION_FAILED"});
  assert.equal(writes,5);
  assert.equal(tokenCalls,2,"no token POST or repeated mutation after rejected/uncertain write");
  mode="read";
  await readTwitchEventSubSubscriptions(env);
  assert.equal(tokenCalls,3,"the next independent read renews the invalid cached app token");
});

test("EventSub app-token rejection consumes only one renewal budget across all pages",async t=>{
  const oldFetch=globalThis.fetch;let tokenCalls=0,reads=0;
  globalThis.fetch=async input=>{
    const url=new URL(String(input));
    if(url.hostname==="id.twitch.tv")return Response.json({access_token:`eventsub-retry-budget-${++tokenCalls}`,expires_in:3600,token_type:"bearer"});
    reads++;
    if(reads===1||url.searchParams.has("after"))return new Response(null,{status:401});
    return Response.json({data:[subscription("page-one",TARGET)],pagination:{cursor:"next-page"}});
  };
  t.after(()=>{globalThis.fetch=oldFetch;});
  await assert.rejects(readTwitchEventSubSubscriptions({TWITCH_CLIENT_ID:"eventsub-retry-budget-client",TWITCH_CLIENT_SECRET:"secret",broadcasterId:TARGET,callbackUrl:CALLBACK}),{message:"TWITCH_EVENTSUB_AUTHORIZATION_FAILED"});
  assert.equal(tokenCalls,2);
  assert.equal(reads,3);
});

test("EventSub app token cache does not cross a rotated app secret for the same client ID",async t=>{
  const oldFetch=globalThis.fetch;
  const tokenCalls=[],bearers=[];
  globalThis.fetch=async(input,init={})=>{
    const url=new URL(String(input));
    if(url.hostname==="id.twitch.tv"){
      const secret=init.body.get("client_secret");
      tokenCalls.push(secret);
      return Response.json({access_token:secret==="old-secret"?"old-app-token":"new-app-token",expires_in:3600,token_type:"bearer"});
    }
    bearers.push(init.headers.Authorization);
    return Response.json({data:[],pagination:{}});
  };
  t.after(()=>{globalThis.fetch=oldFetch;});
  const params={TWITCH_CLIENT_ID:"rotation-client",broadcasterId:TARGET,callbackUrl:CALLBACK};
  await readTwitchEventSubSubscriptions({...params,TWITCH_CLIENT_SECRET:"old-secret"});
  await readTwitchEventSubSubscriptions({...params,TWITCH_CLIENT_SECRET:"new-secret"});
  await readTwitchEventSubSubscriptions({...params,TWITCH_CLIENT_SECRET:"new-secret"});
  assert.deepEqual(tokenCalls,["old-secret","new-secret"]);
  assert.deepEqual(bearers,["Bearer old-app-token","Bearer new-app-token","Bearer new-app-token"]);
});

test("EventSub app exchange and inventory enforce response-byte bounds before JSON parse",async t=>{
  const oldFetch=globalThis.fetch;let mode="token-too-large",helixReads=0;
  globalThis.fetch=async input=>{
    const url=new URL(String(input));
    if(url.hostname==="id.twitch.tv"){
      if(mode==="token-too-large")return Response.json({access_token:"token",expires_in:3600,token_type:"bearer",padding:"x".repeat(17000)});
      return Response.json({access_token:"token",expires_in:3600,token_type:"bearer"});
    }
    helixReads++;
    if(mode==="declared-too-large")return new Response("{}",{headers:{"Content-Length":"524289"}});
    if(mode==="stream-too-large")return new Response(new ReadableStream({start(controller){
      controller.enqueue(new TextEncoder().encode('{"data":[],"pagination":{},"padding":"'));
      controller.enqueue(new Uint8Array(512*1024).fill(120));controller.enqueue(new TextEncoder().encode('"}'));controller.close();
    }}));
    throw Error("unexpected provider call");
  };
  t.after(()=>{globalThis.fetch=oldFetch;});
  const read=id=>readTwitchEventSubSubscriptions({TWITCH_CLIENT_ID:id,TWITCH_CLIENT_SECRET:"secret",broadcasterId:TARGET,callbackUrl:CALLBACK});
  await assert.rejects(read("eventsub-byte-token"),{message:"TWITCH_EVENTSUB_INVALID_RESPONSE"});
  assert.equal(helixReads,0);
  mode="declared-too-large";await assert.rejects(read("eventsub-byte-page"),{message:"TWITCH_EVENTSUB_INVALID_RESPONSE"});
  mode="stream-too-large";await assert.rejects(read("eventsub-byte-page"),{message:"TWITCH_EVENTSUB_INVALID_RESPONSE"});
  assert.equal(helixReads,2,"a malformed oversized page never retries");
});
