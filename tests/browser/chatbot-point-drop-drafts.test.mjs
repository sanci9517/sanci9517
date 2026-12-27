import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const script=await readFile(new URL('../../public/assets/admin-community-point-drop-drafts.js',import.meta.url),'utf8'),css=await readFile(new URL('../../public/assets/admin-community-quote-library.css',import.meta.url),'utf8');
test('point drop planner mobile: exact explicit draft create/update/cancel, isolation and no auto launch',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 async function fixture(tenant,{disabled=false}={}){
  const page=await browser.newPage({viewport:{width:375,height:812}}),calls=[],rows=new Map(),context=tenant.repeat(64);let fail=false;
  await page.route('https://'+tenant+'.test/**',async route=>{
   const request=route.request(),u=new URL(request.url());
   if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main id="main"><div id="'+(tenant==='a'?'commands':'tenant-command-list')+'"></div><section data-quote-library></section><textarea id="draft">original</textarea></main><style>'+css+'</style>'});
   if(u.pathname!=='/api/admin/community/point-drop-drafts')return route.fulfill({status:404});
   calls.push(request.method());if(disabled)return route.fulfill({status:503,json:{code:'disabled'}});
   if(request.method()==='GET')return route.fulfill({json:{code:'ok',context,drafts:[...rows.values()]}});
   const action=request.postDataJSON();assert.equal(action.confirm,true);assert.equal(action.context,context);assert.ok(['create','update','cancel'].includes(action.operation));
   if(fail)return route.abort('failed');
   const old=rows.get(action.dropId);assert.equal(action.expectedRevision,old?.revision??0);
   const row={...(action.plan??old),dropId:action.dropId,revision:action.expectedRevision+1,state:action.operation==='cancel'?'cancelled':'draft',updatedAtMs:Date.now(),bindingCurrent:true};rows.set(row.dropId,row);return route.fulfill({json:{code:'ok',context,draft:row}});
  });
  await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addScriptTag({content:script});
  const p=page.locator('[data-point-drop-drafts]');await p.locator('summary').click();assert.equal(calls.length,0);await p.locator('[data-load]').click();await p.locator('[data-status]').getByText(disabled?/nem elérhető/u:/0 ponteső/u).waitFor();
  return {page,p,calls,rows,fail:()=>{fail=true;}};
 }
 const a=await fixture('a'),b=await fixture('b'),d=await fixture('d',{disabled:true});assert.equal(await d.p.locator('[data-preview]').isDisabled(),true);
 await a.p.locator('[data-title]').fill('Alpha ponteső');await a.p.locator('[data-amount]').fill('25');
 await a.p.locator('[data-preview]').click();assert.match(await a.p.locator('pre').textContent(),/25 pont\/fő/);assert.deepEqual(a.calls,['GET']);
 await a.p.locator('[data-cancel]').click();assert.equal(await a.p.locator('[data-confirm]').isVisible(),false);await a.p.locator('[data-preview]').click();await a.p.locator('[data-confirm]').click();
 await a.p.getByText('Piszkozat mentve. Semmilyen ponteső nem indult.').waitFor();
 const id=[...a.rows.keys()][0];assert.equal(a.rows.get(id).amount,25);assert.equal(a.rows.get(id).state,'draft');assert.equal(b.rows.size,0);
 await a.p.locator('[data-row]').selectOption(id);await a.p.locator('[data-amount]').fill('30');await a.p.locator('[data-preview]').click();
 await a.p.locator('summary').click();await a.p.locator('summary').click();assert.equal(await a.p.locator('[data-confirm]').isVisible(),false);
 await a.p.locator('[data-preview]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText('Piszkozat mentve. Semmilyen ponteső nem indult.').waitFor();assert.equal(a.rows.get(id).amount,30);
 await a.p.locator('[data-row]').selectOption(id);await a.p.locator('[data-op]').selectOption('cancel');await a.p.locator('[data-preview]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText('Piszkozat mentve. Semmilyen ponteső nem indult.').waitFor();assert.equal(a.rows.get(id).state,'cancelled');
 assert.deepEqual(a.calls,['GET','POST','POST','POST']);
 await b.p.locator('[data-preview]').click();b.fail();await b.p.locator('[data-confirm]').click();await b.p.getByText(/végeredmény nem igazolható/u).waitFor();assert.equal(await b.p.locator('[data-preview]').isDisabled(),true);assert.deepEqual(b.calls,['GET','POST']);
 for(const f of [a,b,d]){assert.equal(await f.page.locator('#draft').inputValue(),'original');assert.equal(await f.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);}
});
