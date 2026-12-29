import test from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile} from 'node:fs/promises';
const script=await readFile(new URL('../../public/assets/admin-community-quote-library.js',import.meta.url),'utf8');
const shared=await readFile(new URL('../../public/assets/admin-community-quote-sample.js',import.meta.url),'utf8');
const css=await readFile(new URL('../../public/assets/admin-community-quote-library.css',import.meta.url),'utf8');
const id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
test('Creator quote library: mobile, separate tenants, explicit preview, stale and uncertain clearing',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());
 async function fixture(tenant,{disabled=false}={}){
  const page=await browser.newPage({viewport:{width:375,height:812}}),calls=[];
  const context=tenant.repeat(64);let row={quoteId:id,revision:1,text:tenant==='a'?'<img src=x onerror=alert(1)>':'Beta',state:'active',updatedAtMs:1,createdAtMs:1},fail=false,delayStart=null,delayRelease=null;
  await page.route('https://'+tenant+'.test/**',async route=>{
   const request=route.request(),u=new URL(request.url());
   if(u.pathname==='/admin/chatbot')return route.fulfill({contentType:'text/html',body:'<main id="main"><div id="'+(tenant==='a'?'commands':'tenant-command-list')+'"></div><textarea id="draft">original</textarea></main><style>'+css+'</style>'});
   if(u.pathname!=='/api/admin/community/quotes')return route.fulfill({status:404});
   calls.push(request.method());if(disabled)return route.fulfill({status:503,json:{code:'disabled'}});
   if(request.method()==='GET')return route.fulfill({json:{code:'ok',context,sampledAt:Date.now(),runtimeReadiness:{managed:false,private:false},quotes:row.state==='deleted'?[]:[row]}});
   const action=request.postDataJSON();assert.equal(action.confirm,true);assert.equal(action.context,context);assert.equal(action.quoteId,id);assert.equal(action.expectedRevision,row.revision);
   if(fail)return route.abort('failed');if(delayStart){delayStart();await new Promise(resolve=>delayRelease=resolve);}
   row={...row,revision:row.revision+1,text:action.operation==='delete'?null:action.text??row.text,state:action.operation==='delete'?'deleted':action.operation==='archive'?'archived':'active'};
   const {createdAtMs,...quote}=row;return route.fulfill({json:{code:'ok',context,quote}});
  });
  await page.goto('https://'+tenant+'.test/admin/chatbot');await page.addScriptTag({content:shared});await page.addScriptTag({content:script});
  await page.evaluate(()=>document.querySelector('#commands,#tenant-command-list').replaceChildren(document.createElement('article')));
  const p=page.locator('[data-quote-library]');assert.equal(await p.count(),1);await p.locator('summary').click();assert.equal(calls.length,0);
  await p.locator('[data-load]').click();await p.locator('[data-status]').getByText(disabled?/nem elérhető/u:/1 idézet/u).waitFor();
  return {page,p,calls,fail:()=>{fail=true;},row:()=>row,delay:()=>({started:new Promise(resolve=>delayStart=resolve),release:()=>delayRelease()})};
 }
 const a=await fixture('a'),b=await fixture('b'),d=await fixture('d',{disabled:true});
 assert.equal(await d.p.locator('[data-preview]').isDisabled(),true);
 await a.p.locator('[data-quote]').selectOption(id);
 assert.equal(await a.p.locator('img').count(),0);
 await a.p.locator('[data-text]').fill('Új idézet');await a.p.locator('[data-preview]').click();
 assert.equal(a.calls.length,1);assert.match(await a.p.locator('pre').textContent(),/Új idézet/u);
 await a.p.locator('[data-cancel]').click();assert.equal(await a.p.locator('[data-confirm]').isVisible(),false);
 await a.p.locator('[data-preview]').click();await a.p.locator('[data-confirm]').click();await a.p.getByText(/Sikeresen mentve/u).waitFor();
 assert.equal(a.row().text,'Új idézet');assert.equal(b.row().text,'Beta');assert.deepEqual(a.calls,['GET','POST']);assert.deepEqual(b.calls,['GET']);
 await a.p.locator('[data-load]').click();await a.p.locator('[data-status]').getByText(/1 idézet/u).waitFor();await a.p.locator('[data-quote]').selectOption(id);await a.p.locator('[data-op]').selectOption('archive');await a.p.locator('[data-preview]').click();await a.p.locator('summary').click();await a.p.locator('summary').click();assert.equal(await a.p.locator('[data-confirm]').isVisible(),false);
 await a.p.locator('[data-load]').click();await a.p.locator('[data-status]').getByText(/1 idézet/u).waitFor();await a.p.locator('[data-quote]').selectOption(id);await a.p.locator('[data-op]').selectOption('archive');await a.p.locator('[data-preview]').click();a.fail();await a.p.locator('[data-confirm]').click();await a.p.getByText(/végeredmény(?:e)? nem igazolható/u).waitFor();assert.equal(await a.p.locator('[data-preview]').isDisabled(),true);assert.deepEqual(a.calls,['GET','POST','GET','GET','POST']);
 await b.p.locator('[data-quote]').selectOption(id);await b.p.locator('[data-op]').selectOption('archive');await b.p.locator('[data-preview]').click();const gate=b.delay();await b.p.locator('[data-confirm]').click();await gate.started;await b.p.locator('summary').click();await b.p.locator('summary').click();gate.release();await b.page.waitForLoadState('networkidle');await b.p.locator('[data-status]').getByText(/megkezdett módosítás végeredménye nem igazolható/u).waitFor();assert.equal(await b.p.locator('[data-quote] option').count(),1);assert.equal(await b.p.locator('[data-preview]').isDisabled(),true);assert.deepEqual(b.calls,['GET','POST']);await b.p.locator('[data-load]').click();await b.p.locator('[data-status]').getByText(/1 idézet/u).waitFor();assert.deepEqual(b.calls,['GET','POST','GET']);assert.equal(b.row().state,'archived');
 for(const f of [a,b,d]){assert.equal(await f.page.locator('#draft').inputValue(),'original');assert.equal(await f.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);}
});

test('P2.1 BR02/04 actual three admin shells: exact own quote sample, facets, expiry/deny and no mutation',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());const base=new URL('../../public/',import.meta.url),colors=new Map();
 const cases=[['primary','admin-chatbot.html','/admin/chatbot'],['peer','admin-tenant-chatbot.html','/admin/chatbot'],['community','admin-community.html','/admin/community']];
 for(const [name,html,routePath] of cases)for(const theme of ['dark','light']){
  const page=await browser.newPage({viewport:{width:390,height:900}}),origin='https://quote-review-'+name+'-'+theme+'.test',calls=[],writes=[],errors=[],at=Date.now(),prefs={ownerUserId:'fixture-'+name,theme,experience:'advanced',focusModules:[],recentRoutes:[],revision:1};let sampledAt=at,mode='ok',delayStart=null,delayRelease=null;page.on('pageerror',e=>errors.push(e.message));
  const row=(i,state,revision,age)=>({quoteId:'aaaaaaaa-aaaa-aaaa-aaaa-'+String(i).padStart(12,'0'),text:i===1?'Árvíz '+name:'Own '+name+' '+i,revision,state,createdAtMs:sampledAt-age,updatedAtMs:sampledAt-age});
  const rows=()=>[row(1,'active',1,3000),row(2,'archived',2,2000),row(3,'active',1,1000)];
  await page.clock.install({time:new Date(at)});
  await page.route('**/*',async r=>{const req=r.request(),url=new URL(req.url()),path=url.pathname;if(url.origin!==origin)return r.abort();
   if(path==='/api/auth/session')return r.fulfill({json:{ok:true,data:{authenticated:true,user:{id:prefs.ownerUserId,role:'admin'}}}});
   if(path==='/api/admin/ui-preferences')return r.fulfill({json:{ok:true,data:prefs}});
   if(path==='/api/admin/community/quotes'){calls.push(req.method());assert.equal(req.method(),'GET');if(mode==='disabled')return r.fulfill({status:503,json:{code:'disabled'}});if(mode==='denied')return r.fulfill({status:403,json:{code:'authorization_changed'}});const list=rows();if(mode==='delay'){delayStart?.();await new Promise(resolve=>{delayRelease=resolve;});}if(mode==='order')list.reverse();if(mode==='malformed')list[0].state='archived';if(mode==='duplicate')list[1].quoteId=list[0].quoteId;if(mode==='field')list[0].actorId='private';if(mode==='future')list[0].updatedAtMs=sampledAt+1;if(mode==='time')list[0].createdAtMs=list[0].updatedAtMs+1;if(mode==='oversized')list.push(...Array(98).fill(list[0]));return r.fulfill({json:{code:'ok',context:'a'.repeat(64),runtimeReadiness:{managed:false,private:false},sampledAt:mode==='stale'?sampledAt-120000:sampledAt,quotes:list}});}
   if(path==='/api/admin/chatbot/status')return r.fulfill({json:{ok:true,data:{draftRevision:1,draft:{prefix:'!',commands:[],timers:[],moderation:{mode:'dry-run',allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}},activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[],tenantOAuthRedirectConfigured:false,managedPointsReadAvailable:false}}});
   if(path.startsWith('/api/')){if(req.method()!=='GET')writes.push([req.method(),path]);return r.fulfill({status:503,json:{ok:false,error:'FIXTURE_ONLY'}});}
   const asset=path===routePath?html:path.slice(1);if(!/^(?:admin-[\w-]+\.(?:html|css|js)|assets\/[\w-]+\.(?:js|css))$/u.test(asset))return r.fulfill({status:404});let body;try{body=await readFile(new URL(asset,base),'utf8');}catch{return r.fulfill({status:404});}if(asset==='assets/admin-community-quote-library.js')assert.equal(url.search,'?v=3-shared-sample');if(asset==='assets/admin-community-quote-library.css')assert.equal(url.search,'?v=7-point-drop-review');return r.fulfill({body,contentType:asset.endsWith('.html')?'text/html':asset.endsWith('.css')?'text/css':'text/javascript'});
  });
  await page.goto(origin+routePath);await page.waitForFunction(theme=>document.documentElement.dataset.theme===theme,theme);if(name!=='community')await page.waitForFunction(()=>!document.getElementById('save').disabled);await page.waitForLoadState('networkidle');const p=page.locator('[data-quote-library]'),status=p.locator('[data-status]'),load=p.locator('[data-load]'),sel=p.locator('[data-quote]'),preview=p.locator('[data-preview]'),confirm=p.locator('[data-confirm]');await p.locator('summary').click();assert.equal(calls.length,0);await load.click();await status.getByText(/3 idézet/u).waitFor();assert.equal(await sel.locator('option').count(),4);assert.match(await p.locator('[data-sample]').textContent(),/2 aktív, 1 archivált.*60 mp/u);colors.set(name+'-'+theme,await page.evaluate(()=>getComputedStyle(document.body).backgroundColor));
  for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),name+' '+width);assert.ok(await p.evaluate(e=>e.scrollWidth<=e.clientWidth+2));}
  await p.locator('[data-filter]').selectOption('archived');assert.equal(await sel.locator('option').count(),2);await sel.selectOption(rows()[1].quoteId);assert.equal(await p.locator('[data-op]').inputValue(),'restore');await preview.click();assert.ok(await confirm.isVisible());await p.locator('[data-filter]').selectOption('active');assert.ok(!(await confirm.isVisible()));assert.equal(await sel.inputValue(),'');await p.locator('[data-search]').fill('ÁRVÍZ');assert.equal(await sel.locator('option').count(),2);await sel.selectOption(rows()[0].quoteId);await p.locator('[data-op]').selectOption('archive');await preview.click();assert.ok(await confirm.isVisible());await p.locator('[data-search]').fill('nomatch');assert.ok(!(await confirm.isVisible()));assert.match(await p.locator('[data-count]').textContent(),/Nincs megfelelő találat/u);await p.locator('summary').click();await p.locator('summary').click();assert.ok(await preview.isDisabled());assert.equal(await sel.locator('option').count(),1);assert.equal(await p.locator('[data-sample]').textContent(),'');
  await load.click();await status.getByText(/3 idézet/u).waitFor();await page.clock.fastForward(61000);sampledAt+=61000;assert.ok(await preview.isDisabled());assert.match(await status.textContent(),/lejárt/);assert.equal(await sel.locator('option').count(),1);
  for(const invalid of ['order','malformed','duplicate','field','future','time','oversized','stale','disabled','denied']){mode=invalid;await load.click();await status.getByText(/nem elérhető/u).waitFor();assert.ok(await preview.isDisabled());assert.equal(await sel.locator('option').count(),1);assert.equal(await p.locator('[data-sample]').textContent(),'');}
  mode='ok';await load.click();await status.getByText(/3 idézet/u).waitFor();
  if(name==='primary'&&theme==='dark'){
   await page.locator('#bot-timers-tab').click();await page.locator('#bot-commands-tab').click();assert.equal(await sel.locator('option').count(),1);assert.ok(await preview.isDisabled());
   await load.click();await status.getByText(/3 idézet/u).waitFor();await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden;delete document.visibilityState;document.dispatchEvent(new Event('visibilitychange'));});assert.equal(await sel.locator('option').count(),1);
   mode='delay';const started=new Promise(resolve=>delayStart=resolve);await load.click();await started;await p.locator('summary').click();await p.locator('summary').click();delayRelease();mode='ok';await page.waitForLoadState('networkidle');assert.equal(await sel.locator('option').count(),1);assert.ok(await preview.isDisabled());
   await load.click();await status.getByText(/3 idézet/u).waitFor();await page.evaluate(()=>window.dispatchEvent(new HashChangeEvent('hashchange')));assert.equal(await sel.locator('option').count(),1);await load.click();await status.getByText(/3 idézet/u).waitFor();
  }
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('chatbot-workspace-invalidated')));assert.ok(await preview.isDisabled());assert.ok(await load.isDisabled());assert.equal(await sel.locator('option').count(),1);assert.ok(calls.every(m=>m==='GET'));assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);assert.equal(await p.locator('img,audio,video').count(),0);await page.close();
 }
 for(const [name] of cases)assert.notEqual(colors.get(name+'-dark'),colors.get(name+'-light'));
});
