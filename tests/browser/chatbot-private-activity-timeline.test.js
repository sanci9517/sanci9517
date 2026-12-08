import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {runInNewContext} from "node:vm";
const source=await readFile(new URL("../../public/admin-chatbot-health.js",import.meta.url),"utf8");
const sampleAt=Date.UTC(2026,11,8),day=86400000;
function mount(managedOnly){
 class Node{
  constructor(tag){this.tag=tag;this.text="";this.children=[];this.handlers=new Map();this.classList={add(){}};this.disabled=false;this.hidden=false;}
  set textContent(v){this.text=String(v);this.children=[]}
  get textContent(){return this.text+this.children.map(n=>n.textContent).join(" ")}
  get childElementCount(){return this.children.length}
  append(...nodes){this.children.push(...nodes)}
  replaceChildren(...nodes){this.text="";this.children=nodes}
  setAttribute(){} removeAttribute(){} after(){}
  addEventListener(name,fn){this.handlers.set(name,fn)}
  fire(name){return this.handlers.get(name)?.()}
 }
 const host=new Node("section");host.hidden=managedOnly;
 const events=new Map(),lifecycle=new Map(),calls=[];
 const snapshot={source:"stored_site_telemetry",sampledAtMs:sampleAt,
  privateTimeline:{source:"stored_private_activity_timeline",liveProviderCheck:false,historyCorrelated:false,windowMs:day,limit:20,code:"partial",available:["send","provider"],limited:true,events:[{kind:"send",code:"uncertain",atMs:sampleAt-1,finalizedAtMs:null,revision:1,detail:null},{kind:"provider",code:"received",atMs:sampleAt-2,finalizedAtMs:null,revision:5,detail:"channel.follow"}],raw:"DO_NOT_RENDER_SECRET"}};
 let hold=null,denied=false;
 const document={getElementById:id=>id==="chatbot-health"?host:null,createElement:tag=>new Node(tag),createTextNode:v=>{const n=new Node("text");n.textContent=v;return n},addEventListener:(name,fn)=>events.set(name,fn)};
 const fetch=async(path,opt)=>{calls.push(path);assert.equal(opt.credentials,"same-origin");assert.equal(opt.cache,"no-store");if(hold)await hold;return {ok:!denied,json:async()=>({ok:!denied,data:structuredClone(snapshot)})}};
 runInNewContext(source,{document,fetch,window:{addEventListener:(name,fn)=>lifecycle.set(name,fn)},Date});
 return {host,snapshot,calls,events,lifecycle,refresh:host.children.find(n=>n.tag==="button"),hold:p=>{hold=p},deny:()=>{denied=true}};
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
 a.deny();await a.refresh.fire("click");assert.match(a.host.textContent,/diagnosztika most nem érhető el/);assert.doesNotMatch(a.host.textContent,/Küldési nyugta · Bizonytalan/);
 assert.deepEqual(a.calls,Array(4).fill("/api/admin/chatbot/health"));assert.deepEqual(b.calls,["/api/admin/chatbot/health"]);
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
 await a.refresh.fire("click");const nextResults=control("results");a.lifecycle.get("pagehide")();assert.equal(nextResults.textContent,"");assert.equal(control("search"),null);assert.match(a.host.textContent,/új lekérést igényel/);
 // Re-request then access denial removes any previously rendered private receipts.
 await a.refresh.fire("click");a.deny();await a.refresh.fire("click");assert.equal(control("results"),null);assert.match(a.host.textContent,/diagnosztika most nem érhető el/);assert.doesNotMatch(a.host.textContent,/Küldési nyugta · Bizonytalan/);
 assert.equal(b.calls.length,1);
});

test("unified activity native mobile Chromium: labeled controls, local combined facets and two isolated shell projections",async t=>{
 const {chromium}=await import("playwright");const browser=await chromium.launch();t.after(()=>browser.close());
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
});
