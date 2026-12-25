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

test('Creator selected-layer media replacement uses tenant-scoped verification and keeps other refs',{timeout:300000},async t=>{
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'',r2Buckets:['MEDIA'],d1Databases:{DB:'signup-local'}}));
 let browser;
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
 const id=await pa.locator('#pageSelect').inputValue(),png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
 if(await pa.locator('#leftDock').evaluate(el=>el.classList.contains('closed')||el.getAttribute('aria-hidden')==='true'))await pa.locator('#editorMenu').click();
 await pa.locator('.tool-rail [data-tab="elements"]').click();await pa.locator('#elementSearch').fill('kép');await pa.locator('#elementList [data-palette-add-type="image"]').first().click();
 const nodes=pa.locator('.node[data-content-type=image]');await nodes.first().waitFor();
 if(await pa.locator('#rightDock').evaluate(el=>el.classList.contains('closed')||el.getAttribute('aria-hidden')==='true'))await pa.locator('#openInspector').click();await pa.locator('#inspectorTabContent').click();
 const upload=pa.locator('[data-content-key=assetId],.legacy-media-inspector').getByLabel('Feltöltés a saját médiatárba').first();
 const [stored]=await Promise.all([pa.waitForResponse(r=>r.url().includes('/qatesta/media?name=')),upload.setInputFiles({name:'old-qa.png',mimeType:'image/png',buffer:png})]);assert.equal(stored.status(),201,await stored.text());const {data:old}=await stored.json();await pa.locator('[data-content-key="alt"] input,[data-content-key="alt"] textarea,.legacy-media-inspector [data-inspector-key="props.alt"] input').first().fill('QA érvényes képleírás');
 await nodes.first().click();await pa.keyboard.press('Control+d');await pa.waitForFunction(()=>document.querySelectorAll('.node[data-content-type=image]').length===2);
 const selectedId=await nodes.first().getAttribute('data-node-id'),otherId=await nodes.nth(1).getAttribute('data-node-id');assert.notEqual(selectedId,otherId);
 const candidate=await pa.evaluate(async()=>{const r=await fetch('/creator/qatesta/media?name=new-qa.png',{method:'POST',headers:{'Content-Type':'image/png'},body:Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAIAAAACUFjqAAAAEklEQVR4nGP8z4APMOGVHbHSAEEsAROxCnMTAAAAAElFTkSuQmCC'),c=>c.charCodeAt(0))});return {status:r.status,payload:await r.json()}});
 assert.equal(candidate.status,201,JSON.stringify(candidate));const newId=candidate.payload.data.id;assert.notEqual(old.id,newId);
 const save=async()=>{const wait=pa.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/creator/qatesta/document');await pa.locator('#save').click();const s=await wait;assert.equal(s.status(),200,await s.text());return s};
 await save();await pa.reload();await nodes.nth(1).waitFor();
 await pa.evaluate(()=>window.sanciEditor?.showLeftTab?.('layers',{save:false}));await pa.locator('#layersTree .layer-row[data-node-id="'+selectedId+'"]').click();await pa.locator('#layerWorkControls > summary').click();const replacement=pa.locator('.page-media-reference-replacement');await replacement.waitFor({state:'visible'});await replacement.locator('summary').click();await replacement.getByLabel('Média-hivatkozás csere hatóköre').selectOption('selection');await replacement.getByLabel('Cserélendő médiaazonosító').selectOption(old.id);assert.equal(await replacement.locator('.media-reference-location').count(),1);
 await replacement.locator('.page-media-replacement-picker').getByRole('button',{name:'Médiatár megnyitása'}).click();await replacement.getByRole('button',{name:'new-qa.png kiválasztása'}).click();await replacement.locator('input[type="checkbox"]').check();const writes=[];pa.on('request',r=>{if(r.method()==='POST'&&new URL(r.url()).pathname==='/creator/qatesta/document')writes.push(r.postDataJSON())});await replacement.getByRole('button',{name:'Hivatkozások cseréje a piszkozatban'}).click();
 try{await pa.waitForFunction(()=>document.querySelector('[data-media-replacement-status]')?.textContent.includes('cserélve a piszkozatban'),{timeout:5000})}catch(e){console.log('REPLACE-DIAG '+await replacement.innerText());throw e}assert.equal(writes.length,0);await save();assert.equal(writes.length,1);const saved=writes[0].document.pages[id];assert.equal(saved.nodes[selectedId].props.assetId,newId);assert.equal(saved.nodes[otherId].props.assetId,old.id);assert.equal(writes[0].publish,false);await pa.reload();await nodes.nth(1).waitFor();const selectedSrc=await pa.locator('.node[data-node-id="'+selectedId+'"] img').getAttribute('src');const otherSrc=await pa.locator('.node[data-node-id="'+otherId+'"] img').getAttribute('src');assert.ok(selectedSrc.includes(newId));assert.ok(otherSrc.includes(old.id));
 const publicStatus=(await pv.goto(origin+'/qatesta')).status();assert.equal(publicStatus,404);
 const result={selected: selectedSrc.includes(newId),unselected:otherSrc.includes(old.id),multipleRefs:true,publicStatus,save:true,publish:false};console.log('D06-REAL-LOCAL-SELECTION '+JSON.stringify(result));if(process.env.QA_EVIDENCE_DIR){const {writeFileSync}=await import('node:fs');writeFileSync(process.env.QA_EVIDENCE_DIR+'/selection-qa.json',JSON.stringify(result,null,2));await pa.screenshot({path:process.env.QA_EVIDENCE_DIR+'/selection-qa.png'})}
});
