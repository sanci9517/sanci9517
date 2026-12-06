import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";

const migrationPath = "scripts/pending/0036_site_twitch_connections.sql";
const migration = readFileSync(new URL("../" + migrationPath, import.meta.url), "utf8");
const sha256 = createHash("sha256").update(migration).digest("hex");
const reviewOnly = JSON.parse(readFileSync(new URL("../scripts/d1/review-only-candidates.json", import.meta.url), "utf8"));
const manual = JSON.parse(readFileSync(new URL("../scripts/d1/manual-migrations.json", import.meta.url), "utf8"));

function fixture() {
  const db = new DatabaseSync(":memory:");
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE sites(id TEXT PRIMARY KEY);
    CREATE TABLE users(id TEXT PRIMARY KEY);
    CREATE TABLE twitch_connections(
      id TEXT PRIMARY KEY,user_id TEXT,site_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,
      access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,
      scopes_json TEXT,access_token_expires_at TEXT,status TEXT,created_at TEXT,updated_at TEXT,last_validated_at TEXT,
      refresh_lock_token TEXT,refresh_lock_until TEXT
    );
    INSERT INTO sites VALUES('site-a'),('site-b');
    INSERT INTO users VALUES('admin-a'),('admin-b');`);
  return db;
}

test("0036 and 0042 stay exact-hash-pinned applied manual migrations", () => {
  const expected = { name: "0036_site_twitch_connections.sql", path: migrationPath, sha256 };
  const eventsub = { name: "0042_twitch_eventsub_delivery_log.sql", path: "scripts/pending/0042_twitch_eventsub_delivery_log.sql", sha256: "d4695e09a366aa7b955fb608a16c984eddf7d0059743696fd87b9c502aee6578" };
  assert.equal(sha256, "27da07eaa7850575b466d928ca1ab90328e2cb33d441128f71a1f366981be011");
  assert.equal(reviewOnly.some(e=>e.name===expected.name||e.name===eventsub.name),false,"applied 0036 and 0042 are excluded from the review-only ledger");
  assert.deepEqual(manual.find(e=>e.name===expected.name), expected);
  assert.deepEqual(manual.find(e=>e.name===eventsub.name), eventsub);
  assert.equal(readdirSync(new URL("../migrations/", import.meta.url)).includes(expected.name), false);
  assert.equal(readdirSync(new URL("../migrations/", import.meta.url)).includes(eventsub.name), false, "manually applied EventSub storage must remain outside automatic Wrangler migrations");
  assert.equal(manual.some(item => item.name === eventsub.name), true, "EventSub schema is recorded after its verified production apply");
  assert.doesNotMatch(migration, /\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX)|DELETE\s+FROM|UPDATE\s+[a-z_]+\s+SET)\b/i);
});

test("0036 migrates exactly one connected legacy Twitch row per site and preserves encrypted bytes", t => {
  const db = fixture();
  t.after(() => db.close());
  const insert = db.prepare(`INSERT INTO twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  insert.run("old-revoked", "admin-a", "site-a", "old-id", "old-login", "old-access-cipher", "old-access-iv", "old-refresh-cipher", "old-refresh-iv", '["channel:manage:schedule"]', "2026-01-01", "revoked", "2025-01-01", "2026-01-01", null, null, null);
  insert.run("active-a", "admin-b", "site-a", "new-id", "new-login", "a-access-cipher", "a-access-iv", "a-refresh-cipher", "a-refresh-iv", '["channel:manage:schedule"]', "2027-01-01", "connected", "2025-02-01", "2026-02-01", "2026-02-01", "stale-lock", "2026-02-02");
  insert.run("active-b", "admin-a", "site-b", "broadcaster-b", "creator-b", "b-access-cipher", "b-access-iv", "b-refresh-cipher", "b-refresh-iv", '[]', "2027-01-01", "connected", "2025-03-01", "2026-03-01", null, null, null);
  insert.run("unscoped", "admin-a", null, "legacy-id", "legacy-login", "legacy-access", "legacy-access-iv", "legacy-refresh", "legacy-refresh-iv", '[]', "2027-01-01", "connected", "2025-01-01", "2026-01-01", null, null, null);
  const before = db.prepare("SELECT id,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv FROM twitch_connections ORDER BY id").all().map(row => ({...row}));

  db.exec(migration);

  const rows = db.prepare("SELECT * FROM site_twitch_connections ORDER BY site_id").all();
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map(row => ({ site: row.site_id, id: row.id, actor: row.connected_by_user_id, broadcaster: row.broadcaster_id })), [
    { site: "site-a", id: "active-a", actor: "admin-b", broadcaster: "new-id" },
    { site: "site-b", id: "active-b", actor: "admin-a", broadcaster: "broadcaster-b" }
  ]);
  assert.equal(rows[0].access_token_ciphertext, "a-access-cipher");
  assert.equal(rows[0].refresh_token_ciphertext, "a-refresh-cipher");
  assert.equal(rows[0].refresh_lock_token, null, "an in-flight legacy lock is not copied into the new site-owned connection");
  assert.deepEqual(db.prepare("SELECT id,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv FROM twitch_connections ORDER BY id").all().map(row => ({...row})), before,
    "migration leaves every legacy connection byte untouched");
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  db.prepare("DELETE FROM users WHERE id='admin-b'").run();
  const durable = db.prepare("SELECT site_id,connected_by_user_id,broadcaster_id,access_token_ciphertext FROM site_twitch_connections WHERE id='active-a'").get();
  assert.deepEqual({...durable}, { site_id: "site-a", connected_by_user_id: null, broadcaster_id: "new-id", access_token_ciphertext: "a-access-cipher" },
    "removing the initiating admin preserves the site connection and ciphertext");
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  assert.equal(db.prepare("PRAGMA quick_check").get().quick_check, "ok");
});

test("0036 is idempotent and enforces a single Twitch account per site without cross-site uniqueness", t => {
  const db = fixture();
  t.after(() => db.close());
  db.exec(migration);
  const stmt = db.prepare(`INSERT INTO site_twitch_connections(id,site_id,broadcaster_id,broadcaster_login,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,access_token_expires_at)
    VALUES(?,?,?,?,?,?,?,?,?)`);
  stmt.run("a", "site-a", "same-id", "a", "cipher", "iv", "refresh", "riv", "2027-01-01");
  stmt.run("b", "site-b", "same-id", "b", "cipher", "iv", "refresh", "riv", "2027-01-01");
  assert.throws(() => stmt.run("duplicate", "site-a", "other-id", "other", "cipher", "iv", "refresh", "riv", "2027-01-01"), /UNIQUE constraint failed/);
  db.exec(migration);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM site_twitch_connections").get().n, 2);
});
