import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { projectTwitchEventSubNotification, verifyTwitchEventSubMessage } from "../src/core/twitch-eventsub-webhook.ts";
import { twitchEventSubWebhookRoute } from "../src/routes/integrations/twitch-eventsub-webhook.ts";
import worker from "../src/index.ts";

const CALLBACK = "https://creator.test/api/integrations/twitch/eventsub/webhook";
const SECRET = "0123456789abcdef0123456789abcdef";
const BROADCASTER = "123456789";
const NOW = Date.parse("2026-12-05T20:00:00.000Z");
const HOST_BINDINGS=JSON.stringify({"creator.test":"site-default","other.test":"site-other"});
const HOST_SCHEMA=`
CREATE TABLE sites (id TEXT PRIMARY KEY,status TEXT NOT NULL);
CREATE TABLE site_domains (hostname TEXT PRIMARY KEY,site_id TEXT NOT NULL,status TEXT NOT NULL,verified_at TEXT);
INSERT INTO sites VALUES ('site-default','active'),('site-other','active');
INSERT INTO site_domains VALUES ('creator.test','site-default','verified','2026-12-01T00:00:00Z'),
    ('other.test','site-other','verified','2026-12-01T00:00:00Z');
`;

const GRANT_SCHEMA=`CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,status TEXT,broadcaster_id TEXT,
 scopes_json TEXT NOT NULL DEFAULT '[]',access_token_ciphertext TEXT NOT NULL DEFAULT 'cipher',
 access_token_iv TEXT NOT NULL DEFAULT 'iv',refresh_token_ciphertext TEXT NOT NULL DEFAULT 'refresh',
 refresh_token_iv TEXT NOT NULL DEFAULT 'refresh-iv',access_token_expires_at TEXT NOT NULL DEFAULT '2999-01-01T00:00:00Z',
 refresh_lock_token TEXT);`;
const FIXTURE_GRANT={id:"connection-1",broadcaster_id:BROADCASTER,scopes_json:"[]",access_token_ciphertext:"cipher",access_token_iv:"iv",refresh_token_ciphertext:"refresh",refresh_token_iv:"refresh-iv",access_token_expires_at:"2999-01-01T00:00:00Z"};


async function signedRequest(type, body, options = {}) {
  const id = options.id ?? "message-123";
  const timestamp = options.timestamp ?? new Date(NOW).toISOString();
  const raw = typeof body === "string" ? body : JSON.stringify(body);
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signed = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(id + timestamp + raw));
  const signature = "sha256=" + Array.from(new Uint8Array(signed), byte => byte.toString(16).padStart(2, "0")).join("");
  return new Request(options.callback ?? CALLBACK, {
    method: "POST", headers: {
      "Twitch-Eventsub-Message-Id": id, "Twitch-Eventsub-Message-Timestamp": timestamp,
      "Twitch-Eventsub-Message-Signature": options.signature ?? signature,
      "Twitch-Eventsub-Message-Type": type, "Twitch-Eventsub-Subscription-Type": options.subscriptionType ?? "stream.online",
      "Twitch-Eventsub-Subscription-Version": options.subscriptionVersion ?? "1",
      "Content-Type": "application/json"
    }, body: raw
  });
}

function delivery(type = "stream.online", overrides = {}) {
  const version = type === "channel.update" ? "2" : "1";
  return { subscription: { id: "sub-1", status: "enabled", type, version, condition: { broadcaster_user_id: BROADCASTER }, transport: { method: "webhook", callback: "https://creator.test/api/integrations/twitch/eventsub/webhook" } },
    event: { broadcaster_user_id: BROADCASTER, broadcaster_user_login: "sanci9517", broadcaster_user_name: "Sanci9517", id: "stream-id", type: "live", started_at: "2026-12-05T19:59:00Z", ...overrides } };
}

test("EventSub HMAC accepts a fresh Twitch-shaped request and rejects forged or stale deliveries", async () => {
  const request = await signedRequest("notification", delivery());
  const verified = await verifyTwitchEventSubMessage(request, SECRET, NOW);
  assert.equal(verified.messageId, "message-123");
  assert.equal(verified.subscriptionType, "stream.online");
  assert.equal(verified.sentAt, new Date(NOW).toISOString());
  const forged = await signedRequest("notification", delivery(), { signature: `sha256=${"0".repeat(64)}` });
  await assert.rejects(verifyTwitchEventSubMessage(forged, SECRET, NOW), { message: "TWITCH_EVENTSUB_SIGNATURE_INVALID" });
  const stale = await signedRequest("notification", delivery(), { timestamp: new Date(NOW - 10 * 60 * 1000 - 1).toISOString() });
  await assert.rejects(verifyTwitchEventSubMessage(stale, SECRET, NOW), { message: "TWITCH_EVENTSUB_STALE_MESSAGE" });
  const nanosecondPrecision = await signedRequest("notification", delivery(), { timestamp: "2026-12-05T20:00:00.123456789Z" });
  const precise = await verifyTwitchEventSubMessage(nanosecondPrecision, SECRET, NOW);
  assert.equal(precise.sentAt, "2026-12-05T20:00:00.123Z", "RFC3339 nanoseconds are accepted and reduced to Worker clock precision");
  const mismatchedVersion = await signedRequest("notification", delivery(), { subscriptionVersion: "2" });
  await assert.rejects(verifyTwitchEventSubMessage(mismatchedVersion, SECRET, NOW), { message: "TWITCH_EVENTSUB_INVALID_MESSAGE" });
  const channelUpdateV2 = await signedRequest("notification", delivery("channel.update", { title: "New title", language: "hu", category_name: "Game" }), { subscriptionType: "channel.update", subscriptionVersion: "2" });
  assert.equal((await verifyTwitchEventSubMessage(channelUpdateV2, SECRET, NOW)).subscriptionType, "channel.update");
  const obsoleteChannelUpdate = await signedRequest("notification", { ...delivery("channel.update"), subscription: { ...delivery("channel.update").subscription, version: "1" } }, { subscriptionType: "channel.update", subscriptionVersion: "1" });
  await assert.rejects(verifyTwitchEventSubMessage(obsoleteChannelUpdate, SECRET, NOW), { message: "TWITCH_EVENTSUB_INVALID_MESSAGE" });
});

test("callback challenge returns exact raw text only for the connected broadcaster", async () => {
  const challenge = "challenge-raw/Case+value=";
  const body = { subscription: { ...delivery().subscription, status: "webhook_callback_verification_pending" }, challenge };
  const request = await signedRequest("webhook_callback_verification", body);
  const response = await twitchEventSubWebhookRoute(request, { TWITCH_EVENTSUB_SECRET: SECRET, TWITCH_EVENTSUB_DELIVERY_READY: "enabled", SITE_HOST_BINDINGS:HOST_BINDINGS, DB: { prepare(sql) { return { bind() { return this; }, async first() { return sql.includes("SELECT 1 AS accepted")?{accepted:1}:FIXTURE_GRANT; } }; } } }, "site-default", NOW);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "text/plain; charset=utf-8");
  assert.equal(response.headers.get("content-length"), String(new TextEncoder().encode(challenge).length));
  assert.equal(await response.text(), challenge);
  const wrongBody = { subscription: { ...body.subscription, condition: { broadcaster_user_id: "999999" } }, challenge };
  const rejected = await twitchEventSubWebhookRoute(await signedRequest("webhook_callback_verification", wrongBody), { TWITCH_EVENTSUB_SECRET: SECRET, TWITCH_EVENTSUB_DELIVERY_READY: "enabled", SITE_HOST_BINDINGS:HOST_BINDINGS, DB: { prepare(sql) { return { bind() { return this; }, async first() { return sql.includes("SELECT 1 AS accepted")?{accepted:1}:FIXTURE_GRANT; } }; } } }, "site-default", NOW);
  assert.equal(rejected.status, 403);
});

test("notification is narrowly projected, broadcaster-bound and stored idempotently", async t => {
  const db = new DatabaseSync(":memory:"); t.after(() => db.close());
  db.exec(`${HOST_SCHEMA}${GRANT_SCHEMA}
    INSERT INTO site_twitch_connections(id,site_id,status,broadcaster_id) VALUES ('connection-1','site-default','connected','${BROADCASTER}');
    CREATE TABLE twitch_eventsub_events(site_id TEXT,message_id TEXT,event_type TEXT,broadcaster_id TEXT,occurred_at TEXT,received_at TEXT,expires_at INTEGER,event_json TEXT,PRIMARY KEY(site_id,message_id));`);
  const env = { TWITCH_EVENTSUB_SECRET: SECRET, TWITCH_EVENTSUB_DELIVERY_READY: "enabled", SITE_HOST_BINDINGS:HOST_BINDINGS, DB: { prepare(sql) {
    const statement = db.prepare(sql); let params = [];
    return { bind(...values) { params = values; return this; }, async first() { return statement.get(...params) ?? null; }, async run() { const result = statement.run(...params); return { meta: { changes: result.changes } }; } };
  } } };
  const body = delivery("stream.online", { private_field: "must-not-persist" });
  const request = await signedRequest("notification", body, { id: "dedupe-1" });
  const first = await twitchEventSubWebhookRoute(request, env, "site-default", NOW);
  assert.equal(first.status, 204);
  const repeated = await twitchEventSubWebhookRoute(await signedRequest("notification", body, { id: "dedupe-1" }), env, "site-default", NOW);
  assert.equal(repeated.status, 204);
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM twitch_eventsub_events").get().count, 1);
  const saved = JSON.parse(db.prepare("SELECT event_json FROM twitch_eventsub_events").get().event_json);
  assert.equal(saved.broadcasterLogin, "sanci9517");
  assert.equal("private_field" in saved, false);
  const verified = await verifyTwitchEventSubMessage(await signedRequest("notification", body), SECRET, NOW);
  assert.throws(() => projectTwitchEventSubNotification(verified, "999999"), { message: "TWITCH_EVENTSUB_BROADCASTER_MISMATCH" });
});

test("EventSub webhook fails closed when secret or migration-backed storage is unavailable", async () => {
  const missingSecret = await twitchEventSubWebhookRoute(await signedRequest("notification", delivery()), { DB: {} }, "site-default", NOW);
  assert.equal(missingSecret.status, 503);
  const missingStore = await twitchEventSubWebhookRoute(await signedRequest("notification", delivery()), { TWITCH_EVENTSUB_SECRET: SECRET, TWITCH_EVENTSUB_DELIVERY_READY: "enabled", SITE_HOST_BINDINGS:HOST_BINDINGS, DB: { prepare() { throw new Error("no schema"); } } }, "site-default", NOW);
  assert.equal(missingStore.status, 503);
  const disabled = await twitchEventSubWebhookRoute(await signedRequest("notification", delivery()), { TWITCH_EVENTSUB_SECRET: SECRET, DB: {} }, "site-default", NOW);
  assert.equal(disabled.status, 503);
});

test("scheduled EventSub expiry cleanup waits for the explicitly enabled storage flag", async () => {
  const sql = [];
  const env = { TWITCH_EVENTSUB_SECRET: SECRET, DB: { prepare(query) {
    sql.push(query);
    return { bind() { return this; }, async first() { return { table_exists: 0, required_indexes: 0, migration_applied: 0 }; }, async all() { return { results: [] }; }, async run() { return { meta: { changes: 0 } }; } };
  } } };
  const tasks = [];
  await worker.scheduled({}, env, { waitUntil(task) { tasks.push(task); } });
  await Promise.all(tasks);
  assert.equal(sql.some(query => query.includes("twitch_eventsub_events")), false, "secret presence alone must not issue a D1 EventSub maintenance query");

  sql.length = 0; tasks.length = 0;
  await worker.scheduled({}, { ...env, TWITCH_EVENTSUB_DELIVERY_READY: "enabled" }, { waitUntil(task) { tasks.push(task); } });
  assert.equal(sql.some(query => query.includes("DELETE FROM twitch_eventsub_events")), true, "the expiry sweep starts after migration-backed storage is enabled");
  await Promise.all(tasks);
});

test("EventSub signed envelope binds callback, exact channel condition and status to unsigned message metadata",async()=>{
  const body=delivery();
  const changed=overrides=>({...body,subscription:{...body.subscription,...overrides}});
  for(const candidate of [
    changed({id:""}), changed({status:"webhook_callback_verification_pending"}),changed({status:"authorization_revoked"}),
    changed({condition:{broadcaster_user_id:BROADCASTER,moderator_user_id:BROADCASTER}}),
    changed({transport:{method:"websocket",session_id:"private-session"}}),
    changed({transport:{method:"webhook",callback:"https://other.invalid/api/integrations/twitch/eventsub/webhook"}}),
    changed({transport:{method:"webhook"}}), {...body,challenge:"inject"}
  ])await assert.rejects(verifyTwitchEventSubMessage(await signedRequest("notification",candidate),SECRET,NOW),{message:"TWITCH_EVENTSUB_INVALID_MESSAGE"});
  await assert.rejects(verifyTwitchEventSubMessage(await signedRequest("notification",body,{callback:"https://other.invalid/api/integrations/twitch/eventsub/webhook"}),SECRET,NOW),{message:"TWITCH_EVENTSUB_INVALID_MESSAGE"});
  const challenge={subscription:{...body.subscription,status:"webhook_callback_verification_pending"},challenge:"signed-test-challenge"};
  await assert.rejects(verifyTwitchEventSubMessage(await signedRequest("notification",challenge),SECRET,NOW),{message:"TWITCH_EVENTSUB_INVALID_MESSAGE"});
  await assert.rejects(verifyTwitchEventSubMessage(await signedRequest("revocation",body),SECRET,NOW),{message:"TWITCH_EVENTSUB_INVALID_MESSAGE"});
  const opaque="opaque.delivery_abc+/=";
  assert.equal((await verifyTwitchEventSubMessage(await signedRequest("notification",body,{id:opaque}),SECRET,NOW)).messageId,opaque);
  await assert.rejects(verifyTwitchEventSubMessage(await signedRequest("notification",body,{id:"one, two"}),SECRET,NOW),{message:"TWITCH_EVENTSUB_INVALID_MESSAGE"});
  // 31 November silently normalizes to 1 December in Date.parse. A signed
  // impossible timestamp must not be accepted as evidence within the window.
  await assert.rejects(verifyTwitchEventSubMessage(await signedRequest("notification",body,{timestamp:"2026-11-31T00:00:00Z"}),SECRET,Date.parse("2026-12-01T00:00:00Z")),{message:"TWITCH_EVENTSUB_INVALID_MESSAGE"});
});

test("EventSub current and obsolete signed revocations are acknowledged without touching a disconnected database",async()=>{
  const env={TWITCH_EVENTSUB_SECRET:SECRET,TWITCH_EVENTSUB_DELIVERY_READY:"enabled",SITE_HOST_BINDINGS:HOST_BINDINGS,DB:{prepare(){assert.fail("revocation is advisory only");}}};
  const revoked={subscription:{...delivery().subscription,status:"authorization_revoked"}};
  assert.equal((await twitchEventSubWebhookRoute(await signedRequest("revocation",revoked),env,"site-default",NOW)).status,204);
  const obsolete={subscription:{...delivery("channel.update").subscription,version:"1",status:"version_removed"}};
  const response=await twitchEventSubWebhookRoute(await signedRequest("revocation",obsolete,{subscriptionType:"channel.update",subscriptionVersion:"1"}),env,"site-default",NOW);
  assert.equal(response.status,204);
  assert.equal(response.headers.get("cache-control"),"no-store");
});

test("EventSub projection preserves bounded content classification label IDs and rejects invalid/future stream evidence",async()=>{
  const body=delivery("channel.update",{title:"New title",language:"hu",category_id:"42",category_name:"Game",content_classification_labels:["MatureGame","StrongLanguage"],viewer_email:"never-store"});
  const options={subscriptionType:"channel.update",subscriptionVersion:"2"};
  const verified=await verifyTwitchEventSubMessage(await signedRequest("notification",body,options),SECRET,NOW);
  const projected=projectTwitchEventSubNotification(verified,BROADCASTER);
  assert.deepEqual(projected.event.content_classification_labels,["MatureGame","StrongLanguage"]);
  assert.equal(projected.event.category_id,"42");
  assert.doesNotMatch(JSON.stringify(projected),/viewer_email|never-store/);
  for(const labels of [["same","same"],["<html>"],Array.from({length:17},(_,index)=>`label${index}`),[123],"not-array"]){
    const invalid=delivery("channel.update",{content_classification_labels:labels});
    const message=await verifyTwitchEventSubMessage(await signedRequest("notification",invalid,options),SECRET,NOW);
    assert.throws(()=>projectTwitchEventSubNotification(message,BROADCASTER),{message:"TWITCH_EVENTSUB_INVALID_MESSAGE"});
  }
  for(const changed of [{started_at:"2026-12-05T20:01:00Z"},{started_at:"2026-11-31T00:00:00Z"},{type:"not-stream-type"}]){
    const message=await verifyTwitchEventSubMessage(await signedRequest("notification",delivery("stream.online",changed)),SECRET,NOW);
    assert.throws(()=>projectTwitchEventSubNotification(message,BROADCASTER),{message:"TWITCH_EVENTSUB_INVALID_MESSAGE"});
  }
});

test("EventSub notification insert atomically rejects changed local connection and cross-type receipt collisions",async t=>{
  const db=new DatabaseSync(":memory:");t.after(()=>db.close());
  db.exec(`${HOST_SCHEMA}${GRANT_SCHEMA}
    INSERT INTO site_twitch_connections(id,site_id,status,broadcaster_id) VALUES ('connection-original','site-default','connected','${BROADCASTER}');
    CREATE TABLE twitch_eventsub_events(site_id TEXT,message_id TEXT,event_type TEXT,broadcaster_id TEXT,occurred_at TEXT,received_at TEXT,expires_at INTEGER,event_json TEXT,PRIMARY KEY(site_id,message_id));`);
  let race=true;
  const env={TWITCH_EVENTSUB_SECRET:SECRET,TWITCH_EVENTSUB_DELIVERY_READY:"enabled",SITE_HOST_BINDINGS:HOST_BINDINGS,DB:{prepare(sql){const statement=db.prepare(sql);let params=[];return{
    bind(...values){params=values;return this;},async first(){return statement.get(...params)??null;},async run(){
      if(race&&sql.includes("INSERT INTO twitch_eventsub_events")) {race=false;db.prepare("UPDATE site_twitch_connections SET id='connection-replaced'").run();}
      return {meta:{changes:statement.run(...params).changes}};
    }
  }}}};
  const request=async(type="stream.online")=>signedRequest("notification",delivery(type),{id:"same-opaque/message",subscriptionType:type});
  const changed=await twitchEventSubWebhookRoute(await request(),env,"site-default",NOW);
  assert.equal(changed.status,403);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM twitch_eventsub_events").get().n,0,"no receipt is inserted into a replaced connection");
  assert.equal((await twitchEventSubWebhookRoute(await request(),env,"site-default",NOW)).status,204);
  assert.equal((await twitchEventSubWebhookRoute(await request(),env,"site-default",NOW)).status,204,"exact retry stays idempotent");
  assert.equal((await twitchEventSubWebhookRoute(await request("stream.offline"),env,"site-default",NOW)).status,403,"cross-type ID collision must not be acknowledged as a retry");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM twitch_eventsub_events").get().n,1);
  assert.equal(db.prepare("SELECT event_type FROM twitch_eventsub_events").get().event_type,"stream.online");
});

test("native EventSub ingress binds HMAC to two distinct verified tenant hosts and exact projected receipt",async t=>{
  const db=new DatabaseSync(":memory:");t.after(()=>db.close());
  const otherBroadcaster="999992",otherCallback="https://other.test/api/integrations/twitch/eventsub/webhook";
  db.exec(`${HOST_SCHEMA}
    ${GRANT_SCHEMA}
    INSERT INTO site_twitch_connections(id,site_id,status,broadcaster_id) VALUES ('connection-a','site-default','connected','${BROADCASTER}'),
      ('connection-b','site-other','connected','${otherBroadcaster}');
    CREATE TABLE twitch_eventsub_events(site_id TEXT,message_id TEXT,event_type TEXT,broadcaster_id TEXT,occurred_at TEXT,received_at TEXT,expires_at INTEGER,event_json TEXT,PRIMARY KEY(site_id,message_id));`);
  let beforeInsert=null,beforeChallenge=null;
  const env={TWITCH_EVENTSUB_SECRET:SECRET,TWITCH_EVENTSUB_DELIVERY_READY:"enabled",SITE_HOST_BINDINGS:HOST_BINDINGS,
    DB:{prepare(sql){const statement=db.prepare(sql);let params=[];return{
      bind(...values){params=values;return this;},
      async first(){if(beforeChallenge&&sql.includes("SELECT 1 AS accepted FROM site_twitch_connections")){const fn=beforeChallenge;beforeChallenge=null;fn();}return statement.get(...params)??null;},
      async run(){if(beforeInsert&&sql.includes("INSERT INTO twitch_eventsub_events")){const fn=beforeInsert;beforeInsert=null;fn();}
        return {meta:{changes:statement.run(...params).changes}};}
    };}}};
  const firstBody=delivery();
  const secondBody={subscription:{...firstBody.subscription,id:"sub-other",condition:{broadcaster_user_id:otherBroadcaster},
      transport:{method:"webhook",callback:otherCallback}},
    event:{...firstBody.event,broadcaster_user_id:otherBroadcaster,broadcaster_user_login:"othercreator",broadcaster_user_name:"Other"}};
  const first=(id="shared-message-id",body=firstBody)=>signedRequest("notification",body,{id});
  const second=(id="shared-message-id",body=secondBody)=>signedRequest("notification",body,{id,callback:otherCallback});
  const count=()=>db.prepare("SELECT COUNT(*) AS n FROM twitch_eventsub_events").get().n;
  // The host comes from the signed callback and configured binding, not any
  // caller-provided site argument (even if both tenants used the same channel).
  assert.equal((await twitchEventSubWebhookRoute(await first(),env,"site-other",NOW)).status,403);
  assert.equal((await twitchEventSubWebhookRoute(await second(),env,"site-default",NOW)).status,403);
  assert.equal((await twitchEventSubWebhookRoute(await signedRequest("notification",firstBody,{callback:otherCallback}),env,"site-other",NOW)).status,400);
  const peerClaimsHost={...secondBody,subscription:{...secondBody.subscription,transport:{method:"webhook",callback:CALLBACK}}};
  assert.equal((await twitchEventSubWebhookRoute(await first("foreign-channel",peerClaimsHost),env,"site-default",NOW)).status,403);
  assert.equal(count(),0);

  assert.equal((await twitchEventSubWebhookRoute(await first(),env,"site-default",NOW)).status,204);
  assert.equal((await twitchEventSubWebhookRoute(await second(),env,"site-other",NOW)).status,204);
  assert.equal(count(),2,"same provider message ID in separate site receipts is isolated");
  assert.equal((await twitchEventSubWebhookRoute(await first(),env,"site-default",NOW)).status,204);
  const changedProjection={...firstBody,event:{...firstBody.event,id:"distinct-stream"}};
  assert.equal((await twitchEventSubWebhookRoute(await first("shared-message-id",changedProjection),env,"site-default",NOW)).status,403);
  const changedTime={...firstBody,event:{...firstBody.event,started_at:"2026-12-05T19:58:00Z"}};
  assert.equal((await twitchEventSubWebhookRoute(await first("shared-message-id",changedTime),env,"site-default",NOW)).status,403);
  assert.equal(count(),2);
  assert.equal(JSON.parse(db.prepare("SELECT event_json FROM twitch_eventsub_events WHERE site_id='site-default'").get().event_json).streamId,"stream-id");
  assert.equal(JSON.parse(db.prepare("SELECT event_json FROM twitch_eventsub_events WHERE site_id='site-other'").get().event_json).broadcasterId,otherBroadcaster);

  beforeInsert=()=>db.prepare("UPDATE site_domains SET verified_at=NULL WHERE hostname='other.test'").run();
  assert.equal((await twitchEventSubWebhookRoute(await second("host-revoked-in-flight"),env,"site-other",NOW)).status,403);
  assert.equal(count(),2,"host proof revoked before INSERT denies storage");
  const challenge={subscription:{...secondBody.subscription,status:"webhook_callback_verification_pending"},challenge:"peer-proof"};
  const requestChallenge=()=>signedRequest("webhook_callback_verification",challenge,{callback:otherCallback});
  assert.equal((await twitchEventSubWebhookRoute(await requestChallenge(),env,"site-other",NOW)).status,404);
  db.prepare("UPDATE site_domains SET verified_at='2026-12-01T00:00:00Z' WHERE hostname='other.test'").run();
  assert.equal((await twitchEventSubWebhookRoute(await requestChallenge(),env,"site-other",NOW)).status,200);
  beforeChallenge=()=>db.prepare("UPDATE site_twitch_connections SET refresh_token_ciphertext='changed-during-challenge' WHERE site_id='site-other'").run();
  assert.equal((await twitchEventSubWebhookRoute(await requestChallenge(),env,"site-other",NOW)).status,403,"challenge cannot attest a replaced grant");
  db.prepare("UPDATE site_twitch_connections SET refresh_token_ciphertext='refresh' WHERE site_id='site-other'").run();

  beforeInsert=()=>db.prepare("UPDATE sites SET status='archived' WHERE id='site-other'").run();
  assert.equal((await twitchEventSubWebhookRoute(await second("archived-in-flight"),env,"site-other",NOW)).status,403);
  assert.equal(count(),2);
  assert.equal((await twitchEventSubWebhookRoute(await requestChallenge(),env,"site-other",NOW)).status,404);
  assert.equal((await twitchEventSubWebhookRoute(await first("first-still-active"),env,"site-default",NOW)).status,204);
  assert.equal(count(),3,"peer archive cannot inhibit active first tenant");

  db.prepare("UPDATE sites SET status='active' WHERE id='site-other'").run();
  const before=count();
  for(const sql of [
    "UPDATE site_twitch_connections SET access_token_ciphertext='peer-rotated' WHERE site_id='site-other'",
    "UPDATE site_twitch_connections SET scopes_json='[\"channel:bot\"]' WHERE site_id='site-other'",
    "UPDATE site_twitch_connections SET refresh_lock_token='pending-refresh' WHERE site_id='site-other'",
    "UPDATE site_twitch_connections SET status='revocation_pending' WHERE site_id='site-other'"
  ]){
    beforeInsert=()=>db.exec(sql);
    assert.equal((await twitchEventSubWebhookRoute(await second("grant-race-"+sql.length+before),env,"site-other",NOW)).status,403);
    assert.equal(count(),before,"same-ID grant change cannot admit a signed receipt");
    db.exec("UPDATE site_twitch_connections SET access_token_ciphertext='cipher',scopes_json='[]',refresh_lock_token=NULL,status='connected' WHERE site_id='site-other'");
  }
  db.exec("UPDATE site_twitch_connections SET access_token_expires_at='2026-12-05T19:59:59Z' WHERE site_id='site-other'");
  assert.equal((await twitchEventSubWebhookRoute(await second("expired-grant"),env,"site-other",NOW)).status,404);
  assert.equal((await twitchEventSubWebhookRoute(await requestChallenge(),env,"site-other",NOW)).status,404);
  db.exec("UPDATE site_twitch_connections SET access_token_expires_at='2999-01-01T00:00:00Z' WHERE site_id='site-other'");
  const malformed=await signedRequest("notification",secondBody,{id:"stale-peer",callback:otherCallback,timestamp:new Date(NOW-600001).toISOString()});
  assert.equal((await twitchEventSubWebhookRoute(malformed,env,"site-other",NOW)).status,403);
  const peerRevocation={subscription:{...secondBody.subscription,status:"authorization_revoked"}};
  assert.equal((await twitchEventSubWebhookRoute(await signedRequest("revocation",peerRevocation,{callback:otherCallback}),env,"site-default",NOW)).status,403);
  assert.equal((await twitchEventSubWebhookRoute(await signedRequest("revocation",peerRevocation,{callback:otherCallback}),env,"site-other",NOW)).status,204);
  assert.equal(count(),before,"advisory revocation never writes or mutates a peer grant");
  assert.equal((await twitchEventSubWebhookRoute(await second("current-grant-after-race"),env,"site-other",NOW)).status,204);
  assert.equal((await twitchEventSubWebhookRoute(await first("unaffected-site"),env,"site-default",NOW)).status,204);

  const bootstrap="https://sanci9517-streamer-brand.sandor-bogadi95.workers.dev/api/integrations/twitch/eventsub/webhook";
  const bootstrapBody={...firstBody,subscription:{...firstBody.subscription,transport:{method:"webhook",callback:bootstrap}}};
  const legacy=()=>signedRequest("notification",bootstrapBody,{callback:bootstrap,id:"bootstrap"});
  assert.equal((await twitchEventSubWebhookRoute(await legacy(),{...env,SITE_HOST_BINDINGS:undefined},"site-default",NOW)).status,204);
  assert.equal((await twitchEventSubWebhookRoute(await legacy(),{...env,SITE_HOST_BINDINGS:JSON.stringify({[new URL(bootstrap).hostname]:"site-other"})},"site-other",NOW)).status,403);
  assert.equal((await twitchEventSubWebhookRoute(await legacy(),{...env,SITE_HOST_BINDINGS:JSON.stringify({[new URL(bootstrap).hostname]:"site-default"})},"site-default",NOW)).status,404,"explicit alias binding requires verified domain like any ordinary host");
});

test("staged correlation binds distinct tenant keys and colliding deliveries, and rejects a registry/grant race at atomic receipt admission",async t=>{
  const {readFileSync}=await import("node:fs");
  const {deriveNativeEventSubSecret,reserveNativeEventSubAttempt,observeNativeEventSubProof}=await import("../src/core/twitch-native-eventsub-correlation.ts");
  const db=new DatabaseSync(":memory:");t.after(()=>db.close());
  db.exec(HOST_SCHEMA+GRANT_SCHEMA+`
    INSERT INTO site_twitch_connections(id,site_id,status,broadcaster_id) VALUES ('connection-1','site-default','connected','${BROADCASTER}'),('connection-2','site-other','connected','${BROADCASTER}');
    CREATE TABLE twitch_eventsub_events(site_id TEXT,message_id TEXT,event_type TEXT,broadcaster_id TEXT,occurred_at TEXT,received_at TEXT,expires_at INTEGER,event_json TEXT,PRIMARY KEY(site_id,message_id));`);
  db.exec(readFileSync(new URL("../scripts/pending/0074_twitch_native_eventsub_correlation.sql",import.meta.url),"utf8"));
  let race=null;
  const env={TWITCH_EVENTSUB_SECRET:SECRET,TWITCH_EVENTSUB_DELIVERY_READY:"enabled",TWITCH_EVENTSUB_CORRELATION_READY:"enabled",TWITCH_CLIENT_ID:"native-eventsub-tenant-fixture",SITE_HOST_BINDINGS:HOST_BINDINGS,DB:{prepare(sql){
    const statement=db.prepare(sql);let params=[];
    return {bind(...values){params=values;return this;},async first(){return statement.get(...params)??null;},async run(){
      if(race&&sql.includes("INSERT INTO twitch_eventsub_events")){const f=race;race=null;f();}
      const r=statement.run(...params);return {meta:{changes:r.changes}};
    }};
  }}};
  const hostA=CALLBACK,hostB=CALLBACK.replace("creator.test","other.test");
  const attempt=(siteId,connectionId,callbackUrl)=>({siteId,eventType:"stream.online",attemptId:crypto.randomUUID(),connectionId,broadcasterId:BROADCASTER,callbackUrl,clientId:env.TWITCH_CLIENT_ID,submittedAtMs:NOW-1000,state:"submitted",createSubscriptionId:null,challengeSubscriptionId:null,challengeDeliveryId:null});
  const a=attempt("site-default","connection-1",hostA),b=attempt("site-other","connection-2",hostB),proofFence={sql:"1=1",values:[]};
  for(const entry of [a,b]){
    assert.equal(await reserveNativeEventSubAttempt(env,entry,proofFence),true);
    assert.equal(await observeNativeEventSubProof(env,entry,"create","same-sub-id",null,proofFence),true);
    assert.equal(await observeNativeEventSubProof(env,entry,"challenge","same-sub-id","same-challenge-id",proofFence),true);
  }
  const keyA=await deriveNativeEventSubSecret(SECRET,a),keyB=await deriveNativeEventSubSecret(SECRET,b);assert.notEqual(keyA,keyB);
  const emit=async(siteId,callback,key,id,kind="notification")=>{
    const body=delivery(),subscription={...body.subscription,id:"same-sub-id",transport:{method:"webhook",callback},...(kind==="revocation"?{status:"authorization_revoked"}:{})};
    const payload=kind==="revocation"?{subscription}:{subscription,event:body.event};
    const raw=JSON.stringify(payload),stamp=new Date(NOW).toISOString(),enc=new TextEncoder(),h=await crypto.subtle.importKey("raw",enc.encode(key),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
    const bits=new Uint8Array(await crypto.subtle.sign("HMAC",h,enc.encode(id+stamp+raw)));
    const signed=await signedRequest(kind,payload,{callback,id,signature:"sha256="+Array.from(bits,x=>x.toString(16).padStart(2,"0")).join("")});
    return twitchEventSubWebhookRoute(signed,env,siteId,NOW);
  };
  assert.equal((await emit("site-default",hostA,keyA,"same-delivery")).status,204);
  assert.equal((await emit("site-other",hostB,keyB,"same-delivery")).status,204);
  assert.equal((await emit("site-other",hostB,keyA,"foreign-key")).status,403);
  assert.equal((await emit("site-default",hostB,keyB,"foreign-host")).status,403);
  race=()=>db.prepare("UPDATE site_twitch_connections SET id='changed-epoch' WHERE site_id='site-default'").run();
  assert.equal((await emit("site-default",hostA,keyA,"epoch-race")).status,403);
  race=()=>db.prepare("UPDATE twitch_native_eventsub_attempts SET state='revoked' WHERE site_id='site-other'").run();
  assert.equal((await emit("site-other",hostB,keyB,"registry-race")).status,403);
  assert.deepEqual(db.prepare("SELECT site_id,message_id,correlation_connection_id FROM twitch_eventsub_events ORDER BY site_id").all().map(r=>[r.site_id,r.message_id,r.correlation_connection_id]),[
    ["site-default","same-delivery","connection-1"],["site-other","same-delivery","connection-2"]]);
  assert.equal(db.prepare("SELECT count(*) AS n FROM pragma_foreign_key_check").get().n,0);
});
