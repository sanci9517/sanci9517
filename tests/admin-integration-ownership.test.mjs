import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const ui=readFileSync(new URL("../public/admin-integrations.js",import.meta.url),"utf8");
const home=readFileSync(new URL("../public/admin-home.html",import.meta.url),"utf8");
const source=ui.slice(ui.indexOf("function renderProvider("),ui.indexOf("function renderAutoModReview"));
class Element {
 constructor(tag,cls,text){this.tag=tag;this.className=cls;this.textContent=text;this.childNodes=[];this.handlers={};}
 append(...nodes){this.childNodes.push(...nodes);}
 get lastChild(){return this.childNodes.at(-1);}
 setAttribute(){}
 addEventListener(event,handler){this.handlers[event]=handler;}
}
const flatten=node=>[node,...node.childNodes.flatMap(flatten)];
const identity={connected:true,account:{name:"Sanci"},scopes:["user:write:chat"],accessTokenExpiresAt:"2099-01-01"};
function render(isTwitchAdmin,provider="twitch",connection=identity,configured=true,schemaReady=true,youtubeReady=false){
 const calls=[];
 const ctx={isTwitchAdmin,document:{body:{dataset:{youtubeStudioReady:youtubeReady?"enabled":"disabled"}}},labels:{twitch:{name:"Twitch"},youtube:{name:"YouTube"},tiktok:{name:"TikTok"}},element:(...args)=>new Element(...args),escapeDate:()=>""};
 for(const [,name] of source.matchAll(/\b(renderTwitch\w+|renderAutoModReview)\(/g))ctx[name]=(...args)=>calls.push(name);
 const card=vm.runInNewContext(source+";renderProvider",ctx)(provider,configured,schemaReady,connection,["user:write:chat","channel:manage:broadcast"]);
 return {calls,nodes:flatten(card)};
}
test("connection owner has OAuth and validation/disconnect actions but never renders native Twitch modules",()=>{
 const {calls,nodes}=render(false);
 assert.deepEqual(calls,[]);
 assert.ok(nodes.some(n=>n.href==="/api/integrations/twitch/connect"));
 assert.ok(nodes.some(n=>n.href==="/admin/twitch"));
 assert.ok(nodes.some(n=>n.href==="/admin/chatbot"));
 assert.ok(nodes.some(n=>n.textContent==="Kapcsolat ellenőrzése"));
 assert.ok(nodes.some(n=>n.textContent==="Leválasztás"));
});
test("Twitch Management owns native modules without duplicate connection mutations",()=>{
 const {calls,nodes}=render(true);
 assert.ok(calls.includes("renderTwitchManagementTabs"));
 assert.ok(calls.includes("renderTwitchChatters"));
 assert.ok(calls.includes("renderTwitchBroadcast"));
 assert.ok(nodes.some(n=>n.href==="/admin/integrations?provider=twitch"));
 assert.ok(!nodes.some(n=>n.href==="/api/integrations/twitch/connect"||n.textContent==="Kapcsolat ellenőrzése"||n.textContent==="Leválasztás"));
});
test("expired or disconnected Twitch Management renders navigation only and never native actions",()=>{
 for(const conn of [{connected:false},{...identity,accessTokenExpiresAt:"2000-01-01"}]){
  const {calls,nodes}=render(true,"twitch",conn);
  assert.deepEqual(calls,["renderTwitchManagementTabs"]);
  assert.ok(nodes.some(n=>n.href==="/admin/integrations?provider=twitch"));
  assert.ok(!nodes.some(n=>n.href==="/api/integrations/twitch/connect"));
  assert.ok(render(false,"twitch",conn).nodes.some(n=>n.href==="/api/integrations/twitch/connect"));
 }
});
test("other providers remain connect-only and home links directly to the independent chatbot",()=>{
 assert.deepEqual(render(false,"youtube").calls,[]);
 assert.deepEqual(render(false,"tiktok").calls,[]);
 assert.match(home,/href="\/admin\/chatbot" data-nav-label="Chatbot Studio/);
});

test("YouTube management entry follows server readiness and connection state",()=>{
 const href="/admin/youtube";
 assert.ok(render(false,"youtube",identity,true,true,true).nodes.some(n=>n.href===href));
 assert.ok(!render(false,"youtube",identity,true,true,false).nodes.some(n=>n.href===href));
 assert.ok(!render(false,"youtube",{connected:false},true,true,true).nodes.some(n=>n.href===href));
});
