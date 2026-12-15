import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
const origin='https://catalog-v3.test';
const files={pages:'admin-pages.html',integrations:'admin-integrations.html'};
const pageData=[
  {id:'page-home',title:'Kezdőlap',slug:'kezdo',publishedSlug:'kezdo',publishedPublicRoute:'/',publishedTitle:'Kezdőlap',isPublished:true,updatedAt:'2026-12-10 16:00:00'},
  {id:'page-live',title:'Adásrend',slug:'uj-adasrend',publishedSlug:'adasrend',isPublished:true,hasUnpublishedChanges:true,updatedAt:'2026-12-11 13:15:00'},
  {id:'page-draft',title:'Rólam',slug:'rolam',isPublished:false},
  {id:'page-broken',title:'<img src=x>',slug:'//example.com',isPublished:false}
];
async function setup(t,key,{query="",lifecycle=false}={}) {
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:['--no-sandbox']});
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:1366,height:900}});
 const requests=[],errors=[],writes=[];
 let viewState={ownerUserId:"local",theme:"light",experience:"advanced",focusModules:["website"],recentRoutes:[],revision:1,pageViews:[]};
 let deny=false,actor='local';const pageWrites=[];let epoch='initial';
 const libraryWrites=[];let navRevision=1,publishedRevision=1;
 let navTree={schemaVersion:1,items:[{id:'nav-home',type:'page',label:'Kezdőlap',pageId:'page-home',children:[]}]};
 let liveNavTree=structuredClone(navTree);
 let templateItems=[{id:'template-1',siteId:'site-local',revision:1,name:'Teszt sablon',category:'landing',description:'Piszkozat',visibilityScope:'user'}];
 let active=pageData.map(p=>({...p,revision:1,lifecycleToken:'initial',description:'',parentPageId:null}));
 let archived=[{id:'page-arch',title:'Korábbi oldal',slug:'regi',isPublished:false,archivedAt:'2026-12-11 13:30:00',revision:1,lifecycleToken:'initial',description:'',parentPageId:null}];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async r=>{
  const request=r.request(),u=new URL(request.url());
  if(u.origin!==origin)return r.abort();
  const ok=data=>r.fulfill({status:200,json:{ok:true,data}});
  if(u.pathname==='/api/auth/session')return ok({authenticated:true,user:{id:actor,role:'editor'}});
  if(u.pathname==='/api/admin/ui-preferences'){
   if(request.method()==='PUT'){const body=request.postDataJSON();writes.push(body);viewState={...viewState,revision:viewState.revision+1,pageViews:body.pageViews};}
   return ok(viewState);
  }
  if(u.pathname.startsWith('/api/')){
   requests.push([request.method(),u.pathname,u.search]);
   if(u.pathname==='/api/admin/navigation'){
    if(request.method()==='GET')return ok({ownerUserId:actor,siteId:'site-local',draft:navTree,published:liveNavTree,revision:navRevision,publishedRevision,pages:pageData});
    const body=request.postDataJSON();libraryWrites.push({method:request.method(),body});
    assert.equal(body.expectedOwnerId,actor);assert.equal(body.expectedSiteId,'site-local');assert.equal(body.expectedRevision,navRevision);
    if(request.method()==='PUT'){navTree=body.tree;navRevision++;return ok({draft:navTree,published:liveNavTree,revision:navRevision,publishedRevision});}
    assert.equal(body.action,'publish');publishedRevision=navRevision;liveNavTree=structuredClone(navTree);return ok({published:true,publishedRevision});
   }
   if(u.pathname==='/api/admin/editor-templates'){
    if(request.method()==='GET'){assert.equal(u.searchParams.get('expectedOwnerId'),actor);assert.equal(u.searchParams.get('expectedSiteId'),'site-local');return ok({items:u.searchParams.get('archived')==='1'?[]:templateItems});}
    const body=request.postDataJSON();libraryWrites.push({method:request.method(),body});assert.equal(body.expectedOwnerId,actor);assert.equal(body.expectedSiteId,'site-local');
    const row=templateItems.find(x=>x.id===body.id);assert.ok(row);assert.equal(body.expectedRevision,row.revision);assert.equal(body.action,'rename');row.name=body.name;row.revision++;return ok({id:row.id,siteId:row.siteId});
   }
   if(u.pathname==='/api/admin/pages'){
    if(deny)return r.fulfill({status:403,json:{ok:false,error:{code:'FORBIDDEN'}}});
    if(!lifecycle)return ok(u.searchParams.get('archived')==='1'?[{id:'page-arch',title:'Korábbi oldal',slug:'regi',isPublished:false,archivedAt:'2026-12-11 13:30:00'}]:pageData);
    if(request.method()==='GET')return r.fulfill({json:{ok:true,listLifecycleToken:epoch,data:(u.searchParams.get('archived')==='1'?archived:active).map(p=>({...p,listLifecycleToken:epoch}))}});
    const body=request.postDataJSON();pageWrites.push(body);assert.equal(body.expectedOwnerUserId,actor);assert.equal(body.expectedListLifecycleToken,epoch);
    const item=[...active,...archived].find(p=>p.id===(body.id??body.sourcePageId));assert.ok(item);assert.equal(body.expectedLifecycleToken,item.lifecycleToken);assert.equal(body.expectedVersion,item.revision);
    if(body.action==='archive'){active=active.filter(p=>p!==item);archived.push({...item,archivedAt:'2026-12-12T18:00:00Z',isPublished:false});}
    else if(body.action==='restore'){archived=archived.filter(p=>p!==item);active.push({...item,archivedAt:null,isPublished:false});}
    else if(body.action==='setParent'){assert.equal(body.expectedParentPageId,item.parentPageId);item.parentPageId=body.parentPageId;}
    else if(request.method()==='POST')active.push({...item,id:'page-copy',title:body.title,slug:body.slug,description:body.description,isPublished:false,parentPageId:null});
    else{item.title=body.title;item.slug=body.slug;item.description=body.description;item.revision++;}
    return ok({accepted:true});
   }
   if(u.pathname==='/api/integrations')return ok({schemaReady:true,providers:[
     {provider:'twitch',configured:true,connection:{connected:true,status:'connected',account:{id:'123',name:'Példa Twitch'},scopes:[],lastValidatedAt:'2026-12-11T13:00:00Z',accessTokenExpiresAt:new Date(Date.now()+3600000).toISOString()}},
     {provider:'youtube',configured:true,connection:{connected:false}},
     {provider:'tiktok',configured:false,connection:null},
   ]});
   return r.fulfill({status:404,json:{ok:false,error:{code:'FIXTURE_NOT_FOUND'}}});
  }
  const path=u.pathname==='/admin/'+key?files[key]:u.pathname.slice(1);
  const mime={html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp'}[path.split('.').at(-1)];
  if(!mime)return r.fulfill({status:404});
  try {return r.fulfill({status:200,contentType:mime,body:await readFile(new URL('../../public/'+path,import.meta.url))});}
  catch {return r.fulfill({status:404});}
 });
 await page.goto(origin+'/admin/'+key+query);
 await page.locator('body.admin-shell-ready').waitFor();
 return {page,requests,errors,writes,pageWrites,libraryWrites,deny(){deny=true},changeActor(value){actor=value}};
}
async function fit(page,label){
 for(const width of [320,390,850,1366]){
  await page.setViewportSize({width,height:900});
  if(width<=900)await page.locator(".admin-sidebar").waitFor({state:"hidden"});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+" overflow at "+width);
  if(process.env.SANCI_V3_SCREENSHOTS&&[390,1366].includes(width))await page.screenshot({path:"/tmp/sanci-v3-"+label+"-"+width+".png"});
 }
}
test('Oldalak shows current site metadata, safe draft/live destinations, filtering and revoked access',async t=>{
 const {page,requests,errors,deny}=await setup(t,'pages');
 await page.getByText('Adásrend',{exact:true}).last().waitFor();
 assert.equal(await page.locator('#pages-rows tr').count(),4);
 assert.equal(await page.getByRole('link',{name:'Éles oldal (új lap): Kezdőlap'}).getAttribute('href'),'/');
 const pending=page.locator('#pages-rows tr').filter({hasText:'Adásrend'});
 assert.match(await pending.innerText(),/Éles · módosított piszkozat/);
 assert.equal(await pending.getByRole('link',{name:/Mentett előnézet/}).getAttribute('href'),'/p/uj-adasrend?preview=1&pageId=page-live');
 assert.equal(await pending.getByRole('link',{name:/Éles oldal/}).getAttribute('href'),'/p/adasrend');
 assert.equal(await page.locator('#pages-rows img').count(),0);
 assert.equal(await page.locator('#pages-rows tr').filter({hasText:'<img src=x>'}).getByRole('link').count(),0);
 await fit(page,'oldalak');
 await page.locator('#pages-query').fill('adasrend');
 assert.equal(await page.locator('#pages-rows tr').count(),1);
 await page.locator('#pages-filter').selectOption('draft');
 await page.getByText('Nincs találat a szűrőkkel.').waitFor();
 await page.locator('#pages-query').fill('');
 await page.locator('#pages-filter').selectOption('archive');
 await page.getByText('Korábbi oldal',{exact:true}).waitFor();
 assert.equal(await page.locator('#pages-rows').getByRole('link').count(),0);
 deny();await page.locator('#pages-refresh').click();
 await page.getByText('Nincs hozzáférésed ehhez az oldallistához.').waitFor();
 assert.equal(await page.locator('#pages-rows tr').count(),0);
 assert.deepEqual(requests,[['GET','/api/admin/pages','?meta=1'],['GET','/api/admin/pages','?meta=1&archived=1'],['GET','/api/admin/pages','?meta=1&archived=1']]);
 assert.deepEqual(errors,[]);
});
test('Integrációk shows real stored states and jumps to an existing provider panel with no extra provider calls',async t=>{
 const {page,requests,errors}=await setup(t,'integrations',{query:'?provider=twitch'});
 await page.locator('#connection-directory').waitFor();
 assert.equal(await page.locator('#connection-rows tr').count(),3);
 assert.match(await page.locator('#connection-rows').innerText(),/Példa Twitch[\s\S]*Kapcsolva/);
 assert.match(await page.locator('#connection-rows').innerText(),/YouTube[\s\S]*Nincs kapcsolat/);
 assert.match(await page.locator('#connection-rows').innerText(),/TikTok[\s\S]*Beállításra vár/);
 assert.equal(await page.locator('.admin-sidebar a[aria-current=page]').getAttribute('href'),'/admin/integrations');
 await fit(page,'integraciok');
 await page.getByRole('button',{name:'YouTube kapcsolat kezelése'}).click();
 assert.equal(await page.locator('#youtube-tab').getAttribute('aria-selected'),'true');
 assert.equal(await page.locator('#youtube-panel').evaluate(e=>e===document.activeElement),true);
 assert.equal(await page.locator('#twitch-panel').isVisible(),false);
 assert.deepEqual(requests,[['GET','/api/integrations','']]);
 assert.deepEqual(errors,[]);
});

test('Oldalak saves personal list settings, reapplies them after reload and does not change content',async t=>{
 const {page,requests,writes,errors}=await setup(t,'pages');
 await page.getByText('Adásrend',{exact:true}).last().waitFor();
 await page.locator('#pages-query').fill('adasrend');
 await page.locator('#pages-filter').selectOption('changed');
 const trigger=page.getByRole('button',{name:'Oszlopok és mentett nézetek',exact:true});
 await trigger.click();
 const modal=page.getByRole('dialog',{name:'Oszlopok és mentett nézetek'});
 await modal.waitFor();
 assert.equal(await modal.getByRole('button',{name:'Bezárás'}).evaluate(e=>e===document.activeElement),true);
 await fit(page,'oldalak-mentett-nezetek');
 assert.ok(await modal.evaluate(e=>{const r=e.getBoundingClientRect();return Math.abs(r.left+r.width/2-document.documentElement.clientWidth/2)<=2;}));
 await page.keyboard.press('Escape');
 assert.equal(await trigger.evaluate(e=>e===document.activeElement),true);
 await trigger.click();
 await page.locator('#page-view-sort').selectOption('title');
 await page.locator('#page-view-updated').uncheck();
 await page.locator('#page-view-name').fill('Saját adásrend');
 await page.locator('#page-view-save').click();
 await page.getByText('Saját nézet mentve.').waitFor();
 assert.deepEqual(writes,[{ownerUserId:'local',baseRevision:1,pageViews:[{name:'Saját adásrend',query:'adasrend',state:'changed',sort:'title',showPath:true,showUpdated:false}]}]);
 await page.reload();await page.getByText('Adásrend',{exact:true}).last().waitFor();
 await page.getByRole('button',{name:'Oszlopok és mentett nézetek',exact:true}).click();
 await page.locator('#page-view-select').selectOption({label:'Saját adásrend'});
 await page.locator('#page-view-apply').click();
 assert.ok(await modal.isHidden());
 assert.equal(await page.locator('#pages-rows tr').count(),1);
 assert.ok(await page.locator('#pages-rows [data-page-column=updated]').isHidden());
 assert.equal(await page.locator('#pages-filter').inputValue(),'changed');
 assert.equal(requests.filter(([method])=>method!=='GET').length,0);
 assert.deepEqual(errors,[]);
});

test('Oldalak V3 lifecycle uses saved revision and explicit scoped consent, never publishes a duplicate or restore',async t=>{
 const {page,pageWrites,errors,changeActor}=await setup(t,'pages',{lifecycle:true});
 const row=page.locator('#pages-rows tr').filter({hasText:'Rólam'});await row.waitFor();
 const dialog=page.locator('#page-action-dialog');await row.getByText('További műveletek',{exact:true}).click();
 await row.getByRole('button',{name:'Adatok szerkesztése: Rólam'}).click();await dialog.getByLabel('Oldalcím').fill('Eldobva');
 await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});assert.equal(pageWrites.length,0);
 await row.getByRole('button',{name:'Adatok szerkesztése: Rólam'}).click();assert.equal(await dialog.getByLabel('Oldalcím').inputValue(),'Rólam');
 await dialog.getByLabel('Oldalcím').fill('Bemutatkozás');await dialog.getByRole('button',{name:'Piszkozat mentése'}).click();await page.locator('#pages-rows').getByText('Bemutatkozás',{exact:true}).waitFor();await dialog.waitFor({state:'hidden'});
 assert.equal(pageWrites.length,1);assert.equal(pageWrites[0].title,'Bemutatkozás');assert.equal(pageWrites[0].expectedVersion,1);
 const edited=page.locator('#pages-rows tr').filter({hasText:'Bemutatkozás'});await edited.getByText('További műveletek',{exact:true}).click();await edited.getByRole('button',{name:'Másolás: Bemutatkozás'}).click();
 await page.setViewportSize({width:320,height:680});assert.ok(await dialog.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1}));
 await dialog.getByRole('button',{name:'Másolat létrehozása'}).click();await page.locator('#pages-rows').getByText('Bemutatkozás másolat',{exact:true}).waitFor();await dialog.waitFor({state:'hidden'});
 assert.equal(pageWrites[1].sourcePageId,'page-draft');assert.equal(pageWrites[1].expectedVersion,2);assert.equal('isPublished' in pageWrites[1],false);
 const copy=page.locator('#pages-rows tr').filter({has:page.getByText('Bemutatkozás másolat',{exact:true})});await copy.getByText('További műveletek',{exact:true}).click();await copy.getByRole('button',{name:'Áthelyezés: Bemutatkozás másolat'}).click();
 await dialog.getByLabel('Új szülőoldal').selectOption('page-home');await dialog.getByRole('button',{name:'Piszkozat mentése'}).click();await dialog.waitFor({state:'hidden'});await page.locator('#pages-refresh').waitFor();await page.waitForFunction(()=>!document.querySelector('#pages-refresh').disabled);
 assert.equal(pageWrites[2].action,'setParent');assert.equal(pageWrites[2].parentPageId,'page-home');
 await copy.getByText('További műveletek',{exact:true}).click();await copy.getByRole('button',{name:'Archiválás: Bemutatkozás másolat'}).click();await dialog.getByRole('button',{name:'Archiválás',exact:true}).click();await copy.waitFor({state:'detached'});
 assert.equal(pageWrites[3].action,'archive');await page.locator('#pages-filter').selectOption('archive');await copy.waitFor();
 await copy.getByRole('button',{name:'Visszaállítás: Bemutatkozás másolat'}).click();await dialog.getByRole('button',{name:'Visszaállítás piszkozatként'}).click();await copy.waitFor({state:'detached'});assert.equal(pageWrites[4].action,'restore');
 await page.locator('#pages-filter').selectOption('all');await copy.waitFor();await copy.getByText('További műveletek',{exact:true}).click();await copy.getByRole('button',{name:'Archiválás: Bemutatkozás másolat'}).click();changeActor('other');await dialog.getByRole('button',{name:'Archiválás',exact:true}).click();await dialog.getByText(/fiók megváltozott/).waitFor();assert.equal(pageWrites.length,5);assert.deepEqual(errors,[]);
});

test('V3 menu workspace separates local edits, revision save and explicit publish; mobile dialog stays bounded',async t=>{
 const {page,libraryWrites,errors}=await setup(t,'pages',{query:'?workspace=navigation'});
 const inline=page.locator('#site-library-inline'),modal=page.locator('#site-library-dialog');
 await inline.getByRole('table',{name:'Menüpontok'}).waitFor();
 const menuSearch=inline.getByRole('searchbox',{name:'Keresés a menüpontok között'});
 await menuSearch.fill('adások');
 assert.equal(await inline.getByRole('table',{name:'Menüpontok'}).locator('tbody tr').count(),1);
 await menuSearch.fill('nincs-ilyen');
 await inline.getByText('Nincs találat.',{exact:true}).waitFor();
 await menuSearch.fill('');
 assert.equal(await page.locator('.admin-sidebar a[aria-current=page]').getAttribute('href'),'/admin/pages?workspace=navigation');
 assert.ok(await page.locator('#page-catalog-workspace').isHidden());
 await page.setViewportSize({width:390,height:740});
 await inline.getByRole('button',{name:'+ Új menüpont',exact:true}).click();
 await modal.waitFor();await modal.getByLabel('Felirat (belső oldalnál opcionális)').fill('Eldobva');
 assert.ok(await modal.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1}));
 await page.keyboard.press('Escape');await modal.waitFor({state:'hidden'});assert.equal(libraryWrites.length,0);
 assert.equal(await inline.getByRole('button',{name:'+ Új menüpont',exact:true}).evaluate(button=>button===document.activeElement),true);
 await inline.getByRole('button',{name:'+ Új menüpont',exact:true}).click();
 await modal.getByLabel('Felirat (belső oldalnál opcionális)').fill('Adások');
 await modal.getByLabel('Céloldal').selectOption('page-live');
 await modal.getByRole('button',{name:'Hozzáadás a piszkozathoz'}).click();
 await inline.getByRole('table',{name:'Menüpontok'}).getByText('Adások',{exact:true}).waitFor();assert.equal(libraryWrites.length,0);
 assert.ok(await inline.getByRole('button',{name:'Menü közzététele…'}).isDisabled());
 await inline.getByRole('button',{name:'Piszkozat mentése'}).click();
 await inline.getByText('Piszkozat mentve. Az éles menü nem módosult.').waitFor();
 assert.equal(libraryWrites.length,1);assert.equal(libraryWrites[0].method,'PUT');assert.equal(libraryWrites[0].body.expectedRevision,1);
 await inline.getByRole('button',{name:'Menü közzététele…'}).click();await modal.waitFor();
 assert.equal(libraryWrites.length,1);await modal.getByRole('button',{name:'Közzététel megerősítése'}).click();
 await inline.getByText('A szerver visszaigazolta a közzétételt.').waitFor();
 assert.equal(libraryWrites.length,2);assert.equal(libraryWrites[1].method,'POST');assert.equal(libraryWrites[1].body.expectedRevision,2);
 await fit(page,'v3-menu-workspace');assert.deepEqual(errors,[]);
});
test('V3 template workspace supports scoped rename and blocks an account switch before a write',async t=>{
 const {page,libraryWrites,errors,changeActor}=await setup(t,'pages',{query:'?workspace=templates'});
 const inline=page.locator('#site-library-inline'),modal=page.locator('#site-library-dialog');
 const table=inline.getByRole('table',{name:'Sablonkönyvtár'});await table.waitFor();
 assert.equal(await page.locator('.admin-sidebar a[aria-current=page]').getAttribute('href'),'/admin/pages?workspace=templates');
 await table.locator('tbody summary').filter({hasText:/^Műveletek$/}).click();await table.getByRole('button',{name:'Átnevezés…'}).click();
 await modal.getByLabel('Név',{exact:true}).fill('Elvetett név');
 await modal.getByRole('button',{name:'Mégse',exact:true}).click();
 assert.equal(await table.getByRole('button',{name:'Átnevezés…'}).evaluate(button=>button===document.activeElement),true);
 assert.equal(libraryWrites.length,0);
 await page.keyboard.press('Enter');
 await modal.getByLabel('Név',{exact:true}).fill('Új sablonnév');await modal.getByRole('button',{name:'Megerősítés'}).click();
 await table.getByText('Új sablonnév',{exact:true}).waitFor();assert.equal(libraryWrites.length,1);assert.equal(libraryWrites[0].body.expectedRevision,1);
 await inline.getByLabel('Keresés a sablonok között').fill('nincs ilyen');await inline.getByText('Nincs találat.',{exact:true}).waitFor();
 await inline.getByLabel('Keresés a sablonok között').fill('Új sablonnév');
 await table.locator('tbody summary').filter({hasText:/^Műveletek$/}).click();await table.getByRole('button',{name:'Átnevezés…'}).click();
 await modal.getByLabel('Név',{exact:true}).fill('Tiltott módosítás');changeActor('other');await modal.getByRole('button',{name:'Megerősítés'}).click();
 await inline.getByText(/A fiók vagy webhely megváltozott/).waitFor();assert.equal(libraryWrites.length,1);
 await fit(page,'v3-template-workspace');assert.deepEqual(errors,[]);
});
test('V3 release workspace defaults to pending pages, keeps preview and never writes page data',async t=>{
 const {page,requests,errors}=await setup(t,'pages',{query:'?workspace=releases',lifecycle:true});
 await page.locator('#pages-rows tr').filter({hasText:'Adásrend'}).waitFor();
 assert.equal(await page.locator('.admin-sidebar a[aria-current=page]').getAttribute('href'),'/admin/pages?workspace=releases');
 assert.equal(await page.locator('#pages-filter').inputValue(),'pending');
 assert.equal(await page.locator('#pages-rows tr').count(),3);
 assert.equal(await page.locator('#pages-rows tr').filter({hasText:'Kezdőlap'}).count(),0);
 assert.equal(await page.locator('#pages-rows').getByRole('button',{name:/Archiválás|Másolás/}).count(),0);
 assert.equal(await page.locator('#pages-rows tr').filter({hasText:'Adásrend'}).getByRole('button',{name:'Kiadás áttekintése: Adásrend'}).count(),1);
 await page.locator('#pages-filter').selectOption('published');await page.locator('#pages-rows tr').filter({hasText:'Kezdőlap'}).waitFor();
 assert.equal(await page.locator('#pages-rows tr').count(),1);await fit(page,'v3-release-workspace');
 assert.equal(requests.filter(([method])=>method!=='GET').length,0);assert.deepEqual(errors,[]);
});

test('Menükezelő previews real local and live header versions without writes; separate footer entry is available',async t=>{
 const {page,libraryWrites,errors}=await setup(t,'pages',{query:'?workspace=navigation'});
 const inline=page.locator('#site-library-inline'),modal=page.locator('#site-library-dialog');
 const preview=inline.getByRole('button',{name:'Menü előnézete',exact:true});await preview.waitFor();
 const footer=inline.getByRole('button',{name:'Lábléc',exact:true});assert.ok(await footer.isEnabled());
 await inline.getByRole('button',{name:'+ Új menüpont',exact:true}).click();
 await modal.getByLabel('Felirat').fill('Első tesztlink');
 await modal.getByRole('button',{name:'Hozzáadás a piszkozathoz'}).click();
 assert.ok(await footer.isDisabled(),'unsaved header prevents accidental footer switch');
 for(const width of [320,390,1366]){
  await page.setViewportSize({width,height:900});await preview.click();await modal.waitFor({state:'visible'});
  const rect=await modal.boundingBox();assert.ok(rect&&rect.x>=0&&rect.x+rect.width<=width&&Math.abs(rect.x+rect.width/2-width/2)<3);
  assert.match(await modal.locator('.v3-nav-preview section').first().innerText(),/Helyi piszkozat.*Első tesztlink/s);
  assert.match(await modal.locator('.v3-nav-preview section').last().innerText(),/Közzétett menü.*Kezdőlap/s);
  assert.doesNotMatch(await modal.locator('.v3-nav-preview section').last().innerText(),/Első tesztlink/);
  assert.equal(await modal.locator('.v3-nav-preview a').count(),0);
  await page.keyboard.press('Escape');await modal.waitFor({state:'hidden'});assert.equal(await preview.evaluate(n=>n===document.activeElement),true);
 }
 assert.equal(libraryWrites.length,0);assert.deepEqual(errors,[]);
});
test('Kiadási sor opens a centered read-only scope and preview review with focus return',async t=>{
 const {page,pageWrites,requests,errors}=await setup(t,'pages',{query:'?workspace=releases',lifecycle:true});
 const open=page.getByRole('button',{name:'Kiadás áttekintése: Adásrend',exact:true}),modal=page.locator('#release-review');
 for(const width of [320,390,1366]){
  await page.setViewportSize({width,height:900});await open.click();await modal.waitFor();
  const rect=await modal.boundingBox();assert.ok(rect&&rect.x>=0&&rect.x+rect.width<=width&&Math.abs(rect.x+rect.width/2-width/2)<3);
  assert.match(await modal.innerText(),/Csak ez az oldal.*adasrend → uj-adasrend/s);
  assert.equal(await modal.getByRole('link',{name:/Mentett előnézet/}).getAttribute('href'),'/p/uj-adasrend?preview=1&pageId=page-live');
  assert.equal(await modal.getByRole('link',{name:/Éles változat/}).getAttribute('href'),'/p/adasrend');
  assert.equal(await modal.getByRole('button',{name:/Közzététel|Visszaállítás/}).count(),0);
  assert.equal(await modal.getByRole('button',{name:'Kiadás folytatása a Visual Editorban'}).isEnabled(),true);
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Kiadás áttekintése: Adásrend');
 }
 await page.getByRole('button',{name:'Kiadás áttekintése: Rólam',exact:true}).click();
 assert.match(await modal.innerText(),/Még nincs közzétéve/);assert.equal(await modal.getByRole('link',{name:/Éles változat/}).count(),0);
 await modal.getByRole('button',{name:'Vissza a listához'}).click();
 assert.equal(pageWrites.length,0);assert.equal(requests.filter(([method])=>method!=='GET').length,0);assert.deepEqual(errors,[]);
});
