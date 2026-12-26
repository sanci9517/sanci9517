import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
import {TWITCH_PERMISSION_GROUPS,TWITCH_PERMISSION_PRESETS,TWITCH_PERMISSION_CATALOG_VERSION} from '../../src/core/twitch-permission-catalog.ts';
const root=resolve(import.meta.dirname,'../../public');
test('permission picker preserves existing grants, supports presets and individually confirmed selections',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:844}});const html=(await readFile(resolve(root,'admin-integrations.html'),'utf8')).replace(/<script[^>]*admin-integrations\.js[^>]*><\/script>/u,'').replace(/<link rel="stylesheet"[^>]*>/gu,'');
 const catalog={version:TWITCH_PERMISSION_CATALOG_VERSION,groups:TWITCH_PERMISSION_GROUPS,presets:TWITCH_PERMISSION_PRESETS};let redirected=null;
 await page.route('https://creator.example.test/**',async route=>{const url=new URL(route.request().url());if(url.pathname==='/api/integrations/twitch/connect'){redirected=url;return route.fulfill({status:200,body:'mock Twitch redirect'});}return route.fulfill({status:200,contentType:'text/html',body:html})});
 await page.goto('https://creator.example.test/admin/integrations?provider=twitch&permission=chat#twitch-permission-title');
 await page.evaluate(catalog=>{window.fetch=async()=>new Response(JSON.stringify({ok:true,data:{schemaReady:true,providers:[{provider:'twitch',configured:true,permissionCatalog:catalog,requestedScopes:catalog.groups.flatMap(g=>g.scopes),connection:{connected:true,account:{name:'channel'},scopes:['user:write:chat'],accessTokenExpiresAt:'2099-01-01'}}]}}),{headers:{'Content-Type':'application/json'}})},catalog);
 await page.addStyleTag({path:resolve(root,'admin-integrations.css')});
 await page.addStyleTag({path:resolve(root,'assets/admin-v3-provider-workspaces.css')});
 await page.addStyleTag({path:resolve(root,'assets/admin-v3-catalogs.css')});
 await page.addScriptTag({path:resolve(root,'admin-integrations.js')});
 const picker=page.locator('.twitch-permission-picker');await picker.waitFor();assert.equal(await picker.locator('[data-permission-group=chat]').getAttribute('open'),'');
 await picker.getByLabel('Jogosultság keresése').fill('channel:manage:polls');assert.equal(await picker.locator('[data-permission-group=chat]').isHidden(),true);assert.equal(await picker.locator('[data-permission-group=interactions]').isVisible(),true);
 await picker.getByLabel('Jogosultság keresése').fill('');assert.equal(await picker.locator('[data-permission-group=chat]').isVisible(),true);
 const old=picker.getByLabel('user:write:chat · már megadva');assert.equal(await old.isChecked(),true);assert.equal(await old.isDisabled(),true);
 await picker.getByRole('button',{name:'Statisztika',exact:true}).click();await picker.getByText(/7 kiválasztott · 6 új/).waitFor();
 await picker.locator('[data-permission-group=insights] summary').click();await picker.locator('[data-permission-group=insights]').getByRole('button',{name:'Új engedélyek törlése ebből a csoportból'}).click();await picker.getByText(/1 kiválasztott · 0 új/).waitFor();assert.equal(await old.isChecked(),true);
 await picker.getByRole('button',{name:'Statisztika',exact:true}).click();await picker.getByText(/7 kiválasztott · 6 új/).waitFor();
 const power=picker.locator('[data-permission-group=power-ups]');await power.locator('summary').click();const manage=power.getByLabel('channel:manage:power_ups');assert.equal(await manage.isChecked(),false);await manage.check();await picker.getByText(/8 kiválasztott · 7 új/).waitFor();await manage.uncheck();await picker.getByText(/7 kiválasztott · 6 új/).waitFor();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 const button=picker.getByRole('button',{name:'Jogosultságok újraengedélyezése'});page.once('dialog',d=>d.dismiss());await button.click();assert.equal(redirected,null);
 page.once('dialog',d=>d.accept());await button.click();await page.waitForURL(/\/api\/integrations\/twitch\/connect\?/);assert.equal(redirected.searchParams.get('preset'),'custom');assert.equal(redirected.searchParams.getAll('scope').length,7);assert.ok(redirected.searchParams.getAll('scope').includes('user:write:chat'));assert.ok(!redirected.searchParams.getAll('scope').includes('user:manage:whispers'));
});
test('pending Twitch disconnect exposes only explicit local reconciliation, not reconnect',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:844}});const html=(await readFile(resolve(root,'admin-integrations.html'),'utf8')).replace(/<script[^>]*admin-integrations\.js[^>]*><\/script>/u,'').replace(/<link rel="stylesheet"[^>]*>/gu,'');
 let writes=[];await page.route('https://creator.example.test/**',async route=>route.fulfill({status:200,contentType:'text/html',body:html}));
 await page.goto('https://creator.example.test/admin/integrations?provider=twitch');
 await page.exposeFunction('recordWrite',body=>writes.push(body));
 await page.evaluate(catalog=>{window.fetch=async(url,options)=>{if(String(url).includes('disconnect-reconcile')){await window.recordWrite(JSON.parse(options.body));return new Response(JSON.stringify({ok:true,data:{localDisconnected:true,providerRevocationVerified:false}}))}return new Response(JSON.stringify({ok:true,data:{schemaReady:true,providers:[{provider:'twitch',configured:true,permissionCatalog:catalog,connection:{id:'generation',connected:false,status:'revocation_pending',account:{name:'channel'},scopes:[]}}]}}),{headers:{'Content-Type':'application/json'}})}},{version:TWITCH_PERMISSION_CATALOG_VERSION,groups:TWITCH_PERMISSION_GROUPS,presets:TWITCH_PERMISSION_PRESETS});
 await page.addScriptTag({path:resolve(root,'admin-integrations.js')});
 const finish=page.getByRole('button',{name:'Helyi leválasztás lezárása'});await finish.waitFor();
 assert.equal(await page.locator('.twitch-permission-picker').count(),0);
 assert.equal(await page.getByRole('link',{name:'Fiók csatlakoztatása'}).count(),0);
 page.once('dialog',d=>d.dismiss());await finish.click();assert.equal(writes.length,0);
 page.once('dialog',d=>d.accept());await finish.click();await page.waitForFunction(()=>document.body.textContent.includes('A helyi kapcsolat törölve'));
 assert.deepEqual(writes,[{confirmedProviderRemoval:true,connectionId:'generation'}]);
});
test('current catalog exposes a one-click managed channel permission and reports safe validation errors',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const html=(await readFile(resolve(root,'admin-integrations.html'),'utf8')).replace(/<script[^>]*admin-integrations\.js[^>]*><\/script>/u,'').replace(/<link rel="stylesheet"[^>]*>/gu,'');
 let redirected=null;
 await page.route('https://creator.example.test/**',async route=>{const url=new URL(route.request().url());if(url.pathname==='/api/integrations/twitch/connect'){redirected=url;return route.fulfill({status:200,body:'mock Twitch redirect'});}return route.fulfill({status:200,contentType:'text/html',body:html})});
 await page.goto('https://creator.example.test/admin/integrations?provider=twitch&permission=managed-bot#twitch-permission-title');
 await page.evaluate(catalog=>{window.fetch=async url=>String(url).endsWith('/validation')?new Response(JSON.stringify({ok:false,error:{code:'TWITCH_TOKEN_VALIDATION_TIMEOUT'}}),{status:504}):new Response(JSON.stringify({ok:true,data:{schemaReady:true,providers:[{provider:'twitch',configured:true,permissionCatalog:catalog,connection:{connected:true,account:{name:'channel'},scopes:['user:write:chat'],accessTokenExpiresAt:'2099-01-01'}}]}}))},{version:TWITCH_PERMISSION_CATALOG_VERSION,groups:TWITCH_PERMISSION_GROUPS,presets:TWITCH_PERMISSION_PRESETS});
 await page.addStyleTag({path:resolve(root,'admin-integrations.css')});await page.addScriptTag({path:resolve(root,'admin-integrations.js')});
 await page.getByRole('button',{name:'Kapcsolat ellenőrzése'}).click();await page.getByText(/időtúllépés miatt nem válaszolt/).waitFor();
 const action=page.getByRole('button',{name:'Chatbot csatornaengedély megadása'});await action.click();
 const picker=page.locator('.twitch-permission-picker');assert.ok(await picker.getByLabel('channel:bot',{exact:true}).isChecked());assert.ok(await picker.getByLabel('user:write:chat · már megadva').isChecked());assert.equal(redirected,null);
 const submit=picker.getByRole('button',{name:'Jogosultságok újraengedélyezése'});page.once('dialog',d=>d.accept());await submit.click();await page.waitForURL(/\/api\/integrations\/twitch\/connect\?/);assert.deepEqual(redirected.searchParams.getAll('scope').sort(),['channel:bot','user:write:chat']);
});

test("managed moderator setup preselects only the two required scopes in addition to existing grants",async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:900}});
 const html=(await readFile(resolve(root,"admin-integrations.html"),"utf8")).replace(/<script[^>]*admin-integrations\.js[^>]*><\/script>/u,"").replace(/<link rel="stylesheet"[^>]*>/gu,"");
 let redirected=null;
 await page.route("https://creator.example.test/**",async route=>{const url=new URL(route.request().url());if(url.pathname==="/api/integrations/twitch/connect"){redirected=url;return route.fulfill({status:200,body:"mock Twitch redirect"});}return route.fulfill({status:200,contentType:"text/html",body:html});});
 await page.goto("https://creator.example.test/admin/integrations?provider=twitch&permission=roles&setup=managed-bot-moderator#twitch-permission-title");
 await page.evaluate(catalog=>{window.fetch=async()=>new Response(JSON.stringify({ok:true,data:{schemaReady:true,providers:[{provider:"twitch",configured:true,permissionCatalog:catalog,connection:{connected:true,account:{name:"channel"},scopes:["user:write:chat"],accessTokenExpiresAt:"2099-01-01"}}]}}));},{version:TWITCH_PERMISSION_CATALOG_VERSION,groups:TWITCH_PERMISSION_GROUPS,presets:TWITCH_PERMISSION_PRESETS});
 await page.addStyleTag({path:resolve(root,"admin-integrations.css")});await page.addScriptTag({path:resolve(root,"admin-integrations.js")});
 const picker=page.locator(".twitch-permission-picker");
 assert.ok(await picker.getByLabel("channel:manage:moderators",{exact:true}).isChecked());
 assert.ok(await picker.getByLabel("channel:bot",{exact:true}).isChecked());
 assert.ok(await picker.getByLabel("user:write:chat · már megadva",{exact:true}).isChecked());
 assert.equal(await picker.locator("input[type=checkbox]:checked").count(),3);assert.equal(redirected,null);
 const submit=picker.getByRole("button",{name:"Jogosultságok újraengedélyezése"});
 page.once("dialog",d=>d.accept());await submit.click();await page.waitForURL(/\/api\/integrations\/twitch\/connect\?/);assert.deepEqual(redirected.searchParams.getAll("scope").sort(),["channel:bot","channel:manage:moderators","user:write:chat"]);
});

test('Twitch workspace launchpad and task permission handoff reflect stored scopes without performing writes',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const html=(await readFile(resolve(root,'admin-integrations.html'),'utf8')).replace(/<script[^>]*admin-integrations\.js[^>]*><\/script>/u,'').replace(/<link rel="stylesheet"[^>]*>/gu,'');
 const catalog={version:TWITCH_PERMISSION_CATALOG_VERSION,groups:TWITCH_PERMISSION_GROUPS,presets:TWITCH_PERMISSION_PRESETS};
 let writes=[],redirects=[];
 await page.route('https://creator.example.test/**',async route=>{
  const url=new URL(route.request().url());
  if(url.pathname==='/api/integrations/twitch/connect'){redirects.push(url);return route.fulfill({status:200,body:'mock Twitch redirect'});}
  if(url.pathname==='/api/integrations')return route.fulfill({json:{ok:true,data:{schemaReady:true,providers:[{provider:'twitch',configured:true,permissionCatalog:catalog,connection:{connected:true,account:{id:'123',name:'channel'},scopes:['channel:read:ads','moderator:manage:chat_settings','user:write:chat'],accessTokenExpiresAt:'2099-01-01'}}]}}});
  if(url.pathname.startsWith('/api/')){if(route.request().method()!=='GET')writes.push(url.pathname);return route.fulfill({status:404,json:{ok:false,error:{code:'NOT_FOUND'}}});}
  return route.fulfill({status:200,contentType:'text/html',body:html});
 });
 async function load(url){await page.goto(url);await page.addStyleTag({path:resolve(root,'admin-integrations.css')});await page.addStyleTag({path:resolve(root,'admin-stream-workspace.css')});await page.addScriptTag({path:resolve(root,'admin-integrations.js')});}
 await load('https://creator.example.test/admin/twitch');
 await page.locator('.v3-twitch-extra > summary').click();
 const launcher=page.getByRole('region',{name:'Mit szeretnél csinálni?'});
 await launcher.waitFor();
 assert.equal(await launcher.locator('button').count(),10);
 assert.equal(await page.locator('.scope-disclosure').getAttribute('open'),null);
 await launcher.getByRole('button',{name:/^Chat és chatbot/}).click();
 await page.waitForURL(/#twitch-chat$/);
 assert.equal(await page.locator('#twitch-module-chat-tab').getAttribute('aria-selected'),'true');
 const task=id=>page.locator(`[data-task-id="${id}"]`);
 assert.equal(await task('chat-send').locator('.pill').innerText(),'Scope rendben');
 assert.equal(await task('chat-settings-read').locator('.pill').innerText(),'Scope rendben');
 assert.equal(await task('chat-pin').locator('.pill').innerText(),'Engedély szükséges');
 await task('chat-send').getByRole('button',{name:/Eszközhöz/}).click();
 assert.equal(await page.evaluate(()=>document.activeElement.id),'twitch-chat-message-title');
 // Search also finds Hungarian names typed without accents and expands closed directories.
 await page.getByLabel('Eszköz keresése').fill('tiltaslista megtekintese');
 await page.getByRole('button',{name:'Moderáció · Tiltáslista megtekintése',exact:true}).click();
 assert.equal(await page.locator('#twitch-module-moderation-tab').getAttribute('aria-selected'),'true');
 assert.equal(await page.locator('#twitch-module-moderation-panel .twitch-task-directory').getAttribute('open'),'');
 assert.equal(await task('bans-read').locator('.pill').innerText(),'Engedély szükséges');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.locator('#twitch-module-stream-tab').click();
 assert.equal(await task('ads-read').locator('.pill').innerText(),'Scope rendben');
 assert.equal(await task('ads-snooze').locator('.pill').innerText(),'Engedély szükséges');
 assert.equal(await page.getByRole('link',{name:'Reklámhalasztás engedélyezése'}).isVisible(),true);
 const handoff=await task('ads-snooze').getByRole('link').getAttribute('href');
 await page.setViewportSize({width:1280,height:800});
 await page.waitForFunction(()=>document.querySelector('.twitch-module-tabs')?.getAttribute('aria-orientation')==='vertical');
 await page.locator('#twitch-module-stream-tab').focus();
 await page.keyboard.press('ArrowDown');
 assert.equal(await page.locator('#twitch-module-content-tab').getAttribute('aria-selected'),'true');
 assert.equal(await page.evaluate(()=>document.activeElement.id),'twitch-module-content-tab');
 await load(new URL(handoff,'https://creator.example.test').href);
 const picker=page.locator('.twitch-permission-picker');await picker.waitFor();
 assert.ok(await picker.getByLabel('channel:read:ads · már megadva').isChecked());
 assert.ok(await picker.getByLabel('channel:manage:ads',{exact:true}).isChecked());
 assert.equal(await picker.locator('input[type=checkbox]:checked').count(),4);
 assert.equal(await picker.getByLabel('channel:manage:broadcast',{exact:true}).isChecked(),false);
 assert.equal(await picker.getByRole('link',{name:'Vissza a Twitch feladathoz'}).getAttribute('href'),'/admin/twitch#twitch-stream');
 const submit=picker.getByRole('button',{name:'Jogosultságok újraengedélyezése'});
 page.once('dialog',d=>d.dismiss());await submit.click();assert.deepEqual(redirects,[]);
 page.once('dialog',d=>d.accept());await submit.click();await page.waitForURL(/\/api\/integrations\/twitch\/connect\?/);
 assert.deepEqual(redirects[0].searchParams.getAll('scope').sort(),['channel:manage:ads','channel:read:ads','moderator:manage:chat_settings','user:write:chat']);
 assert.deepEqual(writes,[]);
 // Mismatched task/group and arbitrary scope parameters cannot add grants.
 await load('https://creator.example.test/admin/integrations?provider=twitch&permission=chat&task=game-report&scope=user:manage:whispers');
 await picker.waitFor();
 assert.equal(await picker.locator('input[type=checkbox]:checked').count(),3);
 assert.equal(await page.locator('.permission-task-banner').count(),0);
 assert.equal(await picker.getByLabel('analytics:read:games',{exact:true}).isChecked(),false);
});

test('pending revocation cannot expose Twitch tools even if a stale connected flag and expiry are returned',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const html=(await readFile(resolve(root,'admin-integrations.html'),'utf8')).replace(/<script[^>]*admin-integrations\.js[^>]*><\/script>/u,'').replace(/<link rel="stylesheet"[^>]*>/gu,'');
 await page.route('https://revocation.test/**',r=>r.fulfill({status:200,contentType:'text/html',body:html}));
 await page.goto('https://revocation.test/admin/twitch#twitch-chat');
 await page.evaluate(()=>{window.calls=[];window.fetch=async input=>{window.calls.push(input);return Response.json({ok:true,data:{schemaReady:true,providers:[{provider:'twitch',configured:true,connection:{connected:true,status:'revocation_pending',account:{name:'channel'},scopes:['user:write:chat'],accessTokenExpiresAt:'2099-01-01'}}]}})};});
 await page.addScriptTag({path:resolve(root,'admin-integrations.js')});
 await page.locator('[data-task-id=chat-send]').waitFor();
 assert.equal(await page.locator('[data-task-id=chat-send] .pill').innerText(),'Kapcsolat szükséges');
 assert.equal(await page.locator('.twitch-chat-message').count(),0);
 assert.equal(await page.locator('.card-head .pill').innerText(),'Leválasztás ellenőrzésre vár');
 assert.deepEqual(await page.evaluate(()=>window.calls),['/api/integrations']);
});

test('advanced read tools request only a least-privilege scope and navigate to the exact operation',async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const html=(await readFile(resolve(root,'admin-integrations.html'),'utf8')).replace(/<script[^>]*admin-integrations\.js[^>]*><\/script>/u,'').replace(/<link rel="stylesheet"[^>]*>/gu,'');
 const catalog={version:TWITCH_PERMISSION_CATALOG_VERSION,groups:TWITCH_PERMISSION_GROUPS,presets:TWITCH_PERMISSION_PRESETS};
 let scopes=['user:write:chat','channel:manage:guest_star'],calls=[],redirects=[];
 await page.route('https://creator.example.test/**',async route=>{
  const url=new URL(route.request().url());
  if(url.pathname==='/api/integrations/twitch/connect'){redirects.push(url);return route.fulfill({status:200,body:'mock Twitch redirect'});}
  if(url.pathname==='/api/integrations')return route.fulfill({json:{ok:true,data:{schemaReady:true,providers:[{provider:'twitch',configured:true,permissionCatalog:catalog,connection:{connected:true,account:{id:'123',name:'channel'},scopes,accessTokenExpiresAt:'2099-01-01'}}]}}});
  if(url.pathname.startsWith('/api/')){calls.push({path:url.pathname,method:route.request().method()});return route.fulfill({status:404,json:{ok:false,error:{code:'NOT_FOUND'}}});}
  return route.fulfill({status:200,contentType:'text/html',body:html});
 });
 async function load(path){await page.goto(new URL(path,'https://creator.example.test').href);await page.addStyleTag({path:resolve(root,'admin-integrations.css')});await page.addScriptTag({path:resolve(root,'admin-integrations.js')});}
 const task=id=>page.locator(`[data-task-id="${id}"]`);
 await load('/admin/twitch#twitch-stream');
 await task('guest-invites').waitFor();
 assert.equal(await task('guest-invites').locator('.pill').innerText(),'Scope rendben');
 await task('guest-invites').getByRole('button',{name:/Eszközhöz/}).click();
 assert.equal(await page.locator('.twitch-guest-star-read select').inputValue(),'get-invites');
 assert.equal(await page.locator('.twitch-guest-star-read').getByRole('link',{name:'Olvasási engedély megadása'}).count(),0);
 await page.locator('#twitch-module-content-tab').click();
 await task('clip-downloads').getByRole('button',{name:/Eszközhöz/}).click();
 assert.equal(await page.locator('.twitch-account-extra-read select').inputValue(),'clip-download-batch');
 assert.match(await page.locator('.twitch-account-extra-read').getByRole('link',{name:'Olvasási engedély megadása'}).getAttribute('href'),/permission=content&task=clip-downloads/);
 await task('blocked-users-read').getByRole('button',{name:/Eszközhöz/}).click();
 const accountRead=page.locator('.twitch-account-extra-read');
 assert.equal(await accountRead.locator('select').inputValue(),'blocked-users');
 assert.equal(await accountRead.getByRole('button',{name:'Lekérdezés',exact:true}).isEnabled(),false);
 const permission=accountRead.getByRole('link',{name:'Olvasási engedély megadása'});
 assert.equal(await permission.isVisible(),true);
 const href=await permission.getAttribute('href');
 assert.match(href,/permission=read-tools&task=blocked-users-read/);
 assert.equal(redirects.length,0);
 await load(href);
 const picker=page.locator('.twitch-permission-picker');await picker.waitFor();
 assert.ok(await picker.getByLabel('user:read:blocked_users',{exact:true}).isChecked());
 assert.equal(await picker.getByLabel('user:manage:blocked_users',{exact:true}).isChecked(),false);
 assert.equal(await picker.locator('input[type=checkbox]:checked').count(),3);
 assert.equal(await picker.getByLabel('user:read:broadcast',{exact:true}).isChecked(),false);
 page.once('dialog',d=>d.accept());await picker.getByRole('button',{name:'Jogosultságok újraengedélyezése'}).click();await page.waitForURL(/\/api\/integrations\/twitch\/connect\?/);
 assert.deepEqual(redirects[0].searchParams.getAll('scope').sort(),['channel:manage:guest_star','user:read:blocked_users','user:write:chat']);
 scopes=['user:read:blocked_users'];
 await load('/admin/twitch#twitch-content');
 await task('blocked-users-read').getByRole('button',{name:/Eszközhöz/}).click();
 assert.equal(await task('blocked-users-read').locator('.pill').innerText(),'Scope rendben');
 assert.equal(await accountRead.getByRole('button',{name:'Lekérdezés',exact:true}).isEnabled(),true);
 assert.equal(await accountRead.getByRole('link',{name:'Olvasási engedély megadása'}).count(),0);
 await accountRead.locator('select').selectOption('markers');
 assert.equal(await accountRead.getByRole('button',{name:'Lekérdezés',exact:true}).isEnabled(),false);
 assert.match(await permission.getAttribute('href'),/task=markers-read/);
 assert.ok(calls.every(call=>call.method==='GET'));
 assert.ok(!calls.some(call=>/account-tools|guest-star|chat-actions|user-extras/.test(call.path)));
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
});

test("expired connected Twitch grant can be explicitly checked and renewed without requesting new scopes or exposing disconnect",async t=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const html=(await readFile(resolve(root,'admin-integrations.html'),'utf8')).replace(/<script[^>]*admin-integrations\.js[^>]*><\/script>/u,'').replace(/<link rel="stylesheet"[^>]*>/gu,'');
 let renewed=false,writes=[],redirects=[];
 const catalog={version:TWITCH_PERMISSION_CATALOG_VERSION,groups:TWITCH_PERMISSION_GROUPS,presets:TWITCH_PERMISSION_PRESETS};
 await page.route('https://creator.example.test/**',async route=>{
  const url=new URL(route.request().url());
  if(url.pathname==='/api/integrations/twitch/connect'){redirects.push(url.href);return route.fulfill({status:200,body:'mock Twitch redirect'});}
  if(url.pathname==='/api/integrations')return route.fulfill({json:{ok:true,data:{schemaReady:true,providers:[{provider:'twitch',configured:true,permissionCatalog:catalog,connection:{connected:true,status:'connected',account:{id:'123',name:'channel'},scopes:['user:write:chat'],accessTokenExpiresAt:renewed?'2099-01-01':'2000-01-01'}}]}}});
  if(url.pathname==='/api/integrations/twitch/validation'){writes.push({method:route.request().method(),origin:route.request().headers().origin,body:route.request().postData()});renewed=true;return route.fulfill({json:{ok:true,data:{valid:true}}});}
  if(url.pathname.startsWith('/api/')){if(route.request().method()!=='GET')writes.push(url.pathname);return route.fulfill({status:404,json:{ok:false,error:{code:'NOT_FOUND'}}});}
  return route.fulfill({status:200,contentType:'text/html',body:html});
 });
 await page.goto('https://creator.example.test/admin/integrations?provider=twitch');await page.addStyleTag({path:resolve(root,'admin-integrations.css')});await page.addScriptTag({path:resolve(root,'admin-integrations.js')});
 const validate=page.getByRole('button',{name:'Kapcsolat ellenőrzése'});await validate.waitFor();
 assert.equal(await page.locator('.provider-card .pill').getByText('Ellenőrzés szükséges',{exact:true}).count(),1);assert.equal(await page.getByRole('button',{name:'Leválasztás',exact:true}).count(),0);assert.equal(await page.locator('.twitch-chat-message,.twitch-public-catalog').count(),0);assert.equal(await page.locator('.twitch-permission-picker').count(),1);
 assert.equal(writes.length,0);await validate.click();await page.locator('.provider-card .pill').getByText('Kapcsolva',{exact:true}).waitFor();await page.getByText(/kapcsolat ellenőrzése sikeres/).waitFor();
 assert.deepEqual(writes,[{method:'POST',origin:'https://creator.example.test',body:null}]);assert.deepEqual(redirects,[]);assert.ok(await page.locator('.twitch-permission-picker').getByLabel('user:write:chat · már megadva').isChecked());
});
