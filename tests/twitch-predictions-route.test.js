import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { hashSessionToken } from "../src/core/auth/session.ts";
import { encryptTwitchToken } from "../src/core/twitch-crypto.ts";

const SITE = "site-default", ADMIN = "admin", VIEWER = "viewer";
const CLIENT = "prediction-route-client", SECRET = "prediction-route-secret", ENCRYPTION = "prediction-route-encryption";
const ACCESS = "prediction-user-token", ID = "d6676d5c-e302-42d2-bfc4-100fb48f0656";
const YES = "021e9234-5893-49b4-982e-cfe9a0aaddd9", NO = "ded84c26-13cb-4b48-8cb5-5bae3ec3a66e";
function prediction(status = "ACTIVE", overrides = {}) {
  return { id: ID, broadcaster_id: "12345", broadcaster_name: "private broadcaster", title: "Private question", winning_outcome_id: null,
    outcomes: [{ id: YES, title: "Yes", users: 3, channel_points: 120, top_predictors: [{ user_name: "private viewer" }] }, { id: NO, title: "No", users: 1, channel_points: 10, top_predictors: null }],
    prediction_window: 300, status, created_at: "2026-12-04T18:00:00Z", ended_at: status === "ACTIVE" ? null : "2026-12-04T18:05:00Z",
    locked_at: status === "ACTIVE" ? null : "2026-12-04T18:05:00Z", ...overrides };
}

test("prediction route enforces site admin, connected owner, grant and exact origin; audits no creator text", async t => {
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
  let scopes = ["channel:manage:predictions"];
  const insertConnection = () => db.prepare(`INSERT OR REPLACE INTO site_twitch_connections VALUES
    ('prediction-connection',?,'admin','12345','fixture',?,?,?,?,?,?,'connected',?,CURRENT_TIMESTAMP,NULL,NULL)`)
    .run(SITE, encryptedAccess.ciphertext, encryptedAccess.iv, encryptedRefresh.ciphertext, encryptedRefresh.iv, JSON.stringify(scopes), new Date(Date.now() + 3_600_000).toISOString(), new Date().toISOString());
  insertConnection();
  const env = {
    DB: {
      prepare(sql) { const statement = db.prepare(sql); let binds = []; return { bind(...values) { binds = values; return this; }, async first() { return statement.get(...binds) ?? null; }, async run() { return statement.run(...binds); } }; },
      async batch(statements) { return Promise.all(statements.map(statement => statement.run())); }
    },
    SITE_MEMBERSHIP_ENFORCEMENT: "disabled", TWITCH_CLIENT_ID: CLIENT, TWITCH_CLIENT_SECRET: SECRET, TWITCH_TOKEN_ENCRYPTION_KEY: ENCRYPTION
  };
  const calls = [];
  let current = prediction("LOCKED");
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async (target, init = {}) => {
    const url = new URL(String(target)); calls.push({ url, init });
    if (url.pathname !== "/helix/predictions") throw new Error("Unexpected Twitch endpoint");
    if (init.method === "POST") { current = prediction("ACTIVE", { title: "Private created question" }); return Response.json({ data: [current] }); }
    if (init.method === "PATCH") { const body = JSON.parse(init.body); current = prediction(body.status, { winning_outcome_id: body.winning_outcome_id ?? null }); return Response.json({ data: [current] }); }
    return Response.json({ data: [current], pagination: { cursor: "opaque" } });
  };
  t.after(() => { globalThis.fetch = oldFetch; });
  const { socialProviderRoute } = await import("../src/routes/integrations/social.ts");
  const makeRequest = (user, method = "GET", body = null, origin = "https://creator.test") => new Request("https://creator.test/api/integrations/twitch/predictions", {
    method, headers: { Cookie: `sanci9517_session=${user}-cookie`, ...(origin ? { Origin: origin } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  assert.equal((await socialProviderRoute(makeRequest(VIEWER), env, "twitch", "predictions", "site-default")).status, 403);
  assert.equal(calls.length, 0);
  scopes = []; insertConnection();
  assert.equal((await socialProviderRoute(makeRequest(ADMIN), env, "twitch", "predictions", "site-default")).status, 403);
  assert.equal(calls.length, 0, "scope is checked before Helix");
  scopes = ["channel:read:predictions"]; insertConnection();
  assert.equal((await socialProviderRoute(makeRequest(ADMIN),env,"twitch","predictions", "site-default")).status,200);
  assert.equal(calls.length,1);
  assert.equal((await socialProviderRoute(makeRequest(ADMIN,"POST",{action:"create"}),env,"twitch","predictions", "site-default")).status,403);
  const invalidQuery=new Request(makeRequest(ADMIN).url+"?first=100&broadcaster_id=999",{headers:makeRequest(ADMIN).headers});
  assert.equal((await socialProviderRoute(invalidQuery,env,"twitch","predictions", "site-default")).status,400);
  assert.equal(calls.length,1);
  const lookup=new Request(makeRequest(ADMIN).url+"?id="+ID+"&first=1",{headers:makeRequest(ADMIN).headers});
  assert.equal((await socialProviderRoute(lookup,env,"twitch","predictions", "site-default")).status,200);
  assert.deepEqual(calls.at(-1).url.searchParams.getAll("id"),[ID]);
  assert.equal(calls.at(-1).url.searchParams.get("first"),"1");
  scopes = ["channel:manage:predictions"]; insertConnection();
  assert.equal((await socialProviderRoute(makeRequest(ADMIN, "POST", { action: "create", title: "x" }, null), env, "twitch", "predictions", "site-default")).status, 403);
  const loaded = await socialProviderRoute(makeRequest(ADMIN), env, "twitch", "predictions", "site-default");
  assert.equal(loaded.status, 200);
  const payload = await loaded.json();
  assert.equal(payload.data.items[0].status, "LOCKED");
  assert.doesNotMatch(JSON.stringify(payload), /private broadcaster|private viewer|top_predictors|broadcaster_id|prediction-user-token/u);
  assert.equal(calls.at(-1).url.searchParams.get("broadcaster_id"), "12345");
  assert.equal(calls.at(-1).init.headers.Authorization, `Bearer ${ACCESS}`);

  const invalid = await socialProviderRoute(makeRequest(ADMIN, "POST", { action: "create", title: "bad", broadcasterId: "999" }), env, "twitch", "predictions", "site-default");
  assert.equal(invalid.status, 400);
  const create = await socialProviderRoute(makeRequest(ADMIN, "POST", { action: "create", title: "Private question text", outcomes: [{ title: "Private Yes" }, { title: "Private No" }], window: 300 }), env, "twitch", "predictions", "site-default");
  assert.equal(create.status, 200);
  const audit = db.prepare("SELECT action,metadata_json FROM audit_log ORDER BY rowid DESC LIMIT 1").get();
  assert.equal(audit.action, "integration.twitch.prediction.create_requested");
  assert.doesNotMatch(audit.metadata_json, /Private question text|Private Yes|Private No/u);

  current = prediction("LOCKED");
  const resolved = await socialProviderRoute(makeRequest(ADMIN, "POST", { action: "end", id: ID, status: "RESOLVED", winningOutcomeId: YES }), env, "twitch", "predictions", "site-default");
  assert.equal(resolved.status, 200);
  assert.deepEqual(calls.slice(-2).map(call => call.init.method ?? "GET"), ["GET", "PATCH"]);
  assert.deepEqual(JSON.parse(calls.at(-1).init.body), { broadcaster_id: "12345", id: ID, status: "RESOLVED", winning_outcome_id: YES });
});
