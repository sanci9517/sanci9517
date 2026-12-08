import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { hashSessionToken, generateTenantSessionToken, hashTenantSessionToken } from "../src/core/auth/session.ts";

const CLIENT = "eventsub-admin-route-client";
const CLIENT_SECRET = "eventsub-admin-route-client-secret";
const SESSION = "eventsub-admin-route-session";

function d1(db) {
  return {
    prepare(sql) {
      const statement = db.prepare(sql);
      let values = [];
      const wrapped = {
        sql,
        bind(...args) { values = args; return wrapped; },
        async first() { return statement.get(...values) ?? null; },
        async all() { return { results: statement.all(...values) }; },
        async run() {
          const result = statement.run(...values);
          return { meta: { changes: result.changes, last_row_id: result.lastInsertRowid } };
        }
      };
      return wrapped;
    },
    async batch(statements) { return Promise.all(statements.map(statement => statement.run())); }
  };
}

async function fixture(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(`
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
    CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,expires_at TEXT);
    CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT NOT NULL,status TEXT NOT NULL);
    CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT NOT NULL,status TEXT NOT NULL,verified_at TEXT);
    INSERT INTO sites VALUES ('site-default','First creator','active');
    INSERT INTO site_domains VALUES ('creator.test','site-default','verified','2026-12-01T00:00:00Z');
    CREATE TABLE site_twitch_connections(
      id TEXT PRIMARY KEY,site_id TEXT,connected_by_user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,
      access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,
      scopes_json TEXT,access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,
      refresh_lock_token TEXT,refresh_lock_until TEXT
    );
    CREATE TABLE audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);
    CREATE TABLE twitch_eventsub_events(site_id TEXT,message_id TEXT,event_type TEXT,broadcaster_id TEXT,occurred_at TEXT,received_at TEXT,expires_at INTEGER,event_json TEXT,PRIMARY KEY(site_id,message_id));
    INSERT INTO users VALUES ('admin','admin@test','Admin','admin',1);
    INSERT INTO site_twitch_connections VALUES (
      'connection-1','site-default','admin','12345','sanci9517','cipher','iv','refresh','refresh-iv','[]',
      '2999-01-01T00:00:00Z','connected','2026-12-01T00:00:00Z',CURRENT_TIMESTAMP,NULL,NULL
    );
  `);
  db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(await hashSessionToken(SESSION), "admin", "2999-01-01T00:00:00Z");
  const calls = [];
  const env = {
    DB: d1(db), SITE_MEMBERSHIP_ENFORCEMENT: "disabled", SITE_HOST_BINDINGS: JSON.stringify({"creator.test":"site-default"}),
    TWITCH_CLIENT_ID: CLIENT, TWITCH_CLIENT_SECRET: CLIENT_SECRET,
    TWITCH_TOKEN_ENCRYPTION_KEY: "test-eventsub-encryption-key-material",
    TWITCH_EVENTSUB_DELIVERY_READY: "enabled",
    TWITCH_EVENTSUB_SECRET: "test-eventsub-secret-material"
  };
  const request = (method, body, origin = "https://creator.test") => new Request("https://creator.test/api/integrations/twitch/eventsub", {
    method,
    headers: { Cookie: `sanci9517_session=${SESSION}`, Origin: origin, "Content-Type": "application/json" },
    body: method === "GET" ? undefined : JSON.stringify(body)
  });
  const { socialProviderRoute } = await import("../src/routes/integrations/social.ts");
  return { db, calls, env, request, router:socialProviderRoute, route: (method, body, origin) => socialProviderRoute(request(method, body, origin), env, "twitch", "eventsub", "site-default") };
}

test("EventSub create and delete reject requests without explicit boolean confirmation before Twitch or D1 writes", async t => {
  const { db, calls, env, route } = await fixture(t);
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async (...args) => { calls.push(args); throw new Error("Twitch must not be called without confirmation"); };
  t.after(() => { globalThis.fetch = oldFetch; });

  for (const [method, body] of [
    ["POST", { type: "stream.online" }],
    ["POST", { type: "stream.online", confirmed: false }],
    ["POST", { type: "stream.online", confirmed: "true" }],
    ["DELETE", { id: "eventsub-id" }],
    ["DELETE", { id: "eventsub-id", confirmed: 1 }]
  ]) {
    const response = await route(method, body);
    assert.equal(response.status, 400, `${method} ${JSON.stringify(body)} must be rejected`);
    const payload = await response.json();
    assert.equal(payload.error?.code, "TWITCH_EVENTSUB_CONFIRMATION_REQUIRED");
  }
  assert.equal(calls.length, 0, "an unconfirmed request never reaches OAuth, EventSub, or Helix");
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM audit_log").get().count, 0, "unconfirmed writes are not audited as requested actions");
  assert.equal(env.TWITCH_EVENTSUB_DELIVERY_READY, "enabled");
});

test("explicitly confirmed EventSub creation still creates the selected site webhook", async t => {
  const { db, calls, route } = await fixture(t);
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async (target, init = {}) => {
    const url = new URL(String(target));
    calls.push({ url, init });
    if (url.hostname === "id.twitch.tv") return Response.json({ access_token: "eventsub-app-token", expires_in: 3600, token_type: "bearer" });
    if (init.method === "GET") return Response.json({ data: [], pagination: {} });
    const requestBody = JSON.parse(init.body);
    assert.deepEqual(requestBody.condition, { broadcaster_user_id: "12345" });
    assert.equal(requestBody.transport.callback, "https://creator.test/api/integrations/twitch/eventsub/webhook");
    assert.equal(requestBody.transport.secret, "test-eventsub-secret-material");
    return Response.json({ data: [{
      id: "eventsub-created-id", status: "webhook_callback_verification_pending", type: requestBody.type, version: "1",
      condition: requestBody.condition, transport: { method: "webhook", callback: requestBody.transport.callback },
      created_at: "2026-12-06T00:00:00Z", cost: 1, is_batching_enabled: false
    }] }, { status: 202 });
  };
  t.after(() => { globalThis.fetch = oldFetch; });

  const response = await route("POST", { type: "stream.online", confirmed: true });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.data.created, true);
  assert.equal(payload.data.subscription.id, "eventsub-created-id");
  assert.deepEqual(calls.map(call => call.init.method), ["POST", "GET", "POST"]);
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action='integration.twitch.eventsub.subscription_create_requested'").get().count, 1);
});

const CALLBACK="https://creator.test/api/integrations/twitch/eventsub/webhook";
function providerSubscription(overrides={}) {
  return {id:"stream-exact",status:"enabled",type:"stream.online",version:"1",condition:{broadcaster_user_id:"12345"},
    transport:{method:"webhook",callback:CALLBACK},created_at:"2026-12-06T00:00:00Z",cost:1,...overrides};
}
function providerToken() { return Response.json({access_token:"eventsub-app-token",expires_in:3600,token_type:"bearer"}); }

test("EventSub terminal/obsolete subscriptions do not masquerade as currently active; concurrent duplicate is read-only reconciled",async t=>{
  const {db,calls,route}=await fixture(t);
  const oldFetch=globalThis.fetch;
  let reads=0,writes=0;
  globalThis.fetch=async(input,init={})=>{
    const url=new URL(String(input));calls.push({url,init});
    if(url.hostname==="id.twitch.tv")return providerToken();
    if(init.method==="GET"){
      reads++;
      return Response.json({data:reads===1?[
        providerSubscription({id:"terminal-other",type:"channel.update",version:"2",status:"authorization_revoked",transport:{method:"webhook",callback:"https://external.invalid/callback"}}),
        providerSubscription({id:"obsolete-other",type:"channel.update",version:"1",transport:{method:"webhook",callback:"https://external.invalid/callback"}})
      ]:[providerSubscription({id:"current-exact",type:"channel.update",version:"2",status:"webhook_callback_verification_pending"})],pagination:{}});
    }
    if(init.method==="POST"){writes++;return Response.json({message:"opaque-foreign-id-never-trust"},{status:409});}
    throw new Error("unexpected provider mutation");
  };
  t.after(()=>{globalThis.fetch=oldFetch;});
  const result=await route("POST",{type:"channel.update",confirmed:true});
  assert.equal(result.status,200);
  const data=(await result.json()).data;
  assert.equal(data.created,false);
  assert.equal(data.subscription.id,"current-exact");
  assert.equal(data.subscription.status,"webhook_callback_verification_pending");
  assert.equal(writes,1,"concurrent create conflict is never retried");
  assert.equal(reads,2);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n,1);
});

test("EventSub read and mutations fail closed when connected channel or actor changes during provider inventory",async t=>{
  const {db,calls,route}=await fixture(t);
  const oldFetch=globalThis.fetch;
  let mode="channel";
  globalThis.fetch=async(input,init={})=>{
    const url=new URL(String(input));calls.push({url,init});
    if(url.hostname==="id.twitch.tv")return providerToken();
    if(init.method==="GET"){
      if(mode==="channel")db.prepare("UPDATE site_twitch_connections SET broadcaster_id='99999' WHERE site_id='site-default'").run();
      else db.prepare("UPDATE users SET role='viewer' WHERE id='admin'").run();
      return Response.json({data:[providerSubscription()],pagination:{}});
    }
    throw new Error("stale owner must not reach provider mutation");
  };
  t.after(()=>{globalThis.fetch=oldFetch;});
  for(const [method,input] of [["GET",undefined],["POST",{type:"stream.offline",confirmed:true}],["DELETE",{id:"stream-exact",confirmed:true}]]){
    db.prepare("UPDATE site_twitch_connections SET broadcaster_id='12345' WHERE site_id='site-default'").run();
    const result=await route(method,input);
    assert.equal(result.status,409,method);
    assert.equal((await result.json()).error.code,"TWITCH_EVENTSUB_CONNECTION_CHANGED");
  }
  db.prepare("UPDATE site_twitch_connections SET broadcaster_id='12345' WHERE site_id='site-default'").run();
  mode="actor";
  const actorChanged=await route("DELETE",{id:"stream-exact",confirmed:true});
  assert.equal(actorChanged.status,409);
  assert.equal((await actorChanged.json()).error.code,"TWITCH_EVENTSUB_CONNECTION_CHANGED");
  assert.equal(calls.filter(call=>call.url.hostname==="api.twitch.tv"&&call.init.method!=="GET").length,0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n,0,"no intent is audited for a race detected before ownership proof");
});

test("EventSub Admin history is bound to the currently connected broadcaster, not merely the site",async t=>{
  const {db,route}=await fixture(t);
  const insert=db.prepare("INSERT INTO twitch_eventsub_events VALUES (?,?,?,?,?,?,?,?)");
  const stamp="2026-12-06T00:00:00.000Z";
  insert.run("site-default","owned-current","channel.update","12345",stamp,stamp,Date.now()+10000,JSON.stringify({title:"current-channel-title",private_field:"hidden-token-field",broadcasterId:"12345"}));
  insert.run("site-default","owner-previous","channel.update","77777",stamp,stamp,Date.now()+10000,JSON.stringify({title:"previous-channel-title"}));
  insert.run("foreign-site","foreign-current","channel.update","12345",stamp,stamp,Date.now()+10000,JSON.stringify({title:"foreign-site-title"}));
  const oldFetch=globalThis.fetch;
  globalThis.fetch=async input=>new URL(String(input)).hostname==="id.twitch.tv"?providerToken():Response.json({data:[],pagination:{}});
  t.after(()=>{globalThis.fetch=oldFetch;});
  const result=await route("GET");assert.equal(result.status,200);
  const data=(await result.json()).data;
  assert.deepEqual(data.events.map(item=>item.id),["owned-current"]);
  assert.doesNotMatch(JSON.stringify(data),/previous-channel-title|foreign-site-title|hidden-token-field/);
  assert.equal(data.historyScope,"stored_site_channel_receipts");assert.equal(data.historyCorrelated,false);assert.equal(data.historyLimit,50);
});

test("EventSub uncertain create/delete responses surface a safe error instead of false success or repeat",async t=>{
  const {route,calls,db}=await fixture(t);
  const oldFetch=globalThis.fetch;
  globalThis.fetch=async(input,init={})=>{
    const url=new URL(String(input));calls.push({url,init});
    if(url.hostname==="id.twitch.tv")return providerToken();
    if(init.method==="GET")return Response.json({data:url.searchParams.has("subscription_id")?[providerSubscription()]:[],pagination:{}});
    if(init.method==="POST")throw new Error("private provider failure must not leak");
    if(init.method==="DELETE")return new Response(null,{status:200});
    throw new Error("unexpected request");
  };
  t.after(()=>{globalThis.fetch=oldFetch;});
  for(const [method,payload] of [["POST",{type:"stream.online",confirmed:true}],["DELETE",{id:"stream-exact",confirmed:true}]]){
    const result=await route(method,payload);
    assert.equal(result.status,502);assert.deepEqual((await result.json()).error,{code:"TWITCH_EVENTSUB_WRITE_UNCERTAIN",message:"TWITCH_EVENTSUB_WRITE_UNCERTAIN"});
  }
  assert.equal(calls.filter(call=>call.url.hostname==="api.twitch.tv"&&call.init.method==="POST").length,1);
  assert.equal(calls.filter(call=>call.url.hostname==="api.twitch.tv"&&call.init.method==="DELETE").length,1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n,2);
});

test("native EventSub administration isolates exact callback host, initiating v2 actor and overlapping broadcaster inventory",async t=>{
  const {db,calls,env,router}=await fixture(t);
  const firstSite="site-default",secondSite="site-peer",firstOrigin="https://creator.test",secondOrigin="https://peer.test";
  const peerCallback=secondOrigin+"/api/integrations/twitch/eventsub/webhook";
  db.exec(`
    CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,role TEXT,status TEXT);
    INSERT INTO sites VALUES ('site-peer','Peer creator','active');
    INSERT INTO site_domains VALUES ('peer.test','site-peer','verified','2026-12-01T00:00:00Z');
    UPDATE users SET role='viewer' WHERE id='admin';
    INSERT INTO users VALUES ('peer','peer@test','Peer','viewer',1);
    INSERT INTO site_memberships VALUES ('admin','site-default','admin','active'),('peer','site-peer','admin','active');
    INSERT INTO site_twitch_connections SELECT 'connection-peer','site-peer','peer','12345','peer','peer-cipher','peer-iv',
      'peer-refresh','peer-refresh-iv',scopes_json,access_token_expires_at,status,last_validated_at,updated_at,refresh_lock_token,refresh_lock_until
      FROM site_twitch_connections WHERE site_id='site-default';
  `);
  const firstToken=generateTenantSessionToken(),peerToken=generateTenantSessionToken();
  const firstHash=await hashTenantSessionToken(firstToken,firstSite,new Request(firstOrigin)),peerHash=await hashTenantSessionToken(peerToken,secondSite,new Request(secondOrigin));
  db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(firstHash,"admin","2999-01-01T00:00:00Z");
  const peerSession=()=>db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(peerHash,"peer","2999-01-01T00:00:00Z");
  peerSession();
  Object.assign(env,{SITE_MEMBERSHIP_ENFORCEMENT:"enabled",SITE_TENANT_ADMIN_ENABLED:"enabled",
    SITE_SCOPED_SETTINGS_ENABLED:"enabled",TWITCH_TENANT_MANAGEMENT_READ_READY:"enabled",
    SITE_HOST_BINDINGS:JSON.stringify({"creator.test":firstSite,"peer.test":secondSite}),TWITCH_CLIENT_ID:"eventsub-tenant-two-app"});
  const route=(site,method="GET",body,token=site===firstSite?firstToken:peerToken,origin=site===firstSite?firstOrigin:secondOrigin,extraHeaders={})=>
    router(new Request(origin+"/api/integrations/twitch/eventsub",{method,headers:{Cookie:"sanci9517_session="+token,Origin:origin,
      "Content-Type":"application/json","X-Site-ID":site===firstSite?secondSite:firstSite,...extraHeaders},
      ...(method==="GET"?{}:{body:JSON.stringify(body)})}),env,"twitch","eventsub",site);
  const firstSub=providerSubscription({id:"private-first-id"});
  let peerSub=providerSubscription({id:"private-peer-id",type:"stream.offline",transport:{method:"webhook",callback:peerCallback}});
  let mode="normal",secondPage=false;
  const oldFetch=globalThis.fetch;
  globalThis.fetch=async (target,init={})=>{
    const url=new URL(String(target));calls.push({url,init});
    if(url.hostname==="id.twitch.tv")return providerToken();
    if(init.method==="GET"){
      if(url.searchParams.has("subscription_id")){
        return Response.json({data:[url.searchParams.get("subscription_id")===firstSub.id?firstSub:peerSub],pagination:{}});
      }
      if(mode==="close-stage-page"){
        mode="normal";env.TWITCH_TENANT_MANAGEMENT_READ_READY="disabled";
        return Response.json({data:[peerSub],pagination:{cursor:"unconsumed-peer-cursor"}});
      }
      if(mode==="revoke-page"){
        mode="normal";db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id=?").run(secondSite);
        return Response.json({data:[peerSub],pagination:{cursor:"unconsumed-peer-cursor"}});
      }
      if(url.searchParams.has("after"))secondPage=true;
      return Response.json({data:[firstSub,peerSub],pagination:{}});
    }
    if(init.method==="DELETE"){
      assert.equal(url.searchParams.get("id"),peerSub.id);
      if(mode==="logout-after-write"){db.prepare("DELETE FROM sessions WHERE token_hash=?").run(peerHash);}
      return new Response(null,{status:204});
    }
    throw new Error("unexpected mutation");
  };
  t.after(()=>{globalThis.fetch=oldFetch;});
  const expect=async(response,status,code)=>{const body=await response.json();assert.equal(response.status,status,JSON.stringify(body));if(code)assert.equal(body.error?.code,code);return body;};
  await expect(await route(secondSite,"GET",undefined,firstToken),401);
  assert.equal(calls.length,0);
  env.TWITCH_TENANT_MANAGEMENT_READ_READY="disabled";
  await expect(await route(secondSite),403,"SITE_FEATURE_UNAVAILABLE");assert.equal(calls.length,0);
  env.TWITCH_TENANT_MANAGEMENT_READ_READY="enabled";
  const badQuery=new Request(secondOrigin+"/api/integrations/twitch/eventsub?site=site-default",{headers:{Cookie:"sanci9517_session="+peerToken}});
  await expect(await router(badQuery,env,"twitch","eventsub",secondSite),403,"SITE_FEATURE_UNAVAILABLE");assert.equal(calls.length,0);
  const receipt=db.prepare("INSERT INTO twitch_eventsub_events VALUES (?,?,?,?,?,?,?,?)");
  for(const [site,title] of [[firstSite,"first-only-title"],[secondSite,"peer-only-title"]]){
    receipt.run(site,"colliding-delivery","channel.update","12345","2026-12-06T00:00:00.000Z","2026-12-06T00:00:00.000Z",Date.now()+60000,JSON.stringify({broadcasterId:"12345",title,private_field:"hidden-receipt-payload"}));
  }
  const first=await expect(await route(firstSite),200),second=await expect(await route(secondSite),200);
  assert.deepEqual(first.data.events.map(e=>[e.id,e.event.title]),[["colliding-delivery","first-only-title"]]);
  assert.deepEqual(second.data.events.map(e=>[e.id,e.event.title]),[["colliding-delivery","peer-only-title"]]);
  assert.doesNotMatch(JSON.stringify(first),/peer-only-title|hidden-receipt-payload/);
  assert.doesNotMatch(JSON.stringify(second),/first-only-title|hidden-receipt-payload/);
  assert.deepEqual(first.data.subscriptions.map(item=>item.id),[firstSub.id]);
  assert.deepEqual(first.data.blockedByOtherCallbackTypes,["stream.offline"]);
  assert.deepEqual(second.data.subscriptions.map(item=>item.id),[peerSub.id]);
  assert.deepEqual(second.data.blockedByOtherCallbackTypes,["stream.online"]);
  assert.doesNotMatch(JSON.stringify(first),/private-peer-id|peer\.test/);
  assert.doesNotMatch(JSON.stringify(second),/private-first-id|creator\.test/);
  await expect(await route(firstSite,"DELETE",{id:peerSub.id,confirmed:true,expectedBroadcasterId:"12345"}),404,"TWITCH_EVENTSUB_SUBSCRIPTION_NOT_FOUND");
  await expect(await route(secondSite,"DELETE",{id:firstSub.id,confirmed:true,expectedBroadcasterId:"12345"}),404,"TWITCH_EVENTSUB_SUBSCRIPTION_NOT_FOUND");
  await expect(await route(secondSite,"POST",{type:"stream.online",confirmed:true,expectedBroadcasterId:"12345"}),409,"TWITCH_EVENTSUB_CALLBACK_CONFLICT");
  await expect(await route(secondSite,"POST",{type:"stream.online",confirmed:true}),400,"TWITCH_EVENTSUB_INVALID_REQUEST");
  await expect(await route(secondSite,"DELETE",{id:peerSub.id,confirmed:true,expectedBroadcasterId:"98765"}),409,"TWITCH_EVENTSUB_CONNECTION_CHANGED");
  await expect(await route(secondSite,"DELETE",{id:peerSub.id,confirmed:true,expectedBroadcasterId:"12345"},peerToken,secondOrigin,{"Sec-Fetch-Site":"same-site"}),403,"CSRF_ORIGIN_INVALID");
  assert.equal(calls.filter(call=>call.url.hostname==="api.twitch.tv"&&call.init.method!=="GET").length,0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n,0);
  // A role revocation during page one cannot start an additional app-token
  // inventory read, nor disclose the already collected subscriptions.
  mode="revoke-page";
  const staleList=await expect(await route(secondSite),409,"TWITCH_EVENTSUB_CONNECTION_CHANGED");
  assert.doesNotMatch(JSON.stringify(staleList),/private-peer-id/);
  assert.equal(secondPage,false);
  db.prepare("UPDATE site_memberships SET status='active' WHERE site_id=?").run(secondSite);
  mode="close-stage-page";
  const gated=await expect(await route(secondSite),409,"TWITCH_EVENTSUB_CONNECTION_CHANGED");
  assert.doesNotMatch(JSON.stringify(gated),/private-peer-id|peer-only-title/);assert.equal(secondPage,false);
  env.TWITCH_TENANT_MANAGEMENT_READ_READY="enabled";

  // Reassigning/revoking the callback domain during the requested-intent
  // audit prevents the real write despite an exact provider ownership GET.
  const originalBatch=env.DB.batch;
  env.DB.batch=async statements=>{const result=await originalBatch(statements);db.prepare("UPDATE site_domains SET verified_at=NULL WHERE hostname='peer.test'").run();return result;};
  await expect(await route(secondSite,"DELETE",{id:peerSub.id,confirmed:true,expectedBroadcasterId:"12345"}),409,"TWITCH_EVENTSUB_CONNECTION_CHANGED");
  assert.equal(calls.filter(call=>call.init.method==="DELETE").length,0);
  env.DB.batch=originalBatch;
  db.prepare("UPDATE site_domains SET verified_at='2026-12-01T00:00:00Z' WHERE hostname='peer.test'").run();

  // Distinct broadcaster/channel now belongs to the peer after relink.
  db.prepare("UPDATE site_twitch_connections SET id='connection-peer-new',broadcaster_id='98765' WHERE site_id=?").run(secondSite);
  peerSub={...peerSub,condition:{broadcaster_user_id:"98765"}};
  await expect(await route(secondSite,"DELETE",{id:peerSub.id,confirmed:true,expectedBroadcasterId:"12345"}),409,"TWITCH_EVENTSUB_CONNECTION_CHANGED");
  mode="logout-after-write";
  const unknown=await expect(await route(secondSite,"DELETE",{id:peerSub.id,confirmed:true,expectedBroadcasterId:"98765"}),502,"TWITCH_EVENTSUB_WRITE_UNCERTAIN");
  assert.doesNotMatch(JSON.stringify(unknown),/private-peer-id/);
  assert.equal(calls.filter(call=>call.init.method==="DELETE").length,1,"uncertain deletion never retried");
  await expect(await route(secondSite),401);
  const stillActive=await expect(await route(firstSite),200);
  assert.deepEqual(stillActive.data.subscriptions.map(item=>item.id),[firstSub.id]);
  assert.deepEqual(db.prepare("SELECT entity_id FROM audit_log ORDER BY rowid").all().map(row=>row.entity_id),["site-peer:12345","site-peer:98765"]);
});

test("native EventSub credential rotation at app-token exchange and during write audit never reaches stale Helix effect",async t=>{
  const {db,calls,env,route}=await fixture(t);
  env.TWITCH_CLIENT_ID="eventsub-credential-race-unique";
  const originalSecret=env.TWITCH_CLIENT_SECRET;
  const oldFetch=globalThis.fetch;
  let mode="app-rotate";
  globalThis.fetch=async (target,init={})=>{
    const url=new URL(String(target));calls.push({url,init});
    if(url.hostname==="id.twitch.tv"){
      if(mode==="app-rotate")env.TWITCH_CLIENT_SECRET="rotated-app-secret";
      return providerToken();
    }
    if(init.method==="GET")return Response.json({data:[],pagination:{}});
    throw new Error("a stale write must not reach Twitch");
  };
  t.after(()=>{globalThis.fetch=oldFetch;});
  const first=await route("POST",{type:"stream.online",confirmed:true,expectedBroadcasterId:"12345"});
  assert.equal(first.status,409);
  assert.equal((await first.json()).error.code,"TWITCH_EVENTSUB_CONNECTION_CHANGED");
  assert.equal(calls.filter(call=>call.url.hostname==="api.twitch.tv").length,0);
  env.TWITCH_CLIENT_SECRET=originalSecret;mode="token-race";
  const originalBatch=env.DB.batch;
  env.DB.batch=async statements=>{const result=await originalBatch(statements);db.exec("UPDATE site_twitch_connections SET access_token_ciphertext='rotated-cipher'");return result;};
  const blocked=await route("POST",{type:"stream.online",confirmed:true,expectedBroadcasterId:"12345"});
  assert.equal(blocked.status,409);
  assert.equal((await blocked.json()).error.code,"TWITCH_EVENTSUB_CONNECTION_CHANGED");
  assert.equal(calls.filter(call=>call.url.hostname==="api.twitch.tv"&&call.init.method==="POST").length,0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n,1);
});

test("staged native EventSub correlates early/late challenge and provider receipt, fences reconnect/replay and explicit delete",async t=>{
  const {db,env,route}=await fixture(t);
  const {readFileSync}=await import("node:fs");
  const {twitchEventSubWebhookRoute}=await import("../src/routes/integrations/twitch-eventsub-webhook.ts");
  db.exec(readFileSync(new URL("../scripts/pending/0074_twitch_native_eventsub_correlation.sql",import.meta.url),"utf8"));
  env.TWITCH_EVENTSUB_CORRELATION_READY="enabled";
  env.TWITCH_EVENTSUB_SECRET="0123456789abcdef0123456789abcdef";
  env.TWITCH_CLIENT_ID="eventsub-correlation-app";
  const oldFetch=globalThis.fetch;
  let provider=[],webhookSecret="",postCount=0,deleteCount=0,early=true,challengeStatus=0,challengeId="sub-stage-a",replyId=challengeId;
  const challengeBody=(id,type="stream.online")=>({subscription:{...providerSubscription({id,type,version:type==="channel.update"?"2":"1",status:"webhook_callback_verification_pending"})},challenge:"exact-raw-challenge+"});
  const signed=async(body,kind,id,key=webhookSecret,callback=CALLBACK)=>{
    const stamp=new Date().toISOString(),raw=JSON.stringify(body),enc=new TextEncoder();
    const h=await crypto.subtle.importKey("raw",enc.encode(key),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
    const bits=new Uint8Array(await crypto.subtle.sign("HMAC",h,enc.encode(id+stamp+raw)));
    return new Request(callback,{method:"POST",headers:{"Twitch-Eventsub-Message-Id":id,"Twitch-Eventsub-Message-Timestamp":stamp,
      "Twitch-Eventsub-Message-Type":kind,"Twitch-Eventsub-Message-Signature":"sha256="+Array.from(bits,x=>x.toString(16).padStart(2,"0")).join(""),
      "Twitch-Eventsub-Subscription-Type":body.subscription.type,"Twitch-Eventsub-Subscription-Version":body.subscription.version},body:raw});
  };
  const emit=async(body,kind,id,key,site="site-default",callback=CALLBACK)=>twitchEventSubWebhookRoute(await signed(body,kind,id,key,callback),env,site);
  globalThis.fetch=async (target,init={})=>{
    const url=new URL(String(target));
    if(url.hostname==="id.twitch.tv")return providerToken();
    if(init.method==="GET")return Response.json({data:url.searchParams.has("subscription_id")?provider.filter(x=>x.id===url.searchParams.get("subscription_id")):provider,pagination:{}});
    if(init.method==="POST"){
      postCount++;
      const body=JSON.parse(init.body);
      webhookSecret=body.transport.secret;
      assert.match(webhookSecret,/^[0-9a-f]{64}$/);assert.notEqual(webhookSecret,env.TWITCH_EVENTSUB_SECRET);
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM twitch_native_eventsub_attempts WHERE state='submitted'").get().n,1);
      if(early){
        const challenge=await emit(challengeBody(challengeId,body.type),"webhook_callback_verification","challenge-1");
        challengeStatus=challenge.status;
        assert.equal(await challenge.text(),"exact-raw-challenge+");
      }
      provider=[providerSubscription({id:replyId,type:body.type,version:body.version,status:"webhook_callback_verification_pending"})];
      return Response.json({data:provider},{status:202});
    }
    if(init.method==="DELETE"){
      deleteCount++;
      assert.equal(db.prepare("SELECT state FROM twitch_native_eventsub_attempts").get().state,"delete_pending");
      provider=[];return new Response(null,{status:204});
    }
    assert.fail("unexpected provider call");
  };
  t.after(()=>{globalThis.fetch=oldFetch;});
  let response=await route("POST",{type:"stream.online",confirmed:true});
  assert.equal(response.status,200,await response.text());assert.equal(challengeStatus,200);
  let row=db.prepare("SELECT * FROM twitch_native_eventsub_attempts").get();
  assert.equal(row.create_subscription_id,"sub-stage-a");assert.equal(row.challenge_subscription_id,row.create_subscription_id);
  assert.doesNotMatch(JSON.stringify(row),new RegExp(webhookSecret+"|exact-raw-challenge"));
  // Provider callback receipts require both proofs and exact subscription ID.
  const body={subscription:providerSubscription({id:"sub-stage-a"}),event:{broadcaster_user_id:"12345",id:"stream-42",type:"live",started_at:"2026-12-01T10:00:00Z"}};
  assert.equal((await emit(body,"notification","receipt-1")).status,204);
  assert.equal((await emit(body,"notification","receipt-1")).status,204);
  assert.equal((await emit({...body,subscription:{...body.subscription,id:"wrong-sub"}},"notification","wrong")).status,403);
  assert.equal((await emit(body,"notification","shared-root",env.TWITCH_EVENTSUB_SECRET)).status,403);
  const stored=db.prepare("SELECT correlation_attempt_id,correlation_connection_id,correlation_subscription_id FROM twitch_eventsub_events").get();
  assert.equal(stored.correlation_connection_id,"connection-1");assert.equal(stored.correlation_subscription_id,"sub-stage-a");assert.equal(stored.correlation_attempt_id,row.attempt_id);
  const legacy=db.prepare("INSERT INTO twitch_eventsub_events(site_id,message_id,event_type,broadcaster_id,occurred_at,received_at,expires_at,event_json) VALUES(?,?,?,?,?,?,?,?)");
  const now=new Date().toISOString();legacy.run("site-default","legacy","stream.online","12345",now,now,Date.now()+60000,"{}");
  const get=await route("GET");assert.equal(get.status,200);
  const inventory=(await get.json()).data;assert.equal(inventory.historyCorrelated,true);assert.deepEqual(inventory.events.map(x=>x.id),["receipt-1"]);
  // A normal same-row refresh does not revoke the stable registration epoch.
  db.prepare("UPDATE site_twitch_connections SET access_token_ciphertext='fresh-cipher' WHERE site_id='site-default'").run();
  assert.equal((await emit(body,"notification","after-refresh")).status,204);
  // A new connection ID is durable relink evidence even for the same channel.
  const oldSecret=webhookSecret;
  db.prepare("UPDATE site_twitch_connections SET id='connection-2' WHERE site_id='site-default'").run();
  assert.equal((await emit(body,"notification","stale-after-relink",oldSecret)).status,403);
  assert.deepEqual((await (await route("GET")).json()).data.events,[]);
  assert.equal((await route("DELETE",{confirmed:true,id:"sub-stage-a"})).status,409,"new grant must not mutate old-epoch registration");assert.equal(deleteCount,0);
  assert.equal(db.prepare("SELECT state FROM twitch_native_eventsub_attempts").get().state,"submitted");
  // Simulate external Twitch removal of this known old registration.
  provider=[];
  early=false;replyId=challengeId="sub-stage-b";
  response=await route("POST",{type:"stream.online",confirmed:true});assert.equal(response.status,200,await response.text());assert.notEqual(webhookSecret,oldSecret);
  const bodyB={...body,subscription:providerSubscription({id:replyId})};
  assert.equal((await emit(bodyB,"notification","before-challenge")).status,403);
  assert.equal((await emit(challengeBody(replyId),"webhook_callback_verification","challenge-b")).status,200);
  assert.equal((await emit(bodyB,"notification","receipt-1")).status,403,"old receipt ID cannot be rebound across epochs");
  assert.equal((await emit(bodyB,"notification","new-epoch")).status,204);
  assert.equal((await emit({subscription:{...bodyB.subscription,status:"authorization_revoked"}},"revocation","revoke-b")).status,204);
  assert.equal(db.prepare("SELECT state FROM twitch_native_eventsub_attempts").get().state,"revoked");
  assert.equal((await emit({subscription:{...bodyB.subscription,status:"authorization_revoked"}},"revocation","revoke-b")).status,204);
  assert.equal((await emit(bodyB,"notification","after-revocation")).status,403);
  assert.equal(db.prepare("SELECT status FROM site_twitch_connections").get().status,"connected","revocation affects exact registration only");
  assert.equal(postCount,2);assert.equal(deleteCount,0);
});

test("staged EventSub never adopts an inconsistent early challenge or retries an unresolved POST",async t=>{
  const {db,env,route}=await fixture(t);
  const {readFileSync}=await import("node:fs");
  const {observeNativeEventSubProof,readNativeEventSubAttempt}=await import("../src/core/twitch-native-eventsub-correlation.ts");
  db.exec(readFileSync(new URL("../scripts/pending/0074_twitch_native_eventsub_correlation.sql",import.meta.url),"utf8"));
  env.TWITCH_EVENTSUB_CORRELATION_READY="enabled";env.TWITCH_EVENTSUB_SECRET="0123456789abcdef0123456789abcdef";env.TWITCH_CLIENT_ID="eventsub-correlation-conflict-app";
  const oldFetch=globalThis.fetch;let posts=0;
  globalThis.fetch=async(input,init={})=>{
    if(new URL(String(input)).hostname==="id.twitch.tv")return providerToken();
    if(init.method==="GET")return Response.json({data:[],pagination:{}});
    assert.equal(init.method,"POST");posts++;
    const a=await readNativeEventSubAttempt(env,"site-default","stream.online");
    assert.ok(await observeNativeEventSubProof(env,a,"challenge","early-id","challenge-id",{sql:"1=1",values:[]}));
    return Response.json({data:[providerSubscription({id:"different-create-id",status:"webhook_callback_verification_pending"})]},{status:202});
  };
  t.after(()=>{globalThis.fetch=oldFetch;});
  let r=await route("POST",{confirmed:true,type:"stream.online"});assert.equal(r.status,502,await r.text());
  let a=await readNativeEventSubAttempt(env,"site-default","stream.online");assert.equal(a.state,"blocked");assert.equal(a.challengeSubscriptionId,"early-id");assert.equal(a.createSubscriptionId,null);
  r=await route("POST",{confirmed:true,type:"stream.online"});assert.equal(r.status,409,await r.text());assert.equal(posts,1);
});
