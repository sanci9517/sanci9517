import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const code=readFileSync(new URL("../public/admin-managed-bot-registration.js",import.meta.url),"utf8");
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const registration={code:"reconcile_required",phase:"verified",active:false};
const command={status:"active",code:"active",eligibilityCode:"ready",active:true,paused:false,canActivate:true,activationVersion:2,draftRevision:3,activeRevision:3,issues:[]};
const timer={status:"active",code:"active",eligibilityCode:"ready",active:true,paused:false,canActivate:true,timerActivationVersion:5,commandActivationVersion:2,draftRevision:3,activeRevision:3,timerCount:1,timers:[{id:"old-tenant-timer"}]};
const counts=Object.fromEntries(["total","ignored","reservedPending","reservedExpired","sendingPending","sendingExpired","sent","dropped","rejected","rateLimited","uncertain","cancelled"].map(k=>[k,0]));
const qty={used:0,limit:10,remaining:10};
const diagnostics={code:"ready",source:"stored_managed_command_receipts",runtimeGate:"ready",complete:true,activation:{activationVersion:2,draftRevision:3,paused:false},windows:{last24h:counts,last48h:counts},quotas:{receipts24h:qty,sends24h:qty,sendsMinute:qty,rateLimitedLastMinute:false},futureRows:0,retentionBacklog:false,revisions:[],omittedRevisions:0};
const defaultData={"managed-registration":registration,"managed-command-runtime":command,"managed-timer-runtime":timer,"managed-command-diagnostics":diagnostics,"managed-moderator":{code:"moderator_verified",canGrant:true}};
const response=(data,status=200)=>({ok:status>=200&&status<300,status,json:async()=>data});
class Custom extends Event{constructor(type,init){super(type);this.detail=init?.detail;}}
class Node extends EventTarget{
 constructor(tag){super();this.tagName=tag;this.children=[];this.dataset={};this.hidden=false;this.disabled=false;this.textContent="";this.checked=false;this.value="";}
 append(...children){this.children.push(...children);if(this.tagName==="select"&&!this.value)this.value=children[0]?.value??"";}
 prepend(...children){this.children.unshift(...children);}
 insertBefore(child,ref){this.children.splice(this.children.indexOf(ref),0,child);}
 replaceChildren(...children){this.children=children;}
 setAttribute(key,val){this[key]=val;}
 get childElementCount(){return this.children.length;}
 click(){if(!this.disabled)this.dispatchEvent(new Event("click"));}
}
function fixture({tenant=false,held={}}={}){
 const roots=["bot-overview-panel","bot-health-panel","bot-timers-panel","draft-indicator","save"].map(id=>Object.assign(new Node("section"),{id}));
 const find=(nodes,id)=>{for(const n of nodes){if(n.id===id)return n;const child=find(n.children,id);if(child)return child;}return null;};
 const node=id=>find(roots,id);
 const document=Object.assign(new EventTarget(),{body:{dataset:{tenantManagedChatbot:String(tenant)}},createElement:tag=>new Node(tag),getElementById:node,querySelector:()=>null});
 const window=Object.assign(new EventTarget(),{confirm:()=>true});
 const queue=new Map(Object.entries(held)),requests=[],events=[];
 for(const type of ["managed-registration-state","managed-moderator-state","managed-command-state","managed-command-state-changed","managed-registration-recovery-finished"])document.addEventListener(type,e=>events.push({type,detail:e.detail}));
 const fetch=async(url,input)=>{
   const key=url.split("/").pop(),method=input.method||"GET";requests.push({key,method,body:input.body&&JSON.parse(input.body)});
   const next=queue.get(key);if(next){queue.delete(key);return next.promise;}
   return response(defaultData[key]);
 };
 vm.runInNewContext(code,{document,window,CustomEvent:Custom,MutationObserver:class{observe(){}},fetch,loaded:true,revision:3});
 return {node,document,window,queue,requests,events,emit:(type,detail)=>document.dispatchEvent(new Custom(type,{detail})),click:id=>node(id).click()};
}
const refreshes=["managed-registration-refresh","managed-command-refresh","managed-command-emergency-refresh","managed-timer-refresh","managed-timer-emergency-refresh","managed-command-diagnostics-refresh"];
const mutations=["managed-registration-action","managed-moderator-grant","managed-moderator-check","managed-command-activate","managed-command-pause","managed-command-emergency-pause","managed-timer-activate","managed-timer-pause","managed-timer-emergency-pause"];
function locked(f){
 for(const id of [...refreshes,...mutations])assert.equal(f.node(id).disabled,true,id);
 for(const id of ["managed-command-runtime-revisions","managed-timer-runtime-revisions","managed-registration-phase"])assert.equal(f.node(id).textContent,"",id);
 assert.equal(f.node("managed-timer-runtime-items").children.length,0);
 assert.equal(f.node("managed-command-diagnostics-result").children.length,0);
 assert.equal(f.node("managed-registration-confirm").checked,false);
 assert.equal(f.node("managed-moderator-confirm").checked,false);
}
for(const tenant of [false,true])test(`workspace invalidation discards deferred GET bodies and prevents rearming after stale status (tenant=${tenant})`,async()=>{
 const reg=deferred(),cmd=deferred(),tim=deferred(),diag=deferred();
 const f=fixture({tenant,held:{"managed-registration":reg,"managed-command-runtime":cmd,"managed-timer-runtime":tim,"managed-command-diagnostics":diag}});
 f.click("managed-timer-refresh");f.click("managed-command-diagnostics-refresh");
 // Header already received for one module; JSON may resolve after revocation.
 const body=deferred();reg.resolve({ok:true,status:200,json:()=>body.promise});await settle();
 f.emit("chatbot-workspace-invalidated");locked(f);const n=f.requests.length,e=f.events.length;
 body.resolve(registration);cmd.resolve(response(command));tim.resolve(response(timer));diag.resolve(response(diagnostics));await settle();
 f.emit("chatbot-status",{draftRevision:3});f.emit("managed-registration-recovery-finished");f.emit("managed-command-state",{available:true,active:true,activationVersion:2});await settle();
 locked(f);for(const id of [...refreshes,...mutations])f.node(id).dispatchEvent(new Event("click"));await settle();
 assert.equal(f.requests.length,n);assert.equal(f.events.length,e+2); // explicitly injected status events only (one command state and one recovery finished).
});
test("pagehide clears rendered proof and prevents late moderator/recovery success from restoring active states",async()=>{
 const f=fixture();await settle();f.click("managed-timer-refresh");f.click("managed-command-diagnostics-refresh");await settle();
 assert.equal(f.node("managed-timer-runtime-items").children.length,1);assert.equal(f.node("managed-command-diagnostics-result").hidden,false);
 const role=deferred(),recover=deferred();
 f.queue.set("managed-moderator",role);f.click("managed-moderator-check");
 // Independent command mutation can be in flight while moderator proof is pending.
 f.queue.set("managed-command-runtime",recover);f.click("managed-command-pause");
 const writes=f.requests.filter(r=>r.method==="POST").length;assert.equal(writes,2);
 f.window.dispatchEvent(new Event("pagehide"));locked(f);
 const n=f.requests.length,e=f.events.length;
 role.resolve(response({code:"moderator_verified",canGrant:true}));recover.resolve(response({...command,code:"paused",status:"paused",paused:true,active:false}));await settle();
 locked(f);assert.equal(f.events.length,e);assert.equal(f.requests.length,n);
});
test("a late failed registration recovery never releases the invalidation or emits recovery-finished",async()=>{
 const initial=deferred(),f=fixture({held:{"managed-registration":initial}});
 initial.resolve(response({code:"recovery_required",phase:"verified",active:false}));await settle();
 const pending=deferred();f.queue.set("managed-registration",pending);
 f.node("managed-registration-confirm").checked=true;f.node("managed-registration-confirm").dispatchEvent(new Event("change"));f.click("managed-registration-action");
 assert.equal(f.requests.at(-1).body.action,"recover");
 f.emit("chatbot-workspace-invalidated");const n=f.requests.length,e=f.events.length;
 pending.reject(Error("late network failure"));await settle();locked(f);assert.equal(f.requests.length,n);assert.equal(f.events.length,e);
});
test("an authorization-denied response fences all panels, but moderator-scope denial remains actionable",async()=>{
 const f=fixture();await settle();
 f.queue.set("managed-moderator",{promise:Promise.resolve(response({code:"moderator_scope_required",canGrant:false},403))});f.click("managed-moderator-check");await settle();
 assert.equal(f.node("managed-registration-refresh").disabled,false);assert.equal(f.node("managed-moderator-check").disabled,false);
 assert.match(f.node("managed-moderator-status").textContent,/channel:manage:moderators/);
 f.queue.set("managed-command-diagnostics",{promise:Promise.resolve(response(null,403))});f.click("managed-command-diagnostics-refresh");await settle();locked(f);
});
test("same-workspace timer drift clears stale results and retains only exact emergency pause",async()=>{
 const f=fixture();await settle();
 const read=deferred();f.queue.set("managed-timer-runtime",read);f.click("managed-timer-refresh");
 f.emit("managed-command-state-changed");read.resolve(response(timer));await settle();
 assert.equal(f.node("managed-timer-runtime-items").children.length,0);
 assert.equal(f.node("managed-timer-runtime-revisions").textContent,"");
 assert.equal(f.node("managed-timer-activate").disabled,true);
 assert.equal(f.node("managed-timer-emergency-pause").disabled,false);
 const paused={...timer,code:"paused",status:"paused",paused:true,active:false,timerActivationVersion:6};
 f.queue.set("managed-timer-runtime",{promise:Promise.resolve(response(paused))});f.click("managed-timer-emergency-pause");await settle();
 const post=f.requests.at(-1);assert.deepEqual(post.body,{confirm:true,action:"pause",expectedTimerActivationVersion:5});
 assert.equal(f.node("managed-timer-emergency-pause").disabled,true);
});

test("same-workspace recovery supersedes in-flight command projection and diagnostics without extra writes",async()=>{
 const f=fixture();await settle();
 const pending=deferred(),fresh=deferred(),diag=deferred();f.queue.set("managed-command-runtime",pending);f.click("managed-command-refresh");
 f.queue.set("managed-command-runtime",fresh);f.queue.set("managed-command-diagnostics",diag);f.click("managed-command-diagnostics-refresh");
 f.emit("managed-registration-recovery-started");f.emit("managed-registration-state",{available:true,phase:"verified",code:"recovered"});f.emit("managed-registration-recovery-finished");
 const oldEvents=f.events.length;pending.resolve(response(command));diag.resolve(response(diagnostics));await settle();
 assert.equal(f.events.length,oldEvents);assert.equal(f.node("managed-command-activate").disabled,true);assert.equal(f.node("managed-command-diagnostics-result").hidden,true);
 fresh.resolve(response({...command,active:false,paused:true,status:"paused",code:"paused",activationVersion:3}));await settle();
 assert.equal(f.node("managed-command-pause").disabled,true);assert.equal(f.node("managed-command-activate").disabled,false);
 f.click("managed-command-diagnostics-refresh");await settle();assert.equal(f.node("managed-command-diagnostics-result").hidden,false);
 assert.equal(f.requests.filter(r=>r.method==="POST").length,0);
});
