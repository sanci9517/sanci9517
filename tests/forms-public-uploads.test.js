import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { publicFormRoute, creatorFormScope } from "../src/routes/public/forms.ts";
import { publicFormUploadRoute } from "../src/routes/public/form-uploads.ts";
import { normalizeFormDefinition, normalizeFormSubmission } from "../src/core/forms-contract.ts";
import { DEFAULT_SITE_ID } from "../src/core/site-context.ts";

const formsMigration = readFileSync(new URL("../scripts/pending/0032_forms_service.sql", import.meta.url), "utf8");
const uploadsMigration = readFileSync(new URL("../scripts/pending/0033_forms_submission_uploads.sql", import.meta.url), "utf8");
const siteId = DEFAULT_SITE_ID;
const formId = "11111111-1111-4111-8111-111111111111";
const pageId = "22222222-2222-4222-8222-222222222222";
const pageRevisionId = "page-revision-v10";
const fields = [
  { id: "email", type: "email", label: "E-mail", required: true, maxLength: 254 },
  { id: "message", type: "textarea", label: "Üzenet", required: true, maxLength: 200 },
  { id: "attachment", type: "file", label: "Fájl", required: true }
];
const definition = {
  schemaVersion: 10,
  name: "Kapcsolat",
  fields,
  consent: { text: "Az üzenet kezeléséhez hozzájárulok.", version: "v10", privacyUrl: "https://creator.test/privacy" },
  successMessage: "Megkaptuk.",
  retentionDays: 30
};

function makeDb({ published = true, targetSite = DEFAULT_SITE_ID } = {}) {
  const siteId = targetSite;
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys=ON;");
  db.exec(`
    CREATE TABLE sites(id TEXT PRIMARY KEY,slug TEXT UNIQUE,name TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'active');
    CREATE TABLE audit_log(entity_id TEXT,action TEXT);
    CREATE TABLE site_domains(hostname TEXT,site_id TEXT,status TEXT,verified_at TEXT);
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT NOT NULL,display_name TEXT NOT NULL,role TEXT NOT NULL,is_active INTEGER NOT NULL);
    CREATE TABLE pages(id TEXT PRIMARY KEY,site_id TEXT NOT NULL,is_published INTEGER NOT NULL DEFAULT 0,archived_at TEXT,
      published_revision_id TEXT,published_content_json TEXT);
    CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL UNIQUE,applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    INSERT INTO sites(id,name) VALUES('${siteId}','SANCI9517');
  `);
  db.exec(formsMigration);
  db.prepare(`INSERT INTO forms(id,site_id,name,status,current_version,published_version,retention_days)
      VALUES(?,?,?,'published',1,NULL,30)`)
    .run(formId, siteId, "Kapcsolat");
  db.prepare("INSERT INTO form_revisions(site_id,form_id,version,definition_json) VALUES(?,?,1,?)")
    .run(siteId, formId, JSON.stringify(definition));
  if (published) {
    db.prepare("UPDATE forms SET published_version=1 WHERE id=? AND site_id=?").run(formId, siteId);
    const content = { pages: { [pageId]: { nodes: { contact: {
      type: "form", props: { formId, formBindingVersion: 1 }
    } } } } };
    db.prepare(`INSERT INTO pages(id,site_id,is_published,published_revision_id,published_content_json)
      VALUES(?,?,1,?,?)`).run(pageId, siteId, pageRevisionId, JSON.stringify(content));
  } else {
    db.prepare("INSERT INTO pages(id,site_id,is_published,published_revision_id,published_content_json) VALUES(?,?,0,NULL,NULL)")
      .run(pageId, siteId);
  }
  db.exec(uploadsMigration);
  db.prepare("INSERT INTO d1_migrations(name) VALUES('0033_forms_submission_uploads.sql')").run();

  const binding = {
    afterSubmissionRead: null,
    beforeBatch: null,
    beforeRun: null,
    beforeDiscard: null,
    beforeCurrentRead: null,
    prepare(query) {
      const statement = db.prepare(query);
      let values = [];
      const prepared = {
        bind(...args) { values = args; return prepared; },
        async first() {
          if (query.startsWith("SELECT 1 AS active WHERE") && binding.beforeCurrentRead) { const race=binding.beforeCurrentRead;binding.beforeCurrentRead=null;race(); }
          if (query.startsWith("UPDATE form_submission_uploads SET expires_at=CURRENT_TIMESTAMP") && binding.beforeDiscard) {
            const race = binding.beforeDiscard; binding.beforeDiscard = null; race();
          }
          const result = statement.get(...values) ?? null;
          if (query.startsWith("SELECT id,object_key,token_hash FROM form_submission_uploads") && binding.beforeDiscard) {
            const race = binding.beforeDiscard; binding.beforeDiscard = null; race();
          }
          if (!result && query.includes("FROM form_submissions WHERE id=? LIMIT 1") && binding.afterSubmissionRead) {
            const race = binding.afterSubmissionRead;
            binding.afterSubmissionRead = null;
            race(values[0]);
          }
          return result;
        },
        async all() { return { results: statement.all(...values) }; },
        async run() {
          if (query.startsWith("INSERT INTO form_submission_uploads") && binding.beforeRun) {
            const race = binding.beforeRun; binding.beforeRun = null; race();
          }
          const result = statement.run(...values); return { meta: { changes: Number(result.changes) } };
        },
        _runForTest() { const result = statement.run(...values); return { meta: { changes: Number(result.changes) } }; }
      };
      return prepared;
    },
    async batch(statements) {
      if (binding.beforeBatch) {
        const race = binding.beforeBatch;
        binding.beforeBatch = null;
        race();
      }
      return statements.map(statement => statement._runForTest());
    }
  };
  return { db, binding };
}

function pngBytes() {
  const bytes = new Uint8Array(33);
  bytes.set([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82]);
  bytes.set([0,0,0,1,0,0,0,1,8,6], 16);
  return bytes;
}

function uploadRequest(file, { origin = "https://creator.test", form = formId, page = pageId, field = "attachment", loadedVersion = 1 } = {}) {
  const url = new URL("https://creator.test/api/public/forms/uploads");
  url.searchParams.set("formId", form);
  url.searchParams.set("pageId", page);
  url.searchParams.set("fieldId", field);
  const body = new FormData();
  body.append("file", new File([file.bytes], file.name, { type: file.type }));
  return new Request(url, { method: "POST", headers: { Origin: origin, "CF-Connecting-IP": "203.0.113.99", ...(loadedVersion===null?{}:{"X-Form-Version":String(loadedVersion)}) }, body });
}

function discardRequest(data, { token = data.uploadToken, form = formId, page = pageId, field = "attachment" } = {}) {
  const url = new URL("https://creator.test/api/public/forms/uploads");
  url.search = new URLSearchParams({formId:form,pageId:page,fieldId:field,uploadId:data.uploadId}).toString();
  return new Request(url, { method: "DELETE", headers: { Origin:"https://creator.test", "X-Form-Upload-Token":token } });
}

function uploadEnv(binding, bucket = new Map(), { failPut = false, failDelete = false } = {}) {
  const events = [];
  return {
    events,
    env: {
      DB: binding,
      SESSION_SECRET: "a-test-only-hmac-secret-long-enough",
      MEDIA: {
        async put(key, value, options) { events.push(["put", key]); if (failPut) throw new Error("R2 unavailable"); bucket.set(key, { bytes: value, options }); },
        async delete(key) { events.push(["delete", key]); if (failDelete) throw new Error("R2 unavailable"); bucket.delete(key); },
        async get(key) { const object = bucket.get(key); return object ? { body: new Response(object.bytes).body, size: object.bytes.byteLength } : null; }
      }
    }
  };
}

function jsonRequest({ uploads, values, key = crypto.randomUUID(), loadedVersion=1 }) {
  return new Request(`https://creator.test/api/public/forms?formId=${formId}&pageId=${pageId}`, {
    method: "POST",
    headers: {
      Origin: "https://creator.test", "CF-Connecting-IP": "203.0.113.99",
      "Content-Type": "application/json", "Idempotency-Key": key, ...(loadedVersion===null?{}:{"X-Form-Version":String(loadedVersion)})
    },
    body: JSON.stringify({ values: values || { email: "creator@example.com", message: "Szia", attachment: [uploads[0].uploadId] },
      uploads, consentAccepted: true })
  });
}

function commitWinningUploadSubmission(db, key, uploadId) {
  const rawBody = {
    values: { email: "creator@example.com", message: "Szia", attachment: [uploadId] },
    uploads: [{ fieldId: "attachment", uploadId, uploadToken: "not-needed-after-the-winning-commit" }],
    consentAccepted: true
  };
  const normalized = normalizeFormSubmission(normalizeFormDefinition(definition).value, rawBody);
  assert.equal(normalized.ok, true);
  db.prepare(`INSERT INTO form_submissions
    (id,site_id,form_id,form_version,page_id,page_revision_id,values_json,consent_text,consent_version,consent_accepted_at,expires_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,datetime('now','+30 days'))`)
    .run(key, siteId, formId, 1, pageId, pageRevisionId, JSON.stringify(normalized.value.values),
      definition.consent.text, definition.consent.version, new Date().toISOString());
  db.prepare(`UPDATE form_submission_uploads SET submission_id=?,
    expires_at=(SELECT expires_at FROM form_submissions WHERE id=?) WHERE id=?`)
    .run(key, key, uploadId);
  return db.prepare("SELECT * FROM form_submissions WHERE id=?").get(key);
}

test("public upload accepts only the exact published file field and stores a private object with a hashed token", async t => {
  const { db, binding } = makeDb();
  t.after(() => db.close());
  const objects = new Map();
  const { env, events } = uploadEnv(binding, objects);
  const response = await publicFormUploadRoute(uploadRequest({ bytes: pngBytes(), name: "../önéletrajz.png", type: "image/png" }), env, siteId);
  assert.equal(response.status, 200);
  const data = (await response.json()).data;
  assert.match(data.uploadId, /^[0-9a-f-]{36}$/);
  assert.match(data.uploadToken, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(data.displayName, "önéletrajz.png");
  assert.equal(data.mimeType, "image/png");
  const row = db.prepare("SELECT * FROM form_submission_uploads WHERE id=?").get(data.uploadId);
  assert.equal(row.site_id, siteId);
  assert.equal(row.form_version, 1);
  assert.equal(row.page_revision_id, pageRevisionId);
  assert.equal(row.field_id, "attachment");
  assert.equal(row.object_key, `form-uploads/${data.uploadId}`);
  assert.equal(row.submission_id, null);
  assert.notEqual(row.token_hash, data.uploadToken);
  assert.equal(row.token_hash.length, 64);
  assert.deepEqual(events, [["put", row.object_key]]);
  assert.equal(objects.get(row.object_key).options.httpMetadata.contentType, "image/png");
  assert.equal(db.prepare("SELECT attempts FROM form_submission_rate_limits").get().attempts, 1);
});

test("origin, published revision, file type and bounded body checks fail before R2 writes", async t => {
  const { db, binding } = makeDb();
  t.after(() => db.close());
  const { env, events } = uploadEnv(binding);
  const wrongOrigin = await publicFormUploadRoute(uploadRequest({ bytes: pngBytes(), name: "x.png", type: "image/png" }, { origin: "https://attacker.test" }), env, siteId);
  assert.equal(wrongOrigin.status, 403);
  for (const loadedVersion of [null, 2]) {
    const stale = await publicFormUploadRoute(uploadRequest({ bytes:pngBytes(), name:"stale.png", type:"image/png" },{loadedVersion}),env,siteId);
    assert.equal(stale.status,409);
    assert.equal((await stale.json()).error.code,"FORM_PUBLICATION_CHANGED");
  }
  const hiddenField = await publicFormUploadRoute(uploadRequest({ bytes: pngBytes(), name: "x.png", type: "image/png" }, { field: "email" }), env, siteId);
  assert.equal(hiddenField.status, 404);
  const mismatch = await publicFormUploadRoute(uploadRequest({ bytes: pngBytes(), name: "x.pdf", type: "application/pdf" }), env, siteId);
  assert.equal(mismatch.status, 400);
  const missingSignature = await publicFormUploadRoute(uploadRequest({ bytes: new Uint8Array([1,2,3]), name: "x.png", type: "image/png" }), env, siteId);
  assert.equal(missingSignature.status, 400);
  const unpublished = makeDb({ published: false });
  t.after(() => unpublished.db.close());
  const unavailable = await publicFormUploadRoute(uploadRequest({ bytes: pngBytes(), name: "x.png", type: "image/png" }), uploadEnv(unpublished.binding).env, siteId);
  assert.equal(unavailable.status, 404);
  assert.deepEqual(events, []);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submission_uploads").get().n, 0);
});

test("R2 write failures never return an accepted token and leave bounded cleanup metadata", async t => {
  const { db, binding } = makeDb();
  t.after(() => db.close());
  const { env } = uploadEnv(binding, new Map(), { failPut: true });
  const response = await publicFormUploadRoute(uploadRequest({ bytes: pngBytes(), name: "x.png", type: "image/png" }), env, siteId);
  assert.equal(response.status, 503);
  assert.equal((await response.json()).data, undefined);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submission_uploads").get().n, 1,
    "an ambiguous put keeps bounded cleanup metadata for a possibly-created object");
  const row = db.prepare("SELECT id,submission_id,expires_at FROM form_submission_uploads").get();
  assert.ok(row.id);
  assert.equal(row.submission_id, null);
  assert.ok(Date.parse(row.expires_at) > Date.now());
});

test("only the same-origin bearer token can discard its own pending object", async t => {
  const { db, binding } = makeDb();
  t.after(() => db.close());
  const objects = new Map();
  const { env, events } = uploadEnv(binding, objects);
  const uploaded = await publicFormUploadRoute(uploadRequest({ bytes: pngBytes(), name: "x.png", type: "image/png" }), env, siteId);
  const data = (await uploaded.json()).data;
  const makeDiscard = ({ token = data.uploadToken, origin = "https://creator.test", field = "attachment" } = {}) => {
    const url = new URL("https://creator.test/api/public/forms/uploads");
    url.searchParams.set("formId", formId); url.searchParams.set("pageId", pageId);
    url.searchParams.set("fieldId", field); url.searchParams.set("uploadId", data.uploadId);
    return new Request(url, { method: "DELETE", headers: { Origin: origin, "X-Form-Upload-Token": token } });
  };
  assert.equal((await publicFormUploadRoute(makeDiscard({ token: "x" }), env, siteId)).status, 400);
  assert.equal((await publicFormUploadRoute(makeDiscard({ origin: "https://attacker.test" }), env, siteId)).status, 403);
  assert.equal((await publicFormUploadRoute(makeDiscard({ field: "other" }), env, siteId)).status, 404);
  const discarded = await publicFormUploadRoute(makeDiscard(), env, siteId);
  assert.equal(discarded.status, 200);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submission_uploads").get().n, 0);
  assert.equal(objects.size, 0);
  assert.equal(events.at(-1)[0], "delete");
});

test("a published revision change during upload creation never returns a stale bearer token", async t => {
  for (const stage of ["before-metadata", "during-r2"]) await t.test(stage, async t => {
    const { db, binding } = makeDb();
    t.after(() => db.close());
    const objects = new Map();
    const { env, events } = uploadEnv(binding, objects);
    const revoke = () => db.prepare("UPDATE pages SET is_published=0 WHERE id=?").run(pageId);
    if (stage === "before-metadata") binding.beforeRun = revoke;
    else {
      const put = env.MEDIA.put;
      env.MEDIA.put = async (...args) => { await put(...args); revoke(); };
    }
    const result = await publicFormUploadRoute(uploadRequest({ bytes:pngBytes(), name:"race.png", type:"image/png" }), env, siteId);
    assert.equal(result.status, 409);
    const payload = await result.json();
    assert.equal(payload.error.code, "FORM_PUBLICATION_CHANGED");
    assert.equal(payload.data, undefined);
    const count = stage === "before-metadata" ? 0 : 1;
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submission_uploads").get().n, count);
    assert.equal(objects.size, count);
    assert.equal(events.filter(([kind])=>kind==="put").length, count);
    assert.equal(events.some(([kind])=>kind==="delete"), false, "stale uploads are left for expiry cleanup rather than an unsafe delete");
  });
});

test("a withdrawn page cannot accept an uploaded file while the submission batch is pending", async t => {
  const { db, binding } = makeDb();
  t.after(() => db.close());
  const objects = new Map();
  const { env } = uploadEnv(binding, objects);
  const response = await publicFormUploadRoute(uploadRequest({bytes:pngBytes(),name:"pending.png",type:"image/png"}),env,siteId);
  assert.equal(response.status,200);
  const data = (await response.json()).data;
  const reference = {fieldId:"attachment",uploadId:data.uploadId,uploadToken:data.uploadToken};
  binding.beforeBatch = () => db.prepare("UPDATE pages SET published_content_json='{}' WHERE id=?").run(pageId);
  const result = await publicFormRoute(jsonRequest({uploads:[reference]}),env,siteId);
  assert.equal(result.status,409);
  assert.equal((await result.json()).error.code,"FORM_PUBLICATION_CHANGED");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n,0);
  assert.equal(db.prepare("SELECT attempts FROM form_submission_rate_limits").get().attempts,1,"stale submission does not spend the remaining rate budget");
  assert.equal(db.prepare("SELECT submission_id FROM form_submission_uploads WHERE id=?").get(data.uploadId).submission_id,null);
  assert.equal(objects.size,1);
});

test("discard and submission claim the pending file atomically and never delete a winning attachment", async t => {
  for(const winner of ["submission", "discard"]) await t.test(winner, async t => {
    const { db, binding } = makeDb();
    t.after(() => db.close());
    const objects = new Map();
    const { env, events } = uploadEnv(binding, objects);
    const response = await publicFormUploadRoute(uploadRequest({bytes:pngBytes(),name:"race.png",type:"image/png"}),env,siteId);
    const data = (await response.json()).data;
    const reference = {fieldId:"attachment",uploadId:data.uploadId,uploadToken:data.uploadToken};
    const key = crypto.randomUUID();
    if (winner === "submission") {
      binding.beforeDiscard = () => commitWinningUploadSubmission(db,key,data.uploadId);
      const result = await publicFormUploadRoute(discardRequest(data),env,siteId);
      assert.equal(result.status,404);
      assert.equal(db.prepare("SELECT submission_id FROM form_submission_uploads WHERE id=?").get(data.uploadId).submission_id,key);
      assert.equal(objects.size,1);
      assert.equal(events.some(([kind])=>kind==="delete"),false);
    } else {
      const remove = env.MEDIA.delete;
      env.MEDIA.delete = async objectKey => {
        const competing = await publicFormRoute(jsonRequest({uploads:[reference],key}),env,siteId);
        assert.equal(competing.status,400,"token already expires before R2 deletion starts");
        assert.equal((await competing.json()).error.code,"FORM_UPLOAD_NOT_FOUND");
        assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n,0);
        await remove(objectKey);
      };
      const result = await publicFormUploadRoute(discardRequest(data),env,siteId);
      assert.equal(result.status,200);
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submission_uploads").get().n,0);
      assert.equal(objects.size,0);
    }
  });
});

test("failed discard keeps an invalidated cleanup row, and legacy same-day ISO expiries cannot submit", async t => {
  const { db, binding } = makeDb();
  t.after(() => db.close());
  const objects = new Map();
  const { env } = uploadEnv(binding, objects);
  const response = await publicFormUploadRoute(uploadRequest({bytes:pngBytes(),name:"retry.png",type:"image/png"}),env,siteId);
  const data = (await response.json()).data;
  const reference = {fieldId:"attachment",uploadId:data.uploadId,uploadToken:data.uploadToken};
  const remove = env.MEDIA.delete;
  env.MEDIA.delete = async()=>{throw new Error("R2 outage");};
  assert.equal((await publicFormUploadRoute(discardRequest(data),env,siteId)).status,503);
  assert.equal(db.prepare("SELECT datetime(expires_at)<=CURRENT_TIMESTAMP AS expired FROM form_submission_uploads WHERE id=?").get(data.uploadId).expired,1);
  assert.equal(objects.size,1);
  assert.equal((await publicFormRoute(jsonRequest({uploads:[reference]}),env,siteId)).status,400);
  // The earlier route stored ISO strings: lexical comparisons considered a
  // same-day T-separated time to be later than SQLite's space-separated now.
  db.prepare("UPDATE form_submission_uploads SET expires_at=strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 second') WHERE id=?").run(data.uploadId);
  assert.equal((await publicFormRoute(jsonRequest({uploads:[reference]}),env,siteId)).status,400);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n,0);
  env.MEDIA.delete = remove;
  assert.equal((await publicFormUploadRoute(discardRequest(data),env,siteId)).status,200,"same bearer safely retries failed cleanup");
  assert.equal(objects.size,0);
});

test("submission binds the pending upload token and immutable published page/form revision atomically", async t => {
  const { db, binding } = makeDb();
  t.after(() => db.close());
  const objects = new Map();
  const { env } = uploadEnv(binding, objects);
  const uploaded = await publicFormUploadRoute(uploadRequest({ bytes: pngBytes(), name: "x.png", type: "image/png" }), env, siteId);
  const data = (await uploaded.json()).data;
  const reference = { fieldId: "attachment", uploadId: data.uploadId, uploadToken: data.uploadToken };
  const idempotencyKey = crypto.randomUUID();
  const body = () => jsonRequest({ uploads: [reference], key: idempotencyKey });
  const result = await publicFormRoute(body(), env, siteId);
  assert.equal(result.status, 200, await result.clone().text());
  const submission = db.prepare("SELECT id,form_version,page_id,page_revision_id,values_json,expires_at FROM form_submissions").get();
  const attachment = db.prepare("SELECT submission_id,expires_at,token_hash FROM form_submission_uploads WHERE id=?").get(data.uploadId);
  assert.equal(submission.form_version, 1);
  assert.equal(submission.page_revision_id, pageRevisionId);
  assert.deepEqual(JSON.parse(submission.values_json).attachment, [data.uploadId]);
  assert.equal(attachment.submission_id, submission.id);
  assert.equal(attachment.expires_at, submission.expires_at);
  assert.notEqual(JSON.stringify(submission), JSON.stringify(reference));
  assert.equal(await objects.get(`form-uploads/${data.uploadId}`).bytes.byteLength, 33);

  const replay = await publicFormRoute(body(), env, siteId);
  assert.equal(replay.status, 200, "the same idempotency key replays the single accepted submission");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n, 1);
  const forged = await publicFormRoute(jsonRequest({ uploads: [{ ...reference, uploadToken: "A".repeat(43) }], key: crypto.randomUUID() }), env, siteId);
  assert.equal(forged.status, 400);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n, 1);
});

test("same-key upload retry replays success when the winning submission consumes the upload after the first key lookup", async t => {
  const { db, binding } = makeDb();
  t.after(() => db.close());
  const { env } = uploadEnv(binding, new Map());
  const uploaded = await publicFormUploadRoute(
    uploadRequest({ bytes: pngBytes(), name: "x.png", type: "image/png" }), env, siteId);
  assert.equal(uploaded.status, 200);
  const data = (await uploaded.json()).data;
  const reference = { fieldId: "attachment", uploadId: data.uploadId, uploadToken: data.uploadToken };
  const key = crypto.randomUUID();
  const rateLimitRowsBeforeRetry = db.prepare("SELECT COUNT(*) AS n FROM form_submission_rate_limits").get().n;
  let committedWinner;
  binding.afterSubmissionRead = readKey => {
    assert.equal(readKey, key);
    committedWinner = commitWinningUploadSubmission(db, key, data.uploadId);
  };

  const retry = await publicFormRoute(jsonRequest({ uploads: [reference], values: {
    email: "creator@example.com", message: "Szia", attachment: [data.uploadId]
  }, key }), env, siteId);
  assert.equal(retry.status, 200, "an identical retry must win over the upload's newly consumed state");
  assert.deepEqual(await retry.json(), { ok: true, data: { submitted: true, message: definition.successMessage } });
  assert.deepEqual(db.prepare("SELECT * FROM form_submissions WHERE id=?").get(key), committedWinner,
    "the competing accepted row is returned idempotently and stays unchanged");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submission_rate_limits").get().n, rateLimitRowsBeforeRetry,
    "the concurrent replay must not consume another rate-limit attempt");
  assert.equal(db.prepare("SELECT submission_id FROM form_submission_uploads WHERE id=?").get(data.uploadId).submission_id, key);
});

test("same-key upload retry replays success when the winning submission consumes the upload before its atomic batch", async t => {
  const { db, binding } = makeDb();
  t.after(() => db.close());
  const { env } = uploadEnv(binding, new Map());
  const uploaded = await publicFormUploadRoute(
    uploadRequest({ bytes: pngBytes(), name: "x.png", type: "image/png" }), env, siteId);
  assert.equal(uploaded.status, 200);
  const data = (await uploaded.json()).data;
  const reference = { fieldId: "attachment", uploadId: data.uploadId, uploadToken: data.uploadToken };
  const key = crypto.randomUUID();
  const rateLimitRowsBeforeRetry = db.prepare("SELECT COUNT(*) AS n FROM form_submission_rate_limits").get().n;
  let committedWinner;
  binding.afterSubmissionRead = readKey => { assert.equal(readKey, key); };
  binding.beforeBatch = () => { committedWinner = commitWinningUploadSubmission(db, key, data.uploadId); };

  const retry = await publicFormRoute(jsonRequest({ uploads: [reference], key }), env, siteId);
  assert.equal(retry.status, 200, "the idempotency row must be rechecked after a pending upload is claimed");
  assert.deepEqual(await retry.json(), { ok: true, data: { submitted: true, message: definition.successMessage } });
  assert.deepEqual(db.prepare("SELECT * FROM form_submissions WHERE id=?").get(key), committedWinner);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submission_rate_limits").get().n, rateLimitRowsBeforeRetry);
});

test("revoked page binding closes public Form and upload routes until explicit republish, and stale uploads cannot cross revisions", async t => {
  const { db, binding } = makeDb();
  t.after(() => db.close());
  const objects = new Map();
  const { env, events } = uploadEnv(binding, objects);
  const getRequest = () => new Request(`https://creator.test/api/public/forms?formId=${formId}&pageId=${pageId}`);

  assert.equal((await publicFormRoute(getRequest(), env, siteId)).status, 200,
    "the exact published page binding initially exposes its Form");
  const originalUpload = await publicFormUploadRoute(
    uploadRequest({ bytes: pngBytes(), name: "original.png", type: "image/png" }), env, siteId);
  assert.equal(originalUpload.status, 200);
  const originalData = (await originalUpload.json()).data;
  const originalReference = { fieldId: "attachment", uploadId: originalData.uploadId, uploadToken: originalData.uploadToken };
  assert.equal(events.filter(([kind]) => kind === "put").length, 1);

  const unboundContent = { pages: { [pageId]: { nodes: {} } } };
  db.prepare("UPDATE pages SET published_revision_id=?,published_content_json=? WHERE id=? AND site_id=?")
    .run("page-revision-v11-unbound", JSON.stringify(unboundContent), pageId, siteId);
  assert.equal((await publicFormRoute(getRequest(), env, siteId)).status, 404,
    "a published snapshot without the Form binding must fail closed");
  assert.equal((await publicFormUploadRoute(
    uploadRequest({ bytes: pngBytes(), name: "revoked.png", type: "image/png" }), env, siteId)).status, 404,
  "a revoked page binding cannot mint another private upload");
  const revokedSubmit = await publicFormRoute(jsonRequest({ uploads: [originalReference] }), env, siteId);
  assert.equal(revokedSubmit.status, 404,
    "submission must re-check the currently published page binding rather than trusting an earlier upload");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submission_uploads").get().n, 1,
    "revocation does not mutate or delete the bounded pending upload metadata");
  assert.equal(events.filter(([kind]) => kind === "put").length, 1,
    "revoked routes perform no additional R2 writes");
  assert.equal(events.some(([kind]) => kind === "delete"), false,
    "revocation never performs an implicit R2 deletion");

  const reboundContent = { pages: { [pageId]: { nodes: { contact: {
    type: "form", props: { formId, formBindingVersion: 1 }
  } } } } };
  db.prepare("UPDATE pages SET published_revision_id=?,published_content_json=? WHERE id=? AND site_id=?")
    .run("page-revision-v12-republished", JSON.stringify(reboundContent), pageId, siteId);
  assert.equal((await publicFormRoute(getRequest(), env, siteId)).status, 200,
    "the explicit newly published revision restores only its current binding");
  db.prepare("UPDATE forms SET status='draft' WHERE id=? AND site_id=?").run(formId, siteId);
  assert.equal((await publicFormRoute(getRequest(), env, siteId)).status, 404,
    "unpublishing the bound Form revokes public reads without changing its saved revision");
  assert.equal((await publicFormUploadRoute(
    uploadRequest({ bytes: pngBytes(), name: "unpublished.png", type: "image/png" }), env, siteId)).status, 404,
  "an unpublished Form cannot mint another private upload");
  const unpublishedSubmit = await publicFormRoute(jsonRequest({ uploads: [originalReference] }), env, siteId);
  assert.equal(unpublishedSubmit.status, 404, "an unpublished Form cannot accept an in-flight browser submission");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n, 0);
  assert.equal(events.filter(([kind]) => kind === "put").length, 1);
  db.prepare("UPDATE forms SET status='published' WHERE id=? AND site_id=?").run(formId, siteId);

  const staleReference = originalReference;
  const staleSubmit = await publicFormRoute(jsonRequest({ uploads: [staleReference] }), env, siteId);
  assert.equal(staleSubmit.status, 400, "an upload from the revoked page revision cannot cross into the new publication");
  assert.equal((await staleSubmit.json()).error.code, "FORM_UPLOAD_NOT_FOUND");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n, 0);

  const currentUpload = await publicFormUploadRoute(
    uploadRequest({ bytes: pngBytes(), name: "current.png", type: "image/png" }), env, siteId);
  assert.equal(currentUpload.status, 200);
  const currentData = (await currentUpload.json()).data;
  const currentReference = { fieldId: "attachment", uploadId: currentData.uploadId, uploadToken: currentData.uploadToken };
  assert.equal(db.prepare("SELECT page_revision_id FROM form_submission_uploads WHERE id=?")
    .get(currentReference.uploadId).page_revision_id, "page-revision-v12-republished");
  const accepted = await publicFormRoute(jsonRequest({ uploads: [currentReference] }), env, siteId);
  assert.equal(accepted.status, 200, await accepted.clone().text());
  const submission = db.prepare("SELECT page_revision_id,values_json FROM form_submissions").get();
  assert.equal(submission.page_revision_id, "page-revision-v12-republished");
  assert.deepEqual(JSON.parse(submission.values_json).attachment, [currentReference.uploadId]);
  assert.deepEqual(events.filter(([kind]) => kind === "put").map(([kind, key]) => kind), ["put", "put"]);
  assert.equal(events.some(([kind]) => kind === "delete"), false);
});

test("Creator slug and verified platform host are fenced at the exact public Form read, submission and private upload boundary",async t=>{
 const creator='creator_fixture',slug='fixture',origin='https://creator.test',path=origin+'/creator/'+slug;
 const setup=()=>{
  const {db,binding}=makeDb({targetSite:creator});
  db.prepare('UPDATE sites SET slug=? WHERE id=?').run(slug,creator);
  db.prepare("INSERT INTO sites(id,slug,name) VALUES(?,'platform','Platform')").run(DEFAULT_SITE_ID);
  db.prepare("INSERT INTO audit_log VALUES(?,'creator.register')").run(creator);
  db.prepare("INSERT INTO site_domains VALUES('creator.test',?,'verified',CURRENT_TIMESTAMP)").run(DEFAULT_SITE_ID);
  const objects=new Map(),{env,events}=uploadEnv(binding,objects);
  Object.assign(env,{CREATOR_SIGNUP_ORIGIN:origin,SITE_HOST_BINDINGS:JSON.stringify({'creator.test':DEFAULT_SITE_ID}),SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled'});
  const request=(source,isUpload=false)=>{
   const url=new URL(source.url);return new Request(path+(isUpload?'/published-form-uploads':'/published-forms')+url.search,source);
  };
  const uploadSource=()=>uploadRequest({bytes:pngBytes(),name:'race.png',type:'image/png'});
  const upload=()=>{const req=request(uploadSource(),true);const scope=creatorFormScope(req,env,creator,slug,true);assert.ok(scope);return publicFormUploadRoute(req,env,creator,scope);};
  const move=()=>db.prepare('UPDATE sites SET slug=? WHERE id=?').run('moved',creator);
  return {db,binding,env,objects,events,request,upload,move};
 };
 await t.test("GET final SELECT rejects a remapped slug or withdrawn platform domain",async t=>{
  for(const revoke of ['slug','host','registration']){
   const {db,binding,env,move}=setup();t.after(()=>db.close());
   const req=new Request(path+'/published-forms?formId='+formId+'&pageId='+pageId);
   const scope=creatorFormScope(req,env,creator,slug,false);assert.ok(scope);
   for(const suffix of ['&formId='+formId,'&siteId='+creator,'&ignored=1'])assert.equal(creatorFormScope(new Request(req.url+suffix),env,creator,slug,false),null);
   assert.equal(creatorFormScope(new Request(req.url.replace('https://','http://')),env,creator,slug,false),null);
   assert.equal((await publicFormRoute(req,env,creator,scope)).status,200);
   binding.beforeCurrentRead=revoke==='slug'?move:revoke==='host'?()=>db.prepare("UPDATE site_domains SET status='pending'").run():()=>db.prepare("DELETE FROM audit_log").run();
   assert.equal((await publicFormRoute(req,env,creator,scope)).status,404);
  }
 });
 await t.test("renaming at submission batch cannot charge or attach a pending upload",async t=>{
  const {db,binding,env,objects,upload,request,move}=setup();t.after(()=>db.close());
  const response=await upload();assert.equal(response.status,200);const data=(await response.json()).data;
  const req=request(jsonRequest({uploads:[{fieldId:'attachment',uploadId:data.uploadId,uploadToken:data.uploadToken}]}));
  const scope=creatorFormScope(req,env,creator,slug,false);assert.ok(scope);binding.beforeBatch=move;
  const result=await publicFormRoute(req,env,creator,scope);assert.equal(result.status,409);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM form_submissions').get().n,0);
  assert.equal(db.prepare('SELECT submission_id FROM form_submission_uploads').get().submission_id,null);
  assert.equal(db.prepare('SELECT attempts FROM form_submission_rate_limits').get().attempts,1);
  assert.equal(objects.size,1);
 });
 await t.test("remapping before metadata or during R2 never returns a stale bearer",async t=>{
  for(const stage of ['metadata','r2']){
   const {db,binding,env,upload,move,objects}=setup();t.after(()=>db.close());
   if(stage==='metadata')binding.beforeRun=move;else{const put=env.MEDIA.put;env.MEDIA.put=async(...args)=>{await put(...args);move()};}
   const response=await upload();assert.equal(response.status,409);assert.equal((await response.json()).data,undefined);
   const count=stage==='metadata'?0:1;assert.equal(objects.size,count);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM form_submission_uploads').get().n,count);
  }
 });
 await t.test("a stale registered-path discard cannot invalidate or delete the pending object",async t=>{
  const {db,binding,env,request,upload,objects,events,move}=setup();t.after(()=>db.close());
  const response=await upload();assert.equal(response.status,200);const data=(await response.json()).data;
  const req=request(discardRequest(data),true),scope=creatorFormScope(req,env,creator,slug,true);assert.ok(scope);
  const before=db.prepare('SELECT expires_at FROM form_submission_uploads').get().expires_at;binding.beforeDiscard=move;
  assert.equal((await publicFormUploadRoute(req,env,creator,scope)).status,404);
  assert.equal(db.prepare('SELECT expires_at FROM form_submission_uploads').get().expires_at,before);
  assert.equal(objects.size,1);assert.equal(events.some(([kind])=>kind==='delete'),false);
 });
});
