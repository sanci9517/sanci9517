import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,mkdtempSync,rmSync} from 'node:fs';
import {createServer} from 'node:https';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {chromium} from 'playwright';
import worker from '../../src/index.ts';
import {originalVectorFixture} from '../helpers/lottie-vector-fixture.mjs';
import {dotLottieFixture,manifestFixture} from '../helpers/dotlottie-vector-fixture.mjs';

test('EDT-040 actual two-Creator typed Lottie media, separate publication and native playback',{timeout:150000},async t=>{
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'',r2Buckets:['MEDIA'],d1Databases:{DB:'signup-local'}}));
 let browser;
 t.after(async()=>{if(browser)await browser.close();await mf.dispose();});
 const DB=await mf.getD1Database('DB');
 const schema=JSON.parse(readFileSync('docs/evidence/d1-ledger-postflight-2026-11-21.json')).result[0].results;
 for(const kind of ['table','index','trigger','view'])for(const row of schema.filter(x=>x.type===kind&&!x.name.startsWith('_cf_')))await DB.prepare(row.sql).run();
 // Match the already deployed library schema; the November snapshot predates
 // these changes. Run real migration statements, including complete triggers,
 // only against isolated Miniflare D1. Never omit reference guards.
 for(const migration of ['0033_forms_submission_uploads.sql','0034_editor_components_site_registry.sql','0066_editor_site_template_library.sql','0073_editor_component_revision_history.sql','0075_admin_ui_preferences.sql','0076_media_rights_metadata.sql','0077_media_rights_lifecycle.sql','0078_media_asset_caption.sql','0079_media_font_face_descriptors.sql']){
  const source=readFileSync('scripts/pending/'+migration,'utf8').split('\n').filter(line=>!line.trimStart().startsWith('--')).join('\n');
  for(const sql of source.split(/\n(?=(?:CREATE|ALTER)\s)/).map(s=>s.trim()).filter(Boolean))await DB.prepare(sql).run();
  await DB.prepare('INSERT OR IGNORE INTO d1_migrations(name) VALUES(?)').bind(migration).run();
 }
 const certDir=mkdtempSync(join(tmpdir(),'creator-transition-'));
 t.after(()=>rmSync(certDir,{recursive:true,force:true}));
 execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',join(certDir,'key.pem'),'-out',join(certDir,'cert.pem'),'-days','1','-subj','/CN=127.0.0.1','-addext','subjectAltName=IP:127.0.0.1'],{stdio:'ignore'});
 const server=createServer({key:readFileSync(join(certDir,'key.pem')),cert:readFileSync(join(certDir,'cert.pem'))},async(req,res)=>{
  try{
   const chunks=[];for await(const chunk of req)chunks.push(chunk);
   const request=new Request(origin+req.url,{method:req.method,headers:{...req.headers,'CF-Connecting-IP':'203.0.113.99'},...(chunks.length?{body:Buffer.concat(chunks)}:{})});
   const response=/^\/(editor-v2|assets)\//.test(new URL(request.url).pathname)?await env.ASSETS.fetch(request):await worker.fetch(request,env,{});
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
  }catch(e){console.error(e);res.writeHead(500).end('fixture error')}
 });
 await new Promise(done=>server.listen(0,'127.0.0.1',done));t.after(()=>new Promise(done=>server.close(done)));
 const origin='https://127.0.0.1:'+server.address().port;
 const env={DB,MEDIA:await mf.getR2Bucket("MEDIA"),ASSETS:{async fetch(req){
 const path=new URL(typeof req==='string'?req:req.url).pathname;
 if(/^\/assets\/qa-good-qatest[ab]\.png$/.test(path))return new Response(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZ1sAAAAASUVORK5CYII=','base64'),{headers:{'Content-Type':'image/png'}});
 if(!/^\/(assets\/|editor-v2\/|admin-(?:home|forms|schedule|pages|media|design)\.html$|admin-pages-catalog\.js$|admin-login\.html$|admin-design-system\.css$|admin-shell\.(?:js|css)$|visual-page\.html$)/.test(path)||!existsSync('public'+path))return new Response('Not found',{status:404});
 return new Response(readFileSync('public'+path),{headers:{'Content-Type':path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':'text/html'}});
 }},SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',
 SITE_HOST_BINDINGS:JSON.stringify({'127.0.0.1':'site-default'}),CREATOR_SIGNUP_ORIGIN:origin,
 SESSION_SECRET:crypto.randomUUID(),CREATOR_TURNSTILE_KEY:'fixture',CREATOR_TURNSTILE_SECRET:crypto.randomUUID(),CREATOR_SIGNUP_LIMIT:'3'};
 await DB.prepare("INSERT INTO sites(id,slug,name) VALUES('site-default','first','First')").run();
 await DB.prepare("INSERT INTO site_domains(hostname,site_id,status,verified_at,verification_method) VALUES('127.0.0.1','site-default','verified',CURRENT_TIMESTAMP,'fixture')").run();

 const pw=crypto.randomUUID();
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  assert.equal(url,'https://challenges.cloudflare.com/turnstile/v0/siteverify');
  return Response.json({success:true,hostname:'127.0.0.1',action:'creator'});
 });
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});

 const accounts=[];
 for(const slug of ['qatesta','qatestb']){
  const ctx=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1366,height:900}});
  await ctx.route('https://challenges.cloudflare.com/**',r=>r.fulfill({contentType:'text/javascript',body:"document.querySelector('.cf-turnstile').innerHTML='<input name=cf-turnstile-response value=test>'"}));
  const p=await ctx.newPage();p.setDefaultTimeout(15000);p.on('dialog',d=>d.accept());
  await p.goto(origin+'/creator');await p.locator('[name=email]').fill(slug+'@example.com');await p.locator('[name=slug]').fill(slug);await p.locator('[name=name]').fill(slug);await p.locator('[name=password]').fill(pw);await p.locator('[name=repeat]').fill(pw);await p.getByRole('button',{name:'Fiók létrehozása'}).click();await p.waitForURL(origin+'/creator/'+slug);
  await p.goto(origin+'/creator/'+slug+'/editor');await p.locator('.node[data-node-id]').first().waitFor();
  const select=async(id)=>{await p.locator('.node[data-node-id="'+id+'"]').evaluate(el=>el.click());if(await p.locator('#rightDock').evaluate(el=>el.classList.contains('closed')||el.getAttribute('aria-hidden')==='true'))await p.locator('#openInspector').click();await p.locator('.inspector-tabs button').first().click();};
  const add=async(type,query)=>{if(await p.locator('#leftDock').evaluate(el=>el.classList.contains('closed')||el.getAttribute('aria-hidden')==='true'))await p.locator('#editorMenu').click();await p.locator('.tool-rail [data-tab="elements"]').click();await p.locator('#elementSearch').fill(query);const selector='.node[data-node-id]';const before=new Set(await p.locator(selector).evaluateAll(els=>els.map(el=>el.dataset.nodeId)));await p.locator('#elementList [data-palette-add-type="'+type+'"]').first().click();await p.waitForFunction(({selector,before})=>[...document.querySelectorAll(selector)].some(el=>!before.includes(el.dataset.nodeId)),{selector,before:[...before]});return (await p.locator(selector).evaluateAll(els=>els.map(el=>el.dataset.nodeId))).find(id=>!before.has(id));};

  const id=await add('lottie','Lottie');await select(id);await p.locator('#inspectorTabContent').click();
  const field=p.locator('[data-content-key="assetId"]');await field.waitFor();
  const fixture=originalVectorFixture();const archive=slug==='qatestb';const payload=archive?dotLottieFixture():Buffer.from(JSON.stringify(fixture));
  assert.match(await field.locator('input[type=file]').getAttribute('accept'),/\.lottie/);
  const [uploaded]=await Promise.all([p.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/creator/'+slug+'/media'),field.locator('input[type=file]').setInputFiles({name:'vector-'+slug+(archive?'.lottie':'.json'),mimeType:archive?'application/zip+dotlottie':'application/json',buffer:payload})]);
  assert.ok([200,201].includes(uploaded.status()),await uploaded.text());const assetId=(await uploaded.json()).data.id;
  await p.waitForFunction(({id,assetId})=>document.querySelector('.node[data-node-id="'+id+'"] [data-lottie-asset-id]')?.dataset.lottieAssetId===assetId,{id,assetId});
  const host=p.locator('.node[data-node-id="'+id+'"] [data-lottie-asset-id]');await host.scrollIntoViewIfNeeded();await host.locator('svg').waitFor();
  const [saved]=await Promise.all([p.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/creator/'+slug+'/document'),p.locator('#save').click()]);assert.equal(saved.status(),200,await saved.text());
  const privatePage=await ctx.request.get(origin+'/creator/'+slug+'/media?id='+assetId);assert.equal(privatePage.status(),200);assert.equal(privatePage.headers()['content-type'],'application/json');assert.deepEqual(await privatePage.json(),fixture);
  if(archive){
   const before=await DB.prepare('SELECT COUNT(*) n FROM media WHERE site_id=(SELECT id FROM sites WHERE slug=?)').bind(slug).first();
   const rejected=await ctx.request.post(origin+'/creator/'+slug+'/media?name=invalid.lottie',{headers:{Origin:origin,'Content-Type':'application/zip+dotlottie'},data:dotLottieFixture({...manifestFixture(),stateMachines:[{id:'forbidden'}]})});assert.equal(rejected.status(),415);
   const duplicate=await ctx.request.post(origin+'/creator/'+slug+'/media?name=canonical.json',{headers:{Origin:origin,'Content-Type':'application/json'},data:Buffer.from(JSON.stringify(fixture))});assert.equal(duplicate.status(),200,await duplicate.text());assert.equal((await duplicate.json()).data.id,assetId);
   assert.deepEqual(await DB.prepare('SELECT COUNT(*) n FROM media WHERE site_id=(SELECT id FROM sites WHERE slug=?)').bind(slug).first(),before);
  }
  const stillPrivate=await ctx.request.get(origin+'/creator/'+slug+'/published-media/'+assetId);assert.equal(stillPrivate.status(),404);
  await p.reload();await p.locator('.node[data-node-id="'+id+'"] [data-lottie-asset-id]').waitFor();
  await select(id);await p.locator('#inspectorTabContent').click();
  await p.getByRole('textbox',{name:'Animáció leírása',exact:true}).fill('Vektor '+slug);await p.getByRole('textbox',{name:'Animáció leírása',exact:true}).press('Tab');
  if(slug==='qatestb'){await p.getByRole('combobox',{name:'Lejátszás',exact:true}).selectOption('inView');await p.getByRole('combobox',{name:'Képarány',exact:true}).selectOption('portrait');}
  if(archive){
   const rights=async data=>ctx.request.patch(origin+'/creator/'+slug+'/media?id='+assetId,{headers:{Origin:origin,'Content-Type':'application/json'},data});
   const readPages=async()=>DB.prepare('SELECT id,content_json,published_content_json,published_revision_id FROM pages WHERE site_id=(SELECT id FROM sites WHERE slug=?) ORDER BY id').bind(slug).all();
   assert.equal((await rights({rightsConsentStatus:'revoked'})).status(),200);
   const before=await readPages();
   const [declined]=await Promise.all([p.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/creator/'+slug+'/document'),p.locator('#publish').click()]);
   assert.equal(declined.status(),409,await declined.text());assert.equal((await declined.json()).error.code,'MEDIA_RIGHTS_RESTRICTED');assert.deepEqual((await readPages()).results,before.results);
   assert.equal((await ctx.request.get(origin+'/creator/'+slug+'/published-media/'+assetId)).status(),404);
   assert.equal((await rights({rightsConsentStatus:'granted'})).status(),200);
  }
  const [published]=await Promise.all([p.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/creator/'+slug+'/document'),p.locator('#publish').click()]);assert.equal(published.status(),200,await published.text());
  await p.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Publikálva'));
  accounts.push({slug,ctx,p,id,assetId});
 }
 const setPolicy=async(a,policy)=>{
  await a.p.goto(origin+'/creator/'+a.slug+'/design');
  await a.p.getByRole('button',{name:'Animációk',exact:true}).click();
  await a.p.getByLabel('Webhely animációi',{exact:true}).selectOption(policy);
  await a.p.locator('#save').click();await a.p.locator('#status').getByText('Piszkozat mentve. Az élő oldalak változatlanok.',{exact:true}).waitFor();
  await a.p.locator('#publish').click();const dialog=a.p.getByRole('dialog',{name:'Közös stílusok közzététele'});await dialog.waitFor();await dialog.getByRole('button',{name:'Stílusok közzététele',exact:true}).click();await a.p.locator('#status').getByText('A közös webhelystílusok publikálva.',{exact:true}).waitFor();
 };
 await setPolicy(accounts[1],'subtle');
 const visitor=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1366,height:900},reducedMotion:'no-preference'});
 const page=await visitor.newPage();page.setDefaultTimeout(15000);
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 for(const a of accounts){
  const other=accounts.find(b=>b!==a);
  assert.equal((await a.ctx.request.get(origin+'/creator/'+a.slug+'/media?id='+other.assetId)).status(),404);
  assert.equal((await visitor.request.get(origin+'/creator/'+a.slug+'/published-media/'+other.assetId)).status(),404);
  await page.goto(origin+'/'+a.slug);
  const host=page.locator('.visual-editor-node[data-node-id="'+a.id+'"] [data-lottie-asset-id]');await host.waitFor();await host.scrollIntoViewIfNeeded();await host.locator('svg').waitFor();
  assert.equal(await host.locator('[data-lottie-frame]').getAttribute('aria-label'),'Vektor '+a.slug);
  if(a.slug==='qatestb'){
   await page.waitForFunction(()=>window.lottie?.getRegisteredAnimations().some(a=>a.currentFrame>0&&a.playSpeed===.5));
   assert.equal(await host.getAttribute('data-lottie-mode'),'inView');assert.equal(await host.locator('[data-lottie-frame]').evaluate(el=>getComputedStyle(el).aspectRatio),'9 / 16');
  }else{
   const before=await host.locator('svg').innerHTML();await host.locator('[data-lottie-play]').click();
   await page.waitForFunction(({id,before})=>{const svg=document.querySelector('[data-node-id="'+id+'"] [data-lottie-frame] svg');return svg&&svg.innerHTML!==before},{id:a.id,before});
  }
  await page.emulateMedia({reducedMotion:'reduce'});await page.waitForFunction(id=>document.querySelector('[data-node-id="'+id+'"] [data-lottie-play]')?.disabled===true,a.id);
  await page.emulateMedia({reducedMotion:'no-preference'});await page.waitForFunction(id=>document.querySelector('[data-node-id="'+id+'"] [data-lottie-play]')?.disabled===false,a.id);
  await host.evaluate(el=>globalThis.previousLottieHost=el);await page.setViewportSize({width:390,height:844});
  await page.waitForFunction(id=>{const el=document.querySelector('[data-node-id="'+id+'"] [data-lottie-asset-id]');if(!el||globalThis.previousLottieHost?.isConnected)return false;el.scrollIntoView({block:'center'});return el.dataset.lottieState==='ready'&&Boolean(el.querySelector('svg'))},a.id);
  assert.equal(await host.evaluate(el=>el.getBoundingClientRect().width<=window.innerWidth),true);
  assert.equal(await page.evaluate(()=>window.lottie.getRegisteredAnimations().every(a=>a.currentFrame===0&&a.isPaused)),true,'responsive rerender cannot replay automatically');
  await page.setViewportSize({width:1366,height:900});
 }
 await setPolicy(accounts[1],'static');await page.goto(origin+'/'+accounts[1].slug);const stopped=page.locator('[data-lottie-asset-id]');await stopped.waitFor();await stopped.scrollIntoViewIfNeeded();await stopped.locator('svg').waitFor();assert.equal(await stopped.locator('button').isDisabled(),true);assert.equal(await page.evaluate(()=>window.lottie.getRegisteredAnimations().every(a=>a.currentFrame===0&&a.isPaused)),true);
 assert.deepEqual(errors,[]);
});
