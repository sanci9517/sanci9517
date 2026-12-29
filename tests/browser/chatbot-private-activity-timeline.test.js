import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {runInNewContext} from "node:vm";
const source=await readFile(new URL("../../public/admin-chatbot-moderation-review.js",import.meta.url),"utf8")+"\n"+await readFile(new URL("../../public/admin-chatbot-health.js",import.meta.url),"utf8");
const sampleAt=Date.UTC(2026,11,8),day=86400000;
function mount(managedOnly){
 class Node{
  constructor(tag){this.tag=tag;this.text="";this.children=[];this.handlers=new Map();this.attributes=new Map();this.classList={add(){}};this.disabled=false;this.hidden=false;}
  set textContent(v){this.text=String(v);this.children=[]}
  get textContent(){return this.text+this.children.map(n=>n.textContent).join(" ")}
  get childElementCount(){return this.children.length}
  append(...nodes){this.children.push(...nodes)}
  replaceChildren(...nodes){this.text="";this.children=nodes}
  setAttribute(name,value){this.attributes.set(name,value)} removeAttribute(name){this.attributes.delete(name)} after(n){this.next=n}
  addEventListener(name,fn){this.handlers.set(name,fn)}
  fire(name){return (this.handlers.get(name)??this["on"+name])?.()}
 }
 const host=new Node("section");host.hidden=managedOnly;
 const events=new Map(),lifecycle=new Map(),calls=[];
 const snapshot={source:"stored_site_telemetry",sampledAtMs:sampleAt,
  privateTimeline:{source:"stored_private_activity_timeline",liveProviderCheck:false,historyCorrelated:false,windowMs:day,limit:20,code:"partial",available:["send","provider"],limited:true,events:[{kind:"send",code:"uncertain",atMs:sampleAt-1,finalizedAtMs:null,revision:1,detail:null},{kind:"provider",code:"received",atMs:sampleAt-2,finalizedAtMs:null,revision:5,detail:"channel.follow"}],raw:"DO_NOT_RENDER_SECRET"}};
 let hold=null,denied=false;const overrides=new Map(),dispatched=[];
 const moderation={source:"stored_managed_moderation_sample",code:"disabled",runtimeGate:"disabled",enforcement:{available:false,code:"managed_dry_run_only",automaticBanAvailable:false}};
 const document={getElementById:id=>id==="chatbot-health"?host:null,createElement:tag=>new Node(tag),createTextNode:v=>{const n=new Node("text");n.textContent=v;return n},addEventListener:(name,fn)=>events.set(name,fn),dispatchEvent:e=>{dispatched.push(e.type);events.get(e.type)?.(e);}};
 const fetch=async(path,opt)=>{calls.push(path);assert.equal(opt.credentials,"same-origin");assert.equal(opt.cache,"no-store");assert.equal(opt.method??"GET","GET");const override=overrides.get(path);if(override){overrides.delete(path);return await override();}if(hold)await hold;return {ok:!denied,status:denied?503:200,json:async()=>path.endsWith("/health")?{ok:!denied,data:structuredClone(snapshot)}:structuredClone(moderation)}};
 runInNewContext(source,{document,fetch,window:{addEventListener:(name,fn)=>lifecycle.set(name,fn)},CustomEvent:class{constructor(type){this.type=type;}},Date});
 return {host,snapshot,calls,events,lifecycle,dispatched,managed:host.next,moderation,refresh:host.children.find(n=>n.tag==="button"),managedRefresh:find(host.next,"managed-moderation-diagnostics-refresh"),hold:p=>{hold=p},deny:()=>{denied=true},allow:()=>{denied=false},next:(path,fn)=>overrides.set("/api/admin/chatbot/"+path,fn)};
}
test("private activity DOM contract: bounded and redacted first-site display, no peer projection, malformed/stale/denied clear",async()=>{
 const a=mount(false),b=mount(true);assert.deepEqual(a.calls,[]);assert.deepEqual(b.calls,[]);
 await a.refresh.fire("click");await b.refresh.fire("click");
 assert.match(a.host.textContent,/Saját bot · aktivitási idővonal · 24 óra/);assert.match(a.host.textContent,/Küldési nyugta · Bizonytalan/);assert.match(a.host.textContent,/Twitch-esemény nyugta · Rögzítve · Követés/);assert.match(a.host.textContent,/Hiányos tárolási minta/);assert.match(a.host.textContent,/nincs automatikus újraküldés/);assert.doesNotMatch(a.host.textContent,/DO_NOT_RENDER_SECRET/);
 assert.doesNotMatch(b.host.textContent,/Saját bot · aktivitási idővonal|Bizonytalan|DO_NOT_RENDER_SECRET/);
 a.snapshot.privateTimeline.events[1].detail="DO_NOT_RENDER_SECRET";await a.refresh.fire("click");
 assert.doesNotMatch(a.host.textContent,/Küldési nyugta · Bizonytalan|DO_NOT_RENDER_SECRET/);
 a.snapshot.privateTimeline.events[1].detail="channel.follow";
 let release; a.hold(new Promise(r=>{release=r;}));const pending=a.refresh.fire("click");a.events.get("chatbot-workspace-invalidated")();release();await pending;
 assert.doesNotMatch(a.host.textContent,/Küldési nyugta · Bizonytalan/);assert.match(a.host.textContent,/új lekérést igényel/);
 a.events.get("chatbot-status")();await a.refresh.fire("click");assert.equal(a.refresh.disabled,true);assert.match(a.host.textContent,/oldal újbóli betöltése/);assert.doesNotMatch(a.host.textContent,/Küldési nyugta · Bizonytalan/);
 assert.deepEqual(a.calls,Array(3).fill("/api/admin/chatbot/health"));assert.deepEqual(b.calls,["/api/admin/chatbot/health"]);
});

const hour=3600000;
function managedSample(events,limited=false){return {source:"stored_managed_activity_timeline",liveProviderCheck:false,windowMs:day,limit:20,timersIncluded:true,code:"ready",events,limited};}
function managedReceipt(kind,code,age,extra={}){return {kind,code,atMs:sampleAt-age,finalizedAtMs:kind==="moderation"?null:sampleAt-age+1,reason:null,activationVersion:1,draftRevision:1,...extra};}
function find(node,id){if(node.id===id)return node;for(const child of node.children){const found=find(child,id);if(found)return found;}return null;}
function value(node,v,event="change"){node.value=v;node.fire(event);}

test("unified activity facets: exact source/type/outcome/time, accent-folded redacted search, descending order, explicit no-match, local reset",async()=>{
 const a=mount(false),b=mount(true);
 a.snapshot.managedTimeline=managedSample([
  managedReceipt("moderation","moderation_delete_confirmed",1,{raw:"SECRET_A_CHAT",viewerId:"123456789"}),
  managedReceipt("moderation","moderation_dry_run",2),
  managedReceipt("timer","skipped",2*hour,{reason:"activity_condition"}),
  managedReceipt("command","sent",8*hour)
 ],true);
 b.snapshot.managedTimeline=managedSample([managedReceipt("command","rejected",2,{raw:"SECRET_B_CHAT"})]);
 await a.refresh.fire("click");await b.refresh.fire("click");
 const control=(id)=>find(a.host,"chatbot-activity-"+id),results=control("results"),count=control("count");
 assert.match(a.host.textContent,/Egységes aktivitási idővonal · 24 óra/);assert.match(a.host.textContent,/legfeljebb 20 megjelenített nyugta korlátozott/);assert.match(a.host.textContent,/Hiányos tárolási minta/);
 assert.equal(count.textContent,"6 / 6 nyugta a lekért mintából");assert.equal(results.children.length,6);
 assert.match(results.children[0].textContent,/Közös bot · Moderáció.*szolgáltatói siker/);
 assert.match(results.children[1].textContent,/Saját bot · Küldési nyugta · Bizonytalan/);
 assert.match(results.children[2].textContent,/Közös bot · Próbamoderáció.*nem szankció/);
 assert.match(results.children[3].textContent,/Saját bot · Twitch-esemény nyugta · Rögzítve · Követés/);
 assert.match(results.children[4].textContent,/Chataktivitási feltétel/);assert.match(results.children[5].textContent,/Parancs · Küldés rögzítve/);
 assert.doesNotMatch(a.host.textContent,/SECRET_A_CHAT|123456789|SECRET_B_CHAT|DO_NOT_RENDER_SECRET/);
 assert.doesNotMatch(b.host.textContent,/Saját bot · aktivitási idővonal|Követés|SECRET_|szolgáltatói siker/);
 assert.match(find(b.host,"chatbot-activity-results").textContent,/Parancs · Elutasítva/);
 assert.equal(find(b.host,"chatbot-activity-source").disabled,true);
 assert.deepEqual(find(b.host,"chatbot-activity-source").children.map(n=>n.value),["all","managed"]);
 assert.ok(control("kind").children.some(n=>n.value==="managed-delete"));assert.ok(control("kind").children.some(n=>n.value==="managed-moderation"));
 value(control("source"),"managed");assert.equal(count.textContent,"4 / 6 nyugta a lekért mintából");
 value(control("kind"),"managed-delete");assert.equal(count.textContent,"1 / 6 nyugta a lekért mintából");assert.doesNotMatch(results.textContent,/Próbamoderáció/);
 value(control("outcome"),"Próbajavaslat (nem szankció)");assert.equal(count.textContent,"0 / 6 nyugta a lekért mintából");assert.match(results.textContent,/Nincs találat a lekért mintában/);
 control("reset").fire("click");value(control("search"),"  KoVeTeS  ","input");assert.equal(count.textContent,"1 / 6 nyugta a lekért mintából");assert.match(results.textContent,/Követés/);
 value(control("search"),"SECRET_A_CHAT","input");assert.equal(count.textContent,"0 / 6 nyugta a lekért mintából");assert.doesNotMatch(results.textContent,/SECRET_A_CHAT/);
 control("reset").fire("click");assert.equal(control("search").value,"");value(control("period"),"1");assert.equal(count.textContent,"4 / 6 nyugta a lekért mintából");
 value(control("period"),"6");assert.equal(count.textContent,"5 / 6 nyugta a lekért mintából");control("reset").fire("click");assert.equal(count.textContent,"6 / 6 nyugta a lekért mintából");
 // Neither filters nor searches contact the provider or query server again.
 assert.deepEqual(a.calls,["/api/admin/chatbot/health"]);assert.deepEqual(b.calls,["/api/admin/chatbot/health"]);
});

test("unified sample is bounded, validates independently, and clears local state across replacement/status/pagehide/denied access",async()=>{
 const a=mount(false),b=mount(true);
 a.snapshot.managedTimeline=managedSample(Array.from({length:20},(_,i)=>managedReceipt("command","sent",i+1)),true);
 a.snapshot.privateTimeline.events=Array.from({length:20},(_,i)=>({kind:"send",code:"uncertain",atMs:sampleAt-i-1,finalizedAtMs:null,revision:1,detail:null}));
 b.snapshot.managedTimeline=managedSample([managedReceipt("moderation","moderation_delete_unknown",1)]);
 const control=(id)=>find(a.host,"chatbot-activity-"+id);
 await a.refresh.fire("click");await b.refresh.fire("click");
 assert.equal(control("count").textContent,"40 / 40 nyugta a lekért mintából");assert.equal(control("results").children.length,40);
 const oldSearch=control("search"),oldResults=control("results"),oldSource=control("source");value(oldSearch,"bizonytalan","input");assert.equal(control("count").textContent,"20 / 40 nyugta a lekért mintából");
 // A malformed twenty-first entry fails the entire managed projection, not merely the extra tail.
 a.snapshot.managedTimeline.events.push(managedReceipt("command","sent",21));await a.refresh.fire("click");
 assert.equal(control("count").textContent,"20 / 20 nyugta a lekért mintából");assert.equal(control("search").value,"");assert.match(a.host.textContent,/Közös bot · aktivitási idővonal · 24 óra.*Nem állapítható meg/);
 assert.equal(oldResults.textContent,"");assert.equal(oldSource.children.length,0);value(oldSearch,"","input");assert.equal(oldResults.textContent,"");
 // Cross-source status changes may not leave detached handlers with readable data.
 const search=control("search"),results=control("results");value(search,"bizonytalan","input");a.events.get("chatbot-status")();assert.equal(results.textContent,"");value(search,"","input");assert.equal(results.textContent,"");assert.equal(control("search"),null);
 assert.match(find(b.host,"chatbot-activity-results").textContent,/bizonytalan kimenetel/);
 // An ordinary service failure removes the prior sample but can be refreshed.
 await a.refresh.fire("click");a.deny();await a.refresh.fire("click");assert.equal(control("results"),null);assert.match(a.host.textContent,/diagnosztika most nem érhető el/);assert.doesNotMatch(a.host.textContent,/Küldési nyugta · Bizonytalan/);assert.equal(a.refresh.disabled,false);
 a.allow();await a.refresh.fire("click");const nextResults=control("results");a.lifecycle.get("pagehide")();assert.equal(nextResults.textContent,"");assert.equal(control("search"),null);assert.match(a.host.textContent,/új lekérést igényel/);
 const calls=a.calls.length;a.events.get("chatbot-status")();await a.refresh.fire("click");assert.equal(a.refresh.disabled,true);assert.equal(a.calls.length,calls);
 assert.equal(b.calls.length,1);
});

const pending=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
const tick=()=>new Promise(setImmediate);
const healthResponse=mount=>({ok:true,status:200,json:async()=>({ok:true,data:structuredClone(mount.snapshot)})});
const modResponse=mount=>({ok:true,status:200,json:async()=>structuredClone(mount.moderation)});
const modResults=mount=>find(mount.managed,"managed-moderation-diagnostics-results");
const modStatus=mount=>find(mount.managed,"managed-moderation-diagnostics-status");

test("same-workspace diagnostics replacement ignores older success, malformed/rejected JSON and finalizers",async()=>{
 const a=mount(false);const earlier=pending(),decoding=pending();
 a.next("health",()=>earlier.promise);a.next("managed-moderation-diagnostics",()=>({ok:true,status:200,json:()=>decoding.promise}));
 const oldHealth=a.refresh.fire("click"),oldModeration=a.managedRefresh.fire("click");await tick();
 a.events.get("managed-registration-recovery-started")();assert.equal(a.refresh.disabled,false);assert.equal(a.managedRefresh.disabled,false);
 assert.match(a.host.textContent,/új lekérést igényel/);assert.match(modStatus(a).textContent,/új lekérést igényel/);
 const newHealth=pending(),newModeration=pending();a.next("health",()=>newHealth.promise);a.next("managed-moderation-diagnostics",()=>newModeration.promise);
 const newestHealth=a.refresh.fire("click"),newestModeration=a.managedRefresh.fire("click");await tick();
 earlier.resolve({ok:true,status:200,json:()=>assert.fail("superseded response JSON must not be decoded")});decoding.reject(Error("old malformed JSON"));await Promise.all([oldHealth,oldModeration]);
 assert.equal(a.refresh.disabled,true);assert.equal(a.managedRefresh.disabled,true);assert.match(a.host.textContent,/Diagnosztika lekérése…/);assert.match(modStatus(a).textContent,/Központi próbaminta lekérése…/);
 newHealth.resolve(healthResponse(a));newModeration.resolve(modResponse(a));await Promise.all([newestHealth,newestModeration]);
 assert.match(a.host.textContent,/Küldési nyugta · Bizonytalan/);assert.match(modResults(a).textContent,/Közös moderáció elérhetősége/);assert.deepEqual(a.dispatched,[]);
 assert.equal(a.refresh.disabled,false);assert.equal(a.managedRefresh.disabled,false);assert.equal(a.calls.length,4);
 a.events.get("managed-registration-recovery-finished")();assert.equal(find(a.host,"chatbot-activity-results"),null);assert.equal(modResults(a).childElementCount,0);assert.equal(a.calls.length,4);
});

test("access lifecycle locks both reports, late JSON/rejections and stale status cannot revive them; peer remains isolated",async()=>{
 for(const lifecycle of ["chatbot-workspace-invalidated","pagehide"]){
  const a=mount(false),b=mount(true);await a.refresh.fire("click");await a.managedRefresh.fire("click");await b.refresh.fire("click");
  const oldResults=find(a.host,"chatbot-activity-results"),oldSearch=find(a.host,"chatbot-activity-search");value(oldSearch,"bizonytalan","input");
  const healthJSON=pending(),moderationJSON=pending();a.next("health",()=>({ok:true,status:200,json:()=>healthJSON.promise}));a.next("managed-moderation-diagnostics",()=>({ok:true,status:200,json:()=>moderationJSON.promise}));
  const reading=a.refresh.fire("click"),moderating=a.managedRefresh.fire("click");await tick();
  (lifecycle==="pagehide"?a.lifecycle:a.events).get(lifecycle)();
  for(const type of ["chatbot-status","managed-command-state-changed","managed-registration-recovery-finished"])a.events.get(type)();
  assert.equal(oldResults.textContent,"");assert.equal(oldSearch.value,"");assert.equal(oldSearch.disabled,true);value(oldSearch,"a","input");assert.equal(oldResults.textContent,"");
  assert.equal(a.refresh.disabled,true);assert.equal(a.managedRefresh.disabled,true);assert.equal(find(a.host,"chatbot-activity-results"),null);assert.equal(modResults(a).childElementCount,0);
  assert.match(a.host.textContent,/oldal újbóli betöltése/);assert.match(modStatus(a).textContent,/oldal újbóli betöltése/);
  healthJSON.resolve({ok:true,data:structuredClone(a.snapshot)});moderationJSON.reject(Error("late rejection"));await Promise.all([reading,moderating]);
  await a.refresh.fire("click");await a.managedRefresh.fire("click");assert.equal(a.calls.length,4);assert.equal(a.refresh.disabled,true);assert.equal(a.managedRefresh.disabled,true);assert.equal(modResults(a).childElementCount,0);assert.doesNotMatch(a.host.textContent,/Küldési nyugta · Bizonytalan/);
  assert.equal(b.refresh.disabled,false);assert.equal(b.managedRefresh.disabled,false);assert.equal(b.calls.length,1);
 }
});

test("current 401/403 from either diagnostic revokes both reports without reading denied body or retrying",async()=>{
 for(const [path,status] of [["health",401],["managed-moderation-diagnostics",403]]){
  const a=mount(false),b=mount(true);await a.refresh.fire("click");await a.managedRefresh.fire("click");await b.refresh.fire("click");
  const active=path==="health"?a.refresh:a.managedRefresh,other=path==="health"?a.managedRefresh:a.refresh;
  const otherJSON=pending();a.next(path==="health"?"managed-moderation-diagnostics":"health",()=>({ok:true,status:200,json:()=>otherJSON.promise}));const concurrent=other.fire("click");await tick();
  a.next(path,()=>({ok:false,status,json:()=>assert.fail("must not parse authorization rejection body")}));await active.fire("click");
  assert.deepEqual(a.dispatched,["chatbot-workspace-invalidated"]);assert.equal(a.refresh.disabled,true);assert.equal(a.managedRefresh.disabled,true);assert.match(a.host.textContent,/oldal újbóli betöltése/);
  otherJSON.resolve(path==="health"?structuredClone(a.moderation):{ok:true,data:structuredClone(a.snapshot)});await concurrent;
  a.events.get("chatbot-status")();await active.fire("click");await other.fire("click");assert.equal(a.calls.length,4);assert.equal(find(a.host,"chatbot-activity-results"),null);assert.equal(modResults(a).childElementCount,0);
  assert.equal(b.refresh.disabled,false);assert.equal(b.calls.length,1);
 }
});

test("unified activity native mobile Chromium: labeled controls, local combined facets and two isolated shell projections",async t=>{
 const {chromium}=await import("playwright");const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const snapshots=[mount(false).snapshot,mount(true).snapshot];
 snapshots[0].managedTimeline=managedSample([managedReceipt("moderation","moderation_delete_confirmed",1),managedReceipt("timer","skipped",2*hour,{reason:"activity_condition"})]);
 snapshots[1].managedTimeline=managedSample([managedReceipt("command","rejected",2,{raw:"SECRET_PEER"})]);
 const commonCss=await readFile(new URL("../../public/admin-chatbot.css",import.meta.url),"utf8");
 const bases=await Promise.all(["admin-integrations.css","assets/admin-tenant-home.css"].map(name=>readFile(new URL("../../public/"+name,import.meta.url),"utf8")));
 const pages=[];
 for(const [index,snapshot] of snapshots.entries()){
  const page=await browser.newPage({viewport:{width:375,height:720},isMobile:true,hasTouch:true});pages.push(page);const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.setContent(`<meta name="viewport" content="width=device-width,initial-scale=1"><style>${bases[index]}${commonCss}</style><main class="wrap"><section class="bot-panel" id="chatbot-health" ${index?"hidden":""}></section></main>`);
  await page.evaluate(snapshot=>{window.healthCalls=[];window.fetch=async(path,options)=>{window.healthCalls.push([path,options.credentials,options.cache]);return {ok:true,json:async()=>({ok:true,data:snapshot})};};},snapshot);
  await page.addScriptTag({content:source});
  await page.getByRole("button",{name:"Diagnosztika lekérése",exact:true}).click();
  await page.locator("#chatbot-activity-count").waitFor();
  assert.equal(await page.locator("#chatbot-activity-count").textContent(),index?"1 / 1 nyugta a lekért mintából":"4 / 4 nyugta a lekért mintából");
  assert.equal(await page.locator("#chatbot-activity-source").isDisabled(),!!index);
  const search=page.getByLabel("Keresés a redaktált nyugtákban",{exact:true});assert.equal(await search.count(),1);
  await search.fill(index?"Elutasitva":"Kovetes");assert.equal(await page.locator("#chatbot-activity-count").textContent(),index?"1 / 1 nyugta a lekért mintából":"1 / 4 nyugta a lekért mintából");
  assert.match(await page.locator("#chatbot-activity-results").textContent(),index?/Elutasítva/:/Saját bot.*Követés/);
  await page.getByRole("button",{name:"Szűrők törlése",exact:true}).click();assert.equal(await search.inputValue(),"");
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),true);
  assert.deepEqual(await page.evaluate(()=>window.healthCalls),[["/api/admin/chatbot/health","same-origin","no-store"]]);assert.deepEqual(errors,[]);
 }
 assert.doesNotMatch(await pages[1].locator("#chatbot-activity-timeline").textContent(),/Saját bot · aktivitási idővonal|Követés|SECRET_PEER/);
 await pages[0].evaluate(()=>document.dispatchEvent(new CustomEvent("chatbot-workspace-invalidated")));
 assert.equal(await pages[0].locator("#chatbot-activity-results").count(),0);assert.equal(await pages[1].locator("#chatbot-activity-results").count(),1);
 await pages[0].evaluate(()=>{document.dispatchEvent(new CustomEvent("chatbot-status"));document.querySelector("#chatbot-health button").dispatchEvent(new Event("click"));document.getElementById("managed-moderation-diagnostics-refresh").dispatchEvent(new Event("click"));});
 assert.equal(await pages[0].getByRole("button",{name:"Diagnosztika lekérése",exact:true}).isDisabled(),true);assert.equal(await pages[0].locator("#managed-moderation-diagnostics-refresh").isDisabled(),true);
 assert.deepEqual(await pages[0].evaluate(()=>window.healthCalls),[["/api/admin/chatbot/health","same-origin","no-store"]]);assert.equal(await pages[1].getByRole("button",{name:"Diagnosztika lekérése",exact:true}).isDisabled(),false);
});

test("native mobile Chromium support summary: two distinct shell modes, readonly copy, fallback selection and lifecycle",async t=>{
 const {chromium}=await import("playwright");const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const commonCss=await readFile(new URL("../../public/admin-chatbot.css",import.meta.url),"utf8");
 const bases=await Promise.all(["admin-integrations.css","assets/admin-tenant-home.css"].map(name=>readFile(new URL("../../public/"+name,import.meta.url),"utf8")));
 const pages=[];
 for(const tenant of [false,true]){
  const page=await browser.newPage({viewport:{width:375,height:720},isMobile:true,hasTouch:true});pages.push(page);const errors=[];page.on("pageerror",e=>errors.push(e.message));
  const snapshot={...mount(tenant).snapshot,liveProviderCheck:false,managed:{source:"stored_managed_setup",liveProviderCheck:false,reason:tenant?"not_registered":"tenant_scope_missing",secret:"RAW_DO_NOT_COPY"},connection:{chatScopesMissing:["user:read:chat","RAW_DO_NOT_COPY"],moderationScopesMissing:["moderator:manage:chat_messages"]},configuration:{draftRevision:77,activeRevision:76},ingress:{commandReceipts24h:75},readiness:"needs_consent"};
  await page.setContent(`<meta name="viewport" content="width=device-width,initial-scale=1"><style>${bases[Number(tenant)]}${commonCss}</style><main class="wrap"><section class="bot-panel" id="chatbot-health" ${tenant?"hidden":""}></section></main>`);
  await page.evaluate(snapshot=>{
   window.healthCalls=[];window.copied=[];window.rejectClipboard=false;
   Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async text=>{if(window.rejectClipboard)throw Error("PRIVATE_CLIPBOARD_ERROR");window.copied.push(text);}}});
   window.fetch=async(path,opt)=>{window.healthCalls.push([path,opt.credentials,opt.cache]);return {ok:true,status:200,json:async()=>({ok:true,data:snapshot})};};
  },snapshot);
  await page.addScriptTag({content:source});
  const field=page.getByRole("textbox",{name:"Redaktált támogatási összefoglaló"}),button=page.getByRole("button",{name:"Hibajelentés másolása"});
  const control=page.locator("#chatbot-health-support-summary"),copy=page.locator("#chatbot-health-support-copy");
  assert.equal(await control.inputValue(),"");assert.equal(await control.isDisabled(),true);assert.equal(await copy.isDisabled(),true);
  await page.getByRole("button",{name:"Diagnosztika lekérése",exact:true}).click();await field.waitFor();
  assert.equal(await field.evaluate(e=>e.readOnly),true);assert.equal(await field.isDisabled(),false);assert.equal(await button.isDisabled(),false);
  const value=await field.inputValue();assert.match(value,tenant?/Mode: managed only.*not_registered/s:/Mode: managed \+ private.*tenant_scope_missing/s);assert.match(value,/NOT a live Twitch\/provider check/);assert.doesNotMatch(value,/RAW_DO_NOT_COPY|DO_NOT_RENDER_SECRET/);
  if(tenant)assert.doesNotMatch(value,/user:read:chat|moderator:manage:chat_messages|Private activity|Private draft revision/);else assert.match(value,/user:read:chat/);
  assert.deepEqual(await page.evaluate(()=>window.copied),[]);await button.click();await page.getByText("A hibajelentés a vágólapra került.").waitFor();assert.deepEqual(await page.evaluate(()=>window.copied),[value]);
  await page.evaluate(()=>{window.rejectClipboard=true;});await button.click();await page.getByText(/A kijelölt szöveget kézzel másolhatod/).waitFor();
  assert.deepEqual(await control.evaluate(e=>[e.selectionStart,e.selectionEnd]),[0,value.length]);assert.equal(await control.evaluate(e=>e===document.activeElement),true);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),true);
  assert.deepEqual(await page.evaluate(()=>window.healthCalls),[["/api/admin/chatbot/health","same-origin","no-store"]]);assert.deepEqual(errors,[]);
 }
 await pages[0].evaluate(()=>{document.dispatchEvent(new CustomEvent("chatbot-workspace-invalidated"));document.getElementById("chatbot-health-support-copy").dispatchEvent(new Event("click"));document.dispatchEvent(new CustomEvent("chatbot-status"));});
 assert.equal(await pages[0].locator("#chatbot-health-support-summary").inputValue(),"");assert.equal(await pages[0].locator("#chatbot-health-support-copy").isDisabled(),true);
 assert.equal(await pages[0].evaluate(()=>window.copied.length),1);assert.equal(await pages[1].locator("#chatbot-health-support-copy").isDisabled(),false);assert.match(await pages[1].locator("#chatbot-health-support-summary").inputValue(),/Mode: managed only/);
});

test("native stream chat receipts are distinct, redacted and gated in both health shells",async()=>{
 const a=mount(false),b=mount(true);
 for(const [p,kind] of [[a,"stream_online"],[b,"stream_offline"]]){
  p.snapshot.managedTimeline={...managedSample([managedReceipt(kind,"sent",5,{nativeMessageId:"SECRET_NATIVE",nonce:"SECRET_NONCE"})]),streamsIncluded:true};
  await p.refresh.fire("click");
  const results=find(p.host,"chatbot-activity-results");
  assert.match(results.textContent,kind==="stream_online"?/Adásindítás · közös chat/:/Adásvége · közös chat/);
  assert.match(p.host.textContent,/Nem OBS-riasztások/);assert.doesNotMatch(p.host.textContent,/SECRET_NATIVE|SECRET_NONCE/);
  assert.ok(find(p.host,"chatbot-activity-kind").children.some(n=>n.value==="managed-"+kind));
  p.snapshot.managedTimeline.streamsIncluded=false;await p.refresh.fire("click");
  assert.doesNotMatch(results.textContent,/Adásindítás · közös chat|Adásvége · közös chat/);
  assert.match(p.host.textContent,/Nem állapítható meg/);
 }
});

test("P1.4 native stream chat timeline through full authenticated creator shells, theme, viewport and revoke",async t=>{
 const {chromium}=await import("playwright"),browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const assets=new URL("../../public/",import.meta.url);
 for(const primary of [true,false])for(const theme of ["dark","light"]){
  const name=(primary?"primary":"peer")+"-"+theme,origin="https://stream-receipt-"+name+".test",page=await browser.newPage({viewport:{width:390,height:900}}),errors=[],calls=[],writes=[];page.on("pageerror",e=>errors.push(e.message));
  const prefs={ownerUserId:"fixture-"+name,theme,experience:"advanced",focusModules:[],recentRoutes:[],revision:1},draft={prefix:"!",commands:[],timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}};
  let denied=false;const kind=primary?"stream_online":"stream_offline";
  const telemetry={source:"stored_site_telemetry",sampledAtMs:sampleAt,managedTimeline:{...managedSample([managedReceipt(kind,"sent",5,{nativeMessageId:"SECRET_NATIVE_"+name}),managedReceipt("command","sent",100)]),streamsIncluded:true}};
  await page.route("**/*",async r=>{const req=r.request(),url=new URL(req.url()),path=url.pathname;if(url.origin!==origin)return r.abort();
   if(path==="/api/auth/session")return r.fulfill({json:{ok:true,data:{authenticated:true,user:{id:prefs.ownerUserId,role:"admin"}}}});
   if(path==="/api/admin/ui-preferences")return r.fulfill({json:{ok:true,data:prefs}});
   if(path==="/api/admin/chatbot/status"){calls.push("status");return r.fulfill({json:{ok:true,data:{draftRevision:1,draft,activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[],tenantOAuthRedirectConfigured:false,managedPointsReadAvailable:false}}});}
   if(path==="/api/admin/chatbot/health"){assert.equal(req.method(),"GET");assert.equal(url.search,"");calls.push("health");return r.fulfill({status:denied?403:200,json:denied?{ok:false,error:{code:"SITE_ACCESS_DENIED"}}:{ok:true,data:telemetry}});}
   if(path.startsWith("/api/")){if(req.method()!=="GET")writes.push([req.method(),path]);return r.fulfill({status:503,json:{ok:false,error:"FIXTURE_ONLY"}});}
   const asset=path==="/admin/chatbot"?(primary?"admin-chatbot.html":"admin-tenant-chatbot.html"):path.slice(1);if(!/^(?:admin-[\w-]+\.(?:html|css|js)|assets\/[\w-]+\.(?:js|css))$/u.test(asset))return r.fulfill({status:404});let body;try{body=await readFile(new URL(asset,assets),"utf8");}catch{return r.fulfill({status:404});}if(asset==="admin-chatbot-health.js")assert.equal(url.search,"?v=18-stream-receipts");return r.fulfill({body,contentType:asset.endsWith(".html")?"text/html":asset.endsWith(".css")?"text/css":"text/javascript"});
  });
  await page.goto(origin+"/admin/chatbot");await page.waitForFunction(()=>!document.getElementById("save").disabled);await page.waitForFunction(theme=>document.documentElement.dataset.theme===theme,theme);await page.waitForLoadState("networkidle");await page.locator("#bot-health-tab").click();
  const refresh=page.getByRole("button",{name:"Diagnosztika lekérése",exact:true}),results=page.locator("#chatbot-activity-results");
  assert.deepEqual(calls,["status"]);await refresh.click();await results.waitFor();
  assert.match(await results.textContent(),primary?/Adásindítás · közös chat/:/Adásvége · közös chat/);assert.doesNotMatch(await results.textContent(),primary?/Adásvége · közös chat|SECRET_NATIVE/:/Adásindítás · közös chat|SECRET_NATIVE/);
  assert.match(await page.locator("#chatbot-activity-timeline").textContent(),/Nem OBS-riasztások/);
  await page.locator("#chatbot-activity-kind").selectOption("managed-"+kind);assert.equal(await page.locator("#chatbot-activity-count").textContent(),"1 / 2 nyugta a lekért mintából");
  for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),name+" "+width);assert.ok(await results.evaluate(e=>e.scrollWidth<=e.clientWidth+2));}
  assert.deepEqual(calls,["status","health"]);denied=true;await refresh.click();await page.waitForFunction(()=>!document.getElementById("chatbot-activity-results"));assert.ok(await refresh.isDisabled());assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
 }
});
