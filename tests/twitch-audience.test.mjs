import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { hashSessionToken } from "../src/core/auth/session.ts";
import { encryptTwitchToken } from "../src/core/twitch-crypto.ts";

import { readTwitchAudience, normalizeTwitchAudienceQuery } from "../src/core/twitch-audience.ts";

const SITE = "site-default";
const CLIENT = "extra-route-client", SECRET = "extra-route-secret", ENCRYPTION = "extra-route-encryption", ACCESS = "extra-user-token";
const BROADCASTER = "12345", TARGET = "90001", MSG = "message-private-123";
const ORIGIN = "https://creator.test";

async function fixture(t) {
  const db = new DatabaseSync(":memory:"); t.after(() => db.close());
  db.exec(`
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
    CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,expires_at TEXT);
    CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT,name TEXT);
    CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
    CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,role TEXT,status TEXT);
    CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT,connected_by_user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,
      access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,scopes_json TEXT,
      access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,refresh_lock_until TEXT);
    CREATE TABLE audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);
    INSERT INTO users VALUES ('admin','admin@test','Admin','admin',1),('viewer','viewer@test','Viewer','viewer',1),('outsider','outside@test','Other Admin','admin',1);
    INSERT INTO sites VALUES ('site-default','active','Creator'),('site-other','active','Other');
    INSERT INTO site_domains VALUES ('creator.test','site-default','verified','2026-01-01');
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
    }, SITE_HOST_BINDINGS: JSON.stringify({"creator.test":"site-default"}), SITE_MEMBERSHIP_ENFORCEMENT: "enabled", TWITCH_CLIENT_ID: CLIENT, TWITCH_CLIENT_SECRET: SECRET, TWITCH_TOKEN_ENCRYPTION_KEY: ENCRYPTION
  };
  const calls = [];
  let respond = (url, init) => {
    if (url.pathname === "/helix/channels/followers") return Response.json({data:[{user_id:TARGET,user_login:"viewer_user",user_name:"<img src=x onerror=alert(1)>",followed_at:"2026-01-01T10:00:00Z",email:"private"}],total:42,pagination:{cursor:"next/opaque=="}});
    if (url.pathname === "/helix/subscriptions") {
      const row = {broadcaster_id:BROADCASTER,user_id:TARGET,user_login:"viewer_user",user_name:"Viewer",is_gift:true,tier:"2000",gifter_id:"777",gifter_name:"Private Gifter",email:"private"};
      return Response.json(url.searchParams.has("user_id") ? {data:[row]} : {data:[row],total:9,points:12,pagination:{cursor:"next/opaque=="}});
    }
    throw new Error("Unexpected Twitch request: " + url.pathname);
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
  const { default: worker } = await import("../src/index.ts");
  function route(action, { user = "admin", method = "GET", query = "", body, origin = ORIGIN, raw, provider = "twitch" } = {}) {
    const request = new Request(`${ORIGIN}/api/integrations/${provider}/${action}${query}`, {
      method,
      headers: { ...(user ? { Cookie: `sanci9517_session=${user}-cookie` } : {}), ...(origin ? { Origin: origin } : {}), ...(body !== undefined || raw !== undefined ? { "Content-Type": "application/json" } : {}) },
      ...(body !== undefined || raw !== undefined ? { body: raw ?? JSON.stringify(body) } : {})
    });
    return worker.fetch(request, env, {});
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

test("audience route enforces tenant, session, scope and strict query validation before provider access",async t=>{
  const f=await fixture(t);f.connect(["moderator:read:followers"]);
  const route=opts=>f.route("audience",opts);
  await expectStatus(await route({user:null,query:"?kind=followers"}),401);
  for(const user of ["viewer","outsider"]) await expectStatus(await route({user,query:"?kind=followers"}),403);
  for(const query of ["?kind=followers&broadcaster_id=999","?kind=followers&kind=subscribers","?kind=followers&query=@name","?kind=followers&query=","?kind=followers&query=123&after=abc","?kind=constructor"]) await expectStatus(await route({query}),400,"TWITCH_EXTRA_INVALID_REQUEST");
  await expectStatus(await route({method:"POST",body:{}}),405);
  await expectStatus(await route({query:"?kind=subscribers"}),403,"TWITCH_EXTRA_SCOPE_REQUIRED");
  assert.equal(f.calls.length,0);
  f.connect(["moderator:read:followers"],"site-other");
  await expectStatus(await route({query:"?kind=followers"}),404);
  assert.equal(f.calls.length,0);
});
test("audience routes paginate owned data and support exact subscriber lookup with safe projected fields",async t=>{
  const f=await fixture(t);f.connect(["moderator:read:followers","channel:read:subscriptions"]);
  let res=await f.route("audience",{query:"?kind=followers&after=next%2Fpage%3D%3D"});
  assert.equal(res.headers.get("cache-control"),"no-store");
  let body=await expectStatus(res,200);
  assert.deepEqual(body.data,{items:[{userId:TARGET,userLogin:"viewer_user",userName:"<img src=x onerror=alert(1)>",followedAt:"2026-01-01T10:00:00.000Z"}],total:42,points:null,nextCursor:"next/opaque=="});
  const url=f.calls[0].url;
  assert.equal(url.searchParams.get("broadcaster_id"),BROADCASTER);assert.equal(url.searchParams.get("first"),"50");assert.equal(url.searchParams.get("after"),"next/page==");
  body=await expectStatus(await f.route("audience",{query:"?kind=subscribers&query="+TARGET}),200);
  assert.deepEqual(body.data,{items:[{userId:TARGET,userLogin:"viewer_user",userName:"Viewer",tier:2,isGift:true}],total:null,points:null,nextCursor:null});
  const lookup=f.calls.at(-1).url;assert.equal(lookup.searchParams.get("user_id"),TARGET);assert.equal(lookup.searchParams.get("first"),null);
  body=await expectStatus(await f.route("audience",{query:"?kind=subscribers"}),200);
  assert.equal(body.data.total,9);assert.equal(body.data.points,12);assert.doesNotMatch(JSON.stringify(body),/private|gifter|extra-user-token/iu);
  assert.equal(f.audit().length,0,"read-only audience access creates no private audience audit rows");
});
test("Worker ingress routes an exact follower lookup to the owned broadcaster and distinguishes an empty result",async t=>{
  const f=await fixture(t);f.connect(["moderator:read:followers"]);
  f.setRespond((url)=>{
    assert.equal(url.pathname,"/helix/channels/followers");
    assert.equal(url.searchParams.get("broadcaster_id"),BROADCASTER);
    assert.equal(url.searchParams.get("user_id"),TARGET);
    return Response.json({data:[],total:42,pagination:{}});
  });
  const result=await expectStatus(await f.route("audience",{query:"?kind=followers&query="+TARGET}),200);
  assert.deepEqual(result.data,{items:[],total:42,points:null,nextCursor:null});
  assert.equal(f.calls.length,1);assert.equal(f.audit().length,0);
});
test("audience response validation rejects fallback counts, foreign rows and malformed pagination",async()=>{
  const base={clientId:CLIENT,accessToken:ACCESS,broadcasterId:BROADCASTER,kind:"followers"};
  const follower={user_id:TARGET,user_login:"viewer_user",user_name:"Viewer",followed_at:"2026-01-01T10:00:00Z"};
  const read=(data,input={})=>readTwitchAudience({...base,...input},async()=>Response.json(data));
  await assert.rejects(()=>read({data:[],total:42,pagination:{}}),/FORBIDDEN/);
  await assert.rejects(()=>read({data:[follower],total:1,pagination:{}},{userId:"789"}),/INVALID_RESPONSE/);
  await assert.rejects(()=>read({data:[follower,follower],total:2,pagination:{}}),/INVALID_RESPONSE/);
  await assert.rejects(()=>read({data:[],total:1,pagination:{cursor:"same"}},{cursor:"same"}),/INVALID_RESPONSE/);
  await assert.rejects(()=>read({data:[{...follower,broadcaster_id:"999",tier:"1000",is_gift:false}],total:1,points:1,pagination:{}},{kind:"subscribers"}),/INVALID_RESPONSE/);
  await assert.rejects(()=>read({data:[{...follower,broadcaster_id:BROADCASTER,tier:"4000",is_gift:false}],total:1,points:1,pagination:{}},{kind:"subscribers"}),/INVALID_RESPONSE/);
  assert.deepEqual(await read({data:[],pagination:{},total:0}),{items:[],total:0,points:null,nextCursor:null});
  assert.deepEqual(await read({data:[],pagination:{cursor:"next"},total:0,points:0},{kind:"subscribers"}),{items:[],total:0,points:0,nextCursor:"next"});
  assert.equal(normalizeTwitchAudienceQuery({kind:"followers",query:"1",cursor:"x"}),null);
  await assert.rejects(()=>readTwitchAudience(base,async()=>new Response("provider secret",{status:429})),/RATE_LIMITED/);
  await assert.rejects(()=>readTwitchAudience(base,async()=>new Response("x".repeat(262145))),/INVALID_RESPONSE/);
});

test("exact subscriber batch supports up to 100 repeated user IDs without exposing nonmatching private metadata", async t=>{
  const f=await fixture(t);f.connect(["channel:read:subscriptions"]);
  const route=(query,user="admin")=>f.route("audience",{query,user});
  await expectStatus(await route("?kind=subscribers&query=1,2","viewer"),403);
  for(const query of ["?kind=followers&query=1,2","?kind=subscribers&query=1,1","?kind=subscribers&query=1,%202","?kind=subscribers&query=1,2&after=x","?kind=subscribers&query="+Array.from({length:101},(_,i)=>String(i+1)).join(",")])await expectStatus(await route(query),400,"TWITCH_EXTRA_INVALID_REQUEST");
  assert.equal(f.calls.length,0);
  const subscriber=id=>({broadcaster_id:BROADCASTER,user_id:id,user_login:"user_"+id,user_name:"Viewer",is_gift:false,tier:"1000",gifter_id:"ignored"});
  f.setRespond((u,i)=>{assert.equal(i.method,"GET");assert.equal(u.pathname,"/helix/subscriptions");assert.equal(u.searchParams.get("broadcaster_id"),BROADCASTER);assert.deepEqual(u.searchParams.getAll("user_id"),["123","456","789"]);assert.equal(u.searchParams.has("first"),false);return Response.json({data:[subscriber("789"),subscriber("123")]});});
  const response=await route("?kind=subscribers&query=123,456,789");assert.match(response.headers.get("cache-control"),/no-store/);
  const result=(await expectStatus(response,200)).data;
  assert.deepEqual(result.items.map(item=>item.userId),["123","789"]);
  assert.equal(result.total,null);assert.equal(result.points,null);assert.equal(result.nextCursor,null);assert.doesNotMatch(JSON.stringify(result),/gifter|ignored/);assert.equal(f.calls.length,1);assert.equal(f.audit().length,0);
  for(const data of [[subscriber("999")],[subscriber("123"),subscriber("123")],[{...subscriber("123"),broadcaster_id:"999"}]]){
    f.setRespond(()=>Response.json({data}));
    await expectStatus(await route("?kind=subscribers&query=123,456,789"),502,"TWITCH_EXTRA_INVALID_RESPONSE");
  }
  f.setRespond(()=>{f.connect([]);return Response.json({data:[subscriber("123")]});});
  await expectStatus(await route("?kind=subscribers&query=123,456,789"),403,"TWITCH_EXTRA_SCOPE_REQUIRED");
});

test("official 2026-12-11 free trial flag is typed and legacy absence is not paid evidence",async()=>{
 const base={clientId:CLIENT,accessToken:ACCESS,broadcasterId:BROADCASTER,kind:"subscribers",userId:TARGET};
 const row={broadcaster_id:BROADCASTER,user_id:TARGET,user_login:"viewer_user",user_name:"Viewer",is_gift:false,tier:"1000",gifter_name:"PRIVATE_GIFTER"};
 const read=r=>readTwitchAudience(base,async()=>Response.json({data:[r]}));
 assert.equal(Object.hasOwn((await read(row)).items[0],"isFreeTrial"),false);
 for(const value of [true,false]){
  const r=await read({...row,is_free_trial:value});assert.equal(r.items[0].isFreeTrial,value);assert.doesNotMatch(JSON.stringify(r),/PRIVATE_GIFTER/);
 }
 for(const v of ["true",null,1,{}])await assert.rejects(read({...row,is_free_trial:v}),/INVALID_RESPONSE/);
});
