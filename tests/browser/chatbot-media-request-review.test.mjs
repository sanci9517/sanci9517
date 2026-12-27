import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const script=await readFile(new URL('../../public/assets/admin-community-media-request-review.js',import.meta.url),'utf8'),css=await readFile(new URL('../../public/assets/admin-community-quote-library.css',import.meta.url),'utf8');
test('private media moderation mobile: exact pending request, approve/cancel and no playback',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 async function fixture(tenant,{disabled=false}={}){
 const page=await browser.newPage({viewport:{width:375,height:812}}),calls=[],context=tenant.repeat(64),id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',now=Date.now();let row={requestId:id,title:'Own '+tenant+' <img src=bad>',alias:'intro',requesterId:'310',catalogVersion:1,recordedAtMs:now,expiresAtMs:now+3600000,version:0,state:'pending',expired:false,metadataCurrent:true};
 await page.route('https://'+tenant+'.test/**',async route=>{
 const req=route.request(),u=new URL(req.url());
 if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main id="main"><div id="'+(tenant==='a'?'commands':'tenant-command-list')+'"></div><textarea id="draft">original</textarea></main><style>'+css+'</style>'});
 if(u.pathname!=='/api/admin/community/media-request-review')return route.fulfill({status:404});calls.push(req.method());if(disabled)return route.fulfill({status:503,json:{code:'disabled'}});
 if(req.method()==='GET')return route.fulfill({json:{code:'ok',context,requests:[row]}});
 const a=req.postDataJSON();assert.equal(a.confirm,true);assert.equal(a.context,context);assert.equal(a.requestId,id);assert.equal(a.expectedVersion,row.version);row={...row,version:row.version+1,state:{approve:'approved',reject:'rejected',cancel:'cancelled'}[a.action]};return route.fulfill({json:{code:'ok',context,requestId:id,version:row.version,state:row.state}});
 });
 await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addScriptTag({content:script});const p=page.locator('[data-media-request-review]');await p.locator('summary').click();assert.equal(calls.length,0);await p.locator('[data-load]').click();await p.locator('[data-status]').getByText(disabled?/nem elérhető/u:/1 saját kérés/u).waitFor();
 return {page,p,calls,id,row:()=>row};
 }
 const a=await fixture('a'),b=await fixture('b'),d=await fixture('d',{disabled:true});assert.equal(await d.p.locator('[data-preview]').isDisabled(),true);
 await a.p.locator('[data-row]').selectOption(a.id);await a.p.locator('[data-preview]').click();assert.equal(await a.p.locator('img,audio,video').count(),0);assert.deepEqual(a.calls,['GET']);await a.p.locator('[data-cancel]').click();assert.equal(await a.p.locator('[data-confirm]').isVisible(),false);await a.p.locator('[data-preview]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText(/privát moderáció rögzítve/u).waitFor();assert.equal(a.row().state,'approved');assert.equal(b.row().state,'pending');
 await a.p.locator('[data-action]').selectOption('cancel');await a.p.locator('[data-preview]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText(/privát moderáció rögzítve/u).waitFor();assert.equal(a.row().state,'cancelled');assert.deepEqual(a.calls,['GET','POST','POST']);
 for(const f of [a,b,d]){assert.equal(await f.page.locator('#draft').inputValue(),'original');assert.ok(await f.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
});
