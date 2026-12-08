import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { purgeExpiredFormData } from "../src/core/forms-retention.ts";
import worker from "../src/index.ts";

function makeDb({ uploads = false, failingObjectKeys = new Set(), failUploadMetadataDelete = false } = {}) {
  const db = new DatabaseSync(":memory:");
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE form_submissions(
      id TEXT PRIMARY KEY,
      site_id TEXT NOT NULL DEFAULT 'site-a',
      form_id TEXT NOT NULL DEFAULT 'form-a',
      form_version INTEGER NOT NULL DEFAULT 1,
      expires_at TEXT NOT NULL,
      UNIQUE(id,site_id,form_id,form_version)
    );
    CREATE TABLE form_submission_rate_limits(
      site_id TEXT NOT NULL,form_id TEXT NOT NULL,client_hash TEXT NOT NULL,window_start INTEGER NOT NULL,expires_at INTEGER NOT NULL
    );`);
  db.exec(`CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL UNIQUE,applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);`);
  db.exec("CREATE TABLE pages(id TEXT,site_id TEXT)");
  if (uploads) db.exec(`CREATE TABLE form_submission_uploads(
      id TEXT PRIMARY KEY,site_id TEXT NOT NULL,form_id TEXT NOT NULL,form_version INTEGER NOT NULL,
      field_id TEXT NOT NULL,object_key TEXT NOT NULL,submission_id TEXT,expires_at TEXT NOT NULL,
      FOREIGN KEY(submission_id,site_id,form_id,form_version)
        REFERENCES form_submissions(id,site_id,form_id,form_version) ON DELETE RESTRICT
    );
    CREATE UNIQUE INDEX idx_form_submissions_upload_scope ON form_submissions(id,site_id,form_id,form_version);
    CREATE UNIQUE INDEX idx_pages_upload_scope ON pages(id,site_id);
    CREATE INDEX idx_form_submission_uploads_pending_expiry ON form_submission_uploads(expires_at,id) WHERE submission_id IS NULL;
    CREATE INDEX idx_form_submission_uploads_submission ON form_submission_uploads(site_id,form_id,submission_id,field_id,id);`);
  if (uploads) db.prepare("INSERT INTO d1_migrations(name) VALUES('0033_forms_submission_uploads.sql')").run();
  const events = [];
  const env = { DB: { prepare(sql) {
    let parameters = [];
    return {
      bind(...values) { parameters = values; return this; },
      async first() { return db.prepare(sql).get(...parameters) || null; },
      async all() { return { results: db.prepare(sql).all(...parameters) }; },
      async run() {
        if (failUploadMetadataDelete && sql.includes("DELETE FROM form_submission_uploads")) throw new Error("D1 unavailable");
        if (sql.includes("DELETE FROM form_submissions")) events.push("delete-submissions");
        const result = db.prepare(sql).run(...parameters);
        return { meta: { changes: Number(result.changes) } };
      }
    };
  } }, MEDIA: { async delete(key) {
    events.push(`r2:${key}`);
    if (failingObjectKeys.has(key)) throw new Error("R2 unavailable");
  } } };
  return { db, env, events };
}

test("retention purges old submissions and rate buckets in bounded resumable batches", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  const insertSubmission = db.prepare("INSERT INTO form_submissions(id,expires_at) VALUES(?,?)");
  const insertRate = db.prepare("INSERT INTO form_submission_rate_limits(site_id,form_id,client_hash,window_start,expires_at) VALUES(?,?,?,?,?)");
  for (let index = 0; index < 1_005; index++) {
    insertSubmission.run(`expired-${index}`, "2000-01-01 00:00:00");
    insertRate.run("site-a", "form-a", `hash-${index}`, index, 100);
  }
  insertSubmission.run("kept", "2999-01-01 00:00:00");
  insertRate.run("site-a", "form-a", "future-hash", 5_000, 9_999_999_999);

  const first = await purgeExpiredFormData(env, 1_000);
  assert.deepEqual(first, { submissionsDeleted: 1_000, rateLimitsDeleted: 1_000, uploadObjectsDeleted: 0, uploadDeleteFailures: 0, batchSize: 100, maxBatches: 10 });
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n, 6);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submission_rate_limits").get().n, 6);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions WHERE id='kept'").get().n, 1);

  const second = await purgeExpiredFormData(env, 1_000);
  assert.deepEqual(second, { submissionsDeleted: 5, rateLimitsDeleted: 5, uploadObjectsDeleted: 0, uploadDeleteFailures: 0, batchSize: 100, maxBatches: 10 });
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions WHERE id!='kept'").get().n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submission_rate_limits WHERE expires_at>1000").get().n, 1);
});

test("the Worker Cron entry point waits for Forms retention and preserves unexpired records", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  db.prepare("INSERT INTO form_submissions(id,expires_at) VALUES(?,?)").run("cron-expired-submission", "2000-01-01 00:00:00");
  db.prepare("INSERT INTO form_submissions(id,expires_at) VALUES(?,?)").run("cron-kept-submission", "2999-01-01 00:00:00");
  db.prepare("INSERT INTO form_submission_rate_limits(site_id,form_id,client_hash,window_start,expires_at) VALUES(?,?,?,?,?)")
    .run("site-a", "form-a", "cron-expired", 1, 1);
  db.prepare("INSERT INTO form_submission_rate_limits(site_id,form_id,client_hash,window_start,expires_at) VALUES(?,?,?,?,?)")
    .run("site-a", "form-a", "cron-kept", 2, 4_102_444_800);

  const scheduledTasks = [];
  const log = console.log;
  const logs = [];
  console.log = (...args) => logs.push(args);
  t.after(() => { console.log = log; });
  await worker.scheduled({}, env, { waitUntil(task) { scheduledTasks.push(task); } });

  assert.equal(scheduledTasks.length, 1, "Cron delegates the retention promise to the Worker execution context");
  await scheduledTasks[0];
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions WHERE id='cron-expired-submission'").get().n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions WHERE id='cron-kept-submission'").get().n, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submission_rate_limits WHERE client_hash='cron-expired'").get().n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submission_rate_limits WHERE client_hash='cron-kept'").get().n, 1);
  assert.equal(logs.length, 1);
  assert.equal(logs[0][0], "Forms retention purge completed");
  assert.equal(JSON.parse(logs[0][1]).submissionsDeleted, 1);
  assert.equal(JSON.parse(logs[0][1]).rateLimitsDeleted, 1);
});

test("the Worker Cron entry point catches and logs a Forms retention failure", async () => {
  const scheduledTasks = [];
  const errors = [];
  const error = console.error;
  console.error = (...args) => errors.push(args);
  try {
    await worker.scheduled({}, { DB: { prepare() { throw new Error("local D1 failure"); } } }, {
      waitUntil(task) { scheduledTasks.push(task); }
    });
    assert.equal(scheduledTasks.length, 1);
    await scheduledTasks[0];
  } finally {
    console.error = error;
  }
  assert.deepEqual(errors, [["Forms retention purge failed", "local D1 failure"]]);
});

function addSubmission(db, id, siteId, formId, expiresAt) {
  db.prepare(`INSERT INTO form_submissions(id,site_id,form_id,form_version,expires_at) VALUES(?,?,?,1,?)`)
    .run(id, siteId, formId, expiresAt);
}

function addUpload(db, id, siteId, formId, objectKey, submissionId, expiresAt) {
  db.prepare(`INSERT INTO form_submission_uploads(id,site_id,form_id,form_version,field_id,object_key,submission_id,expires_at)
    VALUES(?,?,?,1,'file',?,?,?)`).run(id, siteId, formId, objectKey, submissionId, expiresAt);
}

test("expired R2 objects and metadata are removed before attached submissions; pending and unexpired rows are scoped", async t => {
  const { db, env, events } = makeDb({ uploads: true });
  t.after(() => db.close());
  addSubmission(db, "expired-a", "site-a", "form-a", "2000-01-01 00:00:00");
  addSubmission(db, "kept-b", "site-b", "form-b", "2999-01-01 00:00:00");
  addUpload(db, "upload-expired", "site-a", "form-a", "form-uploads/site-a/expired", "expired-a", "1970-01-01 00:15:00");
  addUpload(db, "upload-pending", "site-a", "form-a", "form-uploads/site-a/pending", null, "1970-01-01 00:15:00");
  addUpload(db, "upload-legacy-iso", "site-a", "form-a", "form-uploads/site-a/legacy-iso", null, "1970-01-01T00:15:00.000Z");
  addUpload(db, "upload-kept", "site-b", "form-b", "form-uploads/site-b/kept", "kept-b", "2999-01-01 00:00:00");

  const result = await purgeExpiredFormData(env, 1_000);

  assert.equal(result.uploadObjectsDeleted, 3);
  assert.equal(result.uploadDeleteFailures, 0);
  assert.deepEqual(db.prepare("SELECT id FROM form_submission_uploads ORDER BY id").all().map(row => row.id), ["upload-kept"]);
  assert.deepEqual(db.prepare("SELECT id FROM form_submissions ORDER BY id").all().map(row => row.id), ["kept-b"]);
  assert.ok(events.indexOf("r2:form-uploads/site-a/expired") < events.indexOf("delete-submissions"),
    "R2 objects are removed before the submission row that owns them");
  assert.ok(events.indexOf("r2:form-uploads/site-a/pending") < events.indexOf("delete-submissions"));
  assert.ok(events.indexOf("r2:form-uploads/site-a/legacy-iso") >= 0,"legacy ISO deadlines are compared by actual time");
});

test("an R2 failure leaves upload metadata and its attached submission for a later retry", async t => {
  const key = "form-uploads/site-a/retry";
  const { db, env } = makeDb({ uploads: true, failingObjectKeys: new Set([key]) });
  t.after(() => db.close());
  addSubmission(db, "retry-submission", "site-a", "form-a", "2000-01-01 00:00:00");
  addUpload(db, "retry-upload", "site-a", "form-a", key, "retry-submission", "1970-01-01 00:15:00");

  const result = await purgeExpiredFormData(env, 1_000);

  assert.equal(result.uploadObjectsDeleted, 0);
  assert.equal(result.uploadDeleteFailures, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submission_uploads WHERE id='retry-upload'").get().n, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions WHERE id='retry-submission'").get().n, 1);
});

test("a D1 metadata-delete failure keeps an attached submission while allowing idempotent R2 retry", async t => {
  const { db, env, events } = makeDb({ uploads: true, failUploadMetadataDelete: true });
  t.after(() => db.close());
  addSubmission(db, "d1-retry-submission", "site-a", "form-a", "2000-01-01 00:00:00");
  addUpload(db, "d1-retry-upload", "site-a", "form-a", "form-uploads/site-a/d1-retry", "d1-retry-submission", "1970-01-01 00:15:00");

  const result = await purgeExpiredFormData(env, 1_000);

  assert.equal(result.uploadObjectsDeleted, 0);
  assert.equal(result.uploadDeleteFailures, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submission_uploads WHERE id='d1-retry-upload'").get().n, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions WHERE id='d1-retry-submission'").get().n, 1);
  assert.deepEqual(events, ["r2:form-uploads/site-a/d1-retry", "delete-submissions"]);
});

test("an interrupted upload migration with a table but missing indexes preserves submissions and defers cleanup", async t => {
  const { db, env, events } = makeDb();
  t.after(() => db.close());
  addSubmission(db, "migration-recovery-submission", "site-a", "form-a", "2000-01-01 00:00:00");
  db.exec(`CREATE TABLE form_submission_uploads(
    id TEXT PRIMARY KEY,site_id TEXT NOT NULL,form_id TEXT NOT NULL,form_version INTEGER NOT NULL,
    field_id TEXT NOT NULL,object_key TEXT NOT NULL,submission_id TEXT,expires_at TEXT NOT NULL,
    FOREIGN KEY(submission_id,site_id,form_id,form_version)
      REFERENCES form_submissions(id,site_id,form_id,form_version) ON DELETE RESTRICT
  )`);
  addUpload(db, "migration-recovery-upload", "site-a", "form-a", "form-uploads/site-a/recovery",
    "migration-recovery-submission", "1970-01-01 00:15:00");

  const result = await purgeExpiredFormData(env, 1_000);

  assert.equal(result.uploadObjectsDeleted, 0);
  assert.equal(result.submissionsDeleted, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submission_uploads WHERE id='migration-recovery-upload'").get().n, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions WHERE id='migration-recovery-submission'").get().n, 1);
  assert.deepEqual(events, ["delete-submissions"], "the deletion query is safely guarded while indexes await migration recovery");
});
