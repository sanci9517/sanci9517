import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import * as actualImporter from '../../public/admin-chatbot-import.js';
import * as actualPresets from '../../public/admin-chatbot-presets.js';
import * as actualArguments from '../../public/admin-chatbot-arguments.js';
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
  const n=new Node(tag,value);n.disabled=/\bdisabled\b/u.test(m[0]);n.hidden=/\bhidden\b/u.test(m[0]);
  if(id==='tenant-import-file'){let value='';n.files=[];Object.defineProperty(n,'value',{get:()=>value,set:v=>{value=v;if(v==='')n.files=[];}});}
  nodes.set(id,n);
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
 // Browser-relative dynamic module path mapped only in the VM harness. Native
 // fixture resolves the literal same-origin URL through its real module loader.
 const approvedImport="import('/admin-chatbot-import.js?v=22-portable-v4')";assert.ok(source.includes(approvedImport));
 const approvedArguments="import('/admin-chatbot-arguments.js?v=15-portable-v4')";assert.ok(source.includes(approvedArguments));
 const approvedPresets="import('/admin-chatbot-presets.js?v=4-session')";assert.ok(source.includes(approvedPresets));
 runInNewContext(source.replaceAll(approvedImport,'fixtureImporter()').replaceAll(approvedPresets,'fixturePresets()').replaceAll(approvedArguments,'fixtureArguments()'),{fixtureImporter:async()=>actualImporter,fixturePresets:async()=>actualPresets,fixtureArguments:async()=>actualArguments,document,JSON,window:{confirm:()=>true,addEventListener:(t,fn)=>lifecycle.set(t,fn)},location:{origin:'https://'+s.siteId+'.test',href:'https://'+s.siteId+'.test/admin/chatbot',replace(){},assign(){},reload(){}},history:{replaceState(){}},CustomEvent:class{constructor(type,opts){this.type=type;this.detail=opts?.detail;}},URL,fetch,crypto:{randomUUID:()=>`12345678-3333-4444-a123-${String(++fresh).padStart(12,'0')}`},navigator:{},console});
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
 s.draft.flows.push(...Array.from({length:18},(_,i)=>({schemaVersion:1,revision:1,id:'older-'+i,enabled:true,trigger:{kind:'chat.keyword',reference:'word'+i},entry:'reply',nodes:[{id:'reply',kind:'action',action:{kind:'chat.reply',text:'Existing '+i}}],edges:[]})));
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());assert.equal(u.origin,origin);const action=u.pathname.split('/').at(-1);
  if(u.pathname.startsWith('/api/')){if(action==='status')return route.fulfill({status:200,json:status(s)});if(action==='save'){s.requests.push(action);const r=save(s,route.request().postDataJSON());return route.fulfill({status:r.status,json:r.data});}throw Error('Unexpected API '+action);}
  const name=u.pathname==='/admin/chatbot'?'admin-tenant-chatbot.html':u.pathname.slice(1);
  if(name.endsWith('.js')&&!['assets/admin-tenant-chatbot.js','assets/admin-chatbot-command-flow.js'].includes(name))return route.fulfill({status:200,body:'',contentType:'text/javascript'});
  try{return route.fulfill({status:200,body:await readFile(new URL(name,base),'utf8'),contentType:name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html'});}catch{return route.fulfill({status:404});}
 });
 await page.goto(origin+'/admin/chatbot');await page.waitForFunction(()=>!document.getElementById('save').disabled);
 const card=page.locator('#tenant-faq-list article').first();await card.getByRole('button',{name:'Szerkesztés',exact:true}).click();
 await page.locator('#tenant-faq-clock').fill('08:15');await page.locator('#tenant-faq-yes-message').fill('Szia ');await page.locator('#tenant-faq-insert-yes').click();assert.match(await page.locator('#tenant-faq-yes-message').inputValue(),/\{\{user.display_name\}\}/);
 await page.locator('#tenant-faq-apply').click();assert.match(await card.textContent(),/UTC-idő.*08:15.*user.display_name/);assert.equal(s.revision,1);assert.deepEqual(s.requests,[]);
 await page.locator('#tenant-faq-open').click();
 assert.equal(await page.locator('#tenant-faq-dialog').isVisible(),true);
 await page.locator('#tenant-faq-kind').selectOption('balance');await page.locator('#tenant-faq-keyword').fill('jutalom');await page.locator('#tenant-faq-enabled').selectOption('true');await page.locator('#tenant-faq-yes-message').fill('Próba');await page.locator('#tenant-faq-apply').click();assert.match(await page.locator('#status').textContent(),/pontszerzési piszkozat/);assert.equal(s.revision,1);
 await page.locator('#tenant-faq-enabled').selectOption('false');await page.locator('#tenant-faq-apply').click();assert.match(await page.locator('#tenant-faq-list article').last().textContent(),/Saját SANCI-pont.*Letiltva/);
 await page.locator('#save').click();await page.waitForFunction(()=>document.getElementById('draft-indicator').dataset.dirty==='false');assert.equal(s.revision,2);assert.deepEqual(s.requests,['save']);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.deepEqual(errors,[]);
 assert.equal(s.draft.flows.length,21);const existing=structuredClone(s.draft.flows);
 const pair=page.locator('#managed-command-flow-builder');await pair.locator('#managed-command-flow-trigger').fill('community');await pair.locator('#managed-command-flow-yes').fill('Thanks');await pair.locator('#managed-command-flow-add').click();
 const local=JSON.parse(await page.locator('#draft').inputValue());assert.equal(local.flows.length,22);assert.deepEqual(local.flows.slice(0,21),existing);assert.equal(local.commands[0].enabled,false);
 await page.locator('#save').click();await page.waitForFunction(()=>document.getElementById('draft-indicator').dataset.dirty==='false');assert.equal(s.revision,3);assert.equal(s.draft.flows.length,22);assert.deepEqual(s.requests,['save','save']);assert.deepEqual(errors,[]);
 const stream=page.locator('#managed-stream-flow-builder');await stream.locator('#managed-stream-flow-message').fill('Üdv az élő adásban!');await stream.locator('#managed-stream-flow-add').click();
 assert.equal(JSON.parse(await page.locator('#draft').inputValue()).flows.at(-1).trigger.kind,'stream.online');
 await page.locator('#save').click();await page.waitForFunction(()=>document.getElementById('draft-indicator').dataset.dirty==='false');assert.equal(s.revision,4);assert.equal(s.draft.flows.at(-1).enabled,false);assert.deepEqual(s.requests,['save','save','save']);assert.deepEqual(errors,[]);
 const welcome=page.locator('#managed-welcome-builder');assert.match(await welcome.textContent(),/24 óránként egyszer/);
 await welcome.locator('#managed-welcome-message').fill('{{user.display_name}}');await welcome.locator('#managed-welcome-add').click();assert.match(await welcome.locator('[role=status]').textContent(),/változó nélküli/);
 await welcome.locator('#managed-welcome-message').fill('Üdv a chatben!');await welcome.locator('#managed-welcome-add').click();
 const next=JSON.parse(await page.locator('#draft').inputValue());assert.equal(next.flows.at(-1).trigger.kind,'chat.welcome');assert.equal(next.flows.at(-1).enabled,false);assert.equal(next.flows.at(-1).nodes[0].action.text,'Üdv a chatben!');
 assert.equal(s.draft.flows.at(-1).trigger.kind,'stream.online');assert.deepEqual(s.requests,['save','save','save']);assert.deepEqual(errors,[]);
 await welcome.locator('#managed-welcome-message').fill('Duplicated');await welcome.locator('#managed-welcome-add').click();assert.match(await welcome.locator('[role=status]').textContent(),/már létezik/);
 const aliases=page.locator('#managed-keyword-alias-builder');
 await aliases.locator('#managed-keyword-alias-input').fill('szia | SZIA');await aliases.locator('#managed-keyword-alias-message').fill('Üdv!');await aliases.locator('#managed-keyword-alias-add').click();assert.match(await aliases.locator('[role=status]').textContent(),/különböző/);
 await aliases.locator('#managed-keyword-alias-input').fill(' SZIA | Jo\u0301 este\u0301t | hello ');await aliases.locator('#managed-keyword-alias-add').click();
 const group=JSON.parse(await page.locator('#draft').inputValue()).flows.at(-1);assert.deepEqual(group.trigger,{kind:'chat.keyword.any',reference:'szia | jó estét | hello'});assert.equal(group.enabled,false);assert.equal(group.nodes[0].action.text,'Üdv!');
 assert.deepEqual(s.requests,['save','save','save']);assert.deepEqual(errors,[]);assert.equal(s.draft.flows.at(-1).trigger.kind,'stream.online');
 await aliases.locator('#managed-keyword-alias-input').fill('hello | más');await aliases.locator('#managed-keyword-alias-message').fill('Másik');await aliases.locator('#managed-keyword-alias-add').click();assert.match(await aliases.locator('[role=status]').textContent(),/Ütközés/);



});

test('tenant import DOM contract: actual parser, two tenant drafts, stale preview and delayed file read fencing',async()=>{
 // VM harness uses the actual local importer module and shared JSON realm.
 {
  const a=fixture(stateFor('tenant-import-a')),b=fixture(stateFor('tenant-import-b'));await new Promise(setImmediate);
  const a0=structuredClone(a.s.draft),b0=structuredClone(b.s.draft);
  const nb=(name,message,userLevel='everyone')=>({name:'!'+name,message,coolDown:15,userLevel});
  async function file(f,data,read){const n=f.$('tenant-import-file'),text=JSON.stringify(data);n.files=[{size:text.length,text:read??(async()=>text)}];n.value='commands.json';await n.fire('change');}
  await file(a,[nb('hello','A hello $(user)','subscriber'),nb('private','private regular','regular'),nb('dynamic','$(urlfetch https://bad.test)'),nb('dupe','One'),nb('dupe','Two'),nb('pont','reserved')]);await a.$('tenant-import-preview').fire('click');
  assert.match(a.$('tenant-import-summary').textContent,/1 átvehető.*5 kihagyva/);assert.match(a.$('tenant-import-results').textContent,/A hello {{user.display_name}}/);assert.match(a.$('tenant-import-results').textContent,/Feliratkozó.*tulajdonosi kivétel/);assert.deepEqual(a.read(),a0);assert.equal(b.$('tenant-import-results').textContent,'');assert.deepEqual(b.read(),b0);
  await b.set('tenant-import-source','streamelements','change');await file(b,[{command:'hello',response:'B hello $(sender)',accessLevel:500,cooldown:30,userCooldown:60,aliases:['hi'],type:'reply'}]);await b.$('tenant-import-preview').fire('click');
  assert.match(b.$('tenant-import-results').textContent,/B hello {{user.display_name}}/);await a.$('tenant-import-apply').fire('click');await b.$('tenant-import-apply').fire('click');
  for(const [f,d,before] of [[a,a.read(),a0],[b,b.read(),b0]]){
   assert.equal(d.commands.length,1);assert.equal(d.commands[0].enabled,false);assert.equal(d.commands[0].pointsCost,0);assert.equal(d.commands[0].actionRef,null);assert.deepEqual(f.s.draft,before);assert.equal(f.$('tenant-import-file').value,'');assert.equal(f.$('tenant-import-apply').disabled,true);assert.deepEqual(f.s.requests,['status']);
   for(const key of ['flows','timers','moderation','loyalty','viewerRewards'])assert.deepEqual(d[key],before[key]);
  }
  assert.equal(a.read().commands[0].template,'A hello {{user.display_name}}');assert.equal(b.read().commands[0].template,'B hello {{user.display_name}}');
  await a.$('save').fire('click');assert.equal(a.s.revision,2);assert.equal(a.s.draft.commands[0].enabled,false);assert.equal(b.s.revision,1);assert.deepEqual(a.s.requests,['status','save']);assert.deepEqual(b.s.requests,['status']);
  // Logical IDs and triggers can collide across independently saved drafts.
  await b.set('tenant-import-source','nightbot','change');await file(b,[nb('other','B another command')]);await b.$('tenant-import-preview').fire('click');const stale=b.read();stale.commands[0].template='new local edit';await b.set('draft',JSON.stringify(stale),'input');assert.equal(b.$('tenant-import-results').textContent,'');assert.equal(b.$('tenant-import-apply').disabled,true);
  await b.$('tenant-import-apply').fire('click');assert.deepEqual(b.read(),stale);
  await b.$('tenant-import-preview').fire('click');await b.set('tenant-import-source','streamelements','change');assert.equal(b.$('tenant-import-apply').disabled,true);
  // A file read already in flight must not be able to restore a preview in
  // a revoked workspace or after a bfcache/navigation lifecycle fence.
  let finish;await a.set('tenant-import-source','nightbot','change');await file(a,[nb('late','A late private text')],()=>new Promise(resolve=>{finish=resolve;}));
  const pending=a.$('tenant-import-preview').fire('click');await new Promise(setImmediate);a.s.denied=true;await a.$('reload').fire('click');finish(JSON.stringify([nb('late','A late private text')]));await pending;
  assert.equal(a.$('draft').value,'');assert.equal(a.$('tenant-import-file').value,'');assert.equal(a.$('tenant-import-results').textContent,'');assert.equal(a.$('tenant-import-apply').disabled,true);assert.equal(a.invalidated()>0,true);
  let finishB;await b.set('tenant-import-source','nightbot','change');await file(b,[nb('late','B late private text')],()=>new Promise(resolve=>{finishB=resolve;}));
  const pendingB=b.$('tenant-import-preview').fire('click');await new Promise(setImmediate);b.lifecycle.get('pagehide')();finishB(JSON.stringify([nb('late','B late private text')]));await pendingB;assert.equal(b.$('main').hidden,true);assert.equal(b.$('tenant-import-file').value,'');assert.equal(b.$('tenant-import-results').textContent,'');assert.equal(b.$('tenant-import-apply').disabled,true);
 }
});
test('tenant import: local preview in two independent authenticated workspaces, safe aliases/roles, explicit draft-only save and mobile layout',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 const fixturePage=async(siteId,width)=>{
  const s=stateFor(siteId),origin='https://'+siteId+'.test',page=await browser.newPage({viewport:{width,height:900}}),errors=[];
  const compiled=compileDraft({...s.draft,commands:[{id:'same-existing-id',trigger:'existing',template:'Private '+siteId,aliases:['taken'],enabled:true}]},syntheticIdentity(siteId),1);
  assert.ok(compiled.ok,JSON.stringify(compiled));s.draft=compiled.draft;
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
   const u=new URL(route.request().url());assert.equal(u.origin,origin);const action=u.pathname.split('/').at(-1);
   if(u.pathname.startsWith('/api/')){
    s.requests.push(action);
    if(action==='status')return route.fulfill(s.denied?{status:403,json:{ok:false,error:{code:'SITE_ACCESS_DENIED'}}}:{status:200,json:status(s)});
    if(action==='save'){const r=save(s,route.request().postDataJSON());return route.fulfill({status:r.status,json:r.data});}
    throw Error('Unexpected API '+action);
   }
   const name=u.pathname==='/admin/chatbot'?'admin-tenant-chatbot.html':u.pathname.slice(1);
   if(name.endsWith('.js')&&!['assets/admin-tenant-chatbot.js','admin-chatbot-import.js','admin-chatbot-arguments.js'].includes(name))return route.fulfill({status:200,body:'',contentType:'text/javascript'});
   try{return route.fulfill({status:200,body:await readFile(new URL(name,base),'utf8'),contentType:name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html'});}catch{return route.fulfill({status:404});}
  });
  await page.goto(origin+'/admin/chatbot');await page.waitForFunction(()=>!document.getElementById('save').disabled);await page.locator('#tenant-command-migration > summary').click();
  const select=source=>page.locator('#tenant-import-source').selectOption(source);
  const file=async(data)=>page.locator('#tenant-import-file').setInputFiles({name:'commands.json',mimeType:'application/json',buffer:Buffer.from(typeof data==='string'?data:JSON.stringify(data))});
  const preview=async()=>{await page.locator('#tenant-import-preview').click();await page.waitForFunction(()=>!document.getElementById('tenant-import-preview').disabled);};
  return {s,page,origin,errors,select,file,preview,read:async()=>JSON.parse(await page.locator('#draft').inputValue())};
 };
 const a=await fixturePage('tenant-import-a',375),b=await fixturePage('tenant-import-b',1280);
 const originalA=structuredClone(a.s.draft),originalB=structuredClone(b.s.draft);
 const nb=(name,message,userLevel='everyone')=>({name:'!'+name,message,coolDown:15,userLevel});
 await a.file({status:200,commands:[nb('hello','A hello $(user)','subscriber'),nb('taken','existing alias'),nb('dynamic','$(urlfetch https://bad.test)'),nb('dupe','One'),nb('dupe','Two'),nb('private','private regular','regular'),nb('markup','Hello <img src=x onerror=alert(1)>')]});
 await a.preview();assert.match(await a.page.locator('#tenant-import-summary').textContent(),/2 átvehető.*5 kihagyva/);
 const results=a.page.locator('#tenant-import-results');assert.match(await results.textContent(),/ütközik/);assert.match(await results.textContent(),/külső|Külső/);assert.equal(await results.locator('img').count(),0);
 await results.locator('details > summary').click();assert.match(await results.textContent(),/A hello \{\{user.display_name\}\}/);assert.match(await results.textContent(),/Feliratkozó.*tulajdonosi kivétel/);assert.deepEqual(await a.read(),originalA);
 assert.equal(await b.page.locator('#tenant-import-results').textContent(),'');assert.doesNotMatch(await b.page.locator('#tenant-command-list').textContent(),/tenant-import-a/);
 assert.deepEqual(a.s.requests,['status']);assert.deepEqual(b.s.requests,['status']);
 await b.select('streamelements');
 await b.file([{command:'hello',response:'B hello $(sender)',accessLevel:500,cooldown:30,userCooldown:60,aliases:['hi'],type:'reply'},{command:'reward',response:'unsupported',accessLevel:100,cooldown:0,userCooldown:0,cost:12}]);await b.preview();
 assert.match(await b.page.locator('#tenant-import-summary').textContent(),/1 átvehető.*1 kihagyva/);
 await a.page.locator('#tenant-import-apply').click();await b.page.locator('#tenant-import-apply').click();
 const localA=await a.read(),localB=await b.read();assert.equal(localA.commands.length,3);assert.equal(localB.commands.length,2);
 assert.deepEqual(localA.commands[0],originalA.commands[0]);assert.deepEqual(localB.commands[0],originalB.commands[0]);assert.equal(localA.commands[1].template,'A hello {{user.display_name}}');
 assert.equal(localB.commands[1].template,'B hello {{user.display_name}}');assert.deepEqual(localB.commands[1].aliases,['hi']);assert.equal(localB.commands[1].roles.anyOf[0],'moderator');assert.equal(localB.commands[1].replyMode,'reply');
 for(const d of [localA,localB])for(const c of d.commands.slice(1)){assert.equal(c.enabled,false);assert.equal(c.pointsCost,0);assert.equal(c.actionRef,null);}
 for(const key of ['timers','flows','moderation','loyalty','viewerRewards']){assert.deepEqual(localA[key],originalA[key]);assert.deepEqual(localB[key],originalB[key]);}
 assert.deepEqual(a.s.draft,originalA);assert.deepEqual(b.s.draft,originalB);assert.equal(await a.page.locator('#tenant-import-file').inputValue(),'');
 assert.equal(await a.page.locator('#tenant-import-apply').isDisabled(),true);assert.equal(await a.page.locator('#draft-indicator').getAttribute('data-dirty'),'true');
 await a.page.locator('#save').click();await a.page.waitForFunction(()=>document.getElementById('draft-indicator').dataset.dirty==='false');assert.equal(a.s.revision,2);assert.equal(b.s.revision,1);assert.deepEqual(a.s.requests,['status','save']);assert.deepEqual(b.s.requests,['status']);
 assert.equal(a.s.draft.commands[1].enabled,false);assert.equal(a.s.draft.commands[1].template,'A hello {{user.display_name}}');
 await b.page.locator('#save').click();await b.page.waitForFunction(()=>document.getElementById('draft-indicator').dataset.dirty==='false');assert.equal(b.s.revision,2);assert.deepEqual(b.s.requests,['status','save']);assert.equal(b.s.draft.commands[1].enabled,false);
 assert.equal(await a.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
 // No stale application after changing the local draft, changing the source,
 // reloading after membership revocation or navigating away.
 await a.file([nb('new','A pending')]);await a.preview();assert.equal(await a.page.locator('#tenant-import-apply').isEnabled(),true);
 const revised=await a.read();revised.commands[0].template='new local edit';await a.page.locator('#bot-commands-panel > details').filter({hasText:'Teljes konfiguráció · JSON'}).locator('summary').click();await a.page.locator('#draft').fill(JSON.stringify(revised));
 assert.equal(await a.page.locator('#tenant-import-apply').isDisabled(),true);assert.equal(await a.page.locator('#tenant-import-results').textContent(),'');
 await a.preview();await a.select('streamelements');assert.equal(await a.page.locator('#tenant-import-apply').isDisabled(),true);assert.equal(await a.page.locator('#tenant-import-results').textContent(),'');
 await a.select('nightbot');await a.file([nb('new','A pending')]);await a.preview();
 a.page.once('dialog',d=>d.accept());a.s.denied=true;await a.page.locator('#reload').click();await a.page.waitForFunction(()=>document.getElementById('draft').value==='');assert.equal(await a.page.locator('#tenant-import-file').inputValue(),'');assert.equal(await a.page.locator('#tenant-import-results').textContent(),'');assert.equal(await a.page.locator('#tenant-import-preview').isDisabled(),true);assert.equal(await a.page.locator('#tenant-import-apply').isDisabled(),true);
 await b.select('nightbot');await b.file([nb('pending','B pending')]);await b.preview();await b.page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));assert.equal(await b.page.locator('#tenant-import-file').inputValue(),'');assert.equal(await b.page.locator('#tenant-import-results').textContent(),'');assert.equal(await b.page.locator('#tenant-import-apply').isDisabled(),true);assert.equal(await b.page.locator('#main').isHidden(),true);
 assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
});

test('shared managed health DOM contract: manual tenant-local reason, distinct private view and stale/denied clearing',async()=>{
 const health=await readFile(new URL('admin-chatbot-health.js',base),'utf8');
 function panel(managedOnly){
  const node=tag=>{const n=new Node(tag);n.classList={add(){}};n.removeAttribute=()=>{};n.after=()=>{};Object.defineProperty(n,'childElementCount',{get:()=>n.children.length});return n;};
  const host=node('section');host.hidden=managedOnly;
  const events=new Map(),lifecycle=new Map(),requests=[];
  const data={source:'stored_site_telemetry',sampledAtMs:Date.now(),readiness:'no_active_config',managed:{source:'stored_managed_setup',liveProviderCheck:false,reason:managedOnly?'tenant_scope_missing':'active_recorded',release:managedOnly?null:{activationVersion:1,draftRevision:2,activeRevision:2,canActivate:false},secret:'DO_NOT_RENDER_SECRET'}};
  let denied=false,hold=null;
  const document={getElementById:id=>id==='chatbot-health'?host:null,createElement:node,createTextNode:text=>{const n=node('text');n.textContent=text;return n;},addEventListener:(name,fn)=>events.set(name,fn)};
  const fetch=async(path,options)=>{assert.equal(path,'/api/admin/chatbot/health');assert.equal(options.credentials,'same-origin');assert.equal(options.cache,'no-store');requests.push(path);if(hold)await hold;return {ok:!denied,json:async()=>({ok:!denied,data})};};
  runInNewContext(health,{document,fetch,window:{addEventListener:(name,fn)=>lifecycle.set(name,fn)}});
  const refresh=host.children.find(n=>n.tag==='button');
  return {host,refresh,requests,events,lifecycle,data,deny:()=>{denied=true;},delay:p=>{hold=p;}};
 }
 const a=panel(true),b=panel(false);
 assert.equal(a.host.hidden,false);assert.deepEqual(a.requests,[]);assert.deepEqual(b.requests,[]);
 await a.refresh.fire('click');await b.refresh.fire('click');
 assert.match(a.host.textContent,/Csatornaengedély hiányzik/);assert.match(a.host.textContent,/channel:bot/);
 assert.doesNotMatch(a.host.textContent,/Saját bot · Kapcsolati készültség|Rögzített aktív közös parancskiadás|DO_NOT_RENDER_SECRET/);
 assert.match(b.host.textContent,/Rögzített aktív közös parancskiadás/);assert.match(b.host.textContent,/Saját bot · Kapcsolati készültség/);
 assert.match(b.host.textContent,/nem élő Twitch-ellenőrzés/);assert.doesNotMatch(b.host.textContent,/DO_NOT_RENDER_SECRET/);
 a.deny();await a.refresh.fire('click');assert.doesNotMatch(a.host.textContent,/Csatornaengedély hiányzik/);assert.match(a.host.textContent,/diagnosztika most nem érhető el/);
 let unblock;b.delay(new Promise(resolve=>{unblock=resolve;}));const pending=b.refresh.fire('click');b.events.get('chatbot-workspace-invalidated')();unblock();await pending;
 assert.doesNotMatch(b.host.textContent,/Rögzített aktív közös parancskiadás/);assert.match(b.host.textContent,/új lekérést igényel/);
 assert.equal(a.requests.length,2);assert.equal(b.requests.length,2);
});

test('tenant portable bundle DOM contract: approved parser, separate local export/download and disabled-only append, exact stale and denied fences',async()=>{
 {
  const a=fixture(stateFor('tenant-portable-a')),b=fixture(stateFor('tenant-portable-b'));await new Promise(setImmediate);
  const a0=a.read(),b0=b.read(),source=structuredClone(a0);
  // V1 scenario deliberately contains only nonportable advanced flows.
  source.flows[0].nodes[0].variable='points.balance';source.flows[0].nodes[0].value=720;
  source.commands.push({id:'SECRET_SOURCE_OBJECT_ID',trigger:'portablehello',template:'Portable A',enabled:true});
  source.moderation.allowUserIds=['123456789'];source.moderation.regularUserIds=['987654321'];
  source.timers.push({id:'SECRET_TIMER_ID',enabled:true,timezone:'UTC',schedule:{kind:'interval',intervalSeconds:1800,anchorAt:Date.UTC(2030,0,1)},rotation:{mode:'sequential',items:[{id:'secretitem',kind:'command',value:'SECRET_SOURCE_OBJECT_ID'}]}});
  source.flows.push({schemaVersion:1,id:'SECRET_FLOW_ID',enabled:true,trigger:{kind:'chat.keyword',reference:'mikor adás'},entry:'entry',nodes:[{id:'entry',kind:'action',action:{kind:'chat.reply',text:'Adás hamarosan'}}],edges:[]});
  source.moderation.rules.push({id:'SECRET_RULE_ID',kind:'caps',enabled:true,exemptRoles:[],action:{kind:'warn'},steps:[],minLetters:4,minPercent:80});
  await a.set('draft',JSON.stringify(source),'input');await a.$('tenant-portable-export').fire('click');
  assert.match(a.$('tenant-import-summary').textContent,/4 átvihető.*2 kihagyva/);assert.equal(a.$('tenant-portable-download').disabled,false);assert.equal(a.$('tenant-import-apply').disabled,true);
  const result=a.$('tenant-import-results');assert.doesNotMatch(result.textContent,/SECRET_|123456789|987654321|allowUserIds|regularUserIds|tenant-portable-a/);
  const portable=JSON.parse(result.children.at(-1).children.at(-1).textContent);assert.equal(portable.version,1);assert.equal(portable.timers[0].rotation.items[0].value,'portablehello');
  assert.deepEqual(a.s.requests,['status']);assert.deepEqual(b.s.requests,['status']);assert.deepEqual(a.s.draft,a0);assert.deepEqual(b.s.draft,b0);
  // Change while export preview exists; old downloaded data cannot be reused.
  await a.set('draft',JSON.stringify(a0),'input');assert.equal(a.$('tenant-portable-download').disabled,true);assert.equal(a.$('tenant-import-results').textContent,'');
  await b.set('tenant-import-source','portable','change');const file=b.$('tenant-import-file'),raw=JSON.stringify(portable);file.files=[{size:raw.length,text:async()=>raw}];file.value='portable.json';await file.fire('change');await b.$('tenant-import-preview').fire('click');
  assert.match(b.$('tenant-import-summary').textContent,/4 átvihető.*0 kihagyva/);assert.equal(b.$('tenant-import-apply').disabled,false);assert.deepEqual(b.read(),b0);
  await b.$('tenant-import-apply').fire('click');const next=b.read();assert.equal(next.commands[0].enabled,false);assert.equal(next.timers[0].enabled,false);assert.equal(next.flows.at(-1).enabled,false);assert.equal(next.moderation.rules[0].enabled,false);
  assert.equal(next.timers[0].rotation.items[0].value,next.commands[0].id);assert.deepEqual(next.flows.slice(0,2),b0.flows);assert.deepEqual(next.moderation.allowUserIds,b0.moderation.allowUserIds);assert.deepEqual(b.s.requests,['status']);
  await b.$('save').fire('click');assert.equal(b.s.revision,2);assert.equal(a.s.revision,1);assert.deepEqual(b.s.requests,['status','save']);assert.deepEqual(a.s.requests,['status']);
  await b.$('tenant-portable-export').fire('click');assert.equal(b.$('tenant-portable-download').disabled,false);b.s.denied=true;await b.$('reload').fire('click');
  assert.equal(b.$('tenant-portable-download').disabled,true);assert.equal(b.$('tenant-import-results').textContent,'');assert.equal(b.$('draft').value,'');
 }
});


test('tenant Twitch starter and command organization DOM contract: selected disabled copies, alias collision, private facets and exact draft fence',async()=>{
 function state(site,alias){const s=stateFor(site),r=compileDraft({...s.draft,commands:[{id:'same-id',trigger:'original',aliases:alias?[alias]:[],template:site+' response',category:site+' group',tags:[site+' tag','foo,bar'],enabled:true}]},syntheticIdentity(site),1);assert.ok(r.ok);s.draft=r.draft;return s;}
 const a=fixture(state('preset-a','MENETREND')),b=fixture(state('preset-b',null));await new Promise(setImmediate);
 const a0=a.read(),b0=b.read();a.document.dispatchEvent({type:'managed-command-state',detail:{available:true,draftRevision:1,eligibilityCode:'unsupported_draft',issues:[{kind:'command',id:'sensitive-round',reasons:['community_queue_not_ready']}]}});assert.equal(a.$('tenant-community-queue-block').hidden,false);assert.match(a.$('tenant-community-queue-block').textContent,/igazolt forduló.*üzemeltetői kapu/);assert.doesNotMatch(a.$('tenant-community-queue-block').textContent,/sensitive-round/);assert.equal(b.$('tenant-community-queue-block').hidden,true);assert.equal(a.$('twitch-starter-preview').disabled,false);assert.equal(b.$('twitch-starter-preview').disabled,false);
 await a.$('twitch-starter-preview').fire('click');await b.$('twitch-starter-preview').fire('click');assert.match(a.$('twitch-starter-status').textContent,/4 kijelölve.*1 kihagyva/);assert.match(a.$('twitch-starter-results').textContent,/Ütköző név vagy alias: !menetrend/);assert.match(b.$('twitch-starter-status').textContent,/5 kijelölve.*0 kihagyva/);
 assert.deepEqual(a.read(),a0);assert.deepEqual(b.read(),b0);assert.deepEqual(a.s.requests,['status']);assert.deepEqual(b.s.requests,['status']);
 const stale=a.read();stale.commands[0].template='new draft';await a.set('draft',JSON.stringify(stale),'input');assert.equal(a.$('twitch-starter-apply').disabled,true);assert.equal(a.$('twitch-starter-results').textContent,'');assert.equal(a.$('tenant-community-queue-block').hidden,true);
 await a.$('twitch-starter-preview').fire('click');const checkbox=a.$('twitch-starter-results').children[3].children[0].children[0];checkbox.checked=false;await checkbox.fire('change');assert.match(a.$('twitch-starter-status').textContent,/3 kijelölve/);
 await a.$('twitch-starter-apply').fire('click');let next=a.read();assert.equal(next.commands.length,4);assert.ok(next.commands.slice(1).every(c=>c.enabled===false));assert.deepEqual(next.commands[0],stale.commands[0]);assert.deepEqual(a.s.draft,a0);assert.deepEqual(b.read(),b0);assert.deepEqual(a.s.requests,['status']);
 const facet=a.$('tenant-command-category-filter');assert.match(facet.textContent,/preset-a group/);assert.doesNotMatch(facet.textContent,/preset-b group/);assert.match(b.$('tenant-command-category-filter').textContent,/preset-b group/);
 await a.set('tenant-command-category-filter','v:preset-a group','change');const list=a.$('tenant-command-list');assert.equal(list.children.length,1);assert.match(list.textContent,/foo,bar/);
 const walk=n=>[n,...n.children.flatMap(walk)];await walk(list.children[0]).find(n=>n.tag==='button'&&n.textContent==='Szerkesztés').fire('click');assert.equal(a.$('tenant-command-tags').value,'preset-a tag\nfoo,bar');
 const before=JSON.stringify(a.read());await a.set('tenant-command-tags','Foo\nfoo');await a.$('tenant-command-form').fire('submit');assert.equal(JSON.stringify(a.read()),before);assert.match(a.$('status').textContent,/címke/);
 await a.set('tenant-command-category','Új csoport');await a.set('tenant-command-tags','információ\nfoo,bar');await a.$('tenant-command-form').fire('submit');next=a.read();assert.equal(next.commands[0].category,'Új csoport');assert.deepEqual(next.commands[0].tags,['információ','foo,bar']);
 await a.set('tenant-command-tag-filter','v:foo,bar','change');assert.equal(list.children.length,1);await a.set('tenant-command-tag-filter','all','change');const order=next.commands.map(c=>c.id);await a.set('tenant-command-sort','trigger','change');assert.deepEqual(a.read().commands.map(c=>c.id),order);
 await a.$('save').fire('click');assert.equal(a.s.revision,2);assert.equal(b.s.revision,1);assert.deepEqual(a.s.requests,['status','save']);assert.deepEqual(b.s.requests,['status']);
 await a.$('twitch-starter-preview').fire('click');a.s.denied=true;await a.$('reload').fire('click');assert.equal(a.$('twitch-starter-results').textContent,'');assert.equal(a.$('twitch-starter-preview').disabled,true);assert.doesNotMatch(a.$('tenant-command-category-filter').textContent,/Új csoport/);
 b.lifecycle.get('pagehide')();assert.equal(b.$('twitch-starter-results').textContent,'');assert.equal(b.$('twitch-starter-apply').disabled,true);assert.doesNotMatch(b.$('tenant-command-category-filter').textContent,/preset-b group/);
});

test('Twitch starter native mobile Chromium: first and secondary workspaces preview, select and save without activation',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 async function open(siteId,primary,width,alias){
  const s=stateFor(siteId),origin='https://'+siteId+'.test',page=await browser.newPage({viewport:{width,height:900}}),errors=[];
  const r=compileDraft({...s.draft,commands:[{id:'same-id',trigger:'original',aliases:alias?[alias]:[],category:siteId+' group',tags:['existing'],template:'Private '+siteId,enabled:true}]},syntheticIdentity(siteId),1);assert.ok(r.ok);s.draft=r.draft;
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
   const path=new URL(route.request().url());assert.equal(path.origin,origin);const action=path.pathname.split('/').at(-1);
   if(path.pathname.startsWith('/api/')){
    s.requests.push(action);
    if(action==='status')return route.fulfill(s.denied?{status:403,json:{ok:false,error:{code:'SITE_ACCESS_DENIED'}}}:{status:200,json:{ok:true,data:{...status(s).data,activeRevision:null,paused:true,connectionAvailable:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[]}}});
    if(action==='save'){const r=save(s,route.request().postDataJSON());return route.fulfill({status:r.status,json:r.data});}throw Error('Unexpected API '+action);
   }
   const file=path.pathname==='/admin/chatbot'?(primary?'admin-chatbot.html':'admin-tenant-chatbot.html'):path.pathname.slice(1);
   if(!/^(?:admin-chatbot(?:-[\w-]+)?\.(?:html|css|js)|admin-tenant-chatbot\.html|assets\/admin-tenant-chatbot\.(?:js|css)|assets\/admin-tenant-home\.css|admin-shell\.css|admin-integrations\.css|admin-stream-workspace\.css)$/u.test(file))return route.fulfill({status:404});
   return route.fulfill({status:200,body:await readFile(new URL(file,base),'utf8'),contentType:file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html'});
  });
  await page.goto(origin+'/admin/chatbot');await page.waitForFunction(()=>!document.getElementById('twitch-starter-preview').disabled);await page.locator('#bot-commands-tab').click();await page.locator('#twitch-starter-panel > summary').click();
  return {s,page,errors,read:async()=>JSON.parse(await page.locator('#draft').inputValue())};
 }
 const a=await open('starter-primary',true,375,'MENETREND'),b=await open('starter-secondary',false,390,null),a0=await a.read(),b0=await b.read();
 for(const f of [a,b])await f.page.locator('#twitch-starter-preview').click();
 assert.match(await a.page.locator('#twitch-starter-status').textContent(),/4 kijelölve.*1 kihagyva/);assert.match(await b.page.locator('#twitch-starter-status').textContent(),/5 kijelölve.*0 kihagyva/);
 assert.equal(await a.page.locator('#twitch-starter-results article').nth(1).locator('input').isDisabled(),true);assert.deepEqual(await a.read(),a0);assert.deepEqual(await b.read(),b0);
 await a.page.locator('#twitch-starter-results article').nth(3).locator('input').uncheck();await a.page.locator('#twitch-starter-apply').click();assert.equal((await a.read()).commands.length,4);assert.ok((await a.read()).commands.slice(1).every(c=>!c.enabled));
 await b.page.locator('#twitch-starter-apply').click();assert.equal((await b.read()).commands.length,6);assert.ok((await b.read()).commands.slice(1).every(c=>!c.enabled));assert.deepEqual(a.s.requests,['status']);assert.deepEqual(b.s.requests,['status']);
 const group=b.page.locator('#tenant-command-category-filter');assert.match(await group.textContent(),/starter-secondary group/);assert.doesNotMatch(await group.textContent(),/starter-primary group/);
 await group.selectOption('v:starter-secondary group');assert.equal(await b.page.locator('#tenant-command-list article').count(),1);await b.page.locator('#tenant-command-list article').getByRole('button',{name:'Szerkesztés',exact:true}).click();await b.page.locator('#tenant-command-category').fill('Új csoport');await b.page.locator('#tenant-command-tags').fill('kereshető\ninfó');await b.page.locator('#tenant-add-command').click();assert.equal((await b.read()).commands[0].category,'Új csoport');
 // Advanced catalogue: search, translation, explicit selection and local-only draft.
 const beforeAdvancedA=await a.read(),beforeAdvancedB=await b.read();
 await a.page.locator('#twitch-starter-pack').selectOption('tools');await a.page.locator('#twitch-starter-search').fill('kerekit');await a.page.locator('#twitch-starter-preview').click();
 assert.equal(await a.page.locator('#twitch-starter-results article').count(),1);assert.match(await a.page.locator('#twitch-starter-results').textContent(),/Kerekítés.*\{\{math.round\}\}.*!round 3.14159 2/s);assert.ok(await a.page.locator('#twitch-starter-apply').isDisabled());
 await a.page.locator('#twitch-starter-results input').check();await a.page.locator('#twitch-starter-locale').selectOption('en');assert.ok(await a.page.locator('#twitch-starter-apply').isDisabled());assert.equal(await a.page.locator('#twitch-starter-results article').count(),0);
 await a.page.locator('#twitch-starter-search').fill('rounding');await a.page.locator('#twitch-starter-preview').click();assert.match(await a.page.locator('#twitch-starter-results').textContent(),/Rounding.*Result/s);await a.page.locator('#twitch-starter-results input').check();await a.page.locator('#twitch-starter-apply').click();
 const afterAdvancedA=await a.read();assert.deepEqual(afterAdvancedA.commands.slice(0,-1),beforeAdvancedA.commands);assert.equal(afterAdvancedA.commands.at(-1).locale,'en');assert.equal(afterAdvancedA.commands.at(-1).enabled,false);assert.equal(afterAdvancedA.commands.at(-1).trigger,'round');assert.deepEqual(await b.read(),beforeAdvancedB);
 await b.page.locator('#twitch-starter-pack').selectOption('stream');await b.page.locator('#twitch-starter-search').fill('adas cime');await b.page.locator('#twitch-starter-preview').click();assert.equal(await b.page.locator('#twitch-starter-results article').count(),1);assert.match(await b.page.locator('#twitch-starter-results').textContent(),/Adás címe.*stream.title/s);await b.page.locator('#twitch-starter-results input').check();await b.page.locator('#twitch-starter-apply').click();assert.equal((await b.read()).commands.at(-1).enabled,false);assert.equal((await b.read()).commands.at(-1).trigger,'title');assert.deepEqual(a.s.requests,['status']);assert.deepEqual(b.s.requests,['status']);
 await a.page.locator('#save').click();await a.page.waitForFunction(()=>document.getElementById('draft-indicator').dataset.dirty==='false');assert.equal(a.s.revision,2);assert.equal(b.s.revision,1);assert.deepEqual(a.s.requests,['status','save']);assert.deepEqual(b.s.requests,['status']);
 for(const f of [a,b]){await f.page.locator('#twitch-starter-preview').click();for(const width of [320,390,1280]){await f.page.setViewportSize({width,height:900});assert.equal(await f.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);}assert.deepEqual(f.errors,[]);}
 await a.page.locator('#twitch-starter-preview').click();a.s.denied=true;await a.page.locator('#reload').click();await a.page.waitForFunction(()=>document.getElementById('twitch-starter-preview').disabled);assert.equal(await a.page.locator('#twitch-starter-results').textContent(),'');
 await b.page.evaluate(()=>window.dispatchEvent(new Event('pagehide')));assert.equal(await b.page.locator('#twitch-starter-preview').isDisabled(),true);assert.equal(await b.page.locator('#twitch-starter-results').textContent(),'');
});

test('tenant typed command DOM contract: actual host draft and revision fence, independent tenant and save',async()=>{
 function state(site){const s=stateFor(site),r=compileDraft({...s.draft,commands:[{id:'same-id',trigger:'same',template:'Value {{args[0]}}',category:site}]},syntheticIdentity(site),1);assert.ok(r.ok);s.draft=r.draft;return s;}
 const a=fixture(state('argument-a')),b=fixture(state('argument-b'));await new Promise(setImmediate);
 const walk=n=>[n,...n.children.flatMap(walk)];
 async function editor(x,max){
  const root=walk(x.$('tenant-command-list')).find(n=>n.className==='command-argument-editor');assert.ok(root);root.open=true;await root.fire('toggle');
  const btn=name=>{const n=walk(root).find(n=>n.tag==='button'&&n.textContent===name);assert.ok(n,name);return n;},set=async(title,v,event='change')=>{const n=walk(root).find(n=>n.tag==='label'&&n.text===title)?.children[0];assert.ok(n,title);n.value=v;await n.fire(event);};
  await set('Paraméterek módja','typed');await btn('Paraméter hozzáadása').fire('click');await set('Típus','integer');await set('Maximum (1 000 000)',String(max),'input');await set('Mesterséges minta (kezdőparancs nélkül)','11','input');await btn('Paraméterfeltétel előnézete').fire('click');
  return {root,apply:()=>btn('Alkalmazás a piszkozatban').fire('click')};
 }
 const one=await editor(a,10),two=await editor(b,20);assert.match(one.root.textContent,/típusa vagy tartománya hibás/);assert.match(two.root.textContent,/megfelel/);
 await one.apply();assert.equal(a.read().commands[0].argumentPolicy.fields[0].max,10);assert.equal(a.s.draft.commands[0].argumentPolicy,undefined);assert.equal(b.read().commands[0].argumentPolicy,undefined);
 const changed=b.read();changed.commands[0].category='changed';await b.set('draft',JSON.stringify(changed));await two.apply();assert.equal(b.read().commands[0].argumentPolicy,undefined);assert.match(two.root.textContent,/változott/);
 await a.$('save').fire('click');assert.equal(a.s.revision,2);assert.equal(a.s.draft.commands[0].argumentPolicy.fields[0].max,10);assert.deepEqual(a.s.requests,['status','save']);assert.deepEqual(b.s.requests,['status']);
 const old=await editor(b,20);b.s.denied=true;await b.$('reload').fire('click');await old.apply();assert.equal(b.s.draft.commands[0].argumentPolicy,undefined);
});


test('tenant portable v2 DOM contract: exact typed policy survives transfer, two drafts and stale/denied evidence',async()=>{
 const source=stateFor('typed-source'),target=stateFor('typed-target'),policy={fields:[{kind:'integer',required:true,min:1,max:4},{kind:'choice',required:false,values:['red','blue']}]};
 for(const [s,cmd] of [[source,{id:'same-id',trigger:'typed',template:'Value {{args[0]}}',argumentPolicy:policy,enabled:true}],[target,{id:'same-id',trigger:'other',template:'Target only',enabled:false}]]){
  const c=compileDraft({...s.draft,commands:[cmd],flows:[]},syntheticIdentity(s.siteId),1);assert.ok(c.ok);s.draft=c.draft;
 }
 const a=fixture(source),b=fixture(target);await new Promise(setImmediate);const beforeA=a.read(),beforeB=b.read();
 await a.$('tenant-portable-export').fire('click');
 assert.match(a.$('tenant-import-summary').textContent,/V2.*1 átvihető/);
 const exported=JSON.parse(a.$('tenant-import-results').children.at(-1).children.at(-1).textContent);
 assert.equal(exported.version,2);assert.deepEqual(exported.commands[0].argumentPolicy,policy);assert.doesNotMatch(JSON.stringify(exported),/same-id|typed-source|typed-target|Target only/);
 assert.equal(a.$('tenant-portable-download').disabled,false);assert.deepEqual(a.read(),beforeA);assert.deepEqual(b.read(),beforeB);
 await b.set('tenant-import-source','portable','change');const file=b.$('tenant-import-file'),raw=JSON.stringify(exported);file.files=[{size:raw.length,text:async()=>raw}];file.value='typed-v2.json';await file.fire('change');await b.$('tenant-import-preview').fire('click');
 assert.match(b.$('tenant-import-summary').textContent,/V2.*1 átvihető/);assert.equal(b.$('tenant-import-apply').disabled,false);assert.deepEqual(b.read(),beforeB);
 // Even a silent editor replacement cannot apply an old file preview.
 const changed={...beforeB,commands:[{...beforeB.commands[0],template:'Changed locally'}]};
 await b.set('draft',JSON.stringify(changed));await b.$('tenant-import-apply').fire('click');
 assert.deepEqual(b.read(),changed);assert.match(b.$('tenant-import-summary').textContent,/változott/);
 await b.$('tenant-import-preview').fire('click');await b.$('tenant-import-apply').fire('click');const next=b.read();
 assert.deepEqual(next.commands[1].argumentPolicy,policy);assert.equal(next.commands[1].enabled,false);assert.deepEqual(next.commands[0],changed.commands[0]);assert.deepEqual(a.read(),beforeA);
 assert.deepEqual(b.s.requests,['status']);assert.deepEqual(a.s.requests,['status']);await b.$('save').fire('click');assert.equal(b.s.revision,2);assert.equal(a.s.revision,1);assert.deepEqual(b.s.draft.commands[1].argumentPolicy,policy);
 await b.$('tenant-portable-export').fire('click');b.s.denied=true;await b.$('reload').fire('click');assert.equal(b.$('tenant-import-results').textContent,'');assert.equal(b.$('tenant-portable-download').disabled,true);
});

for(const version of [2,3,4])test(version===4?'native portable v4 mobile Chromium: first export second import, fixed pool plus typed graph and no activate':version===2?'native portable v2 mobile Chromium: first export second import, same ID and exact persisted policy, no activate':'native portable v3 mobile Chromium: first export second import, same ID and exact persisted policy/graph, no activate',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 const policy={fields:[{kind:'integer',required:true,min:1,max:5},{kind:'choice',required:false,values:['piros','kék']}]};
 async function mount(siteId,primary){
  const s=stateFor(siteId),origin='https://'+siteId+'.test',page=await browser.newPage({viewport:{width:375,height:900},acceptDownloads:true}),errors=[];
  const flow=structuredClone(s.draft.flows[0]);flow.id=primary?'native-source-flow':'portable-flow-1';flow.trigger.reference=primary?'portable graph':'other keyword';flow.nodes[1].action.text=primary?'Only portable reply {{user.display_name}}':'Target own reply';
  const cfg=compileDraft({...s.draft,flows:version>=3?[flow]:[],commands:[primary?{id:'same-private-command',trigger:'typedportable',template:'Value {{args[0]}}',argumentPolicy:policy,enabled:true}:{id:'same-private-command',trigger:'other',template:'Target only',enabled:false},...(primary&&version===4?[{id:'private-pool-id',trigger:'quote',template:'{{random.choice}}',replyPool:['Quote alpha','Quote beta'],enabled:true}]:[])]},syntheticIdentity(siteId),1);
  assert.ok(cfg.ok,JSON.stringify(cfg));s.draft=cfg.draft;page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
   const u=new URL(route.request().url());assert.equal(u.origin,origin);const action=u.pathname.split('/').at(-1);
   if(u.pathname.startsWith('/api/')){
    s.requests.push(action);
    if(action==='status')return route.fulfill(s.denied?{status:403,json:{ok:false,error:{code:'SITE_ACCESS_DENIED'}}}:{status:200,json:{ok:true,data:{...status(s).data,activeRevision:null,paused:true,connectionAvailable:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[]}}});
    if(action==='save'){const r=save(s,route.request().postDataJSON());return route.fulfill({status:r.status,json:r.data});}throw Error('Unexpected API '+action);
   }
   const name=u.pathname==='/admin/chatbot'?(primary?'admin-chatbot.html':'admin-tenant-chatbot.html'):u.pathname.slice(1);
   if(!/^(?:admin-chatbot(?:-[\w-]+)?\.(?:html|css|js)|admin-tenant-chatbot\.html|assets\/admin-tenant-chatbot\.(?:js|css)|assets\/admin-tenant-home\.css|admin-shell\.css|admin-integrations\.css|admin-stream-workspace\.css)$/u.test(name))return route.fulfill({status:404});
   return route.fulfill({status:200,body:await readFile(new URL(name,base),'utf8'),contentType:name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html'});
  });
  await page.goto(origin+'/admin/chatbot');await page.waitForFunction(()=>!document.getElementById('save').disabled);await page.locator('#bot-commands-tab').click();
  if(primary)await page.locator('#portable-panel > summary').click();else await page.locator('#tenant-import-source').evaluate(el=>{el.closest('details').open=true;});
  return {s,page,errors,read:async()=>JSON.parse(await page.locator('#draft').inputValue())};
 }
 const a=await mount('portable-v'+version+'-primary',true),b=await mount('portable-v'+version+'-secondary',false),beforeA=await a.read(),beforeB=await b.read();
 await a.page.locator('#export').click();await a.page.waitForFunction(()=>!document.getElementById('portable-download').disabled);
 assert.match(await a.page.locator('#portable-summary').textContent(),new RegExp('V'+version+'.*'+(version===4?3:version===3?2:1)+' átvihető'));
 const promise=a.page.waitForEvent('download');await a.page.locator('#portable-download').click();const dl=await promise;assert.equal(dl.suggestedFilename(),'sanci-chatbot-portable-v'+version+'.json');
 const bytes=await readFile(await dl.path()),bundle=JSON.parse(bytes);assert.equal(bundle.version,version);assert.deepEqual(bundle.commands[0].argumentPolicy,policy);assert.doesNotMatch(bytes.toString(),/same-private-command|portable-v[234]-primary|Target only|native-source-flow|private-pool-id/);
 if(version===4){assert.deepEqual(bundle.commands[1].replyPool,['Quote alpha','Quote beta']);assert.equal(bundle.commands[0].replyPool,null);}
 if(version>=3){assert.equal(bundle.flows[0].trigger.reference,'portable graph');assert.deepEqual(bundle.flows[0].dependencies,{nodes:['node-1','node-2','node-3'],external:[]});}
 await b.page.locator('#tenant-import-source').selectOption('portable');
 await b.page.locator('#tenant-import-file').setInputFiles({name:'portable.json',mimeType:'application/json',buffer:bytes});await b.page.locator('#tenant-import-preview').click();await b.page.waitForFunction(()=>!document.getElementById('tenant-import-apply').disabled);
 assert.match(await b.page.locator('#tenant-import-summary').textContent(),new RegExp('V'+version+'.*'+(version===4?3:version===3?2:1)+' átvihető'));assert.deepEqual(await a.read(),beforeA);assert.deepEqual(await b.read(),beforeB);
 await b.page.locator('#tenant-import-apply').click();const local=await b.read();assert.deepEqual(local.commands[1].argumentPolicy,policy);assert.equal(local.commands[1].enabled,false);assert.deepEqual(local.commands[0],beforeB.commands[0]);assert.deepEqual(b.s.requests,['status']);
 if(version===4){assert.deepEqual(local.commands[2].replyPool,['Quote alpha','Quote beta']);assert.equal(local.commands[2].enabled,false);}
 if(version>=3){const {dependencies,...graph}=bundle.flows[0];assert.deepEqual(local.flows[0],beforeB.flows[0]);assert.deepEqual(local.flows[1],{schemaVersion:1,id:'portable-flow-1-2',enabled:false,...graph});}
 await b.page.locator('#save').click();await b.page.waitForFunction(()=>document.getElementById('status').textContent.includes('Piszkozat mentve: 2')||document.getElementById('draft-indicator').dataset.dirty==='false');
 assert.equal(b.s.revision,2);assert.deepEqual(b.s.draft.commands[1].argumentPolicy,policy);assert.deepEqual(a.s.draft,beforeA);assert.equal(a.s.revision,1);
 if(version===4){assert.deepEqual(b.s.draft.commands[2].replyPool,['Quote alpha','Quote beta']);assert.equal(b.s.draft.commands[2].enabled,false);}
 if(version>=3){assert.equal(b.s.draft.flows[1].enabled,false);assert.deepEqual(b.s.draft.flows[1].nodes,bundle.flows[0].nodes);assert.deepEqual(b.s.draft.flows[1].edges,bundle.flows[0].edges);}
 for(const x of [a,b]){await x.page.setViewportSize({width:320,height:900});assert.equal(await x.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.deepEqual(x.errors,[]);}
 assert.deepEqual(a.s.requests,['status']);assert.deepEqual(b.s.requests,['status','save']);
});

test('tenant portable v3 DOM contract: exact graph closure, disabled append with local IDs, stale preview and revocation',async()=>{
 const source=stateFor('graph-source'),target=stateFor('graph-target'),graph=structuredClone(source.draft.flows[0]);
 graph.id='private-source-id';graph.nodes[1].action.text='Portable graph answer {{user.display_name}}';graph.trigger.reference='portable graph';
 source.draft.flows=[graph];target.draft.flows[0].id='portable-flow-1';
 const a=fixture(source),b=fixture(target);await new Promise(setImmediate);const beforeA=a.read(),beforeB=b.read();
 await a.$('tenant-portable-export').fire('click');
 assert.match(a.$('tenant-import-summary').textContent,/V3.*1 átvihető.*0 kihagyva/);assert.match(a.$('tenant-import-results').textContent,/Folyamat #1/);
 const exported=JSON.parse(a.$('tenant-import-results').children.at(-1).children.at(-1).textContent),row=exported.flows[0];
 assert.equal(exported.version,3);assert.deepEqual(row.dependencies,{nodes:['node-1','node-2','node-3'],external:[]});assert.doesNotMatch(JSON.stringify(exported),/private-source-id|graph-source|graph-target|revision|enabled/);
 assert.equal(a.$('tenant-portable-download').disabled,false);assert.deepEqual(a.read(),beforeA);assert.deepEqual(b.read(),beforeB);
 await b.set('tenant-import-source','portable','change');const file=b.$('tenant-import-file'),raw=JSON.stringify(exported);file.files=[{size:raw.length,text:async()=>raw}];file.value='graph-v3.json';await file.fire('change');await b.$('tenant-import-preview').fire('click');
 assert.match(b.$('tenant-import-summary').textContent,/V3.*1 átvihető.*0 kihagyva/);assert.equal(b.$('tenant-import-apply').disabled,false);
 const {dependencies,...projection}=row,expected={schemaVersion:1,id:'portable-flow-1-2',enabled:false,...projection};
 const approved=JSON.parse(b.$('tenant-import-results').children.at(-1).children.at(-1).textContent);
 assert.deepEqual(approved.flows,[expected]);assert.deepEqual(b.read(),beforeB);
 const changed={...beforeB,flows:beforeB.flows.map((f,i)=>i===0?{...f,trigger:{kind:'chat.keyword',reference:'portable graph'}}:f)};
 // Silent local replacement, not only an input notification, invalidates the
 // exact preview. A fresh preview reports the target-keyword collision.
 await b.set('draft',JSON.stringify(changed));await b.$('tenant-import-apply').fire('click');
 assert.deepEqual(b.read(),changed);assert.match(b.$('tenant-import-summary').textContent,/változott/);await b.$('tenant-import-preview').fire('click');
 assert.match(b.$('tenant-import-summary').textContent,/0 átvihető.*1 kihagyva/);assert.equal(b.$('tenant-import-apply').disabled,true);
 await b.set('draft',JSON.stringify(beforeB),'input');await b.$('tenant-import-preview').fire('click');await b.$('tenant-import-apply').fire('click');
 assert.deepEqual(b.read().flows,[...beforeB.flows,expected]);assert.deepEqual(b.s.requests,['status']);assert.deepEqual(a.s.requests,['status']);
 await b.$('save').fire('click');assert.equal(b.s.revision,2);assert.equal(a.s.revision,1);assert.deepEqual(a.s.draft,beforeA);
 assert.equal(b.s.draft.flows.at(-1).enabled,false);assert.deepEqual(b.s.draft.flows.at(-1).nodes,row.nodes);assert.deepEqual(b.s.draft.flows.at(-1).edges,row.edges);
 await b.$('tenant-portable-export').fire('click');b.s.denied=true;await b.$('reload').fire('click');assert.equal(b.$('tenant-import-results').textContent,'');assert.equal(b.$('tenant-portable-download').disabled,true);
});

test('tenant subcommand DOM authoring: exact two/three-token routes, sibling, family collision, save and independent peer',async()=>{
 const a=fixture(stateFor('sub-a')),b=fixture(stateFor('sub-b'));await new Promise(setImmediate);const before=b.read();
 const enter=async(trigger,text,aliases='')=>{await a.set('tenant-command-trigger',trigger);await a.set('tenant-command-template',text);await a.set('tenant-command-aliases',aliases);await a.$('tenant-command-form').fire('submit');};
 await enter('info rules','Rules');assert.equal(a.read().commands.length,1);assert.equal(a.read().commands[0].trigger,'info rules');assert.equal(a.read().commands[0].enabled,true);assert.equal(a.read().commands[0].pointsCost,0);assert.match(a.$('tenant-command-list').textContent,/!info rules/);
 await enter('info faq','FAQ');await enter('info rules advanced','Advanced');assert.equal(a.read().commands.length,3);assert.ok(a.read().commands.some(c=>c.trigger==='info rules advanced'));const local=a.$('draft').value;
 await enter('info','Root');assert.equal(a.$('draft').value,local);assert.match(a.$('status').textContent,/foglalt/);
 await enter('other','Alias parent','info');assert.equal(a.$('draft').value,local);
 await enter('info rules advanced extra','Too deep');assert.equal(a.$('draft').value,local);
 await enter('info helper','{{args.text}}');assert.equal(a.$('draft').value,local);assert.match(a.$('status').textContent,/alparancs/);
 await enter('info helper','Other','alias');assert.equal(a.$('draft').value,local);
 await a.$('save').fire('click');assert.equal(a.s.revision,2);assert.equal(a.s.draft.commands.length,3);assert.deepEqual(a.s.requests,['status','save']);assert.deepEqual(b.read(),before);assert.deepEqual(b.s.requests,['status']);
});

test('real mobile Chromium fixed creator reply pool in both shells: literal preview, explicit local disabled edit, no remote activation',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 async function open(siteId,primary){
  const s=stateFor(siteId),origin='https://'+siteId+'.test',page=await browser.newPage({viewport:{width:375,height:900}}),errors=[];
  const compiled=compileDraft({...s.draft,commands:[{id:'same-id',trigger:'quote',template:'Original '+siteId,enabled:true},{id:'keep',trigger:'keep',template:'Keep '+siteId,enabled:true}]},syntheticIdentity(siteId),1);assert.ok(compiled.ok);s.draft=compiled.draft;
  page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>{errors.push('unexpected modal');void d.dismiss();});
  await page.route('**/*',async route=>{
   const path=new URL(route.request().url());assert.equal(path.origin,origin);const action=path.pathname.split('/').at(-1);
   if(path.pathname.startsWith('/api/')){
    s.requests.push(action);
    if(action==='status')return route.fulfill({status:200,json:{ok:true,data:{...status(s).data,activeRevision:null,paused:true,connectionAvailable:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[]}}});
    if(action==='save'){const r=save(s,route.request().postDataJSON());return route.fulfill({status:r.status,json:r.data});}throw Error('Unexpected API '+action);
   }
   const file=path.pathname==='/admin/chatbot'?(primary?'admin-chatbot.html':'admin-tenant-chatbot.html'):path.pathname.slice(1);
   if(!/^(?:admin-chatbot(?:-[\w-]+)?\.(?:html|css|js)|admin-tenant-chatbot\.html|assets\/admin-tenant-chatbot\.(?:js|css)|assets\/admin-tenant-home\.css|admin-shell\.css|admin-integrations\.css|admin-stream-workspace\.css)$/u.test(file))return route.fulfill({status:404});
   return route.fulfill({status:200,body:await readFile(new URL(file,base),'utf8'),contentType:file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html'});
  });
  await page.goto(origin+'/admin/chatbot');await page.waitForFunction(()=>!document.getElementById('save').disabled);await page.locator('#bot-commands-tab').click();
  const card=primary?page.locator('.command-card').first():page.locator('#tenant-command-list article').first();if(primary)await card.locator('.v3-command-open').click();
  const panel=card.locator('.command-reply-pool');await panel.waitFor({state:'attached'});
  return {s,page,errors,card,panel,read:async()=>JSON.parse(await page.locator('#draft').inputValue())};
 }
 const a=await open('reply-pool-primary',true),b=await open('reply-pool-secondary',false),a0=await a.read(),b0=await b.read();
 for(const [h,initial,peer] of [[a,a0,b],[b,b0,a]]){
  const peerBefore=await peer.read();await h.panel.locator('summary').click();const input=h.panel.getByLabel('Rögzített válaszok (soronként egy)'),apply=h.panel.getByRole('button',{name:'Válaszok alkalmazása a piszkozatban'}),check=h.panel.getByRole('checkbox');
  await input.fill('Same\nsame');assert.equal(await apply.isDisabled(),true);
  const values=['First '+h.s.siteId+' <img src=x>','Second '+h.s.siteId];await input.fill(values.join('\n'));assert.equal(await apply.isDisabled(),true);assert.equal(await h.panel.locator('img').count(),0);
  await check.check();assert.equal(await apply.isDisabled(),false);await input.fill(values.join('\n')+'\nThird');assert.equal(await check.isChecked(),false);await input.fill(values.join('\n'));await check.check();await apply.click();
  const draft=await h.read();assert.deepEqual(draft.commands[0].replyPool,values);assert.equal(draft.commands[0].template,'{{random.choice}}');assert.equal(draft.commands[0].enabled,false);assert.deepEqual(draft.commands[1],initial.commands[1]);assert.deepEqual(await peer.read(),peerBefore);assert.deepEqual(h.s.requests,['status']);
  assert.ok(compileDraft(draft,syntheticIdentity(h.s.siteId),2).ok);assert.equal(await h.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.deepEqual(h.errors,[]);
 }
 await a.page.locator('#save').click();await a.page.waitForFunction(()=>document.getElementById('draft-indicator').dataset.dirty==='false');assert.equal(a.s.revision,2);assert.equal(b.s.revision,1);assert.deepEqual(a.s.requests,['status','save']);assert.deepEqual(b.s.requests,['status']);
 await b.panel.locator('summary').click();await b.panel.getByRole('button',{name:'Véletlen válaszlista eltávolítása'}).click();const reverted=await b.read();assert.equal(reverted.commands[0].replyPool,undefined);assert.equal(reverted.commands[0].enabled,false);assert.deepEqual(b.s.requests,['status']);
});
