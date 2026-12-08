import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { adminFormUploadRoute } from "../src/routes/admin/form-uploads.ts";
import { hashSessionToken, SESSION_COOKIE } from "../src/core/auth/session.ts";
import { DEFAULT_SITE_ID } from "../src/core/site-context.ts";

const formsMigration = readFileSync(new URL("../scripts/pending/0032_forms_service.sql", import.meta.url), "utf8");
const uploadsMigration = readFileSync(new URL("../scripts/pending/0033_forms_submission_uploads.sql", import.meta.url), "utf8");
const siteId = DEFAULT_SITE_ID;
const otherSiteId = "site-other";
const formId = "11111111-1111-4111-8111-111111111111";
const otherFormId = "11111111-1111-4111-8111-111111111112";
const pageId = "22222222-2222-4222-8222-222222222222";
const otherPageId = "22222222-2222-4222-8222-222222222223";
const submissionId = "33333333-3333-4333-8333-333333333333";
const otherSubmissionId = "33333333-3333-4333-8333-333333333334";
const uploadId = "44444444-4444-4444-8444-444444444444";
const editorToken = "form-upload-editor-session";

function makeDb() {
  const db = new DatabaseSync(":memory:");
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'active');
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT NOT NULL,display_name TEXT NOT NULL,role TEXT NOT NULL,is_active INTEGER NOT NULL);
    CREATE TABLE sessions(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,token_hash TEXT NOT NULL,expires_at TEXT NOT NULL);
    CREATE TABLE site_memberships(user_id TEXT NOT NULL,site_id TEXT NOT NULL,role TEXT NOT NULL,status TEXT NOT NULL,
      PRIMARY KEY(user_id,site_id));
    CREATE TABLE pages(id TEXT PRIMARY KEY,site_id TEXT NOT NULL,is_published INTEGER NOT NULL DEFAULT 0,archived_at TEXT,
      published_revision_id TEXT,published_content_json TEXT);
    CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL UNIQUE,applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    INSERT INTO sites(id,name) VALUES('${siteId}','SANCI9517'),('${otherSiteId}','Other');
    INSERT INTO users(id,email,display_name,role,is_active) VALUES
      ('editor','editor@example.test','Editor','editor',1);
    INSERT INTO site_memberships VALUES('editor','${siteId}','editor','active'),('editor','${otherSiteId}','editor','active');`);
  db.exec(formsMigration);
  db.prepare("INSERT INTO forms(id,site_id,name,status,current_version,published_version,retention_days) VALUES(?,?,?,'published',1,NULL,30),(?,?,?,'published',1,NULL,30)")
    .run(formId,siteId,"Kapcsolat",otherFormId,otherSiteId,"Other");
  db.prepare("INSERT INTO form_revisions(site_id,form_id,version,definition_json) VALUES(?,?,1,'{}'),(?,?,1,'{}')")
    .run(siteId,formId,otherSiteId,otherFormId);
  db.prepare("UPDATE forms SET published_version=1 WHERE id=? AND site_id=?").run(formId,siteId);
  db.prepare("UPDATE forms SET published_version=1 WHERE id=? AND site_id=?").run(otherFormId,otherSiteId);
  db.prepare("INSERT INTO pages(id,site_id,is_published,published_revision_id) VALUES(?,?,1,'page-revision-v1'),(?,?,1,'page-revision-v1')")
    .run(pageId,siteId,otherPageId,otherSiteId);
  const insertSubmission = db.prepare(`INSERT INTO form_submissions
    (id,site_id,form_id,form_version,page_id,page_revision_id,values_json,consent_text,consent_version,consent_accepted_at,expires_at)
    VALUES(?,?,?,1,?,?,'{}','Consent','v1','2026-11-30T10:00:00Z',?)`);
  insertSubmission.run(submissionId,siteId,formId,pageId,"page-revision-v1","2999-01-01T00:00:00Z");
  insertSubmission.run(otherSubmissionId,otherSiteId,otherFormId,otherPageId,"page-revision-v1","2999-01-01T00:00:00Z");
  db.exec(uploadsMigration);
  db.prepare("INSERT INTO d1_migrations(name) VALUES('0033_forms_submission_uploads.sql')").run();

  const binding = {
    prepare(query) {
      const statement = db.prepare(query);
      let args = [];
      const prepared = {
        bind(...values) { args = values; return prepared; },
        async first() { return statement.get(...args) ?? null; },
        async all() { return { results: statement.all(...args) }; }
      };
      return prepared;
    }
  };
  return { db, binding };
}

async function seedEditor(db) {
  db.prepare("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES('session-editor','editor',?,?)")
    .run(await hashSessionToken(editorToken), "2999-01-01T00:00:00Z");
}

function seedUpload(db, overrides = {}) {
  const value = {
    id: uploadId,
    tokenHash: "a".repeat(64),
    siteId,
    formId,
    formVersion: 1,
    pageId,
    pageRevisionId: "page-revision-v1",
    fieldId: "attachment",
    objectKey: `form-uploads/${siteId}/${formId}/${overrides.id ?? uploadId}`,
    originalName: "életrajz \"másolat\".pdf",
    mimeType: "application/pdf",
    sizeBytes: 3,
    submissionId,
    expiresAt: "2999-01-01T00:00:00Z",
    ...overrides
  };
  db.prepare(`INSERT INTO form_submission_uploads
    (id,token_hash,site_id,form_id,form_version,page_id,page_revision_id,field_id,object_key,original_name,mime_type,size_bytes,submission_id,expires_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(value.id,value.tokenHash,value.siteId,value.formId,value.formVersion,value.pageId,value.pageRevisionId,value.fieldId,
      value.objectKey,value.originalName,value.mimeType,value.sizeBytes,value.submissionId,value.expiresAt);
  return value;
}

function request({ upload = uploadId, form = formId, submission = submissionId, token = editorToken } = {}) {
  const url = new URL("https://creator.test/api/admin/form-uploads");
  url.searchParams.set("uploadId", upload);
  url.searchParams.set("formId", form);
  url.searchParams.set("submissionId", submission);
  return new Request(url, { headers: token ? { Cookie: `${SESSION_COOKIE}=${token}` } : {} });
}

function env(binding, objects = new Map()) {
  return {
    DB: binding,
    MEDIA: { async get(key) {
      if (objects.has(key)) return objects.get(key);
      return null;
    } },
    CACHE: {},
    ASSETS: {},
    SESSION_SECRET: "test-secret",
    ADMIN_BOOTSTRAP_TOKEN: "",
    SITE_MEMBERSHIP_ENFORCEMENT: "enabled"
  };
}

test("admin form upload requires authenticated editor access and hides cross-tenant/form/submission/pending/expired rows", async t => {
  const { db, binding } = makeDb();
  t.after(() => db.close());
  seedUpload(db);
  seedUpload(db, {
    id: "44444444-4444-4444-8444-444444444445",
    tokenHash: "b".repeat(64),
    submissionId: null
  });
  seedUpload(db, {
    id: "44444444-4444-4444-8444-444444444446",
    tokenHash: "c".repeat(64),
    fieldId: "expiredAttachment",
    expiresAt: "2000-01-01T00:00:00Z"
  });
  db.prepare(`INSERT INTO form_submissions
    (id,site_id,form_id,form_version,page_id,values_json,consent_text,consent_version,consent_accepted_at,expires_at)
    VALUES('expired-submission',?,?,1,?,'{}','Consent','v1','2026-11-30T10:00:00Z','2000-01-01T00:00:00Z')`)
    .run(siteId,formId,pageId);
  seedUpload(db, {
    id: "44444444-4444-4444-8444-444444444447",
    tokenHash: "d".repeat(64),
    fieldId: "expiredSubmissionAttachment",
    submissionId: "expired-submission"
  });
  const unauthenticated = await adminFormUploadRoute(request({ token: "" }), env(binding), siteId);
  assert.equal(unauthenticated.status, 401);
  await seedEditor(db);

  for (const [label, req, site] of [
    ["cross-tenant", request(), otherSiteId],
    ["wrong form", request({ form: otherFormId }), siteId],
    ["wrong submission", request({ submission: otherSubmissionId }), siteId],
    ["pending", request({ upload: "44444444-4444-4444-8444-444444444445" }), siteId],
    ["upload retention expired", request({ upload: "44444444-4444-4444-8444-444444444446" }), siteId],
    ["submission retention expired", request({ upload: "44444444-4444-4444-8444-444444444447" }), siteId]
  ]) {
    const response = await adminFormUploadRoute(req, env(binding), site);
    assert.equal(response.status, 404, label);
    assert.equal((await response.json()).error.code, "FORM_UPLOAD_NOT_FOUND", label);
  }
});

test("admin download streams private bytes as a safe attachment using stored metadata", async t => {
  const { db, binding } = makeDb();
  t.after(() => db.close());
  await seedEditor(db);
  const row = seedUpload(db);
  const objects = new Map([[row.objectKey, { body: new Response("PDF").body, size: 3 }]]);
  const response = await adminFormUploadRoute(request(), env(binding, objects), siteId);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), "PDF");
  assert.equal(response.headers.get("Content-Type"), "application/pdf");
  assert.equal(response.headers.get("Content-Length"), "3");
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal(response.headers.get("Content-Security-Policy"), "sandbox; default-src 'none'");
  assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(response.headers.get("Referrer-Policy"), "no-referrer");
  const disposition = response.headers.get("Content-Disposition");
  assert.match(disposition, /^attachment; filename="download"; filename\*=UTF-8''/);
  const encodedName = disposition.slice(disposition.indexOf("filename*=UTF-8''") + "filename*=UTF-8''".length);
  assert.equal(decodeURIComponent(encodedName), row.originalName);
});

test("missing private R2 object does not leak metadata or report a successful download", async t => {
  const { db, binding } = makeDb();
  t.after(() => db.close());
  await seedEditor(db);
  seedUpload(db);
  const response = await adminFormUploadRoute(request(), env(binding), siteId);
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), {
    ok: false,
    error: { code: "FORM_UPLOAD_NOT_FOUND", message: "FORM_UPLOAD_NOT_FOUND" }
  });
});


test("Inspector attachment links reject stale account/site and an initiating session revoked during R2 read",async t=>{
  const {db,binding}=makeDb();t.after(()=>db.close());await seedEditor(db);const row=seedUpload(db);
  const scoped=(owner="editor",site=siteId)=>{const original=request();const url=new URL(original.url);url.searchParams.set("expectedOwnerId",owner);url.searchParams.set("expectedSiteId",site);return new Request(url,original);};
  const object=()=>({body:new Response("PDF").body,size:3});
  const normal=env(binding,new Map([[row.objectKey,object()]]));
  assert.equal((await adminFormUploadRoute(scoped("old-account"),normal,siteId)).status,409);
  assert.equal((await adminFormUploadRoute(scoped(),normal,otherSiteId)).status,409);
  const accepted=await adminFormUploadRoute(scoped(),normal,siteId);assert.equal(accepted.status,200);assert.equal(await accepted.text(),"PDF");
  const racing=env(binding);racing.MEDIA.get=async()=>{db.prepare("UPDATE sessions SET expires_at='2000-01-01T00:00:00Z' WHERE user_id='editor'").run();return object();};
  const revoked=await adminFormUploadRoute(scoped(),racing,siteId);assert.equal(revoked.status,401);assert.doesNotMatch(await revoked.text(),/PDF/);
});
