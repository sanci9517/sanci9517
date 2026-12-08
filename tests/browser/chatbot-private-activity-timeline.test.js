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
 return {host,snapshot,calls,events,refresh:host.children.find(n=>n.tag==="button"),hold:p=>{hold=p},deny:()=>{denied=true}};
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
