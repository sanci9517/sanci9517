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
 if(action==='holds'){assert.deepEqual(body,{});return [200,{ok:true,data:{scope,holds:[s.hold]}}];}
 if(action==='availability'){assert.deepEqual(body,{userId:'111'});return [200,{ok:true,data:{scope,balance:100,held:s.hold.cost,available:100-s.hold.cost}}];}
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
 const document={getElementById:$,createElement:tag=>new Node(tag),addEventListener:(name,fn)=>events.set(name,fn)};
 const fetch=async(path,opts)=>{assert.match(path,/^\/api\/admin\/chatbot\/managed-cost-(holds|availability|review)$/);assert.equal(opts.credentials,'same-origin');assert.equal(opts.cache,'no-store');assert.equal(opts.method,'POST');const [status,obj]=result(s,path.split('-').at(-1),JSON.parse(opts.body));const captured=structuredClone(obj);if(s.pending)await s.pending;return {status,ok:status===200,json:async()=>captured};};
 runInNewContext(source,{document,window:{confirm:()=>s.confirm,addEventListener:(n,fn)=>lifecycle.set(n,fn)},location:{reload(){}},fetch,Date});
 const status=ready=>events.get('chatbot-status')({detail:{managedCostHoldReviewReady:ready}});
 status(s.ready);
 return {$,s,status,events,lifecycle,choose:()=>$(listId).querySelectorAll('button')[0].fire('click')};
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
 await page.goto(origin+'/admin/chatbot');await page.evaluate(()=>document.dispatchEvent(new CustomEvent('chatbot-status',{detail:{managedCostHoldReviewReady:true}})));
 await page.locator('#'+refreshId).click();await page.locator('#'+listId).getByRole('button',{name:'Ellenőrzés'}).click();await page.locator('#managed-cost-decision').selectOption('confirmed_sent');await page.locator('#managed-cost-reason').fill('Igazolt eredmény');
 await page.locator('#'+reviewId).click();await page.waitForFunction(()=>document.getElementById('managed-cost-status').textContent.includes('Lezárás igazolva'));
 assert.equal(s.hold.state,'settled');assert.deepEqual(s.requests.map(x=>x.action),['holds','review']);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.deepEqual(errors,[]);
});
