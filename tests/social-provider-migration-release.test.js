import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";

const migration = readFileSync(new URL("../scripts/pending/0035_social_provider_integrations.sql", import.meta.url), "utf8");
const candidateManifest = JSON.parse(readFileSync(new URL("../scripts/d1/review-only-candidates.json", import.meta.url), "utf8"));
const manualManifest = JSON.parse(readFileSync(new URL("../scripts/d1/manual-migrations.json", import.meta.url), "utf8"));

function database() {
  const db = new DatabaseSync(":memory:");
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT NOT NULL);
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT NOT NULL);
    CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY,name TEXT NOT NULL UNIQUE);
    INSERT INTO sites VALUES('site-a','A'),('site-b','B');
    INSERT INTO users VALUES('owner-a','a@example.test'),('owner-b','b@example.test');
    INSERT INTO d1_migrations VALUES(40,'0034_editor_components_site_registry.sql');`);
  return db;
}

function insertConnection(db, overrides = {}) {
  const row = { id: "connection-a", siteId: "site-a", connectedByUserId: "owner-a", provider: "youtube", accountId: "channel-a",
    accountName: "SANCI", avatarUrl: null, accessCipher: "encrypted-access", accessIv: "access-iv",
    refreshCipher: "encrypted-refresh", refreshIv: "refresh-iv", scopes: '["youtube.readonly"]',
    expires: "2026-12-03T06:00:00.000Z", status: "connected", ...overrides };
  db.prepare(`INSERT INTO social_provider_connections
    (id,site_id,connected_by_user_id,provider,account_id,account_name,avatar_url,access_token_ciphertext,access_token_iv,
      refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(row.id,row.siteId,row.connectedByUserId,row.provider,row.accountId,row.accountName,row.avatarUrl,
      row.accessCipher,row.accessIv,row.refreshCipher,row.refreshIv,row.scopes,row.expires,row.status);
  return row;
}

test("0035 is recorded as an exact-hash applied manual migration and excluded from automatic/review-only ledgers", () => {
  const expected = { name: "0035_social_provider_integrations.sql", path: "scripts/pending/0035_social_provider_integrations.sql",
    sha256: createHash("sha256").update(migration).digest("hex") };
  assert.equal(candidateManifest.some(entry => entry.name === expected.name), false);
  assert.deepEqual(manualManifest.find(e=>e.name===expected.name), expected);
  assert.equal(readdirSync(new URL("../migrations/", import.meta.url)).includes(expected.name), false);
  assert.doesNotMatch(migration, /\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX)|DELETE\s+FROM|INSERT\s+INTO|UPDATE\s+[a-z_]+\s+SET|ALTER\s+TABLE)\b/i);
});

test("0035 only creates empty provider/state tables and preserves existing tenants and users", () => {
  const db = database();
  try {
    const beforeSites = db.prepare("SELECT * FROM sites ORDER BY id").all().map(row => ({ ...row }));
    const beforeUsers = db.prepare("SELECT * FROM users ORDER BY id").all().map(row => ({ ...row }));
    db.exec(migration);
    assert.deepEqual(db.prepare("SELECT * FROM sites ORDER BY id").all().map(row => ({ ...row })), beforeSites);
    assert.deepEqual(db.prepare("SELECT * FROM users ORDER BY id").all().map(row => ({ ...row })), beforeUsers);
    assert.equal(db.prepare("SELECT count(*) AS count FROM social_provider_connections").get().count, 0);
    assert.equal(db.prepare("SELECT count(*) AS count FROM social_provider_oauth_states").get().count, 0);
    assert.equal(db.prepare("SELECT count(*) AS count FROM d1_migrations").get().count, 1,
      "manual 0035 must not be replayed or inserted into Wrangler's automatic migration ledger");
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
    assert.equal(db.prepare("PRAGMA quick_check").get().quick_check, "ok");
  } finally { db.close(); }
});

test("0035 enforces site-scoped provider ownership, provider/status/scope constraints and expiring one-time state contracts", () => {
  const db = database();
  try {
    db.exec(migration);
    insertConnection(db);
    assert.throws(() => insertConnection(db, { id: "duplicate", accountId: "channel-b" }), /UNIQUE constraint failed/,
      "one provider connection is allowed per site/provider");
    assert.throws(() => insertConnection(db, { id: "other-owner", connectedByUserId: "owner-b" }), /UNIQUE constraint failed/,
      "the OAuth initiator does not create a second per-user connection for the same site/provider");
    assert.throws(() => insertConnection(db, { id: "cross-site", siteId: "missing-site", accountId: "channel-c" }), /FOREIGN KEY/);
    assert.throws(() => insertConnection(db, { id: "bad-provider", provider: "discord", accountId: "channel-d" }), /CHECK constraint/);
    assert.throws(() => insertConnection(db, { id: "bad-status", status: "anything", accountId: "channel-e" }), /CHECK constraint/);
    assert.throws(() => insertConnection(db, { id: "bad-json", scopes: "not-json", accountId: "channel-f" }), /CHECK constraint/);
    assert.throws(() => db.prepare(`INSERT INTO social_provider_oauth_states (id,site_id,user_id,provider,state_hash,expires_at)
      VALUES(?,?,?,?,?,?)`).run("state-bad", "site-a", "owner-a", "twitch", "statehash", "2026-12-03T07:00:00.000Z"), /CHECK constraint/);

    const state = db.prepare(`INSERT INTO social_provider_oauth_states (id,site_id,user_id,provider,state_hash,expires_at)
      VALUES(?,?,?,?,?,?)`);
    state.run("state-a", "site-a", "owner-a", "youtube", "sha256-state-a", "2026-12-03T07:00:00.000Z");
    assert.throws(() => state.run("state-a-duplicate", "site-a", "owner-a", "youtube", "sha256-state-a", "2026-12-03T07:00:00.000Z"), /UNIQUE constraint failed/);
    db.prepare("UPDATE social_provider_oauth_states SET used_at=CURRENT_TIMESTAMP WHERE id=? AND used_at IS NULL").run("state-a");
    assert.notEqual(db.prepare("SELECT used_at FROM social_provider_oauth_states WHERE id='state-a'").get().used_at, null);
    db.prepare("DELETE FROM users WHERE id='owner-a'").run();
    const shared = db.prepare("SELECT site_id,provider,connected_by_user_id FROM social_provider_connections WHERE id='connection-a'").get();
    assert.deepEqual({ ...shared }, { site_id: "site-a", provider: "youtube", connected_by_user_id: null },
      "deleting the connecting admin must not disconnect a site-owned provider account");
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
  } finally { db.close(); }
});
