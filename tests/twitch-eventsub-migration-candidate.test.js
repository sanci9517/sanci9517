import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";

const path = "../scripts/pending/0042_twitch_eventsub_delivery_log.sql";
const migration = readFileSync(new URL(path, import.meta.url), "utf8");
const candidates = JSON.parse(readFileSync(new URL("../scripts/d1/review-only-candidates.json", import.meta.url), "utf8"));
const manual = JSON.parse(readFileSync(new URL("../scripts/d1/manual-migrations.json", import.meta.url), "utf8"));

test("0042 EventSub schema remains exact-hash-pinned, additive and applied manually only", () => {
  const expected = { name: "0042_twitch_eventsub_delivery_log.sql", path: "scripts/pending/0042_twitch_eventsub_delivery_log.sql", sha256: createHash("sha256").update(migration).digest("hex") };
  assert.equal(candidates.some(e=>e.name===expected.name),false,"applied 0042 is excluded from the review-only ledger");
  assert.deepEqual(manual.find(e=>e.name===expected.name), expected, "the exact hash-pinned manual migration is recorded after the production D1 apply");
  assert.equal(readdirSync(new URL("../migrations/", import.meta.url)).includes(expected.name), false);
  assert.doesNotMatch(migration, /\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX)|DELETE\s+FROM|INSERT\s+INTO|UPDATE\s+[a-z_]+\s+SET|ALTER\s+TABLE)\b/i);
});

test("0042 enforces tenant-scoped EventSub receipt deduplication and bounded projections", () => {
  const db = new DatabaseSync(":memory:");
  try {
    db.exec("PRAGMA foreign_keys=ON; CREATE TABLE sites(id TEXT PRIMARY KEY); INSERT INTO sites VALUES('site-a'),('site-b');");
    db.exec(migration); db.exec(migration);
    const insert = db.prepare(`INSERT OR IGNORE INTO twitch_eventsub_events(site_id,message_id,event_type,broadcaster_id,occurred_at,received_at,expires_at,event_json) VALUES(?,?,?,?,?,?,?,?)`);
    const event = JSON.stringify({ broadcasterId: "123", broadcasterLogin: "sanci9517" });
    assert.equal(insert.run("site-a", "message-a", "stream.online", "123", "2026-12-05T00:00:00Z", "2026-12-05T00:00:01Z", Date.now() + 1000, event).changes, 1);
    assert.equal(insert.run("site-a", "message-a", "stream.online", "123", "2026-12-05T00:00:00Z", "2026-12-05T00:00:01Z", Date.now() + 1000, event).changes, 0);
    assert.equal(insert.run("site-b", "message-a", "stream.online", "123", "2026-12-05T00:00:00Z", "2026-12-05T00:00:01Z", Date.now() + 1000, event).changes, 1, "provider message IDs are deduped within a tenant without leaking cross-tenant receipt state");
    const strictInsert = db.prepare(`INSERT INTO twitch_eventsub_events(site_id,message_id,event_type,broadcaster_id,occurred_at,received_at,expires_at,event_json) VALUES(?,?,?,?,?,?,?,?)`);
    assert.throws(() => strictInsert.run("site-a", "bad-type", "channel.subscribe", "123", "now", "now", 1, event), /CHECK constraint/);
    assert.throws(() => strictInsert.run("site-a", "bad-json", "channel.update", "123", "now", "now", 1, "not-json"), /CHECK constraint/);
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
    assert.equal(db.prepare("PRAGMA quick_check").get().quick_check, "ok");
  } finally { db.close(); }
});
