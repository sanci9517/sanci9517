import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const script=await readFile(new URL('../../public/assets/admin-chatbot-reward-cover.js',import.meta.url),'utf8');
test('mobile reward cover admin separate published revision and own rights-cleared asset, exact preview and revoke',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 async function fixture(tenant){
  const page=await browser.newPage({viewport:{width:375,height:812}}),calls=[],context=tenant.repeat(64),media={assetId:tenant.repeat(8)+'-aaaa-aaaa-aaaa-aaaaaaaaaaaa',name:tenant==='a'?'Alpha image':'Beta image',mime:'image/png',size:1024,rights:'granted',expiresOn:'2027-01-01'},item={rewardId:'coffee',revision:4,grantVersion:2,title:tenant==='a'?'Alpha':'Beta',state:'visible',coverVersion:0,coverState:'none',assetId:null},bind={activationVersion:5,activationDraftRevision:8};let fail=false;
  await page.route('https://'+tenant+'.test/**',async route=>{
   const request=route.request(),u=new URL(request.url());
   if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main id="main"><section data-reward-web></section><textarea id="draft">original</textarea></main>'});
   calls.push([u.pathname,request.method()]);if(u.pathname!=='/api/admin/community/reward-web-cover')return route.fulfill({status:404});
   if(request.method()==='GET')return route.fulfill({json:{code:'ok',context,catalog:[item],media:[media],bind}});
   const action=request.postDataJSON();assert.equal(action.confirm,true);assert.equal(action.context,context);if(fail)return route.abort('failed');
   assert.equal(action.rewardId,item.rewardId);assert.equal(action.expectedRevision,item.revision);assert.equal(action.expectedGrantVersion,item.grantVersion);assert.equal(action.expectedCoverVersion,item.coverVersion);
   item.coverVersion++;if(action.operation==='bind'){assert.equal(action.expectedActivationVersion,5);assert.equal(action.expectedActivationDraftRevision,8);assert.equal(action.assetId,media.assetId);item.coverState='bound';item.assetId=action.assetId;}
   else{assert.equal(action.operation,'revoke');item.coverState='revoked';}
   return route.fulfill({json:{code:'ok',context,catalog:[item],media:[media],bind}});
  });
  await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addScriptTag({content:script});const p=page.locator('[data-reward-cover]');await p.locator('summary').click();assert.equal(calls.length,0);await p.locator('[data-load]').click();await p.locator('[data-status]').getByText(/jogtisztázott képek/u).waitFor();return {page,p,calls,item,media,fail:()=>{fail=true;}};
 }
 const a=await fixture('a'),b=await fixture('b');
 await a.p.locator('[data-reward]').selectOption('coffee');assert.equal(await a.p.locator('[data-bind]').isDisabled(),true);
 assert.equal(await a.p.locator('option[value="'+b.media.assetId+'"]').count(),0);
 await a.p.locator('[data-asset]').selectOption(a.media.assetId);await a.p.locator('[data-bind]').click();assert.match(await a.p.locator('[data-proof] pre').textContent(),/Alpha image.*engedélyezett/su);assert.equal(a.calls.filter(c=>c[1]==='POST').length,0);
 await a.p.locator('[data-confirm]').click();await a.p.getByText('Borítókép rögzítve.').waitFor();assert.equal(a.item.coverState,'bound');assert.equal(b.item.coverState,'none');
 await a.p.locator('[data-reward]').selectOption('coffee');await a.p.locator('[data-revoke]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText('Borítókép visszavonva.',{exact:true}).waitFor();assert.equal(a.item.coverState,'revoked');
 await b.p.locator('[data-reward]').selectOption('coffee');await b.p.locator('[data-asset]').selectOption(b.media.assetId);await b.p.locator('[data-bind]').click();b.fail();await b.p.locator('[data-confirm]').click();await b.p.getByText(/végeredmény nem igazolható/u).waitFor();assert.equal(b.calls.filter(c=>c[1]==='POST').length,1);assert.equal(await b.p.locator('[data-bind]').isDisabled(),true);
 for(const f of [a,b])assert.equal(await f.page.locator('#draft').inputValue(),'original');
});
