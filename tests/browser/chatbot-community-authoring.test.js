import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {register} from 'node:module';
import {chromium} from 'playwright';
import {mountCommunityQueueAuthoring,mountCommunityQueueLifecycle} from '../../public/admin-chatbot-community.js';
register(new URL('../ts-extension-loader.mjs',import.meta.url));
const {compileDraft,syntheticIdentity,emptyDraft}=await import('../../src/core/chatbot-workspace.ts');
const target=(suffix,version=suffix)=>({source:'stored_community_target',providerVerified:false,code:'target_found',runtimeFlags:{position:false,join:false,leave:false},target:{channelId:'100',roundId:'round-'+suffix,title:'Own '+suffix+' <img src=bad>',openedAtMs:10,deadlineAtMs:20,capacity:10,requiredRole:'subscriber',bindingVersion:version.repeat(64)}});
class Node{
 constructor(tag){this.tag=tag;this.text='';this.children=[];this.handlers={};this.parentNode=null;this.value='';this.disabled=false;this.checked=false;this.attributes={};}
 set textContent(v){this.text=String(v);this.children=[];}get textContent(){return this.text+this.children.map(n=>n.textContent).join('');}
 append(...nodes){for(const node of nodes){node.parentNode=this;this.children.push(node);}}
 insertBefore(node,ref){const i=this.children.indexOf(ref);node.parentNode=this;if(i<0)this.children.push(node);else this.children.splice(i,0,node);}
 replaceChildren(...nodes){for(const node of this.children)node.parentNode=null;this.children=[];this.append(...nodes);}
 get nextSibling(){return this.parentNode?.children[this.parentNode.children.indexOf(this)+1]??null;}
 addEventListener(type,fn){(this.handlers[type]??=[]).push(fn);}setAttribute(k,v){this.attributes[k]=v;}
 async fire(type){for(const fn of this.handlers[type]??[])await fn({target:this});}
}
function fake(suffix){
 const root=new Node('main'),anchor=new Node('details');anchor.id='twitch-starter-panel';root.append(anchor);
 const walk=n=>[n,...n.children.flatMap(walk)],getId=id=>walk(root).find(n=>n.id===id),button=txt=>walk(root).find(n=>n.tag==='button'&&n.textContent===txt);
 let projection=target(suffix),draft=structuredClone(emptyDraft),snapshot=JSON.stringify(draft),auth=true,reads=0,applies=0,hold=null;
 const ui=mountCommunityQueueAuthoring({createElement:tag=>new Node(tag),getElementById:getId},{context:()=>auth?{revision:1,snapshot}:null,readTargets:async()=>{reads++;const p=structuredClone(projection);if(hold)await hold;return p;},apply:d=>{applies++;draft=d;snapshot=JSON.stringify(d);ui.sync();}});
 const get=async()=>{await button('Saját sor céljának lekérése').fire('click');},preview=async()=>{getId('community-queue-target').value=projection.target.bindingVersion;await getId('community-queue-target').fire('change');await button('Sorparancsok előnézete').fire('click');},apply=async()=>button('Kijelöltek hozzáadása letiltva').fire('click');
 return{ui,get,preview,apply,root,getId,button,walk,readCount:()=>reads,applyCount:()=>applies,getDraft:()=>draft,changeTarget:v=>{projection=v;},stale:()=>{snapshot+=' ';},revoke:()=>{auth=false;ui.invalidate('Nincs jogosultság.');ui.sync();},hold:v=>{hold=v;}};
}
test('community authoring DOM contract: explicit same-target read, stale apply, collisions, revoke and two isolated sites',async()=>{
 const a=fake('a'),b=fake('b');assert.equal(a.readCount(),0);assert.equal(b.readCount(),0);await a.get();await b.get();await a.preview();await b.preview();assert.match(a.getId('community-queue-target').textContent,/Own a/);assert.doesNotMatch(a.root.textContent,/Own b/);assert.ok(!a.walk(a.root).some(n=>n.tag==='img'));
 assert.equal(a.getDraft().commands.length,0);await a.apply();assert.equal(a.readCount(),2);assert.equal(a.applyCount(),1);assert.deepEqual(a.getDraft().commands.map(c=>c.actionRef),['position','join','leave'].map(op=>'community.queue.'+op+':100:round-a'));assert.ok(a.getDraft().commands.every(c=>!c.enabled));assert.equal(b.getDraft().commands.length,0);
 b.changeTarget(target('b','c'));await b.apply();assert.equal(b.getDraft().commands.length,0);assert.match(b.getId('community-queue-status').textContent,/megváltozott/);await b.get();await b.preview();b.stale();await b.apply();assert.equal(b.getDraft().commands.length,0);assert.match(b.getId('community-queue-status').textContent,/megváltozott/);
 await b.get();await b.preview();let release;const delay=new Promise(r=>release=r);b.hold(delay);const inFlight=b.apply();b.revoke();release();await inFlight;assert.equal(b.applyCount(),0);assert.equal(b.button('Kijelöltek hozzáadása letiltva').disabled,true);assert.doesNotMatch(b.root.textContent,/Own b/);
});
const maintenanceTarget=(suffix,version=suffix,waiting=2)=>({source:'stored_queue_maintenance',providerVerified:false,code:'queue_found',target:{channelId:'100',roundId:'round-'+suffix,title:'Maintenance '+suffix,bindingVersion:version.repeat(64),waiting:Array.from({length:waiting},(_,i)=>({key:(i?'d':'e').repeat(63)+suffix,login:'viewer_'+suffix+'_'+i,position:i+1})),calledCount:1,leftCount:2-waiting,history:waiting===2?[]:[{action:"clear",count:2-waiting,appliedAt:Date.now()}]}});
const lifeTarget=(suffix,state='open',version=suffix)=>({source:'stored_community_lifecycle',providerVerified:false,code:'round_found',target:{...target(suffix,version).target,state,waitingCount:2,calledCount:0,totalCount:3,nextLogin:'head_'+suffix,actions:{next:state==='open',pause:state!=='closed',resume:state==='closed'}}});
function fakeLifecycle(suffix){
 const root=new Node('main'),anchor=new Node('details');root.append(anchor);const walk=n=>[n,...n.children.flatMap(walk)],getId=id=>walk(root).find(n=>n.id===id),button=txt=>walk(root).find(n=>n.tag==='button'&&n.textContent===txt);
 let projection=lifeTarget(suffix),snapshot='draft',auth=true,reads=0,posts=[],changed=0,hold=null,deny=false;
 const ui=mountCommunityQueueLifecycle({createElement:tag=>new Node(tag)},anchor,{context:()=>auth?{revision:1,snapshot}:null,readLifecycle:async()=>{reads++;return structuredClone(projection);},writeLifecycle:async body=>{posts.push(body);if(hold)await hold;if(deny||body.bindingVersion!==projection.target.bindingVersion)throw Error('conflict');return {action:body.action};},onMutation:()=>changed++});
 const selected=async key=>{getId('community-lifecycle-action').value=key;await getId('community-lifecycle-action').fire('change');},approve=async()=>{getId('community-lifecycle-confirm').checked=true;await getId('community-lifecycle-confirm').fire('change');};
 return{root,ui,walk,getId,button,selected,approve,read:()=>button('Saját forduló állapotának lekérése').fire('click'),apply:()=>button('Megerősített helyi művelet').fire('click'),reads:()=>reads,posts,changed:()=>changed,setState:(state,version)=>{projection=lifeTarget(suffix,state,version);},revoke:()=>{auth=false;ui.invalidate('Nincs jogosultság.');ui.sync();},stale:()=>{snapshot+=' ';ui.sync();},hold:v=>{hold=v;},deny:()=>{deny=true;}};
}
test('lifecycle DOM contract: own exact round, explicit confirmation, stale and revoked observations, never automatic retry',async()=>{
 const a=fakeLifecycle('a'),b=fakeLifecycle('b');assert.equal(a.reads(),0);assert.equal(b.reads(),0);await a.read();await b.read();assert.match(a.root.textContent,/head_a/);assert.doesNotMatch(a.root.textContent,/head_b/);assert.ok(!a.walk(a.root).some(n=>n.tag==='img'));
 await a.selected('next');assert.equal(a.button('Megerősített helyi művelet').disabled,true);await a.approve();assert.equal(a.button('Megerősített helyi művelet').disabled,false);await a.selected('pause');assert.equal(a.button('Megerősített helyi művelet').disabled,true);await a.approve();await a.apply();assert.deepEqual(a.posts,[{action:'pause',confirmed:true,channelId:'100',roundId:'round-a',bindingVersion:'a'.repeat(64)}]);assert.equal(a.changed(),1);assert.match(a.getId('community-lifecycle-status').textContent,/résztvevők megmaradtak/);assert.equal(a.button('Megerősített helyi művelet').disabled,true);assert.equal(b.posts.length,0);
 a.setState('closed','c');await a.read();assert.equal(a.getId('community-lifecycle-action').children.some(n=>n.value==='next'),false);await a.selected('resume');await a.approve();await a.apply();assert.equal(a.posts[1].action,'resume');assert.equal(a.posts[1].bindingVersion,'c'.repeat(64));
 await b.selected('next');await b.approve();b.setState('open','d');await b.apply();assert.match(b.getId('community-lifecycle-status').textContent,/Nincs automatikus ismétlés/);assert.equal(b.posts.length,1);assert.equal(b.changed(),0);assert.equal(b.button('Megerősített helyi művelet').disabled,true);await b.read();await b.selected('next');await b.approve();b.stale();assert.equal(b.button('Megerősített helyi művelet').disabled,true);assert.equal(b.posts.length,1);
 await b.read();await b.selected('next');await b.approve();let release;const delay=new Promise(r=>release=r);b.hold(delay);const inFlight=b.apply();b.revoke();release();await inFlight;assert.equal(b.changed(),0);assert.doesNotMatch(b.root.textContent,/head_b/);assert.equal(b.button('Megerősített helyi művelet').disabled,true);
});
const base=new URL('../../public/',import.meta.url);
async function mount(browser,siteId,tenant,suffix){
 const page=await browser.newPage({viewport:{width:375,height:900}}),origin='https://'+siteId+'.test',errors=[],requests=[];
 const compile=(draft,rev)=>{const c=compileDraft(draft,syntheticIdentity(siteId),rev);assert.ok(c.ok,JSON.stringify(c));return c.draft;};
 let draft=compile({...structuredClone(emptyDraft),commands:[{id:'same-command',trigger:'hello',template:'Own draft '+suffix}]},1),revision=1,currentTarget=target(suffix),currentLifecycle=lifeTarget(suffix),currentMaintenance=maintenanceTarget(suffix),deny=false;
 page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());assert.equal(u.origin,origin);const action=u.pathname.split('/').at(-1);
  if(u.pathname.startsWith('/api/')){
   requests.push(action);
   if(action==='status')return route.fulfill({status:200,json:{ok:true,data:{draftRevision:revision,draft,activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[],tenantOAuthRedirectConfigured:false,managedPointsReadAvailable:false}}});
   if(action==='community-giveaway-targets'){assert.equal(route.request().method(),'GET');assert.equal(u.search,'');const free={...currentTarget,target:{...currentTarget.target,title:'Free '+suffix+' <img src=bad>',capacity:500,requiredRole:'all'}};return route.fulfill(deny?{status:403,json:{ok:false,error:{code:'SITE_ACCESS_DENIED'}}}:{status:200,json:{ok:true,data:free}});}
   if(action==='community-queue-targets'){assert.equal(route.request().method(),'GET');assert.equal(u.search,'');return route.fulfill(deny?{status:403,json:{ok:false,error:{code:'SITE_ACCESS_DENIED'}}}:{status:200,json:{ok:true,data:currentTarget}});}
   if(action==='community-queue-maintenance'){assert.equal(u.search,'');if(deny)return route.fulfill({status:403,json:{ok:false,error:{code:'SITE_ACCESS_DENIED'}}});if(route.request().method()==='GET')return route.fulfill({status:200,json:{ok:true,data:currentMaintenance}});assert.equal(route.request().method(),'POST');const body=route.request().postDataJSON();assert.equal(body.confirmed,true);assert.equal(body.roundId,'round-'+suffix);if(body.bindingVersion!==currentMaintenance.target.bindingVersion)return route.fulfill({status:409,json:{ok:false,error:{code:'QUEUE_MAINTENANCE_CONFLICT'}}});const count=body.action==='clear'?currentMaintenance.target.waiting.length:1;currentMaintenance=maintenanceTarget(suffix,'f',currentMaintenance.target.waiting.length-count);return route.fulfill({status:200,json:{ok:true,data:{action:body.action,removedCount:count}}});}
   if(action==='community-queue-lifecycle'){assert.equal(u.search,'');if(deny)return route.fulfill({status:403,json:{ok:false,error:{code:'SITE_ACCESS_DENIED'}}});if(route.request().method()==='GET')return route.fulfill({status:200,json:{ok:true,data:currentLifecycle}});assert.equal(route.request().method(),'POST');const body=route.request().postDataJSON();assert.equal(body.confirmed,true);assert.equal(body.roundId,'round-'+suffix);assert.equal(body.channelId,'100');if(body.bindingVersion!==currentLifecycle.target.bindingVersion)return route.fulfill({status:409,json:{ok:false,error:{code:'COMMUNITY_LIFECYCLE_CONFLICT'}}});currentLifecycle=lifeTarget(suffix,body.action==='pause'?'closed':'open','f');return route.fulfill({status:200,json:{ok:true,data:{action:body.action}}});}
   assert.equal(action,'save');assert.equal(route.request().method(),'POST');const body=route.request().postDataJSON();assert.equal(body.revision,revision);assert.equal(body.draft.commands[0].id,'same-command');assert.ok(body.draft.commands.slice(1).every(c=>!c.enabled&&(c.actionRef.endsWith(':round-'+suffix)||['community.quiz.question','community.quiz.answer','community.poll.question','community.poll.vote','community.media.request'].includes(c.actionRef))));draft=compile(body.draft,++revision);return route.fulfill({status:200,json:{ok:true,data:{draft,revision}}});
  }
  const name=u.pathname==='/admin/chatbot'?(tenant?'admin-tenant-chatbot.html':'admin-chatbot.html'):u.pathname.slice(1);
  const scripts=['admin-chatbot-community.js',...(tenant?['assets/admin-tenant-chatbot.js']:['admin-chatbot.js','admin-chatbot-flow.js','admin-chatbot-controls.js','admin-chatbot-enhancements.js'])];
  if(name.endsWith('.js')&&!scripts.includes(name))return route.fulfill({status:200,body:'',contentType:'text/javascript'});
  try{return route.fulfill({status:200,body:await readFile(new URL(name,base),'utf8'),contentType:name.endsWith('.js')?'text/javascript':name.endsWith('.css')?'text/css':'text/html'});}catch{return route.fulfill({status:404});}
 });
 await page.goto(origin+'/admin/chatbot');await page.waitForFunction(()=>!document.getElementById('save').disabled);await page.locator('#bot-commands-tab').click();
 const panel=page.locator('#community-queue-panel');await panel.locator('summary').click();const btn=name=>panel.getByRole('button',{name,exact:true}),local=async()=>JSON.parse(await page.locator('#draft').inputValue()),status=panel.locator('#community-queue-status');
 const prepare=async()=>{await btn('Saját sor céljának lekérése').click();await panel.locator('#community-queue-target option').nth(1).waitFor({state:'attached'});await panel.locator('#community-queue-target').selectOption({index:1});await btn('Sorparancsok előnézete').click();await panel.locator('#community-queue-results article').nth(2).waitFor({state:'visible'});};
 const add=()=>btn('Kijelöltek hozzáadása letiltva').click();
 return{page,panel,btn,local,status,prepare,add,requests,errors,saved:()=>draft,rotate:()=>{currentTarget=target(suffix,'c');},rotateLifecycle:()=>{currentLifecycle=lifeTarget(suffix,'open','d');},rotateMaintenance:()=>{currentMaintenance=maintenanceTarget(suffix,'c');},revoke:()=>{deny=true;}};
}
test('real mobile community queue authoring: first + second tenant, exact GET target, revalidation, separate save, inert text',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 const a=await mount(browser,'site-default',false,'a'),b=await mount(browser,'site-other',true,'b');assert.deepEqual(a.requests,['status']);assert.deepEqual(b.requests,['status']);
 await a.prepare();await b.prepare();for(const x of [a,b]){assert.equal((await x.local()).commands.length,1);assert.equal(await x.panel.locator('img').count(),0);assert.deepEqual(x.requests,['status','community-queue-targets']);assert.ok(await x.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));}
 assert.doesNotMatch(await a.panel.textContent(),/Own b/);assert.doesNotMatch(await b.panel.textContent(),/Own a/);
 await a.add();await a.page.waitForFunction(()=>document.getElementById('community-queue-status').textContent.includes('3 letiltott sorparancs hozzáadva.'));assert.equal((await a.local()).commands.length,4);assert.equal(a.saved().commands.length,1);assert.equal((await b.local()).commands.length,1);
 b.rotate();await b.add();await b.page.waitForFunction(()=>document.getElementById('community-queue-status').textContent.includes('megváltozott'));assert.equal((await b.local()).commands.length,1);await b.prepare();b.revoke();await b.add();await b.page.waitForFunction(()=>document.getElementById('save').disabled);assert.equal(b.saved().commands.length,1);assert.doesNotMatch(await b.panel.textContent(),/Own b/);
 await a.page.locator('#save').click();await a.page.waitForFunction(()=>!document.getElementById('save').disabled);assert.equal(a.saved().commands.length,4);assert.deepEqual(a.requests,['status','community-queue-targets','community-queue-targets','save']);assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
});

test('real mobile community lifecycle: both admin hosts, confirmation, own round and no retry on conflict',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 const a=await mount(browser,'site-default',false,'a'),b=await mount(browser,'site-other',true,'b');
 const life=async x=>{const panel=x.page.locator('#community-lifecycle-panel');await panel.locator('summary').click();const btn=name=>panel.getByRole('button',{name,exact:true});const read=async()=>{await btn('Saját forduló állapotának lekérése').click();await panel.locator('#community-lifecycle-action option').nth(1).waitFor({state:'attached'});};const select=key=>panel.locator('#community-lifecycle-action').selectOption(key);const approve=()=>panel.locator('#community-lifecycle-confirm').check();const apply=btn('Megerősített helyi művelet');const status=panel.locator('#community-lifecycle-status');return{panel,btn,read,select,approve,apply,status};};
 const A=await life(a),B=await life(b);assert.deepEqual(a.requests,['status']);assert.deepEqual(b.requests,['status']);await A.read();await B.read();assert.match(await A.panel.textContent(),/head_a/);assert.doesNotMatch(await A.panel.textContent(),/head_b/);assert.equal(await A.panel.locator('img').count(),0);assert.ok(await a.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 await A.select('next');assert.ok(await A.apply.isDisabled());await A.approve();await A.select('pause');assert.ok(await A.apply.isDisabled());await A.approve();await A.apply.click();await a.page.waitForFunction(()=>document.getElementById('community-lifecycle-status').textContent.includes('résztvevők megmaradtak'));assert.deepEqual(a.requests,['status','community-queue-lifecycle','community-queue-lifecycle']);assert.deepEqual(b.requests,['status','community-queue-lifecycle']);
 await A.read();await A.select('resume');await A.approve();await A.apply.click();await a.page.waitForFunction(()=>document.getElementById('community-lifecycle-status').textContent.includes('hat órára újranyitva'));
 await B.select('next');await B.approve();b.rotateLifecycle();await B.apply.click();await b.page.waitForFunction(()=>document.getElementById('community-lifecycle-status').textContent.includes('Nincs automatikus ismétlés'));assert.equal(b.requests.length,3);assert.ok(await B.apply.isDisabled());assert.equal((await a.local()).commands.length,1);assert.equal((await b.local()).commands.length,1);assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
});

test('real mobile free giveaway authoring: independently scoped disabled commands, no draw and peer isolation',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 const a=await mount(browser,'site-default',false,'a'),b=await mount(browser,'site-other',true,'b');
 const free=async x=>{
  const panel=x.page.locator('#community-giveaway-panel');await panel.locator('summary').click();const btn=name=>panel.getByRole('button',{name,exact:true});
  await btn('Saját nyereményjáték céljának lekérése').click();await panel.locator('#community-giveaway-target option').nth(1).waitFor({state:'attached'});
  await panel.locator('#community-giveaway-target').selectOption({index:1});await btn('Nyereményjáték-parancsok előnézete').click();await panel.locator('#community-giveaway-results article').nth(2).waitFor({state:'visible'});
  assert.equal(await panel.locator('#community-lifecycle-panel').count(),0);assert.equal(await panel.locator('img').count(),0);assert.equal((await x.local()).commands.length,1);
  return {panel,add:()=>btn('Kijelöltek hozzáadása letiltva').click()};
 };
 const A=await free(a),B=await free(b);assert.deepEqual(a.requests,['status','community-giveaway-targets']);assert.deepEqual(b.requests,['status','community-giveaway-targets']);assert.doesNotMatch(await A.panel.textContent(),/Free b/);assert.doesNotMatch(await B.panel.textContent(),/Free a/);
 await A.add();await a.page.waitForFunction(()=>document.getElementById('community-giveaway-status').textContent.includes('3 letiltott nyereményjáték-parancs hozzáadva.'));
 const added=(await a.local()).commands.slice(1);assert.deepEqual(added.map(c=>c.actionRef),['position','join','leave'].map(op=>'community.giveaway.'+op+':100:round-a'));assert.ok(added.every(c=>!c.enabled&&c.pointsCost===0&&!c.publicListed));assert.equal((await b.local()).commands.length,1);
 b.rotate();await B.add();await b.page.waitForFunction(()=>document.getElementById('community-giveaway-status').textContent.includes('megváltozott'));assert.equal((await b.local()).commands.length,1);
 assert.equal(a.saved().commands.length,1);await a.page.locator('#save').click();await a.page.waitForFunction(()=>!document.getElementById('save').disabled);assert.equal(a.saved().commands.length,4);assert.deepEqual(a.requests,['status','community-giveaway-targets','community-giveaway-targets','save']);assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
});

test('real mobile queue maintenance: own snapshot, explicit one or clear, stale target, no automatic retry',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 const a=await mount(browser,'site-default',false,'a'),b=await mount(browser,'site-other',true,'b');
 const setup=async x=>{const panel=x.page.locator('#community-maintenance-panel');await panel.locator('summary').click();const btn=name=>panel.getByRole('button',{name,exact:true});const read=async()=>{await btn('Saját várólista lekérése').click();await panel.locator('#community-maintenance-action option').nth(1).waitFor({state:'attached'});};const select=value=>panel.locator('#community-maintenance-action').selectOption(value);const confirm=()=>panel.locator('#community-maintenance-confirm').check();const apply=btn('Megerősített eltávolítás');return{panel,read,select,confirm,apply};};
 const A=await setup(a),B=await setup(b);assert.deepEqual(a.requests,['status']);assert.deepEqual(b.requests,['status']);await A.read();await B.read();assert.match(await A.panel.textContent(),/viewer_a_0/);assert.doesNotMatch(await A.panel.textContent(),/viewer_b_0/);
 await A.select('e'.repeat(63)+'a');assert.ok(await A.apply.isDisabled());await A.confirm();await A.select('clear');assert.ok(await A.apply.isDisabled());await A.confirm();await A.apply.click();await a.page.waitForFunction(()=>document.getElementById('community-maintenance-status').textContent.includes('2 várakozó visszaléptetve'));assert.deepEqual(a.requests,['status','community-queue-maintenance','community-queue-maintenance']);assert.deepEqual(b.requests,['status','community-queue-maintenance']);assert.ok(await A.apply.isDisabled());
 await B.select('e'.repeat(63)+'b');await B.confirm();b.rotateMaintenance();await B.apply.click();await b.page.waitForFunction(()=>document.getElementById('community-maintenance-status').textContent.includes('Nincs automatikus ismétlés'));assert.equal(b.requests.length,3);assert.ok(await B.apply.isDisabled());await A.panel.getByRole('button',{name:'Saját várólista lekérése',exact:true}).click();await A.panel.locator('#community-maintenance-history').getByText(/Várólista ürítése/).waitFor();assert.doesNotMatch(await A.panel.locator('#community-maintenance-history').textContent(),/viewer_b/);assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
});

test('real mobile quiz commands: exact disabled local authoring, no hidden read, separate save and peer isolation',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 const a=await mount(browser,'site-default',false,'a'),b=await mount(browser,'site-other',true,'b');
 const panel=a.page.locator('#community-quiz-command-panel');await panel.locator('summary').click();await panel.getByRole('button',{name:'Kvízparancsok előnézete',exact:true}).click();
 assert.equal(await panel.locator('article').count(),2);assert.deepEqual(a.requests,['status']);assert.deepEqual(b.requests,['status']);assert.equal((await a.local()).commands.length,1);
 await panel.getByRole('button',{name:'Kijelöltek hozzáadása letiltva',exact:true}).click();await panel.getByText(/2 letiltott kvízparancs hozzáadva/u).waitFor();
 const c=(await a.local()).commands.slice(1);assert.deepEqual(c.map(x=>x.actionRef),['community.quiz.question','community.quiz.answer']);assert.ok(c.every(x=>!x.enabled&&x.pointsCost===0&&!x.publicListed));assert.equal((await b.local()).commands.length,1);assert.equal(a.saved().commands.length,1);await a.page.locator('#save').click();await a.page.waitForFunction(()=>!document.getElementById('save').disabled);assert.equal(a.saved().commands.length,3);assert.deepEqual(a.requests,['status','save']);assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
});

test('real mobile poll commands: exact disabled local authoring, no hidden read, separate save and peer isolation',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 const a=await mount(browser,'site-default',false,'a'),b=await mount(browser,'site-other',true,'b');
 const panel=a.page.locator('#community-poll-command-panel');await panel.locator('summary').click();await panel.getByRole('button',{name:'Szavazásparancsok előnézete',exact:true}).click();
 assert.equal(await panel.locator('article').count(),2);assert.deepEqual(a.requests,['status']);assert.deepEqual(b.requests,['status']);assert.equal((await a.local()).commands.length,1);
 await panel.getByRole('button',{name:'Kijelöltek hozzáadása letiltva',exact:true}).click();await panel.getByText(/2 letiltott szavazásparancs hozzáadva/u).waitFor();
 const c=(await a.local()).commands.slice(1);assert.deepEqual(c.map(x=>x.actionRef),['community.poll.question','community.poll.vote']);assert.ok(c.every(x=>!x.enabled&&x.pointsCost===0&&!x.publicListed));assert.equal((await b.local()).commands.length,1);assert.equal(a.saved().commands.length,1);await a.page.locator('#save').click();await a.page.waitForFunction(()=>!document.getElementById('save').disabled);assert.equal(a.saved().commands.length,3);assert.deepEqual(a.requests,['status','save']);assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
});

test('real mobile own media request command: exact disabled local authoring, no hidden read, separate save and peer isolation',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 const a=await mount(browser,'site-default',false,'a'),b=await mount(browser,'site-other',true,'b');
 const panel=a.page.locator('#community-media-command-panel');await panel.locator('summary').click();await panel.getByRole('button',{name:'Médiakérés parancs előnézete',exact:true}).click();
 assert.equal(await panel.locator('article').count(),1);assert.deepEqual(a.requests,['status']);assert.deepEqual(b.requests,['status']);assert.equal((await a.local()).commands.length,1);
 await panel.getByRole('button',{name:'Kijelöltek hozzáadása letiltva',exact:true}).click();await panel.getByText(/1 letiltott médiakérés parancs hozzáadva/u).waitFor();
 const c=(await a.local()).commands.slice(1);assert.deepEqual(c.map(x=>x.actionRef),['community.media.request']);assert.ok(c.every(x=>!x.enabled&&x.pointsCost===0&&!x.publicListed));assert.equal((await b.local()).commands.length,1);assert.equal(a.saved().commands.length,1);await a.page.locator('#save').click();await a.page.waitForFunction(()=>!document.getElementById('save').disabled);assert.equal(a.saved().commands.length,2);assert.deepEqual(a.requests,['status','save']);assert.deepEqual(a.errors,[]);assert.deepEqual(b.errors,[]);
});
