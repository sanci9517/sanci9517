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

test('registration, isolation, revocation and rollback on local D1 and Chromium',{timeout:300000},async t=>{
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'',r2Buckets:['MEDIA'],d1Databases:{DB:'signup-local'}}));
 let browser;
 // Close browser routes before disposing the Worker bindings they call.
 // Otherwise a final in-flight route can outlive Miniflare and leave the test
 // runner waiting on a request to a disposed D1 stub.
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
 for(const challenge of ['invalid','foreign','wrong']){const result=await (await call('/register',{...payload('demo'),challenge})).json();assert.equal(result.error.code,'TURNSTILE_REJECTED')}
 assert.equal((await worker.fetch(new Request('https://other.test/creator'),env,{})).status,421);
 assert.equal((await worker.fetch(new Request(origin+'/creator'),{...env,CREATOR_TURNSTILE_SECRET:undefined},{})).status,404);
 assert.equal((await call('/register',payload('first'))).status,409);
 assert.equal((await call('/register',payload('demo'),'','https://foreign.test')).status,403);
 assert.equal((await call('/register',{...payload('demo'),siteId:'site-default'})).status,403);
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:390,height:844}});
 let loginPosts=0;
 page.setDefaultTimeout(5000);
 await page.route('**/*',async route=>{
  const r=route.request();
  if(r.url().startsWith('https://challenges.cloudflare.com/'))return route.fulfill({contentType:'text/javascript',body:"document.querySelector('.cf-turnstile').innerHTML='<input type=hidden name=cf-turnstile-response value=test>'"});
  if(r.method()==='POST'&&new URL(r.url()).pathname==='/creator')loginPosts++;
  assert.equal(new URL(r.url()).origin,origin);
  const res=/^\/(editor-v2|assets)\//.test(new URL(r.url()).pathname)?await env.ASSETS.fetch(r.url()):await worker.fetch(new Request(r.url(),{method:r.method(),headers:await r.allHeaders(),body:r.postDataBuffer()}),env,{});
  await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
 });
 const loginHtml=async overrides=>(await worker.fetch(new Request(origin+'/admin/login'),{...env,...overrides},{})).text();
 assert.doesNotMatch(await loginHtml({CREATOR_TURNSTILE_SECRET:undefined}),/href="\/creator/);
 assert.doesNotMatch(await loginHtml({CREATOR_SIGNUP_LIMIT:'0'}),/href="\/creator"/);
 await page.goto(origin+'/admin/login');
 await page.locator('#login-form #email').waitFor();
 assert.ok(await page.getByLabel('E-mail vagy felhasználónév').isVisible());
 assert.ok(await page.locator('#brand').isHidden());
 assert.ok(await page.locator('#address').isHidden());
 assert.equal(await page.locator('.cf-turnstile').getAttribute('data-error-callback'),'onCreatorTurnstileError');
 await page.evaluate(()=>window.onCreatorTurnstileError(200500));
 assert.match(await page.locator('[role=status]').innerText(),/hibát jelzett \(kód: 200500\)/);
 await page.evaluate(()=>window.onCreatorTurnstileError(600010));
 assert.match(await page.locator('[role=status]').innerText(),/hibát jelzett \(kód: 600010\)/);
 assert.equal(loginPosts,0,'a Turnstile-klienshiba nem küld bejelentkezési kérést');
 await page.locator('#email').fill('alpha');await page.locator('#password').fill(pw);
 await page.locator('[name="cf-turnstile-response"]').evaluate(el=>el.value='invalid');
 await page.getByRole('button',{name:'Belépés'}).click();
 await page.getByText(/Cloudflare robotellenőrzés ezt a próbát elutasította/).waitFor();
 await page.getByRole('link',{name:'Új Youfreely-fiók regisztrációja'}).click();
 await page.waitForURL(origin+'/creator');
 await page.locator('[name=email]').fill('Alpha@Example.COM');
 await page.locator('[name=slug]').fill('Alpha');
 await page.locator('[name=name]').fill('Alpha Studio');
 await page.locator('[name=password]').fill(pw);
 await page.locator('[name=repeat]').fill('not-equal');
 await page.getByRole('button').click();
 assert.match(await page.locator('[role=status]').innerText(),/nem egyezik/);
 await page.locator('[name=repeat]').fill(pw);
 await page.getByRole('button').click();
 await page.getByRole('heading',{name:'Alpha Studio'}).waitFor();
 assert.equal(page.url(),origin+'/creator/alpha');
 await page.locator('#adminSidebar nav a[href="/creator/alpha/editor"]').waitFor({state:'attached'});
 assert.deepEqual(await page.locator('#adminSidebar nav a').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href'))),
  ['/creator/alpha','/creator/alpha/page-catalog','/creator/alpha/design','/creator/alpha/menu','/creator/alpha/releases','/creator/alpha/inbox','/creator/alpha/editor','/creator/alpha/library','/creator/alpha/templates','/creator/alpha/schedule','/creator/alpha/security']);
 assert.equal(await page.locator('a.admin-public-link').getAttribute('href'),'/alpha');
 assert.equal(await page.title(),'Youfreely · Vezérlőpult');
 assert.equal(await page.locator('#sitePreviewName').textContent(),'Alpha Studio');
 assert.equal(await page.locator('#sitePanelTitle').textContent(),'Alpha Studio');
 assert.match(await page.locator('#adminSidebar .admin-brand small').textContent(),/Youfreely/);
 assert.equal(await page.getByRole('link',{name:'Saját nyilvános webhely',exact:true}).getAttribute('href'),'/alpha');
 assert.equal(await page.locator('main a[href="/schedule/"]').count(),0);
 assert.equal(await page.locator('main .v3-hero-mark').count(),0);assert.equal(await page.locator('#pageTitle').textContent(),'Alpha Studio');
 assert.equal(await page.locator('.admin-breadcrumb a').getAttribute('href'),'/creator/alpha');
 assert.equal(await page.locator('#adminSidebar nav a[href^="/admin"]').count(),0);
 await page.getByRole('button',{name:'Sötét téma bekapcsolása'}).click();
 await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
 await page.reload();
 await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
 assert.equal(await page.locator('#adminSidebar').evaluate(el=>getComputedStyle(el).position),'fixed');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
 assert.equal(await page.getByRole('button',{name:'Navigáció megnyitása'}).getAttribute('aria-expanded'),'false');
 await page.getByRole('button',{name:'Navigáció megnyitása'}).click();
 assert.ok(await page.locator('#adminSidebar').isVisible());
 await page.locator('#adminSidebar').getByText('Weboldal',{exact:true}).click();
 await page.locator('#adminSidebar').getByRole('link',{name:'Oldalak',exact:true}).click();
 await page.waitForURL(origin+'/creator/alpha/page-catalog');
 await page.locator('#adminSidebar nav a[aria-current="page"][href="/creator/alpha/page-catalog"]').waitFor({state:'attached'});
 await page.getByRole('heading',{name:'Oldallista',exact:true}).waitFor();
 await page.locator('#pages-rows').getByText('Kezdőlap',{exact:true}).waitFor();
 assert.equal(await page.locator('.creator-legacy-workspace').count(),0);
 await page.goto(origin+'/creator/alpha#pages');
 await page.waitForFunction(()=>document.activeElement?.id==='pages');
 assert.ok(await page.locator('#pages').evaluate(el=>el.getBoundingClientRect().top>=0&&el.getBoundingClientRect().top<innerHeight));
 await page.goto(origin+'/creator/alpha');
 assert.match(await page.locator('section').filter({hasText:'Piszkozatok száma'}).textContent(),/Piszkozatok száma: 1/);
 assert.equal((await call('/register',payload('alpha'))).status,409);
 for(const email of ['','not-an-address','a@b.invalid','a..b@example.com','a @example.com'])
  assert.equal((await call('/register',{...payload('other'),email})).status,400);
 assert.equal((await call('/register',{...payload('different'),email:' ALPHA@EXAMPLE.COM '})).status,409);
 assert.equal((await call('/register',{...payload('longusername'),password:'longusername'})).status,400);
 assert.equal((await call('/register',{...payload('sanci9517')})).status,400);
 assert.equal((await call('/login',credentials('ALPHA@example.com'))).status,200);
 assert.equal((await call('/login',credentials('ALPHA'))).status,200);
 assert.equal((await call('/login',{...credentials('alpha@example.com'),password:crypto.randomUUID()})).status,403);
 assert.equal((await call('/login',credentials('unknown@example.com'))).status,403);
 const cookie=(await page.context().cookies())[0];
 assert.ok(cookie.httpOnly&&cookie.secure&&cookie.sameSite==='Strict');
 const token=cookie.name+'='+cookie.value;
 const revisit=cookie=>worker.fetch(new Request(origin+'/admin',{headers:{Cookie:cookie}}),env,{});
 assert.equal((await revisit(token)).headers.get('location'),'/creator/alpha');
 assert.equal((await call('/register',payload('extra'),token)).status,409);
 assert.equal((await revisit(token+'; '+token)).headers.get('location'),origin+'/admin/login');
 const results=await Promise.all(['Bravo','bravo'].map(slug=>call('/register',payload(slug))));
 assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
 assert.match((await results.find(r=>r.status===409).json()).alternative,/^bravo-/);
 const second=await call('/login',credentials('bravo'));
 assert.equal(second.status,200);
 const other=second.headers.get('set-cookie').split(';')[0];
 const formsCall=(slug,cookie,method='GET',body,query='',source=origin)=>worker.fetch(new Request(origin+'/creator/'+slug+'/forms'+query,{method,headers:{Cookie:cookie,Origin:source,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})}),env,{});
 const formDefinition={schemaVersion:1,name:'Alpha kapcsolat',fields:[{id:'email',type:'email',label:'E-mail',required:true,maxLength:254}],consent:{text:'Hozzájárulok.',version:'creator-test-v1',privacyUrl:'https://platform.test/privacy'},successMessage:'Köszönjük.',retentionDays:30};
 assert.equal((await formsCall('alpha',token,'GET')).status,200);
 const createdFormResponse=await formsCall('alpha',token,'POST',{action:'create',definition:formDefinition});
 assert.equal(createdFormResponse.status,200);
 const createdForm=(await createdFormResponse.json()).data;
 assert.equal((await formsCall('bravo',other,'GET')).status,200);
 assert.deepEqual((await (await formsCall('bravo',other,'GET')).json()).data,[]);
 assert.equal((await formsCall('bravo',other,'GET',undefined,'?formId='+encodeURIComponent(createdForm.id))).status,404);
 assert.equal((await formsCall('alpha',token,'GET',undefined,'?formId='+encodeURIComponent(createdForm.id))).status,200);
 assert.equal((await formsCall('alpha',token,'POST',{action:'create',definition:formDefinition},'','https://foreign.test')).status,403);
 assert.equal((await revisit(token.replace('alpha:', 'bravo:'))).headers.get('location'),origin+'/admin/login');
 assert.equal((await call('/bravo',null,token.replace('alpha:', 'bravo:'))).status,403);
 assert.equal((await call('/alpha',null,token.replace('alpha:', ''))).status,200);
 assert.equal((await call('/alpha/inbox')).status,403);
 assert.equal((await call('/alpha/inbox',null,other)).status,403);
 const ownInbox=await call('/alpha/inbox',null,token);
 assert.equal(ownInbox.status,200);
 assert.equal(ownInbox.headers.get('cache-control'),'private, no-store');
 assert.match(await ownInbox.text(),/data-creator-scope="\/creator\/alpha"/);
 const configuredSecret=env.CREATOR_TURNSTILE_SECRET;
 delete env.CREATOR_TURNSTILE_SECRET;
 assert.equal((await call('/alpha',null,token)).status,200);
 assert.equal((await call('/alpha/editor',null,token)).status,200);
 assert.equal((await call('/alpha',null,other)).status,403);
 assert.equal((await call('/alpha')).status,403);
 assert.equal((await call('/register',payload('closed'))).status,404);
 assert.equal((await call('/login',credentials('alpha'))).status,404);
 env.CREATOR_TURNSTILE_SECRET=configuredSecret;

 const bravoHome=await call('/bravo',null,other);
 assert.equal(bravoHome.status,200);
 const presentationRequest=(slug,cookie,body)=>worker.fetch(new Request(origin+'/creator/'+slug+'/presentation',{
  method:body?'PUT':'GET',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},
  body:body?JSON.stringify(body):undefined
 }),env,{});
 const originalDesign=(await (await presentationRequest('bravo',other)).json()).data;
 assert.equal(originalDesign.revision,0);
 const draftDesign=await presentationRequest('bravo',other,{expectedRevision:0,tokens:originalDesign.draft.tokens});
 assert.equal(draftDesign.status,200);
 assert.equal((await draftDesign.json()).data.published,null);
 assert.equal((await presentationRequest('bravo',token)).status,403);
 assert.equal((await presentationRequest('bravo',token,{expectedRevision:1,tokens:originalDesign.draft.tokens,publish:true})).status,403);
 assert.equal((await presentationRequest('bravo',other,{expectedRevision:0,tokens:originalDesign.draft.tokens})).status,409);
 const alphaDesign=(await (await presentationRequest('alpha',token)).json()).data;
 assert.equal(alphaDesign.revision,0);
 const publishedDesign=await presentationRequest('bravo',other,{expectedRevision:1,tokens:originalDesign.draft.tokens,publish:true});
 assert.equal(publishedDesign.status,200);
 assert.equal((await publishedDesign.json()).data.published.revision,2);
 const designPage=await call('/bravo/design',null,other);
 assert.equal(designPage.status,200);
 assert.match(await designPage.text(),/data-creator-scope="\/creator\/bravo"/);
 const bravoHtml=await bravoHome.text();
 const ownPresentation=await call('/bravo/editor-presentation',null,other);
 assert.equal(ownPresentation.status,200);
 assert.match(ownPresentation.headers.get('cache-control'),/no-store/);
 const bravoPresentation=(await ownPresentation.json()).data;
 assert.ok(bravoPresentation.tokens);
 const alphaPresentation=(await (await call('/alpha/editor-presentation',null,token)).json()).data;
 assert.notEqual(bravoPresentation.siteId,alphaPresentation.siteId);
 assert.equal((await call('/bravo/editor-presentation',null,token)).status,403);
 assert.equal((await call('/bravo/editor-presentation',null)).status,403);

 assert.match(bravoHtml,/data-creator-scope="\/creator\/bravo"/);
 assert.match(bravoHtml,/class="v3-dashboard"/);
 for (const destination of ['design','inbox','releases']) {
  assert.ok(bravoHtml.includes('href="/creator/bravo/'+destination+'"'));
 }

 assert.match(bravoHtml,/class="creator-legacy-workspace"/);
 assert.match(bravoHtml,/<h1 id="pageTitle">bravo<\/h1>/i);
 assert.doesNotMatch(bravoHtml,/\/creator\/alpha|Alpha Studio/);
 const secondPage=await browser.newPage({viewport:{width:1366,height:900},acceptDownloads:true});
 await secondPage.context().addCookies([{name:'__Host-creator',value:other.slice('__Host-creator='.length),url:origin,secure:true,httpOnly:true,sameSite:'Strict'}]);
 const secondRequests=[];
 secondPage.on('request',r=>secondRequests.push(new URL(r.url()).pathname));
 const secondWrites=[];
 secondPage.on('request',r=>{if(['POST','PUT','PATCH','DELETE'].includes(r.method()))secondWrites.push(new URL(r.url()).pathname)});
 let failNextBravoSave=false;
 secondPage.on('pageerror',error=>console.error('CREATOR_EDITOR_PAGEERROR',error.stack||error));
 const secondTemplateStatuses=[];
 secondPage.on('response',r=>{if(new URL(r.url()).pathname==='/creator/bravo/editor-templates')secondTemplateStatuses.push(r.status())});
 await secondPage.route('**/*',async route=>{
  const r=route.request();
  assert.equal(new URL(r.url()).origin,origin);
  if(failNextBravoSave&&r.method()==='POST'&&new URL(r.url()).pathname==='/creator/bravo/document'){
   failNextBravoSave=false;
   await route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Controlled tenant save outage'})});
   return;
  }
  const res=/^\/(editor-v2|assets)\//.test(new URL(r.url()).pathname)?await env.ASSETS.fetch(r.url()):await worker.fetch(new Request(r.url(),{method:r.method(),headers:await r.allHeaders(),body:r.postDataBuffer()}),env,{});
  await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
 });
 await secondPage.goto(origin+'/creator/bravo');
 await secondPage.locator('#adminSidebar nav a[href="/creator/bravo/editor"]').waitFor({state:'attached'});
 assert.equal(await secondPage.locator('.main-shell > .topbar').isVisible(),false);
 assert.equal(await secondPage.locator('#adminSidebar').evaluate(el=>getComputedStyle(el).position),'fixed');
 assert.ok(await secondPage.locator('#adminSidebar').evaluate(el=>el.getBoundingClientRect().width<320));
 assert.ok(await secondPage.locator('main').evaluate(el=>el.getBoundingClientRect().left>=200));
 assert.equal(await secondPage.locator('.main-shell').evaluate(el=>getComputedStyle(el).marginLeft),'0px');
 assert.ok(await secondPage.locator('.admin-shell-bar').isVisible());
 assert.ok(await secondPage.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));

 assert.ok(secondRequests.includes('/creator/bravo/home-settings'),JSON.stringify(secondRequests));
 assert.ok(secondRequests.includes('/creator/bravo/pages'),JSON.stringify(secondRequests));
 assert.ok(secondRequests.includes('/creator/bravo/home-schedule'),JSON.stringify(secondRequests));
 assert.ok(secondRequests.includes('/creator/bravo/integrations'),JSON.stringify(secondRequests));
 assert.equal(await secondPage.locator('.integration-panel').isVisible(),true);
 await secondPage.waitForFunction(()=>document.querySelector('#integrationStatus')?.textContent.includes('Creator webhely'));
 assert.deepEqual(await secondPage.locator('#adminSidebar nav a').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href'))),
  ['/creator/bravo','/creator/bravo/page-catalog','/creator/bravo/design','/creator/bravo/menu','/creator/bravo/releases','/creator/bravo/inbox','/creator/bravo/editor','/creator/bravo/library','/creator/bravo/templates','/creator/bravo/schedule','/creator/bravo/security']);
 const normalizedCreatorMenu=target=>target.locator('#adminSidebar nav a').evaluateAll(nodes=>nodes.map(node=>({
  label:node.textContent.replace(/\s+/g,' ').trim(),
  path:node.getAttribute('href').replace(/^\/creator\/[^/]+/,'/creator/:slug')
 })));
 assert.deepEqual(await normalizedCreatorMenu(secondPage),await normalizedCreatorMenu(page),
  'the existing first Creator and newly registered Creator receive identical shared menu labels and route capabilities for the same role');
 assert.equal(await secondPage.locator('a.admin-public-link').getAttribute('href'),'/bravo');
 const inboxRequests=[];
 const watchInbox=r=>inboxRequests.push(new URL(r.url()).pathname);
 page.on('request',watchInbox);
 secondPage.on('request',watchInbox);
 await page.goto(origin+'/creator/alpha/inbox');
 await page.locator('#formSelect option').filter({hasText:'Alpha kapcsolat'}).waitFor({state:'attached'});
 await page.locator('#adminSidebar nav a[aria-current="page"][href="/creator/alpha/inbox"]').waitFor({state:'attached'});
 await page.getByText('Saját mentett nézetek',{exact:true}).click();
 await page.getByLabel('Nézet neve').fill('Alpha saját szűrő');
 await page.getByRole('button',{name:'Szűrés mentése',exact:true}).click();
 await page.getByText('A nézet mentve.',{exact:false}).waitFor().catch(async error=>{throw new Error(await page.locator('#formSavedViews [role=status]').innerText(),{cause:error})});
 await secondPage.locator('#adminSidebar summary').filter({hasText:'Weboldal'}).click();
 await secondPage.getByRole('link',{name:'Űrlapok és megkeresések',exact:true}).click();
 await secondPage.waitForURL(origin+'/creator/bravo/inbox');
 await secondPage.getByText('Nincs elérhető űrlap.',{exact:true}).waitFor();
 await secondPage.locator('#formSavedViews').waitFor({state:'visible'});
 assert.equal(await secondPage.locator('#formSavedViews option').filter({hasText:'Alpha saját szűrő'}).count(),0);
 assert.equal(await secondPage.locator('#formSelect option').filter({hasText:'Alpha kapcsolat'}).count(),0);
 assert.equal(await secondPage.locator('.admin-breadcrumb a').getAttribute('href'),'/creator/bravo');
 assert.ok(inboxRequests.includes('/creator/alpha/forms')&&inboxRequests.includes('/creator/bravo/forms'),JSON.stringify(inboxRequests));
 assert.ok(!inboxRequests.some(path=>path.startsWith('/api/admin/')||path==='/api/auth/session'),JSON.stringify(inboxRequests));
 page.off('request',watchInbox);
 secondPage.off('request',watchInbox);
 await page.goto(origin+'/creator/alpha');
 await secondPage.goto(origin+'/creator/bravo');
 await secondPage.locator('#adminSidebar nav a[href="/creator/bravo/editor"]').waitFor({state:'attached'});

 assert.equal(await secondPage.locator('.admin-breadcrumb a').getAttribute('href'),'/creator/bravo');
 assert.equal(await secondPage.locator('#adminSidebar nav a[href*="alpha"]').count(),0);
 await secondPage.getByRole('button',{name:'Keresés a munkaterületek között'}).click();
 await secondPage.getByRole('combobox',{name:'Admin-oldalak keresése'}).fill('Visual Editor');
 assert.equal(await secondPage.locator('#adminSearchResults a').getAttribute('href'),'/creator/bravo/editor');
 await secondPage.keyboard.press('Escape');
 assert.ok(secondRequests.includes('/creator/bravo/session'));
 await secondPage.getByRole('button',{name:'Sötét téma bekapcsolása'}).waitFor();
 assert.equal(await secondPage.locator('html').getAttribute('data-theme'),'light');
 await secondPage.goto(origin+'/creator/bravo#media');
 await secondPage.getByText('Nincs találat a saját Médiatárban.',{exact:true}).waitFor();
 assert.ok(secondRequests.includes('/creator/bravo/ui-preferences'));
 assert.equal(secondRequests.some(p=>p.startsWith('/api/auth/')||p.startsWith('/api/admin/')),false);
 const prefPath='/alpha/ui-preferences';
 const ownPrefs=(await (await call(prefPath,null,token)).json()).data;
 assert.equal(ownPrefs.theme,'dark');
 assert.equal((await call(prefPath,null,other)).status,403);
 const putPrefs=(cookie,body,source=origin)=>worker.fetch(new Request(origin+'/creator'+prefPath,{method:'PUT',headers:{Cookie:cookie,Origin:source,'Content-Type':'application/json'},body:JSON.stringify(body)}),env,{});
 const patch={ownerUserId:ownPrefs.ownerUserId,baseRevision:ownPrefs.revision,theme:'dark',experience:'advanced',focusModules:['website']};
 assert.equal((await putPrefs(other,patch)).status,403);
 assert.equal((await putPrefs(token,patch,'https://foreign.test')).status,403);
 assert.equal((await putPrefs(token,{...patch,ownerUserId:'foreign'})).status,409);
 assert.equal((await putPrefs(token,{...patch,baseRevision:0})).status,409);
 assert.equal((await putPrefs(token,patch)).status,200);
 assert.equal((await (await call(prefPath,null,token)).json()).data.experience,'advanced');
 assert.equal((await call('/bravo',null,token)).status,403);
 assert.equal((await call('/alpha',null,other)).status,403);
 assert.equal((await call('/login',{...credentials('bravo'),password:crypto.randomUUID()})).status,403);
 const rows=(await DB.prepare('SELECT * FROM pages').all()).results;
 assert.equal(rows.length,2);
 assert.notEqual(rows[0].site_id,rows[1].site_id);
 for(const row of rows){
  const doc=JSON.parse(row.content_json);
  assert.equal(doc.siteId,row.site_id);assert.equal(row.is_published,0);assert.equal(row.published_content_json,null);
  assert.deepEqual(validateDocument(doc),[]);
  const heading=Object.values(doc.pages[row.id].nodes).find(n=>n.type==='heading');
  assert.equal(heading.props.text,(await DB.prepare('SELECT name FROM sites WHERE id=?').bind(row.site_id).first()).name);
 }
 await DB.prepare("CREATE TRIGGER stop_registration BEFORE INSERT ON editor_revisions BEGIN SELECT RAISE(ABORT,'rollback'); END").run();
 assert.equal((await call('/register',payload('charlie'))).status,503);
 for(const table of ['users','site_memberships','site_scoped_settings','pages','editor_revisions'])
  assert.equal((await DB.prepare('SELECT count(*) n FROM '+table).first()).n,2);
 assert.equal((await DB.prepare('SELECT count(*) n FROM sites').first()).n,3);
 env.CREATOR_SIGNUP_LIMIT='2';
 assert.equal((await call('/register',payload('charlie'))).status,409);
 await DB.prepare('DROP TRIGGER stop_registration').run();
 await secondPage.setViewportSize({width:390,height:844});
 const templatesLoad=secondPage.waitForResponse(r=>r.request().method()==='GET'&&new URL(r.url()).pathname==='/creator/bravo/editor-templates');
 await secondPage.goto(origin+'/creator/bravo/editor');
 await secondPage.locator('#editorMenu').click();
 await secondPage.locator('#newPagePanel').waitFor({state:'visible'});
 await secondPage.locator('#newPagePanel').click();
 await secondPage.locator('#newPageDialog[open]').waitFor();
 await secondPage.locator('#newPageTemplates [data-template-id="creator-schedule"]').waitFor({state:'visible'});
 await secondPage.locator('#newPageTemplates [data-template-id="creator-schedule"]').click();
 assert.equal(await secondPage.locator('#newPagePreviewTitle').textContent(),'Stream menetrend','the second Creator can preview the shared versioned starter without a manual feature grant');
 assert.match(await secondPage.locator('#newPagePreviewContent').innerText(),/nem tartalmaz kitalált dátumot/i,'the second tenant receives the safe schedule placeholder');
 await secondPage.locator('#newPageName').fill('Második saját oldal');
 const [createdResponse]=await Promise.all([
  secondPage.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/creator/bravo/editor-pages'),
  secondPage.locator('#createNewPage').click()
 ]);
 assert.equal(createdResponse.status(),200,await createdResponse.text());
 const templatesResponse=await templatesLoad;assert.equal(templatesResponse.status(),200,await templatesResponse.text());
 assert.ok(secondTemplateStatuses.length>0&&secondTemplateStatuses.every(status=>status===200),JSON.stringify(secondTemplateStatuses));
 const createdPayload=await createdResponse.json(),createdId=createdPayload.data.id;
 assert.ok(createdId);
 assert.equal(createdPayload.data.isPublished,false);
 const createdRow=await DB.prepare('SELECT site_id,slug,is_published,published_content_json,content_json FROM pages WHERE id=?').bind(createdId).first();
 assert.equal(createdRow.slug,'masodik-sajat-oldal');
 assert.equal(createdRow.is_published,0);
 assert.equal(createdRow.published_content_json,null);
 const createdTemplateDocument=JSON.parse(createdRow.content_json),createdTemplatePage=createdTemplateDocument.pages[createdId];
 assert.equal(createdTemplateDocument.siteId,createdRow.site_id,'the template-created draft belongs to the second Creator site');
 assert.equal(createdTemplatePage.settings.templateId,'creator-schedule','the chosen shared template is retained as draft provenance');
 const createdTemplateNodes=Object.values(createdTemplatePage.nodes);
 assert.equal(new Set(createdTemplateNodes.map(node=>node.id)).size,createdTemplateNodes.length,'the tenant template instance remaps every node ID');
 assert.ok(createdTemplateNodes.some(node=>node.props?.text==='Következő adások'),'the second Creator draft contains its selected schedule template content');
 assert.ok(createdTemplateNodes.some(node=>node.props?.text==='Írd ide a napot és az időpontot.'),'the new tenant draft contains a safe editable schedule prompt');
 // Cover the plain blank-page path separately: a valid Creator should not
 // need an existing template or a platform-admin route to create its draft.
 // Re-enter from the saved server state so the next creation starts clean.
 await secondPage.reload();
 await secondPage.locator('#pageSelect').waitFor();
 await secondPage.locator(`#pageSelect option[value="${createdId}"]`).waitFor({state:'attached'});
 await secondPage.locator('#pageSelect').selectOption(createdId);
 if(!await secondPage.locator('#newPagePanel').isVisible())await secondPage.locator('#editorMenu').click();
 await secondPage.locator('#newPagePanel').waitFor({state:'visible'});
 await secondPage.locator('#newPagePanel').click();
 await secondPage.locator('#newPageDialog[open]').waitFor();
 await secondPage.locator('#newPageTemplates [data-template-id="blank-page"]').click();
 await secondPage.locator('#newPageName').fill('Második üres piszkozat');
 await secondPage.locator('#newPageSlug').fill('masodik-ures-piszkozat');
 const [blankCreatedResponse]=await Promise.all([
  secondPage.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/creator/bravo/editor-pages'),
  secondPage.locator('#createNewPage').click()
 ]);
 const blankCreatedBody=await blankCreatedResponse.text();
 assert.equal(blankCreatedResponse.status(),200,blankCreatedBody);
 const blankCreated=JSON.parse(blankCreatedBody).data;
 assert.ok(blankCreated?.id);
 assert.equal(blankCreated.isPublished,false,'the blank page is created as a private draft');
 const blankRow=await DB.prepare('SELECT site_id,slug,is_published,published_content_json,content_json FROM pages WHERE id=?').bind(blankCreated.id).first();
 assert.equal(blankRow.site_id,createdRow.site_id,'the blank draft is owned by Bravo site');
 assert.equal(blankRow.slug,'masodik-ures-piszkozat');
 assert.equal(blankRow.is_published,0);
 assert.equal(blankRow.published_content_json,null,'creating an Editor draft never publishes');
 const blankDocument=JSON.parse(blankRow.content_json);
 assert.equal(blankDocument.siteId,createdRow.site_id);
 await secondPage.reload();
 await secondPage.locator('#pageList .page-row-select').filter({hasText:'Második üres piszkozat'}).waitFor({state:'visible'});
 assert.equal((await DB.prepare('SELECT COUNT(*) AS count FROM pages WHERE site_id=?').bind(createdRow.site_id).first()).count,3);
 assert.equal((await DB.prepare('SELECT COUNT(*) AS count FROM pages WHERE site_id=?').bind((await DB.prepare("SELECT id FROM sites WHERE slug='alpha'").first()).id).first()).count,1,'creating in Bravo never changes Alpha page rows');
 await secondPage.locator('.rail-btn[data-tab="elements"]').click();
 const componentListResponse=secondPage.waitForResponse(r=>r.request().method()==='GET'&&new URL(r.url()).pathname==='/creator/bravo/editor-components');
 const componentToggle=secondPage.locator('#editorPersistentComponentLibrary .element-group-title');await componentToggle.waitFor();
 if(await componentToggle.getAttribute('aria-expanded')!=='true')await componentToggle.click();
 const componentUiResponse=await componentListResponse;assert.equal(componentUiResponse.status(),200,await componentUiResponse.text());
 await secondPage.locator('#componentLibrary').getByText(/Még nincs mentett komponens/).waitFor();
 const publishAttempt=await call('/bravo/editor-pages',{...createdResponse.request().postDataJSON(),id:crypto.randomUUID(),title:'Tiltott publikálás',slug:'tiltott-publikacio',isPublished:true},other);
 assert.equal(publishAttempt.status,403);
 assert.equal(await DB.prepare('SELECT 1 FROM pages WHERE site_id=? AND slug=?').bind(createdRow.site_id,'tiltott-publikacio').first(),null);
 assert.equal((await call('/bravo/document?pageId='+createdId,null,other)).status,200);
 assert.equal((await call('/bravo/document?pageId='+createdId,null,token)).status,403);
 assert.equal(secondRequests.includes('/creator/bravo/editor-pages'),true);
 assert.equal(secondRequests.includes('/creator/bravo/ui-preferences'),true);
 assert.equal(secondRequests.some(p=>p.startsWith('/api/admin/')),false);
 // The freshly registered Creator opens the same viewport toolbar from
 // the real Editor. Capture its popup URL, then use the routed browser tab.
 await secondPage.setViewportSize({width:1366,height:900});
 await secondPage.locator('.canvas-device-btn[data-device="mobile"]').click();
 await secondPage.evaluate(()=>{window.open=url=>{window.__creatorPreviewUrl=url;return null}});
 await secondPage.locator('#preview').click();
 const bravoUrl=await secondPage.evaluate(()=>window.__creatorPreviewUrl);
 assert.match(bravoUrl,/^\/creator\/bravo\/preview\?preview=1&pageId=/);
 const bravoQuery=new URL(bravoUrl,origin).searchParams;
 assert.equal(bravoQuery.get('pageId'),createdId);
 assert.ok(Number.isSafeInteger(Number(bravoQuery.get('revision'))),'Editor preview pins the exact acknowledged saved revision');
 assert.equal(bravoQuery.get('device'),'mobile');
 assert.equal((await call('/bravo/preview?'+bravoQuery,null,token)).status,403);
 const bravoRevision=Number(bravoQuery.get('revision'));
 const staleRevisionQuery=new URLSearchParams(bravoQuery);staleRevisionQuery.set('revision','0');
 const beforeStalePreview=await DB.prepare('SELECT max(version) AS version FROM editor_revisions WHERE page_id=?').bind(createdId).first();
 const stalePreview=await call('/bravo/preview?'+staleRevisionQuery,null,token);
 assert.equal(stalePreview.status,403,'preview revision checks remain behind the Creator tenant fence');
 const ownerStalePreview=await call('/bravo/preview?'+staleRevisionQuery,null,other);
 assert.equal(ownerStalePreview.status,409,'a preview cannot silently switch to a newer server draft');
 assert.match(await ownerStalePreview.text(),/mentett piszkozat megváltozott/i);
 assert.equal(Number((await DB.prepare('SELECT max(version) AS version FROM editor_revisions WHERE page_id=?').bind(createdId).first()).version),Number(beforeStalePreview.version),'a stale preview is read-only and does not change revisions');
 assert.ok(bravoRevision>0);
 await secondPage.goto(origin+bravoUrl);
 const mobilePreview=secondPage.locator('iframe[data-preview-viewport="mobile"]');
 await mobilePreview.waitFor();
 assert.equal(await mobilePreview.evaluate(el=>el.contentWindow.innerWidth),Number(bravoQuery.get('width')));
 await secondPage.frameLocator('iframe[data-preview-viewport="mobile"]').locator('#content-canvas[data-node-id]').waitFor();
 await secondPage.locator('#previewRotate').click();
 await secondPage.locator('iframe[data-preview-viewport="tablet"], iframe[data-preview-viewport="desktop"]').waitFor();
 await secondPage.locator('#previewCompare').click();
 assert.equal(await secondPage.locator('iframe.preview-viewport').count(),3);
 assert.equal((await worker.fetch(new Request(origin+'/bravo/masodik-sajat-oldal'),env,{})).status,404);
 const visitor=slug=>worker.fetch(new Request(origin+'/'+slug),env,{});
 // The second registered Creator selects its own tenant's caption from the
 // real Media API and keeps draft Save separate from the page Publish.
 const creatorPng=Buffer.concat([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64'),Buffer.from([0])]);
 const bravoUpload=await worker.fetch(new Request(origin+'/creator/bravo/media?name=bravo-caption.png',{
  method:'POST',headers:{Origin:origin,Cookie:other,'Content-Type':'image/png'},body:creatorPng
 }),env,{});
 assert.equal(bravoUpload.status,201,await bravoUpload.clone().text());
 const bravoCaptionAsset=(await bravoUpload.json()).data;
 const bravoCaption='Bravo saját képaláírás';
 const bravoCaptionUpdate=await worker.fetch(new Request(origin+'/creator/bravo/media?id='+bravoCaptionAsset.id,{
  method:'PATCH',headers:{Origin:origin,Cookie:other,'Content-Type':'application/json'},body:JSON.stringify({caption:bravoCaption})
 }),env,{});
 assert.equal(bravoCaptionUpdate.status,200,await bravoCaptionUpdate.clone().text());
 assert.equal((await call('/alpha/media?id='+bravoCaptionAsset.id,null,token)).status,404,'the first creator cannot read the second creator asset');
 assert.equal((await call('/bravo/media?id='+bravoCaptionAsset.id,null,token)).status,403,'the first creator cannot access the second creator route');
 const bravoWebVtt=Buffer.from('WEBVTT\n\n00:00:00.000 --> 00:00:02.000\nBravo saját videófelirata\n');
 const bravoWebVttUpload=await worker.fetch(new Request(origin+'/creator/bravo/media?name=bravo-captions.vtt',{
  method:'POST',headers:{Origin:origin,Cookie:other,'Content-Type':'text/vtt'},body:bravoWebVtt
 }),env,{});
 assert.equal(bravoWebVttUpload.status,201,await bravoWebVttUpload.clone().text(),'the second Creator can upload a validated WebVTT asset to their own media library');
 const bravoWebVttAsset=(await bravoWebVttUpload.json()).data;
 assert.equal(bravoWebVttAsset.mimeType,'text/vtt');
 assert.equal((await call('/bravo/media?id='+bravoWebVttAsset.id,null,other)).status,200,'Bravo can privately read the second-tenant caption bytes');
 assert.equal((await call('/bravo/media?id='+bravoWebVttAsset.id,null,token)).status,403,'Alpha cannot read Bravo WebVTT through the second-tenant private route');
 assert.equal((await call('/alpha/media?id='+bravoWebVttAsset.id,null,token)).status,404,'Bravo WebVTT is absent from Alpha media lookup');
 assert.equal((await visitor('creator/bravo/published-media/'+bravoWebVttAsset.id)).status,404,'the VTT stays private until Bravo separately publishes a referencing video');
 const bravoSvg=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#2563eb" d="M2 2h20v20H2z"/></svg>');
 const bravoSvgUpload=await worker.fetch(new Request(origin+'/creator/bravo/media?name=bravo-custom-icon.svg',{
  method:'POST',headers:{Origin:origin,Cookie:other,'Content-Type':'image/svg+xml'},body:bravoSvg
 }),env,{});
 assert.equal(bravoSvgUpload.status,201,await bravoSvgUpload.clone().text(),'Bravo can upload a sanitized custom SVG icon to its own tenant library');
 const bravoSvgAsset=(await bravoSvgUpload.json()).data;
 assert.equal(bravoSvgAsset.mimeType,'image/svg+xml');
 assert.equal((await call('/bravo/media?id='+bravoSvgAsset.id,null,other)).status,200,'Bravo can privately read its own custom SVG');
 assert.equal((await call('/bravo/media?id='+bravoSvgAsset.id,null,token)).status,403,'Alpha cannot read Bravo custom SVG through Bravo private media route');
 assert.equal((await call('/alpha/media?id='+bravoSvgAsset.id,null,token)).status,404,'Bravo custom SVG is absent from Alpha media lookup');
 assert.equal((await visitor('creator/bravo/published-media/'+bravoSvgAsset.id)).status,404,'Bravo custom SVG remains private before a separate page Publish');
 const bravoDraftRow=await DB.prepare('SELECT content_json FROM pages WHERE id=? AND site_id=?').bind(createdId,createdRow.site_id).first();
 const bravoDocument=JSON.parse(bravoDraftRow.content_json),bravoPageDocument=bravoDocument.pages[createdId];
 const bravoImageNode=createNode('image',{name:'Bravo képe',parentId:bravoPageDocument.rootId,props:{}});
 const bravoIconNode=createNode('icon',{name:'Bravo egyedi ikon',parentId:bravoPageDocument.rootId,metadata:{basicContentVersion:1},props:{icon:'star',label:'Bravo ikon'}});
 const bravoVideoNode=createNode('video',{name:'Bravo feliratos videó',parentId:bravoPageDocument.rootId,metadata:{contentVersion:1},props:{src:'/fixture.webm',controls:true}});
 const bravoAudioNode=createNode('audio',{name:'Bravo átiratos hang',parentId:bravoPageDocument.rootId,metadata:{contentVersion:1},props:{src:'/fixture.webm',controls:true}});
 const bravoRichTextNode=createNode('richtext',{name:'Bravo formázott tartalom',parentId:bravoPageDocument.rootId,props:{richText:{schemaVersion:1,type:'richtext-document',blocks:[{type:'paragraph',children:[{type:'text',text:'Bravo saját formázott tartalom',marks:[]}]}]}}});
 const bravoKeyboardDeleteNode=createNode('text',{name:'Bravo billentyűzet törlés cél',parentId:bravoPageDocument.rootId,props:{text:'Törlés teszt'}});
 const bravoAnchorButtonNode=createNode('button',{name:'Bravo horgony gomb',parentId:bravoPageDocument.rootId,props:{text:'Ugrás a Bravo tartalomhoz',href:''},metadata:{contentVersion:1}});
 const bravoAnchorTargetNode=createNode('heading',{name:'Bravo horgony cél',parentId:bravoPageDocument.rootId,props:{text:'Bravo oldal tartalma',level:'2'},metadata:{contentVersion:1}});
 bravoAnchorTargetNode.accessibility={anchorId:'bravo-tartalom'};
 for(const node of [bravoImageNode,bravoIconNode,bravoVideoNode,bravoAudioNode,bravoRichTextNode,bravoKeyboardDeleteNode,bravoAnchorButtonNode,bravoAnchorTargetNode]){bravoPageDocument.nodes[node.id]=node;bravoPageDocument.nodes[bravoPageDocument.rootId].children.push(node.id)}
 const bravoDocumentJson=JSON.stringify(bravoDocument);
 await DB.prepare('UPDATE pages SET content_json=? WHERE id=? AND site_id=?').bind(bravoDocumentJson,createdId,createdRow.site_id).run();
 await DB.prepare('UPDATE editor_revisions SET document_json=? WHERE page_id=? AND version=(SELECT max(version) FROM editor_revisions WHERE page_id=?)').bind(bravoDocumentJson,createdId,createdId).run();
 await secondPage.setViewportSize({width:1366,height:900});
 await secondPage.goto(origin+'/creator/bravo/editor?pageId='+createdId);
 const bravoImage=secondPage.locator(`.node[data-node-id="${bravoImageNode.id}"]`);await bravoImage.waitFor();
 if(await secondPage.locator('#rightDock').evaluate(el=>el.classList.contains('closed')||el.getAttribute('aria-hidden')==='true'))await secondPage.locator('#openInspector').click();
 await secondPage.evaluate(()=>window.sanciEditor.showLeftTab('layers',{save:false}));
 await secondPage.locator(`#layersTree .layer-row[data-node-id="${bravoIconNode.id}"]`).evaluate(el=>el.click());
 const bravoContentTab=secondPage.getByRole('tab',{name:'Tartalom és szöveg'});
 if(await bravoContentTab.getAttribute('aria-selected')!=='true')await bravoContentTab.click();
 const bravoIconInspector=secondPage.locator('.basic-content-inspector');
 const bravoIconLabel=bravoIconInspector.getByRole('textbox',{name:'Ikon leírása',exact:true});
 const bravoIconPicker=bravoIconInspector.locator('.editor-media-picker');
 assert.equal(await bravoIconLabel.inputValue(),'Bravo ikon','Bravo icon starts with its own authored accessible label');
 await bravoIconPicker.getByRole('button',{name:'Médiatár megnyitása'}).click();
 await secondPage.getByRole('button',{name:'bravo-custom-icon.svg kiválasztása',exact:true}).click();
 const bravoCustomIcon=secondPage.locator(`.node[data-node-id="${bravoIconNode.id}"] .visual-custom-icon`);
 assert.equal(await bravoCustomIcon.getAttribute('src'),'/creator/bravo/media?id='+bravoSvgAsset.id,'the real Bravo Editor previews its custom SVG through its authenticated tenant media route');
 assert.equal(await bravoCustomIcon.getAttribute('aria-hidden'),'true','custom SVG remains decorative while its separate label names the icon');
 assert.equal(await bravoIconLabel.inputValue(),'Bravo ikon','selecting the custom SVG preserves the separate accessible label');
 await secondPage.locator(`#layersTree .layer-row[data-node-id="${bravoVideoNode.id}"]`).click();
 await secondPage.locator('.inspector-tabs button').nth(1).click();
 const bravoVideoCaptionField=secondPage.locator('.content-schema-field[data-content-key="captionsAssetId"]');
 await bravoVideoCaptionField.waitFor();
 await bravoVideoCaptionField.locator('.editor-media-picker').getByRole('button',{name:'Médiatár megnyitása'}).click();
 await secondPage.getByRole('button',{name:'bravo-captions.vtt kiválasztása'}).click();
 const bravoVideoLanguage=secondPage.locator('.content-schema-field[data-content-key="captionsLanguage"] input');
 await bravoVideoLanguage.fill('hu');await bravoVideoLanguage.press('Tab');
 assert.equal(await secondPage.locator(`.node[data-node-id="${bravoVideoNode.id}"] video track`).getAttribute('src'),'/creator/bravo/media?id='+bravoWebVttAsset.id,'Bravo authored Video previews its own VTT through the authenticated tenant route');
 assert.equal(await secondPage.locator(`.node[data-node-id="${bravoVideoNode.id}"] video track`).getAttribute('srclang'),'hu');
 await secondPage.locator(`#layersTree .layer-row[data-node-id="${bravoAudioNode.id}"]`).click();
 await secondPage.locator('.inspector-tabs button').nth(1).click();
 const bravoAudioCaptionField=secondPage.locator('.content-schema-field[data-content-key="captionsAssetId"]');
 await bravoAudioCaptionField.locator('.editor-media-picker').getByRole('button',{name:'Médiatár megnyitása'}).click();
 await secondPage.getByRole('button',{name:'bravo-captions.vtt kiválasztása'}).click();
 const bravoAudioLanguage=secondPage.locator('.content-schema-field[data-content-key="captionsLanguage"] input');
 await bravoAudioLanguage.fill('en-US');await bravoAudioLanguage.press('Tab');
 assert.equal(await secondPage.locator(`.node[data-node-id="${bravoAudioNode.id}"] audio track`).getAttribute('src'),'/creator/bravo/media?id='+bravoWebVttAsset.id,'Bravo authored Audio previews its own VTT through the authenticated tenant route');
 assert.equal(await secondPage.locator(`.node[data-node-id="${bravoAudioNode.id}"] audio track`).getAttribute('srclang'),'en-US');
 const [bravoCaptionSave]=await Promise.all([
  secondPage.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/creator/bravo/document'),
  secondPage.locator('#save').click()
 ]);
 assert.equal(bravoCaptionSave.status(),200,await bravoCaptionSave.text(),'Bravo explicitly saves the authored WebVTT draft');
 const bravoCaptionDraft=JSON.parse((await DB.prepare('SELECT content_json FROM pages WHERE id=? AND site_id=?').bind(createdId,createdRow.site_id).first()).content_json).pages[createdId].nodes[bravoVideoNode.id];
 assert.equal(bravoCaptionDraft.props.captionsAssetId,bravoWebVttAsset.id,'Bravo Save persists the selected VTT only in the second tenant draft');
 assert.equal(bravoCaptionDraft.props.captionsLanguage,'hu');
 const bravoSavedIcon=JSON.parse((await DB.prepare('SELECT content_json FROM pages WHERE id=? AND site_id=?').bind(createdId,createdRow.site_id).first()).content_json).pages[createdId].nodes[bravoIconNode.id];
 assert.equal(bravoSavedIcon.props.iconAssetId,bravoSvgAsset.id,'Bravo Save persists its custom SVG reference only in its own tenant draft');
 assert.equal(bravoSavedIcon.props.label,'Bravo ikon','Bravo Save preserves the icon accessible label independently of the SVG asset');
 const bravoAudioDraft=JSON.parse((await DB.prepare('SELECT content_json FROM pages WHERE id=? AND site_id=?').bind(createdId,createdRow.site_id).first()).content_json).pages[createdId].nodes[bravoAudioNode.id];
 assert.equal(bravoAudioDraft.props.captionsAssetId,bravoWebVttAsset.id,'Bravo Save persists its own Audio transcript asset');
 assert.equal(bravoAudioDraft.props.captionsLanguage,'en-US');
 assert.equal((await visitor('creator/bravo/published-media/'+bravoWebVttAsset.id)).status,404,'draft Save alone does not make Bravo WebVTT public');
 const bravoPageModelBeforePreferences=await DB.prepare('SELECT content_json FROM pages WHERE id=? AND site_id=?').bind(createdId,createdRow.site_id).first();
 const bravoOwnerId=(await DB.prepare("SELECT user_id FROM site_memberships WHERE site_id=? AND role='admin' AND status='active'").bind(createdRow.site_id).first()).user_id;
 const viewportMenu=secondPage.locator('#canvasViewportMenu'),customViewportMenu=secondPage.locator('.canvas-custom-presets');
 if(!await viewportMenu.evaluate(el=>el.open))await viewportMenu.locator(':scope > summary').click();
 if(!await customViewportMenu.evaluate(el=>el.open))await customViewportMenu.locator('summary').click();
 await secondPage.locator('#canvasDevicePresetName').fill('Bravo saját képernyő');
 const [bravoPreferenceWrite]=await Promise.all([
  secondPage.waitForResponse(r=>r.request().method()==='PUT'&&new URL(r.url()).pathname==='/creator/bravo/editor-preferences'),
  secondPage.locator('#saveCanvasDevicePreset').click()
 ]);
 assert.equal(bravoPreferenceWrite.status(),200,await bravoPreferenceWrite.text(),'the second Creator Editor saves personal viewport presets through its tenant route');
 const bravoPreferenceRow=await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind(bravoOwnerId).first();
 assert.ok(bravoPreferenceRow);
 assert.equal(JSON.parse(bravoPreferenceRow.preferences_json).customDevicePresets[0].label,'Bravo saját képernyő');
 assert.equal((await worker.fetch(new Request(origin+'/creator/bravo/editor-preferences',{headers:{Cookie:token}}),env,{})).status,403,'the first Creator cannot read the second Creator preferences');
 const alphaEditorPreferences=await call('/alpha/editor-preferences',null,token);
 assert.equal(alphaEditorPreferences.status,200);
 assert.deepEqual((await alphaEditorPreferences.json()).data.customDevicePresets,[],'the first Creator never receives the second tenant viewport preset');
 const bravoForgedPreferences=await worker.fetch(new Request(origin+'/creator/bravo/editor-preferences',{method:'PUT',headers:{Cookie:other,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({ownerUserId:'foreign-user',customDevicePresets:[],baseRevisions:{customDevicePresets:0}})}),env,{});
 assert.equal(bravoForgedPreferences.status,409,'the second tenant cannot forge another preference owner');
 await secondPage.reload();await secondPage.locator(`.node[data-node-id="${bravoImageNode.id}"]`).waitFor();
 await secondPage.waitForFunction(()=>[...document.querySelectorAll('#canvasDevicePreset option[data-custom-preset]')].some(option=>option.textContent.includes('Bravo saját képernyő')),'the Bravo screen preset returns from the account-scoped preference after reload');
 assert.equal((await DB.prepare('SELECT content_json FROM pages WHERE id=? AND site_id=?').bind(createdId,createdRow.site_id).first()).content_json,bravoPageModelBeforePreferences.content_json,'account preference changes never mutate the tenant Page Model');
 // Exercise the common Editor's keyboard alternative inside the second
 // tenant's authenticated Creator route, then carry it through Save/reload/
 // explicit Publish in this same real Worker/D1/R2 browser workflow.
 const bravoDocumentWritesBeforeKeyboard=secondWrites.filter(path=>path==='/creator/bravo/document').length;
 await secondPage.evaluate(()=>window.sanciEditor.showLeftTab('layers',{save:false}));
 const keyboardDevice=await secondPage.locator('.canvas-device-btn.active').getAttribute('data-device');
 const bravoImageRow=secondPage.locator(`#layersTree .layer-row[data-node-id="${bravoImageNode.id}"]`);
 await bravoImageRow.focus();await secondPage.keyboard.press('Enter');
 assert.equal(await bravoImageRow.getAttribute('aria-selected'),'true','keyboard activation selects the second tenant\'s canvas image');
 const bravoMove=secondPage.locator(`.canvas-keyboard-move[data-node-id="${bravoImageNode.id}"]`);await bravoMove.waitFor({state:'visible'});
 const beforeKeyboardMove=await bravoImage.evaluate(el=>({left:getComputedStyle(el).left,top:getComputedStyle(el).top,originalLeft:el.style.left,originalTop:el.style.top}));
 const keyboardMoveExpected={
  x:(Number.parseFloat(beforeKeyboardMove.left)||0)+1,
  y:(Number.parseFloat(beforeKeyboardMove.top)||0)+10
 };
 const keyboardMoveOriginal={left:beforeKeyboardMove.originalLeft,top:beforeKeyboardMove.originalTop};
 await bravoMove.press('ArrowRight');await secondPage.keyboard.press('Shift+ArrowDown');
 await secondPage.waitForFunction(({id,x,y})=>{const el=document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`);return el?.style.left===`${x}px`&&el?.style.top===`${y}px`},{id:bravoImageNode.id,...keyboardMoveExpected});
 assert.equal(secondWrites.filter(path=>path==='/creator/bravo/document').length,bravoDocumentWritesBeforeKeyboard,'keyboard edits stay local until the Creator explicitly saves');
 await secondPage.keyboard.press('Control+z');
 await secondPage.waitForFunction(({id,left,top})=>{const el=document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`);return el?.style.left===left&&el?.style.top===top},{id:bravoImageNode.id,...keyboardMoveOriginal});
 assert.equal(secondWrites.filter(path=>path==='/creator/bravo/document').length,bravoDocumentWritesBeforeKeyboard,'keyboard Undo stays local until the Creator explicitly saves');
 await secondPage.keyboard.press('Control+Shift+z');
 await secondPage.waitForFunction(({id,x,y})=>{const el=document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`);return el?.style.left===`${x}px`&&el?.style.top===`${y}px`},{id:bravoImageNode.id,...keyboardMoveExpected});
 assert.equal(secondWrites.filter(path=>path==='/creator/bravo/document').length,bravoDocumentWritesBeforeKeyboard,'keyboard Redo stays local until the Creator explicitly saves');
 if(await secondPage.locator('#rightDock').evaluate(el=>el.classList.contains('closed')||el.getAttribute('aria-hidden')==='true'))await secondPage.locator('#openInspector').click();
 await secondPage.locator('.inspector-tabs button').nth(1).click();
 const bravoCaptionField=secondPage.locator('[data-content-key="caption"] input,[data-content-key="caption"] textarea,.legacy-media-inspector [data-inspector-key="props.caption"] input,.legacy-media-inspector [data-inspector-key="props.caption"] textarea').first();
 assert.equal(await bravoCaptionField.inputValue(),'');
 const bravoPicker=secondPage.locator('[data-content-key="assetId"],.legacy-media-inspector').getByRole('button',{name:'Médiatár megnyitása'}).first();
 await bravoPicker.click();await secondPage.getByRole('button',{name:/bravo-caption\.png kiválasztása/}).click();
 assert.equal(await bravoCaptionField.inputValue(),bravoCaption,'the second creator receives only their own asset caption in the actual Editor');
 await secondPage.locator('[data-content-key="alt"] input,[data-content-key="alt"] textarea,.legacy-media-inspector [data-inspector-key="props.alt"] input').first().fill('Bravo saját képleírás');
 await secondPage.locator(`.node[data-node-id="${bravoAnchorButtonNode.id}"]`).click();await secondPage.locator('.inspector-tabs button').nth(1).click();
 const bravoInteractionControls=secondPage.locator('.page-interaction-inspector');
 await bravoInteractionControls.getByLabel('Művelet').selectOption('jump-to-anchor');
 await bravoInteractionControls.getByLabel('Cél elem').selectOption(bravoAnchorTargetNode.id);
 assert.equal(await bravoInteractionControls.getByLabel('Kiváltó esemény').inputValue(),'click','the second Creator can configure the safe same-page anchor action in the real Inspector');
 await secondPage.locator(`.node[data-node-id="${bravoAnchorTargetNode.id}"]`).click();await secondPage.locator('.inspector-tabs button').first().click();
 await secondPage.emulateMedia({reducedMotion:'no-preference'});
 const bravoMotionGroup=secondPage.locator('.inspector-group-title').filter({has:secondPage.getByText('Animáció',{exact:true})});
 await secondPage.waitForFunction(()=>[...document.querySelectorAll('#inspectorBody .inspector-group-title')].some(title=>title.querySelector('strong')?.textContent==='Animáció'&&title.getAttribute('aria-expanded')!==null));
 if(await bravoMotionGroup.getAttribute('aria-expanded')==='false')await bravoMotionGroup.click();
 const bravoMotionEntry=secondPage.locator('[data-property-id="motion.entry"] select');
 const bravoMotionDuration=secondPage.locator('[data-property-id="motion.duration"] select');
 const bravoMotionEasing=secondPage.locator('[data-property-id="motion.easing"] select');
 assert.equal(await bravoMotionEntry.inputValue(),'none','the second Creator motion preference starts with animation disabled');
 await bravoMotionEntry.selectOption('sanci-entry-rise');await bravoMotionDuration.selectOption('420ms');await bravoMotionEasing.selectOption('cubic-bezier(0.22,1,0.36,1)');
 const bravoImageId=await bravoImage.getAttribute('data-node-id');
 const persistBravo=async selector=>{
  const [response]=await Promise.all([
   secondPage.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/creator/bravo/document'),
   secondPage.locator(selector).click()
  ]);
  assert.equal(response.status(),200,await response.text());
  await secondPage.waitForFunction(publish=>document.querySelector('#saveStatus')?.textContent?.startsWith(publish?'Publikálva':'Mentve'),selector==='#publish');
 };
 const bravoRichNode=secondPage.locator(`.node[data-node-id="${bravoRichTextNode.id}"]`);await bravoRichNode.click();
 await secondPage.locator('.inspector-tabs button').nth(1).click();
 const bravoRichEditor=secondPage.locator('.richtext-editor-surface');await bravoRichEditor.waitFor();
 const bravoAccessibleRichEditor=secondPage.getByRole('textbox',{name:'Rich Text szerkesztő'});
 assert.equal(await bravoAccessibleRichEditor.getAttribute('aria-multiline'),'true','the second Creator Rich Text editor exposes an accessible multiline textbox');
 const bravoToolTabs=secondPage.getByRole('tablist',{name:'Szövegformázási eszközök'});
 assert.equal(await bravoToolTabs.getByRole('tab').count(),3,'Rich Text formatting controls expose their three keyboard tabs to the tenant');
 const bravoCharacterTab=bravoToolTabs.getByRole('tab',{name:'Karakter'});
 const bravoParagraphTab=bravoToolTabs.getByRole('tab',{name:'Bekezdés'});
 await bravoCharacterTab.focus();await bravoCharacterTab.press('ArrowRight');
 assert.equal(await bravoParagraphTab.getAttribute('aria-selected'),'true','ArrowRight moves between accessible Rich Text tool tabs');
 await bravoParagraphTab.press('Home');assert.equal(await bravoCharacterTab.getAttribute('aria-selected'),'true');
 await bravoRichEditor.evaluate((el,text)=>{
  const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let node;
  while(node=walker.nextNode())if(node.nodeValue.includes(text))break;
  if(!node)throw new Error('Bravo tenant Rich Text selection target is missing');
  const start=node.nodeValue.indexOf(text),range=document.createRange();range.setStart(node,start);range.setEnd(node,start+text.length);
  const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);document.dispatchEvent(new Event('selectionchange'));
 },'formázott');
 await secondPage.getByRole('button',{name:'Félkövér',exact:true}).click();
 assert.equal(await bravoRichEditor.locator('strong').textContent(),'formázott','the second Creator can format only its own Rich Text selection');
 assert.equal(await bravoRichNode.locator('.richtext-content strong').textContent(),'formázott','the Bravo canvas mirrors its Inspector Rich Text draft');
 await bravoRichEditor.evaluate(el=>{
  const textNodes=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let last,current;
  while(current=textNodes.nextNode())last=current;
  const range=document.createRange();range.setStart(last,last.nodeValue.length);range.collapse(true);
  const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
  const clipboard=new DataTransfer();
  clipboard.setData('text/html','<strong>Biztonságos</strong> <a href="javascript:alert(1)">tiltott link</a><script>window.__bravoPasteAttack=true</script><img src=x onerror="window.__bravoPasteAttack=true">');
  el.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:clipboard}));
 });
 await bravoRichEditor.locator('strong').filter({hasText:'Biztonságos'}).waitFor();
 assert.equal(await bravoRichEditor.locator('script,img,[onerror],a[href^="javascript:"]').count(),0,'the second Creator Rich Text paste strips executable markup, event handlers and unsafe links');
 assert.equal(await bravoRichNode.locator('.richtext-content strong').filter({hasText:'Biztonságos'}).textContent(),'Biztonságos','sanitized pasted formatting mirrors into the tenant canvas');
 await persistBravo('#save');
 let bravoPageRow=await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=? AND site_id=?').bind(createdId,createdRow.site_id).first();
 const bravoSavedRichText=JSON.parse(bravoPageRow.content_json).pages[createdId].nodes[bravoRichTextNode.id].props.richText;
 const bravoSavedVideo=JSON.parse(bravoPageRow.content_json).pages[createdId].nodes[bravoVideoNode.id];
 assert.equal(bravoSavedVideo.props.captionsAssetId,bravoWebVttAsset.id,'Save stores the second tenant WebVTT asset reference in its own draft');
 assert.equal(bravoSavedVideo.props.captionsLanguage,'hu','Save stores the second tenant caption language');
 assert.ok(bravoSavedRichText.blocks.flatMap(block=>block.children||[]).some(run=>run.text==='formázott'&&run.marks.includes('bold')),'Rich Text Save stores the structured mark only in Bravo D1');
 assert.ok(bravoSavedRichText.blocks.flatMap(block=>block.children||[]).some(run=>run.text==='Biztonságos'&&run.marks.includes('bold')),'sanitized pasted text persists as structured, safe Rich Text');
 assert.equal(bravoPageRow.published_content_json,null,'Rich Text draft Save does not publish to the public site');
 await secondPage.reload();await secondPage.evaluate(()=>window.sanciEditor.showLeftTab('layers',{save:false}));
 await secondPage.locator(`#layersTree .layer-row[data-node-id="${bravoVideoNode.id}"]`).evaluate(el=>el.click());
 await secondPage.locator('.inspector-tabs button').nth(1).click();
 assert.equal(await bravoVideoCaptionField.locator('.editor-media-selected').getAttribute('aria-label'),'Kiválasztott felirat','Bravo caption selection survives Editor reload');
 assert.equal(await bravoVideoLanguage.inputValue(),'hu','Bravo caption language survives Editor reload');
 assert.equal(await secondPage.locator(`.node[data-node-id="${bravoVideoNode.id}"] video track`).getAttribute('src'),'/creator/bravo/media?id='+bravoWebVttAsset.id,'reloaded Bravo Editor retains the private WebVTT preview route');
 await secondPage.locator(`#layersTree .layer-row[data-node-id="${bravoIconNode.id}"]`).evaluate(el=>el.click());
 if(await bravoContentTab.getAttribute('aria-selected')!=='true')await bravoContentTab.click();
 assert.equal(await secondPage.locator(`.node[data-node-id="${bravoIconNode.id}"] .visual-custom-icon`).getAttribute('src'),'/creator/bravo/media?id='+bravoSvgAsset.id,'Bravo custom SVG selection and private preview survive a real Editor reload');
 assert.equal(await secondPage.locator('.basic-content-inspector').getByRole('textbox',{name:'Ikon leírása',exact:true}).inputValue(),'Bravo ikon','Bravo custom icon keeps its accessible label after reload');
 await secondPage.locator(`#layersTree .layer-row[data-node-id="${bravoAudioNode.id}"]`).evaluate(el=>el.click());
 if(await bravoContentTab.getAttribute('aria-selected')!=='true')await bravoContentTab.click();
 assert.equal(await bravoAudioCaptionField.locator('.editor-media-selected').getAttribute('aria-label'),'Kiválasztott felirat','Bravo Audio transcript selection survives Editor reload');
 assert.equal(await bravoAudioLanguage.inputValue(),'en-US','Bravo Audio transcript language survives Editor reload');
 assert.equal(await secondPage.locator(`.node[data-node-id="${bravoAudioNode.id}"] audio track`).getAttribute('src'),'/creator/bravo/media?id='+bravoWebVttAsset.id,'reloaded Bravo Editor keeps the private Audio transcript route');
 await secondPage.locator(`.node[data-node-id="${bravoRichTextNode.id}"]`).click();await secondPage.locator('.inspector-tabs button').nth(1).click();
 await secondPage.locator('.richtext-editor-surface strong').filter({hasText:'formázott'}).waitFor();
 assert.equal(await secondPage.locator('.richtext-editor-surface strong').filter({hasText:'formázott'}).textContent(),'formázott','the second tenant Rich Text mark survives Editor reload');
 assert.equal(await secondPage.locator('.richtext-editor-surface script,.richtext-editor-surface img,.richtext-editor-surface [onerror],.richtext-editor-surface a[href^="javascript:"]').count(),0,'unsafe Rich Text paste remains absent after reload');
 await secondPage.locator('.inspector-tabs button').first().click();
 const bravoDraftBeforeRecovery=await DB.prepare('SELECT content_json FROM pages WHERE id=? AND site_id=?').bind(createdId,createdRow.site_id).first();
 const bravoWritesBeforeRecovery=secondWrites.filter(path=>path==='/creator/bravo/document').length;
 failNextBravoSave=true;
 const [failedBravoSave]=await Promise.all([
  secondPage.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/creator/bravo/document'&&r.status()===503),
  secondPage.locator('#save').click()
 ]);
 assert.equal(failedBravoSave.status(),503);
 await secondPage.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent==='Mentés állapota bizonytalan — helyi változat megőrizve');
 assert.equal(await secondPage.locator('#revisionConflict').isVisible(),true,'a second-tenant transient save failure exposes the recovery panel');
 assert.equal(await secondPage.locator('#retrySaveRecovery').isVisible(),true,'recovery requires an explicit retry action');
 assert.match(await secondPage.locator('#revisionConflictMessage').textContent(),/Nem küldünk újabb írási kérést automatikusan/);
 const bravoDraftAfterFailure=await DB.prepare('SELECT content_json FROM pages WHERE id=? AND site_id=?').bind(createdId,createdRow.site_id).first();
 assert.equal(bravoDraftAfterFailure.content_json,bravoDraftBeforeRecovery.content_json,'the failed request did not change the tenant draft in D1');
 assert.equal(secondWrites.filter(path=>path==='/creator/bravo/document').length,bravoWritesBeforeRecovery+1,'the uncertain failure produced exactly one write and no automatic retry');
 const localDraftDownload=secondPage.waitForEvent('download');
 await secondPage.locator('#exportConflictDraft').click();
 const localDraftExport=JSON.parse(readFileSync(await (await localDraftDownload).path(),'utf8'));
 assert.equal(localDraftExport.document.pages[createdId].nodes[bravoImageId].props.caption,bravoCaption,'the recovery export preserves the unsaved second tenant caption');
 const [retriedBravoSave]=await Promise.all([
  secondPage.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/creator/bravo/document'&&r.status()===200),
  secondPage.locator('#retrySaveRecovery').click()
 ]);
 assert.equal(retriedBravoSave.status(),200,'explicit recovery check retries the unchanged draft through the real Worker');
 await secondPage.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
 assert.equal(await secondPage.locator('#revisionConflict').isVisible(),false,'successful explicit retry closes recovery');
 assert.equal(secondWrites.filter(path=>path==='/creator/bravo/document').length,bravoWritesBeforeRecovery+2,'only the explicit retry adds the second write');
 await persistBravo('#save');
 bravoPageRow=await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=? AND site_id=?').bind(createdId,createdRow.site_id).first();
 let bravoSavedNode=JSON.parse(bravoPageRow.content_json).pages[createdId].nodes[bravoImageId];
 assert.deepEqual(JSON.parse(bravoPageRow.content_json).pages[createdId].nodes[bravoAnchorButtonNode.id].interactions,[{schemaVersion:1,event:'click',action:'jump-to-anchor',targetId:bravoAnchorTargetNode.id}],'the second tenant saves a typed same-page action to its own draft');
 assert.equal(bravoSavedNode.props.caption,bravoCaption);
 assert.equal(bravoSavedNode.responsive[keyboardDevice].x,`${keyboardMoveExpected.x}px`,'the second tenant keyboard move persists in its own draft');
 assert.equal(bravoSavedNode.responsive[keyboardDevice].y,`${keyboardMoveExpected.y}px`,'Shift+arrow persists the larger keyboard movement step');
 assert.equal(bravoPageRow.published_content_json,null,'second creator Save persists a draft only');
 assert.equal((await worker.fetch(new Request(origin+'/creator/bravo/published-media/'+bravoCaptionAsset.id),env,{})).status,404);
 await secondPage.evaluate(()=>window.sanciEditor.showLeftTab('layers',{save:false}));
 // Actual owner-bound Creator route inventory, not merely a mocked catalogue.
 const referenceBefore=await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=? AND site_id=?').bind(createdId,createdRow.site_id).first();await secondPage.locator(`#layersTree .layer-row[data-node-id="${bravoAnchorTargetNode.id}"]`).click();await secondPage.getByRole('button',{name:'Hivatkozások megtekintése'}).click();const refList=secondPage.locator('#layerReferenceList'),refCount=secondPage.locator('#layerReferenceFilterCount'),refQuery=secondPage.locator('#layerReferenceSearch');await refList.getByText('Bravo horgony gomb',{exact:true}).waitFor();assert.match(await refCount.textContent(),/^1 \/ 1 hivatkozás/);assert.doesNotMatch(await refList.textContent(),/Alpha/);const refReads=[];const trackRef=req=>{if(new URL(req.url()).pathname.includes('/creator/bravo/'))refReads.push(req.method())};secondPage.on('request',trackRef);await refQuery.fill('bravo horgony gomb');assert.equal(await refList.locator('li[data-reference-kind]').count(),1);await refQuery.fill('alpha');assert.equal(await refList.locator('li[data-reference-kind]').count(),0);await secondPage.locator('#clearLayerReferenceFilters').click();assert.equal(await refList.locator('li[data-reference-kind]').count(),1);assert.deepEqual(refReads,[],'local reference filters do not contact Worker');secondPage.off('request',trackRef);await secondPage.locator('#closeLayerReferenceDialog').click();await secondPage.waitForFunction(()=>document.querySelector('#layerReferenceList').children.length===0);assert.deepEqual(await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=? AND site_id=?').bind(createdId,createdRow.site_id).first(),referenceBefore,'reference inventory and filter do not write either draft or public row');
 const bravoKeyboardDeleteRow=secondPage.locator(`#layersTree .layer-row[data-node-id="${bravoKeyboardDeleteNode.id}"]`);
 await bravoKeyboardDeleteRow.focus();await secondPage.keyboard.press('Enter');
 assert.equal(await bravoKeyboardDeleteRow.getAttribute('aria-selected'),'true','the second tenant can select a delete target from Layers by keyboard');
 assert.deepEqual(await secondPage.locator('#layersTree .layer-row[aria-selected="true"]').evaluateAll(rows=>rows.map(row=>row.dataset.nodeId)),[bravoKeyboardDeleteNode.id],'keyboard deletion targets only the intended tenant layer');
 const bravoDocumentWritesBeforeDelete=secondWrites.filter(path=>path==='/creator/bravo/document').length;
 const keyboardDeleteDialog=secondPage.waitForEvent('dialog',{timeout:5000});
 const keyboardDeletePress=secondPage.keyboard.press('Delete');
 let deleteDialog;
 try{deleteDialog=await keyboardDeleteDialog}catch(error){const state=await secondPage.evaluate(()=>({active:document.activeElement?.outerHTML?.slice(0,300),selected:[...document.querySelectorAll('#layersTree .layer-row[aria-selected="true"]')].map(row=>row.dataset.nodeId),saveStatus:document.querySelector('#saveStatus')?.textContent}));throw new Error(`Keyboard Delete did not confirm: ${JSON.stringify(state)}; ${error.message}`)}
 assert.match(deleteDialog.message(),/1 réteg kerül törlésre/,'keyboard Delete previews the exact layer impact for the second Creator');
 assert.match(deleteDialog.message(),/nincs hivatkozás a törölt rétegekre/,'the tenant-scoped dependency preview reports no affected Page Actions');
 assert.match(deleteDialog.message(),/külön Publish után változik/,'keyboard Delete explains its draft-only effect before changing the page');
 await deleteDialog.accept();await keyboardDeletePress;await bravoKeyboardDeleteRow.waitFor({state:'detached'});
 assert.equal(secondWrites.filter(path=>path==='/creator/bravo/document').length,bravoDocumentWritesBeforeDelete,'keyboard Delete stays local until a separate Save');
 bravoPageRow=await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=? AND site_id=?').bind(createdId,createdRow.site_id).first();
 assert.ok(JSON.parse(bravoPageRow.content_json).pages[createdId].nodes[bravoKeyboardDeleteNode.id],'the saved tenant draft remains unchanged by local keyboard Delete');
 assert.equal(bravoPageRow.published_content_json,null);
 await secondPage.keyboard.press('Control+z');await bravoKeyboardDeleteRow.waitFor({state:'visible'});
 assert.equal(await bravoKeyboardDeleteRow.getAttribute('aria-selected'),'true','keyboard Undo restores the deleted layer and selection');
 assert.equal(secondWrites.filter(path=>path==='/creator/bravo/document').length,bravoDocumentWritesBeforeDelete,'keyboard Undo also remains local');
 await secondPage.keyboard.press('Control+d');
 const bravoKeyboardCopyRow=secondPage.locator('#layersTree .layer-row').filter({has:secondPage.locator('strong',{hasText:'Bravo billentyűzet törlés cél másolat'})});
 await bravoKeyboardCopyRow.waitFor({state:'visible'});
 const bravoKeyboardCopyId=await bravoKeyboardCopyRow.getAttribute('data-node-id');
 assert.ok(bravoKeyboardCopyId&&bravoKeyboardCopyId!==bravoKeyboardDeleteNode.id,'keyboard duplicate gives the second tenant a distinct layer ID');
 assert.equal(secondWrites.filter(path=>path==='/creator/bravo/document').length,bravoDocumentWritesBeforeDelete,'keyboard duplication remains local until the Creator explicitly saves');
 await secondPage.keyboard.press('Control+z');await bravoKeyboardCopyRow.waitFor({state:'detached'});
 await secondPage.keyboard.press('Control+Shift+z');await bravoKeyboardCopyRow.waitFor({state:'visible'});
 assert.equal(secondWrites.filter(path=>path==='/creator/bravo/document').length,bravoDocumentWritesBeforeDelete,'Undo/Redo for keyboard duplication do not save or publish');
 const bravoDirectNodeIdsBeforeClipboard=await secondPage.locator('#canvas .page-canvas > .node > .node').evaluateAll(nodes=>nodes.map(node=>node.dataset.nodeId));
 await bravoKeyboardDeleteRow.click();await bravoKeyboardCopyRow.click({modifiers:['Control']});
 assert.deepEqual(await secondPage.locator('#layersTree .layer-row[aria-selected="true"]').evaluateAll(rows=>rows.map(row=>row.dataset.nodeId)),[bravoKeyboardDeleteNode.id,bravoKeyboardCopyId],'the second tenant can select multiple same-page layers from the Layers tree');
 await secondPage.keyboard.press('Control+c');await secondPage.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('2 elem másolva'));
 await secondPage.keyboard.press('Control+v');await secondPage.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.includes('2 elem beillesztve'));
 let bravoClipboardCloneIds=await secondPage.locator('#canvas .page-canvas > .node > .node').evaluateAll((nodes,before)=>nodes.map(node=>node.dataset.nodeId).filter(id=>!before.includes(id)),bravoDirectNodeIdsBeforeClipboard);
 assert.equal(bravoClipboardCloneIds.length,2,'multi-root paste creates two new sibling layers in the second tenant');
 assert.equal(secondWrites.filter(path=>path==='/creator/bravo/document').length,bravoDocumentWritesBeforeDelete,'multi-select copy/paste remains local until explicit Save');
 await secondPage.keyboard.press('Control+z');await secondPage.waitForFunction(ids=>ids.every(id=>!document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)),bravoClipboardCloneIds);
 await secondPage.keyboard.press('Control+Shift+z');await secondPage.waitForFunction(ids=>ids.every(id=>document.querySelector(`.node[data-node-id="${CSS.escape(id)}"]`)),bravoClipboardCloneIds);
 assert.equal(secondWrites.filter(path=>path==='/creator/bravo/document').length,bravoDocumentWritesBeforeDelete,'multi-root Undo/Redo also remain local');
 await persistBravo('#save');
 bravoPageRow=await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=? AND site_id=?').bind(createdId,createdRow.site_id).first();
 assert.ok(JSON.parse(bravoPageRow.content_json).pages[createdId].nodes[bravoKeyboardCopyId],'explicit Save persists the duplicate in the second tenant draft');
 assert.ok(bravoClipboardCloneIds.every(id=>JSON.parse(bravoPageRow.content_json).pages[createdId].nodes[id]),'explicit Save persists both pasted roots only in the second tenant draft');
 assert.equal(bravoPageRow.published_content_json,null,'saving the duplicate still does not publish it');
 await secondPage.reload();await secondPage.locator(`.node[data-node-id="${bravoImageId}"]`).click();await secondPage.locator('.inspector-tabs button').nth(1).click();
 assert.equal(await bravoCaptionField.inputValue(),bravoCaption,'second creator caption survives Editor reload');
 const bravoReloadedGeometry=await secondPage.locator(`.node[data-node-id="${bravoImageId}"]`).evaluate(el=>({x:el.style.left,y:el.style.top}));
 assert.deepEqual(bravoReloadedGeometry,{x:`${keyboardMoveExpected.x}px`,y:`${keyboardMoveExpected.y}px`},'the tenant keyboard edit survives Editor reload');
 await secondPage.evaluate(()=>window.sanciEditor.showLeftTab('layers',{save:false}));
 await secondPage.locator(`#layersTree .layer-row[data-node-id="${bravoKeyboardCopyId}"]`).waitFor({state:'visible'});
 await secondPage.locator(`#layersTree .layer-row[data-node-id="${bravoClipboardCloneIds[0]}"]`).waitFor({state:'visible'});
 await secondPage.locator(`#layersTree .layer-row[data-node-id="${bravoClipboardCloneIds[1]}"]`).waitFor({state:'visible'});
 secondPage.on('dialog',dialog=>dialog.accept());
 await persistBravo('#publish');
 bravoPageRow=await DB.prepare('SELECT content_json,published_content_json,published_revision_id FROM pages WHERE id=? AND site_id=?').bind(createdId,createdRow.site_id).first();
 assert.ok(bravoPageRow.published_content_json&&bravoPageRow.published_revision_id,'second creator Publish creates the published revision independently');
 const bravoPublishedNode=JSON.parse(bravoPageRow.published_content_json).pages[createdId].nodes[bravoImageId];
 const bravoPublishedIcon=JSON.parse(bravoPageRow.published_content_json).pages[createdId].nodes[bravoIconNode.id];
 const bravoPublishedVideo=JSON.parse(bravoPageRow.published_content_json).pages[createdId].nodes[bravoVideoNode.id];
 const bravoPublishedAudio=JSON.parse(bravoPageRow.published_content_json).pages[createdId].nodes[bravoAudioNode.id];
 assert.equal(bravoPublishedVideo.props.captionsAssetId,bravoWebVttAsset.id,'separate Publish includes the authored Video track in Bravo published content');
 assert.equal(bravoPublishedAudio.props.captionsAssetId,bravoWebVttAsset.id,'separate Publish includes the authored Audio transcript in Bravo published content');
 assert.equal(bravoPublishedIcon.props.iconAssetId,bravoSvgAsset.id,'only the separate Bravo Publish exposes its custom SVG reference publicly');
 assert.equal((await visitor('creator/bravo/published-media/'+bravoSvgAsset.id)).status,200,'separate Publish enables the site-scoped public custom SVG route');
 assert.equal((await call('/alpha/media?id='+bravoSvgAsset.id,null,token)).status,404,'Alpha remains isolated from the published Bravo custom SVG');
 assert.equal((await visitor('creator/bravo/published-media/'+bravoWebVttAsset.id)).status,200,'separate Publish exposes only Bravo referenced VTT through its published media route');
 assert.equal((await call('/bravo/media?id='+bravoWebVttAsset.id,null,token)).status,403,'Alpha still cannot access Bravo private media after publication');
 assert.equal((await call('/alpha/media?id='+bravoWebVttAsset.id,null,token)).status,404,'Bravo published VTT is not returned from Alpha media route');
 assert.equal((await call('/bravo/media?id='+bravoWebVttAsset.id,null,token)).status,403,'Alpha cannot access Bravo Audio transcript through its private media route');
 assert.equal(bravoPublishedNode.responsive[keyboardDevice].x,`${keyboardMoveExpected.x}px`,'only separate Publish applies the keyboard layout change publicly');
 assert.equal(bravoPublishedNode.responsive[keyboardDevice].y,`${keyboardMoveExpected.y}px`);
 assert.ok(JSON.parse(bravoPageRow.published_content_json).pages[createdId].nodes[bravoKeyboardCopyId],'only separate Publish makes the keyboard duplicate public');
 assert.ok(bravoClipboardCloneIds.every(id=>JSON.parse(bravoPageRow.published_content_json).pages[createdId].nodes[id]),'only separate Publish makes both pasted roots public');
 assert.deepEqual(JSON.parse(bravoPageRow.published_content_json).pages[createdId].nodes[bravoAnchorButtonNode.id].interactions,[{schemaVersion:1,event:'click',action:'jump-to-anchor',targetId:bravoAnchorTargetNode.id}],'only separate Publish exposes the second tenant interaction publicly');
 assert.ok(JSON.parse(bravoPageRow.published_content_json).pages[createdId].nodes[bravoRichTextNode.id].props.richText.blocks[0].children.some(run=>run.text==='formázott'&&run.marks.includes('bold')),'separate Publish exposes Bravo Rich Text to visitors');
 await secondPage.setViewportSize({width:390,height:844});
 await secondPage.goto(origin+'/bravo/masodik-sajat-oldal');
 const bravoPublicVideo=secondPage.locator(`.creator-node[data-page-node-id="${bravoVideoNode.id}"] video`);
 await bravoPublicVideo.waitFor();
 assert.equal(await bravoPublicVideo.locator('track').getAttribute('src'),'/creator/bravo/published-media/'+bravoWebVttAsset.id,'public Bravo page uses its published VTT route');
 assert.equal(await bravoPublicVideo.locator('track').getAttribute('srclang'),'hu','public Bravo page preserves the authored track language');
 const bravoPublicAudio=secondPage.locator(`.creator-node[data-page-node-id="${bravoAudioNode.id}"] audio`);
 await bravoPublicAudio.waitFor();
 assert.equal(await bravoPublicAudio.locator('track').getAttribute('src'),'/creator/bravo/published-media/'+bravoWebVttAsset.id,'public Bravo page uses its separately published Audio transcript route');
 assert.equal(await bravoPublicAudio.locator('track').getAttribute('srclang'),'en-US','public Bravo page preserves the Audio transcript language');
 const bravoPublicRichText=secondPage.locator('.visual-richtext');
 await bravoPublicRichText.locator('strong').filter({hasText:'formázott'}).waitFor();
 assert.equal(await bravoPublicRichText.locator('strong').filter({hasText:'formázott'}).textContent(),'formázott','the published Bravo page renders the Rich Text mark safely');
 assert.equal(await bravoPublicRichText.locator('script,img,[onerror],a[href^="javascript:"]').count(),0,'the published tenant renderer exposes no pasted executable content or unsafe URL');
 assert.equal(await bravoPublicRichText.locator('strong').filter({hasText:'Biztonságos'}).textContent(),'Biztonságos');
 const bravoPublicAction=secondPage.locator(`.creator-node[data-page-node-id="${bravoAnchorButtonNode.id}"]`),bravoPublicAnchor=secondPage.locator(`.creator-node[data-page-node-id="${bravoAnchorTargetNode.id}"]`);
 await bravoPublicAction.waitFor();await bravoPublicAnchor.waitFor();
 const bravoPublishedMotion=await bravoPublicAnchor.evaluate(el=>({name:getComputedStyle(el).animationName,duration:getComputedStyle(el).animationDuration,timing:getComputedStyle(el).animationTimingFunction}));
 assert.deepEqual(bravoPublishedMotion,{name:'sanci-entry-rise',duration:'0.42s',timing:'cubic-bezier(0.22, 1, 0.36, 1)'},'separate Publish exposes only the second tenant approved finite motion');
 await secondPage.emulateMedia({reducedMotion:'reduce'});
 const bravoReducedMotion=await bravoPublicAnchor.evaluate(el=>({name:getComputedStyle(el).animationName,opacity:getComputedStyle(el).opacity,transform:getComputedStyle(el).transform,active:el.getAnimations().filter(animation=>animation.animationName.startsWith('sanci-entry-')).length}));
 assert.deepEqual(bravoReducedMotion,{name:'none',opacity:'1',transform:'none',active:0},'the second tenant public page respects the visitor reduced-motion preference');
 await secondPage.emulateMedia({reducedMotion:'no-preference'});
 await bravoPublicAnchor.evaluate(el=>{window.__bravoAnchorScroll=[];el.scrollIntoView=options=>window.__bravoAnchorScroll.push(options)});
 await bravoPublicAction.press('Enter');
 assert.equal(await secondPage.evaluate(()=>location.hash),'#bravo-tartalom','the published tenant action updates only its own public page hash');
 assert.equal(await bravoPublicAnchor.evaluate(el=>document.activeElement===el),true,'the published anchor action restores keyboard focus to the target');
 assert.deepEqual(await secondPage.evaluate(()=>window.__bravoAnchorScroll),[{behavior:'smooth',block:'start',inline:'nearest'}],'the published action scrolls to the authored target');
 const publicBravoAsset=await worker.fetch(new Request(origin+'/creator/bravo/published-media/'+bravoCaptionAsset.id),env,{});
 assert.equal(publicBravoAsset.status,200);assert.deepEqual(Buffer.from(await publicBravoAsset.arrayBuffer()),creatorPng);
 const firstCreatorMedia=(await (await call('/alpha/media?limit=50&mime=image',null,token)).json()).data.assets;
 assert.ok(!firstCreatorMedia.some(row=>row.id===bravoCaptionAsset.id),'the first creator picker listing does not leak the second creator asset');
 await secondPage.close();
 await page.locator('.creator-legacy-workspace > summary').click();
 const input=page.getByLabel('Címsor');
 const initial={...await page.locator('#starter').evaluate(el=>({...el.dataset})),action:'save',title:'Attempt',version:1};
 assert.equal((await visitor('alpha')).status,404);
 assert.equal((await call('/alpha/starter',initial,other)).status,403);
 assert.equal((await call('/bravo/starter',initial,other)).status,409);
 assert.equal((await call('/alpha/starter',initial,token,'https://foreign.test')).status,403);
 assert.equal((await call('/alpha/starter',{...initial,siteId:'site-default'},token)).status,403);
 const perform=async(name,expected)=>{
  if(!await page.locator('.creator-legacy-workspace').evaluate(details=>details.open))await page.locator('.creator-legacy-workspace > summary').click();
  await Promise.all([page.waitForNavigation(),page.getByRole('button',{name,exact:true}).click()]);
  assert.equal(await input.inputValue(),expected);
 };
 await input.fill('Első & második');
 assert.equal(await page.locator('#sample').textContent(),'Első & második');
 await perform('Piszkozat mentése','Első & második');
 assert.equal((await call('/alpha/starter',initial,token)).status,409);
 assert.equal((await visitor('alpha')).status,404);
 const autoAcceptDialog=dialog=>dialog.accept();page.on('dialog',autoAcceptDialog);
 await perform('Publikálás','Első & második');
 assert.match(await (await visitor('alpha')).text(),/<h1>Első &amp; második<\/h1>/);
 assert.equal((await visitor('bravo')).status,404);
 if(!await page.locator('.creator-legacy-workspace').evaluate(details=>details.open))await page.locator('.creator-legacy-workspace > summary').click();
 await input.fill('Privát változat');
 await perform('Piszkozat mentése','Privát változat');
 assert.doesNotMatch(await (await visitor('alpha')).text(),/Privát/);
 const edit=await page.locator('#starter').evaluate(el=>({...el.dataset}));
 await perform('Publikálás visszavonása','Privát változat');
 assert.equal((await call('/alpha/starter',{...edit,version:Number(edit.version),action:'publish',title:'Stale'},token)).status,409);
 assert.equal((await visitor('alpha')).status,404);
 await page.setViewportSize({width:1366,height:900});
 page.setDefaultTimeout(12000);
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 const docPath='/alpha/document?pageId='+initial.id;
 assert.equal((await call('/alpha/editor',null,other)).status,403);
 assert.equal((await call('/alpha/preview',null,other)).status,403);
 assert.equal((await call(docPath,null,other)).status,403);
 assert.equal((await call('/bravo/document?pageId='+initial.id,null,other)).status,404);
 assert.equal((await call('/alpha/editor?pageId=foreign',null,token)).status,404);
 assert.equal((await call(docPath,{pageId:initial.id,expectedOwnerUserId:'foreign'},token)).status,409);
 if(!await page.locator('.creator-legacy-workspace').evaluate(details=>details.open))await page.locator('.creator-legacy-workspace > summary').click();
 await page.getByText('Visual Editor megnyitása').click();
 assert.equal(await page.locator('.brand strong a').getAttribute('href'),'/creator/alpha');
 const heading=page.locator('.node[data-content-type=heading]');
 await heading.first().waitFor();
 await heading.first().click();
 await page.keyboard.press('Control+d');
 await heading.nth(1).waitFor();
 const persist=async id=>{
  const [res]=await Promise.all([page.waitForResponse(r=>r.request().method()==='POST'&&r.url().includes('/alpha/document?')),page.locator(id).click()]);
  assert.equal(res.status(),200,await res.text());
 };
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');
 await page.locator('.tool-rail [data-tab="elements"]').click();
 await page.locator('#elementList [data-palette-add-type="image"]').first().evaluate(el=>el.click());
 await page.locator('.node[data-content-type=image]').first().evaluate(el=>el.click());
 if(await page.locator('#rightDock').evaluate(el=>el.classList.contains('closed')||el.getAttribute('aria-hidden')==='true'))await page.locator('#openInspector').click();
 await page.locator('.inspector-tabs button').nth(1).click();
 const upload=page.locator('[data-content-key=assetId],.legacy-media-inspector').getByLabel('Feltöltés a saját médiatárba').first();
 const [stored]=await Promise.all([page.waitForResponse(r=>r.url().includes('/alpha/media?name=')),upload.setInputFiles({name:'alpha.png',mimeType:'image/png',buffer:png})]);
 assert.equal(stored.status(),201,await stored.text());
 const {data:asset}=await stored.json();
 const path='/alpha/media?id='+asset.id;
 assert.equal(asset.previewUrl,'/creator'+path);
 assert.equal((await call(path,null,other)).status,403);
 assert.equal((await call('/bravo/media?id='+asset.id,null,other)).status,404);
 assert.equal((await call('/alpha/media?orphanAudit=1',null,token)).status,403);
 assert.equal((await call('/alpha/media?name=x',{},token,'https://foreign.test')).status,403);
 const bravoOwnMedia=(await (await call('/bravo/media',null,other)).json()).data.assets;
 assert.deepEqual(bravoOwnMedia.map(row=>row.id).sort(),[bravoCaptionAsset.id,bravoWebVttAsset.id,bravoSvgAsset.id].sort(),'the second creator sees only its own image, WebVTT and custom SVG assets');
 const publicAsset=()=>visitor('creator/alpha/published-media/'+asset.id);
 const sendImage=(name,body=png)=>worker.fetch(new Request(origin+'/creator/bravo/media?name='+name,{
  method:'POST',headers:{Origin:origin,Cookie:other,'Content-Type':'image/png'},body
 }),env,{});
 const secondUpload=await sendImage('alpha.png');
 assert.equal(secondUpload.status,201);
 const bravoAsset=(await secondUpload.json()).data;
 assert.notEqual(bravoAsset.id,asset.id);
 assert.equal((await call('/alpha/media?id='+bravoAsset.id,null,token)).status,404);
 assert.equal((await sendImage('fake.png','not a PNG')).status,415);
 const ownList=await (await call('/alpha/media?limit=50&mime=image',null,token)).json();
 assert.equal(ownList.data.siteQuotaBytes,100_000_000);
 assert.equal(ownList.data.quota.remainingBytes,100_000_000-png.length);
 assert.deepEqual(ownList.data.assets.map(item=>item.id),[asset.id]);
 await page.locator('[data-content-key=assetId],.legacy-media-inspector').getByRole('button',{name:'Médiatár megnyitása'}).first().click();
 await page.getByRole('button',{name:'alpha.png kiválasztása'}).click();
 const loaded=selector=>page.waitForFunction(sel=>[...document.querySelectorAll(sel)].some(img=>img.naturalWidth===1),selector);
 await loaded('.page-canvas img[src*="/alpha/media"]');
 await page.locator('[data-content-key="alt"] input,.legacy-media-inspector [data-inspector-key="props.alt"] input').first().fill('Saját kép');
 await page.keyboard.press('Tab');
 // The local-only comparison renders an unsaved own-media reference from the
 // same authenticated Creator scope. No server save or public grant occurs.
 const alphaLocalSite=(await DB.prepare("SELECT id FROM sites WHERE slug='alpha'").first()).id;const beforeLocalPreview=await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=? AND site_id=?').bind(initial.id,alphaLocalSite).first();
 if(!await page.locator('#canvasViewportMenu').evaluate(el=>el.open))await page.locator('#canvasMode').click();await page.locator('#localCanvasCompare').click();const localCompare=page.locator('#localDraftCompareDialog');await localCompare.waitFor();
 for(const device of ['desktop','tablet','mobile']){const frame=page.frameLocator(`iframe[data-local-draft-device="${device}"]`),image=frame.locator('img[src*="/creator/alpha/media"]').first();await image.waitFor();assert.equal(await image.getAttribute('src'),origin+'/creator'+path);await image.evaluate(el=>el.decode());assert.ok(await image.evaluate(el=>el.naturalWidth===1));assert.equal(await frame.locator('img[src*="/creator/bravo/media"]').count(),0)}
 assert.deepEqual(await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=? AND site_id=?').bind(initial.id,alphaLocalSite).first(),beforeLocalPreview);assert.equal((await publicAsset()).status,404);
 await localCompare.getByRole('button',{name:'Bezárás'}).click();await localCompare.waitFor({state:'detached'});
 await persist('#save');
 await page.reload();await heading.nth(1).waitFor();
 assert.equal((await visitor('alpha')).status,404);
 await loaded('.page-canvas img[src*="/alpha/media"]');
 assert.equal((await publicAsset()).status,404);
 await page.goto(origin+'/creator/alpha/preview');
 await loaded('#content-canvas img[src*="/alpha/media"]');
 await page.locator('#content-canvas').getByText('Privát változat',{exact:true}).nth(1).waitFor();
 const oldUrl='/alpha/preview?preview=1&pageId='+encodeURIComponent(initial.id)+'&device=mobile&width=390&height=844';
 await page.goto(origin+'/creator'+oldUrl);
 const oldFrame=page.locator('iframe.preview-viewport');
 await page.frameLocator('iframe.preview-viewport').getByText('Privát változat',{exact:true}).nth(1).waitFor();
 const frozenPath=new URL(await oldFrame.getAttribute('src')).pathname.replace(/^\/creator/,'')+new URL(await oldFrame.getAttribute('src')).search;
 const frozenResponse=await call(frozenPath,null,token);
 assert.equal(frozenResponse.status,200);
 assert.equal(frozenResponse.headers.get('x-frame-options'),'SAMEORIGIN');
 assert.match(frozenResponse.headers.get('cache-control'),/no-store/);
 assert.equal((await call(frozenPath,null,other)).status,403);
 assert.equal((await call(frozenPath.replace(/&binding=[a-f0-9]{64}/,''),null,token)).status,400);
 assert.equal((await call(oldUrl+'&pageId='+initial.id,null,token)).status,400);
 await page.goto(origin+'/creator/alpha/editor');
 await heading.nth(1).waitFor();
 await heading.nth(1).click();
 await page.keyboard.press('Control+d');
 await heading.nth(2).waitFor();
 // The normal popup path must open the exact revision acknowledged by Save,
 // rather than racing the preview route against the old toolbar snapshot.
 await page.locator('#preview').click();
 const saveAndPreview=page.getByRole('button',{name:'Mentés és előnézet',exact:true});
 const previewPopup=page.waitForEvent('popup').then(async tab=>{
  await tab.route('**/*',async route=>{
   const request=route.request();assert.equal(new URL(request.url()).origin,origin);
   const response=/^\/(editor-v2|assets)\//.test(new URL(request.url()).pathname)?await env.ASSETS.fetch(request.url()):await worker.fetch(new Request(request.url(),{method:request.method(),headers:await request.allHeaders(),body:request.postDataBuffer()}),env,{});
   await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
  });
  return {tab,boundResponse:tab.waitForResponse(response=>{
   const url=new URL(response.url());return url.pathname==='/creator/alpha/preview'&&url.searchParams.get('embed')==='1';
  })};
 });
 const [previewEvent,savedPreviewResponse]=await Promise.all([
  previewPopup,
  page.waitForResponse(r=>r.request().method()==='POST'&&r.url().includes('/alpha/document?')),
  saveAndPreview.click()
 ]);
 const previewTab=previewEvent.tab;
 assert.equal(savedPreviewResponse.status(),200);
 const savedPreviewPayload=await savedPreviewResponse.json();
 assert.equal(savedPreviewResponse.request().postDataJSON().publish,false);
 assert.ok(Number.isSafeInteger(savedPreviewPayload.data.version));
 await previewTab.waitForURL(url=>url.pathname==='/creator/alpha/preview'&&url.searchParams.get('preview')==='1');
 assert.equal(new URL(previewTab.url()).searchParams.get('revision'),String(savedPreviewPayload.data.version));
 const boundPreviewResponse=await previewEvent.boundResponse;
 assert.equal(boundPreviewResponse.status(),200,await boundPreviewResponse.text());
 await previewTab.frameLocator('iframe.preview-viewport').getByText('Privát változat',{exact:true}).nth(1).waitFor();
 await previewTab.close();
 assert.equal((await visitor('alpha')).status,404,'save-and-preview does not publish');

 // Also exercise the blocked-popup fallback with a newer unsaved revision.
 await page.bringToFront();
 await page.keyboard.press('Control+z');
 await page.waitForFunction(()=>document.querySelectorAll('.node[data-content-type=heading]').length===2);
 await page.evaluate(()=>{window.open=()=>null});
 await page.locator('#preview').click();
 const [fallbackSaveResponse]=await Promise.all([
  page.waitForResponse(r=>r.request().method()==='POST'&&r.url().includes('/alpha/document?')),
  saveAndPreview.click()
 ]);
 assert.equal(fallbackSaveResponse.status(),200,await fallbackSaveResponse.text());
 assert.equal(fallbackSaveResponse.request().postDataJSON().publish,false);
 await page.getByText('Piszkozat mentve. A böngésző nem nyitotta meg az új lapot;', {exact:false}).waitFor();
 assert.equal((await call(frozenPath,null,token)).status,409);
 assert.equal((await visitor('alpha')).status,404);
 await page.goto(origin+'/creator/alpha/editor');
 await heading.nth(1).waitFor();
 await persist('#publish');
 assert.equal((await publicAsset()).status,200);
 await page.goto(origin+'/alpha');
 await loaded('#content-canvas img[src*="/alpha/published-media/"]');
 await page.locator('#content-canvas').getByText('Privát változat',{exact:true}).nth(1).waitFor();
 assert.equal((await visitor('bravo')).status,404);
 await page.goto(origin+'/creator/alpha/editor');
 await heading.nth(1).waitFor();
 await page.locator('.more-actions > summary').click();
 await persist('#unpublish');
 assert.equal((await publicAsset()).status,404);
 assert.equal((await visitor('alpha')).status,404);
 assert.equal((await call('/alpha/preview',null,token)).status,200);
 assert.deepEqual(errors,[]);
 await page.goto(origin+'/creator/alpha#media');
 await page.locator('#creator-media-items').getByRole('link',{name:'alpha.png'}).waitFor();
 assert.equal(await page.locator('#creator-media-items a').getAttribute('href'),'/creator/alpha/media?id='+asset.id);
 await page.getByLabel('Fájl feltöltése a Médiatárba').setInputFiles({name:'alpha.png',mimeType:'image/png',buffer:png});
 await page.locator('#creator-media-upload').getByRole('button',{name:'Feltöltés',exact:true}).click();
 await page.getByText(/Feltöltés ellenőrizve/).waitFor();
 assert.equal(await page.locator('#creator-media-items a').count(),1);
 const mediaCall=(slug,cookie,query,method='GET',body,source=origin)=>worker.fetch(new Request(origin+'/creator/'+slug+'/media?'+query,{method,headers:{Cookie:cookie,Origin:source,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})}),env,{});
 const group=async(kind,name)=>{const res=await mediaCall('alpha',token,'organization=1','POST',{kind,name});assert.equal(res.status,201,await res.clone().text());return (await res.json()).data.id;};
 const folder=await group('folder','Képek');
 const tag=await group('tag','Stream');
 const collection=await group('collection','Borítók');
 assert.equal((await mediaCall('alpha',other,'organization=1','POST',{kind:'folder',name:'Tiltott'})).status,403);
 assert.equal((await mediaCall('alpha',token,'organization=1','PATCH',{kind:'folder',id:folder,name:'Új képek'},'https://foreign.test')).status,403);
 assert.equal((await mediaCall('alpha',token,'organization=1','PATCH',{kind:'folder',id:folder,name:'Új képek'})).status,200);
 const assetPatch=(slug,cookie,id,body)=>mediaCall(slug,cookie,'id='+id,'PATCH',body);
 assert.equal((await assetPatch('bravo',other,bravoAsset.id,{folderId:folder})).status,404);
 assert.equal((await assetPatch('alpha',token,bravoAsset.id,{altText:'Tiltott'})).status,404);
 assert.equal((await assetPatch('alpha',token,asset.id,{folderId:folder})).status,200);
 assert.equal((await assetPatch('alpha',token,asset.id,{tagIds:[tag]})).status,200);
 assert.equal((await assetPatch('alpha',token,asset.id,{collectionIds:[collection]})).status,200);
 assert.equal((await assetPatch('alpha',token,asset.id,{altText:'Borító'})).status,200);
 const listed=(await (await mediaCall('alpha',token,'folderId='+folder+'&tagId='+tag+'&collectionId='+collection)).json()).data.assets;
 assert.equal(listed.length,1);assert.equal(listed[0].altText,'Borító');
 assert.deepEqual((await (await mediaCall('bravo',other,'organization=1')).json()).data,{folders:[],tags:[],collections:[]});
 assert.equal((await assetPatch('alpha',token,asset.id,{archived:true})).status,409,'historical Editor reference must protect asset');
 const archived=await assetPatch('bravo',other,bravoAsset.id,{archived:true});assert.equal(archived.status,200,await archived.clone().text());
 assert.equal((await call('/bravo/media?id='+bravoAsset.id,null,other)).status,404);
 assert.deepEqual((await (await mediaCall('bravo',other,'state=archived')).json()).data.assets.map(a=>a.id),[bravoAsset.id]);
 assert.equal((await assetPatch('bravo',other,bravoAsset.id,{archived:false})).status,200);
 assert.equal((await call('/bravo/media?id='+bravoAsset.id,null,other)).status,200);
 assert.equal((await mediaCall('bravo',other,'organization=1&kind=tag&id='+tag,'DELETE')).status,404);
 const tagDelete=await mediaCall('alpha',token,'organization=1&kind=tag&id='+tag,'DELETE');
 assert.equal(tagDelete.status,200,await tagDelete.clone().text());
 assert.equal((await mediaCall('alpha',token,'organization=1&kind=tag&id='+tag,'DELETE')).status,404);
 for(const [kind,id] of [['folder',folder],['collection',collection]]){
  const deleted=await mediaCall('alpha',token,'organization=1&kind='+kind+'&id='+id,'DELETE');
  assert.equal(deleted.status,200,await deleted.clone().text());
 }
 const afterGroups=(await (await mediaCall('alpha',token,'organization=1')).json()).data;
 assert.deepEqual(afterGroups,{folders:[],tags:[],collections:[]});
 const afterAsset=(await (await mediaCall('alpha',token,'')).json()).data.assets.find(a=>a.id===asset.id);
 assert.equal(afterAsset.folderId,null);assert.deepEqual(afterAsset.tagIds,[]);assert.deepEqual(afterAsset.collectionIds,[]);
 assert.equal((await call('/alpha/media?id='+asset.id,null,token)).status,200);
 assert.equal((await mediaCall('alpha',token,'id='+asset.id,'DELETE')).status,403,'permanent deletion is not admitted');
 await page.getByLabel('Keresés a saját médiatárban').fill('nonexistent');
 await page.locator('#creator-media-search').getByRole('button',{name:'Keresés'}).click();
 await page.getByText('Nincs találat a saját Médiatárban.',{exact:true}).waitFor();
 await page.goto(origin+'/creator/alpha');
 if(!await page.locator('.creator-legacy-workspace').evaluate(details=>details.open))await page.locator('.creator-legacy-workspace > summary').click();
 const newPage={title:'Kapcsolat',slug:'kapcsolat'};
 assert.equal((await call('/alpha/pages',newPage,other)).status,403);
 assert.equal((await call('/alpha/pages',newPage,token,'https://foreign.test')).status,403);
 for(const slug of ['kezdolap','a/b','a--b','../',''])assert.equal((await call('/alpha/pages',{...newPage,slug},token)).status,400);
 await page.getByText('Új oldal létrehozása').click();
 await page.locator('#add-page [name=title]').fill(newPage.title);
 await page.locator('#add-page [name=slug]').fill(newPage.slug);
 const [created]=await Promise.all([page.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/alpha/pages')),page.getByText('Piszkozat létrehozása').click()]);
 assert.equal(created.status(),200);
 await page.waitForURL(/\/creator\/alpha\/editor\?pageId=.+/);
 const child=new URL(page.url()).searchParams.get("pageId");
 const selected="?pageId="+child;
 await heading.first().waitFor();
 assert.equal(await page.locator('#pageSelect').inputValue(),child);
 assert.equal((await visitor('alpha/kapcsolat')).status,404);
 assert.equal((await call('/alpha/pages',newPage,token)).status,409);
 assert.equal((await call('/bravo/pages',newPage,other)).status,200);
 for(const route of ['/document','/preview','/editor'])assert.equal((await call('/bravo'+route+selected,null,other)).status,404);
 assert.equal((await call('/alpha/preview'+selected,null,other)).status,403);
 assert.match(await (await call('/alpha/preview'+selected,null,token)).text(),/Kapcsolat/);
 await heading.first().click();
 await page.keyboard.press('Control+d');
 await heading.nth(1).waitFor();
 await persist('#save');
 await page.reload();
 await heading.nth(1).waitFor();
 assert.equal((await visitor('alpha/kapcsolat')).status,404);
 await persist('#publish');
 assert.match(await (await visitor('alpha/kapcsolat')).text(),/Kapcsolat/);
 for(const path of ['alpha','bravo/kapcsolat','alpha/kapcsolat/more','alpha/kezdolap'])assert.equal((await visitor(path)).status,404);
 await page.goto(origin+'/alpha/kapcsolat');
 await page.locator('#content-canvas').getByText('Kapcsolat',{exact:true}).nth(1).waitFor();
 await page.goto(origin+'/creator/alpha/editor'+selected);
 await heading.nth(1).waitFor();
 await page.locator('.more-actions > summary').click();
 await persist('#unpublish');
 assert.equal((await visitor('alpha/kapcsolat')).status,404);
 assert.deepEqual(errors,[]);
 await page.goto(origin+'/creator/alpha');
 const ownUser=(await (await call('/alpha/session',null,token)).json()).data.user.id;
 const ownSiteId=(await DB.prepare('SELECT site_id FROM pages WHERE id=?').bind(child).first()).site_id;
 const pageCall=(slug,cookie,method='GET',body,query='',source=origin)=>worker.fetch(new Request(origin+'/creator/'+slug+'/page-management'+query,{method,headers:{Cookie:cookie,Origin:source,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})}),env,{});
 const readPages=async(query='')=>{const res=await pageCall('alpha',token,'GET',undefined,query);assert.equal(res.status,200,await res.clone().text());return res.json();};
 const childRow=await DB.prepare('SELECT slug FROM pages WHERE id=? AND site_id=?').bind(child,ownSiteId).first(),sourceRow=await DB.prepare('SELECT slug,title,published_slug,published_title,published_content_json,is_published,content_json FROM pages WHERE id=? AND site_id=?').bind(initial.id,ownSiteId).first();
 const publishedSource=JSON.parse(sourceRow.content_json),publishedSourcePage=publishedSource.pages[initial.id],publishedSourceRoot=publishedSourcePage.nodes[publishedSourcePage.rootId];
 const routeLink=createNode('link',{parentId:publishedSourceRoot.id,name:'Élő route hivatkozás',props:{text:'Kapcsolat',href:`/p/${childRow.slug}?private=token#kapcsolat`}});publishedSourcePage.nodes[routeLink.id]=routeLink;publishedSourceRoot.children.push(routeLink.id);
 await page.goto(origin+'/creator/alpha/editor?pageId='+initial.id);await page.locator('#pageSelect').waitFor();await page.locator('#pageSelect').selectOption(child);await page.locator('#canvas .page-canvas').waitFor();
 // A previously rendered canvas can remain visible during asynchronous page loading. Assert the exact new active route, not merely a generic canvas.
 await page.waitForFunction(({id,slug})=>document.querySelector('#pageSelect')?.value===id&&[...document.querySelectorAll('.page-row.active .page-paths')].some(el=>el.textContent.startsWith('Piszkozat: /p/'+slug)),{id:child,slug:childRow.slug});
 await DB.prepare('UPDATE pages SET content_json=?,is_published=1,published_slug=?,published_title=?,published_content_json=? WHERE id=? AND site_id=?').bind(JSON.stringify(publishedSource),sourceRow.slug,sourceRow.title,JSON.stringify(publishedSource),initial.id,ownSiteId).run();
 await page.evaluate(()=>{document.querySelector('.workspace').classList.add('left-open');document.querySelector('#leftDock').classList.remove('closed');document.querySelector('[data-tab="pages"]')?.click()});
 const routeDialogs=[];let slugConfirmation='',promptCount=0,resolveSlugConfirmation;const slugConfirmationSeen=new Promise(resolve=>{resolveSlugConfirmation=resolve});const routeDialog=async dialog=>{routeDialogs.push({type:dialog.type(),message:dialog.message()});if(dialog.type()==='prompt'){promptCount++;await dialog.accept(promptCount===1?dialog.defaultValue():'kapcsolat-friss')}else{slugConfirmation=dialog.message();resolveSlugConfirmation();await dialog.dismiss()}};page.off('dialog',autoAcceptDialog);page.on('dialog',routeDialog);
 const routePreviewResponse=page.waitForResponse(response=>response.url().includes('/creator/alpha/page-management?publishedRouteUsages=1&slug='+encodeURIComponent(childRow.slug)));
 await page.locator('.page-row.active .page-edit').evaluate(button=>button.click());let routePreview;try{[routePreview]=await Promise.all([routePreviewResponse,slugConfirmationSeen])}catch{throw new Error('Published slug API request did not reach Creator route; dialogs='+JSON.stringify(routeDialogs))}page.off('dialog',routeDialog);page.on('dialog',autoAcceptDialog);
 assert.equal(routePreview.status(),200,await routePreview.text());assert.match(slugConfirmation,/2 belső hivatkozás/);assert.match(slugConfirmation,/1 piszkozat, 1 publikált/);assert.match(slugConfirmation,/Publikált ·[^\n]*\/p\/kapcsolat#kapcsolat/);assert.match(slugConfirmation,/Piszkozat ·[^\n]*\/p\/kapcsolat#kapcsolat/);assert.doesNotMatch(slugConfirmation,/private=token/,'the confirmation never exposes query values');
 assert.equal((await DB.prepare('SELECT slug FROM pages WHERE id=?').bind(child).first()).slug,childRow.slug,'dismissing the preview confirmation leaves the draft slug unchanged');
 await DB.prepare('UPDATE pages SET content_json=?,published_slug=?,published_title=?,published_content_json=?,is_published=? WHERE id=? AND site_id=?').bind(sourceRow.content_json,sourceRow.published_slug,sourceRow.published_title,sourceRow.published_content_json,sourceRow.is_published,initial.id,ownSiteId).run();
 await page.goto(origin+'/creator/alpha');
 const publishedRouteUsages=await pageCall('alpha',token,'GET',undefined,'?publishedRouteUsages=1&slug=kapcsolat');assert.equal(publishedRouteUsages.status,200,await publishedRouteUsages.clone().text());assert.deepEqual((await publishedRouteUsages.json()).data,{complete:true,targetSlug:'kapcsolat',references:[]},'Creator workspace routes published dependency preview through the site-fenced canonical endpoint');
 assert.equal((await pageCall('alpha',other,'GET',undefined,'?publishedRouteUsages=1&slug=kapcsolat')).status,403,'another account cannot inspect a tenant published route inventory');
 assert.equal((await pageCall('alpha',token,'GET',undefined,'?publishedRouteUsages=1&slug=kapcsolat&extra=1')).status,403,'Creator workspace rejects unexpected dependency query fields');
 const intent=async id=>{const data=await readPages();const row=data.data.find(p=>p.id===id);assert.ok(row);return {expectedOwnerUserId:ownUser,expectedVersion:row.revision,expectedLifecycleToken:row.lifecycleToken,expectedListLifecycleToken:data.listLifecycleToken};};
 const oldIntent=await intent(child);
 assert.equal((await pageCall('alpha',other,'GET')).status,403);
 assert.equal((await pageCall('alpha',token,'PATCH',{...oldIntent,id:child,title:'New'},'','https://foreign.test')).status,403);
 assert.equal((await pageCall('alpha',token,'PATCH',{...oldIntent,id:child,slug:'../invalid'})).status,400);
 assert.equal((await pageCall('alpha',token,'PATCH',{...oldIntent,id:child,slug:'kezdolap'})).status,400);
 assert.equal((await pageCall('alpha',token,'PATCH',{...oldIntent,id:child,title:'Kapcsolati oldal',description:'Saját leírás'})).status,200);
 assert.equal((await pageCall('alpha',token,'PATCH',{...oldIntent,id:child,title:'Elavult változat'})).status,409);
 assert.equal((await pageCall('alpha',token,'PATCH',{...await intent(child),id:child,sortOrder:0})).status,200);
 assert.equal((await readPages()).data[0].id,child);
 assert.equal((await pageCall('alpha',token,'PATCH',{...await intent(initial.id),id:initial.id,action:'archive'})).status,409);
 const duplicate=await pageCall('alpha',token,'POST',{...await intent(child),sourcePageId:child,title:'Másolat',slug:'kapcsolat-masolat'});assert.equal(duplicate.status,200,await duplicate.clone().text());
 const copy=(await duplicate.json()).data.id;
 assert.equal((await visitor('alpha/kapcsolat-masolat')).status,404);
 assert.equal((await pageCall('alpha',token,'PATCH',{...await intent(copy),id:copy,action:'archive'})).status,200);
 assert.equal((await call('/alpha/editor?pageId='+copy,null,token)).status,404);
 const archivedPages=await readPages('?archived=1');assert.equal(archivedPages.data.length,1);const archivedRow=archivedPages.data[0];assert.equal(archivedRow.id,copy);
 assert.equal((await pageCall('alpha',token,'PATCH',{id:copy,action:'restore',expectedOwnerUserId:ownUser,expectedVersion:archivedRow.revision,expectedLifecycleToken:archivedRow.lifecycleToken,expectedListLifecycleToken:archivedPages.listLifecycleToken})).status,200);
 assert.equal((await visitor('alpha/kapcsolat-masolat')).status,404);
 assert.equal((await pageCall('alpha',token,'DELETE',{id:copy})).status,403);
 await page.reload();
 await page.locator('.creator-legacy-workspace > summary').click();
 await page.locator('#creator-page-management summary').click();
 await page.locator('#creator-page-actions [data-page-id="'+copy+'"]').getByRole('heading',{name:'Másolat'}).waitFor();
 assert.equal(await page.locator('#creator-page-actions [data-page-id="'+copy+'"]').getByRole('button',{name:'Metaadatok mentése'}).count(),1);
 const parentChange=async(id,parentPageId,expectedParentPageId)=>pageCall('alpha',token,'PATCH',{...await intent(id),id,action:'setParent',parentPageId,expectedParentPageId});
 assert.equal((await parentChange(copy,child,null)).status,200);
 assert.equal((await readPages()).data.find(p=>p.id===copy).parentPageId,child);
 assert.equal((await parentChange(child,copy,null)).status,409);
 assert.equal((await parentChange(copy,null,null)).status,409);
 const foreignPage=(await (await call('/bravo/pages',null,other)).json()).data[0];
 assert.equal((await parentChange(copy,foreignPage.id,child)).status,409);
 assert.equal((await parentChange(initial.id,child,null)).status,409);
 assert.equal((await parentChange(copy,null,child)).status,200);
 const templateCall=(slug,cookie,method='GET',body,query='')=>worker.fetch(new Request(origin+'/creator/'+slug+'/editor-templates'+query,{method,headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})}),env,{});
 const templateCreate=await templateCall('alpha',token,'POST',{action:'create',expectedOwnerId:ownUser,expectedSiteId:ownSiteId,sourcePageId:child,name:'Alpha saját sablon',description:'Teszt sablon',category:'creator'});
 assert.equal(templateCreate.status,200,await templateCreate.clone().text());
 const templateData=(await templateCreate.json()).data;assert.equal(templateData.visibilityScope,'user');assert.equal(templateData.siteId,ownSiteId);
 const templateList=await templateCall('alpha',token,'GET',undefined,'?expectedOwnerId='+encodeURIComponent(ownUser)+'&expectedSiteId='+encodeURIComponent(templateData.siteId));
 assert.equal(templateList.status,200,await templateList.clone().text());assert.equal((await templateList.json()).data.items.some(item=>item.id===templateData.id),true);
 assert.equal((await templateCall('alpha',other,'GET',undefined,'?expectedOwnerId='+encodeURIComponent(ownUser)+'&expectedSiteId='+encodeURIComponent(templateData.siteId))).status,403);
 assert.equal((await templateCall('alpha',token,'GET',undefined,'?expectedOwnerId='+encodeURIComponent(ownUser)+'&expectedSiteId=site-default')).status,409);
 assert.equal((await templateCall('alpha',token,'POST',{action:'create',expectedOwnerId:ownUser,expectedSiteId:templateData.siteId,sourcePageId:foreignPage.id,name:'Idegen oldal sablon',description:'Tiltott',category:'creator'})).status,404);
 const componentPage=createPage({id:'component-source',name:'Creator komponens forrás',slug:'component-source'}),componentNode=createNode('heading',{id:'component-heading',name:'CTA',parentId:componentPage.rootId,props:{text:'Tina CTA'},metadata:{contentVersion:1}});
 componentPage.nodes[componentNode.id]=componentNode;componentPage.nodes[componentPage.rootId].children.push(componentNode.id);
 const componentDocument=createDocument(componentPage,{modern:true});componentDocument.siteId=ownSiteId;
 const componentSnapshot=captureEditorBlock(componentDocument,componentNode.id,{siteId:ownSiteId});componentSnapshot.name='Tina CTA komponens';
 const componentCall=(slug,cookie,method='GET',body,query='',source=origin)=>worker.fetch(new Request(origin+'/creator/'+slug+'/editor-components'+query,{method,headers:{Cookie:cookie,Origin:source,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})}),env,{});
 const componentCreate=await componentCall('alpha',token,'POST',{action:'create',expectedOwnerId:ownUser,expectedSiteId:ownSiteId,snapshot:componentSnapshot});
 assert.equal(componentCreate.status,200,await componentCreate.clone().text());const componentData=(await componentCreate.json()).data;
 const componentList=await componentCall('alpha',token,'GET',undefined,'?expectedOwnerId='+encodeURIComponent(ownUser)+'&expectedSiteId='+encodeURIComponent(ownSiteId));
 assert.equal(componentList.status,200,await componentList.clone().text());assert.equal((await componentList.json()).data.items.some(item=>item.id===componentData.id),true);
 assert.equal((await componentCall('alpha',other,'GET',undefined,'?expectedOwnerId='+encodeURIComponent(ownUser)+'&expectedSiteId='+encodeURIComponent(ownSiteId))).status,403);
 assert.equal((await componentCall('alpha',token,'GET',undefined,'?expectedOwnerId='+encodeURIComponent(ownUser)+'&expectedSiteId=site-default')).status,409);
 assert.equal((await componentCall('alpha',token,'POST',{action:'create',expectedOwnerId:ownUser,expectedSiteId:ownSiteId,snapshot:componentSnapshot},'','https://foreign.test')).status,403);
 assert.equal((await componentCall('alpha',token,'POST',{action:'create',expectedOwnerId:ownUser,expectedSiteId:ownSiteId,snapshot:{...componentSnapshot,clipboard:{...componentSnapshot.clipboard,siteId:'site-default'}}})).status,400);
 const bravoStart=(await DB.prepare("SELECT id FROM pages WHERE site_id=(SELECT id FROM sites WHERE slug='bravo') AND archived_at IS NULL ORDER BY sort_order LIMIT 1").first());
 assert.ok(bravoStart?.id,'Bravo receives its own initial draft before opening the Visual Editor');
 await page.context().addCookies([{name:'__Host-creator',value:other.slice('__Host-creator='.length),url:origin,secure:true,httpOnly:true,sameSite:'Strict'}]);
 await page.goto(origin+'/creator/bravo/editor?pageId='+bravoStart.id);
 await page.locator('#newPage').click();
 await page.locator('#newPageDialog[open]').waitFor();
 await page.locator('#newPageName').fill('Bravo új oldal');
 await page.locator('#newPageSlug').fill('bravo-uj-oldal');
 const [bravoCreated]=await Promise.all([page.waitForResponse(r=>r.request().method()==='POST'&&r.url().endsWith('/bravo/editor-pages')),page.locator('#createNewPage').click()]);
 const bravoCreatedText=await bravoCreated.text();assert.equal(bravoCreated.status(),200,bravoCreatedText);
 const bravoCreatedData=JSON.parse(bravoCreatedText),bravoCreatedId=bravoCreatedData.data.id;
 await page.waitForURL(url=>url.pathname==='/creator/bravo/editor'&&url.searchParams.get('pageId')===bravoCreatedId);
 assert.equal(bravoCreatedData.data.id,bravoCreatedId);
 assert.equal(bravoCreatedData.data.isPublished,false);
 assert.equal((await DB.prepare('SELECT site_id FROM pages WHERE id=?').bind(bravoCreatedId).first()).site_id,(await DB.prepare("SELECT id FROM sites WHERE slug='bravo'").first()).id);
 assert.equal((await visitor('bravo/bravo-uj-oldal')).status,404,'Bravo draft creation does not publish automatically');
 const bravoCreatedModel=JSON.parse((await DB.prepare('SELECT content_json FROM pages WHERE id=?').bind(bravoCreatedId).first()).content_json).pages[bravoCreatedId];
 await page.locator(`.node[data-node-id="${bravoCreatedModel.rootId}"]`).click();
 if(await page.locator('#leftDock').evaluate(el=>el.classList.contains('closed')))await page.locator('#editorMenu').click();
 await page.locator('.tool-rail [data-tab="elements"]').click();
 const bravoHeadingInsert=page.locator('#elementList [data-palette-add-type="heading"]').first();
 await page.waitForFunction(()=>document.querySelector('#elementList [data-palette-add-type="heading"]')?.disabled===false);
 await page.locator('#elementList .element-group-title').filter({hasText:'Szöveg'}).click();
 await bravoHeadingInsert.click();
 const bravoAddedHeading=page.locator('.node.selected[data-node-id]').last();
 await bravoAddedHeading.waitFor();
 const bravoAddedHeadingId=await bravoAddedHeading.getAttribute('data-node-id');
 assert.notEqual(bravoAddedHeadingId,bravoCreatedModel.rootId,'Editor palette selects its new heading node');
 await page.locator('#inspectorTabContent').click();
 const bravoHeadingText=page.getByRole('textbox',{name:'Szöveg tartalma',exact:true});
 await bravoHeadingText.fill('Bravo saját, mentett címsora');
 // The same shared Editor's authored Card/media workflow must work for the
 // second Creator using only that Creator's own library asset.
 await page.locator('#elementSearch').fill('kártya');
 const bravoCardPalette=page.locator('#elementList [data-palette-add-type="card"]');
 await bravoCardPalette.waitFor({state:'visible'});
 await bravoCardPalette.click();
 await page.waitForFunction(previousId=>[...document.querySelectorAll('.node.selected[data-node-id]')]
  .some(node=>node.dataset.nodeId!==previousId),bravoAddedHeadingId);
 const bravoAddedCard=page.locator('.node.selected[data-node-id]').last();
 const bravoAddedCardId=await bravoAddedCard.getAttribute('data-node-id');
 assert.notEqual(bravoAddedCardId,bravoAddedHeadingId,'the Card palette action selects its new Card node');
 await page.locator('#inspectorTabContent').click();
 await page.locator('.card-content-inspector h3').waitFor();
 await page.getByRole('textbox',{name:'Kártya címe',exact:true}).fill('Bravo saját képkártyája');
 await page.getByRole('button',{name:'Médiatár megnyitása'}).click();
 const bravoAssetChoice=page.getByRole('button',{name:bravoAsset.name+' kiválasztása',exact:true});
 await bravoAssetChoice.waitFor();
 await bravoAssetChoice.click();
 await page.getByRole('textbox',{name:'Kép leírása',exact:true}).fill('Bravo saját Médiatár-képe');
 assert.match(await bravoAddedCard.locator('.card-preview img').getAttribute('src'),new RegExp(bravoAsset.id),
  'Bravo Editor preview resolves its own selected image');
 assert.equal((await call('/alpha/media?id='+bravoAsset.id,null,token)).status,404,
  'the first Creator cannot fetch the second Creator Card source');
 const [bravoSave]=await Promise.all([page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/creator/bravo/document'),page.locator('#save').click()]);
 assert.equal(bravoSave.status(),200,await bravoSave.text());
 await page.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));
 const bravoSavedPage=JSON.parse((await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=? AND site_id=(SELECT id FROM sites WHERE slug=\'bravo\')').bind(bravoCreatedId).first()).content_json);
 const bravoSavedText=bravoSavedPage.pages[bravoCreatedId].nodes[bravoAddedHeadingId];
 assert.equal(bravoSavedText.props.text,'Bravo saját, mentett címsora','Bravo Editor Save writes its page model under Bravo site ownership');
 const bravoSavedCard=bravoSavedPage.pages[bravoCreatedId].nodes[bravoAddedCardId];
 assert.equal(bravoSavedCard.props.cardContent.title,'Bravo saját képkártyája');
 assert.equal(bravoSavedCard.props.cardContent.imageAssetId,bravoAsset.id,
  'Bravo Card stores the selected media reference in Bravo-owned draft content');
 assert.equal(bravoSavedCard.props.cardContent.imageAlt,'Bravo saját Médiatár-képe');
 const bravoDraftState=(await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=?').bind(bravoCreatedId).first());
 assert.equal(bravoDraftState.published_content_json,null,'Bravo Save remains separate from Publish');
 await page.reload();
 await page.locator(`.node[data-node-id="${bravoAddedHeadingId}"]`).waitFor();
 assert.equal(await page.locator(`.node[data-node-id="${bravoAddedHeadingId}"] .plain-text-content-surface`).innerText(),'Bravo saját, mentett címsora','Bravo own saved Editor content survives reload');
 await page.locator(`.node[data-node-id="${bravoAddedCardId}"]`).waitFor();
 assert.match(await page.locator(`.node[data-node-id="${bravoAddedCardId}"] .card-preview img`).getAttribute('src'),new RegExp(bravoAsset.id),
  'Bravo Card media selection survives the Editor reload');
 await page.evaluate(()=>{window.open=url=>{window.__creatorCreatedDraftPreviewUrl=url;return null}});
 await page.locator('#preview').click();
 const bravoCreatedPreviewUrl=await page.evaluate(()=>window.__creatorCreatedDraftPreviewUrl);
 assert.ok(typeof bravoCreatedPreviewUrl==='string'&&bravoCreatedPreviewUrl.startsWith('/creator/bravo/preview?preview=1&pageId='),'Bravo opens a tenant-scoped private preview for the newly saved page');
 const bravoCreatedPreviewQuery=new URL(bravoCreatedPreviewUrl,origin).searchParams;
 assert.equal(bravoCreatedPreviewQuery.get('pageId'),bravoCreatedId);
 assert.ok(Number(bravoCreatedPreviewQuery.get('revision'))>0,'Bravo preview pins the saved draft revision');
 await page.goto(origin+bravoCreatedPreviewUrl);
 await page.frameLocator('iframe.preview-viewport').getByText('Bravo saját, mentett címsora',{exact:true}).waitFor();
 await page.frameLocator('iframe.preview-viewport').getByText('Bravo saját képkártyája',{exact:true}).waitFor();
 await page.goto(origin+'/creator/bravo/editor?pageId='+bravoCreatedId);
 await page.locator(`.node[data-node-id="${bravoAddedHeadingId}"]`).waitFor();
 const persistBravoCreated=async selector=>{
  const [response]=await Promise.all([page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/creator/bravo/document'),page.locator(selector).click()]);
  assert.equal(response.status(),200,await response.text());
  if(selector==='#publish')await page.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Publikálva'));
  return response;
 };
 await persistBravoCreated('#publish');
 assert.equal((await visitor('bravo/bravo-uj-oldal')).status,200,'Bravo explicitly publishes the exact page it previewed');
 const bravoPublishedHtml=await (await visitor('bravo/bravo-uj-oldal')).text();
 assert.match(bravoPublishedHtml,/Bravo saját, mentett címsora/);
 assert.match(bravoPublishedHtml,/Bravo saját képkártyája/);
 assert.match(bravoPublishedHtml,new RegExp(bravoAsset.id),
  'separate Publish exposes Bravo-owned Card media on Bravo public output');
 const bravoPublishedRow=await DB.prepare('SELECT is_published,published_content_json FROM pages WHERE id=?').bind(bravoCreatedId).first();
 assert.equal(bravoPublishedRow.is_published,1);assert.ok(bravoPublishedRow.published_content_json);
 await page.locator('.more-actions > summary').click();
 await page.locator('#unpublish').waitFor({state:'visible'});
 await persistBravoCreated('#unpublish');
 const bravoUnpublishedRow=await DB.prepare('SELECT is_published,published_content_json FROM pages WHERE id=?').bind(bravoCreatedId).first();
 assert.equal(bravoUnpublishedRow.is_published,0);assert.ok(bravoUnpublishedRow.published_content_json,'unpublish preserves the prior snapshot for safe restoration');
 const preservedBravoPublished=JSON.parse(bravoUnpublishedRow.published_content_json).pages[bravoCreatedId];
 assert.equal(preservedBravoPublished.nodes[bravoAddedHeadingId].props.text,'Bravo saját, mentett címsora');
 assert.equal(preservedBravoPublished.nodes[bravoAddedCardId].props.cardContent.imageAssetId,bravoAsset.id,
  'unpublishing keeps the previous Bravo Card snapshot for restoration');
 assert.equal((await visitor('bravo/bravo-uj-oldal')).status,404,'saved Bravo draft remains private until explicit Publish');
 await page.context().addCookies([{name:'__Host-creator',value:token.slice('__Host-creator='.length),url:origin,secure:true,httpOnly:true,sameSite:'Strict'}]);
 await page.goto(origin+'/creator/alpha/editor?pageId='+child);
 await heading.first().waitFor();
 assert.equal((await pageCall('alpha',token,'DELETE',{id:'missing-page',expectedOwnerUserId:ownUser,expectedVersion:1,expectedLifecycleToken:'initial'})).status,404);
 // Renaming is a draft-only change; the old live path is kept until the
 // next explicit publish. The redirect targets the current live slug.
 await page.goto(origin+'/creator/alpha/editor?pageId='+copy);
 await heading.first().waitFor();
 const seoPage=JSON.parse((await DB.prepare('SELECT content_json FROM pages WHERE id=?').bind(copy).first()).content_json).pages[copy];
 const publishedSeoBeforeSave=(await DB.prepare('SELECT published_content_json FROM pages WHERE id=?').bind(copy).first()).published_content_json;
 // The root canvas rectangle may be covered by authored children. Select
 // the page root through its explicit Layer row instead of clicking a child.
 const selectSeoRoot=async (target,rootId)=>{
  const left=target.locator('#leftDock');
  if(await left.evaluate(el=>el.classList.contains('closed')||el.getAttribute('aria-hidden')==='true'))await target.locator('#editorMenu').click();
  await target.locator('.tool-rail [data-tab="layers"]').click();
  const row=target.locator(`#layersTree .layer-row[data-node-id="${rootId}"]`);
  await row.click();
  await target.locator(`.node.selected[data-node-id="${rootId}"]`).waitFor();
 };
 await selectSeoRoot(page,seoPage.rootId);
 const activateInspector=async target=>{
  const dock=target.locator('#rightDock'),state=()=>dock.evaluate(el=>({closed:el.classList.contains('closed'),hidden:el.getAttribute('aria-hidden')==='true',canvasFocus:el.closest('.workspace')?.classList.contains('canvas-focus')}));
  let current=await state();
  if(current.closed||current.canvasFocus)await target.locator('#openInspector').click();
  current=await state();
  if(current.hidden){const tab=target.locator('#workspacePanelTabRight');if(await tab.isVisible())await tab.click()}
  await target.locator('#inspectorTabAdvanced').waitFor({state:'visible'});
 };
 await activateInspector(page);
 await page.locator('#inspectorTabAdvanced').click();
 const socialTitle=page.getByLabel('Megosztási cím'),socialDescription=page.getByLabel('Megosztási leírás');
 await socialTitle.waitFor({state:'visible'});
 await socialTitle.fill('Alpha & <Creator>');await socialTitle.press('Tab');
 await socialDescription.fill('Külön Alpha megosztási leírás');await socialDescription.press('Tab');
 assert.match(await page.locator('#saveStatus').innerText(),/mentés és publikálás külön művelet/iu);
 await persist('#save');
 const savedOg=JSON.parse((await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=?').bind(copy).first()).content_json);
 assert.equal(savedOg.pages[copy].metadata.openGraph.title,'Alpha & <Creator>');
 assert.equal((await DB.prepare('SELECT published_content_json FROM pages WHERE id=?').bind(copy).first()).published_content_json,publishedSeoBeforeSave,'Save must not change the live snapshot');
 const bravoPage=(await DB.prepare("SELECT id,content_json FROM pages WHERE site_id=(SELECT id FROM sites WHERE slug='bravo') AND archived_at IS NULL ORDER BY sort_order LIMIT 1").first());
 await page.context().addCookies([{name:'__Host-creator',value:other.slice('__Host-creator='.length),url:origin,secure:true,httpOnly:true,sameSite:'Strict'}]);
 await page.goto(origin+'/creator/bravo/editor?pageId='+bravoPage.id);
 const bravoRoot=JSON.parse(bravoPage.content_json).pages[bravoPage.id].rootId;
 await selectSeoRoot(page,bravoRoot);
 await activateInspector(page);
 await page.locator('#inspectorTabAdvanced').click();
 assert.equal(await page.getByLabel('Megosztási cím').inputValue(),'','Another tenant must not inherit Alpha SEO metadata');
 assert.equal(await page.getByLabel('Megosztási leírás').inputValue(),'');
 await page.context().addCookies([{name:'__Host-creator',value:token.slice('__Host-creator='.length),url:origin,secure:true,httpOnly:true,sameSite:'Strict'}]);
 await page.goto(origin+'/creator/alpha/editor?pageId='+copy);
 await heading.first().waitFor();
 await persist('#publish');
 const publishedSeoResponse=await visitor('alpha/kapcsolat-masolat');assert.equal(publishedSeoResponse.status,200);
 const publishedSeoHtml=await publishedSeoResponse.text();assert.match(publishedSeoHtml,/<meta property="og:title" content="Alpha &amp; &lt;Creator&gt;">/);assert.match(publishedSeoHtml,/<meta property="og:description" content="Külön Alpha megosztási leírás">/);
 assert.equal((await pageCall('alpha',token,'PATCH',{...await intent(copy),id:copy,slug:'kapcsolat-uj'})).status,200);
 assert.equal((await visitor('alpha/kapcsolat-masolat')).status,200);
 assert.equal((await visitor('alpha/kapcsolat-uj')).status,404);
 await page.goto(origin+'/creator/alpha');
 assert.equal(await page.locator('#pages a[href="/alpha/kapcsolat-masolat"]').count(),1);
 await page.goto(origin+'/creator/alpha/editor?pageId='+copy);
 await heading.first().waitFor();
 await persist('#publish');
 const alias=await visitor('alpha/kapcsolat-masolat');assert.equal(alias.status,308);assert.equal(alias.headers.get('Location'),origin+'/alpha/kapcsolat-uj');
 assert.equal(alias.headers.get('Cache-Control'),'no-store');
 const publishedMetadata=await visitor('alpha/kapcsolat-uj?utm_source=test');
 assert.equal(publishedMetadata.status,200);
 assert.equal(publishedMetadata.headers.get('x-robots-tag'),null);
 const publishedHtml=await publishedMetadata.text();
 assert.match(publishedHtml,/<title>[^<]+<\/title>/u);
 assert.doesNotMatch(publishedHtml,/<title>Creator<\/title>/u);
 assert.ok(publishedHtml.includes('<link rel="canonical" href="'+origin+'/alpha/kapcsolat-uj">'));
 assert.ok(publishedHtml.includes('<meta property="og:url" content="'+origin+'/alpha/kapcsolat-uj">'));
 assert.ok(publishedHtml.includes('<meta property="og:title" content="Alpha &amp; &lt;Creator&gt;">'));
 assert.ok(publishedHtml.includes('<meta property="og:description" content="Külön Alpha megosztási leírás">'));
 const privateMetadata=await call('/alpha/preview?pageId='+encodeURIComponent(initial.id),null,token);
 assert.match(privateMetadata.headers.get('x-robots-tag'),/noindex/);
 assert.doesNotMatch(await privateMetadata.text(),/rel="canonical"|property="og:title"/);
 assert.equal((await visitor('alpha/kapcsolat-uj')).status,200);
 assert.equal((await visitor('bravo/kapcsolat-masolat')).status,404);
 assert.equal((await call('/alpha/pages',{slug:'kapcsolat-masolat',title:'Foglalt'},token)).status,409);
 // The menu is a separate versioned publication, scoped to the site.
 const navCall=(slug,cookie,method='GET',body,source=origin)=>worker.fetch(new Request(origin+'/creator/'+slug+'/navigation',{method,headers:{Cookie:cookie,Origin:source,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})}),env,{});
 const nav=async(slug='alpha',cookie=token)=>{const res=await navCall(slug,cookie);assert.equal(res.status,200,await res.clone().text());return (await res.json()).data;};
 const nav0=await nav(),otherNav=await nav('bravo',other);
 assert.equal(nav0.revision,1);assert.deepEqual(nav0.draft.items,[]);assert.deepEqual(otherNav.draft.items,[]);
 assert.equal((await DB.prepare("SELECT count(*) n FROM site_navigation WHERE site_id GLOB 'creator_*'").first()).n,0,'GET does not initialize storage');
 const navIntent={expectedOwnerId:nav0.ownerUserId,expectedSiteId:nav0.siteId,expectedRevision:nav0.revision};
 const node=(id,pageId,children=[])=>({id,type:'page',pageId,children});
 const external={id:'external',type:'external',label:'Külső & link',url:'https://example.org/',children:[]};
 const tree={schemaVersion:1,items:[node('copy',copy,[external])]};
 assert.equal((await navCall('alpha',other,'PUT',{...navIntent,tree})).status,403);
 assert.equal((await navCall('alpha',token,'PUT',{...navIntent,tree},'https://foreign.test')).status,403);
 assert.equal((await navCall('alpha',token,'PUT',{...navIntent,expectedSiteId:otherNav.siteId,tree})).status,409);
 assert.equal((await navCall('alpha',token,'PUT',{...navIntent,tree:{schemaVersion:1,items:[node('foreign',foreignPage.id)]}})).status,400);
 assert.equal((await navCall('alpha',token,'PUT',{...navIntent,tree:{schemaVersion:1,items:[{...external,url:'javascript:alert(1)'}]}})).status,400);
 const saved=await navCall('alpha',token,'PUT',{...navIntent,tree});assert.equal(saved.status,200,await saved.clone().text());
 assert.equal((await navCall('alpha',token,'PUT',{...navIntent,tree})).status,409);
 assert.doesNotMatch(await (await visitor('alpha/kapcsolat-uj')).text(),/creator-published-menu/);
 await page.goto(origin+'/creator/alpha#navigation');
 await page.locator('#navigationItemList').getByText('Külső & link',{exact:true}).waitFor();
 const navPublished=await navCall('alpha',token,'POST',{...navIntent,expectedRevision:2,action:'publish'});
 assert.equal(navPublished.status,200,await navPublished.clone().text());
 await page.goto(origin+'/alpha/kapcsolat-uj');
 const publicMenu=page.getByRole('navigation',{name:'Webhely menüje'});
 const publishedLink=publicMenu.locator('a[href="/alpha/kapcsolat-uj"]');
 await publishedLink.waitFor();
 assert.equal(await publishedLink.getAttribute('aria-current'),'page');
 const childLink=publicMenu.getByRole('link',{name:'Külső & link'});
 assert.equal(await childLink.isVisible(),false);
 const disclosure=publicMenu.locator('summary');
 await disclosure.focus();
 await disclosure.press('Enter');
 assert.equal(await childLink.getAttribute('href'),'https://example.org/');
 await childLink.waitFor();
 const compact=publicMenu.getByRole('button',{name:'Menü',exact:true});
 assert.equal(await compact.isVisible(),false);
 await page.setViewportSize({width:390,height:844});
 await compact.waitFor();
 assert.equal(await compact.getAttribute('aria-expanded'),'false');
 await childLink.waitFor({state:'hidden'});
 await compact.press('Enter');
 assert.equal(await compact.getAttribute('aria-expanded'),'true');
 await disclosure.press('Enter');
 await childLink.waitFor();
 assert.equal(await publicMenu.evaluate(nav=>{const r=nav.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&nav.scrollWidth<=nav.clientWidth}),true);
 await childLink.press('Escape');
 await childLink.waitFor({state:'hidden'});
 await disclosure.press('Escape');
 assert.equal(await compact.getAttribute('aria-expanded'),'false');
 assert.equal(await compact.evaluate(el=>el.ownerDocument.activeElement===el),true);
 await page.setViewportSize({width:1366,height:900});
 await compact.waitFor({state:'hidden'});
 assert.deepEqual((await nav('bravo',other)).published.items,[]);
 // Remove the menu link before unpublishing its target; no published draft leak.
 const navRequests=[];
 const watchMenu=r=>navRequests.push([new URL(r.url()).pathname,r.method()]);
 page.on('request',watchMenu);
 assert.equal((await call('/alpha/menu',null,other)).status,403);
 assert.equal((await call('/alpha/menu')).status,403);
 await page.goto(origin+'/creator/alpha/menu');
 const menuList=page.locator('#site-library-inline'),menuDialog=page.locator('#site-library-dialog');
 const menuTable=menuList.getByRole('table',{name:'Menüpontok'});
 await menuTable.getByText('Külső & link',{exact:true}).waitFor();
 assert.equal(await page.locator('#adminSidebar nav a[aria-current="page"]').getAttribute('href'),'/creator/alpha/menu');
 await menuList.getByRole('button',{name:'Menü előnézete',exact:true}).click();
 await menuDialog.getByText('/alpha/kapcsolat-uj',{exact:true}).first().waitFor();
 await menuDialog.locator('#site-library-body').getByRole('button',{name:'Vissza a listához',exact:true}).click();
 assert.ok(!navRequests.some(([,method])=>method!=='GET'));
 await menuList.getByRole('button',{name:'+ Új menüpont',exact:true}).click();
 await menuDialog.getByLabel('Felirat (belső oldalnál opcionális)').fill('Új saját menüpont');
 await menuDialog.getByLabel(/^Típus/u).selectOption('external');
 await menuDialog.getByLabel('HTTPS cím',{exact:true}).fill('https://example.com/fixture');
 assert.ok(await menuDialog.evaluate(el=>{const box=el.getBoundingClientRect();return box.left>=0&&box.right<=innerWidth+1}));
 await menuDialog.getByRole('button',{name:'Hozzáadás a piszkozathoz',exact:true}).click();
 await menuTable.getByText('Új saját menüpont',{exact:true}).waitFor();
 assert.ok(await menuList.getByRole('button',{name:'Menü közzététele…'}).isDisabled());
 await menuList.getByRole('button',{name:'Piszkozat mentése',exact:true}).click();
 await menuList.getByText('Piszkozat mentve. Az éles menü nem módosult.',{exact:true}).waitFor();
 assert.equal((await nav()).draft.items.at(-1).label,'Új saját menüpont');
 assert.equal((await nav()).published.items.length,1);
 assert.deepEqual((await nav('bravo',other)).draft.items,[]);
 await menuList.getByRole('button',{name:'Menü közzététele…'}).click();
 assert.ok(!navRequests.some(([,method])=>method==='POST'));
 await menuDialog.getByRole('button',{name:'Közzététel megerősítése',exact:true}).click();
 await menuList.getByText('A szerver visszaigazolta a közzétételt.',{exact:true}).waitFor();
 assert.equal((await nav()).published.items.at(-1).label,'Új saját menüpont');
 assert.doesNotMatch(JSON.stringify((await nav('bravo',other)).published),/Új saját menüpont/);
 assert.ok(navRequests.some(([path,method])=>path==='/creator/alpha/navigation'&&method==='POST'));
 assert.ok(!navRequests.some(([path])=>path.startsWith('/api/admin/')));
 page.off('request',watchMenu);
 // Independent footer snapshots share the real menu UI and tenant guards.
 const footerCall=(slug,cookie,method='GET',body,source=origin)=>worker.fetch(new Request(origin+'/creator/'+slug+'/navigation?placement=footer',{method,headers:{Cookie:cookie,Origin:source,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})}),env,{});
 const footer=async(slug='alpha',cookie=token)=>{const response=await footerCall(slug,cookie);assert.equal(response.status,200,await response.clone().text());return (await response.json()).data;};
 const f0=await footer(),fOther=await footer('bravo',other),headerBefore=await nav();
 assert.deepEqual(f0.draft.items,[]);assert.deepEqual(fOther.published.items,[]);
 const footerIntent={expectedOwnerId:f0.ownerUserId,expectedSiteId:f0.siteId,expectedRevision:1};
 assert.equal((await footerCall('alpha',other,'PUT',{...footerIntent,tree})).status,403);
 assert.equal((await footerCall('alpha',token,'PUT',{...footerIntent,tree},'https://foreign.test')).status,403);
 assert.equal((await footerCall('alpha',token,'PUT',{...footerIntent,tree:{schemaVersion:1,items:[node('foreign-footer',foreignPage.id)]}})).status,409);
 assert.equal((await footerCall('alpha',token,'PUT',{...footerIntent,tree:{schemaVersion:1,items:[{...external,url:'javascript:alert(1)'}]}})).status,400);
 await menuList.getByRole('button',{name:'Lábléc',exact:true}).click();
 await menuList.getByRole('heading',{name:'Lábléc',exact:true}).waitFor();
 await menuList.getByRole('button',{name:'+ Új menüpont',exact:true}).click();
 await menuDialog.getByLabel('Felirat (belső oldalnál opcionális)').fill('Saját lábléc link');
 await menuDialog.getByLabel(/^Típus/u).selectOption('external');
 await menuDialog.getByLabel('HTTPS cím',{exact:true}).fill('https://example.com/footer');
 await menuDialog.getByRole('button',{name:'Hozzáadás a piszkozathoz',exact:true}).click();
 assert.ok(await menuList.getByRole('button',{name:'Fejléc',exact:true}).isDisabled());
 await menuList.getByRole('button',{name:'Menü előnézete',exact:true}).click();
 await menuDialog.getByText('Saját lábléc link',{exact:true}).waitFor();
 await menuDialog.locator('#site-library-body').getByRole('button',{name:'Vissza a listához',exact:true}).click();
 await menuList.getByRole('button',{name:'Piszkozat mentése',exact:true}).click();
 await menuList.getByText('Piszkozat mentve. Az éles menü nem módosult.',{exact:true}).waitFor();
 assert.equal((await footer()).draft.items[0].label,'Saját lábléc link');
 assert.deepEqual((await footer()).published.items,[]);
 assert.doesNotMatch(await (await visitor('alpha/kapcsolat-uj')).text(),/creator-published-footer/);
 assert.equal((await footerCall('alpha',token,'PUT',{...footerIntent,tree})).status,409);
 await menuList.getByRole('button',{name:'Menü közzététele…'}).click();
 await menuDialog.getByRole('button',{name:'Közzététel megerősítése',exact:true}).click();
 await menuList.getByText('A szerver visszaigazolta a közzétételt.',{exact:true}).waitFor();
 assert.deepEqual(await nav(),headerBefore);
 assert.deepEqual((await footer('bravo',other)).published.items,[]);
 assert.doesNotMatch(await (await visitor('bravo')).text(),/Saját lábléc link/);
 await page.goto(origin+'/alpha/kapcsolat-uj');
 await page.getByRole('navigation',{name:'Lábléc navigáció'}).getByRole('link',{name:'Saját lábléc link'}).waitFor();
 assert.equal(await page.getByRole('navigation',{name:'Lábléc navigáció'}).getByRole('link',{name:'Saját lábléc link'}).getAttribute('href'),'https://example.com/footer');
 for(const width of [320,390,1366]){await page.setViewportSize({width,height:844});assert.ok(await page.locator('#creator-published-footer').evaluate(el=>el.scrollWidth<=el.clientWidth));}
 const fCurrent=await footer();const fClear=await footerCall('alpha',token,'PUT',{...footerIntent,expectedRevision:fCurrent.revision,tree:{schemaVersion:1,items:[]}});
 assert.equal(fClear.status,200,await fClear.clone().text());
 assert.match(await (await visitor('alpha/kapcsolat-uj')).text(),/Saját lábléc link/);
 assert.equal((await footerCall('alpha',token,'POST',{...footerIntent,expectedRevision:fCurrent.revision+1,action:'publish'})).status,200);
 assert.doesNotMatch(await (await visitor('alpha/kapcsolat-uj')).text(),/creator-published-footer/);
 // Unpublish no live fixture page while a menu points at it.
 const currentNav=await nav();
 const clear=await navCall('alpha',token,'PUT',{...navIntent,expectedRevision:currentNav.revision,tree:{schemaVersion:1,items:[]}});
 assert.equal(clear.status,200,await clear.clone().text());
 const cleared=await clear.json();
 assert.equal((await navCall('alpha',token,'POST',{...navIntent,expectedRevision:cleared.data.revision,action:'publish'})).status,200);
 assert.deepEqual((await nav()).published.items,[]);
 await page.goto(origin+'/creator/alpha/editor?pageId='+copy);
 await heading.first().waitFor();
 await page.locator('.more-actions > summary').click();await persist('#unpublish');
 assert.equal((await visitor('alpha/kapcsolat-masolat')).status,404);
 assert.equal((await visitor('alpha/kapcsolat-uj')).status,404);
 await page.goto(origin+'/creator/alpha');
 // The shared SANCI-style directory preserves published Creator links and
 // the native Creator schedule never reads the canonical site's event feed.
 const agendaResult=await call('/alpha/pages',{slug:'adasrend',title:'Adásrend'},token);
 assert.equal(agendaResult.status,200,await agendaResult.clone().text());
 const agendaId=(await agendaResult.json()).data.id;
 await page.goto(origin+'/creator/alpha/editor?pageId='+agendaId);
 await heading.first().waitFor();
 await page.locator('.tool-rail [data-tab="elements"]').click();
 await page.locator('#elementList [data-palette-add-type="schedule"]').first().evaluate(el=>el.click());
 await page.locator('.inspector-tabs button').nth(1).click();
 await page.getByText('Nyilvános forrás · Europe/Budapest',{exact:true}).click();
 const scheduleMode=page.locator('#inspectorBody select').filter({has:page.locator('option[value="week"]')}).first();
 await scheduleMode.selectOption('week');
 const switchView=page.getByLabel('Látogatói váltás naptár és lista között',{exact:true});
 if(!await switchView.isChecked())await switchView.check();
 await persist('#publish');
 await page.goto(origin+'/creator/alpha/editor?pageId='+initial.id);
 await heading.first().waitFor();
 if(await page.locator('#publish').isEnabled())await persist('#publish');
 const menuRevision=(await nav()).revision;
 const parityMenu={schemaVersion:1,items:[node('home',initial.id),node('agenda',agendaId,[external])]};
 const menuSaved=await navCall('alpha',token,'PUT',{...navIntent,expectedRevision:menuRevision,tree:parityMenu});
 assert.equal(menuSaved.status,200,await menuSaved.clone().text());
 assert.equal((await navCall('alpha',token,'POST',{...navIntent,expectedRevision:(await menuSaved.json()).data.revision,action:'publish'})).status,200);
 const agendaRequests=[];
 const watchAgenda=req=>agendaRequests.push(new URL(req.url()).pathname);
 page.on('request',watchAgenda);
 await page.goto(origin+'/alpha/adasrend');
 const quick=page.getByRole('navigation',{name:'Gyorselérés'});
 const directory=page.getByRole('navigation',{name:'Oldalak és csatornák'});
 const control=page.locator('.creator-nav-more summary');
 await quick.getByRole('link',{name:'Adásrend'}).waitFor();
 assert.equal(await quick.getByRole('link',{name:'Adásrend'}).getAttribute('aria-current'),'page');
 await control.press('Enter');
 await directory.getByRole('link',{name:'Adásrend'}).waitFor();
 await directory.getByRole('link',{name:'Adásrend'}).press('Escape');
 assert.equal(await control.evaluate(el=>document.activeElement===el),true);
 await page.setViewportSize({width:390,height:844});
 await page.locator('.creator-nav-mobile').first().waitFor();
 assert.equal(await quick.isVisible(),false);
 await control.click();
 await directory.waitFor();
 assert.ok(await directory.evaluate(el=>el.getBoundingClientRect().right<=innerWidth));
 await page.locator('.creator-nav-brand').focus();
 await page.locator('.creator-nav-brand').press('Escape');
 assert.equal(await directory.isVisible(),false);
 const week=page.locator('.sanci-week-calendar');
 await week.waitFor();
 const monday=await week.getAttribute('data-schedule-week-start');
 await page.getByRole('button',{name:'Következő hét',exact:true}).click();
 await page.locator('.sanci-week-calendar:not([data-schedule-week-start="'+monday+'"])').waitFor();
 await page.getByRole('button',{name:'Lista',exact:true}).click();
 await page.locator('.sanci-week-calendar[data-schedule-display-view="list"]').waitFor();
 assert.equal(await week.getAttribute('data-schedule-week-state'),'empty');
 assert.ok(!agendaRequests.includes('/api/public/schedule'));
 page.off('request',watchAgenda);
 assert.doesNotMatch(await (await visitor('bravo')).text(),/creator-nav-directory/);
 const parityClear=await navCall('alpha',token,'PUT',{...navIntent,expectedRevision:(await nav()).revision,tree:{schemaVersion:1,items:[]}});
 assert.equal(parityClear.status,200,await parityClear.clone().text());
 assert.equal((await navCall('alpha',token,'POST',{...navIntent,expectedRevision:(await parityClear.json()).data.revision,action:'publish'})).status,200);
 await page.setViewportSize({width:1366,height:900});
 await page.goto(origin+'/creator/alpha/editor?pageId='+initial.id);
 await heading.first().waitFor();
 await page.locator('.more-actions > summary').click();await persist('#unpublish');
 await page.goto(origin+'/creator/alpha');
 const race=await Promise.all(['a','a'].map(slug=>call('/alpha/pages',{slug,title:'A'},token)));
 assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);
 for(let i=5;i<10;i++)assert.equal((await call('/alpha/pages',{slug:'extra-'+i,title:'Extra'},token)).status,200);
 assert.equal((await call('/alpha/pages',{slug:'too-many',title:'Extra'},token)).status,409);
 assert.equal((await (await call('/alpha/pages',null,token)).json()).data.length,10);
 assert.equal((await pageCall('alpha',token,'POST',{...await intent(child),sourcePageId:child,title:'Túl sok',slug:'tul-sok'})).status,409);
 assert.equal((await (await call('/bravo/pages',null,other)).json()).data.length,5,'Bravo owns the Editor-created draft in its own page list');
 const brandPut=(who,cookie,body,source=origin)=>worker.fetch(new Request(origin+'/creator/'+who+'/brand',{
  method:'PUT',headers:{Origin:source,Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(body)}),env,{});
 assert.equal((await brandPut('bravo',other,{name:'Nem saját kép',logoId:asset.id,revision:0})).status,409);
 assert.equal((await brandPut('alpha',other,{name:'Külső fiók',logoId:null,revision:0})).status,403);
 assert.equal((await brandPut('alpha',token,{name:'Külső eredet',logoId:null,revision:0},'https://foreign.test')).status,403);
 assert.equal((await call('/alpha/brand')).status,403);
 await page.goto(origin+'/creator/alpha/brand');
 await page.getByLabel('Megjelenő stúdiónév').fill('Alpha saját műsor');
 await page.getByLabel('Logó a saját Médiatárból').selectOption(asset.id);
 await page.getByRole('button',{name:'Arculat mentése',exact:true}).click();
 await page.getByText('Az admin arculata mentve.',{exact:true}).waitFor();
 assert.equal(await page.locator('#adminSidebar .admin-brand strong').textContent(),'Alpha saját műsor');
 await page.goto(origin+'/creator/alpha');
 await page.getByRole('heading',{name:'Alpha saját műsor',exact:true}).waitFor();
 await page.locator('#adminSidebar .admin-brand img').waitFor({state:'attached'});
 assert.equal(await page.locator('#adminSidebar .admin-brand img').getAttribute('src'),'/creator/alpha/media?id='+asset.id);
 const otherBrand=(await (await call('/bravo/session',null,other)).json()).data.branding;
 assert.match(otherBrand.name,/^bravo$/i);assert.equal(otherBrand.logoId,null);
 assert.equal((await brandPut('alpha',token,{name:'Régi verzió',logoId:null,revision:0})).status,409);
 assert.equal((await brandPut('alpha',token,{name:'Alpha Studio',logoId:null,revision:1})).status,200);
 await page.goto(origin+'/creator/alpha');
 await page.getByRole('heading',{name:'Alpha Studio',exact:true}).waitFor();
 // The same calendar and modal use only this account's private routes.
 const scheduleCall=(slug,cookie,suffix='schedule-data',method='GET',body,source=origin)=>worker.fetch(
  new Request(origin+'/creator/'+slug+'/'+suffix,{method,headers:{Cookie:cookie,Origin:source,'Content-Type':'application/json'},
   ...(body===undefined?{}:{body:JSON.stringify(body)})}),env,{});
 assert.equal((await scheduleCall('alpha',other,'schedule')).status,403);
 assert.equal((await scheduleCall('alpha','','schedule-data')).status,403);
 const scheduleRequests=[];
 const watchSchedule=r=>scheduleRequests.push(new URL(r.url()).pathname);
 page.on('request',watchSchedule);
 await page.locator('#adminSidebar nav a[href="/creator/alpha/schedule"]').waitFor({state:'attached'});
 await page.goto(origin+'/creator/alpha/schedule');
 await page.getByText('Az adásrend betöltve.',{exact:true}).waitFor();
 await page.locator('#calendar-list').click();
 assert.equal(await page.locator('#calendar-list').getAttribute('aria-pressed'),'true');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
 await page.getByRole('button',{name:'+ Új adás',exact:true}).click();
 await page.getByLabel('Cím',{exact:true}).fill('Alpha egyedi adás');
 await page.locator('input[name=startsAt]').fill('2031-06-05T19:00');
 await page.locator('#image-select').selectOption(asset.id);
 await page.locator('#save-event').click();
 await page.getByText('Az adás mentve.',{exact:true}).waitFor();
 const privateEvents=(await (await scheduleCall('alpha',token)).json()).data;
 assert.equal(privateEvents.length,1);
 const event=privateEvents[0];
 assert.equal(event.imageAssetId,asset.id);
 assert.equal(event.publicationState,'private');
 assert.equal(event.published,false);
 const ownSite=await DB.prepare("SELECT id FROM sites WHERE slug='alpha'").first();
 assert.deepEqual(await readPublicSchedule(DB,{siteId:ownSite.id,mode:'all'}),[]);
 assert.equal((await visitor('creator/alpha/published-media/'+asset.id)).status,404);
 assert.deepEqual((await (await scheduleCall('bravo',other)).json()).data,[]);
 const eventData={title:'Eltérő',platform:'Twitch',startsAt:'2031-06-05T20:00',status:'scheduled'};
 assert.equal((await scheduleCall('bravo',other,'schedule-data','PUT',{...eventData,id:event.id})).status,404);
 assert.equal((await scheduleCall('bravo',other,'schedule-data','DELETE',{id:event.id})).status,404);
 assert.equal((await scheduleCall('bravo',other,'schedule-artwork','PUT',{itemId:event.id,assetId:bravoAsset.id})).status,404);
 assert.equal((await scheduleCall('alpha',token,'schedule-artwork','PUT',{itemId:event.id,assetId:bravoAsset.id})).status,409);
 assert.equal((await scheduleCall('alpha',token,'schedule-data','POST',eventData,'https://foreign.test')).status,403);
 await page.getByText('Összes rögzített adás',{exact:true}).click();
 await page.locator('#items').getByRole('button',{name:'Szerkesztés',exact:true}).click();
 await page.getByLabel('Cím',{exact:true}).fill('Alpha módosított adás');
 await page.locator('#save-event').click();
 await page.getByText('Az adás mentve.',{exact:true}).waitFor();
 assert.equal((await (await scheduleCall('alpha',token)).json()).data[0].title,'Alpha módosított adás');
 const previewSchedule=(slug,cookie,query='mode=all')=>worker.fetch(new Request(origin+'/creator/'+slug+'/editor-schedule?'+query,{headers:{Cookie:cookie}}),env,{});
 const alphaSchedule=await previewSchedule('alpha',token);
 assert.equal(alphaSchedule.status,200);
 assert.match(alphaSchedule.headers.get('cache-control'),/no-store/);
 assert.equal((await alphaSchedule.json()).data[0].title,'Alpha módosított adás');
 assert.deepEqual((await (await previewSchedule('bravo',other)).json()).data,[]);
 assert.equal((await previewSchedule('alpha',other)).status,403);
 assert.equal((await previewSchedule('alpha','')).status,403);
 assert.equal((await previewSchedule('alpha',token,'mode=all&siteId=site-default')).status,400);
 const publicCalendar=slug=>call('/'+slug+'/published-schedule?mode=all');
 assert.deepEqual((await (await publicCalendar('alpha')).json()).data,[]);
 const changePublication=(cookie,publish)=>scheduleCall('alpha',cookie,'schedule-publication','PUT',{id:event.id,publish});
 assert.equal((await changePublication(other,true)).status,403);
 assert.equal((await changePublication(token,true)).status,200);
 assert.equal((await (await scheduleCall('alpha',token)).json()).data[0].publicationState,'published');
 const snapshot=(await (await publicCalendar('alpha')).json()).data;
 assert.equal(snapshot[0].title,'Alpha módosított adás');
 assert.equal(snapshot[0].notes,'');
 assert.equal(snapshot[0].imageAssetId,null);
 assert.deepEqual((await (await publicCalendar('bravo')).json()).data,[]);
 assert.equal((await scheduleCall('alpha',token,'schedule-data','PUT',{...eventData,id:event.id,title:'Privát módosítás'})).status,200);
 assert.deepEqual((await (await publicCalendar('alpha')).json()).data,snapshot);
 const modified=(await (await scheduleCall('alpha',token)).json()).data[0];
 assert.equal(modified.publicationState,'modified');
 assert.equal(modified.published,true);
 assert.equal((await changePublication(other,false)).status,403);
 assert.deepEqual((await (await publicCalendar('alpha')).json()).data,snapshot);
 assert.equal((await changePublication(token,true)).status,200);
 assert.equal((await (await publicCalendar('alpha')).json()).data[0].title,'Privát módosítás');
 assert.equal((await (await scheduleCall('alpha',token)).json()).data[0].publicationState,'published');
 assert.equal((await changePublication(token,false)).status,200);
 assert.equal((await (await scheduleCall('alpha',token)).json()).data[0].publicationState,'private');
 assert.deepEqual((await (await publicCalendar('alpha')).json()).data,[]);
 assert.equal((await scheduleCall('alpha',token,'schedule-data','PUT',{...eventData,id:event.id,title:'Alpha módosított adás'})).status,200);

 const priorDraft=await DB.prepare('SELECT content_json FROM pages WHERE id=? AND site_id=?').bind(initial.id,ownSite.id).first();
 const previewDocument=JSON.parse(priorDraft.content_json);
 const calendarPage=previewDocument.pages[initial.id];
 const calendarNode=createNode('schedule',{parentId:calendarPage.rootId,props:{schedule:{mode:'all'}}});
 calendarPage.nodes[calendarNode.id]=calendarNode;
 calendarPage.nodes[calendarPage.rootId].children.push(calendarNode.id);
 await DB.prepare('UPDATE pages SET content_json=? WHERE id=? AND site_id=?').bind(JSON.stringify(previewDocument),initial.id,ownSite.id).run();
 try{
  const path='/creator/alpha/preview?pageId='+encodeURIComponent(initial.id);
  const previewResponse=await page.goto(origin+path);
  const previewConnect=previewResponse.headers()['content-security-policy'].split(';').map(directive=>directive.trim()).find(directive=>directive.startsWith('connect-src '));
  assert.equal(previewConnect,'connect-src https://platform.test/assets/ https://platform.test/creator/alpha/editor-schedule https://platform.test/creator/alpha/media','only local renderer assets and same-tenant schedule/media are permitted');
  assert.doesNotMatch(previewConnect,/\*|\/creator\/bravo\/|\/api\//,'no wildcard, other tenant, or default-site API source');
  const calendar=page.locator('.visual-schedule');
  await calendar.getByText('Alpha módosított adás',{exact:true}).waitFor();
  assert.equal(await calendar.locator('img').getAttribute('src'),'/creator/alpha/media?id='+asset.id);
  assert.equal((await call('/alpha/preview?pageId='+encodeURIComponent(initial.id),null,other)).status,403);
 }finally{
  await DB.prepare('UPDATE pages SET content_json=? WHERE id=? AND site_id=?').bind(priorDraft.content_json,initial.id,ownSite.id).run();
 }
 // Publish again so the real Worker deletion has a publication sidecar to remove.
 assert.equal((await changePublication(token,true)).status,200);
 const snapshotKey='schedule-publication:'+ownSite.id+':'+event.id;
 assert.ok(await DB.prepare('SELECT key FROM site_settings WHERE key=?').bind(snapshotKey).first());
 await page.goto(origin+'/creator/alpha/schedule');
 if(!await page.locator('#items').isVisible())await page.getByText('Összes rögzített adás',{exact:true}).click();
 await page.locator('#items').getByRole('button',{name:'Törlés',exact:true}).click();
 await page.getByText('Az adás törölve. A médiatárban tárolt kép megmaradt.',{exact:true}).waitFor();
 assert.deepEqual((await (await scheduleCall('alpha',token)).json()).data,[]);
 assert.deepEqual((await (await publicCalendar('alpha')).json()).data,[]);
 assert.equal(await DB.prepare('SELECT key FROM site_settings WHERE key=?').bind(snapshotKey).first(),null);
 assert.equal(await DB.prepare('SELECT key FROM site_settings WHERE key=?').bind('schedule-artwork:'+ownSite.id+':'+event.id).first(),null);
 assert.equal((await call('/alpha/media?id='+asset.id,null,token)).status,200);
 assert.ok(scheduleRequests.includes('/creator/alpha/schedule-data')&&scheduleRequests.includes('/creator/alpha/schedule-artwork'));
 assert.ok(!scheduleRequests.some(path=>path.startsWith('/api/admin/')),JSON.stringify(scheduleRequests));
 page.off('request',watchSchedule);
 await page.goto(origin+'/creator/alpha');
 // The independent V3 catalog and release review must stay in the
 // selected workspace, including preview URLs and personal saved views.
 const catalogPeer=await browser.newPage({viewport:{width:1366,height:900}});
 await catalogPeer.context().addCookies([{name:'__Host-creator',value:other.slice('__Host-creator='.length),url:origin,secure:true,httpOnly:true,sameSite:'Strict'}]);
 await catalogPeer.route('**/*',async route=>{
  const r=route.request();
  assert.equal(new URL(r.url()).origin,origin);
  const res=/^\/(editor-v2|assets)\//.test(new URL(r.url()).pathname)?await env.ASSETS.fetch(r.url()):await worker.fetch(new Request(r.url(),{method:r.method(),headers:await r.allHeaders(),body:r.postDataBuffer()}),env,{});
  await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
 });
 const catalogRequests=[];
 const watchCatalog=r=>catalogRequests.push(new URL(r.url()).pathname);
 page.on('request',watchCatalog);catalogPeer.on('request',watchCatalog);
 assert.equal((await call('/alpha/page-catalog',null,other)).status,403);
 assert.equal((await call('/alpha/releases')).status,403);
 await page.goto(origin+'/creator/alpha/page-catalog');
 await page.locator('#pages-rows').getByText('Kezdőlap',{exact:true}).waitFor();
 await page.locator('#page-views-open').click();
 await page.locator('#page-view-name').fill('Alpha saját oldallista');
 await page.locator('#page-view-save').click();
 await page.getByText('Saját nézet mentve.',{exact:true}).waitFor();
 await page.locator('#page-views-close').click();
 const homeRow=page.locator('#pages-rows tr').filter({hasText:'Kezdőlap'});
 await homeRow.getByText('További műveletek',{exact:true}).click();
 await homeRow.getByRole('button',{name:'Adatok szerkesztése: Kezdőlap',exact:true}).click();
 assert.equal(await page.locator('#page-action-slug').evaluate(el=>el.readOnly),true);
 await page.locator('#page-action-name').fill('Alpha katalóguspróba');
 await page.locator('#page-action-submit').click();
 await page.locator('#pages-rows').getByText('Alpha katalóguspróba',{exact:true}).waitFor();
 await catalogPeer.goto(origin+'/creator/bravo/page-catalog');
 await catalogPeer.locator('#pages-rows').getByText('Kezdőlap',{exact:true}).waitFor();
 assert.equal(await catalogPeer.locator('#pages-rows').getByText('Alpha katalóguspróba',{exact:true}).count(),0);
 await catalogPeer.locator('#page-views-open').click();
 await catalogPeer.getByText('0 mentett nézet az öt lehetségesből.',{exact:true}).waitFor();
 await page.goto(origin+'/creator/alpha/releases');
 await page.getByRole('heading',{name:'Előnézet és kiadások',exact:true}).waitFor();
 await page.getByRole('button',{name:'Kiadás áttekintése: Alpha katalóguspróba',exact:true}).click();
 const previewHref=await page.locator('#release-review').getByRole('link',{name:/Mentett előnézet/}).getAttribute('href');
 assert.match(previewHref,/^\/creator\/alpha\/preview\?pageId=/);
 assert.equal((await visitor('alpha')).status,404);
 assert.ok(catalogRequests.includes('/creator/alpha/page-management')&&catalogRequests.includes('/creator/bravo/page-management'));
 assert.ok(!catalogRequests.some(path=>path.startsWith('/api/admin/')),JSON.stringify(catalogRequests));
 page.off('request',watchCatalog);catalogPeer.off('request',watchCatalog);
 const libraryRequests=[];
 const watchLibrary=r=>libraryRequests.push(new URL(r.url()).pathname);
 page.on('request',watchLibrary);catalogPeer.on('request',watchLibrary);
 assert.equal((await call('/alpha/library',null,other)).status,403);
 assert.equal((await call('/alpha/media?usage='+asset.id,null,token)).status,200);
 assert.equal((await call('/bravo/media?usage='+asset.id,null,other)).status,404);
 await page.goto(origin+'/creator/alpha/library');
 const firstTile=page.locator('#gallery article').filter({hasText:'alpha.png'});
 await firstTile.waitFor();
 assert.equal(await firstTile.locator('a').first().getAttribute('href'),'/creator/alpha/media?id='+asset.id);
 assert.equal(await page.locator('#mediaRetentionPanel, #mediaIntegrityPanel').count(),0);
 await firstTile.getByRole('button',{name:'Használati helyek',exact:true}).click();
 await page.locator('dialog.v3-media-usage-dialog[open] .media-usage').getByText(/Piszkozat|Korábbi verzió/).first().waitFor();
 await page.locator('dialog.v3-media-usage-dialog[open]').getByRole('button',{name:'Bezárás',exact:true}).click();
 await firstTile.getByRole('textbox',{name:'alpha.png leírása'}).fill('V3 saját képleírás');
 await firstTile.getByRole('button',{name:'Leírás mentése',exact:true}).click();
 await firstTile.getByText('Mentve',{exact:true}).waitFor();
 await page.locator('#mediaSavedViews input').fill('Alpha saját média');
 await page.locator('[data-media-view-save]').click();
 await page.getByText('A nézet mentve.',{exact:false}).waitFor();
 await page.getByRole('tab',{name:/Feltöltés/}).click();
 await page.locator('#imageInput').setInputFiles({name:'v3-upload.png',mimeType:'image/png',buffer:Buffer.concat([png,Buffer.from([3])])});
 await page.locator('#uploadButton').click();
 await page.getByText('A médiafájl sikeresen bekerült a privát médiatárba.',{exact:true}).waitFor();
 await page.getByRole('tab',{name:/Médiatár/}).click();
 const newTile=page.locator('#gallery article').filter({hasText:'v3-upload.png'});
 await newTile.getByRole('button',{name:'Médiafájl archiválása',exact:true}).click();
 await newTile.getByRole('button',{name:'Archiválás megerősítése',exact:true}).click();
 await newTile.waitFor({state:'detached'});
 await page.locator('#mediaState').selectOption('archived');
 await newTile.getByRole('button',{name:'Médiafájl visszaállítása',exact:true}).click();
 await newTile.waitFor({state:'detached'});
 await page.locator('#mediaState').selectOption('active');
 await newTile.waitFor();
 await catalogPeer.goto(origin+'/creator/bravo/library');
 await catalogPeer.locator('#gallery article').first().waitFor();
 assert.equal(await catalogPeer.locator('#gallery article').filter({hasText:'v3-upload.png'}).count(),0);
 await catalogPeer.getByText('Nevezd el és mentsd el a jelenlegi szűrőket.',{exact:true}).waitFor();
 assert.ok(libraryRequests.includes('/creator/alpha/media')&&libraryRequests.includes('/creator/bravo/media'));
 assert.ok(!libraryRequests.some(path=>path.startsWith('/api/admin/')),JSON.stringify(libraryRequests));
 page.off('request',watchLibrary);catalogPeer.off('request',watchLibrary);
 const templateRequests=[];
 const watchTemplates=r=>templateRequests.push([new URL(r.url()).pathname,r.method()]);
 page.on('request',watchTemplates);catalogPeer.on('request',watchTemplates);
 assert.equal((await call('/alpha/templates',null,other)).status,403);
 assert.equal((await call('/alpha/templates')).status,403);
 const sourceBefore=await DB.prepare('SELECT content_json,is_published FROM pages WHERE id=? AND site_id=?').bind(child,ownSiteId).first();
 await page.goto(origin+'/creator/alpha/templates');
 const templateInline=page.locator('#site-library-inline'),templateModal=page.locator('#site-library-dialog');
 const templateTable=templateInline.getByRole('table',{name:'Sablonkönyvtár'});
 async function templateAction(currentName,action,nextName){
   const row=templateTable.locator('tbody tr').filter({has:page.getByText(currentName,{exact:true})});
   await row.getByText('Műveletek',{exact:true}).click();
   await row.getByRole('button',{name:action,exact:true}).click();
   if(nextName)await templateModal.getByLabel('Név',{exact:true}).fill(nextName);
   await templateModal.getByRole('button',{name:'Megerősítés',exact:true}).click();
   await templateInline.getByText('A szerver visszaigazolta a műveletet.',{exact:true}).waitFor();
 }
 await templateTable.getByText('Alpha saját sablon',{exact:true}).waitFor();
 assert.equal(await page.locator('#adminSidebar nav a[aria-current="page"]').getAttribute('href'),'/creator/alpha/templates');
 await templateAction('Alpha saját sablon','Átnevezés…','Alpha külön sablon');
 await templateAction('Alpha külön sablon','Privát másolat…','Alpha privát másolat');
 await templateAction('Alpha külön sablon','Megosztott másolat…','Alpha webhelyi másolat');
 const renamedResponse=await templateCall('alpha',token,'GET',undefined,'?'+new URLSearchParams({expectedOwnerId:ownUser,expectedSiteId:ownSiteId}));
 assert.equal(renamedResponse.status,200,await renamedResponse.clone().text());
 const renamed=(await renamedResponse.json()).data.items;
 assert.equal(renamed.find(x=>x.id===templateData.id).visibilityScope,'user');
 assert.equal(renamed.find(x=>x.name==='Alpha webhelyi másolat').visibilityScope,'site');
 await templateAction('Alpha privát másolat','Archiválás…');
 assert.equal(await templateTable.getByText('Alpha privát másolat',{exact:true}).count(),0);
 await templateInline.getByRole('button',{name:'Archívum',exact:true}).click();
 await templateAction('Alpha privát másolat','Visszaállítás…');
 await templateInline.getByRole('button',{name:'Aktív sablonok',exact:true}).click();
 await templateTable.getByText('Alpha privát másolat',{exact:true}).waitFor();
 assert.deepEqual(await DB.prepare('SELECT content_json,is_published FROM pages WHERE id=? AND site_id=?').bind(child,ownSiteId).first(),sourceBefore);
 await catalogPeer.goto(origin+'/creator/bravo/templates');
 await catalogPeer.locator('#site-library-status').getByText('Betöltve.',{exact:true}).waitFor();
 assert.equal(await catalogPeer.getByText(/Alpha (külön sablon|privát másolat|webhelyi másolat)/).count(),0);
 assert.ok(templateRequests.some(([path,method])=>path==='/creator/alpha/editor-templates'&&method==='POST'));
 assert.ok(!templateRequests.some(([path])=>path.startsWith('/api/admin/')));
 page.off('request',watchTemplates);await catalogPeer.close();
 await page.goto(origin+'/creator/alpha');
 const bucket=env.MEDIA;
 env.MEDIA={async put(...args){
  const stored=await bucket.put(...args);
  await DB.prepare("UPDATE site_memberships SET status='revoked' WHERE site_id=(SELECT id FROM sites WHERE slug='bravo')").run();
  return stored;
 },delete:key=>bucket.delete(key)};
 assert.equal((await sendImage('revoked.png',Buffer.concat([png,Buffer.from([1])]))).status,403);
 env.MEDIA=bucket;
 assert.equal((await DB.prepare("SELECT count(*) n FROM media WHERE original_name='revoked.png'").first()).n,0);
 assert.equal((await call('/bravo/media',null,other)).status,403);
 assert.equal((await call('/bravo/ui-preferences',null,other)).status,403);
 assert.equal((await pageCall('bravo',other)).status,403);
 assert.equal((await navCall('bravo',other)).status,403);
 assert.equal((await assetPatch('bravo',other,bravoAsset.id,{altText:'Visszavont'})).status,403);
 assert.equal((await call('/bravo',null,other)).status,403);
 assert.equal((await call('/bravo/starter',initial,other)).status,403);
 await page.getByRole('button',{name:'Kilépés'}).click();
 await page.waitForURL(origin+'/admin/login');
 assert.equal((await call('/alpha',null,token)).status,403);
 assert.equal((await revisit(token)).headers.get('location'),origin+'/admin/login');
 await page.locator('[name=slug]').fill('Alpha@Example.com');
 await page.locator('[name=password]').fill(pw);
 await page.getByRole('button').click();
 await page.getByRole('heading',{name:'Alpha Studio'}).waitFor();
 // A single atomic registration wins even with two different handles.
 env.CREATOR_SIGNUP_LIMIT='5';
 const attempts=await Promise.all(['charlie','delta'].map((slug,i)=>call('/register',{...payload(slug),email:i?' SHARED@example.com ':'shared@example.com'})));
 assert.deepEqual(attempts.map(r=>r.status).sort(),[200,409]);
 assert.equal((await DB.prepare("SELECT count(*) n FROM sites WHERE slug IN ('charlie','delta')").first()).n,1);
 // Exercise the existing principal without creating a second Creator identity.
 await DB.prepare(`INSERT INTO users(id,email,display_name,role,is_active,password_hash,password_salt)
 SELECT 'original','primary@example.com','Owner','admin',1,password_hash,password_salt FROM users WHERE email='alpha@example.com'`).run();
 await DB.prepare("INSERT INTO site_memberships(site_id,user_id,role,status) VALUES('site-default','original','admin','active')").run();
 env.PLATFORM_OWNER_BINDING=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('platform-owner/v1:original'))).toString('base64');
 env.PLATFORM_OWNER_ORIGIN=origin;
 assert.equal((await call('/register',{...payload('different'),email:'Primary@EXAMPLE.COM'})).status,409);
 for(const id of ['primary@example.com','SANCI9517']){
  const admin=await call('/login',credentials(id),token);
  assert.equal(admin.status,200);
  assert.equal((await admin.json()).data.admin,true);
  assert.match(admin.headers.get('set-cookie'),/sanci9517_session=/);
  const adminCookie=admin.headers.get('Set-Cookie').split(';')[0];
  assert.equal((await call('/register',payload('extra'),adminCookie)).status,409);
  const switched=await call('/login',credentials('alpha'),adminCookie);
  assert.equal(switched.status,200);
  assert.match(switched.headers.get('Set-Cookie'),/sanci9517_session=;/);
  assert.match(admin.headers.get('set-cookie'),/__Host-creator=;/);
 }
 assert.equal((await call('/login',{...credentials('sanci9517'),password:crypto.randomUUID()})).status,403);
 // The HTML form binds to the exact visiting session, even after an
 // account switch in another tab. Only random, in-memory fixture passwords.
 const bindingOf=async response=>{
  assert.equal(response.status,200);
  assert.match(response.headers.get('cache-control'),/no-store/);
  const html=await response.text();
  assert.ok(!html.includes(pw));
  return html.match(/binding:'([A-Za-z0-9_-]{43})'/)[1];
 };
 const cookieOf=res=>res.headers.get('set-cookie').split(';')[0];
 const device=cookieOf(await call('/login',credentials('alpha')));
 const security='/alpha/security';
 const binding=await bindingOf(await call(security,null,device));
 const action={binding,action:'others',current:pw};
 const account=(cookie,body)=>worker.fetch(new Request(origin+'/admin/security',{method:body?'POST':'GET',
  headers:{Origin:origin,Cookie:cookie,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined}),env,{});
 const primary=cookieOf(await call('/login',credentials('sanci9517')));
 const primaryBinding=await bindingOf(await account(primary));
 assert.equal((await account(device)).status,403);
 assert.equal((await account(primary,action)).status,403);
 assert.equal((await call('/bravo/security',null,other)).status,403);
 assert.equal((await call(security,action,other)).status,403);
 assert.equal((await call(security,action,primary)).status,403);
 assert.equal((await call(security,action,device,'https://foreign.test')).status,403);
 assert.equal((await call(security,{...action,current:crypto.randomUUID()},device)).status,403);
 assert.equal((await call(security,{...action,userId:'original'},device)).status,403);
 const next=crypto.randomUUID();
 const change={...action,action:'change',next};
 assert.equal((await call(security,{...change,next:pw},device)).status,400);
 await DB.prepare("CREATE TRIGGER stop_password BEFORE UPDATE OF password_hash ON users BEGIN SELECT RAISE(ABORT,'rollback'); END").run();
 assert.equal((await call(security,change,device)).status,503);
 assert.equal((await DB.prepare("SELECT count(*) n FROM audit_log WHERE action='auth.password.changed'").first()).n,0);
 await DB.prepare('DROP TRIGGER stop_password').run();
 await page.locator('#adminSidebar nav a[href="/creator/alpha/security"]').waitFor({state:'attached'});
 assert.ok(await page.locator('#creator-security-fallback').isHidden());
 assert.equal(await page.getByRole('link',{name:'Fiókbiztonság',exact:true}).count(),1);
 await page.getByRole('link',{name:'Fiókbiztonság',exact:true}).click();
 await page.waitForURL(origin+'/creator/alpha/security');
 const currentField=page.locator('[name=current]');
 await currentField.fill(pw);
 await page.locator('#others').click();
 await page.getByText('A többi munkamenetedet lezártuk.').waitFor();
 assert.equal((await call('/alpha',null,device)).status,403);
 assert.equal((await call(security,action,device)).status,403);
 assert.equal((await account(primary)).status,200);
 const liveCookie=(await page.context().cookies()).find(c=>c.name==='__Host-creator');
 const live=liveCookie.name+'='+liveCookie.value;
 assert.equal((await call(security,change,live)).status,403);
 await currentField.fill(pw);
 await page.locator('[name=next]').fill(next);
 await page.locator('[name=repeat]').fill(crypto.randomUUID());
 await page.locator('button[type=submit]').click();
 await page.getByText('Az új jelszavak nem egyeznek.').waitFor();
 await page.locator('[name=repeat]').fill(next);
 await page.locator('button[type=submit]').click();
 await page.waitForURL(origin+'/admin/login#password-changed');
 assert.equal((await call('/alpha',null,live)).status,403);
 assert.equal((await call('/login',credentials('alpha'))).status,403);
 const after=cookieOf(await call('/login',{...credentials('alpha@example.com'),password:next}));
 assert.equal((await call('/alpha',null,after)).status,200);
 const adminChange={...change,binding:primaryBinding};
 const simultaneous=await Promise.all([account(primary,adminChange),account(primary,{...adminChange,next:crypto.randomUUID()})]);
 assert.deepEqual(simultaneous.map(r=>r.status).sort(),[200,403]);
 assert.equal((await account(primary)).status,403);
 assert.equal((await call('/login',credentials('sanci9517'))).status,403);
 assert.equal((await call('/alpha',null,after)).status,200);
 const audit=(await DB.prepare("SELECT metadata_json FROM audit_log WHERE action='auth.password.changed'").all()).results;
 assert.equal(audit.length,2);
 for(const entry of audit)assert.deepEqual(Object.keys(JSON.parse(entry.metadata_json)),['siteId']);
 await DB.prepare("UPDATE site_memberships SET status='revoked' WHERE user_id='original'").run();
 assert.equal((await call('/login',credentials('sanci9517'))).status,403);
 const mailbox=crypto.randomUUID().replaceAll('-','');
 const aliases=[mailbox+'@gmail.com',mailbox.slice(0,5)+'.'+mailbox.slice(5)+'+tag@googlemail.com'];
 const gmail=await Promise.all(aliases.map((email,i)=>call('/register',{...payload('creator'+i),email})));
 assert.deepEqual(gmail.map(r=>r.status).sort(),[200,409]);
 assert.ok(fake.mock.callCount()>0);
});

test('DSN-003 read-only Brand Kit dependencies in actual authorized primary and Creator routes',{timeout:120000},async t=>{
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'',d1Databases:{DB:'token-usage-local'}}));let browser;
 t.after(async()=>{if(browser)await browser.close();await mf.dispose();});const DB=await mf.getD1Database('DB');
 const schema=JSON.parse(readFileSync('docs/evidence/d1-ledger-postflight-2026-11-21.json')).result[0].results;
 for(const kind of ['table','index','trigger','view'])for(const row of schema.filter(x=>x.type===kind&&!x.name.startsWith('_cf_')))await DB.prepare(row.sql).run();
 for(const migration of ['0034_editor_components_site_registry.sql','0066_editor_site_template_library.sql','0073_editor_component_revision_history.sql','0075_admin_ui_preferences.sql']){
  const source=readFileSync('scripts/pending/'+migration,'utf8').split('\n').filter(line=>!line.trimStart().startsWith('--')).join('\n');for(const sql of source.split(/\n(?=(?:CREATE|ALTER)\s)/).map(s=>s.trim()).filter(Boolean))await DB.prepare(sql).run();await DB.prepare('INSERT OR IGNORE INTO d1_migrations(name) VALUES(?)').bind(migration).run();
 }
 const {hashSessionToken,hashTenantSessionToken,generateTenantSessionToken}=await import('../../src/core/auth/session.ts');const {tokenReference}=await import('../../public/editor-v2/core/design-tokens.js');
 const origin='https://platform.test',primaryToken='primary-fixture-token',peerToken=generateTenantSessionToken(),peerSite='creator_tokens_peer';
 const env={DB,ASSETS:{async fetch(req){const path=new URL(typeof req==='string'?req:req.url).pathname;if(!/^\/(assets\/|editor-v2\/|admin-(?:design|login)\.html$|admin-design-system\.css$|admin-shell\.(?:js|css)$)/.test(path)||!existsSync('public'+path))return new Response('Not found',{status:404});return new Response(readFileSync('public'+path),{headers:{'Content-Type':path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':'text/html'}})}},SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',SITE_HOST_BINDINGS:JSON.stringify({'platform.test':'site-default'}),CREATOR_SIGNUP_ORIGIN:origin,CREATOR_TURNSTILE_KEY:'fixture',CREATOR_TURNSTILE_SECRET:'fixture-secret',CREATOR_SIGNUP_LIMIT:'3'};
 await DB.prepare("INSERT INTO sites(id,slug,name) VALUES('site-default','first','First'),(?, 'tokenpeer','Peer')").bind(peerSite).run();
 await DB.prepare("INSERT INTO site_domains(hostname,site_id,status,verified_at,verification_method) VALUES('platform.test','site-default','verified',CURRENT_TIMESTAMP,'fixture')").run();
 await DB.prepare("INSERT INTO users(id,email,display_name,role) VALUES('primary-token-admin','primary@test.example','Primary','admin'),('peer-token-admin','peer@test.example','Peer','admin')").run();
 await DB.prepare("INSERT INTO site_memberships(site_id,user_id,role) VALUES('site-default','primary-token-admin','admin'),(?,'peer-token-admin','admin')").bind(peerSite).run();
 await DB.prepare("INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json) VALUES('peer-registration','peer-token-admin','creator.register','site',?,'{}')").bind(peerSite).run();
 await DB.prepare("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES('primary-session','primary-token-admin',?,'2999-01-01T00:00:00Z'),('peer-session','peer-token-admin',?,'2999-01-01T00:00:00Z')").bind(await hashSessionToken(primaryToken),await hashTenantSessionToken(peerToken,peerSite,new Request(origin))).run();
 for(const [site,id,title] of [['site-default','primary-token-page','Primary dependency'],[peerSite,'peer-token-page','Peer dependency']]){
  const page=createPage({id,name:title,slug:id});const node=createNode('heading',{id:id+'-heading',parentId:page.rootId,props:{text:'sensitive fixture body not projected'},style:{color:tokenReference('colors.primary')}});page.nodes[node.id]=node;page.nodes[page.rootId].children=[node.id];node.responsive.mobile.color=tokenReference('colors.primary');const doc=createDocument(page);doc.siteId=site;const serialized=JSON.stringify(doc);
  await DB.prepare('INSERT INTO pages(id,slug,title,content_json,is_published,site_id) VALUES(?,?,?,?,0,?)').bind(id,id,title,serialized,site).run();await DB.prepare('INSERT INTO editor_revisions(id,page_id,version,document_json) VALUES(?,?,1,?)').bind(id+'-r1',id,serialized).run();
 }
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 const context=async cookie=>{const c=await browser.newContext({viewport:{width:1366,height:900}});await c.addCookies([{...cookie,url:origin,secure:true,httpOnly:true}]);await c.route('**/*',async r=>{const req=r.request();assert.equal(new URL(req.url()).origin,origin);const result=/^\/(assets|editor-v2)\//.test(new URL(req.url()).pathname)?await env.ASSETS.fetch(req.url()):await worker.fetch(new Request(req.url(),{method:req.method(),headers:await req.allHeaders(),body:req.postDataBuffer()}),env,{});await r.fulfill({status:result.status,headers:Object.fromEntries(result.headers),body:Buffer.from(await result.arrayBuffer())});});return c;};
 const primary=await context({name:'sanci9517_session',value:primaryToken}),peer=await context({name:'__Host-creator',value:'tokenpeer:'+peerToken});
 const primaryPage=await primary.newPage(),peerPage=await peer.newPage();
 for(const [p,path,own,other] of [[primaryPage,'/admin/design','Primary dependency','Peer dependency'],[peerPage,'/creator/tokenpeer/design','Peer dependency','Primary dependency']]){
  p.setDefaultTimeout(15000);assert.equal((await p.goto(origin+path)).status(),200);await p.getByText('Betöltve · 0. változat').waitFor();
  const open=p.getByRole('button',{name:'Márkaszín felhasználási helyei'});const usageReply=p.waitForResponse(r=>new URL(r.url()).searchParams.has('usage'));await open.click();const reply=await usageReply;assert.equal(reply.status(),200,await reply.text());const dialog=p.locator('#brand-usage-dialog');await p.waitForFunction(()=>document.querySelector('#brand-usage-status').textContent!=='Mentett hivatkozások ellenőrzése…');assert.match(await dialog.locator('#brand-usage-status').innerText(),/2 mentett hivatkozás/,path);assert.equal(await dialog.locator('#brand-usage-list li').count(),2);assert.ok((await dialog.innerText()).includes(own));assert.ok(!(await dialog.innerText()).includes(other));assert.ok(!(await dialog.innerText()).includes('sensitive fixture body'));assert.ok((await dialog.innerText()).includes('responsive.mobile.color'));
  for(const theme of ['light','dark'])for(const width of [320,390,1366]){await p.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);await p.setViewportSize({width,height:800});await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));const bounds=await dialog.evaluate(el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,clientWidth:el.clientWidth,scrollWidth:el.scrollWidth,innerWidth,innerHeight}});assert.ok(bounds.left>=0&&bounds.right<=bounds.innerWidth&&bounds.top>=0&&bounds.bottom<=bounds.innerHeight&&bounds.scrollWidth<=bounds.clientWidth+1,'bounded modal at '+width+' '+JSON.stringify(bounds));}
  await p.keyboard.press('Escape');assert.equal(await dialog.isVisible(),false);assert.equal(await open.evaluate(el=>document.activeElement===el),true);assert.equal(await dialog.locator('#brand-usage-list li').count(),0);
 }
 const forbidden=await primaryPage.evaluate(async()=>{const r=await fetch('/creator/tokenpeer/presentation?usage=colors.primary&expectedRevision=0&expectedOwnerId=peer-token-admin&expectedSiteId=creator_tokens_peer');return {status:r.status,text:await r.text()}});assert.equal(forbidden.status,403);assert.doesNotMatch(forbidden.text,/Peer dependency/);
 // Revoke the peer's exact session while the dialog is closed. A new review
 // must not show the previous sample and cannot return another tenant's rows.
 await DB.prepare("DELETE FROM sessions WHERE id='peer-session'").run();await peerPage.getByRole('button',{name:'Márkaszín felhasználási helyei'}).click();await peerPage.locator('#brand-usage-status').getByText(/munkamenetet nem sikerült igazolni/).waitFor();assert.equal(await peerPage.locator('#brand-usage-list li').count(),0);
 assert.equal((await DB.prepare('SELECT COUNT(*) n FROM editor_revisions').first()).n,2);assert.equal((await DB.prepare('SELECT COUNT(*) n FROM audit_log').first()).n,1);assert.equal((await DB.prepare('SELECT COUNT(*) n FROM site_scoped_settings').first()).n,0,'no design writes');
});

test('local explicitly enabled authored scope actual two authenticated Editor shells and own live visitor snapshots',{timeout:420000},async t=>{
 const mode=process.env.YOUFREELY_LOCAL_AUTHORED_FIXTURE;if(!['1','freeze'].includes(mode))return t.skip('isolated fixture only, production remains OFF');const frozen=mode==='freeze',{AUTHORED_BREAKPOINTS_READY,AUTHORED_BREAKPOINTS_READ_READY}=await import('../../src/core/authored-breakpoint-security.ts');assert.equal(AUTHORED_BREAKPOINTS_READY,!frozen);assert.equal(AUTHORED_BREAKPOINTS_READ_READY,true);const {authoredBreakpointId,DEFAULT_AUTHORED_BREAKPOINTS}=await import('../../public/editor-v2/core/authored-breakpoint-registry.js');
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'',d1Databases:{DB:'scope-p2-local'}}));let browser;t.after(async()=>{if(browser)await browser.close();await mf.dispose();});const DB=await mf.getD1Database('DB');const schema=JSON.parse(readFileSync('docs/evidence/d1-ledger-postflight-2026-11-21.json')).result[0].results;for(const kind of ['table','index','trigger','view'])for(const row of schema.filter(x=>x.type===kind&&!x.name.startsWith('_cf_')))await DB.prepare(row.sql).run();
 for(const migration of ['0034_editor_components_site_registry.sql','0066_editor_site_template_library.sql','0073_editor_component_revision_history.sql','0075_admin_ui_preferences.sql']){const source=readFileSync('scripts/pending/'+migration,'utf8').split('\n').filter(line=>!line.trimStart().startsWith('--')).join('\n');for(const sql of source.split(/\n(?=(?:CREATE|ALTER)\s)/).map(s=>s.trim()).filter(Boolean))await DB.prepare(sql).run();await DB.prepare('INSERT OR IGNORE INTO d1_migrations(name) VALUES(?)').bind(migration).run();}
 // Reproduce the already-applied production authored-history prerequisite
 // only in the isolated Miniflare D1 fixture, not in production.
 const historyV2Migration='0143_editor_component_authored_breakpoint_history.sql';
 const historyV2Sql=readFileSync('scripts/pending/'+historyV2Migration,'utf8').split('\n').filter(line=>!line.trimStart().startsWith('--')).join('\n').trim().split(/\n(?=CREATE TRIGGER)/).map(s=>s.trim()).filter(Boolean);
 assert.equal(historyV2Sql.length,2);
 await DB.batch([...historyV2Sql.map(sql=>DB.prepare(sql)),DB.prepare('INSERT INTO d1_migrations(name) VALUES(?)').bind(historyV2Migration)]);
 const historyTrigger=await DB.prepare("SELECT sql FROM sqlite_master WHERE type='trigger' AND name='editor_component_history_insert_guard'").first();assert.equal(Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(historyTrigger.sql))),x=>x.toString(16).padStart(2,'0')).join(''),'afee9dd298625c80c83bf89626c02639f6562c6611617effbca2b7a7bb299046');
 const {hashSessionToken,hashTenantSessionToken,generateTenantSessionToken}=await import('../../src/core/auth/session.ts'),origin='https://platform.test',primaryToken='primary-scope-fixture-token',collabToken='primary-collab-fixture-token',peerToken=generateTenantSessionToken(),peerSite='creator_scope_peer';const env={DB,ASSETS:{async fetch(req){const path=new URL(typeof req==='string'?req:req.url).pathname;if(path.includes('..')||!existsSync('public'+path))return new Response('Not found',{status:404});try{return new Response(readFileSync('public'+path),{headers:{'Content-Type':path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':'text/html'}})}catch{return new Response('Not found',{status:404});}}},SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',SITE_HOST_BINDINGS:JSON.stringify({'platform.test':'site-default'}),CREATOR_SIGNUP_ORIGIN:origin,CREATOR_TURNSTILE_KEY:'fixture',CREATOR_TURNSTILE_SECRET:'fixture-secret',CREATOR_SIGNUP_LIMIT:'3'};
 await DB.prepare("INSERT INTO sites(id,slug,name) VALUES('site-default','first','First'),(?, 'scopepeer','Peer')").bind(peerSite).run();await DB.prepare("INSERT INTO site_domains(hostname,site_id,status,verified_at,verification_method) VALUES('platform.test','site-default','verified',CURRENT_TIMESTAMP,'fixture')").run();await DB.prepare("INSERT INTO users(id,email,display_name,role) VALUES('primary-scope-admin','primary@test.example','Primary','admin'),('peer-scope-admin','peer@test.example','Peer','admin')").run();await DB.prepare("INSERT INTO site_memberships(site_id,user_id,role) VALUES('site-default','primary-scope-admin','admin'),(?,'peer-scope-admin','admin')").bind(peerSite).run();await DB.prepare("INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json) VALUES('peer-registration','peer-scope-admin','creator.register','site',?,'{}')").bind(peerSite).run();await DB.prepare("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES('primary-session','primary-scope-admin',?,'2999-01-01T00:00:00Z'),('peer-session','peer-scope-admin',?,'2999-01-01T00:00:00Z')").bind(await hashSessionToken(primaryToken),await hashTenantSessionToken(peerToken,peerSite,new Request(origin))).run();
 await DB.prepare("INSERT INTO users(id,email,display_name,role) VALUES('primary-scope-collab','collab@test.example','Collaborator','editor')").run();await DB.prepare("INSERT INTO site_memberships(site_id,user_id,role) VALUES('site-default','primary-scope-collab','editor')").run();await DB.prepare("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES('collab-session','primary-scope-collab',?,'2999-01-01T00:00:00Z')").bind(await hashSessionToken(collabToken)).run();
 for(const [site,id,text] of [['site-default','primary-scope-page','Primary scope'],[peerSite,'peer-scope-page','Peer scope']]){const page=createPage({id,name:text,slug:id});page.revision=1;const node=createNode('heading',{id:id+'-heading',parentId:page.rootId,props:{text,level:2},...(!frozen?{metadata:{contentVersion:1}}:{}),style:{fontSize:'24px',color:site==='site-default'?'#112233':'#334455'},responsive:{desktop:{},tablet:{},mobile:{fontSize:'18px'}}});page.nodes[node.id]=node;page.nodes[page.rootId].children=[node.id];if(!frozen){for(const [role,width] of [['layout-source','300px'],['layout-target','320px']]){const container=createNode('container',{id:id+'-'+role,parentId:page.rootId,name:role,style:{width,padding:'12px',backgroundColor:'#eef2ff'}});page.nodes[container.id]=container;page.nodes[page.rootId].children.push(container.id);}}const document=createDocument(page);document.siteId=site;document.revision=1;const raw=JSON.stringify(document);await DB.prepare('INSERT INTO pages(id,slug,title,content_json,is_published,site_id) VALUES(?,?,?,?,0,?)').bind(id,id,text,raw,site).run();await DB.prepare('INSERT INTO editor_revisions(id,page_id,version,document_json) VALUES(?,?,1,?)').bind(id+'-r1',id,raw).run();if(frozen){const custom=authoredBreakpointId('81000000-0000-4000-8000-000000000001'),page=document.pages[id];document.revision=page.revision=2;page.settings.authoredBreakpoints={version:1,scopes:[...DEFAULT_AUTHORED_BREAKPOINTS.scopes.map(item=>({...item})),{id:custom,label:'Small',maxWidth:480}]};page.nodes[id+'-heading'].responsive[custom]={fontSize:'14px'};const immutable=JSON.stringify(document);await DB.prepare('INSERT INTO editor_revisions(id,page_id,version,document_json) VALUES(?,?,2,?)').bind(id+'-r2',id,immutable).run();await DB.prepare('UPDATE pages SET content_json=?,published_content_json=?,published_revision_id=?,published_slug=slug,published_title=title,published_description=description,is_published=1 WHERE id=? AND site_id=?').bind(immutable,immutable,id+'-r2',id,site).run();}}
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});const context=async cookie=>{const c=await browser.newContext({viewport:{width:1366,height:900}});if(cookie)await c.addCookies([{...cookie,url:origin,secure:true,httpOnly:true}]);await c.route('**/*',async r=>{const req=r.request();assert.equal(new URL(req.url()).origin,origin);const result=/^\/(assets|editor-v2)\//.test(new URL(req.url()).pathname)?await env.ASSETS.fetch(req.url()):await worker.fetch(new Request(req.url(),{method:req.method(),headers:await req.allHeaders(),body:req.postDataBuffer()}),env,{});await r.fulfill({status:result.status,headers:Object.fromEntries(result.headers),body:Buffer.from(await result.arrayBuffer())});});return c;};const primary=await context({name:'sanci9517_session',value:primaryToken}),peer=await context({name:'__Host-creator',value:'scopepeer:'+peerToken}),anon=await context();
 let primaryResponsiveExport=null,primaryCustomScope=null,primaryLayoutExport=null,primaryOwnLayout=null,primaryComponentRef=null,primaryFamilyRegistry=null,primaryFamilyBlueprint=null,primaryFamilyBlueprintV2=null;
 for(const [c,editorPath,publicPath,id,site] of [[primary,'/admin/editor','/p/primary-scope-page','primary-scope-page','site-default'],[peer,'/creator/scopepeer/editor','/scopepeer/peer-scope-page','peer-scope-page',peerSite]]){
  const tab=await c.newPage();tab.setDefaultTimeout(15000);tab.on('dialog',d=>d.accept());const errors=[];tab.on('pageerror',e=>errors.push(e.message));assert.equal((await tab.goto(origin+editorPath+'?pageId='+id)).status(),200);const head=tab.locator(`.node[data-node-id="${id}-heading"]`);await head.waitFor();if(frozen){const api=editorPath==='/admin/editor'?'/api/admin/editor':'/creator/scopepeer/document',readUrl=api+'?pageId='+id;const before=await DB.prepare('SELECT content_json,published_content_json,published_revision_id FROM pages WHERE id=? AND site_id=?').bind(id,site).first();const initialRead=await tab.evaluate(async u=>await (await fetch(u)).json(),readUrl);assert.equal(initialRead.data?.authoredBreakpointsFrozen,true,JSON.stringify({status:await tab.locator('#saveStatus').textContent(),ready:initialRead.data?.authoredBreakpointsReady,frozen:initialRead.data?.authoredBreakpointsFrozen,revision:initialRead.data?.page?.version,error:initialRead.error}));assert.match(await tab.locator('#saveStatus').textContent(),/Csak olvasható/,JSON.stringify({errors,saveDisabled:await tab.locator('#save').isDisabled(),className:await tab.locator('.editor-app').getAttribute('class')}));assert.equal(await tab.locator('#save').isDisabled(),true);assert.equal(await tab.locator('#publish').isDisabled(),true);if(!await tab.locator('#canvasViewportMenu').evaluate(el=>el.open))await tab.locator('#canvasMode').click();assert.equal(await tab.locator('#authoredBreakpointOpen').isVisible(),false);await tab.locator('#canvasWidth').fill('480');await tab.locator('#applyCanvasWidth').click();assert.equal(await head.evaluate(el=>getComputedStyle(el).fontSize),'14px');const snapshot=await tab.evaluate(async u=>await (await fetch(u)).json(),readUrl);assert.equal(snapshot.data.authoredBreakpointsFrozen,true);assert.equal(snapshot.data.authoredBreakpointsReady,undefined);const model=snapshot.data.page.document,legacy=structuredClone(model),selected=legacy.pages[id];delete selected.settings.authoredBreakpoints;for(const node of Object.values(selected.nodes))for(const key of Object.keys(node.responsive??{}))if(key.startsWith('bp_'))delete node.responsive[key];for(const [method,document,publish] of [['POST',model,false],['POST',model,true],['POST',legacy,true],['PUT',null,false]]){const response=await tab.evaluate(async ({api,method,document,publish,id,owner,lifecycle})=>{const r=await fetch(api,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify({pageId:id,expectedVersion:2,expectedOwnerUserId:owner,expectedLifecycleToken:lifecycle,...(method==='PUT'?{version:1}:{document,publish})})});return {status:r.status,...await r.json()};},{api:readUrl,method,document,publish,id,owner:snapshot.data.ownerUserId,lifecycle:snapshot.data.page.lifecycleToken});assert.equal(response.status,409,JSON.stringify(response));assert.equal(response.code||response.error?.code,'AUTHORED_BREAKPOINTS_FROZEN',JSON.stringify(response));}const visitor=await anon.newPage();await visitor.setViewportSize({width:480,height:800});assert.equal((await visitor.goto(origin+publicPath)).status(),200);const visible=visitor.locator(`[data-node-id="${id}-heading"]`);await visible.waitFor();assert.equal(await visible.evaluate(el=>getComputedStyle(el).fontSize),'14px');await visitor.setViewportSize({width:481,height:800});await visitor.waitForFunction(nodeId=>getComputedStyle(document.querySelector(`[data-node-id="${nodeId}"]`)).fontSize==='18px',id+'-heading');assert.deepEqual(await DB.prepare('SELECT content_json,published_content_json,published_revision_id FROM pages WHERE id=? AND site_id=?').bind(id,site).first(),before);assert.deepEqual(errors,[]);await visitor.close();await tab.close();continue;}if(!await tab.locator('#canvasViewportMenu').evaluate(el=>el.open))await tab.locator('#canvasMode').click();await tab.locator('#authoredBreakpointOpen').click();const modal=tab.locator('#authoredBreakpointDialog');await modal.getByRole('button',{name:'Új töréspont'}).click();await modal.getByLabel('Töréspont 4 neve').fill('Small');await modal.getByLabel('Töréspont 2 felső határa').fill('880');await modal.getByRole('button',{name:'Hatások áttekintése'}).click();await modal.getByRole('table').waitFor();await modal.getByRole('button',{name:'Alkalmazás a piszkozatban'}).click();await modal.waitFor({state:'hidden'});
  if(!await tab.locator('#canvasViewportMenu').evaluate(el=>el.open))await tab.locator('#canvasMode').click();await tab.locator('#canvasWidth').fill('480');await tab.locator('#applyCanvasWidth').click();await head.evaluate(el=>el.click());if(await tab.locator('#rightDock').evaluate(el=>el.classList.contains('closed')))await tab.locator('#openInspector').click();await tab.getByRole('searchbox',{name:'Beállítás keresése'}).fill('betűméret');const input=tab.locator('.typed-inspector-field[data-property-id="typography.fontSize"] input[type=number]');await input.waitFor();await input.fill('14');await input.press('Tab');assert.equal(await head.evaluate(el=>getComputedStyle(el).fontSize),'14px');
  // The actual Worker and D1 must persist canonical personal shortcuts only.
  const ownerId=site==='site-default'?'primary-scope-admin':'peer-scope-admin';
  const preferred=site==='site-default'?'size.width':'typography.fontSize';
  const preferencePath=site==='site-default'?'/api/admin/editor/preferences':'/creator/scopepeer/editor-preferences';
  const beforeShortcuts=await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=? AND site_id=?').bind(id,site).first();
  const shortcutPanel=tab.locator('#inspectorPropertyShortcuts');await shortcutPanel.waitFor();
  assert.equal(await shortcutPanel.locator('[data-shortcut-kind="favorite"]').count(),0,'each new account starts with a private empty favorites list');
  if(!await shortcutPanel.evaluate(el=>el.open))await shortcutPanel.locator('summary').click();
  await tab.locator('#inspectorPinSelect').selectOption(preferred);
  const preferenceWrite=tab.waitForResponse(r=>r.request().method()==='PUT'&&new URL(r.url()).pathname===preferencePath&&Object.hasOwn(r.request().postDataJSON(),'inspectorFavoritePropertyIds'));
  await tab.locator('#inspectorPinToggle').click();
  assert.equal((await preferenceWrite).status(),200);
  const accountRow=await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind(ownerId).first();
  assert.deepEqual(JSON.parse(accountRow.preferences_json).inspectorFavoritePropertyIds,[preferred]);
  if(site!== 'site-default'){const primaryRow=await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind('primary-scope-admin').first();assert.deepEqual(JSON.parse(primaryRow.preferences_json).inspectorFavoritePropertyIds,['size.width']);}
  assert.deepEqual(await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=? AND site_id=?').bind(id,site).first(),beforeShortcuts,'shortcuts never write Page Model');
  // A true authored custom scope, not the physical device label, owns the group paste.
  const groupClip=tab.locator('#inspectorGroupCopy');await groupClip.locator(':scope > summary').click();
  assert.match(await groupClip.locator('#inspectorGroupCopyReceipt').textContent(),/Nincs másolt csoport/);
  await groupClip.locator('#inspectorGroupCopySelect').selectOption('typography');
  await groupClip.locator('#inspectorGroupCopyButton').click();
  assert.match(await groupClip.locator('#inspectorGroupCopyReceipt').textContent(),/Tipográfia.*Small/);
  const library=groupClip.locator('#inspectorNamedPropertyPresets');await library.locator(':scope > summary').click();
  assert.equal(await library.locator('#propertyPresetLibrarySelect option').count(),1);
  assert.match(await library.locator('#propertyPresetLibrarySelect option').textContent(),/Nincs saját minta/);
  const presetName=site==='site-default'?'Primary Small saját':'Peer Small saját';
  await library.locator('#propertyPresetLibraryName').fill(presetName);await library.locator('#saveNamedPropertyGroupPreset').click();
  await library.locator('#namedPropertyGroupPresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();
  const ownPresetRow=await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind(ownerId).first();
  const ownNamed=JSON.parse(ownPresetRow.preferences_json).namedPropertyGroupPresets;
  const styleLibrary=tab.locator('#inspectorNamedStylePresets');
  await styleLibrary.locator(':scope > summary').click();
  assert.match(await styleLibrary.locator('#stylePresetLibrarySelect option').textContent(),/Nincs saját megjelenésminta/);
  const ownStyleName=site==='site-default'?'Primary Small megjelenés':'Peer Small megjelenés',ownStyleColor=site==='site-default'?'#112233':'#334455';
  await styleLibrary.locator('#stylePresetLibraryName').fill(ownStyleName);
  const styleWrite=tab.waitForResponse(r=>r.request().method()==='PUT'&&new URL(r.url()).pathname===preferencePath&&Object.hasOwn(r.request().postDataJSON(),'namedStylePresets'));
  await styleLibrary.locator('#saveNamedStylePreset').click();assert.equal((await styleWrite).status(),200);
  await styleLibrary.locator('#namedStylePresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();
  const personalStyle=JSON.parse((await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind(ownerId).first()).preferences_json).namedStylePresets;
  const responsiveLibrary=tab.locator('#inspectorNamedResponsiveStylePresets');await responsiveLibrary.locator(':scope > summary').click();
  const responsiveName=site==='site-default'?'Primary eltérő nézetek':'Peer eltérő nézetek';
  await responsiveLibrary.locator('#responsiveStylePresetLibraryName').fill(responsiveName);
  const responsiveWrite=tab.waitForResponse(r=>r.request().method()==='PUT'&&new URL(r.url()).pathname===preferencePath&&Object.hasOwn(r.request().postDataJSON(),'namedResponsiveStylePresets'));
  await responsiveLibrary.locator('#saveNamedResponsiveStylePreset').click();assert.equal((await responsiveWrite).status(),200);
  await responsiveLibrary.locator('#responsiveStylePresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();
  const personalResponsive=JSON.parse((await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind(ownerId).first()).preferences_json).namedResponsiveStylePresets;
  const responsiveItem=personalResponsive[0],valueAt=(kind,key)=>[...responsiveItem.shared,...responsiveItem.scopes.find(s=>s.kind===kind).entries].find(e=>e.key===key)?.value;
  assert.equal(responsiveItem.label,responsiveName);assert.equal(responsiveItem.scopes.length,4);assert.equal(valueAt('desktop','fontSize'),'24px');assert.equal(valueAt('mobile','fontSize'),'18px');assert.equal(valueAt('custom','fontSize'),'14px');assert.ok(!JSON.stringify(responsiveItem).includes('bp_'));
  const responsiveTransfer=responsiveLibrary.locator('#namedResponsiveStylePresetTransfer');await responsiveTransfer.locator(':scope > summary').click();
  const responsiveDownload=tab.waitForEvent('download');await responsiveTransfer.locator('#exportNamedResponsiveStylePresets').click();const responsiveFile=await responsiveDownload;const responsiveExport=JSON.parse(readFileSync(await responsiveFile.path(),'utf8'));assert.deepEqual(responsiveExport.items,personalResponsive);
  if(site==='site-default')primaryResponsiveExport=structuredClone(responsiveExport);
  if(site!=='site-default'){const own=JSON.parse((await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind('primary-scope-admin').first()).preferences_json).namedResponsiveStylePresets;assert.equal(own[0].label,'Primary eltérő nézetek');assert.equal(own[0].shared.find(x=>x.key==='color').value,'#112233');assert.equal(responsiveItem.shared.find(x=>x.key==='color').value,'#334455');}
  const responsiveIncoming={...responsiveExport,items:[{...responsiveItem,id:'responsive-style-incoming',label:responsiveName+' import'}]};
  await responsiveTransfer.locator('#importNamedResponsiveStylePresetsFile').setInputFiles({name:'responsive.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(responsiveIncoming))});
  await responsiveTransfer.locator('#namedResponsiveStylePresetImportPreview').filter({hasText:responsiveName+' import'}).waitFor();
  assert.deepEqual(JSON.parse((await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind(ownerId).first()).preferences_json).namedResponsiveStylePresets,personalResponsive);
  const presetCatalog=tab.locator('#inspectorNamedPresetCatalog');if(!await presetCatalog.evaluate(el=>el.open))await presetCatalog.locator(':scope > summary').click();
  await presetCatalog.locator('#namedPresetCatalogKind').selectOption('responsive');await presetCatalog.locator('#namedPresetCatalogSearch').fill('eltero');
  const ownCatalogRow=presetCatalog.locator('.named-preset-catalog-row');assert.equal(await ownCatalogRow.count(),1);assert.match(await ownCatalogRow.innerText(),/eltérő nézetek/i);
  const presetFavoriteWrite=tab.waitForResponse(r=>r.request().method()==='PUT'&&new URL(r.url()).pathname===preferencePath&&Object.hasOwn(r.request().postDataJSON(),'namedPresetFavoriteIds'));
  await ownCatalogRow.locator('[data-preset-favorite]').click();assert.equal((await presetFavoriteWrite).status(),200);
  const ownFav=JSON.parse((await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind(ownerId).first()).preferences_json).namedPresetFavoriteIds;assert.deepEqual(ownFav,[personalResponsive[0].id]);
  if(site!=='site-default'){const own=JSON.parse((await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind('primary-scope-admin').first()).preferences_json);assert.notDeepEqual(own.namedPresetFavoriteIds,ownFav);assert.deepEqual(own.namedPresetFavoriteIds,[own.namedResponsiveStylePresets[0].id]);}
  await presetCatalog.locator('#namedPresetCatalogSearch').fill('');await presetCatalog.locator('#namedPresetCatalogKind').selectOption('all');await presetCatalog.locator(':scope > summary').click();
  await responsiveTransfer.locator('#applyNamedResponsiveStylePresetsImport').click();await responsiveLibrary.locator('#responsiveStylePresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();
  const responsiveImported=JSON.parse((await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind(ownerId).first()).preferences_json).namedResponsiveStylePresets;assert.equal(responsiveImported.length,2);assert.notEqual(responsiveImported[1].id,'responsive-style-incoming');
  await responsiveLibrary.locator('#deleteNamedResponsiveStylePreset').click();await responsiveLibrary.locator('#responsiveStylePresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();
  assert.deepEqual(JSON.parse((await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind(ownerId).first()).preferences_json).namedResponsiveStylePresets,personalResponsive);
  assert.equal(personalStyle[0].label,ownStyleName);assert.equal(personalStyle[0].version,1);assert.equal(personalStyle[0].entries.find(x=>x.key==='fontSize').value,'14px');assert.equal(personalStyle[0].entries.find(x=>x.key==='color').value,ownStyleColor);
  if(site!=='site-default'){const own=JSON.parse((await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind('primary-scope-admin').first()).preferences_json).namedStylePresets;assert.equal(own[0].label,'Primary Small megjelenés');assert.equal(own[0].entries.find(x=>x.key==='color').value,'#112233');}
  const styleTransfer=styleLibrary.locator('#namedStylePresetTransfer');await styleTransfer.locator(':scope > summary').click();
  const styleDownload=tab.waitForEvent('download');await styleTransfer.locator('#exportNamedStylePresets').click();const styleFile=await styleDownload;const styleExport=JSON.parse(readFileSync(await styleFile.path(),'utf8'));assert.deepEqual(styleExport.items,personalStyle);assert.equal(styleExport.kind,'youfreely-named-style-presets');
  const ownStyleImport={...styleExport,items:[{...personalStyle[0],id:'style-incoming-fixture',label:ownStyleName+' import'}]};
  await styleTransfer.locator('#importNamedStylePresetsFile').setInputFiles({name:'styles.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(ownStyleImport))});
  await styleTransfer.locator('#namedStylePresetImportPreview').filter({hasText:ownStyleName+' import'}).waitFor();
  assert.deepEqual(JSON.parse((await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind(ownerId).first()).preferences_json).namedStylePresets,personalStyle);
  await styleTransfer.locator('#applyNamedStylePresetsImport').click();await styleLibrary.locator('#namedStylePresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();
  const styleImported=JSON.parse((await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind(ownerId).first()).preferences_json).namedStylePresets;
  assert.equal(styleImported.length,2);assert.notEqual(styleImported[1].id,'style-incoming-fixture');assert.deepEqual(styleImported[0],personalStyle[0]);
  await styleLibrary.locator('#deleteNamedStylePreset').click();await styleLibrary.locator('#namedStylePresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();
  assert.deepEqual(JSON.parse((await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind(ownerId).first()).preferences_json).namedStylePresets,personalStyle);
  assert.equal(ownNamed.length,1);assert.equal(ownNamed[0].label,presetName);assert.equal(ownNamed[0].entries.find(x=>x.key==='fontSize').value,'14px');
  if(site!=='site-default'){const own=await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind('primary-scope-admin').first();assert.equal(JSON.parse(own.preferences_json).namedPropertyGroupPresets[0].label,'Primary Small saját');}
  const transfer=library.locator('#namedPropertyPresetTransfer');await transfer.locator(':scope > summary').click();
  const filePromise=tab.waitForEvent('download');await transfer.locator('#exportNamedPropertyPresets').click();
  const file=await filePromise,portable=JSON.parse(readFileSync(await file.path(),'utf8'));
  assert.equal(portable.kind,'youfreely-named-property-group-presets');assert.deepEqual(portable.items,ownNamed,'download contains only the authenticated own account library');
  const incoming={...portable,items:[{...portable.items[0],id:'property-incoming-fixture',label:presetName+' import'}]};
  await transfer.locator('#importNamedPropertyPresetsFile').setInputFiles({name:'portable.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(incoming))});
  await transfer.locator('#namedPropertyPresetImportPreview').filter({hasText:presetName+' import'}).waitFor();
  assert.deepEqual(JSON.parse((await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind(ownerId).first()).preferences_json).namedPropertyGroupPresets,ownNamed,'preview never writes account data');
  await transfer.locator('#applyNamedPropertyPresetsImport').click();
  await library.locator('#namedPropertyGroupPresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();
  const imported=JSON.parse((await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind(ownerId).first()).preferences_json).namedPropertyGroupPresets;
  assert.equal(imported.length,2);assert.equal(imported[1].label,presetName+' import');assert.notEqual(imported[1].id,'property-incoming-fixture');assert.deepEqual(imported[0],ownNamed[0]);
  await library.locator('#deleteNamedPropertyGroupPreset').click();
  await library.locator('#namedPropertyGroupPresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();
  assert.deepEqual(JSON.parse((await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind(ownerId).first()).preferences_json).namedPropertyGroupPresets,ownNamed);


  assert.equal(await groupClip.locator('#inspectorGroupPasteButton').isDisabled(),true,'same node, same authored scope is a no-op');
  if(!await tab.locator('#canvasViewportMenu').evaluate(el=>el.open))await tab.locator('#canvasMode').click();await tab.locator('#canvasWidth').fill('1440');await tab.locator('#applyCanvasWidth').click();
  assert.equal(await head.evaluate(el=>getComputedStyle(el).fontSize),'24px');
  assert.match(await groupClip.locator('#inspectorGroupCopyReceipt').textContent(),/cél: Asztali/);
  await groupClip.locator('#inspectorGroupPasteButton').click();
  assert.equal(await head.evaluate(el=>getComputedStyle(el).fontSize),'14px');
  await tab.locator('#undo').click();assert.equal(await head.evaluate(el=>getComputedStyle(el).fontSize),'24px');
  await library.locator('#applyNamedPropertyGroupPreset').click();
  assert.equal(await head.evaluate(el=>getComputedStyle(el).fontSize),'14px');
  await tab.locator('#undo').click();assert.equal(await head.evaluate(el=>getComputedStyle(el).fontSize),'24px');
  const allScopes=styleLibrary.locator('#namedStylePresetAllScopes');
  if(!await styleLibrary.evaluate(el=>el.open))await styleLibrary.locator(':scope > summary').click();
  if(!await allScopes.evaluate(el=>el.open))await allScopes.locator(':scope > summary').click();
  await allScopes.locator('#namedStyleAllScopesStatus').filter({hasText:'4 töréspont'}).waitFor();
  assert.equal(await allScopes.locator(':scope > section').count(),4);assert.match(await allScopes.innerText(),/Small/);
  await allScopes.locator('#applyNamedStylePresetAllScopes').click();
  assert.equal(await head.evaluate(el=>getComputedStyle(el).fontSize),'14px');
  // At 481px the actual authored Phone scope is distinct from Small.
  if(!await tab.locator('#canvasViewportMenu').evaluate(el=>el.open))await tab.locator('#canvasMode').click();await tab.locator('#canvasWidth').fill('481');await tab.locator('#applyCanvasWidth').click();
  assert.equal(await head.evaluate(el=>getComputedStyle(el).fontSize),'14px');
  await tab.locator('#undo').click();assert.equal(await head.evaluate(el=>getComputedStyle(el).fontSize),'18px');
  if(!await tab.locator('#canvasViewportMenu').evaluate(el=>el.open))await tab.locator('#canvasMode').click();await tab.locator('#canvasWidth').fill('1440');await tab.locator('#applyCanvasWidth').click();
  assert.equal(await head.evaluate(el=>getComputedStyle(el).fontSize),'24px');
  assert.deepEqual(JSON.parse((await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind(ownerId).first()).preferences_json).namedStylePresets,personalStyle);
  if(await allScopes.evaluate(el=>el.open))await allScopes.locator(':scope > summary').click();
  // Add a second editable heading through the actual no-code palette, then
  // apply the saved personal preset atomically to the two own nodes.
  if(!await tab.locator('#leftTabElements').isVisible())await tab.locator('#editorMenu').click();
  if(await tab.locator('#leftTabElements').getAttribute('aria-selected')!=='true')await tab.locator('#leftTabElements').click();
  const headingPalette=tab.locator('#elementList .element').filter({hasText:'Heading'});
  if(!await headingPalette.isVisible())await tab.locator('.element-group-title').filter({hasText:'Szöveg'}).click();
  await headingPalette.click();
  const newHeading=tab.locator('#canvas .node[data-public-heading]').last();
  await tab.waitForFunction(()=>document.querySelectorAll('#canvas .node[data-public-heading]').length===2);
  const addedId=await newHeading.getAttribute('data-node-id');assert.notEqual(addedId,id+'-heading');
  const addedBefore=await newHeading.evaluate(el=>getComputedStyle(el).fontSize);
  await tab.locator('#leftTabLayers').click();
  const firstLayer=tab.locator(`#layersTree .layer-row[data-node-id="${id}-heading"]`),addedLayer=tab.locator(`#layersTree .layer-row[data-node-id="${addedId}"]`);
  await firstLayer.click();await addedLayer.click({modifiers:['Control']});
  if(!await tab.locator('#inspectorTabDesign').isVisible())await tab.locator('#openInspector').click();
  const namedMulti=tab.locator('#inspectorNamedPropertyMultiApply');if(!await namedMulti.evaluate(el=>el.open))await namedMulti.locator(':scope > summary').click();
  assert.match(await namedMulti.locator('#namedPropertyPresetMultiStatus').textContent(),/2\/2 alkalmazható elem/);
  await namedMulti.locator('#applyNamedPropertyPresetMultiple').click();
  assert.equal(await head.evaluate(el=>getComputedStyle(el).fontSize),'14px');assert.equal(await newHeading.evaluate(el=>getComputedStyle(el).fontSize),'14px');
  await tab.locator('#undo').click();assert.equal(await head.evaluate(el=>getComputedStyle(el).fontSize),'24px');assert.equal(await newHeading.evaluate(el=>getComputedStyle(el).fontSize),addedBefore);
  const styleMulti=tab.locator('#inspectorNamedStyleMultiApply');if(!await styleMulti.evaluate(el=>el.open))await styleMulti.locator(':scope > summary').click();
  await styleMulti.locator('#namedStylePresetMultiStatus').filter({hasText:'2/2 alkalmazható elem'}).waitFor();
  const srcColor=await head.evaluate(el=>getComputedStyle(el).color),newColor=await newHeading.evaluate(el=>getComputedStyle(el).color),ownRgb=site==='site-default'?'rgb(17, 34, 51)':'rgb(51, 68, 85)';
  await styleMulti.locator('#applyNamedStylePresetMultiple').click();
  assert.equal(await head.evaluate(el=>getComputedStyle(el).fontSize),'14px');assert.equal(await newHeading.evaluate(el=>getComputedStyle(el).fontSize),'14px');assert.equal(await head.evaluate(el=>getComputedStyle(el).color),ownRgb);assert.equal(await newHeading.evaluate(el=>getComputedStyle(el).color),ownRgb);
  await tab.locator('#undo').click();assert.equal(await head.evaluate(el=>getComputedStyle(el).fontSize),'24px');assert.equal(await newHeading.evaluate(el=>getComputedStyle(el).fontSize),addedBefore);assert.equal(await head.evaluate(el=>getComputedStyle(el).color),srcColor);assert.equal(await newHeading.evaluate(el=>getComputedStyle(el).color),newColor);
  await addedLayer.click();
  const addedColor=await newHeading.evaluate(el=>getComputedStyle(el).color),addedWidth=await newHeading.evaluate(el=>getComputedStyle(el).width);
  const addedBeforeScopes={};
  for(const [width,label] of [[1440,'desktop'],[481,'mobile'],[480,'custom']]){
   if(!await tab.locator('#canvasViewportMenu').evaluate(el=>el.open))await tab.locator('#canvasMode').click();await tab.locator('#canvasWidth').fill(String(width));await tab.locator('#applyCanvasWidth').click();
   addedBeforeScopes[label]=await newHeading.evaluate(el=>({font:getComputedStyle(el).fontSize,color:getComputedStyle(el).color,width:getComputedStyle(el).width}));
  }
  if(!await responsiveLibrary.evaluate(el=>el.open))await responsiveLibrary.locator(':scope > summary').click();
  await responsiveLibrary.locator('#responsiveStyleTargetStatus').filter({hasText:'4 cél töréspont'}).waitFor();
  const responsivePreview=responsiveLibrary.locator('#responsiveStyleTargetPreview');await responsivePreview.locator(':scope > summary').click();assert.equal(await responsivePreview.locator(':scope > section').count(),4);assert.match(await responsivePreview.innerText(),/Small/);
  const expectedResponsiveRecentId=personalResponsive[0].id;
  const presetRecentWrite=tab.waitForResponse(r=>{if(r.request().method()!=='PUT'||new URL(r.url()).pathname!==preferencePath)return false;try{return r.request().postDataJSON().namedPresetRecentIds?.[0]===expectedResponsiveRecentId}catch{return false}});
  await responsiveLibrary.locator('#applyNamedResponsiveStylePreset').click();assert.equal((await presetRecentWrite).status(),200);
  const ownRecent=JSON.parse((await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind(ownerId).first()).preferences_json).namedPresetRecentIds;assert.equal(ownRecent[0],personalResponsive[0].id);
  for(const [width,label,font] of [[1440,'desktop','24px'],[481,'mobile','18px'],[480,'custom','14px']]){
   if(!await tab.locator('#canvasViewportMenu').evaluate(el=>el.open))await tab.locator('#canvasMode').click();await tab.locator('#canvasWidth').fill(String(width));await tab.locator('#applyCanvasWidth').click();
   const style=await newHeading.evaluate(el=>({font:getComputedStyle(el).fontSize,color:getComputedStyle(el).color,width:getComputedStyle(el).width}));assert.equal(style.font,font);assert.equal(style.color,site==='site-default'?'rgb(17, 34, 51)':'rgb(51, 68, 85)');assert.equal(style.width,addedBeforeScopes[label].width);
  }
  await tab.locator('#undo').click();
  for(const [width,label] of [[1440,'desktop'],[481,'mobile'],[480,'custom']]){
   if(!await tab.locator('#canvasViewportMenu').evaluate(el=>el.open))await tab.locator('#canvasMode').click();await tab.locator('#canvasWidth').fill(String(width));await tab.locator('#applyCanvasWidth').click();
   assert.deepEqual(await newHeading.evaluate(el=>({font:getComputedStyle(el).fontSize,color:getComputedStyle(el).color,width:getComputedStyle(el).width})),addedBeforeScopes[label]);
  }
  if(!await tab.locator('#canvasViewportMenu').evaluate(el=>el.open))await tab.locator('#canvasMode').click();await tab.locator('#canvasWidth').fill('1440');await tab.locator('#applyCanvasWidth').click();
  assert.deepEqual(JSON.parse((await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind(ownerId).first()).preferences_json).namedResponsiveStylePresets,personalResponsive);
  await firstLayer.click();await addedLayer.click({modifiers:['Control']});const responsiveMulti=tab.locator('#inspectorNamedResponsiveStyleMultiApply');
  const status=await responsiveMulti.evaluate(el=>{el.open=true;return el.querySelector('#namedResponsiveStyleMultiStatus').textContent});assert.match(status,/2\/2 alkalmazható elem · 8 cél töréspont/);
  await responsiveMulti.locator('#applyNamedResponsiveStylePresetMultiple').click();
  for(const [width,label,font] of [[1440,'desktop','24px'],[481,'mobile','18px'],[480,'custom','14px']]){
   if(!await tab.locator('#canvasViewportMenu').evaluate(el=>el.open))await tab.locator('#canvasMode').click();await tab.locator('#canvasWidth').fill(String(width));await tab.locator('#applyCanvasWidth').click();
   for(const node of [head,newHeading]){assert.equal(await node.evaluate(el=>getComputedStyle(el).fontSize),font);assert.equal(await node.evaluate(el=>getComputedStyle(el).color),ownRgb)}
  }
  await tab.locator('#undo').click();assert.equal(await newHeading.evaluate(el=>getComputedStyle(el).fontSize),addedBeforeScopes.custom.font);
  if(!await tab.locator('#canvasViewportMenu').evaluate(el=>el.open))await tab.locator('#canvasMode').click();await tab.locator('#canvasWidth').fill('1440');await tab.locator('#applyCanvasWidth').click();await addedLayer.click();
  assert.deepEqual(JSON.parse((await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind(ownerId).first()).preferences_json).namedResponsiveStylePresets,personalResponsive);
  if(site!=='site-default'){
   // An explicitly imported cross-tenant portable file maps the distinct own
   // target custom scope by semantic width, never by the source custom ID.
   assert.ok(primaryResponsiveExport);
   if(!await responsiveTransfer.evaluate(el=>el.open))await responsiveTransfer.locator(':scope > summary').click();
   await responsiveTransfer.locator('#importNamedResponsiveStylePresetsFile').setInputFiles({name:'primary-portable.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(primaryResponsiveExport))});
   await responsiveTransfer.locator('#namedResponsiveStylePresetImportPreview').filter({hasText:'Primary eltérő nézetek'}).waitFor();
   await responsiveTransfer.locator('#applyNamedResponsiveStylePresetsImport').click();await responsiveLibrary.locator('#responsiveStylePresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();
   await responsiveLibrary.locator('#responsiveStyleTargetStatus').filter({hasText:'4 cél töréspont'}).waitFor();
   await responsiveLibrary.locator('#applyNamedResponsiveStylePreset').click();
   assert.equal(await newHeading.evaluate(el=>getComputedStyle(el).color),'rgb(17, 34, 51)');assert.equal(await newHeading.evaluate(el=>getComputedStyle(el).fontSize),'24px');
   if(!await tab.locator('#canvasViewportMenu').evaluate(el=>el.open))await tab.locator('#canvasMode').click();await tab.locator('#canvasWidth').fill('480');await tab.locator('#applyCanvasWidth').click();
   assert.equal(await newHeading.evaluate(el=>getComputedStyle(el).fontSize),'14px');assert.equal(await newHeading.evaluate(el=>getComputedStyle(el).color),'rgb(17, 34, 51)');
   await tab.locator('#undo').click();assert.equal(await newHeading.evaluate(el=>getComputedStyle(el).color),addedBeforeScopes.custom.color);assert.equal(await newHeading.evaluate(el=>getComputedStyle(el).fontSize),addedBeforeScopes.custom.font);
   if(!await tab.locator('#canvasViewportMenu').evaluate(el=>el.open))await tab.locator('#canvasMode').click();await tab.locator('#canvasWidth').fill('1440');await tab.locator('#applyCanvasWidth').click();
   await responsiveLibrary.locator('#deleteNamedResponsiveStylePreset').click();await responsiveLibrary.locator('#responsiveStylePresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();
   assert.deepEqual(JSON.parse((await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind(ownerId).first()).preferences_json).namedResponsiveStylePresets,personalResponsive);
  }
  if(!await styleLibrary.evaluate(el=>el.open))await styleLibrary.locator(':scope > summary').click();
  const stylePreview=styleLibrary.locator('#namedStylePresetPatchPreview');await stylePreview.locator(':scope > summary').click();
  assert.match(await stylePreview.locator('[data-preview-property-id="typography.fontSize"]').textContent(),/14px/);
  assert.match(await stylePreview.locator('[data-preview-property-id="typography.color"]').textContent(),new RegExp(ownStyleColor));
  await styleLibrary.locator('#applyNamedStylePreset').click();
  assert.equal(await newHeading.evaluate(el=>getComputedStyle(el).fontSize),'14px');assert.equal(await newHeading.evaluate(el=>getComputedStyle(el).color),site==='site-default'?'rgb(17, 34, 51)':'rgb(51, 68, 85)');assert.equal(await newHeading.evaluate(el=>getComputedStyle(el).width),addedWidth);
  await tab.locator('#undo').click();assert.equal(await newHeading.evaluate(el=>getComputedStyle(el).fontSize),addedBefore);assert.equal(await newHeading.evaluate(el=>getComputedStyle(el).color),addedColor);
  assert.deepEqual(JSON.parse((await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind(ownerId).first()).preferences_json).namedStylePresets,personalStyle);
  await tab.locator('#undo').click();await tab.waitForFunction(()=>document.querySelectorAll('#canvas .node[data-public-heading]').length===1);
  await firstLayer.click();
  // Actual owner-bound route and D1 layout library on independent custom scopes.
  const layoutSource=tab.locator('.node[data-node-id="'+id+'-layout-source"]'),layoutTarget=tab.locator('.node[data-node-id="'+id+'-layout-target"]');
  const layoutGroup=tab.locator('.inspector-group-title').filter({hasText:'Elrendezési minták'}),layoutLibrary=tab.locator('#inspectorNamedLayoutPresets');
  const openLayout=async node=>{await node.evaluate(el=>el.click());if(!await tab.locator('#inspectorTabDesign').isVisible())await tab.locator('#openInspector').click();if(await tab.locator('#inspectorTabDesign').getAttribute('aria-selected')!=='true')await tab.locator('#inspectorTabDesign').click();await tab.getByRole('searchbox',{name:'Beállítás keresése'}).fill('');if(await layoutGroup.getAttribute('aria-expanded')==='false')await layoutGroup.click();if(!await layoutLibrary.evaluate(el=>el.open))await layoutLibrary.locator(':scope > summary').click()};
  await openLayout(layoutSource);
  assert.match(await layoutLibrary.locator('#layoutPresetLibrarySelect option').textContent(),/Nincs saját elrendezésminta/);
  const ownRecipe=site==='site-default'?'Primary három kártya':'Peer négy kártya';
  await tab.getByRole('button',{name:site==='site-default'?'Három kártya elrendezésminta':'Négyes galériarács elrendezésminta',exact:true}).click();
  if(!await layoutLibrary.evaluate(el=>el.open))await layoutLibrary.locator(':scope > summary').click();
  await layoutLibrary.locator('#layoutPresetLibraryName').fill(ownRecipe);
  const layoutWrite=tab.waitForResponse(r=>r.request().method()==='PUT'&&new URL(r.url()).pathname===preferencePath&&Object.hasOwn(r.request().postDataJSON(),'namedLayoutPresets'));
  await layoutLibrary.locator('#saveNamedLayoutPreset').click();assert.equal((await layoutWrite).status(),200);
  const ownLayouts=JSON.parse((await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind(ownerId).first()).preferences_json).namedLayoutPresets;
  assert.equal(ownLayouts.length,1);assert.equal(ownLayouts[0].label,ownRecipe);assert.equal(ownLayouts[0].scopes.length,4);assert.ok(!JSON.stringify(ownLayouts).includes('bp_'));assert.ok(!JSON.stringify(ownLayouts).includes('"width"'));
  if(site==='site-default'){primaryOwnLayout=ownLayouts;const group=layoutLibrary.locator('#namedLayoutPresetTransfer');await group.locator(':scope > summary').click();const download=tab.waitForEvent('download');await group.locator('#exportNamedLayoutPresets').click();primaryLayoutExport=JSON.parse(readFileSync(await (await download).path(),'utf8'));assert.deepEqual(primaryLayoutExport.items,ownLayouts)}
  else {assert.deepEqual(JSON.parse((await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind('primary-scope-admin').first()).preferences_json).namedLayoutPresets,primaryOwnLayout);const group=layoutLibrary.locator('#namedLayoutPresetTransfer');await group.locator(':scope > summary').click();await group.locator('input[type=file]').setInputFiles({name:'layout.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(primaryLayoutExport))});await group.locator('#applyNamedLayoutPresetsImport').click();await layoutLibrary.locator('#namedLayoutPresetStatus').filter({hasText:'Mentve a fiókodhoz'}).waitFor();const imported=JSON.parse((await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind(ownerId).first()).preferences_json).namedLayoutPresets;assert.equal(imported.length,2);assert.notEqual(imported[1].id,primaryOwnLayout[0].id);assert.deepEqual(imported[1].scopes,primaryOwnLayout[0].scopes)}
  await openLayout(layoutTarget);await tab.getByRole('button',{name:'Tördelődő gombsor elrendezésminta',exact:true}).click();
  const targetGeometry=await layoutTarget.evaluate(el=>[getComputedStyle(el).width,getComputedStyle(el).padding,getComputedStyle(el).backgroundColor]);
  assert.equal(await layoutTarget.evaluate(el=>getComputedStyle(el).display),'flex');
  await layoutLibrary.locator('#applyNamedLayoutPreset').click();assert.equal(await layoutTarget.evaluate(el=>getComputedStyle(el).display),'grid');
  if(!await tab.locator('#canvasViewportMenu').evaluate(el=>el.open))await tab.locator('#canvasMode').click();await tab.locator('#canvasWidth').fill('480');await tab.locator('#applyCanvasWidth').click();
  assert.equal(await layoutTarget.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),1);assert.deepEqual(await layoutTarget.evaluate(el=>[getComputedStyle(el).width,getComputedStyle(el).padding,getComputedStyle(el).backgroundColor]),targetGeometry);
  await tab.locator('#undo').click();assert.equal(await layoutTarget.evaluate(el=>getComputedStyle(el).display),'flex');
  const sourceLayoutRow=tab.locator('#layersTree .layer-row[data-node-id="'+id+'-layout-source"]'),targetLayoutRow=tab.locator('#layersTree .layer-row[data-node-id="'+id+'-layout-target"]');
  await sourceLayoutRow.click();await targetLayoutRow.click({modifiers:['Control']});const layoutMulti=tab.locator('#inspectorNamedLayoutMultiApply');const layoutReady=await layoutMulti.evaluate(el=>{el.open=true;return el.querySelector('#namedLayoutMultiStatus').textContent});assert.match(layoutReady,/2\/2 alkalmazható elem · 8 cél töréspont/);
  await layoutMulti.locator('#applyNamedLayoutPresetMultiple').click();
  for(const node of [layoutSource,layoutTarget])assert.equal(await node.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),1);
  await tab.locator('#undo').click();assert.equal(await layoutTarget.evaluate(el=>getComputedStyle(el).display),'flex');
  await tab.locator('#undo').click();await tab.locator('#undo').click();
  assert.deepEqual(await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=? AND site_id=?').bind(id,site).first(),beforeShortcuts);
  await firstLayer.click();
  // Actual own component registry and independent account JSON CAS shortcuts.
  if(!await tab.locator('#leftTabElements').isVisible())await tab.locator('#editorMenu').click();if(await tab.locator('#leftTabElements').getAttribute('aria-selected')!=='true')await tab.locator('#leftTabElements').click();
  // Use one authored Link as the master so the actual Inspector exercises
  // both independently declared fields on the same node.
  const linkPalette=tab.locator('#elementList .element').filter({has:tab.locator('span',{hasText:/^Link$/})});
  if(!await linkPalette.isVisible())await tab.locator('.element-group-title').filter({hasText:'Szöveg'}).click();
  await linkPalette.click();const sourceLinkId=await tab.locator('#canvas .node.selected').getAttribute('data-node-id');assert.ok(sourceLinkId&&sourceLinkId!==id+'-heading');
  if(!await tab.locator('#inspectorTabContent').isVisible())await tab.locator('#openInspector').click();await tab.locator('#inspectorTabContent').click();
  const masterHref=tab.locator('[data-content-key="href"] input');await masterHref.fill('/p/base-cta');await masterHref.press('Tab');assert.equal(await masterHref.inputValue(),'/p/base-cta');
  // Use the physical desktop viewport and real typed Inspector, never inject
  // a Page Model style or guess the scope.
  if(!await tab.locator('#canvasViewportMenu').evaluate(el=>el.open))await tab.locator('#canvasMode').click();
  await tab.locator('#canvasWidth').fill('1440');await tab.locator('#applyCanvasWidth').click();
  const setDesktopColor=async value=>{if(!await tab.locator('#inspectorTabDesign').isVisible())await tab.locator('#openInspector').click();await tab.locator('#inspectorTabDesign').click();await tab.getByRole('searchbox',{name:'Beállítás keresése'}).fill('Szöveg alapszíne');const field=tab.locator('[data-property-id="typography.color"]');await field.waitFor();assert.equal(await field.getAttribute('data-property-command'),'responsive.set');const input=field.locator('input[type="color"]');await input.fill(value);assert.equal(await input.inputValue(),value);await tab.getByRole('searchbox',{name:'Beállítás keresése'}).fill('');};
  const setColorScope=async(scope,width,value)=>{if(!await tab.locator('#canvasViewportMenu').evaluate(el=>el.open))await tab.locator('#canvasMode').click();await tab.locator('#canvasWidth').fill(String(width));await tab.locator('#applyCanvasWidth').click();assert.equal(await tab.locator('#canvasMode').getAttribute('data-authored-scope'),scope,'the actual authored viewport is the explicit finite device scope');if(value!==undefined)await setDesktopColor(value);};
  const weightSlots=process.env.YOUFREELY_TEST_WEIGHT_SLOTS==='1',borderSlots=!weightSlots&&process.env.YOUFREELY_TEST_BORDER_SLOTS==='1',borderWidthSlots=!weightSlots&&!borderSlots&&process.env.YOUFREELY_TEST_BORDER_WIDTH_SLOTS==='1',borderStyleSlots=!weightSlots&&!borderSlots&&!borderWidthSlots&&process.env.YOUFREELY_TEST_BORDER_STYLE_SLOTS==='1',radiusSlots=!weightSlots&&!borderSlots&&!borderWidthSlots&&!borderStyleSlots&&process.env.YOUFREELY_TEST_RADIUS_SLOTS==='1',backgroundSlots=!weightSlots&&!borderSlots&&!borderWidthSlots&&!borderStyleSlots&&!radiusSlots&&process.env.YOUFREELY_TEST_BACKGROUND_SLOTS==='1',colorStyleSlots=borderSlots||backgroundSlots,selectStyleSlots=weightSlots||borderStyleSlots,styleSuffix=weightSlots?'font-weight':borderSlots?'border-color':borderWidthSlots?'border-width':borderStyleSlots?'border-style':radiusSlots?'border-radius':backgroundSlots?'background-color':'font-size',styleSearch=weightSlots?'Vastagság':borderSlots?'Szegélyszín':borderWidthSlots?'Szegélyvastagság':borderStyleSlots?'Szegélystílus':radiusSlots?'Lekerekítés':backgroundSlots?'Háttérszín':'Betűméret',styleId=weightSlots?'typography.fontWeight':borderSlots?'border.color':borderWidthSlots?'border.width':borderStyleSlots?'border.style':radiusSlots?'radius.all':backgroundSlots?'background.color':'typography.fontSize',styleInput=colorStyleSlots?'color':'number',styleControl=selectStyleSlots?'select':'input[type="'+styleInput+'"]',styleValue=v=>weightSlots?String(({32:400,24:500,18:600,38:700,40:800,27:600,28:700,20:900,22:300})[v]):borderStyleSlots?({32:'solid',24:'dashed',18:'dotted',38:'double',40:'none',27:'dotted',28:'solid',20:'none',22:'double'})[v]:colorStyleSlots?'#'+(v*0x010101).toString(16).padStart(6,'0'):String(v),slotKindFor=scope=>scope+'-'+styleSuffix;
  const setFontSize=async value=>{if(!await tab.locator('#inspectorTabDesign').isVisible())await tab.locator('#openInspector').click();await tab.locator('#inspectorTabDesign').click();await tab.getByRole('searchbox',{name:'Beállítás keresése'}).fill(styleSearch);const field=tab.locator('[data-property-id="'+styleId+'"]');await field.waitFor();assert.equal(await field.getAttribute('data-property-command'),'responsive.set');const input=field.locator(styleControl);if(selectStyleSlots)await input.selectOption(styleValue(value));else{await input.fill(styleValue(value));if(!colorStyleSlots)await input.press('Tab');}assert.equal(await input.inputValue(),styleValue(value));await tab.getByRole('searchbox',{name:'Beállítás keresése'}).fill('');};
  await setDesktopColor('#112233');await setFontSize(32);
  await setColorScope('tablet',800,'#334455');await setFontSize(24);await setColorScope('mobile',600,'#556677');await setFontSize(18);await setColorScope('desktop',1440);
  if(!await tab.locator('#leftTabElements').isVisible())await tab.locator('#editorMenu').click();if(await tab.locator('#leftTabElements').getAttribute('aria-selected')!=='true')await tab.locator('#leftTabElements').click();
  const componentToggle=tab.locator('#editorPersistentComponentLibrary .element-group-title');if(await componentToggle.getAttribute('aria-expanded')!=='true')await componentToggle.click();
  const componentPanel=tab.locator('#componentLibrary'),componentRows=componentPanel.locator('[data-library-entry-id]');await componentPanel.getByText(/Még nincs mentett komponens/).waitFor();assert.equal(await componentRows.count(),0);
  const componentMode=componentPanel.locator('#componentLibraryShortcutMode');await componentMode.waitFor({state:'visible'});await componentMode.selectOption('favorites');assert.equal(await componentRows.count(),0);await componentMode.selectOption('all');
  const label=site==='site-default'?'Primary saját komponens':'Peer saját komponens';
  await componentPanel.locator('#componentLibraryCaptureName').fill(label);const masterWrite=tab.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===(site==='site-default'?'/api/admin/editor-components':'/creator/scopepeer/editor-components'));await componentPanel.locator('[data-library-action="create"]').click();const masterResp=await masterWrite;assert.equal(masterResp.status(),200,await masterResp.text());await componentPanel.locator('#componentLibraryDetail').getByRole('heading',{name:label,exact:true}).waitFor();assert.equal(await componentRows.count(),1);
  const componentId=await componentRows.first().getAttribute('data-library-entry-id'),star=componentPanel.locator('[data-library-favorite-id="'+componentId+'"]');assert.equal(await star.getAttribute('aria-pressed'),'false');
  const favWrite=tab.waitForResponse(r=>r.request().method()==='PUT'&&new URL(r.url()).pathname===preferencePath&&Object.hasOwn(r.request().postDataJSON(),'componentFavoriteRefs'));
  await star.click();assert.equal((await favWrite).status(),200);await tab.waitForFunction(id=>document.querySelector('[data-library-favorite-id="'+id+'"]')?.getAttribute('aria-pressed')==='true',componentId);
  const ownRef={siteId:site,componentId};const ownPref=()=>DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind(ownerId).first();
  assert.deepEqual(JSON.parse((await ownPref()).preferences_json).componentFavoriteRefs,[ownRef]);assert.deepEqual(JSON.parse((await ownPref()).preferences_json).componentRecentRefs??[],[]);
  await componentMode.selectOption('favorites');assert.equal(await componentRows.count(),1);await componentMode.selectOption('recent');assert.equal(await componentRows.count(),0);await componentMode.selectOption('all');
  const componentUse=tab.waitForResponse(r=>r.request().method()==='PUT'&&new URL(r.url()).pathname===preferencePath&&Object.hasOwn(r.request().postDataJSON(),'componentRecentRefs'));
  await componentPanel.locator('[data-library-action="insert-copy"]').click();assert.equal((await componentUse).status(),200);assert.deepEqual(JSON.parse((await ownPref()).preferences_json).componentRecentRefs,[ownRef]);
  await tab.locator('#undo').click();assert.equal(await tab.locator('#canvas .node[data-public-heading]').count(),1);assert.deepEqual(await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=? AND site_id=?').bind(id,site).first(),beforeShortcuts);
  if(site==='site-default')primaryComponentRef=ownRef;else {assert.notEqual(componentId,primaryComponentRef.componentId);const pref=JSON.parse((await DB.prepare('SELECT preferences_json FROM editor_preferences WHERE user_id=?').bind('primary-scope-admin').first()).preferences_json);assert.deepEqual(pref.componentFavoriteRefs,[primaryComponentRef]);assert.equal(pref.componentRecentRefs.length,2);assert.deepEqual(pref.componentRecentRefs[1],primaryComponentRef);assert.equal(pref.componentRecentRefs[0].siteId,primaryComponentRef.siteId);assert.notEqual(pref.componentRecentRefs[0].componentId,primaryComponentRef.componentId)}
  // Real site-shared variant catalog, independent of immutable component
  // snapshots/history, with two distinct own masters and a controlled switch.
  await componentMode.selectOption('all');await componentPanel.locator('[data-library-entry-id="'+componentId+'"]').click();await componentPanel.locator('#componentLibraryDetail').getByRole('heading',{name:label,exact:true}).waitFor();
  const altLabel=label+' – nagy';await componentPanel.locator('#componentLibraryVariantName').fill(altLabel);
  const altResponse=tab.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===(site==='site-default'?'/api/admin/editor-components':'/creator/scopepeer/editor-components')&&r.request().postDataJSON().action==='create');
  await componentPanel.locator('[data-library-action="create-variant"]').click();const altResult=await altResponse;assert.equal(altResult.status(),200,await altResult.text());const altId=(await altResult.json()).data.id;assert.notEqual(altId,componentId);await componentPanel.locator('#componentLibraryDetail').getByRole('heading',{name:altLabel,exact:true}).waitFor();
  const familyUi=componentPanel.locator('#componentFamilyLibrary'),familyAction=kind=>familyUi.locator('[data-family-action="'+kind+'"]');
  if(!await familyUi.evaluate(el=>el.open))await familyUi.locator(':scope > summary').click();await familyUi.locator('#componentFamilyStatus').filter({hasText:'0 család · 0. katalógusverzió'}).waitFor();
  const familyName=site==='site-default'?'Primary shared sizes':'Peer shared sizes';await familyUi.locator('#componentFamilyName').fill(familyName);await familyUi.locator('#componentFamilyNewAxis').fill('Méret');await familyUi.locator('#componentFamilyNewValues').fill('Kicsi, Nagy');
  const familySave=async(action,rev)=>{const response=tab.waitForResponse(r=>r.request().method()==='POST'&&r.request().postDataJSON()?.action==='family-registry-save');await familyAction(action).click();const result=await response;assert.equal(result.status(),200,await result.text());const registry=(await result.json()).data.registry;assert.equal(registry.revision,rev);await familyUi.locator('#componentFamilyStatus').filter({hasText:'Családkatalógus mentve · '+rev+'. verzió'}).waitFor();return registry};
  let ownFamily=await familySave('create',1);const familyMatrix=familyUi.locator('#componentFamilyCombinationMatrix');await familyMatrix.locator(':scope > summary').click();assert.match(await familyMatrix.locator(':scope > summary').textContent(),/0\/2 aktív · 2 üres/);
  for(const [target,idx,rev] of [[componentId,0,2],[altId,1,3]]){const value=ownFamily.families[0].axes[0].values[idx];await familyMatrix.locator('[data-matrix-state="empty"]').filter({hasText:value.label}).click();assert.equal(await familyUi.locator('#componentFamilyMemberSelect').inputValue(),'');assert.equal(await familyUi.locator('#componentFamilyCoordinate-0').inputValue(),value.id);assert.equal(await familyAction('set-member').isEnabled(),false);await familyUi.locator('#componentFamilyMemberSelect').selectOption(target);assert.equal(await familyUi.locator('#componentFamilyCoordinate-0').inputValue(),value.id);assert.equal(await familyAction('set-member').isEnabled(),true);ownFamily=await familySave('set-member',rev)}
  assert.match(await familyMatrix.locator(':scope > summary').textContent(),/2\/2 aktív · 0 üres/);assert.equal(await familyMatrix.locator('[data-matrix-state="occupied"]').count(),2);
  const csvBefore=await DB.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id=? AND key='site'").bind(site).first();const csvRequests=[];const trackCsv=req=>{if(new URL(req.url()).pathname.endsWith('/editor-components'))csvRequests.push({method:req.method(),query:new URL(req.url()).searchParams})};tab.on('request',trackCsv);
  await familyMatrix.locator('#componentFamilyMatrixAxis-0').selectOption(ownFamily.families[0].axes[0].values[1].id);await familyMatrix.locator('#componentFamilyMatrixState').selectOption('empty');await familyMatrix.getByText('Találat: 0 · 1/1. oldal').waitFor();assert.equal(await familyAction('matrix-export').isDisabled(),true);await familyMatrix.locator('#componentFamilyMatrixState').selectOption('occupied');await familyMatrix.getByText('Találat: 1 · 1/1. oldal').waitFor();assert.deepEqual(await DB.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id=? AND key='site'").bind(site).first(),csvBefore);const [csvDownload]=await Promise.all([tab.waitForEvent('download'),familyAction('matrix-export').click()]);const ownCsv=readFileSync(await csvDownload.path(),'utf8');await familyUi.locator('#componentFamilyStatus').filter({hasText:'lefedettség letöltve'}).waitFor();tab.off('request',trackCsv);assert.equal(csvDownload.suggestedFilename(),'youfreely-varians-lefedettseg.csv');assert.equal(ownCsv.charCodeAt(0),0xfeff);assert.equal(ownCsv.trimEnd().split('\r\n').length,2);assert.ok(ownCsv.includes(familyName)&&ownCsv.includes(altLabel)&&ownCsv.includes('"Nagy"'));assert.ok(!ownCsv.includes(componentId)&&!ownCsv.includes(altId)&&!ownCsv.includes(site==='site-default'?'Peer shared sizes':'Primary shared sizes'));assert.deepEqual(csvRequests.map(r=>[r.method,r.query.get('families'),r.query.get('expectedSiteId')]),[['GET','1',site],['GET',null,site],['GET','1',site]]);assert.deepEqual(await DB.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id=? AND key='site'").bind(site).first(),csvBefore);
  await familyAction('matrix-clear').click();await familyMatrix.getByText('Találat: 2 · 1/1. oldal').waitFor();if(await familyMatrix.evaluate(el=>el.open))await familyMatrix.locator(':scope > summary').click();
  const siteRecord=JSON.parse((await DB.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id=? AND key='site'").bind(site).first()).value_json);assert.deepEqual(siteRecord.editorComponentFamilies,ownFamily);
  const slotUi=componentPanel.locator('#componentFamilySlotLibrary'),slotAction=kind=>slotUi.locator('[data-slot-action="'+kind+'"]');
  if(!await slotUi.evaluate(el=>el.open))await slotUi.locator(':scope > summary').click();await slotUi.locator('#componentFamilySlotStatus').filter({hasText:'0. szöveghely-katalógusverzió'}).waitFor();
  await slotUi.locator('#componentFamilySlotName').fill('Fő cím');
  const slotSave=async(action,rev)=>{const reply=tab.waitForResponse(r=>r.request().method()==='POST'&&r.request().postDataJSON()?.action==='family-slots-save');await slotAction(action).click();const result=await reply;assert.equal(result.status(),200,await result.text());const registry=(await result.json()).data.registry;assert.equal(registry.revision,rev);await slotUi.locator('#componentFamilySlotStatus').filter({hasText:'Szöveghelyek mentve · '+rev+'. verzió'}).waitFor();return registry};
  let ownSlots=await slotSave('create',1);for(const [target,rev] of [[componentId,2],[altId,3]]){await slotUi.locator('#componentFamilySlotMaster').selectOption(target);await slotAction('load-layers').click();const layerChoice=slotUi.locator('#componentFamilySlotLayer');await slotUi.locator('#componentFamilySlotStatus').filter({hasText:/kompatibilis szövegréteg/}).waitFor();await layerChoice.waitFor({state:'visible',timeout:5000}).catch(async e=>{throw Error('Slot layer options: '+await slotUi.innerText()+'; '+e.message)});const ids=await layerChoice.locator('option').evaluateAll(o=>o.map(x=>x.value).filter(Boolean));assert.ok(ids.length>0);await layerChoice.selectOption(ids[0]);ownSlots=await slotSave('bind',rev)}
  await slotUi.locator('#componentFamilySlotName').fill('Saját URL');await slotUi.locator('#componentFamilySlotKind').selectOption('link-url');ownSlots=await slotSave('create',4);
  const ownTypedSlot=ownSlots.families[0].slots.find(s=>s.kind==='link-url');await slotUi.locator('#componentFamilySlotSelect').selectOption(ownTypedSlot.id);
  for(const [target,rev] of [[componentId,5],[altId,6]]){await slotUi.locator('#componentFamilySlotMaster').selectOption(target);await slotAction('load-layers').click();const layerChoice=slotUi.locator('#componentFamilySlotLayer');await slotUi.locator('#componentFamilySlotStatus').filter({hasText:/kompatibilis hivatkozásréteg/}).waitFor();await layerChoice.waitFor({state:'visible',timeout:5000});const ids=await layerChoice.locator('option').evaluateAll(o=>o.map(x=>x.value).filter(Boolean));assert.equal(ids.length,1);await layerChoice.selectOption(ids[0]);ownSlots=await slotSave('bind',rev)}
  const persistedSlots=JSON.parse((await DB.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id=? AND key='site'").bind(site).first()).value_json);assert.deepEqual(persistedSlots.editorComponentFamilySlots,ownSlots);assert.deepEqual(persistedSlots.editorComponentFamilies,ownFamily);
  await slotUi.locator('#componentFamilySlotName').fill('Saját asztali szín');await slotUi.locator('#componentFamilySlotKind').selectOption('desktop-text-color');ownSlots=await slotSave('create',7);
  const ownColorSlot=ownSlots.families[0].slots.find(s=>s.kind==='desktop-text-color');await slotUi.locator('#componentFamilySlotSelect').selectOption(ownColorSlot.id);
  for(const [target,rev] of [[componentId,8],[altId,9]]){await slotUi.locator('#componentFamilySlotMaster').selectOption(target);await slotAction('load-layers').click();const layerChoice=slotUi.locator('#componentFamilySlotLayer');await slotUi.locator('#componentFamilySlotStatus').filter({hasText:/kompatibilis asztali színréteg/}).waitFor();await layerChoice.waitFor({state:'visible',timeout:5000});const ids=await layerChoice.locator('option').evaluateAll(o=>o.map(x=>x.value).filter(Boolean));assert.equal(ids.length,1);await layerChoice.selectOption(ids[0]);ownSlots=await slotSave('bind',rev);}
  for(const [kind,name,fieldLabel,rev] of [['tablet-text-color','Saját tablet szín','tablet színréteg',10],['mobile-text-color','Saját telefon szín','telefonos színréteg',13]]){
   await slotUi.locator('#componentFamilySlotName').fill(name);await slotUi.locator('#componentFamilySlotKind').selectOption(kind);ownSlots=await slotSave('create',rev);
   const scopedSlot=ownSlots.families[0].slots.find(s=>s.kind===kind);await slotUi.locator('#componentFamilySlotSelect').selectOption(scopedSlot.id);
   for(const [target,bindRev] of [[componentId,rev+1],[altId,rev+2]]){await slotUi.locator('#componentFamilySlotMaster').selectOption(target);await slotAction('load-layers').click();const choice=slotUi.locator('#componentFamilySlotLayer');await slotUi.locator('#componentFamilySlotStatus').filter({hasText:'kompatibilis '+fieldLabel}).waitFor();await choice.waitFor({state:'visible',timeout:5000});const ids=await choice.locator('option').evaluateAll(o=>o.map(x=>x.value).filter(Boolean));assert.equal(ids.length,1);await choice.selectOption(ids[0]);ownSlots=await slotSave('bind',bindRev);}
  }
  for(const [kind,name,rev] of [[slotKindFor('desktop'),'Saját asztali '+styleSearch,16],[slotKindFor('tablet'),'Saját tablet '+styleSearch,18],[slotKindFor('mobile'),'Saját telefon '+styleSearch,20]]){
   await slotUi.locator('#componentFamilySlotName').fill(name);const beforeFilter=await DB.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id=? AND key='site'").bind(site).first();await slotUi.locator('#componentFamilySlotKindScope').selectOption(kind.split('-')[0]);await slotUi.locator('#componentFamilySlotKindSearch').fill(kind);await slotUi.getByText('1 / 26 mezőhelytípus').waitFor();await slotUi.locator('#componentFamilySlotKind').selectOption(kind);assert.deepEqual(await DB.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id=? AND key='site'").bind(site).first(),beforeFilter,'slot kind filters are local only');ownSlots=await slotSave('create',rev);
   const scopedSlot=ownSlots.families[0].slots.find(s=>s.kind===kind);await slotUi.locator('#componentFamilySlotSelect').selectOption(scopedSlot.id);
   await slotAction('load-batch').click();await slotUi.locator('#componentFamilySlotStatus').filter({hasText:'A mesterek ellenőrizve'}).waitFor();
   assert.equal(await slotUi.locator('[data-slot-batch-master]').count(),2);assert.equal(await slotAction('bind-many').isDisabled(),true,'no implicit candidate selection');
   for(const target of [componentId,altId]){const choice=slotUi.locator('[data-slot-batch-master="'+target+'"]');assert.equal(await choice.inputValue(),'');const ids=await choice.locator('option').evaluateAll(o=>o.map(x=>x.value).filter(Boolean));assert.equal(ids.length,1);await choice.selectOption(ids[0]);}
   assert.equal(await slotAction('bind-many').isEnabled(),true);ownSlots=await slotSave('bind-many',rev+1);
   assert.deepEqual(ownSlots.families[0].slots.find(s=>s.kind===kind).bindings.map(b=>b.componentId).sort(),[componentId,altId].sort());
  }
  assert.equal(ownSlots.families[0].slots.length,8);
  const coverageBoard=slotUi.locator('#componentFamilySlotCoverage');assert.match(await coverageBoard.locator(':scope > summary').textContent(),/16\/16 aktuális kötés/);
  await coverageBoard.locator(':scope > summary').click();const coverageBefore=JSON.parse((await DB.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id=? AND key='site'").bind(site).first()).value_json);await slotAction('verify-coverage').click();await slotUi.locator('#componentFamilySlotStatus').filter({hasText:'Ellenőrzés kész'}).waitFor();await coverageBoard.getByText('Ellenőrzött: 16 · inkompatibilis: 0 · hozzárendelhető: 0 · nincs kompatibilis réteg: 0').waitFor();assert.equal(await coverageBoard.locator('[data-coverage-verification="verified"]').count(),16);assert.deepEqual(JSON.parse((await DB.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id=? AND key='site'").bind(site).first()).value_json),coverageBefore);
  const coverageMember=coverageBoard.locator('[data-coverage-master="'+componentId+'"]');await coverageMember.locator(':scope > summary').click();
  assert.equal(await coverageMember.locator('[data-coverage-state="current"]').count(),8);const jumpSlot=ownSlots.families[0].slots.find(s=>s.kind===slotKindFor('mobile'));
  await coverageMember.locator('[data-coverage-slot="'+jumpSlot.id+'"]').click();assert.equal(await slotUi.locator('#componentFamilySlotSelect').inputValue(),jumpSlot.id);assert.equal(await slotUi.locator('#componentFamilySlotMaster').inputValue(),componentId);
  assert.match(await coverageBoard.locator(':scope > summary').textContent(),/16\/16 aktuális kötés/);
  if(await coverageBoard.evaluate(el=>el.open))await coverageBoard.locator(':scope > summary').click();
  if(await slotUi.evaluate(el=>el.open))await slotUi.locator(':scope > summary').click();

  if(site==='site-default'){
   primaryFamilyRegistry=ownFamily;
   const q=new URLSearchParams({families:'1',expectedOwnerId:'primary-scope-collab',expectedSiteId:'site-default'});
   const shared=await worker.fetch(new Request(origin+'/api/admin/editor-components?'+q,{headers:{Cookie:'sanci9517_session='+collabToken}}),env,{});assert.equal(shared.status,200,await shared.clone().text());assert.deepEqual((await shared.json()).data.registry,ownFamily);
  }else{
   const primarySettings=JSON.parse((await DB.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id='site-default' AND key='site'").first()).value_json);assert.deepEqual(primarySettings.editorComponentFamilies,primaryFamilyRegistry);assert.notEqual(ownFamily.families[0].id,primaryFamilyRegistry.families[0].id);
   const brand=await worker.fetch(new Request(origin+'/creator/scopepeer/brand',{method:'PUT',headers:{Cookie:'__Host-creator=scopepeer:'+peerToken,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({name:'Peer admin brand',logoId:null,revision:0})}),env,{});assert.equal(brand.status,200,await brand.clone().text());
   const afterBrand=JSON.parse((await DB.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id=? AND key='site'").bind(site).first()).value_json);assert.deepEqual(afterBrand.editorComponentFamilies,ownFamily);
   const ownPublic=await worker.fetch(new Request(origin+'/creator/scopepeer/home-settings',{headers:{Cookie:'__Host-creator=scopepeer:'+peerToken}}),env,{});assert.equal(ownPublic.status,200);assert.ok(!(await ownPublic.text()).includes(ownFamily.families[0].id));
  }
  await familyUi.locator('[data-family-member-id="'+componentId+'"]').locator('[data-family-action="open-member"]').click();await componentPanel.locator('#componentLibraryDetail').getByRole('heading',{name:label,exact:true}).waitFor();
  await componentPanel.locator('[data-library-action="insert-linked"]').click();await componentPanel.locator('#componentLibraryInstance').waitFor();
  const directPicker=componentPanel.locator('#componentFamilyPicker'),directChoice=directPicker.locator('#componentFamilyPickerChoice');
  await directPicker.locator('[data-library-action="family-picker-load"]').click();await directChoice.waitFor({state:'visible'});assert.deepEqual(await directChoice.locator('option').evaluateAll(x=>x.map(o=>o.value)),['',altId]);await directChoice.selectOption(altId);await directPicker.locator('[data-library-action="family-picker-compare"]').click();await componentPanel.locator('[data-library-action="switch-alternative"]:enabled').waitFor();
  const exactFamilyCheckpoint=tab.waitForResponse(r=>new URL(r.url()).searchParams.get('familyId')===ownFamily.families[0].id&&new URL(r.url()).searchParams.get('checkpoint')==='1');
  await componentPanel.locator('[data-library-action="switch-alternative"]').click();await componentPanel.locator('[data-library-action="confirm"]').click();
  const checkpointResult=await exactFamilyCheckpoint;assert.equal(checkpointResult.status(),200,await checkpointResult.text());const receipt=(await checkpointResult.json()).data.familySelection;
  assert.equal(receipt.familyId,ownFamily.families[0].id);assert.equal(receipt.catalogRevision,3);assert.equal(receipt.source.componentId,componentId);assert.equal(receipt.target.componentId,altId);
  await componentPanel.locator('[data-library-action="open-instance"]').click();await componentPanel.locator('#componentLibraryDetail').getByRole('heading',{name:altLabel,exact:true}).waitFor();
  await tab.locator('#undo').click();await componentPanel.locator('[data-library-action="open-instance"]').click();await componentPanel.locator('#componentLibraryDetail').getByRole('heading',{name:label,exact:true}).waitFor();
  // C2: explicitly move the active source master to a new revision;
  // the existing declaration and inserted pin are exact immutable version 1.
  await componentPanel.locator('#componentLibraryRename').fill(label+' – új mester');
  const sourceRename=tab.waitForResponse(r=>r.request().method()==='POST'&&r.request().postDataJSON()?.action==='rename');
  await componentPanel.locator('[data-library-action="rename"]').click();const sourceRenamed=await sourceRename;assert.equal(sourceRenamed.status(),200,await sourceRenamed.text());await componentPanel.locator('#componentLibraryDetail').getByRole('heading',{name:label+' – új mester',exact:true}).waitFor();
  // The current r2 mappings can be added without consuming the immutable
  // r1 declarations still used by the linked instance on the canvas.
  if(!await slotUi.evaluate(el=>el.open))await slotUi.locator(':scope > summary').click();
  await slotUi.locator('#componentFamilySlotSelect').waitFor();
  const mapMode=process.env.YOUFREELY_TEST_MASTER_MAP==='1',afterMapSlotRevision=mapMode?22:29;
  if(mapMode){
   const initialMapping=structuredClone(ownSlots);assert.equal(initialMapping.revision,21);
   await slotUi.locator('#componentFamilySlotMapMaster').selectOption(componentId);await slotAction('load-master-map').click();await slotUi.getByText('0 kiválasztott mezőhely · egyetlen katalógusmentés').waitFor();
   assert.equal(await slotAction('bind-master-map').isDisabled(),true);
   for(const slot of ownSlots.families[0].slots){const row=slotUi.locator('[data-slot-map-id="'+slot.id+'"]');const ids=await row.locator('option').evaluateAll(o=>o.map(x=>x.value).filter(Boolean));assert.equal(ids.length,1);await row.selectOption(ids[0]);}
   assert.equal(await slotAction('bind-master-map').isEnabled(),true);assert.deepEqual(JSON.parse((await DB.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id=? AND key='site'").bind(site).first()).value_json).editorComponentFamilySlots,initialMapping);
   ownSlots=await slotSave('bind-master-map',afterMapSlotRevision);for(const slot of ownSlots.families[0].slots){assert.deepEqual(slot.bindings.filter(b=>b.componentId===componentId).map(b=>b.masterRevision).sort(),[1,2]);assert.deepEqual(slot.bindings.filter(b=>b.componentId===altId),initialMapping.families[0].slots.find(s=>s.id===slot.id).bindings.filter(b=>b.componentId===altId));}
  }else{
  for(const [kind,rev] of [['plain-text',22],['link-url',23],['desktop-text-color',24],['tablet-text-color',25],['mobile-text-color',26],[slotKindFor('desktop'),27],[slotKindFor('tablet'),28],[slotKindFor('mobile'),29]]){
   const slot=ownSlots.families[0].slots.find(s=>s.kind===kind);await slotUi.locator('#componentFamilySlotSelect').selectOption(slot.id);
   await slotUi.locator('#componentFamilySlotMaster').selectOption(componentId);await slotAction('load-layers').click();const layerChoice=slotUi.locator('#componentFamilySlotLayer');await layerChoice.waitFor({state:'visible',timeout:5000});const ids=await layerChoice.locator('option').evaluateAll(o=>o.map(x=>x.value).filter(Boolean));assert.equal(ids.length,1);await layerChoice.selectOption(ids[0]);ownSlots=await slotSave('bind',rev);
   assert.deepEqual(ownSlots.families[0].slots.find(s=>s.kind===kind).bindings.filter(b=>b.componentId===componentId).map(b=>b.masterRevision).sort(),[1,2]);
  }
  }
  if(await slotUi.evaluate(el=>el.open))await slotUi.locator(':scope > summary').click();
  // Explicitly modify the authored text inside the pinned instance.
  const linkedWrapper=await tab.locator('#canvas .node.selected').getAttribute('data-node-id');assert.ok(linkedWrapper);
  const wrappedLink=tab.locator('#canvas .node[data-node-id="'+linkedWrapper+'"] .node').first();await wrappedLink.waitFor();
  await wrappedLink.evaluate(el=>el.click());
  if(!await tab.locator('#inspectorTabContent').isVisible())await tab.locator('#openInspector').click();
  await tab.locator('#inspectorTabContent').click();const exactLocalText=site==='site-default'?'Primary own override':'Peer own override',exactLocalHref=site==='site-default'?'/p/primary-local':'https://example.org/peer-local';
  await tab.getByRole('textbox',{name:'Szöveg tartalma',exact:true}).fill(exactLocalText);
  await tab.locator('[data-content-key="href"] input').fill(exactLocalHref);await tab.locator('[data-content-key="href"] input').press('Tab');
  const exactLocalColor=site==='site-default'?'#aabbcc':'#bb3355',exactTabletColor=site==='site-default'?'#123456':'#456789',exactMobileColor=site==='site-default'?'#abcdef':'#fedcba';const exactDesktopFont=site==='site-default'?38:40,exactTabletFont=site==='site-default'?27:28,exactMobileFont=radiusSlots&&site==='site-default'?0:site==='site-default'?20:22;await setDesktopColor(exactLocalColor);await setFontSize(exactDesktopFont);await setColorScope('tablet',800,exactTabletColor);await setFontSize(exactTabletFont);await setColorScope('mobile',600,exactMobileColor);await setFontSize(exactMobileFont);await setColorScope('desktop',1440);
  await tab.locator('#canvas .node[data-node-id="'+linkedWrapper+'"]').evaluate(el=>el.click());
  if(!await componentPanel.isVisible()){if(!await tab.locator('#leftTabElements').isVisible())await tab.locator('#editorMenu').click();if(await tab.locator('#leftTabElements').getAttribute('aria-selected')!=='true')await tab.locator('#leftTabElements').click();if(await componentToggle.getAttribute('aria-expanded')!=='true')await componentToggle.click();}
  await directPicker.locator('[data-library-action="family-picker-load"]').click();await directChoice.waitFor({state:'visible'});await directChoice.selectOption(altId);await directPicker.locator('[data-library-action="family-picker-compare"]').click();await componentPanel.locator('[data-library-action="switch-alternative"]:enabled').waitFor();
  assert.match(await componentPanel.locator('#componentLibraryComparison').innerText(),new RegExp(exactLocalText));assert.ok((await componentPanel.locator('#componentLibraryComparison').innerText()).includes(exactLocalHref));assert.ok((await componentPanel.locator('#componentLibraryComparison').innerText()).includes(exactLocalColor));assert.ok((await componentPanel.locator('#componentLibraryComparison').innerText()).includes(exactTabletColor));assert.ok((await componentPanel.locator('#componentLibraryComparison').innerText()).includes(exactMobileColor));for(const v of [exactDesktopFont,exactTabletFont,exactMobileFont])assert.ok((await componentPanel.locator('#componentLibraryComparison').innerText()).includes(selectStyleSlots||colorStyleSlots?styleValue(v):v+'px'));
  const exactSlotCheckpoint=tab.waitForResponse(r=>new URL(r.url()).searchParams.get('familySlotRevision')===String(afterMapSlotRevision)&&new URL(r.url()).searchParams.get('familySourceRevision')==='2'&&new URL(r.url()).searchParams.get('familyPinnedRevision')==='1'&&new URL(r.url()).searchParams.get('checkpoint')==='1');
  await componentPanel.locator('[data-library-action="switch-alternative"]').click();await componentPanel.locator('[data-library-action="confirm"]').click();
  const slotResult=await exactSlotCheckpoint;assert.equal(slotResult.status(),200,await slotResult.text());const slotReceipt=(await slotResult.json()).data.familySlotSelection;
  assert.equal(slotReceipt.sourceCheckpoint.componentId,componentId);assert.equal(slotReceipt.sourceCheckpoint.sourceRevision,1);assert.equal(slotReceipt.pairs.length,8);assert.deepEqual(slotReceipt.pairs.slice(2).map(p=>p.kind),['desktop-text-color','tablet-text-color','mobile-text-color',slotKindFor('desktop'),slotKindFor('tablet'),slotKindFor('mobile')]);assert.equal(slotReceipt.pairs[0].target.componentId,altId);assert.equal(slotReceipt.pairs[1].kind,'link-url');assert.equal(slotReceipt.pairs[1].target.field,'href');
  await tab.waitForFunction(()=>document.querySelector('#componentLibrary')?.getAttribute('aria-busy')==='false');assert.match(await tab.locator('#canvas .node[data-node-id="'+linkedWrapper+'"]').innerText(),new RegExp(exactLocalText));
  await componentPanel.locator('[data-library-action="open-instance"]').click();await componentPanel.locator('#componentLibraryDetail').getByRole('heading',{name:altLabel,exact:true}).waitFor();
  const checkLink=async()=>{await tab.locator('#canvas .node[data-node-id="'+linkedWrapper+'"] .node').first().evaluate(el=>el.click());if(!await tab.locator('#inspectorTabContent').isVisible())await tab.locator('#openInspector').click();await tab.locator('#inspectorTabContent').click();assert.equal(await tab.locator('[data-content-key="href"] input').inputValue(),exactLocalHref);await tab.locator('#inspectorTabDesign').click();await tab.getByRole('searchbox',{name:'Beállítás keresése'}).fill('Szöveg alapszíne');assert.equal(await tab.locator('[data-property-id="typography.color"] input[type="color"]').inputValue(),exactLocalColor);await tab.getByRole('searchbox',{name:'Beállítás keresése'}).fill('');
   for(const [scope,width,color,font] of [['desktop',1440,exactLocalColor,exactDesktopFont],['tablet',800,exactTabletColor,exactTabletFont],['mobile',600,exactMobileColor,exactMobileFont]]){
    await setColorScope(scope,width);await tab.locator('#inspectorTabDesign').click();await tab.getByRole('searchbox',{name:'Beállítás keresése'}).fill('Szöveg alapszíne');assert.equal(await tab.locator('[data-property-id="typography.color"] input[type="color"]').inputValue(),color);await tab.getByRole('searchbox',{name:'Beállítás keresése'}).fill(styleSearch);assert.equal(await tab.locator('[data-property-id="'+styleId+'"] '+styleControl+'').inputValue(),styleValue(font));await tab.getByRole('searchbox',{name:'Beállítás keresése'}).fill('');
   }await setColorScope('desktop',1440);assert.match(await tab.locator('#canvas .node[data-node-id="'+linkedWrapper+'"]').innerText(),new RegExp(exactLocalText));await tab.locator('#canvas .node[data-node-id="'+linkedWrapper+'"]').evaluate(el=>el.click())};
  await checkLink();await tab.locator('#undo').click();await checkLink();await tab.locator('#redo').click();await checkLink();
  // Undo the variant, two overrides, linked insert, master href edit and
  // temporary source link insertion; the original draft is unchanged.
  for(let i=0;i<18;i++)await tab.locator('#undo').click();
  assert.equal(await tab.locator('#canvas .node[data-node-id="'+sourceLinkId+'"]').count(),0);
  assert.equal(await tab.locator('#canvas .node[data-public-heading]').count(),1);assert.deepEqual(await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=? AND site_id=?').bind(id,site).first(),beforeShortcuts);
  // Portable family structure: actual download and explicit import as a new
  // empty own family, with no imported master, slot, source or tenant IDs.
  if(!await componentPanel.isVisible()){if(!await tab.locator('#leftTabElements').isVisible())await tab.locator('#editorMenu').click();if(await tab.locator('#leftTabElements').getAttribute('aria-selected')!=='true')await tab.locator('#leftTabElements').click();if(await componentToggle.getAttribute('aria-expanded')!=='true')await componentToggle.click();}
  if(!await familyUi.evaluate(el=>el.open))await familyUi.locator(':scope > summary').click();await familyUi.locator('#componentFamilySelect').selectOption(ownFamily.families[0].id);
  const [familyDownload]=await Promise.all([tab.waitForEvent('download'),familyAction('export-blueprint').click()]);assert.equal(familyDownload.suggestedFilename(),'youfreely-csaladsablon.json');const exportedFamily=JSON.parse(readFileSync(await familyDownload.path(),'utf8'));
  assert.deepEqual(exportedFamily,{format:'youfreely-component-family-blueprint',version:1,name:familyName,axes:[{label:'Méret',values:['Kicsi','Nagy']}]});assert.ok(!JSON.stringify(exportedFamily).includes(ownFamily.families[0].id));assert.ok(!JSON.stringify(exportedFamily).includes(componentId));
  if(site==='site-default')primaryFamilyBlueprint=exportedFamily;const incomingFamilyBlueprint=primaryFamilyBlueprint;
  const blueprintInput=familyUi.locator('#componentFamilyBlueprintFile');await blueprintInput.setInputFiles({name:'invalid-family.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...incomingFamilyBlueprint,componentId}))});await familyUi.locator('#componentFamilyError').filter({hasText:'érvénytelen Youfreely családsablon'}).waitFor();assert.equal(await familyAction('import-blueprint').count(),0);
  await blueprintInput.setInputFiles({name:'family.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(incomingFamilyBlueprint))});await familyUi.getByText('Ellenőrzött sablon: '+incomingFamilyBlueprint.name+' · 1 tengely').waitFor();
  const freshBlueprintName=site==='site-default'?'Primary own empty blueprint':'Peer own empty blueprint';await familyUi.locator('#componentFamilyBlueprintName').fill(freshBlueprintName);const oldBlueprintFamily=ownFamily;ownFamily=await familySave('import-blueprint',4);
  assert.deepEqual(ownFamily.families[0],oldBlueprintFamily.families[0]);const importedFamily=ownFamily.families[1];assert.equal(importedFamily.name,freshBlueprintName);assert.deepEqual(importedFamily.members,[]);assert.notEqual(importedFamily.id,oldBlueprintFamily.families[0].id);assert.notEqual(importedFamily.axes[0].id,oldBlueprintFamily.families[0].axes[0].id);assert.deepEqual(importedFamily.axes[0].values.map(v=>v.label),incomingFamilyBlueprint.axes[0].values);
  const afterBlueprint=JSON.parse((await DB.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id=? AND key='site'").bind(site).first()).value_json);assert.deepEqual(afterBlueprint.editorComponentFamilies,ownFamily);assert.equal(afterBlueprint.editorComponentFamilySlots.families.length,1);assert.equal(afterBlueprint.editorComponentFamilySlots.families[0].familyId,oldBlueprintFamily.families[0].id);assert.deepEqual(await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=? AND site_id=?').bind(id,site).first(),beforeShortcuts);if(site==='site-default')primaryFamilyRegistry=ownFamily;
  // V2 metadata transfer: use the original family (not the empty v1 copy),
  // export only named slot types and import with a joint own family+slot CAS.
  await familyUi.locator('#componentFamilySelect').selectOption(oldBlueprintFamily.families[0].id);
  const [v2File]=await Promise.all([tab.waitForEvent('download'),familyAction('export-blueprint-v2').click()]);assert.equal(v2File.suggestedFilename(),'youfreely-csaladsablon-mezohelyekkel.json');const exportedV2=JSON.parse(readFileSync(await v2File.path(),'utf8'));
  assert.equal(exportedV2.version,2);assert.equal(exportedV2.name,familyName);assert.deepEqual(exportedV2.slots,ownSlots.families[0].slots.map(s=>({name:s.name,kind:s.kind})));assert.equal(exportedV2.slots.length,8);assert.ok(!JSON.stringify(exportedV2).includes(componentId));assert.ok(!JSON.stringify(exportedV2).includes(ownSlots.families[0].slots[0].id));if(site==='site-default')primaryFamilyBlueprintV2=exportedV2;
  const incomingV2=primaryFamilyBlueprintV2;await blueprintInput.setInputFiles({name:'invalid-v2.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...incomingV2,slots:[{...incomingV2.slots[0],bindings:[]}]}))});await familyUi.locator('#componentFamilyError').filter({hasText:'érvénytelen Youfreely családsablon'}).waitFor();assert.equal(await familyAction('import-blueprint').count(),0);
  await blueprintInput.setInputFiles({name:'family-v2.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(incomingV2))});await familyUi.getByText('8 üres mezőhely, kötés és mester nélkül').waitFor();const beforeV2Family=ownFamily,beforeV2Slots=ownSlots;await familyUi.locator('#componentFamilyBlueprintName').fill(site==='site-default'?'Primary own V2 blueprint':'Peer own V2 blueprint');const v2Response=tab.waitForResponse(r=>r.request().method()==='POST'&&r.request().postDataJSON()?.action==='family-blueprint-v2-import');await familyAction('import-blueprint').click();const v2Result=await v2Response;assert.equal(v2Result.status(),200,await v2Result.text());const v2Data=(await v2Result.json()).data;ownFamily=v2Data.catalog;ownSlots=v2Data.registry;assert.equal(ownFamily.revision,5);assert.equal(ownSlots.revision,afterMapSlotRevision+1);assert.deepEqual(ownFamily.families.slice(0,2),beforeV2Family.families);assert.deepEqual(ownSlots.families[0],beforeV2Slots.families[0]);const newV2Family=ownFamily.families[2],newV2Slots=ownSlots.families[1];assert.equal(newV2Family.id,v2Data.familyId);assert.equal(newV2Slots.familyId,newV2Family.id);assert.deepEqual(newV2Family.members,[]);assert.deepEqual(newV2Slots.slots.map(s=>({name:s.name,kind:s.kind})),incomingV2.slots);assert.ok(newV2Slots.slots.every(s=>s.bindings.length===0));
  await familyUi.locator('#componentFamilyStatus').filter({hasText:'Család és üres mezőhelyek mentve · 5. családverzió / '+(afterMapSlotRevision+1)+'. mezőhelyverzió'}).waitFor();const afterV2=JSON.parse((await DB.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id=? AND key='site'").bind(site).first()).value_json);assert.deepEqual(afterV2.editorComponentFamilies,ownFamily);assert.deepEqual(afterV2.editorComponentFamilySlots,ownSlots);assert.deepEqual(await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=? AND site_id=?').bind(id,site).first(),beforeShortcuts);if(site==='site-default')primaryFamilyRegistry=ownFamily;
  // Duplicate current own family structure directly, without a file or implicit write.
  await familyUi.locator('#componentFamilySelect').selectOption(oldBlueprintFamily.families[0].id);
  await familyAction('duplicate-blueprint').click();await familyUi.getByText('Saját család üres szerkezeti másolata: '+familyName+' · 1 tengely').waitFor();
  assert.equal(await familyUi.locator('#componentFamilyBlueprintName').inputValue(),familyName+' – másolat');
  assert.deepEqual(JSON.parse((await DB.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id=? AND key='site'").bind(site).first()).value_json),afterV2);
  const duplicateName=site==='site-default'?'Primary own duplicate':'Peer own duplicate',beforeDuplicateFamily=ownFamily,beforeDuplicateSlots=ownSlots;await familyUi.locator('#componentFamilyBlueprintName').fill(duplicateName);
  const dupResponse=tab.waitForResponse(r=>r.request().method()==='POST'&&r.request().postDataJSON()?.action==='family-blueprint-v2-import');await familyAction('import-blueprint').click();const dupResult=await dupResponse;assert.equal(dupResult.status(),200,await dupResult.text());const dupData=(await dupResult.json()).data;ownFamily=dupData.catalog;ownSlots=dupData.registry;
  assert.equal(ownFamily.revision,6);assert.equal(ownSlots.revision,afterMapSlotRevision+2);assert.deepEqual(ownFamily.families.slice(0,-1),beforeDuplicateFamily.families);assert.deepEqual(ownSlots.families.slice(0,-1),beforeDuplicateSlots.families);
  assert.equal(ownFamily.families.at(-1).name,duplicateName);assert.deepEqual(ownFamily.families.at(-1).members,[]);assert.ok(ownSlots.families.at(-1).slots.every(s=>s.bindings.length===0));assert.deepEqual(ownSlots.families.at(-1).slots.map(s=>({name:s.name,kind:s.kind})),exportedV2.slots);
  await familyUi.locator('#componentFamilyStatus').filter({hasText:'Család és üres mezőhelyek mentve · 6. családverzió / '+(afterMapSlotRevision+2)+'. mezőhelyverzió'}).waitFor();assert.deepEqual(await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=? AND site_id=?').bind(id,site).first(),beforeShortcuts);if(site==='site-default')primaryFamilyRegistry=ownFamily;
  if(process.env.YOUFREELY_TEST_SURFACE_SLOTS==='1'){
   // Isolated fixture creates two own authored container masters via actual Worker;
   // explicit no-code map in both real Creator shells then obtains exact receipt.
   const ownPath=site==='site-default'?'/api/admin/editor-components':'/creator/scopepeer/editor-components';
   const surfacePost=async body=>{const r=await tab.evaluate(async({path,body})=>{const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:response.status,json:await response.json()}},{path:ownPath,body:{...body,expectedOwnerId:ownerId,expectedSiteId:site}});assert.equal(r.status,200,JSON.stringify(r));return r.json.data};
   const makeSurface=(name,bg,r)=>{const page=createPage({id:'surface-'+crypto.randomUUID(),name,slug:'surface'}),container=createNode('container',{name,parentId:page.rootId,metadata:{contentVersion:1},responsive:{desktop:{backgroundColor:bg,borderColor:bg,borderWidth:'1px',borderStyle:'solid'},tablet:{borderColor:'#223344',borderWidth:'4px',borderStyle:'dashed'},mobile:{borderRadius:r,borderColor:'#778899',borderWidth:'8px',borderStyle:'double'}}}),child=createNode('heading',{name:'Child',parentId:container.id,metadata:{contentVersion:1},props:{text:name+' child',level:2}});page.nodes[container.id]=container;page.nodes[child.id]=child;page.nodes[page.rootId].children=[container.id];container.children=[child.id];const document=createDocument(page,{modern:true});document.siteId=site;const snap=captureEditorBlock(document,container.id,{siteId:site});snap.name=name;return snap;};
   const first=await surfacePost({action:'create',snapshot:makeSurface('Own Surface A','#112233','8px')}),second=await surfacePost({action:'create',snapshot:makeSurface('Own Surface B','#445566','16px')});
   const ax={id:crypto.randomUUID(),label:'Surface',values:[{id:crypto.randomUUID(),label:'Small'},{id:crypto.randomUUID(),label:'Large'}]},surfaceFamily={id:crypto.randomUUID(),name:'Own Surface Family',axes:[ax],members:[first,second].map((e,i)=>({componentId:e.id,coordinates:[{axisId:ax.id,valueId:ax.values[i].id}]}))};
   ownFamily=(await surfacePost({action:'family-registry-save',families:[...ownFamily.families,surfaceFamily],expectedRevision:ownFamily.revision})).registry;
   const surfaceSlots=['desktop-background-color','mobile-border-radius','desktop-border-color','tablet-border-color','mobile-border-color','desktop-border-width','tablet-border-width','mobile-border-width','desktop-border-style','tablet-border-style','mobile-border-style'].map(kind=>({id:crypto.randomUUID(),name:kind,kind,bindings:[]}));
   ownSlots=(await surfacePost({action:'family-slots-save',families:[...ownSlots.families,{familyId:surfaceFamily.id,slots:surfaceSlots}],expectedRevision:ownSlots.revision,expectedFamilyRevision:ownFamily.revision})).registry;
   await componentPanel.locator('[data-library-action="refresh"]').click();await componentPanel.locator('[data-library-entry-id="'+first.id+'"]').waitFor();if(!await slotUi.evaluate(el=>el.open))await slotUi.locator(':scope > summary').click();await slotAction('reload').click();await slotUi.locator('#componentFamilySlotFamily').locator('option[value="'+surfaceFamily.id+'"]').waitFor({state:'attached'});await slotUi.locator('#componentFamilySlotFamily').selectOption(surfaceFamily.id);
   for(const e of [first,second]){await slotUi.locator('#componentFamilySlotMapMaster').selectOption(e.id);await slotAction('load-master-map').click();await slotUi.getByText('0 kiválasztott mezőhely · egyetlen katalógusmentés').waitFor();
    for(const slot of surfaceSlots){const picker=slotUi.locator('[data-slot-map-id="'+slot.id+'"]'),opts=await picker.locator('option').evaluateAll(o=>o.map(x=>x.value).filter(Boolean));assert.deepEqual(opts,[e.snapshot.clipboard.rootIds[0]]);}
    const beforeStage=await DB.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id=? AND key='site'").bind(site).first();await slotUi.locator('#componentFamilySlotQuickLayer').selectOption(e.snapshot.clipboard.rootIds[0]);await slotAction('stage-layer-map').click();await slotUi.getByText(surfaceSlots.length+' új kiválasztás · 0 ütközés vagy korlát miatt kihagyva. Még nincs mentés.').waitFor();await slotUi.locator('#componentFamilySlotMapSearch').fill('nincs ilyen mezőhely');await slotUi.getByText('0 / '+surfaceSlots.length+' mezőhely látható · '+surfaceSlots.length+' kijelölés rejtett; mentés előtt tekintsd át.').waitFor();assert.equal(await slotAction('bind-master-map').isDisabled(),true);await slotAction('review-master-map').click();await slotUi.getByText(surfaceSlots.length+' / '+surfaceSlots.length+' mezőhely látható').waitFor();assert.equal(await slotAction('bind-master-map').isEnabled(),true);assert.deepEqual(await DB.prepare("SELECT value_json FROM site_scoped_settings WHERE site_id=? AND key='site'").bind(site).first(),beforeStage,'staging cannot write the exact site registry');
    ownSlots=await slotSave('bind-master-map',ownSlots.revision+1);}
   const ownSurfaceReceipt=await tab.evaluate(async({path,query})=>{const r=await fetch(path+'?'+new URLSearchParams(query));return {status:r.status,json:await r.json()}},{path:ownPath,query:{id:second.id,checkpoint:1,familyId:surfaceFamily.id,familyRevision:ownFamily.revision,familySourceId:first.id,familySourceRevision:1,familyTargetRevision:1,familySlotRevision:ownSlots.revision,familyPinnedRevision:1,expectedOwnerId:ownerId,expectedSiteId:site}});assert.equal(ownSurfaceReceipt.status,200,JSON.stringify(ownSurfaceReceipt));assert.deepEqual(ownSurfaceReceipt.json.data.familySlotSelection.pairs.map(p=>[p.kind,p.source.nodeType,p.target.nodeType]),surfaceSlots.map(slot=>[slot.kind,'container','container']));
   assert.deepEqual(await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=? AND site_id=?').bind(id,site).first(),beforeShortcuts);if(site==='site-default')primaryFamilyRegistry=ownFamily;
   if(process.env.YOUFREELY_TEST_CAPACITY_SLOTS==='1'){
    const {FAMILY_SLOT_KINDS}=await import('../../public/editor-v2/core/component-family-slot-fields.js');const capacityKinds=FAMILY_SLOT_KINDS.filter(k=>k!=='link-url'&&!['-border-color','-border-width','-border-style'].some(t=>k.endsWith(t)));assert.equal(capacityKinds.length,16);
    const makeFull=(name,n)=>{const page=createPage({id:'capacity-'+crypto.randomUUID(),name,slug:'capacity'}),node=createNode('link',{name,parentId:page.rootId,metadata:{contentVersion:1},props:{text:name,href:'/p/test',target:'_self'},responsive:Object.fromEntries(['desktop','tablet','mobile'].map((scope,i)=>[scope,{color:'#112233',backgroundColor:'#445566',fontSize:(20+n+i)+'px',borderRadius:(4+n+i)+'px',fontWeight:String(300+i*100)}]))});page.nodes[node.id]=node;page.nodes[page.rootId].children=[node.id];const document=createDocument(page,{modern:true});document.siteId=site;const snap=captureEditorBlock(document,node.id,{siteId:site});snap.name=name;return snap;};
    const capA=await surfacePost({action:'create',snapshot:makeFull('Own Capacity A',1)}),capB=await surfacePost({action:'create',snapshot:makeFull('Own Capacity B',2)});
    const capAxis={id:crypto.randomUUID(),label:'Capacity',values:[{id:crypto.randomUUID(),label:'Small'},{id:crypto.randomUUID(),label:'Large'}]},capFamily={id:crypto.randomUUID(),name:'Own Capacity Family',axes:[capAxis],members:[capA,capB].map((e,i)=>({componentId:e.id,coordinates:[{axisId:capAxis.id,valueId:capAxis.values[i].id}]}))};
    ownFamily=(await surfacePost({action:'family-registry-save',families:[...ownFamily.families,capFamily],expectedRevision:ownFamily.revision})).registry;
    const capSlots=capacityKinds.map(kind=>({id:crypto.randomUUID(),name:kind,kind,bindings:[]}));
    ownSlots=(await surfacePost({action:'family-slots-save',families:[...ownSlots.families,{familyId:capFamily.id,slots:capSlots}],expectedRevision:ownSlots.revision,expectedFamilyRevision:ownFamily.revision})).registry;
    await componentPanel.locator('[data-library-action="refresh"]').click();await componentPanel.locator('[data-library-entry-id="'+capA.id+'"]').waitFor();await slotAction('reload').click();await slotUi.locator('#componentFamilySlotFamily').locator('option[value="'+capFamily.id+'"]').waitFor({state:'attached'});await slotUi.locator('#componentFamilySlotFamily').selectOption(capFamily.id);assert.equal(await slotAction('create').isDisabled(),true);
    for(const entry of [capA,capB]){await slotUi.locator('#componentFamilySlotMapMaster').selectOption(entry.id);await slotAction('load-master-map').click();await slotUi.getByText('0 kiválasztott mezőhely · egyetlen katalógusmentés').waitFor();assert.equal(await slotUi.locator('[data-slot-map-id]').count(),16);
     for(const slot of capSlots){const picker=slotUi.locator('[data-slot-map-id="'+slot.id+'"]'),opts=await picker.locator('option').evaluateAll(o=>o.map(x=>x.value).filter(Boolean));assert.deepEqual(opts,[entry.snapshot.clipboard.rootIds[0]]);await picker.selectOption(opts[0]);}ownSlots=await slotSave('bind-master-map',ownSlots.revision+1);}
    const capReceipt=await tab.evaluate(async({path,query})=>{const r=await fetch(path+'?'+new URLSearchParams(query));return {status:r.status,json:await r.json()}},{path:ownPath,query:{id:capB.id,checkpoint:1,familyId:capFamily.id,familyRevision:ownFamily.revision,familySourceId:capA.id,familySourceRevision:1,familyTargetRevision:1,familySlotRevision:ownSlots.revision,familyPinnedRevision:1,expectedOwnerId:ownerId,expectedSiteId:site}});assert.equal(capReceipt.status,200,JSON.stringify(capReceipt));assert.equal(capReceipt.json.data.familySlotSelection.pairs.length,16);assert.ok(capReceipt.json.data.familySlotSelection.pairs.every(p=>p.source.masterRevision===1&&p.target.masterRevision===1));
    assert.deepEqual(await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=? AND site_id=?').bind(id,site).first(),beforeShortcuts);if(site==='site-default')primaryFamilyRegistry=ownFamily;
   }
   if(await slotUi.evaluate(el=>el.open))await slotUi.locator(':scope > summary').click();
  }
  // Actual D1 trigger change-count acknowledgement for each library mutation.
  // This uses the user's exact authorized route in both real Creator shells;
  // no persisted page document is changed by the library operations.
  const mutationPath=site==='site-default'?'/api/admin/editor-components':'/creator/scopepeer/editor-components';
  const postMaster=async body=>{const result=await tab.evaluate(async({path,body})=>{const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:response.status,payload:await response.json()}},{path:mutationPath,body:{...body,id:componentId,expectedOwnerId:ownerId,expectedSiteId:site}});assert.equal(result.status,200,JSON.stringify(result));return result.payload.data};
  const archiveAck=await postMaster({action:'archive',expectedRevision:2});assert.equal(archiveAck.revision,3);assert.ok(archiveAck.archivedAt);
  const restoreAck=await postMaster({action:'restore',expectedRevision:3});assert.equal(restoreAck.revision,4);assert.equal(restoreAck.archivedAt,null);
  const historyPreview=await postMaster({action:'history-preview',expectedRevision:4,sourceRevision:1});
  const historyAck=await postMaster({action:'history-restore',expectedRevision:4,sourceRevision:1,previewToken:historyPreview.previewToken});assert.equal(historyAck.revision,5);assert.equal(historyAck.name,label);
  const priorPoint=await tab.evaluate(async({path,q})=>{const r=await fetch(path+'?'+new URLSearchParams(q));return {status:r.status,payload:await r.json()}},{path:mutationPath,q:{id:componentId,checkpoint:'1',sourceRevision:'2',expectedRevision:'5',expectedOwnerId:ownerId,expectedSiteId:site}});assert.equal(priorPoint.status,200,JSON.stringify(priorPoint));
  const filePreview=await postMaster({action:'checkpoint-preview',expectedRevision:5,checkpoint:priorPoint.payload.data.checkpoint});
  const fileAck=await postMaster({action:'checkpoint-restore',expectedRevision:5,checkpoint:priorPoint.payload.data.checkpoint,previewToken:filePreview.previewToken});assert.equal(fileAck.revision,6);assert.equal(fileAck.name,label+' – új mester');
  assert.equal((await DB.prepare('SELECT count(*) n FROM editor_component_revisions WHERE site_id=? AND component_id=?').bind(site,componentId).first()).n,6);
  assert.deepEqual(await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=? AND site_id=?').bind(id,site).first(),beforeShortcuts);
  await tab.locator('#leftTabLayers').click();await firstLayer.click();

  if(!await tab.locator('#canvasViewportMenu').evaluate(el=>el.open))await tab.locator('#canvasMode').click();await tab.locator('#canvasWidth').fill('480');await tab.locator('#applyCanvasWidth').click();
  assert.equal(await head.evaluate(el=>getComputedStyle(el).fontSize),'14px');
  assert.deepEqual(await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=? AND site_id=?').bind(id,site).first(),beforeShortcuts,'group copy and paste/undo did not write persisted Page Model');
  const beforeLocal=await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=? AND site_id=?').bind(id,site).first();
  if(!await tab.locator('#canvasViewportMenu').evaluate(el=>el.open))await tab.locator('#canvasMode').click();await tab.locator('#localCanvasCompare').click();const local=tab.locator('#localDraftCompareDialog');await local.waitFor();
  const mobileLocal=tab.frameLocator('iframe[data-local-draft-device=mobile]');const localHeading=mobileLocal.locator(`[data-node-id="${id}-heading"]`);await localHeading.waitFor();assert.equal(await localHeading.evaluate(el=>getComputedStyle(el).fontSize),'14px');assert.match(await local.innerText(),/Stílus: Small/);
  assert.equal(await mobileLocal.locator(`[data-node-id="${id==='primary-scope-page'?'peer-scope-page':'primary-scope-page'}-heading"]`).count(),0);assert.deepEqual(await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=? AND site_id=?').bind(id,site).first(),beforeLocal);
  await local.getByRole('button',{name:'Bezárás'}).click();await local.waitFor({state:'detached'});await tab.locator('#save').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Mentve'));const row=await DB.prepare('SELECT content_json,published_content_json FROM pages WHERE id=? AND site_id=?').bind(id,site).first();assert.equal(row.published_content_json,null);const model=JSON.parse(row.content_json),custom=model.pages[id].settings.authoredBreakpoints.scopes.find(s=>s.id.startsWith('bp_')).id;if(site==='site-default')primaryCustomScope=custom;else assert.notEqual(custom,primaryCustomScope,'different custom IDs still map by portable kind and width');assert.equal(model.pages[id].nodes[id+'-heading'].responsive[custom].fontSize,'14px');assert.equal(model.pages[id].nodes[id+'-heading'].responsive.mobile.fontSize,'18px');await tab.reload();await head.waitFor();await tab.locator('#publish').click();await tab.waitForFunction(()=>document.querySelector('#saveStatus')?.textContent?.startsWith('Publikálva'));const published=await DB.prepare('SELECT published_content_json FROM pages WHERE id=? AND site_id=?').bind(id,site).first();assert.ok(published.published_content_json);const visitor=await anon.newPage();await visitor.setViewportSize({width:480,height:800});assert.equal((await visitor.goto(origin+publicPath)).status(),200);const visible=visitor.locator(`[data-node-id="${id}-heading"]`);await visible.waitFor();assert.equal(await visible.evaluate(el=>getComputedStyle(el).fontSize),'14px');await visitor.setViewportSize({width:481,height:800});await visitor.waitForFunction(nodeId=>getComputedStyle(document.querySelector(`[data-node-id="${nodeId}"]`)).fontSize==='18px',id+'-heading');
  // The actual authenticated comparison UI must report the authored style
  // scope, not infer it from the physical device card. Same private binding.
  const comparison=await c.newPage();comparison.setDefaultTimeout(15000);comparison.on('pageerror',e=>errors.push(e.message));
  const previewPath=editorPath==='/admin/editor'?publicPath:'/creator/scopepeer/preview';
  const compareQuery=new URLSearchParams({preview:'1',pageId:id,compare:'1',device:'mobile',desktopWidth:'1440',desktopHeight:'900',tabletWidth:'881',tabletHeight:'1024',mobileWidth:'480',mobileHeight:'800'});
  assert.equal((await comparison.goto(origin+previewPath+'?'+compareQuery)).status(),200);
  const frames=[['desktop','Asztali','24px'],['tablet','Asztali','24px'],['mobile','Small','14px']];
  const compareBinding=new URL(comparison.url()).searchParams.get('binding');assert.match(compareBinding,/^[a-f0-9]{64}$/);
  for(const [device,label,font] of frames){
   const frame=comparison.frameLocator(`iframe[data-preview-viewport="${device}"]`);const heading=frame.locator(`[data-node-id="${id}-heading"]`);await heading.waitFor();assert.equal(await heading.evaluate(el=>getComputedStyle(el).fontSize),font);
   const scope=comparison.locator(`[data-preview-authored-scope="${device}"]`);await scope.filter({hasText:'Stílus: '+label}).waitFor();
  }
  await comparison.reload();await comparison.locator('[data-preview-authored-scope="tablet"]').filter({hasText:'Stílus: Asztali'}).waitFor();assert.equal(new URL(comparison.url()).searchParams.get('binding'),compareBinding);
  await comparison.getByRole('button',{name:'Telefon megnyitása teljes méretben'}).click();await comparison.locator('#previewCompareStatus').filter({hasText:'Stílus: Small'}).waitFor();
  await comparison.locator('#previewWidth').fill('481');await comparison.locator('.preview-width-form button').click();await comparison.locator('#previewCompareStatus').filter({hasText:'Stílus: Telefon'}).waitFor();
  assert.equal(await comparison.frameLocator('iframe.preview-viewport').locator(`[data-node-id="${id}-heading"]`).evaluate(el=>getComputedStyle(el).fontSize),'18px');
  assert.deepEqual(await DB.prepare('SELECT published_content_json FROM pages WHERE id=? AND site_id=?').bind(id,site).first(),published);
  await comparison.close();assert.deepEqual(errors,[]);await visitor.close();await tab.close();
 }
 const foreign=await primary.newPage();const forbidden=await foreign.goto(origin+'/creator/scopepeer/editor?pageId=peer-scope-page');assert.ok(forbidden.status()===403||forbidden.status()===401||forbidden.status()===302);assert.equal((await DB.prepare('SELECT COUNT(*) n FROM editor_revisions').first()).n,frozen?4:6);
});
