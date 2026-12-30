import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { adminFormsRoute } from "../src/routes/admin/forms.ts";
import { publicFormRoute } from "../src/routes/public/forms.ts";
import { hashSessionToken } from "../src/core/auth/session.ts";
import { DEFAULT_SITE_ID } from "../src/core/site-context.ts";

const migration = readFileSync(new URL("../scripts/pending/0032_forms_service.sql", import.meta.url), "utf8");
const uploadsMigration = readFileSync(new URL("../scripts/pending/0033_forms_submission_uploads.sql", import.meta.url), "utf8");
const siteId = DEFAULT_SITE_ID;
const formId = "11111111-1111-4111-8111-111111111111";
const pageId = "22222222-2222-4222-8222-222222222222";
const editorToken = "forms-editor-session";
const adminToken = "forms-admin-session";

const definition = (retentionDays = 30, versionName = "contact-v1") => ({
  schemaVersion: 1,
  name: versionName,
  fields: [
    { id: "email", type: "email", label: "E-mail", required: true, maxLength: 254 },
    { id: "message", type: "textarea", label: "Üzenet", required: true, maxLength: 2_000 },
    { id: "viewers", type: "number", label: "Nézőszám", required: false }
  ],
  consent: { text: "Az üzenet kezeléséhez hozzájárulok.", version: versionName, privacyUrl: "https://creator.test/privacy" },
  successMessage: "Köszönöm, megkaptuk.",
  retentionDays
});

function makeDb({ applyUploadsMigration = true } = {}) {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys=ON;");
  db.exec(`
    CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'active');
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT NOT NULL,display_name TEXT NOT NULL,role TEXT NOT NULL,is_active INTEGER NOT NULL);
    CREATE TABLE sessions(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,token_hash TEXT NOT NULL,expires_at TEXT NOT NULL);
    CREATE TABLE site_memberships(site_id TEXT NOT NULL,user_id TEXT NOT NULL,role TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'active',PRIMARY KEY(site_id,user_id));
    CREATE TABLE pages(id TEXT PRIMARY KEY,site_id TEXT NOT NULL,is_published INTEGER NOT NULL DEFAULT 0,archived_at TEXT,
      published_revision_id TEXT,published_content_json TEXT);
    CREATE TABLE audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT NOT NULL,entity_type TEXT NOT NULL,entity_id TEXT,metadata_json TEXT NOT NULL);
    CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL UNIQUE,applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    INSERT INTO sites(id,name) VALUES ('site-default','SANCI9517');
    INSERT INTO users(id,email,display_name,role,is_active) VALUES
      ('editor','editor@example.test','Editor','editor',1),('admin','admin@example.test','Admin','admin',1);
    INSERT INTO site_memberships(site_id,user_id,role,status) VALUES
      ('site-default','editor','editor','active'),('site-default','admin','admin','active');
  `);
  db.exec(migration);
  if (applyUploadsMigration) {
    db.exec(uploadsMigration);
    db.prepare("INSERT INTO d1_migrations(name) VALUES(?)").run("0033_forms_submission_uploads.sql");
  }
  const binding = {
    afterVersionRead: null,
    afterSubmissionRead: null,
    afterSubmissionExportRead: null,
    afterHistoryRead: null,
    beforeBatch: null,
    prepare(query) {
      const statement = db.prepare(query);
      let args = [];
      const bound = {
        bind(...values) { args = values; return bound; },
        async first() {
          const result = statement.get(...args) ?? null;
          if (!result && query.includes("FROM form_submissions WHERE id=? LIMIT 1") && binding.afterSubmissionRead) {
            const race = binding.afterSubmissionRead;
            binding.afterSubmissionRead = null;
            race(args[0]);
          }
          if ((query.includes("SELECT current_version AS version,status FROM forms") ||
              query.includes("SELECT f.current_version AS version,f.status,r.definition_json AS definitionJson")) && binding.afterVersionRead) {
            const race = binding.afterVersionRead;
            binding.afterVersionRead = null;
            race();
          }
          return result;
        },
        async all() {
          const results = statement.all(...args);
          if (query.includes("s.form_version AS formVersion") && binding.afterSubmissionExportRead) {
            const race = binding.afterSubmissionExportRead;
            binding.afterSubmissionExportRead = null;
            race();
          }
          if (query.includes("r.version AS revision,r.created_at AS createdAt") && binding.afterHistoryRead) {
            const race = binding.afterHistoryRead;
            binding.afterHistoryRead = null;
            race();
          }
          return { results };
        },
        async run() { const result = statement.run(...args); return { meta: { changes: Number(result.changes) } }; },
        _runForTest() { const result = statement.run(...args); return { meta: { changes: Number(result.changes) } }; }
      };
      return bound;
    },
    async batch(statements) {
      const race = binding.beforeBatch;
      binding.beforeBatch = null;
      if (race) race();
      const results = [];
      for (const statement of statements) {
        // D1 batches execute statements in order. The test adapter uses the
        // same SQLite connection so conditional `changes()` guards are real.
        results.push(statement._runForTest());
      }
      return results;
    }
  };
  const env = { DB: binding, SESSION_SECRET: "a-test-only-hmac-secret-long-enough", SITE_MEMBERSHIP_ENFORCEMENT: "disabled" };
  return { db, env };
}

async function addSession(db, token, userId) {
  db.prepare("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)")
    .run(crypto.randomUUID(), userId, await hashSessionToken(token), "2999-01-01T00:00:00.000Z");
}

function adminJsonRequest(token, method, body, pathname = "/api/admin/forms") {
  return new Request(`https://creator.test${pathname}`, {
    method,
    headers: { Cookie: `sanci9517_session=${token}`, Origin: "https://creator.test", "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
}

function bindPublishedForm(db, {
  currentRetentionDays = 1, publishedDefinition, draftDefinition,
  boundSiteId = siteId, boundFormId = formId, boundPageId = pageId
} = {}) {
  const published = publishedDefinition ?? definition(30, "published-v1");
  const newerDraft = draftDefinition ?? definition(currentRetentionDays, "draft-v2");
  const pageRevisionId = boundPageId === pageId ? "page-revision-v1" : `page-revision-v1-${boundPageId}`;
  const document = { pages: { [boundPageId]: { nodes: { contact: {
    type: "form", props: { formId: boundFormId, formBindingVersion: 1 }
  } } } } };
  db.prepare("INSERT INTO pages(id,site_id,is_published,published_revision_id,published_content_json) VALUES(?,?,1,?,?)")
    .run(boundPageId, boundSiteId, pageRevisionId, JSON.stringify(document));
  db.prepare(`INSERT INTO forms(id,site_id,name,status,current_version,retention_days)
    VALUES(?,?,?,'published',2,?)`).run(boundFormId, boundSiteId, "Kapcsolat", currentRetentionDays);
  db.prepare("INSERT INTO form_revisions(site_id,form_id,version,definition_json) VALUES(?,?,1,?),(?,?,2,?)")
    .run(boundSiteId, boundFormId, JSON.stringify(published), boundSiteId, boundFormId, JSON.stringify(newerDraft));
  db.prepare("UPDATE forms SET published_version=1 WHERE id=? AND site_id=?").run(boundFormId, boundSiteId);
  return { published, newerDraft };
}

function publicRequest(method, body, {
  origin = "https://creator.test", headers = {}, requestFormId = formId, requestPageId = pageId, loadedVersion = 1
} = {}) {
  const query = new URLSearchParams({ formId: requestFormId, pageId: requestPageId });
  return new Request(`https://creator.test/api/public/forms?${query}`, {
    method,
    headers: { ...(body === undefined ? {} : { "Content-Type": "application/json", Origin: origin, ...(loadedVersion === null ? {} : { "X-Form-Version": String(loadedVersion) }) }), ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
}

function validSubmission(overrides = {}) {
  return { values: { email: "creator@example.test", message: "Szia" }, consentAccepted: true, ...overrides };
}

test("public submission is bound to the published schema and snapshots its consent and retention", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  const { published, newerDraft } = bindPublishedForm(db);
  assert.equal(newerDraft.retentionDays, 1);
  const get = await publicFormRoute(publicRequest("GET"), env, siteId);
  assert.equal(get.status, 200);
  assert.equal((await get.json()).data.version, 1);

  const response = await publicFormRoute(publicRequest("POST", validSubmission({ values: { email: "creator@example.test", message: "Szia", viewers: "125.5" } }), { headers: { "CF-Connecting-IP": "203.0.113.23" } }), env, siteId);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, data: { submitted: true, message: published.successMessage } });
  const row = db.prepare(`SELECT form_version,page_revision_id,values_json,consent_text,consent_version,
      consent_accepted_at,expires_at FROM form_submissions`).get();
  assert.equal(row.form_version, 1);
  assert.equal(row.page_revision_id, "page-revision-v1");
  assert.deepEqual(JSON.parse(row.values_json), { email: "creator@example.test", message: "Szia", viewers: 125.5 });
  assert.equal(row.consent_text, published.consent.text);
  assert.equal(row.consent_version, published.consent.version);
  assert.ok(Number.isFinite(Date.parse(row.consent_accepted_at)));
  // The public expiry follows the immutable published revision (30 days), not
  // the newer draft's one-day preference.
  assert.ok(Date.parse(row.expires_at) > Date.now() + 29 * 86_400_000);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submission_rate_limits").get().n, 1);
  assert.doesNotMatch(JSON.stringify(db.prepare("SELECT client_hash FROM form_submission_rate_limits").get()), /203\.0\.113\.23/);
});

test("the public submission commit rejects withdrawn or replaced publications without charging another tenant", async t => {
  const foreignSiteId = "site-second", foreignFormId = "31111111-1111-4111-8111-111111111111", foreignPageId = "32222222-2222-4222-8222-222222222222";
  const submit = (id = formId, page = pageId) => publicRequest("POST", validSubmission(), {
    requestFormId: id, requestPageId: page, headers: { "CF-Connecting-IP": "203.0.113.53", "Idempotency-Key": crypto.randomUUID() }
  });
  for (const [label, change] of [
    ["page unpublished", db => db.prepare("UPDATE pages SET is_published=0 WHERE id=?").run(pageId)],
    ["page archived", db => db.prepare("UPDATE pages SET archived_at=CURRENT_TIMESTAMP WHERE id=?").run(pageId)],
    ["page republished", db => db.prepare("UPDATE pages SET published_revision_id='page-revision-v2' WHERE id=?").run(pageId)],
    ["binding removed even at same revision", db => db.prepare("UPDATE pages SET published_content_json='{}' WHERE id=?").run(pageId)],
    ["form republished", db => db.prepare("UPDATE forms SET published_version=2 WHERE id=?").run(formId)],
    ["form archived", db => db.prepare("UPDATE forms SET status='archived' WHERE id=?").run(formId)],
    ["site suspended", db => db.prepare("UPDATE sites SET status='suspended' WHERE id=?").run(siteId)]
  ]) await t.test(label, async t => {
    const { db, env } = makeDb();
    t.after(() => db.close());
    bindPublishedForm(db);
    db.prepare("INSERT INTO sites(id,name) VALUES (?,?)").run(foreignSiteId, "Second");
    bindPublishedForm(db, { boundSiteId: foreignSiteId, boundFormId: foreignFormId, boundPageId: foreignPageId });
    assert.equal((await publicFormRoute(submit(foreignFormId, foreignPageId), env, foreignSiteId)).status, 200);
    env.DB.beforeBatch = () => change(db);
    const stale = await publicFormRoute(submit(), env, siteId);
    assert.equal(stale.status, 409);
    assert.equal((await stale.json()).error.code, "FORM_PUBLICATION_CHANGED");
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions WHERE site_id=?").get(siteId).n, 0);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submission_rate_limits WHERE site_id=?").get(siteId).n, 0);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions WHERE site_id=?").get(foreignSiteId).n, 1);
    assert.equal((await publicFormRoute(submit(foreignFormId, foreignPageId), env, foreignSiteId)).status, 200);
    assert.equal((await publicFormRoute(submit(foreignFormId, foreignPageId), env, siteId)).status, 404);
  });
  await t.test("draft-only Save keeps the published revision usable", async t => {
    const { db, env } = makeDb();
    t.after(() => db.close());
    bindPublishedForm(db);
    env.DB.beforeBatch = () => {
      db.prepare("INSERT INTO form_revisions(site_id,form_id,version,definition_json) VALUES(?,?,3,?)")
        .run(siteId, formId, JSON.stringify(definition(5, "draft-v3")));
      db.prepare("UPDATE forms SET current_version=3,name='draft-v3',retention_days=5 WHERE id=?").run(formId);
    };
    const result = await publicFormRoute(submit(), env, siteId);
    assert.equal(result.status, 200);
    assert.deepEqual({ ...db.prepare("SELECT form_version,consent_version FROM form_submissions").get() }, { form_version: 1, consent_version: "published-v1" });
  });
});

test("same idempotency key and payload replays success without a second row or rate-limit attempt", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  bindPublishedForm(db);
  const key = crypto.randomUUID();
  const request = () => publicRequest("POST", validSubmission(), {
    headers: { "CF-Connecting-IP": "203.0.113.41", "Idempotency-Key": key }
  });
  const first = await publicFormRoute(request(), env, siteId);
  const retry = await publicFormRoute(request(), env, siteId);
  assert.equal(first.status, 200);
  assert.deepEqual(await retry.json(), await first.clone().json());
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n, 1);
  assert.equal(db.prepare("SELECT attempts FROM form_submission_rate_limits").get().attempts, 1,
    "a replay is resolved before consuming another public rate-limit attempt");
  assert.equal(db.prepare("SELECT id FROM form_submissions").get().id, key);
});

test("concurrent requests that race on one idempotency key converge on one accepted submission", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  bindPublishedForm(db);
  const key = crypto.randomUUID();
  const request = () => publicRequest("POST", validSubmission(), {
    headers: { "CF-Connecting-IP": "203.0.113.44", "Idempotency-Key": key }
  });
  const responses = await Promise.all([
    publicFormRoute(request(), env, siteId),
    publicFormRoute(request(), env, siteId)
  ]);
  assert.deepEqual(responses.map(response => response.status), [200, 200]);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n, 1);
  assert.equal(db.prepare("SELECT attempts FROM form_submission_rate_limits").get().attempts, 1);
});

test("idempotency keys cannot be reused for different content, while separate keys preserve deliberate duplicate submissions", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  bindPublishedForm(db);
  const firstKey = crypto.randomUUID();
  const headers = key => ({ "CF-Connecting-IP": "203.0.113.42", "Idempotency-Key": key });
  assert.equal((await publicFormRoute(publicRequest("POST", validSubmission(), { headers: headers(firstKey) }), env, siteId)).status, 200);
  const reused = await publicFormRoute(publicRequest("POST", validSubmission({
    values: { email: "creator@example.test", message: "Másik üzenet" }
  }), { headers: headers(firstKey) }), env, siteId);
  assert.equal(reused.status, 409);
  assert.equal((await reused.json()).error.code, "IDEMPOTENCY_KEY_REUSED");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n, 1);

  assert.equal((await publicFormRoute(publicRequest("POST", validSubmission(), { headers: headers(crypto.randomUUID()) }), env, siteId)).status, 200);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n, 2,
    "identical content with a new key remains an intentional new submission");
});

test("idempotency keys are globally unique across forms and sites without disclosing or writing the original submission", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  bindPublishedForm(db);

  const otherSiteId = "site-other";
  const otherFormId = "33333333-3333-4333-8333-333333333333";
  const otherPageId = "44444444-4444-4444-8444-444444444444";
  const foreignFormId = "55555555-5555-4555-8555-555555555555";
  const foreignPageId = "66666666-6666-4666-8666-666666666666";
  db.prepare("INSERT INTO sites(id,name) VALUES(?,?)").run(otherSiteId, "Másik site");
  bindPublishedForm(db, { boundFormId: otherFormId, boundPageId: otherPageId });
  bindPublishedForm(db, { boundSiteId: otherSiteId, boundFormId: foreignFormId, boundPageId: foreignPageId });

  const key = crypto.randomUUID();
  const headers = { "CF-Connecting-IP": "203.0.113.45", "Idempotency-Key": key };
  const original = await publicFormRoute(publicRequest("POST", validSubmission(), { headers }), env, siteId);
  assert.equal(original.status, 200);
  const originalRow = db.prepare("SELECT * FROM form_submissions WHERE id=?").get(key);
  const originalRateLimitRows = db.prepare("SELECT COUNT(*) AS n FROM form_submission_rate_limits").get().n;
  assert.equal(originalRateLimitRows, 1);

  for (const target of [
    { siteId, formId: otherFormId, pageId: otherPageId, description: "another form in the same site" },
    { siteId: otherSiteId, formId: foreignFormId, pageId: foreignPageId, description: "a form in another site" }
  ]) {
    const response = await publicFormRoute(publicRequest("POST", validSubmission(), {
      headers, requestFormId: target.formId, requestPageId: target.pageId
    }), env, target.siteId);
    assert.equal(response.status, 409, target.description);
    const payload = await response.json();
    assert.deepEqual(Object.keys(payload).sort(), ["error", "ok"]);
    assert.equal(payload.ok, false);
    assert.equal(payload.error.code, "IDEMPOTENCY_KEY_REUSED");
    assert.doesNotMatch(JSON.stringify(payload), /creator@example\.test|Szia|site-other|33333333|55555555/);
  }

  assert.deepEqual(db.prepare("SELECT * FROM form_submissions WHERE id=?").get(key), originalRow,
    "cross-form and cross-site conflicts must preserve the original accepted row");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submission_rate_limits").get().n, originalRateLimitRows,
    "reused keys are rejected before creating or incrementing a rate-limit bucket");
});

test("cross-scope idempotency conflict racing the initial lookup returns a non-disclosing 409 without a rate-limit write", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  bindPublishedForm(db);

  const otherSiteId = "site-racing";
  const otherFormId = "77777777-7777-4777-8777-777777777777";
  const otherPageId = "88888888-8888-4888-8888-888888888888";
  db.prepare("INSERT INTO sites(id,name) VALUES(?,?)").run(otherSiteId, "Versenyző site");
  bindPublishedForm(db, { boundSiteId: otherSiteId, boundFormId: otherFormId, boundPageId: otherPageId });

  const key = crypto.randomUUID();
  const row = {
    id: key, site_id: otherSiteId, form_id: otherFormId, form_version: 1,
    page_id: otherPageId, page_revision_id: `page-revision-v1-${otherPageId}`,
    values_json: JSON.stringify({ email: "creator@example.test", message: "Szia" }),
    consent_text: "Az üzenet kezeléséhez hozzájárulok.", consent_version: "published-v1",
    consent_accepted_at: new Date().toISOString()
  };
  let competingRow;
  env.DB.afterSubmissionRead = readKey => {
    assert.equal(readKey, key);
    db.prepare(`INSERT INTO form_submissions
      (id,site_id,form_id,form_version,page_id,page_revision_id,values_json,consent_text,consent_version,consent_accepted_at,expires_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,datetime('now','+30 days'))`)
      .run(row.id, row.site_id, row.form_id, row.form_version, row.page_id, row.page_revision_id,
        row.values_json, row.consent_text, row.consent_version, row.consent_accepted_at);
    competingRow = db.prepare("SELECT * FROM form_submissions WHERE id=?").get(key);
  };

  const response = await publicFormRoute(publicRequest("POST", validSubmission(), {
    headers: { "CF-Connecting-IP": "203.0.113.46", "Idempotency-Key": key }
  }), env, siteId);
  assert.equal(response.status, 409);
  const payload = await response.json();
  assert.deepEqual(Object.keys(payload).sort(), ["error", "ok"]);
  assert.equal(payload.ok, false);
  assert.equal(payload.error.code, "IDEMPOTENCY_KEY_REUSED");
  assert.doesNotMatch(JSON.stringify(payload), /creator@example\.test|Szia|site-racing|77777777/);
  assert.deepEqual(db.prepare("SELECT * FROM form_submissions WHERE id=?").get(key), competingRow,
    "the conflicting writer's row must remain unchanged");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submission_rate_limits").get().n, 0,
    "a concurrent conflicting key must not create or consume a rate-limit bucket");
});

test("malformed idempotency keys are rejected before rate-limit or submission writes", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  bindPublishedForm(db);
  const response = await publicFormRoute(publicRequest("POST", validSubmission(), {
    headers: { "CF-Connecting-IP": "203.0.113.43", "Idempotency-Key": "client-chosen" }
  }), env, siteId);
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error.code, "INVALID_IDEMPOTENCY_KEY");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submission_rate_limits").get().n, 0);
});

test("public submission rejects a malformed email without writing a submission", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  const published = definition();
  published.fields[0].maxLength = 4_000; // Simulate an older over-permissive saved definition.
  bindPublishedForm(db, { publishedDefinition: published });

  const response = await publicFormRoute(publicRequest("POST", validSubmission({
    values: { email: "creator..clips@example.test", message: "Szia" }
  }), { headers: { "CF-Connecting-IP": "203.0.113.24" } }), env, siteId);

  assert.equal(response.status, 400);
  assert.equal((await response.json()).error.code, "INVALID_FORM_EMAIL");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n, 0,
    "invalid contact data must not be persisted");
});

test("public v2 Forms accept visible conditional values and reject submitted hidden fields without storing them", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  const published = definition(30, "published-conditional-v2");
  published.schemaVersion = 2;
  published.fields.splice(2, 0, { id: "topic", type: "select", label: "Téma", required: true, options: ["Együttműködés", "Egyéb"] });
  published.fields.push({
    id: "details", type: "text", label: "Részletek", required: true,
    condition: { fieldId: "topic", equals: "Egyéb" }
  });
  bindPublishedForm(db, { publishedDefinition: published, draftDefinition: definition(1, "draft-v1") });

  const hidden = await publicFormRoute(publicRequest("POST", validSubmission({
    values: { email: "creator@example.test", message: "Szia", topic: "Együttműködés", details: "" }
  }), { headers: { "CF-Connecting-IP": "203.0.113.61" } }), env, siteId);
  assert.equal(hidden.status, 400);
  assert.equal((await hidden.json()).error.code, "HIDDEN_FORM_FIELD_SUBMITTED");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n, 0,
    "a forged hidden value is rejected before any submission is stored");

  const valid = await publicFormRoute(publicRequest("POST", validSubmission({
    values: { email: "creator@example.test", message: "Szia", topic: "Együttműködés" }
  }), { headers: { "CF-Connecting-IP": "203.0.113.62" } }), env, siteId);
  assert.equal(valid.status, 200, "a hidden required conditional field is omitted from a valid submission");
  const row = db.prepare("SELECT values_json,form_version FROM form_submissions").get();
  assert.equal(row.form_version, 1, "the public page remains bound to the immutable published form version");
  assert.deepEqual(JSON.parse(row.values_json), { email: "creator@example.test", message: "Szia", topic: "Együttműködés" });

  const visibleMissing = await publicFormRoute(publicRequest("POST", validSubmission({
    values: { email: "creator@example.test", message: "Szia", topic: "Egyéb" }
  }), { headers: { "CF-Connecting-IP": "203.0.113.63" } }), env, siteId);
  assert.equal(visibleMissing.status, 400, "a visible required conditional field is still required");
  assert.equal((await visibleMissing.json()).error.code, "FORM_FIELD_REQUIRED");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n, 1);
});

test("public form rejects cross-origin and honeypot posts without storing user content", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  bindPublishedForm(db);
  const crossOrigin = await publicFormRoute(publicRequest("POST", validSubmission(), {
    origin: "https://attacker.test", headers: { "CF-Connecting-IP": "203.0.113.24" }
  }), env, siteId);
  assert.equal(crossOrigin.status, 403);
  const honeypot = await publicFormRoute(publicRequest("POST", validSubmission({ website: "bot" }), {
    headers: { "CF-Connecting-IP": "203.0.113.24" }
  }), env, siteId);
  assert.equal(honeypot.status, 422);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submission_rate_limits").get().n, 0);
});

test("public form rejects a streamed oversized request even without Content-Length", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  bindPublishedForm(db);
  const tooLarge = "{" + " ".repeat(12_288) + "}";
  const request = new Request(`https://creator.test/api/public/forms?formId=${formId}&pageId=${pageId}`, {
    method: "POST",
    headers: { Origin: "https://creator.test", "Content-Type": "application/json" },
    body: tooLarge
  });
  assert.equal(request.headers.has("Content-Length"), false);
  const response = await publicFormRoute(request, env, siteId);
  assert.equal(response.status, 413);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n, 0);
});

test("public first-party rate limit stores exactly five requests and fails closed on the sixth", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  bindPublishedForm(db);
  const statuses = [];
  for (let i = 0; i < 6; i++) {
    const response = await publicFormRoute(publicRequest("POST", validSubmission({ values: {
      email: `creator${i}@example.test`, message: `Message ${i}`
    } }), { headers: { "CF-Connecting-IP": "198.51.100.10" } }), env, siteId);
    statuses.push(response.status);
  }
  assert.deepEqual(statuses, [200, 200, 200, 200, 200, 429]);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n, 5);
  assert.equal(db.prepare("SELECT attempts FROM form_submission_rate_limits").get().attempts, 5);
});

test("admin form save and publish are versioned separately and audit only committed changes", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  await addSession(db, editorToken, "editor");
  const request = (method, body) => new Request("https://creator.test/api/admin/forms", {
    method,
    headers: { Cookie: `sanci9517_session=${editorToken}`, Origin: "https://creator.test", "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  const createdResponse = await adminFormsRoute(request("POST", { action: "create", definition: definition(30) }), env, siteId);
  assert.equal(createdResponse.status, 200);
  const created = (await createdResponse.json()).data;
  assert.equal(created.currentVersion, 1);
  assert.equal(created.publishedVersion, null);

  const saved = await adminFormsRoute(request("POST", { action: "save", formId: created.id, expectedVersion: 1,
    definition: definition(14, "draft-v2") }), env, siteId);
  assert.equal(saved.status, 200);
  assert.deepEqual({ ...db.prepare("SELECT current_version,published_version,status FROM forms WHERE id=?").get(created.id) }, {
    current_version: 2, published_version: null, status: "draft"
  });

  const stalePublish = await adminFormsRoute(request("POST", { action: "publish", formId: created.id, expectedVersion: 1 }), env, siteId);
  assert.equal(stalePublish.status, 409);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='form.publish'").get().n, 0);
  const published = await adminFormsRoute(request("POST", { action: "publish", formId: created.id, expectedVersion: 2 }), env, siteId);
  assert.equal(published.status, 200);
  const editedAgain = await adminFormsRoute(request("POST", { action: "save", formId: created.id, expectedVersion: 2,
    definition: definition(7, "draft-v3") }), env, siteId);
  assert.equal(editedAgain.status, 200);
  assert.deepEqual({ ...db.prepare("SELECT current_version,published_version,status FROM forms WHERE id=?").get(created.id) }, {
    current_version: 3, published_version: 2, status: "published"
  });

  const audit = db.prepare("SELECT action,entity_id FROM audit_log ORDER BY rowid").all();
  assert.deepEqual(audit.map(row => row.action), ["form.create", "form.save", "form.publish", "form.save"]);
  assert.ok(audit.every(row => row.entity_id === created.id));
});

test("a consent policy revision remains private until Form Publish and each submission records its exact published policy", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  await addSession(db, editorToken, "editor");
  const publishedV1 = definition(30, "contact-v1");
  publishedV1.consent = {
    text: "Az üzenet kezeléséhez hozzájárulok.",
    version: "privacy-v1",
    privacyUrl: "https://creator.test/privacy-v1"
  };
  const draftV2 = definition(30, "contact-v2");
  draftV2.consent = {
    text: "Elfogadom a frissített adatkezelési feltételeket.",
    version: "privacy-v2",
    privacyUrl: "https://creator.test/privacy-v2"
  };
  bindPublishedForm(db, { publishedDefinition: publishedV1, draftDefinition: draftV2 });
  const adminRequest = (body) => new Request("https://creator.test/api/admin/forms", {
    method: "POST",
    headers: { Cookie: `sanci9517_session=${editorToken}`, Origin: "https://creator.test", "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });

  const publicGet = async () => publicFormRoute(publicRequest("GET"), env, siteId);
  const oldPublic = await publicGet();
  assert.equal(oldPublic.status, 200);
  assert.deepEqual((await oldPublic.json()).data, {
    id: formId, name: publishedV1.name, version: 1, definition: publishedV1
  });

  const draftV3 = structuredClone(draftV2);
  draftV3.name = "contact-v3";
  draftV3.consent = {
    text: "Az új, 2026-os adatkezelési tájékoztatót elfogadom.",
    version: "privacy-v3-2026",
    privacyUrl: "https://creator.test/privacy-v3"
  };
  const saved = await adminFormsRoute(adminRequest({ action: "save", formId, expectedVersion: 2, definition: draftV3 }), env, siteId);
  assert.equal(saved.status, 200);
  assert.deepEqual({ ...db.prepare("SELECT current_version,published_version,status FROM forms WHERE id=?").get(formId) }, {
    current_version: 3, published_version: 1, status: "published"
  });

  const rejected = await publicFormRoute(publicRequest("POST", validSubmission({ consentAccepted: false }), {
    headers: { "CF-Connecting-IP": "203.0.113.70" }
  }), env, siteId);
  assert.equal(rejected.status, 400);
  assert.equal((await rejected.json()).error.code, "FORM_CONSENT_REQUIRED");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n, 0,
    "an unchecked consent cannot create a success or a stored submission");

  const stillPublishedV1 = await publicGet();
  assert.equal(stillPublishedV1.status, 200);
  assert.deepEqual((await stillPublishedV1.json()).data, {
    id: formId, name: publishedV1.name, version: 1, definition: publishedV1
  }, "saving a new consent policy keeps the prior public policy immutable");
  const oldConsentSubmission = await publicFormRoute(publicRequest("POST", validSubmission({ values: {
    email: "old-policy@example.test", message: "A régi, még publikált tájékoztató szerint"
  } }), { headers: { "CF-Connecting-IP": "203.0.113.71" } }), env, siteId);
  assert.equal(oldConsentSubmission.status, 200);
  const oldRow = db.prepare("SELECT form_version,consent_text,consent_version,consent_accepted_at,page_revision_id FROM form_submissions").get();
  assert.deepEqual({
    form_version: oldRow.form_version, consent_text: oldRow.consent_text,
    consent_version: oldRow.consent_version, page_revision_id: oldRow.page_revision_id
  }, { form_version: 1, consent_text: publishedV1.consent.text, consent_version: "privacy-v1", page_revision_id: "page-revision-v1" });
  assert.ok(Number.isFinite(Date.parse(oldRow.consent_accepted_at)));

  const published = await adminFormsRoute(adminRequest({ action: "publish", formId, expectedVersion: 3 }), env, siteId);
  assert.equal(published.status, 200);
  assert.equal(db.prepare("SELECT current_version FROM forms WHERE id=?").get(formId).current_version, 3,
    "Form Publish changes the published pointer without an implicit extra Save");
  assert.equal(db.prepare("SELECT published_revision_id FROM pages WHERE id=?").get(pageId).published_revision_id, "page-revision-v1",
    "Form Publish does not create or publish a different page revision");

  const newPublic = await publicGet();
  assert.equal(newPublic.status, 200);
  assert.deepEqual((await newPublic.json()).data, { id: formId, name: draftV3.name, version: 3, definition: draftV3 });
  for (const loadedVersion of [null, 1, 2, "3, 3", "03"]) {
    const stale = await publicFormRoute(publicRequest("POST", validSubmission(), {
      loadedVersion, headers: { "CF-Connecting-IP": "203.0.113.72" }
    }), env, siteId);
    assert.equal(stale.status, 409, "an old or versionless browser cannot agree to a newly published consent text");
    assert.equal((await stale.json()).error.code, "FORM_PUBLICATION_CHANGED");
  }
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submission_rate_limits").get().n, 1);
  const uncheckedNewPolicy = await publicFormRoute(publicRequest("POST", validSubmission({ consentAccepted: false }), {
    loadedVersion:3, headers: { "CF-Connecting-IP": "203.0.113.72" }
  }), env, siteId);
  assert.equal(uncheckedNewPolicy.status, 400);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n, 1);
  const newConsentSubmission = await publicFormRoute(publicRequest("POST", validSubmission({ values: {
    email: "new-policy@example.test", message: "Az új verzió szerint"
  } }), { loadedVersion:3, headers: { "CF-Connecting-IP": "203.0.113.73" } }), env, siteId);
  assert.equal(newConsentSubmission.status, 200);
  const rows = db.prepare("SELECT form_version,consent_text,consent_version,consent_accepted_at,page_revision_id FROM form_submissions ORDER BY rowid").all();
  assert.deepEqual(rows.map(row => ({
    form_version: row.form_version, consent_text: row.consent_text,
    consent_version: row.consent_version, page_revision_id: row.page_revision_id
  })), [
    { form_version: 1, consent_text: publishedV1.consent.text, consent_version: "privacy-v1", page_revision_id: "page-revision-v1" },
    { form_version: 3, consent_text: draftV3.consent.text, consent_version: "privacy-v3-2026", page_revision_id: "page-revision-v1" }
  ], "submission evidence is tied to the exact consent policy and form version visible at acceptance time");
  assert.ok(rows.every(row => Number.isFinite(Date.parse(row.consent_accepted_at))));
});

test("file-field capability is server gated until migration and stored attachments resolve to scoped names in inbox/CSV", async t => {
  const { db, env } = makeDb({ applyUploadsMigration: false });
  t.after(() => db.close());
  await addSession(db, editorToken, "editor");
  bindPublishedForm(db);
  const selected = await adminFormsRoute(new Request(`https://creator.test/api/admin/forms?formId=${formId}`, {
    headers: { Cookie: `sanci9517_session=${editorToken}` }
  }), env, siteId);
  assert.equal((await selected.json()).data.fileUploadsEnabled, false);
  db.exec("CREATE TABLE form_submission_uploads(id TEXT PRIMARY KEY)");
  const incomplete = await adminFormsRoute(new Request(`https://creator.test/api/admin/forms?formId=${formId}`, {
    headers: { Cookie: `sanci9517_session=${editorToken}` }
  }), env, siteId);
  assert.equal((await incomplete.json()).data.fileUploadsEnabled, false,
    "an interrupted migration with only the table created must not expose the capability");
  db.exec("DROP TABLE form_submission_uploads");

  const fileSchema = {
    ...definition(), schemaVersion: 10,
    fields: [
      { id: "attachment", type: "file", label: "Portfólió", required: true },
      ...definition().fields.slice(0, 1)
    ]
  };
  const create = await adminFormsRoute(new Request("https://creator.test/api/admin/forms", {
    method: "POST", headers: { Cookie: `sanci9517_session=${editorToken}`, Origin: "https://creator.test", "Content-Type": "application/json" },
    body: JSON.stringify({ action: "create", definition: fileSchema })
  }), env, siteId);
  assert.equal(create.status, 503);
  assert.equal((await create.json()).error.code, "FORM_UPLOADS_NOT_ENABLED");

  db.exec(uploadsMigration);
  const schemaWithoutMarker = await adminFormsRoute(new Request(`https://creator.test/api/admin/forms?formId=${formId}`, {
    headers: { Cookie: `sanci9517_session=${editorToken}` }
  }), env, siteId);
  assert.equal((await schemaWithoutMarker.json()).data.fileUploadsEnabled, false,
    "complete DDL without its 0033 ledger marker stays fail-closed");
  db.prepare("INSERT INTO d1_migrations(name) VALUES(?)").run("0033_forms_submission_uploads.sql");
  const enabled = await adminFormsRoute(new Request(`https://creator.test/api/admin/forms?formId=${formId}`, {
    headers: { Cookie: `sanci9517_session=${editorToken}` }
  }), env, siteId);
  assert.equal((await enabled.json()).data.fileUploadsEnabled, true);

  const fileFormId = "55555555-5555-4555-8555-555555555555";
  const fileSubmissionId = "66666666-6666-4666-8666-666666666666";
  const uploadId = "77777777-7777-4777-8777-777777777777";
  const filePageId = "88888888-8888-4888-8888-888888888888";
  const fileDefinition = {
    ...fileSchema, name: "Portfólió beküldés", consent: { ...fileSchema.consent, version: "v10" }
  };
  db.prepare("INSERT INTO pages(id,site_id,is_published,published_revision_id,published_content_json) VALUES(?,?,1,'page-rev-upload-v1','{}')")
    .run(filePageId, siteId);
  db.prepare("INSERT INTO forms(id,site_id,name,status,current_version,published_version,retention_days) VALUES(?,?,?,'draft',1,NULL,30)")
    .run(fileFormId, siteId, fileDefinition.name);
  db.prepare("INSERT INTO form_revisions(site_id,form_id,version,definition_json) VALUES(?,?,1,?)")
    .run(siteId, fileFormId, JSON.stringify(fileDefinition));
  db.prepare("UPDATE forms SET status='published',published_version=1 WHERE id=? AND site_id=?")
    .run(fileFormId, siteId);
  db.prepare(`INSERT INTO form_submissions
    (id,site_id,form_id,form_version,page_id,page_revision_id,values_json,consent_text,consent_version,consent_accepted_at,expires_at)
    VALUES(?,?,?,1,?,?,'{}','Consent','v10','2026-11-30T10:00:00Z','2999-01-01 00:00:00')`)
    .run(fileSubmissionId, siteId, fileFormId, filePageId, "page-rev-upload-v1");
  db.prepare("UPDATE form_submissions SET values_json=? WHERE id=?")
    .run(JSON.stringify({ attachment: [uploadId], email: "creator@example.test" }), fileSubmissionId);
  db.prepare(`INSERT INTO form_submission_uploads
    (id,token_hash,site_id,form_id,form_version,page_id,page_revision_id,field_id,object_key,original_name,mime_type,size_bytes,submission_id,expires_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
    .run(uploadId, "a".repeat(64), siteId, fileFormId, 1, filePageId, "page-rev-upload-v1", "attachment",
      `form-uploads/${uploadId}`, "portfolio-final.pdf", "application/pdf", 1, fileSubmissionId, "2999-01-01 00:00:00");

  const inbox = await adminFormsRoute(new Request(`https://creator.test/api/admin/forms?submissions=${fileFormId}`, {
    headers: { Cookie: `sanci9517_session=${editorToken}` }
  }), env, siteId);
  assert.equal(inbox.status, 200);
  const item = (await inbox.json()).data.items[0];
  assert.deepEqual(item.uploads, [{ uploadId, fieldId: "attachment", displayName: "portfolio-final.pdf", mimeType: "application/pdf", sizeBytes: 1 }]);
  assert.deepEqual(item.values.attachment, [uploadId]);
  assert.doesNotMatch(JSON.stringify(item), /token_hash|object_key|form-uploads\//);

  await addSession(db, adminToken, "admin");
  const csv = await adminFormsRoute(new Request("https://creator.test/api/admin/forms", {
    method: "POST", headers: { Cookie: `sanci9517_session=${adminToken}`, Origin: "https://creator.test", "Content-Type": "application/json" },
    body: JSON.stringify({ action: "export", formId: fileFormId, query: "" })
  }), env, siteId);
  assert.equal(csv.status, 200);
  const csvText = await csv.text();
  assert.match(csvText, /portfolio-final\.pdf/);
  assert.doesNotMatch(csvText, new RegExp(uploadId));

  const deleted = await adminFormsRoute(new Request("https://creator.test/api/admin/forms", {
    method: "DELETE", headers: { Cookie: `sanci9517_session=${adminToken}`, Origin: "https://creator.test", "Content-Type": "application/json" },
    body: JSON.stringify({ formId: fileFormId, submissionId: fileSubmissionId })
  }), env, siteId);
  assert.equal(deleted.status, 200, "a scoped admin delete can remove a submission that owns private files");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions WHERE id=?").get(fileSubmissionId).n, 0);
  const deferredFile = db.prepare("SELECT submission_id,expires_at FROM form_submission_uploads WHERE id=?").get(uploadId);
  assert.equal(deferredFile.submission_id, null);
  assert.equal(db.prepare("SELECT datetime(?)<=CURRENT_TIMESTAMP AS expired").get(deferredFile.expires_at).expired, 1,
    "file metadata remains only as expired cleanup work; the route does not delete R2 synchronously");
});

test("form publication is blocked until an HTTPS privacy notice is configured", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  await addSession(db, editorToken, "editor");
  const request = body => new Request("https://creator.test/api/admin/forms", {
    method: "POST",
    headers: { Cookie: `sanci9517_session=${editorToken}`, Origin: "https://creator.test", "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const withoutNotice = definition();
  delete withoutNotice.consent.privacyUrl;
  const createdResponse = await adminFormsRoute(request({ action: "create", definition: withoutNotice }), env, siteId);
  const created = (await createdResponse.json()).data;
  const response = await adminFormsRoute(request({ action: "publish", formId: created.id, expectedVersion: 1 }), env, siteId);
  assert.equal(response.status, 409);
  assert.equal((await response.json()).error.code, "FORM_PRIVACY_NOTICE_REQUIRED");
  assert.deepEqual({ ...db.prepare("SELECT status,published_version FROM forms WHERE id=?").get(created.id) }, {
    status: "draft", published_version: null
  });
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='form.publish'").get().n, 0);
});

test("admin Forms body limit streams and cancels oversized requests without Content-Length", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  await addSession(db, editorToken, "editor");
  let cancelled = false;
  const body = new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(24_577).fill(32)); },
    cancel() { cancelled = true; }
  });
  const request = new Request("https://creator.test/api/admin/forms", {
    method: "POST",
    headers: { Cookie: `sanci9517_session=${editorToken}`, Origin: "https://creator.test", "Content-Type": "application/json" },
    body,
    duplex: "half"
  });
  assert.equal(request.headers.has("Content-Length"), false);
  const response = await adminFormsRoute(request, env, siteId);
  assert.equal(response.status, 413);
  assert.equal(cancelled, true);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM forms").get().n, 0);
});

test("a concurrent form edit makes publish conflict without switching the published revision or writing an audit row", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  await addSession(db, editorToken, "editor");
  const request = body => new Request("https://creator.test/api/admin/forms", {
    method: "POST",
    headers: { Cookie: `sanci9517_session=${editorToken}`, Origin: "https://creator.test", "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const createdResponse = await adminFormsRoute(request({ action: "create", definition: definition() }), env, siteId);
  assert.equal(createdResponse.status, 200);
  const created = (await createdResponse.json()).data;
  env.DB.afterVersionRead = () => {
    db.prepare("INSERT INTO form_revisions(site_id,form_id,version,definition_json) VALUES(?,?,2,?)")
      .run(siteId, created.id, JSON.stringify(definition(7, "racing-edit")));
    db.prepare("UPDATE forms SET current_version=2 WHERE id=? AND site_id=?").run(created.id, siteId);
  };
  const response = await adminFormsRoute(request({ action: "publish", formId: created.id, expectedVersion: 1 }), env, siteId);
  assert.equal(response.status, 409);
  assert.deepEqual({ ...db.prepare("SELECT current_version,published_version,status FROM forms WHERE id=?").get(created.id) }, {
    current_version: 2, published_version: null, status: "draft"
  });
  assert.deepEqual(db.prepare("SELECT action FROM audit_log ORDER BY rowid").all().map(row => row.action), ["form.create"]);
});

test("a concurrent form edit makes save conflict without replacing the winning revision or writing an audit row", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  await addSession(db, editorToken, "editor");
  const request = body => new Request("https://creator.test/api/admin/forms", {
    method: "POST",
    headers: { Cookie: `sanci9517_session=${editorToken}`, Origin: "https://creator.test", "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const createdResponse = await adminFormsRoute(request({ action: "create", definition: definition() }), env, siteId);
  assert.equal(createdResponse.status, 200);
  const created = (await createdResponse.json()).data;
  const winningDefinition = definition(7, "concurrent-winner");
  env.DB.afterVersionRead = () => {
    db.prepare("INSERT INTO form_revisions(site_id,form_id,version,definition_json) VALUES(?,?,2,?)")
      .run(siteId, created.id, JSON.stringify(winningDefinition));
    db.prepare("UPDATE forms SET name=?,current_version=2,retention_days=7 WHERE id=? AND site_id=?")
      .run(winningDefinition.name, created.id, siteId);
  };

  const response = await adminFormsRoute(request({
    action: "save", formId: created.id, expectedVersion: 1,
    name: "stale-overwrite", definition: definition(2, "stale-overwrite")
  }), env, siteId);

  assert.equal(response.status, 409);
  assert.equal((await response.json()).error.code, "FORM_REVISION_CONFLICT");
  assert.deepEqual({ ...db.prepare("SELECT name,current_version,published_version,retention_days,status FROM forms WHERE id=?").get(created.id) }, {
    name: "concurrent-winner", current_version: 2, published_version: null, retention_days: 7, status: "draft"
  });
  assert.deepEqual(db.prepare("SELECT version FROM form_revisions WHERE form_id=? ORDER BY version").all(created.id).map(row => row.version), [1, 2]);
  assert.deepEqual(db.prepare("SELECT action FROM audit_log ORDER BY rowid").all().map(row => row.action), ["form.create"],
    "a stale form save does not append an audit event");
});

test("active site membership is rechecked in every admin Forms write after authorization", async t => {
  await t.test("create inserts no form, revision, or audit after editor membership is revoked", async t => {
    const { db, env } = makeDb();
    t.after(() => db.close());
    await addSession(db, editorToken, "editor");
    env.SITE_MEMBERSHIP_ENFORCEMENT = "enabled";
    env.DB.beforeBatch = () => db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id=? AND user_id=?")
      .run(siteId, "editor");
    const response = await adminFormsRoute(adminJsonRequest(editorToken, "POST", { action: "create", definition: definition() }), env, siteId);
    assert.equal(response.status, 403);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM forms").get().n, 0);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_revisions").get().n, 0);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n, 0);
  });

  for (const action of ["save", "publish", "archive"]) {
    await t.test(`${action} leaves form state, revisions, and audit unchanged after role downgrade`, async t => {
      const { db, env } = makeDb();
      t.after(() => db.close());
      await addSession(db, editorToken, "editor");
      const created = await adminFormsRoute(adminJsonRequest(editorToken, "POST", { action: "create", definition: definition() }), env, siteId);
      assert.equal(created.status, 200);
      const createdForm = (await created.json()).data;
      const previousAuditCount = db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n;
      env.SITE_MEMBERSHIP_ENFORCEMENT = "enabled";
      env.DB.beforeBatch = () => db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id=?")
        .run(siteId, "editor");
      const body = action === "save"
        ? { action, formId: createdForm.id, expectedVersion: 1, definition: definition(2, "stale-save") }
        : { action, formId: createdForm.id, expectedVersion: 1 };
      const response = await adminFormsRoute(adminJsonRequest(editorToken, "POST", body), env, siteId);
      assert.equal(response.status, 403);
      assert.deepEqual({ ...db.prepare("SELECT name,status,current_version,published_version,retention_days FROM forms WHERE id=?").get(createdForm.id) }, {
        name: "contact-v1", status: "draft", current_version: 1, published_version: null, retention_days: 30
      });
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_revisions WHERE form_id=?").get(createdForm.id).n, 1);
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n, previousAuditCount);
    });
  }

  await t.test("submission status transition is denied after editor role downgrade", async t => {
    const { db, env } = makeDb();
    t.after(() => db.close());
    await addSession(db, editorToken, "editor");
    bindPublishedForm(db);
    const submission = await publicFormRoute(publicRequest("POST", validSubmission(), {
      headers: { "CF-Connecting-IP": "198.51.100.91" }
    }), env, siteId);
    assert.equal(submission.status, 200);
    const submissionId = db.prepare("SELECT id FROM form_submissions").get().id;
    env.SITE_MEMBERSHIP_ENFORCEMENT = "enabled";
    env.DB.beforeBatch = () => db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id=?")
      .run(siteId, "editor");
    const response = await adminFormsRoute(adminJsonRequest(editorToken, "PATCH", { formId, submissionId, status: "reviewed" }), env, siteId);
    assert.equal(response.status, 403);
    assert.equal(db.prepare("SELECT status FROM form_submissions WHERE id=?").get(submissionId).status, "new");
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='form.submission.status'").get().n, 0);
  });

  await t.test("submission delete does not detach uploads or delete data after admin revocation", async t => {
    const { db, env } = makeDb();
    t.after(() => db.close());
    await addSession(db, adminToken, "admin");
    bindPublishedForm(db);
    const submitted = await publicFormRoute(publicRequest("POST", validSubmission(), {
      headers: { "CF-Connecting-IP": "198.51.100.92" }
    }), env, siteId);
    assert.equal(submitted.status, 200);
    const submissionId = db.prepare("SELECT id FROM form_submissions").get().id;
    const uploadId = "77777777-7777-4777-8777-777777777777";
    db.prepare(`INSERT INTO form_submission_uploads(id,token_hash,site_id,form_id,form_version,page_id,field_id,object_key,
      original_name,mime_type,size_bytes,submission_id,expires_at) VALUES(?,?,?,?,1,?,'file','form-uploads/test','file.pdf','application/pdf',12,?,?)`)
      .run(uploadId, "a".repeat(64), siteId, formId, pageId, submissionId, "2999-01-01 00:00:00");
    env.SITE_MEMBERSHIP_ENFORCEMENT = "enabled";
    env.DB.beforeBatch = () => db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id=? AND user_id=?")
      .run(siteId, "admin");
    const response = await adminFormsRoute(adminJsonRequest(adminToken, "DELETE", { formId, submissionId }), env, siteId);
    assert.equal(response.status, 403);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions WHERE id=?").get(submissionId).n, 1);
    assert.equal(db.prepare("SELECT submission_id FROM form_submission_uploads WHERE id=?").get(uploadId).submission_id, submissionId);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='form.submission.delete'").get().n, 0);
  });

  await t.test("export returns no CSV when admin membership is revoked after its rows are read", async t => {
    const { db, env } = makeDb();
    t.after(() => db.close());
    await addSession(db, adminToken, "admin");
    bindPublishedForm(db);
    const submitted = await publicFormRoute(publicRequest("POST", validSubmission(), {
      headers: { "CF-Connecting-IP": "198.51.100.93" }
    }), env, siteId);
    assert.equal(submitted.status, 200);
    env.SITE_MEMBERSHIP_ENFORCEMENT = "enabled";
    env.DB.afterSubmissionExportRead = () => db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id=? AND user_id=?")
      .run(siteId, "admin");
    const response = await adminFormsRoute(adminJsonRequest(adminToken, "POST", { action: "export", formId, query: "" }), env, siteId);
    assert.equal(response.status, 403);
    assert.equal(await response.text().then(text => text.includes("creator@example.test")), false);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='form.submission.export'").get().n, 0);
  });
});

test("an unpublished, archived, unbound, or foreign-site form is never public", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  bindPublishedForm(db);
  db.prepare("UPDATE pages SET published_content_json=? WHERE id=?")
    .run(JSON.stringify({ pages: { [pageId]: { nodes: { form: { type: "form", props: { formId: "33333333-3333-4333-8333-333333333333", formBindingVersion: 1 } } } } } }), pageId);
  let response = await publicFormRoute(publicRequest("GET"), env, siteId);
  assert.equal(response.status, 404);
  db.prepare("UPDATE pages SET published_content_json=? WHERE id=?")
    .run(JSON.stringify({ pages: { [pageId]: { nodes: { form: { type: "form", props: { formId, formBindingVersion: 1 } } } } } }), pageId);
  db.prepare("UPDATE forms SET status='archived' WHERE id=?").run(formId);
  response = await publicFormRoute(publicRequest("GET"), env, siteId);
  assert.equal(response.status, 404);
});

test("new-submission notice count is site/form scoped and excludes reviewed or expired private rows", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  bindPublishedForm(db);
  await addSession(db, editorToken, "editor");
  const insert = db.prepare(`INSERT INTO form_submissions
    (id,site_id,form_id,form_version,page_id,page_revision_id,values_json,consent_text,consent_version,consent_accepted_at,received_at,expires_at,status)
    VALUES(?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP,?,?)`);
  const add = (email, expiresAt, state) => insert.run(crypto.randomUUID(), siteId, formId, 1, pageId, "page-revision-v1",
    JSON.stringify({ email }), "Sensitive consent text", "privacy-v1", "2026-11-27T12:00:00.000Z", expiresAt, state);
  add("new-1@example.test", "2999-01-01 00:00:00", "new");
  add("new-2@example.test", "2999-01-01 00:00:00", "new");
  add("reviewed@example.test", "2999-01-01 00:00:00", "reviewed");
  add("expired@example.test", "2000-01-01 00:00:00", "new");
  const request = url => new Request(`https://creator.test${url}`, {
    headers: { Cookie: `sanci9517_session=${editorToken}`, "Sec-Fetch-Site": "same-origin" }
  });

  const response = await adminFormsRoute(request(`/api/admin/forms?newCount=${formId}`), env, siteId);
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).data, { count: 2 });
  assert.equal(db.prepare("SELECT COUNT(*) AS count FROM audit_log").get().count, 0,
    "a read-only count does not create an audit event or change submission state");

  const invalid = await adminFormsRoute(request("/api/admin/forms?newCount=bad"), env, siteId);
  assert.equal(invalid.status, 400);
  const otherForm = await adminFormsRoute(request("/api/admin/forms?newCount=33333333-3333-4333-8333-333333333333"), env, siteId);
  assert.equal(otherForm.status, 404, "a form outside the active site returns no submission metadata");
  const foreignSite = await adminFormsRoute(request(`/api/admin/forms?newCount=${formId}`), env, "foreign-site");
  assert.equal(foreignSite.status, 403, "a valid form ID cannot be counted from a different site context");
});

test("a legacy or manually published form without a privacy URL fails closed on the public endpoint", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  const { published } = bindPublishedForm(db);
  delete published.consent.privacyUrl;
  db.prepare("UPDATE form_revisions SET definition_json=? WHERE site_id=? AND form_id=? AND version=1")
    .run(JSON.stringify(published), siteId, formId);
  const response = await publicFormRoute(publicRequest("GET"), env, siteId);
  assert.equal(response.status, 404);
});

test("form inbox returns only unexpired site-scoped rows, records status changes, and reserves deletion for admins", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  bindPublishedForm(db);
  await addSession(db, editorToken, "editor");
  await addSession(db, adminToken, "admin");
  const insert = db.prepare(`INSERT INTO form_submissions
    (id,site_id,form_id,form_version,page_id,page_revision_id,values_json,consent_text,consent_version,consent_accepted_at,received_at,expires_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP,?)`);
  const submissionId = crypto.randomUUID();
  insert.run(submissionId, siteId, formId, 1, pageId, "page-revision-v1", JSON.stringify({ email: "creator@example.test", message: "Segítség" }),
    "Hozzájárulási szöveg", "privacy-v1", "2026-11-25T12:00:00.000Z", "2999-01-01 00:00:00");
  const formulaSubmissionId = crypto.randomUUID();
  insert.run(formulaSubmissionId, siteId, formId, 1, pageId, "page-revision-v1",
    JSON.stringify({ email: "formula@example.test", message: "=HYPERLINK(\"https://attacker.test\")" }),
    "Hozzájárulási szöveg", "privacy-v1", "2026-11-25T12:00:00.000Z", "2999-01-01 00:00:00");
  const negativeFormulaSubmissionId = crypto.randomUUID();
  insert.run(negativeFormulaSubmissionId, siteId, formId, 1, pageId, "page-revision-v1",
    JSON.stringify({ email: "formula@example.test", message: "-SUM(1,1)" }),
    "Hozzájárulási szöveg", "privacy-v1", "2026-11-25T12:00:00.000Z", "2999-01-01 00:00:00");
  insert.run(crypto.randomUUID(), siteId, formId, 1, pageId, "page-revision-v1", JSON.stringify({ email: "expired@example.test", message: "Régi" }),
    "Hozzájárulási szöveg", "privacy-v1", "2026-11-25T12:00:00.000Z", "2000-01-01 00:00:00");
  const request = (token, method, url, body, origin = "https://creator.test") => new Request(`https://creator.test${url}`, {
    method,
    headers: { Cookie: `sanci9517_session=${token}`, Origin: origin, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  const inbox = await adminFormsRoute(request(editorToken, "GET", `/api/admin/forms?submissions=${formId}&q=creator%40example.test`), env, siteId);
  assert.equal(inbox.status, 200);
  const payload = (await inbox.json()).data;
  assert.equal(payload.items.length, 1);
  assert.equal(payload.items[0].id, submissionId);
  assert.deepEqual(payload.items[0].values, { email: "creator@example.test", message: "Segítség" });
  assert.equal(payload.items[0].consentText, "Hozzájárulási szöveg");
  const changed = await adminFormsRoute(request(editorToken, "PATCH", "/api/admin/forms", { formId, submissionId, status: "reviewed" }), env, siteId);
  assert.equal(changed.status, 200);
  const readSubmission = () => db.prepare("SELECT status,reviewed_by,reviewed_at AS reviewedAt FROM form_submissions WHERE id=?").get(submissionId);
  assert.equal(readSubmission().status, "reviewed");
  assert.equal(readSubmission().reviewed_by, "editor");
  assert.ok(readSubmission().reviewedAt, "entering reviewed records the reviewer and timestamp");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='form.submission.status'").get().n, 1);
  const reviewedInbox = await adminFormsRoute(request(editorToken, "GET", `/api/admin/forms?submissions=${formId}&q=creator%40example.test`), env, siteId);
  const reviewedItem = (await reviewedInbox.json()).data.items[0];
  assert.ok(reviewedItem.reviewedAt, "review details remain tied to the site-scoped submission");
  assert.equal(Object.hasOwn(reviewedItem, "reviewedBy"), false, "the inbox does not expose internal reviewer identity without a site-privacy contract");
  const reopened = await adminFormsRoute(request(editorToken, "PATCH", "/api/admin/forms", { formId, submissionId, status: "new" }), env, siteId);
  assert.equal(reopened.status, 200);
  assert.deepEqual({ ...readSubmission() }, { status: "new", reviewed_by: null, reviewedAt: null },
    "reopening a submission clears stale review metadata");
  const reopenedInbox = await adminFormsRoute(request(editorToken, "GET", `/api/admin/forms?submissions=${formId}&q=creator%40example.test`), env, siteId);
  assert.equal((await reopenedInbox.json()).data.items[0].reviewedAt, null, "a reopened item does not expose former review metadata");
  const archived = await adminFormsRoute(request(editorToken, "PATCH", "/api/admin/forms", { formId, submissionId, status: "archived" }), env, siteId);
  assert.equal(archived.status, 200);
  assert.deepEqual({ ...readSubmission() }, { status: "archived", reviewed_by: null, reviewedAt: null },
    "archiving an unreviewed submission does not claim that it was reviewed");
  const reviewedAgain = await adminFormsRoute(request(editorToken, "PATCH", "/api/admin/forms", { formId, submissionId, status: "reviewed" }), env, siteId);
  assert.equal(reviewedAgain.status, 200);
  assert.equal(readSubmission().reviewed_by, "editor", "reviewing an archived submission records the current reviewer");
  assert.ok(readSubmission().reviewedAt);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='form.submission.status'").get().n, 4,
    "each successful transition remains auditable");
  const editorExport = await adminFormsRoute(request(editorToken, "POST", "/api/admin/forms", { action: "export", formId, query: "" }), env, siteId);
  assert.equal(editorExport.status, 403, "PII export is reserved for an Admin-granted user");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='form.submission.export'").get().n, 0,
    "a denied export must not create an audit record");
  const exported = await adminFormsRoute(request(adminToken, "POST", "/api/admin/forms", { action: "export", formId, query: "" }), env, siteId);
  assert.equal(exported.status, 200);
  assert.match(exported.headers.get("content-type"), /text\/csv; charset=utf-8/i);
  assert.match(exported.headers.get("content-disposition"), /attachment; filename="Kapcsolat-[0-9a-f]{8}\.csv"/i);
  assert.match(exported.headers.get("cache-control"), /private, no-store/i);
  assert.equal(exported.headers.get("x-export-rows"), "3");
  const csvBytes = new Uint8Array(await exported.arrayBuffer());
  assert.deepEqual([...csvBytes.slice(0, 3)], [0xef, 0xbb, 0xbf], "UTF-8 BOM preserves accented CSV headers in spreadsheet applications");
  const csv = new TextDecoder().decode(csvBytes);
  assert.ok(csv.startsWith("\"Beküldés azonosítója\",\"Beküldés ideje\""));
  assert.match(csv, /"Állapot","Felülvizsgálat ideje","Űrlapséma verzió"/,
    "the export carries the inbox review event next to its status without exposing reviewer identity");
  assert.ok(csv.includes(`"${readSubmission().reviewedAt}"`), "review timestamp in the inbox is preserved in the Admin export");
  assert.doesNotMatch(csv, /\beditor\b/, "the export does not expose the internal reviewer identity");
  assert.match(csv, /"E-mail · email"/);
  assert.match(csv, /"'=HYPERLINK\(""https:\/\/attacker\.test""\)"/, "CSV quoting must neutralize formula-like submitted text");
  assert.match(csv, /"'-SUM\(1,1\)"/);
  assert.doesNotMatch(csv, /2000-01-01|expired@example\.test/, "expired private submissions are excluded from export");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='form.submission.export'").get().n, 1);
  const exportAudit = JSON.parse(db.prepare("SELECT metadata_json FROM audit_log WHERE action='form.submission.export'").get().metadata_json);
  assert.deepEqual(exportAudit, { rows: 3, filtered: false, status: null, format: "csv" }, "audit metadata never stores the search text or submitted values");
  const foreignFormExport = await adminFormsRoute(request(adminToken, "POST", "/api/admin/forms", { action: "export", formId: "33333333-3333-4333-8333-333333333333", query: "" }), env, siteId);
  assert.equal(foreignFormExport.status, 404, "export remains scoped to an existing form owned by the active site");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='form.submission.export'").get().n, 1,
    "failed and foreign-site exports are not audited as successful downloads");
  const wrongOrigin = await adminFormsRoute(request(adminToken, "POST", "/api/admin/forms", { action: "export", formId, query: "" }, "https://evil.test"), env, siteId);
  assert.equal(wrongOrigin.status, 403, "an authenticated Admin still cannot trigger a cross-site export");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='form.submission.export'").get().n, 1,
    "a cross-site request cannot create an export audit record");
  const malformedSubmissionId = crypto.randomUUID();
  insert.run(malformedSubmissionId, siteId, formId, 1, pageId, "page-revision-v1", JSON.stringify({ unknown: "untrusted" }),
    "Hozzájárulási szöveg", "privacy-v1", "2026-11-25T12:00:00.000Z", "2999-01-01 00:00:00");
  const malformedExport = await adminFormsRoute(request(adminToken, "POST", "/api/admin/forms", { action: "export", formId, query: "" }), env, siteId);
  assert.equal(malformedExport.status, 503, "a corrupt historic row fails the whole export instead of leaking a partial file");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='form.submission.export'").get().n, 1,
    "a rejected corrupt-data export is not logged as a successful download");
  db.prepare("DELETE FROM form_submissions WHERE id=?").run(malformedSubmissionId);
  for (let index = 0; index < 501; index++) {
    insert.run(crypto.randomUUID(), siteId, formId, 1, pageId, "page-revision-v1", JSON.stringify({ email: "bulk@example.test", message: "Bulk row" }),
      "Hozzájárulási szöveg", "privacy-v1", "2026-11-25T12:00:00.000Z", "2999-01-01 00:00:00");
  }
  const cappedExport = await adminFormsRoute(request(adminToken, "POST", "/api/admin/forms", { action: "export", formId, query: "" }), env, siteId);
  assert.equal(cappedExport.status, 413, "large exports are capped instead of building unbounded CSV in Worker memory");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='form.submission.export'").get().n, 1,
    "an over-limit export cannot create a success audit record");
  const editorDelete = await adminFormsRoute(request(editorToken, "DELETE", "/api/admin/forms", { formId, submissionId }), env, siteId);
  assert.equal(editorDelete.status, 403);
  const adminDelete = await adminFormsRoute(request(adminToken, "DELETE", "/api/admin/forms", { formId, submissionId }), env, siteId);
  assert.equal(adminDelete.status, 200);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions WHERE id=?").get(submissionId).n, 0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='form.submission.delete'").get().n, 1);
});

test("form inbox validates historical values against the exact immutable schema version", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  const groupedDefinition = {
    schemaVersion: 6,
    name: "published-checkbox-v6",
    fields: [
      { id: "email", type: "email", label: "Korábbi e-mail", required: true, maxLength: 254 },
      { id: "message", type: "textarea", label: "Korábbi üzenet", required: true, maxLength: 2_000 },
      { id: "topics", type: "checkbox_group", label: "Korábbi témák", required: true, options: ["Játék", "Közösség"] }
    ],
    consent: { text: "Az üzenet kezeléséhez hozzájárulok.", version: "privacy-v6", privacyUrl: "https://creator.test/privacy" },
    successMessage: "Köszönöm, megkaptuk.",
    retentionDays: 30
  };
  const currentDraft = definition(7, "current-draft-v1");
  currentDraft.fields = [
    { ...currentDraft.fields[2], label: "Current viewers" },
    { ...currentDraft.fields[0], label: "Current email" },
    { ...currentDraft.fields[1], label: "Current message" }
  ];
  bindPublishedForm(db, { publishedDefinition: groupedDefinition, draftDefinition: currentDraft });
  await addSession(db, editorToken, "editor");
  const submissionId = crypto.randomUUID();
  db.prepare(`INSERT INTO form_submissions
    (id,site_id,form_id,form_version,page_id,page_revision_id,values_json,consent_text,consent_version,consent_accepted_at,received_at,expires_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP,?)`)
    .run(submissionId, siteId, formId, 1, pageId, "page-revision-v1",
      JSON.stringify({ email: " creator@example.test ", message: " Szia ", topics: ["Játék", "Közösség"] }),
      "Hozzájárulási szöveg", "privacy-v6", "2026-11-30T12:00:00.000Z", "2999-01-01 00:00:00");
  const response = await adminFormsRoute(new Request(`https://creator.test/api/admin/forms?submissions=${formId}`, {
    headers: { Cookie: `sanci9517_session=${editorToken}` }
  }), env, siteId);
  assert.equal(response.status, 200);
  const payload = (await response.json()).data;
  assert.equal(payload.items.length, 1);
  assert.deepEqual(payload.items[0].values, {
    email: "creator@example.test", message: "Szia", topics: ["Játék", "Közösség"]
  }, "the inbox returns normalized values validated against form_version=1, not the current draft");
  assert.deepEqual(payload.items[0].fields, [
    { id: "email", label: "Korábbi e-mail" },
    { id: "message", label: "Korábbi üzenet" },
    { id: "topics", label: "Korábbi témák" }
  ], "the inbox returns only the historical field labels needed to display this version");
  assert.equal(Object.hasOwn(payload.items[0], "definitionJson"), false);
  assert.equal(Object.hasOwn(payload.items[0], "valuesJson"), false);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n, 0, "schema validation remains a read-only inbox operation");
});

test("form inbox fails closed without returning partial rows for corrupt historical data", async t => {
  const cases = [
    { name: "unknown field", values: { email: "creator@example.test", message: "Szia", unexpected: "private" } },
    { name: "invalid field type", values: { email: "creator@example.test", message: "Szia", viewers: "Infinity" } },
    { name: "invalid checkbox-group options", schemaVersion: 6, values: { email: "creator@example.test", message: "Szia", topics: ["Ismeretlen"] } },
    { name: "missing immutable revision", values: { email: "creator@example.test", message: "Szia" }, missingRevision: true }
  ];
  for (const scenario of cases) await t.test(scenario.name, async subtest => {
    const { db, env } = makeDb();
    subtest.after(() => db.close());
    const formDefinition = scenario.schemaVersion === 6 ? {
      schemaVersion: 6,
      name: "published-checkbox-v6",
      fields: [
        { id: "email", type: "email", label: "E-mail", required: true, maxLength: 254 },
        { id: "message", type: "textarea", label: "Üzenet", required: true, maxLength: 2_000 },
        { id: "topics", type: "checkbox_group", label: "Témák", required: true, options: ["Játék", "Közösség"] }
      ],
      consent: { text: "Hozzájárulás", version: "privacy-v6", privacyUrl: "https://creator.test/privacy" },
      successMessage: "Köszönöm.", retentionDays: 30
    } : definition(30, "published-v1");
    bindPublishedForm(db, { publishedDefinition: formDefinition, draftDefinition: formDefinition });
    await addSession(db, editorToken, "editor");
    const insert = db.prepare(`INSERT INTO form_submissions
      (id,site_id,form_id,form_version,page_id,page_revision_id,values_json,consent_text,consent_version,consent_accepted_at,received_at,expires_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`);
    insert.run(crypto.randomUUID(), siteId, formId, 1, pageId, "page-revision-v1",
      JSON.stringify({ email: "valid@example.test", message: "Valid" }),
      "Hozzájárulás", "privacy-v1", "2026-11-30T12:00:00.000Z", "2026-11-28 12:00:00", "2999-01-01 00:00:00");
    if (scenario.missingRevision) db.exec("PRAGMA foreign_keys=OFF;");
    insert.run(crypto.randomUUID(), siteId, formId, scenario.missingRevision ? 99 : 1, pageId, "page-revision-v1",
      JSON.stringify(scenario.values), "Hozzájárulás", "privacy-v1", "2026-11-30T12:00:00.000Z", "2026-11-29 12:00:00", "2999-01-01 00:00:00");

    const response = await adminFormsRoute(new Request(`https://creator.test/api/admin/forms?submissions=${formId}`, {
      headers: { Cookie: `sanci9517_session=${editorToken}` }
    }), env, siteId);
    assert.equal(response.status, 503);
    const payload = await response.json();
    assert.equal(payload.error.code, "FORM_SUBMISSION_DATA_UNAVAILABLE");
    assert.equal(Object.hasOwn(payload, "data"), false, "a valid row is not returned alongside a corrupt row");
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n, 2, "the read does not mutate or delete submissions");
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n, 0, "a failed inbox read is not logged as successful work");
  });
});

test("checkbox-group submissions export as one validated, formula-safe CSV cell", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  const groupedDefinition = {
    schemaVersion: 6,
    name: "published-checkbox-v6",
    fields: [
      { id: "email", type: "email", label: "E-mail", required: true, maxLength: 254 },
      { id: "message", type: "textarea", label: "Üzenet", required: true, maxLength: 2_000 },
      { id: "topics", type: "checkbox_group", label: "Témák", required: true, options: ["=HYPERLINK(\"https://attacker.test\")", "Partner"] }
    ],
    consent: { text: "Az üzenet kezeléséhez hozzájárulok.", version: "privacy-v6", privacyUrl: "https://creator.test/privacy" },
    successMessage: "Köszönöm, megkaptuk.",
    retentionDays: 30
  };
  bindPublishedForm(db, { publishedDefinition: groupedDefinition, draftDefinition: groupedDefinition });
  await addSession(db, adminToken, "admin");

  const submitted = await publicFormRoute(publicRequest("POST", validSubmission({
    values: { email: "creator@example.test", message: "Szia", topics: ["=HYPERLINK(\"https://attacker.test\")", "Partner"] }
  }), { headers: { "CF-Connecting-IP": "203.0.113.24" } }), env, siteId);
  assert.equal(submitted.status, 200);
  const stored = JSON.parse(db.prepare("SELECT values_json FROM form_submissions").get().values_json);
  assert.deepEqual(stored.topics, ["=HYPERLINK(\"https://attacker.test\")", "Partner"]);

  const request = new Request("https://creator.test/api/admin/forms", {
    method: "POST",
    headers: { Cookie: `sanci9517_session=${adminToken}`, Origin: "https://creator.test", "Content-Type": "application/json" },
    body: JSON.stringify({ action: "export", formId, query: "" })
  });
  const exported = await adminFormsRoute(request, env, siteId);
  assert.equal(exported.status, 200, "valid checkbox-group arrays must not be mistaken for corrupt export data");
  const csv = new TextDecoder().decode(await exported.arrayBuffer());
  assert.ok(csv.includes("\"'=HYPERLINK(\"\"https://attacker.test\"\"); Partner\""),
    "multi-select values stay in one cell and formula-like leading text is neutralized");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='form.submission.export'").get().n, 1);
  const exportAudit = JSON.parse(db.prepare("SELECT metadata_json FROM audit_log WHERE action='form.submission.export'").get().metadata_json);
  assert.deepEqual(exportAudit, { rows: 1, filtered: false, status: null, format: "csv" }, "the export audit records no submission content");

  db.prepare("UPDATE form_submissions SET values_json=?").run(JSON.stringify({ ...stored, topics: ["Unknown"] }));
  const malformed = await adminFormsRoute(new Request("https://creator.test/api/admin/forms", {
    method: "POST",
    headers: { Cookie: `sanci9517_session=${adminToken}`, Origin: "https://creator.test", "Content-Type": "application/json" },
    body: JSON.stringify({ action: "export", formId, query: "" })
  }), env, siteId);
  assert.equal(malformed.status, 503, "unknown stored options fail closed rather than being exported");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='form.submission.export'").get().n, 1,
    "malformed stored selections do not create a success audit event");
});

test("form CSV export rejects historic values that no longer satisfy their published field type", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  bindPublishedForm(db);
  await addSession(db, adminToken, "admin");
  const malformedId = crypto.randomUUID();
  db.prepare(`INSERT INTO form_submissions
    (id,site_id,form_id,form_version,page_id,page_revision_id,values_json,consent_text,consent_version,consent_accepted_at,received_at,expires_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP,'2999-01-01 00:00:00')`)
    .run(malformedId, siteId, formId, 1, pageId, "page-revision-v1",
      JSON.stringify({ email: "creator@example.test", message: "Szia", viewers: "Infinity" }),
      "Hozzájárulási szöveg", "privacy-v1", "2026-11-30T12:00:00.000Z");

  const response = await adminFormsRoute(new Request("https://creator.test/api/admin/forms", {
    method: "POST",
    headers: { Cookie: `sanci9517_session=${adminToken}`, Origin: "https://creator.test", "Content-Type": "application/json" },
    body: JSON.stringify({ action: "export", formId, query: "" })
  }), env, siteId);

  assert.equal(response.status, 503, "a historic value invalid for its versioned field type fails closed instead of being exported");
  assert.equal((await response.json()).error.code, "FORM_EXPORT_DATA_UNAVAILABLE");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='form.submission.export'").get().n, 0,
    "invalid historic data must not produce a success export audit event");
});

test("submission status filter is validated and scoped identically in inbox and Admin CSV export", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  bindPublishedForm(db);
  await addSession(db, editorToken, "editor");
  await addSession(db, adminToken, "admin");
  const insert = db.prepare(`INSERT INTO form_submissions
    (id,site_id,form_id,form_version,page_id,page_revision_id,values_json,consent_text,consent_version,consent_accepted_at,status,received_at,expires_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  const rows = [
    { id: "11111111-1111-4111-8111-111111111101", state: "new", receivedAt: "2026-11-29 12:00:00", email: "new@example.test", message: "new message", expiresAt: "2999-01-01 00:00:00" },
    { id: "11111111-1111-4111-8111-111111111102", state: "reviewed", receivedAt: "2026-11-29 11:00:00", email: "reviewed@example.test", message: "needle reviewed", expiresAt: "2999-01-01 00:00:00" },
    { id: "11111111-1111-4111-8111-111111111103", state: "reviewed", receivedAt: "2026-11-29 10:00:00", email: "reviewed-two@example.test", message: "other reviewed", expiresAt: "2999-01-01 00:00:00" },
    { id: "11111111-1111-4111-8111-111111111104", state: "archived", receivedAt: "2026-11-29 09:00:00", email: "archived@example.test", message: "archived message", expiresAt: "2999-01-01 00:00:00" },
    { id: "11111111-1111-4111-8111-111111111105", state: "archived", receivedAt: "2026-11-29 08:00:00", email: "expired@example.test", message: "expired message", expiresAt: "2000-01-01 00:00:00" }
  ];
  for (const row of rows) {
    insert.run(row.id, siteId, formId, 1, pageId, "page-revision-v1", JSON.stringify({ email: row.email, message: row.message }),
      "Hozzájárulási szöveg", "privacy-v1", "2026-11-29T12:00:00.000Z", row.state, row.receivedAt, row.expiresAt);
  }
  const foreignSiteId = "site-foreign";
  const foreignFormId = "99999999-9999-4999-8999-999999999999";
  const foreignSubmissionId = "11111111-1111-4111-8111-111111111199";
  db.prepare("INSERT INTO sites(id,name) VALUES(?,?)").run(foreignSiteId, "Másik alkotó");
  db.prepare(`INSERT INTO forms(id,site_id,name,status,current_version,published_version,retention_days)
    VALUES(?,?,?,'published',1,NULL,30)`).run(foreignFormId, foreignSiteId, "Idegen űrlap");
  db.prepare("INSERT INTO form_revisions(site_id,form_id,version,definition_json) VALUES(?,?,1,?)")
    .run(foreignSiteId, foreignFormId, JSON.stringify(definition(30, "foreign-v1")));
  db.prepare("UPDATE forms SET published_version=1 WHERE site_id=? AND id=?").run(foreignSiteId, foreignFormId);
  insert.run(foreignSubmissionId, foreignSiteId, foreignFormId, 1, pageId, "foreign-page-revision",
    JSON.stringify({ email: "foreign@example.test", message: "needle foreign site" }),
    "Idegen hozzájárulás", "foreign-v1", "2026-11-29T12:00:00.000Z", "reviewed", "2026-11-29 10:30:00", "2999-01-01 00:00:00");
  const request = (token, method, url, body) => new Request(`https://creator.test${url}`, {
    method,
    headers: {
      Cookie: `sanci9517_session=${token}`,
      ...(method === "POST" ? { Origin: "https://creator.test", "Content-Type": "application/json" } : {})
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });

  const reviewed = await adminFormsRoute(request(editorToken, "GET", `/api/admin/forms?submissions=${formId}&status=reviewed&q=needle`), env, siteId);
  assert.equal(reviewed.status, 200);
  assert.deepEqual((await reviewed.json()).data.items.map(item => item.id), [rows[1].id],
    "status and literal text filters compose while preserving form, site and expiry scopes");
  const foreignSiteForm = await adminFormsRoute(request(editorToken, "GET", `/api/admin/forms?submissions=${foreignFormId}&status=reviewed`), env, siteId);
  assert.equal(foreignSiteForm.status, 404, "a form owned by another site cannot be used to read that site's submissions");
  const oneReviewPage = await adminFormsRoute(request(editorToken, "GET", `/api/admin/forms?submissions=${formId}&status=reviewed&limit=1`), env, siteId);
  const firstPage = (await oneReviewPage.json()).data;
  assert.equal(firstPage.items.length, 1);
  assert.ok(firstPage.nextCursor, "the status-scoped page advertises only its own continuation cursor");
  const secondReviewPage = await adminFormsRoute(request(editorToken, "GET",
    `/api/admin/forms?submissions=${formId}&status=reviewed&limit=1&before=${encodeURIComponent(firstPage.nextCursor)}`), env, siteId);
  assert.deepEqual((await secondReviewPage.json()).data.items.map(item => item.id), [rows[2].id],
    "cursor pagination remains within the selected status instead of leaking other rows");
  const archived = await adminFormsRoute(request(editorToken, "GET", `/api/admin/forms?submissions=${formId}&status=archived`), env, siteId);
  assert.deepEqual((await archived.json()).data.items.map(item => item.id), [rows[3].id], "expired rows remain excluded under a status filter");

  for (const status of ["deleted", "new' OR 1=1 --"]) {
    const invalid = await adminFormsRoute(request(editorToken, "GET", `/api/admin/forms?submissions=${formId}&status=${encodeURIComponent(status)}`), env, siteId);
    assert.equal(invalid.status, 400);
    assert.equal((await invalid.json()).error.code, "INVALID_SUBMISSION_STATUS_FILTER");
  }
  const invalidExport = await adminFormsRoute(request(adminToken, "POST", "/api/admin/forms", {
    action: "export", formId, status: "deleted"
  }), env, siteId);
  assert.equal(invalidExport.status, 400);
  assert.equal((await invalidExport.json()).error.code, "INVALID_SUBMISSION_STATUS_FILTER");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='form.submission.export'").get().n, 0,
    "invalid filters cannot produce an export or a success audit record");

  const editorExport = await adminFormsRoute(request(editorToken, "POST", "/api/admin/forms", {
    action: "export", formId, status: "reviewed", query: "needle"
  }), env, siteId);
  assert.equal(editorExport.status, 403, "the filter never bypasses the Admin-only PII export grant");
  const exported = await adminFormsRoute(request(adminToken, "POST", "/api/admin/forms", {
    action: "export", formId, status: "reviewed", query: "needle"
  }), env, siteId);
  assert.equal(exported.status, 200);
  assert.equal(exported.headers.get("x-export-rows"), "1");
  const csv = await exported.text();
  assert.ok(csv.includes(rows[1].id));
  assert.ok(!csv.includes(rows[2].id) && !csv.includes(rows[0].id) && !csv.includes(rows[3].id) && !csv.includes(rows[4].id) && !csv.includes(foreignSubmissionId),
    "CSV uses the same search/status/site/form/expiry predicates as the inbox");
  const audit = JSON.parse(db.prepare("SELECT metadata_json FROM audit_log WHERE action='form.submission.export'").get().metadata_json);
  assert.deepEqual(audit, { rows: 1, filtered: true, status: "reviewed", format: "csv" },
    "the audit records the selected filter without persisting search text or submissions");
});

test("submission inbox and CSV search treat LIKE wildcards as literal text", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  bindPublishedForm(db);
  await addSession(db, editorToken, "editor");
  await addSession(db, adminToken, "admin");
  const insert = db.prepare(`INSERT INTO form_submissions
    (id,site_id,form_id,form_version,page_id,page_revision_id,values_json,consent_text,consent_version,consent_accepted_at,received_at,expires_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP,?)`);
  const add = message => {
    const id = crypto.randomUUID();
    insert.run(id, siteId, formId, 1, pageId, "page-revision-v1", JSON.stringify({ email: "test@example.test", message }),
      "Hozzájárulási szöveg", "privacy-v1", "2026-11-28T12:00:00.000Z", "2999-01-01 00:00:00");
    return id;
  };
  const percentId = add("100% complete");
  add("100 percent complete");
  const underscoreId = add("user_name");
  add("username");
  const backslashId = add("path\\name");
  add("pathname");
  const request = (token, url) => new Request(`https://creator.test${url}`, {
    headers: { Cookie: `sanci9517_session=${token}`, "Sec-Fetch-Site": "same-origin" }
  });

  for (const [query, expectedId] of [["%", percentId], ["_", underscoreId], ["\\", backslashId]]) {
    const inbox = await adminFormsRoute(request(editorToken,
      `/api/admin/forms?submissions=${formId}&q=${encodeURIComponent(query)}`), env, siteId);
    assert.equal(inbox.status, 200);
    const items = (await inbox.json()).data.items;
    assert.deepEqual(items.map(item => item.id), [expectedId], `inbox search ${query} is literal`);

    const exported = await adminFormsRoute(new Request("https://creator.test/api/admin/forms", {
      method: "POST",
      headers: { Cookie: `sanci9517_session=${adminToken}`, Origin: "https://creator.test", "Content-Type": "application/json" },
      body: JSON.stringify({ action: "export", formId, query })
    }), env, siteId);
    assert.equal(exported.status, 200);
    assert.equal(exported.headers.get("x-export-rows"), "1", `CSV search ${query} is literal`);
    const csv = await exported.text();
    assert.ok(csv.includes(expectedId));
    assert.ok(!csv.includes(expectedId === percentId ? underscoreId : percentId));
  }
});

test("contextual palette fields and one v12 submit label round-trip the real Forms service without page/schema duplication", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  await addSession(db, editorToken, "editor");
  const { appendFormPaletteField, FORM_PALETTE_TYPES } = await import("../public/editor-v2/ui/forms-inspector.js");
  const { normalizeFormDefinition } = await import("../src/core/forms-contract.ts");
  const original = definition(30, "original");
  const post = async body => adminFormsRoute(new Request("https://creator.test/api/admin/forms", {
    method: "POST", headers: {Cookie: `sanci9517_session=${editorToken}`, Origin: "https://creator.test", "Content-Type": "application/json"}, body: JSON.stringify(body)
  }), env, siteId);
  const created = await post({action: "create", definition: original});
  assert.equal(created.status, 200);
  const id = (await created.json()).data.id;
  const get = () => adminFormsRoute(new Request(`https://creator.test/api/admin/forms?formId=${id}`, {headers: {Cookie: `sanci9517_session=${editorToken}`}}), env, siteId);
  const loaded = (await (await get()).json()).data;
  assert.equal(loaded.fileUploadsEnabled, true);
  assert.equal(loaded.currentVersion, 1);
  assert.equal((await post({action: "publish", formId: id, expectedVersion: 1})).status, 200);
  const pageContent = JSON.stringify({pages: {[pageId]: {nodes: {contact: {type: "form", props: {formId: id, formBindingVersion: 1}}}}}});
  db.prepare("INSERT INTO pages(id,site_id,is_published,published_revision_id,published_content_json) VALUES(?,?,1,'page-palette-revision',?)").run(pageId, siteId, pageContent);
  const draft = structuredClone(loaded.definition);
  for (const type of FORM_PALETTE_TYPES.filter(type => type !== "submit")) assert.ok(appendFormPaletteField(draft, type, {fileUploadsEnabled: loaded.fileUploadsEnabled}));
  draft.schemaVersion = 12;
  draft.submitLabel = "Ajánlatot kérek";
  const invalid = structuredClone(draft);
  invalid.fields[0].id = invalid.fields[1].id;
  const rejected = await post({action: "save", formId: id, expectedVersion: 1, definition: invalid});
  assert.equal(rejected.status, 400);
  assert.equal((await rejected.json()).error.code, "INVALID_FORM_FIELD_ID");
  assert.equal((await post({action: "save", formId: id, expectedVersion: 1, definition: draft})).status, 200);
  const reloaded = (await (await get()).json()).data;
  assert.deepEqual(reloaded.definition, normalizeFormDefinition(draft).value);
  assert.equal(reloaded.currentVersion, 2);
  assert.equal(reloaded.publishedVersion, 1);
  assert.equal(db.prepare("SELECT published_content_json AS content FROM pages WHERE id=?").get(pageId).content, pageContent);
  const publicGet = () => publicFormRoute(publicRequest("GET", undefined, {requestFormId: id}), env, siteId);
  const before = (await (await publicGet()).json()).data;
  assert.deepEqual(before.definition, original, "only the explicitly published revision is visible publicly");
  assert.equal((await post({action: "publish", formId: id, expectedVersion: 2})).status, 200);
  const after = (await (await publicGet()).json()).data;
  assert.equal(after.version, 2);
  assert.deepEqual(after.definition, reloaded.definition);
  assert.equal(after.definition.fields.length, original.fields.length + 7);
  assert.equal(after.definition.submitLabel, "Ajánlatot kérek");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_revisions WHERE form_id=?").get(id).n, 2);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions WHERE form_id=?").get(id).n, 0, "authoring controls never submits or persists PII");
  assert.equal(db.prepare("SELECT published_content_json AS content FROM pages WHERE id=?").get(pageId).content, pageContent, "page binding stays identifier-only");
});

test("Forms rejects forward chains without mutation and publishes valid reordered rules only explicitly", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  await addSession(db, editorToken, "editor");
  const original = {...definition(30, "conditions"), schemaVersion: 2, fields: [
    {id:"topic", type:"select", label:"Téma", required:false, options:["A","B"]},
    {id:"callback", type:"checkbox", label:"Visszahívás", required:false},
    {id:"details", type:"text", label:"Részletek", required:true, condition:{fieldId:"callback",equals:true}}
  ]};
  bindPublishedForm(db, {publishedDefinition:original, draftDefinition:original});
  const save = definition => adminFormsRoute(adminJsonRequest(editorToken, "POST", {
    action:"save", formId, expectedVersion:2, definition
  }), env, siteId);
  const chain = structuredClone(original);
  chain.fields.find(field=>field.id==="callback").condition = {fieldId:"topic",equals:"B"};
  for (const fields of [chain.fields, [...chain.fields].reverse()]) {
    const rejected = await save({...chain,fields});
    assert.equal(rejected.status,400);
    assert.equal((await rejected.json()).error.code,"INVALID_FORM_CONDITION_SOURCE");
  }
  assert.deepEqual(db.prepare("SELECT current_version AS draft,published_version AS live FROM forms WHERE id=?").get(formId), {__proto__:null,draft:2,live:1});
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_revisions WHERE form_id=?").get(formId).n,2);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n,0);
  const valid = structuredClone(original);
  valid.fields.find(field=>field.id==="callback").id="contact";
  valid.fields.find(field=>field.id==="details").condition={fieldId:"contact",equals:true};
  valid.fields.reverse();
  assert.equal((await save(valid)).status,200);
  const getPublic = async () => (await (await publicFormRoute(publicRequest("GET"),env,siteId)).json()).data;
  assert.equal((await getPublic()).version,1,"Save must not move the published pointer");
  assert.deepEqual((await getPublic()).definition,original);
  const published = await adminFormsRoute(adminJsonRequest(editorToken,"POST",{action:"publish",formId,expectedVersion:3}),env,siteId);
  assert.equal(published.status,200);
  const live=await getPublic();
  assert.equal(live.version,3);
  assert.deepEqual(live.definition,valid,"dependent targets may precede their independent source");
  const hidden = await publicFormRoute(publicRequest("POST", {values:{topic:"A",contact:false,details:"hidden"},consentAccepted:true}, {
    loadedVersion:3, headers:{"CF-Connecting-IP":"203.0.113.91"}
  }),env,siteId);
  assert.equal(hidden.status,400); assert.equal((await hidden.json()).error.code,"HIDDEN_FORM_FIELD_SUBMITTED");
  const missing = await publicFormRoute(publicRequest("POST", {values:{topic:"A",contact:true},consentAccepted:true}, {
    loadedVersion:3,headers:{"CF-Connecting-IP":"203.0.113.92"}
  }),env,siteId);
  assert.equal(missing.status,400); assert.equal((await missing.json()).error.code,"FORM_FIELD_REQUIRED");
  const accepted = await publicFormRoute(publicRequest("POST", {values:{topic:"A",contact:true,details:"Visible"},consentAccepted:true}, {
    loadedVersion:3,headers:{"CF-Connecting-IP":"203.0.113.93"}
  }),env,siteId);
  assert.equal(accepted.status,200);
  const row=db.prepare("SELECT values_json,form_version FROM form_submissions").get();
  assert.equal(row.form_version,3);
  assert.deepEqual(JSON.parse(row.values_json),{topic:"A",contact:true,details:"Visible"});
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n,1);
});


test("Form history is bounded, immutable, site and actor scoped; a copied revision saves and publishes separately", async t => {
  const { db, env } = makeDb();
  t.after(() => db.close());
  env.SITE_MEMBERSHIP_ENFORCEMENT = "enabled";
  await addSession(db, editorToken, "editor");
  await addSession(db, adminToken, "admin");
  const { published, newerDraft } = bindPublishedForm(db);
  const otherSite = "site-other", otherId = "99999999-9999-4999-8999-999999999999";
  db.prepare("INSERT INTO sites(id,name) VALUES(?,?)").run(otherSite,"Other creator");
  db.prepare("INSERT INTO site_memberships(site_id,user_id,role,status) VALUES(?,?,'editor','active')").run(otherSite,"admin");
  bindPublishedForm(db,{boundSiteId:otherSite,boundFormId:otherId,boundPageId:"other-page",publishedDefinition:definition(30,"private-other")});
  const insert = db.prepare("INSERT INTO form_revisions(site_id,form_id,version,definition_json,created_by) VALUES(?,?,?,?,?)");
  for(let version=3;version<=30;version++) insert.run(siteId,formId,version,JSON.stringify(definition(2,`draft-v${version}`)),version%2?"editor":"admin");
  db.prepare("UPDATE forms SET current_version=30 WHERE id=?").run(formId);
  const fetchHistory = (extra, options={}) => {
    const requestSite=options.site||siteId, id=options.id||formId;
    const query=new URLSearchParams({formId:id,expectedOwnerId:options.expectedOwner||"editor",expectedSiteId:options.expectedSite||requestSite,...extra});
    return adminFormsRoute(adminJsonRequest(options.token||editorToken,"GET",undefined,`/api/admin/forms?${query}`),env,requestSite);
  };
  const first = await fetchHistory({history:"1"});
  assert.equal(first.status,200); assert.equal(first.headers.get("Cache-Control"),"no-store");
  const meta=(await first.json()).data;
  assert.equal(meta.currentVersion,30); assert.equal(meta.publishedVersion,1); assert.equal(meta.items.length,25);
  assert.deepEqual(meta.items.map(row=>row.version),Array.from({length:25},(_,index)=>30-index));
  assert.deepEqual(Object.keys(meta.items[0]).sort(),["createdAt","ownRevision","version"]); assert.equal(meta.items[0].ownRevision,false); assert.equal(meta.items[1].ownRevision,true);
  assert.equal(meta.nextBeforeVersion,6);
  const last=(await (await fetchHistory({history:"1",beforeVersion:"6"})).json()).data;
  assert.deepEqual(last.items.map(row=>row.version),[5,4,3,2,1]); assert.equal(last.nextBeforeVersion,null);
  const empty=(await (await fetchHistory({history:"1",beforeVersion:"1"})).json()).data;
  assert.deepEqual(empty.items,[]);
  const detail=await fetchHistory({revision:"2"}); assert.equal(detail.status,200);
  const source=(await detail.json()).data;
  assert.deepEqual(source.definition,newerDraft); assert.equal(source.currentVersion,30); assert.equal(source.publishedVersion,1);
  assert.deepEqual(source.historyContext,{ownerId:"editor",siteId});
  assert.equal((await fetchHistory({revision:"999"})).status,404);
  assert.equal((await fetchHistory({revision:"0"})).status,400);
  assert.equal((await fetchHistory({revision:"1e2"})).status,400);
  assert.equal((await fetchHistory({history:"1",revision:"2"})).status,400);
  assert.equal((await fetchHistory({history:"1",submissions:formId})).status,400);
  assert.equal((await fetchHistory({history:"1"},{id:otherId})).status,404,"other tenant's form is not enumerable");
  assert.equal((await fetchHistory({revision:"1"},{id:otherId,site:otherSite})).status,403,"copied request has no active tenant membership");
  assert.equal((await fetchHistory({history:"1"},{token:adminToken})).status,409,"account switch may not reuse old preview context");
  assert.equal((await fetchHistory({history:"1"},{expectedSite:otherSite})).status,409,"forged query site is not a trusted routing context");
  const other=await fetchHistory({revision:"1"},{site:otherSite,id:otherId,token:adminToken,expectedOwner:"admin"});
  assert.equal(other.status,200); assert.equal((await other.json()).data.definition.name,"private-other");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n,0,"read-only history does not audit or write");
  const publicBefore=await (await publicFormRoute(publicRequest("GET"),env,siteId)).json();
  assert.deepEqual(publicBefore.data.definition,published);
  const saveBody={action:"save",formId,expectedVersion:source.currentVersion,expectedOwnerId:source.historyContext.ownerId,expectedSiteId:source.historyContext.siteId,definition:source.definition};
  const switched=await adminFormsRoute(adminJsonRequest(adminToken,"POST",saveBody),env,siteId); assert.equal(switched.status,409);
  const saved=await adminFormsRoute(adminJsonRequest(editorToken,"POST",saveBody),env,siteId);
  assert.equal(saved.status,200); assert.equal((await saved.json()).data.currentVersion,31);
  assert.equal((await adminFormsRoute(adminJsonRequest(editorToken,"POST",saveBody),env,siteId)).status,409,"stale copy cannot silently overwrite a newer draft");
  const savedRow=db.prepare("SELECT current_version AS draft,published_version AS live FROM forms WHERE id=?").get(formId);
  assert.deepEqual({...savedRow},{draft:31,live:1});
  assert.deepEqual(JSON.parse(db.prepare("SELECT definition_json AS json FROM form_revisions WHERE form_id=? AND version=2").get(formId).json),newerDraft,"old revision unchanged");
  assert.deepEqual((await (await publicFormRoute(publicRequest("GET"),env,siteId)).json()).data,publicBefore.data,"copy Save doesn't republish");
  const publishBody={action:"publish",formId,expectedVersion:31,expectedOwnerId:"editor",expectedSiteId:siteId};
  assert.equal((await adminFormsRoute(adminJsonRequest(adminToken,"POST",publishBody),env,siteId)).status,409,"account switch may not publish stale scope");
  const publish=await adminFormsRoute(adminJsonRequest(editorToken,"POST",publishBody),env,siteId); assert.equal(publish.status,200);
  const publishedAfter=(await (await publicFormRoute(publicRequest("GET"),env,siteId)).json()).data;
  assert.equal(publishedAfter.version,31); assert.deepEqual(publishedAfter.definition,newerDraft);
  const corrupt=db.prepare("UPDATE form_revisions SET definition_json='{}' WHERE form_id=? AND version=2"); corrupt.run(formId);
  assert.equal((await fetchHistory({revision:"2"})).status,503,"invalid legacy/corrupt snapshot cannot be restored");
  db.prepare("DELETE FROM form_revisions WHERE form_id=? AND version=3").run(formId);
  assert.equal((await fetchHistory({history:"1",beforeVersion:"6"})).status,503,"do not silently claim a missing history interval is complete");
});

test("Form history and scope-aware Save deny exact initiating session or role lost in-flight", async t => {
  for (const [mode,expected] of [["role",403],["session",401]]) {
    const {db,env}=makeDb(); t.after(()=>db.close());
    env.SITE_MEMBERSHIP_ENFORCEMENT="enabled";
    await addSession(db,editorToken,"editor"); bindPublishedForm(db);
    const revoke=()=>mode==="role" ? db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id='editor'").run(siteId) : db.prepare("UPDATE sessions SET expires_at='2000-01-01T00:00:00Z' WHERE user_id='editor'").run();
    const restore=()=>mode==="role"?db.prepare("UPDATE site_memberships SET role='editor' WHERE site_id=? AND user_id='editor'").run(siteId):db.prepare("UPDATE sessions SET expires_at='2999-01-01T00:00:00Z' WHERE user_id='editor'").run();
    env.DB.afterHistoryRead=revoke;
    const query=new URLSearchParams({formId,expectedOwnerId:"editor",expectedSiteId:siteId,revision:"2"});
    const denied=await adminFormsRoute(adminJsonRequest(editorToken,"GET",undefined,`/api/admin/forms?${query}`),env,siteId);
    assert.equal(denied.status,expected);
    assert.equal((await denied.text()).includes("draft-v2"),false);
    restore();
    for (const action of ["save","publish","archive"]) {
      env.DB.beforeBatch=revoke;
      const deniedMutation=await adminFormsRoute(adminJsonRequest(editorToken,"POST",{action,formId,expectedVersion:2,expectedOwnerId:"editor",expectedSiteId:siteId,...(action==="save"?{definition:definition(30,"copied")}: {})}),env,siteId);
      assert.equal(deniedMutation.status,expected,`${action}: exact actor role and session required at transaction boundary`);
      assert.deepEqual({...db.prepare("SELECT current_version AS version,published_version AS published,status FROM forms WHERE id=?").get(formId)},{version:2,published:1,status:"published"});
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_revisions").get().n,2);
      assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n,0);
      restore();
    }
  }
});

test("v13 Form groups preserve scoped revisions and reject hidden/foreign uploads before any tenant writes",async t=>{
  const {db,env}=makeDb();t.after(()=>db.close());await addSession(db,editorToken,"editor");
  const original=definition(30,"legacy-v1"),foreignSite="site-second",foreignForm="31111111-1111-4111-8111-111111111111",foreignPage="32222222-2222-4222-8222-222222222222";
  bindPublishedForm(db,{publishedDefinition:original});db.prepare("INSERT INTO sites(id,name) VALUES (?,?)").run(foreignSite,"Másik alkotó");
  const v13={...definition(30,"v13"),schemaVersion:13,fields:[...definition().fields,
    {id:"topic",type:"select",label:"Téma",required:false,options:["A","B"],defaultValue:"B"},
    {id:"flag",type:"checkbox",label:"Jelölés",required:false},
    {id:"details",type:"text",label:"Részletek",required:true,conditionGroup:{mode:"all",rules:[{fieldId:"topic",equals:"A"},{fieldId:"flag",equals:true}]}},
    {id:"attachment",type:"file",label:"Fájl",required:false,conditionGroup:{mode:"any",rules:[{fieldId:"topic",equals:"A"},{fieldId:"flag",equals:true}]}}
  ]};
  bindPublishedForm(db,{publishedDefinition:v13,draftDefinition:v13,boundSiteId:foreignSite,boundFormId:foreignForm,boundPageId:foreignPage});
  const foreignSnapshot=db.prepare("SELECT * FROM forms WHERE id=?").get(foreignForm);
  const save=(value,scope={expectedOwnerId:"editor",expectedSiteId:siteId})=>adminFormsRoute(adminJsonRequest(editorToken,"POST",{action:"save",formId,expectedVersion:2,definition:value,...scope}),env,siteId);
  const bad=structuredClone(v13);bad.fields.at(-1).conditionGroup.rules[1].fieldId="foreign-only";
  assert.equal((await save(bad)).status,400);
  assert.equal((await save(v13,{expectedOwnerId:"editor",expectedSiteId:foreignSite})).status,409);
  assert.equal((await save(v13)).status,200);
  assert.equal(db.prepare("SELECT published_version FROM forms WHERE id=?").get(formId).published_version,1);
  const get=async()=> (await (await publicFormRoute(publicRequest("GET"),env,siteId)).json()).data;
  assert.deepEqual((await get()).definition,original,"saving v13 never exposes draft visibility or metadata to the public");
  const publish=await adminFormsRoute(adminJsonRequest(editorToken,"POST",{action:"publish",formId,expectedVersion:3,expectedOwnerId:"editor",expectedSiteId:siteId}),env,siteId);
  assert.equal(publish.status,200);assert.equal((await get()).version,3);assert.equal((await get()).definition.schemaVersion,13);
  assert.deepEqual(db.prepare("SELECT * FROM forms WHERE id=?").get(foreignForm),foreignSnapshot);
  const ownUpload="10000000-0000-4000-8000-000000000001",otherUpload="10000000-0000-4000-8000-000000000002",token="a".repeat(32),otherToken="b".repeat(32);
  const hashToken=async value=>Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))).toString("hex");
  const addUpload=(id,site,form,version,page,revision,tokenHash)=>db.prepare(`INSERT INTO form_submission_uploads
    (id,token_hash,site_id,form_id,form_version,page_id,page_revision_id,field_id,object_key,original_name,mime_type,size_bytes,expires_at)
    VALUES(?,?,?,?,?,?,?,'attachment',?,'safe.pdf','application/pdf',12,'2999-01-01 00:00:00')`).run(id,tokenHash,site,form,version,page,revision,`form-uploads/${id}`);
  addUpload(ownUpload,siteId,formId,3,pageId,"page-revision-v1",await hashToken(token));
  addUpload(otherUpload,foreignSite,foreignForm,1,foreignPage,`page-revision-v1-${foreignPage}`,await hashToken(otherToken));
  const send=(values,uploads=[])=>publicFormRoute(publicRequest("POST",{values:{email:"alice@example.test",message:"Teszt",...values},uploads,consentAccepted:true},{loadedVersion:3,headers:{"CF-Connecting-IP":"203.0.113.91"}}),env,siteId);
  const ref=id=>({fieldId:"attachment",uploadId:id,uploadToken:id===ownUpload?token:otherToken});
  for(const [values,refs,code] of [
    [{topic:"B",flag:false,details:"forged"},[],"HIDDEN_FORM_FIELD_SUBMITTED"],
    [{topic:"B",flag:false},[ref(ownUpload)],"HIDDEN_FORM_FIELD_SUBMITTED"],
    [{topic:"B",flag:false,attachment:[ownUpload]},[ref(ownUpload)],"HIDDEN_FORM_FIELD_SUBMITTED"],
    [{topic:"A",flag:true},[],"FORM_FIELD_REQUIRED"],
    [{topic:"A",flag:false,attachment:[otherUpload]},[ref(otherUpload)],"FORM_UPLOAD_NOT_FOUND"]
  ]){
    const response=await send(values,refs),body=await response.json();assert.equal(response.status,400,JSON.stringify(body));assert.equal(body.error.code,code);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n,0);assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submission_rate_limits").get().n,0);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submission_uploads WHERE submission_id IS NOT NULL").get().n,0);
  }
  const accepted=await send({topic:"A",flag:true,details:"Megjelenik",attachment:[ownUpload]},[ref(ownUpload)]);
  assert.equal(accepted.status,200,JSON.stringify(await accepted.clone().json()));
  const submission=db.prepare("SELECT id,site_id,form_version,values_json FROM form_submissions").get();
  assert.equal(submission.site_id,siteId);assert.equal(submission.form_version,3);assert.equal(JSON.parse(submission.values_json).details,"Megjelenik");
  assert.equal(db.prepare("SELECT submission_id FROM form_submission_uploads WHERE id=?").get(ownUpload).submission_id,submission.id);
  assert.equal(db.prepare("SELECT submission_id FROM form_submission_uploads WHERE id=?").get(otherUpload).submission_id,null);
  assert.equal((await publicFormRoute(publicRequest("GET",undefined,{requestFormId:foreignForm,requestPageId:foreignPage}),env,siteId)).status,404);
  assert.equal((await publicFormRoute(publicRequest("GET",undefined,{requestFormId:foreignForm,requestPageId:foreignPage}),env,foreignSite)).status,200);
});

test("v14 choice negation stays tenant-scoped and unpublished until explicit publish; forged hidden values and uploads fail",async t=>{
  const {db,env}=makeDb();t.after(()=>db.close());await addSession(db,editorToken,"editor");
  const original=definition(30,"legacy-v1"),foreignSite="site-second",foreignForm="31111111-1111-4111-8111-111111111111",foreignPage="32222222-2222-4222-8222-222222222222";
  bindPublishedForm(db,{publishedDefinition:original});db.prepare("INSERT INTO sites(id,name) VALUES (?,?)").run(foreignSite,"Másik alkotó");
  const advanced={...definition(30,"v14"),schemaVersion:14,fields:[...definition().fields,
    {id:"topic",type:"select",label:"Téma",required:false,options:["A","B"]},
    {id:"details",type:"text",label:"Részletek",required:true,condition:{fieldId:"topic",equals:"A",operator:"not_equals"}},
    {id:"attachment",type:"file",label:"Fájl",required:false,condition:{fieldId:"topic",equals:"A",operator:"not_equals"}}
  ]};
  bindPublishedForm(db,{publishedDefinition:advanced,draftDefinition:advanced,boundSiteId:foreignSite,boundFormId:foreignForm,boundPageId:foreignPage});
  const foreignSnapshot=db.prepare("SELECT * FROM forms WHERE id=?").get(foreignForm);
  const save=(value,scope=siteId)=>adminFormsRoute(adminJsonRequest(editorToken,"POST",{action:"save",formId,expectedVersion:2,definition:value,expectedOwnerId:"editor",expectedSiteId:scope}),env,siteId);
  assert.equal((await save({...advanced,schemaVersion:13})).status,400);
  assert.equal((await save(advanced,foreignSite)).status,409);
  assert.equal((await save(advanced)).status,200);
  const get=async()=> (await (await publicFormRoute(publicRequest("GET"),env,siteId)).json()).data;
  assert.equal((await get()).version,1);assert.deepEqual((await get()).definition,original);
  assert.equal((await adminFormsRoute(adminJsonRequest(editorToken,"POST",{action:"publish",formId,expectedVersion:3,expectedOwnerId:"editor",expectedSiteId:siteId}),env,siteId)).status,200);
  assert.equal((await get()).version,3);assert.equal((await get()).definition.schemaVersion,14);
  assert.deepEqual((await get()).definition.fields.at(-1).condition,advanced.fields.at(-1).condition);
  const pendingId="10000000-0000-4000-8000-000000000001",token="a".repeat(32);
  const tokenHash=Buffer.from(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))).toString("hex");
  db.prepare(`INSERT INTO form_submission_uploads
    (id,token_hash,site_id,form_id,form_version,page_id,page_revision_id,field_id,object_key,original_name,mime_type,size_bytes,expires_at)
    VALUES(?,?,?,?,?,?,?,'attachment',?,'safe.pdf','application/pdf',12,'2999-01-01 00:00:00')`).run(pendingId,tokenHash,siteId,formId,3,pageId,"page-revision-v1",`form-uploads/${pendingId}`);
  const ref={fieldId:"attachment",uploadId:pendingId,uploadToken:token};
  const send=(values,uploads=[])=>publicFormRoute(publicRequest("POST",{values:{email:"alice@example.test",message:"Teszt",...values},uploads,consentAccepted:true},{loadedVersion:3,headers:{"CF-Connecting-IP":"203.0.113.91"}}),env,siteId);
  for(const [values,uploads,code] of [
    [{topic:"A",details:"hidden"},[],"HIDDEN_FORM_FIELD_SUBMITTED"],
    [{details:"hidden"},[],"HIDDEN_FORM_FIELD_SUBMITTED"],
    [{topic:"A"},[ref],"HIDDEN_FORM_FIELD_SUBMITTED"],
    [{topic:"unknown",details:"forged"},[],null],
    [{topic:"B"},[],"FORM_FIELD_REQUIRED"]
  ]){
    const response=await send(values,uploads),payload=await response.json();assert.equal(response.status,400,JSON.stringify(payload));if(code)assert.equal(payload.error.code,code);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submissions").get().n,0);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM form_submission_rate_limits").get().n,0);
    assert.equal(db.prepare("SELECT submission_id FROM form_submission_uploads WHERE id=?").get(pendingId).submission_id,null);
  }
  const accepted=await send({topic:"B",details:"Látható",attachment:[pendingId]},[ref]);assert.equal(accepted.status,200,JSON.stringify(await accepted.clone().json()));
  const row=db.prepare("SELECT site_id,form_version,values_json FROM form_submissions").get();
  assert.equal(row.site_id,siteId);assert.equal(row.form_version,3);assert.equal(JSON.parse(row.values_json).details,"Látható");
  assert.deepEqual(db.prepare("SELECT * FROM forms WHERE id=?").get(foreignForm),foreignSnapshot);
  assert.equal((await publicFormRoute(publicRequest("GET",undefined,{requestFormId:foreignForm,requestPageId:foreignPage}),env,siteId)).status,404);
});


test("Inspector inbox filters and review changes require the initiating actor/site/session and original state", async t => {
  const {db,env}=makeDb(); t.after(()=>db.close());
  env.SITE_MEMBERSHIP_ENFORCEMENT="enabled";
  await addSession(db,editorToken,"editor"); await addSession(db,adminToken,"admin");
  bindPublishedForm(db);
  const otherSite="site-second-inbox", otherForm="66666666-6666-4666-8666-666666666666", otherPage="77777777-7777-4777-8777-777777777777";
  db.prepare("INSERT INTO sites(id,name) VALUES(?,?)").run(otherSite,"Másik alkotó");
  db.prepare("INSERT INTO site_memberships(site_id,user_id,role,status) VALUES(?,'admin','editor','active')").run(otherSite);
  bindPublishedForm(db,{boundSiteId:otherSite,boundFormId:otherForm,boundPageId:otherPage});
  const insert=db.prepare(`INSERT INTO form_submissions(id,site_id,form_id,form_version,page_id,page_revision_id,values_json,consent_text,consent_version,consent_accepted_at,status,received_at,expires_at) VALUES(?,?,?,1,?,?,?,'Consent','privacy-v1','2026-12-01T10:00:00Z',?,?,?)`);
  const ids=["11111111-1111-4111-8111-111111111101","11111111-1111-4111-8111-111111111102","11111111-1111-4111-8111-111111111103","11111111-1111-4111-8111-111111111104"];
  const foreign="22222222-2222-4222-8222-222222222201";
  for(const [index,id] of ids.entries())insert.run(id,siteId,formId,pageId,"page-revision-v1",JSON.stringify({email:"creator@example.test",message:index===2?"other":"needle"}),index===3?"archived":"new",`2026-12-01 ${12-index}:00:00`,"2999-01-01 00:00:00");
  insert.run(foreign,otherSite,otherForm,otherPage,"other-rev",JSON.stringify({email:"creator@example.test",message:"needle secret"}),"new","2026-12-01 12:00:00","2999-01-01 00:00:00");
  const scope={expectedOwnerId:"editor",expectedSiteId:siteId};
  const read=(extra={},token=editorToken,resolvedSite=siteId)=>adminFormsRoute(adminJsonRequest(token,"GET",undefined,`/api/admin/forms?${new URLSearchParams({submissions:formId,...scope,...extra})}`),env,resolvedSite);
  const patch=(extra={},token=editorToken,resolvedSite=siteId)=>adminFormsRoute(adminJsonRequest(token,"PATCH",{formId,submissionId:ids[0],expectedStatus:"new",status:"reviewed",...scope,...extra}),env,resolvedSite);
  const first=await read({status:"new",q:"needle",limit:"1"});assert.equal(first.status,200);const page=(await first.json()).data;
  assert.deepEqual(page.historyContext,{ownerId:"editor",siteId});assert.equal(page.formId,formId);assert.deepEqual(page.items.map(row=>row.id),[ids[0]]);assert.ok(page.nextCursor);
  const second=await read({status:"new",q:"needle",limit:"1",before:page.nextCursor});assert.equal(second.status,200);assert.deepEqual((await second.json()).data.items.map(row=>row.id),[ids[1]]);
  assert.equal((await read({},adminToken)).status,409,"stale account cannot reuse the previous inspector scope even if admin is independently authorized");
  assert.equal((await read({submissions:otherForm},editorToken)).status,404);
  assert.equal((await read({submissions:otherForm},adminToken,otherSite)).status,409);
  assert.equal((await patch({},adminToken)).status,409);
  assert.equal((await patch({submissionId:foreign})).status,404);
  assert.equal((await patch({submissionId:ids[3],expectedStatus:"archived"})).status,409);
  assert.equal((await patch({expectedStatus:"reviewed"})).status,409);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n,0);
  const revoke=()=>db.prepare("UPDATE sessions SET expires_at='2000-01-01T00:00:00Z' WHERE user_id='editor'").run();
  const restore=()=>db.prepare("UPDATE sessions SET expires_at='2999-01-01T00:00:00Z' WHERE user_id='editor'").run();
  env.DB.afterSubmissionExportRead=revoke;
  const deniedRead=await read({q:"needle"});assert.equal(deniedRead.status,401);assert.equal((await deniedRead.text()).includes("creator@example.test"),false);restore();
  env.DB.beforeBatch=revoke;
  assert.equal((await patch()).status,401);assert.equal(db.prepare("SELECT status FROM form_submissions WHERE id=?").get(ids[0]).status,"new");restore();
  env.DB.beforeBatch=()=>db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id='editor'").run(siteId);
  assert.equal((await patch()).status,403);
  db.prepare("UPDATE site_memberships SET role='editor' WHERE site_id=? AND user_id='editor'").run(siteId);
  const changed=await patch();assert.equal(changed.status,200);assert.deepEqual((await changed.json()).data,{id:ids[0],status:"reviewed",formId,historyContext:{ownerId:"editor",siteId}});
  const filtered=await read({status:"new",q:"needle"});assert.deepEqual((await filtered.json()).data.items.map(row=>row.id),[ids[1]]);
  assert.equal((await patch()).status,409,"stale review selection cannot overwrite the new state");
  assert.equal(db.prepare("SELECT status FROM form_submissions WHERE id=?").get(foreign).status,"new");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action='form.submission.status'").get().n,1);
  assert.equal(db.prepare("SELECT current_version FROM forms WHERE id=?").get(formId).current_version,2);
});

test('local explicitly enabled authored scope public form requires renderer-visible binding and immutable same-site revision',async t=>{
 const mode=process.env.YOUFREELY_LOCAL_AUTHORED_FIXTURE;if(!['1','freeze'].includes(mode))return t.skip('isolated fixture only, production remains OFF');const {AUTHORED_BREAKPOINTS_READY,AUTHORED_BREAKPOINTS_READ_READY}=await import('../src/core/authored-breakpoint-security.ts');assert.equal(AUTHORED_BREAKPOINTS_READY,mode==='1');assert.equal(AUTHORED_BREAKPOINTS_READ_READY,true);
 const {createPage,createDocument,createNode}=await import('../public/editor-v2/core/schema.js'),{authoredBreakpointId,DEFAULT_AUTHORED_BREAKPOINTS}=await import('../public/editor-v2/core/authored-breakpoint-registry.js'),{db,env}=makeDb();t.after(()=>db.close());bindPublishedForm(db);db.exec('CREATE TABLE editor_revisions(id TEXT PRIMARY KEY,page_id TEXT,version INTEGER,document_json TEXT)');
 const custom=authoredBreakpointId('81000000-0000-4000-8000-000000000001'),page=createPage({id:pageId,name:'Page'});page.revision=7;page.settings.authoredBreakpoints={version:1,scopes:[...DEFAULT_AUTHORED_BREAKPOINTS.scopes.map(item=>({...item})),{id:custom,label:'Small',maxWidth:480}]};const parent=createNode('container',{id:'parent',parentId:page.rootId}),form=createNode('form',{id:'form-one',parentId:parent.id,props:{formId,formBindingVersion:1},visibility:{desktop:false,tablet:false,mobile:false,[custom]:true},metadata:{contentVersion:1}});page.nodes.parent=parent;page.nodes[form.id]=form;page.nodes[page.rootId].children=[parent.id];parent.children=[form.id];const document=createDocument(page);document.siteId=siteId;document.revision=7;const raw=()=>JSON.stringify(document);db.prepare('INSERT INTO editor_revisions VALUES(?,?,?,?)').run('page-revision-v1',pageId,7,raw());const persist=()=>{db.prepare('UPDATE pages SET published_content_json=? WHERE id=?').run(raw(),pageId);db.prepare('UPDATE editor_revisions SET document_json=? WHERE id=?').run(raw(),'page-revision-v1');};persist();assert.equal((await publicFormRoute(publicRequest('GET'),env,siteId)).status,200);assert.equal((await publicFormRoute(publicRequest('GET'),env,'other')).status,404);document.pages[pageId].nodes.parent.visibility[custom]=false;persist();assert.equal((await publicFormRoute(publicRequest('GET'),env,siteId)).status,404);document.pages[pageId].nodes.parent.visibility[custom]=true;document.pages[pageId].nodes.parent.responsive[custom]={display:'none'};persist();assert.equal((await publicFormRoute(publicRequest('GET'),env,siteId)).status,404);delete document.pages[pageId].nodes.parent.responsive[custom];persist();db.prepare('UPDATE editor_revisions SET version=8 WHERE id=?').run('page-revision-v1');assert.equal((await publicFormRoute(publicRequest('GET'),env,siteId)).status,404);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM form_submissions').get().n,0);
});
