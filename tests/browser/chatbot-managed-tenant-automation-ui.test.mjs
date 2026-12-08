import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import {runInNewContext} from 'node:vm';
import {chromium} from 'playwright';
register(new URL('../ts-extension-loader.mjs',import.meta.url));
const {compileDraft,syntheticIdentity,emptyDraft}=await import('../../src/core/chatbot-workspace.ts');
const {compileManagedKeywordGraph,resolveManagedKeywordRule}=await import('../../src/core/twitch-managed-bot-keyword-flow.ts');
const base=new URL('../../public/',import.meta.url);
const html=await readFile(new URL('admin-tenant-chatbot.html',base),'utf8'),source=await readFile(new URL('assets/admin-tenant-chatbot.js',base),'utf8');
const seed=siteId=>{
 const raw={...structuredClone(emptyDraft),flows:[
  {schemaVersion:1,id:'same-clock',enabled:true,trigger:{kind:'chat.keyword',reference:'ido'},entry:'condition',nodes:[{id:'condition',kind:'condition',variable:'clock.minute',operator:'gte',value:720},{id:'yes',kind:'action',action:{kind:'chat.reply',text:siteId+' private {{user.display_name}}'}},{id:'no',kind:'stop'}],edges:[{from:'condition',to:'yes',when:'true'},{from:'condition',to:'no',when:'false'}]},
  {schemaVersion:1,id:'advanced-stop',enabled:false,trigger:{kind:'chat.keyword',reference:'advanced'},entry:'stop',nodes:[{id:'stop',kind:'stop'}],edges:[]}
 ]};
 const result=compileDraft(raw,syntheticIdentity(siteId),1);assert.ok(result.ok);return result.draft;
};
function stateFor(siteId){return {siteId,draft:seed(siteId),revision:1,requests:[],denied:false,hold:null};}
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
  assert.match(path,/^\/api\/admin\/chatbot\/(status|save)$/);assert.equal(opts.credentials,'same-origin');assert.equal(opts.cache,'no-store');const action=path.split('/').at(-1);s.requests.push(action);
  const response=(status,data)=>({status,ok:status===200,json:async()=>structuredClone(data)});
  if(s.denied)return response(403,{ok:false,error:{code:'SITE_ACCESS_DENIED'}});
  if(action==='status'){const captured=structuredClone(status(s));if(s.hold)await s.hold;return response(200,captured);}
  if(action==='save'){const r=save(s,JSON.parse(opts.body));return response(r.status,r.data);}
  throw Error('Unexpected request');
 };
 runInNewContext(source,{document,window:{confirm:()=>true,addEventListener:(t,fn)=>lifecycle.set(t,fn)},location:{origin:'https://'+s.siteId+'.test',href:'https://'+s.siteId+'.test/admin/chatbot',replace(){},assign(){},reload(){}},history:{replaceState(){}},CustomEvent:class{constructor(type,opts){this.type=type;this.detail=opts?.detail;}},URL,fetch,crypto:{randomUUID:()=>`12345678-3333-4444-a123-${String(++fresh).padStart(12,'0')}`},navigator:{},console});
 const set=async(id,value,event)=>{$(id).value=value;if(event)await $(id).fire(event);};
 const cardButton=(i,label)=>{const walk=n=>[n,...n.children.flatMap(walk)];const b=walk($('tenant-faq-list').children[i]).find(n=>n.tag==='button'&&n.textContent===label);assert.ok(b,label);return b;};
 return {s,$,set,cardButton,read:()=>JSON.parse($('draft').value),lifecycle,document,invalidated:()=>invalidated};
}
test('tenant automation DOM contract: exact context conditions and display-name picker, two isolated tenants, saved draft and revocation',async()=>{
 const a=fixture(stateFor('tenant-a')),b=fixture(stateFor('tenant-b'));await new Promise(setImmediate);assert.equal(a.$('save').disabled,false);assert.equal(b.$('save').disabled,false);
 const initial=a.$('draft').value,beforeB=structuredClone(b.s.draft),clockBefore=structuredClone(a.s.draft.flows[0]),advanced=structuredClone(a.s.draft.flows[1]);
 assert.equal(clockBefore.id,b.s.draft.flows[0].id);assert.equal(clockBefore.nodes[0].id,b.s.draft.flows[0].nodes[0].id);
 assert.doesNotMatch(a.$('tenant-faq-list').textContent,/tenant-b private/);assert.doesNotMatch(b.$('tenant-faq-list').textContent,/tenant-a private/);
 await a.cardButton(0,'Szerkesztés').fire('click');assert.equal(a.$('tenant-faq-kind').value,'clock');assert.equal(a.$('tenant-faq-clock').value,'12:00');assert.equal(a.$('tenant-faq-clock-wrap').hidden,false);assert.equal(a.$('tenant-faq-balance').disabled,true);
 await a.set('tenant-faq-clock','24:00');await a.$('tenant-faq-form').fire('submit');assert.equal(a.$('draft').value,initial);
 await a.set('tenant-faq-clock','08:15');await a.set('tenant-faq-numeric-op','gte');await a.set('tenant-faq-yes-message','A private hello ');
 await a.$('tenant-faq-insert-yes').fire('click');assert.equal(a.$('tenant-faq-yes-message').value,'A private hello {{user.display_name}}');
 await a.$('tenant-faq-form').fire('submit');const clock=a.read().flows[0];
 assert.deepEqual(clock.nodes.map(n=>n.id),clockBefore.nodes.map(n=>n.id));assert.deepEqual(clock.edges,clockBefore.edges);assert.equal(clock.nodes[0].value,495);assert.equal(clock.nodes[0].operator,'gte');assert.equal(clock.nodes[1].action.text,'A private hello {{user.display_name}}');assert.deepEqual(a.read().flows[1],advanced);assert.equal(a.s.draft.flows[0].nodes[0].value,720);
 await a.set('tenant-faq-kind','balance','change');await a.set('tenant-faq-keyword','jutalom');await a.set('tenant-faq-balance','100');await a.set('tenant-faq-yes-message','A eligible');await a.set('tenant-faq-enabled','true');
 const beforeBalance=a.$('draft').value;await a.$('tenant-faq-form').fire('submit');assert.equal(a.$('draft').value,beforeBalance);assert.match(a.$('status').textContent,/pontszerzési piszkozat/);
 await a.set('tenant-faq-enabled','false');await a.set('tenant-faq-balance','1000001');await a.$('tenant-faq-form').fire('submit');assert.equal(a.$('draft').value,beforeBalance);
 await a.set('tenant-faq-balance','100');await a.set('tenant-faq-yes-message','{{points.balance}}');await a.$('tenant-faq-form').fire('submit');assert.equal(a.$('draft').value,beforeBalance);
 await a.set('tenant-faq-yes-message','A eligible');await a.$('tenant-faq-form').fire('submit');
 const balance=a.read().flows[2];assert.equal(balance.enabled,false);assert.equal(balance.nodes[0].variable,'points.balance');assert.equal(balance.nodes[0].value,100);
 await a.cardButton(2,'Engedélyezés a piszkozatban').fire('click');assert.equal(a.read().flows[2].enabled,false);
 await a.set('tenant-loyalty-enabled','true');await a.$('tenant-loyalty-form').fire('submit');assert.equal(a.read().loyalty.enabled,true);
 await a.cardButton(2,'Engedélyezés a piszkozatban').fire('click');assert.equal(a.read().flows[2].enabled,true);
 await a.set('tenant-loyalty-enabled','false');await a.$('tenant-loyalty-form').fire('submit');assert.equal(a.read().loyalty.enabled,true);assert.match(a.$('status').textContent,/pontfeltételes GYIK/);
 await a.set('tenant-faq-keyword','bemutatkozas');await a.set('tenant-faq-message','Szia ');await a.$('tenant-faq-insert-literal').fire('click');await a.set('tenant-faq-enabled','true');await a.$('tenant-faq-form').fire('submit');
 assert.equal(a.read().flows[3].nodes[0].action.text,'Szia {{user.display_name}}');assert.deepEqual(a.s.requests,['status']);assert.deepEqual(b.s.draft,beforeB);
 await a.$('save').fire('click');assert.equal(a.s.revision,2);assert.equal(a.$('draft-indicator').dataset.dirty,'false');assert.deepEqual(b.s.draft,beforeB);assert.deepEqual(a.s.draft.flows[1],{...advanced,revision:2});
 const bind={...syntheticIdentity(a.s.siteId),automationUserIds:[],revision:2,loyaltyEnabled:true},graphs=[a.s.draft.flows[0],a.s.draft.flows[2],a.s.draft.flows[3]].map(f=>compileManagedKeywordGraph(f,bind));assert.ok(graphs.every(Boolean));assert.equal(compileManagedKeywordGraph(a.s.draft.flows[2],{...bind,loyaltyEnabled:false}),null);
 const decide=(graph,text,h,m,balance,extra={})=>{const now=Date.UTC(2030,0,1,h,m);return resolveManagedKeywordRule([graph],'!',{siteId:a.s.siteId,channelId:'100',platform:'twitch',sourceChannelId:null,verified:true,messageId:'msg',occurredAtMs:now,userId:'102',badges:[],displayName:'TesztNéző',text,...extra},bind,now,balance);};
 assert.equal(decide(graphs[0],'ido',8,14),undefined);assert.equal(decide(graphs[0],'ido',8,15)?.message,'A private hello TesztNéző');
 assert.equal(decide(graphs[0],'ido',8,15,undefined,{siteId:'tenant-b'}),undefined);
 assert.equal(decide(graphs[1],'jutalom',0,0,99),undefined);assert.equal(decide(graphs[1],'jutalom',0,0,100)?.message,'A eligible');assert.equal(decide(graphs[1],'jutalom',0,0),undefined);
 assert.equal(decide(graphs[2],'bemutatkozas',0,0)?.message,'Szia TesztNéző');assert.equal(decide(graphs[2],'bemutatkozas',0,0,0,{displayName:'{{bad}}'}),undefined);
 await a.cardButton(0,'Szerkesztés').fire('click');const newer=a.read();newer.flows[0].nodes[0].value=500;await a.set('draft',JSON.stringify(newer,null,2),'input');assert.equal(a.$('tenant-faq-cancel').hidden,true);assert.equal(a.$('tenant-faq-clock').value,'12:00');assert.equal(a.$('tenant-faq-yes-message').value,'');
 await a.cardButton(0,'Szerkesztés').fire('click');a.s.denied=true;await a.$('reload').fire('click');assert.equal(a.$('draft').value,'');assert.equal(a.$('tenant-faq-yes-message').value,'');assert.equal(a.$('tenant-faq-insert-yes').disabled,true);assert.equal(a.$('tenant-faq-variable-note').textContent,'');assert.match(b.$('tenant-faq-list').textContent,/tenant-b private/);
 let release;b.s.hold=new Promise(resolve=>{release=resolve;});const pending=b.$('reload').fire('click');b.lifecycle.get('pagehide')();release();await pending;assert.equal(b.$('main').hidden,true);assert.equal(b.$('draft').value,'');assert.equal(b.$('tenant-faq-insert-literal').disabled,true);
});
test('tenant automation native mobile Chromium: safe picker and UTC condition, no activation',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 const s=stateFor('tenant-mobile'),origin='https://tenant-mobile.test',page=await browser.newPage({viewport:{width:375,height:900}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());assert.equal(u.origin,origin);const action=u.pathname.split('/').at(-1);
  if(u.pathname.startsWith('/api/')){if(action==='status')return route.fulfill({status:200,json:status(s)});if(action==='save'){s.requests.push(action);const r=save(s,route.request().postDataJSON());return route.fulfill({status:r.status,json:r.data});}throw Error('Unexpected API '+action);}
  const name=u.pathname==='/admin/chatbot'?'admin-tenant-chatbot.html':u.pathname.slice(1);
  if(name.endsWith('.js')&&name!=='assets/admin-tenant-chatbot.js')return route.fulfill({status:200,body:'',contentType:'text/javascript'});
  try{return route.fulfill({status:200,body:await readFile(new URL(name,base),'utf8'),contentType:name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html'});}catch{return route.fulfill({status:404});}
 });
 await page.goto(origin+'/admin/chatbot');await page.waitForFunction(()=>!document.getElementById('save').disabled);
 const card=page.locator('#tenant-faq-list article').first();await card.getByRole('button',{name:'Szerkesztés',exact:true}).click();
 await page.locator('#tenant-faq-clock').fill('08:15');await page.locator('#tenant-faq-yes-message').fill('Szia ');await page.locator('#tenant-faq-insert-yes').click();assert.match(await page.locator('#tenant-faq-yes-message').inputValue(),/\{\{user.display_name\}\}/);
 await page.locator('#tenant-faq-apply').click();assert.match(await card.textContent(),/UTC-idő.*08:15.*user.display_name/);assert.equal(s.revision,1);assert.deepEqual(s.requests,[]);
 await page.locator('#tenant-faq-kind').selectOption('balance');await page.locator('#tenant-faq-keyword').fill('jutalom');await page.locator('#tenant-faq-enabled').selectOption('true');await page.locator('#tenant-faq-yes-message').fill('Próba');await page.locator('#tenant-faq-apply').click();assert.match(await page.locator('#status').textContent(),/pontszerzési piszkozat/);assert.equal(s.revision,1);
 await page.locator('#tenant-faq-enabled').selectOption('false');await page.locator('#tenant-faq-apply').click();assert.match(await page.locator('#tenant-faq-list article').last().textContent(),/Saját SANCI-pont.*Letiltva/);
 await page.locator('#save').click();await page.waitForFunction(()=>document.getElementById('draft-indicator').dataset.dirty==='false');assert.equal(s.revision,2);assert.deepEqual(s.requests,['save']);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.deepEqual(errors,[]);
});
