import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from '../src/index.ts';
import {hashSessionToken} from '../src/core/auth/session.ts';
import {createPage,createDocument,createNode} from '../public/editor-v2/core/schema.js';
import {instantiateSanciSiteShell} from '../public/editor-v2/core/sanci-site-shell.js';
import {SANCI_BRAND_ROUTES,SANCI_SITE_SHELL_SLUG,sanciRouteForPath} from '../public/editor-v2/core/sanci-brand-routes.js';

const route=sanciRouteForPath('/shop/kapucnis/'),slug=route.slug;
const alias='/p/'+slug;
const shell=readFileSync(new URL('../public/visual-page.html',import.meta.url),'utf8');

function pageDocument(id,siteId,pageSlug,metadata={}){
 if(pageSlug===SANCI_SITE_SHELL_SLUG&&metadata.sanciSiteShell===true){
  const doc=instantiateSanciSiteShell({id,slug:pageSlug});doc.siteId=siteId;return JSON.stringify(doc);
 }
 const page=createPage({id,name:'Fixture',slug:pageSlug});
 Object.assign(page.metadata,metadata);
 const doc=createDocument(page,{modern:true});doc.siteId=siteId;
 return JSON.stringify(doc);
}
async function fixture(t){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec(`
  CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);
  INSERT INTO sites VALUES ('site-default','Sanci9517','active'),('other-site','Other','active');
  CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
  INSERT INTO site_domains VALUES ('example.test','site-default','verified','2026-10-17'),('other.example.test','other-site','verified','2026-10-17');
  CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
  CREATE TABLE sessions(token_hash TEXT,user_id TEXT,expires_at TEXT);
  CREATE TABLE pages(id TEXT PRIMARY KEY,site_id TEXT,slug TEXT,title TEXT,description TEXT,
    content_json TEXT,published_content_json TEXT,is_published INTEGER,published_slug TEXT,
    published_title TEXT,published_description TEXT,sort_order INTEGER,updated_at TEXT,published_at TEXT,archived_at TEXT);
  CREATE UNIQUE INDEX page_published_slug ON pages(site_id,published_slug) WHERE archived_at IS NULL AND is_published=1;
  CREATE TABLE page_slug_redirects(site_id TEXT,from_slug TEXT,page_id TEXT);
  CREATE TABLE site_settings(key TEXT PRIMARY KEY,value_json TEXT);
 `);
 db.prepare('INSERT INTO users VALUES (?,?,?,?,1)').run('editor','editor@example.test','Editor','editor');
 db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(await hashSessionToken('editor'),'editor','2999-01-01');
 const flags={dbFailure:false,shellFailure:false},reads=[];
 const env={SITE_HOST_BINDINGS:JSON.stringify({'example.test':'site-default','other.example.test':'other-site'}),
   DB:{prepare(sql){
    if(sql.startsWith('SELECT id,published_slug,published_title,published_description,published_content_json')){
     reads.push(sql);
     if(flags.dbFailure)throw new Error('D1 unavailable');
    }
    const statement=db.prepare(sql.replace(/\?\d+/g,'?'));let args=[];
    return {bind(...values){args=values;return this;},
     async first(){return statement.get(...args)??null;},async all(){return {results:statement.all(...args)}}};
   }},
   ASSETS:{async fetch(req){
    const path=new URL(req.url).pathname;
    if(path==='/visual-page.html')return flags.shellFailure?new Response(null,{status:503}):new Response(shell);
    if(path.startsWith('/_sanci-v3-pages/')&&path.endsWith('.page'))return new Response('STATIC '+path);
    return new Response('other site asset',{status:404});
   }}
 };
 const insert=db.prepare(`INSERT INTO pages VALUES (?,?,?,?,?,?,?,?,?,?,?,0,'2026-10-17','2026-10-17',NULL)`);
 function add({id='fixture-route',siteId='site-default',pageSlug=slug,published=true,marker={},draftMarker=marker}={}){
  insert.run(id,siteId,pageSlug,'DRAFT SECRET','Draft description',pageDocument(id,siteId,pageSlug,draftMarker),
   published?pageDocument(id,siteId,pageSlug,marker):null,published?1:0,published?pageSlug:null,
   published?'Published & safe':null,published?'Published description':null);
 }
 const fetch=(path,{method='GET',host='example.test',role}={})=>worker.fetch(new Request('https://'+host+path,{method,headers:role?{Cookie:'sanci9517_session='+role}:{}}),env,{});
 return {db,flags,reads,add,fetch};
}
const assertStatic=async response=>{
 assert.equal(response.status,200);
 assert.equal(response.headers.get('X-SANCI-Edition'),'dark-depth-v3');
 const html=await response.text();
 assert.match(html,/STATIC /);
 assert.doesNotMatch(html,/sanci-page-slug|DRAFT SECRET/);
};
test('draft-only and ordinary published slugs never take over canonical public routes',async t=>{
 const {db,add,fetch}=await fixture(t);
 add({published:false,draftMarker:{sanciPublicRoute:route.path}});
 await assertStatic(await fetch(route.path));
 const preview=await fetch(alias+'?preview=1',{role:'editor'});
 assert.equal(preview.status,200);
 const previewHtml=await preview.text();assert.match(previewHtml,/DRAFT SECRET/);
 assert.doesNotMatch(previewHtml,/name="sanci-page-slug"|rel="canonical"/);
 db.prepare("UPDATE pages SET is_published=1,published_slug=?,published_title='Ordinary',published_content_json=?").run(slug,pageDocument('fixture-route','site-default',slug));
 await assertStatic(await fetch(route.path));
 const ordinary=await fetch(alias);assert.equal(ordinary.status,200);
 assert.match(await ordinary.text(),new RegExp('https://example.test'+alias));
});
test('explicit publish opts into the exact canonical route; aliases and HEAD preserve contracts',async t=>{
 const {db,add,fetch,reads}=await fixture(t);
 add({marker:{sanciPublicRoute:route.path}});
 const live=await fetch(route.path+'?from=share');
 assert.equal(live.status,200);
 assert.equal(live.headers.get('X-SANCI-Edition'),'visual-editor-v2');
 assert.equal(live.headers.get('Cache-Control'),'no-store');
 const html=await live.text();
 assert.match(html,/<title>Published &amp; safe<\/title>/);
 assert.match(html,/<meta name="sanci-page-slug" content="sanci-route-shop-kapucnis">/);
 assert.match(html,/<link rel="canonical" href="https:\/\/example\.test\/shop\/kapucnis\/">/);
 assert.doesNotMatch(html,/DRAFT SECRET|from=share/);
 const vanity=await fetch(alias+'?from=share');
 assert.equal(vanity.status,308);assert.equal(vanity.headers.get('location'),route.path+'?from=share');
 const slash=await fetch(route.path.slice(0,-1)+'?from=share');
 assert.equal(slash.status,308);assert.equal(slash.headers.get('location'),route.path+'?from=share');
 const head=await fetch(route.path,{method:'HEAD'});
 assert.equal(head.status,200);assert.equal(head.headers.get('X-SANCI-Edition'),'visual-editor-v2');assert.equal(await head.text(),'');
 for(const path of [route.path,alias]){const r=await fetch(path,{method:'POST'});assert.equal(r.status,405);assert.equal(r.headers.get('allow'),'GET, HEAD');}
 const preview=await fetch(alias+'?preview=1',{role:'editor'});
 assert.equal(preview.status,200);assert.doesNotMatch(await preview.text(),/name="sanci-page-slug"|rel="canonical"/);
 assert.ok(reads.length>0&&reads.every(sql=>sql.includes('site_id=? AND published_slug=? AND archived_at IS NULL AND is_published=1')));
 db.exec('UPDATE pages SET is_published=0');
 await assertStatic(await fetch(route.path));
 assert.equal((await fetch(alias)).status,404);
});
test('invalid markers, wrong embedded identity, non-public pages and failures keep static fallback',async t=>{
 const {db,add,fetch,flags}=await fixture(t);
 add({marker:{sanciPublicRoute:'/twitch/'}});
 await assertStatic(await fetch(route.path));
 const valid=pageDocument('fixture-route','site-default',slug,{sanciPublicRoute:route.path});
 const set=json=>db.prepare('UPDATE pages SET published_content_json=?').run(json);
 for(const invalid of [
  pageDocument('fixture-route','other-site',slug,{sanciPublicRoute:route.path}),
  pageDocument('fixture-route','site-default','wrong-embedded-slug',{sanciPublicRoute:route.path}),
  'invalid JSON',
  JSON.stringify({...JSON.parse(valid),pages:{...JSON.parse(valid).pages,'fixture-route':{...JSON.parse(valid).pages['fixture-route'],settings:{access:'private'}}}}),
 ]){
  set(invalid);await assertStatic(await fetch(route.path));
 }
 set(valid);flags.dbFailure=true;await assertStatic(await fetch(route.path));flags.dbFailure=false;
 flags.shellFailure=true;await assertStatic(await fetch(route.path));flags.shellFailure=false;
 assert.equal((await fetch(route.path)).headers.get('X-SANCI-Edition'),'visual-editor-v2');
});
test('other tenants never redirect or expose SANCI canonical content',async t=>{
 const {add,fetch}=await fixture(t);
 add({id:'other-fixture',siteId:'other-site',marker:{sanciPublicRoute:route.path}});
 const canonical=await fetch(route.path,{host:'other.example.test'});assert.equal(canonical.status,404);
 assert.equal(canonical.headers.get('X-SANCI-Edition'),null);
 const ordinary=await fetch(alias,{host:'other.example.test'});assert.equal(ordinary.status,200);
 assert.doesNotMatch(await ordinary.text(),/name="sanci-page-slug"/);
 await assertStatic(await fetch(route.path));
});
test('sitemap emits each canonical route once and removes only opted-in aliases and the exact site shell',async t=>{
 const {db,add,fetch}=await fixture(t);
 add({marker:{sanciPublicRoute:route.path}});
 const invalid=sanciRouteForPath('/twitch/');
 add({id:'ordinary',pageSlug:invalid.slug,marker:{sanciPublicRoute:'/wrong/'}});
 add({id:'site-shell',pageSlug:SANCI_SITE_SHELL_SLUG,marker:{sanciSiteShell:true}});
 const sitemap=await fetch('/sitemap.xml');assert.equal(sitemap.status,200);
 const xml=await sitemap.text();
 for(const r of SANCI_BRAND_ROUTES)assert.equal(xml.split('<loc>https://example.test'+r.path+'</loc>').length-1,1);
 assert.ok(!xml.includes('<loc>https://example.test'+alias+'</loc>'));
 assert.ok(xml.includes('<loc>https://example.test/p/'+invalid.slug+'</loc>'));
 assert.ok(!xml.includes('/p/'+SANCI_SITE_SHELL_SLUG));
 const shellAlias='/p/'+SANCI_SITE_SHELL_SLUG;
 const shellRedirect=await fetch(shellAlias+'?ref=home');
 assert.equal(shellRedirect.status,308);assert.equal(shellRedirect.headers.get('location'),'/?ref=home');
 assert.equal((await fetch(shellAlias+'?preview=1',{role:'editor'})).status,200);
 db.prepare("UPDATE pages SET published_content_json=? WHERE id='site-shell'").run(pageDocument('site-shell','site-default',SANCI_SITE_SHELL_SLUG,{sanciSiteShell:'true'}));
 assert.equal((await fetch(shellAlias)).status,200);
 assert.ok((await (await fetch('/sitemap.xml')).text()).includes('/p/'+SANCI_SITE_SHELL_SLUG));
});

test('shared shell projection is opt-in published-only and inaccessible to other site responses',async t=>{
 const {db,add,fetch}=await fixture(t);add({marker:{sanciPublicRoute:route.path}});
 add({id:'site-shell',pageSlug:SANCI_SITE_SHELL_SLUG,published:false,draftMarker:{sanciSiteShell:true}});
 const read=async(host='example.test')=>(await (await fetch('/api/public/pages?slug='+slug+'&siteShell=1',{host})).json()).data;
 assert.equal((await read()).siteShell,undefined);
 db.prepare("UPDATE pages SET is_published=1,published_slug=?,published_title='Shell',published_content_json=? WHERE id='site-shell'").run(SANCI_SITE_SHELL_SLUG,pageDocument('site-shell','site-default',SANCI_SITE_SHELL_SLUG,{sanciSiteShell:true}));
 assert.equal((await read()).siteShell.metadata.sanciSiteShell,true);
 assert.equal((await (await fetch('/api/public/pages?slug='+slug)).json()).data.siteShell,undefined);
 add({id:'other-doc',siteId:'other-site',pageSlug:slug,marker:{sanciPublicRoute:route.path}});
 assert.equal((await read('other.example.test')).siteShell,undefined);
 db.prepare("UPDATE pages SET published_content_json=? WHERE id='site-shell'").run(pageDocument('site-shell','other-site',SANCI_SITE_SHELL_SLUG,{sanciSiteShell:true}));
 assert.equal((await read()).siteShell,undefined);
 db.prepare("UPDATE pages SET is_published=0 WHERE id='site-shell'").run();
 assert.equal((await read()).siteShell,undefined);
});


test('canonical initial projection is inert and strictly published-only; preview or foreign and unpublication have none',async t=>{
 const {db,add,fetch}=await fixture(t);
 add({marker:{sanciPublicRoute:route.path}});
 add({id:'shell',pageSlug:SANCI_SITE_SHELL_SLUG,marker:{sanciSiteShell:true}});
 db.prepare('UPDATE pages SET published_title=? WHERE id=?').run('Safe </script><script>window.injected=true</script>','fixture-route');
 const result=await fetch(route.path),html=await result.text();
 const raw=html.match(/<script type="application\/json" id="sanci-canonical-snapshot" data-route="[^"]+">([^<]+)<\/script>/)?.[1];
 assert.ok(raw,'actual Worker document embeds only the inert published projection');
 assert.match(html.split('</head>')[0],/<link rel="modulepreload" href="\/assets\/page-renderer\.js/);assert.equal((html.match(/<script type="module"[^>]+page-renderer\.js/g)||[]).length,1);
 assert.doesNotMatch(raw,/[<>&]/);assert.doesNotMatch(html,/DRAFT SECRET|window\.injected=true<\/script>/);
 const snapshot=JSON.parse(raw);assert.equal(snapshot.id,'fixture-route');assert.equal(snapshot.slug,slug);assert.equal(snapshot.content.metadata.sanciPublicRoute,route.path);
 assert.equal(snapshot.title,'Safe </script><script>window.injected=true</script>');assert.equal(snapshot.siteShell.id,'shell');assert.ok(snapshot.tokens.motion);
 const head=await fetch(route.path,{method:'HEAD'});assert.equal(await head.text(),'');
 const preview=await fetch(alias+'?preview=1',{role:'editor'});assert.doesNotMatch(await preview.text(),/sanci-canonical-snapshot.*data-route=/);
 const other=await fetch(route.path,{host:'other.example.test'});assert.doesNotMatch(await other.text(),/sanci-canonical-snapshot.*data-route=/);
 db.prepare('UPDATE pages SET is_published=0 WHERE id=?').run('shell');
 assert.doesNotMatch(await (await fetch(route.path)).text(),/sanci-canonical-snapshot.*data-route=/);
});


test('canonical HTML first paint uses only one common visible published heading and safe authored navigation',async t=>{
 const {db,add,fetch}=await fixture(t);add({marker:{sanciPublicRoute:route.path}});add({id:'shell',pageSlug:SANCI_SITE_SHELL_SLUG,marker:{sanciSiteShell:true}});
 const row=db.prepare("SELECT published_content_json FROM pages WHERE id='fixture-route'").get(),doc=JSON.parse(row.published_content_json),page=doc.pages['fixture-route'],root=page.nodes[page.rootId];
 const heading=createNode('heading',{parentId:root.id,props:{text:'Safe <script>literal & heading</script>',level:1}});page.nodes[heading.id]=heading;root.children.push(heading.id);
 const update=()=>db.prepare("UPDATE pages SET published_content_json=? WHERE id='fixture-route'").run(JSON.stringify(doc));update();
 let html=await (await fetch(route.path)).text();assert.match(html,/<body[^>]*data-sanci-document-intro="1"/);assert.ok(html.indexOf('<div id="sanci-document-intro">')<html.indexOf('<script type="application/json" id="sanci-canonical-snapshot"'),'readable markup precedes large inert snapshot');assert.match(html.split('</head>')[0],/<link rel="modulepreload"/);assert.match(html,/<div id="sanci-document-intro">[\s\S]*?<h1>Safe &lt;script&gt;literal &amp; heading&lt;\/script&gt;<\/h1>/);assert.doesNotMatch(html,/<script>literal & heading<\/script>|DRAFT SECRET/);
 const intro=html.split('<div id="sanci-document-intro">')[1].split('<script type="application/json" id="sanci-canonical-snapshot"')[0];assert.match(intro,/href="\/"/);assert.doesNotMatch(intro,/javascript:|https:\/\/|<script|<iframe|<img|\/api\/admin\/media/);
 const guest=await fetch(alias+'?preview=1',{role:'editor'});assert.doesNotMatch(await guest.text(),/<body[^>]*data-sanci-document-intro="1"|<div id="sanci-document-intro">/);
 assert.doesNotMatch(await (await fetch(route.path,{host:'other.example.test'})).text(),/<div id="sanci-document-intro">/);
 heading.responsive.mobile={display:'none'};update();assert.doesNotMatch(await (await fetch(route.path)).text(),/<div id="sanci-document-intro">/,'responsive hidden heading never projected');
 heading.responsive.mobile={};const duplicate=createNode('heading',{parentId:root.id,props:{text:'Different title',level:1}});page.nodes[duplicate.id]=duplicate;root.children.push(duplicate.id);update();assert.doesNotMatch(await (await fetch(route.path)).text(),/<div id="sanci-document-intro">/,'ambiguous visible headings fail closed');
 root.children.pop();delete page.nodes[duplicate.id];update();db.prepare("UPDATE pages SET is_published=0 WHERE id='shell'").run();assert.doesNotMatch(await (await fetch(route.path)).text(),/<div id="sanci-document-intro">/);
});
