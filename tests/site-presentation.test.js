import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {hashSessionToken} from '../src/core/auth/session.ts';
import {adminPresentationRoute} from '../src/routes/admin/presentation.ts';
import {publicPresentationRoute} from '../src/routes/public/presentation.ts';
import {scopedSettingsUpsert} from '../src/core/site-scoped-settings.ts';
import {defaultTokens} from '../public/editor-v2/core/design-tokens.js';

async function fixture(t,{scoped=true,memberships=true}={}){
  const db=new DatabaseSync(':memory:');let beforeRun=null,afterAll=null;t.after(()=>db.close());
  db.exec(`CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT);CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);CREATE TABLE sessions(token_hash TEXT,user_id TEXT,expires_at TEXT);CREATE TABLE site_memberships(site_id TEXT,user_id TEXT,role TEXT,status TEXT,PRIMARY KEY(site_id,user_id));CREATE TABLE site_settings(key TEXT PRIMARY KEY,value_json TEXT,updated_at TEXT);CREATE TABLE site_scoped_settings(site_id TEXT,key TEXT CHECK(key='site'),value_json TEXT CHECK(json_valid(value_json)),updated_at TEXT,PRIMARY KEY(site_id,key));CREATE TABLE audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);INSERT INTO sites VALUES('site-default','active'),('other','active');INSERT INTO users VALUES('admin','admin@test','Admin','admin',1),('other-admin','other@test','Other','admin',1),('editor','editor@test','Editor','editor',1),('viewer','viewer@test','Viewer','viewer',1);INSERT INTO site_memberships VALUES('site-default','admin','admin','active'),('other','other-admin','admin','active'),('site-default','editor','editor','active'),('site-default','viewer','viewer','active');INSERT INTO site_settings VALUES('site','{"siteName":"Untouched"}','2026-10-18');`);
  for(const id of ['admin','other-admin','editor','viewer'])db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await hashSessionToken(id),id,'2999-01-01T00:00:00Z');
  const env={...(scoped?{SITE_SCOPED_SETTINGS_ENABLED:'enabled'}:{}),...(memberships?{SITE_MEMBERSHIP_ENFORCEMENT:'enabled'}:{}),DB:{prepare(sql){const statement=db.prepare(sql);let args=[];return {bind(...values){args=values;return this},async first(){return statement.get(...args)||null},async all(){const result={results:statement.all(...args)};if(afterAll){const hook=afterAll;afterAll=null;hook(sql,args);}return result},run(){if(beforeRun){const hook=beforeRun;beforeRun=null;hook(sql,args)}return {meta:{changes:Number(statement.run(...args).changes)}}}}},async batch(statements){db.exec('BEGIN');try{const result=statements.map(statement=>statement.run());db.exec('COMMIT');return result}catch(error){db.exec('ROLLBACK');throw error}}}};
  const request=(path,method='GET',body,user='admin')=>new Request('https://creator.test'+path,{method,headers:{...(user?{Cookie:'sanci9517_session='+user}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const admin=(body,user='admin',site='site-default')=>adminPresentationRoute(request('/api/admin/presentation',body?'PUT':'GET',body,user),env,site);
  const live=(preview=false,user='',site='site-default')=>publicPresentationRoute(request('/api/public/presentation'+(preview?'?preview=1':''),'GET',undefined,user),env,site);
  return {db,env,admin,live,setBeforeRun(hook){beforeRun=hook;},setAfterAll(hook){afterAll=hook;}};
}

test('Brand Kit draft, published snapshot and restoration remain separate and revision guarded',async t=>{
  const {admin,live,db}=await fixture(t);const tokens=defaultTokens();tokens.colors.primary='#aabbcc';
  assert.equal((await (await live()).json()).data.tokens.colors.primary,'#7047eb');
  let result=await admin({expectedRevision:0,tokens,publish:false});assert.equal(result.status,200);assert.equal((await result.json()).data.revision,1);
  assert.equal((await (await live()).json()).data.tokens.colors.primary,'#7047eb');
  assert.equal((await (await live(true,'editor')).json()).data.tokens.colors.primary,'#aabbcc');
  result=await admin({expectedRevision:1,tokens,publish:true});assert.equal(result.status,200);assert.equal((await result.json()).data.published.status,'published');
  assert.equal((await (await live()).json()).data.tokens.colors.primary,'#aabbcc');
  const newer=structuredClone(tokens);newer.colors.primary='#123456';await admin({expectedRevision:2,tokens:newer});
  assert.equal((await admin({expectedRevision:2,tokens})).status,409);
  result=await admin({expectedRevision:3,restoreRevision:1});const restored=(await result.json()).data;assert.equal(restored.draft.tokens.colors.primary,'#aabbcc');assert.equal(restored.published.revision,2);
  assert.equal((await admin({expectedRevision:4,restoreRevision:1,publish:true})).status,400);
  assert.equal(db.prepare('SELECT value_json FROM site_settings WHERE key=\'site\'').get().value_json,'{"siteName":"Untouched"}');
});

test('Brand Kit access uses the existing roles and verified site context, with no cross-site draft leak',async t=>{
  const {admin,live}=await fixture(t);const tokens=defaultTokens();
  for(const user of ['', 'viewer','editor'])assert.equal((await admin({expectedRevision:0,tokens},user)).status,user?403:401);
  assert.equal((await live(true)).status,401);assert.equal((await live(true,'viewer')).status,403);
  assert.equal((await admin(undefined,'admin','other')).status,403);
  assert.equal((await admin({expectedRevision:0,tokens,siteId:'other'})).status,400);
  const other=defaultTokens();other.colors.primary='#cc0000';await admin({expectedRevision:0,tokens:other,publish:true},'other-admin','other');
  assert.equal((await (await live(false,'','other')).json()).data.tokens.colors.primary,'#cc0000');
  assert.equal((await (await live()).json()).data.tokens.colors.primary,'#7047eb');
  assert.equal((await live(true,'editor','other')).status,403);
});

test('the first-write race commits one version and one audit, while unsafe token values never persist',async t=>{
  const {admin,db}=await fixture(t),tokens=defaultTokens();
  const responses=await Promise.all([admin({expectedRevision:0,tokens}),admin({expectedRevision:0,tokens})]);assert.deepEqual(responses.map(response=>response.status).sort(),[200,409]);
  assert.equal(db.prepare('SELECT count(*) AS count FROM audit_log').get().count,1);
  const invalid=defaultTokens();invalid.colors.primary='url(javascript:alert(1))';assert.equal((await admin({expectedRevision:1,tokens:invalid})).status,400);
  invalid.colors.primary='var(--creator-colors-text)';assert.equal((await admin({expectedRevision:1,tokens:invalid})).status,400,'token references cannot form cycles');
  assert.equal((await admin({tokens})).status,428);
  assert.equal((await (await admin()).json()).data.revision,1);
});

test('Brand Kit save and audit require the active admin grant at the write boundary',async t=>{
  const {db,admin,setBeforeRun}=await fixture(t),tokens=defaultTokens();
  const before=db.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id='site-default' AND key='site'").get();
  setBeforeRun(()=>db.prepare("UPDATE site_memberships SET role='editor' WHERE site_id='site-default' AND user_id='admin'").run());
  const response=await admin({expectedRevision:0,tokens,publish:true});
  assert.equal(response.status,403);
  assert.deepEqual(db.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id='site-default' AND key='site'").get(),before);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM audit_log").get().n,0);
});

test('legacy default-site storage works without a migration and never falls back for another site',async t=>{
  const {admin,live,db}=await fixture(t,{scoped:false,memberships:false}),tokens=defaultTokens();
  const result=await admin({expectedRevision:0,tokens,publish:true});assert.equal(result.status,200);
  assert.equal(db.prepare('SELECT count(*) AS count FROM site_settings').get().count,2);
  assert.equal(db.prepare('SELECT count(*) AS count FROM site_scoped_settings').get().count,0);
  assert.equal((await live(false,'','other')).status,503);
  assert.equal((await admin(undefined,'admin','other')).status,403);
});

test('corrupt or mismatched stored presentation fails closed and history stays bounded',async t=>{
  const {admin,live,db}=await fixture(t),tokens=defaultTokens();
  for(let revision=0;revision<23;revision++)assert.equal((await admin({expectedRevision:revision,tokens})).status,200);
  const document=(await (await admin()).json()).data;assert.equal(document.history.length,20);
  db.prepare("UPDATE site_scoped_settings SET value_json=json_set(value_json,'$.presentation',json(?)) WHERE site_id=? AND key=?").run(JSON.stringify({...document,draft:{...document.draft,siteId:'other'}}),'site-default','site');
  assert.equal((await live()).status,503);assert.equal((await admin()).status,503);
});

test('Editor draft token projection remains slug-free and every preview result is private and noindex',async t=>{
 const {admin,live}=await fixture(t),tokens=defaultTokens();tokens.colors.primary='#aabbcc';
 assert.equal((await admin({expectedRevision:0,tokens})).status,200);
 for(const [user,status] of [['editor',200],['viewer',403],['',401]]){
  const response=await live(true,user);assert.equal(response.status,status);
  assert.match(response.headers.get('Cache-Control'),/private.*no-store/);assert.match(response.headers.get('Vary'),/Cookie/);assert.equal(response.headers.get('X-Robots-Tag'),'noindex, nofollow');assert.equal(response.headers.get('Referrer-Policy'),'no-referrer');
  const payload=await response.json();if(status===200)assert.equal(payload.data.tokens.colors.primary,'#aabbcc');else assert.doesNotMatch(JSON.stringify(payload),/#aabbcc/);
 }
 const publicResponse=await live();assert.equal(publicResponse.headers.get('X-Robots-Tag'),null);assert.equal((await publicResponse.json()).data.tokens.colors.primary,'#7047eb');
});

test('site motion policy follows the existing Brand Kit draft, publish and tenant CAS boundary',async t=>{
 const {admin,live}=await fixture(t);const tokens=defaultTokens();tokens.motion.policy='static';
 assert.equal((await admin({expectedRevision:0,tokens,publish:false})).status,200);
 assert.equal((await (await live()).json()).data.tokens.motion.policy,'system');
 assert.equal((await (await live(true,'editor')).json()).data.tokens.motion.policy,'static');
 assert.equal((await admin({expectedRevision:1,tokens,publish:true})).status,200);
 assert.equal((await (await live()).json()).data.tokens.motion.policy,'static');
 assert.equal((await (await live(false,'','other')).json()).data.tokens.motion.policy,'system');
 const forged=structuredClone(tokens);forged.motion.policy='url(javascript:alert(1))';
 assert.equal((await admin({expectedRevision:2,tokens:forged,publish:true})).status,400);
 assert.equal((await admin({expectedRevision:1,tokens,publish:true})).status,409);
});

test('actual scoped one-key storage preserves unrelated site settings, Brand Kit history and cross-site preferences',async t=>{
 const {db,env,admin,live}=await fixture(t);
 const familyManifest={version:1,revision:2,families:[]};
 db.prepare("INSERT INTO site_scoped_settings VALUES('site-default','site',?,CURRENT_TIMESTAMP)").run(JSON.stringify({siteName:'Original',tagline:'Old',adminName:'Independent admin name',other:{kept:true},editorComponentFamilies:familyManifest}));
 const tokens=defaultTokens();tokens.motion.policy='subtle';tokens.colors.primary='#112233';
 assert.equal((await admin({expectedRevision:0,tokens,publish:false})).status,200);
 assert.equal((await(await live()).json()).data.tokens.motion.policy,'system');
 assert.equal((await admin({expectedRevision:1,tokens,publish:true})).status,200);
 assert.equal((await(await live()).json()).data.tokens.motion.policy,'subtle');
 const before=JSON.parse(db.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id='site-default' AND key='site'").get().value_json);
 assert.equal(before.siteName,'Original');assert.deepEqual(before.other,{kept:true});assert.deepEqual(before.editorComponentFamilies,familyManifest);assert.equal(before.adminName,'Independent admin name');
 await scopedSettingsUpsert(env,'site-default',{siteName:'Renamed',tagline:'New'}).run();
 const after=JSON.parse(db.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id='site-default' AND key='site'").get().value_json);
 assert.equal(after.siteName,'Renamed');assert.equal(after.tagline,'New');assert.equal(after.adminName,before.adminName);assert.deepEqual(after.other,before.other);assert.deepEqual(after.presentation,before.presentation);assert.deepEqual(after.editorComponentFamilies,familyManifest);
 assert.equal((await(await live()).json()).data.tokens.colors.primary,'#112233');assert.equal((await(await live(false,'','other')).json()).data.tokens.motion.policy,'system');
 assert.equal(db.prepare("SELECT count(*) n FROM site_scoped_settings WHERE site_id='site-default'").get().n,1);
});

test('adaptive motion stays a bounded stored author preference, never a visitor device report',async t=>{
 const {visitorMotionPolicy,visitorMotionTokens}=await import('../public/editor-v2/core/site-motion-policy.js');
 const {admin,live}=await fixture(t);const tokens=defaultTokens();tokens.motion.policy='adaptive';
 const low={navigator:{hardwareConcurrency:2},matchMedia:()=>({matches:false})};
 const high={navigator:{hardwareConcurrency:8},matchMedia:()=>({matches:false})};
 assert.equal(visitorMotionPolicy(tokens,low),'static');assert.equal(visitorMotionPolicy(tokens,high),'system');
 assert.equal(visitorMotionPolicy(tokens,{navigator:{hardwareConcurrency:1.5}}),'system');
 assert.equal(visitorMotionPolicy(tokens,{navigator:{hardwareConcurrency:8},matchMedia:()=>({matches:true})}),'static');
 assert.equal(visitorMotionPolicy(tokens,undefined),'system');assert.equal(visitorMotionPolicy(tokens,{get navigator(){throw Error('unavailable')}}),'system');
 assert.equal(visitorMotionTokens(tokens,low).motion.policy,'static');assert.equal(tokens.motion.policy,'adaptive');
 assert.equal(visitorMotionPolicy({motion:{policy:'subtle'}},{get navigator(){throw Error('must not inspect')}}),'subtle');
 assert.equal((await admin({expectedRevision:0,tokens,publish:false})).status,200);
 assert.equal((await(await live()).json()).data.tokens.motion.policy,'system');
 assert.equal((await admin({expectedRevision:1,tokens,publish:true})).status,200);
 assert.equal((await(await live()).json()).data.tokens.motion.policy,'adaptive');
 assert.equal((await(await live(false,'','other')).json()).data.tokens.motion.policy,'system');
});

test('design-token current saved dependency report isolates exact page/draft, published, retained, component and visible template sources',async t=>{
 const {db,env,setAfterAll}=await fixture(t);const {readFileSync}=await import('node:fs');const {createDocument,createPage,createNode}=await import('../public/editor-v2/core/schema.js');const {tokenReference}=await import('../public/editor-v2/core/design-tokens.js');const token=tokenReference('colors.primary');
 db.exec(`CREATE TABLE pages(id TEXT PRIMARY KEY,site_id TEXT,title TEXT,archived_at TEXT,is_published INTEGER,published_revision_id TEXT,content_json TEXT,published_content_json TEXT,published_title TEXT);CREATE TABLE editor_revisions(id TEXT PRIMARY KEY,page_id TEXT,version INTEGER,document_json TEXT);CREATE TABLE editor_components(id TEXT PRIMARY KEY,name TEXT NOT NULL,component_json TEXT NOT NULL DEFAULT '{}',created_by TEXT,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,FOREIGN KEY(created_by) REFERENCES users(id) ON DELETE SET NULL);CREATE TABLE d1_migrations(name TEXT PRIMARY KEY);`);
 for(const migration of ['0034_editor_components_site_registry.sql','0066_editor_site_template_library.sql']){db.exec(readFileSync('scripts/pending/'+migration,'utf8'));db.prepare('INSERT INTO d1_migrations VALUES(?)').run(migration);}
 function document(site,id,base=false,nested=false){const page=createPage({id,name:'Own Page',slug:id});const node=createNode('heading',{id:id+'-heading',parentId:page.rootId,props:{text:'DO NOT EXPOSE private content '+token}});if(base)node.style.color=token;if(nested)node.responsive.mobile.color=token;page.nodes[node.id]=node;page.nodes[page.rootId].children=[node.id];const doc=createDocument(page);doc.siteId=site;return doc;}
 const first=JSON.stringify(document('site-default','first',true,true)),second=JSON.stringify(document('site-default','second',true,false)),published=JSON.stringify(document('site-default','first',true,false));
 const foreign=JSON.stringify(document('other','foreign',true,true));
 db.prepare('INSERT INTO pages VALUES(?,?,?,?,?,?,?,?,?)').run('first','site-default','First',null,1,'p1',first,published,'Frozen published label');
 db.prepare('INSERT INTO pages VALUES(?,?,?,?,?,?,?,?,?)').run('second','site-default','Second',null,0,null,second,null,null);
 db.prepare('INSERT INTO pages VALUES(?,?,?,?,?,?,?,?,?)').run('foreign','other','FOREIGN PRIVATE',null,0,null,foreign,null,null);
 for(const row of [['p1','first',1,published],['d1','first',2,first],['d2','second',1,second]])db.prepare('INSERT INTO editor_revisions VALUES(?,?,?,?)').run(...row);
 const query=(params={},user='admin',site='site-default',headers={})=>adminPresentationRoute(new Request('https://creator.test/api/admin/presentation?'+new URLSearchParams({usage:'colors.primary',expectedRevision:'0',expectedOwnerId:user,expectedSiteId:site,...params}),{headers:{Cookie:'sanci9517_session='+user,...headers}}),env,site);
 const res=await query();assert.equal(res.status,200,await res.clone().text());assert.equal(res.headers.get('Cache-Control'),'private, no-store');const initial=(await res.json()).data;
 assert.equal(initial.references.length,4);assert.equal(initial.snapshotCount,3);assert.deepEqual(initial.snapshotCounts,{'page-draft:current':2,'page-public:published':1});assert.equal(initial.references.filter(x=>x.field==='responsive.mobile.color').length,1);assert.equal(initial.references.find(x=>x.kind==='page-public').label,'Frozen published label');assert.doesNotMatch(JSON.stringify(initial),/DO NOT EXPOSE|FOREIGN PRIVATE/);
 const node=createNode('heading',{id:'comp-node',props:{text:'not needed'},style:{color:token}});const component={format:'sanci-editor-detached-block',version:1,name:'Component',clipboard:{format:'sanci-editor-node-clipboard',version:1,siteId:'site-default',pageId:'library-snapshot',rootIds:[node.id],nodes:{[node.id]:node}}};
 db.prepare('INSERT INTO editor_components(id,site_id,name,revision,archived_at,component_json) VALUES(?,?,?,?,?,?)').run('component','site-default','Component',1,null,JSON.stringify(component));
 const template=JSON.stringify({siteId:'site-default',schemaVersion:1,templateVersion:1,document:document('site-default','tpl',true,false)});
 const addTemplate=db.prepare("INSERT INTO editor_templates(id,site_id,owner_user_id,visibility_scope,name,category,revision,schema_version,template_version,template_json,created_by,updated_by) VALUES(?,?,?,?,?,'page',1,1,1,?,?,?)");for(const [name,owner,scope] of [['visible','admin','user'],['shared','editor','site'],['private','editor','user']])addTemplate.run(crypto.randomUUID(),'site-default',owner,scope,name,template,owner,owner);
 const all=await query();assert.equal(all.status,200,await all.clone().text());const result=(await all.json()).data;assert.equal(result.references.length,7);assert.equal(result.snapshotCount,6);assert.ok(result.references.some(r=>r.kind==='component'));assert.ok(result.references.some(r=>r.label==='shared'));assert.ok(!result.references.some(r=>r.label==='private'));
 assert.equal((await query({expectedOwnerId:'other-admin'})).status,403);assert.equal((await query({expectedSiteId:'other'})).status,403);assert.equal((await query({},'other-admin')).status,403);assert.equal((await query({},'viewer')).status,403);assert.equal((await query({expectedRevision:'1'})).status,409);assert.equal((await query({usage:'motion.policy'})).status,400);assert.equal((await query({usage:'colors.unknown'})).status,400);assert.equal((await query({},'admin','site-default',{'Origin':'https://foreign.test'})).status,403);
 db.prepare('UPDATE pages SET is_published=0 WHERE id=?').run('first');const retained=(await(await query()).json()).data;assert.equal(retained.references.filter(x=>x.state==='retained').length,1);
 db.prepare('UPDATE pages SET published_content_json=? WHERE id=?').run(second,'first');const partial=await query();assert.equal(partial.status,503);assert.doesNotMatch(await partial.text(),/references|First|Second/);db.prepare('UPDATE pages SET published_content_json=? WHERE id=?').run(published,'first');
 const linked=JSON.parse(first),page=linked.pages.first,heading=page.nodes['first-heading'],wrapper=createNode('custom',{id:'linked-wrapper',parentId:page.rootId,children:[heading.id],metadata:{contentVersion:1,detachedBlockVersion:1,blockKind:'selection'},component:{version:1,kind:'pinned-instance',libraryId:crypto.randomUUID(),revision:1,siteId:'site-default',baseline:'fp1:1:1111111111111111'}});heading.parentId=wrapper.id;page.nodes[wrapper.id]=wrapper;page.nodes[page.rootId].children=[wrapper.id];let linkedJson=JSON.stringify(linked);db.prepare('UPDATE pages SET content_json=? WHERE id=?').run(linkedJson,'first');db.prepare('UPDATE editor_revisions SET document_json=? WHERE id=?').run(linkedJson,'d1');const linkedResult=await (await query()).json();assert.equal(linkedResult.data.references.filter(x=>x.linkedInstance).length,2);
 wrapper.component.siteId='other';linkedJson=JSON.stringify(linked);db.prepare('UPDATE pages SET content_json=? WHERE id=?').run(linkedJson,'first');db.prepare('UPDATE editor_revisions SET document_json=? WHERE id=?').run(linkedJson,'d1');assert.equal((await query()).status,503,'foreign linked instance fails closed');db.prepare('UPDATE pages SET content_json=? WHERE id=?').run(first,'first');db.prepare('UPDATE editor_revisions SET document_json=? WHERE id=?').run(first,'d1');
 const malformed=JSON.parse(first);malformed.pages.first.nodes['first-heading'].style.color='var(--creator-colors-primary, #000000)';const malformedJson=JSON.stringify(malformed);db.prepare('UPDATE pages SET content_json=? WHERE id=?').run(malformedJson,'first');db.prepare('UPDATE editor_revisions SET document_json=? WHERE id=?').run(malformedJson,'d1');assert.equal((await query()).status,503);db.prepare('UPDATE pages SET content_json=? WHERE id=?').run(first,'first');db.prepare('UPDATE editor_revisions SET document_json=? WHERE id=?').run(first,'d1');
 assert.equal((await query({usage:'colors.text'})).status,200);assert.equal((await(await query({usage:'colors.text'})).json()).data.references.length,0);
 // A production-sized synthetic snapshot set fits the explicit read budget;
 // the subsequent over-limit case still yields no partial counts.
 for(let i=0;i<100;i++){const id='stress-'+i,d=document('site-default',id);d.pages[id].nodes[id+'-heading'].props.text='synthetic bounded body '.repeat(1050);const data=JSON.stringify(d);db.prepare('INSERT INTO pages VALUES(?,?,?,?,?,?,?,?,?)').run(id,'site-default',id,null,0,null,data,null,null);db.prepare('INSERT INTO editor_revisions VALUES(?,?,?,?)').run(id+'-r1',id,1,data);}
 const bytes=db.prepare("SELECT (SELECT SUM(length(CAST(content_json AS BLOB))+COALESCE(length(CAST(published_content_json AS BLOB)),0)) FROM pages WHERE site_id='site-default')+(SELECT SUM(length(CAST(component_json AS BLOB))) FROM editor_components WHERE site_id='site-default')+(SELECT SUM(length(CAST(template_json AS BLOB))) FROM editor_templates WHERE site_id='site-default' AND (visibility_scope='site' OR owner_user_id='admin')) AS bytes").get().bytes;const began=performance.now();const large=await query();assert.equal(large.status,200,await large.clone().text());const largeSample=(await large.json()).data;console.log('DSN-003 bounded SQLite sample',JSON.stringify({inputBytes:bytes,elapsedMs:Number((performance.now()-began).toFixed(2)),snapshots:largeSample.snapshotCount,refs:largeSample.references.length,projectionBytes:Buffer.byteLength(JSON.stringify(largeSample))}));assert.equal(largeSample.snapshotCount,106);assert.equal(largeSample.references.length,7);assert.doesNotMatch(JSON.stringify(largeSample),/synthetic bounded body/);db.exec("DELETE FROM editor_revisions WHERE page_id LIKE 'stress-%';DELETE FROM pages WHERE id LIKE 'stress-%'");
 for(let i=0;i<121;i++)addTemplate.run(crypto.randomUUID(),'site-default','admin','user','Overflow '+i,template,'admin','admin');assert.equal((await query()).status,503);db.exec("DELETE FROM editor_templates WHERE name LIKE 'Overflow %'");db.exec("DELETE FROM d1_migrations WHERE name='0066_editor_site_template_library.sql'");assert.equal((await query()).status,503);db.exec("INSERT INTO d1_migrations VALUES('0066_editor_site_template_library.sql')");
 const readonlyPut=await adminPresentationRoute(new Request('https://creator.test/api/admin/presentation?usage=colors.primary',{method:'PUT',headers:{Cookie:'sanci9517_session=admin','Content-Type':'application/json'},body:JSON.stringify({expectedRevision:0,tokens:defaultTokens()})}),env,'site-default');assert.equal(readonlyPut.status,405);
 const {defaultPresentation}=await import('../src/core/site-presentation.ts');const changed=defaultPresentation('site-default');changed.revision=1;changed.draft.revision=1;changed.draft.tokens.colors.primary='#123456';setAfterAll(()=>db.prepare("INSERT INTO site_scoped_settings VALUES('site-default','site',?,CURRENT_TIMESTAMP)").run(JSON.stringify({presentation:changed})));assert.equal((await query()).status,409,'revision changes during the read do not return stale usage');db.exec("DELETE FROM site_scoped_settings WHERE site_id='site-default'");
 setAfterAll(()=>db.prepare("DELETE FROM sessions WHERE user_id='admin'").run());const revoked=await query();assert.equal(revoked.status,401);assert.doesNotMatch(await revoked.text(),/references|First|Second/);assert.equal((await query()).status,401);assert.equal(db.prepare('SELECT count(*) n FROM audit_log').get().n,0,'read-only report never writes audit or page rows');
});
