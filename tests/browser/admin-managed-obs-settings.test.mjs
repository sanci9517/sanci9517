import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const script=await readFile(new URL('../../public/assets/admin-managed-obs-settings.js',import.meta.url),'utf8');
const css=await readFile(new URL('../../public/assets/admin-managed-obs-settings.css',import.meta.url),'utf8');
test('managed OBS settings native mobile/desktop: private read, exact live preview, reset, stale and separate tenant',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 async function fixture(tenant,width,{active=true,enabled=true}={}){
  const page=await browser.newPage({viewport:{width,height:812}}),calls=[],posts=[];
  let version=0,stored=false,settings={sound:'off',tts:false,muted:false,volume:35,durationMs:5000,locale:'hu-HU'},fail=false;
  await page.clock.install({time:new Date()});
  const context=()=>tenant.repeat(62)+String(version).padStart(2,'0');
  await page.route('https://'+tenant+'.test/**',async route=>{
   const r=route.request(),u=new URL(r.url());
   if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main><section data-managed-o-b-s-token>Existing token control</section><textarea id="draft">original</textarea></main>'});
   assert.equal(u.pathname,'/api/admin/chatbot/managed-obs-settings');assert.equal(u.search,'');calls.push(r.method());
   if(r.method()==='GET')return enabled?route.fulfill({json:{code:'ok',context:context(),settings,stored,canSave:active}}):route.fulfill({status:503,json:{code:'disabled'}});
   const body=r.postDataJSON();posts.push(body);assert.equal(body.confirm,true);assert.equal(body.context,context());
   if(fail)return route.fulfill({status:409});
   settings=body.settings;version++;stored=true;return route.fulfill({json:{code:'accepted',context:context(),settings,stored,canSave:active}});
  });
  await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addStyleTag({content:css});await page.addScriptTag({content:script});const p=page.locator('[data-managed-o-b-s-presentation]');await p.locator('summary').click();return {page,p,calls,posts,fail:()=>{fail=true;}};
 }
 const a=await fixture('a',375),b=await fixture('b',900),c=await fixture('c',375,{active:false}),d=await fixture('d',375,{enabled:false});
 for(const f of [a,b,c,d])assert.deepEqual(f.calls,[]);
 await a.p.locator('[data-load]').click();await a.p.getByText('A saját OBS-beállítások ellenőrizve.').waitFor();
 assert.equal(await a.p.locator('[data-preview]').isDisabled(),true);
 await a.p.locator('[data-sound]').selectOption('chime');await a.p.locator('[data-tts]').check();await a.p.locator('[data-volume]').fill('20');await a.p.locator('[data-duration]').fill('3.25');await a.p.locator('[data-locale]').selectOption('en-US');
 await a.p.locator('[data-preview]').click();assert.match(await a.p.locator('[data-proof] pre').textContent(),/élő OBS-forrás.*\nHang: jelzőhang/u);assert.deepEqual(a.calls,['GET']);
 await a.p.locator('[data-muted]').check();assert.equal(await a.p.locator('[data-confirm]').isVisible(),false);await a.p.locator('[data-preview]').click();await a.p.locator('[data-confirm]').click();
 await a.p.getByText('A saját OBS-beállítások ellenőrzötten mentve.').waitFor();assert.deepEqual(a.posts[0].settings,{sound:'chime',tts:true,muted:true,volume:20,durationMs:3250,locale:'en-US'});assert.deepEqual(b.calls,[]);
 await a.p.locator('[data-volume]').fill('10');await a.p.locator('[data-reset]').click();assert.equal(await a.p.locator('[data-volume]').inputValue(),'20');assert.equal(await a.p.locator('[data-preview]').isDisabled(),true);
 await a.p.locator('[data-volume]').fill('101');assert.equal(await a.p.locator('[data-preview]').isDisabled(),true);await a.p.locator('[data-volume]').fill('25');
 await a.p.locator('[data-preview]').click();a.fail();await a.p.locator('[data-confirm]').click();await a.p.getByText(/nem igazolható/u).waitFor();assert.equal(await a.p.locator('[data-preview]').isDisabled(),true);assert.equal(a.posts.length,2);
 await a.page.clock.runFor(60000);assert.equal(a.posts.length,2);
 await b.p.locator('[data-load]').click();await b.p.getByText('A saját OBS-beállítások ellenőrizve.').waitFor();assert.equal(await b.p.locator('[data-volume]').inputValue(),'35');await b.p.locator('[data-volume]').fill('15');await b.p.locator('[data-preview]').click();await b.page.clock.runFor(16000);assert.equal(await b.p.locator('[data-confirm]').isVisible(),false);assert.equal(b.posts.length,0);
 await c.p.locator('[data-load]').click();await c.p.getByText(/csak olvasható/u).waitFor();assert.equal(await c.p.locator('[data-volume]').isDisabled(),true);
 await d.p.locator('[data-load]').click();await d.p.getByText(/még nincs engedélyezve/u).waitFor();assert.equal(await d.p.locator('[data-preview]').isDisabled(),true);
 for(const f of [a,b,c,d]){assert.equal(await f.page.locator('#draft').inputValue(),'original');assert.ok(await f.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
});

test('managed OBS silent test native mobile/desktop: no background send, explicit confirmation and stale/uncertain fence',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 const source=await readFile(new URL('../../public/assets/admin-managed-obs-test.js',import.meta.url),'utf8');
 async function fixture(tenant,width,enabled=true){
  const page=await browser.newPage({viewport:{width,height:812}}),calls=[],posts=[];let fail=false;
  await page.clock.install({time:new Date()});
  await page.route('https://'+tenant+'.test/**',async route=>{
   const r=route.request(),u=new URL(r.url());if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main><section data-managed-o-b-s-presentation>Existing OBS</section><textarea id="draft">original</textarea></main>'});
   if(u.pathname==='/api/admin/chatbot/managed-obs-test-receipt'){calls.push('RECEIPT');assert.equal(r.method(),'GET');return route.fulfill({json:{code:'ok',state:'reported'}});}
   assert.equal(u.pathname,'/api/admin/chatbot/managed-obs-test');assert.equal(u.search,'');calls.push(r.method());
   if(r.method()==='GET')return enabled?route.fulfill({json:{code:'ok',context:tenant.repeat(64),validUntilMs:Date.now()+30000,canTest:true}}):route.fulfill({status:503,json:{code:'disabled'}});
   posts.push(r.postDataJSON());return fail?route.fulfill({status:409,json:{code:'uncertain'}}):route.fulfill({json:{code:'accepted'}});
  });
  await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addScriptTag({content:source});const p=page.locator('[data-managed-o-b-s-test]');await p.locator('summary').click();return {page,p,calls,posts,fail:()=>fail=true};
 }
 const a=await fixture('a',375),b=await fixture('b',900),c=await fixture('c',375,false);
 for(const f of [a,b,c])assert.deepEqual(f.calls,[]);
 await a.p.locator('[data-load]').click();await a.p.getByText('Az aktuális saját OBS-forrás ellenőrizve.').waitFor();
 await a.p.locator('[data-preview]').click();assert.equal(await a.p.locator('[data-proof]').isVisible(),true);assert.deepEqual(a.calls,['GET']);await a.p.locator('[data-cancel]').click();assert.equal(await a.p.locator('[data-proof]').isVisible(),false);
 await a.p.locator('[data-preview]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText(/jelzés rögzítve/u).waitFor();assert.deepEqual(a.posts,[{confirm:true,context:'a'.repeat(64)}]);assert.deepEqual(b.calls,[]);
 await a.p.locator('[data-receipt]').click();await a.p.getByText(/böngészőforrás megjelenést jelentett/u).waitFor();assert.equal(a.calls.at(-1),'RECEIPT');assert.equal(a.posts.length,1);
 await a.p.locator('[data-load]').click();await a.p.getByText('Az aktuális saját OBS-forrás ellenőrizve.').waitFor();await a.p.locator('[data-preview]').click();await a.page.clock.runFor(13000);assert.equal(await a.p.locator('[data-proof]').isVisible(),false);assert.equal(a.posts.length,1);
 await b.p.locator('[data-load]').click();await b.p.getByText('Az aktuális saját OBS-forrás ellenőrizve.').waitFor();await b.p.locator('[data-preview]').click();b.fail();await b.p.locator('[data-confirm]').click();await b.p.getByText(/nem igazolható/u).waitFor();await b.page.clock.runFor(60000);assert.deepEqual(b.posts,[{confirm:true,context:'b'.repeat(64)}]);
 await c.p.locator('[data-load]').click();await c.p.getByText(/még nincs engedélyezve/u).waitFor();assert.equal(await c.p.locator('[data-preview]').isDisabled(),true);
 for(const f of [a,b,c])assert.equal(await f.page.locator('#draft').inputValue(),'original');
});

test('managed OBS visual no-code preset mobile/desktop: local preview only, own explicit confirm, stale/peer isolation',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 const source=await readFile(new URL('../../public/assets/admin-managed-obs-visual.js',import.meta.url),'utf8'),styles=await readFile(new URL('../../public/assets/chatbot-overlay-visual.css',import.meta.url),'utf8');
 async function fixture(tenant,width,canSave=true){
  const page=await browser.newPage({viewport:{width,height:812}}),calls=[],posts=[];let current='original',version=0,stored=false,fail=false;
  await page.clock.install({time:new Date()});
  const context=()=>tenant.repeat(62)+String(version).padStart(2,'0');
  await page.route('https://'+tenant+'.test/**',async route=>{
   const r=route.request(),u=new URL(r.url());if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main><section data-managed-o-b-s-presentation>Existing OBS</section><textarea id="draft">original</textarea></main>'});
   assert.equal(u.pathname,'/api/admin/chatbot/managed-obs-visual');calls.push(r.method());
   if(r.method()==='GET')return route.fulfill({json:{code:'ok',context:context(),preset:current,stored,active:stored,canSave}});
   const d=r.postDataJSON();posts.push(d);assert.equal(d.confirm,true);assert.equal(d.context,context());
   if(fail)return route.fulfill({status:409});current=d.preset;version++;stored=true;
   return route.fulfill({json:{code:'accepted',context:context(),preset:current,stored,active:true,canSave}});
  });
  await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addStyleTag({content:styles});await page.addScriptTag({content:source});const panel=page.locator('[data-managed-o-b-s-visual]');await panel.locator('summary').click();return {page,panel,calls,posts,fail:()=>{fail=true;}};
 }
 const a=await fixture('a',375),b=await fixture('b',900),c=await fixture('c',375,false);
 for(const f of [a,b,c])assert.deepEqual(f.calls,[]);
 await a.panel.locator('[data-load]').click();await a.panel.getByText('A saját megjelenés ellenőrizve.').waitFor();
 await a.panel.locator('[data-preset]').selectOption('compact-contrast');assert.equal(await a.panel.locator('[data-managed-obs-visual-preview]').getAttribute('data-visual-preset'),'compact-contrast');assert.deepEqual(a.calls,['GET']);
 await a.panel.locator('[data-preview]').click();assert.match(await a.panel.locator('[data-proof] pre').textContent(),/Kompakt/);assert.deepEqual(a.calls,['GET']);
 await a.panel.locator('[data-preset]').selectOption('large-contrast');assert.equal(await a.panel.locator('[data-confirm]').isVisible(),false);await a.panel.locator('[data-preview]').click();await a.panel.locator('[data-confirm]').click();
 await a.panel.getByText('A saját megjelenés ellenőrzötten mentve.').waitFor();assert.deepEqual(a.posts.map(x=>x.preset),['large-contrast']);assert.deepEqual(b.calls,[]);
 await a.panel.locator('[data-preset]').selectOption('original');await a.panel.locator('[data-reset]').click();assert.equal(await a.panel.locator('[data-preset]').inputValue(),'large-contrast');
 await a.panel.locator('[data-preset]').selectOption('original');await a.panel.locator('[data-preview]').click();a.fail();await a.panel.locator('[data-confirm]').click();await a.panel.getByText(/nem igazolható/u).waitFor();await a.page.clock.runFor(60000);assert.equal(a.posts.length,2);
 await b.panel.locator('[data-load]').click();await b.panel.getByText('A saját megjelenés ellenőrizve.').waitFor();assert.equal(await b.panel.locator('[data-preset]').inputValue(),'original');
 await b.panel.locator('[data-preset]').selectOption('compact-contrast');await b.panel.locator('[data-preview]').click();await b.page.clock.runFor(16000);assert.equal(await b.panel.locator('[data-confirm]').isVisible(),false);assert.equal(b.posts.length,0);
 await c.panel.locator('[data-load]').click();await c.panel.getByText(/csak olvasható/u).waitFor();assert.equal(await c.panel.locator('[data-preset]').isDisabled(),true);
 for(const f of [a,b,c]){assert.equal(await f.page.locator('#draft').inputValue(),'original');assert.ok(await f.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
});
