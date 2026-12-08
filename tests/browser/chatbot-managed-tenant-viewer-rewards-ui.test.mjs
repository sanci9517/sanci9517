import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import {runInNewContext} from 'node:vm';
import {chromium} from 'playwright';
register(new URL('../ts-extension-loader.mjs',import.meta.url));
const {compileDraft,syntheticIdentity,emptyDraft}=await import('../../src/core/chatbot-workspace.ts');
const base=new URL('../../public/',import.meta.url);
const html=await readFile(new URL('admin-tenant-chatbot.html',base),'utf8'),source=await readFile(new URL('assets/admin-tenant-chatbot.js',base),'utf8');
const seed=siteId=>{
 const raw={...structuredClone(emptyDraft),commands:[{id:'same-command',trigger:'hello',aliases:['friendly'],template:siteId+' private reply',enabled:true}],loyalty:{enabled:true,award:1,dailyCap:50,minIntervalSeconds:60}};
 const result=compileDraft(raw,syntheticIdentity(siteId),1);assert.ok(result.ok);return result.draft;
};
function stateFor(siteId,ready=true){return {siteId,draft:seed(siteId),revision:1,requests:[],denied:false,hold:null,confirm:true,confirmCount:0,projection:{ready,releaseKnown:true,storedActivation:{activationVersion:siteId==='tenant-a'?9:3,draftRevision:1,paused:siteId==='tenant-b',enabled:siteId==='tenant-b'}}};}
function status(s){return {ok:true,data:{draftRevision:s.revision,draft:s.draft,tenantOAuthRedirectConfigured:false,managedPointsReadAvailable:false,managedViewerRewards:s.projection}};}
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
  assert.match(path,/^\/api\/admin\/chatbot\/(status|save)$/);assert.equal(opts.credentials,'same-origin');assert.equal(opts.cache,'no-store');const action=path.split('/').at(-1);s.requests.push(action);
  const response=(status,data)=>({status,ok:status===200,json:async()=>structuredClone(data)});
  if(s.denied)return response(403,{ok:false,error:{code:'SITE_ACCESS_DENIED'}});
  if(action==='status'){const captured=structuredClone(status(s));if(s.hold)await s.hold;return response(200,captured);}
  if(action==='save'){const r=save(s,JSON.parse(opts.body));return response(r.status,r.data);}
  throw Error('Unexpected request');
 };
 runInNewContext(source,{document,window:{confirm:()=>{s.confirmCount++;return s.confirm;},addEventListener:(t,fn)=>lifecycle.set(t,fn)},location:{origin:'https://'+s.siteId+'.test',href:'https://'+s.siteId+'.test/admin/chatbot',replace(){},assign(){},reload(){}},history:{replaceState(){}},CustomEvent:class{constructor(type,opts){this.type=type;this.detail=opts?.detail;}},URL,fetch,crypto:{randomUUID:()=>`12345678-3333-4444-a123-${String(++fresh).padStart(12,'0')}`},navigator:{},console});
 const set=async(id,value,event)=>{$(id).value=value;if(event)await $(id).fire(event);};
 return {s,$,set,read:()=>JSON.parse($('draft').value),lifecycle,document,invalidated:()=>invalidated};
}

test('tenant viewer reward opt-in DOM contract: explicit local change, independent saved and stored release, exact collisions and revocation',async()=>{
 const a=fixture(stateFor('tenant-a')),b=fixture(stateFor('tenant-b',false)),toggle='tenant-viewer-reward-toggle',active='tenant-viewer-reward-active',saved='tenant-viewer-reward-saved';
 await new Promise(setImmediate);assert.equal(a.$(toggle).disabled,false);assert.equal(b.$(toggle).disabled,true);
 assert.match(a.$(active).textContent,/9\. kiadás.*letiltva/);assert.match(b.$(active).textContent,/3\. kiadás.*engedélyezve.*szüneteltetve/);
 const initial=a.$('draft').value,beforeB=structuredClone(b.s.draft);
 assert.equal(a.s.draft.commands[0].id,b.s.draft.commands[0].id);
 await b.$(toggle).fire('click');assert.equal(b.s.confirmCount,0);assert.deepEqual(b.s.draft,beforeB);
 a.s.confirm=false;await a.$(toggle).fire('click');assert.equal(a.$('draft').value,initial);assert.equal(a.s.confirmCount,1);
 a.s.confirm=true;
 const setDraft=async patch=>{const d=JSON.parse(initial);patch(d);await a.set('draft',JSON.stringify(d,null,2),'input');};
 await setDraft(d=>d.loyalty.enabled=false);assert.equal(a.$(toggle).disabled,true);assert.match(a.$('tenant-viewer-reward-block').textContent,/pontszerzést/);
 await setDraft(d=>d.commands[0].aliases=['pont']);assert.equal(a.$(toggle).disabled,true);assert.match(a.$('tenant-viewer-reward-block').textContent,/ütközik/);
 await setDraft(d=>{d.commands[0].id='builtin-viewer-reward-redeem';d.commands[0].enabled=false;d.prefix='?';});assert.equal(a.$(toggle).disabled,true);
 await setDraft(d=>{d.commands[0].aliases=['pont'];d.prefix='?';});assert.equal(a.$(toggle).disabled,false,'fixed ! commands are separate from configurable prefix');
 await a.set('draft',initial,'input');await a.$(toggle).fire('click');assert.equal(a.read().viewerRewards.enabled,true);assert.equal(a.s.draft.viewerRewards.enabled,false);assert.deepEqual(a.s.requests,['status']);
 assert.match(a.$(saved).textContent,/1\. piszkozat: letiltva/);assert.match(a.$(active).textContent,/9\. kiadás.*letiltva/);
 await a.$('save').fire('click');assert.equal(a.s.revision,2);assert.equal(a.s.draft.viewerRewards.enabled,true);assert.match(a.$(saved).textContent,/2\. piszkozat: engedélyezve/);assert.match(a.$(active).textContent,/9\. kiadás.*letiltva/);
 assert.deepEqual(a.s.requests,['status','save']);assert.deepEqual(b.s.draft,beforeB);
 a.document.dispatchEvent({type:'managed-command-state-changed'});assert.match(a.$(active).textContent,/nem ellenőrizhető/);
 a.s.projection.ready=false;await a.$('reload').fire('click');assert.equal(a.$(toggle).disabled,false,'previous opt-in may always be disabled locally');
 await a.$(toggle).fire('click');assert.equal(a.read().viewerRewards.enabled,false);assert.equal(a.$(toggle).disabled,true);assert.equal(a.s.draft.viewerRewards.enabled,true);
 a.s.denied=true;await a.$('reload').fire('click');assert.equal(a.$('draft').value,'');assert.equal(a.$(toggle).disabled,true);assert.doesNotMatch(a.$(active).textContent,/9\. kiadás/);assert.doesNotMatch(a.$(saved).textContent,/2\. piszkozat/);
 let release;b.s.hold=new Promise(resolve=>{release=resolve;});const pending=b.$('reload').fire('click');b.lifecycle.get('pagehide')();release();await pending;assert.equal(b.$('main').hidden,true);assert.equal(b.$('draft').value,'');assert.equal(b.$(toggle).disabled,true);assert.doesNotMatch(b.$(active).textContent,/3\. kiadás/);
});
test('tenant viewer reward opt-in native mobile Chromium: bounded layout and save is not activation',async t=>{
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
 const toggle=page.locator('#tenant-viewer-reward-toggle');assert.equal(await toggle.isEnabled(),true);await toggle.click();
 assert.match(await page.locator('#tenant-viewer-reward-draft').textContent(),/engedélyezve/);assert.match(await page.locator('#tenant-viewer-reward-saved').textContent(),/letiltva/);assert.equal(s.revision,1);assert.deepEqual(s.requests,[]);
 await page.locator('#save').click();await page.waitForFunction(()=>document.getElementById('draft-indicator').dataset.dirty==='false');assert.equal(s.revision,2);assert.deepEqual(s.requests,['save']);assert.match(await page.locator('#tenant-viewer-reward-active').textContent(),/1\. piszkozat/);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.deepEqual(errors,[]);
});
