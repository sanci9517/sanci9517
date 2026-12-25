import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {chromium} from 'playwright';
import worker from '../../src/index.ts';
import {handle} from '../../src/routes/auth/creator-workspace.ts';

test('EDT-039: real two-Creator path-scoped Twitch state design',{timeout:300000},async t=>{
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
 await register(pa,'qatesta','QA A');await register(pb,'qatestb','QA B');


 const direct=async(ctx,path,{method='GET',headers={}}={})=>worker.fetch(new Request(origin+path,{method,headers:{'X-Creator-Live-Refresh':'1',...headers}}),env,{});
 const persist=async(p,slug,publish)=>{const [r]=await Promise.all([p.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/creator/'+slug+'/document'),p.locator(publish?'#publish':'#save').click()]);assert.equal(r.status(),200,await r.text());assert.equal(r.request().postDataJSON().publish,publish);await p.waitForFunction(publish=>document.querySelector('#saveStatus')?.textContent?.startsWith(publish?'Publikálva':'Mentve'),publish);};
 const expectBg=async(locator,color)=>{await locator.evaluate(async(el,color)=>{const end=performance.now()+2000;while(getComputedStyle(el).backgroundColor!==color&&performance.now()<end)await new Promise(requestAnimationFrame)},color);assert.equal(await locator.evaluate(el=>getComputedStyle(el).backgroundColor),color);};
 const fixtures=[{slug:'qatesta',p:pa,ctx:a,color:'#335577',rgb:'rgb(51, 85, 119)'},{slug:'qatestb',p:pb,ctx:b,color:'#775533',rgb:'rgb(119, 85, 51)'}];
 const requested=[];for(const context of [a,b,anon])context.on('request',req=>{if(/(?:creator-live|published-live)/.test(req.url()))requested.push(req.url())});
 const endpoint=(f,suffix='')=>'/creator/'+f.slug+'/published-live?'+new URLSearchParams({slug:f.pageSlug,node:f.node,device:'desktop'})+suffix;
 for(const f of fixtures){const p=f.p;await p.setViewportSize({width:1366,height:900});await p.goto(origin+'/creator/'+f.slug+'/editor');await p.locator('.node[data-content-type=heading]').first().waitFor();await p.locator('.canvas-device-btn[data-device="desktop"]').click();f.pageId=await p.locator('#pageSelect').inputValue();
  if(await p.locator('#leftDock').evaluate(el=>el.classList.contains('closed')||el.getAttribute('aria-hidden')==='true'))await p.locator('#editorMenu').click();await p.locator('.tool-rail [data-tab="elements"]').click();await p.locator('#elementSearch').fill('Élő');await p.locator('#elementList [data-palette-add-type="live"]').first().click();
  const node=p.locator('.node[data-content-type="live"]').first();await node.waitFor();f.node=await node.getAttribute('data-node-id');await node.evaluate(el=>el.click());if(await p.locator('#rightDock').evaluate(el=>el.classList.contains('closed')||el.getAttribute('aria-hidden')==='true'))await p.locator('#openInspector').click();await p.locator('#inspectorTabContent').click();await p.getByRole('textbox',{name:'Csatlakoztatott Twitch-csatorna neve',exact:true}).fill('fixturechannel');await p.getByRole('textbox',{name:'Csatlakoztatott Twitch-csatorna neve',exact:true}).press('Tab');
  await p.locator('#inspectorTabAdvanced').click();const group=p.locator('.inspector-group-title').filter({hasText:/^Interaktív állapotok(?:\s*\d+)?$/}).locator('..'),title=group.locator(':scope > .inspector-group-title');if(await title.getAttribute('aria-expanded')==='false')await title.click();await group.getByLabel('Állapot előnézete',{exact:true}).selectOption('unavailable');const input=group.locator('[data-state-property="backgroundColor"] input[type=text]');await input.fill(f.color);await input.press('Tab');const canvas=node.locator('.creator-live-widget');await expectBg(canvas,f.rgb);assert.equal(await canvas.getAttribute('data-creator-live-state'),'unknown');assert.equal(requested.length,0);
  await persist(p,f.slug,false);const row=await DB.prepare('SELECT slug,content_json,published_content_json FROM pages WHERE id=?').bind(f.pageId).first();f.pageSlug=row.slug;assert.equal(row.published_content_json,null);assert.equal(JSON.parse(row.content_json).pages[f.pageId].nodes[f.node].states.unavailable.desktop.backgroundColor,f.color);assert.equal((await direct(anon,endpoint(f))).status,404);
  await p.reload();await node.waitFor();await node.evaluate(el=>el.click());if(await p.locator('#rightDock').evaluate(el=>el.classList.contains('closed')||el.getAttribute('aria-hidden')==='true'))await p.locator('#openInspector').click();await p.locator('#inspectorTabAdvanced').click();if(await title.getAttribute('aria-expanded')==='false')await title.click();await group.getByLabel('Állapot előnézete',{exact:true}).selectOption('unavailable');await expectBg(canvas,f.rgb);
  const preview=await f.ctx.newPage();const pr=await preview.goto(origin+'/creator/'+f.slug+'/preview?pageId='+f.pageId);assert.doesNotMatch(pr.headers()['content-security-policy'],/published-live/);const previewWidget=preview.locator('.visual-editor-node[data-node-id="'+f.node+'"] .creator-live-widget');await previewWidget.waitFor();assert.equal(await previewWidget.locator('button').isDisabled(),true);assert.equal(requested.length,0);await preview.close();
 }
 for(const f of fixtures){await persist(f.p,f.slug,true);const url=origin+'/'+f.slug;const response=await pv.goto(url);assert.equal(response.status(),200);assert.ok(response.headers()['content-security-policy'].includes(origin+'/creator/'+f.slug+'/published-live'));assert.doesNotMatch(response.headers()['content-security-policy'],/api\/public\/creator-live/);
  const widget=pv.locator('.visual-editor-node[data-node-id="'+f.node+'"] .creator-live-widget');await widget.waitFor();assert.equal(await widget.getAttribute('data-creator-live-state'),'unknown');assert.notEqual(await widget.evaluate(el=>getComputedStyle(el).backgroundColor),f.rgb);
  const [r]=await Promise.all([pv.waitForResponse(r=>new URL(r.url()).pathname==='/creator/'+f.slug+'/published-live'),widget.locator('button').click()]);assert.equal(r.status(),200);assert.equal((await r.json()).data.state,'unavailable');assert.equal(await widget.getAttribute('data-creator-live-state'),'unavailable');await expectBg(widget,f.rgb);assert.ok(requested.at(-1).startsWith(origin+'/creator/'+f.slug+'/published-live?'));assert.ok(!requested.some(u=>u.includes('/api/public/creator-live')));
 }
 const [first,second]=fixtures;assert.equal((await direct(anon,endpoint(first).replace(first.node,second.node))).status,404);assert.equal((await direct(anon,endpoint(second).replace(second.node,first.node))).status,404);assert.equal((await direct(anon,endpoint(first,'&siteId=site-default'))).status,400);assert.equal((await direct(anon,endpoint(first),{headers:{Origin:'https://foreign.test'}})).status,403);assert.equal((await direct(anon,endpoint(first),{method:'POST'})).status,405);assert.equal((await direct(anon,endpoint(first).replace('/qatesta/','/nonexistent/'))).status,404);
 assert.equal((await direct(anon,endpoint(first))).status,200);assert.equal((await direct(anon,endpoint(second))).status,200);
 console.log('EDT039 LIVE PATH STATE PASS real two-Creator Worker/D1, own published widget and exact CSP, preview inert, no default host fallback, unavailable style and route denials');
});
