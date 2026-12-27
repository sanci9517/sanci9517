import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const script=await readFile(new URL('../../public/assets/admin-managed-obs-token.js',import.meta.url),'utf8');
test('managed OBS token private native mobile UI: explicit scoped confirmation, one-time local URL, stale clearing, no background issue',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 async function fixture(tenant){
  const page=await browser.newPage({viewport:{width:375,height:812}}),calls=[],posts=[];let version=0,state='absent',pending=false,fail=false,disabled=false,foreign=false,expires=null;
  await page.clock.install({time:new Date()});
  const context=()=>tenant.repeat(62)+String(version).padStart(2,'0');
  await page.route('https://'+tenant+'.test/**',async route=>{
   const r=route.request(),u=new URL(r.url());
   if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main><section data-subathon-clock>Existing clock</section><textarea id="draft">original</textarea></main>'});
   assert.equal(u.pathname,'/api/admin/chatbot/managed-obs-token');assert.equal(u.search,'');calls.push(r.method());
   if(r.method()==='GET'&&disabled)return route.fulfill({status:503,json:{code:'disabled'}});
   if(r.method()==='GET')return route.fulfill({json:{code:'ok',state,context:context(),expiresAtMs:expires,pending,canIssue:!pending&&state!=='active',canRotate:!pending&&state==='active',canRevoke:state==='active'}});
   const body=r.postDataJSON();posts.push(body);assert.equal(body.confirm,true);assert.equal(body.context,context());
   if(fail)return route.fulfill({status:409});
   version++;state=body.action==='revoke'?'revoked':'active';if(state==='revoked')return route.fulfill({json:{code:'accepted',state}});
   expires=Date.now()+body.ttlSeconds*1000;return route.fulfill({json:{code:'accepted',state,url:(foreign?'https://other.invalid':u.origin)+'/overlay/chatbot#cbov1_'+tenant.repeat(62)+String(version).padStart(2,'0'),expiresAtMs:expires}});
  });
  await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addScriptTag({content:script});const p=page.locator('[data-managed-o-b-s-token]');await p.locator('summary').click();return {page,p,calls,posts,pending:()=>{pending=true;},clearPending:()=>{pending=false;},fail:()=>{fail=true;},disable:()=>{disabled=true;},foreign:()=>{foreign=true;}};
 }
 const a=await fixture('a'),b=await fixture('b');assert.deepEqual(a.calls,[]);assert.deepEqual(b.calls,[]);
 await a.p.locator('[data-load]').click();await a.p.getByText('A saját kapcsolat ellenőrizve.').waitFor();
 await a.p.locator('[data-issue]').click();assert.deepEqual(a.calls,['GET']);await a.p.locator('[data-ttl]').selectOption('3600');assert.equal(await a.p.locator('[data-confirm]').isVisible(),false);
 await a.p.locator('[data-issue]').click();await a.p.locator('[data-confirm]').click();await a.p.locator('[data-secret]').waitFor();assert.equal(a.posts[0].ttlSeconds,3600);assert.match(await a.p.locator('[data-url]').inputValue(),/^https:\/\/a.test\/overlay\/chatbot#cbov1_/);assert.deepEqual(b.calls,[]);
 await a.page.clock.runFor(61000);assert.equal(await a.p.locator('[data-secret]').isVisible(),false);assert.equal(await a.p.locator('[data-url]').inputValue(),'');
 a.pending();await a.p.locator('[data-load]').click();await a.p.getByText('A saját kapcsolat ellenőrizve.').waitFor();assert.equal(await a.p.locator('[data-rotate]').isDisabled(),true);assert.equal(await a.p.locator('[data-revoke]').isDisabled(),false);
 a.clearPending();await a.p.locator('[data-load]').click();await a.p.getByText('A saját kapcsolat ellenőrizve.').waitFor();await a.p.locator('[data-rotate]').click();assert.match(await a.p.locator('[data-proof] pre').textContent(),/régi|meglévő/iu);a.fail();await a.p.locator('[data-confirm]').click();await a.p.getByText(/nem igazolható/u).waitFor();assert.equal(await a.p.locator('[data-url]').inputValue(),'');assert.equal(a.posts.length,2);
 await a.page.clock.runFor(60000);assert.equal(a.posts.length,2);
 b.disable();await b.p.locator('[data-load]').click();await b.p.getByText(/még nincs engedélyezve/u).waitFor();assert.equal(await b.p.locator('[data-issue]').isDisabled(),true);assert.deepEqual(b.posts,[]);
 const c=await fixture('c');await c.p.locator('[data-load]').click();await c.p.getByText('A saját kapcsolat ellenőrizve.').waitFor();await c.p.locator('[data-issue]').click();await c.p.locator('[data-confirm]').click();await c.p.locator('[data-secret]').waitFor();await c.page.evaluate(()=>document.dispatchEvent(new Event('chatbot-workspace-invalidated')));assert.equal(await c.p.locator('[data-url]').inputValue(),'');
 const d=await fixture('d');d.foreign();await d.p.locator('[data-load]').click();await d.p.getByText('A saját kapcsolat ellenőrizve.').waitFor();await d.p.locator('[data-issue]').click();await d.p.locator('[data-confirm]').click();await d.p.getByText(/nem igazolható/u).waitFor();assert.equal(await d.p.locator('[data-url]').inputValue(),'');

 for(const f of [a,b]){assert.equal(await f.page.locator('#draft').inputValue(),'original');assert.ok(await f.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
});
