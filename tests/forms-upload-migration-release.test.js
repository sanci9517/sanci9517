import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { build0033ReleaseStatements, CANDIDATE_SHA256, EXPECTED_OBJECTS, MIGRATION_NAME } from "./review/prepare-0033-release.mjs";

const migration = readFileSync(new URL("../scripts/pending/0033_forms_submission_uploads.sql", import.meta.url), "utf8");
const statements = build0033ReleaseStatements();

function fixture() {
  const db = new DatabaseSync(":memory:");
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT NOT NULL);
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT NOT NULL);
    CREATE TABLE pages(id TEXT PRIMARY KEY,site_id TEXT NOT NULL, UNIQUE(id,site_id));
    CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL UNIQUE);
    INSERT INTO sites VALUES('site-a','A');
    INSERT INTO users VALUES('owner-a','a@example.test');`);
  const add = db.prepare("INSERT INTO d1_migrations(name) VALUES(?)");
  for (let i = 1; i <= 37; i++) add.run(`historical-${i}.sql`);
  add.run("0032_forms_service.sql");
  const forms = readFileSync(new URL("../scripts/pending/0032_forms_service.sql", import.meta.url), "utf8");
  db.exec(forms);
  db.prepare("INSERT INTO forms(id,site_id,name,created_by,updated_by) VALUES('form-a','site-a','Contact','owner-a','owner-a')").run();
  db.prepare("INSERT INTO form_revisions(site_id,form_id,version,definition_json,created_by) VALUES('site-a','form-a',1,'{}','owner-a')").run();
  db.prepare("INSERT INTO form_submissions(id,site_id,form_id,form_version,page_id,values_json,consent_text,consent_version,consent_accepted_at,expires_at) VALUES('submission-a','site-a','form-a',1,'page-a','{}','Consent','v1','2026-11-30','2026-12-30')").run();
  return db;
}

test("0033 release statements are hash-pinned, additive, idempotent and constrained to the 0032 baseline", () => {
  assert.equal(createHash("sha256").update(migration).digest("hex"), CANDIDATE_SHA256);
  assert.equal(statements.length, 6);
  assert.deepEqual(EXPECTED_OBJECTS, [
    "idx_form_submissions_upload_scope", "idx_pages_upload_scope", "form_submission_uploads",
    "idx_form_submission_uploads_pending_expiry", "idx_form_submission_uploads_submission"
  ]);
  assert.ok(statements.slice(0, 5).every(statement => /^CREATE (?:TABLE|(?:UNIQUE )?INDEX) IF NOT EXISTS/.test(statement)));
  assert.match(statements[5], /COUNT\(\*\) FROM d1_migrations\)=38/);
  assert.match(statements[5], /0032_forms_service\.sql/);
  assert.match(statements[5], /NOT EXISTS\(SELECT 1 FROM pragma_foreign_key_check\)/);
  assert.doesNotMatch(statements.join("\n"), /\b(?:DROP\s+TABLE|DELETE\s+FROM|ALTER\s+TABLE|UPDATE\s+[a-z_]+\s+SET)\b/i);
});

test("0033 can resume after interruption, activates the exact schema once, and preserves existing rows", () => {
  const db = fixture();
  try {
    const before = db.prepare("SELECT id,site_id,form_id,form_version FROM form_submissions").all().map(row => ({ ...row }));
    for (const statement of statements.slice(0, 2)) db.exec(statement);
    for (const statement of statements) db.exec(statement);
    assert.deepEqual(db.prepare("SELECT id,site_id,form_id,form_version FROM form_submissions").all().map(row => ({ ...row })), before);
    const objects = db.prepare(`SELECT name FROM sqlite_master WHERE name IN (${EXPECTED_OBJECTS.map(() => "?").join(",")}) ORDER BY name`)
      .all(...EXPECTED_OBJECTS).map(row => row.name);
    assert.deepEqual(objects, [...EXPECTED_OBJECTS].sort());
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM d1_migrations WHERE name=?").get(MIGRATION_NAME).n, 1);
    assert.equal(db.prepare("SELECT name FROM d1_migrations ORDER BY id DESC LIMIT 1").get().name, MIGRATION_NAME);
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
    assert.equal(db.prepare("PRAGMA quick_check").get().quick_check, "ok");
  } finally { db.close(); }
});

test("0033 leaves upload activation unmarked when the 0032 ledger baseline is missing", () => {
  const db = fixture();
  try {
    db.prepare("DELETE FROM d1_migrations WHERE name='0032_forms_service.sql'").run();
    for (const statement of statements) db.exec(statement);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM d1_migrations WHERE name=?").get(MIGRATION_NAME).n, 0);
    assert.deepEqual(db.prepare("SELECT name FROM sqlite_master WHERE name=?").all(MIGRATION_NAME), []);
    assert.ok(db.prepare("SELECT name FROM sqlite_master WHERE name='form_submission_uploads'").get(),
      "idempotent additive DDL can resume, but ledger activation remains gated");
  } finally { db.close(); }
});

test("0033 leaves the review-only registry after the verified production D1 apply", () => {
  const manual = JSON.parse(readFileSync(new URL("../scripts/d1/manual-migrations.json", import.meta.url), "utf8"));
  const reviewOnly = JSON.parse(readFileSync(new URL("../scripts/d1/review-only-candidates.json", import.meta.url), "utf8"));
  assert.equal(reviewOnly.some(entry=>entry.name===MIGRATION_NAME), false);
  assert.deepEqual(manual.find(entry=>entry.name===MIGRATION_NAME), { name: MIGRATION_NAME, path: "scripts/pending/0033_forms_submission_uploads.sql", sha256: CANDIDATE_SHA256 });
  assert.equal(manual.some(entry => entry.name === MIGRATION_NAME), true);
  assert.equal(readdirSync(new URL("../migrations/", import.meta.url)).includes(MIGRATION_NAME), false);
});
