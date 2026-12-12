import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import {runInNewContext} from 'node:vm';
import {chromium} from 'playwright';
register(new URL('../ts-extension-loader.mjs',import.meta.url));
const {compileDraft,syntheticIdentity,emptyDraft}=await import('../../src/core/chatbot-workspace.ts');
const {evaluateChatbotModeration}=await import('../../src/core/chatbot-moderation.ts');
const base=new URL('../../public/',import.meta.url);
const html=await readFile(new URL('admin-tenant-chatbot.html',base),'utf8'),source=await readFile(new URL('assets/admin-tenant-chatbot.js',base),'utf8');
const seed=siteId=>{
 const raw={...structuredClone(emptyDraft),moderation:{mode:'dry-run',allowUserIds:[],rules:[
  {id:'same-rule',kind:'phrase',enabled:true,terms:[siteId+' private'],exceptions:[],ignoreDiacritics:false,exemptRoles:['moderator'],action:{kind:'warn'},steps:[]},
  {id:'advanced',kind:'phrase',enabled:false,terms:['advanced'],exceptions:[],ignoreDiacritics:false,exemptRoles:[],action:{kind:'ban'},steps:[]}
 ]}};
 const result=compileDraft(raw,syntheticIdentity(siteId),1);assert.ok(result.ok);return result.draft;
};
const counts=n=>({total:n+1,allow:0,dryRun:n,cancelled:0,pendingRecent:0,pendingStale:1,proposals:{warn:n,delete:0,timeout:0,ban:0}});
const sample=(n,rev=1,complete=true)=>({source:'stored_managed_moderation_sample',code:'ready',runtimeGate:'ready',enforcement:{available:false,automaticBanAvailable:false,code:'managed_dry_run_only'},complete,sampledRows:n+2+(complete?0:1),futureRows:complete?0:1,unclassifiedRows:1,windows:{last24h:counts(n),last48h:counts(n)},storedActivation:{activationVersion:1,draftRevision:rev,paused:false,policyMode:'dry-run',rules:[{id:'same-rule',kind:'phrase',selectedLast24h:n,selectedLast48h:n}]}});
function stateFor(siteId,n){
 return {siteId,draft:seed(siteId),revision:1,sample:sample(n),requests:[],denied:false,hold:null};
}
function status(s){return {ok:true,data:{draftRevision:s.revision,draft:s.draft,tenantOAuthRedirectConfigured:false,managedPointsReadAvailable:false}};}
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
  assert.match(path,/^\/api\/admin\/chatbot\/(status|save|managed-moderation-diagnostics)$/);assert.equal(opts.credentials,'same-origin');assert.equal(opts.cache,'no-store');const action=path.split('/').at(-1);s.requests.push(action);
  const response=(status,data)=>({status,ok:status===200,json:async()=>structuredClone(data)});
  if(s.denied)return response(403,{ok:false,error:{code:'SITE_ACCESS_DENIED'}});
  if(action==='status')return response(200,status(s));
  if(action==='save'){const r=save(s,JSON.parse(opts.body));return response(r.status,r.data);}
  assert.equal(opts.method,undefined);assert.equal(opts.body,undefined);
  const captured=structuredClone(s.sample);if(s.hold)await s.hold;return response(200,captured);
 };
 runInNewContext(source,{document,window:{confirm:()=>true,addEventListener:(t,fn)=>lifecycle.set(t,fn)},location:{origin:'https://'+s.siteId+'.test',href:'https://'+s.siteId+'.test/admin/chatbot',replace(){},assign(){},reload(){}},history:{replaceState(){}},CustomEvent:class{constructor(type,opts){this.type=type;this.detail=opts?.detail;}},URL,fetch,crypto:{randomUUID:()=>`12345678-3333-4444-a123-${String(++fresh).padStart(12,'0')}`},navigator:{},console});
 const set=async(id,value,event)=>{$(id).value=value;if(event)await $(id).fire(event);};
 const cardButton=(i,label)=>{const walk=n=>[n,...n.children.flatMap(walk)];const b=walk($('tenant-mod-list').children[i]).find(n=>n.tag==='button'&&n.textContent===label);assert.ok(b,label);return b;};
 return {s,$,set,cardButton,read:()=>JSON.parse($('draft').value),lifecycle,document,invalidated:()=>invalidated};
}
test('tenant moderation DOM contract: phrases, roles, isolated sample and compiler-backed save, stale and revoked observations',async()=>{
 const a=fixture(stateFor('tenant-a',2)),b=fixture(stateFor('tenant-b',4));await new Promise(setImmediate);assert.equal(a.$('save').disabled,false);assert.equal(b.$('save').disabled,false);
 assert.equal(a.s.draft.moderation.rules[0].id,b.s.draft.moderation.rules[0].id);assert.doesNotMatch(a.$('tenant-mod-list').textContent,/tenant b private/);
 const initial=a.$('draft').value,beforeB=structuredClone(b.s.draft),advanced=structuredClone(a.s.draft.moderation.rules[1]);
 await a.$('tenant-mod-sample-refresh').fire('click');await b.$('tenant-mod-sample-refresh').fire('click');
 assert.match(a.$('tenant-mod-sample-results').textContent,/egyeznek.*same-rule.*2 \/ 2/);assert.match(b.$('tenant-mod-sample-results').textContent,/same-rule.*4 \/ 4/);assert.doesNotMatch(a.$('tenant-mod-sample-results').textContent,/Próbajavaslat: 4 \/ 4/);
 await a.cardButton(0,'Szerkesztés').fire('click');assert.equal(a.$('tenant-mod-phrase').hidden,false);assert.equal(a.$('tenant-mod-threshold').disabled,true);
 await a.set('tenant-mod-diacritics','true');await a.set('tenant-mod-terms','TÉSZTA\nteszta');await a.$('tenant-mod-form').fire('submit');assert.equal(a.$('draft').value,initial);assert.match(a.$('status').textContent,/különböző érvényes/);
 await a.set('tenant-mod-terms','TÉSZTA!\nＮＥＭ KELL');await a.set('tenant-mod-exceptions','Tészta recept');a.$('tenant-mod-exempt-vip').checked=true;await a.$('tenant-mod-form').fire('submit');
 const rule=a.read().moderation.rules[0];assert.deepEqual(rule.terms,['teszta','nem kell']);assert.deepEqual(rule.exceptions,['teszta recept']);assert.deepEqual(rule.exemptRoles,['moderator','vip']);assert.equal(rule.id,'same-rule');assert.deepEqual(a.read().moderation.rules[1],advanced);assert.equal(a.$('tenant-mod-sample-results').textContent,'');assert.deepEqual(b.s.draft,beforeB);
 await a.cardButton(0,'Másolás letiltva').fire('click');const duplicate=a.read().moderation.rules[2];assert.notEqual(duplicate.id,rule.id);assert.deepEqual(duplicate,{...rule,id:duplicate.id,enabled:false});
 const beforeSearch=a.$('draft').value,calls=a.s.requests.slice();await a.set('tenant-mod-search','TESZTA','input');assert.equal(a.$('tenant-mod-count').textContent,'2 / 3 tétel');await a.set('tenant-mod-filter','disabled','change');assert.equal(a.$('tenant-mod-count').textContent,'1 / 3 tétel');await a.set('tenant-mod-search','','input');await a.set('tenant-mod-filter','all','change');assert.equal(a.$('draft').value,beforeSearch);assert.deepEqual(a.s.requests,calls);
 await a.$('tenant-mod-sample-refresh').fire('click');assert.match(a.$('tenant-mod-sample-results').textContent,/Eltérő vagy mentetlen/);
 const beforeRegular=a.$('draft').value;await a.set('tenant-mod-regular-users','101\n101');await a.$('tenant-mod-regular-form').fire('submit');assert.equal(a.$('draft').value,beforeRegular);
 await a.set('tenant-mod-regular-users','101\n102');await a.$('tenant-mod-regular-form').fire('submit');assert.deepEqual(a.read().moderation.regularUserIds,['101','102']);assert.deepEqual(a.read().moderation.allowUserIds,a.s.draft.moderation.allowUserIds);assert.deepEqual(b.s.draft,beforeB);
 await a.$('save').fire('click');assert.equal(a.s.revision,2);assert.deepEqual(a.s.draft.moderation.regularUserIds,['101','102']);assert.deepEqual(a.s.draft.moderation.rules,[rule,advanced,duplicate]);assert.deepEqual(b.s.draft,beforeB);assert.equal(a.$('tenant-mod-sample-results').textContent,'');
 const compiled=compileDraft(a.s.draft,syntheticIdentity(a.s.siteId),2);assert.ok(compiled.ok);
 const decide=(text,roles,siteId=a.s.siteId)=>evaluateChatbotModeration({policy:compiled.moderation,event:{siteId,broadcasterId:'100',botUserId:'101',userId:'102',messageId:'demo',receivedAt:123456,text,roles},enforcementEnabled:false});
 assert.equal(decide('Tészta!',[]).status,'match');assert.equal(decide('Tészta recept',[]).status,'allow');assert.equal(decide('Tészta!', ['vip']).status,'allow');assert.equal(decide('Tészta!', ['moderator']).reason,'protected_role');assert.equal(decide('Tészta!', [],'tenant-b').reason,'tenant_mismatch');assert.equal(decide('Tészta!',[]).eligibleAction,null);
 const deletion=Object.fromEntries(['reserved','dispatching','dispatch_cancelled','dispatch_grant_unverified','role_missing','shared_chat_blocked','executed','provider_rejected','provider_auth_failed','provider_rate_limited','provider_uncertain'].map(k=>[k,k==='executed'?1:0]));
 a.s.sample=sample(2,2);a.s.sample.sampledRows++;a.s.sample.enforcement.code='managed_delete_review_gate';a.s.sample.storedActivation.policyMode='enforce-delete-review';a.s.sample.deleteReview={stage:true,releaseCurrentActor:true,windows:{last24h:structuredClone(deletion),last48h:structuredClone(deletion)}};
 await a.$('tenant-mod-sample-refresh').fire('click');assert.match(a.$('tenant-mod-sample-results').textContent,/Egyedi üzenettörlés.*Szolgáltatói siker rögzítve: 1 \/ 1/);assert.match(a.$('tenant-mod-sample-results').textContent,/Eltérő vagy mentetlen/);assert.doesNotMatch(b.$('tenant-mod-sample-results').textContent,/Egyedi üzenettörlés/);
 a.s.sample.deleteReview.windows.last24h.executed=2;await a.$('tenant-mod-sample-refresh').fire('click');assert.equal(a.$('tenant-mod-sample-results').textContent,'');
 a.s.sample=sample(2,2,false);await a.$('tenant-mod-sample-refresh').fire('click');assert.match(a.$('tenant-mod-sample-status').textContent,/Korlátozott/);assert.match(a.$('tenant-mod-sample-results').textContent,/Hiányos vagy bizonytalan/);
 a.document.dispatchEvent({type:'managed-command-state-changed'});assert.equal(a.$('tenant-mod-sample-results').textContent,'');
 a.s.sample={...sample(2,2),source:'unknown'};await a.$('tenant-mod-sample-refresh').fire('click');assert.equal(a.$('tenant-mod-sample-results').textContent,'');assert.match(a.$('tenant-mod-sample-status').textContent,/nem ellenőrizhető/);
 await a.cardButton(0,'Szerkesztés').fire('click');const raw=a.read();raw.moderation.rules[0].terms=['fresh'];await a.set('draft',JSON.stringify(raw,null,2),'input');assert.equal(a.$('tenant-mod-cancel').hidden,true);assert.equal(a.$('tenant-mod-terms').value,'');
 await a.cardButton(0,'Szerkesztés').fire('click');await a.set('tenant-mod-search','fresh','input');a.s.denied=true;await a.$('tenant-mod-sample-refresh').fire('click');assert.equal(a.$('draft').value,'');assert.equal(a.$('tenant-mod-terms').value,'');assert.equal(a.$('tenant-mod-search').value,'');assert.equal(a.$('tenant-mod-exempt-vip').checked,false);assert.equal(a.$('tenant-mod-sample-results').textContent,'');assert.ok(a.invalidated());assert.match(b.$('tenant-mod-sample-results').textContent,/4 \/ 4/);
 let release;b.s.hold=new Promise(resolve=>{release=resolve;});const pending=b.$('tenant-mod-sample-refresh').fire('click');b.lifecycle.get('pagehide')();release();await pending;assert.equal(b.$('main').hidden,true);assert.equal(b.$('tenant-mod-sample-results').textContent,'');assert.equal(b.$('tenant-mod-sample-refresh').disabled,true);
});
test('tenant moderation native mobile Chromium: phrase inputs, role exceptions, sample and draft separation',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 const s=stateFor('tenant-mobile',2),origin='https://tenant-mobile.test',page=await browser.newPage({viewport:{width:375,height:900}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());assert.equal(u.origin,origin);const action=u.pathname.split('/').at(-1);
  if(u.pathname.startsWith('/api/')){if(action==='status')return route.fulfill({status:200,json:status(s)});if(action==='managed-moderation-diagnostics'){s.requests.push(action);return route.fulfill({status:200,json:s.sample});}if(action==='save'){s.requests.push(action);const r=save(s,route.request().postDataJSON());return route.fulfill({status:r.status,json:r.data});}return route.fulfill({status:404});}
  const name=u.pathname==='/admin/chatbot'?'admin-tenant-chatbot.html':u.pathname.slice(1);
  // The actual tenant page, script and styles. Shared controls and rewards
  // have independent native browser suites; no real outbound provider calls.
  if(name.endsWith('.js')&&name!=='assets/admin-tenant-chatbot.js')return route.fulfill({status:200,body:'',contentType:'text/javascript'});
  try{return route.fulfill({status:200,body:await readFile(new URL(name,base),'utf8'),contentType:name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html'});}catch{return route.fulfill({status:404});}
 });
 await page.goto(origin+'/admin/chatbot');await page.waitForFunction(()=>!document.getElementById('save').disabled);
 const card=page.locator('#tenant-mod-list article').first();assert.equal(await page.locator('#tenant-mod-dialog').isVisible(),false);await card.getByRole('button',{name:'Szerkesztés',exact:true}).click();assert.equal(await page.locator('#tenant-mod-dialog').isVisible(),true);
 await page.locator('#tenant-mod-terms').fill('TÉSZTA');await page.locator('#tenant-mod-exceptions').fill('tészta recept');await page.locator('#tenant-mod-diacritics').selectOption('true');await page.locator('#tenant-mod-exempt-vip').check();
 await page.locator('#tenant-mod-apply').click();assert.equal(await page.locator('#tenant-mod-dialog').isVisible(),false);assert.match(await card.textContent(),/teszta.*teszta recept.*VIP/);assert.deepEqual(s.requests,[]);
 await card.getByRole('button',{name:'Másolás letiltva',exact:true}).click();await page.locator('#tenant-mod-filter').selectOption('disabled');assert.match(await page.locator('#tenant-mod-count').textContent(),/2 \/ 3/);await page.locator('#tenant-mod-filter').selectOption('all');
 await page.locator('#tenant-mod-sample-refresh').click();await page.getByText('Eltérő vagy mentetlen piszkozat', {exact:false}).waitFor();assert.deepEqual(s.requests,['managed-moderation-diagnostics']);
 await page.locator('#save').click();await page.waitForFunction(()=>document.getElementById('draft-indicator').dataset.dirty==='false');assert.equal(s.revision,2);assert.deepEqual(s.requests,['managed-moderation-diagnostics','save']);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.deepEqual(errors,[]);
});
