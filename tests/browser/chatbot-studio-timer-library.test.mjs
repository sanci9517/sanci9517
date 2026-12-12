import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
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
