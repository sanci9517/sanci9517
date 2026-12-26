import assert from 'node:assert/strict';
import test from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {publicPagesRoute} from '../src/routes/public/pages.ts';

function fixture(t){
 const db=new DatabaseSync(':memory:'),calls=[];
 t.after(()=>db.close());
 db.exec(`CREATE TABLE pages(id TEXT PRIMARY KEY,site_id TEXT NOT NULL,slug TEXT NOT NULL,title TEXT,description TEXT,content_json TEXT,published_content_json TEXT,is_published INTEGER,archived_at TEXT,published_slug TEXT,published_title TEXT,published_description TEXT,sort_order INTEGER);
 CREATE INDEX idx_pages_site_archive_order ON pages(site_id,archived_at,sort_order);
 CREATE UNIQUE INDEX idx_pages_site_published_slug ON pages(site_id,published_slug) WHERE published_slug IS NOT NULL;`);
 const insert=db.prepare('INSERT INTO pages VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)');
 const page=(id,{site='site-default',slug=id,title='Unpublished title',description='Draft description',content='draft-secret-json',published='published-json',isPublished=1,archived=null,publishedSlug=id,publishedTitle='Élő adás',publishedDescription='Publikált leírás',order=0}={})=>insert.run(id,site,slug,title,description,content,published,isPublished,archived,publishedSlug,publishedTitle,publishedDescription,order);
 const DB={prepare(sql){const statement=db.prepare(sql);return {bind(...values){return {async all(){calls.push({sql,values});return {results:statement.all(...values)}}}}}}};
 return {db,page,env:{DB},calls};
}
const endpoint='https://example.test/api/public/pages?catalog=1';
test('search catalog exposes only metadata of the canonical site active published pages',async t=>{
 const {page,env,calls}=fixture(t);
 page('live',{slug:'draft-url',title:'Draft secret name',publishedSlug:'published-url',publishedTitle:'Élő & adás <ma>',publishedDescription:'Régi publikált leírás',order:0});
 page('fallback',{publishedTitle:null,publishedDescription:null,order:1});
 page('draft',{isPublished:0,published:null,publishedSlug:null});
 page('archive',{archived:'2026-12-01'});
 page('missing-snapshot',{published:null});
 page('empty-snapshot',{published:''});
 page('bad-slug',{publishedSlug:'//unsafe.test'});
 page('other',{site:'other-site',publishedSlug:'published-url',publishedTitle:'Foreign private boundary'});
 const response=await publicPagesRoute(new Request(endpoint+'&site_id=other-site',{headers:{cookie:'session=foreign'}}),env,'site-default');
 assert.equal(response.status,200);assert.match(response.headers.get('cache-control'),/no-store/);
 const payload=await response.json();
 assert.deepEqual(payload,{ok:true,data:{pages:[{slug:'fallback',title:'fallback',description:''},{slug:'published-url',title:'Élő & adás <ma>',description:'Régi publikált leírás'}],truncated:false}});
 assert.doesNotMatch(JSON.stringify(payload),/draft-url|Draft secret|draft-secret-json|published-json|Foreign private|archive|bad-slug/);
 assert.equal(calls.length,1);assert.deepEqual(calls[0].values,['site-default']);
 assert.match(calls[0].sql,/^SELECT published_slug,published_title,published_description FROM pages WHERE site_id=\?/);
 assert.match(calls[0].sql,/archived_at IS NULL AND is_published=1/);
 const foreign=await publicPagesRoute(new Request(endpoint),env,'other-site');
 assert.deepEqual((await foreign.json()).data.pages,[{slug:'published-url',title:'Foreign private boundary',description:'Publikált leírás'}]);
});
test('search catalog bounds SQLite readback and reports truncation, stable order and safe metadata lengths',async t=>{
 const {page,calls,env}=fixture(t);
 for(let i=100;i>=0;i--)page('page-'+String(i).padStart(3,'0'),{publishedTitle:'X'.repeat(200),publishedDescription:'Y'.repeat(600),order:0});
 const response=await publicPagesRoute(new Request(endpoint),env,'site-default');const {data}=await response.json();
 assert.equal(data.truncated,true);assert.equal(data.pages.length,100);assert.equal(data.pages[0].slug,'page-000');assert.equal(data.pages.at(-1).slug,'page-099');
 assert.equal(data.pages[0].title.length,160);assert.equal(data.pages[0].description.length,500);
 assert.match(calls[0].sql,/ORDER BY published_slug ASC LIMIT 101$/);
 assert.doesNotMatch(calls[0].sql,/sort_order/);
});
test('catalog refuses draft-preview, single-page and non-GET variants before accessing D1',async t=>{
 const {env,calls}=fixture(t);
 for(const url of [endpoint+'&preview=1',endpoint+'&slug=published-url'])assert.equal((await publicPagesRoute(new Request(url),env,'site-default')).status,400);
 assert.equal((await publicPagesRoute(new Request(endpoint,{method:'POST'}),env,'site-default')).status,405);
 assert.deepEqual(calls,[]);
});

test('public snapshot projects only validated local causal chain references and redacts malformed historical metadata',async()=>{
 const {mapPage}=await import('../src/routes/public/pages.ts'),{createPage,createDocument,createNode}=await import('../public/editor-v2/core/schema.js'),{defaultMotionKeyframes,patchMotionKeyframes,patchPageMotionChain}=await import('../public/editor-v2/core/motion-keyframes.js');
 const p=createPage({id:'chain',name:'Chain',slug:'chain'}),root=p.nodes[p.rootId],ids=[];
 for(const text of ['A','B']){const n=createNode('heading',{name:text,parentId:root.id,props:{text,level:2},metadata:{contentVersion:1}});n.metadata=patchMotionKeyframes(n,'desktop',defaultMotionKeyframes());root.children.push(n.id);p.nodes[n.id]=n;ids.push(n.id);}
 p.metadata=patchPageMotionChain(p,'mobile',ids);const d=createDocument(p),row={id:p.id,slug:p.slug,title:p.name,description:'',published_slug:p.slug,published_title:p.name,published_description:'',published_content_json:JSON.stringify(d),content_json:'{}'};
 assert.deepEqual(mapPage(row).content.metadata.motionChains,{version:1,mobile:ids});
 for(const change of [m=>m.motionChains.mobile[1]='private-account-token',m=>m.motionChains.secret='private-account-token']){
  const bad=structuredClone(d);change(bad.pages[p.id].metadata);const output=mapPage({...row,published_content_json:JSON.stringify(bad)});assert.deepEqual(output.content.metadata.motionChains,{version:0});assert.doesNotMatch(JSON.stringify(output),/private-account-token/);
 }
});
