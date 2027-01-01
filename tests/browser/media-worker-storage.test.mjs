// Offline acceptance: actual Worker + native local D1/R2, with synthetic data only.
import assert from 'node:assert/strict';
import test from 'node:test';
import {createServer} from 'node:http';
import {readFile, stat} from 'node:fs/promises';
import {existsSync, readFileSync} from 'node:fs';
import {resolve, extname} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {Miniflare, convertV4MiniflareOptions} from 'miniflare';
import {chromium} from 'playwright';
import worker from '../../src/index.ts';
import {hashPassword, generateSalt, bytesToBase64} from '../../src/core/auth/password.ts';
import {createDocument,createNode,createPage,NODE_TYPES} from '../../public/editor-v2/core/schema.js';

const root=resolve(import.meta.dirname,'../..');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l5sAAAAASUVORK5CYII=','base64');
const wav=Buffer.alloc(44+4000);
wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);
wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);
wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);
// These tiny MP3/Vorbis samples are synthesized test tones (not third-party media).
const mp3=readFileSync(resolve(import.meta.dirname,'../fixtures/editor-sample.mp3'));
const ogg=readFileSync(resolve(import.meta.dirname,'../fixtures/editor-sample.ogg'));
// Reuse the repository's tiny, procedurally generated, known-playable VP9 fixture.
const webm=readFileSync(resolve(import.meta.dirname,'../fixtures/editor-sample.webm'));
const rive=readFileSync(resolve(import.meta.dirname,'../fixtures/rive/runtime-nested-inputs.riv'));
const digest=bytes=>createHash('sha256').update(Buffer.from(bytes)).digest('hex');

// Independent Miniflare stores and browser contexts keep each lifecycle
// reproducible on its own, including its cross-site negative checks.
async function mediaWorkspace(t){
 const cleanups=[];
 // Node test-context after hooks run in registration order, so keep dependent
 // resources in one stack and tear them down in reverse acquisition order.
 t.after(async()=>{
  const failures=[];
  for(const cleanup of cleanups.reverse())try{await cleanup()}catch(error){failures.push(error)}
  if(failures.length)throw new AggregateError(failures,'media storage fixture cleanup failed');
 });
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'',d1Databases:{DB:'media-acceptance-local'},r2Buckets:{MEDIA:'media-acceptance-local'}}));
 cleanups.push(()=>mf.dispose());
 const DB=await mf.getD1Database('DB'), MEDIA=await mf.getR2Bucket('MEDIA');
 // This committed evidence contains DDL only, not production business rows.
 const schema=JSON.parse(readFileSync(resolve(root,'docs/evidence/d1-ledger-postflight-2026-11-21.json'),'utf8')).result[0].results;
 for(const kind of ['table','index','trigger','view'])for(const row of schema.filter(x=>x.type===kind&&!x.name.startsWith('_cf_')))await DB.prepare(row.sql).run();
 const applyLocalMigration=async(file)=>{
  const statements=JSON.parse(execFileSync('python3',['-c',`import sqlite3,json,sys
from pathlib import Path
buffer=''; result=[]
for line in Path(sys.argv[1]).read_text().splitlines(True):
 buffer+=line
 if sqlite3.complete_statement(buffer): result.append(buffer); buffer=''
assert not buffer.strip()
print(json.dumps(result))`,resolve(root,'scripts/pending',file)],{cwd:root,encoding:'utf8'}));
  for(const sql of statements)await DB.prepare(sql).run();
 };
 await applyLocalMigration('media_retention_requests.sql');
 // The DDL-only November fixture predates the already deployed library schema.
 // Install its exact migrations exclusively in this synthetic Miniflare DB.
 for(const file of ['0075_admin_ui_preferences.sql','0034_editor_components_site_registry.sql','0066_editor_site_template_library.sql','0073_editor_component_revision_history.sql','0076_media_rights_metadata.sql','0077_media_rights_lifecycle.sql','0078_media_asset_caption.sql','0079_media_font_face_descriptors.sql']){
  await applyLocalMigration(file);
  await DB.prepare('INSERT INTO d1_migrations(name) VALUES(?)').bind(file).run();
 }
 const password=crypto.randomUUID(), salt=generateSalt();
 await DB.batch([
  DB.prepare("INSERT INTO sites(id,slug,name) VALUES('site-default','fixture','Isolated media fixture')"),
  DB.prepare("INSERT INTO sites(id,slug,name) VALUES('site-secondary','secondary-fixture','Secondary isolated media fixture')"),
  DB.prepare("INSERT INTO users(id,email,display_name,role,password_hash,password_salt) VALUES('fixture-user','media@example.invalid','Fixture','admin',?,?)").bind(await hashPassword(password,salt),bytesToBase64(salt)),
  DB.prepare("INSERT INTO site_memberships(site_id,user_id,role,status) VALUES('site-default','fixture-user','admin','active')"),
  DB.prepare("INSERT INTO site_domains(hostname,site_id,status,verified_at,verification_method) VALUES('127.0.0.1','site-default','verified','2026-01-01','fixture')"),
  DB.prepare("INSERT INTO site_domains(hostname,site_id,status,verified_at,verification_method) VALUES('secondary.fixture','site-secondary','verified','2026-01-01','fixture')")
 ]);
 const publicRoot=resolve(root,'public');
 const env={DB,MEDIA,SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',SITE_HOST_BINDINGS:JSON.stringify({'127.0.0.1':'site-default','secondary.fixture':'site-secondary'}),ASSETS:{async fetch(request){
  const file=resolve(publicRoot,'.'+new URL(request.url).pathname);
  if(!file.startsWith(publicRoot+'/'))return new Response('Not found',{status:404});
  try{if(!(await stat(file)).isFile())return new Response('Not found',{status:404});return new Response(await readFile(file),{headers:{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'})[extname(file)]||'application/octet-stream'}})}catch{return new Response('Not found',{status:404})}
 }}};
 const calls=[], pending=[];
 const server=createServer(async(req,res)=>{
  try{
   const bytes=[];for await(const part of req)bytes.push(part);
   const url='http://127.0.0.1:'+server.address().port+req.url;
   calls.push({method:req.method,path:new URL(url).pathname,query:new URL(url).search});
   const response=await worker.fetch(new Request(url,{method:req.method,headers:req.headers,...(['GET','HEAD'].includes(req.method)?{}:{body:Buffer.concat(bytes)})}),env,{waitUntil(p){pending.push(p)}});
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
  }catch{res.writeHead(500);res.end('Fixture request failed')}
 });
 await new Promise((resolve,reject)=>{
  server.once('error',reject);
  server.listen(0,'127.0.0.1',resolve);
 });
 cleanups.push(async()=>{await new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()));await Promise.all(pending)});
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 cleanups.push(()=>browser.close());
 const context=await browser.newContext({viewport:{width:390,height:900}}), page=await context.newPage();
 page.setDefaultTimeout(10000);
 const base='http://127.0.0.1:'+server.address().port;
 const login=await context.request.post(base+'/api/auth/login',{data:{email:'media@example.invalid',password}});
 assert.equal(login.status(),200,'actual password login must succeed');
 assert.equal((await login.json()).data.authenticated,true);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base+'/admin/media');
 const get=async query=>{const r=await context.request.get(base+'/api/admin/media'+query);assert.equal(r.status(),200);return (await r.json()).data};
 return {DB,MEDIA,env,pending,context,page,base,calls,errors,get};
}

async function seedForeignMedia({DB,MEDIA,context,page,base},expectedIds){
 // A verified second site owns real playable D1/R2 rows in this fixture. Its
 // files must not leak into either the primary Media Library or its Editor
 // asset picker, even though both requests share the same authenticated cookie.
 const foreignPlayableAssets=[];
 for(const fixture of [
  {name:'secondary-private-audio.wav',mimeType:'audio/wav',bytes:wav,type:NODE_TYPES.AUDIO},
  {name:'secondary-private-video.webm',mimeType:'video/webm',bytes:webm,type:NODE_TYPES.VIDEO}
 ]){
  const id=crypto.randomUUID(),extension=fixture.mimeType==='audio/wav'?'wav':'webm';
  const key=`sites/site-secondary/media/${id}.${extension}`;
  await MEDIA.put(key,fixture.bytes,{httpMetadata:{contentType:fixture.mimeType}});
  await DB.prepare('INSERT INTO media(id,site_id,object_key,original_name,mime_type,size_bytes,alt_text) VALUES(?,?,?,?,?,?,?)')
   .bind(id,'site-secondary',key,fixture.name,fixture.mimeType,fixture.bytes.length,'secondary-site private fixture').run();
  foreignPlayableAssets.push({...fixture,id});
  assert.equal((await context.request.get(base+'/api/admin/media?id='+id)).status(),404,
   'the primary site admin cannot privately fetch another site playable asset');
  assert.equal((await context.request.get(base+'/media/'+id)).status(),404,
   'another site playable asset remains unpublished and inaccessible');
 }
 // An empty DOM before the list response is not evidence of tenant isolation.
 const [listing]=await Promise.all([
  page.waitForResponse(response=>{
   const url=new URL(response.url());
   return response.request().method()==='GET'&&url.pathname==='/api/admin/media'&&url.searchParams.get('state')==='active';
  }),
  page.reload()
 ]);
 assert.equal(listing.status(),200);
 assert.deepEqual((await listing.json()).data.assets.map(asset=>asset.id).sort(),[...expectedIds].sort());
 await page.locator('#mediaListStatus').filter({hasText:/^(?:Nincs találat\.|\d+ médiafájl betöltve)/}).waitFor();
 assert.equal(await page.locator('#gallery .tile').count(),expectedIds.length);
 for(const foreign of foreignPlayableAssets)assert.equal(await page.locator('.tile').filter({hasText:foreign.name}).count(),0,
  'the real Media Library excludes playable files owned by the verified secondary site');
 return foreignPlayableAssets;
}

async function checkWorkspace({DB,errors,page}){
 assert.deepEqual((await DB.prepare('PRAGMA foreign_key_check').all()).results,[]);
 assert.equal(await DB.prepare('PRAGMA quick_check').first('quick_check'),'ok');
 assert.deepEqual(errors,[]);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'390px layout must not overflow');
}

test('real Worker TEN-10: self-service signup, two signed tenant sessions and reciprocal forged writes stay isolated',{timeout:180000},async t=>{
 const workspace=await mediaWorkspace(t),{DB,MEDIA,env,pending}=workspace;
 const origin='https://127.0.0.1';
 env.CREATOR_SIGNUP_ORIGIN=origin;env.CREATOR_TURNSTILE_KEY='ten10-local-fixture';
 env.CREATOR_TURNSTILE_SECRET=crypto.randomUUID();env.CREATOR_SIGNUP_LIMIT='2';
 const turnstile=t.mock.method(globalThis,'fetch',async(input,init)=>{
  assert.equal(String(input),'https://challenges.cloudflare.com/turnstile/v0/siteverify','only the isolated signup Turnstile request is mocked');
  assert.equal(init.body.get('secret'),env.CREATOR_TURNSTILE_SECRET);
  assert.equal(init.body.get('response'),'ten10-local-challenge');
  return Response.json({success:true,hostname:'127.0.0.1',action:'creator'});
 });
 const call=(path,{method='GET',cookie,body}={})=>worker.fetch(new Request(origin+path,{
  method,
  headers:{Origin:origin,...(body===undefined?{}:{'Content-Type':'application/json'}),...(cookie?{Cookie:cookie}:{})},
  ...(body===undefined?{}:{body:JSON.stringify(body)})
 }),env,{waitUntil(promise){pending.push(promise)}});
 const register=async(slug,name)=>{
  const response=await call('/creator/register',{method:'POST',body:{slug,name,email:`${slug}@example.test`,password:crypto.randomUUID(),challenge:'ten10-local-challenge'}});
  const responseBody=await response.text();
  assert.equal(response.status,200,`${slug} is provisioned through the real HTTPS Creator registration route: ${responseBody}`);
  assert.deepEqual(JSON.parse(responseBody),{ok:true,data:{slug}});
  const setCookie=response.headers.get('set-cookie')||'';
  const cookie=setCookie.split(';',1)[0];
  assert.match(cookie,new RegExp(`^__Host-creator=${slug}:[^;]+$`),`${slug} receives its real signed tenant session`);
  return {slug,name,cookie};
 };
 const tenants=[await register('ten10-alpha','TEN-10 Alpha'),await register('ten10-bravo','TEN-10 Bravo')];
 assert.equal(turnstile.mock.callCount(),2,'both independent registrations pass the isolated Turnstile verification');
 for(const tenant of tenants){
  const owner=await DB.prepare(`SELECT s.id AS siteId,u.id AS userId,m.role,m.status,u.is_active
   FROM sites s JOIN site_memberships m ON m.site_id=s.id JOIN users u ON u.id=m.user_id
   JOIN audit_log a ON a.entity_id=s.id AND a.user_id=u.id AND a.action='creator.register'
   WHERE s.slug=? AND s.id GLOB 'creator_*' AND s.status='active' LIMIT 1`).bind(tenant.slug).first();
  assert.ok(owner,`${tenant.slug} has the exact site/user/registration ownership chain created by signup`);
  assert.equal(owner.role,'admin');assert.equal(owner.status,'active');assert.equal(owner.is_active,1);
  const page=await DB.prepare('SELECT id FROM pages WHERE site_id=? AND slug=\'kezdolap\' AND archived_at IS NULL').bind(owner.siteId).first();
  assert.ok(page,`${tenant.slug} receives its own starter page from signup`);
  Object.assign(tenant,owner,{pageId:page.id});
  const read=await call(`/creator/${tenant.slug}/document?pageId=${tenant.pageId}`,{cookie:tenant.cookie});
  assert.equal(read.status,200,`${tenant.slug} reads its starter page through its issued session`);
  tenant.loaded=(await read.json()).data;
  assert.equal(tenant.loaded.ownerUserId,tenant.userId);
  assert.equal(tenant.loaded.page.id,tenant.pageId);
  assert.equal(tenant.loaded.page.version,1);
  assert.equal(tenant.loaded.page.isPublished,false);
 }
 const snapshot=async()=>({
  sites:(await DB.prepare("SELECT id,slug,name,status FROM sites WHERE id GLOB 'creator_*' ORDER BY id").all()).results,
  members:(await DB.prepare("SELECT site_id,user_id,role,status FROM site_memberships WHERE site_id IN (SELECT id FROM sites WHERE id GLOB 'creator_*') ORDER BY site_id,user_id").all()).results,
  users:(await DB.prepare("SELECT id,email,display_name,role,is_active FROM users WHERE id IN (SELECT user_id FROM site_memberships WHERE site_id IN (SELECT id FROM sites WHERE id GLOB 'creator_*')) ORDER BY id").all()).results,
  sessions:(await DB.prepare("SELECT id,user_id,expires_at FROM sessions WHERE user_id IN (SELECT user_id FROM site_memberships WHERE site_id IN (SELECT id FROM sites WHERE id GLOB 'creator_*')) ORDER BY user_id,id").all()).results,
  pages:(await DB.prepare('SELECT id,site_id,slug,title,content_json,published_content_json,published_revision_id,is_published,archived_at FROM pages ORDER BY id').all()).results,
  revisions:(await DB.prepare('SELECT id,page_id,version,document_json,created_by,note FROM editor_revisions ORDER BY page_id,version,id').all()).results,
  audits:(await DB.prepare('SELECT id,user_id,action,entity_type,entity_id,metadata_json FROM audit_log ORDER BY id').all()).results,
  objects:(await MEDIA.list()).objects.map(({key,size,etag})=>({key,size,etag})).sort((a,b)=>a.key.localeCompare(b.key))
 });
 for(const tenant of tenants){
  const document=structuredClone(tenant.loaded.page.document);
  const heading=Object.values(document.pages[tenant.pageId].nodes).find(node=>node.type==='heading');
  assert.ok(heading,`${tenant.slug} starter page has its authored heading`);
  heading.props.text=`${tenant.slug} private saved marker`;
  document.revision=tenant.loaded.page.version+1;
  document.pages[tenant.pageId].revision=tenant.loaded.page.version+1;
  tenant.savedDocument=document;
  tenant.marker=heading.props.text;
  const saved=await call(`/creator/${tenant.slug}/document?pageId=${tenant.pageId}`,{method:'POST',cookie:tenant.cookie,body:{
   pageId:tenant.pageId,expectedOwnerUserId:tenant.userId,expectedVersion:tenant.loaded.page.version,
   expectedLifecycleToken:tenant.loaded.page.lifecycleToken,document,publish:false
  }});
  assert.equal(saved.status,200,`${tenant.slug} saves its own page through the real scoped Worker route`);
  const result=(await saved.json()).data;assert.equal(result.published,false);assert.equal(result.version,2);
 }
 await Promise.all(pending);
 const afterOwnSaves=await snapshot();
 assert.equal(afterOwnSaves.sites.length,2);assert.equal(afterOwnSaves.members.length,2);assert.equal(afterOwnSaves.sessions.length,2);
 for(const tenant of tenants){
  const row=afterOwnSaves.pages.find(item=>item.id===tenant.pageId);
  assert.equal(row.site_id,tenant.siteId);
  assert.equal(row.is_published,0);assert.equal(row.published_content_json,null);assert.equal(row.published_revision_id,null,'Save never publishes either Creator page');
  assert.equal(JSON.parse(row.content_json).pages[tenant.pageId].nodes[Object.keys(JSON.parse(row.content_json).pages[tenant.pageId].nodes).find(id=>JSON.parse(row.content_json).pages[tenant.pageId].nodes[id].type==='heading')].props.text,tenant.marker);
  assert.equal(afterOwnSaves.revisions.filter(revision=>revision.page_id===tenant.pageId).length,2,'each own Save adds exactly one revision');
 }
 for(const [actor,target] of [[tenants[0],tenants[1]],[tenants[1],tenants[0]]]){
  const foreign=await call(`/creator/${actor.slug}/document?pageId=${target.pageId}`,{cookie:actor.cookie});
  assert.equal(foreign.status,404,`${actor.slug} cannot read ${target.slug} page through its own Creator route`);
  const foreignText=await foreign.text();assert.doesNotMatch(foreignText,new RegExp(target.marker));
  assert.deepEqual(await snapshot(),afterOwnSaves,'foreign GET preserves both tenants, sessions, drafts, publication state, revisions, audit rows and R2 inventory');
  const forged=await call(`/creator/${actor.slug}/document?pageId=${target.pageId}`,{method:'POST',cookie:actor.cookie,body:{
   pageId:target.pageId,expectedOwnerUserId:actor.userId,expectedVersion:2,
   expectedLifecycleToken:target.loaded.page.lifecycleToken,document:target.savedDocument,publish:false
  }});
  assert.equal(forged.status,404,`${actor.slug} cannot forge-save ${target.slug} page by supplying its page ID and document`);
  const forgedText=await forged.text();assert.doesNotMatch(forgedText,new RegExp(target.marker));
  assert.deepEqual(await snapshot(),afterOwnSaves,'reciprocal forged write preserves every D1 and R2 snapshot');
  const unknown=await call(`/creator/${actor.slug}/document?pageId=00000000-0000-4000-8000-000000000000`,{cookie:actor.cookie});
  assert.equal(unknown.status,404,`${actor.slug} cannot read an unknown page ID`);
  assert.doesNotMatch(await unknown.text(),/private saved marker/u);
  assert.deepEqual(await snapshot(),afterOwnSaves,'unknown page read leaves the full tenant snapshot unchanged');
  const unknownWrite=await call(`/creator/${actor.slug}/document?pageId=00000000-0000-4000-8000-000000000000`,{method:'POST',cookie:actor.cookie,body:{
   pageId:'00000000-0000-4000-8000-000000000000',expectedOwnerUserId:actor.userId,expectedVersion:2,
   expectedLifecycleToken:actor.loaded.page.lifecycleToken,document:actor.savedDocument,publish:false
  }});
  assert.equal(unknownWrite.status,404,`${actor.slug} cannot forge-save an unknown page ID`);
  assert.doesNotMatch(await unknownWrite.text(),/private saved marker/u);
  assert.deepEqual(await snapshot(),afterOwnSaves,'unknown page write leaves the full tenant snapshot unchanged');
 }
 assert.equal(turnstile.mock.callCount(),2,'Editor calls do not repeat or bypass registration verification');
 assert.deepEqual((await DB.prepare('PRAGMA foreign_key_check').all()).results,[]);
 assert.equal(await DB.prepare('PRAGMA quick_check').first('quick_check'),'ok');
 assert.deepEqual(workspace.errors,[]);
});

test('real Worker sanitizes uploaded SVG before storing or serving it',{timeout:90000},async t=>{
 const workspace=await mediaWorkspace(t);
 const {DB,MEDIA,context,page,base}=workspace;
 const svgSource='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><title>Éles ikon</title><path fill="#2563eb" d="M2 12 L22 12"/></svg>';
 await page.getByRole('tab',{name:/Feltöltés/u}).click();
 await page.locator('#imageInput').setInputFiles({name:'sanitized-icon.svg',mimeType:'image/svg+xml',buffer:Buffer.from(svgSource)});
 const svgUpload=page.waitForResponse(response=>response.url().includes('/api/admin/media?name=')&&response.request().method()==='POST');
 await page.getByRole('button',{name:'Feltöltés a médiatárba',exact:true}).click();
 const svgResponse=await svgUpload;assert.equal(svgResponse.status(),201,'the real Worker accepts a safe static SVG through the Media Library uploader');
 const svgAsset=(await svgResponse.json()).data;assert.equal(svgAsset.mimeType,'image/svg+xml');
 await page.getByRole('tab',{name:/Médiatár/u}).click();
 const svgTile=page.locator('.tile').filter({hasText:'sanitized-icon.svg'});await svgTile.waitFor();
 const svgRow=await DB.prepare('SELECT * FROM media WHERE id=?').bind(svgAsset.id).first();
 const canonicalSvg='<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><title>Éles ikon</title><path d="M2 12 L22 12" fill="#2563eb"/></svg>';
 assert.equal(new TextDecoder().decode(await(await MEDIA.get(svgRow.object_key)).arrayBuffer()),canonicalSvg,'the real R2 bucket stores the sanitized canonical bytes');
 const privateSvg=await context.request.get(base+'/api/admin/media?id='+svgAsset.id);
 assert.equal(privateSvg.status(),200);assert.equal(privateSvg.headers()['content-security-policy']?.includes("script-src 'none'"),true);
 assert.equal(await privateSvg.text(),canonicalSvg);
 assert.equal((await context.request.get(base+'/media/'+svgAsset.id)).status(),404,'a safe upload remains private until an explicit page Publish');
 const deniedSvg=await context.request.post(base+'/api/admin/media?name=unsafe.svg',{headers:{Origin:base,'Content-Type':'image/svg+xml'},data:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><script>alert(1)</script></svg>'});
 assert.equal(deniedSvg.status(),415,'the actual Worker rejects active SVG before any D1/R2 write');
 assert.equal((await DB.prepare('SELECT COUNT(*) n FROM media').first()).n,1,'rejected SVG creates no media record');
 assert.equal((await MEDIA.list()).objects.length,1,'rejected SVG creates no R2 object');
 await checkWorkspace(workspace);
});

test('real Admin Media dotLottie upload stores canonical JSON, deduplicates and rejects before D1/R2 writes',{timeout:90000},async t=>{
 const workspace=await mediaWorkspace(t),{DB,MEDIA,context,page,base}=workspace;
 const {dotLottieFixture,manifestFixture}=await import('../helpers/dotlottie-vector-fixture.mjs');
 const {originalVectorFixture}=await import('../helpers/lottie-vector-fixture.mjs');
 const name='admin-vector.lottie',buffer=dotLottieFixture();
 await page.getByRole('tab',{name:/Feltöltés/u}).click();
 assert.match(await page.locator('#imageInput').getAttribute('accept'),/\.lottie/);
 await page.locator('#imageInput').setInputFiles({name,mimeType:'application/zip',buffer});
 const [response]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/admin/media'&&r.request().method()==='POST'),page.getByRole('button',{name:'Feltöltés a médiatárba',exact:true}).click()]);
 assert.equal(response.status(),201,await response.text());const asset=(await response.json()).data;
 assert.equal(asset.mimeType,'application/json');
 await page.getByRole('tab',{name:/Médiatár/u}).click();await page.locator('.tile').filter({hasText:name}).waitFor();
 const row=await DB.prepare('SELECT * FROM media WHERE id=?').bind(asset.id).first();
 assert.equal(row.mime_type,'application/json');assert.deepEqual(JSON.parse(await (await MEDIA.get(row.object_key)).text()),originalVectorFixture());
 const privateFile=await context.request.get(base+'/api/admin/media?id='+asset.id);assert.equal(privateFile.status(),200);assert.equal(privateFile.headers()['content-type'],'application/json');
 assert.equal((await context.request.get(base+'/media/'+asset.id)).status(),404);
 const duplicate=await context.request.post(base+'/api/admin/media?name=vector.json',{headers:{Origin:base,'Content-Type':'application/json'},data:Buffer.from(JSON.stringify(originalVectorFixture()))});assert.equal(duplicate.status(),200);assert.equal((await duplicate.json()).data.id,asset.id);
 const rejected=await context.request.post(base+'/api/admin/media?name=unsafe.lottie',{headers:{Origin:base,'Content-Type':'application/zip+dotlottie'},data:dotLottieFixture({...manifestFixture(),themes:[{id:'forbidden'}]})});assert.equal(rejected.status(),415);
 assert.equal((await DB.prepare('SELECT COUNT(*) n FROM media').first()).n,1);assert.equal((await MEDIA.list()).objects.length,1);
 await checkWorkspace(workspace);
});

test('real Worker rejects invalid upload metadata and size without changing D1 or R2',{timeout:90000},async t=>{
 const workspace=await mediaWorkspace(t),{DB,MEDIA,context,base}=workspace;
 const accepted=await context.request.post(base+'/api/admin/media?name=baseline.png',{
  headers:{Origin:base,'Content-Type':'image/png'},data:png
 });
 assert.equal(accepted.status(),201,'a valid PNG establishes the positive stored baseline');
 const acceptedAsset=(await accepted.json()).data;
 const acceptedRow=await DB.prepare('SELECT * FROM media WHERE id=?').bind(acceptedAsset.id).first();
 assert.equal(acceptedRow.mime_type,'image/png');
 assert.equal(acceptedRow.size_bytes,png.length);
 const stored=await MEDIA.get(acceptedRow.object_key);
 assert.ok(stored,'the accepted baseline exists in the isolated R2 bucket');
 assert.equal(digest(await stored.arrayBuffer()),digest(png),'the accepted baseline retains the uploaded bytes');
 const snapshot=async()=>({
  rows:(await DB.prepare('SELECT * FROM media ORDER BY id').all()).results,
  objects:(await MEDIA.list()).objects.map(({key,size})=>({key,size})).sort((a,b)=>a.key.localeCompare(b.key))
 });
 const before=await snapshot();
 const missingName=await context.request.post(base+'/api/admin/media',{
  headers:{Origin:base,'Content-Type':'image/png'},data:png
 });
 assert.equal(missingName.status(),400,'a missing filename is rejected before storage');
 assert.deepEqual(await snapshot(),before,'missing-name rejection leaves all D1 media metadata and R2 keys unchanged');
 const mismatchedMime=await context.request.post(base+'/api/admin/media?name=mismatch.png',{
  headers:{Origin:base,'Content-Type':'image/jpeg'},data:png
 });
 assert.equal(mismatchedMime.status(),415,'a declared MIME that conflicts with the PNG signature is rejected');
 assert.deepEqual(await snapshot(),before,'MIME mismatch leaves all D1 media metadata and R2 keys unchanged');
 const oversized=await context.request.post(base+'/api/admin/media?name=oversized.png',{
  headers:{Origin:base,'Content-Type':'image/png'},data:Buffer.alloc(4*1024*1024+1,0x41)
 });
 assert.equal(oversized.status(),413,'an upload over the existing 4 MiB limit is rejected before storage');
 assert.deepEqual(await snapshot(),before,'oversize rejection leaves all D1 media metadata and R2 keys unchanged');
 await checkWorkspace(workspace);
});

test('real Worker rejects malformed media metadata without changing D1 or R2',{timeout:90000},async t=>{
 const workspace=await mediaWorkspace(t),{DB,MEDIA,context,base}=workspace;
 const accepted=await context.request.post(base+'/api/admin/media?name=metadata-baseline.png',{
  headers:{Origin:base,'Content-Type':'image/png'},data:png
 });
 assert.equal(accepted.status(),201,'a valid PNG establishes the positive stored baseline');
 const asset=(await accepted.json()).data;
 const snapshot=async()=>({
  rows:(await DB.prepare('SELECT * FROM media ORDER BY id').all()).results,
  objects:(await MEDIA.list()).objects.map(({key,size})=>({key,size})).sort((a,b)=>a.key.localeCompare(b.key))
 });
 const before=await snapshot();
 const invalidPatches=[
  [{rightsExpiresOn:'2027-02-29'},'INVALID_MEDIA_RIGHTS_EXPIRES_ON'],
  [{rightsConsentStatus:'unverified'},'INVALID_MEDIA_RIGHTS_CONSENT_STATUS'],
  [{sourceUrl:'javascript:alert(1)'},'INVALID_MEDIA_SOURCE_URL'],
  [{caption:'x'.repeat(501)},'INVALID_MEDIA_CAPTION']
 ];
 for(const [body,code] of invalidPatches){
  const response=await context.request.patch(base+'/api/admin/media?id='+encodeURIComponent(asset.id),{
   headers:{Origin:base,'Content-Type':'application/json'},data:JSON.stringify(body)
  });
  assert.equal(response.status(),400,code+' is rejected by the real Worker');
  assert.equal((await response.json()).error.code,code,'the error identifies the invalid metadata field');
  assert.deepEqual(await snapshot(),before,code+' rejection leaves all D1 metadata and R2 objects unchanged');
 }
 await checkWorkspace(workspace);
});

test('real Worker image upload, draft usage navigation, Publish and archive with local D1/R2',{timeout:240000},async t=>{
 const workspace=await mediaWorkspace(t);
 const {DB,MEDIA,env,pending,context,page,base,calls,errors,get}=workspace;
 await page.getByRole('tab',{name:/Feltöltés/u}).click();
 await page.locator('#imageInput').setInputFiles({name:'isolated-acceptance.png',mimeType:'image/png',buffer:png});
 await page.getByRole('button',{name:'Feltöltés a médiatárba',exact:true}).click();
 await page.getByText('A médiafájl sikeresen bekerült a privát médiatárba.',{exact:true}).waitFor();
 await page.getByRole('tab',{name:/Médiatár/u}).click();
 await page.locator('.tile img').waitFor();
 await page.waitForFunction(()=>{const image=document.querySelector('.tile img');return image?.complete&&image.naturalWidth===1});
 assert.equal((await DB.prepare('SELECT COUNT(*) n FROM media').first()).n,1);
 const row=await DB.prepare('SELECT * FROM media').first();
 assert.equal(digest(await (await MEDIA.get(row.object_key)).arrayBuffer()),digest(png));
 const scan=async(mode,state,checked)=>{
  await page.getByRole('tab',{name:/Tárolóellenőrzés/u}).click();
  const panel=page.locator('[data-audit-mode="'+mode+'"]');await panel.locator('[data-audit-start]').click();
  await page.waitForFunction(({mode,state})=>document.querySelector('[data-audit-mode="'+mode+'"]').dataset.state===state,{mode,state});
  assert.match(await panel.getByRole('status').textContent(),new RegExp(checked+' fájl ellenőrizve'));
  return panel;
 };
 await page.getByRole('tab',{name:/Tárolóellenőrzés/u}).click();
 await scan('missing','empty',1);await scan('orphan','empty',1);
 const snapshot=async()=>({rows:(await DB.prepare('SELECT * FROM media ORDER BY id').all()).results,retention:(await DB.prepare('SELECT * FROM media_retention_requests').all()).results,objects:(await MEDIA.list()).objects.map(x=>({key:x.key,size:x.size})),content:digest(await(await MEDIA.get(row.object_key)).arrayBuffer())});
 const before=await snapshot();
 await scan('missing','empty',1);await scan('orphan','empty',1);
 assert.deepEqual(await snapshot(),before,'read-only diagnostics preserve stored rows and bytes');
 await page.getByRole('tab',{name:/Feltöltés/u}).click();
 await page.locator('#imageInput').setInputFiles({name:'duplicate.png',mimeType:'image/png',buffer:png});
 const duplicateResponse=page.waitForResponse(r=>r.url().includes('/api/admin/media?name=')&&r.request().method()==='POST');
 await page.getByRole('button',{name:'Feltöltés a médiatárba',exact:true}).click();
 const duplicate=await(await duplicateResponse).json();assert.equal(duplicate.data.duplicate,true);assert.equal(duplicate.data.id,row.id);
 assert.deepEqual(await snapshot(),before,'duplicate upload must reuse one D1 row and one R2 object');
 await page.getByRole('tab',{name:/Médiatár/u}).click();
 await seedForeignMedia(workspace,[row.id]);
 // Reuse the uploaded R2 object in the real Editor over the same Worker,
 // authenticated session, isolated D1 and isolated R2 bindings.
 const pageId=crypto.randomUUID(),fixturePage=createPage({id:pageId,name:'Háttérkép lifecycle',slug:'background-asset-fixture'});
 const targetNode=createNode(NODE_TYPES.TEXT,{name:'Háttér tesztelem',parentId:fixturePage.rootId,props:{text:'Médiatár háttér'},style:{width:'320px',height:'160px'}});
 const ctaNode=createNode(NODE_TYPES.BUTTON,{name:'Publikált CTA',parentId:fixturePage.rootId,metadata:{contentVersion:1},props:{text:'Publikált CTA',href:'/p/fixture-target'}});
 fixturePage.nodes[targetNode.id]=targetNode;fixturePage.nodes[ctaNode.id]=ctaNode;fixturePage.nodes[fixturePage.rootId].children.push(targetNode.id,ctaNode.id);
 const document=createDocument(fixturePage,{modern:true});
 const created=await context.request.post(base+'/api/admin/pages',{data:{id:pageId,title:fixturePage.name,slug:fixturePage.slug,description:'',document}});
 assert.equal(created.status(),200,'an Admin page is created through the real Worker route');
 assert.ok((await (await context.request.get(base+'/api/admin/pages')).json()).data.some(item=>item.id===pageId),'the Worker lists the created Editor fixture');
 const editor=await context.newPage(),live=await context.newPage();
 for(const browserPage of [editor,live])browserPage.setDefaultTimeout(10000);
 await editor.setViewportSize({width:1280,height:900});
 editor.on('pageerror',e=>errors.push(e.message));live.on('pageerror',e=>errors.push(e.message));
 await editor.goto(base+'/admin/editor?pageId='+encodeURIComponent(pageId));
 const canvasNode=editor.locator(`.node[data-node-id="${targetNode.id}"]`);
 await canvasNode.waitFor();
 await canvasNode.click();
 if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();
 await editor.locator('.inspector-tabs button').first().click();
 const backgroundGroup=editor.locator('.inspector-group-title').filter({hasText:'Háttér'});
 if(await backgroundGroup.getAttribute('aria-expanded')==='false')await backgroundGroup.click();
 const backgroundField=editor.locator('.typed-inspector-field[data-property-id="background.image"]');
 await backgroundField.locator('.editor-media-picker').getByRole('button',{name:'Médiatár megnyitása'}).click();
 await backgroundField.locator('[role="region"][aria-label="Médiatár találatok"]').getByRole('button',{name:'isolated-acceptance.png kiválasztása'}).click();
 const canvasBackground=()=>editor.locator(`.node[data-node-id="${targetNode.id}"]`).evaluate(el=>getComputedStyle(el).backgroundImage);
 assert.ok((await canvasBackground()).includes(`/api/admin/media?id=${row.id}`),'the canvas previews the site-scoped asset through the authenticated Worker route');
 await editor.locator('#undo').click();assert.equal(await canvasBackground(),'none');
 await editor.locator('#redo').click();assert.ok((await canvasBackground()).includes(`/api/admin/media?id=${row.id}`));
 const save=async publish=>{
  await editor.locator(publish?'#publish':'#save').click();
  await editor.waitForFunction(pub=>document.querySelector('#saveStatus')?.textContent?.startsWith(pub?'Publikálva':'Mentve'),publish);
 };
 await save(false);
 const stored=(await DB.prepare('SELECT content_json FROM pages WHERE id=?').bind(pageId).first()).content_json;
 assert.equal(JSON.parse(stored).pages[pageId].nodes[targetNode.id].responsive.desktop.backgroundAssetId,row.id,'draft Save persists the asset ID through the real Editor route');
 assert.equal((await context.request.get(base+'/media/'+row.id)).status(),404,'an asset referenced only by a draft is not public');
 const draftUsage=await get('?usage='+row.id);
 assert.ok(draftUsage.references.some(ref=>ref.source==='draft'&&ref.path==='responsive.desktop.backgroundAssetId'),
  'the real Worker usage index identifies the saved-but-unpublished background as a draft reference');
 const beforeDraftArchive=await snapshot();
 const pageBeforeDraftArchive=await DB.prepare('SELECT content_json,published_content_json,published_revision_id,is_published FROM pages WHERE id=?').bind(pageId).first();
 const draftArchiveTile=page.locator('.tile').filter({hasText:'isolated-acceptance.png'});
 await draftArchiveTile.waitFor();
 const draftArchiveButton=draftArchiveTile.getByRole('button',{name:'Médiafájl archiválása',exact:true});
 const draftArchiveCallIndex=calls.length;
 await draftArchiveButton.click();
 assert.equal(calls.length,draftArchiveCallIndex,'the first draft-only archive click only arms confirmation');
 const draftArchiveResponse=page.waitForResponse(response=>{
  const url=new URL(response.url());
  return url.pathname==='/api/admin/media'&&url.searchParams.get('id')===row.id&&response.request().method()==='PATCH';
 });
 await draftArchiveTile.getByRole('button',{name:'Archiválás megerősítése',exact:true}).click();
 const rejectedDraftArchive=await draftArchiveResponse;
 assert.equal(rejectedDraftArchive.status(),409,'the real Worker refuses to archive an asset referenced only by the current saved draft');
 assert.equal((await rejectedDraftArchive.json()).error.code,'MEDIA_ASSET_IN_USE');
 await draftArchiveTile.getByText(/A médiafájlra oldal vagy korábbi verzió hivatkozik/).waitFor();
 assert.deepEqual(await snapshot(),beforeDraftArchive,'a draft-only archive rejection preserves the D1 media row, retention ledger and exact R2 bytes');
 assert.deepEqual(await DB.prepare('SELECT content_json,published_content_json,published_revision_id,is_published FROM pages WHERE id=?').bind(pageId).first(),
  pageBeforeDraftArchive,'a denied archive leaves both the saved draft and its published snapshot unchanged');
 assert.ok(calls.slice(draftArchiveCallIndex).some(call=>call.method==='GET'&&call.query.includes('usage='+row.id)),
  'the Media Library refreshes site-scoped usage after the Worker refuses the draft-only archive');
 const draftDialog=page.getByRole('dialog',{name:'Média használati helyei'});
 const draftLink=draftDialog.getByRole('link',{name:/^Piszkozat: .*responsive\.desktop\.backgroundAssetId$/});
 assert.equal(await draftLink.getAttribute('href'),'/admin/editor?pageId='+encodeURIComponent(pageId));
 const [draftResponse]=await Promise.all([
  page.waitForResponse(response=>{
   const url=new URL(response.url());
   return response.request().method()==='GET'&&url.pathname==='/api/admin/editor'&&url.searchParams.get('pageId')===pageId;
  },{timeout:30000}),
  draftLink.click()
 ]);
 assert.equal(draftResponse.status(),200);
 assert.equal((await draftResponse.json()).data.page.id,pageId);
 const linkedNode=page.locator(`.node[data-node-id="${targetNode.id}"]`);
 await linkedNode.waitFor();
 assert.equal(new URL(page.url()).searchParams.get('pageId'),pageId);
 assert.ok((await linkedNode.evaluate(el=>getComputedStyle(el).backgroundImage)).includes('/api/admin/media?id='+row.id),
  'the usage link opens the saved draft with its original private asset');
 assert.equal((await context.request.get(base+'/media/'+row.id)).status(),404,'opening a usage link cannot publish the asset');
 assert.deepEqual(await DB.prepare('SELECT content_json,published_content_json,published_revision_id,is_published FROM pages WHERE id=?').bind(pageId).first(),
  pageBeforeDraftArchive,'following the usage link changes neither draft nor publication');
 await page.goBack();
 await draftArchiveTile.waitFor();
 await editor.reload();await canvasNode.click();
 if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();
 assert.ok((await canvasBackground()).includes(`/api/admin/media?id=${row.id}`),'the draft asset remains after a real Editor reload');
 // The saved preview renders the private object in a real iframe. A public
 // reader must not gain access to the page snapshot or bytes by copying it.
 const [preview]=await Promise.all([context.waitForEvent('page'),editor.locator('#preview').click()]);
 try{
  preview.on('pageerror',error=>errors.push(error.message));
  const frame=preview.frameLocator('iframe.preview-viewport');
  const draftNode=frame.locator(`[data-node-id="${targetNode.id}"]`);
  await draftNode.waitFor({timeout:15000});
  assert.equal(new URL(preview.url()).searchParams.get('pageId'),pageId);
  assert.ok((await draftNode.evaluate(el=>getComputedStyle(el).backgroundImage)).includes('/api/admin/media?id='+row.id));
  const anonymous=await context.browser().newContext();
  try{
   const previewRequest=calls.findLast(call=>call.path==='/api/public/pages'&&new URLSearchParams(call.query).get('preview')==='1');
   assert.ok(previewRequest,'the renderer requested the saved draft through the Worker');
   const copied=await anonymous.request.get(base+previewRequest.path+previewRequest.query);
   assert.ok([401,403,404].includes(copied.status()),'a copied preview URL cannot grant access to the draft');
   assert.equal((await anonymous.request.get(base+'/media/'+row.id)).status(),404);
   assert.ok([401,403,404].includes((await anonymous.request.get(base+'/api/admin/media?id='+row.id)).status()));
  }finally{await anonymous.close()}
  assert.deepEqual(await DB.prepare('SELECT content_json,published_content_json,published_revision_id,is_published FROM pages WHERE id=?').bind(pageId).first(),
   pageBeforeDraftArchive,'preview leaves the draft and the current publication untouched');
 }finally{await preview.close()}
 await save(true);
 const pageBeforePublishedArchive=await DB.prepare('SELECT content_json,published_content_json,published_revision_id,is_published FROM pages WHERE id=?').bind(pageId).first();
 const beforePublishedArchive=await snapshot();
 const publishedBodyBeforeArchive=await context.request.get(base+'/media/'+row.id);
 assert.equal(publishedBodyBeforeArchive.status(),200,'explicit Publish makes the referenced image available before the archive attempt');
 const publishedBytesBeforeArchive=digest(await publishedBodyBeforeArchive.body());
 assert.equal(publishedBytesBeforeArchive,digest(png));
 const publishedArchiveTile=page.locator('.tile').filter({hasText:'isolated-acceptance.png'});
 await publishedArchiveTile.waitFor();
 const publishedArchiveButton=publishedArchiveTile.getByRole('button',{name:'Médiafájl archiválása',exact:true});
 const publishedArchiveCallIndex=calls.length;
 await publishedArchiveButton.click();
 assert.equal(calls.length,publishedArchiveCallIndex,'the first published-asset archive click only arms confirmation');
 const publishedArchiveResponse=page.waitForResponse(response=>{
  const url=new URL(response.url());
  return url.pathname==='/api/admin/media'&&url.searchParams.get('id')===row.id&&response.request().method()==='PATCH';
 });
 await publishedArchiveTile.getByRole('button',{name:'Archiválás megerősítése',exact:true}).click();
 assert.equal((await publishedArchiveResponse).status(),409,'the real Worker refuses to archive an asset referenced by the exact published page');
 await publishedArchiveTile.getByText(/A médiafájlra oldal vagy korábbi verzió hivatkozik/).waitFor();
 assert.deepEqual(await snapshot(),beforePublishedArchive,'published-use denial preserves the D1 media row, retention ledger and exact R2 bytes');
 assert.deepEqual(await DB.prepare('SELECT content_json,published_content_json,published_revision_id,is_published FROM pages WHERE id=?').bind(pageId).first(),
  pageBeforePublishedArchive,'published-use denial preserves the exact saved and published page bodies and revision pointer');
 const publishedBodyAfterArchive=await context.request.get(base+'/media/'+row.id);
 assert.equal(publishedBodyAfterArchive.status(),200,'the already-published media route remains available after archive denial');
 assert.equal(digest(await publishedBodyAfterArchive.body()),publishedBytesBeforeArchive,'the denied archive preserves the exact published R2 bytes');
 await page.getByRole('dialog',{name:'Média használati helyei'}).getByRole('button',{name:'Bezárás'}).click();
 const publicResponse=await context.request.get(base+'/media/'+row.id);
 assert.equal(publicResponse.status(),200,'explicit Publish activates the public asset route');
 const publishedBytes=await publicResponse.body();
 assert.equal(digest(publishedBytes),digest(png),'the Worker returns the exact uploaded bytes');
 const workerFetch=(url,init={})=>worker.fetch(new Request(url,init),env,{waitUntil(p){pending.push(p)}});
 const primaryPublishedBytes=digest(publishedBytes);
 const otherSitePublic=await workerFetch('http://secondary.fixture/media/'+row.id);
 assert.equal(otherSitePublic.status,404,'a verified second site cannot fetch an asset referenced only by the primary site');
 assert.notEqual(otherSitePublic.status,421,'the 404 proves secondary.fixture resolves to its independently seeded site');
 assert.notEqual(digest(await otherSitePublic.arrayBuffer()),digest(png),'cross-site denial never returns the primary site R2 bytes');
 const crossSiteCookie=(await context.cookies(base)).map(cookie=>cookie.name+'='+cookie.value).join('; ');
 const beforeCrossSiteAttempts=await snapshot();
 const crossSiteHeaders={cookie:crossSiteCookie,'content-type':'application/json'};
 for(const [method,path,body] of [
  ['GET','/api/admin/media?id='+encodeURIComponent(row.id)],
  ['GET','/api/admin/media?usage='+encodeURIComponent(row.id)],
  ['PATCH','/api/admin/media',{id:row.id,archived:true}],
  ['PATCH','/api/admin/media',{id:row.id,archived:false}]
 ]){
  const denied=await workerFetch('http://secondary.fixture'+path,{method,headers:crossSiteHeaders,...(body?{body:JSON.stringify(body)}:{})});
  assert.equal(denied.status,403,`${method} ${path} remains unavailable to the primary site's authenticated admin from another site`);
 }
 assert.deepEqual(await snapshot(),beforeCrossSiteAttempts,'cross-site admin reads and archive toggles do not mutate the primary D1/R2 fixture');
 const sameSiteStillServes=await context.request.get(base+'/media/'+row.id);
 assert.equal(sameSiteStillServes.status(),200,'site isolation does not disrupt the same-site published media route');
 assert.equal(digest(await sameSiteStillServes.body()),primaryPublishedBytes,'same-site delivery keeps the exact published bytes');
 const publicTrailingSlashResponse=await context.request.get(base+'/media/'+row.id+'/');
 assert.equal(publicTrailingSlashResponse.status(),200,'the actual Worker route preserves renderer-valid trailing-slash media URLs');
 assert.equal(digest(await publicTrailingSlashResponse.body()),digest(png),'the normalized Worker route returns the same exact uploaded bytes');
 await live.goto(base+'/p/'+fixturePage.slug);
 const publicNode=live.locator(`[data-node-id="${targetNode.id}"]`);await publicNode.waitFor();
 assert.ok((await publicNode.evaluate(el=>getComputedStyle(el).backgroundImage)).includes(`/media/${row.id}`),
  'the real public page renderer uses the published R2 asset route');
 const publicCta=live.locator(`[data-node-id="${ctaNode.id}"]`);await publicCta.waitFor();
 assert.equal(await publicCta.getAttribute('href'),'/p/fixture-target','the live snapshot contains the valid authored CTA');
 assert.equal((await publicCta.textContent()).trim(),'Publikált CTA');
 const usageAfterPublish=await get('?usage='+row.id);
 assert.equal(usageAfterPublish.complete,true);
 assert.ok(usageAfterPublish.references.some(ref=>ref.source==='published'&&ref.path==='responsive.desktop.backgroundAssetId'));
 await editor.locator('.inspector-tabs button').first().click();
 if(await backgroundGroup.getAttribute('aria-expanded')==='false')await backgroundGroup.click();
 const selectedBackground=editor.locator('.typed-inspector-field[data-property-id="background.image"]');
 await selectedBackground.locator('.editor-media-picker').getByRole('button',{name:'Kép eltávolítása',exact:true}).click();
 assert.equal(await canvasBackground(),'none');
 await save(false);
 assert.equal((await context.request.get(base+'/media/'+row.id)).status(),200,'draft removal retains the current published asset');
 await live.reload();assert.ok((await live.locator(`[data-node-id="${targetNode.id}"]`).evaluate(el=>getComputedStyle(el).backgroundImage)).includes(`/media/${row.id}`),
  'the published page remains unchanged after draft removal');
 await editor.reload();await canvasNode.click();assert.equal(await canvasBackground(),'none','draft removal remains after Editor reload');
 await save(true);
 assert.equal((await context.request.get(base+'/media/'+row.id)).status(),404,'Publish removal revokes public delivery when no published page references the asset');
 await live.reload();assert.equal(await live.locator(`[data-node-id="${targetNode.id}"]`).evaluate(el=>getComputedStyle(el).backgroundImage),'none',
  'the real public page reflects removal only after explicit Publish');
 const usageAfterRemoval=await get('?usage='+row.id);
 assert.equal(usageAfterRemoval.complete,true);
 assert.ok(usageAfterRemoval.references.some(ref=>ref.source==='revision'&&ref.path==='responsive.desktop.backgroundAssetId'),
  'historical revisions keep the asset in use after the published reference is removed');
 const archiveTile=page.locator('.tile').filter({hasText:'isolated-acceptance.png'});
 await archiveTile.waitFor();
 const archiveButton=archiveTile.getByRole('button',{name:'Médiafájl archiválása',exact:true});
 const beforeArchive=await snapshot(),archiveCallIndex=calls.length;
 await archiveButton.click();
 assert.equal(calls.length,archiveCallIndex,'the first archive click only arms confirmation');
 const archiveResponse=page.waitForResponse(response=>{
  const url=new URL(response.url());
  return url.pathname==='/api/admin/media'&&url.searchParams.get('id')===row.id&&response.request().method()==='PATCH';
 });
 await archiveTile.getByRole('button',{name:'Archiválás megerősítése',exact:true}).click();
 assert.equal((await archiveResponse).status(),409,'the real Worker rejects the archive while a historical revision references the asset');
 await archiveTile.getByText(/A médiafájlra oldal vagy korábbi verzió hivatkozik/).waitFor();
 const historyLinks=archiveTile.getByRole('link',{name:/Korábbi verzió/});
 await historyLinks.first().waitFor();
 assert.ok(await historyLinks.count()>=1,'the UI exposes the historical Editor revision that blocks archiving');
 const referenceIds=new Set(usageAfterRemoval.references.filter(ref=>ref.source==='revision'&&!ref.archived).map(ref=>ref.pageId));
 for(const href of await historyLinks.evaluateAll(links=>links.map(a=>a.href))){
  const url=new URL(href);assert.equal(url.origin,new URL(base).origin);assert.equal(url.pathname,'/admin/editor');assert.ok(referenceIds.has(url.searchParams.get('pageId')));
 }
 // Generic cross-module links must still be removed, even inside the usage dialog.
 await page.evaluate(()=>{for(const [id,href,parent] of [['probe-generic','/admin/editor?pageId=unrelated',document.querySelector('main')],['probe-invalid','/admin/editor',document.querySelector('dialog.v3-media-usage-dialog[open] .media-usage')],['probe-other','/admin/integrations',document.querySelector('dialog.v3-media-usage-dialog[open] .media-usage')]]){const a=document.createElement('a');a.id=id;a.href=href;a.textContent='Probe';parent.append(a);}});
 await page.waitForFunction(()=>!document.querySelector('#probe-generic,#probe-invalid,#probe-other'));
 assert.ok(await historyLinks.count()>=1,'generic navigation filtering preserves actual record references');
 await page.waitForFunction(()=>document.querySelector('.tile .media-usage')?.hidden===false,
  null,{timeout:10000});
 assert.deepEqual(await snapshot(),beforeArchive,'the real Media Library archive denial leaves D1 rows and R2 bytes unchanged');
 assert.ok(calls.some(call=>call.method==='GET'&&call.query.includes('usage='+row.id)),
  'the real Media Library has loaded the site-scoped usage report while the Worker refuses current-draft and historical archive attempts');
 await page.getByRole('dialog',{name:'Média használati helyei'}).getByRole('button',{name:'Bezárás'}).click();
 // An image with no draft, published, revision, or schedule references can
 // complete the positive archive/restore path through the real Media Library.
 // Seed only this synthetic site-owned fixture row/object in Miniflare so the
 // existing Editor asset remains covered by the historical-reference guard.
 const restoreId=crypto.randomUUID(),restoreKey=`sites/site-default/media/${restoreId}.png`;
 await MEDIA.put(restoreKey,png,{httpMetadata:{contentType:'image/png'}});
 await DB.prepare('INSERT INTO media(id,site_id,object_key,original_name,mime_type,size_bytes,alt_text) VALUES(?,?,?,?,?,?,?)')
  .bind(restoreId,'site-default',restoreKey,'archive-restore-acceptance.png','image/png',png.length,'site-owned archive fixture').run();
 const restoreRowBefore=await DB.prepare('SELECT * FROM media WHERE id=?').bind(restoreId).first();
 const restoreObjectBefore=await MEDIA.get(restoreKey);
 assert.ok(restoreRowBefore&&restoreObjectBefore,'the isolated site-owned image fixture exists before archive');
 assert.equal(restoreRowBefore.site_id,'site-default');
 const restoreBytesDigest=digest(await restoreObjectBefore.arrayBuffer());
 assert.equal(restoreBytesDigest,digest(png));
 const restoreTile=page.locator('.tile').filter({hasText:'archive-restore-acceptance.png'});
 await page.locator('#mediaState').selectOption('active');await restoreTile.waitFor();
 const unusedUsage=await get('?usage='+restoreId);
 assert.equal(unusedUsage.complete,true,'the real Worker completes the site-scoped usage scan before positive archive');
 assert.deepEqual(unusedUsage.references,[],'the fixture image has no draft, published, revision, or schedule references');
 // A saved library-only dependency must keep this otherwise-unused media
 // active. Use only a synthetic site-shared template in the isolated D1.
 const libraryId=crypto.randomUUID();
 await DB.prepare("INSERT INTO editor_templates(id,site_id,owner_user_id,visibility_scope,name,category,schema_version,template_json,created_by,updated_by) VALUES(?,'site-default','fixture-user','site','Médiafüggő tesztsablon','page',1,?,'fixture-user','fixture-user')")
  .bind(libraryId,JSON.stringify({document:{props:{assetId:restoreId}}})).run();
 const libraryUsage=await get('?usage='+restoreId);
 assert.deepEqual(libraryUsage.references,[{source:'template',libraryId,libraryName:'Médiafüggő tesztsablon',version:1,archived:false,candidate:true}]);
 await restoreTile.getByRole('button',{name:'Használati helyek',exact:true}).click();
 await restoreTile.getByText(/Mentett sablon v1: Médiafüggő tesztsablon · lehetséges médiafüggőség/).waitFor();
 await page.getByRole('dialog',{name:'Média használati helyei'}).getByRole('button',{name:'Bezárás'}).click();
 const deniedLibraryArchive=await context.request.patch(base+'/api/admin/media?id='+restoreId,{headers:{Origin:base},data:{archived:true}});
 assert.equal(deniedLibraryArchive.status(),409,'a real Worker library-only dependency blocks archive');
 assert.equal((await DB.prepare('SELECT archived_at FROM media WHERE id=?').bind(restoreId).first()).archived_at,null);
 // Remove only the synthetic dependency, leaving the fixture template active.
 await DB.prepare("UPDATE editor_templates SET template_json='{}' WHERE id=? AND site_id='site-default'").bind(libraryId).run();
 assert.deepEqual((await get('?usage='+restoreId)).references,[]);
 const restorePublicBefore=await context.request.get(base+'/media/'+restoreId);
 assert.equal(restorePublicBefore.status(),404,'an unreferenced site-owned image is not publicly served');
 const restoreArchiveButton=restoreTile.getByRole('button',{name:'Médiafájl archiválása',exact:true});
 const callsBeforeArming=calls.length;
 await restoreArchiveButton.click();
 assert.ok(calls.slice(callsBeforeArming).every(call=>call.method!=='PATCH'||!call.query.includes('id='+restoreId)),
  'the first archive click only arms confirmation; it does not mutate this media row');
 const restoreArchiveResponse=page.waitForResponse(response=>{
  const url=new URL(response.url());
  return url.pathname==='/api/admin/media'&&url.searchParams.get('id')===restoreId&&response.request().method()==='PATCH';
 });
 await restoreTile.getByRole('button',{name:'Archiválás megerősítése',exact:true}).click();
 assert.equal((await restoreArchiveResponse).status(),200,'the actual Worker archives a confirmed, unused site-owned image');
 await restoreTile.waitFor({state:'detached'});
 const archivedRow=await DB.prepare('SELECT * FROM media WHERE id=?').bind(restoreId).first();
 const archivedObject=await MEDIA.get(restoreKey);
 assert.equal(archivedRow.id,restoreId,'archive retains the original D1 media row and asset ID');
 assert.equal(archivedRow.site_id,'site-default');assert.ok(archivedRow.archived_at,'the same row records its archived state');
 assert.equal(archivedRow.object_key,restoreRowBefore.object_key);
 assert.ok(archivedObject,'archive retains the site-owned object in R2');
 assert.equal(digest(await archivedObject.arrayBuffer()),restoreBytesDigest,'archive retains the exact R2 image bytes');
 assert.equal((await DB.prepare('SELECT COUNT(*) n FROM media_retention_requests WHERE asset_id=?').bind(restoreId).first()).n,0,
  'archive does not create a destructive retention request');
 const archivedPreview=await context.request.get(base+'/api/admin/media?id='+restoreId);
 assert.equal(archivedPreview.status(),200,'the site admin can still verify retained bytes through the private preview while archived');
 assert.equal(digest(await archivedPreview.body()),restoreBytesDigest,'the archived private preview serves the exact retained bytes');
 assert.equal((await context.request.get(base+'/media/'+restoreId)).status(),404,'archiving does not publish an unreferenced image');
 const restoredPickerNode=editor.locator(`.node[data-node-id="${targetNode.id}"]`);
 await restoredPickerNode.evaluate(element=>element.click());
 if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();
 await editor.locator('.inspector-tabs button').first().click();
 if(await backgroundGroup.getAttribute('aria-expanded')==='false')await backgroundGroup.click();
 const restorePicker=editor.locator('.typed-inspector-field[data-property-id="background.image"] .editor-media-picker');
 await restorePicker.getByRole('button',{name:'Médiatár megnyitása'}).click();
 await restorePicker.getByRole('region',{name:'Médiatár találatok'}).waitFor();
 await editor.waitForFunction(()=>document.querySelector('.editor-media-current')?.getAttribute('aria-busy')==='false');
 assert.equal(await restorePicker.getByRole('button',{name:'archive-restore-acceptance.png kiválasztása'}).count(),0,
  'the real Inspector picker excludes a D1-archived asset even while the Admin Media Library lists archived rows');
 await page.locator('#mediaState').selectOption('archived');await restoreTile.waitFor();
 const restoreButton=restoreTile.getByRole('button',{name:'Médiafájl visszaállítása',exact:true});
 // R2 can become unavailable after an item was safely archived. Exercise the
 // real UI failure path using only the synthetic in-memory Miniflare object:
 // the failed restore must keep the same D1 row archived and leave the tile
 // repairable instead of optimistically removing it from the list.
 await MEDIA.delete(restoreKey);
 const missingRestoreResponse=page.waitForResponse(response=>{
  const url=new URL(response.url());
  return url.pathname==='/api/admin/media'&&url.searchParams.get('id')===restoreId&&response.request().method()==='PATCH';
 });
 await restoreButton.click();
 const missingRestore=await missingRestoreResponse;
 assert.equal(missingRestore.status(),409,'the UI surfaces the Worker refusal when an archived media object is missing');
 assert.equal((await missingRestore.json()).error.code,'MEDIA_OBJECT_MISSING');
 await restoreTile.waitFor({state:'attached'});
 await restoreTile.getByText('A tárolt médiafájl hiányzik. Nem lehet visszaállítani.',{exact:true}).waitFor();
 const stillArchived=await DB.prepare('SELECT * FROM media WHERE id=?').bind(restoreId).first();
 assert.ok(stillArchived.archived_at,'a failed UI restore cannot clear D1 archive state');
 assert.equal(await MEDIA.get(restoreKey),null,'the synthetic missing object remains absent after the failed restore');
 assert.equal((await DB.prepare('SELECT COUNT(*) n FROM media_retention_requests WHERE asset_id=?').bind(restoreId).first()).n,0,
  'a missing-object restore failure does not create a destructive retention request');
 assert.equal((await context.request.get(base+'/media/'+restoreId)).status(),404,
  'a failed restore never grants public access');
 await MEDIA.put(restoreKey,png,{httpMetadata:{contentType:'image/png'}});
 const restoreResponse=page.waitForResponse(response=>{
  const url=new URL(response.url());
  return url.pathname==='/api/admin/media'&&url.searchParams.get('id')===restoreId&&response.request().method()==='PATCH';
 });
 await restoreButton.click();
 assert.equal((await restoreResponse).status(),200,'the actual Worker restores the archived image after checking R2');
 await restoreTile.waitFor({state:'detached'});
 const restoredRow=await DB.prepare('SELECT * FROM media WHERE id=?').bind(restoreId).first();
 const restoredObject=await MEDIA.get(restoreKey);
 assert.equal(restoredRow.id,restoreId,'restore keeps the same media ID');
 assert.equal(restoredRow.site_id,'site-default');assert.equal(restoredRow.archived_at,null,'restore clears archive state on the existing row');
 assert.equal(restoredRow.object_key,restoreRowBefore.object_key,'restore preserves the original R2 key');
 assert.ok(restoredObject,'restore leaves the retained image object available');
 assert.equal(digest(await restoredObject.arrayBuffer()),restoreBytesDigest,'restore preserves the exact image bytes');
 await page.locator('#mediaState').selectOption('active');await restoreTile.waitFor();
 await restorePicker.getByRole('button',{name:'Médiatár bezárása'}).click();
 await restorePicker.getByRole('button',{name:'Médiatár megnyitása'}).click();
 await editor.waitForFunction(()=>document.querySelector('.editor-media-current')?.getAttribute('aria-busy')==='false');
 const restoredChoice=restorePicker.getByRole('button',{name:'archive-restore-acceptance.png kiválasztása',exact:true});
 await restoredChoice.waitFor();
 const editorContentBeforeRestoreSelection=(await DB.prepare('SELECT content_json,published_content_json,published_revision_id FROM pages WHERE id=?').bind(pageId).first());
 const publishedBackgroundBeforeRestore=await live.locator(`[data-node-id="${targetNode.id}"]`).evaluate(el=>getComputedStyle(el).backgroundImage);
 assert.equal(publishedBackgroundBeforeRestore,'none','the prior explicit Publish removed the original image before this restore lifecycle');
 await restoredChoice.click();
 assert.ok((await restoredPickerNode.evaluate(el=>getComputedStyle(el).backgroundImage)).includes('/api/admin/media?id='+restoreId),
  'the same restored media ID is selectable in the real Editor and previews privately on its Canvas');
 const editorContentAfterRestoreSelection=await DB.prepare('SELECT content_json,published_content_json,published_revision_id FROM pages WHERE id=?').bind(pageId).first();
 assert.deepEqual(editorContentAfterRestoreSelection,editorContentBeforeRestoreSelection,
  'selecting the restored media remains local until the user explicitly saves the draft');
 await save(false);
 const restoredDraft=await DB.prepare('SELECT content_json,published_content_json,published_revision_id,is_published FROM pages WHERE id=?').bind(pageId).first();
 assert.equal(JSON.parse(restoredDraft.content_json).pages[pageId].nodes[targetNode.id].responsive.desktop.backgroundAssetId,restoreId,
  'explicit Save persists the restored asset ID in the draft');
 assert.equal(restoredDraft.is_published,1,'draft Save keeps the existing page published');
 assert.equal(restoredDraft.published_content_json,editorContentBeforeRestoreSelection.published_content_json,
  'Save keeps the published snapshot separate from the restored asset draft');
 assert.equal(JSON.parse(restoredDraft.published_content_json).pages[pageId].nodes[targetNode.id].responsive.desktop.backgroundAssetId,'none',
  'the unchanged published snapshot still reflects the prior explicit image removal');
 assert.equal((await context.request.get(base+'/media/'+restoreId)).status(),404,
  'Save does not publish the restored asset');
 await live.reload();
 try{
  await live.waitForFunction(nodeId=>{
   const node=document.querySelector(`[data-node-id="${nodeId}"]`);
   return Boolean(node&&getComputedStyle(node).backgroundImage==='none');
  },targetNode.id,{timeout:15000});
 }catch(error){
  const state=await live.evaluate(nodeId=>{
   const node=document.querySelector(`[data-node-id="${nodeId}"]`);
   return {url:location.href,node:node?.outerHTML.slice(0,1000),background:node?getComputedStyle(node).backgroundImage:null};
  },targetNode.id);
  const publicResponse=await context.request.get(base+'/api/public/pages?slug=fixture'),publicPayload=await publicResponse.json();
  throw new Error(`Public Save isolation changed the previous no-background snapshot: ${JSON.stringify({state,publicStatus:publicResponse.status(),publishedAssetId:publicPayload.data?.content?.nodes?.[targetNode.id]?.responsive?.desktop?.backgroundAssetId})}`,{cause:error});
 }
 assert.equal(await live.locator(`[data-node-id="${targetNode.id}"]`).evaluate(el=>getComputedStyle(el).backgroundImage),'none',
  'the public page remains on its previous no-background snapshot after Save');
 await editor.reload();await restoredPickerNode.click();
 assert.ok((await restoredPickerNode.evaluate(el=>getComputedStyle(el).backgroundImage)).includes('/api/admin/media?id='+restoreId),
  'Editor reload restores the same saved restored-asset selection');
 const restoredPreview=await context.request.get(base+'/api/admin/media?id='+restoreId);
 assert.equal(restoredPreview.status(),200,'the restored image is available again through its authenticated private preview');
 assert.equal(digest(await restoredPreview.body()),restoreBytesDigest);
 assert.equal((await context.request.get(base+'/media/'+restoreId)).status(),404,
  'restore does not publish the image; public delivery still needs an explicit page Publish');
 await save(true);
 const restoredPublication=await DB.prepare('SELECT published_content_json,published_revision_id FROM pages WHERE id=?').bind(pageId).first();
 assert.equal(JSON.parse(restoredPublication.published_content_json).pages[pageId].nodes[targetNode.id].responsive.desktop.backgroundAssetId,restoreId,
  'the separate Publish moves the restored asset ID into the live snapshot');
 const restoredPublicResponse=await context.request.get(base+'/media/'+restoreId);
 assert.equal(restoredPublicResponse.status(),200,'the separate Publish grants public delivery to the restored asset');
 assert.equal(digest(await restoredPublicResponse.body()),restoreBytesDigest,'the published restored asset serves the exact retained bytes');
 await live.reload();
 assert.ok((await live.locator(`[data-node-id="${targetNode.id}"]`).evaluate(el=>getComputedStyle(el).backgroundImage)).includes('/media/'+restoreId),
  'the public page displays the restored asset only after the separate Publish');
 // A malformed persisted/API draft must remain repairable without bypassing the server Publish guard.
 const publicationBefore=await DB.prepare('SELECT content_json,published_content_json,published_revision_id,is_published FROM pages WHERE id=?').bind(pageId).first();
 assert.equal(publicationBefore.is_published,1);
 const invalidDraft=JSON.parse(publicationBefore.content_json);
 invalidDraft.pages[pageId].nodes[ctaNode.id].props.href={toString:null};
 const observedDraft=await context.request.get(base+'/api/admin/editor?pageId='+encodeURIComponent(pageId));
 assert.equal(observedDraft.status(),200,'the authenticated Editor returns the loaded page lifecycle token');
 const observedPage=(await observedDraft.json()).data.page;
 const revisionBefore=observedPage.version;
 const expectedLifecycleToken=observedPage.lifecycleToken;
 assert.equal(typeof expectedLifecycleToken,'string');assert.ok(expectedLifecycleToken.length>0);
 const invalidSave=await context.request.post(base+'/api/admin/editor?pageId='+encodeURIComponent(pageId),{data:{pageId,document:invalidDraft,publish:false,expectedVersion:revisionBefore,expectedLifecycleToken,expectedParentPageId:null,note:'invalid CTA draft regression'}});
 assert.equal(invalidSave.status(),200,'Save retains an invalid legacy/API draft without publishing it');
 const invalidSaveBody=await invalidSave.json();assert.equal(invalidSaveBody.data.published,false);
 const savedDraftRow=await DB.prepare('SELECT content_json,published_content_json,published_revision_id,is_published FROM pages WHERE id=?').bind(pageId).first();
 assert.deepEqual(JSON.parse(savedDraftRow.content_json).pages[pageId].nodes[ctaNode.id].props.href,{toString:null});
 assert.equal(savedDraftRow.published_content_json,publicationBefore.published_content_json,'draft Save preserves the published snapshot');
 assert.equal(savedDraftRow.published_revision_id,publicationBefore.published_revision_id);
 await editor.reload();
 await editor.waitForFunction(()=>{const button=document.querySelector('#publish');return button&&!button.disabled&&button.textContent?.trim()==='Újrapublikálás'});
 const malformedPublishCalls=calls.length;
 await editor.locator('#publish').click();
 await editor.waitForTimeout(250);
 const invalidPublishStatus=(await editor.locator('#saveStatus').textContent()||'').trim();
 assert.match(invalidPublishStatus,/Javítsd a jelzett mezőt|cél|hivatkoz/i,`the invalid CTA is blocked with guidance; got: ${invalidPublishStatus}`);
 assert.equal(calls.slice(malformedPublishCalls).filter(call=>call.path==='/api/admin/editor'&&call.method==='POST').length,0,'local Publish does not POST malformed CTA data');
 const observedMalformed=await context.request.get(base+'/api/admin/editor?pageId='+encodeURIComponent(pageId));
 assert.equal(observedMalformed.status(),200,'the authenticated Editor loads the persisted malformed draft and lifecycle token');
 const malformedPage=(await observedMalformed.json()).data.page;
 const revisionBeforeRejectedPublish=malformedPage.version;
 assert.equal(malformedPage.lifecycleToken,expectedLifecycleToken,'draft Save does not rotate the lifecycle token');
 const invalidPublish=await context.request.post(base+'/api/admin/editor?pageId='+encodeURIComponent(pageId),{data:{pageId,document:JSON.parse(savedDraftRow.content_json),publish:true,expectedVersion:revisionBeforeRejectedPublish,expectedLifecycleToken:malformedPage.lifecycleToken,expectedParentPageId:null,note:'invalid CTA publish regression'}});
 assert.equal(invalidPublish.status(),409,'the Worker independently rejects malformed authored content');
 assert.equal((await invalidPublish.json()).error.code,'INCOMPLETE_EDITOR_CONTENT');
 const afterRejectedPublish=await DB.prepare('SELECT content_json,published_content_json,published_revision_id,is_published FROM pages WHERE id=?').bind(pageId).first();
 assert.deepEqual(afterRejectedPublish,savedDraftRow,'rejected Publish performs no published-page mutation');
 assert.equal(Number((await DB.prepare('SELECT COALESCE(MAX(version),0) version FROM editor_revisions WHERE page_id=?').bind(pageId).first()).version),revisionBeforeRejectedPublish);
 await live.reload();
 const unchangedLiveCta=live.locator(`[data-node-id="${ctaNode.id}"]`);await unchangedLiveCta.waitFor();
 assert.equal(await unchangedLiveCta.getAttribute('href'),'/p/fixture-target','the valid prior CTA remains live');
 assert.deepEqual(errors,[],'malformed persisted CTA content does not crash the Editor or public renderer');
 await scan('missing','empty',2);assert.equal(digest(await(await MEDIA.get(row.object_key)).arrayBuffer()),digest(png),'archive preserves object bytes');
 const orphanKey='sites/site-default/media/isolated-orphan-fixture.png';await MEDIA.put(orphanKey,png);
 const orphanPanel=await scan('orphan','findings',3);assert.match(await orphanPanel.textContent(),/isolated-orphan-fixture/);
 const orphan=await get('?orphanAudit=1');assert.deepEqual(orphan.unregisteredCandidates,[orphanKey]);assert.equal(orphan.deletionAuthorized,false);
 // Remove only this in-memory fixture object, never a remote/production object.
 await MEDIA.delete(row.object_key);
 const missingPanel=await scan('missing','findings',2);assert.match(await missingPanel.textContent(),/isolated-acceptance\.png/);
 const missing=await get('?missingAudit=1');assert.equal(missing.missing[0].id,row.id);assert.equal(missing.missing[0].archived,false);assert.equal(missing.repairAuthorized,false);
 assert.equal((await DB.prepare('SELECT COUNT(*) n FROM media WHERE site_id=?').bind('site-default').first()).n,2,
  'diagnostics never remove either primary-site media registry entry');
 assert.equal((await DB.prepare('SELECT COUNT(*) n FROM media WHERE site_id=?').bind('site-secondary').first()).n,2,
  'primary-site diagnostics neither remove nor absorb the verified secondary-site media rows');
 assert.ok(await MEDIA.head(orphanKey),'diagnostics never delete the unregistered candidate');
 assert.equal((await DB.prepare('SELECT COUNT(*) n FROM media_retention_requests').first()).n,0);
 const requestIndex=calls.length;
 const retention=await get('?retentionStatus=1');
 assert.deepEqual(retention.requests,[],'retention status is read from the real Worker route');
 assert.ok(calls.slice(requestIndex).every(x=>x.method==='GET'),'status read has no write requests');
 await checkWorkspace(workspace);
});

test('real Worker audio and video upload, Save-reload-Publish and playback with local D1/R2',{timeout:240000},async t=>{
 const workspace=await mediaWorkspace(t);
 const {DB,MEDIA,context,page,base,errors,get}=workspace;
 const foreignPlayableAssets=await seedForeignMedia(workspace,[]);
 // D-06 plan coverage: the actual Media Library UI must persist supported
 // audio and video files to the same site-scoped D1/R2 pipeline. Before a
 // page explicitly publishes a reference, both stay private to the admin.
 const playableAssets=[];
 for(const fixture of [
  {name:'isolated-audio.wav',mimeType:'audio/wav',bytes:wav,icon:'🔊',label:'Hangfájl',type:NODE_TYPES.AUDIO},
  {name:'isolated-audio.mp3',mimeType:'audio/mpeg',bytes:mp3,icon:'🔊',label:'Hangfájl',type:NODE_TYPES.AUDIO},
  {name:'isolated-audio.ogg',mimeType:'audio/ogg',bytes:ogg,icon:'🔊',label:'Hangfájl',type:NODE_TYPES.AUDIO},
  {name:'isolated-video.webm',mimeType:'video/webm',bytes:webm,icon:'🎬',label:'Videófájl',type:NODE_TYPES.VIDEO}
 ]){
  await page.getByRole('tab',{name:/Feltöltés/u}).click();
  await page.locator('#imageInput').setInputFiles({name:fixture.name,mimeType:fixture.mimeType,buffer:fixture.bytes});
  const uploadResponse=page.waitForResponse(response=>{
   const url=new URL(response.url());
   return url.pathname==='/api/admin/media'&&response.request().method()==='POST';
  });
  await page.getByRole('button',{name:'Feltöltés a médiatárba',exact:true}).click();
  const uploadedResponse=await uploadResponse;
  assert.equal(uploadedResponse.status(),201,`${fixture.mimeType} upload reaches the real Worker from the Media Library UI`);
  const uploaded=(await uploadedResponse.json()).data;
  assert.equal(uploaded.mimeType,fixture.mimeType);
  await page.getByRole('tab',{name:/Médiatár/u}).click();
  const tile=page.locator('.tile').filter({hasText:fixture.name});
  await tile.waitFor();
  const mediaLink=tile.locator('a');
  assert.equal(await mediaLink.locator('img').count(),0,'playable files use a semantic media icon instead of an image preview');
  await mediaLink.getByLabel(fixture.label,{exact:true}).waitFor();
  assert.equal((await mediaLink.textContent()).trim(),fixture.icon);
  const row=await DB.prepare('SELECT * FROM media WHERE id=?').bind(uploaded.id).first();
  assert.equal(row.site_id,'site-default');assert.equal(row.mime_type,fixture.mimeType);
  assert.equal(row.size_bytes,fixture.bytes.length);
  assert.match(row.object_key,new RegExp('^sites/site-default/media/'));
  assert.equal(row.archived_at,null);
  const stored=await MEDIA.get(row.object_key);
  assert.ok(stored,'the accepted playable media object is present in the isolated R2 bucket');
  assert.equal(digest(await stored.arrayBuffer()),digest(fixture.bytes),'the R2 object retains the exact upload bytes');
  const privatePreview=await context.request.get(base+'/api/admin/media?id='+uploaded.id);
  assert.equal(privatePreview.status(),200,'site admin can preview the playable media privately');
  assert.equal(privatePreview.headers()['content-type'],fixture.mimeType);
  assert.equal(digest(await privatePreview.body()),digest(fixture.bytes));
  assert.equal((await context.request.get(base+'/media/'+uploaded.id)).status(),404,
   'uploaded audio/video remains private until a separate published page reference exists');
  playableAssets.push({...fixture,id:uploaded.id});
 }
 // The poster uses its own private image in this workspace.
 const posterId=crypto.randomUUID(),posterKey=`sites/site-default/media/${posterId}.png`;
 await MEDIA.put(posterKey,png,{httpMetadata:{contentType:'image/png'}});
 await DB.prepare('INSERT INTO media(id,site_id,object_key,original_name,mime_type,size_bytes,alt_text) VALUES(?,?,?,?,?,?,?)')
  .bind(posterId,'site-default',posterKey,'isolated-video-poster.png','image/png',png.length,'isolated video poster fixture').run();
 // Connect real uploads to the actual authored-content Inspector, then verify
 // background and archive lifecycle is tested in the image workspace.
 const playablePageId=crypto.randomUUID(),playableSlug='playable-media-'+crypto.randomUUID().replaceAll('-','');
 const playablePage=createPage({id:playablePageId,name:'Audio és videó lifecycle',slug:playableSlug});
 const playableNodes=new Map();
 for(const fixture of playableAssets){
  const props=fixture.type===NODE_TYPES.VIDEO
   ?{src:'',assetId:'',poster:'',posterAssetId:'',controls:true,loop:false,muted:true,autoplay:false}
   :{src:'',assetId:'',controls:true,loop:false};
  const node=createNode(fixture.type,{name:fixture.type===NODE_TYPES.VIDEO?'Publikált videó':'Publikált hang',parentId:playablePage.rootId,
   props,metadata:{contentVersion:1},style:{width:'320px',height:fixture.type===NODE_TYPES.VIDEO?'240px':'80px'}});
  playablePage.nodes[node.id]=node;playablePage.nodes[playablePage.rootId].children.push(node.id);playableNodes.set(fixture.mimeType,node);
 }
 const playableDocument=createDocument(playablePage,{modern:true});
 const playableCreated=await context.request.post(base+'/api/admin/pages',{data:{id:playablePageId,title:playablePage.name,slug:playablePage.slug,description:'',document:playableDocument}});
 assert.equal(playableCreated.status(),200,'the actual Worker accepts a fresh playable-media Editor draft');
 const playableEditor=await context.newPage(),playableLive=await context.newPage();
 // The isolated local Worker starts several module-backed Editor surfaces
 // during this end-to-end pass. Wait for the document before asserting the
 // functional controls below instead of timing out on noncritical load work.
 for(const browserPage of [playableEditor,playableLive])browserPage.setDefaultTimeout(30000);
 await playableLive.addInitScript(()=>{
  window.__mutedVideoAutoplayObserved=false;
  // The synthetic VP9 is intentionally short. Record its real autoplay `play`
  // event before navigation rather than racing its 800 ms completion below.
  document.addEventListener('play',event=>{
   const video=event.target;
   if(video instanceof HTMLVideoElement&&video.autoplay&&video.muted)window.__mutedVideoAutoplayObserved=true;
  },true);
 });
 playableEditor.on('pageerror',e=>errors.push(e.message));playableLive.on('pageerror',e=>errors.push(e.message));
 // A 720×450 CSS-pixel viewport is the repository's established effective
 // 200% zoom / short-desktop scenario (1440×900 physical baseline). Keep the
 // real authored media picker, poster, Save, reload, and Publish lifecycle in
 // this compact shell instead of testing ownership only at a roomy desktop.
 await playableEditor.setViewportSize({width:720,height:450});
 await playableEditor.goto(base+'/admin/editor?pageId='+encodeURIComponent(playablePageId));
 assert.equal(await playableEditor.evaluate(()=>[innerWidth,innerHeight].join('×')),'720×450',
  'the real media lifecycle runs at the established effective 200% zoom / short viewport');
 assert.ok(await playableEditor.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),
  'the real Editor shell and Inspector do not introduce horizontal page overflow at the compact viewport');
 const selectPlayable=async node=>{
  // Use the same delegated node-selection event as the existing Chromium
  // Editor tests; native media controls and canvas overlays can intercept a
  // pointer click even though the persisted node and Inspector are healthy.
  await playableEditor.locator(`.node[data-node-id="${node.id}"]`).evaluate(element=>element.click());
  if(await playableEditor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await playableEditor.locator('#openInspector').click();
  await playableEditor.locator('.inspector-tabs button').nth(1).click();
 };
 for(const fixture of playableAssets){
  const node=playableNodes.get(fixture.mimeType),canvas=playableEditor.locator(`.node[data-node-id="${node.id}"]`);
  await selectPlayable(node);
  const sourceField=playableEditor.locator('#inspectorBody [data-content-key="assetId"]');
  const picker=sourceField.locator('.editor-media-picker');
  const openPicker=picker.getByRole('button',{name:'Médiatár megnyitása'});
  const pickerButtonBox=await openPicker.boundingBox();
  assert.ok(pickerButtonBox?.height>=44,
   'the real authored-media picker retains the minimum touch target at the compact viewport');
  await openPicker.click();
  const choices=picker.getByRole('region',{name:'Médiatár találatok'});
  const foreign=foreignPlayableAssets.find(asset=>asset.type===fixture.type);
  assert.ok(foreign,'the fixture includes a same-type foreign playable asset for each Editor picker check');
  assert.equal(await choices.getByRole('button',{name:foreign.name+' kiválasztása',exact:true}).count(),0,
   'the real Editor asset picker excludes a same-type playable asset owned by another site');
  await choices.getByRole('button',{name:fixture.name+' kiválasztása'}).click();
  const media=canvas.locator(fixture.type===NODE_TYPES.VIDEO?'video':'audio');
  assert.equal(await media.getAttribute('src'),'/api/admin/media?id='+fixture.id,
   `${fixture.mimeType} selection changes the authored Canvas to the authenticated private asset URL`);
  if(fixture.type===NODE_TYPES.VIDEO){
   const posterField=playableEditor.locator('#inspectorBody [data-content-key="posterAssetId"]');
   const posterPicker=posterField.locator('.editor-media-picker');
   await posterPicker.getByRole('button',{name:'Médiatár megnyitása'}).click();
   const posterChoices=posterPicker.getByRole('region',{name:'Médiatár találatok'});
   await posterChoices.getByRole('button',{name:'isolated-video-poster.png kiválasztása',exact:true}).click();
   assert.equal(await posterPicker.getByRole('button',{name:'isolated-video.webm kiválasztása',exact:true}).count(),0,
    'the video poster picker excludes playable video uploads and offers only image assets');
   assert.equal(await media.getAttribute('poster'),'/api/admin/media?id='+posterId,
    'a site-owned image selection previews privately as the authored video poster');
   const unsaved=JSON.parse((await DB.prepare('SELECT content_json FROM pages WHERE id=?').bind(playablePageId).first()).content_json)
    .pages[playablePageId].nodes[node.id].props;
   assert.equal(unsaved.assetId,'','choosing a video source remains a local Editor edit until Save');
   assert.equal(unsaved.posterAssetId,'','choosing its image poster also remains local until Save');
   assert.equal((await context.request.get(base+'/media/'+posterId)).status(),404,
    'the private poster preview does not grant public delivery before Publish');
   // Controls-free video is only valid as a muted autoplay background. Configure
   // that real authored-content Inspector state, while keeping the Canvas
   // preview non-autoplaying until the separate public renderer is reached.
   const autoplay=playableEditor.locator('#inspectorBody [data-content-key="autoplay"] input[type="checkbox"]');
   const muted=playableEditor.locator('#inspectorBody [data-content-key="muted"] input[type="checkbox"]');
   const controls=playableEditor.locator('#inspectorBody [data-content-key="controls"] input[type="checkbox"]');
   await autoplay.check();
   await controls.uncheck();
   assert.equal(await autoplay.isChecked(),true,'the authored video Inspector keeps the explicit autoplay choice');
   assert.equal(await muted.isChecked(),true,'controls-free video remains explicitly muted');
   assert.equal(await controls.isChecked(),false,'the authored video can hide controls only in its muted-autoplay mode');
   assert.equal(await media.getAttribute('muted'),'','the Editor Canvas preserves the muted preview contract');
   assert.equal(await media.getAttribute('controls'),'','the Editor Canvas keeps native controls available while the published background mode remains controls-free');
   assert.equal(await media.getAttribute('autoplay'),null,'the Editor Canvas never starts authored autoplay inside the Editor');
  }else{
   const loop=playableEditor.locator('#inspectorBody [data-content-key="loop"] input[type="checkbox"]');
   await loop.check();
   assert.equal(await loop.isChecked(),true,'the real audio Inspector enables repeat playback');
   assert.equal(await media.getAttribute('loop'),'','audio repeat updates the Canvas immediately');
   assert.equal(JSON.parse((await DB.prepare('SELECT content_json FROM pages WHERE id=?').bind(playablePageId).first()).content_json)
    .pages[playablePageId].nodes[node.id].props.loop,false,
    'audio loop remains a private Editor edit until the explicit draft Save');
  }
  assert.equal(JSON.parse((await DB.prepare('SELECT content_json FROM pages WHERE id=?').bind(playablePageId).first()).content_json)
   .pages[playablePageId].nodes[node.id].props.assetId,'',
   'choosing a playable asset remains local until the user explicitly saves the draft');
 }
 const savePlayable=async publish=>{
  await playableEditor.locator(publish?'#publish':'#save').click();
  await playableEditor.waitForFunction(pub=>document.querySelector('#saveStatus')?.textContent?.startsWith(pub?'Publikálva':'Mentve'),publish);
 };
 await savePlayable(false);
 for(const fixture of playableAssets){
  const node=playableNodes.get(fixture.mimeType),saved=(await DB.prepare('SELECT content_json FROM pages WHERE id=?').bind(playablePageId).first()).content_json;
  assert.equal(JSON.parse(saved).pages[playablePageId].nodes[node.id].props.assetId,fixture.id,
   'draft Save persists the exact site-scoped playable media ID');
  assert.equal((await context.request.get(base+'/media/'+fixture.id)).status(),404,
   'draft Save does not publish a playable media object');
 }
 const savedVideoDraft=JSON.parse((await DB.prepare('SELECT content_json FROM pages WHERE id=?').bind(playablePageId).first()).content_json)
  .pages[playablePageId].nodes[playableNodes.get('video/webm').id].props;
 assert.equal(savedVideoDraft.posterAssetId,posterId,'draft Save persists the independent site-scoped poster image ID');
 assert.equal(savedVideoDraft.controls,false,'draft Save persists the controls-free video mode');
 assert.equal(savedVideoDraft.muted,true,'draft Save persists the required muted autoplay state');
 assert.equal(savedVideoDraft.autoplay,true,'draft Save persists the authored autoplay state');
 const savedAudioDraft=JSON.parse((await DB.prepare('SELECT content_json FROM pages WHERE id=?').bind(playablePageId).first()).content_json)
  .pages[playablePageId].nodes[playableNodes.get('audio/wav').id].props;
 assert.equal(savedAudioDraft.loop,true,'draft Save persists the authored audio repeat setting');
 assert.equal(savedAudioDraft.controls,true,'draft Save preserves accessible native audio controls');
 assert.ok((await get('?usage='+posterId)).references.some(ref=>ref.source==='draft'&&ref.path.includes('posterAssetId')),
  'the Worker usage index identifies the video poster as a draft-only image reference');
 assert.equal((await context.request.get(base+'/media/'+posterId)).status(),404,
  'saving a video poster reference does not publish its image');
 await playableEditor.reload();
 for(const fixture of playableAssets){
  const node=playableNodes.get(fixture.mimeType),canvas=playableEditor.locator(`.node[data-node-id="${node.id}"]`);
  await selectPlayable(node);
  const picker=playableEditor.locator('#inspectorBody [data-content-key="assetId"] .editor-media-picker');
  try{await picker.locator('.editor-media-selected').waitFor({timeout:4000})}
  catch(error){
   const persisted=(await DB.prepare('SELECT content_json FROM pages WHERE id=?').bind(playablePageId).first()).content_json;
   const savedId=JSON.parse(persisted).pages[playablePageId].nodes[node.id].props.assetId;
   const inspector=(await playableEditor.locator('#inspectorBody').innerText()).replace(/\s+/g,' ').slice(0,1000);
   const canvasMarkup=(await canvas.innerHTML()).slice(0,700);
   throw new Error(`Reload did not restore the ${fixture.mimeType} picker selection; saved asset=${savedId}; inspector=${inspector}; canvas=${canvasMarkup}`,{cause:error});
  }
  assert.equal(await picker.locator('.editor-media-selected').getAttribute('aria-label'),fixture.label==='Videófájl'?'Kiválasztott videó':'Kiválasztott hang',
   'Editor reload restores an accessible playable-asset selection');
  assert.equal(await canvas.locator(fixture.type===NODE_TYPES.VIDEO?'video':'audio').getAttribute('src'),
   '/api/admin/media?id='+fixture.id,'Editor reload restores the private preview source');
  if(fixture.type===NODE_TYPES.AUDIO){
   assert.equal(await playableEditor.locator('#inspectorBody [data-content-key="loop"] input[type="checkbox"]').isChecked(),true,
    'Editor reload restores the authored audio repeat setting');
   assert.equal(await canvas.locator('audio').getAttribute('loop'),'',
    'Editor reload preserves repeat playback in the private Canvas preview');
  }
  if(fixture.type===NODE_TYPES.VIDEO){
   const posterPicker=playableEditor.locator('#inspectorBody [data-content-key="posterAssetId"] .editor-media-picker');
   await posterPicker.locator('.editor-media-selected').waitFor();
   const posterPreview=await context.request.get(base+'/api/admin/media?id='+posterId);
   assert.equal(posterPreview.status(),200,'the saved site-owned poster remains privately readable after Editor reload');
   assert.equal(digest(await posterPreview.body()),digest(png),'the reloaded private poster preview preserves the exact uploaded image bytes');
   assert.equal(await posterPicker.locator('.editor-media-selected').getAttribute('alt'),'Kiválasztott kép',
    'Editor reload restores the selected site-owned poster image');
   assert.equal(await playableEditor.locator('#inspectorBody [data-content-key="autoplay"] input[type="checkbox"]').isChecked(),true,
    'Editor reload restores the authored autoplay setting');
   assert.equal(await playableEditor.locator('#inspectorBody [data-content-key="muted"] input[type="checkbox"]').isChecked(),true,
    'Editor reload restores the required muted state');
   assert.equal(await playableEditor.locator('#inspectorBody [data-content-key="controls"] input[type="checkbox"]').isChecked(),false,
    'Editor reload restores the controls-free mode');
   assert.equal(await canvas.locator('video').getAttribute('poster'),'/api/admin/media?id='+posterId,
    'Editor reload keeps the poster on the authenticated private preview route');
   assert.equal(await canvas.locator('video').getAttribute('autoplay'),null,
    'a reloaded Editor draft still does not autoplay inside the design surface');
  }
 }
 await savePlayable(true);
 await playableLive.goto(base+'/p/'+playableSlug);
 for(const fixture of playableAssets){
  const node=playableNodes.get(fixture.mimeType),publicMedia=await context.request.get(base+'/media/'+fixture.id);
  assert.equal(publicMedia.status(),200,'only the explicit separate Publish activates public delivery');
  assert.equal(publicMedia.headers()['content-type'],fixture.mimeType,'published playable media keeps its validated MIME type');
  assert.equal(digest(await publicMedia.body()),digest(fixture.bytes),'published R2 delivery preserves the exact uploaded playable bytes');
  const media=playableLive.locator(`[data-node-id="${node.id}"]`).locator(fixture.type===NODE_TYPES.VIDEO?'video':'audio');
  await media.waitFor();
  assert.equal(await media.getAttribute('src'),'/media/'+fixture.id,'the public renderer uses only the public media route');
  if(fixture.type===NODE_TYPES.VIDEO){
   const posterResponse=await context.request.get(base+'/media/'+posterId);
   assert.equal(posterResponse.status(),200,'the separate Publish grants public delivery to the referenced video poster');
   assert.equal(posterResponse.headers()['content-type'],'image/png','the published poster preserves its validated image MIME type');
   assert.equal(digest(await posterResponse.body()),digest(png),'published poster delivery preserves the exact uploaded D1/R2-linked image bytes');
   assert.equal(await media.getAttribute('poster'),'/media/'+posterId,'the public video uses the published poster route, not the private Admin preview');
   assert.equal(await media.getAttribute('autoplay'),'','the separate Publish renders the authored autoplay attribute publicly');
   assert.equal(await media.getAttribute('muted'),'','public autoplay is muted');
   assert.equal(await media.getAttribute('controls'),null,'the published background video remains controls-free');
   await playableLive.waitForFunction(()=>window.__mutedVideoAutoplayObserved===true,null,{timeout:8000});
   const autoplayState=await media.evaluate(element=>({autoplay:element.autoplay,muted:element.muted,controls:element.controls}));
   assert.deepEqual(autoplayState,{autoplay:true,muted:true,controls:false},
    'the published muted video has the expected background attributes');
   assert.ok((await get('?usage='+posterId)).references.some(ref=>ref.source==='published'&&ref.path.includes('posterAssetId')),
    'the Worker usage index identifies the published video poster reference');
  }else{
   assert.equal(await media.getAttribute('controls'),'','the published audio keeps native playback controls');
   assert.equal(await media.getAttribute('loop'),'','the separate Publish exposes the authored repeat setting');
   assert.equal(await media.getAttribute('autoplay'),null,'the audio repeat setting does not implicitly enable autoplay');
  }
  const playback=await media.evaluate(async element=>{
   if(element.readyState<1)await new Promise((resolve,reject)=>{element.addEventListener('loadedmetadata',resolve,{once:true});element.addEventListener('error',reject,{once:true})});
   element.muted=true;await element.play();
   if(element instanceof HTMLAudioElement&&element.loop)await new Promise(resolve=>setTimeout(resolve,Math.min(600,Math.max(300,element.duration*2500))));
   const result={playing:!element.paused,duration:element.duration,readyState:element.readyState,loop:element.loop,ended:element.ended};
   element.pause();
   return {...result,pausedAfterManualStop:element.paused};
  });
  assert.equal(playback.playing,true,`${fixture.mimeType} remains playable after publication`);
  assert.ok(playback.duration>0);assert.ok(playback.readyState>=2);
  assert.equal(playback.pausedAfterManualStop,true,`${fixture.mimeType} can be manually stopped after publication`);
  if(fixture.type===NODE_TYPES.AUDIO){
   assert.equal(playback.loop,true,'public audio retains the authored loop property');
   assert.equal(playback.ended,false,'the published audio continues playing after more than one track duration');
  }
 }
 await checkWorkspace(workspace);
 await page.screenshot({path:'/tmp/media-worker-storage-390.png',fullPage:true});
});

test('real Worker Rive Media Library and Editor picker exclude another site through Save, reload, and separate Publish',{timeout:240000},async t=>{
 const workspace=await mediaWorkspace(t);
 const {DB,MEDIA,context,page,base,errors}=workspace;
 const foreignId=crypto.randomUUID(),foreignKey=`sites/site-secondary/media/${foreignId}.riv`;
 await MEDIA.put(foreignKey,rive,{httpMetadata:{contentType:'application/octet-stream'}});
 await DB.prepare('INSERT INTO media(id,site_id,object_key,original_name,mime_type,size_bytes,alt_text) VALUES(?,?,?,?,?,?,?)')
  .bind(foreignId,'site-secondary',foreignKey,'secondary-private-animation.riv','application/octet-stream',rive.length,'foreign private Rive fixture').run();
 const asset=crypto.randomUUID(),assetKey=`sites/site-default/media/${asset}.riv`;
 await MEDIA.put(assetKey,rive,{httpMetadata:{contentType:'application/octet-stream'}});
 await DB.prepare('INSERT INTO media(id,site_id,object_key,original_name,mime_type,size_bytes,alt_text) VALUES(?,?,?,?,?,?,?)')
  .bind(asset,'site-default',assetKey,'tenant-rive.riv','application/octet-stream',rive.length,'site-owned Rive fixture').run();
 assert.equal((await context.request.get(base+'/api/admin/media?id='+foreignId)).status(),404,
  'the signed-in primary site cannot privately read the secondary site Rive asset');
 assert.equal((await context.request.get(base+'/media/'+foreignId)).status(),404,
  'the secondary site Rive asset remains private before its own publication');

 const pageId=crypto.randomUUID(),slug='rive-tenant-'+crypto.randomUUID().replaceAll('-','');
 const draft=createPage({id:pageId,name:'Rive tenant lifecycle',slug});
 const node=createNode(NODE_TYPES.RIVE,{name:'Interaktív animáció',parentId:draft.rootId,
  props:{assetId:'',stateMachine:'NestedInputs',ariaLabel:'Tenant próba animáció',frameRatio:'portrait'},
  metadata:{contentVersion:1},style:{width:'320px',height:'420px'}});
 draft.nodes[node.id]=node;draft.nodes[draft.rootId].children.push(node.id);
 const created=await context.request.post(base+'/api/admin/pages',{data:{id:pageId,title:draft.name,slug,description:'',document:createDocument(draft,{modern:true})}});
 assert.equal(created.status(),200,'the real Worker accepts a draft-only page for the Rive lifecycle');

 const editor=await context.newPage();editor.setDefaultTimeout(30000);editor.on('pageerror',error=>errors.push(error.message));
 await editor.setViewportSize({width:720,height:450});
 await editor.goto(base+'/admin/editor?pageId='+encodeURIComponent(pageId));
 await editor.locator(`.node[data-node-id="${node.id}"]`).evaluate(element=>element.click());
 if(await editor.locator('#rightDock').evaluate(element=>element.classList.contains('closed')))await editor.locator('#openInspector').click();
 await editor.locator('.inspector-tabs button').nth(1).click();
 const picker=editor.locator('#inspectorBody [data-content-key="assetId"] .editor-media-picker');
 await picker.getByRole('button',{name:'Médiatár megnyitása'}).click();
 const choices=picker.getByRole('region',{name:'Médiatár találatok'});
 assert.equal(await choices.getByRole('button',{name:'secondary-private-animation.riv kiválasztása',exact:true}).count(),0,
  'the actual Editor picker omits a same-type Rive asset owned by the secondary site');
 await choices.getByRole('button',{name:'tenant-rive.riv kiválasztása',exact:true}).click();
 const canvas=editor.locator(`.node[data-node-id="${node.id}"] .creator-rive`);
 assert.equal(await canvas.getAttribute('data-rive-asset-id'),asset,'selecting the own Media Library row updates only the Rive draft Canvas');
 assert.equal(await canvas.getAttribute('data-rive-machine'),'NestedInputs');
 assert.equal(await canvas.getAttribute('data-rive-ratio'),'portrait');
 assert.equal(JSON.parse((await DB.prepare('SELECT content_json FROM pages WHERE id=?').bind(pageId).first()).content_json).pages[pageId].nodes[node.id].props.assetId,'',
  'the local Inspector selection is not persisted before explicit Save');
 await editor.locator('#save').click();
 await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
 const saved=JSON.parse((await DB.prepare('SELECT content_json FROM pages WHERE id=?').bind(pageId).first()).content_json).pages[pageId].nodes[node.id].props;
 assert.equal(saved.assetId,asset,'Save persists the exact active-site Rive asset reference');
 assert.equal((await context.request.get(base+'/api/admin/media?id='+asset)).status(),200,'the active site can privately preview the saved draft asset');
 assert.equal((await context.request.get(base+'/media/'+asset)).status(),404,'draft Save does not grant public Rive delivery');

 await editor.reload();
 await editor.locator(`.node[data-node-id="${node.id}"]`).evaluate(element=>element.click());
 if(await editor.locator('#rightDock').evaluate(element=>element.classList.contains('closed')))await editor.locator('#openInspector').click();
 await editor.locator('.inspector-tabs button').nth(1).click();
 const reloadedPicker=editor.locator('#inspectorBody [data-content-key="assetId"] .editor-media-picker');
 await reloadedPicker.locator('.editor-media-selected').waitFor();
 assert.equal(await reloadedPicker.locator('.editor-media-selected').getAttribute('aria-label'),'Kiválasztott Rive állapotgép',
  'Editor reload restores the accessible Rive asset selection');
 assert.equal(await editor.locator(`.node[data-node-id="${node.id}"] .creator-rive`).getAttribute('data-rive-asset-id'),asset,
  'Editor reload restores the active-site private Rive preview');

 await editor.locator('#publish').click();
 await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Publikálva'));
 const publicRead=await context.request.get(base+'/media/'+asset);
 assert.equal(publicRead.status(),200,'only the separate Publish grants public delivery to the referenced Rive file');
 assert.equal(publicRead.headers()['content-type'],'application/octet-stream');
 assert.deepEqual(await publicRead.body(),rive,'public Rive delivery preserves the exact validated asset bytes');
 assert.equal((await context.request.get(base+'/media/'+foreignId)).status(),404,
  'publishing the primary site cannot expose the secondary site Rive object');
 const publicPage=await context.newPage();publicPage.on('pageerror',error=>errors.push(error.message));
 await publicPage.goto(base+'/p/'+slug);
 assert.equal(await publicPage.locator(`.visual-editor-node[data-node-id="${node.id}"] .creator-rive`).getAttribute('data-rive-asset-id'),asset,
  'the public route renders the explicitly published Rive state machine');
 assert.deepEqual(errors,[],'the real Worker and Editor Rive lifecycle produce no browser errors');
 await editor.close();await publicPage.close();
});

test('D-06 bulk replacement and revision restore keep public assets bound to explicit publication',{timeout:240000},async t=>{
 const workspace=await mediaWorkspace(t);
 const {DB,MEDIA,context,base,errors,calls,get}=workspace;
 const seed=async name=>{
  const id=crypto.randomUUID(),key=`sites/site-default/media/${id}.png`;
  await MEDIA.put(key,png,{httpMetadata:{contentType:'image/png'}});
  await DB.prepare('INSERT INTO media(id,site_id,object_key,original_name,mime_type,size_bytes,alt_text) VALUES(?,?,?,?,?,?,?)')
   .bind(id,'site-default',key,name,'image/png',png.length,name).run();
  return id;
 };
 const before=await seed('original.png'),after=await seed('replacement.png');
 await seedForeignMedia(workspace,[before,after]);
 const pageId=crypto.randomUUID(),model=createPage({id:pageId,name:'Képcsere',slug:'asset-rollback'});
 const nodes=['Fejléc','Lábléc'].map(name=>{
  const node=createNode(NODE_TYPES.IMAGE,{name,parentId:model.rootId,props:{assetId:before,src:'',alt:name}});
  model.nodes[node.id]=node;model.nodes[model.rootId].children.push(node.id);
  return node;
 });
 const create=await context.request.post(base+'/api/admin/pages',{data:{
  id:pageId,title:model.name,slug:model.slug,description:'',document:createDocument(model,{modern:true})
 }});
 assert.equal(create.status(),200);
 const editor=await context.newPage(),live=await context.newPage();
 for(const tab of [editor,live]){
  tab.setDefaultTimeout(15000);
  tab.on('pageerror',err=>errors.push(err.message));
 }
 await editor.setViewportSize({width:1366,height:900});
 const snapshot=()=>DB.prepare('SELECT content_json,published_content_json,published_revision_id FROM pages WHERE id=?').bind(pageId).first();
 const version=async()=>Number((await DB.prepare('SELECT MAX(version) AS v FROM editor_revisions WHERE page_id=?').bind(pageId).first()).v);
 const verifyImages=async (tab,id)=>{
  for(const node of nodes){
   const image=tab===live?tab.locator(`img[data-node-id="${node.id}"]`):tab.locator(`.node[data-node-id="${node.id}"] .media-preview img`);
   assert.equal(await image.getAttribute('alt'),node.name);
   assert.equal(new URL(await image.getAttribute('src'),base).href,base+(tab===live?'/media/':'/api/admin/media?id=')+id);
  }
 };
 const persist=async publish=>{
  const [response]=await Promise.all([
   editor.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/admin/editor'),
   editor.locator(publish?'#publish':'#save').click()
  ]);
  assert.equal(response.status(),200);
  await editor.waitForFunction(p=>document.querySelector('#saveStatus')?.textContent.startsWith(p?'Publikálva':'Mentve'),publish);
 };
 const checkPublic=async (active,privateId)=>{
  await live.goto(base+'/p/'+model.slug);
  await verifyImages(live,active);
  assert.equal((await context.request.get(base+'/media/'+active)).status(),200);
  assert.equal((await context.request.get(base+'/media/'+privateId)).status(),404);
 };
 await editor.goto(base+'/admin/editor?pageId='+pageId);
 await verifyImages(editor,before);
 await persist(true);
 const initialVersion=await version(),initial=await snapshot();
 await checkPublic(before,after);
 await editor.locator('.rail-btn[data-tab="layers"]').click();
 await editor.locator('#layerWorkControls > summary').click();
 const panel=editor.locator('.page-media-reference-replacement');
 await panel.locator(':scope > summary').click();
 const filter=panel.getByRole('searchbox',{name:'Médiaforrás keresése'});
 await filter.fill('Lábléc');await filter.press('Enter');
 assert.equal(await panel.locator('.media-reference-location').count(),2);
 await panel.getByRole('button',{name:'Médiatár megnyitása'}).click();
 const choice=panel.getByRole('button',{name:'replacement.png kiválasztása'});
 await choice.waitFor();
 assert.equal(await panel.getByText('secondary-private-video.webm',{exact:true}).count(),0);
 await choice.click();
 await panel.getByRole('checkbox').check();
 const [probe]=await Promise.all([
  editor.waitForResponse(r=>r.request().method()==='HEAD'&&new URL(r.url()).searchParams.get('id')===after),
  panel.getByRole('button',{name:'Hivatkozások cseréje a piszkozatban'}).click()
 ]);
 assert.equal(probe.status(),200);
 await editor.waitForFunction(()=>document.querySelector('.page-media-reference-replacement').getAttribute('aria-busy')==='false');
 assert.match(await panel.locator('[data-media-replacement-status]').textContent(),/cserélve a piszkozatban/);
 await verifyImages(editor,after);
 assert.deepEqual(await snapshot(),initial,'the replacement itself is local');
 await persist(false);
 assert.equal((await snapshot()).published_revision_id,initial.published_revision_id);
 await editor.reload();await verifyImages(editor,after);
 await checkPublic(before,after);
 await persist(true);
 const second=await snapshot(),secondVersion=await version();
 await checkPublic(after,before);
 if(!await editor.locator('#revisionList').isVisible())await editor.locator('.rail-btn[data-tab="pages"]').click();
 const restore=editor.locator('.revision-row').filter({has:editor.getByText('v'+initialVersion,{exact:true})}).locator('.revision-restore');
 editor.once('dialog',dialog=>dialog.dismiss());
 await restore.click();
 assert.equal(await version(),secondVersion);
 editor.once('dialog',dialog=>dialog.accept());
 await restore.click();
 await editor.waitForFunction(v=>document.querySelector('#saveStatus')?.textContent.includes('v'+v+' visszaállítva'),initialVersion);
 assert.equal(await version(),secondVersion+1);
 const restored=await snapshot();
 assert.equal(restored.published_revision_id,second.published_revision_id);
 assert.equal(restored.published_content_json,second.published_content_json);
 assert.equal(calls.filter(c=>c.method==='PUT'&&c.path==='/api/admin/editor').length,1);
 await editor.reload();await verifyImages(editor,before);
 await checkPublic(after,before);
 await persist(true);
 await checkPublic(before,after);
 assert.ok((await get('?usage='+after)).references.some(ref=>ref.source==='revision'));
 const visitor=await context.browser().newContext();
 try{
  const publicStatus=async id=>(await visitor.request.get(base+'/media/'+id)).status();
  const published=await snapshot(),publishedVersion=await version();
  const withdraw=editor.locator('#unpublish');
  assert.equal(await publicStatus(before),200);
  editor.once('dialog',dialog=>dialog.dismiss());
  if(!await withdraw.isVisible())await editor.locator('.more-actions > summary').click();
  await withdraw.click();
  assert.deepEqual(await snapshot(),published);
  assert.equal(await publicStatus(before),200);
  editor.once('dialog',dialog=>dialog.accept());
  if(!await withdraw.isVisible())await editor.locator('.more-actions > summary').click();
  await withdraw.click();
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.startsWith('Publikálás visszavonva'));
  assert.equal(await version(),publishedVersion);
  assert.equal((await snapshot()).content_json,published.content_json);
  for(const id of [before,after])assert.equal(await publicStatus(id),404);
  await editor.reload();
  await verifyImages(editor,before);
  assert.equal(await publicStatus(before),404);
  await persist(true);
  assert.equal(await publicStatus(before),200);
  assert.equal(await publicStatus(after),404);
  await checkPublic(before,after);
 }finally{await visitor.close()}
 await checkWorkspace(workspace);
});

test('PUB-09/PUB-06 same-slug site snapshots stay isolated across Save, Publish and private restore',{timeout:120000},async t=>{
 const {DB,env,pending,context,base}=await mediaWorkspace(t);
 const slug='shared-pub09-cache',siteBHost='secondary.fixture';
 const a={site:'site-default',id:crypto.randomUUID(),textId:crypto.randomUUID(),name:'Site A'};
 const b={site:'site-secondary',id:crypto.randomUUID(),textId:crypto.randomUUID(),name:'Site B'};
 const modelA=createPage({id:a.id,name:a.name,slug});
 const markerA=createNode(NODE_TYPES.TEXT,{id:a.textId,name:'Site A public marker',parentId:modelA.rootId,props:{text:'Site A published v1'}});
 modelA.nodes[markerA.id]=markerA;modelA.nodes[modelA.rootId].children.push(markerA.id);
 const createA=await context.request.post(base+'/api/admin/pages',{data:{id:a.id,title:a.name,slug,description:'',document:createDocument(modelA,{modern:true})}});
 assert.equal(createA.status(),200,'the authenticated default-site API creates Site A');
 // Seed only the other site's synthetic published snapshot. Its public reads
 // still traverse the real Worker host resolver and public Pages route.
 const modelB=createPage({id:b.id,name:b.name,slug});
 const markerB=createNode(NODE_TYPES.TEXT,{id:b.textId,name:'Site B public marker',parentId:modelB.rootId,props:{text:'Site B published v1'}});
 modelB.nodes[markerB.id]=markerB;modelB.nodes[modelB.rootId].children.push(markerB.id);
 const rawB=createDocument(modelB,{modern:true});rawB.revision=1;rawB.pages[b.id].revision=1;
 const jsonB=JSON.stringify(rawB),revisionBId=crypto.randomUUID();
 await DB.prepare("INSERT INTO pages(id,site_id,slug,title,description,content_json,is_published,sort_order) VALUES(?,?,?,?,?,?,0,0)").bind(b.id,b.site,slug,b.name,'',jsonB).run();
 await DB.prepare('INSERT INTO editor_revisions(id,page_id,version,document_json,created_by,note) VALUES(?,?,?,?,?,?)').bind(revisionBId,b.id,1,jsonB,'fixture-user','PUB-09 isolated secondary public baseline').run();
 await DB.prepare("UPDATE pages SET published_content_json=?,published_revision_id=?,is_published=1,published_slug=?,published_title=?,published_description='',published_at=CURRENT_TIMESTAMP WHERE id=? AND site_id=?").bind(jsonB,revisionBId,slug,b.name,b.id,b.site).run();
 const editorRead=async()=>{
  const response=await context.request.get(base+'/api/admin/editor?pageId='+encodeURIComponent(a.id));
  assert.equal(response.status(),200,'Site A Editor fixture is readable through its own verified host');
  return (await response.json()).data.page;
 };
 const write=async({text,publish=false,restoreVersion}={})=>{
  const page=await editorRead(),url=base+'/api/admin/editor?pageId='+encodeURIComponent(a.id);
  const response=restoreVersion!==undefined
   ?await context.request.put(url,{data:{pageId:a.id,version:restoreVersion,expectedVersion:page.version,expectedLifecycleToken:page.lifecycleToken}})
   :await context.request.post(url,{data:{pageId:a.id,document:(()=>{const document=structuredClone(page.document);if(text!==undefined)document.pages[a.id].nodes[a.textId].props.text=text;return document})(),publish,expectedVersion:page.version,expectedLifecycleToken:page.lifecycleToken,expectedParentPageId:null,note:publish?'PUB-09 synthetic explicit publish':'PUB-09 synthetic draft save'}});
  assert.equal(response.status(),200,`${publish?'Publish':restoreVersion!==undefined?'restore':'Save'} succeeds only for Site A`);
  return (await response.json()).data;
 };
 const publicPage=async key=>{
  const f=key==='a'?a:b,response=key==='a'
   ?await context.request.get(base+'/api/public/pages?slug='+encodeURIComponent(slug))
   :await worker.fetch(new Request('http://'+siteBHost+'/api/public/pages?slug='+encodeURIComponent(slug)),env,{waitUntil(p){pending.push(p)}});
  assert.equal(typeof response.status==='function'?response.status():response.status,200,`${f.site} resolves its own published page for the shared slug`);
  const headers=typeof response.headers==='function'?response.headers():response.headers;
  const header=name=>typeof headers.get==='function'?headers.get(name):headers[name.toLowerCase()];
  assert.match(header('Cache-Control')||'',/private, no-store, max-age=0/);
  assert.equal(header('Vary'),'Cookie');
  const body=(await response.json()).data;
  assert.equal(body.id,f.id,`${f.site} never receives the other site's same-slug page`);
  assert.ok(body.content.nodes[f.textId],`${f.site} response contains only its own marker node`);
  return body;
 };
 const pageSnapshot=id=>DB.prepare('SELECT site_id,slug,content_json,published_content_json,published_revision_id,is_published FROM pages WHERE id=?').bind(id).first();
 const revisions=id=>DB.prepare('SELECT id,version,note FROM editor_revisions WHERE page_id=? ORDER BY version').bind(id).all();
 const audit=id=>DB.prepare("SELECT action,metadata_json FROM audit_log WHERE entity_type='page' AND entity_id=? ORDER BY id").bind(id).all();
 const firstPublished=await write({publish:true});
 assert.equal((await publicPage('a')).content.nodes[a.textId].props.text,'Site A published v1');
 assert.equal((await publicPage('b')).content.nodes[b.textId].props.text,'Site B published v1');
 const secondaryBaseline={page:await pageSnapshot(b.id),revisions:(await revisions(b.id)).results,audit:(await audit(b.id)).results};
 const save=await write({text:'Site A private draft v2'});
 const savedA=await pageSnapshot(a.id);
 assert.equal(savedA.published_revision_id,firstPublished.revisionId,'Save keeps the prior published revision pointer');
 assert.equal(save.version,firstPublished.version+1,'Save appends one draft revision after the initial Publish');
 assert.equal(JSON.parse(savedA.published_content_json).pages[a.id].nodes[a.textId].props.text,'Site A published v1');
 const afterSave=await publicPage('a');
 assert.equal(afterSave.content.nodes[a.textId].props.text,'Site A published v1','public GET never serves the saved private draft');
 assert.doesNotMatch(JSON.stringify(afterSave),/Site A private draft v2/);
 assert.deepEqual(await pageSnapshot(b.id),secondaryBaseline.page,'saving Site A does not mutate Site B with the colliding slug');
 const publish=await write({text:'Site A published v2',publish:true});
 assert.equal(publish.version,save.version+1,'the next explicit Publish appends one further revision');
 const afterPublish=await publicPage('a'),siteBAfterPublish=await publicPage('b');
 assert.equal(afterPublish.content.nodes[a.textId].props.text,'Site A published v2','explicit Publish makes the new same-site revision visible');
 assert.equal(siteBAfterPublish.content.nodes[b.textId].props.text,'Site B published v1','publishing Site A never changes Site B output');
 assert.deepEqual(await pageSnapshot(b.id),secondaryBaseline.page);
 const beforeRestore=await pageSnapshot(a.id),versionBeforeRestore=Number((await revisions(a.id)).results.at(-1).version);
 const restored=await write({restoreVersion:firstPublished.version});
 const afterRestore=await pageSnapshot(a.id);
 assert.equal(afterRestore.published_revision_id,publish.revisionId,'historical restore changes only Site A draft, not its active public pointer');
 assert.equal(afterRestore.published_content_json,beforeRestore.published_content_json,'restore does not silently roll back the public snapshot');
 assert.equal(restored.version,versionBeforeRestore+1,'restore creates the next revision instead of rewriting history');
 assert.equal((await publicPage('a')).content.nodes[a.textId].props.text,'Site A published v2');
 assert.equal((await publicPage('b')).content.nodes[b.textId].props.text,'Site B published v1');
 const finalPublish=await write({publish:true});
 assert.equal(finalPublish.version,restored.version+1,'republishing the restored draft appends another revision');
 assert.equal((await publicPage('a')).content.nodes[a.textId].props.text,'Site A published v1','only a separate Publish exposes the restored revision');
 assert.equal((await publicPage('b')).content.nodes[b.textId].props.text,'Site B published v1');
 assert.deepEqual(await pageSnapshot(b.id),secondaryBaseline.page,'all Site B draft/public state is unchanged after Site A restore and republish');
 const aRevisions=(await revisions(a.id)).results,auditEvents=(await audit(a.id)).results;
 assert.equal(aRevisions.at(-1).id,finalPublish.revisionId);
 assert.equal(aRevisions.at(-1).version,restored.version+1);
 const publications=auditEvents.filter(row=>row.action==='page.publish').map(row=>JSON.parse(row.metadata_json));
 assert.deepEqual(publications.map(row=>row.revisionId).sort(),[firstPublished.revisionId,publish.revisionId,finalPublish.revisionId].sort(),
  'each explicit Publish has an audit event bound to the exact immutable revision');
 const rollback=auditEvents.filter(row=>row.action==='page.rollback').map(row=>JSON.parse(row.metadata_json));
 assert.deepEqual(rollback,[{version:restored.version,revisionId:restored.revisionId,restoredFrom:firstPublished.version}],
  'revision restore remains an auditable new private revision');
 assert.deepEqual((await revisions(b.id)).results,secondaryBaseline.revisions,'Site B revision history remains byte-for-byte stable');
 assert.deepEqual((await audit(b.id)).results,secondaryBaseline.audit,'Site A operations emit no Site B audit events');
 assert.equal(save.published,false);assert.equal(publish.published,true);assert.equal(finalPublish.published,true);
});

test('bound draft authored media resolves only through authenticated storage and settles before read-only geometry comparison',{timeout:150000},async t=>{
 const {DB,MEDIA,env,pending,context,base,calls,errors}=await mediaWorkspace(t);
 // The entire fixture is synthetic. Seed distinct published, draft-only and
 // foreign assets in real D1/R2 and the two already-saved page snapshots.
 const seed=async(siteId,name)=>{
  const id=crypto.randomUUID(),key=`sites/${siteId}/media/${id}.png`;
  await MEDIA.put(key,png,{httpMetadata:{contentType:'image/png'}});
  await DB.prepare('INSERT INTO media(id,site_id,object_key,original_name,mime_type,size_bytes,alt_text) VALUES(?,?,?,?,?,?,?)')
   .bind(id,siteId,key,name,'image/png',png.length,name).run();
  return id;
 };
 const publicId=await seed('site-default','published-fixture.png');
 const privateId=await seed('site-default','draft-fixture.png');
 const foreignId=await seed('site-secondary','foreign-fixture.png');
 const pageId=crypto.randomUUID(),model=createPage({id:pageId,name:'Bound media fixture',slug:'bound-authored-media-fixture'});
 const spacer=createNode(NODE_TYPES.TEXT,{name:'Offscreen spacer',parentId:model.rootId,props:{text:'Offscreen spacer'},style:{height:'4000px'}});
 const image=createNode(NODE_TYPES.IMAGE,{name:'Bound image fixture',parentId:model.rootId,metadata:{contentVersion:1},props:{assetId:publicId,alt:'Bound image fixture',loading:'lazy'},style:{width:'240px'}});
 for(const node of [spacer,image]){model.nodes[node.id]=node;model.nodes[model.rootId].children.push(node.id)}
 const live=createDocument(model),draft=structuredClone(live);
 live.siteId=draft.siteId='site-default';live.revision=1;live.pages[pageId].revision=1;
 draft.revision=2;draft.pages[pageId].revision=2;draft.pages[pageId].nodes[image.id].props.assetId=privateId;
 const liveRaw=JSON.stringify(live),draftRaw=JSON.stringify(draft),publishedRevision=crypto.randomUUID();
 await DB.prepare('INSERT INTO pages(id,slug,title,description,content_json,published_content_json,is_published,site_id,sort_order,published_slug,published_title,published_description,published_revision_id,published_at) VALUES(?,?,?,?,?,?,1,?,0,?,?,?,?,CURRENT_TIMESTAMP)')
  .bind(pageId,model.slug,model.name,'',draftRaw,liveRaw,'site-default',model.slug,model.name,'',null).run();
 for(const [id,version,raw] of [[publishedRevision,1,liveRaw],[crypto.randomUUID(),2,draftRaw]])
  await DB.prepare('INSERT INTO editor_revisions(id,page_id,version,document_json) VALUES(?,?,?,?)').bind(id,pageId,version,raw).run();
 await DB.prepare('UPDATE pages SET published_revision_id=? WHERE id=?').bind(publishedRevision,pageId).run();
 const snapshot=()=>DB.prepare('SELECT content_json,published_content_json,published_revision_id,is_published FROM pages WHERE id=?').bind(pageId).first();
 const before=await snapshot(),editor=await context.newPage();
 await context.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
 await editor.setViewportSize({width:1440,height:900});editor.setDefaultTimeout(15000);editor.on('pageerror',err=>errors.push(err.message));
 await editor.goto(base+'/admin/editor?pageId='+pageId);
 const canvasImage=editor.locator(`.page-canvas [data-node-id="${image.id}"] img`);
 await canvasImage.waitFor({state:'attached'});
 if(!await editor.locator('#canvasWidth').isVisible())await editor.locator('#canvasMode').click();
 await editor.locator('#canvasWidth').fill('1440');await editor.locator('#canvasHeight').fill('900');await editor.locator('#applyCanvasWidth').click();
 await canvasImage.scrollIntoViewIfNeeded();
 assert.equal(await canvasImage.getAttribute('src'),'/api/admin/media?id='+privateId);
 assert.equal(await canvasImage.evaluate(async img=>{await img.decode();return img.naturalWidth}),1);
 // The plain bound preview retains the authored lazy-loading setting.
 const plain=await context.newPage();plain.on('pageerror',err=>errors.push(err.message));
 await plain.goto(base+'/p/'+model.slug+'?preview=1&pageId='+pageId);
 const plainFrame=plain.frameLocator('iframe.preview-viewport');
 const plainImage=plainFrame.locator(`[data-node-id="${image.id}"] img`);
 assert.equal(await plainImage.getAttribute('src'),'/api/admin/media?id='+privateId);
 assert.equal(await plainImage.getAttribute('loading'),'lazy');
 const oldPreviewUrl=await plain.locator('iframe.preview-viewport').getAttribute('src');
 await plain.close();
 const callsBefore=calls.length,channelName='sanci9517-editor-parity-'+crypto.randomUUID().replaceAll('-','')+crypto.randomUUID().replaceAll('-','');
 // Open the real bound embedded comparison viewport with a fresh channel,
 // independently of the outer preview toolbar's other two frames. The
 // production comparator posts the same geometry consumed by the editor.
 await editor.evaluate(name=>{
  window.__boundParitySnapshot=null;
  const channel=new BroadcastChannel(name);
  channel.onmessage=event=>{window.__boundParitySnapshot=event.data;channel.close()};
 },channelName);
 const comparisonUrl=new URL(oldPreviewUrl,base);
 comparisonUrl.searchParams.set('inspectChannel',channelName);comparisonUrl.searchParams.set('device','desktop');
 comparisonUrl.searchParams.set('width','1440');comparisonUrl.searchParams.set('height','900');
 const popup=await context.newPage();await popup.setViewportSize({width:1440,height:900});popup.on('pageerror',err=>errors.push(err.message));
 await popup.goto(comparisonUrl.href);
 const previewImage=popup.locator(`[data-node-id="${image.id}"] img`);
 await editor.waitForFunction(()=>window.__boundParitySnapshot!==null,{timeout:15000});
 const report=await editor.evaluate(()=>window.__boundParitySnapshot);
 assert.equal(report.type,'sanci-public-parity');assert.equal(report.pageId,pageId);assert.equal(report.width,1440);
 const measured=report.nodes.find(n=>n.id===image.id);assert.ok(measured);
 // No test-induced scrolling or decode in this frame: the real comparator
 // must settle its own offscreen canonical image before reporting boxes.
 assert.equal(await previewImage.getAttribute('loading'),'eager');
 assert.equal(await previewImage.getAttribute('src'),'/api/admin/media?id='+privateId);
 assert.deepEqual(await previewImage.evaluate(img=>[img.complete,img.naturalWidth,img.naturalHeight]),[true,1,1]);
 assert.ok(await previewImage.evaluate(img=>img.getBoundingClientRect().top>innerHeight),'comparison target must be truly offscreen');
 assert.ok(await previewImage.evaluate(img=>img.getBoundingClientRect().height>0),'intrinsic geometry is present before any test scroll');
 const actual=await previewImage.evaluate(img=>img.closest('[data-node-id]').getBoundingClientRect().height);
 assert.ok(measured.rect.height>0&&Math.abs(measured.rect.height-actual)<=1,'posted comparison includes settled intrinsic geometry');
 assert.deepEqual(calls.slice(callsBefore).filter(c=>!['GET','HEAD'].includes(c.method)&&c.path!=='/api/admin/editor/preferences'),[],'comparison may not save or publish');
 assert.deepEqual(await snapshot(),before);
 const verifiedPrivate=await context.request.get(base+'/api/admin/media?id='+privateId);
 assert.equal(verifiedPrivate.status(),200);assert.equal(digest(await verifiedPrivate.body()),digest(png));
 assert.equal((await context.request.get(base+'/api/admin/media?id='+foreignId)).status(),404);
 const cookie=(await context.cookies(base)).map(c=>c.name+'='+c.value).join('; ');
 const crossTenant=await worker.fetch(new Request('http://secondary.fixture/api/admin/media?id='+privateId,{headers:{cookie}}),env,{waitUntil(p){pending.push(p)}});
 assert.equal(crossTenant.status,403);
 assert.notEqual(digest(await crossTenant.arrayBuffer()),digest(png));
 const anonymous=await context.browser().newContext();
 try{
  await anonymous.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
  assert.ok([401,403,404].includes((await anonymous.request.get(base+'/api/admin/media?id='+privateId)).status()));
  assert.equal((await anonymous.request.get(base+'/media/'+privateId)).status(),404);
  assert.ok([401,403,404].includes((await anonymous.request.get(new URL(oldPreviewUrl,base).href)).status()));
  const visitor=await anonymous.newPage();visitor.on('pageerror',err=>errors.push(err.message));
  await visitor.goto(base+'/p/'+model.slug);
  const visitorImage=visitor.locator(`[data-node-id="${image.id}"] img`);
  assert.equal(await visitorImage.getAttribute('src'),'/media/'+publicId);
  assert.equal(await visitorImage.getAttribute('loading'),'lazy');
  assert.equal(await visitor.locator('img[src^="/api/admin/media"]').count(),0);
  assert.equal(await visitor.locator('meta[name="sanci-draft-binding"]').count(),0);
  assert.equal((await anonymous.request.get(base+'/media/'+publicId)).status(),200);
 }finally{await anonymous.close()}
 // A real newer saved snapshot invalidates the previously issued binding.
 const next=structuredClone(draft);next.revision=3;next.pages[pageId].revision=3;
 await DB.prepare('UPDATE pages SET content_json=? WHERE id=?').bind(JSON.stringify(next),pageId).run();
 const stale=await context.request.get(new URL(oldPreviewUrl,base).href);
 assert.equal(stale.status(),409);
 assert.deepEqual(errors,[]);
});

// Browser-native File metadata varies by OS. Use actual guarded Worker/R2,
// never bypass signature admission by trusting a filename or alias.
test('RES-013 Windows WOFF2 upload aliases normalize transport and preserve private signature fence',{timeout:120000},async t=>{
 const {DB,MEDIA,context,page,base}=await mediaWorkspace(t);
 const fontBytes=readFileSync(process.env.YOUFREELY_QA_WOFF2_PATH||resolve(root,'public/assets/sanci-v3/type/bricolage-latin.woff2'));
 const name='windows-font.woff2';
 await page.getByRole('tab',{name:/Feltöltés/u}).click();
 const choose=async(bytes,mime,filename=name)=>{await page.locator('#imageInput').evaluate((input,{bytes,mime,filename})=>{const dt=new DataTransfer();dt.items.add(new File([Uint8Array.from(bytes)],filename,{type:mime}));input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));},{bytes:[...bytes],mime,filename});assert.equal(await page.locator('#imageInput').evaluate(el=>el.files[0].type),mime);};
 const submit=async()=>{const [response]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/admin/media'&&r.request().method()==='POST'),page.getByRole('button',{name:'Feltöltés a médiatárba',exact:true}).click()]);assert.equal(response.request().headers()['content-type'],'font/woff2');return response;};
 let id;
 for(const [index,mime] of ['','application/x-font-woff2','application/font-woff2','application/octet-stream','font/woff2'].entries()){
   await choose(fontBytes,mime);const r=await submit();assert.equal(r.status(),index?200:201,await r.text());const {data:asset}=await r.json();assert.equal(asset.mimeType,'font/woff2');if(index){assert.equal(asset.id,id);assert.equal(asset.duplicate,true);}else id=asset.id;
 }
 const row=await DB.prepare('SELECT id,site_id,object_key,mime_type,size_bytes FROM media WHERE id=?').bind(id).first();assert.equal(row.site_id,'site-default');assert.equal(row.mime_type,'font/woff2');assert.equal(row.size_bytes,fontBytes.length);
 const object=await MEDIA.get(row.object_key);assert.deepEqual(Buffer.from(await object.arrayBuffer()),fontBytes);
 assert.equal((await context.request.get(base+'/media/'+id)).status(),404,'no public font bytes before publication');
 const broken=Buffer.from(fontBytes);broken.writeUInt32BE(broken.length+1,8);await choose(broken,'application/x-font-woff2','malformed.woff2');const invalid=await submit();assert.equal(invalid.status(),415);
 assert.equal((await DB.prepare('SELECT COUNT(*) AS n FROM media WHERE mime_type=?').bind('font/woff2').first()).n,1,'alias and invalid bytes cannot create duplicate or malformed font rows');
});

// RES-013: exercise actual uploaded WOFF2 through library, Inspector, D1/R2,
// independent draft Save and Publish, and anonymous renderer. All data local.
test('RES-013 real WOFF2 upload, Inspector Save-reload and anonymous Publish',{timeout:180000},async t=>{
 const {DB,MEDIA,context,page,base,errors}=await mediaWorkspace(t);
 const fontBytes=readFileSync(resolve(root,'public/assets/sanci-v3/type/bricolage-latin.woff2'));
 const name='isolated-font.woff2';
 await page.getByRole('tab',{name:/Feltöltés/u}).click();
 await page.locator('#imageInput').setInputFiles({name,mimeType:'font/woff2',buffer:fontBytes});
 const [uploaded]=await Promise.all([
  page.waitForResponse(r=>new URL(r.url()).pathname==='/api/admin/media'&&r.request().method()==='POST'),
  page.getByRole('button',{name:'Feltöltés a médiatárba',exact:true}).click()
 ]);
 assert.equal(uploaded.status(),201,await uploaded.text());
 const {data:asset}=await uploaded.json(),id=asset.id;
 assert.equal(asset.mimeType,'font/woff2');
 await page.getByRole('tab',{name:/Médiatár/u}).click();
 const tile=page.locator('.tile').filter({hasText:name});
 await tile.waitFor();
 await tile.getByText('Betűkészlet-változat',{exact:true}).click();
 await tile.getByRole('textbox',{name:name+' · betűvastagság-tartomány'}).fill('300 700');
 await tile.getByRole('button',{name:'Betűvastagság mentése'}).click();
 await tile.getByText('Betűvastagság mentve.',{exact:true}).waitFor();
 const row=await DB.prepare('SELECT * FROM media WHERE id=?').bind(id).first();
 assert.equal(row.site_id,'site-default');
 assert.equal(row.font_weight,'300 700');assert.equal(row.font_style,'normal');
 assert.equal(digest(await (await MEDIA.get(row.object_key)).arrayBuffer()),digest(fontBytes));
 const privateDescriptor=await context.request.get(base+'/api/admin/media?fontDescriptor=1&id='+id);
 assert.equal(privateDescriptor.status(),200);
 assert.deepEqual((await privateDescriptor.json()).data,{id,fontWeight:'300 700',fontStyle:'normal'});
 const viewer=await context.browser().newContext({viewport:{width:1366,height:900}});
 t.after(()=>viewer.close());
 const anonymous=await viewer.newPage();anonymous.on('pageerror',e=>errors.push(e.message));
 for(const suffix of ['', '?fontDescriptor=1'])assert.equal((await viewer.request.get(base+'/media/'+id+suffix)).status(),404);
 const inlineName='inline-font.woff2';
 const inlineUpload=await context.request.post(base+'/api/admin/media?name='+inlineName,{headers:{'Content-Type':'font/woff2',Origin:base},data:readFileSync(resolve(root,'public/assets/sanci-v3/type/inter-latin.woff2'))});
 assert.equal(inlineUpload.status(),201,await inlineUpload.text());
 const inlineId=(await inlineUpload.json()).data.id;
 assert.notEqual(inlineId,id);

 const pageId=crypto.randomUUID(),slug='font-qa-'+crypto.randomUUID().replaceAll('-','');
 const authored=createPage({id:pageId,name:'Font lifecycle',slug});
 const heading=createNode(NODE_TYPES.HEADING,{name:'Font QA',parentId:authored.rootId,props:{text:'Font QA ABC 123',level:2},style:{fontFamily:'Georgia',fontWeight:'600',fontStyle:'normal',fontSize:'32px'}});
 authored.nodes[heading.id]=heading;authored.nodes[authored.rootId].children.push(heading.id);
 const rich=createNode(NODE_TYPES.RICHTEXT,{name:'Inline font QA',parentId:authored.rootId,props:{richText:{type:'richtext-document',schemaVersion:1,blocks:[{type:'paragraph',children:[{type:'text',text:'Special ordinary',marks:[]}]}]}}});
 authored.nodes[rich.id]=rich;authored.nodes[authored.rootId].children.push(rich.id);

 const created=await context.request.post(base+'/api/admin/pages',{data:{id:pageId,title:authored.name,slug,description:'',document:createDocument(authored,{modern:true})}});
 assert.equal(created.status(),200,await created.text());
 const editor=await context.newPage();editor.setDefaultTimeout(30000);
 editor.on('pageerror',e=>errors.push(e.message));
 await editor.setViewportSize({width:1366,height:900});
 await editor.goto(base+'/admin/editor?pageId='+encodeURIComponent(pageId));
 const canvas=editor.locator('.node[data-node-id="'+heading.id+'"]');
 await canvas.waitFor();
 await canvas.evaluate(el=>el.click());
 if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await editor.locator('#openInspector').click();
 await editor.locator('.inspector-tabs button').first().click();
 const field=editor.locator('#inspectorBody [data-property-id="typography.fontFamily"]');
 const group=field.locator('xpath=ancestor::section[1]'),title=group.locator(':scope > .inspector-group-title');
 if(await title.getAttribute('aria-expanded')==='false')await title.click();
 await field.getByRole('button',{name:'Médiatár megnyitása'}).click();
 await field.getByRole('button',{name:name+' kiválasztása'}).click();
 const family='creator-font-'+id;
 const checkFace=async(p,node,sheet,route)=>{
  await p.waitForFunction(({sheet,family,route})=>{const css=document.querySelector(sheet)?.textContent||'';return css.includes(family)&&css.includes(route)&&css.includes('font-weight:300 700')&&css.includes('font-style:normal')},{sheet,family,route});
  assert.match(await node.evaluate(el=>getComputedStyle(el).fontFamily),new RegExp(family));
  const loaded=await p.evaluate(async family=>{const f=await document.fonts.load('600 32px "'+family+'"','Font QA ABC 123');return f.map(x=>({status:x.status,weight:x.weight,style:x.style}))},family);
  assert.ok(loaded.some(f=>f.status==='loaded'&&f.weight==='300 700'&&f.style==='normal'),JSON.stringify(loaded));
 };
 await checkFace(editor,canvas,'#editor-media-font-faces','/api/admin/media?id='+id);
 const richNode=editor.locator('.node[data-node-id="'+rich.id+'"]');
 await richNode.evaluate(el=>el.click());
 await editor.locator('.inspector-tabs button').nth(1).evaluate(el=>el.click());
 const surface=editor.locator('.richtext-editor-surface');await surface.waitFor();
 const picker=editor.locator('[data-richtext-font-asset-picker=true]');
 await picker.getByRole('button',{name:'Médiatár megnyitása'}).click();
 await picker.getByRole('button',{name:inlineName+' kiválasztása'}).click();
 assert.match(await editor.locator('.richtext-format-feedback').textContent(),/Jelöld ki újra/);
 await picker.getByRole('button',{name:'Médiatár bezárása'}).click();
 await surface.evaluate(el=>{el.focus();const node=el.querySelector('p span').firstChild;const range=document.createRange();range.setStart(node,0);range.setEnd(node,7);const sel=window.getSelection();sel.removeAllRanges();sel.addRange(range)});
 await editor.evaluate(()=>new Promise(requestAnimationFrame));
 await picker.getByRole('button',{name:'Médiatár megnyitása'}).click();
 await picker.getByRole('button',{name:inlineName+' kiválasztása'}).click();
 const inlineSpan=surface.locator('span').filter({hasText:'Special'}).first();
 await editor.waitForFunction(id=>document.querySelector('#editor-media-font-faces')?.textContent?.includes('creator-font-'+id),inlineId);
 assert.match(await inlineSpan.evaluate(el=>getComputedStyle(el).fontFamily),new RegExp('creator-font-'+inlineId));
 assert.doesNotMatch(await surface.getByText(' ordinary',{exact:true}).evaluate(el=>getComputedStyle(el).fontFamily),new RegExp('creator-font-'+inlineId));
 const snapshot=()=>DB.prepare('SELECT content_json,published_content_json,is_published FROM pages WHERE id=?').bind(pageId).first();
 const selectedModel=JSON.parse((await snapshot()).content_json).pages[pageId].nodes[heading.id];
 assert.notEqual(selectedModel.responsive?.desktop?.fontFamily,'media:'+id,'Inspector selection is local until Save');
 const save=async publish=>{
  await editor.locator(publish?'#publish':'#save').click();
  await editor.waitForFunction(pub=>document.querySelector('#saveStatus')?.textContent?.startsWith(pub?'Publikálva':'Mentve'),publish);
 };
 await save(false);
 const draft=await snapshot(),model=JSON.parse(draft.content_json).pages[pageId].nodes[heading.id];
 assert.equal(model.responsive?.desktop?.fontFamily,'media:'+id);
 assert.equal(draft.is_published,0);
 assert.equal(JSON.parse(draft.content_json).pages[pageId].nodes[rich.id].props.richText.blocks[0].children[0].styles.fontFamily,'media:'+inlineId);
 assert.equal((await viewer.request.get(base+'/media/'+inlineId)).status(),404);

 for(const suffix of ['', '?fontDescriptor=1'])assert.equal((await viewer.request.get(base+'/media/'+id+suffix)).status(),404);
 await editor.reload();await canvas.waitFor();
 await checkFace(editor,canvas,'#editor-media-font-faces','/api/admin/media?id='+id);
 await save(true);
 assert.equal((await snapshot()).is_published,1);
 const descriptor=await viewer.request.get(base+'/media/'+id+'?fontDescriptor=1');
 assert.equal(descriptor.status(),200);
 assert.deepEqual((await descriptor.json()).data,{id,fontWeight:'300 700',fontStyle:'normal'});
 const bytes=await viewer.request.get(base+'/media/'+id);
 assert.equal(bytes.status(),200);assert.equal(bytes.headers()['content-type'],'font/woff2');
 assert.equal(digest(await bytes.body()),digest(fontBytes));
 await anonymous.goto(base+'/p/'+slug);
 const publicNode=anonymous.locator('.visual-editor-node[data-node-id="'+heading.id+'"]');
 await publicNode.waitFor({timeout:30000});
 await checkFace(anonymous,publicNode,'#published-media-font-faces','/media/'+id);
 const publicInline=anonymous.locator('[data-node-id="'+rich.id+'"] span').filter({hasText:'Special'}).first();
 assert.match(await publicInline.evaluate(el=>getComputedStyle(el).fontFamily),new RegExp('creator-font-'+inlineId));
 assert.equal((await viewer.request.get(base+'/media/'+inlineId+'?fontDescriptor=1')).status(),200);
 assert.equal((await viewer.request.get(base+'/media/'+inlineId)).status(),200);
 const inlineLoaded=await anonymous.evaluate(async(id)=>(await document.fonts.load('400 24px "creator-font-'+id+'"','Special')).some(f=>f.status==='loaded'),inlineId);
 assert.equal(inlineLoaded,true);
 // Reopening the exact selected run restores its asset-backed choice. Clear
 // only that inline font, Save (old public stays unchanged), then Publish.
 await richNode.evaluate(el=>el.click());
 await editor.locator('.inspector-tabs button').nth(1).evaluate(el=>el.click());
 await surface.evaluate(el=>{el.focus();const node=el.querySelector('p span').firstChild;const range=document.createRange();range.setStart(node,0);range.setEnd(node,node.length);const sel=window.getSelection();sel.removeAllRanges();sel.addRange(range)});
 await editor.evaluate(()=>new Promise(requestAnimationFrame));
 await picker.getByRole('button',{name:'Betűtípus eltávolítása'}).waitFor();
 assert.equal(await editor.getByRole('combobox',{name:'Betűcsalád',exact:true}).inputValue(),'media:'+inlineId);
 await picker.getByRole('button',{name:'Betűtípus eltávolítása'}).click();
 await save(false);
 assert.equal((await viewer.request.get(base+'/media/'+inlineId)).status(),200);
 assert.equal(JSON.parse((await snapshot()).content_json).pages[pageId].nodes[rich.id].props.richText.blocks[0].children.some(run=>run.styles?.fontFamily==='media:'+inlineId),false);
 await save(true);
 assert.equal((await viewer.request.get(base+'/media/'+inlineId)).status(),404);
 assert.equal((await viewer.request.get(base+'/media/'+inlineId+'?fontDescriptor=1')).status(),404);
 assert.equal((await viewer.request.get(base+'/media/'+id)).status(),200);
 assert.deepEqual(errors,[]);
 console.log('RES013-REAL-WOFF2 PASS upload descriptor private draft reload publication anonymous font loaded');
});

// A corrupt/stale historical font token must use the safe fallback without
// emitting an active @font-face or requesting the inaccessible font binary.
test('RES-013 denied font descriptors keep the fallback and suppress binary requests',{timeout:150000},async t=>{
 const {DB,MEDIA,context,base,calls,errors}=await mediaWorkspace(t);
 const id=crypto.randomUUID(),key='sites/site-secondary/media/'+id+'.woff2';
 const font=readFileSync(resolve(root,'public/assets/sanci-v3/type/bricolage-latin.woff2'));
 await MEDIA.put(key,font,{httpMetadata:{contentType:'font/woff2'}});
 await DB.prepare('INSERT INTO media(id,site_id,object_key,original_name,mime_type,size_bytes,alt_text) VALUES(?,?,?,?,?,?,?)').bind(id,'site-secondary',key,'foreign-font.woff2','font/woff2',font.length,'Foreign font').run();
 const pageId=crypto.randomUUID(),slug='font-fallback-'+crypto.randomUUID().replaceAll('-','');
 const model=createPage({id:pageId,name:'Font fallback',slug});
 const node=createNode(NODE_TYPES.HEADING,{name:'Fallback sample',parentId:model.rootId,props:{text:'Safe fallback visible',level:2},style:{fontFamily:'media:'+id,fontSize:'32px'}});
 model.nodes[node.id]=node;model.nodes[model.rootId].children.push(node.id);
 const doc=createDocument(model,{modern:true});doc.siteId='site-default';doc.revision=1;doc.pages[pageId].revision=1;
 const raw=JSON.stringify(doc),revisionId=crypto.randomUUID();
 // Seed a historical snapshot in this isolated DB only; normal Publish
 // explicitly rejects the same foreign-site token.
 await DB.prepare('INSERT INTO pages(id,slug,title,description,content_json,published_content_json,is_published,site_id,sort_order,published_slug,published_title,published_description,published_revision_id,published_at) VALUES(?,?,?,?,?,?,1,?,0,?,?,?,?,CURRENT_TIMESTAMP)').bind(pageId,slug,'Font fallback','',raw,raw,'site-default',slug,'Font fallback','',null).run();
 await DB.prepare('INSERT INTO editor_revisions(id,page_id,version,document_json) VALUES(?,?,?,?)').bind(revisionId,pageId,1,raw).run();
 await DB.prepare('UPDATE pages SET published_revision_id=? WHERE id=?').bind(revisionId,pageId).run();
 const editor=await context.newPage(),viewer=await context.browser().newContext();
 t.after(()=>viewer.close());
 const publicPage=await viewer.newPage();
 for(const p of [editor,publicPage]){p.setDefaultTimeout(25000);p.on('pageerror',e=>errors.push(e.message));}
 const routes=[
  {p:editor,path:'/admin/editor?pageId='+pageId,sheet:'#editor-media-font-faces',selector:'.node[data-node-id="'+node.id+'"]',descriptor:'/api/admin/media'},
  {p:publicPage,path:'/p/'+slug,sheet:'#published-media-font-faces',selector:'.visual-editor-node[data-node-id="'+node.id+'"]',descriptor:'/media/'+id}
 ];
 for(const {p,path,sheet,selector,descriptor} of routes){
  const before=calls.length;
  const [response]=await Promise.all([
   p.waitForResponse(r=>new URL(r.url()).pathname===descriptor&&new URL(r.url()).searchParams.get('fontDescriptor')==='1'),
   p.goto(base+path)
  ]);
  assert.equal(response.status(),404);
  const target=p.locator(selector);await target.waitFor();
  await target.evaluate(async el=>{getComputedStyle(el).fontFamily;await document.fonts.ready});
  assert.match(await target.evaluate(el=>getComputedStyle(el).fontFamily),/system-ui/);
  assert.doesNotMatch(await p.locator(sheet).textContent(),new RegExp('creator-font-'+id),'denied descriptor cannot create an active face');
  assert.equal(await p.evaluate(family=>[...document.fonts].filter(f=>f.family.includes(family)).length,id),0);
  assert.ok(!calls.slice(before).some(c=>{const query=new URLSearchParams(c.query);return c.path===descriptor&&(descriptor.startsWith('/media/')||query.get('id')===id)&&!query.has('fontDescriptor')}),'do not request the denied WOFF2 binary');
 }
 assert.deepEqual(errors,[]);
 console.log('RES013-FALLBACK PASS private/public denial without binary request');
});
