import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { runInNewContext } from "node:vm";
import * as starter from "../../public/admin-chatbot-presets.js";
import { execFileSync } from "node:child_process";
const base=new URL("../../public/",import.meta.url);
async function launch(t,existing=[]){
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:900}}),calls=[],errors=[];page.on("pageerror",error=>errors.push(error.message));
 const allowed=/^(admin-chatbot(?:-[\w-]+)?\.(?:html|css|js)|admin-integrations\.css|admin-stream-workspace\.css|assets\/admin-action-dialog\.css)$/;
 await page.route("https://creator.test/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path.startsWith("/api/admin/chatbot/")){
   calls.push(path.split("/").at(-1));
   if(path.endsWith("/status"))return route.fulfill({status:200,json:{ok:true,data:{draftRevision:1,draft:{prefix:"!",commands:[],timers:existing,moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}},activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[]}}});
   return route.fulfill({status:500,json:{ok:false,error:"unexpected"}});
  }
  const file=path==="/admin/chatbot"?"admin-chatbot.html":path.slice(1);
  if(!allowed.test(file))return route.fulfill({status:404});
  return route.fulfill({status:200,body:await readFile(new URL(file,base),"utf8"),contentType:file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html"});
 });
 await page.goto("https://creator.test/admin/chatbot");await page.waitForFunction(()=>!document.getElementById("save").disabled);await page.locator("#bot-timers-tab").click();
 return {page,calls,errors};
}
test("timer preset preview and cadence are editable draft-only; rotation, collision and stale preview are safe",async t=>{
 const {page,calls,errors}=await launch(t);const parse=async()=>JSON.parse(await page.locator("#draft").inputValue());
 await page.locator("#timer-preset-choice").selectOption("community");assert.equal(await page.locator("#timer-preset-minutes").inputValue(),"15");
 await page.locator("#timer-preset-minutes").selectOption("45");await page.locator("#timer-preset").click();assert.match(await page.locator("#timer-preset-status").textContent(),/30 szabad/);assert.equal(await page.locator(".timer-preset-results li").count(),3);assert.equal((await parse()).timers.length,0);
 await page.locator("#timer-preset-apply").click();let d=await parse();assert.equal(d.timers.length,1);const timer=d.timers[0];assert.equal(timer.enabled,false);assert.equal(timer.schedule.intervalSeconds,2700);assert.equal(timer.livePolicy,"live-only");assert.deepEqual(timer.activity,{windowSeconds:300,minMessages:6,minContributors:2});assert.equal(timer.rotation.mode,"sequential");assert.equal(timer.rotation.items.length,3);assert.equal(new Set(timer.rotation.items.map(x=>x.id)).size,3);
 assert.equal(await page.locator("#timer-list details[open]").count(),1);await page.locator("#timer-preset").click();assert.match(await page.locator("#timer-preset-status").textContent(),/Ütközés/);assert.ok(await page.locator("#timer-preset-apply").isDisabled());
 await page.locator("#timer-preset-choice").selectOption("rules");await page.locator("#timer-preset").click();await page.locator("#timer-add").click();await page.locator("#timer-create-form [name=message]").fill("Időzítő próba");await page.locator("#timer-create-submit").click();assert.ok(await page.locator("#timer-preset-apply").isDisabled());assert.match(await page.locator("#timer-preset-status").textContent(),/új előnézetet/);
 await page.locator("#timer-preset").click();await page.locator("#timer-preset-minutes").selectOption("30");assert.ok(await page.locator("#timer-preset-apply").isDisabled());assert.equal((await parse()).timers.length,2);
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));}
 assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});
test("timer preset library reports a full draft without mutating existing timers",async t=>{
 const existing=Array.from({length:30},(_,i)=>({id:"timer"+i,revision:1,enabled:false,timezone:"Europe/Budapest",schedule:{kind:"interval",anchorAt:Date.now(),intervalSeconds:600},startAt:null,endAt:null,livePolicy:"live-only",channelId:null,gameIds:[],quietHours:null,activity:null,cooldownSeconds:60,maxLatenessSeconds:180,priority:0,rotation:{mode:"sequential",items:[{id:"item"+i,kind:"text",value:"Meglévő "+i,weight:1}]}}));
 const {page,calls,errors}=await launch(t,existing);
 assert.ok(await page.locator("#timer-add").isDisabled());await page.locator("#timer-preset").click();assert.match(await page.locator("#timer-preset-status").textContent(),/30 időzítős korlát/);assert.ok(await page.locator("#timer-preset-apply").isDisabled());assert.deepEqual(JSON.parse(await page.locator("#draft").inputValue()).timers,existing);assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});

test("timer dialog dismisses without mutation and adds a real disabled timer after validation",async t=>{
 const {page,calls,errors}=await launch(t);const parse=async()=>JSON.parse(await page.locator("#draft").inputValue());
 await page.locator("#timer-add").click();
 const field=page.locator("#timer-create-form [name=message]");
 await field.fill("eldobandó");
 await page.keyboard.press("Escape");
 await page.waitForFunction(()=>document.activeElement?.id==="timer-add");
 assert.deepEqual((await parse()).timers,[]);
 await page.locator("#timer-add").click();
 assert.equal(await field.inputValue(),"");
 for(const width of [320,390,1366]){
  await page.setViewportSize({width,height:900});
  const box=await page.locator("#timer-dialog").boundingBox();assert.ok(Math.abs(box.x+box.width/2-width/2)<2);
 }
 await field.fill("/ban");await page.locator("#timer-create-submit").click();
 assert.match(await page.locator("#timer-create-error").textContent(),/perjeles/);
 await field.fill("Következő kör hamarosan");await page.locator("#timer-create-form [name=minutes]").fill("17");
 await page.locator("#timer-create-form [name=policy]").selectOption("always");
 await page.locator("#timer-create-submit").click();
 assert.equal(await page.locator("#timer-draft-count").textContent(),"Piszkozat: 1 időzítő, ebből 0 engedélyezett.");
 assert.ok(await page.locator("#timer-list").evaluate(list=>Boolean(list.compareDocumentPosition(document.getElementById("timer-library")) & Node.DOCUMENT_POSITION_FOLLOWING)));
 const help=page.getByText("Időzítési feltételek",{exact:true});
 await help.focus();
 await page.keyboard.press("Enter");
 assert.ok(await help.evaluate(summary=>summary.parentElement.open));
 const [item]=(await parse()).timers;
 assert.equal(item.enabled,false);assert.equal(item.schedule.intervalSeconds,1020);
 assert.equal(item.livePolicy,"always");assert.equal(item.rotation.items[0].value,"Következő kör hamarosan");
 assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});

const emptyDraft=()=>({prefix:"!",commands:[],timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}});
const repo=new URL("../../",import.meta.url);
function compileTimerDraft(draft){
 const source="import {compileDraft,syntheticIdentity} from './src/core/chatbot-workspace.ts';const raw=await Array.fromAsync(process.stdin);const d=JSON.parse(raw.join(''));process.stdout.write(JSON.stringify(compileDraft(d,syntheticIdentity('site-default'),2)));";
 return JSON.parse(execFileSync(process.execPath,["--experimental-loader","./tests/ts-extension-loader.mjs","--input-type=module","-e",source],{cwd:repo,input:JSON.stringify(draft),stdio:["pipe","pipe","pipe"]}));
}
test("P2.1 shared timer preset factory uses exact compiler-valid disabled batch, atomic collisions and UTF8 capacity",async()=>{
 const win={};runInNewContext(await readFile(new URL("admin-chatbot-timer-authoring.js",base),"utf8"),{window:win,TextEncoder,structuredClone,Date,Intl});
 const api=win.ChatbotTimerAuthoring,d=emptyDraft(),at=Date.UTC(2026,11,29),before=JSON.stringify(d);let n=0,id=()=> "preset-id-"+ ++n;
 const pack=api.previewPresets(d,{id:"session",minutes:null},1,at,id);assert.equal(pack.ok,true);assert.equal(pack.timers.length,4);assert.deepEqual(Array.from(pack.timers,t=>t.schedule.intervalSeconds),[600,1200,900,1800]);assert.ok(pack.timers.every(t=>!t.enabled&&t.livePolicy==="live-only"&&t.timezone==="Europe/Budapest"&&t.schedule.anchorAt===at&&api.canEdit(t)));assert.equal(new Set(pack.timers.flatMap(t=>[t.id,...t.rotation.items.map(i=>i.id)])).size,10);assert.equal(JSON.stringify(d),before);assert.equal(compileTimerDraft(pack.next).ok,true);
 const combined=api.previewSession(d,"en",1,at,starter,id);assert.ok(combined.ok,combined.message);assert.equal(combined.commands.length,5);assert.equal(combined.timers.length,4);assert.ok(combined.commands.every(c=>!c.enabled&&c.locale==="en"));assert.equal(compileTimerDraft(combined.next).ok,true);assert.equal(JSON.stringify(d),before);
 const blocked=api.previewSession({...d,commands:[{id:"own",trigger:"kozosseg",template:"own"}]},"hu",1,at,starter,id);assert.equal(blocked.ok,false);assert.equal(blocked.next,undefined);assert.equal(api.previewSession(pack.next,"hu",1,at,starter,id).ok,false);
 const single=api.previewPresets(d,{id:"community",minutes:45},1,at,id);assert.equal(single.ok,true);assert.equal(single.timers[0].schedule.intervalSeconds,2700);assert.equal(single.timers[0].rotation.items.length,3);
 assert.equal(api.previewPresets(pack.next,{id:"session",minutes:null},1,at,id).ok,false);
 const collision=structuredClone(d);collision.timers=[structuredClone(pack.timers[0])];collision.timers[0].rotation.items[0].value=collision.timers[0].rotation.items[0].value.toUpperCase()+"  ";assert.match(api.previewPresets(collision,{id:"session",minutes:null},1,at,id).message,/Ütközés/);
 const capped=structuredClone(d);capped.timers=Array.from({length:28},(_,i)=>({...structuredClone(pack.timers[0]),id:"old-"+i,rotation:{mode:"sequential",items:[{id:"old-item-"+i,kind:"text",value:"Meglévő "+i,weight:1}]}}));assert.match(api.previewPresets(capped,{id:"session",minutes:null},1,at,id).message,/30 időzítős/);
 const big={...emptyDraft(),commands:[{id:"large",template:"😀".repeat(16500)}]};assert.match(api.previewPresets(big,{id:"rules",minutes:20},1,at,id).message,/méretkorlát/);
 const dangling={...emptyDraft(),flows:[{trigger:{reference:"existing-reference"}}]};assert.match(api.previewPresets(dangling,{id:"rules",minutes:20},1,at,()=> "existing-reference").message,/azonosító ütközik/);
 assert.equal(api.previewPresets(d,{id:"rules",minutes:999},1,at,id).ok,false);assert.equal(api.previewPresets(d,{id:"session",minutes:30},1,at,id).ok,false);assert.equal(api.previewPresets(d,{id:"session",minutes:null},2147483647,at,id).ok,false);
});
test("P2.1 full actual creator shells: shared timer and session presets, exact local draft and compiler, themes and stale guards",async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const colors=new Map();
 for(const primary of [true,false])for(const theme of ["dark","light"]){
  const name=(primary?"primary":"peer")+"-"+theme,origin="https://timer-presets-"+name+".test",page=await browser.newPage({viewport:{width:390,height:900}}),errors=[],calls=[],writes=[];page.on("pageerror",e=>errors.push(e.message));
  const prefs={ownerUserId:"fixture-"+name,theme,experience:"advanced",focusModules:[],recentRoutes:[],revision:1},draft=emptyDraft();draft.commands=[{id:"own-command",trigger:"own",enabled:false,template:"Saját "+name}];
  await page.route("**/*",async r=>{const req=r.request(),url=new URL(req.url()),path=url.pathname;if(url.origin!==origin)return r.abort();
   if(path==="/api/auth/session")return r.fulfill({json:{ok:true,data:{authenticated:true,user:{id:prefs.ownerUserId,role:"admin"}}}});
   if(path==="/api/admin/ui-preferences")return r.fulfill({json:{ok:true,data:prefs}});
   if(path==="/api/admin/chatbot/status"){calls.push("status");return r.fulfill({json:{ok:true,data:{draftRevision:1,draft,activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[],tenantOAuthRedirectConfigured:false,managedPointsReadAvailable:false}}});}
   if(path.startsWith("/api/")){if(req.method()!=="GET")writes.push([req.method(),path]);return r.fulfill({status:503,json:{ok:false,error:"FIXTURE_ONLY"}});}
   const asset=path==="/admin/chatbot"?(primary?"admin-chatbot.html":"admin-tenant-chatbot.html"):path.slice(1);if(!/^(?:admin-[\w-]+\.(?:html|css|js)|assets\/[\w-]+\.(?:js|css))$/u.test(asset))return r.fulfill({status:404});let body;try{body=await readFile(new URL(asset,base),"utf8");}catch{return r.fulfill({status:404});}if(asset==="admin-chatbot-timer-authoring.js")assert.equal(url.search,"?v=3-session");if(asset==="admin-chatbot.css")assert.equal(url.search,"?v=31-timer-presets");return r.fulfill({body,contentType:asset.endsWith(".html")?"text/html":asset.endsWith(".css")?"text/css":"text/javascript"});
  });
  await page.goto(origin+"/admin/chatbot");await page.waitForFunction(()=>!document.getElementById("save").disabled);await page.waitForFunction(theme=>document.documentElement.dataset.theme===theme,theme);await page.waitForLoadState("networkidle");await page.locator("#bot-timers-tab").click();
  const library=page.locator("#timer-library"),choice=library.locator("#timer-preset-choice"),preview=library.locator("#timer-preset"),apply=library.locator("#timer-preset-apply"),status=library.locator("#timer-preset-status"),editor=page.locator("#draft");const original=JSON.parse(await editor.inputValue());assert.equal(await apply.isDisabled(),true);
  colors.set(name,await library.evaluate(e=>getComputedStyle(e).backgroundColor));
  await choice.selectOption("session");assert.equal(await library.locator("#timer-preset-minutes").isDisabled(),true);await preview.click();assert.equal(await library.locator(".timer-preset-results .bot-card").count(),4);assert.equal(JSON.parse(await editor.inputValue()).timers.length,0);
  await apply.click();const next=JSON.parse(await editor.inputValue());assert.equal(next.timers.length,4);assert.ok(next.timers.every(t=>!t.enabled));assert.deepEqual(next.commands,original.commands);assert.deepEqual(next.flows,original.flows);assert.equal(compileTimerDraft(next).ok,true);
  await preview.click();assert.match(await status.textContent(),/Ütközés/);assert.ok(await apply.isDisabled());
  // A noncolliding new draft is used only for the expiry/revocation test.
  await editor.evaluate((e,value)=>{e.value=JSON.stringify(value);e.dispatchEvent(new Event("input",{bubbles:true}));},original);
  if(!primary){const invalid=structuredClone(original);invalid.commands.push({...invalid.commands[0],id:"duplicate-id"});await editor.evaluate((e,value)=>{e.value=JSON.stringify(value);e.dispatchEvent(new Event("input",{bubbles:true}));},invalid);await choice.selectOption("session-combined");assert.ok(await preview.isDisabled());assert.match(await status.textContent(),/parancslista nem ellenőrizhető/);await choice.selectOption("rules");assert.ok(await preview.isEnabled());await editor.evaluate((e,value)=>{e.value=JSON.stringify(value);e.dispatchEvent(new Event("input",{bubbles:true}));},original);}
  await choice.selectOption("session-combined");await library.locator("#timer-preset-locale").selectOption("en");await preview.click();await apply.waitFor({state:"visible"});await page.waitForFunction(()=>!document.getElementById("timer-preset-apply").disabled);assert.equal(await library.locator(".timer-preset-results .bot-card").count(),9);assert.match(await library.locator(".timer-preset-results").textContent(),/Alias: !menetrend/);assert.match(await library.locator(".timer-preset-results").textContent(),/15 mp \/ 30 mp · ingyenes/);assert.deepEqual(JSON.parse(await editor.inputValue()),original);await apply.click();const combined=JSON.parse(await editor.inputValue());assert.equal(combined.commands.length,original.commands.length+5);assert.equal(combined.timers.length,4);assert.ok(combined.commands.slice(original.commands.length).every(c=>!c.enabled&&c.locale==="en"));assert.equal(compileTimerDraft(combined).ok,true);
  await preview.click();await page.waitForFunction(()=>document.getElementById("timer-preset-status").textContent.includes("Ütközés"));assert.ok(await apply.isDisabled());await editor.evaluate((e,value)=>{e.value=JSON.stringify(value);e.dispatchEvent(new Event("input",{bubbles:true}));},original);
  await choice.selectOption("session-combined");await page.clock.install();await preview.click();await page.waitForFunction(()=>!document.getElementById("timer-preset-apply").disabled);assert.ok(await apply.isEnabled());
  for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),name+" "+width);assert.ok(await library.evaluate(e=>e.scrollWidth<=e.clientWidth+2));}
  await page.clock.fastForward(61000);assert.ok(await apply.isDisabled());assert.match(await status.textContent(),/lejárt/);
  await preview.click();await page.waitForFunction(()=>!document.getElementById("timer-preset-apply").disabled);assert.ok(await apply.isEnabled());await page.locator("#bot-commands-tab").click();await page.locator("#bot-timers-tab").click();assert.ok(await apply.isDisabled());
  await preview.click();await page.evaluate(()=>document.dispatchEvent(new CustomEvent("chatbot-workspace-invalidated")));assert.ok(await apply.isDisabled());assert.ok(await preview.isDisabled());assert.deepEqual(JSON.parse(await editor.inputValue()).timers,[]);assert.deepEqual(calls,["status"]);assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);
 }
 assert.notEqual(colors.get("primary-dark"),colors.get("primary-light"));assert.notEqual(colors.get("peer-dark"),colors.get("peer-light"));
});
