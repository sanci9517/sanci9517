import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const script=await readFile(new URL('../../public/assets/admin-community-media-playback.js',import.meta.url),'utf8'),css=await readFile(new URL('../../public/assets/admin-community-quote-library.css',import.meta.url),'utf8');
test('private playback preparation mobile: explicit rights, separate revoke, never plays on prepare',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 async function fixture(tenant,{disabled=false}={}){
 const page=await browser.newPage({viewport:{width:375,height:812}}),calls=[],context=tenant.repeat(64),id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',now=Date.now();let grant=null;const requests=[{requestId:id,title:'Own '+tenant+' <img src=bad>',expiresAtMs:now+600000}];
 await page.route('https://'+tenant+'.test/**',async route=>{
 const req=route.request(),u=new URL(req.url());
 if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main id="main"><div id="'+(tenant==='a'?'commands':'tenant-command-list')+'"></div><textarea id="draft">original</textarea></main><style>'+css+'</style>'});
 if(u.pathname!=='/api/admin/community/media-playback')return route.fulfill({status:404});calls.push(req.method());if(disabled)return route.fulfill({status:503,json:{code:'disabled'}});
 if(req.method()==='GET')return route.fulfill({json:{code:'ok',context,grant,requests}});
 const a=req.postDataJSON();assert.equal(a.confirm,true);assert.equal(a.context,context);assert.equal(a.requestId,id);assert.equal(a.expectedVersion,grant?.version??0);if(a.action==='prepare')assert.equal(a.rightsConfirmed,true);grant={version:a.expectedVersion+1,state:a.action==='prepare'?'prepared':'revoked',mediaKind:'audio',requestId:id,expiresAtMs:now+600000,canLoad:a.action==='prepare'};return route.fulfill({json:{code:'ok',context,grant}});
 });
 await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addScriptTag({content:script});const p=page.locator('[data-media-playback]');await p.locator('summary').click();assert.equal(calls.length,0);await p.locator('[data-load]').click();await p.locator('[data-status]').getByText(disabled?/nem elérhető/u:/1 jóváhagyott kérés/u).waitFor();
 return {page,p,calls,id,grant:()=>grant};
 }
 const a=await fixture('a'),b=await fixture('b'),d=await fixture('d',{disabled:true});assert.equal(await d.p.locator('[data-preview]').isDisabled(),true);
 await a.p.locator('[data-row]').selectOption('prepare:'+a.id);assert.equal(await a.p.locator('[data-preview]').isDisabled(),true);await a.p.locator('[data-rights]').check();await a.p.locator('[data-preview]').click();assert.deepEqual(a.calls,['GET']);assert.equal(await a.p.locator('img,audio,video').count(),0);
 await a.p.locator('[data-confirm]').click();await a.p.getByText(/privát előkészítés rögzítve/u).waitFor();assert.equal(a.grant().state,'prepared');assert.equal(b.grant(),null);
 await a.p.locator('[data-row]').selectOption('revoke:'+a.id);await a.p.locator('[data-preview]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText(/előkészítés visszavonva/u).waitFor();assert.equal(a.grant().state,'revoked');assert.deepEqual(a.calls,['GET','POST','POST']);
 for(const f of [a,b,d]){assert.equal(await f.page.locator('#draft').inputValue(),'original');assert.ok(await f.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
});

test('private native playback only on explicit load, no autoplay, clears on grant revocation',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:375,height:812}}),calls=[],context='a'.repeat(64),id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';let grant={version:1,state:'prepared',requestId:id,expiresAtMs:Date.now()+600000,mediaKind:'audio',canLoad:true};
 await page.route('https://a.test/**',async route=>{
 const req=route.request(),u=new URL(req.url());
 if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main id="main"><div id="commands"></div></main><style>'+css+'</style>'});
 calls.push([req.method(),u.pathname,u.search]);if(u.pathname==='/api/admin/community/media-playback')return route.fulfill({json:{code:'ok',context,grant,requests:[],streamReady:true}});
 if(u.pathname==='/api/admin/community/media-playback-file')return route.fulfill({status:200,contentType:'audio/wav',body:Buffer.alloc(44)});return route.fulfill({status:404});
 });
 await page.goto('https://a.test/admin/chatbot');await page.addScriptTag({content:script});const p=page.locator('[data-media-playback]');await p.locator('summary').click();await p.locator('[data-load]').click();await p.getByText(/0 jóváhagyott kérés/u).waitFor();assert.equal(await p.locator('audio,video').count(),0);assert.deepEqual(calls.map(x=>x[1]),['/api/admin/community/media-playback']);
 await p.locator('[data-player-load]').click();const audio=p.locator('audio');await audio.waitFor({state:'visible'});assert.equal(await audio.getAttribute('preload'),'none');assert.equal(await audio.getAttribute('autoplay'),null);assert.equal(await audio.getAttribute('src'),'/api/admin/community/media-playback-file?version=1');assert.equal(await audio.evaluate(el=>el.paused),true);
 grant={...grant,state:'revoked',version:2,canLoad:false};await p.locator('audio').waitFor({state:'detached',timeout:8000});assert.match(await p.locator('[data-player-status]').textContent(),/engedély nem igazolható/);assert.ok(calls.every(x=>x[0]==='GET'));
});
