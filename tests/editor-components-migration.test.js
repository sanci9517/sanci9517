import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import { build0034ReleasePlan, CANDIDATE_SHA256, MIGRATION_NAME } from "./review/prepare-0034-release.mjs";

const path = `scripts/pending/${MIGRATION_NAME}`;
const migration = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const legacyDDL = readFileSync(new URL("../migrations/0002_editor_platform.sql", import.meta.url), "utf8").match(/CREATE TABLE IF NOT EXISTS editor_components \([\s\S]*?\n\);/)[0];
const plan = build0034ReleasePlan();
function fixture() {
  const db = new DatabaseSync(":memory:");
  db.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT);
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT);
    CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY AUTOINCREMENT,name TEXT NOT NULL UNIQUE);
    INSERT INTO sites VALUES('site-a','A'),('site-b','B');
    INSERT INTO users VALUES('owner','owner@example.test');
    ${legacyDDL}
    INSERT INTO editor_components(id,name,component_json,created_by,updated_at) VALUES
      ('legacy-1','Unassigned sample','{"legacy":true}','owner','2025-01-01 10:11:12'),
      ('legacy-2','Retain byte-for-byte','unexpected legacy bytes',NULL,'2025-02-02 01:02:03');`);
  const add = db.prepare("INSERT INTO d1_migrations(name) VALUES(?)");
  for(let i=1;i<=38;i++)add.run(`historical-${i}.sql`);
  add.run("0033_forms_submission_uploads.sql");
  return db;
}
const rows = db => db.prepare("SELECT id,name,component_json,created_by,updated_at FROM editor_components ORDER BY id").all().map(row=>({...row}));
function guardedStep(db,step) {
  const state=db.prepare(step.stateSql).get().state;
  if(state==="missing")db.exec(step.sql);
  else assert.equal(state,"ready",`unexpected ${step.object} schema; manual rollout must stop`);
  assert.equal(db.prepare(step.stateSql).get().state,"ready");
}

test("0034 is an exact hash-pinned additive candidate, never in automatic migrations",()=>{
  assert.equal(createHash("sha256").update(migration).digest("hex"),CANDIDATE_SHA256);
  assert.equal(plan.sha256,CANDIDATE_SHA256);
  assert.equal(plan.steps.length,4);
  assert.deepEqual(plan.steps.map(step=>step.object),["site_id","revision","archived_at","idx_editor_components_site_archive_updated"]);
  assert.ok(plan.steps.every(step=>/^SELECT\b/i.test(step.stateSql)));
  assert.ok(plan.steps.slice(0,3).every(step=>/^ALTER TABLE editor_components ADD COLUMN/.test(step.sql)));
  assert.match(plan.steps[3].sql,/^CREATE INDEX idx_editor_components_site_archive_updated/);
  assert.doesNotMatch(plan.steps.map(step=>step.sql).join("\n"),/\b(?:DROP\s|DELETE\s+FROM|UPDATE\s+editor_components|INSERT\s+INTO|REPLACE\s+INTO)\b/i);
  assert.match(plan.activation,/COUNT\(\*\) FROM d1_migrations\)=39/);
  assert.match(plan.activation,/0033_forms_submission_uploads\.sql/);
  assert.match(plan.activation,/NOT EXISTS\(SELECT 1 FROM pragma_foreign_key_check\)/);
  assert.equal(readdirSync(new URL("../migrations/",import.meta.url)).includes(MIGRATION_NAME),false);
  const candidate=JSON.parse(readFileSync(new URL("../scripts/d1/review-only-candidates.json",import.meta.url),"utf8"));
  const manual=JSON.parse(readFileSync(new URL("../scripts/d1/manual-migrations.json",import.meta.url),"utf8"));
  const entries=[...candidate,...manual].filter(entry=>entry.name===MIGRATION_NAME);
  assert.deepEqual(entries,[{name:MIGRATION_NAME,path,sha256:CANDIDATE_SHA256}],"exact candidate or verified manual entry must exist in one registry only");
  // Later migrations may be appended after this reviewed 0034 candidate. The
  // candidate's safety is proved by its exact hash and single registry entry,
  // not by requiring it to remain the latest migration forever.
});

test("0034 guarded ALTER statements resume an interrupted install, preserving every legacy byte and ownership",()=>{
  const db=fixture();
  try {
    const before=rows(db),preflight=db.prepare(plan.preflight).get();
    assert.deepEqual({...preflight},{ledger_rows:39,ledger_latest:"0033_forms_submission_uploads.sql",component_rows:2,sites:2,original_columns_ready:1,foreign_key_violations:0});
    assert.equal(db.prepare(plan.steps[0].stateSql).get().state,"missing");
    assert.equal(db.prepare(plan.steps[1].stateSql).get().state,"invalid","out-of-order ALTER is not a valid missing state");
    for(const step of plan.steps.slice(0,2))guardedStep(db,step);
    for(const step of plan.steps)guardedStep(db,step);
    db.exec(plan.activation);db.exec(plan.activation);
    assert.deepEqual(rows(db),before);
    assert.deepEqual(db.prepare("SELECT site_id,revision,archived_at FROM editor_components ORDER BY id").all().map(row=>({...row})),[
      {site_id:null,revision:1,archived_at:null},{site_id:null,revision:1,archived_at:null}
    ]);
    assert.deepEqual({...db.prepare(plan.postflight).get()},{ledger_rows:40,ledger_latest:MIGRATION_NAME,marker_rows:1,component_rows:2,assigned_or_modified_legacy_rows:0,foreign_key_violations:0,site_ready:1,revision_ready:1,archive_ready:1,index_ready:1});
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM editor_components WHERE site_id=?").get("site-a").n,0,"legacy rows are not assigned simply because an owner currently has a site");
    assert.equal(db.prepare("PRAGMA quick_check").get().quick_check,"ok");
  }finally{db.close();}
});

test("0034 foreign-key, bounded revision and activation constraints fail closed",()=>{
  const db=fixture();
  try{
    for(const step of plan.steps)guardedStep(db,step);
    const put=db.prepare("INSERT INTO editor_components(id,name,component_json,site_id,revision) VALUES(?,?,'{}',?,?)");
    assert.throws(()=>put.run("bad-site","x","missing",1),/FOREIGN KEY/);
    for(const revision of [0,2_147_483_648,1.5,"bad"]){assert.throws(()=>put.run("bad-rev","x","site-a",revision),/CHECK/);}
    put.run("scoped","x","site-a",1);
    assert.throws(()=>db.prepare("DELETE FROM sites WHERE id='site-a'").run(),/FOREIGN KEY/);
    db.exec(plan.activation);
    assert.equal(db.prepare("SELECT COUNT(*) AS n FROM d1_migrations WHERE name=?").get(MIGRATION_NAME).n,0,"unexpected assigned rows must block activation");
  }finally{db.close();}
  const stale=fixture();
  try{
    stale.prepare("DELETE FROM d1_migrations WHERE name='0033_forms_submission_uploads.sql'").run();
    for(const step of plan.steps)guardedStep(stale,step);
    stale.exec(plan.activation);
    assert.equal(stale.prepare("SELECT COUNT(*) AS n FROM d1_migrations WHERE name=?").get(MIGRATION_NAME).n,0);
  }finally{stale.close();}
  const partial=fixture();
  try{
    partial.exec("ALTER TABLE editor_components ADD COLUMN site_id INTEGER");
    assert.equal(partial.prepare(plan.steps[0].stateSql).get().state,"invalid");
    assert.equal(partial.prepare(plan.steps[1].stateSql).get().state,"invalid");
  }finally{partial.close();}
  const badIndex=fixture();
  try{
    for(const step of plan.steps.slice(0,3))guardedStep(badIndex,step);
    badIndex.exec("CREATE INDEX idx_editor_components_site_archive_updated ON editor_components(id)");
    assert.equal(badIndex.prepare(plan.steps[3].stateSql).get().state,"invalid");
    badIndex.exec(plan.activation);
    assert.equal(badIndex.prepare("SELECT COUNT(*) AS n FROM d1_migrations WHERE name=?").get(MIGRATION_NAME).n,0);
  }finally{badIndex.close();}
});
