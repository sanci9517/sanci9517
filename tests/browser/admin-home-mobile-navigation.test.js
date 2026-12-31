import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const origin = 'https://admin-home-mobile.test';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const readPublic = file => readFile(path.join(root, 'public', file));

test('mobile Admin home keeps navigation at the top and traps focus in its open sidebar', async t => {
  const browser = await chromium.launch({headless: true, executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined, args: ['--no-sandbox']});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport: {width: 390, height: 844}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.stack || error.message));
  const personalLogoRequests=[];page.on('request',req=>{if(req.url().includes('sanci-logo.webp'))personalLogoRequests.push(req.url());});
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/admin') return route.fulfill({status: 200, contentType: 'text/html', body: await readPublic('admin-home.html')});
    if (url.pathname === '/api/auth/session') return route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({authenticated: true, user: {id:'admin-user', displayName: 'Creator', role: 'admin'}})});
    if (url.pathname === '/api/admin/settings') return route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({siteName: 'Creator site', tagline: 'Creator workspace'})});
    if (url.pathname === '/api/admin/ui-preferences') return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,data:{ownerUserId:'admin-user',experience:'beginner',focusModules:['website','live'],revision:0}})});
    if (url.pathname === '/api/admin/pages' || url.pathname === '/api/admin/schedule') return route.fulfill({status: 200, contentType: 'application/json', body: '[]'});
    const relative = decodeURIComponent(url.pathname).replace(/^\/+/, '');
    if (relative && !relative.split('/').includes('..')) {
      try {
        const body = await readPublic(relative);
        const contentType = url.pathname.endsWith('.css') ? 'text/css' : url.pathname.endsWith('.js') ? 'text/javascript' : 'application/octet-stream';
        return route.fulfill({status: 200, contentType, body});
      } catch {}
    }
    return route.fulfill({status: 204, body: ''});
  });

  await page.goto(origin + '/admin');
  assert.equal(await page.locator('#pageTitle').textContent(),'Youfreely műszerfal');
  assert.equal(await page.locator('main .v3-hero-mark').textContent(),'Y');
  assert.equal(await page.locator('img[src*="sanci-logo.webp"]').count(),0);
  assert.deepEqual(personalLogoRequests,[]);
  const menu = page.getByRole('button', {name: 'Navigáció megnyitása'});
  const search = page.locator('#mobileSearch');
  assert.equal(await menu.isVisible(), true);
  assert.equal(await search.isVisible(), true);
  assert.equal(await menu.evaluate(el => el.closest('.topbar') !== null), true);
  assert.equal(await page.locator('#sidebar').evaluate(el => el.inert), true, 'closed mobile navigation is removed from keyboard and accessibility navigation');
  assert.equal(await search.evaluate(el => el.closest('.topbar') !== null), true);
  assert.equal(await page.locator('.home-mobile-bar, .admin-mobile-bar').count(), 0);
  assert.equal(await page.locator('.mobile-menu').evaluate(el => getComputedStyle(el).position), 'static');
  await menu.click();
  assert.equal(await page.locator('#sidebar').evaluate(el => el.classList.contains('open')), true);
  assert.equal(await page.locator('#sidebar').evaluate(el => el.inert), false);
  assert.equal(await page.locator('.main-content').evaluate(el => el.inert), true, 'background content is hidden from keyboard and assistive-technology navigation');
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).overflow), 'hidden', 'open navigation prevents background scrolling');
  const firstSidebarLink = page.locator('#sidebar a[href]').first();
  const lastSidebarAction = page.locator('#sidebar a[href], #sidebar button:not(:disabled)').last();
  await firstSidebarLink.waitFor();
  await page.waitForFunction(() => document.querySelector('#sidebar a[href]') === document.activeElement);
  await page.keyboard.press('Shift+Tab');
  assert.equal(await lastSidebarAction.evaluate(el => el === document.activeElement), true, 'Shift+Tab wraps to the last sidebar action');
  await page.keyboard.press('Tab');
  assert.equal(await firstSidebarLink.evaluate(el => el === document.activeElement), true, 'Tab wraps back to the first sidebar link');
  await page.keyboard.press('Escape');
  assert.equal(await menu.getAttribute('aria-expanded'), 'false');
  assert.equal(await menu.evaluate(el => el === document.activeElement), true);
  assert.equal(await page.locator('#sidebar').evaluate(el => el.inert), true);
  assert.equal(await page.locator('.main-content').evaluate(el => el.inert), false);
  assert.notEqual(await page.evaluate(() => getComputedStyle(document.body).overflow), 'hidden');
  await search.click();
  const searchWrap = page.locator('#searchWrap');
  assert.equal(await search.getAttribute('aria-expanded'), 'true');
  assert.equal(await search.getAttribute('aria-label'), 'Funkciókeresés bezárása');
  assert.equal(await page.locator('#menuSearch').evaluate(el => el === document.activeElement), true);
  const searchPosition = await searchWrap.evaluate(el => ({position: getComputedStyle(el).position, top: getComputedStyle(el).top, bottom: getComputedStyle(el).bottom}));
  assert.equal(searchPosition.position, 'fixed');
  assert.notEqual(searchPosition.top, 'auto');
  assert.ok((await searchWrap.boundingBox()).y < 160, 'mobile search opens below the top toolbar, not over the lower page');
  await page.keyboard.press('Escape');
  assert.equal(await search.getAttribute('aria-expanded'), 'false');
  assert.equal(await search.getAttribute('aria-label'), 'Funkciókeresés megnyitása');
  assert.equal(await search.evaluate(el => el === document.activeElement), true);
  await page.keyboard.press('Control+k');
  assert.equal(await search.getAttribute('aria-expanded'), 'true', 'the global shortcut opens the home search on mobile');
  assert.equal(await page.locator('#menuSearch').evaluate(el => el === document.activeElement), true);
  await page.locator('#menuSearch').fill('integracio');
  await page.getByRole("option",{name:/Integrációk/}).waitFor();
  assert.equal(await page.locator('#sidebar .nav-item[href="/admin/integrations"]').getAttribute("hidden"),null);
  await page.keyboard.press('Escape');
  assert.equal(await search.getAttribute('aria-expanded'), 'false');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.setViewportSize({width: 768, height: 844});
  assert.equal(await menu.isVisible(), true);
  assert.equal(await search.isVisible(), false);
  assert.equal(await page.locator('#searchWrap').isVisible(), true, 'tablet keeps the inline search field');
  assert.equal(await page.locator('.home-mobile-bar, .admin-mobile-bar').count(), 0);
  assert.equal(await page.locator('#sidebar').evaluate(el => el.inert), true);
  await page.setViewportSize({width: 1280, height: 844});
  assert.equal(await menu.isVisible(), false);
  await page.waitForFunction(() => !window.matchMedia('(max-width: 900px)').matches && !document.querySelector('#sidebar').inert);
  assert.equal(await page.locator('#sidebar').evaluate(el => el.inert), false, 'desktop navigation stays available');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  assert.deepEqual(errors, []);
});

test('Admin home keeps the v3 overview read-only and saves the light/dark choice for the active account and site', async t => {
  const browser = await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:['--no-sandbox']});
  t.after(()=>browser.close());
  const page = await browser.newPage({viewport:{width:1366,height:900}});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  let saved={ownerUserId:'admin-user',theme:'light',experience:'beginner',focusModules:['website','live'],recentRoutes:['/admin/media'],revision:0};
  const writes=[];
  const recentWrites=[];
  let releaseRecentRouteWrite;
  let notifyRecentRouteStarted;
  const recentRouteGate=new Promise(resolve=>{releaseRecentRouteWrite=resolve});
  const recentRouteStarted=new Promise(resolve=>{notifyRecentRouteStarted=resolve});
  await page.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin!==origin)return route.abort();
    if(url.pathname==='/admin')return route.fulfill({status:200,contentType:'text/html',body:await readPublic('admin-home.html')});
    if(url.pathname==='/api/auth/session')return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({authenticated:true,user:{id:'admin-user',displayName:'Creator',role:'admin'}})});
    if(url.pathname==='/api/admin/settings')return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({siteName:'Creator site',tagline:'Creator workspace'})});
    if(url.pathname==='/api/admin/pages'||url.pathname==='/api/admin/schedule')return route.fulfill({status:200,contentType:'application/json',body:'[]'});
    if(url.pathname==='/api/admin/ui-preferences'){
      if(request.method()==='POST'){
        const body=request.postDataJSON();recentWrites.push(body);notifyRecentRouteStarted();
        await recentRouteGate;
        saved={...saved,recentRoutes:[body.path,...saved.recentRoutes.filter(path=>path!==body.path)].slice(0,5),revision:saved.revision+1};
      }
      if(request.method()==='PUT'){
        const body=request.postDataJSON();writes.push(body);saved={...saved,theme:body.theme,experience:body.experience,focusModules:body.focusModules,revision:saved.revision+1};
      }
      return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,data:saved})});
    }
    const relative=decodeURIComponent(url.pathname).replace(/^\/+/, '');
    if(relative&&!relative.split('/').includes('..')){try{return route.fulfill({status:200,contentType:url.pathname.endsWith('.css')?'text/css':'text/javascript',body:await readPublic(relative)});}catch{}}
    return route.fulfill({status:204,body:''});
  });
  await page.goto(origin+'/admin');
  await page.waitForFunction(()=>document.querySelector('#themeToggle')?.disabled===false);
  await recentRouteStarted;
  assert.deepEqual(recentWrites,[{ownerUserId:'admin-user',path:'/admin'}]);
  assert.equal(await page.locator('#recentWorkspaces').isVisible(),false);
  assert.equal(await page.locator('#homeTaskPaths').isVisible(),false);
  assert.equal(await page.locator('#platformCapabilities').isVisible(),false);
  await page.locator('#sidebar .v3-nav-group').filter({has:page.getByText('Működtetés',{exact:true})}).locator('summary').click();
  assert.equal(await page.locator('#sidebar .nav-item[href="/admin/integrations"]').isVisible(),true,
    'the complete authorized module menu remains available');
  await page.locator('#themeToggle').click();
  await page.waitForTimeout(30);
  assert.deepEqual(writes,[],'the profile save waits for the page-visit write to finish');
  releaseRecentRouteWrite();
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark'&&document.querySelector('#themeToggle')?.getAttribute('aria-pressed')==='true');
  await page.waitForFunction(()=>document.querySelector('#homePreferenceStatus')?.textContent.includes('A téma'));
  assert.equal(writes.length,1);
  assert.deepEqual(writes, [{ownerUserId:'admin-user',baseRevision:1,theme:'dark',experience:'beginner',focusModules:['website','live']}]);
  assert.equal(await page.evaluate(()=>localStorage.getItem('sanci-admin-ui-preferences')),null,'saved UI preferences stay server-side');
  assert.equal(await page.locator('#sidebar .nav-item[href="/admin/integrations"]').count(),1,'focus selection leaves the full authorized navigation available');
  assert.deepEqual(errors,[]);
});

test('Home search opens precise tasks by keyboard and touch, excludes role-hidden routes and never narrows the primary menu', async t => {
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:['--no-sandbox']});
  t.after(()=>browser.close());
  for(const [role,width] of [['admin',1280],['editor',320],['viewer',390]]){
    const page=await browser.newPage({viewport:{width,height:844},hasTouch:width<600});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.route('**/*',async route=>{
      const req=route.request(),u=new URL(req.url());
      if(u.origin!==origin)return route.abort();
      const json=data=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,data})});
      if(u.pathname==='/api/auth/session')return json({authenticated:true,user:{id:'fixture',displayName:'Teszt',role}});
      if(u.pathname==='/api/admin/ui-preferences')return json({ownerUserId:'fixture',theme:'light',experience:'beginner',focusModules:['website'],recentRoutes:[],revision:1});
      if(u.pathname.startsWith('/api/'))return json(u.pathname==='/api/admin/settings'?{siteName:'Teszt'}:[]);
      if(u.pathname==='/admin')return route.fulfill({status:200,contentType:'text/html',body:await readPublic('admin-home.html')});
      if(['/admin/media','/admin/design','/admin/schedule'].includes(u.pathname))return route.fulfill({status:200,contentType:'text/html',body:'<main>Feladat céloldala</main>'});
      try{return route.fulfill({status:200,contentType:u.pathname.endsWith('.css')?'text/css':'text/javascript',body:await readPublic(u.pathname.slice(1))});}catch{return route.fulfill({status:404,body:''});}
    });
    await page.goto(origin+'/admin');
    await page.waitForFunction(()=>document.querySelector('#userRole')?.textContent!=='');
    await page.waitForFunction(expected=>document.querySelector('#userRole')?.textContent===expected,role);
    const planned=page.locator('#sidebar [data-planned-group]');
    assert.equal(await planned.first().evaluate(el=>el.hidden),role!=='admin','planned groups are shown only for a verified admin');
    const plannedItem=page.locator('#sidebar [data-planned-only]').first();
    assert.equal(await plannedItem.evaluate(el=>getComputedStyle(el).display==='none'),role!=='admin',
      'planned entries in mixed groups remain hidden for editor and viewer');
    if(role==='admin') {
      await planned.filter({has:page.getByText('Üzlet',{exact:true})}).locator('summary').click();
      const item=planned.getByText('Termékek',{exact:false});
      assert.equal(await item.isVisible(),true);
      assert.equal(await item.locator('a,button').count(),0,'planned entries have no interactive action');
    }
    const input=page.getByRole('combobox',{name:'Funkció keresése'});
    if(width<600)await page.locator('#mobileSearch').tap();
    else await page.keyboard.press('Control+k');
    await input.fill('webhely arculatanak');
    if(role!=='admin'){
      await page.getByText('Nincs közvetlenül elérhető oldal vagy feladat.').waitFor();
      assert.equal(await page.locator('#homeSearchList a[href^="/admin/design"]').count(),0);
    }
    await input.fill('feltoltes fajl');
    const result=page.getByRole('option',{name:/Fájl feltöltése/});
    if(role==='viewer') {
      assert.equal(await result.count(),0);
      assert.equal(await input.getAttribute('aria-expanded'),'false');
    } else {
      await result.waitFor();
      assert.equal(await result.getAttribute('href'),'/admin/media#mediaUploadPanel');
      assert.equal(await page.locator('#sidebar .nav-item[href="/admin/schedule"]').getAttribute('hidden'),null);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      if(width<600) await result.tap();
      else await input.press('Enter');
      await page.waitForURL(origin+'/admin/media#mediaUploadPanel');
    }
    assert.deepEqual(errors,[]);
    await page.close();
  }
});

test('v3 Home shows live read-only status in the selected theme without shortcut/catalog panels',async t=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:['--no-sandbox']});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1366,height:900}});
  const failures=[];page.on('pageerror',error=>failures.push(error.message));
  const schedule=[{title:'Valódi próbaadás',platform:'Twitch',status:'scheduled',startsAt:new Date(Date.now()+3600e3).toISOString()}];
  const saved={ownerUserId:'fixture-v3',theme:'light',experience:'beginner',focusModules:['website','media','live','integrations','chatbot','brand'],recentRoutes:[],revision:1};
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin)return route.abort();
    const json=data=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,data})});
    if(url.pathname==='/api/auth/session')return json({authenticated:true,user:{id:'fixture-v3',displayName:'Sanci',role:'admin'}});
    if(url.pathname==='/api/admin/ui-preferences')return json(saved);
    if(url.pathname==='/api/admin/schedule')return json(schedule);
    if(url.pathname==='/api/admin/pages' && url.searchParams.get('meta')==='1')return json([{isPublished:false},{isPublished:true}]);
    if(url.pathname==='/api/admin/settings')return json({siteName:'SANCI',tagline:'Alkotói oldal'});
    if(url.pathname==='/admin')return route.fulfill({status:200,contentType:'text/html',body:await readPublic('admin-home.html')});
    try{return route.fulfill({status:200,contentType:url.pathname.endsWith('.css')?'text/css':url.pathname.endsWith('.webp')?'image/webp':'text/javascript',body:await readPublic(url.pathname.slice(1))});}catch{return route.fulfill({status:404,body:''});}
  });
  await page.goto(origin+'/admin');
  await page.getByText('Valódi próbaadás',{exact:true}).waitFor();
  await page.waitForFunction(()=>document.querySelector('#v3DraftCount')?.textContent==='1 nem publikált oldal');
  assert.equal(await page.locator('#v3ScheduleTask').isVisible(),false);
  assert.equal(await page.locator('.workspace-section').isVisible(),false);
  assert.equal(await page.locator('#homeTaskPaths').isVisible(),false);
  assert.equal(await page.locator('#platformCapabilities').isVisible(),false);
  assert.equal(await page.locator('#sidebar').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(25, 28, 37)');
  assert.equal(await page.locator('details.v3-secondary').evaluate(e=>e.open),false);
  const hero=page.locator('.v3-schedule');
  const tasks=page.locator('.v3-tasks');
  assert.ok(await hero.boundingBox(),'the primary view is the actual next broadcast state');
  assert.ok(await page.locator('#v3DraftCount').isVisible(),'site status remains in the compact overview');
  for(const width of [320,390,768]){
    await page.setViewportSize({width,height:844});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no horizontal scrolling at '+width);
    if(width<760){
      const mobileHero=await hero.boundingBox(),mobileTasks=await tasks.boundingBox();
      assert.ok(mobileTasks.y>mobileHero.y,'mobile cards stack vertically');
    }
  }
  assert.deepEqual(failures,[]);
  if(process.env.SANCI_V3_QA_SCREENSHOTS){
    await page.setViewportSize({width:1366,height:900});
    await page.evaluate(()=>scrollTo(0,0));
    await page.screenshot({path:'/tmp/sanci-v3-home-desktop.png'});
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(()=>scrollTo(0,0));
    await page.screenshot({path:'/tmp/sanci-v3-home-mobile.png'});
  }
});

test('Home keeps cross-module navigation in the shared menu and leaves no hidden capability work on the page',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:['--no-sandbox']});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:1366,height:900}});
 const requests=[],errors=[];
 let role="admin";
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async r=>{
  const req=r.request(),u=new URL(req.url());
  if(u.origin!==origin)return r.abort();
  const ok=data=>r.fulfill({json:{ok:true,data}});
  if(u.pathname==='/admin')return r.fulfill({contentType:'text/html',body:await readPublic('admin-home.html')});
  if(u.pathname==='/api/auth/session')return ok({authenticated:true,user:{id:'local',role,displayName:'Teszt'}});
  if(u.pathname==='/api/admin/ui-preferences')return ok({ownerUserId:'local',revision:1,theme:'light',experience:'beginner',focusModules:['website','live','media','integrations','chatbot','brand'],recentRoutes:['/admin']});
  if(u.pathname==='/api/admin/settings')return ok({siteName:'SANCI teszt'});
  if(u.pathname==='/api/admin/pages'||u.pathname==='/api/admin/schedule')return ok([]);
  if(u.pathname==='/api/integrations'){
   requests.push(req.method());
   return ok({schemaReady:true,providers:[
    {provider:'twitch',configured:true,connection:{connected:true,accessTokenExpiresAt:new Date(Date.now()+3600000).toISOString()}},
    {provider:'youtube',configured:true,connection:{status:'revocation_pending',connected:true}},
   ]});
  }
  try{return r.fulfill({contentType:u.pathname.endsWith('.css')?'text/css':u.pathname.endsWith('.svg')?'image/svg+xml':u.pathname.endsWith('.webp')?'image/webp':'text/javascript',body:await readPublic(u.pathname.slice(1))});}
  catch{return r.fulfill({status:404});}
 });
 await page.goto(origin+'/admin');
 assert.equal(await page.locator('#homeTaskPaths').count(),1);
 assert.equal(await page.locator('#homeTaskPaths').isVisible(),false);
 assert.equal(await page.locator('#workspaceGrid [data-home-domain]').count(),0);
 assert.equal(await page.locator('[data-v3-provider]').count(),3,'Home shows read-only connection state only');
 assert.equal(await page.locator('.v3-connection-badge[href]').count(),0,'connection state is not a second route link');
 await page.locator('#sidebar .v3-nav-group').filter({has:page.getByText('Chatbot',{exact:true})}).locator('summary').click();
 await page.locator('#sidebar .v3-nav-group').filter({has:page.getByText('Működtetés',{exact:true})}).locator('summary').click();
 assert.ok(await page.locator('#sidebar a[href="/admin/chatbot"]').isVisible(),'module navigation stays in the shared menu');
 assert.equal(await page.locator('#sidebar a[href="/admin/integrations"]').isVisible(),true);
 assert.deepEqual(requests,['GET'],'Home requests only the read-only integration state');
 for(const width of [320,390,850,1366]){
  await page.setViewportSize({width,height:900});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'layout fits '+width);
  if(width<=600){
   await page.waitForFunction(()=>getComputedStyle(document.querySelector('#workspaceGrid')).gridTemplateColumns==="minmax(0px, 1fr)",undefined,{timeout:3000});
  }

 }
 if(process.env.SANCI_V3_SCREENSHOTS){
   await paths.locator('summary').click();
   await page.screenshot({path:'/tmp/admin-v3-home-refined-desktop.png'});
 }
 role='editor';
 await page.reload();
 assert.equal(await page.locator('#homeTaskPaths').isVisible(),false);
 assert.equal(await page.locator('#platformCapabilities').isVisible(),false);
 const liveMenu=page.locator('#sidebar .v3-nav-group').filter({has:page.getByText('Adás és csatornák',{exact:true})});
 await liveMenu.locator('summary').click();
 assert.equal(await page.locator('#sidebar a[href="/admin/schedule"]').isVisible(),true,'the editor menu keeps its allowed schedule link');
 assert.deepEqual(requests,['GET'],'non-admin roles do not read administrator-only integration data');
 assert.deepEqual(errors,[]);
});
