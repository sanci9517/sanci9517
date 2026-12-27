import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const script=await readFile(new URL('../../public/assets/admin-community-round-authoring.js',import.meta.url),'utf8'),css=await readFile(new URL('../../public/assets/admin-community-quote-library.css',import.meta.url),'utf8');
test('real mobile round authoring: explicit own draft/open/close; giveaway free and no auto read or publication',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 async function fixture(tenant){
 const page=await browser.newPage({viewport:{width:375,height:812}}),calls=[],context=tenant.repeat(64),id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';let round=null;
 const version=()=>(round?.status==='draft'?'d':round?.status==='open'?'e':round?.status==='closed'?'f':'c').repeat(64);
 const state=()=>({kind:'giveaway',version:version(),roundId:round?id:null,title:round?.title??null,rules:round?.rules??null,status:round?.status??null,capacity:round?.capacity??null,requiredRole:round?.requiredRole??null,deadlineAtMs:round?.deadlineAtMs??null,waitingCount:0,entryCount:0,bindingCurrent:true,actions:{create:!round||round.status==='closed',open:round?.status==='draft',close:round?.status==='open',cancel:round?.status==='draft'}});
 await page.route('https://'+tenant+'.test/**',async route=>{
 const r=route.request(),u=new URL(r.url());if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main><div id="'+(tenant==='a'?'commands':'tenant-command-list')+'"></div></main><style>'+css+'</style>'});
 assert.equal(u.pathname,'/api/admin/community/round-authoring');calls.push(r.method());if(r.method()==='GET')return route.fulfill({json:{code:'ok',context,rounds:[state()]}});
 const a=r.postDataJSON();assert.equal(a.confirm,true);assert.equal(a.context,context);assert.equal(a.expectedVersion,version());assert.equal(a.kind,'giveaway');if(a.action==='create'){assert.equal(a.plan.capacity,500);assert.equal(a.plan.requiredRole,'all');round={...a.plan,status:'draft'};}else{assert.equal(a.roundId,id);round.status=a.action==='open'?'open':'closed';}return route.fulfill({json:{code:'ok',context,roundId:id,action:a.action}});
 });await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addScriptTag({content:script});const p=page.locator('[data-round-authoring]');await p.locator('summary').click();assert.equal(calls.length,0);
 const load=async()=>{await p.locator('[data-load]').click();await p.getByText('Saját fordulók ellenőrizve.').waitFor();await p.locator('[data-kind]').selectOption('giveaway');};await load();return{page,p,calls,load,round:()=>round};
 }
 const a=await fixture('a'),b=await fixture('b');await a.p.locator('[data-action]').selectOption('create');await a.p.locator('[data-title]').fill('Saját <img src=bad>');await a.p.locator('[data-rules]').fill('Ingyenes');assert.equal(await a.p.locator('[data-role]').isDisabled(),true);assert.equal(await a.p.locator('[data-capacity]').isDisabled(),true);await a.p.locator('[data-preview]').click();assert.deepEqual(a.calls,['GET']);assert.match(await a.p.locator('pre').textContent(),/500 férőhely/);assert.equal(await a.p.locator('img').count(),0);
 await a.p.locator('[data-confirm]').click();await a.p.getByText(/A művelet rögzítve/u).waitFor();assert.equal(a.round().status,'draft');assert.equal(b.round(),null);
 await a.load();await a.p.locator('[data-action]').selectOption('open');await a.p.locator('[data-preview]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText(/A művelet rögzítve/u).waitFor();assert.equal(a.round().status,'open');
 await a.load();await a.p.locator('[data-action]').selectOption('close');await a.p.locator('[data-preview]').click();assert.match(await a.p.locator('pre').textContent(),/nem történik sorsolás/);await a.p.locator('[data-confirm]').click();await a.p.getByText(/A művelet rögzítve/u).waitFor();assert.equal(a.round().status,'closed');
 await b.p.locator('[data-action]').selectOption('create');await b.p.locator('[data-title]').fill('B');await b.p.locator('[data-rules]').fill('Ingyenes');await b.p.locator('[data-preview]').click();await b.page.evaluate(()=>document.dispatchEvent(new CustomEvent('chatbot-workspace-invalidated')));assert.equal(await b.p.locator('[data-confirm]').isVisible(),false);assert.deepEqual(b.calls,['GET']);
 assert.ok(await a.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(a.calls,['GET','POST','GET','POST','GET','POST']);
 for(const f of ['admin-chatbot.html','admin-tenant-chatbot.html','admin-community.html'])assert.match(await readFile(new URL('../../public/'+f,import.meta.url),'utf8'),/admin-community-round-authoring\.js\?v=1/);
});
