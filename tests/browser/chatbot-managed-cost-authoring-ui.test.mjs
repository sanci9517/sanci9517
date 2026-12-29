import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import {runInNewContext} from 'node:vm';
import {chromium} from 'playwright';
register(new URL('../ts-extension-loader.mjs',import.meta.url));
const {compileDraft,syntheticIdentity,emptyDraft}=await import('../../src/core/chatbot-workspace.ts');
const base=new URL('../../public/',import.meta.url);
const accountEvidence=(at=Date.now())=>{const end=Math.floor(at/86400000);return {sampledAt:at,level:{pointsKind:'sanci_virtual',basis:'verified_activity_earn_only',earnedProgressCapped:1,level:1,badge:'Kezdő',nextLevelAt:100},activityWeek:{basis:'verified_activity_earn_only',utcStartDay:end-6,utcEndDay:end,days:Array.from({length:7},(_,i)=>({utcDay:end-6+i,earned:0,events:0})),totalEarned:0,events:0,activeDays:0}};};

const html=await readFile(new URL('admin-tenant-chatbot.html',base),'utf8'),source=await readFile(new URL('assets/admin-chatbot-points-account.js',base),'utf8')+'\n'+await readFile(new URL('assets/admin-tenant-chatbot.js',base),'utf8');
const seed=siteId=>{
 const raw={...structuredClone(emptyDraft),commands:[{id:'same-command',trigger:'hello',aliases:['friendly'],template:siteId+' private reply',enabled:true}],loyalty:{enabled:true,award:1,dailyCap:50,minIntervalSeconds:60}};
 const result=compileDraft(raw,syntheticIdentity(siteId),1);assert.ok(result.ok);return result.draft;
};
function stateFor(siteId,ready=true){return {siteId,draft:seed(siteId),revision:1,requests:[],denied:false,hold:null,confirm:true,confirmCount:0,projection:{ready,releaseKnown:true,storedActivation:{activationVersion:siteId==='tenant-a'?9:3,draftRevision:1,paused:siteId==='tenant-b',enabled:siteId==='tenant-b'}}};}
function status(s){return {ok:true,data:{draftRevision:s.revision,draft:s.draft,tenantOAuthRedirectConfigured:false,managedPointsReadAvailable:true,managedCostCommands:s.projection}};}
function save(s,body){
 assert.deepEqual(Object.keys(body),['revision','draft']);if(body.revision!==s.revision)return {status:409,data:{ok:false,error:{code:'REVISION_CONFLICT'}}};
 const result=compileDraft(body.draft,syntheticIdentity(s.siteId),s.revision+1);assert.ok(result.ok,JSON.stringify(result));s.revision++;s.draft=result.draft;return {status:200,data:{ok:true,data:{revision:s.revision,draft:s.draft}}};
}
class Node {
 constructor(tag='div',value=''){this.tag=tag;this.defaultValue=this.value=value;this.disabled=false;this.hidden=false;this.required=false;this.checked=false;this.dataset={};this.children=[];this.handlers={};this.text='';}
 get textContent(){return this.text+this.children.map(n=>n.textContent).join('');}
 set textContent(value){this.text=String(value);this.children=[];}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.text='';this.children=nodes;}
 addEventListener(type,fn){(this.handlers[type]??=[]).push(fn);}
 async fire(type){for(const fn of this.handlers[type]??[])await fn({preventDefault(){},target:this});}
 focus(){} select(){} setAttribute(){} before(){}
}
function fixture(s){
 const nodes=new Map();
 for(const m of html.matchAll(/<([a-z][\w-]*)\b[^>]*\bid="([^"]+)"[^>]*>/gu)){
  const [,tag,id]=m;let value=/\bvalue="([^"]*)"/u.exec(m[0])?.[1]??'';
  if(tag==='select'){const body=html.slice(m.index+m[0].length).split('</select>')[0];value=/<option\b[^>]*value="([^"]*)"/u.exec(body)?.[1]??'';}
  const n=new Node(tag,value);n.disabled=/\bdisabled\b/u.test(m[0]);n.hidden=/\bhidden\b/u.test(m[0]);nodes.set(id,n);
 }
 const $=id=>{assert.ok(nodes.has(id),id);return nodes.get(id);};
 for(const m of html.matchAll(/<form\b[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/form>/gu)){
  const ids=[...m[2].matchAll(/\bid="([^"]+)"/gu)].map(x=>x[1]);$(m[1]).reset=()=>{for(const id of ids){const n=$(id);if(['input','textarea','select'].includes(n.tag)){n.value=n.defaultValue;n.checked=false;}}};
 }
 const lifecycle=new Map(),events=new Map();let fresh=0,invalidated=0;
 const document={getElementById:$,createElement:tag=>new Node(tag),querySelectorAll:()=>[],addEventListener:(name,fn)=>{const a=events.get(name)??[];a.push(fn);events.set(name,a);},dispatchEvent:e=>{if(e.type==='chatbot-workspace-invalidated')invalidated++;for(const fn of events.get(e.type)??[])fn(e);}};
 const fetch=async(path,opts)=>{
  assert.match(path,/^\/api\/admin\/chatbot\/(status|save|managed-points-read)$/);assert.equal(opts.credentials,'same-origin');assert.equal(opts.cache,'no-store');const action=path.split('/').at(-1);s.requests.push(action);
  const response=(status,data)=>({status,ok:status===200,json:async()=>structuredClone(data)});
  if(s.denied)return response(403,{ok:false,error:{code:'SITE_ACCESS_DENIED'}});
  if(action==='status'){const captured=structuredClone(status(s));if(s.hold)await s.hold;return response(200,captured);}
  if(action==='managed-points-read'){assert.deepEqual(JSON.parse(opts.body),{userId:'12345'});const balance=s.siteId==='tenant-a'?20:43,held=s.siteId==='tenant-a'?7:13;return response(200,{ok:true,data:{scope:'site-community-virtual-ledger',pointsKind:'sanci_virtual',...accountEvidence(),known:true,balance,held,available:balance-held,recent:[{kind:'earn',delta:1,balanceAfter:balance,createdAtMs:Date.UTC(2026,0,1)}],hasMore:false}});}
  if(action==='save'){const r=save(s,JSON.parse(opts.body));return response(r.status,r.data);}
  throw Error('Unexpected request');
 };
 runInNewContext(source,{document,setTimeout:(fn,delay)=>setTimeout(fn,delay).unref(),clearTimeout,window:{confirm:()=>{s.confirmCount++;return s.confirm;},addEventListener:(t,fn)=>lifecycle.set(t,fn)},location:{origin:'https://'+s.siteId+'.test',href:'https://'+s.siteId+'.test/admin/chatbot',replace(){},assign(){},reload(){}},history:{replaceState(){}},CustomEvent:class{constructor(type,opts){this.type=type;this.detail=opts?.detail;}},URL,fetch,crypto:{randomUUID:()=>`12345678-3333-4444-a123-${String(++fresh).padStart(12,'0')}`},navigator:{},console});
 const set=async(id,value,event)=>{$(id).value=value;if(event)await $(id).fire(event);};
 return {s,$,set,read:()=>JSON.parse($('draft').value),lifecycle,document,invalidated:()=>invalidated};
}


test('tenant paid command authoring DOM contract: exact readiness and consent, isolated available points and saved/stored release',async()=>{
 const a=fixture(stateFor('tenant-a')),b=fixture(stateFor('tenant-b',false)),cost='tenant-command-points-cost',summary='tenant-cost-command-summary';
 await new Promise(setImmediate);assert.equal(a.$(cost).disabled,false);assert.equal(b.$(cost).disabled,true);
 assert.match(a.$(summary).textContent,/9\. kiadás.*pontköltség nélkül/);assert.match(b.$(summary).textContent,/kapuja zárva.*3\. kiadás.*pontköltséget tartalmaz/);
 async function enter(f,n,template='Szia!'){await f.set('tenant-command-trigger','paid');await f.set('tenant-command-template',template);await f.set(cost,String(n));}
 const beforeB=structuredClone(b.s.draft),initial=a.$('draft').value;
 await enter(b,5);await b.$('tenant-command-form').fire('submit');assert.equal(b.$('draft').value,JSON.stringify(beforeB,null,2));assert.match(b.$('status').textContent,/kapuja zárva/);
 await enter(a,1000001);await a.$('tenant-command-form').fire('submit');assert.equal(a.$('draft').value,initial);
 await enter(a,5,'{{points.balance}}');await a.$('tenant-command-form').fire('submit');assert.equal(a.$('draft').value,initial);assert.match(a.$('status').textContent,/pontváltozó nélkül/);
 await enter(a,5);a.s.confirm=false;await a.$('tenant-command-form').fire('submit');assert.equal(a.$('draft').value,initial);a.s.confirm=true;
 await a.$('tenant-command-form').fire('submit');assert.equal(a.read().commands.at(-1).pointsCost,5);assert.equal(a.s.draft.commands.length,1);assert.match(a.$(summary).textContent,/Helyi: 1.*mentett 1\. piszkozat: 0/);
 await a.$('save').fire('click');assert.equal(a.s.revision,2);assert.equal(a.s.draft.commands.at(-1).pointsCost,5);assert.match(a.$(summary).textContent,/mentett 2\. piszkozat: 1.*9\. kiadás/);
 assert.deepEqual(a.s.requests,['status','save']);assert.deepEqual(b.s.draft,beforeB);
 for(const [f,held,available] of [[a,7,13],[b,13,30]]){await f.set('tenant-points-user','12345','input');await f.$('tenant-points-form').fire('submit');assert.match(f.$('tenant-points-results').textContent,new RegExp('Foglalt: '+held+' pont · elkölthető: '+available+' pont'));}
 a.document.dispatchEvent({type:'managed-command-state-changed'});assert.match(a.$(summary).textContent,/tárolt kiadás: nem ellenőrizhető/);
 a.s.denied=true;await a.$('reload').fire('click');assert.equal(a.$('draft').value,'');assert.equal(a.$(cost).disabled,true);assert.equal(a.$('tenant-points-results').textContent,'');assert.doesNotMatch(a.$(summary).textContent,/9\. kiadás/);
 let release;b.s.hold=new Promise(resolve=>{release=resolve;});const pending=b.$('reload').fire('click');b.lifecycle.get('pagehide')();release();await pending;assert.equal(b.$('main').hidden,true);assert.equal(b.$('draft').value,'');assert.equal(b.$(cost).disabled,true);assert.doesNotMatch(b.$(summary).textContent,/3\. kiadás/);
});
test('tenant paid command authoring native mobile Chromium: explicit draft consent without activation',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 const s=stateFor('tenant-mobile'),origin='https://tenant-mobile.test',page=await browser.newPage({viewport:{width:375,height:900}});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());assert.equal(u.origin,origin);const action=u.pathname.split('/').at(-1);
  if(u.pathname.startsWith('/api/')){if(action==='status')return route.fulfill({status:200,json:status(s)});if(action==='save'){s.requests.push(action);const r=save(s,route.request().postDataJSON());return route.fulfill({status:r.status,json:r.data});}throw Error('Unexpected API '+action);}
  const name=u.pathname==='/admin/chatbot'?'admin-tenant-chatbot.html':u.pathname.slice(1);
  if(name.endsWith('.js')&&name!=='assets/admin-tenant-chatbot.js')return route.fulfill({status:200,body:'',contentType:'text/javascript'});
  try{return route.fulfill({status:200,body:await readFile(new URL(name,base),'utf8'),contentType:name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html'});}catch{return route.fulfill({status:404});}
 });
 await page.goto(origin+'/admin/chatbot');await page.waitForFunction(()=>!document.getElementById('save').disabled);
 await page.locator('#tenant-command-open').click();assert.equal(await page.locator('#tenant-command-dialog').isVisible(),true);
 assert.equal(await page.locator('#tenant-command-dialog').evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1;}),true);
 await page.locator('#tenant-command-trigger').fill('paid');await page.locator('#tenant-command-template').fill('Próba');await page.locator('#tenant-command-policy summary').click();await page.locator('#tenant-command-points-cost').fill('10');
 await page.locator('#tenant-add-command').click();assert.equal(s.revision,1);assert.deepEqual(s.requests,[]);assert.match(await page.locator('#tenant-command-list').textContent(),/10 virtuális pontköltség/);
 await page.locator('#save').click();await page.waitForFunction(()=>document.getElementById('draft-indicator').dataset.dirty==='false');assert.equal(s.revision,2);assert.equal(s.draft.commands.at(-1).pointsCost,10);assert.deepEqual(s.requests,['save']);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.deepEqual(errors,[]);
});
