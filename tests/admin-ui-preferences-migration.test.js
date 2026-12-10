import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

const name = "0075_admin_ui_preferences.sql";
const path = `scripts/pending/${name}`;
const sql = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const sha256 = "28b2413beff80b0d1a1f45a9737e6d0af1abda8aae408dee19567384ec6398b4";

test("0075 is an additive hash-pinned manual migration and never auto-replays", () => {
  assert.equal(createHash("sha256").update(sql).digest("hex"), sha256);
  const candidates = JSON.parse(readFileSync(new URL("../scripts/d1/review-only-candidates.json", import.meta.url), "utf8"));
  const applied = JSON.parse(readFileSync(new URL("../scripts/d1/manual-migrations.json", import.meta.url), "utf8"));
  assert.equal(candidates.some(entry => entry.name === name), false);
  assert.deepEqual(applied.find(entry => entry.name === name), { name, path, sha256 });
  assert.equal(readdirSync(new URL("../migrations/", import.meta.url)).includes(name), false);
  assert.doesNotMatch(sql, /\b(?:DROP\s+(?:TABLE|INDEX|TRIGGER)|DELETE\s+FROM|UPDATE\s+[a-z_]+\s+SET|ALTER\s+TABLE)\b/i);
});

test("0075 creates isolated per-user, per-site preferences with valid JSON and cascading ownership", t => {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE);
    CREATE TABLE users(id TEXT PRIMARY KEY);
    CREATE TABLE sites(id TEXT PRIMARY KEY);
    INSERT INTO users VALUES ('alice'), ('bob');
    INSERT INTO sites VALUES ('site-a'), ('site-b');
    ${sql}`);
  const save = db.prepare("INSERT INTO admin_ui_preferences(user_id,site_id,preferences_json,revision) VALUES(?,?,?,?)");
  save.run("alice", "site-a", '{"experience":"beginner","focusModules":["website"]}', 1);
  save.run("bob", "site-a", '{"experience":"pro","focusModules":["media"]}', 1);
  save.run("alice", "site-b", '{"experience":"advanced","focusModules":["live"]}', 1);
  assert.throws(() => save.run("alice", "site-a", '{"experience":"pro"}', 1), /UNIQUE constraint failed/);
  assert.throws(() => save.run("missing", "site-a", "{}", 1), /FOREIGN KEY constraint failed/);
  assert.equal(db.prepare("SELECT experience FROM (SELECT json_extract(preferences_json,'$.experience') experience FROM admin_ui_preferences WHERE user_id='alice' AND site_id='site-a')").get().experience, "beginner");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM admin_ui_preferences WHERE user_id='alice' AND site_id='site-a'").get().n, 1);
  db.exec("INSERT INTO d1_migrations(name) VALUES ('0075_admin_ui_preferences.sql')");
  assert.equal(db.prepare("SELECT name FROM d1_migrations ORDER BY id DESC LIMIT 1").get().name, name);
  assert.equal(db.prepare("PRAGMA foreign_key_check").all().length, 0);
  assert.equal(db.prepare("PRAGMA quick_check").get().quick_check, "ok");
});
