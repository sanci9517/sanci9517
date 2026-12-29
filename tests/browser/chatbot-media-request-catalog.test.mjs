import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const script=await readFile(new URL('../../public/assets/admin-community-media-request-catalog.js',import.meta.url),'utf8'),css=await readFile(new URL('../../public/assets/admin-community-quote-library.css',import.meta.url),'utf8');
test('rights-gated private media catalogue mobile: exact explicit consent, no playback and isolated drafts',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 async function fixture(tenant,{disabled=false}={}){
 const page=await browser.newPage({viewport:{width:375,height:812}}),calls=[],context=tenant.repeat(64),id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',media=[{assetId:id,name:'Own '+tenant,mime:'audio/wav',size:44,expiresOn:''}];let catalog=[],fail=false;
 await page.route('https://'+tenant+'.test/**',async route=>{
 const req=route.request(),u=new URL(req.url());
 if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main id="main"><div id="'+(tenant==='a'?'commands':'tenant-command-list')+'"></div><textarea id="draft">original</textarea></main><style>'+css+'</style>'});
 if(u.pathname!=='/api/admin/community/media-request-catalog')return route.fulfill({status:404});calls.push(req.method());if(disabled)return route.fulfill({status:503,json:{code:'disabled'}});
 if(req.method()==='GET')return route.fulfill({json:{code:'ok',context,media,catalog}});
 const a=req.postDataJSON();assert.equal(a.confirm,true);assert.equal(a.context,context);assert.equal(a.assetId,id);assert.equal(a.expectedVersion,catalog[0]?.version??0);if(fail)return route.abort('failed');
 const e=a.action==='bind'?{assetId:id,version:a.expectedVersion+1,state:'bound',alias:a.alias,title:a.title,declaredSeconds:a.declaredSeconds,metadataCurrent:true}:{...catalog[0],version:a.expectedVersion+1,state:'revoked',metadataCurrent:false};if(a.action==='bind')assert.equal(a.rightsConfirmed,true);catalog=[e];return route.fulfill({json:{code:'ok',context,entry:e}});
 });
 await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addScriptTag({content:script});const p=page.locator('[data-media-request-catalog]');await p.locator('summary').click();assert.equal(calls.length,0);await p.locator('[data-load]').click();await p.locator('[data-status]').getByText(disabled?/nem elérhető/u:/1 jogadatok/u).waitFor();
 return {page,p,calls,id,catalog:()=>catalog,fail:()=>{fail=true;}};
 }
 const a=await fixture('a'),b=await fixture('b'),d=await fixture('d',{disabled:true});assert.equal(await d.p.locator('[data-preview]').isDisabled(),true);
 await a.p.locator('[data-asset]').selectOption(a.id);await a.p.locator('[data-alias]').fill('intro');await a.p.locator('[data-title]').fill('Own <img src=bad> media');await a.p.locator('[data-preview]').click();assert.equal(await a.p.locator('[data-confirm]').isVisible(),false);await a.p.locator('[data-rights]').check();await a.p.locator('[data-preview]').click();assert.deepEqual(a.calls,['GET']);assert.equal(await a.p.locator('img,audio,video').count(),0);
 await a.p.locator('[data-duration]').fill('12');assert.equal(await a.p.locator('[data-confirm]').isVisible(),false);await a.p.locator('[data-preview]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText(/Privát katalógus mentve/u).waitFor();assert.equal(a.catalog()[0].declaredSeconds,12);assert.equal(b.catalog().length,0);
 await a.p.locator('[data-action]').selectOption('revoke');await a.p.locator('[data-preview]').click();await a.p.locator('[data-confirm]').click();await a.p.locator('[data-list]').getByText(/Visszavont/u).waitFor();await a.p.getByText(/Privát katalógus mentve/u).waitFor();assert.equal(a.catalog()[0].state,'revoked');assert.deepEqual(a.calls,['GET','POST','POST']);
 for(const f of [a,b,d]){assert.equal(await f.page.locator('#draft').inputValue(),'original');assert.ok(await f.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
});
