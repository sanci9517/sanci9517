import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {emptyDraft,simulateDraft} from '../src/core/chatbot-workspace.ts';

const source=await readFile(new URL('../public/admin-chatbot-simulator.js',import.meta.url),'utf8');

class Node {
 constructor(tag,id){Object.assign(this,{tag,id,value:'',disabled:false,children:[],handlers:new Map(),text:'',parent:null});}
 set textContent(x){this.text=String(x);this.children=[];}get textContent(){return this.text+this.children.map(n=>n.textContent).join('');}
 append(...nodes){for(const node of nodes){node.parent=this;this.children.push(node);}}
 replaceChildren(...nodes){this.children=[];this.text='';this.append(...nodes);}
 before(...nodes){const index=this.parent.children.indexOf(this);for(const node of nodes)node.parent=this.parent;this.parent.children.splice(index,0,...nodes);}
 after(...nodes){const index=this.parent.children.indexOf(this);for(const node of nodes)node.parent=this.parent;this.parent.children.splice(index+1,0,...nodes);}
 addEventListener(type,fn){const xs=this.handlers.get(type)??[];xs.push(fn);this.handlers.set(type,xs);}
 dispatchEvent(e){for(const fn of this.handlers.get(e.type)??[])fn(e);}
 fire(type,detail){return Promise.all((this.handlers.get(type)??[]).map(fn=>fn({type,detail,target:this})));}
 setAttribute(){}focus(){}get isConnected(){return !!this.parent;}closest(){return null;}
}
const find=(n,id)=>n.id===id?n:n.children.map(c=>find(c,id)).find(Boolean);
function fixture(site,secondary){
 const ids=secondary?['tenant-sim-message','tenant-sim-role','tenant-sim-live','tenant-simulate','tenant-sim-result','draft']:['message','role','live','simulate','result','draft'];
 const root=new Node('main'),[message,role,live,run,raw,draft]=ids.map((id,i)=>new Node(['input','select','select','button','pre','textarea'][i],id));root.append(message,role,live,run,raw,draft);
 const events=new Node('doc'),lifecycle=new Node('window'),calls=[],notices=[],completions=[],now=1700000000000;
 const model=structuredClone(emptyDraft);model.prefix='?';model.commands=[{id:'colliding-logical-id',trigger:'hello-world',template:'Private '+site+' <img>',enabled:true,roles:{anyOf:['moderator'],ownerBypass:false}},{id:'off',trigger:'off',template:'Disabled',enabled:false}];draft.value=JSON.stringify(model);
 message.value='?hello-world';role.value='moderator';live.value='live';
 let revision=1,available=true,hold=null,forged=false;
 const doc={body:root,hidden:false,getElementById:id=>find(root,id),createElement:tag=>new Node(tag),addEventListener:(...args)=>events.addEventListener(...args)};
 const window={addEventListener:(...args)=>lifecycle.addEventListener(...args)};
 runInNewContext(source,{document:doc,window,performance:{now:()=>now},setTimeout:()=>1,clearTimeout:()=>{},MutationObserver:class{observe(){}},CustomEvent:class{constructor(type,options){this.type=type;this.detail=options?.detail;}}});
 const ui=window.mountChatbotSimulator(doc,{ids,context:()=>available?{revision,snapshot:draft.value}:null,readDraft:()=>JSON.parse(draft.value),simulate:async body=>{
  calls.push(JSON.parse(JSON.stringify(body)));const value=simulateDraft(body.draft,site,body.revision+1,body.text,Array.from(body.badges),body.liveStatus,now);const pending=hold;hold=null;if(pending)await pending;if(forged)return {simulationOnly:false,command:{status:'ready',intent:{message:'FAKE'}}};return value;
 },notify:(message)=>notices.push(message)});
 raw.addEventListener('chatbot-simulation-complete',e=>completions.push(e.detail.result));
 const fireStatus=()=>events.fire('chatbot-status',{draftRevision:revision});
 const summary=()=>find(root,secondary?'tenant-sim-summary':'bot-result-summary');
 return {site,root,ids,ui,message,role,live,run,raw,draft,calls,notices,completions,summary,events,lifecycle,fireStatus,hold(){let release;hold=new Promise(r=>release=r);return ()=>release();},setRevision(r){revision=r;ui.sync();},setAvailable(v){available=v;ui.sync();},forge(){forged=true;}};
}

test('shared rehearsal selects current draft commands and explains synthetic result without writing or using another workspace',async()=>{
 const a=fixture('site-a',false),b=fixture('site-b',true);
 assert.equal(a.run.disabled,true);assert.equal(b.run.disabled,true);assert.equal(a.calls.length,0);
 await a.fireStatus();await b.fireStatus();
 for(const x of [a,b]){
  const list=find(x.root,x.raw.id+'-command'),button=find(x.root,x.raw.id+'-use-command');
  assert.deepEqual(list.children.map(c=>c.value),['','?hello-world','?off']);assert.match(list.children[2].textContent,/kikapcsolva/);
  list.value='?off';await list.fire('change');await button.fire('click');assert.equal(x.message.value,'?off');
  list.value='?hello-world';await list.fire('change');await button.fire('click');
  await x.run.fire('click');
  assert.deepEqual(Object.keys(x.calls[0]),['revision','draft','text','badges','liveStatus']);assert.equal(x.calls[0].revision,1);assert.deepEqual(x.calls[0].badges,['moderator']);
  assert.match(x.summary().textContent,new RegExp('Private '+x.site));assert.match(x.summary().textContent,/Moderáció:/);assert.match(x.summary().textContent,/Időzítők:/);assert.match(x.summary().textContent,/folyamat külön próbaindítással/);assert.match(x.raw.textContent,/simulationOnly/);
  assert.equal(x.summary().children.some(n=>n.tag==='img'),false);
 }
 assert.doesNotMatch(a.raw.textContent,/site-b/);assert.doesNotMatch(b.raw.textContent,/site-a/);
 a.role.value='';await a.role.fire('change');assert.doesNotMatch(a.raw.textContent,/Private/);await a.run.fire('click');assert.match(a.summary().textContent,/nem jogosult/);assert.equal(a.calls.at(-1).badges.length,0);assert.match(b.raw.textContent,/Private site-b/);
});

test('late simulation cannot reappear after draft, message, role, live, revision, or authorization changes',async()=>{
 const a=fixture('site-a',false),b=fixture('site-b',true);
 await a.fireStatus();await b.fireStatus();
 for(const [x,field,next,event] of [[a,a.message,'?off','input'],[a,a.role,'vip','change'],[a,a.live,'offline','change'],[b,b.draft,'{}','input']]){
  const orig=field.value,release=x.hold(),pending=x.run.fire('click');
  assert.equal(x.run.disabled,true);field.value=next;await field.fire(event);field.value=orig;await field.fire(event); // even an A→B→A change invalidates.
  release();await pending;assert.match(x.raw.textContent,/Nincs igazolt/);assert.equal(x.completions.length,0);
 }
 const release=a.hold(),pending=a.run.fire('click');a.setRevision(2);release();await pending;assert.match(a.raw.textContent,/Nincs igazolt/);
 const releaseB=b.hold(),pendingB=b.run.fire('click');await b.events.fire('chatbot-workspace-invalidated');releaseB();await pendingB;assert.equal(b.run.disabled,true);assert.equal(b.message.value,'');assert.equal(find(b.root,b.raw.id+'-command').children.length,1);assert.doesNotMatch(b.raw.textContent,/Private/);
 await a.run.fire('click');assert.match(a.summary().textContent,/Private site-a/);a.forge();await a.run.fire('click');assert.doesNotMatch(a.raw.textContent,/FAKE/);assert.match(a.summary().textContent,/nem igazolható/);
 await a.lifecycle.fire('pagehide');await a.fireStatus();assert.equal(a.run.disabled,true);assert.equal(a.message.value,'');assert.doesNotMatch(a.raw.textContent,/Private/);
});

test('newest explicit rehearsal wins even when earlier response returns later',async()=>{
 const a=fixture('site-a',false);await a.fireStatus();
 const release=a.hold(),first=a.run.fire('click');
 a.message.value='?off';await a.message.fire('input');
 await a.run.fire('click');release();await first;
 assert.equal(a.completions.length,1);assert.match(a.raw.textContent,/COMMAND_DISABLED/);assert.doesNotMatch(a.raw.textContent,/Private site-a/);
});
