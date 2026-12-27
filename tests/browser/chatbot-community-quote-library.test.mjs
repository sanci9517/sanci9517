import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const script=await readFile(new URL('../../public/assets/admin-community-quote-library.js',import.meta.url),'utf8');
const css=await readFile(new URL('../../public/assets/admin-community-quote-library.css',import.meta.url),'utf8');
const id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
test('Creator quote library: mobile, separate tenants, explicit preview, stale and uncertain clearing',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 async function fixture(tenant,{disabled=false}={}){
  const page=await browser.newPage({viewport:{width:375,height:812}}),calls=[];
  const context=tenant.repeat(64);let row={quoteId:id,revision:1,text:tenant==='a'?'<img src=x onerror=alert(1)>':'Beta',state:'active',updatedAtMs:1},fail=false;
  await page.route('https://'+tenant+'.test/**',async route=>{
   const request=route.request(),u=new URL(request.url());
   if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main id="main"><div id="'+(tenant==='a'?'commands':'tenant-command-list')+'"></div><textarea id="draft">original</textarea></main><style>'+css+'</style>'});
   if(u.pathname!=='/api/admin/community/quotes')return route.fulfill({status:404});
   calls.push(request.method());if(disabled)return route.fulfill({status:503,json:{code:'disabled'}});
   if(request.method()==='GET')return route.fulfill({json:{code:'ok',context,quotes:row.state==='deleted'?[]:[row]}});
   const action=request.postDataJSON();assert.equal(action.confirm,true);assert.equal(action.context,context);assert.equal(action.quoteId,id);assert.equal(action.expectedRevision,row.revision);
   if(fail)return route.abort('failed');
   row={...row,revision:row.revision+1,text:action.operation==='delete'?null:action.text??row.text,state:action.operation==='delete'?'deleted':action.operation==='archive'?'archived':'active'};
   return route.fulfill({json:{code:'ok',context,quote:row}});
  });
  await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addScriptTag({content:script});
  await page.evaluate(()=>document.querySelector('#commands,#tenant-command-list').replaceChildren(document.createElement('article')));
  const p=page.locator('[data-quote-library]');assert.equal(await p.count(),1);await p.locator('summary').click();assert.equal(calls.length,0);
  await p.locator('[data-load]').click();await p.locator('[data-status]').getByText(disabled?/nem elérhető/u:/1 idézet/u).waitFor();
  return {page,p,calls,fail:()=>{fail=true;},row:()=>row};
 }
 const a=await fixture('a'),b=await fixture('b'),d=await fixture('d',{disabled:true});
 assert.equal(await d.p.locator('[data-preview]').isDisabled(),true);
 await a.p.locator('[data-quote]').selectOption(id);
 assert.equal(await a.p.locator('img').count(),0);
 await a.p.locator('[data-text]').fill('Új idézet');await a.p.locator('[data-preview]').click();
 assert.equal(a.calls.length,1);assert.match(await a.p.locator('pre').textContent(),/Új idézet/u);
 await a.p.locator('[data-cancel]').click();assert.equal(await a.p.locator('[data-confirm]').isVisible(),false);
 await a.p.locator('[data-preview]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText('Sikeresen mentve.').waitFor();
 assert.equal(a.row().text,'Új idézet');assert.equal(b.row().text,'Beta');assert.deepEqual(a.calls,['GET','POST']);assert.deepEqual(b.calls,['GET']);
 await a.p.locator('[data-op]').selectOption('archive');await a.p.locator('[data-preview]').click();await a.p.locator('summary').click();await a.p.locator('summary').click();assert.equal(await a.p.locator('[data-confirm]').isVisible(),false);
 await a.p.locator('[data-preview]').click();a.fail();await a.p.locator('[data-confirm]').click();await a.p.getByText(/végeredmény nem igazolható/u).waitFor();assert.equal(await a.p.locator('[data-preview]').isDisabled(),true);assert.deepEqual(a.calls,['GET','POST','POST']);
 for(const f of [a,b,d]){assert.equal(await f.page.locator('#draft').inputValue(),'original');assert.equal(await f.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);}
});
