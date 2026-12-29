import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {chromium} from 'playwright';
const base=new URL('../../public/',import.meta.url),source=await readFile(new URL('assets/admin-chatbot-cost-holds.js',base),'utf8');
const scope='site-managed-virtual-cost-holds',sameNonce='a'.repeat(64),now=Date.UTC(2026,11,8);
const seed=(site,ready=true)=>({site,ready,hold:{receiptNonce:sameNonce,userId:'111',commandId:'same-command',cost:site==='a'?10:20,state:'review_required',createdAtMs:now,updatedAtMs:now+1},requests:[],confirm:true,denied:false,stale:false,pending:null});
function result(s,action,body){
 s.requests.push({action,body:structuredClone(body)});
 if(s.denied)return [403,{ok:false,error:{code:'SITE_ACCESS_DENIED'}}];
 if(action==='holds'){assert.deepEqual(body,{});return [200,{ok:true,data:{scope,sampledAtMs:now+100,holds:s.holds??[s.hold]}}];}
 if(action==='availability'){assert.deepEqual(body,{userId:'111'});return [200,{ok:true,data:{scope,sampledAtMs:now+100,userId:body.userId,balance:100,held:s.hold.cost,available:100-s.hold.cost}}];}
 if(action==='review'){
  assert.deepEqual(Object.keys(body),['receiptNonce','expectedUpdatedAtMs','decision','reason','confirm']);
  assert.equal(body.confirm,true);assert.equal(body.receiptNonce,sameNonce);
  if(s.stale||body.expectedUpdatedAtMs!==s.hold.updatedAtMs)return [409,{ok:false,error:{code:'COST_REVIEW_NOT_FOUND_OR_CONFLICT'}}];
  s.hold={...s.hold,state:body.decision==='confirmed_sent'?'settled':'released',decision:body.decision,updatedAtMs:now+2};
  return [200,{ok:true,data:{scope,code:'resolved',hold:s.hold}}];
 }
 throw Error('Unexpected request');
}
class Node {
 constructor(tag){this.tag=tag;this.id='';this.value='';this.disabled=false;this.hidden=false;this.children=[];this.handlers={};this.text='';this.classList={add(){}};}
 get textContent(){return this.text+this.children.map(n=>n.textContent).join('');}
 set textContent(value){this.text=String(value);this.children=[];}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.children=nodes;this.text='';}
 setAttribute(){}
 addEventListener(type,fn){(this.handlers[type]??=[]).push(fn);}
 querySelectorAll(tag){return this.children.flatMap(n=>[...(n.tag===tag?[n]:[]),...n.querySelectorAll(tag)]);}
 async fire(type){for(const fn of this.handlers[type]??[])await fn({preventDefault(){},target:this});}
}
function fixture(s){
 const root=new Node('section');root.id='managed-cost-hold-management';
 const walk=n=>[n,...n.children.flatMap(walk)],$=id=>{const n=walk(root).find(n=>n.id===id);assert.ok(n,id);return n;},events=new Map(),lifecycle=new Map();
 let local=Date.now(),timerId=0;const timers=new Map();const clock=class extends Date{static now(){return local;}};
 const document={getElementById:$,visibilityState:"visible",createElement:tag=>new Node(tag),addEventListener:(name,fn)=>events.set(name,fn)};
 const fetch=async(path,opts)=>{assert.match(path,/^\/api\/admin\/chatbot\/managed-cost-(holds|availability|review)$/);assert.equal(opts.credentials,'same-origin');assert.equal(opts.cache,'no-store');assert.equal(opts.method,'POST');const [status,obj]=result(s,path.split('-').at(-1),JSON.parse(opts.body));const captured=structuredClone(obj);if(s.pending)await s.pending;return {status,ok:status===200,json:async()=>captured};};
 runInNewContext(source,{document,window:{confirm:()=>s.confirm,addEventListener:(n,fn)=>lifecycle.set(n,fn)},location:{reload(){}},fetch,Date:clock,setTimeout:(fn,delay)=>{const id=++timerId;timers.set(id,{fn,at:local+delay});return id;},clearTimeout:id=>timers.delete(id)});
 const status=ready=>events.get('chatbot-status')({detail:{managedCostHoldReviewReady:ready}});
 status(s.ready);
 return {$,s,status,events,lifecycle,hide:()=>{document.visibilityState="hidden";events.get("visibilitychange")();},show:()=>{document.visibilityState="visible";events.get("visibilitychange")();},advance:ms=>{local+=ms;for(const [id,t] of [...timers])if(t.at<=local&&timers.delete(id))t.fn();},choose:()=>$(listId).querySelectorAll('button')[0].fire('click')};
}
const listId='managed-cost-list',refreshId='managed-cost-refresh',reviewForm='managed-cost-review-form',reviewId='managed-cost-review',balanceId='managed-cost-balance',viewerId='managed-cost-viewer';
test('managed cost review DOM contract: explicit fresh hold review, same IDs across tenants, readiness, stale and revoked results',async()=>{
 const a=fixture(seed('a')),b=fixture(seed('b',false));assert.equal(a.$(refreshId).disabled,false);assert.equal(b.$(refreshId).disabled,true);await b.$(refreshId).fire('click');assert.deepEqual(b.s.requests,[]);
 b.status(true);await a.$(refreshId).fire('click');await b.$(refreshId).fire('click');assert.match(a.$(listId).textContent,/10 pont/);assert.match(b.$(listId).textContent,/20 pont/);
 a.$(viewerId).value='111';await a.$(viewerId).fire('input');await a.$('managed-cost-lookup').fire('click');assert.match(a.$(balanceId).textContent,/foglalt: 10.*elkölthető: 90/);
 await a.choose();assert.equal(a.$(reviewId).disabled,true);a.$('managed-cost-decision').value='confirmed_sent';await a.$('managed-cost-decision').fire('change');a.$('managed-cost-reason').value='Ellenőrzött küldés';await a.$('managed-cost-reason').fire('input');assert.equal(a.$(reviewId).disabled,false);
 a.s.confirm=false;await a.$(reviewForm).fire('submit');assert.equal(a.s.requests.length,2);a.s.confirm=true;
 a.s.stale=true;await a.$(reviewForm).fire('submit');assert.equal(a.s.hold.state,'review_required');assert.equal(a.$(reviewId).disabled,true);assert.equal(a.$(listId).textContent,'');assert.match(a.$('managed-cost-status').textContent,/változott/);await a.$(reviewForm).fire('submit');assert.equal(a.s.requests.length,3);
 a.s.stale=false;await a.$(refreshId).fire('click');await a.choose();a.$('managed-cost-decision').value='confirmed_not_sent';a.$('managed-cost-reason').value='Igazoltan nem küldte';await a.$(reviewForm).fire('submit');assert.equal(a.s.hold.state,'released');assert.equal(a.$(reviewId).disabled,true);assert.equal(b.s.hold.state,'review_required');assert.equal(b.s.requests.length,1);assert.match(a.$('managed-cost-status').textContent,/Lezárás igazolva/);
 b.s.denied=true;await b.$(refreshId).fire('click');assert.equal(b.$(listId).textContent,'');assert.equal(b.$(refreshId).disabled,true);
 let release;a.s.pending=new Promise(r=>release=r);const work=a.$(refreshId).fire('click');a.lifecycle.get('pagehide')();release();await work;a.status(true);assert.equal(a.$(listId).textContent,'');assert.equal(a.$(refreshId).disabled,true);assert.equal(a.$(viewerId).value,'');
});
test('managed cost review native mobile Chromium: explicit review, scoped API, no activation',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 const s=seed('a'),origin='https://a.test',page=await browser.newPage({viewport:{width:375,height:900}});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());assert.equal(u.origin,origin);
  if(u.pathname.startsWith('/api/')){assert.match(u.pathname,/managed-cost-(holds|availability|review)$/);const [status,json]=result(s,u.pathname.split('-').at(-1),route.request().postDataJSON());return route.fulfill({status,json});}
  const name=u.pathname==='/admin/chatbot'?'admin-tenant-chatbot.html':u.pathname.slice(1);
  if(name.endsWith('.js')&&name!=='assets/admin-chatbot-cost-holds.js')return route.fulfill({status:200,body:'',contentType:'text/javascript'});
  try{return route.fulfill({status:200,body:await readFile(new URL(name,base),'utf8'),contentType:name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html'});}catch{return route.fulfill({status:404});}
 });
 await page.goto(origin+'/admin/chatbot');await page.evaluate(()=>{let p=document.getElementById('managed-cost-hold-management');while(p){p.hidden=false;p=p.parentElement;}document.dispatchEvent(new CustomEvent('chatbot-status',{detail:{managedCostHoldReviewReady:true}}));});
 await page.locator('#'+refreshId).click();await page.locator('#'+listId).getByRole('button',{name:'Ellenőrzés'}).click();await page.locator('#managed-cost-decision').selectOption('confirmed_sent');await page.locator('#managed-cost-reason').fill('Igazolt eredmény');
 await page.locator('#'+reviewId).click();await page.waitForFunction(()=>document.getElementById('managed-cost-status').textContent.includes('Lezárás igazolva'));
 assert.equal(s.hold.state,'settled');assert.deepEqual(s.requests.map(x=>x.action),['holds','review']);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.deepEqual(errors,[]);
});

const hour=3600000;
const sampleRows=s=>[
 {...s.hold,receiptNonce:'a'.repeat(64),commandId:'all',createdAtMs:now-1000,updatedAtMs:now},
 {...s.hold,receiptNonce:'b'.repeat(64),state:'held',commandId:'help',cost:5,createdAtMs:now-3*hour,updatedAtMs:now-2*hour},
 {...s.hold,receiptNonce:'c'.repeat(64),state:'settled',decision:'confirmed_sent',commandId:'help',cost:3,createdAtMs:now-26*hour,updatedAtMs:now-25*hour},
 {...s.hold,receiptNonce:'d'.repeat(64),state:'released',commandId:'all',cost:2,createdAtMs:now-50*hour,updatedAtMs:now-49*hour}
];
test('P1.5 bounded sample totals, exact review order/decision, local facets, account balance and stale/hide/replacement',async()=>{
 const s=seed('a');s.holds=sampleRows(s);const p=fixture(s),set=async(id,value)=>{p.$(id).value=value;await p.$(id).fire('change');};
 await p.$(refreshId).fire('click');
 assert.match(p.$('managed-cost-summary').textContent,/Ellenőrzendő · 1 tétel10 virtuális pont.*Foglalt · 1 tétel5 virtuális pont.*nem teljes számlaegyenleg.*15 pont/);
 assert.equal(p.$('managed-cost-filter-count').textContent,'4 / 4 foglalás a lekért mintából');
 await p.choose();assert.equal(p.$(reviewForm).hidden,false);
 await set('managed-cost-command','cmd:all');assert.equal(p.$(reviewForm).hidden,true);assert.equal(p.$('managed-cost-filter-count').textContent,'2 / 4 foglalás a lekért mintából');
 await set('managed-cost-state','held');assert.equal(p.$('managed-cost-filter-count').textContent,'0 / 4 foglalás a lekért mintából');assert.match(p.$(listId).textContent,/Nincs találat/);
 await p.$('managed-cost-filter-clear').fire('click');await set('managed-cost-age','1');assert.equal(p.$('managed-cost-filter-count').textContent,'1 / 4 foglalás a lekért mintából');
 assert.equal(s.requests.length,1);p.$(viewerId).value='111';await p.$(viewerId).fire('input');await p.$('managed-cost-lookup').fire('click');
 assert.match(p.$(balanceId).textContent,/Külön számlaminta.*Teljes egyenleg: 100.*foglalt: 10.*elkölthető: 90/);assert.match(p.$('managed-cost-summary').textContent,/15 pont ebben a mintában/);
 p.advance(60001);assert.equal(p.$(listId).textContent,'');assert.equal(p.$(balanceId).textContent,'');assert.equal(p.$(reviewId).disabled,true);assert.match(p.$('managed-cost-status').textContent,/lejárt/);
 await p.$(refreshId).fire('click');p.status(true);assert.equal(p.$(listId).textContent,'');assert.match(p.$('managed-cost-status').textContent,/állapota változott/);
 let release;s.pending=new Promise(r=>release=r);const pending=p.$(refreshId).fire('click');p.hide();p.show();release();await pending;s.pending=null;assert.equal(p.$(listId).textContent,'');assert.equal(p.$(refreshId).disabled,false);
 const fresh=sampleRows(s);for(const malformed of [
  [...fresh].reverse(),[fresh[0],fresh[0]], [{...fresh[0],decision:'confirmed_sent'}],
  [{...fresh[0],updatedAtMs:now+101}], [{...fresh[0],raw:'DO_NOT_RENDER_SECRET'}],
  Array.from({length:101},(_,i)=>({...fresh[0],receiptNonce:String(i).padStart(64,'0')}))
 ]){s.holds=malformed;await p.$(refreshId).fire('click');assert.equal(p.$(listId).textContent,'');assert.equal(p.$(reviewId).disabled,true);assert.match(p.$('managed-cost-status').textContent,/nem ellenőrizhető/);}
 s.holds=fresh;await p.$(refreshId).fire('click');await p.choose();p.$('managed-cost-decision').value='confirmed_sent';await p.$('managed-cost-decision').fire('change');p.$('managed-cost-reason').value='Igazolt';await p.$('managed-cost-reason').fire('input');
 s.pending=new Promise(r=>release=r);const review=p.$(reviewForm).fire('submit');p.advance(60001);release();await review;s.pending=null;assert.match(p.$('managed-cost-status').textContent,/lezárás kimenetele nem igazolt/);assert.equal(p.$(reviewId).disabled,true);
 s.denied=true;await p.$(refreshId).fire('click');p.status(true);assert.equal(p.$(refreshId).disabled,true);assert.equal(p.$(listId).textContent,'');
});

test('P1.5 full actual creator shells: isolated review-first samples, local facets, separate balance and tab/expiry/revoke safety',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 for(const primary of [true,false])for(const theme of ['dark','light']){
  const name=(primary?'primary':'peer')+'-'+theme,origin='https://cost-review-'+name+'.test',page=await browser.newPage({viewport:{width:390,height:900}}),errors=[],writes=[],s=seed(primary?'a':'b');s.holds=sampleRows(s);page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.dismiss());
  const prefs={ownerUserId:'fixture-'+name,theme,experience:'advanced',focusModules:[],recentRoutes:[],revision:1},draft={prefix:'!',commands:[],timers:[],moderation:{mode:'dry-run',allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}};
  await page.route('**/*',async r=>{const req=r.request(),url=new URL(req.url()),path=url.pathname;if(url.origin!==origin)return r.abort();
   if(path==='/api/auth/session')return r.fulfill({json:{ok:true,data:{authenticated:true,user:{id:prefs.ownerUserId,role:'admin'}}}});
   if(path==='/api/admin/ui-preferences')return r.fulfill({json:{ok:true,data:prefs}});
   if(path==='/api/admin/chatbot/status')return r.fulfill({json:{ok:true,data:{draftRevision:1,draft,activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[],tenantOAuthRedirectConfigured:false,managedPointsReadAvailable:false,managedCostHoldReviewReady:true}}});
   if(path.startsWith('/api/admin/chatbot/managed-cost-')){const action=path.split('-').at(-1);assert.equal(req.method(),'POST');assert.equal(url.search,'');if(action==='review')writes.push(action);const [status,json]=result(s,action,req.postDataJSON());if(s.pending){const p=s.pending;s.pending=null;await p;}return r.fulfill({status,json});}
   if(path.startsWith('/api/')){if(req.method()!=='GET')writes.push([req.method(),path]);return r.fulfill({status:503,json:{ok:false,error:'FIXTURE_ONLY'}});}
   const asset=path==='/admin/chatbot'?(primary?'admin-chatbot.html':'admin-tenant-chatbot.html'):path.slice(1);if(!/^(?:admin-[\w-]+\.(?:html|css|js)|assets\/[\w-]+\.(?:js|css))$/u.test(asset))return r.fulfill({status:404});let body;try{body=await readFile(new URL(asset,base),'utf8');}catch{return r.fulfill({status:404});}if(asset==='assets/admin-chatbot-cost-holds.js')assert.equal(url.search,'?v=2-review');return r.fulfill({body,contentType:asset.endsWith('.html')?'text/html':asset.endsWith('.css')?'text/css':'text/javascript'});
  });
  await page.goto(origin+'/admin/chatbot');await page.waitForFunction(()=>!document.getElementById('save').disabled);await page.waitForFunction(theme=>document.documentElement.dataset.theme===theme,theme);await page.waitForLoadState('networkidle');await page.locator(primary?'#bot-points-tab':'#bot-loyalty-tab').click();
  const refresh=page.locator('#'+refreshId),list=page.locator('#'+listId),summary=page.locator('#managed-cost-summary'),count=page.locator('#managed-cost-filter-count'),review=page.locator('#'+reviewId);assert.deepEqual(s.requests,[]);
  await refresh.click();await page.waitForFunction(()=>document.getElementById('managed-cost-filter-count').textContent.startsWith('4 / 4'));assert.match(await summary.textContent(),new RegExp((primary?15:25)+' pont ebben a mintában'));assert.match(await list.textContent(),primary?/10 pont/:/20 pont/);
  await page.locator('#managed-cost-command').selectOption('cmd:all');assert.match(await count.textContent(),/2 \/ 4/);
  await page.locator('#managed-cost-state').selectOption('held');assert.match(await list.textContent(),/Nincs találat/);
  await page.locator('#managed-cost-filter-clear').click();await list.getByRole('button',{name:'Ellenőrzés'}).click();await page.locator('#managed-cost-decision').selectOption('confirmed_sent');await page.locator('#managed-cost-reason').fill('Igazolt minta');assert.equal(await review.isDisabled(),false);
  for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),name+' '+width);assert.ok(await list.evaluate(e=>e.scrollWidth<=e.clientWidth+2));}
  await page.locator('#'+viewerId).fill('111');await page.locator('#managed-cost-lookup').click();await page.waitForFunction(()=>document.getElementById('managed-cost-balance').textContent.includes('elkölthető'));assert.match(await page.locator('#'+balanceId).textContent(),primary?/elkölthető: 90/:/elkölthető: 80/);
  assert.deepEqual(s.requests.map(x=>x.action),['holds','availability']);await page.locator('#bot-commands-tab').click();await page.locator(primary?'#bot-points-tab':'#bot-loyalty-tab').click();assert.equal(await list.textContent(),'');assert.equal(await review.isDisabled(),true);
  await page.clock.install();await refresh.click();await page.waitForFunction(()=>document.getElementById('managed-cost-filter-count').textContent.startsWith('4 / 4'));await page.clock.fastForward(61000);assert.equal(await list.textContent(),'');assert.equal(await review.isDisabled(),true);assert.match(await page.locator('#managed-cost-status').textContent(),/lejárt/);
  let release;s.pending=new Promise(r=>release=r);await refresh.click();await page.locator('#bot-commands-tab').click();await page.locator(primary?'#bot-points-tab':'#bot-loyalty-tab').click();release();await page.waitForTimeout(100);assert.equal(await list.textContent(),'');s.denied=true;await refresh.click();await page.waitForFunction(()=>document.getElementById('managed-cost-refresh').disabled);assert.equal(await list.textContent(),'');assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
 }
});
