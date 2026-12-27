import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { hashSessionToken, generateTenantSessionToken, hashTenantSessionToken } from "../src/core/auth/session.ts";
import { encryptTwitchToken } from "../src/core/twitch-crypto.ts";

const SITE = "site-default";
const CLIENT = "extra-route-client", SECRET = "extra-route-secret", ENCRYPTION = "extra-route-encryption", ACCESS = "extra-user-token";
const BROADCASTER = "12345", TARGET = "90001", MSG = "message-private-123";
const ORIGIN = "https://creator.test";
const suspicious = { action: "suspicious-status", userId: TARGET, status: "RESTRICTED", confirmed: true };
const deletion = { action: "delete-message", messageId: MSG, confirmed: true };

async function fixture(t) {
  const db = new DatabaseSync(":memory:"); t.after(() => db.close());
  db.exec(`
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
    CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,expires_at TEXT);
    CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT);
    CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,role TEXT,status TEXT);
    CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,connected_by_user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,
      access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,scopes_json TEXT,
      access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT);
    CREATE TABLE audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);
    CREATE TABLE twitch_oauth_states(id TEXT PRIMARY KEY,user_id TEXT,site_id TEXT,state_hash TEXT,expires_at TEXT,used_at TEXT);
    INSERT INTO users VALUES ('admin','admin@test','Admin','admin',1),('viewer','viewer@test','Viewer','viewer',1),('outsider','outside@test','Other Admin','admin',1);
    INSERT INTO sites VALUES ('site-default','active'),('site-other','active');
    INSERT INTO site_memberships VALUES ('admin','site-default','admin','active'),('viewer','site-default','viewer','active'),('outsider','site-other','admin','active');
  `);
  db.exec(readFileSync(new URL("../scripts/pending/0035_social_provider_integrations.sql",import.meta.url),"utf8"));
  for (const user of ["admin", "viewer", "outsider"]) db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(await hashSessionToken(`${user}-cookie`), user, "2999-01-01T00:00:00Z");
  const encryptedAccess = await encryptTwitchToken(ENCRYPTION, ACCESS), encryptedRefresh = await encryptTwitchToken(ENCRYPTION, "extra-refresh");
  const connect = (scopes = [], site = SITE, status = "connected") => db.prepare(`INSERT OR REPLACE INTO site_twitch_connections VALUES
    ('extra-connection',?,'admin','12345','fixture',?,?,?,?,?,?,?, ?,CURRENT_TIMESTAMP,NULL,NULL)`)
    .run(site, encryptedAccess.ciphertext, encryptedAccess.iv, encryptedRefresh.ciphertext, encryptedRefresh.iv, JSON.stringify(scopes), new Date(Date.now() + 3_600_000).toISOString(), status, new Date().toISOString());
  connect();
  let auditFailure = false, epochHook=null, epochCountdown=0;
  const env = {
    DB: {
      prepare(sql) {
        const statement = db.prepare(sql); let binds = [];
        return { bind(...values) { binds = values; return this; }, async first() { if(epochHook&&sql.includes("AS sessionValid")&&--epochCountdown===0){const hook=epochHook;epochHook=null;hook();}return statement.get(...binds) ?? null; }, async all(){return {results:statement.all(...binds)}}, async run() { return {meta:{changes:Number(statement.run(...binds).changes)}}; } };
      },
      async batch(statements) { if (auditFailure) throw new Error("private D1 audit failure"); return Promise.all(statements.map(statement => statement.run())); }
    }, SITE_MEMBERSHIP_ENFORCEMENT: "enabled", TWITCH_CLIENT_ID: CLIENT, TWITCH_CLIENT_SECRET: SECRET, TWITCH_TOKEN_ENCRYPTION_KEY: ENCRYPTION
  };
  const calls = [];
  let expectedAccess=ACCESS;
  let respond = (url, init) => {
    switch (url.pathname) {
      case "/helix/chat/pins": return init.method === "GET" ? Response.json({ data: [] }) : new Response(null, { status: 204 });
      case "/helix/moderation/chat": return new Response(null, { status: 204 });
      case "/helix/moderation/enforcements/status": return Response.json({ data: [{ msg_id: "1", is_permitted: false, private: "not projected" }] });
      case "/helix/moderation/channels": return Response.json({ data: [{ broadcaster_id: TARGET, broadcaster_login: "fixture_channel", broadcaster_name: "Some Channel", private: "not projected" }], pagination: { cursor: "next/opaque==" } });
      case "/helix/moderation/suspicious_users": return Response.json({ data: [{ broadcaster_id: BROADCASTER, moderator_id: BROADCASTER, user_id: TARGET, status: init.method === "DELETE" ? "NO_TREATMENT" : "RESTRICTED", types: ["DETECTED_BAN_EVADER"], private: "not projected" }] });
      case "/helix/channels/editors": return Response.json({ data: [{ user_id: TARGET, user_name: "Editor", created_at: "2026-01-01T10:00:00Z", private: "not projected" }] });
      case "/helix/users/blocks": return init.method === "GET" ? Response.json({ data: [{ user_id: TARGET, user_login: "fixture_user", display_name: "User", private: "not projected" }], pagination: {} }) : new Response(null, { status: 204 });
      default: throw new Error("Unexpected Twitch request: " + url.pathname);
    }
  };
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async (target, init = {}) => {
    const url = new URL(String(target)); calls.push({ url, init });
    assert.equal(url.origin, "https://api.twitch.tv", "the route may not proxy arbitrary provider or tenant URLs");
    assert.equal(init.redirect, "manual");
    assert.equal(init.headers.Authorization, "Bearer " + expectedAccess);
    assert.equal(init.headers["Client-Id"], CLIENT);
    return respond(url, init);
  };
  t.after(() => { globalThis.fetch = oldFetch; });
  const { socialProviderRoute,integrationsOverviewRoute } = await import("../src/routes/integrations/social.ts");
  function route(action, { user = "admin", method = "GET", query = "", body, origin = ORIGIN, raw, provider = "twitch", siteId=SITE, spoofSite, secFetchSite, sessionToken, requestOrigin=ORIGIN } = {}) {
    const request = new Request(`${requestOrigin}/api/integrations/${provider}/${action}${query}`, {
      method,
      headers: { ...(user ? { Cookie: `sanci9517_session=${sessionToken ?? user+"-cookie"}` } : {}), ...(origin ? { Origin: origin } : {}), ...(spoofSite?{"X-Site-ID":spoofSite}:{}),...(secFetchSite?{"Sec-Fetch-Site":secFetchSite}:{}), ...(body !== undefined || raw !== undefined ? { "Content-Type": "application/json" } : {}) },
      ...(body !== undefined || raw !== undefined ? { body: raw ?? JSON.stringify(body) } : {})
    });
    return socialProviderRoute(request, env, provider, action, siteId);
  }
  const audit = () => db.prepare("SELECT action,entity_id,metadata_json FROM audit_log ORDER BY rowid").all();
  return {db,env,connect,calls,route,audit,overview:(user,siteId)=>integrationsOverviewRoute(new Request(ORIGIN+"/api/integrations",{headers:{Cookie:`sanci9517_session=${user}-cookie`}}),env,siteId),setAccess(token){expectedAccess=token}, setRespond(fn) { respond = fn; }, failAudit() { auditFailure = true; }, onEpoch(fn,nth=1){epochHook=fn;epochCountdown=nth;} };
}

async function expectStatus(response, status, code) {
  const body = await response.json();
  assert.equal(response.status, status, JSON.stringify(body));
  if (code) assert.equal(body.error?.code, code);
  return body;
}

test("extra Twitch routes fail closed for absent session, viewer and foreign global admin/site connection", async t => {
  const { connect, calls, route, audit } = await fixture(t);
  const scopes = ["moderator:manage:chat_messages", "moderator:manage:suspicious_users", "channel:read:editors", "user:read:blocked_users"];
  connect(scopes);
  for (const [action, query] of [["chat-actions", "?kind=pinned"], ["moderation-extra", "?kind=moderated-channels"], ["discovery", "?kind=channel-editors"], ["account-tools", "?kind=blocked-users"], ["guest-star","?kind=get-session"], ["channel-policy","?kind=settings"], ["user-extras","?kind=active-extensions"]]) {
    await expectStatus(await route(action, { user: null, query }), 401);
    await expectStatus(await route(action, { user: "viewer", query }), 403, "SITE_ACCESS_DENIED");
    await expectStatus(await route(action, { user: "outsider", query }), 403, "SITE_ACCESS_DENIED");
  }
  for (const user of ["viewer", "outsider"]) {
    await expectStatus(await route("chat-actions", { user, method: "POST", body: deletion }), 403);
    await expectStatus(await route("moderation-extra", { user, method: "POST", body: suspicious }), 403);
  }
  connect(scopes, "site-other");
  await expectStatus(await route("chat-actions", { query: "?kind=pinned" }), 404, "INTEGRATION_CONNECTION_NOT_FOUND");
  await expectStatus(await route("moderation-extra", { method: "POST", body: suspicious }), 404, "INTEGRATION_CONNECTION_NOT_FOUND");
  connect(scopes, SITE, "disconnected");
  await expectStatus(await route("chat-actions", { method: "POST", body: deletion }), 404);
  assert.equal(calls.length, 0);
  assert.equal(audit().length, 0);
});

test("chat mutations require correct scopes, same origin, explicit boolean confirmation and a single message ID", async t => {
  const f = await fixture(t);
  const post = (body, options = {}) => f.route("chat-actions", { method: "POST", body, ...options });
  f.connect(["moderator:read:chat_messages"]);
  await expectStatus(await f.route("chat-actions", { query: "?kind=pinned" }), 200);
  assert.equal(f.calls[0].url.searchParams.get("broadcaster_id"), BROADCASTER);
  assert.equal(f.calls[0].url.searchParams.get("moderator_id"), BROADCASTER);
  await expectStatus(await post(deletion), 403, "TWITCH_EXTRA_SCOPE_REQUIRED");
  f.connect(["moderator:manage:chat_messages"]);
  for (const origin of ["https://evil.test", null]) await expectStatus(await post(deletion, { origin }), 403, "CSRF_ORIGIN_INVALID");
  for (const confirmed of [false, 1, "true", undefined]) await expectStatus(await post({ ...deletion, confirmed }), 400, "TWITCH_EXTRA_CONFIRMATION_REQUIRED");
  for (const payload of [
    { ...deletion, broadcasterId: "999" }, { ...deletion, moderator_id: "999" }, { ...deletion, messageId: "" },
    { action: "delete-message", confirmed: true }, { ...deletion, messageId: "<script>" }, { ...deletion, messageId: ["msg"] }
  ]) await expectStatus(await post(payload), 400, "TWITCH_EXTRA_INVALID_REQUEST");
  await expectStatus(await post(deletion, { query: "?broadcaster_id=999" }), 400);
  await expectStatus(await f.route("chat-actions", { query: "?kind=pinned&kind=shared-session" }), 400);
  await expectStatus(await f.route("chat-actions", { query: "?kind=pinned&moderator_id=999" }), 400);
  await expectStatus(await f.route("chat-actions", { method: "POST", raw: "{" }), 400, "INVALID_JSON");
  await expectStatus(await f.route("chat-actions", { method: "POST", raw: "x".repeat(4097) }), 413, "REQUEST_TOO_LARGE");
  await expectStatus(await f.route("chat-actions", { method: "DELETE" }), 405);
  await expectStatus(await post({ action: "shoutout", targetBroadcasterId: TARGET, confirmed: true }), 403, "TWITCH_EXTRA_SCOPE_REQUIRED");
  assert.equal(f.calls.length, 1, "only the authorized GET reached Helix");
  assert.equal(f.audit().length, 0);
  const response = await expectStatus(await post(deletion), 200);
  assert.deepEqual(response.data, { ok: true });
  const call = f.calls.at(-1);
  assert.equal(call.url.pathname, "/helix/moderation/chat");
  assert.equal(call.url.searchParams.get("broadcaster_id"), BROADCASTER);
  assert.equal(call.url.searchParams.get("moderator_id"), BROADCASTER);
  assert.equal(call.url.searchParams.get("message_id"), MSG);
  assert.equal(call.init.method, "DELETE");
  const [entry] = f.audit();
  assert.equal(entry.action, "integration.twitch.chat.delete-message_requested");
  assert.equal(entry.entity_id, SITE + ":" + BROADCASTER);
  assert.deepEqual(JSON.parse(entry.metadata_json), {});
  assert.doesNotMatch(JSON.stringify(entry), /message-private-123|extra-user-token|extra-route-secret/u);
  f.setRespond(() => { throw new Error("private provider failure"); });
  const uncertain = await expectStatus(await post(deletion), 502, "TWITCH_EXTRA_RESULT_UNCONFIRMED");
  assert.doesNotMatch(JSON.stringify(uncertain), /private provider failure/u);
  assert.equal(f.calls.length, 3, "uncertain writes are attempted only once");
  f.failAudit();
  await expectStatus(await post(deletion), 503, "TWITCH_EXTRA_AUDIT_UNAVAILABLE");
  assert.equal(f.calls.length, 3, "audit failure blocks all provider mutation");
});

test("raid and shoutout stale-page assertions never control the actor; exact target discovery remains read-only",async t=>{
  const f=await fixture(t);
  const post=(route,body)=>f.route(route,{method:"POST",body});
  const shoutout={action:"shoutout",targetBroadcasterId:TARGET,expectedBroadcasterId:BROADCASTER,confirmed:true};
  const raid={...shoutout,action:"start-raid"};
  f.connect([]);
  f.setRespond((url,init)=>{
    if(url.pathname==="/helix/users")return Response.json({data:[{id:TARGET,login:"target",display_name:"Target",broadcaster_type:"",created_at:"2026-01-01T10:00:00Z",profile_image_url:null,email:"secret@test"}]});
    if(url.pathname==="/helix/streams")return Response.json({data:[]});
    if(url.pathname==="/helix/chat/shoutouts")return new Response(null,{status:204});
    if(url.pathname==="/helix/raids"&&init.method==="POST")return Response.json({data:[{created_at:"2026-01-01T10:00:00Z",is_mature:false}]});
    if(url.pathname==="/helix/raids"&&init.method==="DELETE")return new Response(null,{status:204});
    throw new Error("Unexpected request");
  });
  for(const kind of ["users-by-id","streams-by-id"]){
    const query=`?kind=${kind}&query=${TARGET}`;
    await expectStatus(await f.route("discovery",{query,user:"viewer"}),403);
    await expectStatus(await f.route("discovery",{query,user:"outsider"}),403);
    await expectStatus(await f.route("discovery",{query:query+"&broadcaster_id=999"}),400);
    const read=await expectStatus(await f.route("discovery",{query}),200);
    assert.doesNotMatch(JSON.stringify(read),/secret@test/u);
    assert.equal(f.calls.at(-1).init.method,"GET");
    assert.deepEqual(Object.fromEntries(f.calls.at(-1).url.searchParams),{[kind==="users-by-id"?"id":"user_id"]:TARGET});
  }
  await expectStatus(await post("chat-actions",shoutout),403,"TWITCH_EXTRA_SCOPE_REQUIRED");
  await expectStatus(await post("account-tools",raid),403,"TWITCH_EXTRA_SCOPE_REQUIRED");
  f.connect(["moderator:manage:shoutouts","channel:manage:raids"]);
  for (const [route,payload] of [["chat-actions",shoutout],["account-tools",raid],["account-tools",{action:"cancel-raid",expectedBroadcasterId:BROADCASTER,confirmed:true}]]) {
    await expectStatus(await post(route,{...payload,expectedBroadcasterId:"999"}),409,"TWITCH_EXTRA_CONNECTION_CHANGED");
    await expectStatus(await post(route,{...payload,expectedBroadcasterId:12345}),400,"TWITCH_EXTRA_INVALID_REQUEST");
    await expectStatus(await post(route,{...payload,broadcasterId:"999"}),400,"TWITCH_EXTRA_INVALID_REQUEST");
    await expectStatus(await post(route,{...payload,confirmed:false}),400,"TWITCH_EXTRA_CONFIRMATION_REQUIRED");
  }
  await expectStatus(await post("chat-actions",{...deletion,expectedBroadcasterId:BROADCASTER}),403,"TWITCH_EXTRA_SCOPE_REQUIRED");
  assert.equal(f.calls.length,2);assert.equal(f.audit().length,0);
  assert.deepEqual((await expectStatus(await post("chat-actions",shoutout),200)).data,{ok:true});
  assert.equal(f.calls.at(-1).url.pathname,"/helix/chat/shoutouts");
  assert.deepEqual(Object.fromEntries(f.calls.at(-1).url.searchParams),{from_broadcaster_id:BROADCASTER,to_broadcaster_id:TARGET,moderator_id:BROADCASTER});
  assert.equal((await expectStatus(await post("account-tools",raid),200)).data.status,"pending");
  assert.deepEqual(Object.fromEntries(f.calls.at(-1).url.searchParams),{from_broadcaster_id:BROADCASTER,to_broadcaster_id:TARGET});
  assert.equal((await expectStatus(await post("account-tools",{action:"cancel-raid",expectedBroadcasterId:BROADCASTER,confirmed:true}),200)).data.status,"canceled");
  assert.deepEqual(Object.fromEntries(f.calls.at(-1).url.searchParams),{broadcaster_id:BROADCASTER});
  assert.equal(f.audit().length,3); assert.equal(f.calls.length,5);
});

test("moderation simulation is read-only while suspicious status requires separate confirmed write permission", async t => {
  const f = await fixture(t);
  const post = (body, options = {}) => f.route("moderation-extra", { method: "POST", body, ...options });
  const simulation = { action: "check-automod", message: "private simulation example" };
  f.connect(["moderation:read"]);
  await expectStatus(await post(simulation, { origin: "https://evil.test" }), 403);
  await expectStatus(await post({ ...simulation, userId: "999" }), 400);
  await expectStatus(await post(suspicious), 403, "TWITCH_EXTRA_SCOPE_REQUIRED");
  const result = await expectStatus(await post(simulation), 200);
  assert.deepEqual(result.data, { permitted: false });
  assert.equal(f.calls[0].url.pathname, "/helix/moderation/enforcements/status");
  assert.equal(f.calls[0].url.searchParams.get("broadcaster_id"), BROADCASTER);
  assert.deepEqual(JSON.parse(f.calls[0].init.body), { data: [{ msg_id: "1", msg_text: simulation.message }] });
  assert.equal(f.audit().length, 0, "a simulation should not create mutation audit entries");
  f.connect(["moderator:manage:suspicious_users"]);
  await expectStatus(await post(simulation), 403, "TWITCH_EXTRA_SCOPE_REQUIRED");
  await expectStatus(await post({ ...suspicious, confirmed: false }), 400, "TWITCH_EXTRA_CONFIRMATION_REQUIRED");
  await expectStatus(await post(suspicious, { origin: "https://evil.test" }), 403);
  await expectStatus(await post({ ...suspicious, broadcasterId: "999" }), 400);
  await expectStatus(await post({ ...suspicious, moderatorId: "999" }), 400);
  await expectStatus(await post({ action: "manage-held-automod", messageId: "foreign-message", confirmed: true }), 400);
  assert.equal(f.calls.length, 1);
  const updated = await expectStatus(await post(suspicious), 200);
  assert.deepEqual(updated.data, { status: "RESTRICTED" });
  assert.equal(f.calls.at(-1).url.pathname, "/helix/moderation/suspicious_users");
  assert.equal(f.calls.at(-1).url.searchParams.get("broadcaster_id"), BROADCASTER);
  assert.equal(f.calls.at(-1).url.searchParams.get("moderator_id"), BROADCASTER);
  assert.deepEqual(JSON.parse(f.calls.at(-1).init.body), { user_id: TARGET, status: "RESTRICTED" });
  const removed = await expectStatus(await post({ ...suspicious, status: "NO_TREATMENT" }), 200);
  assert.deepEqual(removed.data, { status: "NO_TREATMENT" });
  assert.equal(f.calls.at(-1).init.method, "DELETE");
  assert.equal(f.calls.at(-1).url.searchParams.get("user_id"), TARGET);
  assert.equal(f.audit().length, 2);
  for (const row of f.audit()) {
    assert.equal(row.action, "integration.twitch.moderation.suspicious_status_requested");
    assert.equal(row.entity_id, SITE + ":" + BROADCASTER);
    assert.deepEqual(JSON.parse(row.metadata_json), {});
  }
  assert.doesNotMatch(JSON.stringify(f.audit()), /90001|private simulation|extra-user-token|DETECTED_BAN_EVADER/u);
  await expectStatus(await f.route("moderation-extra", { query: "?kind=moderated-channels" }), 403);
  f.connect(["user:read:moderated_channels"]);
  const page = await expectStatus(await f.route("moderation-extra", { query: "?kind=moderated-channels&after=cursor%2F%2B" }), 200);
  assert.deepEqual(page.data, { items: [{ id: TARGET, login: "fixture_channel", name: "Some Channel" }], nextCursor: "next/opaque==" });
  assert.equal(f.calls.at(-1).url.searchParams.get("user_id"), BROADCASTER);
  assert.equal(f.calls.at(-1).url.searchParams.get("after"), "cursor/+");
  await expectStatus(await f.route("moderation-extra", { query: "?kind=moderated-channels&user_id=999" }), 400);
});

test("discovery/account reads keep site ownership and operation-specific scopes; read scope cannot block users", async t => {
  const f = await fixture(t);
  const editors = () => f.route("discovery", { query: "?kind=channel-editors" });
  const blocked = () => f.route("account-tools", { query: "?kind=blocked-users" });
  const block = body => f.route("account-tools", { method: "POST", body });
  await expectStatus(await editors(), 403);
  await expectStatus(await blocked(), 403);
  assert.equal(f.calls.length, 0);
  f.connect(["channel:read:editors", "user:read:blocked_users"]);
  const editorPage = await expectStatus(await editors(), 200);
  assert.deepEqual(editorPage.data, { items: [{ id: TARGET, name: "Editor", createdAt: "2026-01-01T10:00:00.000Z" }], nextCursor: null });
  assert.equal(f.calls.at(-1).url.searchParams.get("broadcaster_id"), BROADCASTER);
  const blockedPage = await expectStatus(await blocked(), 200);
  assert.deepEqual(blockedPage.data, { items: [{ id: TARGET, login: "fixture_user", name: "User" }], nextCursor: null });
  assert.equal(f.calls.at(-1).url.searchParams.get("broadcaster_id"), BROADCASTER);
  const action = { action: "block-user", userId: TARGET, confirmed: true };
  await expectStatus(await block(action), 403, "TWITCH_EXTRA_SCOPE_REQUIRED");
  f.connect(["user:manage:blocked_users"]);
  await expectStatus(await block({ ...action, broadcasterId: "999" }), 400);
  await expectStatus(await block({ ...action, confirmed: false }), 400);
  assert.equal(f.calls.length, 2);
  await expectStatus(await block(action), 200);
  assert.equal(f.calls.at(-1).init.method, "PUT");
  assert.equal(f.calls.at(-1).url.searchParams.get("target_user_id"), TARGET);
  const [entry] = f.audit();
  assert.equal(entry.action, "integration.twitch.account.block-user_requested");
  assert.deepEqual(JSON.parse(entry.metadata_json), {});
  assert.doesNotMatch(JSON.stringify(entry), /90001|extra-user-token/u);
  await expectStatus(await f.route("discovery", { query: "?kind=__proto__" }), 400);
  await expectStatus(await f.route("account-tools", { query: "?kind=constructor" }), 400);
});

test("new channel policy, guest and whisper routes enforce grants, confirmation, ownership and safe result", async t => {
  const f = await fixture(t);
  const post = (route,body) => f.route(route,{method:"POST",body});
  const policy={action:"set-language",language:"hu",confirmed:true};
  const guest={action:"send-invite",sessionId:"session-123",guestId:TARGET,confirmed:true};
  const whisper={action:"whisper",targetUserId:TARGET,message:"private whisper text",confirmed:true};
  for (const [name,body] of [["channel-policy",policy],["guest-star",guest],["user-extras",whisper]]) {
    await expectStatus(await post(name,body),403,"TWITCH_EXTRA_SCOPE_REQUIRED");
  }
  assert.equal(f.calls.length,0);
  f.connect(["channel:manage:broadcast","channel:manage:guest_star","user:manage:whispers"]);
  f.setRespond((url,init) => {
    if (url.pathname === "/helix/channels" && init.method === "GET") return Response.json({data:[{broadcaster_id:BROADCASTER,broadcaster_language:"hu",delay:0,content_classification_labels:["MatureGame"],is_branded_content:false}]});
    if (url.pathname === "/helix/channels" && init.method === "PATCH") return new Response(null,{status:204});
    if (url.pathname === "/helix/guest_star/invites") return new Response(null,{status:204});
    if (url.pathname === "/helix/whispers") return new Response(null,{status:204});
    throw new Error("unexpected");
  });
  await expectStatus(await f.route("channel-policy",{query:"?kind=settings"}),200);
  for (const [name,body] of [["channel-policy",policy],["guest-star",guest],["user-extras",whisper]]) {
    await expectStatus(await post(name,{...body,confirmed:false}),400,"TWITCH_EXTRA_CONFIRMATION_REQUIRED");
    await expectStatus(await post(name,{...body,broadcasterId:"999"}),400,"TWITCH_EXTRA_INVALID_REQUEST");
  }
  assert.equal(f.calls.length,1);
  await expectStatus(await post("channel-policy",policy),200);
  assert.equal(f.calls.at(-1).url.searchParams.get("broadcaster_id"),BROADCASTER);
  await expectStatus(await post("guest-star",guest),200);
  assert.equal(f.calls.at(-1).url.searchParams.get("broadcaster_id"),BROADCASTER);
  assert.equal(f.calls.at(-1).url.searchParams.get("moderator_id"),BROADCASTER);
  assert.deepEqual((await expectStatus(await post("user-extras",whisper),200)).data,{accepted:true,deliveryConfirmed:false});
  assert.equal(f.calls.at(-1).url.searchParams.get("from_user_id"),BROADCASTER);
  assert.equal(f.audit().length,3);
  assert.doesNotMatch(JSON.stringify(f.audit()),/90001|private whisper text|session-123/);
});

test("least-privilege alternatives permit seven private reads, prohibit mutations, and fence changed grants", async t => {
  const f = await fixture(t);
  const cases = [
    ["chat-actions","pinned","moderator:read:chat_messages","moderator:manage:chat_messages","/helix/chat/pins"],
    ["account-tools","markers","user:read:broadcast","channel:manage:broadcast","/helix/streams/markers"],
    ["account-tools","blocked-users","user:read:blocked_users","user:manage:blocked_users","/helix/users/blocks"],
    ["guest-star","get-settings","channel:read:guest_star","channel:manage:guest_star","/helix/guest_star/channel_settings"],
    ["guest-star","get-session","channel:read:guest_star","channel:manage:guest_star","/helix/guest_star/session"],
    ["guest-star","get-invites&query=session-123","channel:read:guest_star","channel:manage:guest_star","/helix/guest_star/invites"],
    ["user-extras","installed-extensions","user:read:broadcast","user:edit:broadcast","/helix/users/extensions/list"],
    ["user-extras","installed-extensions","user:read:broadcast","channel:manage:extensions","/helix/users/extensions/list"]
  ];
  for (const [route,kind,readScope,manageScope,path] of cases) {
    const read=()=>f.route(route,{query:"?kind="+kind});
    const response=()=>Response.json({data:kind==="get-settings"?[{is_moderator_send_live_enabled:false,slot_count:4,is_browser_source_audio_enabled:true,group_layout:"TILED",browser_source_token:"not exposed"}]:[],pagination:{}});
    for(const grant of [readScope,manageScope]) {
      f.connect([grant]);
      f.setRespond((url,init)=>{assert.equal(url.pathname,path);assert.equal(init.method,"GET");return response();});
      assert.doesNotMatch(JSON.stringify(await expectStatus(await read(),200)),/not exposed/);
    }
    f.connect([readScope]);
    f.setRespond(()=>{f.connect([]);return response();});
    await expectStatus(await read(),403,"TWITCH_EXTRA_SCOPE_REQUIRED");
    const count=f.calls.length;
    await expectStatus(await read(),403,"TWITCH_EXTRA_SCOPE_REQUIRED");
    assert.equal(f.calls.length,count);
  }
  f.connect(["moderator:read:chat_messages","user:read:broadcast","user:read:blocked_users","channel:read:guest_star"]);
  const count=f.calls.length;
  for(const [route,body] of [
    ["chat-actions",deletion],
    ["account-tools",{action:"block-user",userId:TARGET,confirmed:true}],
    ["guest-star",{action:"create-session",confirmed:true}],
    ["channel-policy",{action:"set-language",language:"hu",confirmed:true}]
  ]) await expectStatus(await f.route(route,{method:"POST",body}),403,"TWITCH_EXTRA_SCOPE_REQUIRED");
  assert.equal(f.calls.length,count);
  assert.deepEqual(f.audit(),[]);
});

test("Bits leaderboard is account- and scope-bound, strict about duplicate/foreign params, and fenced against grant changes", async t => {
  const f=await fixture(t);
  const read=(query="?kind=bits-leaderboard&period=week&count=30&start=2026-11-30&userId=42",user="admin")=>f.route("discovery",{query,user});
  await expectStatus(await read(),403,"TWITCH_EXTRA_SCOPE_REQUIRED");
  assert.equal(f.calls.length,0);
  f.connect(["bits:read"]);
  for(const q of [
    "?kind=bits-leaderboard&period=week&count=30",
    "?kind=bits-leaderboard&period=all&start=2026-11-30",
    "?kind=bits-leaderboard&period=all&count=101",
    "?kind=bits-leaderboard&count=10&count=20",
    "?kind=bits-leaderboard&broadcaster_id=999",
    "?kind=bits-leaderboard&after=cursor",
    "?kind=users&query=foo&count=5"
  ]) await expectStatus(await read(q),400,"TWITCH_EXTRA_INVALID_REQUEST");
  await expectStatus(await read(undefined,"viewer"),403,"SITE_ACCESS_DENIED");
  assert.equal(f.calls.length,0);
  const payload={data:[{user_id:"42",user_name:"Two",user_login:"two",rank:50,score:100}],date_range:{started_at:"2026-11-30T08:00:00Z",ended_at:"2026-12-07T08:00:00Z"},total:1};
  f.setRespond((url,init)=>{
    assert.equal(url.pathname,"/helix/bits/leaderboard");
    assert.equal(init.method,"GET");assert.deepEqual(Object.fromEntries(url.searchParams),{period:"week",count:"30",started_at:"2026-11-30T08:00:00Z",user_id:"42"});
    return Response.json(payload);
  });
  const result=await expectStatus(await read(),200);
  assert.equal(result.data.items[0].rank,50);assert.equal(result.data.leaderboard.returnedCount,1);
  assert.doesNotMatch(JSON.stringify(result.data),/user_id|userId/);
  f.setRespond(()=>{f.connect([]);return Response.json(payload);});
  await expectStatus(await read(),403,"TWITCH_EXTRA_SCOPE_REQUIRED");
  assert.equal(f.calls.length,2);
  assert.deepEqual(f.audit(),[]);
});

test("live directory is a scope-free connected admin read with strict discovery-only filter allowlist and connection fence",async t=>{
  const f=await fixture(t);
  const read=(query="?kind=live-directory&logins=first%2Csecond&gameIds=10%2C11&languages=hu%2Cen&first=1&before=opaque%2F%3D")=>f.route("discovery",{query});
  for(const q of [
    "?kind=live-directory&broadcaster_id=999","?kind=live-directory&query=foo","?kind=live-directory&after=abc&before=def",
    "?kind=live-directory&first=1&first=2","?kind=live-directory&logins=user%26user_id%3D99","?kind=users&query=first&languages=hu"
  ])await expectStatus(await read(q),400,"TWITCH_EXTRA_INVALID_REQUEST");
  await expectStatus(await f.route("discovery",{user:"viewer",query:"?kind=live-directory"}),403,"SITE_ACCESS_DENIED");
  assert.equal(f.calls.length,0);
  f.connect([]);
  const payload={data:[{id:"42",user_id:"7",user_login:"first",user_name:"First",type:"live",game_id:"10",game_name:"Example",title:"Live",viewer_count:10,started_at:"2026-12-01T10:00:00Z",language:"hu",tags:null}],pagination:{cursor:"next"}};
  f.setRespond((url,init)=>{
    assert.equal(url.pathname,"/helix/streams");assert.equal(init.method,"GET");
    assert.deepEqual(url.searchParams.getAll("user_login"),["first","second"]);
    assert.deepEqual(url.searchParams.getAll("game_id"),["10","11"]);
    assert.deepEqual(url.searchParams.getAll("language"),["hu","en"]);
    assert.equal(url.searchParams.get("first"),"1");assert.equal(url.searchParams.get("before"),"opaque/=");
    return Response.json(payload);
  });
  const result=await expectStatus(await read(),200);
  assert.equal(result.data.items[0].login,"first");assert.equal(result.data.nextCursor,"next");
  f.setRespond(()=>{f.connect([],SITE,"disconnected");return Response.json(payload);});
  await expectStatus(await read(),404,"INTEGRATION_CONNECTION_NOT_FOUND");
  assert.equal(f.calls.length,2);assert.deepEqual(f.audit(),[]);
});

test("chat catalog exposes exact public target reads without additional grants and fences private current-user emotes",async t=>{
  const f=await fixture(t);
  const read=(query,user="admin")=>f.route("discovery",{query,user});
  f.connect([]);
  assert.equal((await read("?kind=chat-catalog&resource=user-emotes&target=77")).status,403);
  for(const query of ["?kind=chat-catalog&resource=user-emotes&userId=99","?kind=chat-catalog&resource=global-badges&target=77","?kind=chat-catalog&resource=global-emotes&after=cursor","?kind=chat-catalog&resource=channel-emotes&target=77&target=88","?kind=users&query=test&resource=global-badges"])await expectStatus(await read(query),400,"TWITCH_EXTRA_INVALID_REQUEST");
  await expectStatus(await read("?kind=chat-catalog&resource=channel-emotes&target=77","viewer"),403,"SITE_ACCESS_DENIED");assert.equal(f.calls.length,0);
  const data={id:"emote-1",name:"Sample",emote_type:"subscriptions",emote_set_id:"22",owner_id:"77",format:["static"],scale:["1.0","2.0"],theme_mode:["dark","light"]};
  f.setRespond((url,init)=>{assert.equal(init.method,"GET");assert.equal(url.pathname,"/helix/chat/emotes");assert.deepEqual(Object.fromEntries(url.searchParams),{broadcaster_id:"77"});return Response.json({data:[data]});});
  const publicResult=await expectStatus(await read("?kind=chat-catalog&resource=channel-emotes&target=77"),200);
  assert.equal(publicResult.data.targetId,"77");
  f.connect(["user:read:emotes"]);
  f.setRespond((url,init)=>{assert.equal(init.method,"GET");assert.equal(url.pathname,"/helix/chat/emotes/user");assert.deepEqual(Object.fromEntries(url.searchParams),{broadcaster_id:"77",user_id:BROADCASTER,after:"old/opaque=="});return Response.json({data:[{...data,emote_type:"follower"}],pagination:{cursor:"next"}});});
  const personal=await expectStatus(await read("?kind=chat-catalog&resource=user-emotes&target=77&after=old%2Fopaque%3D%3D"),200);
  assert.equal(personal.data.nextCursor,"next");assert.equal(personal.data.items[0].emoteType,"follower");
  f.setRespond(()=>{f.connect([]);return Response.json({data:[{...data,emote_type:"follower"}]});});
  await expectStatus(await read("?kind=chat-catalog&resource=user-emotes&target=77"),403,"TWITCH_EXTRA_SCOPE_REQUIRED");
  assert.equal(f.calls.length,3);assert.deepEqual(f.audit(),[]);
});

test("public catalog uses connected site-owned token, strict route filters, no writes, and stale-link fence",async t=>{
  const f=await fixture(t);f.connect([]);
  const read=(query,user="admin")=>f.route("discovery",{query,user});
  for(const q of ["?kind=public-catalog&resource=channels&broadcaster_id=999","?kind=public-catalog&resource=games&after=x","?kind=public-catalog&resource=team&target=12&teamName=other","?kind=public-catalog&resource=channels&ids=12&ids=13","?kind=public-catalog&resource=search-channels&query=foo&first=101","?kind=users&query=test&teamName=foo"])await expectStatus(await read(q),400,"TWITCH_EXTRA_INVALID_REQUEST");
  await expectStatus(await read("?kind=public-catalog&resource=channels","viewer"),403,"SITE_ACCESS_DENIED");
  await expectStatus(await read("?kind=public-catalog&resource=channels","outsider"),403,"SITE_ACCESS_DENIED");
  await expectStatus(await read("?kind=public-catalog&resource=channels",null),401);assert.equal(f.calls.length,0);
  const payload={data:[{broadcaster_id:BROADCASTER,broadcaster_login:"own",broadcaster_name:"Own",broadcaster_language:"en",game_id:"",game_name:"",title:"",tags:[],content_classification_labels:[],is_branded_content:false}]};
  f.setRespond((url,init)=>{assert.equal(url.pathname,"/helix/channels");assert.equal(init.method,"GET");assert.deepEqual(url.searchParams.getAll("broadcaster_id"),[BROADCASTER]);return Response.json(payload);});
  const result=await expectStatus(await read("?kind=public-catalog&resource=channels"),200);assert.equal(result.data.items[0].id,BROADCASTER);
  f.setRespond((url,init)=>{assert.equal(url.pathname,"/helix/users");assert.equal(init.method,"GET");assert.deepEqual(url.searchParams.getAll("login"),["creator","other"]);return Response.json({data:[{id:"71",login:"creator",display_name:"Creator",broadcaster_type:"",created_at:"2020-01-01T00:00:00Z",profile_image_url:"",email:"private"}]});});
  const users=await expectStatus(await read("?kind=public-catalog&resource=users&logins=Creator,other"),200);assert.equal(users.data.items[0].login,"creator");assert.doesNotMatch(JSON.stringify(users),/private|email/);
  await expectStatus(await read("?kind=public-catalog&resource=users&logins=creator","outsider"),403,"SITE_ACCESS_DENIED");
  f.setRespond(()=>{f.connect([],SITE,"disconnected");return Response.json(payload);});
  await expectStatus(await read("?kind=public-catalog&resource=channels"),404,"INTEGRATION_CONNECTION_NOT_FOUND");assert.equal(f.calls.length,3);assert.deepEqual(f.audit(),[]);
});

test("batch clip downloads are scope-gated, private with bounded ownership and download GETs",async t=>{
  const f=await fixture(t);
  const request=(query,user="admin")=>f.route("account-tools",{query:"?kind=clip-download-batch&"+new URLSearchParams({query}),user});
  await expectStatus(await request("a,b"),403,"TWITCH_EXTRA_SCOPE_REQUIRED");
  f.connect(["editor:manage:clips"]);
  await expectStatus(await request("a,b","viewer"),403);
  for(const input of ["a,a","a, b","a,",Array.from({length:11},(_,i)=>"id"+i).join(",")])await expectStatus(await request(input),400,"TWITCH_EXTRA_INVALID_REQUEST");
  assert.equal(f.calls.length,0);
  f.setRespond((u,init)=>{
    if(u.pathname==="/helix/clips"){
      assert.deepEqual(u.searchParams.getAll("id"),["a","b"]);
      return Response.json({data:[{id:"a",broadcaster_id:BROADCASTER},{id:"b",broadcaster_id:"98765"}]});
    }
    assert.equal(u.pathname,"/helix/clips/downloads");
    assert.equal(u.searchParams.get("broadcaster_id"),BROADCASTER);
    assert.deepEqual(u.searchParams.getAll("clip_id"),["a"]);
    assert.equal(init.method,"GET");
    return Response.json({data:[{clip_id:"a",landscape_download_url:null,portrait_download_url:null,private:"not projected"}]});
  });
  const result=await request("a,b");
  assert.match(result.headers.get("cache-control"),/no-store/);
  const envelope=await expectStatus(result,200);
  assert.deepEqual(envelope.data,{items:[{clipId:"a",landscapeDownloadUrl:null,portraitDownloadUrl:null}],nextCursor:null});
  assert.equal(f.calls.length,2);assert.equal(f.audit().length,0);
  f.setRespond((u)=>{if(u.pathname==="/helix/clips")return Response.json({data:[{id:"a",broadcaster_id:BROADCASTER}]});
    f.connect([]);return Response.json({data:[{clip_id:"a",landscape_download_url:"https://production.assets.clips.twitchcdn.net/sensitive",portrait_download_url:null}]});});
  const revoked=await expectStatus(await request("a,b"),403,"TWITCH_EXTRA_SCOPE_REQUIRED");
  assert.doesNotMatch(JSON.stringify(revoked),/sensitive/);
});

test("tenant integration overview, account metadata and Helix resolve only the server-selected site grant/credentials",async t=>{
  const f=await fixture(t);f.connect(["user:read:blocked_users"]);
  const second=await encryptTwitchToken(ENCRYPTION,"other-site-token");
  f.db.prepare(`INSERT INTO site_twitch_connections SELECT 'other-link','site-other','outsider','98765','other_login',?,?,refresh_token_ciphertext,refresh_token_iv,
    scopes_json,access_token_expires_at,status,last_validated_at,updated_at,refresh_lock_token,refresh_lock_until FROM site_twitch_connections WHERE site_id=?`).run(second.ciphertext,second.iv,SITE);
  f.db.exec(`UPDATE users SET role='viewer' WHERE id='outsider';
    INSERT INTO social_provider_connections(id,site_id,provider,account_id,account_name,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,access_token_expires_at) VALUES('youtube-a','site-default','youtube','account-a','Brand A','a','iv','r','iv','2999-01-01'),
    ('youtube-b','site-other','youtube','account-b','Brand B','b','iv','r','iv','2999-01-01')`);
  await expectStatus(await f.overview("admin","site-other"),403,"SITE_ACCESS_DENIED");
  await expectStatus(await f.overview("outsider",SITE),403,"SITE_ACCESS_DENIED");
  const overview=await expectStatus(await f.overview("outsider","site-other"),200);
  assert.equal(overview.data.providers.find(row=>row.provider==="twitch").connection.account.id,"98765");
  assert.equal(overview.data.providers.find(row=>row.provider==="youtube").connection.account.id,"account-b");
  assert.doesNotMatch(JSON.stringify(overview),/Brand A|fixture|extra-user-token|other-site-token|Ciphertext|"12345"/);
  const own=await expectStatus(await f.route("connection",{siteId:"site-other",user:"outsider",spoofSite:SITE,query:"?siteId=site-default"}),200);
  assert.equal(own.data.connection.account.id,"98765");
  const youtube=await expectStatus(await f.route("connection",{siteId:"site-other",provider:"youtube",user:"outsider",spoofSite:SITE}),200);
  assert.equal(youtube.data.connection.account.id,"account-b");
  await expectStatus(await f.route("account-tools",{siteId:"site-other",user:"admin",query:"?kind=blocked-users"}),403);
  f.setAccess("other-site-token");f.setRespond((u,i)=>{
    assert.equal(u.pathname,"/helix/users/blocks");assert.equal(u.searchParams.get("broadcaster_id"),"98765");
    return Response.json({data:[{user_id:TARGET,user_login:"private_other",display_name:"Other Site User"}],pagination:{}});
  });
  const result=await expectStatus(await f.route("account-tools",{siteId:"site-other",user:"outsider",query:"?kind=blocked-users",spoofSite:SITE}),200);
  assert.match(JSON.stringify(result),/Other Site User/);assert.equal(f.calls.length,1);
  // A membership revocation while Helix is in flight must not disclose its private result.
  f.setRespond(()=>{f.db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id='site-other' AND user_id='outsider'").run();return Response.json({data:[{user_id:TARGET,user_login:"private_other",display_name:"Do not reveal"}],pagination:{}});});
  const late=await expectStatus(await f.route("account-tools",{siteId:"site-other",user:"outsider",query:"?kind=blocked-users"}),403,"SITE_ACCESS_DENIED");
  assert.doesNotMatch(JSON.stringify(late),/Do not reveal/);
  f.env.SITE_MEMBERSHIP_ENFORCEMENT="disabled";
  await expectStatus(await f.route("connection",{siteId:"site-other",user:"admin"}),403);
  await expectStatus(await f.route("connection",{siteId:SITE,user:"admin"}),200);
  assert.equal(f.calls.length,2);
});

test("Twitch OAuth routes bind callback state to exact tenant and current actor, with atomic membership recheck",async t=>{
  const f=await fixture(t);f.connect([]);
  // One admin legitimately belongs to both sites; state must still not cross.
  f.db.exec("INSERT INTO site_memberships VALUES ('admin','site-other','admin','active')");
  const start=await f.route("connect",{siteId:"site-other",query:"?preset=custom&scope=user%3Awrite%3Achat",spoofSite:SITE});
  assert.equal(start.status,302);
  const state=new URL(start.headers.get("location")).searchParams.get("state");
  assert.equal(f.db.prepare("SELECT site_id FROM twitch_oauth_states").get().site_id,"site-other");
  const callback=(siteId,user="admin",value=state)=>f.route("callback",{siteId,user,query:"?code=authorization-code&state="+encodeURIComponent(value),spoofSite:SITE});
  const wrong=await callback(SITE);
  assert.equal(wrong.status,303);assert.match(wrong.headers.get("location"),/status=invalid/);
  assert.equal(f.db.prepare("SELECT used_at FROM twitch_oauth_states").get().used_at,null);
  assert.equal(f.calls.length,0);
  const originalFetch=globalThis.fetch;let calls=0,revoke=true;
  globalThis.fetch=async (target,init)=>{
    ++calls;const url=new URL(String(target));
    if(url.pathname==="/oauth2/token"){
      assert.equal(init.redirect,"manual");assert.equal(init.body.get("redirect_uri"),ORIGIN+"/api/integrations/twitch/callback");
      return Response.json({access_token:"new-other-access",refresh_token:"new-other-refresh",expires_in:3600});
    }
    assert.equal(url.pathname,"/oauth2/validate");
    if(revoke)f.db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-other' AND user_id='admin'");
    return Response.json({client_id:CLIENT,user_id:"98765",login:"other_login",scopes:["user:write:chat"],expires_in:3600});
  };
  try{
    const late=await callback("site-other");
    assert.equal(late.status,303);assert.match(late.headers.get("location"),/status=invalid/);
    assert.equal(f.db.prepare("SELECT count(*) AS n FROM site_twitch_connections WHERE site_id='site-other'").get().n,0);
    assert.equal(f.db.prepare("SELECT broadcaster_id FROM site_twitch_connections WHERE site_id=?").get(SITE).broadcaster_id,BROADCASTER);
    assert.equal(calls,2);
    f.db.exec("UPDATE site_memberships SET status='active' WHERE site_id='site-other' AND user_id='admin'");
    revoke=false;
    const second=await f.route("connect",{siteId:"site-other",query:"?preset=custom&scope=user%3Awrite%3Achat"});
    const secondState=new URL(second.headers.get("location")).searchParams.get("state");
    const accepted=await callback("site-other","admin",secondState);
    assert.equal(accepted.status,303);assert.match(accepted.headers.get("location"),/status=connected/);
    assert.equal(f.db.prepare("SELECT broadcaster_id FROM site_twitch_connections WHERE site_id='site-other'").get().broadcaster_id,"98765");
    assert.equal(f.db.prepare("SELECT broadcaster_id FROM site_twitch_connections WHERE site_id=?").get(SITE).broadcaster_id,BROADCASTER);
    assert.equal(calls,4);
    const replay=await callback("site-other","admin",secondState);
    assert.match(replay.headers.get("location"),/status=invalid/);assert.equal(calls,4);
  }finally{globalThis.fetch=originalFetch}
});

test("atomic OAuth credential storage refuses late tenant admin grant loss for Twitch and YouTube",async t=>{
  const f=await fixture(t);f.connect([]);
  const {createTwitchAuthorizationUrl,exchangeTwitchCode}=await import("../src/core/twitch-oauth.ts");
  const {createSocialAuthorizationUrl,completeSocialAuthorization}=await import("../src/core/social-integrations.ts");
  Object.assign(f.env,{YOUTUBE_CLIENT_ID:"youtube-client",YOUTUBE_CLIENT_SECRET:"youtube-secret",INTEGRATIONS_TOKEN_ENCRYPTION_KEY:"local-fixture-key-32-long-only-tests"});
  const req=(provider,suffix="")=>new Request(ORIGIN+"/api/integrations/"+provider+"/callback"+suffix);
  const grant=(status)=>f.db.prepare("UPDATE site_memberships SET status=? WHERE user_id='outsider' AND site_id='site-other'").run(status);
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async (target,init)=>{
    const u=new URL(String(target));
    if(u.hostname==="id.twitch.tv"&&u.pathname.endsWith("/token"))return Response.json({access_token:"new-other-access",refresh_token:"new-other-refresh",expires_in:3600});
    if(u.hostname==="id.twitch.tv"&&u.pathname.endsWith("/validate"))return Response.json({client_id:CLIENT,user_id:"98765",login:"other_login",scopes:["user:write:chat"],expires_in:3600});
    if(u.hostname==="oauth2.googleapis.com"){assert.equal(init.redirect,"manual");return Response.json({access_token:"youtube-access",refresh_token:"youtube-refresh",scope:"https://www.googleapis.com/auth/youtube.readonly",expires_in:3600});}
    if(u.hostname==="www.googleapis.com"){assert.equal(init.redirect,"manual");return Response.json({items:[{id:"channel-b",snippet:{title:"Owned channel B"}}]});}
    throw Error("Unexpected test provider");
  };
  try{
    const tw=async()=>new URL(await createTwitchAuthorizationUrl(req("twitch","?preset=custom&scope=user%3Awrite%3Achat"),f.env,"outsider","site-other")).searchParams.get("state");
    await assert.rejects(()=>tw().then(state=>exchangeTwitchCode(req("twitch"),f.env,"code",state,"outsider","site-other",async()=>{grant("revoked")})),/ACCOUNT_MISMATCH/);
    assert.equal(f.db.prepare("SELECT count(*) AS n FROM site_twitch_connections WHERE site_id='site-other'").get().n,0);
    grant("active");
    const yt=async()=>new URL(await createSocialAuthorizationUrl(req("youtube"),f.env,"youtube","outsider","site-other")).searchParams.get("state");
    await assert.rejects(()=>yt().then(state=>completeSocialAuthorization(req("youtube"),f.env,"youtube","code",state,"outsider","site-other",async()=>{grant("revoked")})),/OAUTH_STATE_INVALID/);
    assert.equal(f.db.prepare("SELECT count(*) AS n FROM social_provider_connections WHERE site_id='site-other'").get().n,0);
    grant("active");
    await completeSocialAuthorization(req("youtube"),f.env,"youtube","code",await yt(),"outsider","site-other",async()=>{});
    const row=f.db.prepare("SELECT site_id,account_id,access_token_ciphertext FROM social_provider_connections").get();
    assert.equal(row.site_id,"site-other");assert.equal(row.account_id,"channel-b");assert.notEqual(row.access_token_ciphertext,"youtube-access");
    assert.equal(f.db.prepare("SELECT broadcaster_id FROM site_twitch_connections WHERE site_id=?").get(SITE).broadcaster_id,BROADCASTER);
  }finally{globalThis.fetch=originalFetch}
});

test("two tenant native chat writes use exact active actor, channel and credential despite a colliding message ID",async t=>{
 const f=await fixture(t);f.connect(["moderator:manage:chat_messages"]);
 const second=await encryptTwitchToken(ENCRYPTION,"peer-write-token");
 f.db.prepare(`INSERT INTO site_twitch_connections SELECT 'peer-link','site-other','outsider','98765','other_login',?,?,refresh_token_ciphertext,refresh_token_iv,
   scopes_json,access_token_expires_at,status,last_validated_at,updated_at,refresh_lock_token,refresh_lock_until FROM site_twitch_connections WHERE site_id=?`).run(second.ciphertext,second.iv,SITE);
 const a={...deletion,expectedBroadcasterId:BROADCASTER},b={...deletion,expectedBroadcasterId:"98765"};
 const post=(body,over={})=>f.route("chat-actions",{method:"POST",body,...over});
 const peer={siteId:"site-other",user:"outsider",spoofSite:SITE};
 await expectStatus(await post(b),409,"TWITCH_EXTRA_CONNECTION_CHANGED");
 await expectStatus(await post(deletion,peer),400,"TWITCH_EXTRA_INVALID_REQUEST");
 await expectStatus(await post(a,peer),409,"TWITCH_EXTRA_CONNECTION_CHANGED");
 await expectStatus(await post(b,{...peer,user:"admin"}),403,"SITE_ACCESS_DENIED");
 await expectStatus(await post(a,{secFetchSite:"same-site"}),403,"CSRF_ORIGIN_INVALID");
 assert.equal(f.calls.length,0);assert.equal(f.audit().length,0);
 await expectStatus(await post(a),200);
 f.setAccess("peer-write-token");
 await expectStatus(await post(b,peer),200);
 assert.deepEqual(f.calls.map(x=>Object.fromEntries(x.url.searchParams)),[
  {broadcaster_id:BROADCASTER,moderator_id:BROADCASTER,message_id:MSG},
  {broadcaster_id:"98765",moderator_id:"98765",message_id:MSG}
 ]);
 assert.deepEqual(f.audit().map(x=>x.entity_id),["site-default:"+BROADCASTER,"site-other:98765"]);
 f.db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-other' AND user_id='outsider'");
 await expectStatus(await post(b,peer),403,"SITE_ACCESS_DENIED");
 assert.equal(f.calls.length,2);
});
test("same-broadcaster token rotation during the audit blocks a native write",async t=>{
 const f=await fixture(t);f.connect(["moderator:manage:chat_messages"]);
 const sealed=await encryptTwitchToken(ENCRYPTION,"new-token-after-audit"),originalBatch=f.env.DB.batch;
 f.env.DB.batch=async stmts=>{
  const result=await originalBatch(stmts);
  f.db.prepare("UPDATE site_twitch_connections SET access_token_ciphertext=?,access_token_iv=? WHERE site_id=?").run(sealed.ciphertext,sealed.iv,SITE);
  return result;
 };
 await expectStatus(await f.route("chat-actions",{method:"POST",body:{...deletion,expectedBroadcasterId:BROADCASTER}}),409,"TWITCH_EXTRA_CONNECTION_CHANGED");
 assert.equal(f.calls.length,0);assert.equal(f.audit().length,1);
 assert.doesNotMatch(JSON.stringify(f.audit()),/new-token-after-audit|message-private/);
});
test("role revocation during a VOD ownership pre-read stops DELETE and suppresses audit intent",async t=>{
 const f=await fixture(t);f.connect(["channel:manage:videos"]);
 f.setRespond((url,init)=>{
  assert.equal(init.method,"GET");assert.equal(url.pathname,"/helix/videos");
  f.db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-default' AND user_id='admin'");
  return Response.json({data:[{id:"42",user_id:BROADCASTER,type:"archive"}]});
 });
 await expectStatus(await f.route("account-tools",{method:"POST",body:{action:"delete-video",videoId:"42",confirmed:true,expectedBroadcasterId:BROADCASTER}}),403,"SITE_ACCESS_DENIED");
 assert.equal(f.calls.length,1);assert.equal(f.audit().length,0);
});
test("post-effect membership loss returns uncertain without releasing provider data; simulation has an exact read fence",async t=>{
 const f=await fixture(t);f.connect(["user:edit"]);
 f.setRespond((url,init)=>{
  assert.equal(init.method,"PUT");
  f.db.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='site-default' AND user_id='admin'");
  return Response.json({data:[{id:BROADCASTER,description:"private-result-after-revocation"}]});
 });
 const uncertain=await expectStatus(await f.route("account-tools",{method:"POST",body:{action:"update-description",description:"new",confirmed:true,expectedBroadcasterId:BROADCASTER}}),502,"TWITCH_EXTRA_RESULT_UNCONFIRMED");
 assert.doesNotMatch(JSON.stringify(uncertain),/private-result/);assert.equal(f.calls.length,1);assert.equal(f.audit().length,1);
 f.db.exec("UPDATE site_memberships SET role='admin' WHERE site_id='site-default' AND user_id='admin'");
 f.connect(["moderation:read"]);const sealed=await encryptTwitchToken(ENCRYPTION,"changed-after-simulation");
 f.setRespond(()=>{
  f.db.prepare("UPDATE site_twitch_connections SET access_token_ciphertext=?,access_token_iv=? WHERE site_id=?").run(sealed.ciphertext,sealed.iv,SITE);
  return Response.json({data:[{msg_id:"1",is_permitted:true}]});
 });
 const blocked=await expectStatus(await f.route("moderation-extra",{method:"POST",body:{action:"check-automod",message:"private",expectedBroadcasterId:BROADCASTER}}),409,"TWITCH_CONNECTION_CHANGED");
 assert.equal(blocked.data,undefined);assert.equal(f.audit().length,1);assert.equal(f.calls.length,2);
});

test("atomic extra epoch rejects demotion and logout at the credential SELECT without affecting peer tenant",async t=>{
 const f=await fixture(t);f.connect(["moderator:manage:chat_messages"]);
 const second=await encryptTwitchToken(ENCRYPTION,"peer-epoch-token");
 f.db.prepare(`INSERT INTO site_twitch_connections SELECT 'peer-epoch-link','site-other','outsider','98765','other_login',?,?,refresh_token_ciphertext,refresh_token_iv,
   scopes_json,access_token_expires_at,status,last_validated_at,updated_at,refresh_lock_token,refresh_lock_until FROM site_twitch_connections WHERE site_id=?`).run(second.ciphertext,second.iv,SITE);
 const secondOrigin="https://other.example.test",token=generateTenantSessionToken(),peerHash=await hashTenantSessionToken(token,"site-other",new Request(secondOrigin));
 const insertSession=()=>f.db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(peerHash,"outsider","2999-01-01T00:00:00Z");
 insertSession();
 const peer={siteId:"site-other",user:"outsider",requestOrigin:secondOrigin,origin:secondOrigin,sessionToken:token};
 const peerPost=()=>f.route("chat-actions",{...peer,method:"POST",body:{...deletion,expectedBroadcasterId:"98765"}});
 const peerRead=()=>f.route("chat-actions",{...peer,query:"?kind=pinned"});
 f.setAccess("peer-epoch-token");
 f.onEpoch(()=>f.db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id='site-other' AND user_id='outsider'").run(),2);
 await expectStatus(await peerRead(),403,"SITE_ACCESS_DENIED");
 assert.equal(f.calls.length,0,"demotion at final read admission must precede all Helix traffic");
 f.db.exec("UPDATE site_memberships SET role='admin' WHERE site_id='site-other' AND user_id='outsider'");
 f.onEpoch(()=>f.db.prepare("DELETE FROM sessions WHERE token_hash=?").run(peerHash),4);
 await expectStatus(await peerPost(),401,"UNAUTHORIZED");
 assert.equal(f.calls.length,0,"logout during final epoch query blocks provider effect even after intent audit");
 assert.deepEqual(f.audit().map(row=>row.entity_id),["site-other:98765"]);
 insertSession();
 await expectStatus(await peerPost(),200);
 assert.equal(f.calls[0].url.searchParams.get("broadcaster_id"),"98765");
 f.setAccess(ACCESS);
 await expectStatus(await f.route("chat-actions",{method:"POST",body:{...deletion,expectedBroadcasterId:BROADCASTER}}),200);
 assert.equal(f.calls[1].url.searchParams.get("broadcaster_id"),BROADCASTER);

 // Existing first-site compatibility keeps its live legacy role and session
 // in the same snapshot; no global role can authorize a secondary tenant.
 f.env.SITE_MEMBERSHIP_ENFORCEMENT="disabled";
 f.onEpoch(()=>f.db.exec("UPDATE users SET role='viewer' WHERE id='admin'"),2);
 await expectStatus(await f.route("chat-actions",{query:"?kind=pinned"}),403,"FORBIDDEN");
 assert.equal(f.calls.length,2);
 await expectStatus(await peerRead(),403,"SITE_ACCESS_DENIED");
 f.db.exec("UPDATE users SET role='admin' WHERE id='admin'");
 await expectStatus(await f.route("chat-actions",{query:"?kind=pinned"}),200);
 assert.equal(f.calls.length,3);
});

test("advanced media and app diagnostics are own-channel, own-host and per-hop grant fenced for two v2 tenants",async t=>{
  const f=await fixture(t),peerSite="site-other",peerOrigin="https://other.example.test",peerId="98765",peerAccess="peer-extra-media-token";
  f.connect(["channel:manage:clips","user:read:broadcast","user:edit:broadcast"]);
  const second=await encryptTwitchToken(ENCRYPTION,peerAccess);
  f.db.prepare(`INSERT INTO site_twitch_connections SELECT 'peer-media-link','site-other','outsider','98765','other_login',?,?,refresh_token_ciphertext,refresh_token_iv,
    ?,access_token_expires_at,status,last_validated_at,updated_at,refresh_lock_token,refresh_lock_until FROM site_twitch_connections WHERE site_id=?`)
    .run(second.ciphertext,second.iv,JSON.stringify(["editor:manage:clips","user:read:broadcast","user:edit:broadcast"]),SITE);
  f.db.exec(`ALTER TABLE sites ADD COLUMN name TEXT DEFAULT 'Fixture creator';
    CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT NOT NULL,status TEXT NOT NULL,verified_at TEXT);
    INSERT INTO site_domains VALUES ('creator.test','site-default','verified','2026-12-01T00:00:00Z'),
      ('other.example.test','site-other','verified','2026-12-01T00:00:00Z');`);
  Object.assign(f.env,{SITE_TENANT_ADMIN_ENABLED:"enabled",SITE_HOST_BINDINGS:JSON.stringify({"creator.test":SITE,"other.example.test":peerSite})});
  const firstToken=generateTenantSessionToken(),peerToken=generateTenantSessionToken();
  const firstHash=await hashTenantSessionToken(firstToken,SITE,new Request(ORIGIN)),peerHash=await hashTenantSessionToken(peerToken,peerSite,new Request(peerOrigin));
  f.db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(firstHash,"admin","2999-01-01T00:00:00Z");
  const addPeerSession=()=>f.db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(peerHash,"outsider","2999-01-01T00:00:00Z");
  addPeerSession();
  const first={sessionToken:firstToken},peer={siteId:peerSite,user:"outsider",requestOrigin:peerOrigin,origin:peerOrigin,sessionToken:peerToken,spoofSite:SITE};
  const query=(ids,options=first)=>f.route("account-tools",{query:"?kind=clip-download-batch&"+new URLSearchParams({query:ids}),...options});
  const auth=options=>f.route("user-extras",{query:"?kind=authorization",...options});
  let mode="normal",activeChannel=BROADCASTER;
  const calls=[];
  const oldFetch=globalThis.fetch;
  globalThis.fetch=async (target,init={})=>{
    const url=new URL(String(target));calls.push({url,init});
    assert.equal(init.redirect,"manual");
    if(url.hostname==="id.twitch.tv"){
      assert.equal(url.pathname,"/oauth2/token");assert.equal(init.body.get("client_secret"),SECRET);
      if(mode==="logout-during-app")f.db.prepare("DELETE FROM sessions WHERE token_hash=?").run(peerHash);
      if(mode==="rotate-app")f.env.TWITCH_CLIENT_SECRET="rotated-app-secret";
      return Response.json({access_token:"app-diag-token",expires_in:3600,token_type:"bearer"});
    }
    assert.equal(url.hostname,"api.twitch.tv");assert.equal(init.headers["Client-Id"],CLIENT);
    if(url.pathname==="/helix/authorization/users"){
      assert.equal(init.headers.Authorization,"Bearer app-diag-token");assert.equal(url.searchParams.get("user_id"),activeChannel);
      return Response.json({data:[{user_id:activeChannel,has_authorized:true,scopes:["channel:manage:clips","editor:manage:clips","user:read:broadcast","user:edit:broadcast","user:manage:whispers"]}]});
    }
    assert.equal(init.headers.Authorization,"Bearer "+(activeChannel===BROADCASTER?ACCESS:peerAccess));
    if(url.pathname==="/helix/clips"){
      const ids=url.searchParams.getAll("id");
      if(mode==="revoke-host")f.db.exec("UPDATE site_domains SET verified_at=NULL WHERE hostname='other.example.test'");
      return Response.json({data:ids.filter(id=>["FirstClip","PeerClip"].includes(id)).map(id=>({id,broadcaster_id:id==="FirstClip"?BROADCASTER:peerId}))});
    }
    if(url.pathname==="/helix/clips/downloads"){
      assert.equal(url.searchParams.get("broadcaster_id"),activeChannel);
      assert.equal(url.searchParams.get("editor_id"),activeChannel);
      const id=activeChannel===BROADCASTER?"FirstClip":"PeerClip";
      assert.deepEqual(url.searchParams.getAll("clip_id"),[id]);
      return Response.json({data:[{clip_id:id,landscape_download_url:"https://production.assets.clips.twitchcdn.net/"+id+"?sig=private",portrait_download_url:null}]});
    }
    if(url.pathname==="/helix/streams/markers"){
      assert.equal(url.searchParams.get("user_id"),activeChannel);
      return Response.json({data:[{user_id:"44444",videos:[{video_id:"23456",markers:[{id:"peer-marker",description:"PRIVATE PEER MARKER",position_seconds:3,created_at:"2026-12-06T08:13:52Z"}]}]}]});
    }
    if(url.pathname==="/helix/videos")return Response.json({data:[{id:"23456",user_id:peerId,type:"archive"}]});
    if(url.pathname==="/helix/users/extensions"&&init.method==="GET"){
      if(mode==="demote-extension")f.db.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='site-other' AND user_id='outsider'");
      return Response.json({data:{panel:{"1":{active:true,id:"old-ext",version:"1",name:"Old"},"2":{active:false},"3":{active:false}},overlay:{"1":{active:false}},component:{"1":{active:false},"2":{active:false},"3":{active:false}}}});
    }
    throw Error("Unexpected or unfenced provider hop: "+url.pathname);
  };
  try{
    await expectStatus(await query("FirstClip,PeerClip",{...peer,sessionToken:firstToken}),401);
    assert.equal(calls.length,0);
    const firstLinks=await expectStatus(await query("FirstClip,PeerClip"),200);
    assert.deepEqual(firstLinks.data.items.map(x=>x.clipId),["FirstClip"]);
    assert.doesNotMatch(JSON.stringify(firstLinks),/PeerClip/);
    const beforeForeign=calls.length;
    const foreign=await expectStatus(await query("PeerClip"),200);
    assert.deepEqual(foreign.data.items,[]);
    assert.deepEqual(calls.slice(beforeForeign).map(x=>x.url.pathname),["/helix/clips"],"no signed URL request for foreign clip");
    const wrongMarkers=await expectStatus(await f.route("account-tools",{query:"?kind=markers",...first}),403,"TWITCH_EXTRA_FORBIDDEN");
    assert.doesNotMatch(JSON.stringify(wrongMarkers),/PRIVATE PEER MARKER/);
    const firstAuth=await expectStatus(await auth(first),200);
    assert.deepEqual(firstAuth.data.scopes,["channel:manage:clips","user:read:broadcast","user:edit:broadcast"]);
    activeChannel=peerId;
    const peerLinks=await expectStatus(await query("FirstClip,PeerClip",peer),200);
    assert.deepEqual(peerLinks.data.items.map(x=>x.clipId),["PeerClip"]);
    assert.doesNotMatch(JSON.stringify(peerLinks),/FirstClip/);
    const peerMarkers=await expectStatus(await f.route("account-tools",{query:"?kind=markers",...peer}),200);
    assert.equal(peerMarkers.data.items[0].description,"PRIVATE PEER MARKER");
    const peerAuth=await expectStatus(await auth(peer),200);
    assert.deepEqual(peerAuth.data.scopes,["editor:manage:clips","user:read:broadcast","user:edit:broadcast"]);
    assert.doesNotMatch(JSON.stringify(peerAuth),/channel:manage:clips|user:manage:whispers/);

    mode="revoke-host";const beforeHost=calls.length;
    await expectStatus(await query("PeerClip",peer),403,"SITE_ACCESS_DENIED");
    assert.deepEqual(calls.slice(beforeHost).map(x=>x.url.pathname),["/helix/clips"],"host proof lost before signed-URL request");
    f.db.exec("UPDATE site_domains SET verified_at='2026-12-01T00:00:00Z' WHERE hostname='other.example.test'");
    mode="logout-during-app";const beforeLogout=calls.length;
    await expectStatus(await auth(peer),401,"UNAUTHORIZED");
    assert.deepEqual(calls.slice(beforeLogout).map(x=>x.url.pathname),["/oauth2/token"],"logout during app exchange prevents diagnostic request");
    addPeerSession();
    mode="rotate-app";const beforeRotate=calls.length;
    await expectStatus(await auth(peer),409,"TWITCH_CONNECTION_CHANGED");
    assert.deepEqual(calls.slice(beforeRotate).map(x=>x.url.pathname),["/oauth2/token"]);
    f.env.TWITCH_CLIENT_SECRET=SECRET;
    mode="demote-extension";const beforeExtension=calls.length;
    await expectStatus(await f.route("user-extras",{...peer,method:"POST",body:{action:"update-extension",confirmed:true,expectedBroadcasterId:peerId,
      update:{kind:"panel",slot:1,expected:{id:"old-ext",version:"1"},operation:{type:"replace",id:"new-ext",version:"2"}}}}),403,"SITE_ACCESS_DENIED");
    assert.deepEqual(calls.slice(beforeExtension).map(x=>x.url.pathname),["/helix/users/extensions"],"demotion stops second extension read and PUT");
    assert.equal(f.audit().length,0);
    mode="normal";activeChannel=BROADCASTER;
    await expectStatus(await query("FirstClip"),200);
  }finally{globalThis.fetch=oldFetch;}
});

test("all native extra readers recheck exact tenant authority at the final provider read boundary",async t=>{
 const f=await fixture(t),peerSite="site-other",peerOrigin="https://other.example.test",peerId="98765",peerAccess="peer-extra-read-token";
 const scopes=["moderator:read:chat_messages","moderation:read","user:read:moderated_channels","channel:read:editors","user:read:emotes","channel:read:guest_star","moderator:read:followers","analytics:read:games"];
 f.connect(scopes);
 const second=await encryptTwitchToken(ENCRYPTION,peerAccess);
 f.db.prepare(`INSERT INTO site_twitch_connections SELECT 'peer-native-extra-read','site-other','outsider','98765','other_login',?,?,refresh_token_ciphertext,refresh_token_iv,
   scopes_json,access_token_expires_at,status,last_validated_at,updated_at,refresh_lock_token,refresh_lock_until FROM site_twitch_connections WHERE site_id=?`).run(second.ciphertext,second.iv,SITE);
 f.db.exec(`ALTER TABLE sites ADD COLUMN name TEXT DEFAULT 'Fixture creator';
   CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT NOT NULL,status TEXT NOT NULL,verified_at TEXT);
   INSERT INTO site_domains VALUES ('creator.test','site-default','verified','2026-12-01T00:00:00Z'),('other.example.test','site-other','verified','2026-12-01T00:00:00Z');`);
 Object.assign(f.env,{SITE_TENANT_ADMIN_ENABLED:"enabled",SITE_HOST_BINDINGS:JSON.stringify({"creator.test":SITE,"other.example.test":peerSite})});
 const firstToken=generateTenantSessionToken(),peerToken=generateTenantSessionToken();
 for(const [token,site,origin,user] of [[firstToken,SITE,ORIGIN,"admin"],[peerToken,peerSite,peerOrigin,"outsider"]]){
   f.db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(await hashTenantSessionToken(token,site,new Request(origin)),user,"2999-01-01T00:00:00Z");
 }
 const first={sessionToken:firstToken},peer={siteId:peerSite,user:"outsider",requestOrigin:peerOrigin,origin:peerOrigin,sessionToken:peerToken,spoofSite:SITE};
 const reads=[
  ["chat-actions",{query:"?kind=pinned"},"/helix/chat/pins","broadcaster_id"],
  ["chat-actions",{query:"?kind=shared-session"},"/helix/shared_chat/session","broadcaster_id"],
  ["moderation-extra",{query:"?kind=moderated-channels"},"/helix/moderation/channels","user_id"],
  ["moderation-extra",{method:"POST",body:{action:"check-automod",message:"private simulation"}},"/helix/moderation/enforcements/status","broadcaster_id"],
  ["discovery",{query:"?kind=channel-editors"},"/helix/channels/editors","broadcaster_id"],
  ["discovery",{query:"?kind=live-directory"},"/helix/streams"],
  ["discovery",{query:"?kind=chat-catalog&resource=user-emotes"},"/helix/chat/emotes/user","user_id"],
  ["discovery",{query:"?kind=public-catalog&resource=channels"},"/helix/channels","broadcaster_id"],
  ["discovery",{query:"?kind=public-media&resource=clips&targetKind=ids&ids=CollisionClip"},"/helix/clips"],
  ["guest-star",{query:"?kind=get-session"},"/helix/guest_star/session","broadcaster_id"],
  ["channel-policy",{query:"?kind=settings"},"/helix/channels","broadcaster_id"],
  ["audience",{query:"?kind=followers"},"/helix/channels/followers","broadcaster_id"],
  ["developer-analytics",{query:"?kind=games"},"/helix/analytics/games"],
  ["content-library",{query:"?kind=videos"},"/helix/videos","user_id"]
 ];
 // A controlled provider rejection proves the valid peer operation actually
 // reaches the provider with the independently derived actor credentials.
 f.setRespond(()=>new Response(null,{status:400}));
 for(const [action,options,path,actorParam] of reads){
   const before=f.calls.length;
   await expectStatus(await f.route(action,{...options,...peer,sessionToken:firstToken}),401);
   f.setAccess(peerAccess);
   // The route-level snapshot is already captured and checked. Revoke at
   // the adapter's own admission; no private data can cross to the provider.
   f.onEpoch(()=>f.db.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='site-other' AND user_id='outsider'"),3);
   await expectStatus(await f.route(action,{...options,...peer}),403,"SITE_ACCESS_DENIED");
   assert.equal(f.calls.length,before,action+" must stop before Helix traffic after late role loss");
   f.db.exec("UPDATE site_memberships SET role='admin' WHERE site_id='site-other' AND user_id='outsider'");
   await expectStatus(await f.route(action,{...options,...peer}),400,"TWITCH_EXTRA_PROVIDER_REJECTED");
   assert.equal(f.calls.at(-1).url.pathname,path);
   if(actorParam)assert.equal(f.calls.at(-1).url.searchParams.get(actorParam),peerId);
   f.setAccess(ACCESS);
   await expectStatus(await f.route(action,{...options,...first}),400,"TWITCH_EXTRA_PROVIDER_REJECTED");
   assert.equal(f.calls.at(-1).url.pathname,path);
   if(actorParam)assert.equal(f.calls.at(-1).url.searchParams.get(actorParam),BROADCASTER);
   assert.equal(f.calls.length,before+2);
 }
 assert.equal(f.audit().length,0,"read-only provider simulations and actual GETs never create mutation audits");
});

test("provider errors cannot bypass a post-effect grant fence or disclose stale account observations",async t=>{
 const f=await fixture(t);f.connect(["moderator:manage:chat_messages"]);
 const revoke=()=>f.db.exec("UPDATE site_memberships SET role='viewer' WHERE user_id='admin' AND site_id='site-default'");
 const restore=()=>f.db.exec("UPDATE site_memberships SET role='admin' WHERE user_id='admin' AND site_id='site-default'");
 const write=()=>f.route("chat-actions",{method:"POST",body:{...deletion,expectedBroadcasterId:BROADCASTER}});
 const read=()=>f.route("chat-actions",{query:"?kind=pinned"});
 for(const providerStatus of [400,401,403,429,500]){
   f.setRespond(()=>{revoke();return new Response("private provider observation",{status:providerStatus});});
   const uncertain=await expectStatus(await write(),502,"TWITCH_EXTRA_RESULT_UNCONFIRMED");
   assert.doesNotMatch(JSON.stringify(uncertain),/private provider observation/);
   restore();
   const denied=await expectStatus(await read(),403,"SITE_ACCESS_DENIED");
   assert.doesNotMatch(JSON.stringify(denied),/private provider observation/);
   restore();
 }
 assert.equal(f.calls.length,10,"no failed observation or write is automatically retried");
 assert.equal(f.audit().length,5);
 // Exact provider error classification is still available while the
 // originating actor and credential epoch remain valid.
 f.setRespond(()=>new Response(null,{status:429}));
 await expectStatus(await write(),429,"TWITCH_EXTRA_RATE_LIMITED");
 await expectStatus(await read(),429,"TWITCH_EXTRA_RATE_LIMITED");
});

test("tenant policy update re-reads current state, sends each exact field once, refuses no-op, provider rejects and post-effect role drift",async t=>{
 const f=await fixture(t);f.connect(["channel:manage:broadcast"]);
 Object.assign(f.env,{TWITCH_TENANT_MANAGEMENT_EXTRA_READ_READY:"enabled",TWITCH_TENANT_MANAGEMENT_WRITE_READY:"enabled",TWITCH_TENANT_MANAGEMENT_NATIVE_SETTINGS_WRITE_READY:"enabled"});
 let snapshot={language:"hu",delaySeconds:0,classificationLabels:["MatureGame"],brandedContent:false},mode="ready",writes=[];
 const post=(action,expectedPolicy=structuredClone(snapshot))=>f.route("channel-policy-update",{method:"POST",body:{confirmed:true,expectedBroadcasterId:BROADCASTER,expectedPolicy,...action}});
 f.setRespond((u,init)=>{
  assert.equal(u.href,"https://api.twitch.tv/helix/channels?broadcaster_id="+BROADCASTER);
  if(init.method==="GET"){
   if(mode==="foreign")return Response.json({data:[{broadcaster_id:TARGET,broadcaster_language:"hu",delay:0,content_classification_labels:["MatureGame"],is_branded_content:false}]});
   if(mode==="scope-read")f.connect([]);
   return Response.json({data:[{broadcaster_id:BROADCASTER,broadcaster_language:snapshot.language,delay:snapshot.delaySeconds,content_classification_labels:[...snapshot.classificationLabels].reverse(),is_branded_content:snapshot.brandedContent}]});
  }
  assert.equal(init.method,"PATCH");const body=JSON.parse(init.body);assert.equal(Object.keys(body).length,1);writes.push(body);
  if(mode==="provider400")return Response.json({message:"private eligibility reason"},{status:400});
  if(mode==="provider429")return Response.json({message:"private limit reason"},{status:429});
  if(Object.hasOwn(body,"broadcaster_language"))snapshot.language=body.broadcaster_language;
  if(Object.hasOwn(body,"delay"))snapshot.delaySeconds=body.delay;
  if(Object.hasOwn(body,"content_classification_labels")){const label=body.content_classification_labels[0];snapshot.classificationLabels=snapshot.classificationLabels.filter(id=>id!==label.id);if(label.is_enabled)snapshot.classificationLabels.push(label.id);}
  if(Object.hasOwn(body,"is_branded_content"))snapshot.brandedContent=body.is_branded_content;
  if(mode==="revoke-write")f.db.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-default' AND user_id='admin'");
  return new Response(null,{status:204});
 });
 const before=f.calls.length;
 for(const [action,provider] of [[{action:"set-language",language:"de"},{broadcaster_language:"de"}],[{action:"set-delay",delaySeconds:120},{delay:120}],[{action:"set-label",labelId:"Gambling",enabled:true},{content_classification_labels:[{id:"Gambling",is_enabled:true}]}],[{action:"set-branded-content",enabled:true},{is_branded_content:true}]]){
  assert.deepEqual((await expectStatus(await post(action),200)).data,{ok:true});assert.deepEqual(writes.at(-1),provider);
 }
 assert.equal(f.calls.length,before+8);assert.equal(f.audit().length,4);
 await expectStatus(await post({action:"set-language",language:"de"}),409,"TWITCH_CHANNEL_POLICY_PRECONDITION_FAILED");
 await expectStatus(await post({action:"set-label",labelId:"MatureGame",enabled:false}),400);
 await expectStatus(await post({action:"set-language",language:"en"},{...snapshot,otherProperty:true}),400);
 await expectStatus(await post({action:"set-delay",delaySeconds:900},{...snapshot,delaySeconds:0}),409,"TWITCH_CHANNEL_POLICY_PRECONDITION_FAILED");
 const [saved]=[...snapshot.classificationLabels];assert.equal(saved,"MatureGame");
 f.connect(["user:edit:broadcast"]);await expectStatus(await post({action:"set-language",language:"en"}),403,"TWITCH_EXTRA_SCOPE_REQUIRED");f.connect(["channel:manage:broadcast"]);
 mode="foreign";await expectStatus(await post({action:"set-language",language:"en"}),502);
 mode="scope-read";await expectStatus(await post({action:"set-language",language:"en"}),403);f.connect(["channel:manage:broadcast"]);
 assert.equal(writes.length,4);assert.equal(f.audit().length,4);
 mode="provider400";await expectStatus(await post({action:"set-delay",delaySeconds:240}),400,"TWITCH_EXTRA_PROVIDER_REJECTED");
 mode="provider429";await expectStatus(await post({action:"set-branded-content",enabled:false}),429,"TWITCH_EXTRA_RATE_LIMITED");
 mode="revoke-write";await expectStatus(await post({action:"set-branded-content",enabled:false}),502,"TWITCH_EXTRA_RESULT_UNCONFIRMED");
 assert.equal(writes.length,7);assert.equal(f.audit().length,7);assert.doesNotMatch(JSON.stringify(f.audit()),/MatureGame|Gambling|expectedPolicy|private eligibility/);
 await expectStatus(await post({action:"set-language",language:"en"}),403);assert.equal(writes.length,7);
});
