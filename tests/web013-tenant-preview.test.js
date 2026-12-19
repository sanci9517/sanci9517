import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { hashSessionToken } from '../src/core/auth/session.ts';
import { publicPagesRoute } from '../src/routes/public/pages.ts';

const doc = id => JSON.stringify({
  type:'sanci-page-document', schemaVersion:1, activePageId:id,
  pages:{[id]:{id,rootId:'root',nodes:{
    root:{id:'root',type:'root',parentId:null,children:[],props:{text:id}}
  }}}
});

async function fixture(t, { enabled=true }={}) {
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  db.exec(`
    PRAGMA foreign_keys=ON;
    CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT);
    CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
    INSERT INTO site_domains VALUES('example.test','site-default','verified','2026-10-17'),('other.example.test','other','verified','2026-10-17');
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
    CREATE TABLE sessions(token_hash TEXT,user_id TEXT,expires_at TEXT);
    CREATE TABLE site_memberships(site_id TEXT,user_id TEXT,role TEXT,status TEXT,PRIMARY KEY(site_id,user_id));
    CREATE TABLE pages(id TEXT PRIMARY KEY,site_id TEXT,slug TEXT,title TEXT,description TEXT,
      published_slug TEXT,published_title TEXT,published_description TEXT,published_content_json TEXT,
      content_json TEXT,sort_order INTEGER,updated_at TEXT,published_at TEXT,archived_at TEXT,is_published INTEGER);
    INSERT INTO sites VALUES ('site-default','active'),('other','active');
    INSERT INTO users VALUES ('owner','owner@example.test','Owner','admin',1),
      ('viewer','viewer@example.test','Viewer','viewer',1),
      ('editor','editor@example.test','Editor','editor',1);
    INSERT INTO site_memberships VALUES ('site-default','owner','admin','active'),
      ('site-default','viewer','viewer','active'),
      ('site-default','editor','editor','active'),
      ('other','viewer','editor','active');
  `);
  for(const [id,site] of [['draft-default','site-default'],['draft-other','other']]) {
    const d=doc(id);
    db.prepare(`INSERT INTO pages(id,site_id,slug,title,description,published_slug,published_title,
      published_description,published_content_json,content_json,sort_order,updated_at,published_at,
      archived_at,is_published) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
        id,site,id,id,'',null,null,null,null,d,0,'2026-10-17',null,null,0
      );
  }
  for(const id of ['owner','viewer','editor']) {
    db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(
      await hashSessionToken(id),id,'2999-01-01T00:00:00.000Z'
    );
  }
  let afterRow=null;
  const env={SITE_HOST_BINDINGS:JSON.stringify({'example.test':'site-default','other.example.test':'other'}),
    ...(enabled?{SITE_MEMBERSHIP_ENFORCEMENT:'enabled'}:{}),
    DB:{prepare(sql) {
      const statement=db.prepare(sql);
      let args=[];
      return {
        bind(...values){args=values;return this;},
        async first(){const result=statement.get(...args)??null;if(afterRow&&sql.includes('SELECT id,slug,title,description')){const hook=afterRow;afterRow=null;hook();}return result;},
        async all(){return {results:statement.all(...args)};}
      };
    }}
  };
  const fetch=(id,siteId='site-default',slug='draft-default')=>publicPagesRoute(
    new Request('https://'+(siteId==='other'?'other.':'')+'example.test/api/public/pages?preview=1&slug='+slug,{
      headers:id?{Cookie:`sanci9517_session=${id}`}:{}
    }),env,siteId
  );
  return {db,fetch,env,afterRead(hook){afterRow=hook;}};
}

test('cross-site drafts require membership even for a global admin',async t=>{
  const f=await fixture(t);
  const r=await f.fetch('owner','other','draft-other');
  assert.equal(r.status,403);
  assert.match(r.headers.get('Cache-Control'),/no-store/);
  assert.equal((await f.fetch('owner','site-default','draft-default')).status,200);
  assert.equal((await f.fetch('owner','site-default','draft-other')).status,404);
});

test('tenant-granted editor can preview own site regardless of old global viewer role',async t=>{
  const f=await fixture(t);
  const allowed=await f.fetch('viewer','other','draft-other');
  assert.equal(allowed.status,200);
  const payload=await allowed.json();
  assert.equal(payload.ok,true);
  assert.equal(payload.data.slug,'draft-other');
  assert.equal((await f.fetch('viewer','other','draft-default')).status,404);
  assert.equal((await f.fetch('viewer','site-default','draft-default')).status,403);
  f.db.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id='other' AND user_id='viewer'").run();
  assert.equal((await f.fetch('viewer','other','draft-other')).status,403);
});

test('unauthenticated and missing grant queries cannot read draft content',async t=>{
  const f=await fixture(t);
  assert.equal((await f.fetch('', 'other','draft-other')).status,401);
  assert.equal((await f.fetch('editor','other','draft-other')).status,403);
  const otherSite=f.db.prepare("UPDATE sites SET status='archived' WHERE id='other'").run();
  assert.equal((await f.fetch('viewer','other','draft-other')).status,403);
});

test('missing memberships fail closed; legacy preview is limited to default site',async t=>{
  const f=await fixture(t);
  f.db.exec('DROP TABLE site_memberships');
  const fail=await f.fetch('owner','site-default','draft-default');
  assert.equal(fail.status,503);
  assert.match(fail.headers.get('Cache-Control'),/no-store/);
  const legacy=await fixture(t,{enabled:false});
  assert.equal((await legacy.fetch('owner','site-default','draft-default')).status,200);
  assert.equal((await legacy.fetch('owner','other','draft-other')).status,403);
});


test('public and preview Page Models render pinned copies without private authoring links',async t=>{
  const f=await fixture(t),id='draft-default';
  const source=JSON.parse(doc(id)),p=source.pages[id];
  p.nodes.root.children=['wrapper'];
  p.nodes.wrapper={id:'wrapper',type:'custom',parentId:'root',children:['child'],props:{},metadata:{detachedBlockVersion:1},component:{kind:'pinned-instance',version:1,libraryId:'private-registry-id',revision:4,siteId:'private-site-id',baseline:'private-baseline'}};
  p.nodes.child={id:'child',type:'text',parentId:'wrapper',children:[],props:{text:'Tényleges tartalom'}};
  const json=JSON.stringify(source);
  f.db.prepare('UPDATE pages SET content_json=?,published_content_json=?,published_slug=slug,published_title=title,published_description=description,published_at=?,is_published=1 WHERE id=?').run(json,json,'2026-12-02',id);
  const direct=new Request('https://example.test/api/public/pages?slug='+id),list=new Request('https://example.test/api/public/pages');
  const responses=[await f.fetch('editor','site-default',id),await publicPagesRoute(direct,f.env,'site-default'),await publicPagesRoute(list,f.env,'site-default')];
  for(const response of responses){
    assert.equal(response.status,200);const payload=await response.json(),data=Array.isArray(payload.data)?payload.data[0]:payload.data;
    assert.equal(Object.hasOwn(data.content.nodes.wrapper,'component'),false);assert.equal(Object.hasOwn(data.content.nodes.wrapper.metadata,'detachedBlockVersion'),false);
    assert.deepEqual(data.content.nodes.wrapper.children,['child']);assert.equal(data.content.nodes.child.props.text,'Tényleges tartalom');
    assert.doesNotMatch(JSON.stringify(data),/private-registry-id|private-baseline|private-site-id/);
  }
  assert.equal(f.db.prepare('SELECT content_json FROM pages WHERE id=?').get(id).content_json,json);
});

function assertPrivatePreviewHeaders(response){
 assert.match(response.headers.get('Cache-Control'),/private.*no-store/);
 assert.match(response.headers.get('Vary'),/(?:^|,\s*)Cookie(?:,|$)/i);
 assert.equal(response.headers.get('X-Robots-Tag'),'noindex, nofollow');
 assert.equal(response.headers.get('Referrer-Policy'),'no-referrer');
 assert.equal(response.headers.get('X-Frame-Options'),'SAMEORIGIN');
 assert.match(response.headers.get('Content-Security-Policy'),/frame-ancestors 'self'/);
 assert.equal(response.headers.get('Cross-Origin-Resource-Policy'),'same-origin');
}

test('preview reads exactly one saved current page; binding detects changed content, metadata and slug reuse',async t=>{
 const f=await fixture(t),id='draft-default';
 const request=(query,auth='editor',site='site-default',method='GET')=>publicPagesRoute(new Request('https://'+(site==='other'?'other.':'')+'example.test/api/public/pages?'+query,{method,headers:auth?{Cookie:`sanci9517_session=${auth}`}:{}}),f.env,site);
 const source=JSON.parse(doc(id));source.revision=7;source.pages[id].revision=7;
 f.db.prepare('UPDATE pages SET content_json=? WHERE id=?').run(JSON.stringify(source),id);
 const initial=await request('preview=1&slug='+id+'&pageId='+id+'&revision=7');
 assert.equal(initial.status,200);assertPrivatePreviewHeaders(initial);
 const {preview}= (await initial.json()).data;assert.equal(preview.pageId,id);assert.equal(preview.revision,7);assert.match(preview.binding,/^[a-f0-9]{64}$/);
 const bound='preview=1&slug='+id+'&pageId='+id+'&binding='+preview.binding;
 assert.equal((await request(bound)).status,200);
 for(const query of ['preview=1','preview=1&slug=','preview=1&slug='+id+'&slug=draft-other','preview=0&preview=1&slug='+id,'preview=1&slug='+id+'&binding=unsafe','preview=1&slug='+id+'&revision=-1','preview=1&slug='+id+'&revision=01','preview=1&slug='+id+'&token=not-a-share-link','preview=1&slug='+id+'&siteId=other']){
  const denied=await request(query);assert.equal(denied.status,400,query);assertPrivatePreviewHeaders(denied);assert.equal((await denied.json()).error.code,'INVALID_PREVIEW_REQUEST');
 }
 assert.equal((await request(bound,'editor','site-default','POST')).status,405);
 for(const [role,status] of [['',401],['viewer',403]]){const denied=await request(bound,role);assert.equal(denied.status,status);assertPrivatePreviewHeaders(denied);assert.doesNotMatch(await denied.text(),new RegExp(preview.binding));}
 const cross=await request('preview=1&slug=draft-other&binding='+preview.binding,'viewer','other');assert.equal(cross.status,409,'same hash cannot identify a different site/page');assertPrivatePreviewHeaders(cross);
 const staleVersion=await request('preview=1&slug='+id+'&revision=6');assert.equal(staleVersion.status,409);
 f.db.prepare('UPDATE pages SET title=? WHERE id=?').run('Changed draft title',id);
 const stale=await request(bound);assert.equal(stale.status,409);assertPrivatePreviewHeaders(stale);assert.equal((await stale.json()).error.code,'PREVIEW_REVISION_CHANGED');
 const reopened=await request('preview=1&slug='+id+'&pageId='+id);const next=(await reopened.json()).data.preview;assert.notEqual(next.binding,preview.binding);assert.equal(next.revision,7,'metadata even without revision increment still changes binding');
 source.pages[id].nodes.root.props.text='new content';source.revision=8;source.pages[id].revision=8;f.db.prepare('UPDATE pages SET content_json=? WHERE id=?').run(JSON.stringify(source),id);
 const staleContent=await request('preview=1&slug='+id+'&binding='+next.binding);assert.equal(staleContent.status,409);
 const wrongId=await request('preview=1&slug='+id+'&pageId=another-page');assert.equal(wrongId.status,409);
 f.db.prepare('UPDATE pages SET slug=? WHERE id=?').run('renamed-draft',id);assert.equal((await request(bound)).status,404);
 f.db.prepare('UPDATE pages SET slug=?,archived_at=? WHERE id=?').run(id,'2026-12-03',id);assert.equal((await request(bound)).status,404);
});

test('a previously valid binding never grants expired, deactivated or revoked session access',async t=>{
 const f=await fixture(t),id='draft-default';
 const binding=(await (await f.fetch('editor')).json()).data.preview.binding;
 const query='preview=1&slug='+id+'&pageId='+id+'&binding='+binding;
 const request=(cookie='editor')=>publicPagesRoute(new Request('https://example.test/api/public/pages?'+query,{headers:cookie?{Cookie:`sanci9517_session=${cookie}`}:{}}),f.env,'site-default');
 const session=f.db.prepare('SELECT * FROM sessions WHERE user_id=?').get('editor');
 f.db.prepare('UPDATE sessions SET expires_at=? WHERE user_id=?').run('2000-01-01','editor');
 let denied=await request();assert.equal(denied.status,401);assertPrivatePreviewHeaders(denied);
 f.db.prepare('UPDATE sessions SET expires_at=? WHERE user_id=?').run(session.expires_at,'editor');
 f.db.prepare('UPDATE users SET is_active=0 WHERE id=?').run('editor');
 denied=await request();assert.equal(denied.status,401);assertPrivatePreviewHeaders(denied);
 f.db.prepare('UPDATE users SET is_active=1 WHERE id=?').run('editor');
 f.db.prepare('UPDATE site_memberships SET status=? WHERE user_id=?').run('revoked','editor');
 denied=await request();assert.equal(denied.status,403);assertPrivatePreviewHeaders(denied);
});


test('preview final private response is bound to the exact current snapshot, session, role and verified domain after asynchronous processing',async t=>{
 for(const [name,mutate,status] of [
  ['logout',db=>db.exec("DELETE FROM sessions WHERE user_id='viewer'"),401],
  ['downgrade',db=>db.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='other' AND user_id='viewer'"),403],
  ['domain reassignment',db=>db.exec("UPDATE site_domains SET site_id='site-default' WHERE hostname='other.example.test'"),403],
  ['archive',db=>db.exec("UPDATE pages SET archived_at='2026-12-08' WHERE id='draft-other'"),409],
  ['draft replacement',db=>db.exec("UPDATE pages SET content_json='{}' WHERE id='draft-other'"),409],
  ['ownership replacement',db=>db.exec("UPDATE pages SET site_id='site-default' WHERE id='draft-other'"),409],
 ]){
  const f=await fixture(t);const original=await f.fetch('viewer','other','draft-other');assert.equal(original.status,200);
  f.afterRead(()=>mutate(f.db));const response=await f.fetch('viewer','other','draft-other');assert.equal(response.status,status,name);assertPrivatePreviewHeaders(response);const payload=await response.json();assert.equal(payload.data,undefined,name);
 }
});
