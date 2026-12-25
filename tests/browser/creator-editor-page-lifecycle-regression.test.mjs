import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {chromium} from 'playwright';
import worker from '../../src/index.ts';
import {handle} from '../../src/routes/auth/creator-workspace.ts';
import {validateDocument,createDocument,createNode,createPage} from '../../public/editor-v2/core/schema.js';
import {readPublicSchedule} from '../../src/core/schedule-read.ts';
import {captureEditorBlock} from '../../public/editor-v2/core/editor-blocks.js';

test('Creator archive/restore/delete acknowledges successful cascade and refreshes the UI',{timeout:300000},async t=>{
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'',r2Buckets:['MEDIA'],d1Databases:{DB:'signup-local'}}));
 let browser;
 // Playwright routes can still be servicing a final navigation when the test
 // body returns. Close Chromium before disposing the Miniflare bindings those
 // routes use, otherwise an in-flight Worker request can hit a poisoned D1 stub.
 t.after(async()=>{if(browser)await browser.close();await mf.dispose();});
 const DB=await mf.getD1Database('DB');
 const schema=JSON.parse(readFileSync('docs/evidence/d1-ledger-postflight-2026-11-21.json')).result[0].results;
 for(const kind of ['table','index','trigger','view'])for(const row of schema.filter(x=>x.type===kind&&!x.name.startsWith('_cf_')))await DB.prepare(row.sql).run();
 // Match the already deployed library schema; the November snapshot predates
 // these changes. Run real migration statements, including complete triggers,
 // only against isolated Miniflare D1. Never omit reference guards.
 for(const migration of ['0034_editor_components_site_registry.sql','0066_editor_site_template_library.sql','0073_editor_component_revision_history.sql','0075_admin_ui_preferences.sql','0076_media_rights_metadata.sql','0077_media_rights_lifecycle.sql','0078_media_asset_caption.sql','0079_media_font_face_descriptors.sql']){
  const source=readFileSync('scripts/pending/'+migration,'utf8').split('\n').filter(line=>!line.trimStart().startsWith('--')).join('\n');
  for(const sql of source.split(/\n(?=(?:CREATE|ALTER)\s)/).map(s=>s.trim()).filter(Boolean))await DB.prepare(sql).run();
  await DB.prepare('INSERT OR IGNORE INTO d1_migrations(name) VALUES(?)').bind(migration).run();
 }
 const origin='https://platform.test';
 const env={DB,MEDIA:await mf.getR2Bucket("MEDIA"),ASSETS:{async fetch(req){
 const path=new URL(typeof req==='string'?req:req.url).pathname;
 if(!/^\/(assets\/|editor-v2\/|admin-(?:home|forms|schedule|pages|media|design)\.html$|admin-pages-catalog\.js$|admin-login\.html$|admin-design-system\.css$|admin-shell\.(?:js|css)$|visual-page\.html$)/.test(path)||!existsSync('public'+path))return new Response('Not found',{status:404});
 return new Response(readFileSync('public'+path),{headers:{'Content-Type':path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':'text/html'}});
 }},SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',
 SITE_HOST_BINDINGS:JSON.stringify({'platform.test':'site-default'}),CREATOR_SIGNUP_ORIGIN:origin,
 CREATOR_TURNSTILE_KEY:'fixture',CREATOR_TURNSTILE_SECRET:crypto.randomUUID(),CREATOR_SIGNUP_LIMIT:'3'};
 await DB.prepare("INSERT INTO sites(id,slug,name) VALUES('site-default','first','First')").run();
 await DB.prepare("INSERT INTO site_domains(hostname,site_id,status,verified_at,verification_method) VALUES('platform.test','site-default','verified',CURRENT_TIMESTAMP,'fixture')").run();
 const pw=crypto.randomUUID();
 const call=(path,body,cookie='',source=origin)=>worker.fetch(new Request(origin+'/creator'+path,{method:body?'POST':'GET',headers:{Origin:source,'Content-Type':'application/json',Cookie:cookie},body:body?JSON.stringify(body):undefined}),env,{});
 const credentials=slug=>({slug,password:pw,challenge:'test'});
 const payload=slug=>({...credentials(slug),name:slug,email:slug+'@example.com'});
 const fake=t.mock.method(globalThis,'fetch',async(url,init)=>{
  assert.equal(url,'https://challenges.cloudflare.com/turnstile/v0/siteverify');
  const challenge=init.body.get('response');
  assert.equal(init.body.get('secret'),env.CREATOR_TURNSTILE_SECRET);
  return Response.json({success:challenge!=='invalid',hostname:challenge==='foreign'?'other.test':'platform.test',action:challenge==='wrong'?'other':'creator'});
 });
 for(const bad of ['admin','adasrend','kozosseg','rolam','visual-page','chatbot-overlay','API','a/b','a--b','first.','a%20b','-test'])assert.equal(handle(bad),'');
 for(const challenge of ['invalid','foreign','wrong'])assert.equal((await call('/register',{...payload('demo'),challenge})).status,403);
 assert.equal((await worker.fetch(new Request('https://other.test/creator'),env,{})).status,421);
 assert.equal((await worker.fetch(new Request(origin+'/creator'),{...env,CREATOR_TURNSTILE_SECRET:undefined},{})).status,404);
 assert.equal((await call('/register',payload('first'))).status,409);
 assert.equal((await call('/register',payload('demo'),'','https://foreign.test')).status,403);
 assert.equal((await call('/register',{...payload('demo'),siteId:'site-default'})).status,403);
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 const evidence=[];
 const check=(name,detail)=>{evidence.push({name,detail});console.log('QA-PASS '+name+' '+detail)};
 const routeContext=async opts=>{
  const context=await browser.newContext(opts);
  await context.route('**/*',async route=>{
   const r=route.request();
   if(r.url().startsWith('https://challenges.cloudflare.com/'))return route.fulfill({contentType:'text/javascript',body:"document.querySelector('.cf-turnstile').innerHTML='<input type=hidden name=cf-turnstile-response value=test>'"});
   assert.equal(new URL(r.url()).origin,origin,'No request to live services');
   const res=/^\/(editor-v2|assets)\//.test(new URL(r.url()).pathname)?await env.ASSETS.fetch(r.url()):await worker.fetch(new Request(r.url(),{method:r.method(),headers:await r.allHeaders(),body:r.postDataBuffer()}),env,{});
   await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
  });
  return context;
 };
 const a=await routeContext({viewport:{width:1366,height:900}}),b=await routeContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),anon=await routeContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const pa=await a.newPage(),pb=await b.newPage(),pv=await anon.newPage();
 for(const p of [pa,pb,pv]){p.setDefaultTimeout(15000);p.on('dialog',d=>d.accept());}
 const register=async(p,slug,name)=>{
  await p.goto(origin+'/creator');
  await p.locator('[name=email]').fill(slug+'@example.com');
  await p.locator('[name=slug]').fill(slug);
  await p.locator('[name=name]').fill(name);
  await p.locator('[name=password]').fill(pw);await p.locator('[name=repeat]').fill(pw);
  await p.getByRole('button',{name:'Fiók létrehozása'}).click();await p.waitForURL(origin+'/creator/'+slug);
  await p.getByRole('heading',{name,exact:true}).waitFor();
 };

 await register(pa,'qatesta','QA A');await pa.goto(origin+'/creator/qatesta/editor');await pa.locator('.node[data-content-type=heading]').waitFor();
 const original=await pa.locator('#pageSelect').inputValue();
 const pageList=async()=>await pa.evaluate(async()=>{const r=await fetch('/creator/qatesta/pages',{cache:'no-store'});return {status:r.status,payload:await r.json()}});
 const originals=await pageList();assert.equal(originals.status,200);assert.equal(originals.payload.data.length,1);
 const dialogs=[];pa.on('dialog',d=>dialogs.push({type:d.type(),message:d.message()}));
 await pa.locator('#newPage').click();await pa.locator('#newPageDialog[open]').waitFor();await pa.locator('#newPageName').fill('D06 Delete QA');await pa.locator('#newPageSlug').fill('d06-delete-qa');await pa.locator('#createNewPage').click();
 await pa.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent.includes('Új piszkozat megnyitva'));
 const id=await pa.locator('#pageSelect').inputValue();assert.notEqual(id,original);
 const panel=pa.locator('#leftPanelPages');if(!await panel.isVisible())await pa.locator('#editorMenu').click();if(!await panel.isVisible())await pa.locator('#leftTabPages').click();await panel.waitFor({state:'visible'});
 const row=pa.locator('.page-row').filter({hasText:'D06 Delete QA'});await row.waitFor();const before=await pageList();assert.equal(before.payload.data.length,2);
 const archive=pa.waitForResponse(r=>r.request().method()==='PATCH'&&new URL(r.url()).pathname==='/creator/qatesta/page-management');await row.getByRole('button',{name:'Oldal archiválása: D06 Delete QA'}).click();const ar=await archive;assert.equal(ar.status(),200,await ar.text());
 await row.getByRole('button',{name:'Oldal visszaállítása piszkozatként: D06 Delete QA'}).waitFor();
 const restore=pa.waitForResponse(r=>r.request().method()==='PATCH'&&new URL(r.url()).pathname==='/creator/qatesta/page-management');await row.getByRole('button',{name:'Oldal visszaállítása piszkozatként: D06 Delete QA'}).click();const re=await restore;assert.equal(re.status(),200,await re.text());await row.locator('.page-delete').waitFor();
 const del=pa.waitForResponse(r=>r.request().method()==='DELETE'&&new URL(r.url()).pathname==='/creator/qatesta/page-management');await row.locator('.page-delete').click();const de=await del;assert.equal((await de.json()).data?.deleted,true);assert.equal(de.status(),200);let hidden=false;try{await row.waitFor({state:'detached',timeout:8000});hidden=true}catch{}
 const noAlerts=dialogs.every(x=>x.type==='confirm');const immediate=await row.count();const status=await pa.locator('#saveStatus').textContent();
 await pa.reload();await pa.locator('.node[data-content-type=heading]').waitFor();const after=await pageList();
 const result={immediate,hidden,noAlerts,dialogs,status,afterCount:after.payload.data.length,originalPreserved:JSON.stringify(after.payload.data.map(({listLifecycleToken,...r})=>r))===JSON.stringify(originals.payload.data.map(({listLifecycleToken,...r})=>r)),deletedPublicStatus:(await pv.goto(origin+'/qatesta/d06-delete-qa')).status()};
 console.log('D06-REAL-LOCAL-DELETE '+JSON.stringify(result));assert.equal(result.immediate,0);assert.equal(result.hidden,true);assert.equal(result.noAlerts,true);assert.equal(result.afterCount,1);assert.equal(result.originalPreserved,true);assert.equal(after.payload.data[0].id,original);assert.equal(result.deletedPublicStatus,404);
 if(process.env.QA_EVIDENCE_DIR){const {writeFileSync}=await import('node:fs');writeFileSync(process.env.QA_EVIDENCE_DIR+'/delete-qa.json',JSON.stringify(result,null,2));await pa.screenshot({path:process.env.QA_EVIDENCE_DIR+'/delete-qa.png'})}
});
