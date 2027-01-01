import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { previewTwitchStarter } from "../../public/admin-chatbot-presets.js";
const base=new URL("../../public/",import.meta.url);
const fixture=()=>({
 draftRevision:1,draft:{prefix:"?",commands:[{id:"existing",trigger:"myhello",aliases:["?SZIA"],template:"Original",enabled:true}],timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}},
 activeRevision:null,paused:true,broadcaster:{id:"100",login:"creator",status:"connected"},bot:null,subscription:null,connectionAvailable:true,inboxConfigured:true,activationAvailable:false,overlay:null,metrics:[],timerStates:[],
 managedBot:{mode:"managed",code:"verification_required",active:false,verification:"not_checked"}
});
test("starter catalog preserves exact nested command routes and fails closed on a root collision",()=>{
 const draft={prefix:"!",commands:[{id:"parent",trigger:"info set",aliases:[],template:"Parent",enabled:false},{id:"nested",trigger:"info set rules",aliases:[],template:"Nested",enabled:false}],timers:[],flows:[]};
 const preview=previewTwitchStarter(draft,{pack:"basic"});assert.equal(preview.ok,true);assert.equal(preview.ready,5);
 for(const commands of [[...draft.commands,{id:"root",trigger:"info",aliases:[],template:"Root"}],[{id:"root",trigger:"info",aliases:[],template:"Root"},...draft.commands]])assert.equal(previewTwitchStarter({...draft,commands},{pack:"basic"}).ok,false);
 assert.equal(previewTwitchStarter({...draft,commands:[{...draft.commands[1],trigger:"info set rules too deep"}]},{pack:"basic"}).ok,false);
});
async function launch(t,initial=fixture()){
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:900}}),calls=[],errors=[];page.on("pageerror",error=>errors.push(error.message));
 const allowed=/^(admin-chatbot(?:-[\w-]+)?\.(?:html|css|js)|admin-integrations\.css|admin-stream-workspace\.css)$/;
 await page.route("https://creator.test/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path.startsWith("/api/admin/chatbot/")){
   const action=path.split("/").at(-1);calls.push({action,method:route.request().method(),body:route.request().postDataJSON()});
   if(action==="status")return route.fulfill({status:200,json:{ok:true,data:initial}});
   if(action==="managed-bot-verify")return route.fulfill({status:200,json:{ok:true,data:{mode:"managed",code:"grants_verified",active:false,verification:"live_provider",secret:"NEVER_EXPOSE_THIS"}}});
   return route.fulfill({status:500,json:{ok:false,error:"unexpected"}});
  }
  const file=path==="/admin/chatbot"?"admin-chatbot.html":path.slice(1);
  if(!allowed.test(file))return route.fulfill({status:404});
  return route.fulfill({status:200,body:await readFile(new URL(file,base),"utf8"),contentType:file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html"});
 });
 await page.goto("https://creator.test/admin/chatbot");
 await page.locator("#bot-overview-tab").click();
 await page.waitForFunction(()=>!document.getElementById("save").disabled);
 return {page,calls,errors};
}
test("setup checklist uses local task navigation and managed verification is explicit and nonactivating",async t=>{
 const {page,calls,errors}=await launch(t);let confirm=false;page.on("dialog",d=>confirm?d.accept():d.dismiss());
 assert.equal(await page.locator("#bot-private-setup").getAttribute("open"),null);
 assert.match(await page.locator("#bot-managed-readiness").innerText(),/Nem kell külön Twitch-fiókot regisztrálnod/);
 assert.equal(await page.locator(".beginner-step a").count(),0,"cross-module navigation stays in the shared admin menu");
 assert.match(await page.locator("#bot-setup-checks").textContent(),/Teendő · Botfiók/);
 assert.equal(await page.locator("#bot-managed-verify").count(),1);
 await page.locator("#bot-managed-verify").click();assert.equal(calls.length,1);
 confirm=true;await page.locator("#bot-managed-verify").click();
 await page.locator("#bot-managed-readiness").getByText("A Twitch engedélyei ellenőrizve. Ez önmagában nem aktiválja a központi botot.").waitFor();
 assert.deepEqual(calls.map(x=>x.action),["status","managed-bot-verify"]);
 assert.deepEqual(calls[1].body,{confirm:true});
 assert.ok(await page.locator("#activate").isDisabled());
 assert.equal(await page.getByText("NEVER_EXPOSE_THIS").count(),0);
 await page.locator("#bot-private-setup > summary").click();
 await page.locator("#bot-setup-checks").getByRole("button",{name:"Diagnosztika"}).click();
 assert.equal(await page.locator("#bot-health-tab").getAttribute("aria-selected"),"true");
 assert.deepEqual(errors,[]);
});
test("starter kits preview actual prefix, preserve aliases, support selection, reject stale preview and never write remotely",async t=>{
 const {page,calls,errors}=await launch(t);
 const saved=async()=>JSON.parse(await page.locator("#draft").inputValue());
 await page.locator("#bot-commands-tab").click();await page.locator("#bot-kit-select").selectOption("complete");await page.locator("#bot-kit-preview").click();
 const greeting=page.getByRole("checkbox",{name:"Köszönés · ?szia"});assert.ok(await greeting.isDisabled());
 assert.match(await page.locator("#bot-kit-status").textContent(),/8 kijelölve/);
 await page.getByRole("checkbox",{name:"Weboldal · ?web"}).uncheck();await page.locator("#bot-kit-apply").click();
 let d=await saved();assert.equal(d.commands.length,8);assert.deepEqual(d.commands[0],fixture().draft.commands[0]);assert.ok(d.commands.slice(1).every(c=>!c.enabled));assert.equal(d.commands.find(c=>c.trigger==="uptime").template,"Az adás hossza: {{stream.uptime_human}}.");assert.equal(d.commands.find(c=>c.trigger==="menetrend").template,"Következő tervezett adás: {{schedule.next}}");assert.equal(d.commands.find(c=>c.trigger==="valassz").template,"A választásom: {{random.choice}}");assert.equal(d.commands.find(c=>c.trigger==="kocka").template,"A dobás eredménye: {{random.dice}}");assert.ok(!d.commands.some(c=>c.trigger==="web"));
 await page.locator("#bot-kit-preview").click();assert.match(await page.locator("#bot-kit-status").textContent(),/1 kijelölve/);
 await page.locator("#add").click();await page.locator("#new-command-trigger").fill("qa-kit");await page.locator("#new-command-template").fill("Próba");await page.locator(".v3-command-extra-actions summary").click();await page.locator("#new-command-stage").click();assert.ok(await page.locator("#bot-kit-apply").isDisabled());assert.match(await page.locator("#bot-kit-status").textContent(),/új előnézetet/);
 await page.locator("#bot-kit-preview").click();await page.locator("#bot-kit-apply").click();await page.locator("#bot-kit-preview").click();assert.ok(await page.locator("#bot-kit-apply").isDisabled());
 assert.equal((await saved()).commands.filter(c=>c.trigger==="web").length,1);
 assert.deepEqual(calls.map(x=>x.action),["status"]);
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));}
 await page.locator("#bot-overview-tab").click();for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));}
 assert.deepEqual(errors,[]);
});
test("managed channel consent remains discoverable while the runtime is disabled",async t=>{
 const data=fixture();data.managedBot={mode:"managed",code:"disabled",active:false,verification:"not_checked"};
 const {page,calls}=await launch(t,data);
 assert.equal(await page.locator("#bot-managed-readiness").getByRole("link",{name:"Chatbot csatornaengedély megadása"}).count(),0,"cross-module navigation stays in the shared admin menu");
 assert.deepEqual(calls.map(x=>x.action),["status"]);
});

test("managed status is primary, distinguishes stale draft and displays actionable exact compatibility blockers",async t=>{
 const {page,calls,errors}=await launch(t);
 const emit=(name,detail)=>page.evaluate(([name,detail])=>document.dispatchEvent(new CustomEvent(name,{detail})),[name,detail]);
 await emit("managed-registration-state",{phase:"verified",code:"provider_enabled",available:true});
 await emit("managed-moderator-state",{code:"moderator_verified",verified:true,available:true});
 await emit("managed-command-state",{available:true,active:true,status:"active",activationVersion:1,activeRevision:1,draftRevision:1,paused:false,code:"active",eligibilityCode:"already_active",issues:[]});
 assert.match(await page.locator("#managed-overview-headline").textContent(),/mentett parancskiadása engedélyezve/);
 assert.equal(await page.locator("#bot-private-setup").getAttribute("open"),null);
 assert.match(await page.locator(".managed-overview-grid").textContent(),/Twitch igazolta/);
 assert.equal(await page.locator("#bot-managed-verify").count(),0);
 await emit("managed-command-state",{available:true,active:true,status:"active",activationVersion:1,activeRevision:1,draftRevision:1,paused:false,code:"active",eligibilityCode:"unsupported_draft",issues:[{kind:"command",id:"existing",reasons:["points_cost","unsupported_variable","community_queue_not_ready"]},{kind:"configuration",reasons:["loyalty_not_ready"]}]});
 await page.locator(".managed-overview-grid").getByRole("link",{name:"Kiadási akadályok"}).click();
 const pane=page.locator("#managed-draft-compatibility");await pane.waitFor({state:"visible"});
 assert.match(await pane.textContent(),/\?myhello/);assert.match(await pane.textContent(),/Pontköltség még nem támogatott/);assert.match(await pane.textContent(),/igazolt fordulóval és külön engedélyezett üzemeltetői kapuval/);assert.match(await pane.textContent(),/pontszerzési szolgáltatása még nem elérhető/);assert.equal(await pane.locator("li").last().getByRole("link",{name:"Szerkesztés"}).getAttribute("href"),"#bot-points");
 await page.locator("#draft").evaluate(el=>{el.value+=" ";el.dispatchEvent(new Event("input"));});
 assert.match(await pane.textContent(),/Mentsd a piszkozatot/);
 assert.equal(await pane.locator("li").count(),0);
 await page.locator("#bot-overview-tab").click();await emit("managed-command-state",{available:false,active:false});
 assert.doesNotMatch(await page.locator("#managed-overview-headline").textContent(),/engedélyezve/);
 assert.deepEqual(calls.map(x=>x.action),["status"]);assert.deepEqual(errors,[]);
});
