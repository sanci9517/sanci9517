import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { hashSessionToken } from "../src/core/auth/session.ts";
import { encryptTwitchToken } from "../src/core/twitch-crypto.ts";

const SITE = "site-default", ADMIN = "admin", VIEWER = "viewer";
const CLIENT = "points-route-client", SECRET = "points-route-secret", ENCRYPTION = "points-route-encryption";
const ACCESS = "points-user-token", REWARD = "1a2b3c4d-1234-5678-9abc-123456789abc";
function providerReward(overrides = {}) {
  return { id: REWARD, broadcaster_id: "12345", title: "Hydrate", prompt: "", cost: 1000, background_color: "#9147ff",
    is_enabled: true, is_user_input_required: false, is_paused: false, is_in_stock: true,
    should_redemptions_skip_request_queue: false, redemptions_redeemed_current_stream: 1, cooldown_expires_at: null,
    max_per_stream_setting: { is_enabled: false, max_per_stream: 0 }, max_per_user_per_stream_setting: { is_enabled: false, max_per_user_per_stream: 0 },
    global_cooldown_setting: { is_enabled: false, global_cooldown_seconds: 0 }, ...overrides };
}
function providerRedemption(status = "UNFULFILLED") {
  return { id: "987654321", broadcaster_id: "12345", user_id: "1144260301", user_name: "viewer", user_login: "viewer",
    user_input: "hello", status, redeemed_at: "2026-12-05T02:00:00Z", reward: { id: REWARD, title: "Hydrate", prompt: "", cost: 1000 } };
}

test("channel points routes require the site admin, owned connection, granted scope and same-origin writes", async t => {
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
  const encryptedAccess = await encryptTwitchToken(ENCRYPTION, ACCESS), encryptedRefresh = await encryptTwitchToken(ENCRYPTION, "refresh-secret");
  let scopes = ["channel:manage:redemptions"];
  const insertConnection = () => db.prepare(`INSERT OR REPLACE INTO site_twitch_connections VALUES
    ('points-connection',?,'admin','12345','fixture',?,?,?,?,?,?,'connected',?,CURRENT_TIMESTAMP,NULL,NULL)`)
    .run(SITE, encryptedAccess.ciphertext, encryptedAccess.iv, encryptedRefresh.ciphertext, encryptedRefresh.iv, JSON.stringify(scopes), new Date(Date.now() + 3_600_000).toISOString(), new Date().toISOString());
  insertConnection();
  const env = {
    DB: {
      prepare(sql) {
        const statement = db.prepare(sql); let binds = [];
        return { bind(...values) { binds = values; return this; }, async first() { return statement.get(...binds) ?? null; }, async run() { return statement.run(...binds); } };
      },
      async batch(statements) { return Promise.all(statements.map(statement => statement.run())); }
    }, SITE_MEMBERSHIP_ENFORCEMENT: "disabled", TWITCH_CLIENT_ID: CLIENT, TWITCH_CLIENT_SECRET: SECRET, TWITCH_TOKEN_ENCRYPTION_KEY: ENCRYPTION
  };
  const apiCalls = [];
  let currentRedemption = providerRedemption(), bulkRows = null, revokeDuringPreflight = false;
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async (target, init = {}) => {
    const url = new URL(String(target)); apiCalls.push({ url, init });
    if (!url.pathname.includes("channel_points/custom_rewards")) throw new Error("Unexpected Twitch endpoint");
    if (init.method === "DELETE") return new Response(null, { status: 204 });
    if (init.method === "PATCH" && url.pathname.endsWith("/redemptions")) {
      currentRedemption = providerRedemption(JSON.parse(init.body).status);
      return Response.json({ data: [currentRedemption] });
    }
    if (init.method === "POST") return Response.json({ data: [providerReward()] });
    if (init.method === "PATCH") return Response.json({ data: [providerReward()] });
    if (url.pathname.endsWith("/redemptions")) { if(revokeDuringPreflight){scopes=["channel:read:redemptions"];insertConnection();} return Response.json({ data: bulkRows ?? [currentRedemption], pagination: { cursor: "opaque" } }); }
    const manageable = url.searchParams.get("only_manageable_rewards") === "true";
    if (url.searchParams.has("id") && manageable && url.searchParams.get("id") !== REWARD) return Response.json({ data: [] });
    return Response.json({ data: url.searchParams.get("only_manageable_rewards") === "false" ? [providerReward()] : [providerReward()] });
  };
  t.after(() => { globalThis.fetch = oldFetch; });
  const { socialProviderRoute } = await import("../src/routes/integrations/social.ts");
  const makeRequest = (user, method = "GET", body = null, origin = "https://creator.test", query = "") => new Request(`https://creator.test/api/integrations/twitch/channel-points${query}`, {
    method, headers: { Cookie: `sanci9517_session=${user}-cookie`, ...(origin ? { Origin: origin } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  assert.equal((await socialProviderRoute(makeRequest(VIEWER), env, "twitch", "channel-points", "site-default")).status, 403);
  assert.equal(apiCalls.length, 0, "viewers cannot initiate Twitch reward reads");
  scopes = []; insertConnection();
  assert.equal((await socialProviderRoute(makeRequest(ADMIN), env, "twitch", "channel-points", "site-default")).status, 403);
  assert.equal(apiCalls.length, 0, "the returned scope is checked before Helix");
  scopes = ["channel:read:redemptions"]; insertConnection();
  const readOnly = await socialProviderRoute(makeRequest(ADMIN), env, "twitch", "channel-points", "site-default");
  assert.equal(readOnly.status, 200, "Twitch read-only consent can inspect rewards and redemptions");
  assert.equal(apiCalls.length, 2);
  const readOnlyWrite = await socialProviderRoute(makeRequest(ADMIN, "POST", { action: "create", settings: {} }), env, "twitch", "channel-points", "site-default");
  assert.equal(readOnlyWrite.status, 403, "read-only OAuth never enables writes");
  assert.equal(apiCalls.length, 2);
  scopes = ["channel:manage:redemptions"]; insertConnection();
  assert.equal((await socialProviderRoute(makeRequest(ADMIN, "POST", { action: "delete", rewardId: REWARD, confirm: true }, "https://evil.test"), env, "twitch", "channel-points", "site-default")).status, 403);
  assert.equal(apiCalls.length, 2);

  const loaded = await socialProviderRoute(makeRequest(ADMIN), env, "twitch", "channel-points", "site-default");
  assert.equal(loaded.status, 200);
  const payload = await loaded.json();
  assert.equal(payload.data.rewards[0].manageable, true);
  assert.equal(apiCalls[0].url.searchParams.get("broadcaster_id"), "12345");
  assert.equal(apiCalls[0].init.headers.Authorization, `Bearer ${ACCESS}`);
  assert.doesNotMatch(JSON.stringify(payload), /broadcaster_id|user_id|points-user-token|points-route-secret/u);

  const noConfirm = await socialProviderRoute(makeRequest(ADMIN, "POST", { action: "delete", rewardId: REWARD }), env, "twitch", "channel-points", "site-default");
  assert.equal(noConfirm.status, 400, "reward deletion is always explicit");
  assert.equal(apiCalls.some(call => call.init.method === "DELETE"), false);
  const create = await socialProviderRoute(makeRequest(ADMIN, "POST", { action: "create", settings: {
    title: "Private reward", cost: 500, prompt: "", backgroundColor: "#9147FF", enabled: true, userInputRequired: false,
    maxPerStreamEnabled: false, maxPerStream: 0, maxPerUserPerStreamEnabled: false, maxPerUserPerStream: 0,
    globalCooldownEnabled: false, globalCooldownSeconds: 0, paused: false, skipRequestQueue: false
  } }), env, "twitch", "channel-points", "site-default");
  assert.equal(create.status, 200);
  assert.equal(apiCalls.at(-1).init.method, "POST");
  assert.equal(JSON.parse(apiCalls.at(-1).init.body).max_per_stream, 0);
  const audit = db.prepare("SELECT action,metadata_json FROM audit_log ORDER BY rowid DESC LIMIT 1").get();
  assert.equal(audit.action, "integration.twitch.reward.create_requested");
  assert.doesNotMatch(audit.metadata_json, /Private reward/u, "audit does not store user-entered reward text");

  const redemptions = await socialProviderRoute(makeRequest(ADMIN, "GET", null, "https://creator.test", `?rewardId=${REWARD}&status=UNFULFILLED`), env, "twitch", "channel-points", "site-default");
  assert.equal(redemptions.status, 200);
  assert.equal((await redemptions.json()).data.redemptions.items[0].userLogin, "viewer", "real Twitch user IDs are opaque numeric strings, not UUIDs");
  const change = await socialProviderRoute(makeRequest(ADMIN, "POST", { action: "redemption-status", rewardId: REWARD, redemptionId: "987654321", status: "CANCELED", confirm: true }), env, "twitch", "channel-points", "site-default");
  assert.equal(change.status, 200);
  assert.equal(JSON.parse(apiCalls.at(-1).init.body).status, "CANCELED");
  assert.equal(apiCalls.at(-1).url.searchParams.get("broadcaster_id"), "12345", "the client cannot choose a broadcaster ID");
  const bulkRequest = { action:"redemption-bulk-status",rewardId:REWARD,redemptionIds:["987654321","987654322"],status:"FULFILLED",confirm:true };
  const beforeBulk=apiCalls.length;
  for(const invalid of [{...bulkRequest,confirm:false},{...bulkRequest,redemptionIds:["987654321","987654321"]},{...bulkRequest,broadcasterId:"other"}]){
    assert.equal((await socialProviderRoute(makeRequest(ADMIN,"POST",invalid),env,"twitch","channel-points", "site-default")).status,400);
  }
  scopes=["channel:read:redemptions"];insertConnection();
  assert.equal((await socialProviderRoute(makeRequest(ADMIN,"POST",bulkRequest),env,"twitch","channel-points", "site-default")).status,403);
  scopes=["channel:manage:redemptions"];insertConnection();
  assert.equal((await socialProviderRoute(makeRequest(ADMIN,"POST",bulkRequest,"https://evil.test"),env,"twitch","channel-points", "site-default")).status,403);
  assert.equal(apiCalls.length,beforeBulk);
  bulkRows=[providerRedemption(),{...providerRedemption(),id:"987654322"}];
  const partial=await socialProviderRoute(makeRequest(ADMIN,"POST",bulkRequest),env,"twitch","channel-points", "site-default");
  assert.equal(partial.status,200);
  assert.deepEqual((await partial.json()).data.bulk,{updatedIds:["987654321"],unconfirmedIds:["987654322"],complete:false});
  assert.deepEqual(apiCalls.at(-1).url.searchParams.getAll("id"),bulkRequest.redemptionIds);
  const bulkAudit=db.prepare("SELECT action,metadata_json FROM audit_log ORDER BY rowid DESC LIMIT 1").get();
  assert.equal(bulkAudit.action,"integration.twitch.redemption.bulk_status_requested");
  assert.deepEqual(JSON.parse(bulkAudit.metadata_json),{status:"FULFILLED",count:2});

  revokeDuringPreflight=true;
  const beforeRevocation=apiCalls.filter(x=>x.init.method==="PATCH").length;
  assert.equal((await socialProviderRoute(makeRequest(ADMIN,"POST",bulkRequest),env,"twitch","channel-points", "site-default")).status,403);
  assert.equal(apiCalls.filter(x=>x.init.method==="PATCH").length,beforeRevocation,"scope loss during pending-ID preflight blocks the write");

});
