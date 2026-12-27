import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const script=await readFile(new URL('../../public/assets/admin-community-quiz-drafts.js',import.meta.url),'utf8'),css=await readFile(new URL('../../public/assets/admin-community-quote-library.css',import.meta.url),'utf8');
test('private free quiz mobile authoring: exact confirmation, two Creator shells and no live or reward effects',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 async function fixture(tenant,{disabled=false}={}){
  const page=await browser.newPage({viewport:{width:375,height:812}}),calls=[],rows=new Map(),context=tenant.repeat(64);let fail=false;
  await page.route('https://'+tenant+'.test/**',async route=>{
   const request=route.request(),u=new URL(request.url());
   if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main id="main"><div id="'+(tenant==='a'?'commands':'tenant-command-list')+'"></div><textarea id="draft">original</textarea></main><style>'+css+'</style>'});
   if(u.pathname!=='/api/admin/community/quiz-drafts')return route.fulfill({status:404});
   calls.push(request.method());if(disabled)return route.fulfill({status:503,json:{code:'disabled'}});
   if(request.method()==='GET')return route.fulfill({json:{code:'ok',context,drafts:[...rows.values()]}});
   const action=request.postDataJSON();assert.equal(action.confirm,true);assert.equal(action.context,context);assert.ok(['create','revise','cancel'].includes(action.operation));
   if(fail)return route.abort('failed');
   const old=rows.get(action.quizId);assert.equal(action.expectedRevision,old?.revision??0);
   const row={...(action.plan??old),quizId:action.quizId,revision:action.expectedRevision+1,state:action.operation==='cancel'?'cancelled':'draft',updatedAtMs:Date.now(),bindingCurrent:action.operation!=='cancel'};rows.set(row.quizId,row);return route.fulfill({json:{code:'ok',context,draft:row}});
  });
  await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addScriptTag({content:script});
  const p=page.locator('[data-quiz-drafts]');await p.locator('summary').click();assert.equal(calls.length,0);await p.locator('[data-load]').click();await p.locator('[data-status]').getByText(disabled?/nem elérhető/u:/0 saját/u).waitFor();
  const fill=async question=>{await p.locator('[data-question]').fill(question);await p.locator('[data-answer="0"]').fill('Piros');await p.locator('[data-answer="1"]').fill('Kék');};
  return {page,p,calls,rows,fill,fail:()=>{fail=true;}};
 }
 const a=await fixture('a'),b=await fixture('b'),d=await fixture('d',{disabled:true});assert.equal(await d.p.locator('[data-preview]').isDisabled(),true);
 await a.fill('Első <img src=bad> kérdés');await a.p.locator('[data-answer="2"]').fill('PIROS');await a.p.locator('[data-preview]').click();assert.equal(await a.p.locator('[data-confirm]').isVisible(),false);await a.p.locator('[data-answer="2"]').fill('Zöld');await a.p.locator('[data-correct]').selectOption('2');
 await a.p.locator('[data-preview]').click();assert.match(await a.p.locator('pre').textContent(),/C: Zöld \[helyes\]/);assert.equal(await a.p.locator('img').count(),0);assert.deepEqual(a.calls,['GET']);
 await a.p.locator('[data-cancel]').click();await a.p.locator('[data-preview]').click();await a.p.locator('[data-question]').fill('Megváltozott kérdés');assert.equal(await a.p.locator('[data-confirm]').isVisible(),false);await a.p.locator('[data-preview]').click();await a.p.locator('[data-confirm]').click();
 await a.p.getByText('Piszkozat mentve. Nem indult kvíz, és nem történt pontművelet.').waitFor();
 const id=[...a.rows.keys()][0];assert.equal(a.rows.get(id).correctIndex,2);assert.equal(b.rows.size,0);
 await a.p.locator('[data-row]').selectOption(id);await a.p.locator('[data-correct]').selectOption('1');await a.p.locator('[data-preview]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText('Piszkozat mentve. Nem indult kvíz, és nem történt pontművelet.').waitFor();assert.equal(a.rows.get(id).correctIndex,1);
 await a.p.locator('[data-row]').selectOption(id);await a.p.locator('[data-op]').selectOption('cancel');await a.p.locator('[data-preview]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText('Piszkozat mentve. Nem indult kvíz, és nem történt pontművelet.').waitFor();assert.equal(a.rows.get(id).state,'cancelled');assert.deepEqual(a.calls,['GET','POST','POST','POST']);
 await b.fill('Második saját kérdés');await b.p.locator('[data-preview]').click();await b.page.evaluate(()=>document.dispatchEvent(new CustomEvent('chatbot-workspace-invalidated')));assert.equal(await b.p.locator('[data-confirm]').isVisible(),false);assert.equal(await b.p.locator('[data-preview]').isDisabled(),true);assert.deepEqual(b.calls,['GET']);
 await b.p.locator('[data-load]').click();await b.p.locator('[data-status]').getByText(/0 saját/u).waitFor();await b.fill('Második saját kérdés');await b.p.locator('[data-preview]').click();b.fail();await b.p.locator('[data-confirm]').click();await b.p.getByText(/mentés eredménye nem igazolható/u).waitFor();assert.deepEqual(b.calls,['GET','GET','POST']);
 for(const f of [a,b,d]){assert.equal(await f.page.locator('#draft').inputValue(),'original');assert.equal(await f.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);}
 for(const file of ['admin-chatbot.html','admin-tenant-chatbot.html','admin-community.html'])assert.match(await readFile(new URL('../../public/'+file,import.meta.url),'utf8'),/admin-community-quiz-drafts\.js\?v=1/);
});
