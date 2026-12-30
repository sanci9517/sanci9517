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

const historyMigrationName='0073_editor_component_revision_history.sql';
const historyMigrationPath=`scripts/pending/${historyMigrationName}`;
const historyMigration=readFileSync(new URL(`../${historyMigrationPath}`,import.meta.url), 'utf8');
const historyMigrationHash='1716473e91afc280f9c67d07a49db3a6183717803bcecf64b8a307d1b45008d7';
function historyFixture(){
 const db=fixture();
 for(const step of plan.steps)guardedStep(db,step);
 db.exec(plan.activation);
 return db;
}
const historySnapshot=(name,site='site-a',padding='')=>JSON.stringify({format:'sanci-editor-detached-block',version:1,name,clipboard:{siteId:site},padding});

test('0073 is exact and additive, idempotent and inert before activation, preserving every legacy and scoped row',()=>{
 assert.equal(createHash('sha256').update(historyMigration).digest('hex'),historyMigrationHash);
 assert.equal(readdirSync(new URL('../migrations/',import.meta.url)).includes(historyMigrationName),false);
 const candidate=JSON.parse(readFileSync(new URL('../scripts/d1/review-only-candidates.json',import.meta.url),'utf8'));
 const manual=JSON.parse(readFileSync(new URL('../scripts/d1/manual-migrations.json',import.meta.url),'utf8'));
 assert.deepEqual([...candidate,...manual].filter(entry=>entry.name===historyMigrationName),[{name:historyMigrationName,path:historyMigrationPath,sha256:historyMigrationHash}]);
 const db=historyFixture();
 try{
  const put=db.prepare('INSERT INTO editor_components(id,name,component_json,site_id,revision) VALUES(?,?,?,?,?)');
  put.run('scoped-a','A',historySnapshot('A'),'site-a',4);put.run('scoped-b','B',historySnapshot('B','site-b'),'site-b',7);
  const fullRows=()=>db.prepare('SELECT * FROM editor_components ORDER BY id').all().map(row=>({...row}));
  const before=fullRows();
  db.exec(historyMigration);db.exec(historyMigration);
  assert.deepEqual(fullRows(),before);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM editor_component_revisions').get().n,0);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='trigger' AND name LIKE 'editor_component_history_%'").get().n,8);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type='index' AND name LIKE 'idx_editor_component_revisions_%'").get().n,2);
  const rename=db.prepare('UPDATE editor_components SET name=?,component_json=?,revision=revision+1 WHERE id=?');
  rename.run('A2',historySnapshot('A2'),'scoped-a');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM editor_component_revisions').get().n,0);
  const preMarkerRows=fullRows();
  db.prepare('INSERT INTO d1_migrations(name) VALUES(?)').run(historyMigrationName);
  assert.deepEqual(fullRows(),preMarkerRows);
  rename.run('A3',historySnapshot('A3'),'scoped-a');
  assert.deepEqual(db.prepare('SELECT site_id,component_id,revision,name,capture_kind FROM editor_component_revisions ORDER BY revision').all().map(row=>({...row})),[
   {site_id:'site-a',component_id:'scoped-a',revision:5,name:'A2',capture_kind:'baseline'},
   {site_id:'site-a',component_id:'scoped-a',revision:6,name:'A3',capture_kind:'change'},
  ]);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM editor_component_revisions WHERE snapshot_bytes<>length(CAST(snapshot_json AS BLOB))').get().n,0);
  db.exec(historyMigration);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM editor_component_revisions').get().n,2);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
  assert.equal(db.prepare('PRAGMA quick_check').get().quick_check,'ok');
 }finally{db.close();}
});

test('0073 site byte growth cap rejects a whole master mutation, without eviction or another tenant denial',()=>{
 const db=historyFixture();
 try{
  db.exec(historyMigration);db.prepare('INSERT INTO d1_migrations(name) VALUES(?)').run(historyMigrationName);
  const put=db.prepare('INSERT INTO editor_components(id,name,component_json,site_id,revision) VALUES(?,?,?,?,1)');
  const revise=db.prepare('UPDATE editor_components SET revision=revision+1 WHERE id=?');
  const payload=historySnapshot('A','site-a','x'.repeat(159000));
  const bytes=Buffer.byteLength(payload);assert.ok(bytes<160000);
  const maxRows=Math.floor(50000000/bytes);
  const siteBytes=()=>db.prepare("SELECT COUNT(*) AS n,SUM(snapshot_bytes) AS bytes FROM editor_component_revisions WHERE site_id='site-a'").get();
  for(let n=0;n<maxRows;n++){
   const id=`component-${Math.floor(n/80)}`;
   if(n%80===0)put.run(id,'A',payload,'site-a');else revise.run(id);
  }
  assert.deepEqual({...siteBytes()},{n:maxRows,bytes:maxRows*bytes});
  const lastId=`component-${Math.floor((maxRows-1)/80)}`;
  const before=db.prepare('SELECT revision,component_json FROM editor_components WHERE id=?').get(lastId);
  assert.throws(()=>revise.run(lastId),/COMPONENT_HISTORY_LIMIT/);
  assert.deepEqual(db.prepare('SELECT revision,component_json FROM editor_components WHERE id=?').get(lastId),before);
  assert.deepEqual({...siteBytes()},{n:maxRows,bytes:maxRows*bytes});
  put.run('other-tenant','B',historySnapshot('B','site-b'),'site-b');
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM editor_component_revisions WHERE site_id='site-b'").get().n,1);
 }finally{db.close();}
});

const scopeHistoryName='0143_editor_component_authored_breakpoint_history.sql',scopeHistoryPath=`scripts/pending/${scopeHistoryName}`,scopeHistorySql=readFileSync(new URL(`../${scopeHistoryPath}`,import.meta.url),'utf8'),scopeHistoryHash='6739cc94545622984e6aab98131fa20b45c3070b236378ca57362b336d538e58';
const schemaHash=sql=>createHash('sha256').update(sql).digest('hex');
const scopeId='bp_81000000-0000-4000-8000-000000000001';
const scopeSnapshot=(name,site='site-a')=>({format:'sanci-editor-detached-block',version:2,name,clipboard:{format:'sanci-editor-node-clipboard',version:2,siteId:site,pageId:'library-snapshot',documentRevision:0,pageRevision:0,registry:{version:1,scopes:[{id:'desktop',label:'Desktop',maxWidth:null},{id:'tablet',label:'Tablet',maxWidth:900},{id:'mobile',label:'Mobile',maxWidth:700},{id:scopeId,label:'Small',maxWidth:480}]},rootIds:['node'],nodes:{node:{id:'node'}}}});
test('0143 exact manual-only atomic upgrade replaces one exact trigger, retains all V1 history and enforces marker/new V2 shape and immutable protection',()=>{
 assert.equal(schemaHash(scopeHistorySql),scopeHistoryHash);assert.equal(readdirSync(new URL('../migrations/',import.meta.url)).includes(scopeHistoryName),false);const manifests=[...JSON.parse(readFileSync(new URL('../scripts/d1/review-only-candidates.json',import.meta.url),'utf8'))];const applied=JSON.parse(readFileSync(new URL('../scripts/d1/manual-migrations.json',import.meta.url),'utf8'));assert.deepEqual([...manifests,...applied].filter(row=>row.name===scopeHistoryName),[{name:scopeHistoryName,path:scopeHistoryPath,sha256:scopeHistoryHash}]);
 const db=historyFixture();try{db.exec(historyMigration);db.prepare('INSERT INTO d1_migrations(name) VALUES(?)').run(historyMigrationName);const put=db.prepare('INSERT INTO editor_components(id,name,component_json,site_id,revision) VALUES(?,?,?,?,1)'),revise=db.prepare('UPDATE editor_components SET revision=revision+1,name=?,component_json=? WHERE id=?');put.run('old','A',historySnapshot('A'),'site-a');revise.run('A2',historySnapshot('A2'),'old');put.run('other','B',historySnapshot('B','site-b'),'site-b');const rows=()=>({master:db.prepare('SELECT * FROM editor_components ORDER BY id').all(),history:db.prepare('SELECT * FROM editor_component_revisions ORDER BY site_id,component_id,revision').all()}),objects=()=>Object.fromEntries(db.prepare("SELECT name,sql FROM sqlite_master WHERE name LIKE 'editor_component_history_%' OR name LIKE 'idx_editor_component_revisions_%'").all().map(row=>[row.name,schemaHash(row.sql)])),before=rows(),oldObjects=objects();assert.equal(oldObjects.editor_component_history_insert_guard,'67646a46723f6c204700e6eac8f41374715fd60902b69a1d29911bfdbe35d5ee');assert.throws(()=>put.run('v2','Scope',JSON.stringify(scopeSnapshot('Scope')),'site-a'),/COMPONENT_HISTORY_INVALID/);assert.deepEqual(rows(),before);
 db.exec('BEGIN');db.exec(scopeHistorySql);db.exec('COMMIT');assert.deepEqual(rows(),before);const afterObjects=objects();assert.deepEqual(Object.keys(afterObjects).sort(),Object.keys(oldObjects).sort());assert.equal(afterObjects.editor_component_history_insert_guard,'afee9dd298625c80c83bf89626c02639f6562c6611617effbca2b7a7bb299046');for(const name of Object.keys(oldObjects))if(name!=='editor_component_history_insert_guard')assert.equal(afterObjects[name],oldObjects[name]);assert.throws(()=>put.run('v2','Scope',JSON.stringify(scopeSnapshot('Scope')),'site-a'),/COMPONENT_HISTORY_INVALID/);assert.deepEqual(rows(),before);
 db.prepare('INSERT INTO d1_migrations(name) VALUES(?)').run(scopeHistoryName);assert.deepEqual(rows(),before);
 for(const mutate of [s=>s.version=3,s=>s.clipboard.siteId='site-b',s=>s.clipboard.pageId='forged',s=>s.clipboard.pageRevision=1,s=>s.clipboard.registry.scopes[3].id='bp_invalid',s=>s.clipboard.registry.scopes[3].maxWidth=900,s=>s.clipboard.registry.scopes.push({...s.clipboard.registry.scopes[3]}),s=>s.clipboard.registry.scopes[3].label='Mobile']){const invalid=scopeSnapshot('Scope');mutate(invalid);assert.throws(()=>put.run('v2','Scope',JSON.stringify(invalid),'site-a'),/COMPONENT_HISTORY_INVALID/);assert.deepEqual(rows(),before);}
 put.run('v2','Scope',JSON.stringify(scopeSnapshot('Scope')),'site-a');revise.run('Scope2',JSON.stringify(scopeSnapshot('Scope2')),'v2');assert.equal(db.prepare("SELECT COUNT(*) AS n FROM editor_component_revisions WHERE component_id='v2'").get().n,2);assert.throws(()=>db.prepare("UPDATE editor_component_revisions SET name='forged' WHERE component_id='v2'").run(),/IMMUTABLE/);assert.throws(()=>db.prepare("DELETE FROM editor_component_revisions WHERE component_id='v2'").run(),/IMMUTABLE/);assert.throws(()=>db.prepare("INSERT OR REPLACE INTO editor_component_revisions SELECT * FROM editor_component_revisions WHERE component_id='v2' AND revision=1").run(),/INVALID/);assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);assert.equal(db.prepare('PRAGMA quick_check').get().quick_check,'ok');
 }finally{db.close();}
});
