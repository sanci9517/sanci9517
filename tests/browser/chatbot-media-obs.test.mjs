import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const script=await readFile(new URL('../../public/assets/admin-community-media-obs.js',import.meta.url),'utf8'),css=await readFile(new URL('../../public/assets/admin-community-quote-library.css',import.meta.url),'utf8');
test('separate OBS preparation mobile: exact existing token readiness, explicit consent and revoke, no player',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 async function fixture(tenant,{tokenReady=true}={}){
 const page=await browser.newPage({viewport:{width:375,height:812}}),calls=[],context=tenant.repeat(64);let grant=null;
 await page.route('https://'+tenant+'.test/**',async route=>{
 const req=route.request(),u=new URL(req.url());
 if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main id="main"><div id="'+(tenant==='a'?'commands':'tenant-command-list')+'"></div><textarea id="draft">original</textarea></main><style>'+css+'</style>'});
 if(u.pathname!=='/api/admin/community/media-obs')return route.fulfill({status:404});calls.push(req.method());
 if(req.method()==='GET')return route.fulfill({json:{code:'ok',context,grant,tokenReady,privateVersion:1}});
 const a=req.postDataJSON();assert.equal(a.confirm,true);assert.equal(a.context,context);assert.equal(a.expectedVersion,grant?.version??0);if(a.action==='prepare'){assert.equal(a.privateVersion,1);assert.equal(a.rightsConfirmed,true);}grant={version:a.expectedVersion+1,state:a.action==='prepare'?'prepared':'revoked',privateVersion:1,expiresAtMs:Date.now()+600000,visible:a.action==='prepare'};return route.fulfill({json:{code:'ok',context,grant}});
 });
 await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addScriptTag({content:script});const p=page.locator('[data-media-obs]').first();await p.locator('summary').click();assert.equal(calls.length,0);await p.locator('[data-load]').click();await p.locator('[data-status]').getByText(tokenReady?/OBS hozzáférés ellenőrizve/u:/Nincs engedélyezett/u).waitFor();
 return {page,p,calls,grant:()=>grant};
 }
 const a=await fixture('a'),b=await fixture('b'),d=await fixture('d',{tokenReady:false});assert.equal(await d.p.locator('[data-preview]').isDisabled(),true);
 assert.equal(await a.p.locator('[data-preview]').isDisabled(),true);await a.p.locator('[data-rights]').check();await a.p.locator('[data-preview]').click();assert.deepEqual(a.calls,['GET']);assert.equal(await a.p.locator('audio,video').count(),0);
 await a.p.locator('[data-confirm]').click();await a.p.getByText(/OBS előkészítés rögzítve/u).waitFor();assert.equal(a.grant().state,'prepared');assert.equal(b.grant(),null);
 await a.p.locator('[data-revoke]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText(/OBS engedély visszavonva/u).waitFor();assert.equal(a.grant().state,'revoked');assert.deepEqual(a.calls,['GET','POST','POST']);
 for(const f of [a,b,d]){assert.equal(await f.page.locator('#draft').inputValue(),'original');assert.ok(await f.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
});
