import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { hashSessionToken } from "../src/core/auth/session.ts";
import { encryptTwitchToken } from "../src/core/twitch-crypto.ts";

import { readTwitchDeveloperAnalytics, normalizeTwitchDeveloperAnalyticsQuery, safeTwitchDeveloperReportUrl } from "../src/core/twitch-developer-analytics.ts";

const SITE = "site-default";
const CLIENT = "extra-route-client", SECRET = "extra-route-secret", ENCRYPTION = "extra-route-encryption", ACCESS = "extra-user-token";
const BROADCASTER = "12345", TARGET = "90001", MSG = "message-private-123";
const ORIGIN = "https://creator.test";

async function fixture(t) {
  const db = new DatabaseSync(":memory:"); t.after(() => db.close());
  db.exec(`
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
    CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,expires_at TEXT);
    CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT);
    CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,role TEXT,status TEXT);
    CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT,connected_by_user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,
      access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,scopes_json TEXT,
      access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT);
    CREATE TABLE audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);
    INSERT INTO users VALUES ('admin','admin@test','Admin','admin',1),('viewer','viewer@test','Viewer','viewer',1),('outsider','outside@test','Other Admin','admin',1);
    INSERT INTO sites VALUES ('site-default','active'),('site-other','active');
    INSERT INTO site_memberships VALUES ('admin','site-default','admin','active'),('viewer','site-default','viewer','active'),('outsider','site-other','admin','active');
  `);
  for (const user of ["admin", "viewer", "outsider"]) db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(await hashSessionToken(`${user}-cookie`), user, "2999-01-01T00:00:00Z");
  const encryptedAccess = await encryptTwitchToken(ENCRYPTION, ACCESS), encryptedRefresh = await encryptTwitchToken(ENCRYPTION, "extra-refresh");
  const connect = (scopes = [], site = SITE, status = "connected") => db.prepare(`INSERT OR REPLACE INTO site_twitch_connections VALUES
    ('extra-connection',?,'admin','12345','fixture',?,?,?,?,?,?,?, ?,CURRENT_TIMESTAMP,NULL,NULL)`)
    .run(site, encryptedAccess.ciphertext, encryptedAccess.iv, encryptedRefresh.ciphertext, encryptedRefresh.iv, JSON.stringify(scopes), new Date(Date.now() + 3_600_000).toISOString(), status, new Date().toISOString());
  connect();
  let auditFailure = false;
  const env = {
    DB: {
      prepare(sql) {
        const statement = db.prepare(sql); let binds = [];
        return { bind(...values) { binds = values; return this; }, async first() { return statement.get(...binds) ?? null; }, async run() { return {meta:{changes:Number(statement.run(...binds).changes)}}; } };
      },
      async batch(statements) { if (auditFailure) throw new Error("private D1 audit failure"); return Promise.all(statements.map(statement => statement.run())); }
    }, SITE_MEMBERSHIP_ENFORCEMENT: "enabled", TWITCH_CLIENT_ID: CLIENT, TWITCH_CLIENT_SECRET: SECRET, TWITCH_TOKEN_ENCRYPTION_KEY: ENCRYPTION
  };
  const calls = [];
  let respond = (url, init) => {
    if (url.pathname === "/helix/analytics/extensions") return Response.json({data:[{extension_id:"ownedExtension",URL:"https://twitch-piper-reports.s3-us-west-2.amazonaws.com/dynamic/report.csv?X-Amz-Signature=private",type:"overview_v2",date_range:{started_at:"2026-01-01T00:00:00Z",ended_at:"2026-01-31T00:00:00Z"},private:"hidden"}],pagination:{cursor:"next-token"}});
    if (url.pathname === "/helix/analytics/games") return Response.json({data:[{game_id:"123",URL:"https://twitch-piper-reports.s3-us-west-2.amazonaws.com/games/report.csv?X-Amz-Signature=private",type:"overview_v2",date_range:{started_at:"2026-01-01T00:00:00Z",ended_at:"2026-01-31T00:00:00Z"}}]});
    throw Error("Unexpected Twitch request: " + url.pathname);
  };
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async (target, init = {}) => {
    const url = new URL(String(target)); calls.push({ url, init });
    assert.equal(url.origin, "https://api.twitch.tv", "the route may not proxy arbitrary provider or tenant URLs");
    assert.equal(init.redirect, "manual");
    assert.equal(init.headers.Authorization, "Bearer " + ACCESS);
    assert.equal(init.headers["Client-Id"], CLIENT);
    return respond(url, init);
  };
  t.after(() => { globalThis.fetch = oldFetch; });
  const { socialProviderRoute } = await import("../src/routes/integrations/social.ts");
  function route(action, { user = "admin", method = "GET", query = "", body, origin = ORIGIN, raw, provider = "twitch" } = {}) {
    const request = new Request(`${ORIGIN}/api/integrations/${provider}/${action}${query}`, {
      method,
      headers: { ...(user ? { Cookie: `sanci9517_session=${user}-cookie` } : {}), ...(origin ? { Origin: origin } : {}), ...(body !== undefined || raw !== undefined ? { "Content-Type": "application/json" } : {}) },
      ...(body !== undefined || raw !== undefined ? { body: raw ?? JSON.stringify(body) } : {})
    });
    return socialProviderRoute(request, env, provider, action, "site-default");
  }
  const audit = () => db.prepare("SELECT action,entity_id,metadata_json FROM audit_log ORDER BY rowid").all();
  return { connect, calls, route, audit, setRespond(fn) { respond = fn; }, failAudit() { auditFailure = true; } };
}

async function expectStatus(response, status, code) {
  const body = await response.json();
  assert.equal(response.status, status, JSON.stringify(body));
  if (code) assert.equal(body.error?.code, code);
  return body;
}

test("developer analytics route requires matching site-admin and separate developer grants",async t=>{
 const f=await fixture(t);f.connect(["analytics:read:extensions"]);
 const route=opts=>f.route("developer-analytics",opts);
 for(const user of ["viewer","outsider",null])await expectStatus(await route({user,query:"?kind=extensions"}),user?403:401);
 await expectStatus(await route({query:"?kind=games"}),403,"TWITCH_EXTRA_SCOPE_REQUIRED");
 for(const query of ["?kind=extensions&broadcaster_id=999","?kind=extensions&start=2025-01-01","?kind=extensions&start=2025-01-01&start=2025-01-02&end=2025-01-10","?kind=extensions&query=foo&after=cursor","?kind=__proto__","?kind=extensions&query=https://evil.test"])await expectStatus(await route({query}),400,"TWITCH_EXTRA_INVALID_REQUEST");
 await expectStatus(await route({method:"POST",body:{}}),405);assert.equal(f.calls.length,0);
 f.connect(["analytics:read:extensions"],"site-other");await expectStatus(await route({query:"?kind=extensions"}),404);assert.equal(f.calls.length,0);
});
test("developer report route uses connected user token, scoped URL, no-store and no persistence",async t=>{
 const f=await fixture(t);f.connect(["analytics:read:extensions","analytics:read:games"]);
 const response=await f.route("developer-analytics",{query:"?kind=extensions&start=2025-01-01&end=2025-01-31&after=old"});
 assert.equal(response.headers.get("cache-control"),"no-store");
 const body=await expectStatus(response,200);
 assert.equal(body.data.items[0].resourceId,"ownedExtension");
 assert.match(body.data.items[0].reportUrl,/X-Amz-Signature=private/);
 assert.equal(body.data.nextCursor,"next-token");
 assert.equal(body.data.items[0].private,undefined);assert.equal(f.audit().length,0);
 assert.equal(f.calls[0].url.searchParams.get("started_at"),"2025-01-01T00:00:00Z");assert.equal(f.calls[0].url.searchParams.get("ended_at"),"2025-01-31T00:00:00Z");
 assert.equal(f.calls[0].url.searchParams.get("after"),"old");
 const game=await expectStatus(await f.route("developer-analytics",{query:"?kind=games&query=123"}),200);
 assert.equal(game.data.items[0].resourceId,"123");assert.equal(f.calls[1].url.searchParams.get("game_id"),"123");assert.equal(f.calls[1].url.searchParams.get("first"),null);
 assert.equal(f.calls.length,2,"never fetch private signed report URL from worker");
});
test("developer report validates dates, IDs, pagination, signed URL hosts and expiry",async()=>{
 const now=Date.parse("2026-12-05T00:00:00Z");
 assert.equal(normalizeTwitchDeveloperAnalyticsQuery({kind:"games",start:"2024-01-01",end:"2024-11-01"},now),null);
 assert.equal(normalizeTwitchDeveloperAnalyticsQuery({kind:"games",start:"2026-02-30",end:"2026-03-10"},now),null);
 assert.equal(normalizeTwitchDeveloperAnalyticsQuery({kind:"extensions",start:"2026-12-04",end:"2026-12-05"},now),null);
 assert.deepEqual(normalizeTwitchDeveloperAnalyticsQuery({kind:"extensions",start:"2026-01-01",end:"2026-01-31"},now),{kind:"extensions",start:"2026-01-01",end:"2026-01-31"});
 for(const url of ["https://evil.test/report.csv","http://twitch-piper-reports.s3-us-west-2.amazonaws.com/dynamic/a","https://twitch-piper-reports.s3-us-west-2.amazonaws.com.evil.test/dynamic/a","https://evil@twitch-piper-reports.s3-us-west-2.amazonaws.com/dynamic/a","https://twitch-piper-reports.s3-us-west-2.amazonaws.com/games/a"])assert.equal(safeTwitchDeveloperReportUrl(url,"extensions"),null);
 const row={extension_id:"owned",URL:"https://evil.test/file",type:"overview_v2",date_range:{started_at:"2026-01-01T00:00:00Z",ended_at:"2026-01-31T00:00:00Z"}};
 const read=(data,opts={})=>readTwitchDeveloperAnalytics({kind:"extensions",clientId:CLIENT,accessToken:ACCESS,...opts},async()=>Response.json(data),()=>now);
 const result=await read({data:[row]});assert.equal(result.items[0].reportUrl,null);assert.equal(result.items[0].linkExpiresAt,null);
 await assert.rejects(()=>read({data:[row]},{resourceId:"other"}),/INVALID_RESPONSE/);
 await assert.rejects(()=>read({data:[row,row]}),/INVALID_RESPONSE/);
 await assert.rejects(()=>read({data:[],pagination:{cursor:"same"}},{cursor:"same"}),/INVALID_RESPONSE/);
 const good=await read({data:[{...row,URL:"https://twitch-piper-reports.s3-us-west-2.amazonaws.com/dynamic/report.csv?signature=secret"}]});
 assert.equal(Date.parse(good.items[0].linkExpiresAt),now+240000);
 await assert.rejects(()=>readTwitchDeveloperAnalytics({kind:"extensions",clientId:CLIENT,accessToken:ACCESS},async()=>new Response("private",{status:403})),/FORBIDDEN/);
});
test("signed reports are withheld if the connection changes while Twitch is responding",async t=>{
 const f=await fixture(t);f.connect(["analytics:read:extensions"]);
 f.setRespond(()=>{
   f.connect(["analytics:read:extensions"],SITE,"revoked");
   return Response.json({data:[{extension_id:"ownedExtension",URL:"https://twitch-piper-reports.s3-us-west-2.amazonaws.com/dynamic/report.csv?sig=private",type:"overview_v2",date_range:{started_at:"2026-01-01T00:00:00Z",ended_at:"2026-01-31T00:00:00Z"}}]});
 });
 const result=await expectStatus(await f.route("developer-analytics",{query:"?kind=extensions"}),404,"INTEGRATION_CONNECTION_NOT_FOUND");
 assert.doesNotMatch(JSON.stringify(result),/sig=private/);
});
