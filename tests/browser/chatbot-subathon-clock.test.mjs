import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const script=await readFile(new URL('../../public/assets/admin-community-subathon-clock.js',import.meta.url),'utf8'),css=await readFile(new URL('../../public/assets/admin-community-quote-library.css',import.meta.url),'utf8');
test('manual subathon admin in both mobile shells: explicit read/confirm, server clock, isolation and no uncertain retry',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 async function fixture(tenant,{disabled=false}={}){
 const page=await browser.newPage({viewport:{width:375,height:812},reducedMotion:'reduce'}),calls=[],posts=[],history=[],historyCalls=[],context=tenant.repeat(64);let value=null,changed=false,fail=false;
 await page.clock.install({time:new Date()});
 await page.route('https://'+tenant+'.test/**',async route=>{
 const req=route.request(),u=new URL(req.url());
 if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main id="main"><div id="'+(tenant==='a'?'commands':'tenant-command-list')+'"></div><textarea id="draft">original</textarea></main><style>'+css+'</style>'});
 if(u.pathname==='/api/admin/community/subathon-clock-history'){historyCalls.push(req.method());assert.equal(req.method(),'GET');return route.fulfill({json:{code:'ok',context:changed?'f'.repeat(64):context,version:value?.version??0,history:history.slice().reverse()}});}
 if(u.pathname!=='/api/admin/community/subathon-clock')return route.fulfill({status:404});calls.push(req.method());if(disabled)return route.fulfill({status:503,json:{code:'disabled'}});
 if(req.method()==='GET')return route.fulfill({json:{code:'ok',context:changed?'f'.repeat(64):context,clock:value}});
 const a=req.postDataJSON();posts.push(a);assert.equal(a.confirm,true);assert.equal(a.context,context);assert.equal(a.expectedVersion,value?.version??0);assert.equal(Object.hasOwn(a,'serverNowMs'),false);
 if(fail)return route.fulfill({status:503,json:{code:'storage_unavailable'}});
 if(a.action==='start')value={version:a.expectedVersion+1,state:'running',capMs:a.capSeconds*1000,allocatedMs:a.initialSeconds*1000,remainingMs:a.initialSeconds*1000,serverNowMs:Date.now()};
 else if(a.action==='pause')value={...value,version:a.expectedVersion+1,state:'paused',remainingMs:value.remainingMs-1000,serverNowMs:Date.now()};
 else if(a.action==='resume')value={...value,version:a.expectedVersion+1,state:'running',serverNowMs:Date.now()};
 else throw Error('unexpected action');
 history.push({version:value.version,action:a.action,state:value.state,remainingMs:value.remainingMs,allocatedMs:value.allocatedMs,capMs:value.capMs,recordedAtMs:value.serverNowMs,deltaSeconds:null});
 return route.fulfill({json:{code:'ok',context,clock:value}});
 });
 await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addScriptTag({content:script});const p=page.locator('[data-subathon-clock]');await p.locator('summary').click();assert.equal(calls.length,0);
 await p.locator('[data-load]').click();await p.locator('[data-status]').getByText(disabled?/nem ellenőrizhető/u:/Ellenőrzött saját óra/u).waitFor();
 return {page,p,calls,posts,historyCalls,changed:()=>{changed=true;},fail:()=>{fail=true;}};
 }
 const a=await fixture('a'),b=await fixture('b'),d=await fixture('d',{disabled:true});assert.equal(await d.p.locator('[data-preview]').isDisabled(),true);
 await a.p.locator('[data-initial]').fill('2');await a.p.locator('[data-cap]').fill('3');
 await a.p.locator('[data-preview]').click();assert.deepEqual(a.calls,['GET']);await a.p.locator('[data-cap]').fill('4');assert.equal(await a.p.locator('[data-confirm]').isVisible(),false);await a.p.locator('[data-cap]').fill('3');
 await a.p.locator('[data-preview]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText(/Saját óra mentve/u).waitFor();assert.equal(a.posts[0].initialSeconds,120);assert.equal(a.posts[0].capSeconds,180);assert.match(await a.p.locator('[data-clock]').textContent(),/fut/);assert.match(await a.p.locator('[data-budget]').textContent(),/00:02:00 \/ 00:03:00/);
 assert.equal(b.posts.length,0);await a.page.clock.runFor(2500);assert.match(await a.p.locator('[data-clock]').textContent(),/00:01:5[7-9]/);
 await a.p.locator('[data-action]').selectOption('pause');await a.p.locator('[data-preview]').click();await a.p.locator('[data-confirm]').click();await a.p.locator('[data-clock]').getByText(/szünetel/u).waitFor();await a.p.locator('[data-status]').getByText(/Saját óra mentve/u).waitFor();assert.equal(a.posts[1].action,'pause');assert.match(await a.p.locator('[data-clock]').textContent(),/szünetel/);assert.deepEqual(a.historyCalls,[]);await a.p.locator('[data-history-load]').click();await a.p.getByText('2 ellenőrzött saját művelet.').waitFor();assert.match(await a.p.locator('[data-history]').textContent(),/v2 · Szünet/);assert.deepEqual(a.historyCalls,['GET']);assert.deepEqual(b.historyCalls,[]);
 const paused=await a.p.locator('[data-clock]').textContent();await a.page.clock.runFor(3000);assert.equal(await a.p.locator('[data-clock]').textContent(),paused);
 await a.p.locator('[data-action]').selectOption('resume');await a.p.locator('[data-preview]').click();await a.p.locator('[data-confirm]').click();await a.p.locator('[data-clock]').getByText(/fut/u).waitFor();await a.p.locator('[data-status]').getByText(/Saját óra mentve/u).waitFor();assert.equal(a.posts[2].action,'resume');assert.equal(await a.p.locator('[data-history] li').count(),0);
 a.changed();const seen=a.page.waitForResponse(r=>r.url().endsWith('/api/admin/community/subathon-clock')&&r.request().method()==='GET');await a.page.clock.runFor(10200);await seen;await a.p.getByText(/nem ellenőrizhető/u).waitFor();assert.equal(await a.p.locator('[data-preview]').isDisabled(),true);assert.equal(a.posts.length,3);
 await b.p.locator('[data-preview]').click();b.fail();await b.p.locator('[data-confirm]').click();await b.p.getByText(/eredménye nem igazolható/u).waitFor();await b.page.clock.runFor(30000);assert.deepEqual(b.calls,['GET','POST']);
 for(const f of [a,b,d]){assert.equal(await f.page.locator('#draft').inputValue(),'original');assert.ok(await f.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
});
test('subathon OBS admin exact one-shot consent and revoke, independent from clock and other tenant',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 const obs=await readFile(new URL('../../public/assets/admin-community-subathon-obs.js',import.meta.url),'utf8');
 async function fixture(tenant){
  const page=await browser.newPage({viewport:{width:375,height:812},reducedMotion:'reduce'}),calls=[],posts=[];let state={code:'ok',context:tenant.repeat(64),grant:null,tokenReady:true,clockVersion:2,startVersion:1},fail=false;
  await page.route('https://'+tenant+'.test/**',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main><section data-subathon-clock>Clock unchanged</section></main><style>'+css+'</style>'});
   if(u.pathname!=='/api/admin/community/subathon-obs')return route.fulfill({status:404});
   calls.push(req.method());if(req.method()==='GET')return route.fulfill({json:state});
   const body=req.postDataJSON();posts.push(body);assert.equal(body.context,state.context);assert.equal(body.confirm,true);assert.equal(body.expectedVersion,state.grant?.version??0);
   if(fail)return route.fulfill({status:503});
   if(body.action==='prepare'){assert.equal(body.expectedClockVersion,2);assert.equal(body.confirmed,true);}
   state={...state,context:(tenant==='a'?'c':'d').repeat(64),grant:{version:body.expectedVersion+1,state:body.action==='prepare'?'prepared':'revoked',expiresAtMs:Date.now()+600000,visible:body.action==='prepare'}};
   return route.fulfill({json:state});
  });
  await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addScriptTag({content:obs});const p=page.locator('[data-subathon-obs]');await p.locator('summary').click();return {page,p,calls,posts,fail:()=>{fail=true;}};
 }
 const a=await fixture('a'),b=await fixture('b');assert.deepEqual(a.calls,[]);assert.equal(await a.p.locator('[data-prepare]').isDisabled(),true);
 await a.p.locator('[data-load]').click();await a.p.getByText('Ellenőrzött saját OBS engedély.').waitFor();
 await a.p.locator('[data-prepare]').click();assert.equal(a.calls.length,1);await a.p.locator('[data-cancel]').click();assert.equal(await a.p.locator('[data-confirm]').isVisible(),false);
 await a.p.locator('[data-prepare]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText(/Saját óra megjelenítése engedélyezett/u).waitFor();assert.equal(a.posts.length,1);assert.deepEqual(b.calls,[]);
 await a.p.locator('[data-revoke]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText('Visszavont engedély').waitFor();assert.equal(a.posts.length,2);
 await b.p.locator('[data-load]').click();await b.p.getByText('Ellenőrzött saját OBS engedély.').waitFor();await b.p.locator('[data-prepare]').click();b.fail();await b.p.locator('[data-confirm]').click();await b.p.getByText(/eredménye nem igazolható/u).waitFor();
 assert.deepEqual(b.calls,['GET','POST']);assert.equal(await b.p.locator('[data-prepare]').isDisabled(),true);
 for(const f of [a,b]){assert.equal(await f.page.locator('[data-subathon-clock]').textContent(),'Clock unchanged');assert.ok(await f.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
});
test('subathon event rule mobile no-code selects exact type/rate, explicit confirmation, stale clear and no uncertain retry',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 const code=await readFile(new URL('../../public/assets/admin-community-subathon-event.js',import.meta.url),'utf8');
 async function fixture(tenant){
  const page=await browser.newPage({viewport:{width:375,height:812},reducedMotion:'reduce'}),calls=[],posts=[],historyCalls=[],rules=new Map();let fail=false,historyFail=false;
  await page.route('https://'+tenant+'.test/**',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main><section data-subathon-clock>Clock unchanged</section></main><style>'+css+'</style>'});
   if(u.pathname==='/api/admin/community/subathon-event-history'){
    const type=u.searchParams.get('type');historyCalls.push([req.method(),type]);assert.equal(req.method(),'GET');if(historyFail)return route.fulfill({status:503});
    const stamp=Date.now()-50;return route.fulfill({json:{code:'ok',context:rules.get(type)?.context??tenant.repeat(64),type,startVersion:1,clockVersion:2,history:tenant==='a'?[{occurredAtMs:stamp,receivedAtMs:stamp+10,units:1,appliedSeconds:25}]:[]}});
   }
   if(u.pathname!=='/api/admin/community/subathon-event')return route.fulfill({status:404});
   const type=u.searchParams.get('type');assert.equal(u.searchParams.size,1);calls.push([req.method(),type]);
   const state=rules.get(type)??{code:'ok',context:tenant.repeat(64),type,grant:null,providerAvailable:type!=='channel.cheer',clockVersion:2,startVersion:1};
   if(req.method()==='GET')return route.fulfill({json:state});
   const body=req.postDataJSON();posts.push(body);assert.equal(body.type,type);assert.equal(body.context,state.context);assert.equal(body.confirm,true);assert.equal(body.expectedVersion,state.grant?.version??0);
   if(fail)return route.fulfill({status:503});
   if(body.action==='prepare'){assert.equal(body.expectedClockVersion,2);assert.equal(body.confirmed,true);}
   const updated={...state,context:(tenant==='a'?'c':'d').repeat(64),grant:{version:body.expectedVersion+1,state:body.action==='prepare'?'prepared':'revoked',expiresAtMs:Date.now()+86400000,rateSeconds:body.rateSeconds??state.grant.rateSeconds,eligible:body.action==='prepare'}};
   rules.set(type,updated);return route.fulfill({json:updated});
  });
  await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addScriptTag({content:code});const p=page.locator('[data-subathon-event]');await p.locator('summary').click();return {page,p,calls,posts,historyCalls,fail:()=>{fail=true;},historyFail:()=>{historyFail=true;}};
 }
 const a=await fixture('a'),b=await fixture('b');assert.deepEqual(a.calls,[]);assert.equal(await a.p.locator('[data-prepare]').isDisabled(),true);
 await a.p.locator('[data-load]').click();await a.p.getByText('Ellenőrzött saját szabály.').waitFor();
 await a.p.locator('[data-rate]').fill('30');await a.p.locator('[data-prepare]').click();assert.equal(a.calls.length,1);await a.p.locator('[data-rate]').fill('25');assert.equal(await a.p.locator('[data-confirm]').isVisible(),false);
 await a.p.locator('[data-prepare]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText(/Engedélyezett szabály: 25/u).waitFor();assert.equal(a.posts[0].rateSeconds,25);assert.deepEqual(b.calls,[]);assert.deepEqual(a.historyCalls,[]);
 await a.p.locator('[data-history-load]').click();await a.p.getByText('1 ellenőrzött saját esemény az aktuális futásból.').waitFor();assert.match(await a.p.locator('[data-history]').textContent(),/25 mp/);assert.deepEqual(a.historyCalls,[['GET','channel.follow']]);assert.deepEqual(b.historyCalls,[]);
 await a.p.locator('[data-revoke]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText('Visszavont szabály').waitFor();assert.equal(await a.p.locator('[data-history] li').count(),0);
 await a.p.locator('[data-type]').selectOption('channel.subscribe');assert.match(await a.p.locator('[data-event-help]').textContent(),/ingyenes próba.*automatikus megújulás.*nem fizetési igazolás/iu);
 await a.p.locator('[data-type]').selectOption('channel.cheer');assert.match(await a.p.locator('[data-event-help]').textContent(),/250 Bits két egység/iu);assert.equal(await a.p.locator('[data-prepare]').isDisabled(),true);await a.p.locator('[data-load]').click();await a.p.getByText(/Twitch esemény nem igazolt/u).waitFor();assert.equal(await a.p.locator('[data-prepare]').isDisabled(),true);
 await b.p.locator('[data-type]').selectOption('channel.subscription.gift');await b.p.locator('[data-load]').click();await b.p.getByText('Ellenőrzött saját szabály.').waitFor();await b.p.locator('[data-prepare]').click();b.fail();await b.p.locator('[data-confirm]').click();await b.p.getByText(/eredménye nem igazolható/u).waitFor();
 assert.deepEqual(b.calls,[['GET','channel.subscription.gift'],['POST','channel.subscription.gift']]);assert.equal(await b.p.locator('[data-prepare]').isDisabled(),true);
 b.historyFail();await b.p.locator('[data-history-load]').click();await b.p.getByText(/Nem sikerült betölteni/u).waitFor();assert.deepEqual(b.historyCalls,[['GET','channel.subscription.gift']]);assert.equal(await b.p.locator('[data-history] li').count(),0);
 for(const f of [a,b]){assert.equal(await f.page.locator('[data-subathon-clock]').textContent(),'Clock unchanged');assert.ok(await f.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
});
test('managed source mobile explicit create, inventory and cleanup preview, two creators, disabled and uncertain no retry',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 const code=await readFile(new URL('../../public/assets/admin-managed-provider-source.js',import.meta.url),'utf8');
 async function fixture(tenant,{disabled=false}={}){
  const page=await browser.newPage({viewport:{width:375,height:812},reducedMotion:'reduce'}),calls=[],posts=[],rules=new Map();let fail=false;
  await page.route('https://'+tenant+'.test/**',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main><section data-subathon-event>Clock rule unchanged</section></main><style>'+css+'</style>'});
   if(u.pathname!=='/api/admin/chatbot/managed-provider-source')return route.fulfill({status:404});
   const type=u.searchParams.get('type');assert.equal(u.searchParams.size,1);calls.push([req.method(),type]);
   const state=rules.get(type)??{code:'ok',context:tenant.repeat(64),type,state:'not_subscribed',available:true,canReconcile:false,canDelete:false,active:false};
   if(disabled)return route.fulfill({status:503,json:{code:'disabled'}});
   if(req.method()==='GET')return route.fulfill({json:state});
   const body=req.postDataJSON();posts.push(body);assert.deepEqual(Object.keys(body).sort(),['action','confirm','context','type']);assert.equal(body.type,type);assert.equal(body.context,state.context);assert.equal(body.confirm,true);
   if(fail)return route.fulfill({status:409,json:{code:'uncertain',state:'uncertain'}});
   const next=body.action==='create'?'submitted':body.action==='reconcile'?'matched':'deleted';
   rules.set(type,{...state,context:(tenant==='a'?'c':'d').repeat(64),state:next,available:next==='deleted',canReconcile:next==='submitted',canDelete:next==='matched',active:next==='matched'});
   return route.fulfill({json:{code:'accepted',state:next}});
  });
  await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addScriptTag({content:code});const p=page.locator('[data-managed-provider-source]');await p.locator('summary').click();return {page,p,calls,posts,fail:()=>{fail=true;}};
 }
 const a=await fixture('a'),b=await fixture('b'),d=await fixture('d',{disabled:true});assert.deepEqual(a.calls,[]);assert.equal(await a.p.locator('[data-create]').isDisabled(),true);
 await d.p.locator('[data-load]').click();await d.p.getByText('A managed eseménykapcsolat nem ellenőrizhető.').waitFor();assert.equal(await d.p.locator('[data-create]').isDisabled(),true);
 await a.p.locator('[data-load]').click();await a.p.getByText('Ellenőrzött saját eseménykapcsolat.').waitFor();
 await a.p.locator('[data-create]').click();assert.equal(a.calls.length,1);await a.p.locator('[data-cancel]').click();assert.equal(await a.p.locator('[data-confirm]').isVisible(),false);
 await a.p.locator('[data-create]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText(/A művelet rögzítve: Twitch visszaigazolásra vár/u).waitFor();assert.equal(a.posts[0].action,'create');assert.deepEqual(b.calls,[]);
 await a.p.locator('[data-load]').click();await a.p.getByText('Ellenőrzött saját eseménykapcsolat.').waitFor();await a.p.locator('[data-reconcile]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText(/A művelet rögzítve: Az aláírt/u).waitFor();
 await a.p.locator('[data-load]').click();await a.p.getByText(/A forrás ellenőrzötten elérhető/u).waitFor();await a.p.locator('[data-delete]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText(/A művelet rögzítve: A kapcsolat törölve/u).waitFor();assert.deepEqual(a.posts.map(x=>x.action),['create','reconcile','delete']);
 await b.p.locator('[data-load]').click();await b.p.getByText('Ellenőrzött saját eseménykapcsolat.').waitFor();await b.p.locator('[data-create]').click();await b.p.locator('[data-type]').selectOption('channel.cheer');assert.equal(await b.p.locator('[data-confirm]').isVisible(),false);await b.p.locator('[data-load]').click();await b.p.getByText('Ellenőrzött saját eseménykapcsolat.').waitFor();
 await b.p.locator('[data-create]').click();b.fail();await b.p.locator('[data-confirm]').click();await b.p.getByText(/eredménye nem igazolható/u).waitFor();assert.deepEqual(b.calls,[['GET','channel.follow'],['GET','channel.cheer'],['POST','channel.cheer']]);assert.equal(await b.p.locator('[data-create]').isDisabled(),true);
 for(const f of [a,b,d]){assert.equal(await f.page.locator('[data-subathon-event]').textContent(),'Clock rule unchanged');assert.ok(await f.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
});

test('managed OBS live-alert no-code panel requires exact source and explicit per-alert consent, stale and peer states isolated',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 const code=await readFile(new URL('../../public/assets/admin-managed-provider-source.js',import.meta.url),'utf8');
 async function fixture(tenant,width){
  const page=await browser.newPage({viewport:{width,height:812},reducedMotion:'reduce'}),calls=[],enabled=new Map();
  await page.route('https://'+tenant+'.test/**',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main><section data-subathon-event>Clock rule unchanged</section></main><style>'+css+'</style>'});
   if(u.pathname!=='/api/admin/chatbot/managed-provider-source')return route.fulfill({status:404});
   const type=u.searchParams.get('type'),active=enabled.get(type)??false,key=tenant==='a'?'c':'d',context=key.repeat(63)+(active?'1':'0');
   calls.push([req.method(),type]);
   if(req.method()==='GET')return route.fulfill({json:{code:'ok',type,context:tenant.repeat(64),available:false,state:'matched',canReconcile:false,canDelete:true,active:true,alert:{context,active,canEnable:!active,canDisable:active}}});
   const b=req.postDataJSON();assert.equal(b.context,context);assert.equal(b.type,type);assert.equal(b.confirm,true);assert.ok(['alert-enable','alert-disable'].includes(b.action));
   const next=b.action==='alert-enable';enabled.set(type,next);return route.fulfill({json:{code:'accepted',alertActive:next}});
  });
  await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addScriptTag({content:code});const p=page.locator('[data-managed-provider-source]');await p.locator('summary').click();return {page,p,calls,enabled};
 }
 const a=await fixture('a',375),b=await fixture('b',1024);assert.deepEqual(a.calls,[]);assert.equal(await a.p.locator('[data-alert]').isVisible(),false);
 await a.p.locator('[data-load]').click();await a.p.getByText('Ellenőrzött saját eseménykapcsolat.').waitFor();
 await a.p.locator('[data-alert-enable]').click();assert.equal(a.calls.length,1);await a.p.locator('[data-type]').selectOption('channel.cheer');assert.equal(await a.p.locator('[data-confirm]').isVisible(),false);
 await a.p.locator('[data-load]').click();await a.p.getByText('Ellenőrzött saját eseménykapcsolat.').waitFor();await a.p.locator('[data-alert-enable]').click();await a.p.locator('[data-confirm]').click();
 await a.p.getByText(/Az OBS-értesítés bekapcsolva/u).waitFor();assert.equal(a.enabled.get('channel.cheer'),true);assert.deepEqual(b.calls,[]);
 await a.p.locator('[data-load]').click();await a.p.getByText('A saját OBS-értesítés aktív.').waitFor();await a.p.locator('[data-alert-disable]').click();await a.p.locator('[data-confirm]').click();
 await a.p.getByText(/Az OBS-értesítés kikapcsolva/u).waitFor();assert.equal(a.enabled.get('channel.cheer'),false);
 await b.p.locator('[data-load]').click();await b.p.getByText('Ellenőrzött saját eseménykapcsolat.').waitFor();assert.equal(await b.p.locator('[data-alert-enable]').isDisabled(),false);assert.equal(await b.p.locator('[data-alert-disable]').isDisabled(),true);
 await b.p.locator('[data-type]').selectOption('channel.raid');await b.p.locator('[data-load]').click();await b.p.getByText('Ellenőrzött saját eseménykapcsolat.').waitFor();await b.p.locator('[data-alert-enable]').click();assert.match(await b.p.locator('[data-proof] pre').textContent(),/Raid/);await b.p.locator('[data-confirm]').click();await b.p.getByText(/Az OBS-értesítés bekapcsolva/u).waitFor();assert.equal(b.enabled.get('channel.raid'),true);assert.equal(a.enabled.has('channel.raid'),false);
 for(const f of [a,b]){assert.equal(await f.page.locator('[data-subathon-event]').textContent(),'Clock rule unchanged');assert.ok(await f.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
});

test('read-only managed stream readiness mobile and desktop: explicit GET only, five own rows, no false display proof, stale clear',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 const source=await readFile(new URL('../../public/assets/admin-chatbot-stream-readiness.js',import.meta.url),'utf8');
 async function fixture(tenant,width){
  const page=await browser.newPage({viewport:{width,height:812}}),calls=[];let fail=false;
  await page.clock.install({time:new Date()});
  await page.route('https://'+tenant+'.test/**',async route=>{
   const r=route.request(),u=new URL(r.url());if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main><section data-managed-provider-source>Existing source control</section><textarea id="draft">original</textarea></main>'});
   assert.equal(u.pathname,'/api/admin/chatbot/managed-stream-readiness');assert.equal(u.search,'');calls.push(r.method());assert.equal(r.method(),'GET');
   if(fail)return route.fulfill({status:503});
   const types=['channel.follow','channel.subscribe','channel.subscription.gift','channel.cheer','channel.raid'];
   return route.fulfill({json:{code:'ok',sources:types.map((type,i)=>({type,state:tenant==='a'||i===0?'matched':'not_subscribed',sourceActive:tenant==='a'||i===0,alertActive:tenant==='a'||i===0})),overlayToken:'active',chat:{localRegistration:'verified',activation:'active',activeRevision:32},timerRuntime:'ready',receipts24h:tenant==='a'?4:0,nativeChatFlows:{draftRevision:32,rows:[{type:'stream.online',state:'dependency_not_verified'},{type:'stream.offline',state:'disabled'}]},displayProof:'not_measured',checkedAtMs:Date.now()}});
  });
  await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addScriptTag({content:source});const panel=page.locator('[data-managed-stream-readiness]');await panel.locator('summary').click();return {page,panel,calls,fail:()=>{fail=true;}};
 }
 const a=await fixture('a',375),b=await fixture('b',900);assert.deepEqual(a.calls,[]);assert.deepEqual(b.calls,[]);
 await a.panel.locator('[data-load]').click();await a.panel.getByText('A saját készenléti állapot ellenőrizve. Több helyi pillanatfelvétel, nem tényleges adásteszt.').waitFor();
 assert.equal(await a.panel.locator('[data-sources] li').count(),5);assert.match(await a.panel.locator('[data-sources]').textContent(),/Raid: Egyező Twitch-igazolás · saját forrás aktív · OBS engedélyezve/);
 assert.match(await a.panel.locator('[data-result]').textContent(),/Tényleges OBS-megjelenítésNem mért/);assert.deepEqual(b.calls,[]);
 await b.panel.locator('[data-load]').click();await b.panel.getByText(/A saját készenléti állapot ellenőrizve/u).waitFor();assert.match(await b.panel.locator('[data-sources]').textContent(),/Raid: Nincs kapcsolat/);
 await a.page.clock.runFor(31000);assert.equal(await a.panel.locator('[data-sources]').isVisible(),false);assert.equal(await a.panel.locator('[data-guide]').isVisible(),false);assert.equal(await a.panel.locator('[data-guide] button').count(),0);assert.deepEqual(a.calls,['GET']);
 a.fail();await a.panel.locator('[data-load]').click();await a.panel.getByText(/nem ellenőrizhető/u).waitFor();assert.equal(await a.panel.locator('[data-result]').isVisible(),false);assert.equal(await a.panel.locator('[data-guide]').isVisible(),false);assert.equal(await a.panel.locator('[data-guide] button').count(),0);
 for(const f of [a,b]){assert.equal(await f.page.locator('#draft').inputValue(),'original');assert.ok(await f.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
});

test('guided readiness all source failure states are reasoned conservatively; stale or denied snapshots never retain actions',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 const source=await readFile(new URL('../../public/assets/admin-chatbot-stream-readiness.js',import.meta.url),'utf8'),page=await browser.newPage({viewport:{width:320,height:900}}),calls=[];
 let phase=0;await page.clock.install({time:new Date()});
 const sets=[['not_subscribed','revoked','deleted','absent','disabled'],['unavailable','matched','matched','matched','matched']];
 await page.route('https://guided.test/**',async route=>{const r=route.request(),u=new URL(r.url());if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main><section data-managed-provider-source><details><summary>Existing control</summary><select data-type disabled><option value="channel.follow">follow</option><option value="channel.raid">raid</option></select><div data-proof hidden></div></details></section></main>'});assert.equal(u.pathname,'/api/admin/chatbot/managed-stream-readiness');assert.equal(r.method(),'GET');calls.push(r.method());if(phase===2)return route.fulfill({status:403});
  const types=['channel.follow','channel.subscribe','channel.subscription.gift','channel.cheer','channel.raid'];return route.fulfill({json:{code:'ok',sources:types.map((type,i)=>({type,state:sets[phase][i],sourceActive:phase===0?false:[null,false,true,true,true][i],alertActive:phase===0?false:[null,false,null,false,true][i]})),overlayToken:'active',chat:{localRegistration:'verified',activation:'active',activeRevision:32},timerRuntime:'ready',receipts24h:0,nativeChatFlows:{draftRevision:32,rows:[{type:'stream.online',state:'dependency_not_verified'},{type:'stream.offline',state:'disabled'}]},displayProof:'not_measured',checkedAtMs:Date.now()}});
 });
 await page.goto('https://guided.test/admin/chatbot');await page.addScriptTag({content:source});const panel=page.locator('[data-managed-stream-readiness]'),guide=panel.locator('[data-guide]');await panel.locator('summary').click();await panel.locator('[data-load]').click();await guide.waitFor({state:'visible'});assert.match(await guide.textContent(),/0\/5 helyileg/);assert.match(await guide.textContent(),/Nincs aktuális saját kapcsolat/);assert.match(await guide.textContent(),/Nem igazolt vagy kikapcsolt képesség/);
 phase=1;await panel.locator('[data-load]').click();await guide.waitFor({state:'visible'});const text=await guide.textContent();for(const phrase of ['1/5 helyileg','tárolt igazolás egyezik','Az OBS-engedély nem ellenőrizhető','OBS-értesítés külön nincs engedélyezve','helyi kapcsolat és az OBS-engedély rendben'])assert.ok(text.includes(phrase),phrase);
 await guide.locator('[data-source-type="channel.raid"]').click();assert.equal(await page.locator('[data-managed-provider-source] [data-type]').inputValue(),'channel.follow','busy existing control is preserved');assert.deepEqual(calls,['GET','GET']);assert.equal(await guide.isVisible(),false);
 await panel.locator('[data-load]').click();await guide.waitFor({state:'visible'});await page.clock.runFor(31000);assert.equal(await guide.locator('button').count(),0);assert.equal(await guide.isVisible(),false);
 phase=2;await panel.locator('[data-load]').click();await panel.getByText(/nem ellenőrizhető/u).waitFor();assert.equal(await guide.locator('button').count(),0);assert.deepEqual(calls,['GET','GET','GET','GET']);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
});
