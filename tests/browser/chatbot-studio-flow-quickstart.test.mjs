import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";
const base=new URL("../../public/",import.meta.url),repo=new URL("../../",import.meta.url);
function compile(draft){
 const source="import {compileDraft,syntheticIdentity} from './src/core/chatbot-workspace.ts';const raw=await Array.fromAsync(process.stdin);const d=JSON.parse(raw.join(''));process.stdout.write(JSON.stringify(compileDraft(d,syntheticIdentity('site-default'),2)));";
 return JSON.parse(execFileSync(process.execPath,["--experimental-loader","./tests/ts-extension-loader.mjs","--input-type=module","-e",source],{cwd:repo,input:JSON.stringify(draft),stdio:["pipe","pipe","pipe"]}));
}
async function launch(t,existing=[]){
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:900}}),calls=[],errors=[];page.on("pageerror",error=>errors.push(error.message));
 const allowed=/^(admin-chatbot(?:-[\w-]+)?\.(?:html|css|js)|admin-integrations\.css|admin-stream-workspace\.css)$/;
 await page.route("https://creator.test/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path.startsWith("/api/admin/chatbot/")){
   calls.push(path.split("/").at(-1));
   if(path.endsWith("/status"))return route.fulfill({status:200,json:{ok:true,data:{draftRevision:1,draft:{prefix:"!",commands:[],timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:existing,loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}},activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[]}}});
   return route.fulfill({status:500,json:{ok:false,error:"unexpected"}});
  }
  const file=path==="/admin/chatbot"?"admin-chatbot.html":path.slice(1);
  if(!allowed.test(file))return route.fulfill({status:404});
  return route.fulfill({status:200,body:await readFile(new URL(file,base),"utf8"),contentType:file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html"});
 });
 await page.goto("https://creator.test/admin/chatbot");await page.waitForFunction(()=>!document.getElementById("save").disabled);await page.locator("#bot-automation-tab").click();
 return {page,calls,errors};
}
test("flow quick start validates literal keywords and event responses, previews draft-only, prevents overlaps and compiles server-side",async t=>{
 const {page,calls,errors}=await launch(t);const parse=async()=>JSON.parse(await page.locator("#draft").inputValue());
 const quick=page.locator("#cb-flow-quick-start");
 await quick.locator("#cb-flow-quick-keyword").fill("több szó");await quick.locator("#cb-flow-quick-preview").click();assert.match(await quick.locator("#cb-flow-quick-status").textContent(),/teljes szó/);assert.ok(await quick.locator("#cb-flow-quick-apply").isDisabled());
 await quick.locator("#cb-flow-quick-keyword").fill("ÁRVÍZ");await quick.locator("#cb-flow-quick-text").fill("/ban valaki");await quick.locator("#cb-flow-quick-preview").click();assert.ok(await quick.locator("#cb-flow-quick-apply").isDisabled());
 await quick.locator("#cb-flow-quick-text").fill("Szia {{user.display_name}}");await quick.locator("#cb-flow-quick-preview").click();assert.match(await quick.locator("#cb-flow-quick-status").textContent(),/változója/);
 await quick.locator("#cb-flow-quick-text").fill("Hasznos szabály az árvízhez.");await quick.locator("#cb-flow-quick-preview").click();assert.equal((await parse()).flows.length,0);assert.match(await quick.locator(".cb-flow-quick-results").textContent(),/árvíz/);
 await quick.locator("#cb-flow-quick-text").fill("Új válasz.");assert.ok(await quick.locator("#cb-flow-quick-apply").isDisabled());
 await quick.locator("#cb-flow-quick-preview").click();await quick.locator("#cb-flow-quick-apply").click();const first=(await parse()).flows[0];assert.equal(first.enabled,false);assert.deepEqual(first.trigger,{kind:"chat.keyword",reference:"árvíz"});assert.equal(first.nodes[0].action.text,"Új válasz.");
 await quick.locator("#cb-flow-quick-keyword").fill("A\u0301rvíz");await quick.locator("#cb-flow-quick-preview").click();assert.match(await quick.locator("#cb-flow-quick-status").textContent(),/Ütközés/);
 for(const id of ["follow-thanks","sub-thanks","raid-welcome","stream-online"]){await quick.locator("#cb-flow-quick-template").selectOption(id);await quick.locator("#cb-flow-quick-preview").click();assert.ok(await quick.locator("#cb-flow-quick-apply").isEnabled());await quick.locator("#cb-flow-quick-apply").click();}
 const d=await parse();assert.equal(d.flows.length,5);assert.ok(d.flows.every(f=>!f.enabled));const raid=d.flows.find(f=>f.trigger.kind==="channel.raid");assert.equal(raid.nodes.length,2);assert.equal(raid.edges[0].when,"success");assert.equal(raid.nodes[1].action.event,"raid");assert.equal(compile(d).ok,true);
 const enabled=structuredClone(d);enabled.flows.forEach(f=>f.enabled=true);assert.equal(compile(enabled).ok,true);
 await quick.locator("#cb-flow-quick-preview").click();assert.match(await quick.locator("#cb-flow-quick-status").textContent(),/Ütközés/);
 // Preview is invalidated even if JSON is edited without leaving this tab.
 await quick.locator("#cb-flow-quick-template").selectOption("keyword-rules");await quick.locator("#cb-flow-quick-keyword").fill("második");await quick.locator("#cb-flow-quick-preview").click();await page.locator("#draft").evaluate(el=>{el.value+=" ";el.dispatchEvent(new Event("input"));});assert.ok(await quick.locator("#cb-flow-quick-apply").isDisabled());
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));}
 await quick.getByRole("button",{name:"Twitch-eseménykapcsolatok"}).click();assert.equal(await page.locator("#bot-events-tab").getAttribute("aria-selected"),"true");assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});
test("flow quick start reports capacity and does not replace existing flows",async t=>{
 const existing=Array.from({length:20},(_,i)=>({schemaVersion:1,id:"flow"+i,enabled:false,trigger:{kind:"chat.keyword",reference:"keyword"+i},entry:"node"+i,nodes:[{id:"node"+i,kind:"stop"}],edges:[]}));
 const {page,calls,errors}=await launch(t,existing);await page.locator("#cb-flow-quick-preview").click();assert.match(await page.locator("#cb-flow-quick-status").textContent(),/20 folyamat korlátját/);assert.ok(await page.locator("#cb-flow-quick-apply").isDisabled());assert.deepEqual(JSON.parse(await page.locator("#draft").inputValue()).flows,existing);assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});
