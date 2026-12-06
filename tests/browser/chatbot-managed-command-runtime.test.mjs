import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chromium} from "playwright";
const base=new URL("../../public/",import.meta.url),endpoint="/api/admin/chatbot/managed-command-runtime";
test("managed command mode has its own confirmed activation, revision fencing and emergency pause",async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:375,height:900}});let allowed=false,confirm=false,requests=[],errors=[],state={status:"paused",code:"ready",eligibilityCode:"ready",active:false,paused:true,activationVersion:0,draftRevision:3,activeRevision:null,canActivate:true};
 page.on("pageerror",error=>errors.push(error.message));page.on("dialog",d=>confirm?d.accept():d.dismiss());
 const draft={prefix:"!",commands:[{id:"hello",trigger:"hello",template:"Szia!",enabled:true}],timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false},viewerRewards:{enabled:false}};
 await page.route("https://creator.test/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path===endpoint){
   if(!allowed)return route.fulfill({status:404});
   if(route.request().method()==="POST"){
    const body=route.request().postDataJSON();requests.push(body);
    if(body.action==="activate")state={...state,status:"active",code:"activated",eligibilityCode:"already_active",paused:false,active:true,activationVersion:1,activeRevision:3,canActivate:false};
    else state={...state,status:"paused",code:"paused",eligibilityCode:"ready",paused:true,active:false,activationVersion:2,canActivate:true};
   }
   return route.fulfill({status:200,json:state});
  }
  if(path==="/api/admin/chatbot/status")return route.fulfill({status:200,json:{ok:true,data:{draftRevision:3,draft,activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:true,activationAvailable:false,overlay:null,metrics:[],timerStates:[]}}});
  if(path.startsWith("/api/"))return route.fulfill({status:404});
  const file=path==="/admin/chatbot"?"admin-chatbot.html":path.slice(1);
  if(!/^admin-(?:chatbot(?:-[\w-]+)?|managed-bot-(?:registration|operator)|integrations|stream-workspace)\.(?:html|css|js)$/.test(file))return route.fulfill({status:404});
  return route.fulfill({status:200,body:await readFile(new URL(file,base),"utf8"),contentType:file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html"});
 });
 async function navigate(){const loaded=page.waitForResponse(r=>r.url().endsWith(endpoint));await page.goto("https://creator.test/admin/chatbot");await loaded;await page.waitForFunction(()=>!document.getElementById("save").disabled);}
 await navigate();const panel=page.locator("#managed-command-runtime-panel"),activate=page.locator("#managed-command-activate"),pause=page.locator("#managed-command-pause");
 assert.equal(await panel.isVisible(),false);assert.equal(requests.length,0);
 allowed=true;await navigate();await panel.waitFor({state:"visible"});await page.waitForFunction(()=>!document.querySelector("#managed-command-activate").disabled);
 assert.ok(await pause.isDisabled());assert.equal(requests.length,0);
 await activate.click();assert.equal(requests.length,0);
 await page.locator("#draft").evaluate(el=>{el.value+=" ";el.dispatchEvent(new Event("input"));});
 await page.waitForFunction(()=>document.querySelector("#managed-command-activate").disabled);
 assert.match(await panel.locator("#managed-command-runtime-note").textContent(),/Mentetlen/);
 await page.locator("#draft").evaluate(el=>{el.value=el.value.trimEnd();el.dispatchEvent(new Event("input"));});
 await page.waitForFunction(()=>!document.querySelector("#managed-command-activate").disabled);
 confirm=true;await activate.click();await page.waitForFunction(()=>document.querySelector("#managed-command-runtime-revisions").textContent.includes("helyileg engedélyezve"));
 assert.deepEqual(requests,[{confirm:true,action:"activate",expectedDraftRevision:3,expectedActivationVersion:0}]);
 assert.ok(await pause.isEnabled());assert.ok(await activate.isDisabled());
 // Stale/disconnected grants disable activation but must not prevent pause.
 state={...state,status:"unavailable",code:"connection_changed",eligibilityCode:"registration_not_ready",active:false,canActivate:false};
 await page.locator("#managed-command-refresh").click();
 await page.waitForFunction(()=>document.querySelector("#managed-command-runtime-revisions").textContent.includes("küldés blokkolva"));
 assert.ok(await pause.isEnabled());await pause.click();
 await page.waitForFunction(()=>document.querySelector("#managed-command-runtime-status").textContent.includes("szünetel"));
 assert.deepEqual(requests.at(-1),{confirm:true,action:"pause",expectedActivationVersion:1});assert.ok(await pause.isDisabled());
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.deepEqual(errors,[]);
});

test("managed diagnostics in canonical health tab: manual redacted counts, window switch, partial and stale state",async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:375,height:900}}),diagnostics="/api/admin/chatbot/managed-command-diagnostics";
 let reads=0,mode="ready",errors=[];page.on("pageerror",error=>errors.push(error.message));
 const counts=(n=0)=>({total:n,ignored:0,reservedPending:0,reservedExpired:0,sendingPending:0,sendingExpired:n?1:0,sent:n?2:0,dropped:0,rejected:0,rateLimited:n?1:0,uncertain:0,cancelled:0});
 const last24h=counts(4),last48h={...last24h,total:6,sent:4},quota=(used,limit)=>({used,limit,remaining:limit-used});
 const data={code:"ready",runtimeGate:"disabled",source:"stored_managed_command_receipts",complete:true,sampledRows:6,futureRows:0,retentionBacklog:false,activation:{activationVersion:2,draftRevision:3,paused:true},windows:{last24h,last48h},quotas:{receipts24h:quota(4,2000),sends24h:quota(4,500),sendsMinute:quota(1,10),rateLimitedLastMinute:true},revisions:[{draftRevision:3,last24h,last48h}],omittedRevisions:0};
 const draft={prefix:"!",commands:[],timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false},viewerRewards:{enabled:false}};
 await page.route("https://creator.test/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path===diagnostics){assert.equal(route.request().method(),"GET");reads++;
   if(mode==="fail")return route.fulfill({status:503});
   if(mode==="partial")return route.fulfill({status:200,json:{...data,complete:false,quotas:{...data.quotas,rateLimitedLastMinute:null,sends24h:{used:4,limit:500,remaining:null}}}});
   return route.fulfill({status:200,json:data});
  }
  if(path===endpoint)return route.fulfill({status:200,json:{status:"paused",code:"ready",eligibilityCode:"ready",active:false,paused:true,activationVersion:2,draftRevision:3,activeRevision:3,canActivate:true}});
  if(path==="/api/admin/chatbot/status")return route.fulfill({status:200,json:{ok:true,data:{draftRevision:3,draft,activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:true,activationAvailable:false,overlay:null,metrics:[],timerStates:[]}}});
  if(path.startsWith("/api/"))return route.fulfill({status:404});
  const file=path==="/admin/chatbot"?"admin-chatbot.html":path.slice(1);
  if(!/^admin-(?:chatbot(?:-[\w-]+)?|managed-bot-(?:registration|operator)|integrations|stream-workspace)\.(?:html|css|js)$/.test(file))return route.fulfill({status:404});
  return route.fulfill({status:200,body:await readFile(new URL(file,base),"utf8"),contentType:file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html"});
 });
 await page.goto("https://creator.test/admin/chatbot");
 await page.locator("#managed-command-runtime-panel").waitFor({state:"visible"});
 assert.equal(reads,0);
 await page.getByRole("link",{name:"Közös bot futási diagnosztikája"}).click();
 const panel=page.locator("#managed-command-diagnostics"),result=panel.locator("#managed-command-diagnostics-result"),status=panel.locator("#managed-command-diagnostics-status"),refresh=panel.locator("#managed-command-diagnostics-refresh");
 await panel.waitFor({state:"visible"});assert.equal(reads,0);assert.equal(await result.isVisible(),false);
 await refresh.click();await result.waitFor({state:"visible"});assert.equal(reads,1);
 assert.match(await status.textContent(),/futtatási kapu kikapcsolva/);
 assert.equal(await result.locator(".bot-card").filter({hasText:"Twitch visszaigazolta"}).locator("strong").textContent(),"2");
 assert.match(await result.textContent(),/4 \/ 500/);assert.match(await result.textContent(),/Bizonytalan, lejárt küldés/);
 await panel.locator("select").selectOption("last48h");
 assert.equal(await result.locator(".bot-card").filter({hasText:"Twitch visszaigazolta"}).locator("strong").textContent(),"4");
 assert.equal(reads,1);
 mode="partial";await refresh.click();await result.waitFor({state:"visible"});
 assert.match(await status.textContent(),/Részleges/);assert.match(await result.textContent(),/pontos maradék nem igazolt/);assert.match(await result.textContent(),/limit állapota .* nem igazolható/);
 mode="fail";await refresh.click();await page.waitForFunction(()=>document.querySelector("#managed-command-diagnostics-status").textContent.includes("nem elérhető"));
 assert.equal(await result.isVisible(),false);assert.equal(await result.textContent(),"");
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.deepEqual(errors,[]);
});
