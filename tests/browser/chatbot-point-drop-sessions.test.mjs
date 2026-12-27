import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const script=await readFile(new URL('../../public/assets/admin-community-point-drop-sessions.js',import.meta.url),'utf8'),css=await readFile(new URL('../../public/assets/admin-community-quote-library.css',import.meta.url),'utf8');
test('managed point drop mobile launch and stop: exact owner preview, tenant isolation, no automatic launch or uncertain retry',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 async function fixture(tenant,{ready=true}={}){
  const page=await browser.newPage({viewport:{width:375,height:812}}),calls=[],sessions=new Map(),context=tenant.repeat(64),draft={dropId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',revision:4,title:tenant==='a'?'Alpha ponteső':'Beta ponteső',claimTrigger:'ponteso',amount:3,durationSeconds:120,maxClaims:20,audience:'subscriber',scheduledAtMs:null,state:'draft',bindingCurrent:true},launch=ready?{activationVersion:5,activationDraftRevision:8,prefix:'!',dailyCap:50}:null;let fail=false;
  await page.route('https://'+tenant+'.test/**',async route=>{
   const request=route.request(),u=new URL(request.url());
   if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main id="main"><section data-point-drop-drafts></section><textarea id="draft">original</textarea></main><style>'+css+'</style>'});
   calls.push([u.pathname,request.method()]);if(u.pathname==='/api/admin/community/point-drop-drafts')return route.fulfill({json:{code:'ok',context,drafts:[draft]}});
   if(u.pathname!=='/api/admin/community/point-drop-sessions')return route.fulfill({status:404});
   if(request.method()==='GET')return route.fulfill({json:{code:'ok',context,sessions:[...sessions.values()],launch,overlayReady:ready,publicReady:ready}});
   const action=request.postDataJSON();assert.equal(action.confirm,true);assert.equal(action.context,context);if(fail)return route.abort('failed');
   let session;
   if(action.operation==='launch'){assert.equal(action.draftId,draft.dropId);assert.equal(action.expectedDraftRevision,4);assert.equal(action.expectedActivationVersion,5);assert.equal(action.expectedActivationDraftRevision,8);assert.equal(action.expectedPrefix,'!');const startsAtMs=Date.now();session={sessionId:action.sessionId,draftId:draft.dropId,draftRevision:4,revision:1,state:'open',overlayState:'hidden',publicState:'hidden',title:draft.title,command:'!ponteso',amount:draft.amount,maxClaims:draft.maxClaims,audience:draft.audience,claimed:0,startsAtMs,endsAtMs:startsAtMs+120000};}
   else if(['showOverlay','hideOverlay'].includes(action.operation)){const old=sessions.get(action.sessionId);assert.equal(action.expectedSessionRevision,old.revision);session={...old,overlayState:action.operation==='showOverlay'?'visible':'revoked'};}
   else if(['showPublic','hidePublic'].includes(action.operation)){const old=sessions.get(action.sessionId);assert.equal(action.expectedSessionRevision,old.revision);session={...old,publicState:action.operation==='showPublic'?'visible':'revoked'};}
   else{assert.equal(action.operation,'stop');assert.equal(action.expectedSessionRevision,1);const old=sessions.get(action.sessionId);session={...old,revision:2,state:'stopped'};}
   sessions.set(session.sessionId,session);return route.fulfill({json:{code:'ok',context,session}});
  });
  await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addScriptTag({content:script});
  const p=page.locator('[data-point-drop-sessions]');await p.locator('summary').click();assert.equal(calls.length,0);
  await p.locator('[data-load]').click();await p.locator('[data-status]').getByText(ready?/Ellenőrzött állapot/u:/nem indítható/u).waitFor();return {page,p,calls,sessions,draft,fail:()=>{fail=true;}};
 }
 const a=await fixture('a'),b=await fixture('b'),d=await fixture('d',{ready:false});
 await d.p.locator('[data-draft]').selectOption(d.draft.dropId);assert.equal(await d.p.locator('[data-launch]').isDisabled(),true);
 await a.p.locator('[data-draft]').selectOption(a.draft.dropId);await a.p.locator('[data-launch]').click();assert.match(await a.p.locator('[data-proof] pre').textContent(),/Alpha ponteső · v4/);assert.equal(a.calls.filter(x=>x[1]==='POST').length,0);
 await a.p.locator('[data-cancel]').click();assert.equal(await a.p.locator('[data-confirm]').isVisible(),false);await a.p.locator('[data-launch]').click();await a.p.locator('[data-confirm]').click();
 await a.p.getByText(/Indítás rögzítve/u).waitFor();assert.equal(a.sessions.size,1);assert.equal(b.sessions.size,0);assert.equal(await a.p.locator('[data-launch]').isDisabled(),true);
 const id=[...a.sessions.keys()][0];await a.p.locator('[data-session]').selectOption(id);await a.p.locator('[data-show-overlay]').click();assert.match(await a.p.locator('[data-proof] pre').textContent(),/OBS kijelzés engedélyezése/u);assert.equal(a.calls.filter(x=>x[1]==='POST').length,1);await a.p.locator('[data-confirm]').click();await a.p.getByText(/OBS kijelzés engedélyezve/u).waitFor();assert.equal(a.sessions.get(id).overlayState,'visible');await a.p.locator('[data-hide-overlay]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText(/OBS kijelzés visszavonva/u).waitFor();assert.equal(a.sessions.get(id).overlayState,'revoked');assert.equal(await a.p.locator('[data-show-overlay]').isDisabled(),true);assert.equal(await a.p.locator('[data-public-link]').isVisible(),false);await a.p.locator('[data-show-public]').click();assert.match(await a.p.locator('[data-proof] pre').textContent(),/Publikus pontesőállapot engedélyezése/u);assert.equal(a.calls.filter(x=>x[1]==='POST').length,3);await a.p.locator('[data-confirm]').click();await a.p.getByText(/Publikus pontesőállapot engedélyezve/u).waitFor();assert.equal(a.sessions.get(id).publicState,'visible');assert.equal(a.sessions.get(id).overlayState,'revoked');assert.equal(await a.p.locator('[data-public-link]').getAttribute('href'),'/community/point-drop');assert.equal(await a.p.locator('[data-public-link]').isVisible(),true);await a.p.locator('[data-hide-public]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText(/Publikus pontesőállapot visszavonva/u).waitFor();assert.equal(a.sessions.get(id).publicState,'revoked');assert.equal(await a.p.locator('[data-public-link]').isVisible(),false);await a.p.locator('[data-stop]').click();assert.match(await a.p.locator('[data-proof] pre').textContent(),/már jóváírt pontok változatlanok/u);
 await a.p.locator('[data-confirm]').click();await a.p.getByText(/Ponteső leállítva/u).waitFor();assert.equal(a.sessions.get(id).state,'stopped');assert.equal(a.calls.filter(x=>x[1]==='POST').length,6);
 await b.p.locator('[data-draft]').selectOption(b.draft.dropId);await b.p.locator('[data-launch]').click();b.fail();await b.p.locator('[data-confirm]').click();await b.p.getByText(/végeredmény nem igazolható/u).waitFor();assert.equal(await b.p.locator('[data-launch]').isDisabled(),true);assert.equal(b.calls.filter(x=>x[1]==='POST').length,1);
 for(const f of [a,b,d]){assert.equal(await f.page.locator('#draft').inputValue(),'original');assert.equal(await f.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);}
});
