import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { hashSessionToken } from "../src/core/auth/session.ts";
import { encryptTwitchToken } from "../src/core/twitch-crypto.ts";

const SITE = "site-default", ADMIN = "admin", VIEWER = "viewer";
const CLIENT = "poll-route-client", SECRET = "poll-route-secret", ENCRYPTION = "poll-route-encryption";
const ACCESS = "poll-user-token", ID = "ed961efd-8a3f-4cf5-a9d0-e616c590cd2a";
const CHOICE_A = "4c123012-1351-4f33-84b7-43856e7a0f47", CHOICE_B = "279087e3-54a7-467e-bcd0-c1393fcea4f0";

function poll(status = "ACTIVE", overrides = {}) {
  return { id: ID, broadcaster_id: "12345", broadcaster_name: "private broadcaster", title: "Which one?", status, duration: 300,
    started_at: "2026-12-04T18:00:00Z", ended_at: status === "ACTIVE" ? null : "2026-12-04T18:05:00Z",
    choices: [{ id: CHOICE_A, title: "First", votes: 4, channel_points_votes: 2 }, { id: CHOICE_B, title: "Second", votes: 3, channel_points_votes: 1 }],
    channel_points_voting_enabled: false, channel_points_per_vote: 0, ...overrides };
}

test("poll routes are site-admin, Twitch-owner and granted-scope bound; writes are audited and never retry", async t => {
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
  let scopes = ["channel:manage:polls"];
  const insertConnection = () => db.prepare(`INSERT OR REPLACE INTO site_twitch_connections VALUES
    ('poll-connection',?,'admin','12345','fixture',?,?,?,?,?,?,'connected',?,CURRENT_TIMESTAMP,NULL,NULL)`)
    .run(SITE, encryptedAccess.ciphertext, encryptedAccess.iv, encryptedRefresh.ciphertext, encryptedRefresh.iv, JSON.stringify(scopes), new Date(Date.now() + 3_600_000).toISOString(), new Date().toISOString());
  insertConnection();
  const env = {
    DB: {
      prepare(sql) {
        const statement = db.prepare(sql); let binds = [];
        return { bind(...values) { binds = values; return this; }, async first() { return statement.get(...binds) ?? null; }, async run() { return statement.run(...binds); } };
      },
      async batch(statements) { return Promise.all(statements.map(statement => statement.run())); }
    },
    SITE_MEMBERSHIP_ENFORCEMENT: "disabled", TWITCH_CLIENT_ID: CLIENT, TWITCH_CLIENT_SECRET: SECRET, TWITCH_TOKEN_ENCRYPTION_KEY: ENCRYPTION
  };
  const apiCalls = [];
  let currentPoll = poll();
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async (target, init = {}) => {
    const url = new URL(String(target)); apiCalls.push({ url, init });
    if (url.pathname !== "/helix/polls") throw new Error("Unexpected Twitch endpoint");
    if (init.method === "POST") return Response.json({ data: [poll("ACTIVE", { title: "Created safely" })] });
    if (init.method === "PATCH") { currentPoll = poll(JSON.parse(init.body).status); return Response.json({ data: [currentPoll] }); }
    return Response.json({ data: url.searchParams.has("id") ? [currentPoll] : [currentPoll], pagination: { cursor: "opaque" } });
  };
  t.after(() => { globalThis.fetch = oldFetch; });
  const { socialProviderRoute } = await import("../src/routes/integrations/social.ts");
  const makeRequest = (user, method = "GET", body = null, origin = "https://creator.test") => new Request("https://creator.test/api/integrations/twitch/polls", {
    method, headers: { Cookie: `sanci9517_session=${user}-cookie`, ...(origin ? { Origin: origin } : {}), ...(body ? { "Content-Type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {})
  });

  assert.equal((await socialProviderRoute(makeRequest(VIEWER), env, "twitch", "polls", "site-default")).status, 403);
  assert.equal(apiCalls.length, 0, "viewer cannot initiate provider reads");
  scopes = []; insertConnection();
  assert.equal((await socialProviderRoute(makeRequest(ADMIN), env, "twitch", "polls", "site-default")).status, 403);
  assert.equal(apiCalls.length, 0, "a missing permission is checked before Helix");
  scopes = ["channel:read:polls"]; insertConnection();
  assert.equal((await socialProviderRoute(makeRequest(ADMIN),env,"twitch","polls", "site-default")).status,200);
  assert.equal(apiCalls.length,1);
  assert.equal((await socialProviderRoute(makeRequest(ADMIN,"POST",{action:"create"}),env,"twitch","polls", "site-default")).status,403);
  const invalidQuery=new Request(makeRequest(ADMIN).url+"?first=100&broadcaster_id=999",{headers:makeRequest(ADMIN).headers});
  assert.equal((await socialProviderRoute(invalidQuery,env,"twitch","polls", "site-default")).status,400);
  assert.equal(apiCalls.length,1);
  const lookup=new Request(makeRequest(ADMIN).url+"?id="+ID+"&first=1",{headers:makeRequest(ADMIN).headers});
  assert.equal((await socialProviderRoute(lookup,env,"twitch","polls", "site-default")).status,200);
  assert.deepEqual(apiCalls.at(-1).url.searchParams.getAll("id"),[ID]);
  assert.equal(apiCalls.at(-1).url.searchParams.get("first"),"1");
  scopes = ["channel:manage:polls"]; insertConnection();

  const noOrigin = await socialProviderRoute(makeRequest(ADMIN, "POST", { action: "create", title: "x" }, null), env, "twitch", "polls", "site-default");
  assert.equal(noOrigin.status, 403);
  const loaded = await socialProviderRoute(makeRequest(ADMIN), env, "twitch", "polls", "site-default");
  assert.equal(loaded.status, 200);
  const payload = await loaded.json();
  assert.deepEqual(payload.data.items[0].choices, [
    { id: CHOICE_A, title: "First", votes: 4, channelPointsVotes: 2 }, { id: CHOICE_B, title: "Second", votes: 3, channelPointsVotes: 1 }
  ]);
  assert.doesNotMatch(JSON.stringify(payload), /private broadcaster|broadcaster_id|poll-user-token|poll-route-secret/u);
  assert.equal(apiCalls.at(-1).init.headers.Authorization, `Bearer ${ACCESS}`);
  assert.equal(apiCalls.at(-1).url.searchParams.get("broadcaster_id"), "12345", "broadcaster identity comes only from the site-owned OAuth connection");

  const invalid = await socialProviderRoute(makeRequest(ADMIN, "POST", { action: "create", title: "x", broadcasterId: "999" }), env, "twitch", "polls", "site-default");
  assert.equal(invalid.status, 400);
  const create = await socialProviderRoute(makeRequest(ADMIN, "POST", { action: "create", title: "Private poll title", choices: [{ title: "A" }, { title: "B" }], duration: 300, channelPointsVotingEnabled: false, channelPointsPerVote: 0 }), env, "twitch", "polls", "site-default");
  assert.equal(create.status, 200);
  assert.equal(apiCalls.at(-1).init.method, "POST");
  assert.equal(apiCalls.at(-1).init.redirect, "manual");
  const audit = db.prepare("SELECT action,metadata_json FROM audit_log ORDER BY rowid DESC LIMIT 1").get();
  assert.equal(audit.action, "integration.twitch.poll.create_requested");
  assert.doesNotMatch(audit.metadata_json, /Private poll title|"A"|"B"/u, "audit records intent shape but not user-written poll text");

  const end = await socialProviderRoute(makeRequest(ADMIN, "POST", { action: "end", id: ID, status: "TERMINATED" }), env, "twitch", "polls", "site-default");
  assert.equal(end.status, 200);
  assert.deepEqual(apiCalls.slice(-2).map(call => call.init.method ?? "GET"), ["GET", "PATCH"], "the provider state is re-read before the end mutation");
  assert.equal(apiCalls.at(-1).url.href, "https://api.twitch.tv/helix/polls");
  assert.equal(JSON.parse(apiCalls.at(-1).init.body).broadcaster_id, "12345");
  assert.equal(apiCalls.filter(call => ["POST", "PATCH"].includes(call.init.method)).length, 2, "ambiguous write failures are not retried by the route");
});
