import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { hashSessionToken } from "../src/core/auth/session.ts";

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
    DB: d1(db), SITE_MEMBERSHIP_ENFORCEMENT: "disabled",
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
  return { db, calls, env, request, route: (method, body, origin) => socialProviderRoute(request(method, body, origin), env, "twitch", "eventsub", "site-default") };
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
  insert.run("site-default","owned-current","channel.update","12345",stamp,stamp,Date.now()+10000,JSON.stringify({title:"current-channel-title"}));
  insert.run("site-default","owner-previous","channel.update","77777",stamp,stamp,Date.now()+10000,JSON.stringify({title:"previous-channel-title"}));
  insert.run("foreign-site","foreign-current","channel.update","12345",stamp,stamp,Date.now()+10000,JSON.stringify({title:"foreign-site-title"}));
  const oldFetch=globalThis.fetch;
  globalThis.fetch=async input=>new URL(String(input)).hostname==="id.twitch.tv"?providerToken():Response.json({data:[],pagination:{}});
  t.after(()=>{globalThis.fetch=oldFetch;});
  const result=await route("GET");assert.equal(result.status,200);
  const data=(await result.json()).data;
  assert.deepEqual(data.events.map(item=>item.id),["owned-current"]);
  assert.doesNotMatch(JSON.stringify(data),/previous-channel-title|foreign-site-title/);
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
