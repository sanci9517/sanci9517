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

test('EDT-040 site authored static motion preference is tenant scoped and separately published',{timeout:210000},async t=>{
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
 if(path==='/assets/qa-motion-video.webm')return new Response(readFileSync('tests/fixtures/editor-sample.webm'),{headers:{'Content-Type':'video/webm'}});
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
  const openMotion=async id=>{await select(id);const group=p.locator('.inspector-group-title').filter({hasText:/^Animáció(?:\s*\d+)?$/});if(await group.getAttribute('aria-expanded')==='false')await group.click();};
  const cssId=await add('heading','heading');await openMotion(cssId);await p.locator('[data-property-id="motion.entry"] select').selectOption('sanci-entry-left');await p.locator('[data-property-id="motion.duration"] select').selectOption('800ms');await p.locator('[data-property-id="motion.delay"] select').selectOption('1000ms');
  const nativeId=await add('heading','heading');await openMotion(nativeId);const panel=p.locator('[data-motion-keyframes-inspector]');await panel.locator('[data-motion-keyframes-action="new"]').click();await panel.locator('[data-motion-keyframe-field="duration"]').fill('2000');await panel.locator('[data-motion-keyframes-action="apply"]').click();
  const modalId=await add('modal','modal');await select(modalId);await p.locator('#inspectorTabContent').click();await p.getByRole('combobox',{name:'Ablak animációja',exact:true}).selectOption('rise');await p.getByRole('textbox',{name:'Ablak címe',exact:true}).fill('Modal '+slug);await p.getByRole('textbox',{name:'Ablak címe',exact:true}).press('Tab');
  const videoId=await add('video','video');await select(videoId);await p.locator('#inspectorTabContent').click();
  await p.getByLabel('Külső média címe',{exact:true}).fill('/assets/qa-motion-video.webm');await p.getByLabel('Külső média címe',{exact:true}).press('Tab');
  await p.getByRole('checkbox',{name:'Némítás',exact:true}).check();
  await p.getByRole('checkbox',{name:'Automatikus indítás némítva',exact:true}).check();
  await p.getByRole('checkbox',{name:'Lejátszó vezérlők',exact:true}).uncheck();
  const carouselId=await add('carousel','carousel');await select(carouselId);await p.locator('#inspectorTabContent').click();
  const repeater=p.locator('.content-repeater[data-content-key="items"]');
  for(let i=await repeater.locator(':scope > fieldset').count();i<2;i++)await repeater.getByRole('button',{name:'Lapozható képek hozzáadása',exact:true}).click();
  for(let i=0;i<2;i++){
   const row=repeater.locator(':scope > fieldset').nth(i);
   await row.getByLabel('Külső média címe',{exact:true}).fill('/assets/qa-good-'+slug+'.png');
   await row.getByLabel('Képleírás',{exact:true}).fill('QA '+slug+' '+i);
  }
  await p.getByRole('checkbox',{name:'Automatikus lapozás a nyilvános oldalon',exact:true}).check();
  const canvasVideo=p.locator('.node[data-node-id="'+videoId+'"] video');
  assert.equal(await canvasVideo.evaluate(el=>!el.autoplay&&el.controls),true,'Editor preserves controls and never autoplays authored background video');
  const canvasRotate=p.locator('.node[data-node-id="'+carouselId+'"] [data-carousel-rotation]');
  await canvasRotate.waitFor();assert.equal(await canvasRotate.isDisabled(),false);assert.match(await canvasRotate.textContent(),/indítása/,'Editor carousel requires explicit preview');
  const [published]=await Promise.all([p.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/creator/'+slug+'/document'),p.locator('#publish').click()]);assert.equal(published.status(),200,await published.text());
  await p.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Publikálva'));
  accounts.push({slug,ctx,p,cssId,nativeId,modalId,videoId,carouselId});
 }
 const visitorContext=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1366,height:900},reducedMotion:'no-preference'});
 await visitorContext.addInitScript(ids=>{Object.defineProperty(navigator,'hardwareConcurrency',{value:8,configurable:true});const original=Element.prototype.animate;globalThis.nativeMotionCalls=0;Element.prototype.animate=function(...args){const result=original.apply(this,args);if(ids.includes(this.getAttribute('data-node-id'))){globalThis.nativeMotionCalls++;result.pause()}return result;};},accounts.map(f=>f.nativeId));
 const visitor=await visitorContext.newPage();visitor.setDefaultTimeout(15000);
 const publicState=async(f,expected,page=visitor)=>{
  assert.equal((await page.goto(origin+'/'+f.slug)).status(),200);
  const css=page.locator('.visual-editor-node[data-node-id="'+f.cssId+'"]'),native=page.locator('.visual-editor-node[data-node-id="'+f.nativeId+'"]');await native.waitFor();
  assert.equal(await page.locator('#content-canvas').getAttribute('data-creator-motion-policy'),expected);
  const video=page.locator('.visual-editor-node[data-node-id="'+f.videoId+'"] video'),carousel=page.locator('.visual-editor-node[data-node-id="'+f.carouselId+'"] [data-carousel-rotate]');
  const rotate=page.locator('.visual-editor-node[data-node-id="'+f.carouselId+'"] [data-carousel-rotation]');
  await video.waitFor({state:'attached'});await rotate.waitFor();
  const reduced=expected==='static'||await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
  assert.deepEqual(await video.evaluate(el=>({autoplay:el.autoplay,controls:el.controls,muted:el.muted})),{autoplay:!reduced,controls:reduced,muted:true},'authored background video respects effective site and OS policy');
  assert.equal(await rotate.isDisabled(),reduced,'carousel autoplay is disabled by site static or OS preference');
  if(reduced){
   assert.equal(await carousel.getAttribute('data-carousel-rotating'),null);
   assert.equal(await rotate.textContent(),'Automatikus lapozás kikapcsolva (csökkentett mozgás)');
  }else assert.match(await rotate.textContent(),/leállítása/,'normal policy allows opt-in carousel rotation');

  if(expected==='static'){
   assert.equal(await css.evaluate(el=>getComputedStyle(el).animationName),'none');
   assert.equal(await page.evaluate(()=>globalThis.nativeMotionCalls),0);
   assert.equal(await native.evaluate(el=>el.getAnimations().length),0);
   const m=page.locator('.visual-editor-node[data-node-id="'+f.modalId+'"]'),trigger=m.locator('[data-creator-modal-open]'),dialog=m.locator('dialog');await trigger.click();
   assert.equal(await dialog.evaluate(el=>el.open&&el.matches(':modal')&&!el.inert),true);
   assert.equal(await dialog.evaluate(el=>getComputedStyle(el).transitionDuration),'0s');
   await page.keyboard.press('Escape');assert.equal(await dialog.evaluate(el=>el.open),false);assert.equal(await trigger.evaluate(el=>document.activeElement===el),true);

  }else if(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)){
   assert.equal(await css.evaluate(el=>getComputedStyle(el).animationName),'none');assert.equal(await page.evaluate(()=>globalThis.nativeMotionCalls),0);
  }else{
   await page.waitForFunction(()=>globalThis.nativeMotionCalls>0);
   assert.equal(await css.evaluate(el=>getComputedStyle(el).animationName),'sanci-entry-left');
   if(expected==='subtle'){
    const first=await native.evaluate(el=>el.getAnimations()[0].effect.getKeyframes()[0]);assert.match(first.transform,/translate\(0px, 6px\)/);assert.ok(Math.abs(Number(first.opacity)-.7)<1e-5);
    const x=await css.evaluate(el=>{const a=el.getAnimations().find(a=>a.animationName==='sanci-entry-left');a.pause();a.currentTime=1000;return new DOMMatrix(getComputedStyle(el).transform).e;});assert.ok(Math.abs(x+8)<.2,'half CSS translation: '+x);
   }

  }
 };
 await publicState(accounts[0],'system');await publicState(accounts[1],'system');
 const {p,slug}=accounts[0];await p.goto(origin+'/creator/'+slug+'/design');
 await p.getByRole('button',{name:'Animációk',exact:true}).click();
 await p.getByLabel('Webhely animációi',{exact:true}).selectOption('static');
 await p.locator('#save').click();await p.locator('#status').getByText('Piszkozat mentve. Az élő oldalak változatlanok.',{exact:true}).waitFor();
 const draftEditor=await accounts[0].ctx.newPage();await draftEditor.goto(origin+'/creator/'+slug+'/editor');await draftEditor.locator('.page-canvas[data-creator-motion-policy="static"]').waitFor();await draftEditor.close();
 await publicState(accounts[0],'system');await publicState(accounts[1],'system');
 await p.locator('#publish').click();const dialog=p.getByRole('dialog',{name:'Közös stílusok közzététele'});await dialog.waitFor();await dialog.getByRole('button',{name:'Stílusok közzététele',exact:true}).click();await p.locator('#status').getByText('A közös webhelystílusok publikálva.',{exact:true}).waitFor();
 await publicState(accounts[0],'static');await publicState(accounts[1],'system');

 await p.getByLabel('Webhely animációi',{exact:true}).selectOption('subtle');
 await p.locator('#save').click();await p.locator('#status').getByText('Piszkozat mentve. Az élő oldalak változatlanok.',{exact:true}).waitFor();await publicState(accounts[0],'static');
 await p.locator('#publish').click();await dialog.waitFor();await dialog.getByRole('button',{name:'Stílusok közzététele',exact:true}).click();await p.locator('#status').getByText('A közös webhelystílusok publikálva.',{exact:true}).waitFor();
 await publicState(accounts[0],'subtle');await publicState(accounts[1],'system');
 await visitor.emulateMedia({reducedMotion:'reduce'});await publicState(accounts[1],'system');await publicState(accounts[0],'subtle');
 const limited=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1366,height:900},reducedMotion:'no-preference'});
 await limited.addInitScript(ids=>{Object.defineProperty(navigator,'hardwareConcurrency',{value:2,configurable:true});const original=Element.prototype.animate;globalThis.nativeMotionCalls=0;Element.prototype.animate=function(...args){const result=original.apply(this,args);if(ids.includes(this.getAttribute('data-node-id'))){globalThis.nativeMotionCalls++;result.pause()}return result;};},accounts.map(f=>f.nativeId));
 const low=await limited.newPage();low.setDefaultTimeout(15000);
 await p.getByLabel('Webhely animációi',{exact:true}).selectOption('adaptive');
 await p.locator('#save').click();await p.locator('#status').getByText('Piszkozat mentve. Az élő oldalak változatlanok.',{exact:true}).waitFor();
 await publicState(accounts[0],'subtle',low);
 await p.locator('#publish').click();await dialog.waitFor();await dialog.getByRole('button',{name:'Stílusok közzététele',exact:true}).click();await p.locator('#status').getByText('A közös webhelystílusok publikálva.',{exact:true}).waitFor();
 await low.setViewportSize({width:390,height:844});await publicState(accounts[0],'static',low);
 assert.equal(await low.evaluate(()=>JSON.parse(document.getElementById('creator-snapshot').textContent).tokens.motion.policy),'adaptive','visitor fallback never changes authored snapshot');
 await publicState(accounts[1],'system',low);
 await visitor.emulateMedia({reducedMotion:'no-preference'});await publicState(accounts[0],'system');await publicState(accounts[1],'system');
 await p.reload();assert.equal(await p.getByLabel('Webhely animációi',{exact:true}).inputValue(),'adaptive','visitor cannot persist its resolved policy');
 await low.close();await limited.close();

});
