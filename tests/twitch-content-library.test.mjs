import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { hashSessionToken } from "../src/core/auth/session.ts";
import { encryptTwitchToken } from "../src/core/twitch-crypto.ts";

import { readTwitchContentLibrary, normalizeTwitchContentLibraryQuery } from "../src/core/twitch-content-library.ts";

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
    if (url.pathname === "/helix/videos") return Response.json({data:[{id:"123",user_id:BROADCASTER,title:"<img src=x onerror=alert(1)>",type:"archive",created_at:"2026-01-01T10:00:00Z",duration:"1h2m",view_count:42,url:"https://evil.test",thumbnail_url:"https://static-cdn.jtvnw.net/thumb-%{width}x%{height}.jpg",private:"hidden"}],pagination:url.searchParams.has("id")?{}:{cursor:"next"}});
    if (url.pathname === "/helix/clips") return Response.json({data:[{id:"ClipSlug",broadcaster_id:BROADCASTER,title:"Clip",created_at:"2026-01-01T10:00:00Z",duration:30.2,view_count:2,is_featured:true,video_id:"123",vod_offset:12,url:"https://evil.test",thumbnail_url:"https://evil.test/thumbnail"}],pagination:{}});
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

test("content library requires owned admin connection and strict endpoint-specific filters, no extra grants",async t=>{
 const f=await fixture(t);f.connect([]);
 const route=opts=>f.route("content-library",opts);
 for(const user of ["viewer","outsider",null])await expectStatus(await route({user,query:"?kind=videos"}),user?403:401);
 for(const query of ["?kind=videos&broadcaster_id=999","?kind=videos&query=123&type=archive","?kind=videos&sort=views&sort=time","?kind=videos&featured=true","?kind=clips&type=archive","?kind=clips&query=ClipSlug&after=cursor","?kind=clips&start=2025-01-01","?kind=clips&featured=0","?kind=foo"])await expectStatus(await route({query}),400,"TWITCH_EXTRA_INVALID_REQUEST");
 await expectStatus(await route({method:"POST",body:{}}),405);assert.equal(f.calls.length,0);
 const page=await expectStatus(await route({query:"?kind=videos&type=archive&period=week&sort=views&after=prior"}),200);
 assert.equal(page.data.nextCursor,"next");
 assert.deepEqual(page.data.items[0],{id:"123",title:"<img src=x onerror=alert(1)>",createdAt:"2026-01-01T10:00:00.000Z",viewCount:42,thumbnailUrl:"https://static-cdn.jtvnw.net/thumb-320x180.jpg",url:"https://www.twitch.tv/videos/123",type:"archive",durationSeconds:3720});
 assert.deepEqual(Object.fromEntries(f.calls[0].url.searchParams),{user_id:BROADCASTER,first:"20",after:"prior",type:"archive",period:"week",sort:"views"});
 const exact=await expectStatus(await route({query:"?kind=videos&query=123"}),200);assert.equal(exact.data.items[0].id,"123");assert.deepEqual(Object.fromEntries(f.calls[1].url.searchParams),{id:"123"});
 const clips=await expectStatus(await route({query:"?kind=clips&featured=true&start=2026-01-01&end=2026-01-07"}),200);
 assert.deepEqual(Object.fromEntries(f.calls[2].url.searchParams),{broadcaster_id:BROADCASTER,first:"20",is_featured:"true",started_at:"2026-01-01T00:00:00Z",ended_at:"2026-01-08T00:00:00.000Z"});
 assert.equal(clips.data.items[0].thumbnailUrl,null);assert.equal(clips.data.items[0].url,"https://clips.twitch.tv/ClipSlug");assert.equal(clips.data.items[0].vodOffset,12);
 assert.equal(f.audit().length,0);
});
test("content library rejects foreign ownership, mismatched exact ID and invalid/repeated cursors",async()=>{
 const base={kind:"videos",clientId:CLIENT,accessToken:ACCESS,broadcasterId:BROADCASTER};
 const row={id:"123",user_id:BROADCASTER,title:"VOD",type:"archive",created_at:"2026-01-01T10:00:00Z",duration:"1h",view_count:0};
 const read=(data,opts={})=>readTwitchContentLibrary({...base,...opts},async()=>Response.json(data));
 await assert.rejects(()=>read({data:[{...row,user_id:"999"}]},{id:"123"}),/INVALID_RESPONSE/);
 await assert.rejects(()=>read({data:[row]},{id:"124"}),/INVALID_RESPONSE/);
 await assert.rejects(()=>read({data:[row,row]}),/INVALID_RESPONSE/);
 await assert.rejects(()=>read({data:[],pagination:{cursor:"same"}},{cursor:"same"}),/INVALID_RESPONSE/);
 const now=Date.parse("2026-12-05T00:00:00Z");
 assert.equal(normalizeTwitchContentLibraryQuery({kind:"clips",start:"2025-01-01",end:"2026-12-01"},now),null);
 assert.equal(normalizeTwitchContentLibraryQuery({kind:"clips",start:"2026-02-31",end:"2026-03-01"},now),null);
 assert.equal(normalizeTwitchContentLibraryQuery({kind:"clips",query:"ClipSlug",cursor:"same"},now),null);
 await assert.rejects(()=>readTwitchContentLibrary(base,async()=>new Response("private",{status:429})),/RATE_LIMITED/);
});

test("public media discovery supports exclusive channel/game/ID filters, exact provider parameters and site authorization",async t=>{
  const f=await fixture(t);f.connect([]);
  const route=opts=>f.route("discovery",opts),query=filters=>"?"+new URLSearchParams({kind:"public-media",...filters});
  const base={resource:"videos",targetKind:"channel",target:"90001"};
  for(const user of ["viewer","outsider",null])await expectStatus(await route({user,query:query(base)}),user?403:401);
  for(const filters of [
    {...base,broadcaster_id:"123"},{...base,ids:"123"},{...base,first:"101"},{...base,after:"x",before:"y"},{...base,languages:"hu,hu"},{...base,target:"abc"},
    {resource:"clips",targetKind:"game",target:"123",languages:"en"},{resource:"clips",targetKind:"game",target:"123",before:"x"},{resource:"clips",targetKind:"ids",ids:"a,a"},{resource:"videos",targetKind:"ids",ids:"1,2",first:"2"},{resource:"videos",targetKind:"ids",ids:"1,2",target:"123"}
  ])await expectStatus(await route({query:query(filters)}),400,"TWITCH_EXTRA_INVALID_REQUEST");
  await expectStatus(await route({query:query(base)+"&target=123"}),400,"TWITCH_EXTRA_INVALID_REQUEST");
  await expectStatus(await route({method:"POST",body:{},query:""}),405);
  assert.equal(f.calls.length,0);
  const video={id:"123",user_id:"90001",user_login:"public_channel",user_name:"<img src=x onerror=alert(1)>",title:"Public video",type:"archive",viewable:"public",language:"hu",created_at:"2026-01-01T10:00:00Z",duration:"1h2m",view_count:42,url:"https://evil.test",thumbnail_url:"https://static-cdn.jtvnw.net/thumb-%{width}x%{height}.jpg",description:"not returned",muted_segments:[{duration:20,offset:50}],private:"hidden"};
  f.setRespond((u,i)=>{
    assert.equal(i.method,"GET");
    assert.equal(u.pathname,"/helix/videos");
    assert.deepEqual(Object.fromEntries(u.searchParams),{user_id:"90001",first:"100",before:"prior",language:"hu,en",type:"archive",period:"week",sort:"views"});
    return Response.json({data:[video],pagination:{cursor:"next"}});
  });
  const reply=await route({query:query({...base,first:"100",before:"prior",languages:"hu,en",type:"archive",period:"week",sort:"views"})});
  assert.equal(reply.headers.get("cache-control"),"no-store");
  let page=(await expectStatus(reply,200)).data;
  assert.equal(page.target,"90001");assert.equal(page.nextCursor,"next");
  assert.deepEqual(page.items,[{id:"123",broadcasterId:"90001",broadcasterName:video.user_name,language:"hu",title:"Public video",createdAt:"2026-01-01T10:00:00.000Z",viewCount:42,thumbnailUrl:"https://static-cdn.jtvnw.net/thumb-320x180.jpg",url:"https://www.twitch.tv/videos/123",broadcasterLogin:"public_channel",type:"archive",durationSeconds:3720}]);
  assert.doesNotMatch(JSON.stringify(page),/private|muted_segments|evil\.test|description/);
  f.setRespond(u=>{
    assert.equal(u.searchParams.get("game_id"),"509658");assert.equal(u.searchParams.get("is_featured"),"true");
    assert.equal(u.searchParams.get("started_at"),"2026-01-01T00:00:00Z");assert.equal(u.searchParams.get("ended_at"),"2026-01-04T00:00:00.000Z");
    return Response.json({data:[{id:"ClipSlug",broadcaster_id:"90001",broadcaster_name:"Public broadcaster",game_id:"509658",language:"en",title:"Clip",created_at:"2026-01-01T10:00:00Z",duration:20,view_count:2,is_featured:true,video_id:"",vod_offset:null,thumbnail_url:"https://evil.test/thumbnail",creator_id:"private-omitted"}],pagination:{}});
  });
  page=(await expectStatus(await route({query:query({resource:"clips",targetKind:"game",target:"509658",featured:"true",start:"2026-01-01",end:"2026-01-03",first:"10"})}),200)).data;
  assert.equal(page.items[0].gameId,"509658");assert.equal(page.items[0].thumbnailUrl,null);assert.doesNotMatch(JSON.stringify(page),/creator_id|private-omitted/);
  f.setRespond(u=>{assert.deepEqual(u.searchParams.getAll("id"),["123","456","789"]);assert.equal(u.searchParams.has("first"),false);return Response.json({data:[{...video,id:"789"},{...video,id:"123"}],pagination:{}});});
  page=(await expectStatus(await route({query:query({resource:"videos",targetKind:"ids",ids:"123,456,789"})}),200)).data;
  assert.deepEqual(page.items.map(row=>row.id),["123","789"]);assert.equal(page.nextCursor,null);assert.equal(f.audit().length,0);
  f.setRespond(()=>{f.connect([],"site-other");return Response.json({data:[],pagination:{}});});
  await expectStatus(await route({query:query(base)}),404);
});

test("public media helper rejects unexpected identities, private videos, duplicate rows and malformed/oversize responses", async()=>{
  const {normalizeTwitchPublicMediaQuery,readTwitchPublicMedia}=await import("../src/core/twitch-content-library.ts");
  const filters={resource:"videos",targetKind:"channel",target:"90001",languages:"hu",first:"20",after:"cursor"};
  const base={clientId:CLIENT,accessToken:ACCESS,broadcasterId:BROADCASTER,filters};
  const row={id:"123",user_id:"90001",user_login:"public_channel",user_name:"Public broadcaster",title:"Public video",type:"archive",viewable:"public",language:"hu",created_at:"2026-01-01T10:00:00Z",duration:"1h2m",view_count:42,thumbnail_url:"https://static-cdn.jtvnw.net/thumb-%{width}x%{height}.jpg"};
  const read=(data,changes={})=>readTwitchPublicMedia({...base,...changes},async()=>Response.json(data));
  for(const invalid of [{...row,user_id:"12345"},{...row,viewable:"private"},{...row,language:"en"},{...row,user_login:"@unsafe"}, {...row,type:"past_premiere"}])
    await assert.rejects(()=>read({data:[invalid],pagination:{}}),/INVALID_RESPONSE/);
  await assert.rejects(()=>read({data:[row,row],pagination:{}}),/INVALID_RESPONSE/);
  await assert.rejects(()=>read({data:[],pagination:{cursor:"cursor"}}),/INVALID_RESPONSE/);
  await assert.rejects(()=>read({data:[row],pagination:{}},{filters:{resource:"videos",targetKind:"ids",ids:"456,789"}}),/INVALID_RESPONSE/);
  await assert.rejects(()=>read({data:[row],pagination:{cursor:"unexpected"}},{filters:{resource:"videos",targetKind:"ids",ids:"123"}}),/INVALID_RESPONSE/);
  await assert.rejects(()=>readTwitchPublicMedia(base,async()=>new Response("x".repeat(1_048_577))),/INVALID_RESPONSE/);
  await assert.rejects(()=>readTwitchPublicMedia(base,async()=>Response.redirect("https://evil.test",302)),/UNAVAILABLE/);
  assert.equal(normalizeTwitchPublicMediaQuery({resource:"videos",targetKind:"ids",ids:Array.from({length:101},(_,i)=>String(i+1)).join(",")}),null);
  const max=Array.from({length:100},(_,i)=>String(i+1)).join(",");
  assert.equal(normalizeTwitchPublicMediaQuery({resource:"videos",targetKind:"ids",ids:max}).ids.length,100);
});
