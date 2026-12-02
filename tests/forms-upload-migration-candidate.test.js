import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";

const migration = readFileSync(new URL("../scripts/pending/0033_forms_submission_uploads.sql", import.meta.url), "utf8");
const baseFormsMigration = readFileSync(new URL("../scripts/pending/0032_forms_service.sql", import.meta.url), "utf8");
const candidateManifest = JSON.parse(readFileSync(new URL("../scripts/d1/review-only-candidates.json", import.meta.url), "utf8"));
const manualManifest = JSON.parse(readFileSync(new URL("../scripts/d1/manual-migrations.json", import.meta.url), "utf8"));

function database() {
  const db = new DatabaseSync(":memory:");
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT NOT NULL);
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT NOT NULL);
    CREATE TABLE pages(id TEXT PRIMARY KEY,site_id TEXT NOT NULL);
    CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY,name TEXT NOT NULL UNIQUE);
    INSERT INTO sites VALUES('site-a','A'),('site-b','B');
    INSERT INTO users VALUES('owner-a','a@example.test');
    INSERT INTO pages VALUES('page-a','site-a'),('page-b','site-b');
    INSERT INTO d1_migrations VALUES(38,'0032_forms_service.sql');`);
  db.exec(baseFormsMigration);
  for (const [siteId, formId, ownerId, versions] of [
    ["site-a", "form-a", "owner-a", [1, 2]],
    ["site-b", "form-b", "owner-a", [1]]
  ]) {
    db.prepare("INSERT INTO forms(id,site_id,name,created_by,updated_by) VALUES(?,?,?,?,?)")
      .run(formId, siteId, "Kapcsolat", ownerId, ownerId);
    for (const version of versions) {
      db.prepare("INSERT INTO form_revisions(site_id,form_id,version,definition_json,created_by) VALUES(?,?,?,?,?)")
        .run(siteId, formId, version, JSON.stringify({ schemaVersion: 1, version }), ownerId);
    }
  }
  const insertSubmission = db.prepare(`INSERT INTO form_submissions
    (id,site_id,form_id,form_version,page_id,page_revision_id,values_json,consent_text,consent_version,consent_accepted_at,expires_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?)`);
  insertSubmission.run("submission-a-v1", "site-a", "form-a", 1, "page-a", "page-rev-a-v1", "{}", "Consent", "v1", "2026-11-30T10:00:00Z", "2026-12-30T10:00:00Z");
  insertSubmission.run("submission-a-v2", "site-a", "form-a", 2, "page-a", "page-rev-a-v2", "{}", "Consent", "v2", "2026-11-30T10:00:00Z", "2026-12-30T10:00:00Z");
  insertSubmission.run("submission-b-v1", "site-b", "form-b", 1, "page-b", "page-rev-b-v1", "{}", "Consent", "v1", "2026-11-30T10:00:00Z", "2026-12-30T10:00:00Z");
  return db;
}

const upload = (overrides = {}) => ({
  id: "10000000-0000-4000-8000-000000000001",
  tokenHash: "a".repeat(64),
  siteId: "site-a",
  formId: "form-a",
  formVersion: 1,
  pageId: "page-a",
  pageRevisionId: "page-rev-a-v1",
  fieldId: "attachment",
  objectKey: "form-uploads/site-a/form-a/10000000-0000-4000-8000-000000000001",
  originalName: "portfolio.pdf",
  mimeType: "application/pdf",
  sizeBytes: 1,
  submissionId: null,
  expiresAt: "2026-11-30T10:30:00Z",
  ...overrides
});

function insertUpload(db, value) {
  return db.prepare(`INSERT INTO form_submission_uploads
    (id,token_hash,site_id,form_id,form_version,page_id,page_revision_id,field_id,object_key,original_name,mime_type,size_bytes,submission_id,expires_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    value.id,value.tokenHash,value.siteId,value.formId,value.formVersion,value.pageId,value.pageRevisionId,
    value.fieldId,value.objectKey,value.originalName,value.mimeType,value.sizeBytes,value.submissionId,value.expiresAt
  );
}

test("0033 is hash-pinned in the applied manual release ledger and stays out of automatic migrations", () => {
  const name = "0033_forms_submission_uploads.sql";
  const candidate = candidateManifest.find(entry => entry.name === name);
  assert.equal(candidateManifest.some(entry => entry.name === name), false);
  assert.deepEqual(manualManifest.find(entry=>entry.name===name), {
    name,
    path: `scripts/pending/${name}`,
    sha256: createHash("sha256").update(migration).digest("hex")
  });
  assert.deepEqual(candidate, undefined);
  assert.equal(manualManifest.some(entry => entry.name === name), true);
  assert.equal(readdirSync(new URL("../migrations/", import.meta.url)).includes(name), false);
  assert.equal(manualManifest.find(entry=>entry.name===name).path, "scripts/pending/0033_forms_submission_uploads.sql");
  assert.doesNotMatch(migration, /\b(?:DROP\s+(?:TABLE|TRIGGER|INDEX)|DELETE\s+FROM|UPDATE\s+[a-z_]+\s+SET|ALTER\s+TABLE|INSERT\s+INTO)\b/i);
});

test("0033 creates a private tenant/form/revision-bound upload registry without changing existing rows", () => {
  const db = database();
  try {
    const beforeSites = db.prepare("SELECT * FROM sites ORDER BY id").all().map(row => ({ ...row }));
    const beforeSubmissions = db.prepare("SELECT * FROM form_submissions ORDER BY id").all().map(row => ({ ...row }));
    db.exec(`BEGIN;${migration};COMMIT;`);
    assert.deepEqual(db.prepare("SELECT * FROM sites ORDER BY id").all().map(row => ({ ...row })), beforeSites);
    assert.deepEqual(db.prepare("SELECT * FROM form_submissions ORDER BY id").all().map(row => ({ ...row })), beforeSubmissions);
    assert.deepEqual(db.prepare("PRAGMA table_info(form_submission_uploads)").all().map(row => row.name), [
      "id", "token_hash", "site_id", "form_id", "form_version", "page_id", "page_revision_id", "field_id",
      "object_key", "original_name", "mime_type", "size_bytes", "submission_id", "created_at", "expires_at"
    ]);
    const indexes = db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='form_submission_uploads' ORDER BY name").all().map(row => row.name);
    assert.deepEqual(indexes, [
      "idx_form_submission_uploads_pending_expiry", "idx_form_submission_uploads_submission",
      "sqlite_autoindex_form_submission_uploads_1", "sqlite_autoindex_form_submission_uploads_2",
      "sqlite_autoindex_form_submission_uploads_3", "sqlite_autoindex_form_submission_uploads_4"
    ]);

    insertUpload(db, upload({ sizeBytes: 5_242_880 }));
    db.prepare("UPDATE form_submission_uploads SET submission_id=?,expires_at=? WHERE id=? AND site_id=? AND form_id=? AND form_version=? AND submission_id IS NULL")
      .run("submission-a-v1", "2026-12-30T10:00:00Z", upload().id, "site-a", "form-a", 1);
    const attached = db.prepare("SELECT submission_id,expires_at FROM form_submission_uploads WHERE id=?").get(upload().id);
    assert.deepEqual({ ...attached }, { submission_id: "submission-a-v1", expires_at: "2026-12-30T10:00:00Z" });
    assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
    assert.equal(db.prepare("PRAGMA quick_check").get().quick_check, "ok");
  } finally { db.close(); }
});

test("0033 enforces site, form, version, page and submission linkage plus storage metadata bounds", () => {
  const db = database();
  try {
    db.exec(migration);
    const baseline = upload();
    const invalidRows = [
      { ...baseline, id: "not-a-random-token" },
      { ...baseline, tokenHash: "G".repeat(64) },
      { ...baseline, objectKey: "https://example.test/private.pdf" },
      { ...baseline, objectKey: "form-uploads/../public/file" },
      { ...baseline, originalName: "   " },
      { ...baseline, originalName: "x".repeat(121) },
      { ...baseline, mimeType: "image/svg+xml" },
      { ...baseline, sizeBytes: 0 },
      { ...baseline, sizeBytes: 5_242_881 },
      { ...baseline, formVersion: 99 },
      { ...baseline, pageId: "page-b" }
    ];
    for (const invalid of invalidRows) assert.throws(() => insertUpload(db, invalid), /CHECK constraint failed|FOREIGN KEY constraint failed/);

    assert.throws(() => insertUpload(db, { ...baseline, submissionId: "submission-b-v1" }), /FOREIGN KEY constraint failed/,
      "a site/form-A upload cannot attach to another tenant's form submission");
    assert.throws(() => insertUpload(db, { ...baseline, submissionId: "submission-a-v2" }), /FOREIGN KEY constraint failed/,
      "an upload cannot move across published form revisions");
    insertUpload(db, { ...baseline, id: "10000000-0000-4000-8000-000000000002", tokenHash: "b".repeat(64) });
    assert.throws(() => insertUpload(db, {
      ...baseline, id: "10000000-0000-4000-8000-000000000003", tokenHash: "c".repeat(64), submissionId: "submission-a-v1"
    }), /UNIQUE constraint failed/,
    "only one uploaded file may be attached to the same form field for a submission");
  } finally { db.close(); }
});
