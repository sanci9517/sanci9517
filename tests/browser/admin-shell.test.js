import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const origin = 'https://admin-shell.test';
const root = new URL('../../', import.meta.url);
async function openShell(t, {width=390, role='admin', url='/admin/integrations?provider=twitch', holdRecentWrite=false}={}) {
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined, args:['--no-sandbox']});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport:{width,height:844}});
  const errors=[];
  const pageTitle = new URL(url, origin).pathname === '/admin/forms' ? 'Űrlapbeküldések' : 'Integrációk';
  const preferences={ownerUserId:'fixture-user',theme:'light',experience:'advanced',focusModules:['website','live'],recentRoutes:['/admin/twitch','/admin/media','/admin/forms'],revision:4};
  const preferenceWrites=[];
  let releaseRecentWrite;
  const recentWriteGate=new Promise(resolve=>{releaseRecentWrite=resolve});
  let notifyRecentRouteStarted;
  const recentRouteStarted=new Promise(resolve=>{notifyRecentRouteStarted=resolve});
  page.on('pageerror', error => errors.push(error.message));
  page.on('request',request=>{if(new URL(request.url()).pathname==='/api/admin/ui-preferences'&&request.method()==='POST')notifyRecentRouteStarted();});
  await page.route('**/*', async route => {
    const request = route.request(), path = new URL(request.url()).pathname;
    if (new URL(request.url()).origin !== origin) return route.abort();
    if (path === '/admin-shell.js' || path === '/admin-shell.css' || path === '/admin-design-system.css') {
      const file = path === '/admin-shell.js' ? 'public/admin-shell.js' : path === '/admin-shell.css' ? 'public/admin-shell.css' : 'public/admin-design-system.css';
      return route.fulfill({status:200,contentType:path.endsWith('.js')?'text/javascript':'text/css',body:await readFile(new URL(file,root),'utf8')});
    }
    if (path === '/api/auth/session') return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,data:{authenticated:true,user:{id:'fixture-user',role}}})});
    if (path === '/api/admin/ui-preferences') {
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
      return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,data:preferences})});
    }
    if (path === '/fixture') return route.fulfill({status:200,contentType:'text/html',body:`<!doctype html><html lang="hu"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${pageTitle} · Creator Platform</title><link rel="stylesheet" href="/admin-shell.css"><script>history.replaceState(null,'',${JSON.stringify(url)});window.actions=[];document.addEventListener('DOMContentLoaded',()=>{for(const id of ['save','publish','logout'])document.getElementById(id).addEventListener('click',()=>window.actions.push(id))})</script></head><body><header><a href="/admin">Oldalanként eltérő márkajelzés</a><nav aria-label="Régi menü"><a href="/admin">Vezérlőpult</a><button type="button" id="save" class="primary">Piszkozat mentése</button><button type="button" id="publish">Publikálás</button></nav><button type="button" id="logout">Kilépés</button></header><main id="main" data-site-role="${role}"><h1>${pageTitle}</h1><section class="panel"><p>Meglévő oldal tartalma.</p></section></main><script src="/admin-shell.js" defer></script></body></html>`});
    return route.fulfill({status:404,body:'Not found'});
  });
  await page.goto(origin+'/fixture');
  await page.locator('.admin-shell-bar').waitFor();
  await page.waitForFunction(()=>/^#(?:ff7b83|a51e2b)$/i.test(getComputedStyle(document.body).getPropertyValue('--admin-accent').trim()));
  return {page,errors,preferenceWrites,releaseRecentWrite,recentRouteStarted};
}

test('mobile admin navigation opens/closes accessibly, identifies the current route and preserves existing page actions', async t => {
  const {page,errors}=await openShell(t);
  assert.equal(await page.locator('.admin-nav-group a[aria-current="page"]').count(),1);
  assert.equal(await page.locator('.admin-nav-group a[aria-current="page"]').getAttribute('href'),'/admin/twitch');
  assert.equal(await page.locator('.admin-breadcrumb strong').textContent(),'Twitch Management');
  assert.equal(await page.locator('.admin-breadcrumb a').getAttribute('href'),'/admin');
  assert.equal(await page.locator('.admin-mobile-bar').count(),0);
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
  for (const id of ['save','publish','logout']) assert.equal(await page.locator(`.admin-shell-actions #${id}`).count(),1);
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
  assert.deepEqual(await editor.page.locator('.admin-nav a').allTextContents(),['Főoldal','Visual Editor','Médiatár','Űrlapok','Adásrend']);
  assert.deepEqual(editor.errors,[]);
});

test('multi-link Admin groups are collapsible, the current route stays visible, and the navigation keeps the same role-filtered targets', async t => {
  const {page,errors}=await openShell(t,{width:1280,role:'admin',url:'/admin/forms'});
  const group=page.locator('.admin-nav-disclosure').filter({has:page.locator('a[aria-current="page"]')});
  assert.equal(await group.count(),1);
  assert.equal(await group.locator('summary').textContent(),'Weboldal');
  assert.equal(await group.evaluate(node=>node.open),true,'the current workspace group is expanded on entry');
  assert.equal(await page.locator('.admin-nav-disclosure').count(),2,'only groups with multiple authorized routes become disclosures');

  const summary=group.locator('summary');
  await summary.focus();
  await page.keyboard.press('Space');
  assert.equal(await group.evaluate(node=>node.open),false,'keyboard activation collapses the active group');
  assert.equal(await page.locator('.admin-nav-group a[aria-current="page"]').isVisible(),false,'the current link is not exposed while its user-collapsed group is closed');
  await page.keyboard.press('Space');
  assert.equal(await group.evaluate(node=>node.open),true,'keyboard activation reopens the group');
  assert.equal(await page.locator('.admin-nav-group a[aria-current="page"]').isVisible(),true);
  assert.deepEqual(await group.locator('a').allTextContents(),['Visual Editor','Brand Kit','Médiatár','Űrlapok']);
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

test('related workspace shortcuts and direct task results reuse the authorized shell links', async t => {
  const {page,errors}=await openShell(t,{width:320,role:'editor',url:'/admin/media'});
  const related=page.getByRole('navigation',{name:'Kapcsolódó munkaterületek'});
  assert.deepEqual(await related.getByRole('link').allTextContents(),['Adásrend']);
  assert.equal(await related.getByRole('link',{name:'Adásrend'}).getAttribute('href'),'/admin/schedule');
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
  const viewer=await openShell(t,{width:390,role:'viewer',url:'/admin/forms'});
  assert.equal(await viewer.page.getByRole('navigation',{name:'Kapcsolódó munkaterületek'}).count(),0);
});
