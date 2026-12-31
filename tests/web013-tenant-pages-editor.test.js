import assert from 'node:assert/strict';
import {observedLifecycleRequest,fixturePageEpoch,fixtureListEpoch} from './helpers/page-lifecycle-epoch-fixture.mjs';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { hashSessionToken } from '../src/core/auth/session.ts';
import { adminPagesRoute } from '../src/routes/admin/pages.ts';
import { adminEditorRoute } from '../src/routes/admin/editor.ts';
import {validatePublishDocument} from '../src/core/editor-validation.ts';
import {collectPublicationAssetIds} from '../src/core/editor-publication.ts';
import {MEDIA_ASSET_ID,backgroundImageValue} from '../public/editor-v2/core/background-asset.js';

async function fixture(t, enabled=true) {
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());
  db.exec(`
    CREATE TABLE site_settings(key TEXT PRIMARY KEY,value_json TEXT NOT NULL,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT);
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
    CREATE TABLE sessions(token_hash TEXT,user_id TEXT,expires_at TEXT);
    CREATE TABLE site_memberships(site_id TEXT,user_id TEXT,role TEXT,status TEXT,PRIMARY KEY(site_id,user_id));
    CREATE TABLE pages(id TEXT PRIMARY KEY,site_id TEXT,slug TEXT,title TEXT,description TEXT,content_json TEXT,
      published_content_json TEXT,published_revision_id TEXT,is_published INTEGER,sort_order INTEGER DEFAULT 0,
      archived_at TEXT,published_slug TEXT,published_title TEXT,published_description TEXT,published_at TEXT,
      parent_page_id TEXT,published_parent_page_id TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP,updated_at TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE editor_revisions(id TEXT PRIMARY KEY,page_id TEXT,version INTEGER,document_json TEXT,
      created_by TEXT,note TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP,UNIQUE(page_id,version));
    CREATE TABLE page_slug_redirects(site_id TEXT,from_slug TEXT,page_id TEXT,PRIMARY KEY(site_id,from_slug));
    CREATE TABLE media(id TEXT PRIMARY KEY,site_id TEXT NOT NULL,object_key TEXT NOT NULL,mime_type TEXT NOT NULL,original_name TEXT NOT NULL,size_bytes INTEGER NOT NULL,alt_text TEXT NOT NULL DEFAULT '',rights_expires_on TEXT NOT NULL DEFAULT '',rights_consent_status TEXT NOT NULL DEFAULT 'unknown',created_at TEXT DEFAULT CURRENT_TIMESTAMP,archived_at TEXT DEFAULT NULL);
    CREATE TABLE site_domains(hostname TEXT,site_id TEXT,status TEXT,verified_at TEXT,verification_method TEXT);
    INSERT INTO site_domains VALUES ('trusted.example.test','other','verified','2026-11-01','test'),('default.example.test','site-default','verified','2026-11-01','test');
    CREATE TABLE audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);
    INSERT INTO sites VALUES ('site-default','active'),('other','active');
    INSERT INTO users VALUES ('admin','a@test','Admin','admin',1),('editor','e@test','Editor','viewer',1),('viewer','v@test','Viewer','viewer',1);
    INSERT INTO site_memberships VALUES ('site-default','admin','admin','active'),('other','editor','editor','active'),('other','viewer','viewer','active');
    CREATE TRIGGER pages_draft_parent_guard BEFORE UPDATE OF parent_page_id ON pages
    WHEN NEW.parent_page_id IS NOT NULL BEGIN
      SELECT RAISE(ABORT,'INVALID_PAGE_PARENT') WHERE NEW.archived_at IS NOT NULL OR NOT EXISTS (
        SELECT 1 FROM pages parent WHERE parent.id=NEW.parent_page_id AND parent.site_id=NEW.site_id AND parent.archived_at IS NULL
      );
    END;
  `);
  for(const name of ['admin','editor','viewer'])db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(await hashSessionToken(name),name,'2999-01-01');
  const document=(id,text='Original')=>({type:'sanci-page-document',schemaVersion:1,activePageId:id,revision:1,pages:{[id]:{id,rootId:'root',nodes:{root:{id:'root',type:'root',parentId:null,children:[],props:{text}}}}}});
  for(const [id,site] of [['a','site-default'],['b','other']]){
    const json=JSON.stringify(document(id));
    db.prepare(`INSERT INTO pages(id,site_id,slug,title,description,content_json,published_content_json,
      published_revision_id,is_published,published_slug,published_title,published_description)
      VALUES(?,?,?,?,?,?,?,?,1,?,?,?)`).run(id,site,id,'Title','Description',json,json,`r-${id}`,id,'Title','Description');
    db.prepare('INSERT INTO editor_revisions(id,page_id,version,document_json) VALUES(?,?,1,?)').run(`r-${id}`,id,json);
  }
  let beforeBatch=null,afterAll=null;
  const env={SITE_HOST_BINDINGS:JSON.stringify({'default.example.test':'site-default','trusted.example.test':'other'}),...(enabled?{SITE_MEMBERSHIP_ENFORCEMENT:'enabled'}:{}),DB:{
    prepare(sql){const stmt=db.prepare(sql);let params=[];return {bind(...values){params=values;return this;},async first(){return stmt.get(...params)??null;},async all(){const results=stmt.all(...params);if(afterAll)afterAll(sql,results);return {results};},run(){return {meta:{changes:Number(stmt.run(...params).changes)}};}};},
    async batch(statements){const hook=beforeBatch;beforeBatch=null;if(hook)hook();db.exec('BEGIN');try{const result=statements.map(s=>s.run());db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}}
  }};
  const call=(route,user,site,method='GET',body,query='')=>route(observedLifecycleRequest(db,`https://${site==='site-default'?'default':'trusted'}.example.test/api/admin/${route===adminPagesRoute?'pages':'editor'}${query||(route===adminEditorRoute&&method==='GET'?`?pageId=${site==='site-default'?'a':'b'}`:'')}`,{
    method,headers:user?{Cookie:`sanci9517_session=${user}`}:{},...(body!==undefined?{body:JSON.stringify(body)}:{})
  },site),env,site);
  return {db,env,document,setBeforeBatch(hook){beforeBatch=hook;},setAfterAll(hook){afterAll=hook;},pages:(...args)=>call(adminPagesRoute,...args),editor:(...args)=>call(adminEditorRoute,...args)};
}

test('Pages and Editor enforce tenant membership before reads and writes',async t=>{
  const f=await fixture(t);const before=f.db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n;
  for(const route of [f.pages,f.editor]){
    assert.equal((await route('', 'other')).status,401);
    assert.equal((await route('admin','other')).status,403);
    assert.equal((await route('viewer','other')).status,403);
    assert.equal((await route('editor','other')).status,200);
    assert.equal((await route('editor','site-default')).status,403);
    if(route===f.editor)assert.equal((await route('editor','other','POST',{pageId:'a',expectedVersion:1,document:f.document('a'),publish:false})).status,404);
  }
  assert.equal((await f.pages('editor','other','PATCH',{id:'a',title:'Intrusion'})).status,404);
  assert.equal((await f.pages('editor','other','DELETE',{id:'a'})).status,404);
  assert.equal((await f.pages('editor','other','POST',{sourcePageId:'a',slug:'copy',title:'Copy'})).status,404);
  assert.equal((await f.editor('editor','other','PUT',{pageId:'a',version:1,expectedVersion:1})).status,404);
  assert.equal(f.db.prepare('SELECT title FROM pages WHERE id=?').get('a').title,'Title');
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n,before);
});

test('TEN-10 two tenants can save only their own pages when a write forges the other tenant target',async t=>{
  const f=await fixture(t);
  const snapshot=()=>({
    pages:f.db.prepare('SELECT id,site_id,content_json,published_content_json,published_revision_id,is_published FROM pages ORDER BY id').all(),
    revisions:f.db.prepare('SELECT id,page_id,version,document_json FROM editor_revisions ORDER BY page_id,version').all(),
    audits:f.db.prepare('SELECT id,user_id,action,entity_type,entity_id,metadata_json FROM audit_log ORDER BY id').all()
  });

  // Both distinct tenant identities must have a usable own-site Save path.
  for(const [user,site,pageId,label] of [
    ['admin','site-default','a','default tenant'],
    ['editor','other','b','second tenant']
  ]){
    const own=await f.editor(user,site,'POST',{
      pageId,expectedVersion:1,document:f.document(pageId,`${label} own draft`),publish:false
    });
    assert.equal(own.status,200,`${label} own-site Save succeeds`);
    const saved=JSON.parse(f.db.prepare('SELECT content_json FROM pages WHERE id=?').get(pageId).content_json);
    assert.equal(saved.pages[pageId].nodes.root.props.text,`${label} own draft`);
  }

  const before=snapshot();
  for(const [user,site,targetPage,foreignLabel] of [
    ['admin','site-default','b','second tenant'],
    ['editor','other','a','default tenant']
  ]){
    const denied=await f.editor(user,site,'POST',{
      pageId:targetPage,
      expectedVersion:2,
      document:f.document(targetPage,`forged write into ${foreignLabel}`),
      publish:false
    });
    assert.equal(denied.status,404,`${user} cannot target the other tenant page by ID`);
    assert.deepEqual(snapshot(),before,'a rejected cross-tenant write leaves both tenants, revisions and audit unchanged');
  }
});

test('EDT-011 published route dependency inventory is tenant fenced, bounded and read only',async t=>{
 const f=await fixture(t),published=f.document('b','Published route source');
 published.siteId='other';published.pages.b.slug='b';
 published.pages.b.nodes.root.props.href='/p/b?private=do-not-return#section';
 f.db.prepare("UPDATE pages SET published_content_json=?,published_slug='b',is_published=1 WHERE id='b'").run(JSON.stringify(published));
 const before=f.db.prepare("SELECT published_content_json FROM pages WHERE id='b'").get().published_content_json;
 const response=await rawPage(f,'other','GET',undefined,'?publishedRouteUsages=1&slug=b');
 assert.equal(response.status,200);const payload=await response.json();
 assert.equal(payload.data.complete,true);assert.equal(payload.data.references.length,1);
 assert.deepEqual(payload.data.references.map(({sourcePageId,sourcePageName,displayHref})=>({sourcePageId,sourcePageName,displayHref})),[
  {sourcePageId:'b',sourcePageName:'Title',displayHref:'/p/b#section'}
 ]);
 assert.equal(JSON.stringify(payload).includes('private=do-not-return'),false,'query secrets are redacted');
 assert.equal(JSON.stringify(payload).includes('Published route source'),false,'raw published snapshot content is never returned');
 assert.equal((await rawPage(f,'other','GET',undefined,'?publishedRouteUsages=1&slug=a')).status,200,'foreign tenant slugs cannot be observed');
 assert.equal((await f.pages('viewer','other','GET',undefined,'?publishedRouteUsages=1&slug=b')).status,403,'published dependency inventory requires tenant Editor access');
 assert.equal(f.db.prepare("SELECT published_content_json FROM pages WHERE id='b'").get().published_content_json,before,'inventory is read only');
 f.db.prepare("UPDATE pages SET published_content_json='{' WHERE id='b'").run();
 const broken=await rawPage(f,'other','GET',undefined,'?publishedRouteUsages=1&slug=b');
 assert.equal(broken.status,409,'corrupt snapshots fail closed rather than returning partial results');
 assert.equal((await broken.json()).error.code,'PUBLISHED_ROUTE_CATALOG_INCOMPLETE');
 assert.equal((await rawPage(f,'other','GET',undefined,'?publishedRouteUsages=1&slug=b&extra=1')).status,400,'unexpected query fields are rejected');
});

test('EDT-001 Page Model save/reload round-trips and malformed stored hierarchies fail closed',async t=>{
  const f=await fixture(t),publishedBefore=f.db.prepare("SELECT published_content_json,published_revision_id,is_published FROM pages WHERE id='b'").get();
  const document=f.document('b','EDT-001 round trip');
  const saved=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:1,document,publish:false});
  assert.equal(saved.status,200,'a valid v1 Page Model saves');
  const reloaded=await f.editor('editor','other');
  assert.equal(reloaded.status,200);
  const reloadedDocument=(await reloaded.json()).data.page.document;
  assert.equal(reloadedDocument.type,'sanci-page-document');
  assert.equal(reloadedDocument.schemaVersion,1);
  assert.equal(reloadedDocument.siteId,'other','the authorized route supplies the tenant scope');
  assert.equal(reloadedDocument.activePageId,'b');
  assert.equal(reloadedDocument.pages.b.nodes.root.props.text,'EDT-001 round trip');
  assert.equal(reloadedDocument.pages.b.revision,2);
  const savedPage=f.db.prepare("SELECT content_json,published_content_json,published_revision_id,is_published FROM pages WHERE id='b'").get();
  assert.equal(savedPage.published_content_json,publishedBefore.published_content_json,'Save leaves the published snapshot byte-for-byte unchanged');
  assert.equal(savedPage.published_revision_id,publishedBefore.published_revision_id);
  assert.equal(savedPage.is_published,publishedBefore.is_published);

  const invalidCases=[
    ['unsupported Page Model schema',candidate=>{candidate.schemaVersion=2}],
    ['rootId pointing at a non-root node',candidate=>{candidate.pages.b.rootId='leaf';candidate.pages.b.nodes.leaf={id:'leaf',type:'text',parentId:'root',children:[],props:{text:'Not a root'}}}],
    ['missing root node',candidate=>{delete candidate.pages.b.nodes.root}],
    ['wrong root type',candidate=>{candidate.pages.b.nodes.root.type='section'}],
    ['wrong root parent',candidate=>{candidate.pages.b.nodes.root.parentId='foreign'}],
    ['dangling child',candidate=>{candidate.pages.b.nodes.root.children=['missing']}],
    ['orphan node',candidate=>{candidate.pages.b.nodes.detached={id:'detached',type:'text',parentId:'root',children:[],props:{text:'Orphan'}}}],
    ['duplicate child reference',candidate=>{candidate.pages.b.nodes.root.children=['leaf','leaf'];candidate.pages.b.nodes.leaf={id:'leaf',type:'text',parentId:'root',children:[],props:{text:'Duplicate'}}}],
    ['mismatched parent reference',candidate=>{candidate.pages.b.nodes.root.children=['leaf'];candidate.pages.b.nodes.leaf={id:'leaf',type:'text',parentId:'foreign',children:[],props:{text:'Parent mismatch'}}}],
    ['hierarchy cycle',candidate=>{candidate.pages.b.nodes.root.children=['child'];candidate.pages.b.nodes.child={id:'child',type:'container',parentId:'root',children:['root']}}]
  ];
  for(const [label,corrupt] of invalidCases){
    const candidate=structuredClone(document);corrupt(candidate);
    const raw=JSON.stringify(candidate);f.db.prepare("UPDATE pages SET content_json=? WHERE id='b'").run(raw);
    const before={
      page:f.db.prepare("SELECT content_json,published_content_json,published_revision_id,is_published FROM pages WHERE id='b'").get(),
      revisions:f.db.prepare("SELECT id,version,document_json FROM editor_revisions WHERE page_id='b' ORDER BY version").all(),
      audits:f.db.prepare("SELECT id,action,entity_id,metadata_json FROM audit_log ORDER BY id").all()
    };
    const response=await f.editor('editor','other');
    assert.equal(response.status,409,`${label} must not reach the Editor client`);
    assert.equal((await response.json()).error.code,'PAGE_NOT_MIGRATED',`${label} has an explicit recoverable load error`);
    assert.deepEqual(f.db.prepare("SELECT content_json,published_content_json,published_revision_id,is_published FROM pages WHERE id='b'").get(),before.page,`${label} GET does not rewrite either snapshot`);
    assert.deepEqual(f.db.prepare("SELECT id,version,document_json FROM editor_revisions WHERE page_id='b' ORDER BY version").all(),before.revisions,`${label} GET creates no revision`);
    assert.deepEqual(f.db.prepare("SELECT id,action,entity_id,metadata_json FROM audit_log ORDER BY id").all(),before.audits,`${label} GET creates no audit record`);
  }
});

test('PAGE-11 structurally invalid draft saves fail closed before pages, revisions, audit or public snapshot change',async t=>{
  const f=await fixture(t),valid=f.document('b','Valid repaired draft');
  const originalPublished=f.db.prepare("SELECT published_content_json,published_revision_id,is_published FROM pages WHERE id='b'").get();
  const snapshot=()=>({
    pages:f.db.prepare('SELECT * FROM pages ORDER BY id').all(),
    revisions:f.db.prepare('SELECT * FROM editor_revisions ORDER BY id').all(),
    audits:f.db.prepare('SELECT * FROM audit_log ORDER BY id').all()
  });
  const invalidCases=[
    ['dangling child','INVALID_EDITOR_HIERARCHY',candidate=>{candidate.pages.b.nodes.root.children=['missing']}],
    ['orphan node','INVALID_EDITOR_HIERARCHY',candidate=>{candidate.pages.b.nodes.detached={id:'detached',type:'text',parentId:'root',children:[],props:{text:'Not linked'}}}],
    ['duplicate child reference','INVALID_EDITOR_HIERARCHY',candidate=>{candidate.pages.b.nodes.root.children=['leaf','leaf'];candidate.pages.b.nodes.leaf={id:'leaf',type:'text',parentId:'root',children:[],props:{text:'Repeated'}}}],
    ['hierarchy cycle','INVALID_EDITOR_HIERARCHY',candidate=>{candidate.pages.b.nodes.root.children=['child'];candidate.pages.b.nodes.child={id:'child',type:'container',parentId:'root',children:['root']}}],
    ['foreign extra page record','INVALID_EDITOR_DOCUMENT',candidate=>{candidate.pages.foreign={id:'foreign',rootId:'root',nodes:{root:{id:'root',type:'root',parentId:null,children:[]}}}}],
    ['root with a parent','INVALID_EDITOR_HIERARCHY',candidate=>{candidate.pages.b.nodes.root.parentId='detached'}]
  ];
  const before=snapshot();
  for(const [label,errorCode,corrupt] of invalidCases){
    const candidate=structuredClone(valid);corrupt(candidate);
    const response=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:1,document:candidate,publish:false});
    assert.equal(response.status,400,`${label} must be rejected before persistence`);
    assert.equal((await response.json()).error.code,errorCode,`${label} returns its stable structural draft error`);
    assert.deepEqual(snapshot(),before,`${label} cannot partially change drafts, revisions, audit or the public snapshot`);
  }

  const repaired=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:1,document:valid,publish:false});
  assert.equal(repaired.status,200,'a valid repair can Save after every rejected structural payload');
  const saved=await repaired.json();assert.equal(saved.data.published,false,'the repair stays draft-only');
  assert.equal(f.db.prepare("SELECT content_json FROM pages WHERE id='b'").get().content_json.includes('Valid repaired draft'),true);
  const after=snapshot();assert.equal(after.revisions.length,before.revisions.length+1,'only the valid Save creates a revision');
  assert.equal(after.audits.length,before.audits.length,'ordinary draft Save does not create an audit event');
  assert.deepEqual(f.db.prepare("SELECT published_content_json,published_revision_id,is_published FROM pages WHERE id='b'").get(),originalPublished,
    'neither rejected input nor a valid draft Save mutates the published revision');
});

test('an already-open tenant Editor cannot Save or Publish after its active role is downgraded',async t=>{
  const f=await fixture(t);
  assert.equal((await f.editor('editor','other')).status,200,'the editor opens while membership grants edit access');
  const before={
    page:f.db.prepare(`SELECT content_json,published_content_json,published_revision_id,is_published
      FROM pages WHERE id='b'`).get(),
    revisionCount:f.db.prepare("SELECT COUNT(*) AS n FROM editor_revisions WHERE page_id='b'").get().n,
    auditCount:f.db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n
  };
  f.db.prepare("UPDATE site_memberships SET role='viewer',status='active' WHERE user_id='editor' AND site_id='other'").run();
  const deniedSave=await f.editor('editor','other','POST',{
    pageId:'b',expectedVersion:1,document:f.document('b','Unauthorized after role downgrade'),publish:false
  });
  assert.equal(deniedSave.status,403,'Save rechecks the current editor grant on every request');
  assert.deepEqual(f.db.prepare(`SELECT content_json,published_content_json,published_revision_id,is_published
    FROM pages WHERE id='b'`).get(),before.page,'a denied Save preserves draft and public snapshots');
  assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM editor_revisions WHERE page_id='b'").get().n,
    before.revisionCount,'a denied Save creates no revision');
  assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n,
    before.auditCount,'a denied Save creates no audit event');
  const denied=await f.editor('editor','other','POST',{
    pageId:'b',expectedVersion:1,document:f.document('b','Unauthorized after role downgrade'),publish:true
  });
  assert.equal(denied.status,403,'Publish rechecks the current editor grant on every request');
  assert.deepEqual(f.db.prepare(`SELECT content_json,published_content_json,published_revision_id,is_published
    FROM pages WHERE id='b'`).get(),before.page,'a denied Publish preserves draft and public snapshots');
  assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM editor_revisions WHERE page_id='b'").get().n,
    before.revisionCount,'a denied Publish creates no revision');
  assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n,
    before.auditCount,'a denied Publish creates no audit event');
});

test('Editor commit boundary denies a concurrent membership downgrade, revocation and session logout on all four mutation paths',async t=>{
  const f=await fixture(t);
  const snapshot=()=>({pages:f.db.prepare('SELECT * FROM pages ORDER BY id').all(),revisions:f.db.prepare('SELECT * FROM editor_revisions ORDER BY id').all(),aliases:f.db.prepare('SELECT * FROM page_slug_redirects ORDER BY site_id,from_slug').all(),audits:f.db.prepare('SELECT * FROM audit_log ORDER BY id').all()});
  const original=snapshot(),hash=await hashSessionToken('editor');
  const operations=[
    ['save','POST',{pageId:'b',expectedVersion:1,document:f.document('b','Denied save'),publish:false}],
    ['publish','POST',{pageId:'b',expectedVersion:1,document:f.document('b','Denied publish'),publish:true}],
    ['unpublish','POST',{pageId:'b',expectedVersion:1,action:'unpublish'}],
    ['restore','PUT',{pageId:'b',expectedVersion:1,version:1}]
  ];
  const reset=()=>{
    f.db.prepare("UPDATE site_memberships SET role='editor',status='active' WHERE site_id='other' AND user_id='editor'").run();
    f.db.prepare("UPDATE sites SET status='active' WHERE id='other'").run();
    f.db.prepare("UPDATE users SET is_active=1 WHERE id='editor'").run();
    f.db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hash);
    f.db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(hash,'editor','2999-01-01');
  };
  const races=[
    ['role downgrade',()=>f.db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id='other' AND user_id='editor'").run(),403],
    ['membership revoked',()=>f.db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id='other' AND user_id='editor'").run(),403],
    ['site suspended',()=>f.db.prepare("UPDATE sites SET status='suspended' WHERE id='other'").run(),403],
    ['account disabled',()=>f.db.prepare("UPDATE users SET is_active=0 WHERE id='editor'").run(),401],
    ['session logged out',()=>f.db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hash),401],
    ['session expired',()=>f.db.prepare("UPDATE sessions SET expires_at='2000-01-01' WHERE token_hash=?").run(hash),401]
  ];
  for(const [operation,method,body] of operations)for(const [race,trigger,status] of races){
    reset();f.setBeforeBatch(trigger);
    const response=await f.editor('editor','other',method,body);
    assert.equal(response.status,status,`${operation}: ${race}`);
    assert.deepEqual(snapshot(),original,`${operation}: ${race} cannot modify any page, revision, alias or audit`);
  }
  reset();const successful=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:1,document:f.document('b','Authorized publish'),publish:true});
  assert.equal(successful.status,200);assert.equal(f.db.prepare("SELECT published_content_json FROM pages WHERE id='b'").get().published_content_json.includes('Authorized publish'),true);
  assert.deepEqual(f.db.prepare("SELECT * FROM pages WHERE id='a'").get(),original.pages[0]);
});

test('Editor does not expose a loaded private draft or its revisions following in-flight role revocation',async t=>{
  const f=await fixture(t);
  f.setAfterAll(sql=>{
    if(sql.includes('FROM editor_revisions er'))f.db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id='other' AND user_id='editor'").run();
  });
  const response=await f.editor('editor','other');
  assert.equal(response.status,403);const payload=await response.json();
  assert.equal(payload.ok,false);assert.equal(payload.data,undefined);assert.equal(payload.error.code,'SITE_ACCESS_DENIED');
  f.db.prepare("UPDATE site_memberships SET role='editor' WHERE site_id='other' AND user_id='editor'").run();
  f.setAfterAll(sql=>{if(sql.includes('FROM editor_revisions er'))f.db.prepare("DELETE FROM sessions WHERE user_id='editor'").run();});
  const loggedOut=await f.editor('editor','other');assert.equal(loggedOut.status,401);assert.equal((await loggedOut.json()).data,undefined);
});

test('legacy first-site Editor still enforces the current session and global role at commit',async t=>{
  const f=await fixture(t,false);const snapshot=()=>({pages:f.db.prepare('SELECT * FROM pages ORDER BY id').all(),revisions:f.db.prepare('SELECT * FROM editor_revisions ORDER BY id').all(),audit:f.db.prepare('SELECT * FROM audit_log ORDER BY id').all()});const original=snapshot();
  f.setBeforeBatch(()=>f.db.prepare("UPDATE users SET role='viewer' WHERE id='admin'").run());
  assert.equal((await f.editor('admin','site-default','POST',{pageId:'a',expectedVersion:1,document:f.document('a','Denied'),publish:true})).status,403);
  assert.deepEqual(snapshot(),original);
  f.db.prepare("UPDATE users SET role='admin' WHERE id='admin'").run();
  f.setBeforeBatch(()=>f.db.prepare("DELETE FROM sessions WHERE user_id='admin'").run());
  assert.equal((await f.editor('admin','site-default','POST',{pageId:'a',expectedVersion:1,action:'unpublish'})).status,401);
  assert.deepEqual(snapshot(),original);
});

test('default-site page mutations recheck membership and role inside the write batch',async t=>{
  const f=await fixture(t);
  const snapshot=()=>({
    pages:f.db.prepare('SELECT id,site_id,slug,title,archived_at FROM pages ORDER BY id').all(),
    revisions:f.db.prepare('SELECT page_id,version FROM editor_revisions ORDER BY page_id,version').all(),
    audits:f.db.prepare('SELECT action,entity_id FROM audit_log ORDER BY action,entity_id').all()
  });
  const before=snapshot();
  f.setBeforeBatch(()=>f.db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id='site-default' AND user_id='admin'").run());
  const deniedCreate=await f.pages('admin','site-default','POST',{id:'race-create',slug:'race-create',title:'Race create',description:'',document:f.document('race-create')});
  assert.equal(deniedCreate.status,403,'a revocation after preflight but before the atomic page insert denies create');
  assert.deepEqual(snapshot(),before,'denied create writes no page, revision, or audit event');

  f.db.prepare("UPDATE site_memberships SET status='active',role='admin' WHERE site_id='site-default' AND user_id='admin'").run();
  f.setBeforeBatch(()=>f.db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id='site-default' AND user_id='admin'").run());
  const deniedEdit=await f.pages('admin','site-default','PATCH',{id:'a',title:'Race edit',expectedVersion:1});
  assert.equal(deniedEdit.status,403,'a role downgrade after preflight but before the atomic page revision denies edit');
  assert.deepEqual(snapshot(),before,'denied edit writes no draft, revision, or audit event');

  f.db.prepare("UPDATE site_memberships SET status='active',role='admin' WHERE site_id='site-default' AND user_id='admin'").run();
  f.setBeforeBatch(()=>f.db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id='site-default' AND user_id='admin'").run());
  const deniedArchive=await f.pages('admin','site-default','PATCH',{id:'a',action:'archive',expectedVersion:1});
  assert.equal(deniedArchive.status,403,'a revocation before archive prevents the state transition');
  assert.deepEqual(snapshot(),before,'denied archive preserves page, revision, and audit state');

  f.db.prepare("UPDATE site_memberships SET status='active',role='admin' WHERE site_id='site-default' AND user_id='admin'").run();
  f.setBeforeBatch(()=>f.db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id='site-default' AND user_id='admin'").run());
  const deniedDuplicate=await f.pages('admin','site-default','POST',{sourcePageId:'a',slug:'race-copy',title:'Race copy'});
  assert.equal(deniedDuplicate.status,403,'a role downgrade before duplicate insert prevents the copy');
  assert.deepEqual(snapshot(),before,'denied duplicate creates no page, revision, or audit event');

  f.db.prepare("UPDATE site_memberships SET status='active',role='admin' WHERE site_id='site-default' AND user_id='admin'").run();
  const created=await f.pages('admin','site-default','POST',{sourcePageId:'a',slug:'race-copy',title:'Race copy'});
  assert.equal(created.status,200,'fixture creates a second active page for parent, sort, and delete race checks');
  const copyId=(await created.json()).data.id;
  const withCopy=snapshot();

  f.setBeforeBatch(()=>f.db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id='site-default' AND user_id='admin'").run());
  const deniedParent=await f.pages('admin','site-default','PATCH',{id:'a',action:'setParent',parentPageId:copyId,expectedParentPageId:null});
  assert.equal(deniedParent.status,403,'revocation before parent update prevents the hierarchy change');
  assert.deepEqual(snapshot(),withCopy,'denied parent update creates no audit event or data change');

  f.db.prepare("UPDATE site_memberships SET status='active',role='admin' WHERE site_id='site-default' AND user_id='admin'").run();
  f.setBeforeBatch(()=>f.db.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id='site-default' AND user_id='admin'").run());
  const deniedSort=await f.pages('admin','site-default','PATCH',{id:'a',sortOrder:1});
  assert.equal(deniedSort.status,403,'a role downgrade before reorder prevents the sort change');
  assert.deepEqual(snapshot(),withCopy,'denied reorder preserves page order, revisions, and audit state');

  f.db.prepare("UPDATE site_memberships SET status='active',role='admin' WHERE site_id='site-default' AND user_id='admin'").run();
  f.setBeforeBatch(()=>f.db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id='site-default' AND user_id='admin'").run());
  const deniedDelete=await f.pages('admin','site-default','DELETE',{id:copyId,expectedVersion:1});
  assert.equal(deniedDelete.status,403,'revocation before delete prevents page removal');
  assert.deepEqual(snapshot(),withCopy,'denied delete preserves page, revision, and audit state');
});

test('site editor saves, publishes and rolls back only own page; revocation fails closed',async t=>{
  const f=await fixture(t);
  const draft=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:1,document:f.document('b','Draft'),publish:false});
  assert.equal(draft.status,200);
  assert.equal(f.db.prepare('SELECT is_published,published_revision_id FROM pages WHERE id=?').get('b').published_revision_id,'r-b');
  const published=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:2,document:f.document('b','Live'),publish:true});
  assert.equal(published.status,200);
  const publishedRevisionId=(await published.json()).data.revisionId;
  assert.equal(f.db.prepare('SELECT published_revision_id FROM pages WHERE id=?').get('b').published_revision_id,publishedRevisionId);
  const rollback=await f.editor('editor','other','PUT',{pageId:'b',version:1,expectedVersion:3});
  assert.equal(rollback.status,200);
  assert.equal(f.db.prepare('SELECT published_revision_id FROM pages WHERE id=?').get('b').published_revision_id,publishedRevisionId);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM editor_revisions WHERE page_id=?').get('a').n,1);
  f.db.prepare("UPDATE site_memberships SET status='revoked' WHERE user_id='editor' AND site_id='other'").run();
  assert.equal((await f.editor('editor','other','POST',{pageId:'b',expectedVersion:4,document:f.document('b'),publish:false})).status,403);
  const beforeUnauthorizedPublish={
    page:f.db.prepare(`SELECT content_json,published_content_json,published_revision_id,is_published
      FROM pages WHERE id='b'`).get(),
    revisionCount:f.db.prepare("SELECT COUNT(*) AS n FROM editor_revisions WHERE page_id='b'").get().n,
    auditCount:f.db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n
  };
  const unauthorizedPublish=await f.editor('editor','other','POST',{
    pageId:'b',expectedVersion:4,document:f.document('b','Unauthorized publication'),publish:true
  });
  assert.equal(unauthorizedPublish.status,403,'revoked site membership blocks Publish just like draft Save');
  assert.deepEqual(f.db.prepare(`SELECT content_json,published_content_json,published_revision_id,is_published
    FROM pages WHERE id='b'`).get(),beforeUnauthorizedPublish.page,'a rejected Publish cannot change draft or public state');
  assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM editor_revisions WHERE page_id='b'").get().n,
    beforeUnauthorizedPublish.revisionCount,'a rejected Publish creates no revision');
  assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n,
    beforeUnauthorizedPublish.auditCount,'a rejected Publish creates no audit record');
  assert.equal((await f.pages('editor','other','DELETE',{id:'b'})).status,403);
});

test('asset references save as private drafts and Publish accepts only media owned by the page site',async t=>{
  const f=await fixture(t),own='6b1c2e65-e46e-4764-b234-123456789abc',foreign='cdb85522-f682-4561-bd61-bfb83c4381b2';
  f.db.prepare('INSERT INTO media(id,site_id,object_key,mime_type,original_name,size_bytes) VALUES(?,?,?,?,?,?)').run(own,'other','sites/other/media/'+own,'image/png','own.png',100);
  f.db.prepare('INSERT INTO media(id,site_id,object_key,mime_type,original_name,size_bytes) VALUES(?,?,?,?,?,?)').run(foreign,'site-default','sites/site-default/media/'+foreign,'image/png','foreign.png',100);
  const withAsset=id=>({type:'sanci-page-document',schemaVersion:1,activePageId:'b',revision:1,pages:{b:{id:'b',rootId:'root',nodes:{root:{id:'root',type:'root',parentId:null,children:['image'],props:{}},image:{id:'image',type:'image',parentId:'root',children:[],metadata:{contentVersion:1,editorContentVersion:1},props:{assetId:id,alt:'Leírt kép'}}}}}});
  const saved=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:1,document:withAsset(own),publish:false});
  assert.equal(saved.status,200);
  assert.equal(f.db.prepare('SELECT json_extract(published_content_json,\'$.pages.b.nodes.image.props.assetId\') AS asset FROM pages WHERE id=?').get('b').asset,null,'Save preserves the published snapshot');
  const wrongSite=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:2,document:withAsset(foreign),publish:true});
  assert.equal(wrongSite.status,409);
  assert.equal((await wrongSite.json()).error.code,'MEDIA_NOT_FOUND');
  assert.equal(f.db.prepare('SELECT json_extract(published_content_json,\'$.pages.b.nodes.image.props.assetId\') AS asset FROM pages WHERE id=?').get('b').asset,null);
  const background=withAsset(own);background.pages.b.nodes.root.responsive={desktop:{backgroundAssetId:foreign}};
  const foreignBackground=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:2,document:background,publish:true});
  assert.equal(foreignBackground.status,409,'a foreign-site background is rejected before Publish');
  assert.equal((await foreignBackground.json()).error.code,'MEDIA_NOT_FOUND');
  background.pages.b.nodes.root.responsive.desktop.backgroundAssetId='javascript:alert(1)';
  const unsafe=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:2,document:background,publish:true});
  assert.equal(unsafe.status,409);
  assert.equal((await unsafe.json()).error.code,'INVALID_BACKGROUND_ASSET');
  background.pages.b.nodes.root.responsive.desktop.backgroundAssetId=own;
  background.pages.b.nodes.root.responsive.mobile={backgroundAssetId:'none'};
  const publishedBackground=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:2,document:background,publish:true});
  assert.equal(publishedBackground.status,200);
  assert.equal(f.db.prepare('SELECT json_extract(published_content_json,\'$.pages.b.nodes.root.responsive.desktop.backgroundAssetId\') AS asset FROM pages WHERE id=?').get('b').asset,own);
});



for(const specimen of [
  {type:'image',metadata:{editorContentVersion:1},props:{src:'/picture.png',alt:{toString:null}},field:'alt',fixed:'Valós képleírás',error:'IMAGE_ALT_REQUIRED'},
  {type:'badge',metadata:{basicContentVersion:1},props:{text:{toString:null}},field:'text',fixed:'Olvasható jelvény',error:'EMPTY_BASIC_CONTENT'},
  {type:'quote',metadata:{basicContentVersion:1},props:{text:{toString:null}},field:'text',fixed:'Olvasható idézet',error:'EMPTY_BASIC_CONTENT'}
]){
  test('malformed legacy '+specimen.type+' text never crashes Publish or changes the live snapshot',async t=>{
    const f=await fixture(t);
    const candidate=f.document('b');
    candidate.pages.b.nodes.root.children=['content'];
    candidate.pages.b.nodes.content={
      id:'content',name:'Legacy '+specimen.type,type:specimen.type,parentId:'root',children:[],
      metadata:specimen.metadata,props:specimen.props
    };
    const original=f.db.prepare('SELECT published_content_json FROM pages WHERE id=?').get('b').published_content_json;
    const saved=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:1,document:candidate,publish:false});
    assert.equal(saved.status,200,'Save remains available for repairing old drafts');
    assert.equal(f.db.prepare('SELECT published_content_json FROM pages WHERE id=?').get('b').published_content_json,original);
    const beforeRevisions=f.db.prepare('SELECT COUNT(*) AS n FROM editor_revisions WHERE page_id=?').get('b').n;
    const beforeAudit=f.db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n;
    assert.equal(validatePublishDocument(candidate,'b'),specimen.error,'the validation result is a controlled error code');
    const rejected=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:2,document:candidate,publish:true});
    assert.equal(rejected.status,409,'malformed authored JSON cannot produce HTTP 500');
    assert.equal((await rejected.json()).error.code,specimen.error);
    assert.equal(f.db.prepare('SELECT published_content_json FROM pages WHERE id=?').get('b').published_content_json,original);
    assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM editor_revisions WHERE page_id=?').get('b').n,beforeRevisions);
    assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n,beforeAudit);

    const repaired=structuredClone(candidate);
    repaired.pages.b.nodes.content.props[specimen.field]=specimen.fixed;
    assert.equal(validatePublishDocument(repaired,'b'),null,'a valid repaired value must retain the existing Publish contract');
    const published=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:2,document:repaired,publish:true});
    assert.equal(published.status,200,'Publish succeeds after explicit repair');
    const live=JSON.parse(f.db.prepare('SELECT published_content_json FROM pages WHERE id=?').get('b').published_content_json);
    assert.equal(live.pages.b.nodes.content.props[specimen.field],specimen.fixed);
  });
}

test('D-03 structured table drafts stay private until a valid explicit Publish',async t=>{
  const cases=[
    {name:'ragged row',rows:[['Név','Leírás'],['Egy mező']],error:'INVALID_STRUCTURED_CONTENT'},
    {name:'empty row',rows:[['Név','Leírás'],['','']],error:'EMPTY_TABLE_ROW'},
    {name:'empty table',rows:[['',''],['','']],error:'EMPTY_TABLE_ROW'}
  ];
  for(const specimen of cases){
    const f=await fixture(t),document=f.document('b');
    document.pages.b.nodes.root.children=['table'];
    document.pages.b.nodes.table={id:'table',name:'Tartalmi tábla',type:'table',parentId:'root',children:[],
      metadata:{structuredContentVersion:1},props:{contentModel:{version:1,rows:structuredClone(specimen.rows)}}};
    const originalPublished=f.db.prepare('SELECT published_content_json,published_revision_id FROM pages WHERE id=?').get('b');
    const beforeSaveAudit=f.db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n;

    const saved=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:1,document,publish:false});
    assert.equal(saved.status,200,`${specimen.name}: Save keeps a repairable table draft`);
    assert.equal(f.db.prepare('SELECT published_content_json FROM pages WHERE id=?').get('b').published_content_json,
      originalPublished.published_content_json,`${specimen.name}: Save does not change the public snapshot`);
    const savedRevisionCount=f.db.prepare('SELECT COUNT(*) AS n FROM editor_revisions WHERE page_id=?').get('b').n;
    const savedAuditCount=f.db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n;
    assert.equal(savedAuditCount,beforeSaveAudit,'draft Save does not claim a publication audit event');

    const rejected=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:2,document,publish:true});
    assert.equal(rejected.status,409,`${specimen.name}: Worker Publish is fail-closed`);
    assert.equal((await rejected.json()).error.code,specimen.error,`${specimen.name}: Worker returns its established error contract`);
    assert.equal(f.db.prepare('SELECT published_content_json FROM pages WHERE id=?').get('b').published_content_json,
      originalPublished.published_content_json,`${specimen.name}: rejected Publish preserves the live snapshot`);
    assert.equal(f.db.prepare('SELECT published_revision_id FROM pages WHERE id=?').get('b').published_revision_id,
      originalPublished.published_revision_id,`${specimen.name}: rejected Publish preserves the live revision`);
    assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM editor_revisions WHERE page_id=?').get('b').n,
      savedRevisionCount,`${specimen.name}: rejected Publish creates no revision`);
    assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n,
      savedAuditCount,`${specimen.name}: rejected Publish emits no success audit`);

    const repaired=structuredClone(document);
    repaired.pages.b.nodes.table.props.contentModel.rows=[['Név','Leírás'],['Stream','Közösség']];
    const published=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:2,document:repaired,publish:true});
    assert.equal(published.status,200,`${specimen.name}: explicit repair is publishable`);
    const live=JSON.parse(f.db.prepare('SELECT published_content_json FROM pages WHERE id=?').get('b').published_content_json);
    assert.deepEqual(live.pages.b.nodes.table.props.contentModel.rows,repaired.pages.b.nodes.table.props.contentModel.rows);
    assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM editor_revisions WHERE page_id=?').get('b').n,savedRevisionCount+1);
    assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n,savedAuditCount+1);
  }
});


test('background media UUID parity: draft Save stays private; invalid style/responsive IDs cannot Publish',async t=>{
  const f=await fixture(t),valid='6b1c2e65-e46e-4764-b234-123456789abc',malformed='------------------------------------';
  f.db.prepare('INSERT INTO media(id,site_id,object_key,mime_type,original_name,size_bytes) VALUES(?,?,?,?,?,?)')
    .run(valid,'other','sites/other/media/'+valid,'image/png','background.png',100);
  assert.equal(MEDIA_ASSET_ID.test(malformed),false,'the public renderer does not recognize the malformed ID');
  assert.equal(backgroundImageValue({backgroundAssetId:malformed}),'none','malformed ID never emits a public image URL');
  assert.equal(collectPublicationAssetIds({style:{backgroundAssetId:malformed}}).size,0,'the reference index cannot protect an unrenderable ID');
  const responsiveIds=collectPublicationAssetIds({type:'image',props:{tabletAssetId:valid,mobileAssetId:malformed}});
  assert.deepEqual([...responsiveIds],[valid.toLowerCase()],'responsive art-direction asset references are included in publication ownership and archival checks');

  const draft=f.document('b');
  draft.pages.b.nodes.root.responsive={desktop:{backgroundAssetId:malformed}};
  const saved=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:1,document:draft,publish:false});
  assert.equal(saved.status,200,'Save allows a private draft for repair without Publish');
  const publishedBefore=f.db.prepare('SELECT published_content_json FROM pages WHERE id=?').get('b').published_content_json;
  const revisionCount=f.db.prepare('SELECT COUNT(*) AS n FROM editor_revisions WHERE page_id=?').get('b').n;
  const auditCount=f.db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n;
  for(const scope of ['style','desktop','tablet','mobile']){
    const candidate=structuredClone(draft),root=candidate.pages.b.nodes.root;
    root.responsive={};
    root.style={};
    if(scope==='style')root.style.backgroundAssetId=malformed;
    else root.responsive[scope]={backgroundAssetId:malformed};
    const rejected=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:2,document:candidate,publish:true});
    assert.equal(rejected.status,409,scope+' must reject a UUID shape the renderer and usage scanner ignore');
    assert.equal((await rejected.json()).error.code,'INVALID_BACKGROUND_ASSET',scope);
    assert.equal(f.db.prepare('SELECT published_content_json FROM pages WHERE id=?').get('b').published_content_json,publishedBefore);
    assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM editor_revisions WHERE page_id=?').get('b').n,revisionCount);
    assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n,auditCount);
  }

  const repaired=structuredClone(draft);
  repaired.pages.b.nodes.root.responsive={desktop:{backgroundAssetId:valid.toUpperCase()},mobile:{backgroundAssetId:'none'}};
  assert.equal(MEDIA_ASSET_ID.test(repaired.pages.b.nodes.root.responsive.desktop.backgroundAssetId),true);
  assert.ok(collectPublicationAssetIds(repaired).has(valid),'the usage scanner recognizes the same valid asset');
  const published=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:2,document:repaired,publish:true});
  assert.equal(published.status,200,'valid site-owned uppercase UUID remains publishable');
  const live=JSON.parse(f.db.prepare('SELECT published_content_json FROM pages WHERE id=?').get('b').published_content_json);
  assert.equal(live.pages.b.nodes.root.responsive.desktop.backgroundAssetId,valid,'the live reference is canonical');
});

test('media UUID rejects malformed authored source before Publish and accepts valid uppercase ID',async t=>{
  const f=await fixture(t),malformed='------------------------------------',valid='6b1c2e65-e46e-4764-b234-123456789abc';
  f.db.prepare('INSERT INTO media(id,site_id,object_key,mime_type,original_name,size_bytes) VALUES(?,?,?,?,?,?)')
    .run(valid,'other','sites/other/media/'+valid,'image/png','picture.png',100);
  const document=f.document('b'),page=document.pages.b;
  page.nodes.root.children=['image'];
  page.nodes.image={id:'image',type:'image',parentId:'root',children:[],metadata:{contentVersion:1},props:{assetId:malformed,alt:'Fotó'}};
  assert.equal((await f.editor('editor','other','POST',{pageId:'b',expectedVersion:1,document,publish:false})).status,200);
  const before=f.db.prepare('SELECT published_content_json FROM pages WHERE id=?').get('b').published_content_json;
  const rejected=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:2,document,publish:true});
  assert.equal(rejected.status,409);
  assert.equal((await rejected.json()).error.code,'INCOMPLETE_EDITOR_CONTENT','the authored-content preflight rejects malformed media IDs before lower-level media validation');
  assert.equal(f.db.prepare('SELECT published_content_json FROM pages WHERE id=?').get('b').published_content_json,before);
  page.nodes.image.props.assetId=valid.toUpperCase();
  assert.equal((await f.editor('editor','other','POST',{pageId:'b',expectedVersion:2,document,publish:true})).status,200);
  const live=JSON.parse(f.db.prepare('SELECT published_content_json FROM pages WHERE id=?').get('b').published_content_json);
  assert.equal(live.pages.b.nodes.image.props.assetId,valid,'valid uppercase ID remains publishable and canonical');
});


test('Save keeps cross-kind media references private and Publish rejects the mismatched media role',async t=>{
  const f=await fixture(t),image='6b1c2e65-e46e-4764-b234-123456789abc',video='cdb85522-f682-4561-bd61-bfb83c4381b2';
  f.db.prepare('INSERT INTO media(id,site_id,object_key,mime_type,original_name,size_bytes) VALUES(?,?,?,?,?,?)').run(image,'other','sites/other/media/'+image,'image/png','cover.png',100);
  f.db.prepare('INSERT INTO media(id,site_id,object_key,mime_type,original_name,size_bytes) VALUES(?,?,?,?,?,?)').run(video,'other','sites/other/media/'+video,'video/webm','cover.webm',100);
  const documentFor=assetId=>({type:'sanci-page-document',schemaVersion:1,activePageId:'b',revision:1,pages:{b:{id:'b',rootId:'root',nodes:{root:{id:'root',type:'root',parentId:null,children:['image']},image:{id:'image',type:'image',parentId:'root',children:[],metadata:{contentVersion:1},props:{assetId,alt:'Borítókép'}}}}}});
  const invalid=documentFor(video);
  const saved=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:1,document:invalid,publish:false});
  assert.equal(saved.status,200,'draft Save remains separate and preserves a mismatched but private reference for repair');
  const publishedBefore=f.db.prepare('SELECT published_content_json FROM pages WHERE id=?').get('b').published_content_json;
  const revisionsBefore=f.db.prepare('SELECT COUNT(*) AS n FROM editor_revisions WHERE page_id=?').get('b').n;
  const auditBefore=f.db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n;
  const publish=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:2,document:invalid,publish:true});
  assert.equal(publish.status,409);
  assert.equal((await publish.json()).error.code,'MEDIA_NOT_FOUND');
  assert.equal(f.db.prepare('SELECT published_content_json FROM pages WHERE id=?').get('b').published_content_json,publishedBefore,'rejected Publish preserves the previous public snapshot');
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM editor_revisions WHERE page_id=?').get('b').n,revisionsBefore,'rejected Publish does not create a revision');
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n,auditBefore,'rejected Publish does not emit a success audit event');
  const repaired=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:2,document:documentFor(image),publish:true});
  assert.equal(repaired.status,200,'correcting the reference allows an explicit Publish');
  assert.equal(f.db.prepare("SELECT json_extract(published_content_json,'$.pages.b.nodes.image.props.assetId') AS id FROM pages WHERE id=?").get('b').id,image);
});

test('Save keeps an archived media URL private and Publish checks a verified alias before changing the live snapshot',async t=>{
  const f=await fixture(t),asset='6b1c2e65-e46e-4764-b234-123456789abc';
  f.db.prepare('INSERT INTO media(id,site_id,object_key,mime_type,original_name,size_bytes,archived_at) VALUES(?,?,?,?,?,?,?)')
    .run(asset,'other','sites/other/media/'+asset,'image/png','archived.png',100,'2026-11-01');
  const document={type:'sanci-page-document',schemaVersion:1,activePageId:'b',revision:1,pages:{b:{id:'b',rootId:'root',nodes:{
    root:{id:'root',type:'root',parentId:null,children:['image']},
    image:{id:'image',type:'image',parentId:'root',children:[],metadata:{contentVersion:1},props:{src:`https://trusted.example.test/media/${asset.toUpperCase()}`,alt:'Borítókép'}}
  }}}};
  const before=f.db.prepare('SELECT published_content_json FROM pages WHERE id=?').get('b').published_content_json;
  const saved=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:1,document,publish:false});
  assert.equal(saved.status,200);
  assert.equal(f.db.prepare('SELECT published_content_json FROM pages WHERE id=?').get('b').published_content_json,before);
  const rejected=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:2,document,publish:true});
  assert.equal(rejected.status,409);
  assert.equal((await rejected.json()).error.code,'MEDIA_NOT_FOUND');
  assert.equal(f.db.prepare('SELECT published_content_json FROM pages WHERE id=?').get('b').published_content_json,before);
  f.db.prepare('UPDATE media SET archived_at=NULL WHERE id=?').run(asset);
  const published=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:2,document,publish:true});
  assert.equal(published.status,200);
  assert.equal(f.db.prepare('SELECT is_published FROM pages WHERE id=?').get('b').is_published,1);
  assert.equal(f.db.prepare("SELECT json_extract(published_content_json,'$.pages.b.nodes.image.props.src') AS src FROM pages WHERE id=?").get('b').src,
    `https://trusted.example.test/media/${asset}`,'the live snapshot uses the D1 archive trigger’s canonical ID casing');
  const pageList=(await (await f.pages('editor','other')).json()).data;const listed=pageList.find(row=>row.id==='b');
  assert.equal(listed.revision,3);assert.equal(listed.publishedRevisionVersion,3);assert.equal(listed.hasUnpublishedChanges,false,'canonicalized live media URL bytes do not create a false pending-draft status');
});

test('initial page publication checks a verified media alias before inserting a public page',async t=>{
  const f=await fixture(t),asset='6b1c2e65-e46e-4764-b234-123456789abc';
  f.db.prepare('INSERT INTO media(id,site_id,object_key,mime_type,original_name,size_bytes,archived_at) VALUES(?,?,?,?,?,?,?)')
    .run(asset,'other','sites/other/media/'+asset,'image/png','archived.png',100,'2026-11-01');
  const document={type:'sanci-page-document',schemaVersion:1,activePageId:'new-media',revision:1,pages:{'new-media':{id:'new-media',rootId:'root',nodes:{
    root:{id:'root',type:'root',parentId:null,children:['image']},
    image:{id:'image',type:'image',parentId:'root',children:[],metadata:{contentVersion:1},props:{src:`https://trusted.example.test/media/${asset.toUpperCase()}`,alt:'Borítókép'}}
  }}}};
  const body={id:'new-media',slug:'new-media',title:'New media',description:'',document,isPublished:true};
  const rejected=await f.pages('editor','other','POST',body);
  assert.equal(rejected.status,409);
  assert.equal((await rejected.json()).error.code,'MEDIA_NOT_FOUND');
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM pages WHERE id=?').get('new-media').n,0);
  f.db.prepare('UPDATE media SET archived_at=NULL WHERE id=?').run(asset);
  assert.equal((await f.pages('editor','other','POST',body)).status,200);
  assert.equal(f.db.prepare('SELECT is_published FROM pages WHERE id=?').get('new-media').is_published,1);
  assert.equal(f.db.prepare("SELECT json_extract(published_content_json,'$.pages.new-media.nodes.image.props.src') AS src FROM pages WHERE id=?").get('new-media').src,
    `https://trusted.example.test/media/${asset}`);
});

test('archive racing with Publish rejects the whole batch and preserves the live snapshot',async t=>{
  const f=await fixture(t),asset='6b1c2e65-e46e-4764-b234-123456789abc';
  f.db.prepare('INSERT INTO media(id,site_id,object_key,mime_type,original_name,size_bytes) VALUES(?,?,?,?,?,?)')
    .run(asset,'other','sites/other/media/'+asset,'image/png','race.png',100);
  f.db.exec(`CREATE TRIGGER media_archive_pages_update_guard BEFORE UPDATE OF content_json,published_content_json ON pages
    WHEN EXISTS (SELECT 1 FROM media m WHERE m.site_id=NEW.site_id AND m.archived_at IS NOT NULL
      AND (instr(COALESCE(NEW.content_json,''),m.id)>0 OR instr(COALESCE(NEW.published_content_json,''),m.id)>0))
    BEGIN SELECT RAISE(ABORT,'ARCHIVED_MEDIA_REFERENCE'); END;`);
  const document={type:'sanci-page-document',schemaVersion:1,activePageId:'b',revision:1,pages:{b:{id:'b',rootId:'root',nodes:{
    root:{id:'root',type:'root',parentId:null,children:['image']},
    image:{id:'image',type:'image',parentId:'root',children:[],metadata:{contentVersion:1},props:{src:`https://trusted.example.test/media/${asset.toUpperCase()}`,alt:'Borítókép'}}
  }}}};
  const before=f.db.prepare('SELECT published_content_json FROM pages WHERE id=?').get('b').published_content_json;
  const originalBatch=f.env.DB.batch;
  f.env.DB.batch=async statements=>{
    f.db.prepare('UPDATE media SET archived_at=? WHERE id=?').run('2026-11-11',asset);
    return originalBatch(statements);
  };
  const response=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:1,document,publish:true});
  assert.equal(response.status,409);
  assert.equal((await response.json()).error.code,'MEDIA_NOT_FOUND');
  assert.equal(f.db.prepare('SELECT published_content_json FROM pages WHERE id=?').get('b').published_content_json,before);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM editor_revisions WHERE page_id=?').get('b').n,1);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n,0);
});

test('reserved media paths with invalid asset IDs cannot become public',async t=>{
  const f=await fixture(t);
  const before=f.db.prepare('SELECT published_content_json FROM pages WHERE id=?').get('b').published_content_json;
  const cases=[
    ['/media/not-a-uuid','MEDIA_NOT_FOUND'],
    ['https://trusted.example.test/media/not-a-uuid','MEDIA_NOT_FOUND'],
    // The existing safeMediaUrl contract accepts lowercase http(s) only.
    ['HTTPS://trusted.example.test/media/not-a-uuid','INCOMPLETE_EDITOR_CONTENT'],
    ['https://trusted.example.test/media/6b1c2e65-e46e-4764-b234-123456789abc/extra','MEDIA_NOT_FOUND'],
    ['/%6dedia/6b1c2e65-e46e-4764-b234-123456789abc','MEDIA_NOT_FOUND'],
    ['https://trusted.example.test/%6dedia/6b1c2e65-e46e-4764-b234-123456789abc','MEDIA_NOT_FOUND'],
    ['/api/admin/media?id=6b1c2e65-e46e-4764-b234-123456789abc','INCOMPLETE_EDITOR_CONTENT'],
    ['https://trusted.example.test/api/admin/media?id=6b1c2e65-e46e-4764-b234-123456789abc','INCOMPLETE_EDITOR_CONTENT'],
    ['/api/%61dmin/media?id=6b1c2e65-e46e-4764-b234-123456789abc','INCOMPLETE_EDITOR_CONTENT'],
    ['https://trusted.example.test/api/%61dmin/media?id=6b1c2e65-e46e-4764-b234-123456789abc','INCOMPLETE_EDITOR_CONTENT'],
    ['https://trusted.example.test/%252fapi%252fadmin%252fmedia?id=6b1c2e65-e46e-4764-b234-123456789abc','INCOMPLETE_EDITOR_CONTENT']
  ];
  for(const [index,[src,expectedCode]] of cases.entries()){
    const document=f.document('b');
    document.pages.b.nodes.root.children=['image'];
    document.pages.b.nodes.image={id:'image',type:'image',parentId:'root',children:[],metadata:{contentVersion:1},props:{src,alt:'Hibás médiaútvonal'}};
    const version=index+1;
    const saved=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:version,document,publish:false});
    assert.equal(saved.status,200,`Save preserves the private draft for correction: ${src}`);
    const rejected=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:version+1,document,publish:true});
    assert.equal(rejected.status,409,`Publish rejects ${src}`);
    const rejectedCode=(await rejected.json()).error.code;
    assert.equal(rejectedCode,expectedCode,
      `Publish applies field-level content validation before the media lookup: ${src}`);
    assert.equal(f.db.prepare('SELECT published_content_json FROM pages WHERE id=?').get('b').published_content_json,before);
    const pageId=`new-invalid-media-${index}`;
    const initial=f.document(pageId);
    initial.pages[pageId].nodes.root.children=['image'];
    initial.pages[pageId].nodes.image={id:'image',type:'image',parentId:'root',children:[],metadata:{contentVersion:1},props:{src,alt:'Hibás médiaútvonal'}};
    const created=await f.pages('editor','other','POST',{id:pageId,slug:pageId,title:'Invalid media',document:initial,isPublished:true});
    assert.equal(created.status,409,`initial publication rejects ${src}`);
    assert.equal((await created.json()).error.code,expectedCode,
      `initial Publish keeps the same content/media validation precedence: ${src}`);
    assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM pages WHERE id=?').get(pageId).n,0);
  }
});

test('structured carousel renders its src even when an imported item carries an unused assetId',async t=>{
  const f=await fixture(t),active='6b1c2e65-e46e-4764-b234-123456789abc',archived='7b1c2e65-e46e-4764-b234-123456789abc';
  for(const [id,archivedAt] of [[active,null],[archived,'2026-11-01']])f.db.prepare('INSERT INTO media(id,site_id,object_key,mime_type,original_name,size_bytes,archived_at) VALUES(?,?,?,?,?,?,?)')
    .run(id,'other','sites/other/media/'+id,'image/png',id+'.png',100,archivedAt);
  const document=f.document('b');
  document.pages.b.nodes.root.children=['carousel'];
  document.pages.b.nodes.carousel={id:'carousel',type:'carousel',parentId:'root',children:[],metadata:{structuredContentVersion:1},props:{contentModel:{version:1,items:[{assetId:active,label:'Dia',content:'Leírás',src:`https://trusted.example.test/media/${archived.toUpperCase()}`,alt:'Borítókép'}]}}};
  const before=f.db.prepare('SELECT published_content_json FROM pages WHERE id=?').get('b').published_content_json;
  assert.equal((await f.editor('editor','other','POST',{pageId:'b',expectedVersion:1,document,publish:false})).status,200);
  const publish=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:2,document,publish:true});
  assert.equal(publish.status,409);
  assert.equal((await publish.json()).error.code,'MEDIA_NOT_FOUND');
  assert.equal(f.db.prepare('SELECT published_content_json FROM pages WHERE id=?').get('b').published_content_json,before);
  f.db.prepare('UPDATE media SET archived_at=NULL WHERE id=?').run(archived);
  assert.equal((await f.editor('editor','other','POST',{pageId:'b',expectedVersion:2,document,publish:true})).status,200);
  const slide=JSON.parse(f.db.prepare('SELECT published_content_json FROM pages WHERE id=?').get('b').published_content_json).pages.b.nodes.carousel.props.contentModel.items[0];
  assert.equal(slide.src,`https://trusted.example.test/media/${archived}`);
  assert.equal(Object.hasOwn(slide,'assetId'),false,'the public snapshot contains only renderer-supported structured slide fields');
});

test('missing membership schema returns 503 and legacy role is default-site only',async t=>{
  const f=await fixture(t);f.db.exec('DROP TABLE site_memberships');
  assert.equal((await f.pages('admin','site-default')).status,503);
  assert.equal((await f.editor('admin','site-default')).status,503);
  const legacy=await fixture(t,false);
  assert.equal((await legacy.pages('admin','site-default')).status,200);
  assert.equal((await legacy.editor('admin','site-default')).status,200);
  assert.equal((await legacy.pages('admin','other')).status,403);
  assert.equal((await legacy.editor('admin','other')).status,403);
});

test('page lifecycle keeps create, ordering, archive and restore inside one site',async t=>{
  const f=await fixture(t);
  const created=await f.pages('editor','other','POST',{id:'c',slug:'new-page',title:'New page',description:'New',document:f.document('c')});
  assert.equal(created.status,200);
  assert.equal(f.db.prepare('SELECT site_id,is_published FROM pages WHERE id=?').get('c').site_id,'other');
  assert.equal(f.db.prepare('SELECT is_published FROM pages WHERE id=?').get('c').is_published,0);
  assert.equal((await f.pages('editor','other','PATCH',{id:'c',sortOrder:0})).status,200);
  assert.equal(f.db.prepare('SELECT sort_order FROM pages WHERE id=?').get('c').sort_order,0);
  assert.equal((await f.pages('editor','other','PATCH',{id:'c',action:'archive',expectedVersion:1})).status,200);
  assert.ok(f.db.prepare('SELECT archived_at FROM pages WHERE id=?').get('c').archived_at);
  assert.equal((await f.pages('editor','other','PATCH',{id:'c',action:'restore',expectedVersion:1})).status,200);
  assert.equal(f.db.prepare('SELECT archived_at,is_published FROM pages WHERE id=?').get('c').is_published,0);
  assert.equal(f.db.prepare('SELECT title FROM pages WHERE id=?').get('a').title,'Title');
  assert.equal((await f.editor('editor','other','GET',undefined,'?pageId=a')).status,404);
  assert.equal((await f.pages('editor','other','DELETE',{id:'a'})).status,404);
});

test('a Creator-scoped Editor reports the page cap without writing another page',async t=>{
 const f=await fixture(t);f.db.prepare("INSERT INTO sites(id,status) VALUES('creator_full','active')").run();
 for(let i=0;i<10;i++)f.db.prepare('INSERT INTO pages(id,site_id,slug,title,content_json,is_published,sort_order,archived_at) VALUES(?,?,?,?,?,0,?,?)').run(`full-${i}`,'creator_full',`full-${i}`,`Full ${i}`,JSON.stringify(f.document(`full-${i}`)),i,i===9?'2026-12-01 00:00:00':null);
 const before=f.db.prepare('SELECT COUNT(*) AS pages FROM pages WHERE site_id=?').get('creator_full').pages;
 const auditBefore=f.db.prepare('SELECT COUNT(*) AS events FROM audit_log').get().events;
 const id='creator-full-eleventh',document=f.document(id);
 const response=await adminPagesRoute(new Request('https://trusted.example.test/api/admin/pages',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,slug:'eleventh',title:'Eleventh',description:'',document,isPublished:false})}),f.env,'creator_full',{user:{id:'editor'},fence:{sql:'1=1 AND (SELECT COUNT(*) FROM pages WHERE site_id=?)<10',args:['creator_full']},denial:async()=>null});
 assert.equal(response.status,409);
 assert.equal((await response.json()).error.code,'PAGE_LIMIT_REACHED');
 assert.equal(f.db.prepare('SELECT COUNT(*) AS pages FROM pages WHERE site_id=?').get('creator_full').pages,before);
 assert.equal(f.db.prepare('SELECT COUNT(*) AS events FROM audit_log').get().events,auditBefore);
});

test('page creation validates initial publication while keeping draft creation separate',async t=>{
  const f=await fixture(t),invalid=f.document('invalid-publish');
  invalid.pages['invalid-publish'].nodes.root.children=['heading'];
  invalid.pages['invalid-publish'].nodes.heading={id:'heading',type:'heading',parentId:'root',children:[],metadata:{contentVersion:1},props:{text:''}};
  const snapshots=()=>({pages:f.db.prepare('SELECT id,content_json,published_content_json,is_published,published_revision_id FROM pages ORDER BY id').all(),revisions:f.db.prepare('SELECT id,page_id,version,document_json FROM editor_revisions ORDER BY id').all(),audit:f.db.prepare('SELECT id,action,entity_id FROM audit_log ORDER BY id').all()});
  const before=snapshots();
  const rejected=await f.pages('editor','other','POST',{id:'invalid-publish',slug:'invalid-publish',title:'Invalid',description:'',document:invalid,isPublished:true});
  assert.equal(rejected.status,409);
  assert.equal((await rejected.json()).error.code,'INCOMPLETE_EDITOR_CONTENT');
  assert.deepEqual(snapshots(),before,'a rejected initial publication must not write a page, revision, or audit record');

  const draftDocument=structuredClone(invalid);draftDocument.activePageId='draft-with-incomplete-content';draftDocument.pages['draft-with-incomplete-content']=draftDocument.pages['invalid-publish'];delete draftDocument.pages['invalid-publish'];draftDocument.pages['draft-with-incomplete-content'].id='draft-with-incomplete-content';
  const savedDraft=await f.pages('editor','other','POST',{id:'draft-with-incomplete-content',slug:'draft-incomplete',title:'Draft',description:'',document:draftDocument,isPublished:false});
  assert.equal(savedDraft.status,200,'incomplete content remains saveable as a draft');
  assert.equal(f.db.prepare('SELECT is_published FROM pages WHERE id=?').get('draft-with-incomplete-content').is_published,0);

  const valid=f.document('valid-publish');
  const created=await f.pages('editor','other','POST',{id:'valid-publish',slug:'valid-publish',title:'Valid',description:'',document:valid,isPublished:true});
  assert.equal(created.status,200,'a valid initial publication remains supported');
  const page=f.db.prepare('SELECT content_json,published_content_json,is_published,published_revision_id,published_slug FROM pages WHERE id=?').get('valid-publish');
  assert.equal(page.is_published,1);
  assert.equal(page.published_slug,'valid-publish');
  assert.equal(page.published_content_json,page.content_json);
  assert.ok(page.published_revision_id);
});

test('initial page publication rejects unavailable or cross-site media before writes',async t=>{
  const f=await fixture(t),foreign='cdb85522-f682-4561-bd61-bfb83c4381b2';
  f.db.prepare('INSERT INTO media(id,site_id,object_key,mime_type,original_name,size_bytes) VALUES(?,?,?,?,?,?)').run(foreign,'site-default','sites/site-default/media/'+foreign,'image/png','foreign.png',100);
  const document=f.document('foreign-media');
  document.pages['foreign-media'].nodes.root.children=['image'];
  document.pages['foreign-media'].nodes.image={id:'image',type:'image',parentId:'root',children:[],metadata:{contentVersion:1,editorContentVersion:1},props:{assetId:foreign,alt:'Leírt kép'}};
  const before={pages:f.db.prepare('SELECT COUNT(*) AS n FROM pages').get().n,revisions:f.db.prepare('SELECT COUNT(*) AS n FROM editor_revisions').get().n,audit:f.db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n};
  const response=await f.pages('editor','other','POST',{id:'foreign-media',slug:'foreign-media',title:'Foreign media',description:'',document,isPublished:true});
  assert.equal(response.status,409);
  assert.equal((await response.json()).error.code,'MEDIA_NOT_FOUND');
  assert.deepEqual({pages:f.db.prepare('SELECT COUNT(*) AS n FROM pages').get().n,revisions:f.db.prepare('SELECT COUNT(*) AS n FROM editor_revisions').get().n,audit:f.db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n},before);
});

test('inactive site and inactive user are denied even with a matching grant',async t=>{
  const f=await fixture(t);
  f.db.prepare("UPDATE sites SET status='inactive' WHERE id='other'").run();
  assert.equal((await f.pages('editor','other')).status,403);
  assert.equal((await f.editor('editor','other')).status,403);
  f.db.prepare("UPDATE sites SET status='active' WHERE id='other'").run();
  f.db.prepare("UPDATE users SET is_active=0 WHERE id='editor'").run();
  assert.equal((await f.pages('editor','other')).status,401);
});

test('tenant metadata and publish URL history never modify the other site',async t=>{
  const f=await fixture(t);
  const renamed=await f.pages('editor','other','PATCH',{id:'b',slug:'renamed',title:'Renamed',expectedVersion:1});
  assert.equal(renamed.status,200);
  assert.equal(f.db.prepare('SELECT slug,published_slug FROM pages WHERE id=?').get('b').published_slug,'b');
  assert.equal(f.db.prepare('SELECT slug FROM pages WHERE id=?').get('a').slug,'a');
  const result=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:2,document:f.document('b'),publish:true});
  assert.equal(result.status,200);
  assert.deepEqual({...f.db.prepare('SELECT site_id,from_slug,page_id FROM page_slug_redirects').get()},
    {site_id:'other',from_slug:'b',page_id:'b'});
  assert.equal(f.db.prepare('SELECT published_slug FROM pages WHERE id=?').get('b').published_slug,'renamed');
  assert.equal(f.db.prepare('SELECT published_slug FROM pages WHERE id=?').get('a').published_slug,'a');
});

test('draft Save and metadata PATCH cannot Publish until the explicit Editor Publish action',async t=>{
  const f=await fixture(t),before=f.db.prepare(`SELECT published_content_json,published_revision_id,
    published_slug,published_title,published_description FROM pages WHERE id='b'`).get();
  const saved=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:1,
    document:f.document('b','Draft B'),publish:false});
  assert.equal(saved.status,200,'a changed Editor draft remains saveable');
  assert.equal(f.db.prepare(`SELECT published_content_json FROM pages WHERE id='b'`).get().published_content_json,
    before.published_content_json,'draft Save leaves published content A intact');

  const metadata=await f.pages('editor','other','PATCH',{id:'b',expectedVersion:2,
    slug:'draft-b',title:'Draft B title',description:'Draft B description'});
  assert.equal(metadata.status,200,'metadata can be saved on the changed draft');
  const afterMetadata=f.db.prepare(`SELECT content_json,published_content_json,published_revision_id,
    is_published,slug,title,description,published_slug,published_title,published_description
    FROM pages WHERE id='b'`).get();
  assert.notEqual(afterMetadata.content_json,before.published_content_json,'the draft contains the saved B state');
  assert.equal(afterMetadata.is_published,1,'the existing public page stays published');
  assert.equal(afterMetadata.published_content_json,before.published_content_json,'metadata PATCH cannot publish draft B');
  assert.equal(afterMetadata.published_revision_id,before.published_revision_id,'metadata PATCH preserves public revision A');
  assert.deepEqual([afterMetadata.slug,afterMetadata.title,afterMetadata.description],
    ['draft-b','Draft B title','Draft B description'],'admin metadata reflects draft B');
  assert.deepEqual([afterMetadata.published_slug,afterMetadata.published_title,afterMetadata.published_description],
    [before.published_slug,before.published_title,before.published_description],'public metadata remains A');

  const published=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:3,
    document:f.document('b','Explicitly published B'),publish:true});
  assert.equal(published.status,200,'the separate explicit Publish action applies B');
  const afterPublish=f.db.prepare(`SELECT published_content_json,published_revision_id,published_slug,
    published_title,published_description FROM pages WHERE id='b'`).get();
  assert.notEqual(afterPublish.published_content_json,before.published_content_json);
  assert.notEqual(afterPublish.published_revision_id,before.published_revision_id);
  assert.deepEqual([afterPublish.published_slug,afterPublish.published_title,afterPublish.published_description],
    ['draft-b','Draft B title','Draft B description']);
  assert.deepEqual({...f.db.prepare(`SELECT site_id,from_slug,page_id FROM page_slug_redirects WHERE page_id='b'`).get()},
    {site_id:'other',from_slug:'b',page_id:'b'},'the old public URL is redirected only on explicit Publish');
});

test('tenant copy, hierarchy and revision conflicts stay within the authorized site',async t=>{
  const f=await fixture(t);
  assert.equal((await f.pages('editor','other','POST',{sourcePageId:'a',slug:'stolen',title:'Stolen'})).status,404);
  assert.equal((await f.pages('editor','other','PATCH',{id:'a',action:'archive'})).status,404);
  assert.equal((await f.pages('editor','other','PATCH',{id:'a',action:'setParent',parentPageId:'b',expectedParentPageId:null})).status,404);
  const copied=await f.pages('editor','other','POST',{sourcePageId:'b',slug:'copy',title:'Copy'});
  assert.equal(copied.status,200);
  const copyId=(await copied.json()).data.id;
  assert.equal(f.db.prepare('SELECT site_id,is_published FROM pages WHERE id=?').get(copyId).site_id,'other');
  assert.equal(f.db.prepare('SELECT is_published FROM pages WHERE id=?').get(copyId).is_published,0);
  assert.equal((await f.pages('editor','other','PATCH',{id:copyId,action:'setParent',parentPageId:'b',expectedParentPageId:null})).status,200);
  assert.equal(f.db.prepare('SELECT parent_page_id FROM pages WHERE id=?').get(copyId).parent_page_id,'b');
  assert.equal((await f.pages('editor','other','PATCH',{id:copyId,action:'setParent',parentPageId:'a',expectedParentPageId:'b'})).status,409);
  assert.equal(f.db.prepare('SELECT parent_page_id FROM pages WHERE id=?').get(copyId).parent_page_id,'b');
  assert.equal(f.db.prepare('SELECT parent_page_id FROM pages WHERE id=?').get('a').parent_page_id,null);
  assert.equal((await f.editor('editor','other','POST',{pageId:'b',expectedVersion:0,document:f.document('b'),publish:false})).status,409);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM editor_revisions WHERE page_id=?').get('b').n,1);
});

test('Countdown publication rejects impossible calendar dates without revisions, audit or live changes',async t=>{
  const f=await fixture(t),document=f.document('b');
  document.pages.b.nodes.root.children=['deadline'];
  document.pages.b.nodes.deadline={id:'deadline',name:'Esemény',type:'countdown',parentId:'root',children:[],metadata:{countdownVersion:1},props:{countdown:{version:1,title:'Premiere',finishText:'Elindult',showSeconds:true,targetISO:'2030-02-30T12:00:00Z'}}};
  const saved=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:1,document,publish:false});
  assert.equal(saved.status,200,'an incomplete or invalid draft can still be repaired');
  const snapshots=()=>({page:f.db.prepare('SELECT * FROM pages WHERE id=?').get('b'),revisions:f.db.prepare('SELECT * FROM editor_revisions ORDER BY id').all(),audit:f.db.prepare('SELECT * FROM audit_log ORDER BY id').all()});
  const before=snapshots();
  for(const targetISO of ['2030-02-30T12:00:00Z','2030-04-31T12:00:00+02:00','2030-12-31T24:00:00Z','2100-02-29T12:00:00Z']){
    document.pages.b.nodes.deadline.props.countdown.targetISO=targetISO;
    const response=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:2,document,publish:true});
    assert.equal(response.status,409,targetISO);assert.equal((await response.json()).error.code,'INVALID_COUNTDOWN_CONTENT');
    assert.deepEqual(snapshots(),before,'a rejected publication must not mutate any page/revision/audit record');
  }
  const targetISO='2032-02-29T00:30:42.123+01:00';document.pages.b.nodes.deadline.props.countdown.targetISO=targetISO;
  const repaired=await f.editor('editor','other','POST',{pageId:'b',expectedVersion:2,document,publish:true});
  assert.equal(repaired.status,200,'a real leap day and explicit offset can be published');
  const after=snapshots();assert.equal(after.revisions.length,before.revisions.length+1);assert.equal(after.audit.length,before.audit.length+1);
  const live=JSON.parse(after.page.published_content_json);
  assert.equal(live.pages.b.nodes.deadline.props.countdown.targetISO,targetISO,'validation must not silently rewrite the authored timestamp');
});

test('all lifecycle effects bind exact session and verified host even after initial authorization',async t=>{
 const f=await fixture(t);const snapshot=()=>({pages:f.db.prepare('SELECT * FROM pages ORDER BY id').all(),revisions:f.db.prepare('SELECT * FROM editor_revisions ORDER BY id').all(),audit:f.db.prepare('SELECT * FROM audit_log ORDER BY id').all()});
 const created=await f.pages('editor','other','POST',{id:'race-second',slug:'race-second',title:'Second',document:f.document('race-second')});assert.equal(created.status,200);
 const original=snapshot(),hash=await hashSessionToken('editor');
 const operations=[
  ['create',()=>f.pages('editor','other','POST',{id:'race-new',slug:'race-new',title:'Race',document:f.document('race-new')})],
  ['duplicate',()=>f.pages('editor','other','POST',{sourcePageId:'b',slug:'race-copy',title:'Copy'})],
  ['metadata',()=>f.pages('editor','other','PATCH',{id:'b',title:'New',expectedVersion:1})],
  ['sort',()=>f.pages('editor','other','PATCH',{id:'b',sortOrder:1})],
  ['parent',()=>f.pages('editor','other','PATCH',{id:'b',action:'setParent',parentPageId:'race-second',expectedParentPageId:null})],
  ['archive',()=>f.pages('editor','other','PATCH',{id:'b',action:'archive',expectedVersion:1})],
  ['delete',()=>f.pages('editor','other','DELETE',{id:'b',expectedVersion:1})],
  ['save',()=>f.editor('editor','other','POST',{pageId:'b',document:f.document('b','Denied'),expectedVersion:1,publish:false})],
  ['publish',()=>f.editor('editor','other','POST',{pageId:'b',document:f.document('b','Denied'),expectedVersion:1,publish:true})],
  ['unpublish',()=>f.editor('editor','other','POST',{pageId:'b',action:'unpublish',expectedVersion:1})],
  ['rollback',()=>f.editor('editor','other','PUT',{pageId:'b',version:1,expectedVersion:1})],
 ];
 for(const [name,call] of operations){
  f.setBeforeBatch(()=>f.db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hash));
  assert.equal((await call()).status,401,name+' logout');assert.deepEqual(snapshot(),original,name+' logout no write');
  f.db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(hash,'editor','2999-01-01');
  f.setBeforeBatch(()=>f.db.exec("UPDATE site_domains SET site_id='site-default' WHERE hostname='trusted.example.test'"));
  assert.equal((await call()).status,403,name+' host reassignment');assert.deepEqual(snapshot(),original,name+' host reassignment no write');
  f.db.exec("UPDATE site_domains SET site_id='other' WHERE hostname='trusted.example.test'");
 }
 const forged=await adminEditorRoute(new Request('https://default.example.test/api/admin/editor?pageId=b',{headers:{Cookie:'sanci9517_session=editor'}}),f.env,'other');assert.equal(forged.status,403);
 for(const route of [f.pages,f.editor]){
  f.setAfterAll(()=>f.db.exec("UPDATE site_domains SET status='pending' WHERE hostname='trusted.example.test'"));const result=await route('editor','other');assert.equal(result.status,403);assert.equal((await result.json()).data,undefined);
  f.db.exec("UPDATE site_domains SET status='verified' WHERE hostname='trusted.example.test'");f.setAfterAll(null);
 }
});

test('archive, restore and permanent delete require exact client version; stale retries and forged versions do not mutate',async t=>{
 const f=await fixture(t);const created=await f.pages('editor','other','POST',{id:'version-second',slug:'version-second',title:'Second',document:f.document('version-second')});assert.equal(created.status,200);
 const snapshot=()=>({page:f.db.prepare("SELECT * FROM pages WHERE id='b'").get(),revisions:f.db.prepare('SELECT * FROM editor_revisions ORDER BY id').all(),audit:f.db.prepare('SELECT * FROM audit_log ORDER BY id').all()});
 const original=snapshot();for(const [method,action] of [['PATCH','archive'],['PATCH','restore'],['DELETE',undefined]])for(const [expectedVersion,status] of [[undefined,428],[0,409],['1',400],[1.2,400]]){
  const body={id:'b',...(action?{action}:{}),...(expectedVersion!==undefined?{expectedVersion}:{})};const response=await f.pages('editor','other',method,body);assert.equal(response.status,status,method+' '+action+' '+expectedVersion);assert.deepEqual(snapshot(),original);
 }
 const saved=await f.editor('editor','other','POST',{pageId:'b',document:f.document('b','New draft'),expectedVersion:1,publish:false});assert.equal(saved.status,200);const winner=snapshot();assert.equal(winner.page.is_published,1);assert.equal(winner.page.published_content_json,original.page.published_content_json);assert.equal(winner.page.published_revision_id,original.page.published_revision_id);
 for(const [method,action] of [['PATCH','archive'],['DELETE',undefined]])assert.equal((await f.pages('editor','other',method,{id:'b',action,expectedVersion:1})).status,409);
 assert.deepEqual(snapshot(),winner);
});

test('bulk order and combined metadata/order updates reject stale tenant-list snapshots without partial writes or audit',async t=>{
 const f=await fixture(t);for(const id of ['order-c','order-d'])assert.equal((await f.pages('editor','other','POST',{id,slug:id,title:id,document:f.document(id)})).status,200);
 const revisions=()=>f.db.prepare('SELECT * FROM editor_revisions ORDER BY id').all(),audits=()=>f.db.prepare('SELECT * FROM audit_log ORDER BY id').all(),order=()=>f.db.prepare("SELECT id,sort_order FROM pages WHERE site_id='other' AND archived_at IS NULL ORDER BY sort_order,id").all().map(row=>[row.id,row.sort_order]);
 const revBefore=revisions(),auditBefore=audits(),foreign=f.db.prepare("SELECT * FROM pages WHERE id='a'").get();
 f.setBeforeBatch(()=>f.db.exec("UPDATE pages SET sort_order=CASE id WHEN 'b' THEN 2 WHEN 'order-d' THEN 0 ELSE sort_order END WHERE site_id='other'"));
 assert.equal((await f.pages('editor','other','PATCH',{id:'b',sortOrder:1})).status,409);assert.deepEqual(order(),[['order-d',0],['order-c',1],['b',2]]);assert.deepEqual(revisions(),revBefore);assert.deepEqual(audits(),auditBefore);
 f.setBeforeBatch(()=>f.db.exec("UPDATE pages SET archived_at=CURRENT_TIMESTAMP WHERE id='order-c'"));
 assert.equal((await f.pages('editor','other','PATCH',{id:'b',title:'Stale title',sortOrder:0,expectedVersion:1})).status,409);assert.equal(f.db.prepare("SELECT title FROM pages WHERE id='b'").get().title,'Title');assert.deepEqual(revisions(),revBefore);assert.deepEqual(audits(),auditBefore);assert.deepEqual(f.db.prepare("SELECT * FROM pages WHERE id='a'").get(),foreign);
 const winner=await f.pages('editor','other','PATCH',{id:'b',title:'Winner',sortOrder:0,expectedVersion:1});assert.equal(winner.status,200);assert.deepEqual(order(),[['b',0],['order-d',1]]);assert.equal(revisions().length,revBefore.length+1);assert.equal(audits().length,auditBefore.length+1);
});

test('duplication cannot commit a stale or re-owned source; archived/foreign in-flight Editor reads do not disclose the draft',async t=>{
 const f=await fixture(t);const revisionCount=()=>f.db.prepare('SELECT COUNT(*) AS n FROM editor_revisions').get().n,auditCount=()=>f.db.prepare('SELECT COUNT(*) AS n FROM audit_log').get().n;
 const before=[revisionCount(),auditCount()];const original=f.db.prepare("SELECT content_json FROM pages WHERE id='b'").get().content_json;
 f.setBeforeBatch(()=>f.db.exec("UPDATE pages SET content_json='{}' WHERE id='b'"));
 assert.equal((await f.pages('editor','other','POST',{sourcePageId:'b',slug:'stale-copy',title:'Copy'})).status,409);assert.deepEqual([revisionCount(),auditCount()],before);assert.equal(f.db.prepare("SELECT COUNT(*) AS n FROM pages WHERE slug='stale-copy'").get().n,0);
 f.db.prepare("UPDATE pages SET content_json=? WHERE id='b'").run(original);
 f.setAfterAll(sql=>{if(sql.includes('FROM editor_revisions er'))f.db.exec("UPDATE pages SET site_id='site-default' WHERE id='b'");});
 const read=await f.editor('editor','other');assert.equal(read.status,404);assert.equal((await read.json()).data,undefined);
});

// Unlike historic fixture adapters, these requests send the actually
// captured UI token (or deliberately omit/forge it), never rehydrate it.
const rawLifecycle=(f,route,site,method='GET',body,query='')=>route(new Request(`https://${site==='site-default'?'default':'trusted'}.example.test/api/admin/${route===adminPagesRoute?'pages':'editor'}${query}`,{method,headers:{Cookie:`sanci9517_session=${site==='site-default'?'admin':'editor'}`},...(body!==undefined?{body:JSON.stringify(body)}:{})}),f.env,site);
const lifecycleBody=async response=>{assert.equal(response.status,200,await response.clone().text());return (await response.json()).data;};
const rawPage=(f,site,method,body,query='')=>rawLifecycle(f,adminPagesRoute,site,method,body,query);
const rawEditor=(f,site,method,body,query='')=>rawLifecycle(f,adminEditorRoute,site,method,body,query);
const pageSnapshot=(f)=>({pages:f.db.prepare('SELECT * FROM pages ORDER BY id').all(),revisions:f.db.prepare('SELECT * FROM editor_revisions ORDER BY id').all(),audit:f.db.prepare('SELECT * FROM audit_log ORDER BY id').all(),settings:f.db.prepare('SELECT * FROM site_settings ORDER BY key').all()});

test('captured page epoch rejects archive→restore ABA for stale destructive and Editor operations without revision inflation',async t=>{
 const f=await fixture(t);await lifecycleBody(await rawPage(f,'other','POST',{id:'epoch-second',slug:'epoch-second',title:'Second',document:f.document('epoch-second')}));
 const loaded=await lifecycleBody(await rawEditor(f,'other','GET',undefined,'?pageId=b'));assert.equal(loaded.page.lifecycleToken,'initial');
 const listing=await (await rawPage(f,'other','GET')).json(),token=listing.data.find(p=>p.id==='b').lifecycleToken,listToken=listing.listLifecycleToken;
 assert.equal(token,loaded.page.lifecycleToken);assert.equal(listToken,listing.data[0].listLifecycleToken);
 const archive={id:'b',action:'archive',expectedVersion:1,expectedLifecycleToken:token};
 const a=await lifecycleBody(await rawPage(f,'other','PATCH',archive));assert.notEqual(a.lifecycleToken,token);assert.notEqual(a.listLifecycleToken,listToken);
 const archived=await (await rawPage(f,'other','GET',undefined,'?archived=1&meta=1')).json();assert.equal(archived.data[0].lifecycleToken,a.lifecycleToken);assert.equal(archived.listLifecycleToken,a.listLifecycleToken);
 const r=await lifecycleBody(await rawPage(f,'other','PATCH',{id:'b',action:'restore',expectedVersion:1,expectedLifecycleToken:a.lifecycleToken}));assert.notEqual(r.lifecycleToken,a.lifecycleToken);assert.notEqual(r.lifecycleToken,token);
 const restored=await lifecycleBody(await rawEditor(f,'other','GET',undefined,'?pageId=b'));assert.equal(restored.page.version,1);assert.equal(restored.page.lifecycleToken,r.lifecycleToken);assert.equal(restored.page.isPublished,false);
 const snapshot=pageSnapshot(f);const common={pageId:'b',expectedVersion:1,expectedLifecycleToken:token};
 for(const call of [()=>rawPage(f,'other','PATCH',archive),()=>rawPage(f,'other','DELETE',{id:'b',expectedVersion:1,expectedLifecycleToken:token}),()=>rawPage(f,'other','PATCH',{id:'b',title:'Stale',expectedVersion:1,expectedLifecycleToken:token}),()=>rawEditor(f,'other','POST',{...common,document:f.document('b'),publish:false}),()=>rawEditor(f,'other','POST',{...common,document:f.document('b'),publish:true}),()=>rawEditor(f,'other','POST',{...common,action:'unpublish'}),()=>rawEditor(f,'other','PUT',{...common,version:1})]){
  const denied=await call();assert.equal(denied.status,409,await denied.clone().text());assert.equal((await denied.json()).error.code,'REVISION_CONFLICT');assert.deepEqual(pageSnapshot(f),snapshot);
 }
 const saved=await lifecycleBody(await rawEditor(f,'other','POST',{...common,expectedLifecycleToken:r.lifecycleToken,document:f.document('b','New draft'),publish:false}));assert.equal(saved.version,2);assert.equal(saved.lifecycleToken,r.lifecycleToken);assert.equal(f.db.prepare("SELECT is_published FROM pages WHERE id='b'").get().is_published,0);
 const deleted=await lifecycleBody(await rawPage(f,'other','DELETE',{id:'b',expectedVersion:2,expectedLifecycleToken:r.lifecycleToken}));assert.notEqual(deleted.lifecycleToken,r.lifecycleToken);
 // The durable tombstone prevents a replayed create from resurrecting an old page ID.
 const recreated=await rawPage(f,'other','POST',{id:'b',slug:'recreated',title:'Recreated',document:f.document('b')});assert.equal(recreated.status,409);
 assert.equal(f.db.prepare("SELECT id FROM pages WHERE id='b'").get(),undefined);
});

test('list epoch rejects stale pre-ingress and ABA ordering/parent/duplicate intents; unrelated list changes do not invalidate a content Save',async t=>{
 const f=await fixture(t);const first=await lifecycleBody(await rawPage(f,'other','POST',{id:'epoch-c',slug:'epoch-c',title:'C',document:f.document('epoch-c')}));
 const list1=(await (await rawPage(f,'other','GET')).json()),epoch=first.lifecycleToken,initialPage=list1.data.find(p=>p.id==='b');
 const move={id:'epoch-c',sortOrder:0,expectedLifecycleToken:epoch,expectedListLifecycleToken:list1.listLifecycleToken};
 const moved=await lifecycleBody(await rawPage(f,'other','PATCH',move));assert.equal(moved.lifecycleToken,epoch);assert.notEqual(moved.listLifecycleToken,list1.listLifecycleToken);
 const back=await lifecycleBody(await rawPage(f,'other','PATCH',{...move,sortOrder:1,expectedListLifecycleToken:moved.listLifecycleToken}));assert.notEqual(back.listLifecycleToken,list1.listLifecycleToken);
 const unchanged=pageSnapshot(f);for(const request of [move,{id:'epoch-c',action:'setParent',parentPageId:'b',expectedParentPageId:null,expectedLifecycleToken:epoch,expectedListLifecycleToken:list1.listLifecycleToken},{sourcePageId:'epoch-c',title:'Copy',slug:'copy',expectedVersion:1,expectedLifecycleToken:epoch,expectedListLifecycleToken:list1.listLifecycleToken}]){
  assert.equal((await rawPage(f,'other',request.sourcePageId?'POST':'PATCH',request)).status,409);assert.deepEqual(pageSnapshot(f),unchanged);
 }
 const saved=await lifecycleBody(await rawEditor(f,'other','POST',{pageId:'b',expectedVersion:1,expectedLifecycleToken:initialPage.lifecycleToken,document:f.document('b','Independent'),publish:false}));assert.equal(saved.version,2);assert.equal(saved.lifecycleToken,initialPage.lifecycleToken);
 // An already-loaded current list is also invalid after a concurrent winning structural operation.
 const list2=await (await rawPage(f,'other','GET')).json();f.setBeforeBatch(()=>f.db.prepare('UPDATE site_settings SET value_json=? WHERE key=?').run(JSON.stringify(crypto.randomUUID()),'editor-page-list-epoch:v1:other'));
 assert.equal((await rawPage(f,'other','PATCH',{...move,expectedListLifecycleToken:list2.listLifecycleToken})).status,409);
 assert.equal(f.db.prepare("SELECT sort_order FROM pages WHERE id='epoch-c'").get().sort_order,1);
});

test('missing/malformed/foreign epoch credentials fail closed, empty lists expose current list epoch, settings cannot expose or overwrite control records',async t=>{
 const f=await fixture(t);const foreign=await lifecycleBody(await rawPage(f,'site-default','POST',{id:'epoch-foreign',slug:'epoch-foreign',title:'Foreign',document:f.document('epoch-foreign')}));
 const other=await lifecycleBody(await rawPage(f,'other','POST',{id:'epoch-local',slug:'epoch-local',title:'Local',document:f.document('epoch-local')}));assert.notEqual(foreign.lifecycleToken,other.lifecycleToken);
 const archived=await (await rawPage(f,'other','GET',undefined,'?archived=1')).json();assert.deepEqual(archived.data,[]);assert.equal(archived.listLifecycleToken,other.listLifecycleToken);
 const before=pageSnapshot(f);
 const operations=[['pages','PATCH',{id:'epoch-local',action:'archive',expectedVersion:1}],['pages','DELETE',{id:'epoch-local',expectedVersion:1}],['pages','PATCH',{id:'epoch-local',title:'Denied',expectedVersion:1}],['pages','PATCH',{id:'epoch-local',sortOrder:0,expectedListLifecycleToken:other.listLifecycleToken}],['pages','POST',{sourcePageId:'epoch-local',slug:'copy-denied',title:'Denied',expectedVersion:1,expectedListLifecycleToken:other.listLifecycleToken}],['editor','POST',{pageId:'epoch-local',document:f.document('epoch-local'),expectedVersion:1,publish:false}],['editor','PUT',{pageId:'epoch-local',expectedVersion:1,version:1}]];
 for(const [kind,method,body] of operations)for(const [token,status] of [[undefined,428],['wrong',400],[foreign.lifecycleToken,409]]){
  const call=kind==='pages'?rawPage:rawEditor,response=await call(f,'other',method,{...body,...(token!==undefined?{expectedLifecycleToken:token}:{})});assert.equal(response.status,status,kind+' '+method+' '+token);assert.deepEqual(pageSnapshot(f),before);
 }
 assert.equal((await rawPage(f,'other','PATCH',{id:'epoch-local',sortOrder:0,expectedLifecycleToken:other.lifecycleToken})).status,428);
 const {publicSiteSettingsRoute}=await import('../src/routes/public/site-settings.ts'),{adminSettingsRoute}=await import('../src/routes/admin/settings.ts');
 const settingsBefore=f.db.prepare("SELECT * FROM site_settings WHERE key LIKE 'editor-page-%' ORDER BY key").all();
 const publicSettings=await publicSiteSettingsRoute(f.env,'site-default');assert.doesNotMatch(await publicSettings.text(),new RegExp(foreign.lifecycleToken));
 const request=(method='GET',body)=>new Request('https://default.example.test/api/admin/settings',{method,headers:{Cookie:'sanci9517_session=admin'},...(body?{body:JSON.stringify(body)}:{})});
 const settings=await adminSettingsRoute(request(),f.env,'site-default');assert.equal(settings.status,200);assert.doesNotMatch(await settings.text(),new RegExp(foreign.lifecycleToken));
 assert.equal((await adminSettingsRoute(request('PUT',{siteName:'New own name',tagline:'',key:'editor-page-epoch:v1:site-default:epoch-foreign',value_json:'initial'}),f.env,'site-default')).status,200);
 assert.deepEqual(f.db.prepare("SELECT * FROM site_settings WHERE key LIKE 'editor-page-%' ORDER BY key").all(),settingsBefore);
 f.db.prepare('UPDATE site_settings SET value_json=? WHERE key=?').run('"initial"','editor-page-epoch:v1:other:epoch-local');
 assert.equal((await rawPage(f,'other','GET')).status,503);assert.equal((await rawEditor(f,'other','GET',undefined,'?pageId=epoch-local')).status,503);assert.equal((await rawEditor(f,'other','POST',{pageId:'epoch-local',document:f.document('epoch-local'),expectedVersion:1,expectedLifecycleToken:'initial'})).status,503);
});

test('unpublish changes only page epoch, never content revision; stale publish at unchanged draft version cannot re-enable public page',async t=>{
 const f=await fixture(t),list=await (await rawPage(f,'other','GET')).json();const old=list.data[0].lifecycleToken;
 const result=await lifecycleBody(await rawEditor(f,'other','POST',{pageId:'b',action:'unpublish',expectedVersion:1,expectedLifecycleToken:old}));assert.notEqual(result.lifecycleToken,old);assert.equal(result.version,1);
 const current=await (await rawPage(f,'other','GET')).json();assert.equal(current.listLifecycleToken,list.listLifecycleToken);assert.equal(current.data[0].lifecycleToken,result.lifecycleToken);
 const before=pageSnapshot(f);assert.equal((await rawEditor(f,'other','POST',{pageId:'b',document:f.document('b'),publish:true,expectedVersion:1,expectedLifecycleToken:old})).status,409);assert.deepEqual(pageSnapshot(f),before);
 const restored=await lifecycleBody(await rawEditor(f,'other','POST',{pageId:'b',document:f.document('b'),publish:true,expectedVersion:1,expectedLifecycleToken:result.lifecycleToken}));assert.equal(restored.version,2);assert.equal(restored.lifecycleToken,result.lifecycleToken);
});

 test('two editors on one base revision cannot overwrite each other; the losing version can be saved as an unpublished independent page',async t=>{
 const f=await fixture(t);const original=f.db.prepare('SELECT * FROM pages WHERE id=?').get('b');
 const candidates=['First tab draft','Second tab draft'];
 const responses=await Promise.all(candidates.map(text=>f.editor('editor','other','POST',{pageId:'b',expectedVersion:1,expectedOwnerUserId:'editor',document:f.document('b',text),publish:false})));
 assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
 const winner=responses.findIndex(r=>r.status===200),loser=1-winner;
 const rejected=await responses[loser].json();assert.equal(rejected.error.code,'REVISION_CONFLICT');
 const after=f.db.prepare('SELECT * FROM pages WHERE id=?').get('b');
 assert.equal(JSON.parse(after.content_json).pages.b.nodes.root.props.text,candidates[winner]);
 assert.equal(after.published_content_json,original.published_content_json);
 assert.equal(after.published_revision_id,original.published_revision_id);
 assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM editor_revisions WHERE page_id=?').get('b').n,2);
 const id=crypto.randomUUID(),body={id,title:'Conflict recovery',slug:'conflict-recovery',document:f.document(id,candidates[loser]),isPublished:false,expectedOwnerUserId:'not-editor'};
 const denied=await f.pages('editor','other','POST',body);assert.equal(denied.status,409);assert.equal((await denied.json()).error.code,'EDITOR_ACCOUNT_CHANGED');
 assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM pages WHERE id=?').get(id).n,0);
 const copy=await f.pages('editor','other','POST',{...body,expectedOwnerUserId:'editor'});assert.equal(copy.status,200,await copy.clone().text());
 const row=f.db.prepare('SELECT * FROM pages WHERE id=?').get(id);
 assert.equal(row.site_id,'other');assert.equal(row.is_published,0);assert.equal(row.published_content_json,null);
 assert.equal(JSON.parse(row.content_json).pages[id].nodes.root.props.text,candidates[loser]);
 assert.deepEqual(f.db.prepare('SELECT * FROM pages WHERE id=?').get('b'),after);
 });

test('tenant page duplication remaps causal chain members to the copy and cannot publish or transfer source references',async t=>{
 const f=await fixture(t),{defaultMotionKeyframes}=await import('../public/editor-v2/core/motion-keyframes.js');
 const document=f.document('b'),page=document.pages.b;document.siteId='other';page.nodes.root.children=['first','second'];
 for(const id of page.nodes.root.children)page.nodes[id]={id,type:'heading',name:id,parentId:'root',children:[],props:{text:id},metadata:{motionKeyframes:{version:1,desktop:defaultMotionKeyframes()}}};
 page.metadata={motionChains:{version:1,mobile:['first','second']}};
 const text=JSON.stringify(document);f.db.prepare('UPDATE pages SET content_json=? WHERE id=?').run(text,'b');
 const r=await f.pages('editor','other','POST',{sourcePageId:'b',slug:'chain-copy',title:'Copy'});
 assert.equal(r.status,200,await r.clone().text());const copyId=(await r.json()).data.id;
 const row=f.db.prepare('SELECT site_id,is_published,content_json,published_content_json FROM pages WHERE id=?').get(copyId),copy=JSON.parse(row.content_json).pages[copyId],ids=copy.metadata.motionChains.mobile;
 assert.equal(row.site_id,'other');assert.equal(row.is_published,0);assert.equal(row.published_content_json,null);
 assert.deepEqual(ids.map(id=>copy.nodes[id].name),['first','second']);assert.ok(ids.every(id=>!Object.hasOwn(page.nodes,id)));assert.equal(f.db.prepare('SELECT content_json FROM pages WHERE id=?').get('b').content_json,text);
});
