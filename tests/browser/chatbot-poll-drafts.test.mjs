import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const shared=await readFile(new URL('../../public/assets/admin-community-game-drafts.js',import.meta.url),'utf8');
const script=await readFile(new URL('../../public/assets/admin-community-poll-drafts.js',import.meta.url),'utf8'),css=await readFile(new URL('../../public/assets/admin-community-quote-library.css',import.meta.url),'utf8');
test('private free poll mobile authoring: exact confirmation, two Creator shells and no live or reward effects',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 async function fixture(tenant,{disabled=false}={}){
  const page=await browser.newPage({viewport:{width:375,height:812}}),calls=[],rows=new Map(),context=tenant.repeat(64);let fail=false,delayStart=null,delayRelease=null;
  await page.route('https://'+tenant+'.test/**',async route=>{
   const request=route.request(),u=new URL(request.url());
   if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main id="main"><div id="'+(tenant==='a'?'commands':'tenant-command-list')+'"></div><textarea id="draft">original</textarea></main><style>'+css+'</style>'});
   if(u.pathname!=='/api/admin/community/poll-drafts')return route.fulfill({status:404});
   calls.push(request.method());if(disabled)return route.fulfill({status:503,json:{code:'disabled'}});
   if(request.method()==='GET')return route.fulfill({json:{code:'ok',context,sampledAt:Date.now(),drafts:[...rows.values()].sort((a,b)=>b.updatedAtMs-a.updatedAtMs||(a.pollId<b.pollId?-1:1))}});
   const action=request.postDataJSON();assert.equal(action.confirm,true);assert.equal(action.context,context);assert.ok(['create','revise','cancel'].includes(action.operation));
   if(fail)return route.abort('failed');if(delayStart){delayStart();await new Promise(resolve=>delayRelease=resolve);}
   const old=rows.get(action.pollId);assert.equal(action.expectedRevision,old?.revision??0);
   const row={...(action.plan??old),pollId:action.pollId,revision:action.expectedRevision+1,state:action.operation==='cancel'?'cancelled':'draft',updatedAtMs:Date.now(),bindingCurrent:action.operation!=='cancel'};rows.set(row.pollId,row);return route.fulfill({json:{code:'ok',context,draft:row}});
  });
  await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addScriptTag({content:shared});await page.addScriptTag({content:script});
  const p=page.locator('[data-poll-drafts]');await p.locator('summary').click();assert.equal(calls.length,0);await p.locator('[data-load]').click();await p.locator('[data-status]').getByText(disabled?/nem elérhető/u:/0 saját/u).waitFor();
  const fill=async question=>{await p.locator('[data-question]').fill(question);await p.locator('[data-answer="0"]').fill('Piros');await p.locator('[data-answer="1"]').fill('Kék');};
  return {page,p,calls,rows,fill,fail:()=>{fail=true;},delay:()=>({started:new Promise(resolve=>delayStart=resolve),release:()=>delayRelease()})};
 }
 const a=await fixture('a'),b=await fixture('b'),c=await fixture('c'),d=await fixture('d',{disabled:true});assert.equal(await d.p.locator('[data-preview]').isDisabled(),true);
 assert.equal(await a.p.locator('[data-question]').getAttribute('maxlength'),'160');assert.equal(await a.p.locator('[data-answer="0"]').getAttribute('maxlength'),'80');await a.p.locator('[data-question]').pressSequentially('q'.repeat(180));assert.equal((await a.p.locator('[data-question]').inputValue()).length,160);await a.p.locator('[data-answer="0"]').pressSequentially('a'.repeat(100));assert.equal((await a.p.locator('[data-answer="0"]').inputValue()).length,80);
 await a.fill('Első <img src=bad> kérdés');await a.p.locator('[data-answer="2"]').fill('PIROS');await a.p.locator('[data-preview]').click();assert.equal(await a.p.locator('[data-confirm]').isVisible(),false);await a.p.locator('[data-answer="2"]').fill('Zöld');await a.p.locator('[data-duration]').fill('90');
 await a.p.locator('[data-preview]').click();assert.match(await a.p.locator('pre').textContent(),/C: Zöld/);assert.equal(await a.p.locator('img').count(),0);assert.deepEqual(a.calls,['GET']);
 await a.p.locator('[data-cancel]').click();await a.p.locator('[data-preview]').click();await a.p.locator('[data-question]').fill('Megváltozott kérdés');assert.equal(await a.p.locator('[data-confirm]').isVisible(),false);await a.p.locator('[data-preview]').click();await a.p.locator('[data-confirm]').click();
 await a.p.getByText(/Piszkozat mentve. Nem indult szavazás, és nem történt pontművelet./u).waitFor();
 const id=[...a.rows.keys()][0];assert.equal(a.rows.get(id).durationSeconds,90);assert.equal(b.rows.size,0);
 await a.p.locator('[data-load]').click();await a.p.locator('[data-status]').getByText(/1 saját/u).waitFor();await a.p.locator('[data-row]').selectOption(id);await a.p.locator('[data-duration]').fill('120');await a.p.locator('[data-preview]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText(/Piszkozat mentve. Nem indult szavazás, és nem történt pontművelet./u).waitFor();assert.equal(a.rows.get(id).durationSeconds,120);
 await a.p.locator('[data-load]').click();await a.p.locator('[data-status]').getByText(/1 saját/u).waitFor();await a.p.locator('[data-row]').selectOption(id);await a.p.locator('[data-op]').selectOption('cancel');await a.p.locator('[data-preview]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText(/Piszkozat mentve. Nem indult szavazás, és nem történt pontművelet./u).waitFor();assert.equal(a.rows.get(id).state,'cancelled');assert.deepEqual(a.calls,['GET','POST','GET','POST','GET','POST']);
 await b.fill('Második saját kérdés');await b.p.locator('[data-preview]').click();await b.page.evaluate(()=>document.dispatchEvent(new CustomEvent('chatbot-workspace-invalidated')));assert.equal(await b.p.locator('[data-confirm]').isVisible(),false);assert.equal(await b.p.locator('[data-preview]').isDisabled(),true);assert.deepEqual(b.calls,['GET']);
 assert.ok(await b.p.locator('[data-load]').isDisabled());await c.fill('Második saját kérdés');await c.p.locator('[data-preview]').click();const gate=c.delay();await c.p.locator('[data-confirm]').click();await gate.started;await c.p.locator('summary').click();await c.p.locator('summary').click();gate.release();await c.page.waitForLoadState('networkidle');await c.p.getByText(/megkezdett mentés eredménye nem igazolható/u).waitFor();assert.deepEqual(c.calls,['GET','POST']);await c.p.locator('[data-load]').click();await c.p.locator('[data-status]').getByText(/1 saját/u).waitFor();assert.deepEqual(c.calls,['GET','POST','GET']);
 for(const f of [a,b,c,d]){assert.equal(await f.page.locator('#draft').inputValue(),'original');assert.equal(await f.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);}
 for(const file of ['admin-chatbot.html','admin-tenant-chatbot.html','admin-community.html'])assert.match(await readFile(new URL('../../public/'+file,import.meta.url),'utf8'),/admin-community-poll-drafts\.js\?v=3-review/);
});
