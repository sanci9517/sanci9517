import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const script=await readFile(new URL('../../public/assets/admin-community-point-drop-chat-controls.js',import.meta.url),'utf8');
test('point drop chat controller mobile UI explicit owner/mod consent, exact draft, revoke and two tenant isolation',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 async function fixture(tenant){
  const page=await browser.newPage({viewport:{width:375,height:812}}),calls=[],controls=[],context=tenant.repeat(64),draft={dropId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',revision:4,title:tenant==='a'?'Alpha ponteső':'Beta ponteső',claimTrigger:'ponteso',amount:3,durationSeconds:120,maxClaims:8,audience:'viewer',state:'draft',bindingCurrent:true},arm={activationVersion:5,activationDraftRevision:8,prefix:'!'};let fail=false;
  await page.route('https://'+tenant+'.test/**',async route=>{
   const request=route.request(),u=new URL(request.url());
   if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main id="main"><section data-point-drop-sessions></section><textarea id="draft">original</textarea></main>'});
   calls.push([u.pathname,request.method()]);if(u.pathname==='/api/admin/community/point-drop-drafts')return route.fulfill({json:{code:'ok',context,drafts:[draft]}});
   if(u.pathname!=='/api/admin/community/point-drop-chat-controls')return route.fulfill({status:404});
   if(request.method()==='GET')return route.fulfill({json:{code:'ok',context,controls,arm}});
   const action=request.postDataJSON();assert.equal(action.confirm,true);assert.equal(action.context,context);if(fail)return route.abort('failed');
   if(action.operation==='arm'){assert.equal(action.draftId,draft.dropId);assert.equal(action.expectedDraftRevision,4);assert.equal(action.expectedActivationVersion,5);assert.equal(action.expectedActivationDraftRevision,8);assert.equal(action.expectedPrefix,'!');controls.unshift({controlId:action.controlId,draftId:action.draftId,draftRevision:4,state:'armed',startCommand:'!'+action.startTrigger,stopCommand:'!'+action.stopTrigger,moderators:action.moderators,draftCurrent:true});}
   else{assert.equal(action.operation,'revoke');controls.find(c=>c.controlId===action.controlId).state='revoked';}
   return route.fulfill({json:{code:'ok',context,controls,arm}});
  });
  await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addScriptTag({content:script});
  const p=page.locator('[data-point-drop-chat-controls]');await p.locator('summary').click();assert.equal(calls.length,0);
  await p.locator('[data-load]').click();await p.locator('[data-status]').getByText(/külön megerősítéssel/u).waitFor();return {page,p,calls,controls,draft,fail:()=>{fail=true;}};
 }
 const a=await fixture('a'),b=await fixture('b');
 await a.p.locator('[data-draft]').selectOption(a.draft.dropId);assert.equal(await a.p.locator('[data-moderators]').isChecked(),false);
 await a.p.locator('[data-start]').fill('ponteso');assert.equal(await a.p.locator('[data-arm]').isDisabled(),true);
 await a.p.locator('[data-start]').fill('dropstart');await a.p.locator('[data-stop]').fill('dropstop');await a.p.locator('[data-moderators]').check();await a.p.locator('[data-arm]').click();assert.match(await a.p.locator('[data-proof] pre').textContent(),/Alpha ponteső.*v4/su);assert.equal(a.calls.filter(c=>c[1]==='POST').length,0);
 await a.p.locator('[data-confirm]').click();await a.p.getByText(/Ponteső nem indult/u).waitFor();assert.equal(a.controls.length,1);assert.equal(a.controls[0].moderators,true);assert.equal(b.controls.length,0);
 await a.p.locator('[data-control]').selectOption(a.controls[0].controlId);await a.p.locator('[data-revoke]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText(/Chatvezérlés visszavonva/u).waitFor();assert.equal(a.controls[0].state,'revoked');
 await b.p.locator('[data-draft]').selectOption(b.draft.dropId);await b.p.locator('[data-arm]').click();b.fail();await b.p.locator('[data-confirm]').click();await b.p.getByText(/végeredmény nem igazolható/u).waitFor();assert.equal(await b.p.locator('[data-arm]').isDisabled(),true);assert.equal(b.calls.filter(c=>c[1]==='POST').length,1);
 for(const f of [a,b])assert.equal(await f.page.locator('#draft').inputValue(),'original');
});
