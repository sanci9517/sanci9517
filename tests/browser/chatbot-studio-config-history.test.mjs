import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
const base=new URL("../../public/",import.meta.url);
const active={prefix:"!",commands:[{id:"one",trigger:"szia",template:"Aktív",enabled:true}],timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}};
const initial={...active,commands:[{...active.commands[0],template:"Mentett"}]};
async function launch(t,hasActive=true){
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:900}}),calls=[],errors=[];page.on("pageerror",error=>errors.push(error.message));let approve=false;page.on("dialog",d=>approve?d.accept():d.dismiss());
 const allowed=/^(admin-chatbot(?:-[\w-]+)?\.(?:html|css|js)|admin-integrations\.css|admin-stream-workspace\.css)$/;
 let draft=structuredClone(initial),revision=2,restored=false,deferred=null;
 await page.route("https://creator.test/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path.startsWith("/api/admin/chatbot/")){
   const action=path.split("/").at(-1);calls.push({action,body:route.request().postDataJSON()});
   if(action==="status")return route.fulfill({status:200,json:{ok:true,data:{draftRevision:revision,draft,activeRevision:hasActive?1:null,paused:false,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[]}}});
   if(action==="config-diff")return route.fulfill({status:200,json:{ok:true,data:{draftRevision:revision,activeRevision:hasActive?1:null,paused:false,available:hasActive,identical:restored,sections:hasActive?[{key:"commands",draftCount:1,activeCount:1,orderChanged:false,changes:restored?[]:[{id:"one",label:"szia",kind:"changed",fields:["template"]}]}]:[],settings:[]}}});
   if(action==="restore-active"){assert.deepEqual(route.request().postDataJSON(),{expectedDraftRevision:revision,expectedActiveRevision:1,confirm:true});if(deferred){deferred.started();await deferred.released;}draft=structuredClone(active);revision++;restored=true;return route.fulfill({status:200,json:{ok:true,data:{revision,activeRevision:1,draft}}});}
   return route.fulfill({status:500,json:{ok:false,error:"unexpected"}});
  }
  const file=path==="/admin/chatbot"?"admin-chatbot.html":path.slice(1);
  if(!allowed.test(file))return route.fulfill({status:404});
  return route.fulfill({status:200,body:await readFile(new URL(file,base),"utf8"),contentType:file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html"});
 });
 await page.goto("https://creator.test/admin/chatbot");await page.waitForFunction(()=>!document.getElementById("save").disabled);await page.locator("#bot-overview-tab").click();
 return {page,calls,errors,confirm(){approve=true;},defer(){let started,release;const sent=new Promise(r=>started=r),released=new Promise(r=>release=r);deferred={started,released};return {sent,release};}};
}
test("saved-active diff is user-requested, restore is confirm-gated and refreshes saved state without activation",async t=>{
 const {page,calls,errors,confirm}=await launch(t);const compare=page.locator("#bot-config-diff-load"),restore=page.locator("#bot-config-restore");
 assert.deepEqual(calls.map(x=>x.action),["status"]);assert.ok(await restore.isDisabled());
 await compare.click();await page.locator("#bot-config-compare-results").getByText("Módosított · szia").waitFor();assert.match(await page.locator("#bot-config-compare-results").textContent(),/Válasz/);assert.ok(await restore.isEnabled());
 await restore.click();assert.deepEqual(calls.map(x=>x.action),["status","config-diff"]);confirm();await restore.click();
 await page.waitForFunction(()=>document.querySelector("#bot-config-compare-status").textContent.includes("visszaállítva: 3"));await page.waitForFunction(()=>!document.getElementById("save").disabled);assert.equal(JSON.parse(await page.locator("#draft").inputValue()).commands[0].template,"Aktív");assert.match(await page.locator("#draft-indicator").textContent(),/Mentve/);assert.ok(await restore.isDisabled());
 await compare.click();await page.locator("#bot-config-compare-results").getByText("A két mentett konfiguráció tartalma azonos.").waitFor();assert.ok(await restore.isDisabled());assert.deepEqual(calls.map(x=>x.action),["status","config-diff","restore-active","status","config-diff"]);
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));}
 assert.deepEqual(errors,[]);
});
test("unsaved local draft blocks restore; edits made during confirmed restore survive reload",async t=>{
 const {page,calls,errors,confirm,defer}=await launch(t);const compare=page.locator("#bot-config-diff-load"),restore=page.locator("#bot-config-restore");
 await compare.click();await page.waitForFunction(()=>!document.getElementById("bot-config-restore").disabled);
 await page.locator("#draft").evaluate(el=>{el.value+=" ";el.dispatchEvent(new Event("input"));});assert.ok(await restore.isDisabled());assert.match(await page.locator("#bot-config-pending-note").textContent(),/Mentetlen/);
 await page.locator("#draft").evaluate(el=>{el.value=el.value.trimEnd();el.dispatchEvent(new Event("input"));});assert.ok(await restore.isEnabled());
 confirm();const pending=defer();await restore.click();await pending.sent;
 await page.locator("#draft").evaluate(el=>{const d=JSON.parse(el.value);d.commands[0].template="Közben szerkesztett";el.value=JSON.stringify(d,null,2);el.dispatchEvent(new Event("input"));});pending.release();
 await page.waitForFunction(()=>document.querySelector("#bot-config-compare-status").textContent.includes("közben szerkesztett"));await page.waitForFunction(()=>!document.getElementById("save").disabled);
 assert.equal(JSON.parse(await page.locator("#draft").inputValue()).commands[0].template,"Közben szerkesztett");assert.match(await page.locator("#draft-indicator").textContent(),/Nincs mentve/);assert.ok(await restore.isDisabled());assert.deepEqual(calls.map(x=>x.action),["status","config-diff","restore-active","status"]);assert.deepEqual(errors,[]);
});
test("no active snapshot clearly disables restore",async t=>{
 const {page,calls,errors}=await launch(t,false);await page.locator("#bot-config-diff-load").click();await page.getByText("Még nincs aktivált konfiguráció; nincs mit visszaállítani.").waitFor();assert.ok(await page.locator("#bot-config-restore").isDisabled());assert.deepEqual(calls.map(x=>x.action),["status","config-diff"]);assert.deepEqual(errors,[]);
});
