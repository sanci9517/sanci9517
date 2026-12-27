import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const script=await readFile(new URL('../../public/assets/community-reward-web.js',import.meta.url),'utf8');
test('viewer reward catalogue refreshes bounded stock and authorized cover, clears revoked/invalid data without foreign request',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:375,height:812}}),calls=[],origin='https://reward.test',api='/api/public/reward-shop/v1',coverBase=api+'/cover/';
 const initial={rewardId:'coffee',title:'Alpha',description:null,cost:3,remaining:2,cooldownSeconds:60,available:true},image=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lE8AAAAASUVORK5CYII=','base64');let n=0;
 await page.clock.install({time:new Date()});
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());if(url.origin!==origin)throw Error('foreign request');
  if(url.pathname==='/community/rewards')return route.fulfill({contentType:'text/html; charset=utf-8',body:`<main data-reward-web-public data-api="${api}" data-cover-base="${coverBase}"><section data-catalogue-grid><article><h2>Alpha</h2><p>2 elérhető</p></article></section><p data-catalogue-status hidden></p></main>`});
  calls.push({path:url.pathname,method:req.method(),headers:req.headers()});
  if(url.pathname===coverBase+'coffee')return route.fulfill({contentType:'image/png',body:image});
  if(url.pathname!==api)return route.fulfill({status:404});
  n++;if(n===1)return route.fulfill({json:{ok:true,data:{pointsKind:'sanci_virtual',items:[{...initial,remaining:1,hasCover:true,coverVersion:1,coverKey:"a".repeat(64)}]}}});
  if(n===2)return route.fulfill({json:{ok:true,data:{pointsKind:'sanci_virtual',items:[{...initial,remaining:0,available:false}]}}});
  return route.fulfill({json:{ok:true,data:{pointsKind:'sanci_virtual',items:[{...initial,coverURL:'https://evil.test/image.jpg'}]}}});
 });
 await page.goto(origin+'/community/rewards');await page.addScriptTag({content:script,type:'module'});assert.match(await page.locator('[data-catalogue-grid]').textContent(),/2 elérhető/);
 let poll=page.waitForResponse(r=>r.url().endsWith(api));await page.clock.runFor(30100);await poll;await page.getByText(/1 elérhető/u).waitFor();assert.equal(await page.locator('img').getAttribute('src'),coverBase+'coffee');assert.match(await page.locator('code').textContent(),/!bevalt coffee/);
 poll=page.waitForResponse(r=>r.url().endsWith(api));await page.clock.runFor(30100);await poll;await page.getByText(/Jelenleg elfogyott/u).waitFor();assert.equal(await page.locator('img').count(),0);assert.equal(await page.locator('code').count(),0);
 poll=page.waitForResponse(r=>r.url().endsWith(api));await page.clock.runFor(30100);await poll;await page.locator('[data-catalogue-grid]').waitFor({state:'hidden'});assert.match(await page.locator('[data-catalogue-status]').textContent(),/nem elérhető/u);assert.ok(calls.every(c=>c.method==='GET'&&!c.headers.authorization&&!c.headers.cookie));
});
