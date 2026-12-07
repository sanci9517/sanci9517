import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync,existsSync} from 'node:fs';
import {chromium} from 'playwright';
const origin='https://tenant.example.test';
const file=path=>readFileSync(new URL('../../public'+path,import.meta.url),'utf8');

test('tenant dashboard edits only relative APIs, respects the site role and fits mobile',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||process.env.CHROMIUM_EXECUTABLE_PATH||(existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined),args:['--no-sandbox']});
 t.after(()=>browser.close());
 const context=await browser.newContext({timezoneId:'Europe/Budapest',viewport:{width:390,height:900}});
 const page=await context.newPage();const calls=[];let role='admin',name='Own creator',rows=[];
 await page.route(origin+'/**',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname,method=req.method();
  const success=data=>route.fulfill({status:200,json:{ok:true,data}});
  if(path==='/admin')return route.fulfill({contentType:'text/html',body:file('/admin-tenant-home.html').replace('__TENANT_ROLE__',role).replace('__TENANT_SITE_NAME__','Own creator')});
  if(path==='/assets/admin-tenant-home.js')return route.fulfill({contentType:'application/javascript',body:file(path)});
  if(path==='/assets/admin-tenant-home.css')return route.fulfill({contentType:'text/css',body:file(path)});
  if(path==='/admin/login')return route.fulfill({contentType:'text/html',body:'Logged out'});
  if(!path.startsWith('/api/'))return route.fulfill({status:404});
  const body=req.postDataJSON();calls.push({path,method,body});
  if(path==='/api/auth/session')return success({authenticated:true,user:{displayName:'Creator',role}});
  if(path==='/api/auth/logout')return success({loggedOut:true});
  if(path==='/api/admin/settings'){assert.equal(role,'admin');if(method==='PUT')name=body.siteName;return success({siteName:name,tagline:''});}
  if(path==='/api/admin/schedule'){
   assert.notEqual(role,'viewer');
   if(method==='POST')rows.push({id:'local-event',...body});
   if(method==='PUT')rows=rows.map(row=>row.id===body.id?{...row,...body}:row);
   if(method==='DELETE')rows=rows.filter(row=>row.id!==body.id);
   return success(method==='GET'?rows:method==='DELETE'?{deleted:true}:rows[0]);
  }
  return route.fulfill({status:404});
 });
 await page.goto(origin+'/admin');
 await page.locator('#save-settings:enabled').waitFor();
 await page.locator('#name').fill('My individual brand');
 await page.locator('#save-settings').click();
 await page.waitForFunction(()=>document.querySelector('h1')?.textContent==='My individual brand');
 await page.locator('#event-title').fill('Own stream');
 await page.locator('#event-platform').fill('Twitch');
 await page.locator('#event-start').fill('2027-01-03T19:00');
 await page.locator('#save-event:enabled').click();
 await page.getByText('Own stream',{exact:true}).waitFor();
 assert.equal(rows[0].startsAt,'2027-01-03T18:00:00.000Z');
 await page.getByRole('button',{name:'Szerkesztés',exact:true}).click();
 await page.locator('#event-title').fill('Changed own stream');
 await page.locator('#save-event').click();
 await page.getByText('Changed own stream',{exact:true}).waitFor();
 page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Törlés',exact:true}).click();
 await page.getByText('Még nincs adás.',{exact:true}).waitFor();
 assert.equal(rows.length,0);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 assert.doesNotMatch(await page.locator('body').innerText(),/Sanci9517/);
 assert.ok(calls.every(c=>!c.body||!('siteId' in c.body)),'client never selects a tenant through its payload');
 role='viewer';calls.length=0;await page.reload();
 await page.getByText('Creator · Megtekintő',{exact:true}).waitFor();
 assert.equal(await page.locator('#settings-panel').isVisible(),false);assert.equal(await page.locator('#schedule-panel').isVisible(),false);
 assert.deepEqual(calls.map(c=>c.path),['/api/auth/session']);
 await page.locator('#logout').click();await page.waitForURL(origin+'/admin/login');
});
