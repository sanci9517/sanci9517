import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const origin = 'https://admin-shell.test';
const root = new URL('../../', import.meta.url);
async function openShell(t, {width=390, role='admin', url='/admin/integrations?provider=twitch', holdRecentWrite=false, existingShell=false, verifiedNavigation=null, menuRole=role, creatorScope=null}={}) {
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined, args:['--no-sandbox']});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width,height:844}});
  const errors=[];
  const pagePath = new URL(url, origin).pathname;
  const pageTitle = pagePath === '/admin/forms' ? 'Űrlapbeküldések' : 'Integrációk';
  const preferences={ownerUserId:'fixture-user',theme:'light',experience:'advanced',focusModules:['website','live'],recentRoutes:creatorScope?[]:['/admin/twitch','/admin/media','/admin/forms'],revision:4};
  const preferenceEndpoint=creatorScope?creatorScope+'/ui-preferences':'/api/admin/ui-preferences';
  const locationBootstrap=creatorScope?'':`history.replaceState(null,'',${JSON.stringify(url)});`;
  const preferenceWrites=[];
  let releaseRecentWrite;
  const recentWriteGate=new Promise(resolve=>{releaseRecentWrite=resolve});
  let notifyRecentRouteStarted;
  const recentRouteStarted=new Promise(resolve=>{notifyRecentRouteStarted=resolve});
  page.on('pageerror', error => errors.push(error.message));
  page.on('request',request=>{if(new URL(request.url()).pathname===preferenceEndpoint&&request.method()==='POST')notifyRecentRouteStarted();});
  await page.route('**/*', async route => {
    const request = route.request(), path = new URL(request.url()).pathname;
    if (new URL(request.url()).origin !== origin) return route.abort();
    if (path === '/assets/admin-dialog-viewport.js') return route.fulfill({status:200,contentType:'text/javascript',body:''});
    if (path === '/admin-shell.js' || path === '/admin-shell.css' || path === '/admin-design-system.css') {
      const file = path === '/admin-shell.js' ? 'public/admin-shell.js' : path === '/admin-shell.css' ? 'public/admin-shell.css' : 'public/admin-design-system.css';
      return route.fulfill({status:200,contentType:path.endsWith('.js')?'text/javascript':'text/css',body:await readFile(new URL(file,root),'utf8')});
    }
    if (creatorScope && path === creatorScope+'/session') return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,data:{authenticated:true,user:{id:'fixture-user',role:'admin',displayName:'Creator'},branding:{name:'Creator'}}})});
    if (path === '/api/auth/session') return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,data:{authenticated:true,user:{id:'fixture-user',role:menuRole},...(verifiedNavigation?{navigation:verifiedNavigation}:{})}})});
    if (path === preferenceEndpoint) {
      if (request.method()==='POST') {
        const body=request.postDataJSON();
        preferenceWrites.push({method:'POST',body});
        notifyRecentRouteStarted();
        if (holdRecentWrite) await recentWriteGate;
        preferences.recentRoutes=[body.path,...preferences.recentRoutes.filter(item=>item!==body.path)].slice(0,5);
        preferences.revision++;
      } else if (request.method()==='PUT') {
        const body=request.postDataJSON();
        preferenceWrites.push({method:'PUT',body});
        Object.assign(preferences,{theme:body.theme,experience:body.experience,focusModules:body.focusModules});
        preferences.revision++;
      }
      return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,data:{...preferences,ownerUserId:'fixture-user'}})});
    }
    if (path === '/fixture' || creatorScope && path.startsWith(creatorScope)) return route.fulfill({status:200,contentType:'text/html',body:`<!doctype html><html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${pageTitle} · Creator Platform</title><link rel="stylesheet" href="/admin-shell.css"><script>${locationBootstrap}window.actions=[];document.addEventListener('DOMContentLoaded',()=>{for(const id of ['save','publish','logout'])document.getElementById(id)?.addEventListener('click',()=>window.actions.push(id))})</script></head><body>${existingShell?'<div class="app-shell"><aside class="sidebar"><nav aria-label="Meglévő menü"><a href="/admin/chatbot">Chatbot</a></nav>':'<header><a href="/admin">Oldalanként eltérő márkajelzés</a><nav aria-label="Régi menü"><a href="/admin">Vezérlőpult</a><button type="button" id="save" class="primary">Piszkozat mentése</button><button type="button" id="publish">Publikálás</button></nav><button type="button" id="logout">Kilépés</button></header>'}<main id="main" ${creatorScope?`data-creator-scope="${creatorScope}" data-site-role="admin"`:`data-site-role="${role}"`}><h1>${pageTitle}</h1><section class="panel"><p>Meglévő oldal tartalma.</p><a id="cross-module-link" href="/admin/chatbot">Másik modul</a><a id="absolute-cross-module-link" href="${origin}/admin/chatbot?from=module">Teljes URL-es másik modul</a><a id="same-module-link" href="${pagePath}?view=local">Ugyanaz a modul</a><a id="public-link" href="/schedule/">Publikus oldal</a><a id="non-admin-prefix-link" href="/administrator/status">Nem Admin útvonal</a><a id="local-link" href="#details">Oldalon belüli nézet</a></section></main>${existingShell?'</div>':''}<script src="/admin-shell.js" defer></script></body></html>`});
    return route.fulfill({status:404,body:'Not found'});
  });
  await page.goto(origin+(creatorScope?url:'/fixture'));
  if(existingShell){
    await page.waitForFunction(()=>!document.getElementById('cross-module-link'));
  }else{
    await page.locator('.admin-shell-bar').waitFor();
    await page.waitForFunction(()=>/^#(?:ff7b83|a51e2b)$/i.test(getComputedStyle(document.body).getPropertyValue('--admin-accent').trim()));
  }
  return {page,errors,preferenceWrites,releaseRecentWrite,recentRouteStarted};
}

test('mobile admin navigation opens/closes accessibly, identifies the current route and preserves existing page actions', async t => {
  const {page,errors}=await openShell(t);
  assert.equal(await page.locator('.admin-nav-group a[aria-current="page"]').count(),1);
  assert.equal(await page.locator('.admin-nav-group a[aria-current="page"]').getAttribute('href'),'/admin/twitch');
  assert.equal(await page.locator('.admin-breadcrumb strong').textContent(),'Twitch Management');
  assert.equal(await page.locator('.admin-breadcrumb a').getAttribute('href'),'/admin');
  assert.equal(await page.locator('.admin-mobile-bar').count(),0);
  assert.ok((await page.locator('.admin-nav-planned').allTextContents()).includes('Termékek Fejlesztés alatt'));
  assert.ok((await page.locator('.admin-nav-planned').allTextContents()).includes('Automatizációk Fejlesztés alatt'));
  assert.equal(await page.locator('.admin-nav-planned a, .admin-nav-planned button').count(),0);
  assert.equal(await page.locator('.admin-menu-toggle').isVisible(),true);
  assert.equal(await page.locator('.admin-menu-toggle').evaluate(el => getComputedStyle(el).position), 'static');
  const primaryColors=await page.locator('#save').evaluate(el=>{
    const fill=getComputedStyle(document.body).getPropertyValue('--admin-accent-fill').trim();
    const rgb=fill.match(/^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i);
    const expected=rgb?`rgb(${parseInt(rgb[1],16)}, ${parseInt(rgb[2],16)}, ${parseInt(rgb[3],16)})`:'';
    return {bg:getComputedStyle(el).backgroundColor,color:getComputedStyle(el).color,expected};
  });
  assert.equal(primaryColors.bg, primaryColors.expected);
  assert.equal(primaryColors.color, 'rgb(255, 255, 255)');
  assert.equal(await page.locator('body > header:not(.admin-shell-bar)').count(),0);
  for (const id of ['save','publish']) assert.equal(await page.locator(`main .admin-page-actions #${id}`).count(),1);
  assert.equal(await page.locator('.admin-shell-actions #logout').count(),1);
  assert.equal(await page.locator('main .admin-page-actions').getAttribute('aria-label'),'Munkaterület műveletei');
  const menuToggle = page.locator('.admin-menu-toggle');
  await page.getByRole('button',{name:'Navigáció megnyitása'}).click();
  assert.equal(await page.locator('#adminSidebar').getAttribute('inert'),null);
  assert.equal(await page.locator('main').evaluate(el=>el.inert),true);
  assert.equal(await page.locator('.admin-shell-bar').evaluate(el=>el.inert),true);
  assert.equal(await page.locator('.admin-skip-link').evaluate(el=>el.inert),true);
  assert.equal(await page.locator('.admin-menu-toggle').getAttribute('aria-expanded'),'true');
  await page.waitForFunction(()=>document.querySelector('.admin-brand')===document.activeElement);
  await page.keyboard.press('Shift+Tab');
  assert.equal(await page.locator('.admin-public-link').evaluate(el=>el===document.activeElement),true);
  await page.keyboard.press('Tab');
  assert.equal(await page.locator('.admin-brand').evaluate(el=>el===document.activeElement),true);
  await page.keyboard.press('Escape');
  assert.equal(await menuToggle.getAttribute('aria-expanded'),'false');
  assert.equal(await page.locator('main').evaluate(el=>el.inert),false);
  assert.equal(await page.locator('.admin-shell-bar').evaluate(el=>el.inert),false);
  assert.equal(await page.locator('.admin-skip-link').evaluate(el=>el.inert),false);
  assert.equal(await menuToggle.evaluate(el=>el===document.activeElement),true);
  await menuToggle.click();
  await page.locator('.admin-brand').evaluate(el=>el.focus());
  await page.locator('.admin-backdrop').click({force:true});
  assert.equal(await menuToggle.getAttribute('aria-expanded'),'false');
  assert.equal(await page.locator('main').evaluate(el=>el.inert),false);
  assert.equal(await page.locator('.admin-shell-bar').evaluate(el=>el.inert),false);
  assert.equal(await page.locator('.admin-skip-link').evaluate(el=>el.inert),false);
  assert.equal(await menuToggle.evaluate(el=>el===document.activeElement),true);
  await page.getByRole('button',{name:'Piszkozat mentése'}).click();
  await page.getByRole('button',{name:'Publikálás'}).click();
  await page.getByRole('button',{name:'Kilépés'}).click();
  assert.deepEqual(await page.evaluate(()=>window.actions),['save','publish','logout']);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
});

test('module pages keep their own controls and rely on the shared menu for cross-module navigation', async t => {
  const {page,errors}=await openShell(t,{url:'/admin/integrations?provider=twitch'});
  assert.equal(await page.locator('#cross-module-link').count(),0,'a link into the Chatbot page is removed from Integrations content');
  assert.equal(await page.locator('#absolute-cross-module-link').count(),0,'an absolute same-origin Admin URL is also removed from module content');
  assert.equal(await page.locator('#same-module-link').count(),1,'an in-module provider view remains available');
  assert.equal(await page.locator('#public-link').count(),1,'a public-site link is not treated as an Admin module link');
  assert.equal(await page.locator('#non-admin-prefix-link').count(),1,'/administrator is not mistaken for an Admin route');
  assert.equal(await page.locator('#local-link').count(),1,'an in-page anchor remains available');
  assert.equal(await page.locator('.admin-nav a[href="/admin/chatbot"]').count(),1,'the shared, role-filtered menu remains the cross-module navigation');
  assert.equal(await page.locator('.admin-related').count(),0,'no duplicate related-workspace navigation is injected');
  assert.deepEqual(errors,[]);
});

test('the existing Home shell gets the content boundary without receiving a second navigation shell', async t => {
  const {page,errors}=await openShell(t,{url:'/admin',existingShell:true});
  assert.equal(await page.locator('#cross-module-link').count(),0);
  assert.equal(await page.locator('#absolute-cross-module-link').count(),0);
  assert.equal(new URL(await page.locator('#same-module-link').getAttribute('href'),origin).pathname,'/admin');
  assert.equal(await page.getByRole('navigation',{name:'Meglévő menü'}).getByRole('link',{name:'Chatbot'}).count(),1,
    'the existing Home navigation is preserved');
  assert.equal(await page.locator('.admin-shell-bar').count(),0,'the shared shell does not replace the dedicated Home dashboard');
  assert.deepEqual(errors,[]);
});

test('desktop menu stays visible and tenant viewer/editor navigation fails closed to their documented route sets', async t => {
  const desktop=await openShell(t,{width:1280,role:'admin',url:'/admin/forms'});
  assert.equal(await desktop.page.locator('#adminSidebar').isVisible(),true);
  assert.equal(await desktop.page.locator('.admin-menu-toggle').isVisible(),false);
  assert.equal(await desktop.page.locator('.admin-mobile-bar').count(),0);
  assert.equal(await desktop.page.locator('.admin-nav-group a[aria-current="page"]').getAttribute('href'),'/admin/forms');
  assert.equal(await desktop.page.locator('.admin-breadcrumb strong').textContent(),'Űrlapbeküldések');
  assert.deepEqual(desktop.errors,[]);
  const tablet=await openShell(t,{width:768,role:'admin',url:'/admin/integrations?provider=twitch'});
  assert.equal(await tablet.page.locator('.admin-menu-toggle').isVisible(),true);
  assert.equal(await tablet.page.locator('.admin-mobile-bar').count(),0);
  await tablet.page.getByRole('button',{name:'Navigáció megnyitása'}).click();
  assert.equal(await tablet.page.locator('.admin-menu-toggle').getAttribute('aria-expanded'),'true');
  assert.equal(await tablet.page.locator('main').evaluate(el=>el.inert),true);
  await tablet.page.setViewportSize({width:1280,height:844});
  await tablet.page.waitForFunction(()=>document.querySelector('.admin-menu-toggle')?.getAttribute('aria-expanded')==='false');
  assert.equal(await tablet.page.locator('.admin-menu-toggle').getAttribute('aria-expanded'),'false');
  assert.equal(await tablet.page.locator('main').evaluate(el=>el.inert),false);
  assert.equal(await tablet.page.locator('.admin-shell-bar').evaluate(el=>el.inert),false);
  assert.equal(await tablet.page.locator('.admin-skip-link').evaluate(el=>el.inert),false);
  assert.equal(await tablet.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(tablet.errors,[]);
  const viewer=await openShell(t,{role:'viewer'});
  assert.deepEqual(await viewer.page.locator('.admin-nav a').allTextContents(),['Főoldal']);
  assert.deepEqual(viewer.errors,[]);
  const editor=await openShell(t,{role:'editor'});
  assert.deepEqual(await editor.page.locator('.admin-nav a').allTextContents(),['Főoldal','Oldalak','Menükezelő','Előnézet és kiadások','Űrlapok és megkeresések','Visual Editor','Médiatár','Sablonkönyvtár','Adásrend']);
  assert.deepEqual(await editor.page.locator('.admin-nav a').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('href'))),['/admin','/admin/pages','/admin/pages?workspace=navigation','/admin/pages?workspace=releases','/admin/forms','/admin/editor','/admin/media','/admin/pages?workspace=templates','/admin/schedule']);
  assert.equal(await editor.page.locator('.admin-nav a[href="/admin/schedule"]').count(),1,
    'editors retain their documented schedule permission');
  assert.deepEqual(editor.errors,[]);
});

test('multi-link Admin groups are collapsible, the current route stays visible, and the navigation keeps the same role-filtered targets', async t => {
  const {page,errors}=await openShell(t,{width:1280,role:'admin',url:'/admin/forms'});
  const group=page.locator('.admin-nav-disclosure').filter({has:page.locator('a[aria-current="page"]')});
  assert.equal(await group.count(),1);
  assert.equal(await group.locator('summary').textContent(),'Weboldal');
  assert.equal(await group.evaluate(node=>node.open),true,'the current workspace group is expanded on entry');
  assert.equal(await page.locator('.admin-nav-disclosure').count(),8,'working and planned workspaces are grouped in collapsible sections');

  const summary=group.locator('summary');
  await summary.focus();
  await page.keyboard.press('Space');
  assert.equal(await group.evaluate(node=>node.open),false,'keyboard activation collapses the active group');
  assert.equal(await page.locator('.admin-nav-group a[aria-current="page"]').isVisible(),false,'the current link is not exposed while its user-collapsed group is closed');
  await page.keyboard.press('Space');
  assert.equal(await group.evaluate(node=>node.open),true,'keyboard activation reopens the group');
  assert.equal(await page.locator('.admin-nav-group a[aria-current="page"]').isVisible(),true);
  assert.deepEqual(await group.locator('a').allTextContents(),['Oldalak','Arculat és elrendezés','Menükezelő','Előnézet és kiadások','Űrlapok és megkeresések','Visual Editor']);
  assert.ok((await group.locator('.admin-nav-planned').allTextContents()).includes('Lábléc Fejlesztés alatt'));
  assert.equal(await group.locator('.admin-nav-planned :is(a,button,[tabindex])').count(),0);
  assert.deepEqual(errors,[]);
});

test('global workspace search opens with Ctrl+K, ignores Hungarian accents, and only returns visible navigation links', async t => {
  const admin=await openShell(t,{width:390,role:'admin'});
  const {page}=admin;
  const trigger=page.getByRole('button',{name:'Keresés a munkaterületek között'});
  await page.keyboard.press('Control+k');
  assert.equal(await page.locator('#adminSearchDialog').evaluate(el=>el.open),true);
  assert.equal(await page.locator('#adminSearchInput').evaluate(el=>el===document.activeElement),true);
  await page.waitForFunction(()=>document.querySelector('#adminSearchResults a[href="/admin/twitch"]'));
  assert.deepEqual(await page.locator('#adminSearchResults [role="option"]').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('href'))),['/admin/twitch','/admin/media','/admin/forms']);
  assert.equal(await page.locator('#adminSearchSection').textContent(),'Legutóbbi munkaterületek');
  await page.getByRole('combobox',{name:'Admin-oldalak keresése'}).fill('integracio');
  let results=page.locator('#adminSearchResults [role="option"]');
  assert.equal(await results.count(),1);
  assert.equal(await results.getAttribute('href'),'/admin/integrations');
  assert.equal(await results.getAttribute('aria-selected'),'true');
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>document.querySelector('#adminSearchDialog')?.open===false);
  await page.waitForFunction(()=>document.activeElement===document.querySelector('.admin-search-trigger'),null,{timeout:1000});
  assert.equal(await trigger.evaluate(el=>el===document.activeElement),true);

  await trigger.click();
  await page.getByRole('combobox',{name:'Admin-oldalak keresése'}).fill('twitch');
  results=page.locator('#adminSearchResults [role="option"]');
  assert.equal(await results.count(),1);
  assert.equal(await results.getAttribute('href'),'/admin/twitch');
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.locator('#adminSearchInput').getAttribute('aria-activedescendant'),'adminSearchResult0');
  await page.keyboard.press('Enter');
  await page.waitForURL(/\/admin\/twitch$/u);
  assert.deepEqual(admin.errors,[]);
});

test('global search cannot expose a route hidden from the signed-in site role', async t => {
  const viewer=await openShell(t,{width:1280,role:'viewer'});
  await viewer.page.keyboard.press('Control+k');
  assert.equal(await viewer.page.locator('#adminSearchResults a[href="/admin/twitch"]').count(),0,'recent paths cannot reveal a role-hidden workspace');
  await viewer.page.getByRole('combobox',{name:'Admin-oldalak keresése'}).fill('twitch');
  assert.equal(await viewer.page.locator('#adminSearchResults [role="option"]').count(),0);
  assert.match(await viewer.page.locator('.admin-search-status').textContent(),/Nincs ilyen nevű/u);
  assert.deepEqual(viewer.errors,[]);
});


test('route history settles before a theme save uses the shared preference revision', async t => {
  const shell=await openShell(t,{holdRecentWrite:true});
  const {page}=shell;
  await shell.recentRouteStarted;
  await page.locator('#adminThemeToggle').click();
  await page.waitForTimeout(30);
  assert.deepEqual(shell.preferenceWrites.map(write=>write.method),['POST'],'a profile update waits while the visit is being recorded');
  shell.releaseRecentWrite();
  await page.waitForFunction(()=>document.querySelector('.admin-experience-status')?.textContent.includes('Téma mentve'));
  assert.deepEqual(shell.preferenceWrites.map(write=>write.method),['POST','PUT']);
  assert.equal(shell.preferenceWrites[1].body.baseRevision,5,'the save uses the revision returned by the recent route write');
  assert.equal(shell.preferenceWrites[1].body.theme,'dark');
  assert.deepEqual(shell.errors,[]);
});

test('light and dark themes switch on the v3 surfaces, persist per user/workspace, and retain the graphite rail', async t => {
  const shell=await openShell(t,{width:1280});
  const {page,preferenceWrites}=shell;
  const toggle=page.locator('#adminThemeToggle');
  await page.waitForFunction(()=>document.querySelector('#adminThemeToggle')?.disabled===false);
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='light');
  await toggle.click();
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
  await page.waitForFunction(()=>document.querySelector('.admin-experience-status')?.textContent.includes('Téma mentve'));
  assert.equal(await page.locator('body').evaluate(el=>getComputedStyle(el).getPropertyValue('--admin-bg').trim()),'#101216');
  assert.equal(await page.locator('.admin-sidebar').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(25, 28, 37)');
  assert.equal(preferenceWrites.at(-1).method,'PUT');
  assert.equal(preferenceWrites.at(-1).body.theme,'dark');
  await toggle.click();
  await page.waitForFunction(()=>document.documentElement.dataset.theme==='light');
  await page.waitForFunction(()=>document.querySelector('.admin-experience-status')?.textContent.includes('Téma mentve'));
  assert.equal(preferenceWrites.at(-1).body.theme,'light');
  assert.equal(await page.locator('.admin-sidebar').evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(25, 28, 37)');
  assert.deepEqual(shell.errors,[]);
});

test('page content has no cross-module shortcut strip while global search still navigates to authorized tasks', async t => {
  const {page,errors}=await openShell(t,{width:320,role:'editor',url:'/admin/media'});
  assert.equal(await page.getByRole('navigation',{name:'Kapcsolódó munkaterületek'}).count(),0);
  assert.equal(await page.locator('#cross-module-link').count(),0);
  assert.equal(await page.locator('#same-module-link').count(),1);
  assert.equal(await page.locator('#public-link').count(),1);
  assert.equal(await page.locator('#local-link').count(),1);
  assert.equal(await page.locator('.admin-nav a[href="/admin/schedule"]').count(),1,
    'the editor role retains its documented schedule route');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.getByRole('button',{name:'Keresés a munkaterületek között'}).click();
  const search=page.getByRole('combobox',{name:'Admin-oldalak keresése'});
  await search.fill('fajl feltoltes');
  const upload=page.getByRole('option',{name:/Fájl feltöltése/});
  await upload.waitFor();
  assert.equal(await upload.getAttribute('href'),'/admin/media#mediaUploadPanel');
  await search.fill('webhely arculatanak');
  assert.equal(await page.getByRole('option',{name:/Webhely arculatának/}).count(),0);
  assert.deepEqual(errors,[]);
  const pages=await openShell(t,{width:390,role:'editor',url:'/admin/pages'});
  assert.equal(await pages.page.locator('.admin-nav a[href="/admin/pages"]').count(),1,
    'the editor role retains its documented Pages route');
  assert.deepEqual(pages.errors,[]);
  const viewer=await openShell(t,{width:390,role:'viewer',url:'/admin/forms'});
  assert.equal(await viewer.page.getByRole('navigation',{name:'Kapcsolódó munkaterületek'}).count(),0);
});

test('subpage drawer stays open during mobile height changes and closes from its own visible button', async t=>{
  const {page,errors}=await openShell(t,{width:390,url:'/admin/chatbot#bot-timers',verifiedNavigation:{firstSite:true,siteName:'SANCI',chatbot:true,twitch:true}});
  const opener=page.locator('.admin-menu-toggle');
  const aside=page.locator('#adminSidebar');
  await aside.locator('.admin-drawer-site').waitFor({state:'attached'});
  await page.waitForFunction(()=>!document.querySelector('.admin-drawer-site').hidden);
  await opener.click();
  const current=aside.locator('a[aria-current="page"]');
  assert.equal(await current.getAttribute('href'),'/admin/chatbot#bot-timers');
  assert.equal(await page.locator('.admin-breadcrumb strong').innerText(),'Időzítők');
  await page.setViewportSize({width:390,height:570});
  assert.equal(await opener.getAttribute('aria-expanded'),'true');
  await page.setViewportSize({width:390,height:790});
  await aside.getByRole('button',{name:'Menü bezárása',exact:true}).click();
  assert.equal(await opener.getAttribute('aria-expanded'),'false');
  assert.equal(await opener.evaluate(n=>n===document.activeElement),true);
  await opener.click();
  await aside.getByRole('link',{name:'FAQ és kulcsszavak',exact:true}).click();
  assert.equal(await opener.getAttribute('aria-expanded'),'false');
  await page.waitForFunction(()=>document.querySelector('.admin-nav a[aria-current=page]')?.getAttribute('href')==='/admin/chatbot#cb-flow-faq');
  assert.equal(await page.locator('.admin-breadcrumb strong').innerText(),'FAQ és kulcsszavak');
  await page.setViewportSize({width:1280,height:844});await page.waitForFunction(()=>!document.querySelector('#adminSidebar').inert);
  assert.deepEqual(errors,[]);
});
test('subpage navigation and search honor verified Home availability and tenant role after loading', async t=>{
  const caps={firstSite:true,siteName:'SANCI',youtube:false,community:false,twitch:true,chatbot:true};
  const {page,errors}=await openShell(t,{width:1280,url:'/admin/pages',verifiedNavigation:caps});
  const aside=page.locator('#adminSidebar');
  await aside.locator('.admin-drawer-site').waitFor();
  assert.equal(await aside.locator('.admin-brand strong').innerText(),'Youfreely');
  assert.equal(await aside.locator('.admin-brand-mark').innerText(),'Y');
  assert.equal(await aside.locator('.admin-brand img').count(),0);
  assert.equal(await aside.locator('.admin-drawer-site strong').innerText(),'SANCI');
  assert.equal(await aside.locator('.admin-nav a[href="/admin/youtube"],.admin-nav a[href^="/admin/community"]').count(),0);
  assert.match((await aside.locator('.admin-nav-planned').allTextContents()).join(' '),/YouTube-kezelés Nem elérhető.*Közös játék Nem elérhető/s);
  assert.equal(await aside.locator('.admin-nav-planned :is(a,button,[tabindex])').count(),0);
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox',{name:'Admin-oldalak keresése'}).fill('youtube');
  assert.equal(await page.locator('#adminSearchResults a[href="/admin/youtube"]').count(),0);
  assert.deepEqual(errors,[]);
  const tenant=await openShell(t,{width:1280,url:'/admin/pages',role:'admin',menuRole:'viewer',verifiedNavigation:{...caps,firstSite:false,siteName:'Másik webhely'}});
  await tenant.page.locator('.admin-drawer-site').waitFor();
  assert.equal(await tenant.page.locator('.admin-drawer-site strong').innerText(),'Másik webhely');
  assert.equal(await tenant.page.locator('.admin-brand strong').innerText(),'Youfreely');
  assert.equal(await tenant.page.locator('.admin-brand-mark').innerText(),'Y');
  assert.equal(await tenant.page.locator('.admin-brand img').count(),0);
  assert.deepEqual(await tenant.page.locator('.admin-nav a').allTextContents(),['Főoldal']);
  assert.deepEqual(tenant.errors,[]);
});

test('Creator workspace search records canonical recents and resolves them only inside that Creator path', async t=>{
  const bravo=await openShell(t,{width:1280,url:'/creator/bravo/library',creatorScope:'/creator/bravo'});
  await bravo.page.waitForFunction(()=>document.querySelector('.admin-brand small')?.textContent.includes('Youfreely'));
  assert.equal(await bravo.page.locator('.admin-brand strong').innerText(),'Creator');
  assert.equal(await bravo.page.locator('.admin-brand img').count(),0);
  await Promise.race([bravo.recentRouteStarted,new Promise(resolve=>setTimeout(resolve,10000))]);
  assert.ok(bravo.preferenceWrites.some(write=>write.method==='POST'&&write.body.path==='/admin/media'));
  await bravo.page.locator('#adminSidebar nav a[href="/creator/bravo"]').click();
  await bravo.page.locator('#adminSidebar nav a[aria-current="page"][href="/creator/bravo"]').waitFor();
  await bravo.page.keyboard.press('Control+k');
  await bravo.page.locator('#adminSearchResults a[href="/creator/bravo/library"]').waitFor();
  assert.deepEqual(bravo.errors,[]);

  const alpha=await openShell(t,{width:1280,url:'/creator/alpha',creatorScope:'/creator/alpha'});
  await alpha.page.locator('.admin-shell-bar .admin-search-trigger').click();
  assert.equal(await alpha.page.locator('#adminSearchResults a[href="/creator/alpha/library"]').count(),0,
    'a different Creator workspace never inherits another tenant’s recent routes');
  assert.deepEqual(alpha.errors,[]);
});
