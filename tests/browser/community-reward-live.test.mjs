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

test('viewer identity controls use same-origin status, optional normal forms and no token exposure or repeated provider request',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||process.env.CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:375,height:812}}),origin='https://reward.test',prefix='/api/public/viewer/twitch/',calls=[];let authenticated=true;
 await page.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());assert.equal(u.origin,origin);
  if(u.pathname==='/community/rewards')return route.fulfill({contentType:'text/html; charset=utf-8',body:`<aside data-viewer-login data-session="${prefix}session"><form data-viewer-start method="post" action="${prefix}start"><input type="hidden" name="confirm" value="true"><button>Belépés Twitch-csel</button></form><button data-viewer-check>Ellenőrzés</button><form hidden data-viewer-logout method="post" action="${prefix}logout"><input type="hidden" name="confirm" value="true"><button>Kijelentkezés</button></form><p data-viewer-message role="status"></p></aside>`});
  if(u.pathname===prefix+'session'){calls.push([u.pathname,req.method()]);return route.fulfill({json:{ok:true,authenticated}});}
  if(u.pathname===prefix+'logout'){calls.push([u.pathname,req.method(),req.postData()]);authenticated=false;return route.fulfill({status:303,headers:{Location:'/community/rewards'}});}
  return route.fulfill({status:404});
 });
 await page.goto(origin+'/community/rewards');await page.addScriptTag({content:script,type:'module'});await page.getByText('Twitch-azonosítás sikeres.',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Kijelentkezés'}).isVisible(),true);assert.equal(await page.getByRole('button',{name:'Belépés Twitch-csel'}).isVisible(),false);assert.equal(calls.length,1);
 authenticated=false;await page.getByRole('button',{name:'Ellenőrzés'}).click();await page.getByText('Nincs megerősített nézői munkamenet.',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Belépés Twitch-csel'}).isVisible(),true);assert.equal(await page.getByRole('button',{name:'Kijelentkezés'}).isVisible(),false);assert.equal(calls.length,2);
 assert.equal(await page.locator('[data-viewer-start]').getAttribute('action'),prefix+'start');assert.equal(await page.locator('[data-viewer-start] input').getAttribute('value'),'true');
});

test('private own reward history is separate from the public catalogue; inert text, own points and stale display clearing',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||process.env.CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:375,height:812}}),origin='https://reward.test',prefix='/api/public/viewer/twitch/',calls=[];let authorized=true;await page.clock.install({time:new Date()});
 await page.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());assert.equal(u.origin,origin);
  if(u.pathname==='/community/rewards')return route.fulfill({contentType:'text/html; charset=utf-8',body:`<aside data-viewer-login data-session="${prefix}session" data-rewards="${prefix}rewards"><form data-viewer-start method="post" action="${prefix}start"><button>Belépés Twitch-csel</button></form><button data-viewer-check>Saját pontjaim</button><form hidden data-viewer-logout><button>Kijelentkezés</button></form><p data-viewer-message role="status"></p><section hidden data-viewer-history><strong data-viewer-balance></strong><ul data-viewer-items></ul></section></aside>`});
  if(u.pathname===prefix+'rewards'){calls.push([u.pathname,req.method()]);return route.fulfill({json:authorized?{ok:true,authenticated:true,balance:123,items:[{title:'<img src=x onerror=alert(1)>',cost:3,status:'reserved',createdAtMs:Date.now()-1000,updatedAtMs:Date.now()}]}:{ok:true,authenticated:false}});}
  return route.fulfill({status:404});
 });
 await page.goto(origin+'/community/rewards');await page.addScriptTag({content:script,type:'module'});await page.locator('[data-viewer-history]').waitFor({state:'visible'});assert.match(await page.locator('[data-viewer-balance]').textContent(),/123 pont/);assert.match(await page.locator('[data-viewer-items]').textContent(),/<img src=x onerror=alert\(1\)>.*Függőben/u);assert.equal(await page.locator('img').count(),0);assert.equal(calls.length,1);
 await page.clock.runFor(60100);assert.equal(await page.locator('[data-viewer-history]').isVisible(),false);assert.equal(await page.locator('[data-viewer-items]').textContent(),'');assert.equal(calls.length,1);
 authorized=false;await page.getByRole('button',{name:'Saját pontjaim'}).click();await page.getByText('Nincs megerősített nézői munkamenet.',{exact:true}).waitFor();assert.equal(await page.locator('[data-viewer-history]').isVisible(),false);assert.equal(calls.length,2);
});

test('web redemption quote is visible only after private identity, confirmed once and retries same uncertain request ID',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||process.env.CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:375,height:812}}),origin='https://reward.test',prefix='/api/public/viewer/twitch/',api='/api/public/reward-shop/v1',key='a'.repeat(64),posts=[];
 await page.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());assert.equal(u.origin,origin);
  if(u.pathname==='/community/rewards')return route.fulfill({contentType:'text/html; charset=utf-8',body:`<main data-reward-web-public data-api="${api}" data-cover-base="${api}/cover/"><aside data-viewer-login data-session="${prefix}session" data-rewards="${prefix}rewards" data-redeem="${prefix}redeem"><form data-viewer-start><button>Belépés Twitch-csel</button></form><button data-viewer-check>Saját pontjaim</button><form hidden data-viewer-logout><button>Kijelentkezés</button></form><p data-viewer-message role="status"></p><section hidden data-viewer-history><strong data-viewer-balance></strong><ul data-viewer-items></ul></section><div hidden data-viewer-redeem-preview><p data-redeem-summary></p><button data-redeem-confirm>Beváltás megerősítése</button><button data-redeem-cancel>Mégse</button></div><p data-redeem-result role="status"></p></aside><section data-catalogue-grid><article><h2>Own reward</h2><button hidden data-web-redeem data-reward-id="coffee" data-offer-key="${key}" data-cost="3" data-title="Own reward">Webes beváltás</button></article></section><p data-catalogue-status hidden></p></main>`});
  if(u.pathname===prefix+'rewards')return route.fulfill({json:{ok:true,authenticated:true,balance:100,items:[]}});
  if(u.pathname===prefix+'redeem'){posts.push(req.postDataJSON());return route.fulfill({status:posts.length===1?409:200,json:posts.length===1?{ok:false,code:'VIEWER_REDEEM_UNCONFIRMED'}:{ok:true,status:'already_reserved',rewardId:'coffee',cost:3}});}
  return route.fulfill({status:404});
 });
 await page.goto(origin+'/community/rewards');await page.addScriptTag({content:script,type:'module'});const button=page.getByRole('button',{name:'Webes beváltás'});await button.waitFor();assert.equal(posts.length,0);
 await button.click();assert.match(await page.locator('[data-redeem-summary]').textContent(),/Own reward.*3 virtuális pont/u);assert.equal(posts.length,0);await page.getByRole('button',{name:'Mégse'}).click();assert.equal(posts.length,0);
 await button.click();await page.getByRole('button',{name:'Beváltás megerősítése'}).click();await page.getByText(/eredménye nem igazolható/u).waitFor();assert.equal(posts.length,1);assert.deepEqual(Object.keys(posts[0]).sort(),['confirm','offerKey','requestId','rewardId']);assert.equal(posts[0].confirm,true);
 await page.getByRole('button',{name:'Saját pontjaim'}).click();await button.waitFor();await button.click();await page.getByRole('button',{name:'Beváltás megerősítése'}).click();await page.getByText('Ez a kérés már rögzítve volt.',{exact:true}).waitFor();assert.equal(posts.length,2);assert.equal(posts[0].requestId,posts[1].requestId);
});
