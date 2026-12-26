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

test('EDT-020 real two Creator named container responsive layouts over loopback HTTPS',{timeout:150000},async t=>{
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
  await select(await p.locator('.node[data-node-id]').first().getAttribute('data-node-id'));
  const outer=await add('container','Container');await select(outer);
  await p.getByLabel('A gyermekek ezt a konténert mérjék',{exact:true}).check();
  const field=p.locator('[data-property-id="size.width"]');const sizeTitle=field.locator('xpath=ancestor::section[1]').locator(':scope > .inspector-group-title');if(await sizeTitle.getAttribute('aria-expanded')==='false')await sizeTitle.click();await field.locator('.dimension-controls select:not(.property-token-picker)').selectOption('px');
  const width=slug==='qatesta'?320:700;
  const number=field.locator('.dimension-controls input[type="number"]');await number.fill(String(width));await number.press('Tab');
  const inner=await add('grid','Grid');await select(inner);
  assert.equal(await p.locator('.node[data-node-id="'+outer+'"] .node[data-node-id="'+inner+'"]').count(),1);
  await p.getByLabel('Szülő konténer szélességhatára',{exact:true}).selectOption('480');
  await p.getByLabel('Elrendezés keskeny konténerben',{exact:true}).selectOption('stack');
  for(let n=0;n<3;n++){await select(inner);await add('text','Text');}
  await select(inner);
  const canvas=p.locator('.node[data-node-id="'+inner+'"]');assert.equal(await canvas.getAttribute('data-creator-container-rule'),'480-stack');
  assert.equal(await canvas.evaluate(el=>getComputedStyle(el).display),width<480?'flex':'grid');

  await p.getByRole('button',{name:'Konténerszabály másolása',exact:true}).click();
  await select(outer);const second=await add('grid','Grid');await select(second);
  await p.getByRole('button',{name:'Konténerszabály beillesztése',exact:true}).click();
  assert.equal(await p.locator('.node[data-node-id="'+second+'"]').getAttribute('data-creator-container-rule'),'480-stack');
  await add('text','Text');await select(second);
  await p.evaluate(()=>window.sanciEditor.showLeftTab('layers',{save:false}));
  await p.locator('.layer-row[data-node-id="'+inner+'"]').click();await p.locator('.layer-row[data-node-id="'+second+'"]').click({modifiers:['Control']});
  const batch=p.locator('.multi-inspector .container-responsive-inspector');await batch.waitFor();
  await batch.getByLabel('Közös konténer-szélességhatár',{exact:true}).selectOption('640');
  for(const id of [inner,second])assert.equal(await p.locator('.node[data-node-id="'+id+'"]').getAttribute('data-creator-container-rule'),'640-stack');
  await p.locator('#undo').click();
  for(const id of [inner,second])assert.equal(await p.locator('.node[data-node-id="'+id+'"]').getAttribute('data-creator-container-rule'),'480-stack');
  // No-code native horizontal section and independent responsive animation.
  const rootId=await p.locator('.node[data-node-id]').first().getAttribute('data-node-id');await select(rootId);const rail=await add('container','Container');await select(rail);
  const control=async id=>{const f=p.locator('[data-property-id="'+id+'"]'),title=f.locator('xpath=ancestor::section[1]').locator(':scope > .inspector-group-title');if(await title.getAttribute('aria-expanded')==='false')await title.click();return f};
  const pick=async(id,value)=>{const f=await control(id);await f.locator('select:not(.property-token-picker)').selectOption(value)};
  const px=async(id,value)=>{const f=await control(id);await f.locator('.dimension-controls select:not(.property-token-picker)').selectOption('px');const input=f.locator('.dimension-controls input[type="number"]');await input.fill(String(value));await input.press('Tab')};
  await pick('layout.display','flex');await pick('flex.direction','row');await pick('flex.wrap','nowrap');await pick('position.position','relative');await pick('layout.overflowX','auto');await px('size.width',400);await px('size.height',100);
  let horizontal=null;
  for(const [w,isTarget] of [[500,false],[120,true],[500,false]]){await select(rail);const child=await add('text','Text');await select(child);await px('size.width',w);await px('size.height',60);const shrink=(await control('flex.shrink')).locator('input[type="number"]');await shrink.fill('0');await shrink.press('Tab');if(isTarget)horizontal=child;}
  await select(horizontal);const hGroup=p.locator('.inspector-group-title').filter({hasText:/^Animáció(?:\s*\d+)?$/});if(await hGroup.getAttribute('aria-expanded')==='false')await hGroup.click();const hPanel=p.locator('[data-motion-keyframes-inspector]');await hPanel.locator('details[data-motion-factory-gallery] summary').click();await hPanel.locator('[data-motion-keyframe-field="presetQuery"]').fill('horizontal');await hPanel.locator('[data-motion-keyframes-action="preset-load"]').click();const hStart=slug==='qatesta'?90:85;await hPanel.locator('[data-motion-keyframe-field="scrollStart"]').fill(String(hStart));await hPanel.locator('[data-motion-keyframes-action="apply"]').click();await p.locator('#undo').click();await hPanel.locator('[data-motion-keyframes-action="new"]').waitFor();await p.locator('#redo').click();assert.equal(await hPanel.locator('[data-motion-keyframe-field="trigger"]').inputValue(),'horizontal-progress');
  await p.locator('[data-motion-preview-action="play"]').click();await p.waitForFunction(id=>document.querySelector('.node[data-node-id="'+id+'"]')?.getAnimations().some(a=>a.effect.getKeyframes().some(k=>k.transform?.includes('scale(1.03)'))),horizontal);await p.locator('[data-motion-preview-action="stop"]').click();
  await p.locator('.canvas-device-btn[data-device="mobile"]').click();await hPanel.locator('[data-motion-keyframes-action="off"]').click();await p.locator('.canvas-device-btn[data-device="desktop"]').click();await select(rail);
  const pageId=await p.locator('#pageSelect').inputValue();
  const save=async(publish)=>{
   const [r]=await Promise.all([p.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/creator/'+slug+'/document'),p.locator(publish?'#publish':'#save').click()]);
   assert.equal(r.status(),200,await r.text());assert.equal(r.request().postDataJSON().publish,publish);
   await p.waitForFunction(publish=>document.querySelector('#saveStatus')?.textContent?.startsWith(publish?'Publikálva':'Mentve'),publish);
   const row=await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=?').bind(pageId).first(),draft=JSON.parse(row.content_json).pages[pageId].nodes;
   assert.equal(draft[outer].metadata.containerResponsive.measure,true);assert.equal(draft[inner].metadata.containerResponsive.mode,'stack');assert.equal(draft[inner].parentId,outer);assert.equal(draft[second].metadata.containerResponsive.mode,'stack');assert.equal(draft[second].metadata.containerResponsive.threshold,480);assert.equal(draft[rail].responsive.desktop.overflowX,'auto');assert.equal(draft[horizontal].parentId,rail);assert.equal(draft[horizontal].metadata.motionKeyframes.desktop.trigger,'horizontal-progress');assert.equal(draft[horizontal].metadata.motionKeyframes.desktop.scrollRange.start,hStart);assert.equal(draft[horizontal].metadata.motionKeyframes.mobile,null);
   if(publish)assert.equal(JSON.parse(row.published_content_json).pages[pageId].nodes[inner].metadata.containerResponsive.mode,'stack');else assert.equal(row.published_content_json,null);
  };
  await save(false);
  const draftBefore=await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=?').bind(pageId).first();
  for(const publish of [false,true]){
   const rejection=await p.evaluate(async({slug,pageId,horizontal,publish})=>{const path='/creator/'+slug+'/document?pageId='+pageId;const snapshot=(await (await fetch(path)).json()).data;const data=structuredClone(snapshot.page.document);data.pages[pageId].nodes[horizontal].metadata.motionKeyframes.desktop.scrollRange.start=10;const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pageId,document:data,expectedVersion:snapshot.page.version,expectedLifecycleToken:snapshot.page.lifecycleToken,expectedOwnerUserId:snapshot.ownerUserId,publish})});return {status:r.status,code:(await r.json()).error?.code}},{slug,pageId,horizontal,publish});
   assert.deepEqual(rejection,{status:publish?409:400,code:'INVALID_MOTION_KEYFRAMES'});
  }
  assert.deepEqual(await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=?').bind(pageId).first(),draftBefore);
  await p.reload();await p.locator('.node[data-node-id="'+inner+'"]').waitFor();await save(true);
  accounts.push({slug,outer,inner,second,width,rail,horizontal,hStart});
 }
 const ctx=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1366,height:900}}),visitor=await ctx.newPage();visitor.setDefaultTimeout(15000);
 for(const f of accounts){
  for(const viewportWidth of [1366,768,390]){
   await visitor.setViewportSize({width:viewportWidth,height:900});assert.equal((await visitor.goto(origin+'/'+f.slug)).status(),200);
   const outer=visitor.locator('.visual-editor-node[data-node-id="'+f.outer+'"]'),inner=outer.locator('.visual-editor-node[data-node-id="'+f.inner+'"]');await inner.waitFor();
   const measured=await outer.evaluate(el=>el.clientWidth);assert.equal(await inner.getAttribute('data-creator-container-rule'),'480-stack');assert.equal(await inner.evaluate(el=>getComputedStyle(el).display),measured<480?'flex':'grid');
   const second=outer.locator('.visual-editor-node[data-node-id="'+f.second+'"]');assert.equal(await second.getAttribute('data-creator-container-rule'),'480-stack');assert.equal(await second.evaluate(el=>getComputedStyle(el).display),measured<480?'flex':'grid');
   const other=accounts.find(a=>a!==f);assert.equal(await visitor.locator('.visual-editor-node[data-node-id="'+other.inner+'"]').count(),0);
   if(viewportWidth===1366||viewportWidth===390){
    const rail=visitor.locator('.visual-editor-node[data-node-id="'+f.rail+'"]'),target=rail.locator('.visual-editor-node[data-node-id="'+f.horizontal+'"]');await rail.scrollIntoViewIfNeeded();await target.waitFor({state:'attached'});
    const pos=await target.evaluate(el=>{const p=el.parentElement;const before=[el.offsetLeft,el.offsetWidth,el.offsetHeight];p.scrollLeft=el.offsetLeft-.55*p.clientWidth;return {before,width:p.clientWidth,scroll:p.scrollLeft,scrollWidth:p.scrollWidth}});assert.ok(pos.scroll>0&&pos.scrollWidth>pos.width);
    if(viewportWidth===1366){const expected=900*(f.hStart-55)/(f.hStart-20);await visitor.waitForFunction(({id,expected})=>{const el=document.querySelector('[data-node-id="'+id+'"]'),a=el?.getAnimations()[0];return a&&Math.abs(a.currentTime-expected)<3},{id:f.horizontal,expected});assert.deepEqual(await target.evaluate(el=>[el.offsetLeft,el.offsetWidth,el.offsetHeight]),pos.before);await rail.evaluate(el=>el.scrollLeft=el.scrollWidth);await visitor.waitForFunction(id=>document.querySelector('[data-node-id="'+id+'"]')?.getAnimations().length===0,f.horizontal);}
    else{await visitor.waitForTimeout(250);assert.equal(await target.evaluate(el=>el.getAnimations().length),0);}
    assert.equal(await visitor.locator('.visual-editor-node[data-node-id="'+other.horizontal+'"]').count(),0);
   }

  }
 }
});
