import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const script=await readFile(new URL('../../public/assets/community-point-drop-public.js',import.meta.url),'utf8');
test('point drop visitor card exact same-origin custom and hosted routes; countdown, aggregate refresh, revoke and invalid data fail closed',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 async function fixture(host,api,invalid=false){
  const page=await browser.newPage({viewport:{width:375,height:812}}),calls=[],projection={command:'!ponteso',amount:3,claimed:2,maxClaims:10,audience:'viewer',remainingMs:60000};
  await page.clock.install({time:new Date()});
  let response=0;
  await page.route('https://'+host+'/**',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.pathname==='/community/point-drop'||u.pathname==='/creator/b/point-drop')return route.fulfill({contentType:'text/html',body:`<main data-point-drop-public data-api="${api}" data-remaining="60000"><section id="point-drop-live"><code id="claim-command">!ponteso</code><p id="claim-amount">3 pont</p><p id="claim-audience">Minden jogosult nézőnek</p><progress id="claim-progress" max="10" value="0"></progress><p id="claim-total">0/10</p><p id="remaining"></p></section><p id="point-drop-status" hidden></p></main>`});
   calls.push({path:u.pathname,method:req.method(),headers:req.headers()});
   if(u.pathname!==api)return route.fulfill({status:404});
   if(++response===1)return route.fulfill({json:{ok:true,data:invalid?{...projection,command:'<script>'}:projection}});
   return route.fulfill({status:404,json:{ok:false}});
  });
  await page.goto('https://'+host+(api.startsWith('/creator/')?'/creator/b/point-drop':'/community/point-drop'));
  await page.addScriptTag({content:script,type:'module'});return {page,calls};
 }
 const a=await fixture('a.test','/api/public/point-drop/v1'),b=await fixture('b.test','/creator/b/published-point-drop',true);
 await a.page.locator('#remaining').getByText(/60 mp/u).waitFor();
 await a.page.clock.runFor(2500);assert.match(await a.page.locator('#remaining').textContent(),/58 mp/u);
 let poll=a.page.waitForResponse(r=>r.url().endsWith('/api/public/point-drop/v1'));await a.page.clock.runFor(13000);await poll;await a.page.locator('#claim-total').getByText(/2 \/ 10.*6 pont/u).waitFor();assert.equal(await a.page.locator('#claim-progress').getAttribute('value'),'2');
 poll=b.page.waitForResponse(r=>r.url().endsWith('/creator/b/published-point-drop'));await b.page.clock.runFor(15100);await poll;await b.page.locator('#point-drop-live').waitFor({state:'hidden'});
 poll=a.page.waitForResponse(r=>r.url().endsWith('/api/public/point-drop/v1'));await a.page.clock.runFor(15000);await poll;await a.page.locator('#point-drop-live').waitFor({state:'hidden'});assert.match(await a.page.locator('#point-drop-status').textContent(),/nincs elérhető/u);
 assert.equal(a.calls.length,2);assert.equal(b.calls.length,1);for(const f of [a,b])assert.ok(f.calls.every(c=>c.method==='GET'&&!c.headers.cookie&&!c.headers.authorization));
});
