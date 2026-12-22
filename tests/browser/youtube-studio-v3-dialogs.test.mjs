import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const root=new URL('../../public/',import.meta.url);
test('YouTube V3 native authoring dialogs preserve explicit consent and isolate two creator accounts',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 async function fixture(letter,canEdit){
  const origin='https://youtube-'+letter.toLowerCase()+'.test',id='UC'+letter.repeat(22),writes=[],errors=[],items=[];
  const videos=[{id:'abcdefghijk',etag:'video-'+letter,snippet:{title:'Árnyék '+letter,description:'Own video '+letter},status:{privacyStatus:'private',embeddable:true},statistics:{viewCount:'10'}},{id:'lmnopqrstuv',etag:'other-'+letter,snippet:{title:'Nyilvános '+letter},status:{privacyStatus:'public'},statistics:{viewCount:'20'}}];
  const page=await browser.newPage({viewport:{width:320,height:680}});
  page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());assert.equal(u.origin,origin);
   if(u.pathname==='/api/integrations/youtube/studio'){
    assert.equal(req.method()==='POST'||req.method()==='GET',true);
    if(req.method()==='POST'){assert.equal(canEdit,true);const body=req.postDataJSON();assert.equal(body.confirmed,true);assert.equal(body.expectedChannelId,id);writes.push(body);if(body.kind==='playlist-create'){items.push({id:'playlist-local',snippet:{title:body.patch.title},status:{privacyStatus:body.patch.privacyStatus},contentDetails:{itemCount:0}});}if(body.kind==='video'){const v=videos.find(v=>v.id===body.videoId);assert.ok(v);assert.equal(body.expectedEtag,v.etag);Object.assign(v.snippet,body.patch);}return route.fulfill({json:{ok:true,data:{accepted:true}}});}
    const kind=u.searchParams.get('kind');const data=kind==='channel'?{channel:{id,etag:'channel-'+letter,snippet:{title:'Creator '+letter},brandingSettings:{channel:{description:'Private '+letter}}},canEdit}:kind==='playlists'?{items}:kind==='videos'?{items:videos}:kind==='video'?{video:videos.find(v=>v.id===u.searchParams.get('id'))}:['channel-sections','broadcasts','streams'].includes(kind)?{items:[]}:null;
    assert.ok(data,kind);return route.fulfill({json:{ok:true,data}});
   }
   const path=u.pathname==='/admin/youtube'?'admin-youtube-studio.html':u.pathname.slice(1);
   if(path==='admin-shell.js')return route.fulfill({body:'',contentType:'application/javascript'});
   if(!['admin-youtube-studio.html','admin-youtube-studio.js','admin-youtube-studio.css','admin-shell.css','assets/admin-v3-provider-workspaces.css','assets/admin-action-dialog.css'].includes(path))return route.fulfill({status:404});
   return route.fulfill({body:await readFile(new URL(path,root),'utf8'),contentType:path.endsWith('.js')?'application/javascript':path.endsWith('.css')?'text/css':'text/html'});
  });
  await page.goto(origin+'/admin/youtube');await page.locator('#channel-summary').getByText('Creator '+letter,{exact:false}).count();await page.waitForFunction(()=>!document.querySelector('#refresh').disabled);
  return {page,id,writes,errors};
 }
 const a=await fixture('A',true),b=await fixture('B',false);
 for(const f of [a,b])await f.page.getByRole('button',{name:'Lejátszási listák',exact:true}).click();
 const trigger=a.page.getByRole('button',{name:'+ Új lejátszási lista',exact:true}),denied=b.page.getByRole('button',{name:'+ Új lejátszási lista',exact:true});
 await trigger.waitFor();await denied.waitFor();assert.equal(await denied.isDisabled(),true);
 assert.equal(await a.page.locator('dialog[open]').count(),0);
 await trigger.click();const dialog=a.page.getByRole('dialog',{name:'Új lejátszási lista',exact:true});
 assert.equal(await dialog.isVisible(),true);await dialog.getByLabel('Lista címe').fill('Discarded');await a.page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
 assert.equal(a.writes.length,0);assert.equal(await trigger.evaluate(e=>document.activeElement===e),true);
 await trigger.click();assert.equal(await dialog.getByLabel('Lista címe').inputValue(),'');
 assert.equal(await dialog.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1}),true);
 await dialog.getByLabel('Lista címe').fill('A private list');await dialog.getByRole('button',{name:'Létrehozás',exact:true}).click();await a.page.getByText('A private list',{exact:true}).waitFor();await dialog.waitFor({state:'detached'});
 assert.equal(a.writes.length,1);assert.equal(a.writes[0].kind,'playlist-create');assert.equal(a.writes[0].patch.privacyStatus,'private');assert.equal(b.writes.length,0);assert.equal(await b.page.getByText('A private list',{exact:true}).count(),0);
 await a.page.getByRole('button',{name:'Megjelenés',exact:true}).click();await a.page.getByRole('button',{name:'+ Új kezdőlapi szekció',exact:true}).click();
 const sections=a.page.getByRole('dialog',{name:'Új kezdőlapi szekció',exact:true});assert.equal(await sections.isVisible(),true);await sections.getByRole('button',{name:'Mégse',exact:true}).click();await sections.waitFor({state:'detached'});assert.equal(a.writes.length,1);
 await a.page.getByRole('button',{name:'Élő adások',exact:true}).click();await a.page.getByRole('button',{name:'+ Új OBS-bemenet',exact:true}).click();const stream=a.page.getByRole('dialog',{name:'Új OBS-bemenet',exact:true});
 await stream.getByLabel('Bemenet neve').fill('Test');await stream.getByLabel('Felbontás').selectOption('1080p');await stream.getByRole('button',{name:'Új OBS-bemenet létrehozása'}).click();assert.match(await stream.getByRole('status').textContent(),/együtt válaszd/);assert.equal(a.writes.length,1);
 await a.page.keyboard.press('Escape');await stream.waitFor({state:'detached'});await a.page.getByRole('button',{name:'+ Új ütemezett adás',exact:true}).click();assert.equal(await a.page.getByRole('dialog',{name:'Új ütemezett adás',exact:true}).isVisible(),true);await a.page.keyboard.press('Escape');
 for(const f of [a,b])await f.page.getByRole('button',{name:'Videók',exact:true}).click();
 await a.page.getByLabel('Cím keresése ezen az oldalon').fill('arnyek');
 assert.equal(await a.page.locator('.youtube-video-list .row:visible').count(),1);
 await a.page.getByLabel('Láthatóság',{exact:true}).selectOption('public');
 assert.equal(await a.page.locator('.youtube-video-list .row:visible').count(),0);
 await a.page.getByLabel('Láthatóság',{exact:true}).selectOption('private');
 await a.page.locator('.youtube-video-list .row:visible').getByRole('button',{name:'Részletek'}).click();
 const edit=a.page.getByRole('button',{name:'Videó adatainak szerkesztése'});
 await edit.click();const video=a.page.getByRole('dialog',{name:'Videó adatai',exact:true});
 await video.getByLabel('Videócím').fill('Discarded video');await a.page.keyboard.press('Escape');await video.waitFor({state:'detached'});
 assert.equal(a.writes.length,1);await edit.click();assert.equal(await video.getByLabel('Videócím').inputValue(),'Árnyék A');
 await video.getByLabel('Videócím').fill('Updated A');await video.getByRole('button',{name:'Módosítások mentése'}).click();
 await a.page.locator('.youtube-video-list').getByText('Updated A',{exact:true}).waitFor();assert.equal(a.writes.length,2);
 assert.equal(a.writes[1].kind,'video');assert.deepEqual(a.writes[1].patch,{title:'Updated A'});
 await b.page.locator('.youtube-video-list .row').first().getByRole('button',{name:'Részletek'}).click();
 await b.page.getByLabel('Videócím').waitFor();assert.equal(await b.page.getByLabel('Videócím').inputValue(),'Árnyék B');assert.equal(await b.page.getByLabel('Videócím').isDisabled(),true);assert.equal(b.writes.length,0);
 assert.equal(await a.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
});

test('YouTube subscriber-publication consent is explicit, revocable and tenant-local',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 async function fixture(letter){
  const origin='https://youtube-counter-'+letter.toLowerCase()+'.test',id='UC'+letter.repeat(22),writes=[],errors=[];let enabled=false,approve=false;
  const page=await browser.newPage({viewport:{width:320,height:680}});page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>approve?d.accept():d.dismiss());
  await page.route('**/*',async route=>{const req=route.request(),u=new URL(req.url());assert.equal(u.origin,origin);
   if(u.pathname==='/api/admin/youtube-public-counter'){if(req.method()==='PUT'){const body=req.postDataJSON();assert.deepEqual(Object.keys(body).sort(),['confirm','enabled']);assert.equal(body.confirm,true);enabled=body.enabled;writes.push(body)}else assert.equal(req.method(),'GET');return route.fulfill({json:{ok:true,data:{available:true,canEnable:true,storedConsent:enabled,enabled,state:enabled?'pending':'unavailable',subscriberCount:null}}})}
   if(u.pathname==='/api/integrations/youtube/studio')return route.fulfill({json:{ok:true,data:{channel:{id,etag:'channel-'+letter,snippet:{title:'Creator '+letter},brandingSettings:{channel:{description:'Private '+letter}}},canEdit:false}}});
   const path=u.pathname==='/admin/youtube'?'admin-youtube-studio.html':u.pathname.slice(1);if(path==='admin-shell.js')return route.fulfill({body:'',contentType:'application/javascript'});
   if(!['admin-youtube-studio.html','admin-youtube-studio.js','admin-youtube-studio.css','admin-shell.css','assets/admin-v3-provider-workspaces.css','assets/admin-action-dialog.css'].includes(path))return route.fulfill({status:404});
   return route.fulfill({body:await readFile(new URL(path,root),'utf8'),contentType:path.endsWith('.js')?'application/javascript':path.endsWith('.css')?'text/css':'text/html'});
  });
  await page.goto(origin+'/admin/youtube');await page.locator('#youtube-public-counter').waitFor({state:'visible'});return {page,writes,errors,approve(){approve=true}};
 }
 const a=await fixture('A'),b=await fixture('B');assert.equal(a.writes.length,0);assert.equal(b.writes.length,0);
 await a.page.locator('#youtube-public-counter-enable').click();assert.equal(a.writes.length,0);
 a.approve();await a.page.locator('#youtube-public-counter-enable').click();await a.page.waitForFunction(()=>!document.querySelector('#youtube-public-counter-disable').disabled);assert.deepEqual(a.writes,[{enabled:true,confirm:true}]);assert.equal(b.writes.length,0);assert.equal(await b.page.locator('#youtube-public-counter-disable').isDisabled(),true);
 await a.page.locator('#youtube-public-counter-disable').click();await a.page.waitForFunction(()=>!document.querySelector('#youtube-public-counter-enable').disabled);assert.deepEqual(a.writes,[{enabled:true,confirm:true},{enabled:false,confirm:true}]);assert.equal(await a.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
});
