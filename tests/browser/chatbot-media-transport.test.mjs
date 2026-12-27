import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const script=await readFile(new URL('../../public/assets/admin-community-media-transport.js',import.meta.url),'utf8'),css=await readFile(new URL('../../public/assets/admin-community-quote-library.css',import.meta.url),'utf8');
test('private OBS desired transport mobile: explicit start, pause, volume, resume and skip without autoplay',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 async function fixture(tenant,{eligible=1}={}){
 const page=await browser.newPage({viewport:{width:375,height:812}}),calls=[],context=tenant.repeat(64);let transport=null;
 await page.route('https://'+tenant+'.test/**',async route=>{
 const req=route.request(),u=new URL(req.url());
 if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main id="main"><div id="'+(tenant==='a'?'commands':'tenant-command-list')+'"></div><textarea id="draft">original</textarea></main><style>'+css+'</style>'});
 if(u.pathname!=='/api/admin/community/media-obs-transport')return route.fulfill({status:404});calls.push(req.method());
 if(req.method()==='GET')return route.fulfill({json:{code:'ok',context,transport,eligibleVersion:eligible,report:transport?.state==='playing'?{state:'playing',positionMs:1200,obsVersion:1,transportVersion:transport.version,validForMs:20000}:null}});
 const a=req.postDataJSON();assert.equal(a.confirm,true);assert.equal(a.context,context);assert.equal(a.obsVersion,1);assert.equal(a.expectedVersion,transport?.version??0);transport={version:a.expectedVersion+1,obsVersion:1,state:{start:'playing',resume:'playing',pause:'paused',stop:'stopped',skip:'stopped',volume:transport?.state}[a.action],positionMs:0,volume:a.volume??transport.volume};return route.fulfill({json:{code:'ok',context,transport}});
 });
 await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addScriptTag({content:script});const p=page.locator('[data-media-transport]');await p.locator('summary').click();assert.equal(calls.length,0);await p.locator('[data-load]').click();await p.locator('[data-status]').getByText(eligible?/OBS-vezérlés ellenőrizve/u:/Nincs érvényes/u).waitFor();
 return {page,p,calls,transport:()=>transport};
 }
 const a=await fixture('a'),b=await fixture('b'),d=await fixture('d',{eligible:null});assert.equal(await d.p.locator('[data-preview]').isDisabled(),true);
 const act=async op=>{await a.p.locator('[data-action]').selectOption(op);await a.p.locator('[data-preview]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText('A kért OBS-vezérlés rögzítve.').waitFor();};
 await a.p.locator('[data-action]').selectOption('start');await a.p.locator('[data-preview]').click();assert.deepEqual(a.calls,['GET']);assert.equal(await a.p.locator('audio,video').count(),0);await a.p.locator('[data-cancel]').click();await act('start');assert.equal(a.transport().state,'playing');await a.p.locator('[data-load]').click();await a.p.locator('[data-report]').getByText('OBS böngészőjelzés:',{exact:false}).waitFor();assert.match(await a.p.locator('[data-report]').textContent(),/Nem hangkimenet-igazolás/);await act('pause');assert.equal(await a.p.locator('[data-report]').isVisible(),false);assert.equal(a.transport().state,'paused');
 await a.p.locator('[data-action]').selectOption('volume');await a.p.locator('[data-volume]').fill('20');await act('volume');assert.equal(a.transport().volume,20);await act('resume');assert.equal(a.transport().state,'playing');await act('skip');assert.equal(a.transport().state,'stopped');assert.equal(b.transport(),null);
 for(const f of [a,b,d]){assert.equal(await f.page.locator('#draft').inputValue(),'original');assert.ok(await f.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
});
