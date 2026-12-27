import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const script=await readFile(new URL('../../public/assets/admin-community-giveaway-draw.js',import.meta.url),'utf8'),css=await readFile(new URL('../../public/assets/admin-community-quote-library.css',import.meta.url),'utf8');
test('real mobile free giveaway draw: explicit confirmation, private selected result, unique redraw and no auto publication',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 async function fixture(tenant){
 const page=await browser.newPage({viewport:{width:375,height:812}}),calls=[],context=tenant.repeat(64),id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';let count=0;
 const version=()=>String(count).repeat(64),state=()=>({roundId:id,title:'Saját '+tenant,eligibleCount:2,drawnCount:count,availableCount:2-count,version:version(),latest:count?{login:'viewer'+count,drawNumber:count,seed:'a'.repeat(64),snapshotDigest:'b'.repeat(64),candidateDigest:'c'.repeat(64),candidateCount:3-count,selectedIndex:0,drawnAtMs:Date.now(),published:false}:null});
 await page.route('https://'+tenant+'.test/**',async route=>{
 const r=route.request(),u=new URL(r.url());if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main><div id="'+(tenant==='a'?'commands':'tenant-command-list')+'"></div></main><style>'+css+'</style>'});
 assert.equal(u.pathname,'/api/admin/community/giveaway-draw');calls.push(r.method());if(r.method()==='GET')return route.fulfill({json:{code:'ok',context,target:state()}});
 const a=r.postDataJSON();assert.equal(a.confirm,true);assert.equal(a.context,context);assert.equal(a.expectedVersion,version());assert.equal(a.roundId,id);assert.deepEqual(Object.keys(a).sort(),['action','confirm','context','expectedVersion','requestId','roundId']);assert.equal(a.action,'draw');count++;return route.fulfill({json:{code:'ok',context,result:{roundId:id,login:'viewer'+count,drawNumber:count,published:false}}});
 });await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addScriptTag({content:script});const p=page.locator('[data-giveaway-draw]');await p.locator('summary').first().click();assert.equal(calls.length,0);
 const load=async()=>{await p.locator('[data-load]').click();await p.getByText('Saját lezárt jelentkezők ellenőrizve.').waitFor();};await load();return{page,p,calls,load,count:()=>count};
 }
 const a=await fixture('a'),b=await fixture('b');await a.p.locator('[data-preview]').click();assert.deepEqual(a.calls,['GET']);assert.match(await a.p.locator('[data-proof] pre').textContent(),/nincs közzététel/);await a.p.locator('[data-confirm]').click();await a.p.getByText(/Privát húzás rögzítve: viewer1/u).waitFor();assert.equal(a.count(),1);assert.equal(b.count(),0);assert.equal(await a.p.locator('[data-preview]').isDisabled(),true);
 await a.load();await a.p.getByText(/viewer1 · még privát/u).waitFor();await a.p.locator('[data-audit] summary').click();assert.match(await a.p.locator('[data-audit] pre').textContent(),/SHA-256 rejection v1/);
 await a.p.locator('[data-preview]').click();assert.match(await a.p.locator('[data-proof] pre').textContent(),/2. húzás · 1 jogosult/);await a.p.locator('[data-confirm]').click();await a.p.getByText(/Privát húzás rögzítve: viewer2/u).waitFor();await a.load();assert.equal(await a.p.locator('[data-preview]').isDisabled(),true);
 await b.p.locator('[data-preview]').click();await b.page.evaluate(()=>document.dispatchEvent(new CustomEvent('chatbot-workspace-invalidated')));assert.equal(await b.p.locator('[data-confirm]').isVisible(),false);assert.deepEqual(b.calls,['GET']);
 assert.deepEqual(a.calls,['GET','POST','GET','POST','GET']);assert.ok(await a.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 for(const f of ['admin-chatbot.html','admin-tenant-chatbot.html','admin-community.html'])assert.match(await readFile(new URL('../../public/'+f,import.meta.url),'utf8'),/admin-community-giveaway-draw\.js\?v=1/);
});
