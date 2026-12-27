import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const script=await readFile(new URL('../../public/assets/admin-community-visual-choice.js',import.meta.url),'utf8'),css=await readFile(new URL('../../public/assets/admin-community-quote-library.css',import.meta.url),'utf8');
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest();
function choice(a){const seed='ab'.repeat(32),optionsDigest=digest([a.plan.title,a.plan.options]).toString('hex'),n=a.plan.options.length,limit=Math.floor(2**32/n)*n;for(let i=0;i<32;i++){const value=digest([seed,optionsDigest,optionsDigest,1,i]).readUInt32BE();if(value<limit)return{requestId:a.requestId,...a.plan,seed,optionsDigest,selectedIndex:value%n,recordedAtMs:Date.now()};}throw Error();}
test('actual mobile visual selector: explicit local preview, verified choice and no republish or automatic retry',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 async function fixture(tenant,{disabled=false}={}){
 const page=await browser.newPage({viewport:{width:375,height:812},reducedMotion:'reduce'}),calls=[],rows=[],context=tenant.repeat(64);let bad=false;
 await page.route('https://'+tenant+'.test/**',async route=>{
 const req=route.request(),u=new URL(req.url());
 if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main id="main"><div id="'+(tenant==='a'?'commands':'tenant-command-list')+'"></div><textarea id="draft">original</textarea></main><style>'+css+'</style>'});
 if(u.pathname!=='/api/admin/community/visual-choice')return route.fulfill({status:404});calls.push(req.method());if(disabled)return route.fulfill({status:503,json:{code:'disabled'}});
 if(req.method()==='GET')return route.fulfill({json:{code:'ok',context,choices:rows}});
 const a=req.postDataJSON();assert.equal(a.confirm,true);assert.equal(a.context,context);assert.equal(a.action,'select');assert.equal(Object.hasOwn(a,'seed'),false);
 const r=choice(a);rows.unshift(r);return route.fulfill({json:{code:'ok',context,choice:bad?{...r,selectedIndex:(r.selectedIndex+1)%r.options.length}:r}});
 });
 await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addScriptTag({content:script});const p=page.locator('[data-visual-choice]');await p.locator('summary').click();assert.equal(calls.length,0);await p.locator('[data-load]').click();await p.locator('[data-status]').getByText(disabled?/nem elérhető/u:/0 ellenőrzött saját/u).waitFor();
 const fill=async name=>{await p.locator('[data-title]').fill(name);await p.locator('[data-options]').fill('A\nB\nC');};
 return {page,p,calls,rows,fill,bad:()=>{bad=true;}};
 }
 const a=await fixture('a'),b=await fixture('b'),d=await fixture('d',{disabled:true});assert.equal(await d.p.locator('[data-preview]').isDisabled(),true);
 await a.fill('Első <img src=bad> választás');await a.p.locator('[data-options]').fill('A\na');await a.p.locator('[data-preview]').click();assert.equal(await a.p.locator('[data-confirm]').isVisible(),false);await a.p.locator('[data-options]').fill('A\nB\nC');await a.p.locator('[data-preview]').click();assert.equal(await a.p.locator('img').count(),0);assert.deepEqual(a.calls,['GET']);
 await a.p.locator('[data-options]').fill('A\nB\nD');assert.equal(await a.p.locator('[data-confirm]').isVisible(),false);await a.p.locator('[data-preview]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText(/A választás naplózva/u).waitFor();await a.p.locator('canvas').waitFor({state:'visible'});assert.match(await a.p.locator('[data-selected]').textContent(),new RegExp(a.rows[0].options[a.rows[0].selectedIndex]));assert.equal(b.rows.length,0);
 await b.fill('Második saját választás');await b.p.locator('[data-preview]').click();b.bad();await b.p.locator('[data-confirm]').click();await b.p.getByText(/eredménye nem igazolható/u).waitFor();assert.equal(await b.p.locator('canvas').isVisible(),false);assert.deepEqual(b.calls,['GET','POST']);
 for(const f of [a,b,d]){assert.equal(await f.page.locator('#draft').inputValue(),'original');assert.ok(await f.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
});
