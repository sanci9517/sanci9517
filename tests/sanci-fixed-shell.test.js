import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {sanciBrandEdition,publishedSanciShellSnapshot} from '../src/routes/public/sanci-brand.ts';
import {createDocument,createPage} from '../public/editor-v2/core/schema.js';
import {instantiateSanciSiteShell} from '../public/editor-v2/core/sanci-site-shell.js';
import {SANCI_BRAND_ROUTES,SANCI_SITE_SHELL_SLUG} from '../public/editor-v2/core/sanci-brand-routes.js';
const publicDir=new URL('../public/',import.meta.url),siteId='site-default';
const source=route=>readFileSync(new URL('_sanci-v3-pages/'+(route.path==='/'?'home':route.path.slice(1,-1))+'.page',publicDir),'utf8');
const makeShell=()=>{const doc=instantiateSanciSiteShell({id:'published-shell',slug:SANCI_SITE_SHELL_SLUG});doc.siteId=siteId;return doc};
function fixture(t){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec(`CREATE TABLE pages(id TEXT PRIMARY KEY,site_id TEXT,published_slug TEXT,published_title TEXT,published_description TEXT,published_content_json TEXT,content_json TEXT,archived_at TEXT,is_published INTEGER);
 CREATE UNIQUE INDEX page_shell_lookup ON pages(site_id,published_slug) WHERE archived_at IS NULL AND is_published=1;`);
 const doc=makeShell(),page=doc.pages[doc.activePageId];
 const label=Object.values(page.nodes).find(node=>node.metadata?.sanciShellMenuLabel);
 label.props.text='Menü </script><img src=x onerror=alert(1)> <!-- &';
 doc.metadata.privateDocument='PRIVATE_DOC';page.metadata.privatePage='PRIVATE_PAGE';label.metadata.privateNode='PRIVATE_NODE';label.unused='PRIVATE_FIELD';label.dataBindings.private='PRIVATE_BINDING';
 const update=db.prepare('UPDATE pages SET published_content_json=?');
 db.prepare('INSERT INTO pages VALUES (?,?,?,?,?,?,?,?,?)').run(page.id,siteId,SANCI_SITE_SHELL_SLUG,'Published shell','Public description',JSON.stringify(doc),'DRAFT_SECRET',null,1);
 const state={dbFailure:false,assetOverride:null},reads=[],assets=[];
 const env={DB:{prepare(sql){reads.push(sql);if(state.dbFailure)throw Error('offline');const statement=db.prepare(sql);return{bind(...values){return{async first(){return statement.get(...values)??null}}}}}},ASSETS:{async fetch(req){const path=new URL(req.url).pathname;assets.push([path,req.method]);const route=SANCI_BRAND_ROUTES.find(r=>path==='/_sanci-v3-pages/'+(r.path==='/'?'home':r.path.slice(1,-1))+'.page');if(!route)return new Response('missing',{status:404});let body=state.assetOverride??source(route);return new Response(req.method==='HEAD'?null:body,{headers:{'Content-Security-Policy':"default-src 'self'"}})}}};
 const fetch=(path,{method='GET',site=siteId,preview=false,native}={})=>sanciBrandEdition(new Request('https://example.test'+path,{method}),env,site,preview,native);
 return{db,doc,page,label,update,state,reads,assets,fetch,env};
}
const snapshotMarker=/<script type="application\/json" id="sanci-static-shell-snapshot" data-sanci-route="([^"]+)">([^<]+)<\/script>/;
const extra=/<link rel="stylesheet" href="\/editor-v2\/element-content\.css\?v=20261208-editor-d-function-v3&youtube-feed=v2&visitor-mode=v1&creator-layout=v1&brand-fit=v1&avid-layout=v1&next-type=v1">.*?<script type="application\/json" id="sanci-static-shell-snapshot" data-sanci-route="[^"]+">[^<]+<\/script>/s;
async function assertOriginal(fetch,route){const response=await fetch(route.path);assert.equal(response.status,200);assert.equal(response.headers.get('Cache-Control'),'public, max-age=60');assert.equal(response.headers.get('X-SANCI-Edition'),'dark-depth-v3');assert.equal(response.headers.get('X-SANCI-Site-Shell'),null);assert.equal(await response.text(),source(route));}

test('all 29 fixed destinations receive only an inert validated public snapshot when opted in',async t=>{
 const {fetch,db,doc,label,env,reads}=fixture(t);assert.equal(SANCI_BRAND_ROUTES.length,29);
 const shared=await publishedSanciShellSnapshot(env,siteId);assert.ok(shared);
 for(const route of SANCI_BRAND_ROUTES){
  const response=await fetch(route.path+'?from=share');assert.equal(response.status,200);assert.equal(response.headers.get('X-SANCI-Edition'),'dark-depth-v3');assert.equal(response.headers.get('X-SANCI-Site-Shell'),'visual-editor-v2');assert.equal(response.headers.get('Cache-Control'),'no-store');assert.equal(response.headers.get('Content-Security-Policy'),"default-src 'self'");
  const html=await response.text(),match=snapshotMarker.exec(html);assert.ok(match,route.path);assert.equal(match[1],route.path);assert.deepEqual(JSON.parse(match[2]),JSON.parse(JSON.stringify(shared)));assert.equal(JSON.parse(match[2]).nodes[label.id].props.text,label.props.text);assert.doesNotMatch(html,/PRIVATE_DOC|PRIVATE_PAGE|PRIVATE_NODE|PRIVATE_FIELD|PRIVATE_BINDING|DRAFT_SECRET|<img src=x onerror=/);
  assert.match(html,/page-renderer\.js\?v=20261225-res013-authorized-font-fallback-v1&private-draft-media=v2&visitor-compare=v1&responsive-assets=v1&media-captions=v2&youtube-feed=v2&visitor-mode=v1&hydration=v1/);assert.match(html,/sanci-static-shell\.css\?v=20261205-runtime-parity-v1/);assert.equal(html.replace(extra,''),source(route),'only the inert head addition may differ: '+route.path);
  const head=await fetch(route.path,{method:'HEAD'});assert.equal(head.headers.get('X-SANCI-Site-Shell'),'visual-editor-v2');assert.equal(head.headers.get('Cache-Control'),'no-store');assert.equal(await head.text(),'');
 }
 assert.ok(reads.every(sql=>sql==='SELECT id,published_slug,published_title,published_description,published_content_json FROM pages WHERE site_id=? AND published_slug=? AND archived_at IS NULL AND is_published=1 LIMIT 1'));
 db.exec('UPDATE pages SET is_published=0');for(const route of SANCI_BRAND_ROUTES)await assertOriginal(fetch,route);
 assert.equal((await fetch('/twitch/',{method:'HEAD'})).headers.get('Cache-Control'),'public, max-age=60');
 assert.equal((await fetch('/twitch/',{method:'POST'})).status,405);assert.equal(await fetch('/twitch/',{site:'other-site'}),null);assert.equal(await fetch('/twitch/',{preview:true}),null);
});

test('invalid, archived, foreign, oversized and unavailable snapshots fail closed; unknown assets remain byte-for-byte',async t=>{
 const {fetch,db,doc,update,state,assets}=fixture(t),route=SANCI_BRAND_ROUTES.find(r=>r.path==='/shop/');
 for(const change of [
  document=>{document.siteId='other-site'},document=>{document.pages[document.activePageId].settings.access='private'},
  document=>{document.pages[document.activePageId].metadata.sanciSiteShell=false},document=>{document.pages[document.activePageId].slug='not-shell'},
  document=>{document.pages[document.activePageId].settings.customCode.head='<script>bad()</script>'},
  document=>{let page=document.pages[document.activePageId];page.nodes[page.nodes[page.rootId].children[0]].metadata.sanciShellRegion='wrong'},
  document=>{document.metadata.pad='x'.repeat(180001)}
 ]){const bad=structuredClone(doc);change(bad);update.run(JSON.stringify(bad));await assertOriginal(fetch,route)}
 update.run('invalid JSON');await assertOriginal(fetch,route);update.run(JSON.stringify(doc));
 db.exec("UPDATE pages SET archived_at = '2026-12-05'");await assertOriginal(fetch,route);db.exec('UPDATE pages SET archived_at=NULL');
 db.exec("UPDATE pages SET site_id='other-site'");await assertOriginal(fetch,route);db.exec("UPDATE pages SET site_id='site-default'");
 state.dbFailure=true;await assertOriginal(fetch,route);state.dbFailure=false;
 for(const asset of [source(route).replace('class="mast mast-v3"','class="new-mast"'),source(route)+'x'.repeat(65536),new Uint8Array([0xff,0xfe,0x41])]){
  state.assetOverride=asset;const response=await fetch(route.path);assert.equal(response.headers.get('X-SANCI-Site-Shell'),null);assert.equal(response.headers.get('Cache-Control'),'public, max-age=60');
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()),typeof asset==='string'?new TextEncoder().encode(asset):asset);
 }
 state.assetOverride=null;
 assert.equal((await fetch(route.path)).headers.get('X-SANCI-Site-Shell'),'visual-editor-v2');
 assert.ok(assets.every(([path])=>path.startsWith('/_sanci-v3-pages/')));
});


test('native route success does not run the fixed shell lookup; native renderer failure retains opt-in fixed chrome',async t=>{
 const {db,fetch,reads}=fixture(t),route=SANCI_BRAND_ROUTES.find(r=>r.path==='/shop/');
 const nativePage=createPage({id:'native-shop',name:'Native',slug:route.slug});nativePage.metadata.sanciPublicRoute=route.path;
 const doc=createDocument(nativePage,{modern:true});doc.siteId=siteId;
 db.prepare('INSERT INTO pages VALUES (?,?,?,?,?,?,?,?,?)').run(nativePage.id,siteId,route.slug,'Native','',JSON.stringify(doc),'DRAFT_SECRET',null,1);
 const live=await fetch(route.path,{native:async projection=>{assert.equal(projection.path,route.path);return new Response('NATIVE')}});
 assert.equal(live.headers.get('X-SANCI-Edition'),'visual-editor-v2');assert.equal(await live.text(),'NATIVE');assert.equal(reads.length,1);
 const fallback=await fetch(route.path,{native:async()=>new Response('unavailable',{status:503})});
 assert.equal(fallback.headers.get('X-SANCI-Edition'),'dark-depth-v3');assert.equal(fallback.headers.get('X-SANCI-Site-Shell'),'visual-editor-v2');assert.equal(reads.length,3);assert.ok(snapshotMarker.test(await fallback.text()));
});
