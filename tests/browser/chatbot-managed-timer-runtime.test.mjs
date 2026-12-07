import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chromium} from "playwright";
const base=new URL("../../public/",import.meta.url),endpoint="/api/admin/chatbot/managed-timer-runtime";
test("separately confirmed managed timer activation, stale draft protection and independent pause",async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:375,height:900}}),errors=[],requests=[];let reads=0,allowed=false,confirm=false,state={status:"unavailable",code:"ready",eligibilityCode:"ready",active:false,paused:true,timerActivationVersion:0,commandActivationVersion:2,draftRevision:3,activeRevision:null,canActivate:true,timerCount:1,timers:[]};
 page.on("pageerror",error=>errors.push(error.message));page.on("dialog",d=>confirm?d.accept():d.dismiss());
 const draft={prefix:"!",commands:[],timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false},viewerRewards:{enabled:false}};
 await page.route("https://creator.test/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path===endpoint){
   if(route.request().method()==="GET"){reads++;return allowed?route.fulfill({status:200,json:state}):route.fulfill({status:404});}
   const body=route.request().postDataJSON();requests.push(body);
   state=body.action==="activate"?{...state,active:true,paused:false,status:"active",code:"activated",canActivate:false,timerActivationVersion:1,activeRevision:3,timers:[{id:"timer-one",nextDueAt:1796580000000,lastProcessedAt:null,lastSuccessAt:null,lastResult:null,lastReason:null}]}:{...state,active:false,paused:true,status:"paused",code:"paused",canActivate:true,timerActivationVersion:2,timers:[]};
   return route.fulfill({status:200,json:state});
  }
  if(path==="/api/admin/chatbot/managed-command-runtime")return route.fulfill({status:200,json:{status:"active",code:"active",eligibilityCode:"already_active",active:true,paused:false,activationVersion:2,draftRevision:3,activeRevision:3,canActivate:false}});
  if(path==="/api/admin/chatbot/status")return route.fulfill({status:200,json:{ok:true,data:{draftRevision:3,draft,activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:true,activationAvailable:false,overlay:null,metrics:[],timerStates:[]}}});
  if(path.startsWith("/api/"))return route.fulfill({status:404});
  const file=path==="/admin/chatbot"?"admin-chatbot.html":path.slice(1);
  if(!/^admin-(?:chatbot(?:-[\w-]+)?|managed-bot-(?:registration|operator)|integrations|stream-workspace)\.(?:html|css|js)$/.test(file))return route.fulfill({status:404});
  return route.fulfill({status:200,body:await readFile(new URL(file,base),"utf8"),contentType:file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html"});
 });
 await page.goto("https://creator.test/admin/chatbot");await page.waitForFunction(()=>!document.getElementById("save").disabled);
 await page.locator("#bot-timers-tab").click();const panel=page.locator("#managed-timer-runtime-panel"),activate=panel.locator("#managed-timer-activate"),pause=panel.locator("#managed-timer-pause"),refresh=panel.locator("#managed-timer-refresh"),status=panel.locator("#managed-timer-runtime-status");
 assert.match(await panel.textContent(),/csak élő adásban vagy csak offline.*stream.game.*stream.uptime/);assert.match(await panel.textContent(),/parancshivatkozásként.*pont- és várakozási idő nélküli.*chataktivitási feltételhez külön szolgáltatási kapu.*UTC-naponta legfeljebb 2000 megfigyelt üzenetet.*nem teljes Twitch-forgalom/);
 await panel.waitFor({state:"visible"});assert.equal(reads,0);assert.ok(await activate.isDisabled());
 await refresh.click();await page.waitForFunction(()=>document.querySelector("#managed-timer-runtime-status").textContent.includes("nincs engedélyezve"));
 allowed=true;await refresh.click();await page.waitForFunction(()=>!document.querySelector("#managed-timer-activate").disabled);
 await activate.click();assert.equal(requests.length,0);
 await page.locator("#draft").evaluate(el=>{el.value+=" ";el.dispatchEvent(new Event("input"));});
 await page.waitForFunction(()=>document.querySelector("#managed-timer-activate").disabled);
 await page.locator("#draft").evaluate(el=>{el.value=el.value.trimEnd();el.dispatchEvent(new Event("input"));});
 await page.waitForFunction(()=>!document.querySelector("#managed-timer-activate").disabled);
 confirm=true;await activate.click();await page.waitForFunction(()=>document.querySelector("#managed-timer-runtime-revisions").textContent.includes("helyileg engedélyezve"));
 assert.deepEqual(requests,[{confirm:true,action:"activate",expectedDraftRevision:3,expectedCommandActivationVersion:2,expectedTimerActivationVersion:0}]);
 assert.match(await panel.locator("#managed-timer-runtime-items").textContent(),/timer-one/);
 await page.evaluate(()=>document.dispatchEvent(new CustomEvent("managed-command-state-changed")));
 assert.ok(await activate.isDisabled());assert.ok(await pause.isEnabled());
 await pause.click();await page.waitForFunction(()=>document.querySelector("#managed-timer-runtime-status").textContent.includes("szünetelnek"));
 assert.deepEqual(requests.at(-1),{confirm:true,action:"pause",expectedTimerActivationVersion:1});
 assert.ok(await pause.isDisabled());assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.deepEqual(errors,[]);
});
