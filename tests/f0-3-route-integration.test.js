import assert from 'node:assert/strict';
import {observedLifecycleRequest,fixturePageEpoch,fixtureListEpoch} from './helpers/page-lifecycle-epoch-fixture.mjs';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { adminPagesRoute } from '../src/routes/admin/pages.ts';
import { adminEditorRoute } from '../src/routes/admin/editor.ts';
import { publicPagesRoute } from '../src/routes/public/pages.ts';
import worker from '../src/index.ts';
import { hashSessionToken } from '../src/core/auth/session.ts';
import { defaultCardContent } from '../public/editor-v2/core/card-content.js';
import { instantiateEditorTemplate,listEditorTemplates } from '../public/editor-v2/core/editor-templates.js';
import { createEditorState,activePage } from '../public/editor-v2/core/state.js';
import { createNode } from '../public/editor-v2/core/schema.js';
import { execute } from '../public/editor-v2/core/commands.js';

// Executes production route SQL against SQLite. The adapter models D1's atomic
// batch contract; it does not claim to exercise the deployed Worker or D1.
async function fixture(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(`
    CREATE TABLE site_settings(key TEXT PRIMARY KEY,value_json TEXT NOT NULL,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE sites(id TEXT PRIMARY KEY,slug TEXT,name TEXT,status TEXT NOT NULL DEFAULT 'active');
    INSERT INTO sites(id,slug,name) VALUES('site-default','sanci9517','Sanci9517'),('other-site','other','Other');
    CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
    INSERT INTO site_domains VALUES('example.test','site-default','verified','2026-10-17');
    INSERT INTO site_domains VALUES('creator.example.test','site-default','verified','2026-12-21');
    INSERT INTO site_domains VALUES('pending.example.test','site-default','pending',NULL);
    INSERT INTO site_domains VALUES('foreign.example.test','other-site','verified','2026-12-21');
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
    CREATE TABLE sessions(token_hash TEXT,user_id TEXT,expires_at TEXT);
    CREATE TABLE pages(archived_at TEXT,id TEXT PRIMARY KEY,site_id TEXT,slug TEXT,title TEXT,description TEXT,
      content_json TEXT,published_content_json TEXT,published_revision_id TEXT,is_published INTEGER,
      published_slug TEXT,published_title TEXT,published_description TEXT,sort_order INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,updated_at TEXT DEFAULT CURRENT_TIMESTAMP,published_at TEXT);
    CREATE TABLE editor_revisions(id TEXT PRIMARY KEY,page_id TEXT,version INTEGER,document_json TEXT,
      created_by TEXT,note TEXT,created_at TEXT DEFAULT CURRENT_TIMESTAMP,UNIQUE(page_id,version));
    CREATE TABLE audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);
  `);
  db.exec('ALTER TABLE pages ADD COLUMN parent_page_id TEXT');
  db.exec('ALTER TABLE pages ADD COLUMN published_parent_page_id TEXT');
  db.exec(readFileSync(new URL('../migrations/0024_page_slug_redirects.sql',import.meta.url),'utf8'));
  for (const role of ['editor', 'viewer']) {
    db.prepare('INSERT INTO users VALUES (?,?,?,?,1)').run(role, `${role}@example.test`, role, role);
    db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(await hashSessionToken(role), role, '2999-01-01');
  }
  const document = (text, id = 'p') => ({ type: 'sanci-page-document', schemaVersion: 1, activePageId: id,
    pages: { [id]: { id, rootId: 'root', nodes: { root: { id: 'root', type: 'root', parentId: null,
      children: [], props: { text } } } } } });
  for (const [id, site] of [['p', 'site-default'], ['foreign', 'other-site']]) {
    const json = JSON.stringify(document('original', id));
    db.prepare(`INSERT INTO pages(id,site_id,slug,title,description,content_json,published_content_json,
      published_revision_id,is_published,published_slug,published_title,published_description)
      VALUES (?,?,?,?,?,?,?,?,1,?,?,?)`).run(id, site, id, 'Original', 'Description', json, json, `r-${id}`, id, 'Original', 'Description');
    db.prepare('INSERT INTO editor_revisions(id,page_id,version,document_json) VALUES (?,?,1,?)').run(`r-${id}`, id, json);
  }
  const env = { SITE_HOST_BINDINGS: '{"example.test":"site-default"}', DB: {
    beforeBatch: null,
    afterFirst: null,
    prepare(sql) {
      const adapter=this;
      // D1 supports indexed placeholders; these queries bind each index once.
      const statement = db.prepare(sql.replace(/\?\d+/g, '?'));
      let values = [];
      return { bind(...args) { values = args; return this; },
        async first() { const result=statement.get(...values) ?? null;await adapter.afterFirst?.(sql,result);return result; },
        async all() { return { results: statement.all(...values) }; },
        run() { return { meta: { changes: Number(statement.run(...values).changes) } }; } };
    },
    async batch(statements) {
      const hook = this.beforeBatch; this.beforeBatch = null;
      if (hook) await hook();
      db.exec('BEGIN');
      try { const results = statements.map(s => s.run()); db.exec('COMMIT'); return results; }
      catch (error) { db.exec('ROLLBACK'); throw error; }
    }
  } };
  const edit = (body, method = 'POST', role = 'editor') => adminEditorRoute(observedLifecycleRequest(db,'https://example.test/api/admin/editor', {
    method, headers: role ? { Cookie: `sanci9517_session=${role}` } : {}, body: JSON.stringify(body)
  }), env);
  const read = (query = '?slug=p', role = '') => publicPagesRoute(observedLifecycleRequest(db,`https://example.test/api/public/pages${query}`, {
    headers: role ? { Cookie: `sanci9517_session=${role}` } : {}
  }), env);
  const publish = text => ({ pageId: 'p', expectedVersion: 1, document: document(text), publish: true });
  const state = () => ({ pages: db.prepare('SELECT * FROM pages ORDER BY id').all(),
    revisions: db.prepare('SELECT * FROM editor_revisions ORDER BY id').all(), audit: db.prepare('SELECT * FROM audit_log ORDER BY id').all() });
  return { db, env, document, edit, read, publish, state };
}

test('anonymous/viewer preview and write attempts are denied without mutations', async t => {
  const f = await fixture(t), before = f.state();
  for (const [role, status] of [['', 401], ['viewer', 403]]) {
    for (const query of ['?preview=1', '?preview=1&slug=p']) {
      const response = await f.read(query, role);
      assert.equal(response.status, status);
      assert.match(response.headers.get('Cache-Control'), /no-store/);
    }
    assert.equal((await f.edit(f.publish('forbidden'), 'POST', role)).status, status);
    assert.equal((await f.edit({pageId:'p', version:1, expectedVersion:1}, 'PUT', role)).status, status);
  }
  assert.deepEqual(f.state(), before);
});

test('malformed authored breakpoint payloads cannot save or publish in any admission mode, legacy remains writable',async t=>{
 const f=await fixture(t),before=f.state(),{AUTHORED_BREAKPOINTS_READY}=await import('../src/core/authored-breakpoint-security.ts');
 for(const publish of [false,true])for(const mode of ['registry','reserved']){
  const document=f.document('unreleased');
  if(mode==='registry') document.pages.p.settings={authoredBreakpoints:{version:1,scopes:[]}};
  else document.pages.p.nodes.root.responsive={bp_70000000000040008000000000000001:{color:'#ffffff'}};
  const response=await f.edit({pageId:'p',expectedVersion:1,document,publish});
  assert.equal(response.status,publish?409:400);assert.equal((await response.json()).error.code,AUTHORED_BREAKPOINTS_READY?'INVALID_EDITOR_CONTENT':'AUTHORED_BREAKPOINTS_UNAVAILABLE');assert.deepEqual(f.state(),before);
 }
 assert.equal((await f.edit({pageId:'p',expectedVersion:1,document:f.document('legacy'),publish:false})).status,200);
});

test('malformed authored breakpoint stored snapshot cannot become a stripped legacy visitor page',async t=>{
 const f=await fixture(t);assert.equal((await f.read()).status,200);
 const document=f.document('unreleased');document.pages.p.settings={authoredBreakpoints:{version:1,scopes:[]}};
 const raw=JSON.stringify(document);f.db.prepare("UPDATE pages SET content_json=?,published_content_json=? WHERE id='p'").run(raw,raw);f.db.prepare("UPDATE editor_revisions SET document_json=? WHERE id='r-p'").run(raw);
 const before=f.state(),response=await f.read();assert.equal(response.status,409);assert.deepEqual(f.state(),before);
});

test('local explicitly enabled authored scope Save, Publish, preview and rollback exact own site',async t=>{
 if(process.env.YOUFREELY_LOCAL_AUTHORED_FIXTURE!=='1')return t.skip('isolated gate-on fixture, production remains OFF');
 const {AUTHORED_BREAKPOINTS_READY}=await import('../src/core/authored-breakpoint-security.ts');assert.equal(AUTHORED_BREAKPOINTS_READY,true);
 const {createPage,createDocument,createNode}=await import('../public/editor-v2/core/schema.js'),{authoredBreakpointId,DEFAULT_AUTHORED_BREAKPOINTS}=await import('../public/editor-v2/core/authored-breakpoint-registry.js');
 const f=await fixture(t),page=createPage({id:'p',name:'Scoped draft',slug:'p'}),custom=authoredBreakpointId('81000000-0000-4000-8000-000000000001');page.revision=1;page.settings.authoredBreakpoints={version:1,scopes:[...DEFAULT_AUTHORED_BREAKPOINTS.scopes.map(item=>({...item})),{id:custom,label:'Small',maxWidth:480}]};const heading=createNode('heading',{id:'head-one',parentId:page.rootId,props:{text:'Scoped draft',level:2},responsive:{desktop:{},tablet:{},mobile:{},[custom]:{color:'#abcdef'}}});page.nodes[heading.id]=heading;const gallery=createNode('gallery',{id:'head-gallery',parentId:page.rootId,props:{contentModel:{version:1,items:[{src:' https://fixtures.invalid/a.png ',alt:'Local synthetic image',caption:''}]}},metadata:{}});delete gallery.metadata?.contentVersion;page.nodes[gallery.id]=gallery;page.nodes[page.rootId].children=[heading.id,gallery.id];const document=createDocument(page);document.siteId='site-default';document.revision=1;
 const originalPublic=await f.read();assert.equal(originalPublic.status,200);const original=(await originalPublic.json()).data.content;
 const saved=await f.edit({pageId:'p',expectedVersion:1,document,publish:false});assert.equal(saved.status,200,JSON.stringify(await saved.clone().json()));const row=()=>f.db.prepare("SELECT * FROM pages WHERE id='p'").get(),draft=JSON.parse(row().content_json);assert.equal(draft.revision,2);assert.equal(draft.pages.p.nodes['head-one'].responsive[custom].color,'#abcdef');assert.deepEqual((await (await f.read()).json()).data.content,original);
 const editorRead=await adminEditorRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/editor?pageId=p',{method:'GET',headers:{Cookie:'sanci9517_session=editor'}}),f.env);assert.equal(editorRead.status,200);assert.equal((await editorRead.json()).data.authoredBreakpointsReady,true);
 const {savedDraftBinding}=await import('../src/core/draft-preview.ts'),binding=await savedDraftBinding('site-default',row()),previewQuery='?preview=1&slug=p&pageId=p&revision=2&binding='+binding;assert.equal((await f.read(previewQuery)).status,401);assert.equal((await f.read(previewQuery,'viewer')).status,403);const privatePreview=await f.read(previewQuery,'editor');assert.equal(privatePreview.status,200);assert.match(privatePreview.headers.get('Cache-Control'),/no-store/);assert.equal((await privatePreview.json()).data.content.nodes['head-one'].responsive[custom].color,'#abcdef');
 const published=await f.edit({pageId:'p',expectedVersion:2,document:draft,publish:true});assert.equal(published.status,200,JSON.stringify(await published.clone().json()));const result=await f.read();assert.equal(result.status,200,JSON.stringify(await result.clone().json()));const content=(await result.json()).data.content;assert.equal(content.revision,3);assert.equal(row().published_content_json,row().content_json);assert.equal(row().published_content_json,f.db.prepare("SELECT document_json FROM editor_revisions WHERE page_id='p' AND version=3").get().document_json);assert.equal(JSON.parse(row().published_content_json).pages.p.nodes['head-gallery'].props.contentModel.items[0].src,'https://fixtures.invalid/a.png');assert.equal(content.nodes['head-one'].responsive[custom].color,'#abcdef');assert.deepEqual(content.settings.authoredBreakpoints,page.settings.authoredBreakpoints);assert.equal((await f.read(previewQuery,'editor')).status,409,'old saved preview must not switch to new revision');
 const foreign=await f.edit({pageId:'foreign',expectedVersion:1,document:draft,publish:true});assert.notEqual(foreign.status,200);const restored=await f.edit({pageId:'p',version:1,expectedVersion:3},'PUT');assert.equal(restored.status,200,JSON.stringify(await restored.clone().json()));assert.equal(JSON.parse(row().content_json).revision,4);assert.deepEqual((await (await f.read()).json()).data.content,content,'rollback of draft never silently changes live');const republished=await f.edit({pageId:'p',expectedVersion:4,document:JSON.parse(row().content_json),publish:true});assert.equal(republished.status,200);const final=(await (await f.read()).json()).data.content;assert.deepEqual(final.nodes,original.nodes);assert.equal(final.settings?.authoredBreakpoints,undefined);
});

test('Editor route owns the persisted site scope and rejects forged cross-site documents before writes',async t=>{
 const f=await fixture(t);
 const response=await adminEditorRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/editor?pageId=p',{method:'GET',headers:{Cookie:'sanci9517_session=editor'}}),f.env);
 assert.equal(response.status,200);
 const payload=(await response.json()).data;
 assert.equal(payload.ownerUserId,'editor','recovery identity is the authenticated user, not page-supplied data');
 assert.equal(payload.revisions[0].author,'Szerző nélkül','history metadata never exposes the raw creator user ID');
 assert.equal(response.headers.get('Cache-Control'),'no-store');
 const loaded=payload.page.document;
 assert.equal(loaded.siteId,'site-default','GET supplies the authenticated route scope for clipboard policy');
 const before=f.state(),forged=f.document('forged');forged.siteId='other-site';
 const denied=await f.edit({pageId:'p',expectedVersion:1,document:forged,publish:false});
 assert.equal(denied.status,403);
 assert.equal((await denied.json()).error.code,'SITE_SCOPE_MISMATCH');
 assert.deepEqual(f.state(),before,'forged scope is rejected before revision, audit, or page writes');
 const legacy=f.document('draft save');
 const saved=await f.edit({pageId:'p',expectedVersion:1,document:legacy,publish:false});
 assert.equal(saved.status,200,'legacy documents without a siteId remain save-compatible');
 const persisted=JSON.parse(f.db.prepare("SELECT content_json FROM pages WHERE id='p'").get().content_json);
 assert.equal(persisted.siteId,'site-default','the authorized route scope is stamped on draft saves');
 assert.equal(JSON.parse(f.db.prepare("SELECT published_content_json FROM pages WHERE id='p'").get().published_content_json).pages.p.nodes.root.props.text,'original',
   'stamping the draft scope does not publish it');
});

test('historical page revisions are read-only, page-scoped and return the exact saved snapshot',async t=>{
 const f=await fixture(t),first=f.document('older saved text'),second=f.document('current saved text');
 f.db.prepare('UPDATE editor_revisions SET document_json=? WHERE id=?').run(JSON.stringify(first),'r-p');
 f.db.prepare('UPDATE editor_revisions SET created_by=?,note=? WHERE id=?').run('editor','Első mentés','r-p');
 f.db.prepare('UPDATE pages SET content_json=? WHERE id=?').run(JSON.stringify(second),'p');
 f.db.prepare('INSERT INTO editor_revisions(id,page_id,version,document_json,created_by,note) VALUES (?,?,?,?,?,?)').run('r-p-2','p',2,JSON.stringify(second),'editor','Current draft');
 const before=f.state();
 const request=revision=>adminEditorRoute(observedLifecycleRequest(f.db,`https://example.test/api/admin/editor?pageId=p&revision=${revision}`,{method:'GET',headers:{Cookie:'sanci9517_session=editor'}}),f.env);
 const response=await request(1);assert.equal(response.status,200);assert.equal(response.headers.get('Cache-Control'),'no-store');
 const payload=(await response.json()).data;assert.equal(payload.ownerUserId,'editor');assert.equal(payload.pageId,'p');assert.equal(payload.version,1);assert.equal(payload.document.siteId,'site-default');assert.equal(payload.document.pages.p.nodes.root.props.text,'older saved text');
 const timeline=(await (await adminEditorRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/editor?pageId=p',{method:'GET',headers:{Cookie:'sanci9517_session=editor'}}),f.env)).json()).data.revisions;assert.equal(timeline.find(item=>item.version===1).author,'editor');assert.equal(timeline.find(item=>item.version===1).note,'Első mentés');assert.equal(Object.hasOwn(timeline.find(item=>item.version===1),'created_by'),false);
 assert.deepEqual(f.state(),before,'reading a historical revision does not save, publish, audit or change lifecycle state');
 for(const [revision,status,code] of [['0',404,'REVISION_NOT_FOUND'],['3',404,'REVISION_NOT_FOUND'],['1.5',404,'REVISION_NOT_FOUND'],['01',404,'REVISION_NOT_FOUND']]){const rejected=await request(revision);assert.equal(rejected.status,status);assert.equal((await rejected.json()).error.code,code);}
 const foreign=await adminEditorRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/editor?pageId=foreign&revision=1',{method:'GET',headers:{Cookie:'sanci9517_session=editor'}}),f.env);assert.equal(foreign.status,404,'a page from another site cannot be used to resolve revision content');assert.deepEqual(f.state(),before);
 const anonymous=await adminEditorRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/editor?pageId=p&revision=1',{method:'GET'}),f.env);assert.equal(anonymous.status,401);assert.deepEqual(f.state(),before);
});

test('published page comparison returns only the authorized published snapshot and remains read-only',async t=>{
 const f=await fixture(t),draft=f.document('draft-only text'),published=f.document('published text');
 f.db.prepare('UPDATE pages SET content_json=? WHERE id=?').run(JSON.stringify(draft),'p');
 f.db.prepare('UPDATE pages SET published_content_json=? WHERE id=?').run(JSON.stringify(published),'p');
 const before=f.state(),request=()=>adminEditorRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/editor?pageId=p&comparePublished=1',{method:'GET',headers:{Cookie:'sanci9517_session=editor'}}),f.env);
 const response=await request();assert.equal(response.status,200);assert.equal(response.headers.get('Cache-Control'),'no-store');const payload=(await response.json()).data;
 assert.equal(payload.ownerUserId,'editor');assert.equal(payload.pageId,'p');assert.equal(payload.publishedRevisionId,'r-p');assert.equal(payload.publishedDocument.siteId,'site-default');assert.equal(payload.publishedDocument.pages.p.nodes.root.props.text,'published text');
 assert.deepEqual(f.state(),before,'reading published state does not save, publish, audit, or change lifecycle state');
 const foreign=await adminEditorRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/editor?pageId=foreign&comparePublished=1',{method:'GET',headers:{Cookie:'sanci9517_session=editor'}}),f.env);assert.equal(foreign.status,404,'a page from another site cannot be used to resolve published content');assert.deepEqual(f.state(),before);
 const anonymous=await adminEditorRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/editor?pageId=p&comparePublished=1',{method:'GET'}),f.env);assert.equal(anonymous.status,401);assert.deepEqual(f.state(),before);
 f.db.prepare('UPDATE pages SET is_published=0 WHERE id=?').run('p');const unpublishedBefore=f.state();const unpublished=await request();assert.equal(unpublished.status,409);assert.equal((await unpublished.json()).error.code,'PUBLISHED_REVISION_NOT_FOUND');assert.deepEqual(f.state(),unpublishedBefore,'an unpublished page has no comparison target and the read remains side-effect free');
});

test('unsupported Rich Text schema envelopes cannot be saved or published, while pre-Rich-Text legacy pages remain save-compatible',async t=>{
 const f=await fixture(t);
 const legacy=f.document('legacy plain text');
 assert.equal((await f.edit({pageId:'p',expectedVersion:1,document:legacy,publish:false})).status,200,
   'legacy Page Model nodes without a structured Rich Text value remain recoverable');
 const current=JSON.parse(f.db.prepare("SELECT content_json FROM pages WHERE id='p'").get().content_json);
 const base=current.pages.p.nodes.root;base.children=['rich'];
 current.pages.p.nodes.rich={id:'rich',type:'richtext',parentId:'root',children:[],props:{richText:{schemaVersion:1,type:'richtext-document',blocks:[{type:'paragraph',children:[{type:'text',text:'safe',marks:[]}]}]}}};
 const invalids=[
  {...structuredClone(current),pages:{p:{...current.pages.p,nodes:{...current.pages.p.nodes,rich:{...current.pages.p.nodes.rich,props:{richText:{...current.pages.p.nodes.rich.props.richText,schemaVersion:2}}}}}}},
  {...structuredClone(current),pages:{p:{...current.pages.p,nodes:{...current.pages.p.nodes,rich:{...current.pages.p.nodes.rich,props:{richText:{...current.pages.p.nodes.rich.props.richText,type:'unknown-document'}}}}}}}
 ];
 for(const [index,document] of invalids.entries()){
  for(const publish of [false,true]){
   const before=f.state();
   const response=await f.edit({pageId:'p',expectedVersion:2,document,publish});
   assert.equal(response.status,publish?409:400);
   assert.equal((await response.json()).error.code,'UNSUPPORTED_RICH_TEXT_SCHEMA');
   assert.deepEqual(f.state(),before,`invalid schema ${index} publish=${publish} must not write revisions, drafts, or the public snapshot`);
  }
 }
});

test('unsupported inner Rich Text structures may be repaired as drafts but cannot enter the published snapshot',async t=>{
 const invalidRichText=[
  {schemaVersion:1,type:'richtext-document',blocks:[{type:'widget',children:[{type:'text',text:'not supported',marks:[]}]}]},
  {schemaVersion:1,type:'richtext-document',blocks:[{type:'paragraph',children:[{type:'html',html:'<script>bad()</script>'}]}]},
  {schemaVersion:1,type:'richtext-document',blocks:[{type:'paragraph',children:[{type:'text',text:'unknown format',marks:['blink']}]}]}
 ];
 for(const [index,richText] of invalidRichText.entries()){
  const f=await fixture(t),document=f.document('draft');
  document.pages.p.nodes.root.children=['rich'];
  document.pages.p.nodes.rich={id:'rich',type:'richtext',parentId:'root',children:[],props:{richText}};
  const saved=await f.edit({pageId:'p',expectedVersion:1,document,publish:false});
  assert.equal(saved.status,200,`invalid inner schema ${index} remains repairable as a draft`);
  const afterSave=f.state();
  const persisted=JSON.parse(f.db.prepare("SELECT content_json FROM pages WHERE id='p'").get().content_json);
  assert.deepEqual(persisted.pages.p.nodes.rich.props.richText,richText,'Save preserves the recoverable input without normalizing or losing it');
  const rejected=await f.edit({pageId:'p',expectedVersion:2,document,publish:true});
  assert.equal(rejected.status,409,`invalid inner schema ${index} cannot be published`);
  const rejectedBody=(await rejected.json()).error;
  assert.equal(rejectedBody.code,'INVALID_RICH_TEXT_CONTENT');
  assert.match(rejectedBody.message,/Rich Text blokkja, formázása vagy hivatkozása nem támogatott/);
  assert.deepEqual(f.state(),afterSave,'failed Publish must not write a revision, audit entry, page snapshot, or public state');
 }
});

test('published page projection preserves render fields and excludes private authoring metadata',async t=>{
 const f=await fixture(t),document=f.document('public copy'),page=document.pages.p,root=page.nodes.root;
 document.privateDocumentData='PRIVATE_DOCUMENT_SENTINEL';
 page.metadata={openGraph:{title:'Public title',description:'Public description',privateOgData:'PRIVATE_OG_SENTINEL'},sanciPublicRoute:'/p/home',privatePageData:'PRIVATE_PAGE_SENTINEL'};
 page.settings={access:'public',templateId:'creator-basic-v1',customCode:{head:'<meta name="x" content="published">',bodyStart:'',bodyEnd:'',privateCodeData:'PRIVATE_CUSTOM_CODE_SENTINEL'},privateSetting:'PRIVATE_SETTING_SENTINEL'};
 page.privateDomainData={token:'PRIVATE_PAGE_DOMAIN_SENTINEL'};
 root.children=['text'];root.metadata={privateNodeData:'PRIVATE_NODE_SENTINEL'};
 root.dataBindings={providerToken:'PRIVATE_BINDING_SENTINEL'};root.privateAuthoringField='PRIVATE_FIELD_SENTINEL';
 page.nodes.text={id:'text',type:'text',parentId:'root',children:[],props:{text:'Visible published copy'},metadata:{contentVersion:1}};
 const published=await f.edit({pageId:'p',expectedVersion:1,document,publish:true});
 assert.equal(published.status,200,'valid authored content can still publish');
 const response=await f.read('?slug=p');assert.equal(response.status,200);
 const payload=(await response.json()).data;
 assert.equal(payload.content.nodes.text.props.text,'Visible published copy');
 assert.equal(payload.content.nodes.text.metadata.contentVersion,1,'public rendering capability metadata is retained');
 assert.equal(payload.openGraphTitle,'Public title');
 assert.equal(payload.content.metadata.sanciPublicRoute,'/p/home','the public route binding remains available');
 for(const sentinel of ['PRIVATE_DOCUMENT_SENTINEL','PRIVATE_PAGE_SENTINEL','PRIVATE_PAGE_DOMAIN_SENTINEL','PRIVATE_NODE_SENTINEL','PRIVATE_BINDING_SENTINEL','PRIVATE_FIELD_SENTINEL','PRIVATE_OG_SENTINEL','PRIVATE_CUSTOM_CODE_SENTINEL','PRIVATE_SETTING_SENTINEL'])
  assert.doesNotMatch(JSON.stringify(payload),new RegExp(sentinel),`${sentinel} must not escape through the public Page Model response`);
 assert.equal(Object.hasOwn(payload.content.nodes.root,'dataBindings'),false,'authoring-only bindings are omitted from public data');
 assert.equal(Object.hasOwn(payload.content.nodes.root,'privateAuthoringField'),false,'unknown node fields are omitted from public data');
 assert.equal(payload.content.metadata.openGraph.title,'Public title');
 assert.equal(payload.content.settings.customCode.head,'<meta name="x" content="published">','explicitly published custom code remains available');
});

test('save isolates draft, publish exposes it, rollback remains draft until republished', async t => {
  const f = await fixture(t);
  assert.equal((await f.edit({...f.publish('draft-only'), publish:false})).status, 200);
  const publicResponse = await f.read('?slug=p', 'editor');
  assert.match(publicResponse.headers.get('Cache-Control'), /no-store/);
  assert.equal(publicResponse.headers.get('Vary'), 'Cookie');
  assert.doesNotMatch(JSON.stringify(await publicResponse.json()), /draft-only/);
  assert.match(JSON.stringify(await (await f.read('?slug=p&preview=1', 'editor')).json()), /draft-only/);
  assert.equal((await f.edit({...f.publish('published-new'), expectedVersion:2})).status, 200);
  assert.match(JSON.stringify(await (await f.read()).json()), /published-new/);
  assert.equal((await f.edit({pageId:'p', version:1, expectedVersion:3}, 'PUT')).status, 200);
  assert.match(JSON.stringify(await (await f.read()).json()), /published-new/);
  assert.match(JSON.stringify(await (await f.read('?slug=p&preview=1', 'editor')).json()), /original/);
  const restored = JSON.parse(f.db.prepare("SELECT content_json FROM pages WHERE id='p'").get().content_json);
  assert.equal((await f.edit({...f.publish('unused'), document:restored, expectedVersion:4})).status, 200);
  assert.match(JSON.stringify(await (await f.read()).json()), /original/);
});

test('oversized Editor pages are rejected before saves, publishes, rollback, or duplication mutate state',async t=>{
 const f=await fixture(t),document=f.document('bounded');
 const nodes=document.pages.p.nodes;
 for(let index=0;index<1000;index++)nodes[`excess-${index}`]={id:`excess-${index}`,type:'section',parentId:'root',children:[]};
 assert.equal(Object.keys(nodes).length,1001);
 f.db.prepare("UPDATE pages SET content_json=? WHERE id='p'").run(JSON.stringify(document));
 const readBefore=f.state();
 const editorRead=await adminEditorRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/editor?pageId=p',{method:'GET',headers:{Cookie:'sanci9517_session=editor'}}),f.env);
 assert.equal(editorRead.status,413);
 assert.equal((await editorRead.json()).error.code,'EDITOR_NODE_LIMIT_EXCEEDED');
 assert.deepEqual(f.state(),readBefore,'Editor boot refuses oversized persisted input before normalization');
 const pageList=await adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'GET',headers:{Cookie:'sanci9517_session=editor'}}),f.env);
 const oversizedRow=(await pageList.json()).data.find(row=>row.id==='p');
 assert.equal(oversizedRow.editorNodeLimitExceeded,true);
 assert.equal(Object.hasOwn(oversizedRow,'content'),false,'list responses must not ship an oversized Page Model');
 assert.deepEqual(f.state(),readBefore,'oversized list handling is read-only');
 const metadataPatch=await adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'PATCH',headers:{Cookie:'sanci9517_session=editor'},body:JSON.stringify({id:'p',title:'Changed title',expectedVersion:1})}),f.env);
 assert.equal(metadataPatch.status,413);
 assert.equal((await metadataPatch.json()).error.code,'EDITOR_NODE_LIMIT_EXCEEDED');
 assert.deepEqual(f.state(),readBefore,'metadata writes must not reserialize oversized Page Models');
 for(const publish of [false,true]){
  const response=await f.edit({pageId:'p',expectedVersion:1,document,publish});
  assert.equal(response.status,413);
  assert.equal((await response.json()).error.code,'EDITOR_NODE_LIMIT_EXCEEDED');
  assert.deepEqual(f.state(),readBefore,'oversized data must not add a draft revision, change the page, or publish');
 }
 const oversizedCreate=f.document('large','oversized-next');
 for(let index=0;index<1000;index++)oversizedCreate.pages['oversized-next'].nodes[`excess-${index}`]={id:`excess-${index}`,type:'section',parentId:'root',children:[]};
 const createRejected=await adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'POST',headers:{Cookie:'sanci9517_session=editor'},body:JSON.stringify({id:'oversized-next',title:'Oversized next',slug:'oversized-next',description:'',document:oversizedCreate})}),f.env);
 assert.equal(createRejected.status,413);
 assert.equal((await createRejected.json()).error.code,'EDITOR_NODE_LIMIT_EXCEEDED');
 assert.deepEqual(f.state(),readBefore,'page creation must reject oversized content before inserting its page or revision');
 const oversizedRevision=f.document('restored');
 for(let index=0;index<1000;index++)oversizedRevision.pages.p.nodes[`excess-${index}`]={id:`excess-${index}`,type:'section',parentId:'root',children:[]};
 f.db.prepare('INSERT INTO editor_revisions(id,page_id,version,document_json,created_by,note) VALUES(?,?,?,?,?,?)').run('oversized-revision','p',2,JSON.stringify(oversizedRevision),'editor','fixture');
 const rollbackBefore=f.state();
 const rollback=await f.edit({pageId:'p',version:2,expectedVersion:2},'PUT');
 assert.equal(rollback.status,413);
 assert.equal((await rollback.json()).error.code,'EDITOR_NODE_LIMIT_EXCEEDED');
 assert.deepEqual(f.state(),rollbackBefore,'oversized archived content must not be restored over the current draft');
 const oversizedSource=f.document('source');
 for(let index=0;index<1000;index++)oversizedSource.pages.p.nodes[`excess-${index}`]={id:`excess-${index}`,type:'section',parentId:'root',children:[]};
 f.db.prepare("UPDATE pages SET content_json=? WHERE id='p'").run(JSON.stringify(oversizedSource));
 const duplicateBefore=f.state();
 const duplicate=await adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'POST',headers:{Cookie:'sanci9517_session=editor'},body:JSON.stringify({sourcePageId:'p',title:'Duplicate oversized',slug:'duplicate-oversized'})}),f.env);
 assert.equal(duplicate.status,413);
 assert.equal((await duplicate.json()).error.code,'EDITOR_NODE_LIMIT_EXCEEDED');
 assert.deepEqual(f.state(),duplicateBefore,'oversized source duplication must stop before allocating a cloned node map or writing rows');
});

test('oversized persisted child-reference lists fail closed across Editor read, save, publish and page metadata without writes',async t=>{
 const f=await fixture(t),document=f.document('bounded'),root=document.pages.p.nodes.root;
 root.children=Array.from({length:100_000},()=> 'root');
 f.db.prepare("UPDATE pages SET content_json=? WHERE id='p'").run(JSON.stringify(document));
 f.db.prepare("UPDATE editor_revisions SET document_json=? WHERE page_id='p' AND version=1").run(JSON.stringify(document));
 const readBefore=f.state();
 const editorRead=await adminEditorRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/editor?pageId=p',{method:'GET',headers:{Cookie:'sanci9517_session=editor'}}),f.env);
 assert.equal(editorRead.status,413);
 assert.equal((await editorRead.json()).error.code,'EDITOR_CHILD_REFERENCE_LIMIT_EXCEEDED');
 assert.deepEqual(f.state(),readBefore,'Editor boot refuses pathological child arrays before normalization or writes');
 const pageList=await adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'GET',headers:{Cookie:'sanci9517_session=editor'}}),f.env);
 const malformed=(await pageList.json()).data.find(row=>row.id==='p');
 assert.equal(malformed.editorChildReferenceLimitExceeded,true);
 assert.equal(Object.hasOwn(malformed,'content'),false,'page lists do not return pathological Page Models');
 assert.deepEqual(f.state(),readBefore,'list redaction is read-only');
 const metadata=await adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'PATCH',headers:{Cookie:'sanci9517_session=editor'},body:JSON.stringify({id:'p',title:'Changed title',expectedVersion:1})}),f.env);
 assert.equal(metadata.status,413);
 assert.equal((await metadata.json()).error.code,'EDITOR_CHILD_REFERENCE_LIMIT_EXCEEDED');
 assert.deepEqual(f.state(),readBefore,'metadata writes cannot reserialize oversized child arrays');
 for(const publish of [false,true]){
  const response=await f.edit({pageId:'p',expectedVersion:1,document,publish});
  assert.equal(response.status,413);
  assert.equal((await response.json()).error.code,'EDITOR_CHILD_REFERENCE_LIMIT_EXCEEDED');
  assert.deepEqual(f.state(),readBefore,'save and publish reject before page, revision, publication or audit writes');
 }
 const restore=await adminEditorRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/editor',{method:'PUT',headers:{Cookie:'sanci9517_session=editor'},body:JSON.stringify({pageId:'p',version:1,expectedVersion:1})}),f.env);
 assert.equal(restore.status,413);
 assert.equal((await restore.json()).error.code,'EDITOR_CHILD_REFERENCE_LIMIT_EXCEEDED');
 assert.deepEqual(f.state(),readBefore,'rollback cannot normalize and rewrite an oversized revision');
 const duplicate=await adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'POST',headers:{Cookie:'sanci9517_session=editor'},body:JSON.stringify({sourcePageId:'p',title:'Copy',slug:'copy'})}),f.env);
 assert.equal(duplicate.status,413);
 assert.equal((await duplicate.json()).error.code,'EDITOR_CHILD_REFERENCE_LIMIT_EXCEEDED');
 assert.deepEqual(f.state(),readBefore,'duplicate cannot copy malformed child arrays into a new page');
 const create=f.document('new','new-page');create.pages['new-page'].nodes.root.children=Array.from({length:100_000},()=> 'root');
 const createRejected=await adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'POST',headers:{Cookie:'sanci9517_session=editor'},body:JSON.stringify({id:'new-page',title:'New page',slug:'new-page',description:'',document:create})}),f.env);
 assert.equal(createRejected.status,413);
 assert.equal((await createRejected.json()).error.code,'EDITOR_CHILD_REFERENCE_LIMIT_EXCEEDED');
 assert.deepEqual(f.state(),readBefore,'page creation cannot insert oversized child arrays or an initial revision');
});

test('direct Publish rejects planned and unknown block types without changing the saved or published revision', async t => {
  const f = await fixture(t);
  for (const type of ['form', 'unknown-block']) {
    const document = f.document('root-content');
    const page = document.pages.p;
    page.nodes.root.children = ['unsupported'];
    page.nodes.unsupported = {
      id:'unsupported', type, name:'Unsupported block', parentId:'root', children:[],
      props:{}, style:{}, responsive:{desktop:{},tablet:{},mobile:{}}, states:{}, accessibility:{}, metadata:{}
    };
    const before = f.state();
    const response = await f.edit({pageId:'p', expectedVersion:1, document, publish:true});
    assert.equal(response.status,409,`${type} is rejected at the server Publish boundary`);
    assert.deepEqual(f.state(),before,`${type} rejection must not write a draft, revision, audit, or published snapshot`);
  }
  const document=f.document('root-content'),page=document.pages.p,root=page.nodes.root;
  root.children=['linked-instance'];
  page.nodes['linked-instance']={
    id:'linked-instance',type:'custom',name:'Foreign linked block',parentId:'root',children:['linked-child'],
    props:{},style:{},responsive:{desktop:{},tablet:{},mobile:{}},states:{},accessibility:{},
    metadata:{contentVersion:1,detachedBlockVersion:1,blockKind:'selection'},
    component:{version:1,kind:'pinned-instance',libraryId:'00000000-0000-4000-8000-000000000123',revision:1,siteId:'other-site',baseline:'fp1:1:0123456789abcdef'}
  };
  page.nodes['linked-child']={id:'linked-child',type:'section',name:'Foreign snapshot',parentId:'linked-instance',children:[],props:{},style:{},responsive:{desktop:{},tablet:{},mobile:{}},states:{},accessibility:{},metadata:{contentVersion:1}};
  const before=f.state(),response=await f.edit({pageId:'p',expectedVersion:1,document,publish:true});
  assert.equal(response.status,409,'a page cannot publish a linked library record owned by another site');
  assert.equal((await response.json()).error.code,'COMPONENT_SITE_SCOPE_MISMATCH');
  assert.deepEqual(f.state(),before,'foreign linked content is rejected before draft, revision, audit, or published snapshot writes');
});

test('malformed authored CTA drafts save separately but cannot replace the published snapshot', async t => {
  const f = await fixture(t), document = f.document('root-content');
  const page = document.pages.p, root = page.nodes.root;
  root.children = ['cta'];
  page.nodes.cta = {
    id:'cta',type:'button',name:'Publikált CTA',parentId:'root',children:[],
    props:{text:'Publikált hivatkozás',href:'/p/valid-target'},style:{},
    responsive:{desktop:{},tablet:{},mobile:{}},states:{},accessibility:{},
    metadata:{contentVersion:1}
  };
  const initial = await f.edit({...f.publish('unused'),document,publish:true});
  assert.equal(initial.status,200,'a valid authored CTA establishes the live baseline');
  const liveBefore = await f.read();
  const liveBody = await liveBefore.json();
  assert.equal(liveBody.data.content.nodes.cta.props.href,'/p/valid-target');
  const publishedSnapshot = f.db.prepare("SELECT published_content_json,published_revision_id FROM pages WHERE id='p'").get();

  const invalidDraft = structuredClone(document);
  invalidDraft.pages.p.nodes.cta.props.href = {toString:null};
  const saved = await f.edit({pageId:'p',document:invalidDraft,publish:false,expectedVersion:2});
  assert.equal(saved.status,200,'Save preserves malformed historical/API data as an unpublished draft');
  assert.equal((await saved.json()).data.published,false,'Save never implicitly publishes');
  const stored = f.db.prepare("SELECT content_json,published_content_json,published_revision_id,is_published FROM pages WHERE id='p'").get();
  assert.deepEqual(JSON.parse(stored.content_json).pages.p.nodes.cta.props.href,{toString:null});
  assert.equal(stored.published_content_json,publishedSnapshot.published_content_json,'draft Save preserves the already-published serialized snapshot');
  assert.equal(stored.published_revision_id,publishedSnapshot.published_revision_id);
  assert.equal(stored.is_published,1);

  const beforeRejectedPublish = f.state();
  const rejected = await f.edit({pageId:'p',document:invalidDraft,publish:true,expectedVersion:3});
  assert.equal(rejected.status,409,'the server independently rejects invalid authored CTA data on Publish');
  assert.equal((await rejected.json()).error.code,'INCOMPLETE_EDITOR_CONTENT');
  assert.deepEqual(f.state(),beforeRejectedPublish,'rejected Publish inserts no revision and performs no snapshot write');
  const liveAfter = await f.read();
  assert.equal(liveAfter.status,200);
  assert.deepEqual(await liveAfter.json(),liveBody,'public content remains identical to the valid pre-error publication');
});

test('malformed saved Card CTA remains a draft and cannot replace its published snapshot', async t => {
  const f = await fixture(t), document = f.document('root-content');
  const page = document.pages.p, root = page.nodes.root;
  root.children = ['card'];
  page.nodes.card = {
    id:'card',type:'card',name:'Kártya CTA',parentId:'root',children:[],
    props:{cardContent:{...defaultCardContent(),title:'Publikált kártya',actionLabel:'Megnyitás',actionHref:'/p/valid-target'}},style:{},
    responsive:{desktop:{},tablet:{},mobile:{}},states:{},accessibility:{},
    metadata:{cardContentVersion:1}
  };
  const initial = await f.edit({...f.publish('unused'),document,publish:true});
  assert.equal(initial.status,200,'valid Card content establishes the public baseline');
  const liveBefore = await f.read(), liveBody = await liveBefore.json();
  assert.equal(liveBody.data.content.nodes.card.metadata.cardContentVersion,1,
    'the public Page Model keeps the renderer contract marker for authored Card content');
  const publishedSnapshot = f.db.prepare("SELECT published_content_json,published_revision_id FROM pages WHERE id='p'").get();

  const invalidDraft = structuredClone(document);
  invalidDraft.pages.p.nodes.card.props.cardContent.actionHref = {toString:null};
  const saved = await f.edit({pageId:'p',document:invalidDraft,publish:false,expectedVersion:2});
  assert.equal(saved.status,200,'Save preserves a malformed historical Card CTA only in the draft');
  assert.equal((await saved.json()).data.published,false,'Card Save does not implicitly publish');
  const stored = f.db.prepare("SELECT content_json,published_content_json,published_revision_id,is_published FROM pages WHERE id='p'").get();
  assert.deepEqual(JSON.parse(stored.content_json).pages.p.nodes.card.props.cardContent.actionHref,{toString:null});
  assert.equal(stored.published_content_json,publishedSnapshot.published_content_json,'draft Save preserves the published Card snapshot');
  assert.equal(stored.published_revision_id,publishedSnapshot.published_revision_id);
  assert.equal(stored.is_published,1);

  const beforeRejectedPublish = f.state();
  const rejected = await f.edit({pageId:'p',document:invalidDraft,publish:true,expectedVersion:3});
  assert.equal(rejected.status,409,'Worker-side publication validation rejects malformed Card CTA objects');
  assert.equal((await rejected.json()).error.code,'INVALID_CARD_CONTENT');
  assert.deepEqual(f.state(),beforeRejectedPublish,'rejected Card Publish performs no revision or snapshot write');
  assert.deepEqual(await (await f.read()).json(),liveBody,'the public Card remains identical to its pre-error snapshot');
});

test('D authored audio without native controls saves only as a draft and server rejects Publish', async t => {
  const f = await fixture(t), document = f.document('root-content');
  const page = document.pages.p, root = page.nodes.root;
  root.children = ['audio'];
  page.nodes.audio = {
    id:'audio',type:'audio',name:'Hanganyag',parentId:'root',children:[],
    props:{src:'/audio.ogg',controls:true,loop:false},style:{},
    responsive:{desktop:{},tablet:{},mobile:{}},states:{},accessibility:{},
    metadata:{contentVersion:1,editorContentVersion:1}
  };
  const initial = await f.edit({...f.publish('unused'),document,publish:true});
  assert.equal(initial.status,200,'valid audio establishes a published baseline');
  const liveBefore = await f.read();
  const liveBody = await liveBefore.json();
  assert.equal(liveBody.data.content.nodes.audio.props.controls,true);
  const publishedSnapshot = f.db.prepare("SELECT published_content_json,published_revision_id FROM pages WHERE id='p'").get();

  const invalidDraft = structuredClone(document);
  invalidDraft.pages.p.nodes.audio.props.controls = false;
  invalidDraft.pages.p.nodes.audio.props.loop = true;
  const saved = await f.edit({pageId:'p',document:invalidDraft,publish:false,expectedVersion:2});
  assert.equal(saved.status,200,'the incomplete audio configuration remains editable and Save stays draft-only');
  assert.equal((await saved.json()).data.published,false);
  const stored = f.db.prepare("SELECT content_json,published_content_json,published_revision_id,is_published FROM pages WHERE id='p'").get();
  const draft = JSON.parse(stored.content_json).pages.p.nodes.audio.props;
  assert.equal(draft.controls,false);
  assert.equal(draft.loop,true);
  assert.equal(stored.published_content_json,publishedSnapshot.published_content_json);
  assert.equal(stored.published_revision_id,publishedSnapshot.published_revision_id);
  assert.equal(stored.is_published,1);

  const beforeRejectedPublish = f.state();
  const rejected = await f.edit({pageId:'p',document:invalidDraft,publish:true,expectedVersion:3});
  assert.equal(rejected.status,409,'the server independently rejects hiding native audio controls');
  assert.equal((await rejected.json()).error.code,'INCOMPLETE_EDITOR_CONTENT');
  assert.deepEqual(f.state(),beforeRejectedPublish,'rejected Publish inserts no revision and performs no snapshot write');
  const liveAfter = await f.read();
  assert.equal(liveAfter.status,200);
  assert.deepEqual(await liveAfter.json(),liveBody,'the valid public audio remains unchanged after rejected Publish');
});

test('D versioned legacy video playback rejects unmuted autoplay and controls-free foreground media', async t => {
  const f = await fixture(t), document = f.document('root-content');
  const page = document.pages.p, root = page.nodes.root;
  root.children = ['video'];
  page.nodes.video = {
    id:'video',type:'video',name:'Videó',parentId:'root',children:[],
    props:{src:'/video.webm',poster:'',posterAssetId:'',controls:true,muted:false,autoplay:false,loop:false},style:{},
    responsive:{desktop:{},tablet:{},mobile:{}},states:{},accessibility:{},
    metadata:{editorContentVersion:1}
  };
  assert.equal(page.nodes.video.metadata.contentVersion,undefined,'exercise the independent media-v1 gate, not authored-v1');
  const initial = await f.edit({...f.publish('unused'),document,publish:true});
  assert.equal(initial.status,200,'valid controls establish a published baseline');
  const liveBody = await (await f.read()).json();
  const publishedSnapshot = f.db.prepare("SELECT published_content_json,published_revision_id FROM pages WHERE id='p'").get();

  const unmutedAutoplay = structuredClone(document);
  Object.assign(unmutedAutoplay.pages.p.nodes.video.props,{autoplay:true,muted:false});
  const saved = await f.edit({pageId:'p',document:unmutedAutoplay,publish:false,expectedVersion:2});
  assert.equal(saved.status,200,'an incomplete playback setup remains recoverable as a draft');
  const stored = f.db.prepare("SELECT content_json,published_content_json,published_revision_id,is_published FROM pages WHERE id='p'").get();
  assert.equal(JSON.parse(stored.content_json).pages.p.nodes.video.props.autoplay,true);
  assert.equal(stored.published_content_json,publishedSnapshot.published_content_json,'Save does not replace the valid public video');
  assert.equal(stored.published_revision_id,publishedSnapshot.published_revision_id);
  assert.equal(stored.is_published,1);

  const beforeRejected = f.state();
  const rejected = await f.edit({pageId:'p',document:unmutedAutoplay,publish:true,expectedVersion:3});
  assert.equal(rejected.status,409);
  assert.equal((await rejected.json()).error.code,'VIDEO_AUTOPLAY_REQUIRES_MUTED');
  assert.deepEqual(f.state(),beforeRejected,'rejected Publish creates no revision or audit mutation');
  assert.deepEqual(await (await f.read()).json(),liveBody,'the prior valid video remains public');

  const controlsFreeForeground = structuredClone(document);
  Object.assign(controlsFreeForeground.pages.p.nodes.video.props,{controls:false,autoplay:false,muted:false});
  const savedForeground = await f.edit({pageId:'p',document:controlsFreeForeground,publish:false,expectedVersion:3});
  assert.equal(savedForeground.status,200,'the user can repair the saved draft without losing it');
  const rejectedForeground = await f.edit({pageId:'p',document:controlsFreeForeground,publish:true,expectedVersion:4});
  assert.equal(rejectedForeground.status,409);
  assert.equal((await rejectedForeground.json()).error.code,'VIDEO_CONTROLS_REQUIRED');

  const mutedBackground = structuredClone(document);
  Object.assign(mutedBackground.pages.p.nodes.video.props,{controls:false,autoplay:true,muted:true});
  const publishedBackground = await f.edit({pageId:'p',document:mutedBackground,publish:true,expectedVersion:4});
  assert.equal(publishedBackground.status,200,'an explicit muted autoplay background video remains supported');
});

test('D versioned legacy audio without native controls saves as a repairable draft but cannot publish', async t => {
  const f = await fixture(t), document = f.document('root-content');
  const page = document.pages.p, root = page.nodes.root;
  root.children = ['audio'];
  page.nodes.audio = {
    id:'audio',type:'audio',name:'Hang',parentId:'root',children:[],
    props:{src:'/audio.ogg',controls:false,loop:false},style:{},
    responsive:{desktop:{},tablet:{},mobile:{}},states:{},accessibility:{},
    metadata:{editorContentVersion:1}
  };
  const valid = structuredClone(document);
  valid.pages.p.nodes.audio.props.controls = true;
  assert.equal((await f.edit({...f.publish('unused'),document:valid,publish:true})).status,200,'native controls establish a valid published baseline');
  const publishedBefore = f.db.prepare("SELECT published_content_json,published_revision_id FROM pages WHERE id='p'").get();

  assert.equal((await f.edit({pageId:'p',document,publish:false,expectedVersion:2})).status,200,'an unsupported playback preference remains recoverable in a saved draft');
  const draft = JSON.parse(f.db.prepare("SELECT content_json FROM pages WHERE id='p'").get().content_json);
  assert.equal(draft.pages.p.nodes.audio.props.controls,false);
  const beforeRejected = f.state();
  const rejected = await f.edit({pageId:'p',document,publish:true,expectedVersion:3});
  assert.equal(rejected.status,409);
  assert.equal((await rejected.json()).error.code,'AUDIO_CONTROLS_REQUIRED');
  assert.deepEqual(f.state(),beforeRejected,'rejected legacy audio Publish creates no revision or audit mutation');
  const stillPublished = f.db.prepare("SELECT published_content_json,published_revision_id FROM pages WHERE id='p'").get();
  assert.deepEqual(stillPublished,publishedBefore,'the existing playable audio remains the public version');

  const repaired = structuredClone(document);
  repaired.pages.p.nodes.audio.props.controls = true;
  assert.equal((await f.edit({pageId:'p',document:repaired,publish:true,expectedVersion:3})).status,200,'restoring native controls completes the explicit Publish');
});

test('two publishers reading the same version yield one winner and one conflict', async t => {
  const f = await fixture(t);
  f.env.DB.beforeBatch = async () => assert.equal((await f.edit(f.publish('winner'))).status, 200);
  const loser = await f.edit(f.publish('loser'));
  assert.equal(loser.status, 409);
  assert.equal((await loser.json()).error.code, 'REVISION_CONFLICT');
  assert.match(JSON.stringify(await (await f.read()).json()), /winner/);
  assert.doesNotMatch(JSON.stringify(f.state()), /loser/);
  assert.equal(f.state().audit.length, 1);
  assert.equal(f.state().revisions.length, 3); // initial revisions for two sites + winner
});

test('audit SQL failure rolls back revision, draft and published pointer together', async t => {
  const f = await fixture(t), before = f.state();
  f.db.exec("CREATE TRIGGER fail_audit BEFORE INSERT ON audit_log BEGIN SELECT RAISE(ABORT,'injected audit failure'); END");
  await assert.rejects(f.edit(f.publish('must-rollback')), /injected audit failure/);
  assert.deepEqual(f.state(), before);
});

test('unpublish racing a new publish conflicts without recording a false audit', async t => {
  const f = await fixture(t);
  f.env.DB.beforeBatch = async () => assert.equal((await f.edit(f.publish('new-public'))).status, 200);
  assert.equal((await f.edit({pageId:'p', action:'unpublish',expectedVersion:1})).status, 409);
  assert.match(JSON.stringify(await (await f.read()).json()), /new-public/);
  assert.deepEqual(f.state().audit.map(a => a.action), ['page.publish']);
  assert.equal((await f.edit({pageId:'p', action:'unpublish',expectedVersion:2})).status, 200);
  assert.equal((await f.read()).status, 404);
  assert.equal((await f.edit({pageId:'p', action:'unpublish',expectedVersion:2})).status, 200);
  assert.deepEqual(f.state().audit.map(a => a.action).sort(), ['page.publish', 'page.unpublish']);
});

test('foreign-site pages cannot be read, saved, restored or unpublished', async t => {
  const f = await fixture(t), before = f.state();
  assert.equal((await f.read('?slug=foreign')).status, 404);
  assert.equal((await f.read('?slug=foreign&preview=1', 'editor')).status, 404);
  for (const query of ['', '?preview=1']) {
    assert.doesNotMatch(JSON.stringify(await (await f.read(query, 'editor')).json()), /foreign/);
  }
  assert.equal((await f.edit({pageId:'foreign', expectedVersion:1, document:f.document('bad', 'foreign'), publish:true})).status, 404);
  assert.equal((await f.edit({pageId:'foreign', expectedVersion:1, version:1}, 'PUT')).status, 404);
  assert.equal((await f.edit({pageId:'foreign', action:'unpublish'})).status, 404);
  assert.deepEqual(f.state(), before);
});

test('rollback losing a race with publish preserves the winning revision and audit', async t => {
  const f = await fixture(t);
  f.env.DB.beforeBatch = async () => assert.equal((await f.edit(f.publish('winner'))).status, 200);
  assert.equal((await f.edit({pageId:'p', version:1, expectedVersion:1}, 'PUT')).status, 409);
  assert.match(JSON.stringify(await (await f.read()).json()), /winner/);
  assert.deepEqual(f.state().audit.map(a => a.action), ['page.publish']);
  assert.equal(f.state().revisions.length, 3);
});

test('missing/stale revision and invalid publish hierarchy leave all persisted state untouched', async t => {
  const f = await fixture(t), before = f.state();
  assert.equal((await f.edit({...f.publish('bad'), expectedVersion:undefined})).status, 428);
  assert.equal((await f.edit({...f.publish('bad'), expectedVersion:0})).status, 409);
  const invalid = f.publish('bad');
  invalid.document.pages.p.nodes.root.children = ['missing'];
  assert.equal((await f.edit(invalid)).status, 409);
  assert.deepEqual(f.state(), before);
});

test('Editor route rejects invalid font, property, and icon identifiers before draft or publication writes',async t=>{
 const f=await fixture(t);
 const invalidFont=f.document('font candidate');
 invalidFont.pages.p.nodes.root.style={fontFamily:'Unregistered Font'};
 invalidFont.pages.p.nodes.root.metadata={inspectorStyleContract:{version:1,fields:['style:fontFamily']}};
 const invalidProperty=f.document('property candidate');
 invalidProperty.pages.p.nodes.root.metadata={inspectorStyleContract:{version:1,fields:['style:notARegisteredProperty']}};
 const invalidIcon=f.document('icon candidate'),icon=createNode('icon',{
  id:'invalid-icon',parentId:'root',metadata:{basicContentVersion:1},props:{icon:'not-registered',ariaLabel:'Rejected test icon'}
 });
 invalidIcon.pages.p.nodes.root.children=['invalid-icon'];
 invalidIcon.pages.p.nodes['invalid-icon']=icon;
 const cases=[
  ['font family',invalidFont,'INVALID_INSPECTOR_STYLE'],
  ['Inspector property ID',invalidProperty,'INVALID_INSPECTOR_STYLE'],
  ['icon ID',invalidIcon,'INVALID_ICON_TYPE']
 ];
 for(const [label,document,code] of cases){
  const before=f.state();
  const response=await f.edit({pageId:'p',expectedVersion:1,document,publish:true});
  assert.equal(response.status,409,`${label} must be rejected at the real Editor route`);
  assert.equal((await response.json()).error.code,code,`${label} has its typed rejection code`);
  assert.deepEqual(f.state(),before,`${label} rejection leaves draft, published snapshot, revision ledger and audit log unchanged`);
  const publicPage=await f.read();
  assert.equal(publicPage.status,200);
  assert.equal((await publicPage.json()).data.content.nodes.root.props.text,'original',`${label} rejection leaves the prior public document intact`);
 }
});

test('page metadata PATCH requires expectedVersion and atomically rejects a concurrent stale writer',async t=>{
 const f=await fixture(t);
 const patch=body=>adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'PATCH',headers:{Cookie:'sanci9517_session=editor','Content-Type':'application/json'},body:JSON.stringify({id:'p',...body})}),f.env);
 const before=f.state();
 const missing=await patch({title:'Missing version'});
 assert.equal(missing.status,428);assert.equal((await missing.json()).error.code,'EXPECTED_VERSION_REQUIRED');assert.deepEqual(f.state(),before);
 const stale=await patch({title:'Stale version',expectedVersion:0});
 assert.equal(stale.status,409);assert.equal((await stale.json()).error.code,'REVISION_CONFLICT');assert.deepEqual(f.state(),before);
 const malformed=await patch({title:'Malformed version',expectedVersion:'1'});
 assert.equal(malformed.status,400);assert.equal((await malformed.json()).error.code,'INVALID_EXPECTED_VERSION');assert.deepEqual(f.state(),before);
 assert.equal((await patch({sortOrder:0})).status,200,'sort-only request remains compatible without a revision token');assert.deepEqual(f.state(),before);

 const qDocument=JSON.stringify(f.document('second-page','q'));
 f.db.prepare('INSERT INTO pages(id,site_id,slug,title,description,content_json,sort_order) VALUES(?,?,?,?,?,?,?)').run('q','site-default','q','Second page','',qDocument,1);
 f.env.DB.beforeBatch=async()=>assert.equal((await patch({title:'Winner',expectedVersion:1})).status,200);
 const loser=await patch({slug:'loser',sortOrder:0,expectedVersion:1});
 assert.equal(loser.status,409);assert.equal((await loser.json()).error.code,'REVISION_CONFLICT');
 const saved={...f.db.prepare("SELECT title,slug FROM pages WHERE id='p'").get()};
 assert.deepEqual(saved,{title:'Winner',slug:'p'});
 assert.deepEqual(f.db.prepare("SELECT id,sort_order FROM pages WHERE site_id='site-default' ORDER BY id").all().map(row=>({...row})),[
  {id:'p',sort_order:0},{id:'q',sort_order:1}
 ],'losing CAS must not partially reorder pages');
 assert.deepEqual(f.db.prepare("SELECT version,note FROM editor_revisions WHERE page_id='p' ORDER BY version").all().map(row=>({...row})),[
  {version:1,note:null},{version:2,note:'Oldal metaadat módosítás'}
 ]);
 assert.deepEqual(f.state().audit.map(row=>row.metadata_json),[JSON.stringify({oldTitle:'Original',title:'Winner',oldSlug:'p',slug:'p',oldDescription:'Description',description:'Description',oldSortOrder:0,sortOrder:0,version:2,revisionId:f.state().revisions.find(row=>row.version===2).id})]);
});


test('page list distinguishes saved drafts from LIVE snapshots through save, metadata change, publish, rollback and unpublish',async t=>{
 const f=await fixture(t);
 const originResponse=await adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{headers:{Cookie:'sanci9517_session=editor'}}),f.env);
 assert.equal(originResponse.status,200);
 const originPayload=await originResponse.json();
 assert.deepEqual(originPayload.verifiedRouteOrigins,['https://creator.example.test','https://example.test'],'the authenticated site only receives its verified HTTPS aliases');
 assert.equal(originPayload.verifiedRouteOriginsComplete,true);
 const list=async(meta=false)=>{
  const response=await adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages'+(meta?'?meta=1':''),{headers:{Cookie:'sanci9517_session=editor'}}),f.env);
  assert.equal(response.status,200);
  return (await response.json()).data;
 };
 let rows=await list();assert.equal(rows.length,1);assert.equal(rows[0].hasUnpublishedChanges,false);
 assert.equal((await f.edit({...f.publish('pending'),publish:false})).status,200);
 rows=await list(true);assert.equal(rows[0].hasUnpublishedChanges,true);assert.equal(rows[0].isPublished,true);assert.equal('content' in rows[0],false);
 const changed=await adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'PATCH',headers:{Cookie:'sanci9517_session=editor','Content-Type':'application/json'},body:JSON.stringify({id:'p',title:'Renamed',slug:'new-slug',expectedVersion:2})}),f.env);
 assert.equal(changed.status,200);const metadata=(await changed.json()).data;assert.equal(metadata.hasUnpublishedChanges,true);
 assert.equal((await f.read('?slug=p')).status,200);assert.equal((await f.read('?slug=new-slug')).status,404);
 assert.equal((await f.edit({pageId:'p',expectedVersion:3,document:metadata.content,publish:true})).status,200);
 rows=await list();assert.equal(rows[0].hasUnpublishedChanges,false);assert.equal((await f.read('?slug=new-slug')).status,200);
 assert.equal((await f.edit({pageId:'p',version:1,expectedVersion:4},'PUT')).status,200);assert.equal((await list())[0].hasUnpublishedChanges,true);
 assert.equal((await f.edit({pageId:'p',action:'unpublish',expectedVersion:5})).status,200);rows=await list();assert.equal(rows[0].isPublished,false);assert.equal(rows[0].hasUnpublishedChanges,false);
});

function urlFixture(f){
 f.env.ASSETS={fetch:async()=>new Response('<!doctype html><title>Public page</title>',{headers:{'Content-Type':'text/html'}})};
 const patch=body=>adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'PATCH',headers:{Cookie:'sanci9517_session=editor','Content-Type':'application/json'},body:JSON.stringify({id:'p',...body})}),f.env);
 const visit=(slug,query='')=>worker.fetch(observedLifecycleRequest(f.db,`https://example.test/p/${slug}${query}`),f.env,{});
 const publish=(version,text)=>f.edit({pageId:'p',expectedVersion:version,document:f.document(text),publish:true});
 return {patch,visit,publish};
}

test('WEB-013 published rename creates a one-hop same-origin redirect; draft save and preview do not redirect',async t=>{
 const f=await fixture(t),u=urlFixture(f);
 assert.equal((await u.patch({slug:'renamed',expectedVersion:1})).status,200);
 assert.equal((await u.visit('p')).status,200,'old URL remains LIVE before explicit publish');
 assert.equal((await u.visit('renamed')).status,404,'draft URL is not public');
 assert.equal((await u.visit('p','?preview=1')).status,401,'anonymous preview is never redirected');
 assert.equal((await u.publish(2,'new published')).status,200);
 const redirect=await u.visit('p','?ref=phone');
 assert.equal(redirect.status,308);assert.equal(redirect.headers.get('Location'),'/p/renamed?ref=phone');
 assert.equal(redirect.headers.get('Cache-Control'),'private, no-store, max-age=0');
 assert.equal((await u.visit('renamed')).status,200);
 assert.equal((await f.read('?slug=p')).status,404,'content API does not expose a historical slug as a page');
 assert.deepEqual(f.db.prepare('SELECT site_id,from_slug,page_id FROM page_slug_redirects').all().map(row=>({...row})),[{site_id:'site-default',from_slug:'p',page_id:'p'}]);
});

test('WEB-013 repeat rename and return to an old slug never create chains or loops',async t=>{
 const f=await fixture(t),u=urlFixture(f);
 assert.equal((await u.patch({slug:'second',expectedVersion:1})).status,200);
 assert.equal((await u.publish(2,'second')).status,200);
 assert.equal((await u.patch({slug:'third',expectedVersion:3})).status,200);
 assert.equal((await u.publish(4,'third')).status,200);
 for(const old of ['p','second'])assert.equal((await u.visit(old)).headers.get('Location'),'/p/third');
 assert.equal((await u.patch({slug:'p',expectedVersion:5})).status,200,'own historical slug is reusable');
 assert.equal((await u.publish(6,'returned')).status,200);
 assert.equal((await u.visit('p')).status,200);
 for(const old of ['second','third'])assert.equal((await u.visit(old)).headers.get('Location'),'/p/p');
 assert.deepEqual(f.db.prepare('SELECT from_slug FROM page_slug_redirects ORDER BY from_slug').all().map(r=>r.from_slug),['second','third']);
 assert.equal((await u.visit('missing')).status,404);
});

test('WEB-013 reservations reject shadowing and cross-site ownership while preserving site-scoped aliases',async t=>{
 const f=await fixture(t),u=urlFixture(f);
 const json=JSON.stringify(f.document('other','q'));
 f.db.prepare('INSERT INTO pages(id,site_id,slug,title,description,content_json,is_published,sort_order) VALUES(?,?,?,?,?,?,0,1)').run('q','site-default','q','Q','',json);
 assert.equal((await u.patch({slug:'renamed',expectedVersion:1})).status,200);
 assert.equal((await u.publish(2,'renamed')).status,200);
 const qPatch=slug=>adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'PATCH',headers:{Cookie:'sanci9517_session=editor','Content-Type':'application/json'},body:JSON.stringify({id:'q',slug,expectedVersion:0})}),f.env);
 for(const slug of ['p','renamed']){
  const response=await qPatch(slug);assert.equal(response.status,409,slug);assert.equal((await response.json()).error.code,'SLUG_RESERVED');
 }
 assert.equal(f.db.prepare('SELECT slug FROM pages WHERE id=?').get('q').slug,'q');
 assert.throws(()=>f.db.prepare('INSERT INTO page_slug_redirects(site_id,from_slug,page_id) VALUES(?,?,?)').run('site-default','outside','foreign'),/REDIRECT_SITE_MISMATCH/);
 f.db.prepare('INSERT INTO page_slug_redirects(site_id,from_slug,page_id) VALUES(?,?,?)').run('other-site','p','foreign');
 assert.equal((await u.visit('p')).headers.get('Location'),'/p/renamed','foreign-site alias must not leak');
 assert.equal((await adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'DELETE',headers:{Cookie:'sanci9517_session=editor','Content-Type':'application/json'},body:JSON.stringify({id:'p',expectedVersion:3})}),f.env)).status,409,'history owner cannot be permanently deleted');
});

test('WEB-013 failed redirect write rolls back revision, published URL and history atomically',async t=>{
 const f=await fixture(t),u=urlFixture(f);
 assert.equal((await u.patch({slug:'renamed',expectedVersion:1})).status,200);
 f.db.exec("CREATE TRIGGER fail_redirect BEFORE INSERT ON page_slug_redirects BEGIN SELECT RAISE(ABORT,'injected redirect failure'); END;");
 const before=f.state();
 await assert.rejects(()=>u.publish(2,'would be new'),/injected redirect failure/);
 assert.deepEqual(f.state(),before);
 assert.equal(f.db.prepare('SELECT COUNT(*) n FROM page_slug_redirects').get().n,0);
 assert.equal((await u.visit('p')).status,200);
 assert.equal((await u.visit('renamed')).status,404);
});

test('WEB-013 aliases go dark on unpublish and revive only after explicit republish',async t=>{
 const f=await fixture(t),u=urlFixture(f);
 assert.equal((await u.patch({slug:'renamed',expectedVersion:1})).status,200);
 assert.equal((await u.publish(2,'renamed')).status,200);
 assert.equal((await f.edit({pageId:'p',action:'unpublish',expectedVersion:3})).status,200);
 assert.equal((await u.visit('p')).status,404);
 assert.equal((await u.visit('renamed')).status,404);
 assert.equal((await u.publish(3,'republished')).status,200);
 assert.equal((await u.visit('p')).status,308);
});

test('WEB-013 archived alias stays reserved but returns 404 until explicit republish after restore',async t=>{
 const f=await fixture(t),u=urlFixture(f);
 const json=JSON.stringify(f.document('other','q'));
 f.db.prepare('INSERT INTO pages(id,site_id,slug,title,description,content_json,is_published,sort_order) VALUES(?,?,?,?,?,?,0,1)').run('q','site-default','q','Q','',json);
 assert.equal((await u.patch({slug:'renamed',expectedVersion:1})).status,200);
 assert.equal((await u.publish(2,'renamed')).status,200);
 const action=action=>adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'PATCH',headers:{Cookie:'sanci9517_session=editor','Content-Type':'application/json'},body:JSON.stringify({id:'p',action,expectedVersion:3})}),f.env);
 assert.equal((await action('archive')).status,200);
 assert.equal((await u.visit('p')).status,404);
 assert.equal(f.db.prepare('SELECT COUNT(*) n FROM page_slug_redirects WHERE from_slug=?').get('p').n,1);
 assert.equal((await action('restore')).status,200);
 assert.equal((await u.visit('p')).status,404,'restore does not publish');
 assert.equal((await u.publish(3,'republished')).status,200);
 assert.equal((await u.visit('p')).headers.get('Location'),'/p/renamed');
});

test('legacy border and background colors with Inspector overrides survive separate Save and Publish',async t=>{
 const f=await fixture(t),document=f.document('original');
 const page=document.pages.p;page.nodes.root.children=['legacy'];
 page.nodes.legacy={id:'legacy',type:'divider',name:'Legacy',parentId:'root',children:[],props:{},style:{border:'7px solid red',background:'#f00'},responsive:{desktop:{borderStyle:'dashed',borderWidth:'3px',borderColor:'#0000ff',backgroundColor:'#0000ff'}},metadata:{inspectorStyleContract:{version:1,fields:['desktop:backgroundColor','desktop:borderColor','desktop:borderStyle','desktop:borderWidth']}}};
 const saved=await f.edit({pageId:'p',expectedVersion:1,document,publish:false});
 assert.equal(saved.status,200,'the editor accepts the legacy style as a draft');
 let stored=f.db.prepare("SELECT content_json,published_content_json FROM pages WHERE id='p'").get();
 assert.deepEqual(JSON.parse(stored.content_json).pages.p.nodes.legacy.style,{border:'7px solid red',background:'#f00'});
 assert.equal(JSON.parse(stored.published_content_json).pages.p.nodes.legacy,undefined,'Save keeps the previously published snapshot');
 const published=await f.edit({pageId:'p',expectedVersion:2,document,publish:true});
 assert.equal(published.status,200,'the Inspector-tracked overrides pass production publication validation');
 stored=f.db.prepare("SELECT published_content_json FROM pages WHERE id='p'").get();
 const node=JSON.parse(stored.published_content_json).pages.p.nodes.legacy;
 assert.deepEqual(node.style,{border:'7px solid red',background:'#f00'});
 assert.deepEqual(node.responsive.desktop,{borderStyle:'dashed',borderWidth:'3px',borderColor:'#0000ff',backgroundColor:'#0000ff'});
});

test('new authored widgets publish only typed atomic nodes; legacy placeholders and children do not change the live revision',async t=>{
  const f=await fixture(t);
  const {AUTHORED_ONLY_CONTENT_TYPES}=await import('../public/editor-v2/core/authored-content.js');
  const {capabilityFixtureProps}=await import('./browser/helpers/editor-capability-fixture.js');
  f.db.exec("CREATE TABLE media(id TEXT PRIMARY KEY,site_id TEXT NOT NULL,mime_type TEXT NOT NULL,archived_at TEXT,rights_expires_on TEXT NOT NULL DEFAULT '',rights_consent_status TEXT NOT NULL DEFAULT 'unknown')");
  f.db.prepare('INSERT INTO media VALUES(?,?,?,NULL,?,?)').run(capabilityFixtureProps('lottie').assetId,'site-default','application/json','','granted');
  f.db.prepare('INSERT INTO media VALUES(?,?,?,NULL,?,?)').run(capabilityFixtureProps('rive').assetId,'site-default','application/octet-stream','','granted');
  const document=f.document('widgets'),page=document.pages.p;
  for(const type of AUTHORED_ONLY_CONTENT_TYPES){
    page.nodes.root.children.push(type);
    page.nodes[type]={id:type,type,name:type,parentId:'root',children:[],metadata:{contentVersion:1},props:capabilityFixtureProps(type),style:{},responsive:{desktop:{},tablet:{},mobile:{}},states:{},accessibility:{}};
  }
  for(const type of AUTHORED_ONLY_CONTENT_TYPES){
    const legacy=structuredClone(document);
    delete legacy.pages.p.nodes[type].metadata.contentVersion;
    const before=f.state();
    const response=await f.edit({pageId:'p',expectedVersion:1,document:legacy,publish:true});
    assert.equal(response.status,409,type);
    assert.deepEqual(f.state(),before,type);
  }
  const childBearing=structuredClone(document);
  childBearing.pages.p.nodes.pagination.children=['orphaned-by-renderer'];
  childBearing.pages.p.nodes['orphaned-by-renderer']={id:'orphaned-by-renderer',type:'text',name:'text',parentId:'pagination',children:[],props:{text:'Preserve me'},style:{},responsive:{desktop:{},tablet:{},mobile:{}},states:{},accessibility:{},metadata:{}};
  const before=f.state();
  assert.equal((await f.edit({pageId:'p',expectedVersion:1,document:childBearing,publish:true})).status,409);
  assert.deepEqual(f.state(),before);
  // A recoverable malformed draft may be saved without touching public content.
  assert.equal((await f.edit({pageId:'p',expectedVersion:1,document:childBearing,publish:false})).status,200);
  assert.equal((await (await f.read()).json()).data.content.nodes.pagination,undefined);
  assert.equal((await f.edit({pageId:'p',expectedVersion:2,document,publish:true})).status,200);
  const published=(await (await f.read()).json()).data.content;
  for(const type of AUTHORED_ONLY_CONTENT_TYPES)assert.equal(published.nodes[type].metadata.contentVersion,1,type);
});


// A reader's version is part of the same snapshot as its document bytes.
// Force the other writer to finish in the exact gap between the two SELECTs.
test('GET draft revision token and history never advance beyond the returned document snapshot',async t=>{
 const f=await fixture(t);
 f.env.DB.afterFirst=async(sql)=>{
  if(!sql.includes('content_json,published_content_json,published_slug')||!sql.includes('is_published,published_revision_id'))return;
  f.env.DB.afterFirst=null;
  assert.equal((await f.edit({...f.publish('concurrent winner'),publish:false})).status,200);
 };
 const get=()=>adminEditorRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/editor?pageId=p',{headers:{Cookie:'sanci9517_session=editor'}}),f.env);
 const response=await get();assert.equal(response.status,200);const payload=(await response.json()).data;
 assert.equal(payload.page.version,1);assert.equal(payload.page.document.revision,1);
 assert.equal(payload.page.document.pages.p.revision,1);
 assert.equal(payload.page.document.pages.p.nodes.root.props.text,'original');
 assert.deepEqual(payload.revisions.map(r=>r.version),[1]);
 const stale=await f.edit({pageId:'p',expectedVersion:payload.page.version,document:payload.page.document});
 assert.equal(stale.status,409,'old bytes cannot be submitted with the new revision token');
 const newest=(await (await get()).json()).data;
 assert.equal(newest.page.version,2);assert.equal(newest.page.document.pages.p.nodes.root.props.text,'concurrent winner');
 assert.deepEqual(newest.revisions.map(r=>r.version),[2,1]);
});

test('metadata PATCH compares the content and revision read together before applying a write',async t=>{
 const f=await fixture(t);
 f.env.DB.afterFirst=async(sql)=>{
  if(!sql.includes('content_json,published_content_json,parent_page_id')||!sql.includes('FROM pages WHERE id='))return;
  f.env.DB.afterFirst=null;
  assert.equal((await f.edit({...f.publish('winner content'),publish:false})).status,200);
 };
 const result=await adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'PATCH',headers:{Cookie:'sanci9517_session=editor'},body:JSON.stringify({id:'p',title:'Cannot overwrite',expectedVersion:2})}),f.env);
 assert.equal(result.status,409,'an ahead token is not accepted against an earlier content snapshot');
 const row=f.db.prepare("SELECT title,content_json FROM pages WHERE id='p'").get();
 assert.equal(row.title,'Original');assert.match(row.content_json,/winner content/);
 assert.equal(f.db.prepare("SELECT MAX(version) AS version FROM editor_revisions WHERE page_id='p'").get().version,2);
});

test('revision preconditions reject missing, coercible, fractional and stale tokens before every content/publication mutation',async t=>{
 const f=await fixture(t),before=f.state();
 const patch=body=>adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'PATCH',headers:{Cookie:'sanci9517_session=editor'},body:JSON.stringify({id:'p',...body})}),f.env);
 for(const value of [undefined,null,true,false,'1',1.5,-1,Number.MAX_SAFE_INTEGER+1,0]){
  const expectedVersion=value,expectedStatus=value===undefined?428:value===0?409:400;
  for(const [method,body] of [['POST',{pageId:'p',document:f.document('candidate'),expectedVersion}],['POST',{pageId:'p',document:f.document('candidate'),publish:true,expectedVersion}],['PUT',{pageId:'p',version:1,expectedVersion}],['POST',{pageId:'p',action:'unpublish',expectedVersion}]]){
   assert.equal((await f.edit(body,method)).status,expectedStatus,`${method} ${String(value)}`);
  }
  assert.equal((await patch({title:'Original',expectedVersion})).status,expectedStatus,'even no-op metadata writes require current token');
  assert.deepEqual(f.state(),before);
 }
 assert.equal((await f.edit({pageId:'p',version:'1',expectedVersion:1},'PUT')).status,400);
 assert.equal((await f.edit(null)).status,400);
 assert.equal((await adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'POST',headers:{Cookie:'sanci9517_session=editor'},body:'null'}),f.env)).status,400);
 assert.deepEqual(f.state(),before);
});

test('draft Save and Create reject structurally invalid hierarchy and additional page records without mutating state',async t=>{
 const f=await fixture(t),before=f.state();
 const mutations=[
  d=>d.pages[d.activePageId].nodes.root.children.push('missing'),
  d=>{const nodes=d.pages[d.activePageId].nodes;nodes.root.children=['child','child'];nodes.child={id:'child',type:'text',parentId:'root',children:[]}},
  d=>{d.pages[d.activePageId].nodes.child={id:'child',type:'text',parentId:'root',children:[]}},
  d=>{const nodes=d.pages[d.activePageId].nodes;nodes.root.children=['child'];nodes.child={id:'child',type:'text',parentId:'root',children:['root']}},
  d=>{d.pages[d.activePageId].nodes.root.type='text'},
  d=>{d.pages[d.activePageId].nodes.root.children={length:0}},
  d=>{d.pages.foreign={...d.pages[d.activePageId],id:'foreign'}}
 ];
 for(const mutate of mutations){
  const saved=f.document('bad');mutate(saved);
  assert.equal((await f.edit({pageId:'p',document:saved,expectedVersion:1})).status,400);
  assert.equal((await f.edit({pageId:'p',document:saved,expectedVersion:1,publish:true})).status,409);
  const document=f.document('bad','new-page');mutate(document);
  const create=await adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'POST',headers:{Cookie:'sanci9517_session=editor'},body:JSON.stringify({id:'new-page',slug:'new-page',title:'New page',document})}),f.env);
  assert.equal(create.status,400);
  assert.deepEqual(f.state(),before);
 }
 const invalid=f.document('bad');invalid.pages.p.nodes.root.children=['missing'];
 f.db.prepare('INSERT INTO editor_revisions(id,page_id,version,document_json) VALUES(?,?,?,?)').run('bad-revision','p',2,JSON.stringify(invalid));
 const beforeRollback=f.state();assert.equal((await f.edit({pageId:'p',version:2,expectedVersion:2},'PUT')).status,400);
 assert.deepEqual(f.state(),beforeRollback);
});

test('draft Save and Create enforce the Page Model depth boundary without partial writes',async t=>{
 const f=await fixture(t),publicBefore=await (await f.read()).json();
 const makeDepth=document=>{
  const page=document.pages[document.activePageId];let parent=page.nodes[page.rootId];
  for(let depth=1;depth<=128;depth++){
   const id=`depth-${depth}`;parent.children=[id];
   page.nodes[id]={id,type:'section',parentId:parent.id,children:[],props:{}};parent=page.nodes[id];
  }
  return document;
 };
 const atLimit=makeDepth(f.document('maximum supported hierarchy'));
 const accepted=await f.edit({pageId:'p',document:structuredClone(atLimit),expectedVersion:1,publish:false});
 assert.equal(accepted.status,200,'depth 128 is a valid draft');
 const savedState=f.state(),savedPublic=await (await f.read()).json();
 assert.deepEqual(savedPublic,publicBefore,'a depth-boundary draft Save does not alter public content');

 const tooDeep=structuredClone(atLimit); // the 129th nested node is beyond the shared contract.
 const leaf=tooDeep.pages.p.nodes['depth-128'];leaf.children=['depth-129'];
 tooDeep.pages.p.nodes['depth-129']={id:'depth-129',type:'section',parentId:leaf.id,children:[],props:{}};
 const rejectedSave=await f.edit({pageId:'p',document:tooDeep,expectedVersion:2,publish:false});
 assert.equal(rejectedSave.status,400);assert.equal((await rejectedSave.json()).error.code,'INVALID_EDITOR_HIERARCHY');
 const rejectedPublish=await f.edit({pageId:'p',document:tooDeep,expectedVersion:2,publish:true});
 assert.equal(rejectedPublish.status,409);assert.equal((await rejectedPublish.json()).error.code,'INVALID_EDITOR_HIERARCHY');
 const rejectedCreate=await adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'POST',headers:{Cookie:'sanci9517_session=editor'},body:JSON.stringify({id:'too-deep',slug:'too-deep',title:'Too deep',document:{...tooDeep,activePageId:'too-deep',pages:{'too-deep':{...tooDeep.pages.p,id:'too-deep',slug:'too-deep'}}}})}),f.env);
 assert.equal(rejectedCreate.status,400);assert.equal((await rejectedCreate.json()).error.code,'INVALID_EDITOR_HIERARCHY');
 assert.deepEqual(f.state(),savedState,'over-depth Save, Publish and Create write no draft, revision, audit, or publication row');
 assert.deepEqual(await (await f.read()).json(),savedPublic,'failed over-depth requests leave the public rendering unchanged');
});

test('Save, Create and Rollback enforce the actual UTF-8 byte limit while preserving public data',async t=>{
 const f=await fixture(t),before=f.state();
 const large='é'.repeat(91000),document=f.document(large);
 assert.ok(JSON.stringify(document).length<180000);assert.ok(Buffer.byteLength(JSON.stringify(document))>180000);
 assert.equal((await f.edit({pageId:'p',expectedVersion:1,document,publish:false})).status,400);
 const newDoc=f.document(large,'new-page');
 assert.equal((await adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'POST',headers:{Cookie:'sanci9517_session=editor'},body:JSON.stringify({id:'new-page',slug:'new-page',title:'New page',document:newDoc})}),f.env)).status,400);
 assert.deepEqual(f.state(),before);
 f.db.prepare('INSERT INTO editor_revisions(id,page_id,version,document_json) VALUES(?,?,?,?)').run('large-revision','p',2,JSON.stringify(document));
 const beforeRollback=f.state();assert.equal((await f.edit({pageId:'p',version:2,expectedVersion:2},'PUT')).status,400);
 assert.deepEqual(f.state(),beforeRollback);
});

test('initial publication and Editor publication share form binding, site scope, and draft-only semantics',async t=>{
 const f=await fixture(t);f.db.exec('CREATE TABLE forms (id TEXT PRIMARY KEY,site_id TEXT,status TEXT,published_version INTEGER)');
 const formId='33333333-3333-4333-8333-333333333333';
 const doc=(id)=>{const d=f.document('with form',id),nodes=d.pages[id].nodes;nodes.root.children=['form'];nodes.form={id:'form',type:'form',parentId:'root',children:[],metadata:{contentVersion:1},props:{formId,formBindingVersion:1,ariaLabel:'Kapcsolat'}};return d};
 const create=(document,isPublished=true)=>adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'POST',headers:{Cookie:'sanci9517_session=editor'},body:JSON.stringify({id:document.activePageId,title:'New page',slug:document.activePageId,document,isPublished})}),f.env);
 const before=f.state(),forged=doc('new-page');forged.siteId='other-site';
 assert.equal((await create(forged,false)).status,403);assert.deepEqual(f.state(),before);
 for(const [site,status,version] of [['site-default','draft',null],['other-site','published',1],['site-default','archived',1]]){
  f.db.prepare('INSERT OR REPLACE INTO forms VALUES (?,?,?,?)').run(formId,site,status,version);
  for(const response of [await create(doc('new-page')),await f.edit({pageId:'p',expectedVersion:1,document:doc('p'),publish:true})]){
   assert.equal(response.status,409);assert.equal((await response.json()).error.code,'FORM_NOT_PUBLISHED');
  }
  assert.deepEqual(f.state(),before);
 }
 const draft=await create(doc('new-page'),false);assert.equal(draft.status,200);const saved=(await draft.json()).data;assert.equal(saved.content.siteId,'site-default');assert.equal(saved.isPublished,false);
 f.db.prepare('INSERT OR REPLACE INTO forms VALUES (?,?,?,?)').run(formId,'site-default','published',1);
 assert.equal((await create(doc('published-page'))).status,200);
 assert.equal((await f.edit({pageId:'p',expectedVersion:1,document:doc('p'),publish:true})).status,200);
});

test('concurrent form archival at the publication transaction boundary blocks initial and existing page publication', async t=>{
 const f=await fixture(t);f.db.exec('CREATE TABLE forms (id TEXT PRIMARY KEY,site_id TEXT,status TEXT,published_version INTEGER)');
 const id='33333333-3333-4333-8333-333333333333';
 const model=pageId=>{const d=f.document('race fixture',pageId),nodes=d.pages[pageId].nodes;nodes.root.children=['form'];nodes.form={id:'form',type:'form',parentId:'root',children:[],metadata:{contentVersion:1},props:{formId:id,formBindingVersion:1,ariaLabel:'Kapcsolat'}};return d};
 const create=()=>adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'POST',headers:{Cookie:'sanci9517_session=editor'},body:JSON.stringify({id:'new-form-page',title:'New form page',slug:'new-form-page',document:model('new-form-page'),isPublished:true})}),f.env);
 const publish=()=>f.edit({pageId:'p',expectedVersion:1,document:model('p'),publish:true});
 const baseline=f.state();
 for(const request of [create,publish]){
  f.db.prepare('INSERT OR REPLACE INTO forms VALUES (?,?,?,?)').run(id,'site-default','published',1);
  // Archive AFTER route-level preflight, immediately before the D1 write batch.
  f.env.DB.beforeBatch=()=>{f.db.prepare("UPDATE forms SET status='archived' WHERE id=?").run(id);};
  const response=await request(); assert.equal(response.status,409);
  assert.equal((await response.json()).error.code,'FORM_NOT_PUBLISHED');
  assert.deepEqual(f.state(),baseline,'no page, draft revision, public snapshot or audit write survives a failed form guard');
 }
 // A deliberate later request with the associated form published succeeds.
 f.db.prepare("UPDATE forms SET status='published' WHERE id=?").run(id);
 assert.equal((await create()).status,200);
 assert.equal((await publish()).status,200);
});

test('loaded account binding rejects an authenticated account switch without saving, publishing, or creating another account page',async t=>{
 const f=await fixture(t);
 f.db.prepare('INSERT INTO users VALUES (?,?,?,?,1)').run('other-editor','other@example.test','Other editor','editor');
 f.db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(await hashSessionToken('other-editor'),'other-editor','2999-01-01');
 const baseline=f.state(),document=f.document('local owner draft');
 for(const [method,body] of [['POST',{pageId:'p',expectedVersion:1,expectedOwnerUserId:'editor',document,publish:false}],['POST',{pageId:'p',expectedVersion:1,expectedOwnerUserId:'editor',document,publish:true}],['POST',{pageId:'p',expectedVersion:1,expectedOwnerUserId:'editor',action:'unpublish'}],['PUT',{pageId:'p',version:1,expectedVersion:1,expectedOwnerUserId:'editor'}]]){
  const response=await f.edit(body,method,'other-editor');assert.equal(response.status,409);
  assert.equal((await response.json()).error.code,'EDITOR_ACCOUNT_CHANGED');assert.deepEqual(f.state(),baseline);
 }
 const create=await adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'POST',headers:{Cookie:'sanci9517_session=other-editor'},body:JSON.stringify({id:'page-from-previous-account',title:'Previous account template',slug:'previous-account-template',document,expectedOwnerUserId:'editor',isPublished:false})}),f.env);
 assert.equal(create.status,409);assert.equal((await create.json()).error.code,'EDITOR_ACCOUNT_CHANGED');assert.deepEqual(f.state(),baseline,'a stale template-start request cannot create a page after the account changes');
 const save=await f.edit({pageId:'p',expectedVersion:1,expectedOwnerUserId:'editor',document,publish:false});
 assert.equal(save.status,200);assert.equal((await save.json()).data.ownerUserId,'editor');
});


test('all current creator templates and styled, responsive, visible, rich-text fields survive a DB-backed create/save/reload/rollback round-trip', async t => {
 const f=await fixture(t);
 const create=(document,title,slug)=>adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'POST',headers:{Cookie:'sanci9517_session=editor'},body:JSON.stringify({id:document.activePageId,title,slug,document})}),f.env);
 const get=async id=>{const response=await adminEditorRoute(observedLifecycleRequest(f.db,`https://example.test/api/admin/editor?pageId=${encodeURIComponent(id)}`,{headers:{Cookie:'sanci9517_session=editor'}}),f.env);assert.equal(response.status,200);return (await response.json()).data;};
 const persisted=(document,version)=>{const copy=structuredClone(document);copy.siteId='site-default';copy.revision=version;copy.pages[copy.activePageId].revision=version;return copy};
 const templates=listEditorTemplates();assert.ok(templates.length>=9);
 for(const template of templates){
  const slug='db-round-trip-'+template.id,title='Teszt '+template.label,id=slug;
  const document=instantiateEditorTemplate(template.id,{id,title,slug,siteId:'site-default'});
  const initial=await create(document,title,slug);assert.equal(initial.status,200);
  const expected=persisted(document,1),loaded=await get(id);assert.equal(loaded.page.version,1);assert.deepEqual(loaded.page.document,expected);
  assert.deepEqual(JSON.parse(f.db.prepare('SELECT document_json FROM editor_revisions WHERE page_id=? AND version=1').get(id).document_json),expected);
  assert.equal(loaded.page.isPublished,false);
  const state=createEditorState(loaded.page.document);
  const rootId=activePage(state).rootId;
  execute(state,{type:'element.add',payload:{type:'richtext',parentId:rootId,authored:true}});const nodeId=state.selection.primaryId;
  execute(state,{type:'richtext.content.set',payload:{nodeId,document:{schemaVersion:1,type:'richtext-document',blocks:[{type:'paragraph',children:[{type:'text',text:'Árvíztűrő tükörfúrógép',marks:['bold']}]}]}}});
  execute(state,{type:'style.set',payload:{nodeId,patch:{padding:'12px',color:'#abcdef'}}});
  execute(state,{type:'responsive.set',payload:{nodeId,device:'mobile',patch:{fontSize:'18px',width:'100%'}}});
  execute(state,{type:'element.visibility.set',payload:{nodeId,device:'tablet',visible:false}});
  execute(state,{type:'element.lock.set',payload:{nodeId,locked:true}});
  const savedDocument=persisted(state.document,2);
  const saved=await f.edit({pageId:id,expectedVersion:1,document:state.document,publish:false});assert.equal(saved.status,200);
  assert.deepEqual((await get(id)).page.document,savedDocument);
  const rollback=await f.edit({pageId:id,version:1,expectedVersion:2},'PUT');assert.equal(rollback.status,200);
  assert.deepEqual((await get(id)).page.document,persisted(expected,3));
  const row=f.db.prepare('SELECT is_published,published_content_json FROM pages WHERE id=?').get(id);assert.equal(row.is_published,0);assert.equal(row.published_content_json,null);
 }
});

test('page duplication remaps internal page-action targets and permits repairable draft content without publishing', async t => {
 const f=await fixture(t),candidate=f.document('source'),nodes=candidate.pages.p.nodes;
 nodes.root.children=['source','target','incomplete'];
 nodes.source={id:'source',type:'button',parentId:'root',children:[],metadata:{contentVersion:1},props:{text:'Ugrás',href:''},interactions:[{schemaVersion:1,event:'click',action:'scroll-to',targetId:'target'}]};
 nodes.target={id:'target',type:'section',parentId:'root',children:[]};
 nodes.incomplete={id:'incomplete',type:'heading',parentId:'root',children:[],metadata:{contentVersion:1},props:{text:''}};
 const save=await f.edit({pageId:'p',expectedVersion:1,document:candidate,publish:false});assert.equal(save.status,200);
 const before=f.db.prepare("SELECT content_json,published_content_json FROM pages WHERE id='p'").get();
 const duplicate=await adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'POST',headers:{Cookie:'sanci9517_session=editor'},body:JSON.stringify({sourcePageId:'p',title:'Copy',slug:'copy'})}),f.env);
 assert.equal(duplicate.status,200);const payload=(await duplicate.json()).data;
 const page=payload.content.pages[payload.id],copied=Object.values(page.nodes),button=copied.find(n=>n.type==='button'),section=copied.find(n=>n.type==='section');
 assert.notEqual(button.id,'source');assert.notEqual(section.id,'target');assert.equal(button.interactions[0].targetId,section.id);assert.equal(copied.find(n=>n.type==='heading').props.text,'');
 assert.equal(payload.isPublished,false);assert.equal(payload.content.siteId,'site-default');
 const rejected=await f.edit({pageId:payload.id,expectedVersion:1,document:payload.content,publish:true});assert.equal(rejected.status,409,'incomplete duplicate still needs explicit repairs before publication');
 assert.deepEqual(f.db.prepare("SELECT content_json,published_content_json FROM pages WHERE id='p'").get(),before);
});

test('archive cannot clear a page when a concurrent draft save wins the observed revision race', async t => {
 const f=await fixture(t);
 const q=JSON.stringify(f.document('second','q'));f.db.prepare('INSERT INTO pages(id,site_id,slug,title,description,content_json,is_published,sort_order) VALUES(?,?,?,?,?,?,0,1)').run('q','site-default','q','Second','',q);
 f.env.DB.beforeBatch=async()=>assert.equal((await f.edit({...f.publish('concurrent draft'),publish:false})).status,200);
 const archive=await adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'PATCH',headers:{Cookie:'sanci9517_session=editor'},body:JSON.stringify({id:'p',action:'archive',expectedVersion:1})}),f.env);
 assert.equal(archive.status,409);
 const row=f.db.prepare("SELECT archived_at,is_published,content_json FROM pages WHERE id='p'").get();
 assert.equal(row.archived_at,null);assert.equal(row.is_published,1);assert.match(row.content_json,/concurrent draft/);
 assert.deepEqual(f.state().audit,[]);
});

test('concurrent permanent deletes cannot remove the last active page or create false audit and sort changes', async t => {
 const f=await fixture(t);
 const q=JSON.stringify(f.document('second','q'));f.db.prepare('INSERT INTO pages(id,site_id,slug,title,description,content_json,is_published,sort_order) VALUES(?,?,?,?,?,?,0,1)').run('q','site-default','q','Second','',q);
 const del=(id)=>adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'DELETE',headers:{Cookie:'sanci9517_session=editor'},body:JSON.stringify({id,expectedVersion:id==='p'?1:0})}),f.env);
 f.env.DB.beforeBatch=async()=>assert.equal((await del('q')).status,200);
 const stale=await del('p');assert.equal(stale.status,409);assert.equal((await stale.json()).error.code,'LAST_PAGE');
 const active=f.db.prepare("SELECT id,sort_order FROM pages WHERE site_id='site-default' AND archived_at IS NULL").all();assert.deepEqual(active.map(row=>({...row})),[{id:'p',sort_order:0}]);
 assert.deepEqual(f.state().audit.map(a=>[a.action,a.entity_id]),[['page.delete','q']]);
});

test('bound SANCI pages and shared shell round-trip through real draft and publication APIs',async t=>{
 const f=await fixture(t);
 const headers={Cookie:'sanci9517_session=editor','Content-Type':'application/json'};
 const realShell=readFileSync(new URL('../public/visual-page.html',import.meta.url),'utf8');
 f.env.ASSETS={fetch:async req=>new Response(new URL(req.url).pathname==='/visual-page.html'?realShell:'STATIC ORIGINAL',{headers:{'Content-Type':'text/html'}})};
 const visit=path=>worker.fetch(observedLifecycleRequest(f.db,'https://example.test'+path),f.env,{});
 const list=async(meta=false)=>{const r=await adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages'+(meta?'?meta=1':''),{headers}),f.env);assert.equal(r.status,200);return (await r.json()).data;};
 const create=async(templateId,slug,id)=>{const document=instantiateEditorTemplate(templateId,{id,title:'Public test',slug,siteId:'site-default',bindPublicRoute:true});const r=await adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'POST',headers,body:JSON.stringify({id,title:'Public test',slug,document})}),f.env);assert.equal(r.status,200,await r.clone().text());return (await r.json()).data;};
 const route=await create('sanci-native-about','sanci-route-about','bound-about');
 const shell=await create('sanci-native-site-shell','sanci-site-shell','bound-shell');
 assert.equal(route.isPublished,false);assert.equal(shell.isPublished,false);
 assert.equal((await visit('/rolam/')).headers.get('X-SANCI-Edition'),'dark-depth-v3');
 const drafts=await list();assert.equal(drafts.find(p=>p.id===route.id).draftPublicRoute,'/rolam/');assert.equal(drafts.find(p=>p.id===shell.id).draftSiteShell,true);
 const wrong=structuredClone(route.content);wrong.pages[route.id].metadata.sanciPublicRoute='/shop/';
 const rejected=await f.edit({pageId:route.id,document:wrong,expectedVersion:1,publish:true});assert.equal(rejected.status,409);
 const saved=await f.edit({pageId:route.id,document:route.content,expectedVersion:1,publish:false});assert.equal(saved.status,200);
 assert.equal((await visit('/rolam/')).headers.get('X-SANCI-Edition'),'dark-depth-v3');
 const published=await f.edit({pageId:route.id,document:route.content,expectedVersion:2,publish:true});assert.equal(published.status,200,await published.clone().text());
 assert.equal((await visit('/rolam/')).headers.get('X-SANCI-Edition'),'visual-editor-v2');
 assert.equal((await list(true)).find(p=>p.id===route.id).publishedPublicRoute,'/rolam/');
 const readPage=async()=>{const r=await f.read('?slug=sanci-route-about&siteShell=1');assert.equal(r.status,200);return (await r.json()).data;};
 assert.equal((await readPage()).siteShell,undefined);
 const shellPublished=await f.edit({pageId:shell.id,document:shell.content,expectedVersion:1,publish:true});assert.equal(shellPublished.status,200,await shellPublished.clone().text());
 assert.equal((await readPage()).siteShell.slug,'sanci-site-shell');
 assert.equal((await list(true)).find(p=>p.id===shell.id).publishedSiteShell,true);
 assert.equal((await f.edit({pageId:shell.id,action:'unpublish',expectedVersion:2})).status,200);
 assert.equal((await readPage()).siteShell,undefined);
 assert.equal((await f.edit({pageId:route.id,action:'unpublish',expectedVersion:3})).status,200);
 assert.equal((await visit('/rolam/')).headers.get('X-SANCI-Edition'),'dark-depth-v3');
});


test('MED-10 blocks expired or revoked media only at initial and existing page publication',async t=>{
 const f=await fixture(t);
 f.db.exec("CREATE TABLE media(id TEXT PRIMARY KEY,site_id TEXT NOT NULL,mime_type TEXT NOT NULL,archived_at TEXT,rights_expires_on TEXT NOT NULL DEFAULT '',rights_consent_status TEXT NOT NULL DEFAULT 'unknown')");
 const asset='11111111-1111-4111-8111-111111111111';
 const model=pageId=>{const d=f.document('rights fixture',pageId),nodes=d.pages[pageId].nodes;nodes.root.children=['image'];nodes.image={id:'image',type:'image',parentId:'root',children:[],props:{assetId:asset,alt:'Saját kép'}};return d};
 const create=(pageId,isPublished)=>adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'POST',headers:{Cookie:'sanci9517_session=editor'},body:JSON.stringify({id:pageId,title:'New rights page',slug:pageId,document:model(pageId),isPublished})}),f.env);
 const publish=(expectedVersion)=>f.edit({pageId:'p',expectedVersion,document:model('p'),publish:true});
 const baseline=f.state();
 const rights=(site,expiry,consent)=>f.db.prepare('INSERT OR REPLACE INTO media VALUES (?,?,?,NULL,?,?)').run(asset,site,'image/png',expiry,consent);
 for(const [expiry,consent] of [['2000-01-01','granted'],['','revoked'],['2999-01-01','revoked']]){
  rights('site-default',expiry,consent);
  for(const response of [await create('new-rights-page',true),await publish(1)]){
   assert.equal(response.status,409);assert.equal((await response.json()).error.code,'MEDIA_RIGHTS_RESTRICTED');
  }
  assert.deepEqual(f.state(),baseline,'failed initial/republish does not write pages, revisions or audit');
 }
 rights('other-site','','revoked');
 const foreign=await publish(1);assert.equal(foreign.status,409);assert.equal((await foreign.json()).error.code,'MEDIA_NOT_FOUND');
 assert.deepEqual(f.state(),baseline);
 rights('site-default','','revoked');
 assert.equal((await create('new-rights-draft',false)).status,200,'draft creation remains possible');
 assert.equal((await f.edit({pageId:'p',expectedVersion:1,document:model('p'),publish:false})).status,200,'Save remains possible');
 assert.equal(f.db.prepare("SELECT published_content_json FROM pages WHERE id='p'").get().published_content_json,baseline.pages.find(p=>p.id==='p').published_content_json);
 const today=f.db.prepare("SELECT date('now') AS day").get().day;
 rights('site-default',today,'granted');assert.equal((await publish(2)).status,200,'expiry day is valid through UTC day end');
 rights('site-default','','unknown');assert.equal((await create('unknown-rights-page',true)).status,200,'unknown without expiry is not a veto');
 rights('site-default','2999-01-01','pending');assert.equal((await create('pending-rights-page',true)).status,200,'pending without expiry is not a veto');
 const published=f.state();rights('site-default','','revoked');assert.deepEqual(f.state(),published,'rights update does not retract existing published snapshots');
 const blocked=await publish(3);assert.equal(blocked.status,409);assert.equal((await blocked.json()).error.code,'MEDIA_RIGHTS_RESTRICTED');assert.deepEqual(f.state(),published);
});

test('MED-10 rights revocation at the atomic publication boundary is rejected without writes',async t=>{
 const f=await fixture(t);
 f.db.exec("CREATE TABLE media(id TEXT PRIMARY KEY,site_id TEXT NOT NULL,mime_type TEXT NOT NULL,archived_at TEXT,rights_expires_on TEXT NOT NULL DEFAULT '',rights_consent_status TEXT NOT NULL DEFAULT 'unknown')");
 const asset='11111111-1111-4111-8111-111111111111';
 f.db.prepare('INSERT INTO media VALUES(?,?,?,NULL,?,?)').run(asset,'site-default','image/png','','granted');
 const model=pageId=>{const d=f.document('rights race fixture',pageId),nodes=d.pages[pageId].nodes;nodes.root.children=['image'];nodes.image={id:'image',type:'image',parentId:'root',children:[],props:{assetId:asset,alt:'Saját kép'}};return d};
 const create=()=>adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method:'POST',headers:{Cookie:'sanci9517_session=editor'},body:JSON.stringify({id:'new-race-page',title:'New page',slug:'new-race-page',document:model('new-race-page'),isPublished:true})}),f.env);
 const publish=()=>f.edit({pageId:'p',expectedVersion:1,document:model('p'),publish:true});
 const baseline=f.state();
 for(const request of [create,publish]){
  f.db.prepare("UPDATE media SET rights_consent_status='granted' WHERE id=?").run(asset);
  f.env.DB.beforeBatch=()=>{f.db.prepare("UPDATE media SET rights_consent_status='revoked' WHERE id=?").run(asset);};
  const response=await request();assert.equal(response.status,409);assert.equal((await response.json()).error.code,'MEDIA_RIGHTS_RESTRICTED');assert.deepEqual(f.state(),baseline);
 }
 f.db.prepare("UPDATE media SET rights_consent_status='granted' WHERE id=?").run(asset);
 assert.equal((await create()).status,200);assert.equal((await publish()).status,200);
});


test('MED-10 recognizes the tenant’s copied public Creator-media URL without treating arbitrary external URLs as its own rights metadata',async t=>{
 const f=await fixture(t);f.db.exec("CREATE TABLE media(id TEXT PRIMARY KEY,site_id TEXT NOT NULL,mime_type TEXT NOT NULL,archived_at TEXT,rights_expires_on TEXT NOT NULL DEFAULT '',rights_consent_status TEXT NOT NULL DEFAULT 'unknown')");
 const asset='11111111-1111-4111-8111-111111111111';
 f.db.prepare('INSERT INTO media VALUES(?,?,?,NULL,?,?)').run(asset,'site-default','image/png','','revoked');
 const model=src=>{const d=f.document('rights copied URL'),nodes=d.pages.p.nodes;nodes.root.children=['image'];nodes.image={id:'image',type:'image',parentId:'root',children:[],props:{src,alt:'Saját kép'}};return d};
 const publish=src=>f.edit({pageId:'p',expectedVersion:1,document:model(src),publish:true});
 const baseline=f.state(),path='/creator/tenant/published-media/'+asset;
 for(const src of [path,'https://example.test'+path,'https://creator.example.test'+path]){
  const result=await publish(src);assert.equal(result.status,409);assert.equal((await result.json()).error.code,'MEDIA_RIGHTS_RESTRICTED');assert.deepEqual(f.state(),baseline);
 }
 assert.equal((await publish('https://foreign.example.test'+path)).status,200,'unrelated host does not become this tenant’s declared grant');
});

test('local explicitly enabled authored scope frozen new authored creation and lifecycle writes are denied without changing immutable pages',async t=>{
 if(process.env.YOUFREELY_LOCAL_AUTHORED_FIXTURE!=='freeze')return t.skip('isolated freeze only');
 const {AUTHORED_BREAKPOINTS_READY,AUTHORED_BREAKPOINTS_READ_READY}=await import('../src/core/authored-breakpoint-security.ts');assert.equal(AUTHORED_BREAKPOINTS_READY,false);assert.equal(AUTHORED_BREAKPOINTS_READ_READY,true);
 const {createPage,createDocument,createNode}=await import('../public/editor-v2/core/schema.js'),{authoredBreakpointId,DEFAULT_AUTHORED_BREAKPOINTS}=await import('../public/editor-v2/core/authored-breakpoint-registry.js'),f=await fixture(t),custom=authoredBreakpointId('81000000-0000-4000-8000-000000000001');
 const page=createPage({id:'p',name:'Frozen',slug:'p'});page.revision=2;page.settings.authoredBreakpoints={version:1,scopes:[...DEFAULT_AUTHORED_BREAKPOINTS.scopes.map(item=>({...item})),{id:custom,label:'Small',maxWidth:480}]};const heading=createNode('heading',{id:'head-one',parentId:page.rootId,props:{text:'Frozen',level:2},responsive:{desktop:{},tablet:{},mobile:{},[custom]:{fontSize:'14px'}}});page.nodes[heading.id]=heading;page.nodes[page.rootId].children=[heading.id];const document=createDocument(page);document.siteId='site-default';document.revision=2;const raw=JSON.stringify(document);f.db.prepare('INSERT INTO editor_revisions(id,page_id,version,document_json) VALUES(?,?,2,?)').run('r2','p',raw);f.db.prepare('UPDATE pages SET content_json=?,published_content_json=?,published_revision_id=?,title=?,published_title=? WHERE id=?').run(raw,raw,'r2','Frozen','Frozen','p');
 const before=f.state(),request=(body,method='POST')=>adminPagesRoute(observedLifecycleRequest(f.db,'https://example.test/api/admin/pages',{method,headers:{Cookie:'sanci9517_session=editor'},body:JSON.stringify(body)}),f.env);
 for(const body of [{id:'p',title:'New heading',expectedVersion:2},{id:'p',action:'archive',expectedVersion:2},{id:'p',action:'setParent',parentPageId:null,expectedParentPageId:null}]){const r=await request(body,'PATCH');assert.equal(r.status,409,JSON.stringify(await r.clone().json()));assert.equal((await r.json()).error.code,'AUTHORED_BREAKPOINTS_FROZEN');}
 const deleted=await request({id:'p',expectedVersion:2},'DELETE');assert.equal(deleted.status,409);assert.equal((await deleted.json()).error.code,'AUTHORED_BREAKPOINTS_FROZEN');
 const clone=structuredClone(document);clone.activePageId='new-authored';clone.pages={'new-authored':{...clone.pages.p,id:'new-authored',slug:'new-authored',name:'New authored'}};const create=await request({id:'new-authored',slug:'new-authored',title:'New authored',document:clone,isPublished:false});assert.equal(create.status,400,JSON.stringify(await create.clone().json()));assert.equal((await create.json()).error.code,'AUTHORED_BREAKPOINTS_UNAVAILABLE');
 assert.deepEqual(f.state(),before);assert.equal((await f.read()).status,200);
});
