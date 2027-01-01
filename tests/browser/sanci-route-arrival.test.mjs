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
import {generateTenantSessionToken,hashTenantSessionToken} from '../../src/core/auth/session.ts';
import {savedDraftBinding} from '../../src/core/draft-preview.ts';
import {createDocument,createPage} from '../../public/editor-v2/core/schema.js';
import {defaultTokens} from '../../public/editor-v2/core/design-tokens.js';

test('EDT-040 canonical SANCI authored header arrival runs only after successful hydration and separate publication',{timeout:180000},async t=>{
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
 if(!/^\/(_sanci-v3-pages\/|assets\/|editor-v2\/|admin-(?:home|forms|schedule|pages|media|design)\.html$|admin-pages-catalog\.js$|admin-login\.html$|admin-design-system\.css$|admin-shell\.(?:js|css)$|visual-page\.html$)/.test(path)||!existsSync('public'+path))return new Response('Not found',{status:404});
 return new Response(readFileSync('public'+path),{headers:{'Content-Type':path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':'text/html'}});
 }},SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',SITE_TENANT_ADMIN_ENABLED:'enabled',
 SITE_HOST_BINDINGS:JSON.stringify({'127.0.0.1':'site-default'}),CREATOR_SIGNUP_ORIGIN:origin,
 SESSION_SECRET:crypto.randomUUID(),CREATOR_TURNSTILE_KEY:'fixture',CREATOR_TURNSTILE_SECRET:crypto.randomUUID(),CREATOR_SIGNUP_LIMIT:'3'};
 await DB.prepare("INSERT INTO sites(id,slug,name) VALUES('site-default','first','First')").run();
 await DB.prepare("INSERT INTO site_domains(hostname,site_id,status,verified_at,verification_method) VALUES('127.0.0.1','site-default','verified',CURRENT_TIMESTAMP,'fixture')").run();
 await DB.prepare("INSERT INTO site_scoped_settings(site_id,key,value_json) VALUES('site-default','site',?)").bind(JSON.stringify({siteName:'Synthetic SANCI',tagline:'Unrelated settings retained'})).run();

 // Synthetic isolated admin session: no production credentials or network.
 await DB.prepare("INSERT INTO users(id,email,display_name,role) VALUES('arrival-admin','arrival@example.invalid','Arrival admin','admin')").run();
 await DB.prepare("INSERT INTO site_memberships(site_id,user_id,role,status) VALUES('site-default','arrival-admin','admin','active')").run();
 const session=generateTenantSessionToken();
 await DB.prepare("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES('arrival-session','arrival-admin',?,'2999-01-01T00:00:00Z')").bind(await hashTenantSessionToken(session,'site-default',new Request(origin+'/admin/editor'))).run();
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 const ctx=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1366,height:900}});
 await ctx.addCookies([{name:'sanci9517_session',value:session,url:origin,httpOnly:true,secure:true,sameSite:'Lax'}]);
 const headers={Origin:origin};
 const initial=createDocument(createPage({id:crypto.randomUUID(),name:'Kezdő piszkozat',slug:'arrival-initial'}),{modern:true});initial.siteId='site-default';
 const seed=await ctx.request.post(origin+'/api/admin/pages',{headers,data:{id:initial.activePageId,slug:'arrival-initial',title:'Kezdő piszkozat',description:'',isPublished:false,document:initial}});
 assert.equal(seed.status(),200,await seed.text());
 const editor=await ctx.newPage();editor.setDefaultTimeout(15000);editor.on('dialog',d=>d.accept());
 await editor.goto(origin+'/admin/editor');await editor.locator('.node[data-node-id]').first().waitFor();
 const create=async(template,slug)=>{
  await editor.locator('#newPage').click();await editor.locator('#newPageTemplateCategory').selectOption('sanci');await editor.locator('[data-template-id="'+template+'"]').click();
  await editor.locator('#newPageBindRoute').check();assert.equal(await editor.locator('#newPageSlug').inputValue(),slug);
  await editor.locator('#createNewPage').click();await editor.locator('#newPageDialog').waitFor({state:'hidden'});
  await editor.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('piszkozat')||document.querySelector('#saveStatus')?.textContent==='Mentve');
  return editor.locator('#pageSelect').inputValue();
 };
 const selectEffect=async(value,rootId=null)=>{
  const root=rootId?editor.locator('.node[data-node-id='+JSON.stringify(rootId)+']'):editor.locator('.node[data-node-id]').first();await root.waitFor();await root.evaluate(el=>el.click());
  if(await editor.locator('#rightDock').evaluate(el=>el.classList.contains('closed')||el.getAttribute('aria-hidden')==='true'))await editor.locator('#openInspector').click();
  await editor.locator('#inspectorTabAdvanced').click();
  await editor.getByRole('combobox',{name:'Oldalváltási effekt',exact:true}).selectOption(value);
 };
 const save=async(publish=false)=>{
  const [r]=await Promise.all([editor.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/admin/editor'),editor.locator(publish?'#publish':'#save').click()]);
  assert.equal(r.status(),200,await r.text());assert.equal(r.request().postDataJSON().publish,publish);
  await editor.waitForFunction(publish=>document.querySelector('#saveStatus')?.textContent?.startsWith(publish?'Publikálva':'Mentve'),publish);
 };
 const home=await create('sanci-native-home','sanci-route-home');
 await selectEffect('nav-fade');await save();let row=await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=?').bind(home).first();
 assert.equal(JSON.parse(row.content_json).pages[home].metadata.viewTransition,'nav-fade');assert.equal(row.published_content_json,null);
 await save(true);
 const about=await create('sanci-native-about','sanci-route-about');await selectEffect('nav-fade');await save();await save(true);
 await create('sanci-native-schedule','sanci-route-schedule');await save();await save(true);
 await create('sanci-native-site-shell','sanci-site-shell');await save();await save(true);
 // Give the published about page exact authored desktop/mobile heading
 // geometry through the real Worker Save and Publish routes, in this isolated
 // D1 fixture. The visitor test exercises the canonical SSR snapshot and the
 // subsequent public Page Model fetch.
 const aboutRow=await DB.prepare('SELECT content_json FROM pages WHERE id=?').bind(about).first();
 const aboutDocument=JSON.parse(aboutRow.content_json),aboutPage=aboutDocument.pages[about];
 const aboutHeading=Object.values(aboutPage.nodes).find(node=>node.type==='heading'&&Number(node.props?.level)===1);
 assert.ok(aboutHeading,'the native About template contains its route heading');
 aboutHeading.responsive={...(aboutHeading.responsive??{}),desktop:{...(aboutHeading.responsive?.desktop??{}),x:'0px',y:'0px',width:'351px',height:'92.375px',fontSize:'44px'},mobile:{...(aboutHeading.responsive?.mobile??{}),x:'16px',y:'24px',width:'320px',height:'104px',fontSize:'32px'}};
 const aboutStateResponse=await ctx.request.get(origin+'/api/admin/editor?pageId='+encodeURIComponent(about),{headers}),aboutState=await aboutStateResponse.json();assert.equal(aboutStateResponse.status(),200,JSON.stringify(aboutState));
 let aboutLifecycleToken=aboutState.data.page.lifecycleToken;
 const saveAbout=async(publish,expectedVersion)=>{const response=await ctx.request.post(origin+'/api/admin/editor',{headers,data:{pageId:about,expectedVersion,expectedLifecycleToken:aboutLifecycleToken,document:aboutDocument,publish}}),body=await response.json();assert.equal(response.status(),200,JSON.stringify(body));aboutLifecycleToken=body.data.lifecycleToken;return body.data.version};
 const savedAboutVersion=await saveAbout(false,aboutState.data.page.version),publishedAboutVersion=await saveAbout(true,savedAboutVersion);
 const visitorContext=await browser.newContext({ignoreHTTPSErrors:true,viewport:{width:1366,height:900}});
 await visitorContext.addCookies([{name:'sanci9517_session',value:session,url:origin,httpOnly:true,secure:true,sameSite:'Lax'}]);
 await visitorContext.addInitScript(()=>{
  globalThis.arrivalEvidence=[];
  const native=Element.prototype.animate;
  Element.prototype.animate=function(frames,options){const animation=native.call(this,frames,options);
   if(this.dataset.nativeSanciShellRegion==='header'&&options?.duration===180&&Array.isArray(frames)&&frames.length===2&&Object.hasOwn(frames[0],'opacity')){
    globalThis.arrivalEvidence.push({frames,hydration:document.body.dataset.pageHydration,visible:getComputedStyle(this).visibility,mainVisible:getComputedStyle(document.querySelector('main')).visibility,fallbackHidden:document.querySelector('header.site-header')?.hidden});
   }
   return animation;
  };
 });
 const visitor=await visitorContext.newPage();visitor.setDefaultTimeout(15000);
 // Open the exact authenticated, saved-draft binding as a direct embedded
 // preview page. Native viewport resizing keeps this iframe alive, unlike the
 // outer toolbar's device buttons which deliberately create a new frame.
 const privateRow=await DB.prepare('SELECT id,slug,title,description,content_json FROM pages WHERE id=?').bind(about).first();
 const localBinding=await savedDraftBinding('site-default',privateRow);
 const privateUrl=new URL(origin+'/p/sanci-route-about');
 for(const [key,value] of Object.entries({preview:'1',slug:'sanci-route-about',pageId:about,binding:localBinding,revision:String(publishedAboutVersion),embed:'1',width:'1366',height:'900'}))privateUrl.searchParams.set(key,value);
 const privatePreview=await visitorContext.newPage();privatePreview.setDefaultTimeout(15000);const privateWrites=[];
 privatePreview.on('request',request=>{if(!['GET','HEAD'].includes(request.method())&&new URL(request.url()).pathname.startsWith('/api/'))privateWrites.push([request.method(),new URL(request.url()).pathname])});
 const privateResponse=await privatePreview.goto(privateUrl.toString(),{waitUntil:'domcontentloaded'});assert.equal(privateResponse?.status(),200,privateResponse?await privateResponse.text():'private preview returned no response');
 await privatePreview.waitForFunction(()=>document.body.dataset.pageHydration==='ready');const privateHeading=privatePreview.locator('.visual-editor-node[data-node-id="'+aboutHeading.id+'"]');await privateHeading.waitFor();
 const expectedDesktop={left:'0px',top:'0px',width:351,height:92,font:'44px'},expectedMobile={left:'16px',top:'24px',width:320,height:104,font:'32px'};
 const privateGeometry=()=>privateHeading.evaluate(el=>{const box=el.getBoundingClientRect(),style=getComputedStyle(el);return{left:style.left,top:style.top,width:Math.round(box.width),height:Math.round(box.height),font:style.fontSize,scope:document.querySelector('#content-canvas')?.dataset.previewAuthorScope}});
 assert.deepEqual(await privateGeometry(),{...expectedDesktop,scope:'Asztali'});
 await privatePreview.setViewportSize({width:500,height:854});
 await privatePreview.waitForFunction(({id,expected})=>{const el=document.querySelector('.visual-editor-node[data-node-id="'+CSS.escape(id)+'"]'),canvas=document.querySelector('#content-canvas');if(!el?.isConnected)return false;const box=el.getBoundingClientRect(),style=getComputedStyle(el);return canvas?.dataset.previewAuthorScope==='Telefon'&&style.left===expected.left&&style.top===expected.top&&Math.round(box.width)===expected.width&&Math.round(box.height)===expected.height&&style.fontSize===expected.font},{id:aboutHeading.id,expected:expectedMobile});
 assert.deepEqual(await privateGeometry(),{...expectedMobile,scope:'Telefon'},'direct saved private preview changes authored scope and geometry after resize without reload');
 await privatePreview.setViewportSize({width:1508,height:854});
 await privatePreview.waitForFunction(({id,expected})=>{const el=document.querySelector('.visual-editor-node[data-node-id="'+CSS.escape(id)+'"]'),canvas=document.querySelector('#content-canvas');if(!el?.isConnected)return false;const box=el.getBoundingClientRect(),style=getComputedStyle(el);return canvas?.dataset.previewAuthorScope==='Asztali'&&style.left===expected.left&&style.top===expected.top&&Math.round(box.width)===expected.width&&Math.round(box.height)===expected.height&&style.fontSize===expected.font},{id:aboutHeading.id,expected:expectedDesktop});
 assert.deepEqual(await privateGeometry(),{...expectedDesktop,scope:'Asztali'},'direct private preview returns to desktop authored scope without reload');assert.deepEqual(privateWrites,[],'private preview viewport changes never write');await privatePreview.close();
 const header=visitor.locator('body > header[data-native-sanci-shell-region=header]');
 const ready=async()=>{await visitor.waitForFunction(()=>document.body.dataset.pageHydration==='ready');await header.waitFor();};
 const go=async path=>{const link=header.locator('a[href="'+path+'"]').first();if(!await link.isVisible())await header.locator('details.sanci-shell-directory > summary').click();await Promise.all([visitor.waitForURL(origin+path),link.click()]);await ready()};
 const evidence=()=>visitor.evaluate(()=>globalThis.arrivalEvidence);
 await visitor.goto(origin+'/');await ready();assert.deepEqual(await evidence(),[]);
 // PRE-09: actual Worker-issued canonical response, with external schedule
 // hydration held after the document is received. The authored shared header
 // and correct published title are available without client page/token fetch.
 const staged=await visitorContext.newPage();
 await staged.addInitScript(()=>{globalThis.pre09Paint=[];new PerformanceObserver(list=>{for(const entry of list.getEntries())if(entry.name==='first-contentful-paint'){const intro=document.querySelector('#sanci-document-intro'),pending=document.body?.dataset.pageHydration==='pending',header=pending?intro?.querySelector('[role=banner]'):document.querySelector('[data-native-sanci-shell-region=header]');globalThis.pre09Paint.push({hydration:document.body?.dataset.pageHydration,headerVisible:Boolean(header&&getComputedStyle(header).visibility==='visible'&&header.getBoundingClientRect().height>0),heading:pending?intro?.querySelector('h1')?.textContent:document.querySelector('#page-title')?.textContent});}}).observe({type:'paint',buffered:true})});
 let releaseSchedule,seenSchedule;const scheduleGate=new Promise(r=>releaseSchedule=r),scheduleRequested=new Promise(r=>seenSchedule=r);let pageReads=0,presentationReads=0;
 await staged.route('**/api/public/pages?*',r=>{pageReads++;return r.continue()});
 await staged.route('**/api/public/presentation',r=>{presentationReads++;return r.continue()});
 await staged.route('**/api/public/schedule?*',async r=>{seenSchedule();await scheduleGate;return r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,data:[]})})});
 await staged.goto(origin+'/adasrend/',{waitUntil:'domcontentloaded'});
 await Promise.race([scheduleRequested,new Promise((_,reject)=>{const timeout=setTimeout(()=>reject(new Error("schedule request did not start")),15000);timeout.unref()})]);
 await staged.waitForFunction(()=>document.body.dataset.pageHydration==='initial');
 assert.equal(await staged.locator('[data-native-sanci-shell-region="header"]:visible').count(),1);
 assert.equal(await staged.locator('[data-native-sanci-shell-region="footer"]:visible').count(),1);
 assert.equal(await staged.locator('header.site-header').isVisible(),false);
 assert.equal(await staged.locator('#public-page-loading').isVisible(),false);
 assert.ok(await staged.locator('#page-title').isVisible());assert.match(await staged.locator('#page-title').textContent(),/Adásrend/i);
 assert.equal(pageReads,0);assert.equal(presentationReads,0);
 await staged.waitForFunction(()=>globalThis.pre09Paint.length>0);assert.ok((await staged.evaluate(()=>globalThis.pre09Paint)).every(p=>['pending','initial'].includes(p.hydration)&&p.headerVisible&&p.heading==='Adásrend.'),'first paint retains exact authored heading and visible shell before or during schedule hydration');
 releaseSchedule();await staged.waitForFunction(()=>document.body.dataset.pageHydration==='ready');
 assert.equal(await staged.locator('[data-native-sanci-shell-region="header"]:visible').count(),1);
 assert.equal(await staged.locator('#content-canvas h1').first().isVisible(),true);
 assert.equal(await staged.locator('#public-page-loading').isVisible(),false);
 await staged.goto(origin+'/');await staged.waitForFunction(()=>document.body.dataset.pageHydration==='ready');
 await staged.goBack({waitUntil:'domcontentloaded'});await staged.waitForFunction(()=>document.body.dataset.pageHydration==='ready');
 assert.equal(new URL(staged.url()).pathname,'/adasrend/');assert.equal(await staged.locator('[data-native-sanci-shell-region="header"]:visible').count(),1);
 assert.match(await staged.locator('#content-canvas h1').first().textContent(),/Adásrend/i);
 await staged.goForward({waitUntil:'domcontentloaded'});await staged.waitForFunction(()=>document.body.dataset.pageHydration==='ready');
 assert.equal(new URL(staged.url()).pathname,'/');assert.equal(await staged.locator('[data-native-sanci-shell-region="header"]:visible').count(),1);
 await staged.close();
 // A stalled module fetch must not prevent the terminal recovery paint.
 // No late provider data or hidden fallback chrome is needed for recovery.
 const stalled=await visitorContext.newPage();
 let releaseModule;const moduleGate=new Promise(r=>releaseModule=r);t.after(()=>releaseModule());
 await stalled.route('**/assets/page-renderer.js?*',async r=>{await moduleGate;return r.abort().catch(()=>{})});
 await stalled.goto(origin+'/adasrend/',{waitUntil:'commit'});
 await stalled.waitForFunction(()=>!!document.getElementById('public-page-loading-message'));
 await stalled.waitForFunction(()=>performance.getEntriesByName('first-contentful-paint').length>0);
 assert.equal(await stalled.locator('body').getAttribute('data-page-hydration'),'pending','first paint occurs before the renderer module is released');
 const intro=stalled.locator('#sanci-document-intro');assert.ok(await intro.isVisible());assert.match(await intro.getByRole('heading',{level:1}).innerText(),/Adásrend/i);assert.equal(await intro.getByRole('banner').count(),1);assert.equal(await stalled.locator('header.site-header').isVisible(),false);assert.equal(await stalled.locator('#public-page-loading').isVisible(),false);
 assert.equal(await intro.locator('a[href="/"]').count(),1);await intro.locator('summary').click();assert.ok(await intro.locator('a[href="/rolam/"]').isVisible());
 assert.equal(await stalled.locator('[data-native-sanci-shell-region]').count(),0,'no duplicate hydrated header before module');
 await stalled.waitForFunction(()=>document.body.dataset.pageHydration==='failed',null,{timeout:25000});
 assert.equal(await stalled.locator('script[blocking=render]').count(),0);
 assert.equal(await intro.isVisible(),false,'terminal recovery removes initial projection from accessibility');assert.ok(await stalled.locator('#public-page-loading-retry').isVisible());assert.match(await stalled.locator('#public-page-loading-message').innerText(),/nem sikerült|túl sokáig/);
 assert.equal(await stalled.locator('header.site-header').isVisible(),false);
 await stalled.waitForFunction(()=>performance.getEntriesByName('first-contentful-paint').length>0);
 releaseModule();await stalled.close();
 const delayed=await visitorContext.newPage();await delayed.setViewportSize({width:390,height:844});
 let resumeModule;const delayedGate=new Promise(r=>resumeModule=r);t.after(()=>resumeModule());
 await delayed.route('**/assets/page-renderer.js?*',async r=>{await delayedGate;return r.continue()});
 await delayed.goto(origin+'/rolam/',{waitUntil:'commit'});await delayed.waitForFunction(()=>performance.getEntriesByName('first-contentful-paint').length>0);
 assert.equal(await delayed.locator('body').getAttribute('data-page-hydration'),'pending');assert.ok(await delayed.locator('#sanci-document-intro').isVisible());assert.ok(await delayed.locator('#sanci-document-intro h1').isVisible());assert.equal(await delayed.locator('header.site-header').isVisible(),false);
 const introHeading=await delayed.locator('#sanci-document-intro h1').innerText();await delayed.locator('#sanci-document-intro summary').focus();await delayed.keyboard.press('Enter');assert.ok(await delayed.locator('#sanci-document-intro details').evaluate(el=>el.open));resumeModule();await delayed.waitForFunction(()=>document.body.dataset.pageHydration==='ready');assert.equal(await delayed.locator('#sanci-document-intro').isVisible(),false);assert.equal(await delayed.locator('[data-native-sanci-shell-region="header"]:visible').count(),1);assert.equal(await delayed.locator('#content-canvas h1').first().innerText(),introHeading);assert.equal(await delayed.evaluate(()=>document.activeElement?.tagName),'SUMMARY','keyboard focus transfers to hydrated menu');assert.ok(await delayed.locator('header[data-native-sanci-shell-region=header] details').evaluate(el=>el.open));await delayed.close();
 const noJs=await browser.newContext({ignoreHTTPSErrors:true,javaScriptEnabled:false,viewport:{width:390,height:844}});const noJsPage=await noJs.newPage();await noJsPage.goto(origin+'/adasrend/');assert.ok(await noJsPage.locator('#sanci-document-intro h1').isVisible());assert.ok(await noJsPage.locator('#sanci-document-intro noscript').isVisible());assert.ok(await noJsPage.locator('#sanci-document-intro a[href="/"]').isVisible());assert.equal(await noJsPage.locator('header.site-header').isVisible(),false);await noJs.close();

 await go('/rolam/');assert.deepEqual(await evidence(),[{frames:[{opacity:.6},{opacity:1}],hydration:'ready',visible:'visible',mainVisible:'visible',fallbackHidden:true}]);
 assert.equal(await visitor.evaluate(()=>sessionStorage.getItem('sanci-public-nav-arrival-v1')),null);
 await visitor.reload();await ready();assert.deepEqual(await evidence(),[]);
 await visitor.setViewportSize({width:390,height:844});await go('/');assert.equal((await evidence()).length,1);assert.equal((await evidence())[0].mainVisible,'visible');
 await visitor.emulateMedia({reducedMotion:'reduce'});await go('/rolam/');assert.deepEqual(await evidence(),[]);
 await visitor.emulateMedia({reducedMotion:'no-preference'});
 const tokens=defaultTokens();tokens.motion.policy='subtle';let r=await ctx.request.put(origin+'/api/admin/presentation',{headers,data:{expectedRevision:0,tokens,publish:true}});assert.equal(r.status(),200,await r.text());
 await visitor.reload();await ready();await go('/');assert.equal((await evidence())[0].frames[0].opacity,.8);
 tokens.motion.policy='static';r=await ctx.request.put(origin+'/api/admin/presentation',{headers,data:{expectedRevision:1,tokens,publish:true}});assert.equal(r.status(),200,await r.text());
 await visitor.reload();await ready();await go('/rolam/');assert.deepEqual(await evidence(),[]);
 tokens.motion.policy='adaptive';r=await ctx.request.put(origin+'/api/admin/presentation',{headers,data:{expectedRevision:2,tokens,publish:true}});assert.equal(r.status(),200,await r.text());
 await visitor.addInitScript(()=>Object.defineProperty(navigator,'hardwareConcurrency',{value:2,configurable:true}));
 await visitor.reload();await ready();assert.equal(await visitor.locator('#content-canvas').getAttribute('data-creator-motion-policy'),'static');assert.equal(await header.getAttribute('data-creator-motion-policy'),'static');await go('/');assert.deepEqual(await evidence(),[],'adaptive low processor availability suppresses even the native route arrival');
 tokens.motion.policy='system';r=await ctx.request.put(origin+'/api/admin/presentation',{headers,data:{expectedRevision:3,tokens,publish:true}});assert.equal(r.status(),200,await r.text());
 row=await DB.prepare('SELECT content_json FROM pages WHERE id=?').bind(about).first();const aboutRoot=JSON.parse(row.content_json).pages[about].rootId;await editor.locator('#pageSelect').selectOption(about);await selectEffect('none',aboutRoot);await save(false);
 row=await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=?').bind(about).first();assert.equal(JSON.parse(row.content_json).pages[about].metadata.viewTransition,'none');assert.equal(JSON.parse(row.published_content_json).pages[about].metadata.viewTransition,'nav-fade');
 await visitor.goto(origin+'/');await ready();await go('/rolam/');assert.equal((await evidence()).length,1);
 await save(true);await visitor.goto(origin+'/');await ready();await go('/rolam/');assert.deepEqual(await evidence(),[]);
 await go('/');assert.deepEqual(await evidence(),[],'source opt-out excludes arrival');
 const stored=JSON.parse((await DB.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id='site-default' AND key='site'").first()).value_json);assert.equal(stored.siteName,'Synthetic SANCI');assert.equal(stored.tagline,'Unrelated settings retained');assert.equal(stored.presentation.published.tokens.motion.policy,'system');
 assert.equal((await DB.prepare("SELECT count(*) n FROM site_scoped_settings WHERE site_id='site-default'").first()).n,1);
});
