import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source=readFileSync(new URL("../public/admin-chatbot-health.js",import.meta.url),"utf8");
const at=Date.UTC(2026,11,8),day=86400000;
const defer=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
const tick=()=>new Promise(setImmediate);
const fieldId="chatbot-health-support-summary",copyId="chatbot-health-support-copy";
const secret="SENSITIVE_SENTINEL_TOKEN_CHAT_ID_URL";
const managed=(reason="tenant_scope_missing")=>({source:"stored_managed_setup",liveProviderCheck:false,reason,secret,release:{activationVersion:17,draftRevision:19,activeRevision:18,canActivate:false,actorId:secret}});
function snapshot(tenant){return {source:"stored_site_telemetry",liveProviderCheck:false,sampledAtMs:at,windowMs:day,managed:managed(tenant?"not_registered":"tenant_scope_missing"),readiness:"needs_consent",connection:{broadcasterState:"connected_recorded",botState:"needs_consent",bindingMatches:true,chatScopesMissing:["user:read:chat",secret,"user:read:chat"],moderationScopesMissing:["moderator:manage:chat_messages",secret],botId:secret},eventSub:{state:"not_registered",bindingMatches:false,subscriptionId:secret},configuration:{credentialsConfigured:true,draftRevision:1003,activeRevision:1002,paused:false},ingress:{state:"observed_recent",commandReceipts24h:1001,verifiedChatAccepted24h:73,chatActivity24h:72,providerAccepted24h:2,moderationObservations24h:1,saturated:false},inbox:{available:true,accepted24h:73,minuteAccepted:4,budgetExhausted:false,saturated:false,counts24h:{done:71,queued:2}},sends:{minuteReservations:1,dayReservations:41,budgetExhausted:false,saturated:false,counts24h:{sent:39,uncertain:2}},flowUncertainty:{uncertain24h:1,staleReservations24h:1,saturated:false},moderation:{observationBudget:2000,observationBudgetExhausted:false},limits:{inboxMinute:50,inboxDay:500,sendMinute:10,sendDay:500},managedTimeline:{source:"stored_managed_activity_timeline",liveProviderCheck:false,windowMs:day,limit:20,timersIncluded:true,code:"ready",limited:false,events:[{kind:"command",code:"sent",atMs:at-1000,finalizedAtMs:at-500,reason:null,activationVersion:83,draftRevision:82,raw:secret,providerPayload:secret}]},privateTimeline:{source:"stored_private_activity_timeline",liveProviderCheck:false,historyCorrelated:false,windowMs:day,limit:20,code:"partial",available:["send"],limited:false,events:[{kind:"send",code:"uncertain",atMs:at-100,finalizedAtMs:null,revision:99,detail:null,raw:secret}]},raw:secret};}
class Node{
 constructor(tag){this.tag=tag;this.text="";this.children=[];this.handlers=new Map();this.attributes=new Map();this.classList={add(){}};this.disabled=false;this.hidden=false;this.value="";this.focused=0;this.selected=0;}
 set textContent(v){this.text=String(v);this.children=[];}
 get textContent(){return this.text+this.children.map(n=>n.textContent).join(" ");}
 get childElementCount(){return this.children.length;}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.text="";this.children=nodes;}
 setAttribute(name,val){this.attributes.set(name,val);}
 removeAttribute(name){this.attributes.delete(name);}
 after(n){this.next=n;}
 addEventListener(name,fn){this.handlers.set(name,fn);}
 fire(name){return (this.handlers.get(name)??this["on"+name])?.();}
 focus(){this.focused++;}
 select(){this.selected++;}
 setSelectionRange(start,end){this.selectionStart=start;this.selectionEnd=end;this.selected++;}
}
function find(node,id){if(node.id===id)return node;for(const child of node.children){const found=find(child,id);if(found)return found;}return null;}
function fixture({tenant=false,clipboard}={}){
 const host=new Node("section");host.hidden=tenant;
 const events=new Map(),lifecycle=new Map(),calls=[],writes=[];let data=snapshot(tenant),next;
 const document={getElementById:id=>id==="chatbot-health"?host:find(host,id),createElement:tag=>new Node(tag),createTextNode:v=>{const n=new Node("text");n.textContent=v;return n;},addEventListener:(name,fn)=>events.set(name,fn),dispatchEvent:e=>events.get(e.type)?.(e)};
 const fetch=async(path,opt)=>{calls.push(path);assert.equal(opt.credentials,"same-origin");assert.equal(opt.cache,"no-store");assert.equal(opt.method??"GET","GET");if(next){const n=next;next=null;return n();}return {ok:true,status:200,json:async()=>({ok:true,data:structuredClone(data)})};};
 const navigator=clipboard===false?{}:{clipboard:{writeText:text=>{writes.push(text);return clipboard?clipboard(text):Promise.resolve();}}};
 const window={navigator,addEventListener:(name,fn)=>lifecycle.set(name,fn)};
 runInNewContext(source,{document,fetch,window,navigator,CustomEvent:class{constructor(type){this.type=type;}},Date});
 return {host,events,lifecycle,calls,writes,find:id=>find(host,id),refresh:host.children.find(n=>n.tag==="button"),setData:d=>{data=d;},get data(){return data;},next:fn=>{next=fn;}};
}
function controls(f){const field=f.find(fieldId),copy=f.find(copyId);assert.ok(field,"support summary textarea");assert.ok(copy,"explicit support copy control");assert.equal(field.tag,"textarea");assert.equal(field.readOnly,true);return {field,copy};}
function cleared(f,old){for(const ctl of [old, {field:f.find(fieldId),copy:f.find(copyId)}]){if(ctl?.field){assert.equal(ctl.field.value,"");assert.equal(ctl.field.disabled,true);}if(ctl?.copy)assert.equal(ctl.copy.disabled,true);}}

for(const tenant of [false,true])test(`support summary on stored health only, no raw payload and explicit clipboard write (tenant=${tenant})`,async()=>{
 const f=fixture({tenant});assert.deepEqual(f.calls,[]);assert.deepEqual(f.writes,[]);cleared(f);
 await f.refresh.fire("click");const {field,copy}=controls(f),value=field.value;assert.equal(field.disabled,false);assert.equal(copy.disabled,false);
 assert.ok(value.length>50&&value.length<=8192,"nonempty bounded support summary");assert.match(value,/helyi|rögzített|stored/i);assert.match(value,/élő|live/i);
 assert.doesNotMatch(value,new RegExp(secret));assert.doesNotMatch(value,/providerPayload|actorId|botId|subscriptionId|\b83\b|\b82\b|\b99\b/);
 if(tenant){assert.match(value,/not_registered|nincs regisztrálva/i);assert.doesNotMatch(value,/user:read:chat|moderator:manage:chat_messages|\b1003\b|\b1002\b|\b1001\b|saját bot/i);}else{assert.match(value,/tenant_scope_missing|csatornaengedély hiányzik/i);assert.match(value,/user:read:chat/);assert.match(value,/moderator:manage:chat_messages/);assert.match(value,/1001|1[\s\u00a0]001|\b73\b|\b41\b/);}
 assert.deepEqual(f.writes,[]);await copy.fire("click");assert.deepEqual(f.writes,[value]);assert.deepEqual(f.calls,["/api/admin/chatbot/health"]);
});

test("unknown states, malformed numbers, provider-like strings and invalid managed provenance never become support details",async()=>{
 const f=fixture();f.data.managed={...managed(secret),source:"provider_response",liveProviderCheck:true};f.data.readiness=secret;f.data.connection.botState=secret;f.data.connection.chatScopesMissing=[secret,{scope:secret}];f.data.ingress.commandReceipts24h=secret;f.data.sends.dayReservations=-12345;f.data.configuration.draftRevision=1e40;
 await f.refresh.fire("click");const {field}=controls(f);assert.doesNotMatch(field.value,new RegExp(`${secret}|-12345|1e\\+40|provider_response`));
});

test("support summary is unavailable for invalid timestamp or non-stored envelope and cleared on a failed refresh",async()=>{
 const f=fixture();await f.refresh.fire("click");let old=controls(f);assert.ok(old.field.value);
 for(const value of ["2026-12-08",-1,NaN,8.64e15,8.64e15+1]){
  f.data.sampledAtMs=value;await f.refresh.fire("click");cleared(f,old);await old.copy.fire("click");assert.equal(f.writes.length,0);
 }
 f.data.sampledAtMs=at;f.data.source="provider_live_response";await f.refresh.fire("click");cleared(f,old);
 f.data.source="stored_site_telemetry";for(const value of [true,undefined]){f.data.liveProviderCheck=value;await f.refresh.fire("click");cleared(f,old);}
 f.data.liveProviderCheck=false;await f.refresh.fire("click");old=controls(f);assert.ok(old.field.value);
 f.next(()=>({ok:false,status:503,json:()=>assert.fail("must not parse failed response")}));await f.refresh.fire("click");cleared(f,old);await old.copy.fire("click");assert.equal(f.writes.length,0);assert.equal(f.refresh.disabled,false);
});

test("clipboard unavailable or rejected supports deliberate manual selection, without network",async()=>{
 for(const clipboard of [false,()=>Promise.reject(Error(secret))]){
  const f=fixture({clipboard});await f.refresh.fire("click");const {field,copy}=controls(f),value=field.value;
  await copy.fire("click");assert.equal(field.value,value);assert.ok(field.focused>0||field.selected>0,"manual selection fallback offered");assert.equal(copy.disabled,false);assert.deepEqual(f.calls,["/api/admin/chatbot/health"]);assert.doesNotMatch(f.host.textContent,new RegExp(secret));
 }
});

for(const lifecycle of ["chatbot-workspace-invalidated","pagehide","chatbot-status"])test(`support snapshot and pending clipboard result fenced on ${lifecycle}`,async()=>{
 const copying=defer(),f=fixture({clipboard:()=>copying.promise}),peer=fixture({tenant:true});await f.refresh.fire("click");await peer.refresh.fire("click");const old=controls(f),other=controls(peer);const copy=old.copy.fire("click");assert.equal(f.writes.length,1);
 (lifecycle==="pagehide"?f.lifecycle:f.events).get(lifecycle)();cleared(f,old);
 copying.resolve();await copy;cleared(f,old);await old.copy.fire("click");assert.equal(f.writes.length,1);
 assert.ok(other.field.value);assert.equal(other.copy.disabled,false);
 if(lifecycle==="chatbot-status"){await f.refresh.fire("click");assert.ok(controls(f).field.value);}else{f.events.get("chatbot-status")();await f.refresh.fire("click");cleared(f,old);assert.equal(f.refresh.disabled,true);assert.equal(f.calls.length,1);}
});

test("refresh supersedes old support copy and late health body; no stale copy after authorization rejection",async()=>{
 const f=fixture(),body=defer();await f.refresh.fire("click");const previous=controls(f);f.next(()=>({ok:true,status:200,json:()=>body.promise}));const reading=f.refresh.fire("click");await tick();cleared(f,previous);await previous.copy.fire("click");assert.equal(f.writes.length,0);
 f.events.get("chatbot-status")();f.data.managed=managed("paused");await f.refresh.fire("click");const current=controls(f);const value=current.field.value;assert.match(value,/paused|szünetel/i);
 body.resolve({ok:true,data:snapshot(false)});await reading;assert.equal(current.field.value,value);
 f.next(()=>({ok:false,status:401,json:()=>assert.fail("must not parse denied body")}));await f.refresh.fire("click");cleared(f,current);await current.copy.fire("click");assert.equal(f.writes.length,0);assert.equal(f.refresh.disabled,true);
});

// An already initiated browser write may finish; it must not overwrite the
// outcome or selection of a newer snapshot or a newer explicit copy.
test("late clipboard rejection does not select or publish the replacement report, and cannot reenable a newer pending copy",async()=>{
 const first=defer(),second=defer();let n=0;const f=fixture({clipboard:()=>++n===1?first.promise:second.promise});
 await f.refresh.fire("click");const old=controls(f),oldCopy=old.copy.fire("click");
 f.data.managed=managed("paused");await f.refresh.fire("click");const current=controls(f),value=current.field.value;assert.match(value,/paused|szünetel/i);
 const pending=current.copy.fire("click");assert.equal(current.copy.disabled,true);const selections=current.field.selected;
 first.reject(Error(secret));await oldCopy;assert.equal(current.copy.disabled,true);assert.equal(current.field.value,value);assert.equal(current.field.selected,selections);assert.doesNotMatch(f.host.textContent,new RegExp(secret));
 second.resolve();await pending;assert.equal(current.copy.disabled,false);assert.equal(current.field.selected,selections);assert.equal(f.writes.length,2);assert.equal(f.writes[1],value);assert.equal(f.calls.length,2);
});
