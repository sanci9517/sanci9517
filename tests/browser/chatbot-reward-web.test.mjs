import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const script=await readFile(new URL('../../public/assets/admin-chatbot-reward-web.js',import.meta.url),'utf8');
test('reward web mobile no-code explicit revision consent, separate description, revoke and two tenant isolation',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 async function fixture(tenant){
  const page=await browser.newPage({viewport:{width:375,height:812}}),calls=[],context=tenant.repeat(64),item={rewardId:'coffee',revision:4,title:tenant==='a'?'Alpha':'Beta',description:'Private detail '+tenant,cost:3,enabled:true,stock:10,remaining:8,cooldownSeconds:60,grantVersion:0,state:'hidden',showDescription:false,visible:false},publish={activationVersion:5,activationDraftRevision:8};let fail=false;
  await page.route('https://'+tenant+'.test/**',async route=>{
   const request=route.request(),u=new URL(request.url());
   if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main id="main"><section id="loyalty-rewards"></section><textarea id="draft">original</textarea></main>'});
   calls.push([u.pathname,request.method()]);if(u.pathname!=='/api/admin/community/reward-web')return route.fulfill({status:404});
   if(request.method()==='GET')return route.fulfill({json:{code:'ok',context,catalog:[item],publish}});
   const action=request.postDataJSON();assert.equal(action.confirm,true);assert.equal(action.context,context);if(fail)return route.abort('failed');
   assert.equal(action.rewardId,item.rewardId);assert.equal(action.expectedRevision,item.revision);assert.equal(action.expectedGrantVersion,item.grantVersion);
   item.grantVersion++;if(action.operation==='publish'){assert.equal(action.expectedActivationVersion,5);assert.equal(action.expectedActivationDraftRevision,8);item.state='visible';item.visible=true;item.showDescription=action.showDescription;}
   else{assert.equal(action.operation,'revoke');item.state='revoked';item.visible=false;item.showDescription=false;}
   return route.fulfill({json:{code:'ok',context,catalog:[item],publish}});
  });
  await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addScriptTag({content:script});const p=page.locator('[data-reward-web]');await p.locator('summary').click();assert.equal(calls.length,0);await p.locator('[data-load]').click();await p.locator('[data-status]').getByText(/pontos verziói/u).waitFor();return {page,p,calls,item,fail:()=>{fail=true;}};
 }
 const a=await fixture('a'),b=await fixture('b');
 await a.p.locator('[data-reward]').selectOption('coffee');assert.equal(await a.p.locator('[data-description]').isChecked(),false);
 await a.p.locator('[data-publish]').click();assert.doesNotMatch(await a.p.locator('[data-proof] pre').textContent(),/Private detail/);assert.equal(a.calls.filter(c=>c[1]==='POST').length,0);
 await a.p.locator('[data-cancel]').click();await a.p.locator('[data-description]').check();await a.p.locator('[data-publish]').click();assert.match(await a.p.locator('[data-proof] pre').textContent(),/Private detail a/);await a.p.locator('[data-confirm]').click();await a.p.getByText(/Publikus megosztás rögzítve/u).waitFor();assert.equal(a.item.showDescription,true);assert.equal(b.item.state,'hidden');
 await a.p.locator('[data-reward]').selectOption('coffee');assert.equal(await a.p.locator('[data-link]').getAttribute('href'),'/community/rewards');assert.equal(await a.p.locator('[data-link]').isVisible(),true);await a.p.locator('[data-revoke]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText(/Publikus megosztás visszavonva/u).waitFor();assert.equal(a.item.state,'revoked');
 await b.p.locator('[data-reward]').selectOption('coffee');await b.p.locator('[data-publish]').click();b.fail();await b.p.locator('[data-confirm]').click();await b.p.getByText(/végeredmény nem igazolható/u).waitFor();assert.equal(b.calls.filter(c=>c[1]==='POST').length,1);assert.equal(await b.p.locator('[data-publish]').isDisabled(),true);
 for(const f of [a,b])assert.equal(await f.page.locator('#draft').inputValue(),'original');
});
