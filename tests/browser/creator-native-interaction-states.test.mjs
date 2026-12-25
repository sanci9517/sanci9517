import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {chromium} from 'playwright';
import worker from '../../src/index.ts';
import {handle} from '../../src/routes/auth/creator-workspace.ts';

test('EDT-039: actual two-Creator native disabled button, selected tab and media-error publication lifecycle',{timeout:300000},async t=>{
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

 const direct=async(ctx,path,method='GET',body)=>{
  const cookie=(await ctx.cookies()).map(c=>c.name+'='+c.value).join('; ');
  return worker.fetch(new Request(origin+path,{method,headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}),env,{});
 };
 const persist=async(p,slug,publish)=>{
  const [r]=await Promise.all([p.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/creator/'+slug+'/document'),p.locator(publish?'#publish':'#save').click()]);
  assert.equal(r.status(),200,await r.text());assert.equal(r.request().postDataJSON().publish,publish);
  await p.waitForFunction(publish=>document.querySelector('#saveStatus')?.textContent?.startsWith(publish?'Publikálva':'Mentve'),publish);
 };
 const expectBg=async(locator,color)=>{await locator.evaluate(async(el,color)=>{const end=performance.now()+2000;while(getComputedStyle(el).backgroundColor!==color&&performance.now()<end)await new Promise(requestAnimationFrame)},color);assert.equal(await locator.evaluate(el=>getComputedStyle(el).backgroundColor),color);};
 const fixtures=[{slug:'qatesta',p:pa,ctx:a,tabColor:'#225588',tabRgb:'rgb(34, 85, 136)',buttonColor:'#775533',buttonRgb:'rgb(119, 85, 51)'},{slug:'qatestb',p:pb,ctx:b,tabColor:'#883322',tabRgb:'rgb(136, 51, 34)',buttonColor:'#355577',buttonRgb:'rgb(53, 85, 119)'}];
 const openInspector=async p=>{if(await p.locator('#rightDock').evaluate(el=>el.classList.contains('closed')||el.getAttribute('aria-hidden')==='true'))await p.locator('#openInspector').click();};
 const select=async(p,id)=>{await p.locator('.node[data-node-id="'+id+'"]').evaluate(el=>el.click());await openInspector(p);};
 const stateStyle=async(p,id,mode,color)=>{await select(p,id);await p.locator('#inspectorTabAdvanced').click();const group=p.locator('.inspector-group-title').filter({hasText:/^Interaktív állapotok(?:\s*\d+)?$/}).locator('..'),title=group.locator(':scope > .inspector-group-title');if(await title.getAttribute('aria-expanded')==='false')await title.click();await group.getByLabel('Állapot előnézete',{exact:true}).selectOption(mode);const input=group.locator('[data-state-property="backgroundColor"] input[type=text]');await input.fill(color);await input.press('Tab');};
 const add=async(p,type,query)=>{if(await p.locator('#leftDock').evaluate(el=>el.classList.contains('closed')||el.getAttribute('aria-hidden')==='true'))await p.locator('#editorMenu').click();await p.locator('.tool-rail [data-tab="elements"]').click();await p.locator('#elementSearch').fill(query);const selector='.node[data-node-id]';const before=new Set(await p.locator(selector).evaluateAll(els=>els.map(el=>el.dataset.nodeId)));await p.locator('#elementList [data-palette-add-type="'+type+'"]').first().click();await p.waitForFunction(({selector,before})=>[...document.querySelectorAll(selector)].some(el=>!before.includes(el.dataset.nodeId)),{selector,before:[...before]});return (await p.locator(selector).evaluateAll(els=>els.map(el=>el.dataset.nodeId))).find(id=>!before.has(id));};
 for(const f of fixtures){const p=f.p;await p.setViewportSize({width:1366,height:900});await p.goto(origin+'/creator/'+f.slug+'/editor');await p.locator('.node[data-content-type=heading]').first().waitFor();await p.locator('.canvas-device-btn[data-device="desktop"]').click();f.pageId=await p.locator('#pageSelect').inputValue();
  f.button=await add(p,'button','gomb');await select(p,f.button);await p.locator('#inspectorTabContent').click();
  await p.locator('[data-content-key="href"] input').fill('/'+f.slug);await p.locator('[data-content-key="href"] input').press('Tab');await p.getByRole('checkbox',{name:'Gomb letiltva',exact:true}).check();
  await stateStyle(p,f.button,'disabled',f.buttonColor);const btn=p.locator('.node[data-node-id="'+f.button+'"]');assert.equal(await btn.getAttribute('data-preview-native-disabled'),'1');await expectBg(btn,f.buttonRgb);
  f.tabs=await add(p,'tabs','fül');await select(p,f.tabs);await p.locator('#inspectorTabContent').click();const repeater=p.locator('.content-repeater[data-content-key="items"]');const names=repeater.getByLabel('Fül címe',{exact:true});for(let i=0;i<2&&await names.count()<2;i++)await repeater.getByRole('button',{name:'Fülek hozzáadása',exact:true}).click();assert.ok(await names.count()>=2);for(const [i,name] of ['First','Second'].entries()){await names.nth(i).fill(name);await names.nth(i).press('Tab');}
  await stateStyle(p,f.tabs,'selected',f.tabColor);const tabNode=p.locator('.node[data-node-id="'+f.tabs+'"]');await expectBg(tabNode.getByRole('tab',{selected:true}),f.tabRgb);
  f.image=await add(p,'image','kép');await select(p,f.image);await p.locator('#inspectorTabContent').click();
  const source=p.locator('[data-content-key="src"] input,.legacy-media-inspector [data-inspector-key="props.src"] input').first();await source.fill('/assets/qa-missing-'+f.slug+'.png');await source.press('Tab');
  const alt=p.locator('[data-content-key="alt"] input,[data-content-key="alt"] textarea,.legacy-media-inspector [data-inspector-key="props.alt"] input').first();await alt.fill('QA image '+f.slug);await alt.press('Tab');
  await stateStyle(p,f.image,'media-error',f.buttonColor);const imageNode=p.locator('.node[data-node-id="'+f.image+'"]');await expectBg(imageNode,f.buttonRgb);
  await persist(p,f.slug,false);const row=await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=?').bind(f.pageId).first();assert.equal(row.published_content_json,null);const nodes=JSON.parse(row.content_json).pages[f.pageId].nodes;assert.equal(nodes[f.button].props.disabled,true);assert.equal(nodes[f.button].props.href,'/'+f.slug);assert.equal(nodes[f.button].states.disabled.desktop.backgroundColor,f.buttonColor);assert.equal(nodes[f.tabs].states.selected.desktop.backgroundColor,f.tabColor);assert.equal(nodes[f.image].states['media-error'].desktop.backgroundColor,f.buttonColor);assert.equal(JSON.stringify(nodes[f.image]).includes('data-creator-media-state'),false);
  await p.reload();await btn.waitFor();await expectBg(btn,f.buttonRgb);await expectBg(tabNode.getByRole('tab',{selected:true}),f.tabRgb);
  const preview=await f.ctx.newPage();await preview.goto(origin+'/creator/'+f.slug+'/preview?pageId='+f.pageId);const previewButton=preview.locator('.visual-editor-node[data-node-id="'+f.button+'"]');await previewButton.waitFor();assert.equal(await previewButton.isDisabled(),true);await expectBg(previewButton,f.buttonRgb);const previewImage=preview.locator('.visual-editor-node[data-node-id="'+f.image+'"]');await previewImage.scrollIntoViewIfNeeded();await expectBg(previewImage,f.buttonRgb);assert.equal(await previewImage.getAttribute('data-creator-media-state'),'error');await preview.close();
  const guest=await pv.goto(origin+'/'+f.slug);assert.ok(guest.status()===200||guest.status()===404);assert.equal(await pv.locator('.visual-editor-node[data-node-id="'+f.button+'"]').count(),0,'private draft not publicly visible');
 }
 assert.equal((await direct(b,'/creator/qatesta/document?pageId='+fixtures[0].pageId)).status,403);assert.equal((await direct(a,'/creator/qatestb/document?pageId='+fixtures[1].pageId)).status,403);
 for(const f of fixtures){await persist(f.p,f.slug,true);for(const width of [1366,768,390]){await pv.setViewportSize({width,height:900});assert.equal((await pv.goto(origin+'/'+f.slug)).status(),200);const disabled=pv.locator('.visual-editor-node[data-node-id="'+f.button+'"]');await disabled.waitFor();assert.equal(await disabled.isDisabled(),true);assert.equal(await disabled.getAttribute('href'),null);await expectBg(disabled,f.buttonRgb);const group=pv.locator('.visual-editor-node[data-node-id="'+f.tabs+'"]');await expectBg(group.getByRole('tab',{selected:true}),f.tabRgb);const image=pv.locator('.visual-editor-node[data-node-id="'+f.image+'"]');await image.scrollIntoViewIfNeeded();await expectBg(image,f.buttonRgb);assert.equal(await image.getAttribute('data-creator-media-state'),'error');const other=fixtures.find(x=>x!==f);assert.equal(await pv.locator('.visual-editor-node[data-node-id="'+other.button+'"]').count(),0);assert.equal(await pv.locator('.visual-editor-node[data-node-id="'+other.image+'"]').count(),0);}}
 const f=fixtures[0];await select(f.p,f.button);await f.p.locator('#inspectorTabContent').click();await f.p.getByRole('checkbox',{name:'Gomb letiltva',exact:true}).uncheck();await persist(f.p,f.slug,false);await pv.goto(origin+'/'+f.slug);assert.equal(await pv.locator('.visual-editor-node[data-node-id="'+f.button+'"]').isDisabled(),true);await persist(f.p,f.slug,true);await pv.reload();const enabled=pv.locator('.visual-editor-node[data-node-id="'+f.button+'"]');assert.equal(await enabled.evaluate(el=>el.tagName),'A');assert.equal(await enabled.getAttribute('href'),'/'+f.slug);await pv.goto(origin+'/'+fixtures[1].slug);assert.equal(await pv.locator('.visual-editor-node[data-node-id="'+fixtures[1].button+'"]').isDisabled(),true);
 console.log('EDT039 ACTUAL CREATOR PASS two separate accounts, Editor fields, media failure and other states, D1 Save/reload, private preview, public 3 viewports, cross-tenant negatives and reenable boundary');
});
