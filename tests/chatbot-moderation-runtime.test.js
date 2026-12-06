import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { handleChatbotModeration, purgeChatbotModerationData } from "../src/core/chatbot-moderation-runtime.ts";
import { emptyDraft } from "../src/core/chatbot-workspace.ts";

const NOW = 1_800_000_000_000; // exactly on a 5-minute HMAC bucket boundary
const DAY = 86_400_000;
const SITE = "site-a";
const BOT = "202";
const CHANNEL = "101";
const VIEWER = "303";
const REQUIRED_SCOPES = ["user:bot", "user:read:chat", "user:write:chat"];
const sub = { subscription_id: "sub-a", broadcaster_id: CHANNEL, bot_id: BOT,
  callback: "https://creator.test/api/integrations/twitch/chatbot/webhook", status: "enabled", updated_at: NOW };

const phrase = (action = { kind: "warn" }) => ({ id: "phrase-1", kind: "phrase", terms: ["bad"], action });
const duplicate = { id: "duplicate-1", kind: "duplicate", minMessages: 2, windowSeconds: 30, action: { kind: "warn" } };
const flood = { id: "flood-1", kind: "flood", minMessages: 3, windowSeconds: 30, action: { kind: "delete" } };
const draft = (rules = [phrase()], mode = "dry-run", allowUserIds = []) =>
  JSON.stringify({ ...emptyDraft, moderation: { mode, allowUserIds, rules } });

function fixture(t) {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys=ON; CREATE TABLE sites(id TEXT PRIMARY KEY); INSERT INTO sites VALUES('site-a'),('site-b')");
  // Minimal stand-in for the already-deployed 0036 ownership table. The
  // production chatbot migrations themselves are applied twice verbatim.
  db.exec("CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT NOT NULL UNIQUE,broadcaster_id TEXT NOT NULL,status TEXT NOT NULL)");
  for (const file of ["0043_chatbot_foundation.sql", "0044_chatbot_automation.sql"]) {
    const sql = readFileSync(new URL("../scripts/pending/" + file, import.meta.url), "utf8");
    db.exec(sql); db.exec(sql);
  }
  t.after(() => db.close());
  const env = {
    TWITCH_TOKEN_ENCRYPTION_KEY: "test-key-not-persisted-as-a-message",
    DB: {
      prepare(sql) {
        const statement = db.prepare(sql);
        let args = [];
        return {
          bind(...bound) { args = bound; return this; },
          async first() { return statement.get(...args) ?? null; },
          async run() {
            if (/^\s*SELECT/i.test(sql)) return { meta: { changes: 0 }, results: statement.all(...args) };
            return { meta: { changes: Number(statement.run(...args).changes) } };
          },
          async all() { return { results: statement.all(...args) }; },
        };
      },
      async batch(statements) {
        const results = [];
        db.exec("BEGIN");
        try {
          for (const statement of statements) results.push(await statement.run());
          db.exec("COMMIT");
          return results;
        } catch (e) { db.exec("ROLLBACK"); throw e; }
      },
    },
  };
  function activate(siteId = SITE, active = draft(), other = sub) {
    db.prepare(`INSERT INTO chatbot_configs(site_id,draft_revision,draft_json,active_revision,active_json,paused,updated_at)
      VALUES (?,1,?,1,?,0,?)`).run(siteId, active, active, NOW);
    db.prepare("INSERT INTO chatbot_subscriptions VALUES (?,?,?,?,?,?,?)")
      .run(siteId, other.subscription_id, other.broadcaster_id, other.bot_id, other.callback, other.status, NOW);
    db.prepare(`INSERT INTO bot_connections
      (id,site_id,connected_by_user_id,channel_id,bot_user_id,bot_login,access_token_ciphertext,access_token_iv,
        refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status,last_validated_at,updated_at)
      VALUES (?,?, 'admin',?,?,'botlogin','cipher','iv','cipher','iv',?,?,'connected',?,?)`)
      .run("bot-" + siteId, siteId, other.broadcaster_id, other.bot_id, JSON.stringify(REQUIRED_SCOPES),
        new Date(NOW + 3600000).toISOString(), new Date(NOW - 1000).toISOString(), new Date(NOW).toISOString());
    db.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,'connected')")
      .run("channel-" + siteId, siteId, other.broadcaster_id);
  }
  function changePolicy(active) {
    db.prepare("UPDATE chatbot_configs SET active_revision=active_revision+1,active_json=? WHERE site_id=?").run(active, SITE);
  }
  function rows() { return db.prepare("SELECT * FROM chatbot_moderation_events ORDER BY rowid").all(); }
  // An intentional test tripwire; the observation runner may not use any
  // provider requests, even if enforce mode/extra scopes are present.
  const originalFetch = globalThis.fetch;
  let providerCalls = 0;
  globalThis.fetch = async () => { providerCalls++; throw Error("Provider call is forbidden in observation"); };
  t.after(() => { globalThis.fetch = originalFetch; assert.equal(providerCalls, 0); });
  return { env, db, activate, changePolicy, rows };
}
function event(id, text = "bad", now = NOW, extra = {}) {
  return {
    verified: true, siteId: SITE, platform: "twitch", channelId: CHANNEL,
    messageId: "msg-" + id, userId: VIEWER, text, badges: [],
    sourceChannelId: null, displayName: "PRIVATE_DISPLAY_NAME", occurredAtMs: now, ...extra
  };
}
function receive(env, id, text = "bad", now = NOW, extra = {}, subscription = sub) {
  return handleChatbotModeration(env, event(id, text, now, extra), "delivery-" + id, subscription, now);
}

test("active moderation uses persisted verified ownership and emits count-only dry-run results", async t => {
  const { env, db, activate, rows } = fixture(t);
  activate();
  const result = await receive(env, "a", "bad PRIVATE_CHAT_CONTENT");
  assert.deepEqual(result, { status: "dry_run", revision: 1, matchCount: 1, ruleId: "phrase-1", proposedAction: "warn", executed: false });
  assert.equal((await receive(env, "b", "good")).status, "allow");
  assert.equal(rows().length, 2);
  assert.equal(rows()[0].status, "dry_run");
  assert.equal(rows()[0].user_key, null);
  assert.equal(rows()[0].body_digest, null);
  assert.doesNotMatch(JSON.stringify(rows()), /PRIVATE_CHAT_CONTENT|PRIVATE_DISPLAY_NAME|test-key-not-persisted/);
  assert.ok(!Object.values(rows()[0]).includes(VIEWER));
  db.exec("UPDATE chatbot_configs SET paused=1");
  assert.equal((await receive(env, "c")).status, "inactive");
  assert.equal(rows().length, 2);
});

test("protected actors, allowlist, shared-chat and invalid bindings never get stored", async t => {
  const { env, db, activate, rows } = fixture(t);
  activate(SITE, draft([phrase()], "dry-run", ["404"]));
  for (const extra of [
    { userId: CHANNEL }, { userId: BOT }, { badges: ["broadcaster"] }, { badges: ["moderator"] },
    { userId: "404" }, { sourceChannelId: "999" },
  ]) assert.equal((await receive(env, "e", "bad", NOW, extra)).status, "excluded");
  for (const extra of [
    { verified: false }, { channelId: "999" }, { occurredAtMs: NOW - 600001 }, { occurredAtMs: NOW + 30001 },
    { badges: ["unknown invalid badge"] },
  ]) assert.equal((await receive(env, "v", "bad", NOW, extra)).status, "invalid_event");
  assert.equal((await receive(env, "foreign", "bad", NOW, { siteId: "site-b" })).status, "inactive");
  assert.equal((await receive(env, "wrong-sub", "bad", NOW, {}, { ...sub, subscription_id: "wrong-sub" })).status, "inactive");
  assert.equal((await receive(env, "wrong-callback", "bad", NOW, {}, { ...sub, callback: "https://other.invalid" })).status, "inactive");
  db.exec("UPDATE site_twitch_connections SET status='revoked'");
  assert.equal((await receive(env, "revoked")).status, "inactive");
  db.exec("UPDATE site_twitch_connections SET status='connected'; UPDATE bot_connections SET status='reauthorization_required'");
  assert.equal((await receive(env, "reauth")).status, "inactive");
  assert.equal(rows().length, 0);
});

test("independent dual dedup across message and delivery IDs, bounded day/minute budget", async t => {
  const { env, db, activate, rows } = fixture(t);
  activate();
  assert.equal((await receive(env, "a")).status, "dry_run");
  assert.equal((await handleChatbotModeration(env, event("a"), "delivery-b", sub, NOW)).status, "deduplicated_or_limited");
  assert.equal((await handleChatbotModeration(env, event("b"), "delivery-a", sub, NOW)).status, "deduplicated_or_limited");
  assert.equal(rows().length, 1);
  const insert = db.prepare(`INSERT INTO chatbot_moderation_events
    (site_id,message_id,delivery_id,revision,received_at,status,nonce) VALUES(?, ?, ?, 1, ?, 'allow', ?)`);
  for (let i = 0; i < 249; i++) insert.run(SITE, "budget-msg-" + i, "budget-del-" + i, NOW, "nonce-" + i);
  assert.equal((await receive(env, "minute")).status, "deduplicated_or_limited");
  assert.equal((await receive(env, "later", "bad", NOW + 60001)).status, "dry_run");
  for (let i = 249; i < 1998; i++) insert.run(SITE, "budget-msg-" + i, "budget-del-" + i, NOW, "nonce-" + i);
  assert.equal(rows().length, 2000);
  assert.equal((await receive(env, "day", "bad", NOW + 120002)).status, "deduplicated_or_limited");
});

test("enforce requests observe only exact bot scope; no silent broadcaster privilege or automated ban", async t => {
  const { env, db, activate, changePolicy, rows } = fixture(t);
  activate(SITE, draft([phrase()], "enforce"));
  for (const kind of ["warn", "delete", "timeout"]) {
    changePolicy(draft([phrase(kind === "timeout" ? { kind, durationSeconds: 30 } : { kind })], "enforce"));
    const decision = await receive(env, "missing-" + kind);
    assert.equal(decision.status, "scope_missing");
    assert.equal(decision.proposedAction, kind);
    assert.equal(decision.executed, false);
  }
  changePolicy(draft([phrase({ kind: "ban" })], "enforce"));
  assert.equal((await receive(env, "ban")).status, "manual_review");

  changePolicy(draft([phrase()], "enforce"));
  db.prepare("UPDATE bot_connections SET scopes_json=? WHERE site_id=?")
    .run(JSON.stringify([...REQUIRED_SCOPES, "moderator:manage:chat_messages"]), SITE);
  assert.equal((await receive(env, "wrong-scopes")).status, "scope_missing");
  db.prepare("UPDATE bot_connections SET scopes_json=? WHERE site_id=?")
    .run(JSON.stringify([...REQUIRED_SCOPES, "moderator:manage:warnings"]), SITE);
  assert.equal((await receive(env, "has-scope")).status, "adapter_unavailable");
  db.exec("UPDATE bot_connections SET last_validated_at='2000-01-01T00:00:00Z'");
  assert.equal((await receive(env, "old-scope")).status, "grant_unverified");
  assert.ok(rows().every(r => ["scope_missing", "manual_review", "adapter_unavailable", "grant_unverified"].includes(r.status)));
});

test("durable HMAC history across 5-minute bucket boundary, Unicode duplicates, no raw content or user ID", async t => {
  const { env, db, activate, rows } = fixture(t);
  activate(SITE, draft([duplicate, flood]));
  assert.equal((await receive(env, "1", "ＰＲＩＶＡＴＥ_SECRET", NOW - 1000)).status, "allow");
  assert.equal((await receive(env, "2", "private_\u200bsecret", NOW)).status, "dry_run");
  const third = await receive(env, "3", "DIFFERENT_PRIVATE_MSG", NOW + 1);
  assert.equal(third.status, "dry_run");
  assert.equal(third.ruleId, flood.id);
  assert.equal(third.proposedAction, "delete");
  const stored = rows();
  assert.equal(stored.length, 3);
  assert.match(stored[0].user_key, /^[a-f0-9]{64}$/);
  assert.match(stored[0].body_digest, /^[a-f0-9]{64}$/);
  assert.notEqual(stored[0].user_key, stored[1].user_key, "5-minute bucket rotation");
  assert.equal(stored[1].user_key, stored[2].user_key);
  assert.notEqual(stored[1].body_digest, stored[2].body_digest);
  assert.doesNotMatch(JSON.stringify(stored), /PRIVATE_SECRET|private_secret|DIFFERENT_PRIVATE_MSG|PRIVATE_DISPLAY_NAME/);
  assert.ok(stored.every(r => !Object.values(r).includes(VIEWER)));
  assert.equal((await receive(env, "other-viewer", "private_secret", NOW + 2, { userId: "405" })).status, "allow");
  assert.notEqual(rows().at(-1).user_key, stored[1].user_key);

  // History expires after five minutes, even if the worker has not run its
  // daily maintenance. Old receipts remain for replay protection.
  assert.equal((await receive(env, "expired-history", "private_secret", NOW + 300002)).status, "allow");
  assert.equal(db.prepare("SELECT user_key FROM chatbot_moderation_events WHERE message_id='msg-1'").get().user_key, null);
});

test("same textual history never crosses sites, active revisions, users, or omitted secret", async t => {
  const { env, activate, changePolicy, rows } = fixture(t);
  activate(SITE, draft([duplicate]));
  const subB = { ...sub, subscription_id: "sub-b" };
  activate("site-b", draft([duplicate]), subB);
  assert.equal((await receive(env, "a", "same", NOW)).status, "allow");
  assert.equal((await receive(env, "a", "same", NOW, { siteId: "site-b" }, subB)).status, "allow");
  assert.notEqual(rows()[0].user_key, rows()[1].user_key);
  changePolicy(draft([duplicate]));
  assert.equal((await receive(env, "new-revision", "same", NOW + 1)).status, "allow");
  delete env.TWITCH_TOKEN_ENCRYPTION_KEY;
  assert.equal((await receive(env, "missing-key", "same", NOW + 2)).status, "unconfigured");
  assert.equal(rows().length, 3);
});

test("flood-only observation stores no body digest; dry-run hits never count as confirmed escalation", async t => {
  const { env, activate, rows } = fixture(t);
  activate(SITE, draft([{ ...flood, minMessages: 2, steps: [{ minPriorViolations: 1, action: { kind: "ban" } }] }]));
  assert.equal((await receive(env, "a")).status, "allow");
  assert.equal((await receive(env, "b")).proposedAction, "delete");
  assert.equal((await receive(env, "c")).proposedAction, "delete");
  assert.ok(rows().every(r => r.user_key && r.body_digest === null));
});

test("activation recheck cancels a reservation if paused or revision changed mid-flight", async t => {
  const { env, db, activate, rows } = fixture(t);
  activate(SITE, draft([duplicate, phrase()]));
  const batch = env.DB.batch.bind(env.DB);
  env.DB.batch = async statements => {
    const result = await batch(statements);
    db.exec("UPDATE chatbot_configs SET paused=1");
    return result;
  };
  const decision = await receive(env, "cancel");
  assert.equal(decision.status, "cancelled");
  assert.equal(decision.matchCount, 0);
  assert.equal(decision.proposedAction, null);
  assert.equal(rows()[0].user_key, null);
  assert.equal(rows()[0].body_digest, null);
  assert.equal(rows()[0].status, "cancelled");
});

test("atomic final-write guard cancels changes after the activation recheck", async t => {
  const { env, db, activate, rows } = fixture(t);
  activate(SITE, draft([duplicate, phrase()]));
  const prepare = env.DB.prepare.bind(env.DB);
  let interrupted = false;
  env.DB.prepare = sql => {
    if (!interrupted && /SET status=\?,rule_id=\?,match_count=\?/u.test(sql)) {
      interrupted = true;
      db.exec("UPDATE chatbot_configs SET active_revision=active_revision+1");
    }
    return prepare(sql);
  };
  assert.equal((await receive(env, "late-race")).status, "cancelled");
  assert.equal(interrupted, true);
  assert.equal(rows()[0].status, "cancelled");
  assert.equal(rows()[0].match_count, 0);
  assert.equal(rows()[0].user_key, null);
});

test("scheduled retention erases short-lived pseudonyms and expires 7-day receipts, bounded", async t => {
  const { env, db, activate, rows } = fixture(t);
  activate(SITE, draft([duplicate]));
  await receive(env, "a", "x", NOW - 400_000);
  await receive(env, "b", "x", NOW - 1000);
  // Add older safe outcomes to test deletion, not just digest scrub.
  db.prepare(`INSERT INTO chatbot_moderation_events
    (site_id,message_id,delivery_id,revision,received_at,status,nonce) VALUES(?, 'old-message', 'old-delivery', 1, ?, 'allow', 'old-nonce')`)
    .run(SITE, NOW - 8 * DAY);
  await purgeChatbotModerationData(env, NOW);
  assert.equal(rows().length, 2);
  assert.equal(rows()[0].user_key, null);
  assert.equal(rows()[0].body_digest, null);
  assert.match(rows()[1].user_key, /^[a-f0-9]{64}$/);
});

test("malformed active config and DB failure are bounded structured statuses, no mutation", async t => {
  const { env, db, activate, rows } = fixture(t);
  activate(SITE, "{}");
  assert.equal((await receive(env, "invalid")).status, "invalid_policy");
  db.prepare("UPDATE chatbot_configs SET active_json=?").run(draft([]));
  assert.equal((await receive(env, "empty")).status, "no_rules");
  assert.equal(rows().length, 0);
  db.exec("DROP TABLE chatbot_moderation_events");
  db.prepare("UPDATE chatbot_configs SET active_json=?").run(draft());
  const response = await receive(env, "broken");
  assert.deepEqual(response, { status: "unavailable", revision: null, matchCount: 0, ruleId: null, proposedAction: null, executed: false });
});
