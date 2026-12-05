import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { projectTwitchEventSubNotification, verifyTwitchEventSubMessage } from "../src/core/twitch-eventsub-webhook.ts";
import { twitchEventSubWebhookRoute } from "../src/routes/integrations/twitch-eventsub-webhook.ts";
import worker from "../src/index.ts";

const SECRET = "0123456789abcdef0123456789abcdef";
const BROADCASTER = "123456789";
const NOW = Date.parse("2026-12-05T20:00:00.000Z");

async function signedRequest(type, body, options = {}) {
  const id = options.id ?? "message-123";
  const timestamp = options.timestamp ?? new Date(NOW).toISOString();
  const raw = typeof body === "string" ? body : JSON.stringify(body);
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signed = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(id + timestamp + raw));
  const signature = "sha256=" + Array.from(new Uint8Array(signed), byte => byte.toString(16).padStart(2, "0")).join("");
  return new Request("https://creator.test/api/integrations/twitch/eventsub/webhook", {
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
  return { subscription: { id: "sub-1", status: "enabled", type, version, condition: { broadcaster_user_id: BROADCASTER }, transport: { method: "webhook" } },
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
  const body = { subscription: { type: "stream.online", version: "1", condition: { broadcaster_user_id: BROADCASTER } }, challenge };
  const request = await signedRequest("webhook_callback_verification", body);
  const response = await twitchEventSubWebhookRoute(request, { TWITCH_EVENTSUB_SECRET: SECRET, TWITCH_EVENTSUB_DELIVERY_READY: "enabled", DB: { prepare() { return { bind() { return this; }, async first() { return { broadcaster_id: BROADCASTER }; } }; } } }, "site-default", NOW);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "text/plain; charset=utf-8");
  assert.equal(response.headers.get("content-length"), String(new TextEncoder().encode(challenge).length));
  assert.equal(await response.text(), challenge);
  const wrongBody = { subscription: { type: "stream.online", version: "1", condition: { broadcaster_user_id: "999999" } }, challenge };
  const rejected = await twitchEventSubWebhookRoute(await signedRequest("webhook_callback_verification", wrongBody), { TWITCH_EVENTSUB_SECRET: SECRET, TWITCH_EVENTSUB_DELIVERY_READY: "enabled", DB: { prepare() { return { bind() { return this; }, async first() { return { broadcaster_id: BROADCASTER }; } }; } } }, "site-default", NOW);
  assert.equal(rejected.status, 403);
});

test("notification is narrowly projected, broadcaster-bound and stored idempotently", async t => {
  const db = new DatabaseSync(":memory:"); t.after(() => db.close());
  db.exec(`CREATE TABLE site_twitch_connections(site_id TEXT,status TEXT,broadcaster_id TEXT);
    INSERT INTO site_twitch_connections VALUES ('site-default','connected','${BROADCASTER}');
    CREATE TABLE twitch_eventsub_events(site_id TEXT,message_id TEXT,event_type TEXT,broadcaster_id TEXT,occurred_at TEXT,received_at TEXT,expires_at INTEGER,event_json TEXT,PRIMARY KEY(site_id,message_id));`);
  const env = { TWITCH_EVENTSUB_SECRET: SECRET, TWITCH_EVENTSUB_DELIVERY_READY: "enabled", DB: { prepare(sql) {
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
  const missingStore = await twitchEventSubWebhookRoute(await signedRequest("notification", delivery()), { TWITCH_EVENTSUB_SECRET: SECRET, TWITCH_EVENTSUB_DELIVERY_READY: "enabled", DB: { prepare() { throw new Error("no schema"); } } }, "site-default", NOW);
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
