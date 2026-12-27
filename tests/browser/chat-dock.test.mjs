import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const script=await readFile(new URL('../../public/assets/admin-chat-dock.js',import.meta.url),'utf8');
const css=await readFile(new URL('../../public/assets/admin-chat-dock.css',import.meta.url),'utf8');
const routeSource=await readFile(new URL('../../src/routes/admin/chat-dock.ts',import.meta.url),'utf8');
const html=routeSource.match(/const PAGE=`([\s\S]+)`;/u)[1];
test('native chat dock mobile and desktop: explicit connection, own Twitch frame, local recheck, stale close, no outbound mutation',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 async function fixture(tenant,width){
  const page=await browser.newPage({viewport:{width,height:812}}),calls=[],frames=[];let mode='connected',login='creator'+tenant,context=tenant.repeat(64),pause=null;
  await page.clock.install({time:new Date()});
  await page.route('https://'+tenant+'.test/**',async route=>{
   const r=route.request(),u=new URL(r.url());
   if(u.pathname==='/admin/chat-dock')return route.fulfill({contentType:'text/html',body:html});
   if(u.pathname==='/assets/admin-chat-dock.css')return route.fulfill({contentType:'text/css',body:css});
   if(u.pathname==='/assets/admin-chat-dock.js')return route.fulfill({contentType:'text/javascript',body:script});
   assert.equal(u.pathname,'/api/admin/chatbot/chat-dock');assert.equal(u.search,'');assert.equal(r.method(),'GET');calls.push(r.method());
   if(pause)await pause;
   if(mode==='denied')return route.fulfill({status:403});
   if(mode==='offline')return route.fulfill({json:{state:'not_connected'}});
   return route.fulfill({json:{state:'connected',platform:'twitch',login,context}});
  });
  await page.route('https://www.twitch.tv/**',async route=>{frames.push(route.request().url());return route.fulfill({contentType:'text/html',body:'<p>Isolated official Twitch frame fixture</p>'});});
  await page.goto('https://'+tenant+'.test/admin/chat-dock');await page.locator('[data-open]').waitFor();
  assert.deepEqual(calls,[]);assert.deepEqual(frames,[]);assert.equal(await page.locator('iframe').count(),0);
  return {page,calls,frames,revoke:()=>{mode='denied';},offline:()=>{mode='offline';},change:()=>{context='f'.repeat(64);login='renamed'+tenant;},invalid:()=>{login='../other';},defer:()=>{let resolve;pause=new Promise(r=>resolve=r);return ()=>{resolve();pause=null;};}};
 }
 const a=await fixture('a',375),b=await fixture('b',1280);
 for(const f of [a,b]){
  await f.page.locator('[data-open]').click();await f.page.locator('iframe').waitFor();
  assert.equal(f.calls.length,1);const iframe=await f.page.locator('iframe').getAttribute('src');assert.equal(new URL(iframe).origin,'https://www.twitch.tv');assert.equal(new URL(iframe).searchParams.get('parent'),new URL(f.page.url()).hostname);assert.match(iframe,/darkpopout$/u);
  assert.equal(await f.page.locator('iframe').getAttribute('referrerpolicy'),'origin');
  assert.ok(await f.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.equal(await f.page.locator('[data-popout]').isVisible(),true);assert.equal(new URL(await f.page.locator('[data-popout]').getAttribute('href')).origin,'https://www.twitch.tv');
 }
 assert.match(await a.page.locator('iframe').getAttribute('src'),/\/creatora\/chat/);assert.match(await b.page.locator('iframe').getAttribute('src'),/\/creatorb\/chat/);
 await a.page.clock.runFor(20050);await a.page.waitForFunction(()=>document.querySelector('[data-status]').textContent.includes('creatora'));assert.equal(a.calls.length,2);assert.equal(a.frames.length,1);
 a.change();await a.page.clock.runFor(20500);await a.page.locator('[data-status]').getByText(/megváltozott/u).waitFor();assert.equal(await a.page.locator('iframe').count(),0);assert.equal(await a.page.locator('[data-popout]').isVisible(),false);assert.equal(await b.page.locator('iframe').count(),1);
 await a.page.locator('[data-open]').click();await a.page.locator('iframe').waitFor();assert.match(await a.page.locator('iframe').getAttribute('src'),/\/renameda\/chat/);
 b.revoke();await b.page.clock.runFor(20500);await b.page.locator('[data-status]').getByText(/nem ellenőrizhető/u).waitFor();assert.equal(await b.page.locator('iframe').count(),0);assert.equal(await a.page.locator('iframe').count(),1);
 await a.page.locator('[data-close]').click();assert.equal(await a.page.locator('iframe').count(),0);const n=a.calls.length;await a.page.clock.runFor(60000);assert.equal(a.calls.length,n);
 a.invalid();await a.page.locator('[data-open]').click();await a.page.locator('[data-status]').getByText(/nem ellenőrizhető/u).waitFor();assert.equal(await a.page.locator('iframe').count(),0);
 a.offline();await a.page.locator('[data-open]').click();await a.page.locator('[data-status]').getByText(/Nincs jelenleg/u).waitFor();assert.equal(await a.page.locator('iframe').count(),0);
 const c=await fixture('c',375),release=c.defer();
 await c.page.locator('[data-open]').click();await c.page.waitForFunction(()=>document.querySelector('[data-close]').disabled===false);
 await c.page.locator('[data-close]').click();release();await c.page.clock.runFor(27000);assert.equal(await c.page.locator('iframe').count(),0);assert.equal(await c.page.locator('[data-popout]').isVisible(),false);assert.equal(c.frames.length,0);
 await c.page.locator('[data-open]').click();await c.page.locator('iframe').waitFor();
 const releaseRenewal=c.defer();await c.page.clock.runFor(26000);releaseRenewal();await c.page.locator('[data-status]').getByText(/lejárt/u).waitFor();assert.equal(await c.page.locator('iframe').count(),0);

});
