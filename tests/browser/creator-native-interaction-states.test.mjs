import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {chromium} from 'playwright';
import worker from '../../src/index.ts';
import {handle} from '../../src/routes/auth/creator-workspace.ts';

test('EDT-039: actual two-Creator native disabled button, selected tab, media-error including collections, Schedule, shared motion, text/line reveal, click motion and checked option publication lifecycle',{timeout:300000},async t=>{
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
 const origin='https://platform.test';
 const env={DB,MEDIA:await mf.getR2Bucket("MEDIA"),ASSETS:{async fetch(req){
 const path=new URL(typeof req==='string'?req:req.url).pathname;
 if(/^\/assets\/qa-good-qatest[ab]\.png$/.test(path))return new Response(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jZ1sAAAAASUVORK5CYII=','base64'),{headers:{'Content-Type':'image/png'}});
 if(!/^\/(assets\/|editor-v2\/|admin-(?:home|forms|schedule|pages|media|design)\.html$|admin-pages-catalog\.js$|admin-login\.html$|admin-design-system\.css$|admin-shell\.(?:js|css)$|visual-page\.html$)/.test(path)||!existsSync('public'+path))return new Response('Not found',{status:404});
 return new Response(readFileSync('public'+path),{headers:{'Content-Type':path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':'text/html'}});
 }},SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',
 SITE_HOST_BINDINGS:JSON.stringify({'platform.test':'site-default'}),CREATOR_SIGNUP_ORIGIN:origin,
 SESSION_SECRET:crypto.randomUUID(),CREATOR_TURNSTILE_KEY:'fixture',CREATOR_TURNSTILE_SECRET:crypto.randomUUID(),CREATOR_SIGNUP_LIMIT:'3'};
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
   assert.ok([origin,'https://qatesta.test','https://qatestb.test'].includes(new URL(r.url()).origin),'No request to live services');
   const res=/^\/(editor-v2|assets)\//.test(new URL(r.url()).pathname)?await env.ASSETS.fetch(r.url()):await worker.fetch(new Request(r.url(),{method:r.method(),headers:{...await r.allHeaders(),'CF-Connecting-IP':'203.0.113.99'},body:r.postDataBuffer()}),env,{});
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
 // The Forms draft response can replace a Canvas node while its preview is
 // being read. Resolve the real current locator on every poll instead of
 // measuring a stale detached DOM handle, then assert the exact color.
 const expectBg=async(locator,color)=>{const end=Date.now()+5000;let actual='';do{try{actual=await locator.evaluate(el=>getComputedStyle(el).backgroundColor,undefined,{timeout:1000});if(actual===color)return}catch{}await new Promise(resolve=>setTimeout(resolve,30));}while(Date.now()<end);assert.equal(actual,color);};
 const fixtures=[{slug:'qatesta',p:pa,ctx:a,tabColor:'#225588',tabRgb:'rgb(34, 85, 136)',buttonColor:'#775533',buttonRgb:'rgb(119, 85, 51)'},{slug:'qatestb',p:pb,ctx:b,tabColor:'#883322',tabRgb:'rgb(136, 51, 34)',buttonColor:'#355577',buttonRgb:'rgb(53, 85, 119)'}];
 // Synthetic isolated verified domain bindings exercise the existing ordinary
 // site-scoped public Forms route; never modify production DNS or bindings.
 const bindings={'platform.test':'site-default'};
 for(const f of fixtures){const row=await DB.prepare('SELECT id FROM sites WHERE slug=?').bind(f.slug).first();f.siteId=row.id;f.domain=f.slug+'.test';bindings[f.domain]=row.id;await DB.prepare("INSERT INTO site_domains(hostname,site_id,status,verified_at,verification_method) VALUES(?,?,'verified',CURRENT_TIMESTAMP,'fixture')").bind(f.domain,row.id).run();
  const definition={schemaVersion:12,name:'Choices '+f.slug,fields:[{id:'choice',type:'radio',label:'Mode',required:true,options:['One','Two'],defaultValue:'Two'},{id:'updates',type:'checkbox',label:'Updates',required:false},{id:'topics',type:'checkbox_group',label:'Topics',required:false,options:['A','B']},{id:'attachment',type:'file',label:'Attachment',required:false}],consent:{text:'Consent '+f.slug,version:'v1',privacyUrl:'https://'+f.domain+'/privacy'},successMessage:'Thanks',retentionDays:30};
  const created=await direct(f.ctx,'/creator/'+f.slug+'/forms','POST',{action:'create',definition});assert.equal(created.status,200,await created.clone().text());const data=(await created.json()).data;f.formId=data.id;const published=await direct(f.ctx,'/creator/'+f.slug+'/forms','POST',{action:'publish',formId:f.formId,expectedVersion:data.currentVersion});assert.equal(published.status,200,await published.text());
 }
 env.SITE_HOST_BINDINGS=JSON.stringify(bindings);
 const openInspector=async p=>{if(await p.locator('#rightDock').evaluate(el=>el.classList.contains('closed')||el.getAttribute('aria-hidden')==='true'))await p.locator('#openInspector').click();};
 const select=async(p,id)=>{await p.locator('.node[data-node-id="'+id+'"]').evaluate(el=>el.click());await openInspector(p);};
 const stateStyle=async(p,id,mode,color)=>{await select(p,id);await p.locator('#inspectorTabAdvanced').click();const group=p.locator('.inspector-group-title').filter({hasText:/^Interaktív állapotok(?:\s*\d+)?$/}).locator('..'),title=group.locator(':scope > .inspector-group-title');if(await title.getAttribute('aria-expanded')==='false')await title.click();await group.getByLabel('Állapot előnézete',{exact:true}).selectOption(mode);const input=group.locator('[data-state-property="backgroundColor"] input[type=text]');await input.fill(color);await input.press('Tab');};
 const add=async(p,type,query)=>{if(await p.locator('#leftDock').evaluate(el=>el.classList.contains('closed')||el.getAttribute('aria-hidden')==='true'))await p.locator('#editorMenu').click();await p.locator('.tool-rail [data-tab="elements"]').click();await p.locator('#elementSearch').fill(query);const selector='.node[data-node-id]';const before=new Set(await p.locator(selector).evaluateAll(els=>els.map(el=>el.dataset.nodeId)));await p.locator('#elementList [data-palette-add-type="'+type+'"]').first().click();await p.waitForFunction(({selector,before})=>[...document.querySelectorAll(selector)].some(el=>!before.includes(el.dataset.nodeId)),{selector,before:[...before]});return (await p.locator(selector).evaluateAll(els=>els.map(el=>el.dataset.nodeId))).find(id=>!before.has(id));};
 for(const f of fixtures){const p=f.p;await p.setViewportSize({width:1366,height:900});await p.goto(origin+'/creator/'+f.slug+'/editor');await p.locator('.node[data-content-type=heading]').first().waitFor();await p.locator('.canvas-device-btn[data-device="desktop"]').click();f.pageId=await p.locator('#pageSelect').inputValue();
  f.button=await add(p,'button','gomb');await select(p,f.button);await p.locator('#inspectorTabContent').click();
  await p.locator('[data-content-key="href"] input').fill('/'+f.slug);await p.locator('[data-content-key="href"] input').press('Tab');await p.getByRole('checkbox',{name:'Gomb letiltva',exact:true}).check();
  await stateStyle(p,f.button,'disabled',f.buttonColor);const btn=p.locator('.node[data-node-id="'+f.button+'"]');assert.equal(await btn.getAttribute('data-preview-native-disabled'),'1');await expectBg(btn,f.buttonRgb);
  f.tabs=await add(p,'tabs','fül');await select(p,f.tabs);await p.locator('#inspectorTabContent').click();const repeater=p.locator('.content-repeater[data-content-key="items"]');const names=repeater.getByLabel('Fül címe',{exact:true});for(let i=0;i<2&&await names.count()<2;i++)await repeater.getByRole('button',{name:'Fülek hozzáadása',exact:true}).click();assert.ok(await names.count()>=2);for(const [i,name] of ['First','Second'].entries()){await names.nth(i).fill(name);await names.nth(i).press('Tab');}
  f.panelMotion=f.slug==='qatesta'?'rise':'fade';await p.getByRole('combobox',{name:'Fülpanel animációja',exact:true}).selectOption(f.panelMotion);
  await stateStyle(p,f.tabs,'selected',f.tabColor);const tabNode=p.locator('.node[data-node-id="'+f.tabs+'"]');await expectBg(tabNode.getByRole('tab',{selected:true}),f.tabRgb);
  // Actual native button Page Action increases the selected tab. The
  // separate no-code click animation feedback never replaces that action.
  f.clickMotion=await add(p,'button','gomb');await select(p,f.clickMotion);await p.locator('#inspectorTabContent').click();
  assert.equal(await p.locator('.node[data-node-id="'+f.clickMotion+'"]').getAttribute('data-content-type'),'button');assert.equal(await p.getByLabel('Hivatkozás',{exact:true}).inputValue(),'');
  // The incomplete fresh button can be stored in a draft but must not publish
  // as a dead control. Native action setup is immediately available.
  await persist(p,f.slug,false);const attempts=[];const track=r=>{if(r.method()==='POST'&&new URL(r.url()).pathname==='/creator/'+f.slug+'/document')attempts.push(r.postDataJSON()?.publish);};p.on('request',track);
  await p.locator('#publish').click();await p.locator('[data-validation-kind="publication"]').waitFor();assert.match(await p.locator('[data-validation-kind="publication"]').textContent(),/Művelet nélküli gomb/);assert.deepEqual(attempts,[]);p.off('request',track);
  const action=p.locator('.page-interaction-inspector');await action.getByLabel('Művelet').selectOption('select-tab');await action.getByLabel('Cél elem').selectOption(f.tabs);await action.getByLabel('Kiválasztott fül').selectOption('1');
  await p.locator('.inspector-tabs button').first().click();const clickGroup=p.locator('.inspector-group-title').filter({hasText:/^Animáció(?:\s*\d+)?$/});if(await clickGroup.getAttribute('aria-expanded')==='false')await clickGroup.click();
  const clickPanel=p.locator('[data-motion-keyframes-inspector]');await clickPanel.locator('[data-motion-keyframes-action="new-click"]').click();await clickPanel.locator('[data-motion-keyframe-field="duration"]').fill('800');assert.equal(await clickPanel.locator('[data-motion-keyframe-field="trigger"]').inputValue(),'on-click');await clickPanel.locator('[data-motion-keyframes-action="apply"]').click();
  const clickNode=p.locator('.node[data-node-id="'+f.clickMotion+'"]');assert.equal(await clickNode.evaluate(el=>el.getAnimations().length),0);
  await p.locator('[data-motion-preview-action="play"]').click();await p.waitForFunction(id=>document.querySelector('.node[data-node-id="'+id+'"]')?.getAnimations().length>0,f.clickMotion);await p.locator('[data-motion-preview-action="stop"]').click();await select(p,f.button);
  await select(p,f.clickMotion);await p.locator('.inspector-tabs button').first().click();const namedGroup=p.locator('.inspector-group-title').filter({hasText:/^Animáció(?:\s*\d+)?$/});if(await namedGroup.getAttribute('aria-expanded')==='false')await namedGroup.click();
  const library=p.locator('details[data-named-motion-presets]');await library.locator(':scope > summary').click();await library.locator('[data-named-motion-action="save"]').waitFor();await p.waitForFunction(()=>!document.querySelector('[data-named-motion-action="save"]')?.disabled);f.namedLabel='Motion '+f.slug;
  await library.getByLabel('Új animációminta neve',{exact:true}).fill(f.namedLabel);const namedPagePosts=[];const trackNamed=r=>{if(r.method()==='POST'&&new URL(r.url()).pathname==='/creator/'+f.slug+'/document')namedPagePosts.push(r.url())};p.on('request',trackNamed);await library.locator('[data-named-motion-action="save"]').click();await p.waitForFunction(()=>document.querySelector('[data-named-motion-status]')?.textContent?.includes('elmentve a fiókodhoz'));f.namedLabel+=' kész';await library.getByLabel('Új animációminta neve',{exact:true}).fill(f.namedLabel);await library.locator('[data-named-motion-action="rename"]').click();await p.waitForFunction(label=>document.querySelector('[data-named-motion-choice] option')?.textContent===label,f.namedLabel);await p.locator('[data-motion-keyframe-field="duration"]').fill('700');await library.locator('[data-named-motion-action="replace"]').click();await p.waitForFunction(()=>!document.querySelector('[data-named-motion-action="replace"]')?.disabled&&document.querySelector('[data-named-motion-status]')?.textContent?.includes('elmentve'));const transfer=library.locator('details').last();await transfer.locator('summary').click();await library.locator('[data-named-motion-action="export-all"]').click();await p.waitForFunction(()=>document.querySelector('[data-named-motion-status]')?.textContent?.includes('exportálva'));const json=library.getByLabel('Saját minták JSON',{exact:true}),file=JSON.parse(await json.inputValue());assert.equal(file.kind,'sanci-editor-named-motion-presets');assert.equal(file.items[0].label,f.namedLabel);f.portableLabel='Import '+f.slug;file.items[0].label=f.portableLabel;await json.fill(JSON.stringify(file));await library.locator('[data-named-motion-action="import-preview"]').click();assert.equal(await library.locator('[data-named-motion-choice] option').count(),1);await library.locator('[data-named-motion-action="import-apply"]').click();await p.waitForFunction(()=>document.querySelectorAll('[data-named-motion-choice] option').length===2);p.off('request',trackNamed);assert.deepEqual(namedPagePosts,[]);assert.deepEqual(await library.locator('[data-named-motion-choice] option').allTextContents(),[f.namedLabel,f.portableLabel]);
  const namedRead=await direct(f.ctx,'/creator/'+f.slug+'/editor-preferences');assert.equal(namedRead.status,200);const namedData=(await namedRead.json()).data;assert.equal(namedData.namedMotionPresets[0].label,f.namedLabel);assert.equal(namedData.namedMotionPresets[0].timeline.trigger,'on-click');assert.equal(namedData.namedMotionPresets[0].timeline.duration,700);assert.deepEqual(namedData.namedMotionPresets.map(x=>x.label),[f.namedLabel,f.portableLabel]);assert.notEqual(namedData.namedMotionPresets[0].id,namedData.namedMotionPresets[1].id);
  f.modal=await add(p,'modal','modal');await select(p,f.modal);await p.locator('#inspectorTabContent').click();
  f.modalMotion=f.slug==='qatesta'?'rise':'fade';await p.getByRole('combobox',{name:'Ablak animációja',exact:true}).selectOption(f.modalMotion);await p.getByRole('textbox',{name:'Ablak címe',exact:true}).fill('Modal '+f.slug);await p.getByRole('textbox',{name:'Ablak címe',exact:true}).press('Tab');assert.equal(await p.locator('.node[data-node-id="'+f.modal+'"] dialog').count(),0,'the design Canvas stays inert');
  f.maskFold=await add(p,'heading','heading');await select(p,f.maskFold);await p.locator('.inspector-tabs button').first().click();const mfGroup=p.locator('.inspector-group-title').filter({hasText:/^Animáció(?:\s*\d+)?$/});if(await mfGroup.getAttribute('aria-expanded')==='false')await mfGroup.click();f.maskFoldName=f.slug==='qatesta'?'sanci-entry-mask':'sanci-entry-fold';await p.locator('[data-property-id="motion.entry"] select').selectOption(f.maskFoldName);await p.locator('[data-property-id="motion.duration"] select').selectOption('800ms');await p.locator('[data-property-id="motion.delay"] select').selectOption('1000ms');const mfCanvas=p.locator('.node[data-node-id="'+f.maskFold+'"]');assert.equal(await mfCanvas.evaluate(el=>getComputedStyle(el).animationName),'none');await p.locator('[data-motion-preview-action="play"]').click();await p.waitForFunction(({id,name})=>document.querySelector('.node[data-node-id="'+id+'"]')?.getAnimations().some(a=>a.animationName===name),{id:f.maskFold,name:f.maskFoldName});await p.locator('[data-motion-preview-action="stop"]').click();
  f.outlineIcon=await add(p,'icon','ikon');await select(p,f.outlineIcon);await p.locator('#inspectorTabContent').click();f.outlineWeight=f.slug==='qatesta'?'1.5':'3';await p.getByRole('combobox',{name:'Ikon',exact:true}).selectOption(f.slug==='qatesta'?'heart':'star');await p.getByRole('combobox',{name:'Ikon stílusa',exact:true}).selectOption('outline');await p.getByRole('combobox',{name:'Ikon kontúrjának vastagsága',exact:true}).selectOption(f.outlineWeight);await p.getByLabel('Ikon leírása',{exact:true}).fill('Outline '+f.slug);await p.getByLabel('Ikon leírása',{exact:true}).press('Tab');const outlineCanvas=p.locator('.node[data-node-id="'+f.outlineIcon+'"]');assert.equal(await outlineCanvas.locator('svg.creator-outline-icon').getAttribute('stroke-width'),f.outlineWeight);
  f.image=await add(p,'image','kép');await select(p,f.image);await p.locator('#inspectorTabContent').click();
  const source=p.locator('[data-content-key="src"] input,.legacy-media-inspector [data-inspector-key="props.src"] input').first();await source.fill('/assets/qa-missing-'+f.slug+'.png');await source.press('Tab');
  const alt=p.locator('[data-content-key="alt"] input,[data-content-key="alt"] textarea,.legacy-media-inspector [data-inspector-key="props.alt"] input').first();await alt.fill('QA image '+f.slug);await alt.press('Tab');
  await stateStyle(p,f.image,'media-error',f.buttonColor);const imageNode=p.locator('.node[data-node-id="'+f.image+'"]');await expectBg(imageNode,f.buttonRgb);
  // Actual Creator no-code shared row authoring. Start from typed desktop
  // timelines authored via both single-node Inspectors; edit mobile copies as
  // one local shared batch, Undo/Redo, then ordinary Save and separate Publish.
  for(const [id,offset] of [[f.button,35],[f.image,40]]){
   await select(p,id);await p.locator('.inspector-tabs button').first().click();
   const group=p.locator('.inspector-group-title').filter({hasText:/^Animáció(?:\s*\d+)?$/});await group.waitFor({state:'attached'});if(await group.getAttribute('aria-expanded')==='false')await group.click();
   const panel=p.locator('[data-motion-keyframes-inspector]');await panel.locator('[data-motion-keyframes-action="new"]').click();await panel.locator('[data-motion-keyframe-field="duration"]').fill('2000');await panel.locator('[data-motion-keyframes-action="add"]').click();
   const frame=panel.locator('[data-motion-keyframe-index="1"]');await frame.locator('[data-motion-keyframe-field="offset"]').fill(String(offset));await frame.locator('[data-motion-keyframe-field="x"]').fill(String(offset===35?4:-4));await panel.locator('[data-motion-keyframes-action="apply"]').click();
  }
  if(await p.locator('#leftDock').evaluate(el=>el.classList.contains('closed')||el.getAttribute('aria-hidden')==='true'))await p.locator('#editorMenu').click();
  if(!await p.locator('#leftPanelLayers').isVisible())await p.getByRole('tab',{name:'Rétegek',exact:true}).click();
  const firstLayer=p.locator('#layersTree .layer-row[data-node-id="'+f.button+'"]'),secondLayer=p.locator('#layersTree .layer-row[data-node-id="'+f.image+'"]');
  await firstLayer.click();await secondLayer.click({modifiers:['Control']});await p.locator('.canvas-device-btn[data-device="mobile"]').click();await openInspector(p);
  const shared=p.locator('[data-shared-motion-timeline]');await shared.waitFor();const first=shared.locator('[data-shared-motion-track="'+f.button+'"] [data-shared-motion-retime-number="1"]'),second=shared.locator('[data-shared-motion-track="'+f.image+'"] [data-shared-motion-retime-number="1"]');
  assert.equal(await first.inputValue(),'35');assert.equal(await second.inputValue(),'40');
  await first.fill('55');await first.press('Tab');await second.fill('65');await second.press('Tab');await shared.locator('[data-shared-motion-retime-action="apply"]').click();
  assert.equal(await first.inputValue(),'55');assert.equal(await second.inputValue(),'65');
  await p.locator('#undo').click();assert.equal(await first.inputValue(),'35');assert.equal(await second.inputValue(),'40');await p.locator('#redo').click();assert.equal(await first.inputValue(),'55');assert.equal(await second.inputValue(),'65');
  await p.locator('.canvas-device-btn[data-device="desktop"]').click();await select(p,f.image);
  // Plain authored heading: no-code word reveal desktop and grapheme
  // reveal mobile, independent responsive styles, original semantic text.
  f.reveal=await add(p,'heading','címsor');f.revealText='Árvíz a\u0301 '+f.slug;await select(p,f.reveal);await p.locator('#inspectorTabContent').click();const headingText=p.getByRole('textbox',{name:'Szöveg tartalma',exact:true});await headingText.fill(f.revealText);await headingText.press('Tab');
  await p.locator('.inspector-tabs button').first().click();const motionGroup=p.locator('.inspector-group-title').filter({hasText:/^Animáció(?:\s*\d+)?$/});if(await motionGroup.getAttribute('aria-expanded')==='false')await motionGroup.click();
  const entry=p.locator('[data-property-id="motion.entry"] select'),duration=p.locator('[data-property-id="motion.duration"] select'),delay=p.locator('[data-property-id="motion.delay"] select');
  await entry.selectOption('sanci-entry-word-reveal');await duration.selectOption('800ms');await delay.selectOption('1000ms');
  const reveal=p.locator('.node[data-node-id="'+f.reveal+'"] .plain-text-content-surface'),visual=reveal.locator('[data-creator-text-reveal]');assert.equal(await reveal.textContent(),f.revealText);assert.equal(await visual.count(),0);
  await p.locator('[data-motion-preview-action="play"]').click();await visual.waitFor();assert.equal(await visual.locator('[data-creator-text-reveal-segment]').count(),3);assert.equal(await visual.getAttribute('aria-hidden'),'true');await p.locator('[data-motion-preview-action="stop"]').click();assert.equal(await reveal.textContent(),f.revealText);
  await p.locator('.canvas-device-btn[data-device="mobile"]').click();await entry.selectOption('sanci-entry-character-reveal');await p.locator('[data-motion-preview-action="play"]').click();await visual.waitFor();assert.ok((await visual.locator('[data-creator-text-reveal-segment]').allTextContents()).includes('a\u0301'));await p.locator('[data-motion-preview-action="stop"]').click();
  await p.locator('.canvas-device-btn[data-device="desktop"]').click();await select(p,f.image);
  // The actual Creator's native wrapping determines line groups; no forced
  // content line breaks or duplicated accessible text are persisted.
  f.lineReveal=await add(p,'heading','címsor');f.lineRevealText='Alpha Beta Gamma Delta Epsilon Zeta Eta Theta Iota Kappa Lambda Mu '+f.slug;await select(p,f.lineReveal);await p.locator('#inspectorTabContent').click();const lineText=p.getByRole('textbox',{name:'Szöveg tartalma',exact:true});await lineText.fill(f.lineRevealText);await lineText.press('Tab');
  await p.locator('.inspector-tabs button').first().click();if(await motionGroup.getAttribute('aria-expanded')==='false')await motionGroup.click();await entry.selectOption('sanci-entry-line-reveal');await duration.selectOption('800ms');await delay.selectOption('1000ms');
  await p.locator('.canvas-device-btn[data-device="mobile"]').click();
  const lineSurface=p.locator('.node[data-node-id="'+f.lineReveal+'"] .plain-text-content-surface'),lineCopy=lineSurface.locator('[data-creator-text-reveal]');assert.equal(await lineSurface.textContent(),f.lineRevealText);
  await p.locator('[data-motion-preview-action="play"]').click();await lineCopy.waitFor();
  const lineDelays=await lineCopy.locator('[data-creator-text-reveal-segment]').evaluateAll(nodes=>nodes.map(el=>el.getAnimations()[0].effect.getTiming().delay));assert.ok(new Set(lineDelays).size>1,'actual mobile text wraps to multiple native lines');
  await p.locator('[data-motion-preview-action="stop"]').click();assert.equal(await lineSurface.textContent(),f.lineRevealText);await p.locator('.canvas-device-btn[data-device="desktop"]').click();await select(p,f.image);
  f.collections=[];
  for(const [type,query,addLabel,regionLabel] of [['gallery','galéria','Képek hozzáadása','Képgaléria elnevezése'],['carousel','carousel','Lapozható képek hozzáadása','Galéria elnevezése']]){
   const id=await add(p,type,query);f.collections.push({type,id});await select(p,id);await p.locator('#inspectorTabContent').click();
   await p.getByLabel(regionLabel,{exact:true}).fill('Pictures '+f.slug);await p.getByLabel(regionLabel,{exact:true}).press('Tab');
   const rep=p.locator('.content-repeater[data-content-key="items"]'),items=rep.locator(':scope > fieldset');
   for(let i=0;i<3&&await items.count()<2;i++)await rep.getByRole('button',{name:addLabel,exact:true}).click();
   for(let idx=0;idx<2;idx++){const item=items.nth(idx),src=item.getByLabel('Külső média címe',{exact:true}),alt=item.getByLabel('Képleírás',{exact:true});await src.fill('/assets/qa-'+(idx===0?'missing':'good')+'-'+f.slug+'.png');await src.press('Tab');await alt.fill('Picture '+idx+' '+f.slug);await alt.press('Tab');}
   await stateStyle(p,id,'media-error',f.buttonColor);
   const collectionNode=p.locator('.node[data-node-id="'+id+'"]'),figures=collectionNode.locator('.creator-'+type+' > figure');
   await expectBg(figures.nth(1),f.buttonRgb);assert.equal(await figures.nth(1).getAttribute('data-creator-media-state'),null,'visual preview cannot manufacture failure');
  }
  // Create private events through the real isolated Creator service, then
  // author each state via the visual Inspector. Public read stays empty until
  // the separate domain publication action, regardless of editor draft.
  const eventResult=await direct(f.ctx,'/creator/'+f.slug+'/schedule-data','POST',{title:'Own schedule '+f.slug,platform:'Twitch',startsAt:'2031-06-05T19:00',status:'scheduled'});
  assert.equal(eventResult.status,200,await eventResult.clone().text());
  const ownSchedule=await direct(f.ctx,'/creator/'+f.slug+'/schedule-data');const events=(await ownSchedule.json()).data;assert.equal(events.length,1);f.eventId=events[0].id;assert.equal(events[0].publicationState,'private');
  f.schedule=await add(p,'schedule','adásrend');await stateStyle(p,f.schedule,'empty',f.buttonColor);const mount=p.locator('.node[data-node-id="'+f.schedule+'"]'),sourcePreview=mount.locator('.schedule-preview-host');
  await expectBg(mount,f.buttonRgb);assert.equal(await sourcePreview.getAttribute('data-creator-schedule-state'),null,'sample/explicit preview is not a real observation');
  await stateStyle(p,f.schedule,'ready',f.tabColor);await expectBg(mount,f.tabRgb);
  await sourcePreview.locator('.schedule-preview-source-refresh').click();
  await sourcePreview.getByText('Own schedule '+f.slug,{exact:true}).waitFor();assert.equal(await sourcePreview.getAttribute('data-creator-schedule-state'),'ready');
  await select(p,f.image);f.form=await add(p,'form','űrlap');await select(p,f.form);await p.locator('#inspectorTabContent').click();await p.getByLabel('Hozzárendelt űrlap',{exact:true}).selectOption(f.formId);await p.waitForFunction(name=>document.querySelector('.creator-form-appearance-preview h2')?.textContent===name,'Choices '+f.slug);
  await stateStyle(p,f.form,'checked',f.tabColor);const formNode=p.locator('.node[data-node-id="'+f.form+'"]');const consentPreview=formNode.locator('.creator-form-consent');await expectBg(consentPreview,f.tabRgb);assert.equal(await consentPreview.locator('input').isChecked(),true);assert.equal(await consentPreview.locator('input').isDisabled(),true);assert.equal(await consentPreview.locator('input').getAttribute('name'),null);
  await select(p,f.form);f.disclosure=await add(p,'accordion','Accordion');await select(p,f.disclosure);await p.locator('#inspectorTabContent').click();await p.getByLabel('Harmonikacsoport elnevezése',{exact:true}).fill('QA '+f.slug);await p.getByLabel('Harmonikacsoport elnevezése',{exact:true}).press('Tab');const disclosureRepeater=p.locator('.content-repeater[data-content-key="items"]'),disclosureTitles=disclosureRepeater.getByLabel('Rész címe',{exact:true});if(await disclosureTitles.count()===0)await disclosureRepeater.getByRole('button',{name:'Lenyitható részek hozzáadása',exact:true}).click();await disclosureTitles.first().fill('QA detail');await disclosureTitles.first().press('Tab');const disclosureText=disclosureRepeater.getByLabel('Szöveg',{exact:true}).first();await disclosureText.fill('QA answer');await disclosureText.press('Tab');f.disclosureMotion=f.slug==='qatesta'?'fade':'rise';await p.getByRole('combobox',{name:'Lenyitható panel animációja',exact:true}).selectOption(f.disclosureMotion);const disclosureNode=p.locator('.node[data-node-id="'+f.disclosure+'"]');await disclosureNode.locator('details').first().waitFor();await stateStyle(p,f.disclosure,'collapsed',f.buttonColor);await expectBg(disclosureNode,f.buttonRgb);assert.equal(await disclosureNode.locator('details[open]').count(),0);
  await stateStyle(p,f.disclosure,'expanded',f.tabColor);await expectBg(disclosureNode,f.tabRgb);assert.equal(await disclosureNode.locator('details[open]').count(),0,'state preview must not open the disclosure');
  await persist(p,f.slug,false);const row=await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=?').bind(f.pageId).first();assert.equal(row.published_content_json,null);const nodes=JSON.parse(row.content_json).pages[f.pageId].nodes;assert.equal(nodes[f.button].props.disabled,true);assert.equal(nodes[f.button].props.href,'/'+f.slug);assert.equal(nodes[f.button].states.disabled.desktop.backgroundColor,f.buttonColor);assert.equal(nodes[f.button].metadata.motionKeyframes.desktop.frames[1].offset,35);assert.equal(nodes[f.image].metadata.motionKeyframes.desktop.frames[1].offset,40);assert.equal(nodes[f.button].metadata.motionKeyframes.mobile.frames[1].offset,55);assert.equal(nodes[f.image].metadata.motionKeyframes.mobile.frames[1].offset,65);assert.equal(nodes[f.tabs].states.selected.desktop.backgroundColor,f.tabColor);assert.equal(nodes[f.image].states['media-error'].desktop.backgroundColor,f.buttonColor);assert.equal(JSON.stringify(nodes[f.image]).includes('data-creator-media-state'),false);assert.equal(nodes[f.form].props.formId,f.formId);assert.equal(nodes[f.form].states.checked.desktop.backgroundColor,f.tabColor);assert.equal(JSON.stringify(nodes[f.form]).includes('formCheckedPreview'),false);assert.equal(nodes[f.disclosure].parentId,nodes[f.button].parentId,'generic accordion from selected bound Form automatically becomes a sibling, not a hidden child');assert.equal(nodes[f.disclosure].states.collapsed.desktop.backgroundColor,f.buttonColor);assert.equal(nodes[f.disclosure].states.expanded.desktop.backgroundColor,f.tabColor);assert.equal(nodes[f.disclosure].props.disclosurePanelMotion,f.disclosureMotion);

  // Exercise the real scoped Editor API and legacy draft recovery, entirely
  // inside the synthetic D1 fixture. No new hidden child can be saved.
  const path='/creator/'+f.slug+'/document?pageId='+f.pageId;
  const snapshot=(await (await direct(f.ctx,path)).json()).data;
  const hidden=structuredClone(snapshot.page.document),hiddenPage=hidden.pages[f.pageId],child=hiddenPage.nodes[f.disclosure],originalParent=child.parentId;
  hiddenPage.nodes[originalParent].children=hiddenPage.nodes[originalParent].children.filter(id=>id!==child.id);hiddenPage.nodes[f.form].children.push(child.id);child.parentId=f.form;
  const payload={pageId:f.pageId,document:hidden,expectedVersion:snapshot.page.version,expectedLifecycleToken:snapshot.page.lifecycleToken,expectedOwnerUserId:snapshot.ownerUserId,publish:false};
  const forbidden=await direct(f.ctx,path,'POST',payload);assert.equal(forbidden.status,409,await forbidden.clone().text());assert.equal((await forbidden.json()).error.code,'FORM_CHILDREN_REQUIRE_REPARENT');
  const unchanged=await DB.prepare('SELECT content_json FROM pages WHERE id=? AND site_id=?').bind(f.pageId,f.siteId).first();assert.equal(unchanged.content_json,row.content_json);
  // Simulate a pre-existing historical hidden child, not a new Editor action.
  await DB.prepare('UPDATE pages SET content_json=? WHERE id=? AND site_id=?').bind(JSON.stringify(hidden),f.pageId,f.siteId).run();
  const retained=await direct(f.ctx,path,'POST',payload);assert.equal(retained.status,200,await retained.clone().text());const ack=(await retained.json()).data;
  const refusedPublish=await direct(f.ctx,path,'POST',{...payload,expectedVersion:ack.version,expectedLifecycleToken:ack.lifecycleToken,publish:true});assert.equal(refusedPublish.status,409,await refusedPublish.clone().text());assert.equal((await refusedPublish.json()).error.code,'FORM_CHILDREN_REQUIRE_REPARENT');
  await p.reload();await select(p,f.form);await p.locator('#inspectorTabContent').click();const repair=p.locator('[data-form-child-recovery="1"]');await repair.waitFor();await persist(p,f.slug,false);const historicalSave=await DB.prepare('SELECT content_json, (SELECT COALESCE(MAX(version),0) FROM editor_revisions WHERE page_id=pages.id) AS version FROM pages WHERE id=? AND site_id=?').bind(f.pageId,f.siteId).first();assert.equal(JSON.parse(historicalSave.content_json).pages[f.pageId].nodes[f.disclosure].parentId,f.form);assert.equal(historicalSave.version,ack.version+1);const blockedPosts=[];const trackBlocked=r=>{if(r.method()==='POST'&&new URL(r.url()).pathname==='/creator/'+f.slug+'/document')blockedPosts.push(r.url())};p.on('request',trackBlocked);await p.locator('#publish').click();await p.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('űrlap alá helyezett oldalelemek'),{},{timeout:5000}).catch(async e=>{throw Error('Publish status: '+await p.locator('#saveStatus').textContent(),{cause:e})});p.off('request',trackBlocked);assert.deepEqual(blockedPosts,[]);const unchangedRevision=await DB.prepare('SELECT COALESCE(MAX(version),0) AS v FROM editor_revisions WHERE page_id=?').bind(f.pageId).first();assert.equal(unchangedRevision.v,historicalSave.version);await repair.getByRole('button',{name:/Oldalelemek áthelyezése az űrlap mellé/}).click();await select(p,f.form);await p.locator('#inspectorTabContent').click();assert.equal(await repair.count(),0);await p.locator('#undo').click();await select(p,f.form);await p.locator('#inspectorTabContent').click();await repair.waitFor();await p.locator('#redo').click();await select(p,f.form);await p.locator('#inspectorTabContent').click();assert.equal(await repair.count(),0);
  await persist(p,f.slug,false);const repaired=JSON.parse((await DB.prepare('SELECT content_json FROM pages WHERE id=? AND site_id=?').bind(f.pageId,f.siteId).first()).content_json).pages[f.pageId].nodes;
  assert.deepEqual(repaired[f.form].children,[]);assert.equal(repaired[f.disclosure].parentId,originalParent);assert.deepEqual(repaired[f.disclosure].states,hiddenPage.nodes[f.disclosure].states);assert.equal(repaired[f.form].props.formId,f.formId);
  await p.reload();await btn.waitFor();await select(p,f.clickMotion);await p.locator('.inspector-tabs button').first().click();const presetGroup=p.locator('.inspector-group-title').filter({hasText:/^Animáció(?:\s*\d+)?$/});if(await presetGroup.getAttribute('aria-expanded')==='false')await presetGroup.click();const savedLibrary=p.locator('details[data-named-motion-presets]');await savedLibrary.locator(':scope > summary').click();await p.waitForFunction(()=>!document.querySelector('[data-named-motion-action="load"]')?.disabled);assert.deepEqual(await savedLibrary.locator('[data-named-motion-choice] option').allTextContents(),[f.namedLabel,f.portableLabel]);const loadedPanel=p.locator('[data-motion-keyframes-inspector]');await loadedPanel.locator('[data-motion-keyframes-action="new-click"]').click();await savedLibrary.locator('[data-named-motion-action="load"]').click();await p.waitForFunction(()=>document.querySelector('[data-named-motion-status]')?.textContent?.includes('még nincs alkalmazva'));assert.equal(await loadedPanel.locator('[data-motion-keyframe-field="duration"]').inputValue(),'700');await select(p,f.form);await p.locator('#inspectorTabContent').click();await p.waitForFunction(name=>document.querySelector('.creator-form-appearance-preview h2')?.textContent===name,'Choices '+f.slug);await expectBg(formNode.locator('label.creator-form-radio-option').filter({hasText:'Two'}),f.tabRgb);assert.equal(await formNode.locator('label.creator-form-consent input').isChecked(),false);await expectBg(btn,f.buttonRgb);await expectBg(tabNode.getByRole('tab',{selected:true}),f.tabRgb);await stateStyle(p,f.disclosure,'collapsed',f.buttonColor);await expectBg(disclosureNode,f.buttonRgb);
  const preview=await f.ctx.newPage();const previewRequests=[];preview.on('request',r=>{if(/published-forms|published-form-uploads|api\/public\/forms/.test(r.url()))previewRequests.push(r.url())});const previewResponse=await preview.goto(origin+'/creator/'+f.slug+'/preview?pageId='+f.pageId);assert.ok(!(await previewResponse.allHeaders())['content-security-policy'].includes('published-forms'));const previewButton=preview.locator('.visual-editor-node[data-node-id="'+f.button+'"]');await previewButton.waitFor();assert.equal(await previewButton.isDisabled(),true);await expectBg(previewButton,f.buttonRgb);const previewImage=preview.locator('.visual-editor-node[data-node-id="'+f.image+'"]');await previewImage.scrollIntoViewIfNeeded();await expectBg(previewImage,f.buttonRgb);assert.equal(await previewImage.getAttribute('data-creator-media-state'),'error');await preview.getByText('Az űrlap beküldése előnézetben ki van kapcsolva.',{exact:true}).waitFor();assert.deepEqual(previewRequests,[]);await preview.close();assert.equal((await worker.fetch(new Request(origin+'/creator/'+f.slug+'/published-forms?formId='+f.formId+'&pageId='+f.pageId),env,{})).status,404);
  const guest=await pv.goto(origin+'/'+f.slug);assert.ok(guest.status()===200||guest.status()===404);assert.equal(await pv.locator('.visual-editor-node[data-node-id="'+f.button+'"]').count(),0,'private draft not publicly visible');
 }
 assert.equal((await direct(b,'/creator/qatesta/document?pageId='+fixtures[0].pageId)).status,403);assert.equal((await direct(a,'/creator/qatestb/document?pageId='+fixtures[1].pageId)).status,403);assert.equal((await direct(b,'/creator/qatestb/forms?formId='+fixtures[0].formId)).status,404);assert.equal((await direct(a,'/creator/qatesta/forms?formId='+fixtures[1].formId)).status,404);
 for(const f of fixtures){await persist(f.p,f.slug,true);for(const width of [1366,768,390]){await pv.setViewportSize({width,height:900});assert.equal((await pv.goto(origin+'/'+f.slug)).status(),200);const disabled=pv.locator('.visual-editor-node[data-node-id="'+f.button+'"]');await disabled.waitFor();assert.equal(await disabled.isDisabled(),true);assert.equal(await disabled.getAttribute('href'),null);await expectBg(disabled,f.buttonRgb);const group=pv.locator('.visual-editor-node[data-node-id="'+f.tabs+'"]');await expectBg(group.getByRole('tab',{selected:true}),f.tabRgb);const image=pv.locator('.visual-editor-node[data-node-id="'+f.image+'"]');await image.scrollIntoViewIfNeeded();await expectBg(image,f.buttonRgb);assert.equal(await image.getAttribute('data-creator-media-state'),'error');const other=fixtures.find(x=>x!==f);assert.equal(await pv.locator('.visual-editor-node[data-node-id="'+other.button+'"]').count(),0);assert.equal(await pv.locator('.visual-editor-node[data-node-id="'+other.image+'"]').count(),0);const disclosure=pv.locator('.visual-editor-node[data-node-id="'+f.disclosure+'"]');await expectBg(disclosure,f.buttonRgb);const summary=disclosure.locator('details summary').first();assert.equal(await disclosure.locator('[data-creator-disclosure-motion-active]').count(),0);await disclosure.evaluate(el=>{el.dataset.testDisclosureMotion='0';el.addEventListener('animationstart',e=>{if(['creator-tab-panel-rise','creator-tab-panel-fade'].includes(e.animationName))el.dataset.testDisclosureMotion=String(Number(el.dataset.testDisclosureMotion)+1)});});await summary.click();await pv.waitForFunction(id=>Number(document.querySelector(`[data-node-id="${id}"]`)?.dataset.testDisclosureMotion)===1,f.disclosure);await expectBg(disclosure,f.tabRgb);await summary.click();await expectBg(disclosure,f.buttonRgb);await pv.waitForFunction(id=>!document.querySelector(`[data-node-id="${id}"] [data-creator-disclosure-motion-active]`),f.disclosure);assert.equal(await pv.locator('.visual-editor-node[data-node-id="'+other.disclosure+'"]').count(),0);}}
 // Real D1 saved and published desktop/mobile timelines must retain both row
 // offsets independently. Actual public WAAPI consumes the mobile overrides.
 for(const f of fixtures){
  const row=await DB.prepare('SELECT published_content_json FROM pages WHERE id=? AND site_id=?').bind(f.pageId,f.siteId).first(),nodes=JSON.parse(row.published_content_json).pages[f.pageId].nodes;
  assert.equal(nodes[f.button].metadata.motionKeyframes.mobile.frames[1].offset,55);assert.equal(nodes[f.image].metadata.motionKeyframes.mobile.frames[1].offset,65);
  await pv.setViewportSize({width:390,height:900});assert.equal((await pv.goto(origin+'/'+f.slug)).status(),200);
  const button=pv.locator('.visual-editor-node[data-node-id="'+f.button+'"]'),image=pv.locator('.visual-editor-node[data-node-id="'+f.image+'"]');
  await pv.waitForFunction(id=>document.querySelector('[data-node-id="'+id+'"]')?.getAnimations().some(a=>a.constructor.name==='Animation'),f.button);
  assert.deepEqual(await button.evaluate(el=>el.getAnimations().find(a=>a.constructor.name==='Animation').effect.getKeyframes().map(k=>k.offset)),[0,.55,1]);
  assert.deepEqual(await image.evaluate(el=>el.getAnimations().find(a=>a.constructor.name==='Animation').effect.getKeyframes().map(k=>k.offset)),[0,.65,1]);
 }
 // Exact real published heading text and responsive native reveal segments.
 for(const f of fixtures){
  const row=await DB.prepare('SELECT published_content_json FROM pages WHERE id=? AND site_id=?').bind(f.pageId,f.siteId).first(),nodes=JSON.parse(row.published_content_json).pages[f.pageId].nodes;
  assert.equal(nodes[f.reveal].props.text,f.revealText);assert.equal(nodes[f.reveal].responsive.desktop.animationName,'sanci-entry-word-reveal');assert.equal(nodes[f.reveal].responsive.mobile.animationName,'sanci-entry-character-reveal');assert.ok(!row.published_content_json.includes('data-creator-text-reveal'));
  for(const [width,count] of [[1366,3],[390,13]]){
   await pv.setViewportSize({width,height:900});assert.equal((await pv.goto(origin+'/'+f.slug)).status(),200);
   const mount=pv.locator('.visual-editor-node[data-node-id="'+f.reveal+'"]'),copy=mount.locator('[data-creator-text-reveal]');await copy.waitFor();assert.equal(await copy.locator('[data-creator-text-reveal-segment]').count(),count);
   assert.equal(await copy.getAttribute('aria-hidden'),'true');assert.equal(await mount.locator('.creator-text-reveal-accessible').textContent(),f.revealText);assert.equal((await mount.ariaSnapshot()).split(f.revealText).length-1,1);
   await pv.emulateMedia({reducedMotion:'reduce'});await copy.waitFor({state:'detached'});assert.equal(await mount.textContent(),f.revealText);await pv.emulateMedia({reducedMotion:'no-preference'});
  }
 }
 for(const f of fixtures){
  const row=await DB.prepare('SELECT published_content_json FROM pages WHERE id=? AND site_id=?').bind(f.pageId,f.siteId).first(),nodes=JSON.parse(row.published_content_json).pages[f.pageId].nodes;
  assert.equal(nodes[f.lineReveal].props.text,f.lineRevealText);assert.equal(nodes[f.lineReveal].responsive.desktop.animationName,'sanci-entry-line-reveal');
  await pv.setViewportSize({width:390,height:900});assert.equal((await pv.goto(origin+'/'+f.slug)).status(),200);
  const mount=pv.locator('.visual-editor-node[data-node-id="'+f.lineReveal+'"]'),copy=mount.locator('[data-creator-text-reveal]');await copy.waitFor();
  const rows=await copy.locator('[data-creator-text-reveal-segment]').evaluateAll(nodes=>nodes.map(el=>({top:Math.round(el.getBoundingClientRect().top),delay:el.getAnimations()[0].effect.getTiming().delay})));assert.ok(new Set(rows.map(r=>r.top)).size>1);for(let i=1;i<rows.length;i++){if(rows[i].top===rows[i-1].top)assert.equal(rows[i].delay,rows[i-1].delay);else assert.ok(rows[i].delay>rows[i-1].delay);}
  assert.equal((await mount.ariaSnapshot()).split(f.lineRevealText).length-1,1);
  await pv.setViewportSize({width:420,height:900});await copy.waitFor({state:'detached'});assert.equal(await mount.textContent(),f.lineRevealText);
 }
 // Trusted real native activation reaches the existing Page Action and
 // separately starts the scoped animation (never load or synthetic click).
 for(const f of fixtures){
  const row=await DB.prepare('SELECT published_content_json FROM pages WHERE id=? AND site_id=?').bind(f.pageId,f.siteId).first(),nodes=JSON.parse(row.published_content_json).pages[f.pageId].nodes;
  assert.equal(nodes[f.clickMotion].metadata.motionKeyframes.desktop.trigger,'on-click');assert.equal(nodes[f.tabs].props.tabPanelMotion,f.panelMotion);assert.equal(nodes[f.maskFold].responsive.desktop.animationName,f.maskFoldName);assert.equal(nodes[f.outlineIcon].props.iconVariant,'outline');assert.equal(nodes[f.outlineIcon].props.iconStrokeWidth,f.outlineWeight);
  await pv.setViewportSize({width:390,height:900});assert.equal((await pv.goto(origin+'/'+f.slug)).status(),200);
  const outlinePublic=pv.locator('.visual-editor-node[data-node-id="'+f.outlineIcon+'"]');await outlinePublic.waitFor();assert.equal(await outlinePublic.locator('svg.creator-outline-icon').getAttribute('stroke-width'),f.outlineWeight);assert.equal(await outlinePublic.getAttribute('aria-label'),'Outline '+f.slug);
  const mfPublic=pv.locator('.visual-editor-node[data-node-id="'+f.maskFold+'"]');await mfPublic.waitFor({state:'attached'});assert.equal(await mfPublic.evaluate(el=>getComputedStyle(el).animationName),f.maskFoldName);
  const control=pv.locator('.visual-editor-node[data-node-id="'+f.clickMotion+'"]'),tabs=pv.locator('.visual-editor-node[data-node-id="'+f.tabs+'"]');await control.waitFor();assert.equal(await control.evaluate(el=>el.getAnimations().length),0);
  await control.evaluate(el=>el.dispatchEvent(new MouseEvent('click',{bubbles:true,button:0})));assert.equal(await control.evaluate(el=>el.getAnimations().length),0);
  await tabs.getByRole('tab',{name:'First',exact:true}).click();await pv.waitForFunction(id=>!document.querySelector(`[data-node-id="${id}"] [data-creator-tab-motion-active]`),f.tabs);await tabs.evaluate(el=>{el.dataset.testPanelMotion='0';el.addEventListener('animationstart',e=>{if(['creator-tab-panel-rise','creator-tab-panel-fade'].includes(e.animationName))el.dataset.testPanelMotion=String(Number(el.dataset.testPanelMotion)+1)});});await control.click();await pv.waitForFunction(id=>Number(document.querySelector(`[data-node-id="${id}"]`)?.dataset.testPanelMotion)===1,f.tabs);await pv.waitForFunction(id=>document.querySelector('[data-node-id="'+id+'"]')?.getAnimations().some(a=>a.constructor.name==='Animation'),f.clickMotion);assert.equal(await tabs.getByRole('tab',{name:'Second',exact:true}).getAttribute('aria-selected'),'true');
  await pv.emulateMedia({reducedMotion:'reduce'});await pv.waitForFunction(id=>document.querySelector('[data-node-id="'+id+'"]')?.getAnimations().length===0,f.clickMotion);assert.equal(await mfPublic.evaluate(el=>getComputedStyle(el).animationName),'none');await tabs.getByRole('tab',{name:'First',exact:true}).click();await control.click();assert.equal(await control.evaluate(el=>el.getAnimations().length),0);assert.equal(await tabs.getByRole('tab',{name:'Second',exact:true}).getAttribute('aria-selected'),'true');assert.equal(await tabs.locator('[data-creator-tab-motion-active]').count(),0);await pv.emulateMedia({reducedMotion:'no-preference'});
  assert.equal(nodes[f.modal].props.dialogMotion,f.modalMotion);const m=pv.locator('.visual-editor-node[data-node-id="'+f.modal+'"]'),trigger=m.locator('[data-creator-modal-open]'),dialog=m.locator('dialog');
  await trigger.click();assert.equal(await dialog.getAttribute('data-creator-modal-motion'),f.modalMotion);assert.equal(await dialog.evaluate(el=>el.open&&el.matches(':modal')&&!el.inert),true);
  await dialog.getByRole('button',{name:'Bezárás',exact:true}).click();assert.equal(await trigger.getAttribute('aria-expanded'),'false');assert.equal(await dialog.evaluate(el=>!el.open&&el.inert&&el.getAttribute('aria-hidden')==='true'),true);assert.equal(await trigger.evaluate(el=>document.activeElement===el),true);
 }
 // Actual separate owner/public Schedule scopes, independent of Page Model.
 for(const f of fixtures){
  const other=fixtures.find(x=>x!==f);assert.equal((await direct(other.ctx,'/creator/'+f.slug+'/editor-schedule?mode=all')).status,403);
  const items=await worker.fetch(new Request(origin+'/creator/'+f.slug+'/published-schedule?mode=all'),env,{});assert.deepEqual((await items.json()).data,[]);
  for(const width of [1366,768,390]){await pv.setViewportSize({width,height:900});assert.equal((await pv.goto(origin+'/'+f.slug)).status(),200);const board=pv.locator('.visual-editor-node[data-node-id="'+f.schedule+'"]');await board.waitFor();assert.equal(await board.getAttribute('data-creator-schedule-state'),'empty');await expectBg(board,f.buttonRgb);}
  const publish=await direct(f.ctx,'/creator/'+f.slug+'/schedule-publication','PUT',{id:f.eventId,publish:true});assert.equal(publish.status,200,await publish.clone().text());
  for(const width of [1366,768,390]){await pv.setViewportSize({width,height:900});assert.equal((await pv.goto(origin+'/'+f.slug)).status(),200);const board=pv.locator('.visual-editor-node[data-node-id="'+f.schedule+'"]');await board.getByText('Own schedule '+f.slug,{exact:true}).waitFor();assert.equal(await board.getAttribute('data-creator-schedule-state'),'ready');await expectBg(board,f.tabRgb);assert.equal(await board.getByText('Own schedule '+other.slug,{exact:true}).count(),0);}
 }
 // No-code collection state was saved and published by both actual owners.
 for(const f of fixtures){
  const row=await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=? AND site_id=?').bind(f.pageId,f.siteId).first();
  const draftNodes=JSON.parse(row.content_json).pages[f.pageId].nodes;
  for(const {id} of f.collections)assert.equal(draftNodes[id].states['media-error'].desktop.backgroundColor,f.buttonColor);
  assert.equal(row.published_content_json.includes('data-creator-media-state'),false);
  for(const width of [1366,768,390]){
   await pv.setViewportSize({width,height:900});assert.equal((await pv.goto(origin+'/'+f.slug)).status(),200);
   for(const {type,id} of f.collections){
    const mount=pv.locator('.visual-editor-node[data-node-id="'+id+'"]'),items=mount.locator('.creator-'+type+' > figure'),bad=items.nth(0),good=items.nth(1);
    await bad.locator('img').evaluate(img=>img.loading='eager');await good.locator('img').evaluate(img=>img.loading='eager');
    await expectBg(bad,f.buttonRgb);assert.equal(await bad.getAttribute('data-creator-media-state'),'error');await good.locator('img').evaluate(img=>img.decode());
    assert.equal(await good.getAttribute('data-creator-media-state'),null);assert.notEqual(await good.evaluate(el=>getComputedStyle(el).backgroundColor),f.buttonRgb);assert.equal(await mount.getAttribute('data-creator-media-state'),null);
    const other=fixtures.find(x=>x!==f);for(const n of other.collections)assert.equal(await pv.locator('.visual-editor-node[data-node-id="'+n.id+'"]').count(),0);
   }
  }
 }
 for(const f of fixtures){const row=await DB.prepare('SELECT published_slug FROM pages WHERE id=? AND site_id=?').bind(f.pageId,f.siteId).first();assert.ok(row.published_slug);const other=fixtures.find(x=>x!==f);
  // The ordinary verified host stays usable, but never authorizes foreign
  // IDs or the platform default host. Registered slug routing is separate.
  const formUrl='https://'+f.domain+'/api/public/forms?formId='+f.formId+'&pageId='+f.pageId;assert.equal((await worker.fetch(new Request(formUrl),env,{})).status,200);assert.equal((await worker.fetch(new Request(origin+'/api/public/forms?formId='+f.formId+'&pageId='+f.pageId),env,{})).status,404,'platform default host cannot read foreign Creator form');assert.equal((await worker.fetch(new Request('https://'+other.domain+'/api/public/forms?formId='+f.formId+'&pageId='+f.pageId),env,{})).status,404);
  for(const width of [1366,768,390]){await pv.setViewportSize({width,height:900});assert.equal((await pv.goto('https://'+f.domain+'/p/'+row.published_slug)).status(),200);const form=pv.locator('.visual-editor-node[data-node-id="'+f.form+'"] > .creator-public-form > form.creator-form');await form.waitFor();const on=form.locator('label.creator-form-radio-option').filter({hasText:'Two'}),off=form.locator('label.creator-form-radio-option').filter({hasText:'One'}),checkbox=form.locator('label.creator-form-checkbox'),option=form.locator('label.creator-form-checkbox-option').first(),consent=form.locator('label.creator-form-consent');await expectBg(on,f.tabRgb);assert.notEqual(await off.evaluate(el=>getComputedStyle(el).backgroundColor),f.tabRgb);assert.equal(await consent.locator('input').isChecked(),false);await off.locator('input').check();await expectBg(off,f.tabRgb);assert.notEqual(await on.evaluate(el=>getComputedStyle(el).backgroundColor),f.tabRgb);await checkbox.locator('input').check();await expectBg(checkbox,f.tabRgb);await checkbox.locator('input').uncheck();await option.locator('input').check();await expectBg(option,f.tabRgb);await option.locator('input').uncheck();await consent.locator('input').check();await expectBg(consent,f.tabRgb);await consent.locator('input').uncheck();assert.notEqual(await consent.evaluate(el=>getComputedStyle(el).backgroundColor),f.tabRgb);assert.equal(await pv.locator('.visual-editor-node[data-node-id="'+other.form+'"]').count(),0);}
  const submissions=await DB.prepare('SELECT COUNT(*) AS n FROM form_submissions WHERE site_id=? AND form_id=?').bind(f.siteId,f.formId).first();assert.equal(submissions.n,0,'native selection and preview do not submit or mutate consent records');
  const pathScope=origin+'/creator/'+f.slug;
  const formQuery='?formId='+f.formId+'&pageId='+f.pageId;
  const pathForm=pathScope+'/published-forms'+formQuery, uploadUrl=pathScope+'/published-form-uploads'+formQuery+'&fieldId=attachment';
  const req=(url,options={},override=env)=>worker.fetch(new Request(url,options),override,{});
  const get=await req(pathForm);assert.equal(get.status,200,await get.clone().text());assert.equal((await get.json()).data.definition.name,'Choices '+f.slug);
  for(const bad of [origin+'/creator/'+other.slug+'/published-forms'+formQuery,pathForm+'&formId='+other.formId,pathForm+'&siteId='+other.siteId,pathForm.replace('/published-forms','/published-forms/'),'https://'+f.domain+'/creator/'+f.slug+'/published-forms'+formQuery])assert.equal((await req(bad)).status,404,bad);
  // Exact CSP paths, no generic platform API fallback, no public form reads
  // from a private draft. Browser requests, not only direct route probes.
  const pathRequests=[];
  const observed=r=>{if(/(?:published-forms|published-form-uploads|api\/public\/forms)/.test(r.url()))pathRequests.push({url:r.url(),method:r.method()})};
  pv.on('request',observed);
  for(const width of [1366,768,390]){
   await pv.setViewportSize({width,height:900});const response=await pv.goto(origin+'/'+f.slug);assert.equal(response.status(),200);
   const csp=(await response.allHeaders())['content-security-policy'];assert.ok(csp.includes(pathScope+'/published-forms '));assert.ok(csp.includes(pathScope+'/published-form-uploads;'));assert.ok(!csp.includes('/api/public/forms'));
   const form=pv.locator('.visual-editor-node[data-node-id="'+f.form+'"] > .creator-public-form > form.creator-form');await form.waitFor();await expectBg(form.locator('label.creator-form-radio-option').filter({hasText:'Two'}),f.tabRgb);assert.equal(await form.locator('label.creator-form-consent input').isChecked(),false);
  }
  assert.equal(pathRequests.filter(r=>r.method==='GET'&&r.url===pathForm).length,3);assert.ok(pathRequests.every(r=>r.url.startsWith(pathScope+'/')));
  const form=pv.locator('.visual-editor-node[data-node-id="'+f.form+'"] > .creator-public-form > form.creator-form');
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==','base64');
  const uploadHeaders={Origin:origin,'CF-Connecting-IP':'203.0.113.100','X-Form-Version':'1'};
  const createUpload=async(url=uploadUrl,headers=uploadHeaders,override=env)=>{
   const body=new FormData();body.append('file',new File([png],'test.png',{type:'image/png'}));return req(url,{method:'POST',headers,body},override);
  };
  const upload=await createUpload();assert.equal(upload.status,200,await upload.clone().text());const pending=(await upload.json()).data;
  const discard=(url=uploadUrl,token=pending.uploadToken,override=env)=>req(url+'&uploadId='+pending.uploadId,{method:'DELETE',headers:{Origin:origin,'X-Form-Upload-Token':token}},override);
  assert.equal((await discard(uploadUrl.replace('/'+f.slug+'/','/'+other.slug+'/'))).status,404);
  assert.equal((await discard(uploadUrl,'X'.repeat(43))).status,404);
  assert.ok(await env.MEDIA.get('form-uploads/'+pending.uploadId));
  assert.equal((await discard()).status,200);assert.equal(await env.MEDIA.get('form-uploads/'+pending.uploadId),null);
  assert.equal((await createUpload(uploadUrl.replace('/'+f.slug+'/','/'+other.slug+'/'))).status,404);
  assert.equal((await createUpload(uploadUrl,{...uploadHeaders,Origin:'https://foreign.test'})).status,403);
  // Browser upload and submit use scoped paths; replay is idempotent and
  // the exact private attachment is tied to this site's immutable revision.
  await form.locator('label.creator-form-consent input').check();
  await form.locator('input[type=file]').setInputFiles({name:'visitor-fixture.png',mimeType:'image/png',buffer:png});
  const submitted=pv.waitForResponse(r=>r.url()===pathForm&&r.request().method()==='POST');
  await form.getByRole('button',{name:'Küldés'}).click();const receipt=await submitted;assert.equal(receipt.status(),200,await receipt.text());await form.getByText('Thanks',{exact:true}).waitFor();
  pv.off('request',observed);assert.ok(pathRequests.some(r=>r.method==='POST'&&r.url===uploadUrl));assert.ok(pathRequests.every(r=>r.url.startsWith(pathScope+'/')));
  const sent=receipt.request(),sentHeaders=await sent.allHeaders(),sentBody=sent.postData();
  const post=()=>{const headers=new Headers(sentHeaders);headers.set('Origin',origin);headers.set('CF-Connecting-IP','203.0.113.99');return {method:'POST',headers,body:sentBody}};
  assert.equal((await req(pathForm,post())).status,200);
  assert.equal((await req(pathForm.replace('/'+f.slug+'/','/'+other.slug+'/'),post())).status,404);
  assert.equal((await req(origin+'/api/public/forms'+formQuery,post())).status,404);
  const own=await DB.prepare('SELECT id,site_id,form_id,form_version,page_id,consent_version FROM form_submissions WHERE site_id=? AND form_id=?').bind(f.siteId,f.formId).all();assert.equal(own.results.length,1);const saved=own.results[0];assert.equal(saved.page_id,f.pageId);assert.equal(saved.form_version,1);assert.equal(saved.consent_version,'v1');
  const attached=await DB.prepare('SELECT id,object_key,submission_id FROM form_submission_uploads WHERE site_id=? AND form_id=?').bind(f.siteId,f.formId).all();assert.equal(attached.results.length,1);assert.equal(attached.results[0].submission_id,saved.id);assert.ok(await env.MEDIA.get(attached.results[0].object_key));
  const sentUpload=JSON.parse(sentBody).uploads[0];assert.equal((await req(uploadUrl+'&uploadId='+sentUpload.uploadId,{method:'DELETE',headers:{Origin:origin,'X-Form-Upload-Token':sentUpload.uploadToken}})).status,404);assert.ok(await env.MEDIA.get(attached.results[0].object_key));

 }
 const f=fixtures[0];await select(f.p,f.button);await f.p.locator('#inspectorTabContent').click();await f.p.getByRole('checkbox',{name:'Gomb letiltva',exact:true}).uncheck();await persist(f.p,f.slug,false);await pv.goto(origin+'/'+f.slug);assert.equal(await pv.locator('.visual-editor-node[data-node-id="'+f.button+'"]').isDisabled(),true);await persist(f.p,f.slug,true);await pv.reload();const enabled=pv.locator('.visual-editor-node[data-node-id="'+f.button+'"]');assert.equal(await enabled.evaluate(el=>el.tagName),'A');assert.equal(await enabled.getAttribute('href'),'/'+f.slug);await pv.goto(origin+'/'+fixtures[1].slug);assert.equal(await pv.locator('.visual-editor-node[data-node-id="'+fixtures[1].button+'"]').isDisabled(),true);
 console.log('EDT039 ACTUAL CREATOR PASS two separate accounts, Editor fields, standalone and collection media failure, scoped Schedule, shared row motion retiming, text/line reveal, native click motion, collapsed disclosure with bound Form insertion/recovery and checked option verified-domain plus exact Creator path Forms read/submission/upload/discard, D1 Save/reload, private preview, public 3 viewports, cross-tenant negatives and reenable boundary');
});
