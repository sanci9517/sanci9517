import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
const base=new URL("../../public/",import.meta.url),path="/api/admin/chatbot/managed-registration";
test("managed channel registration hides when disabled and never activates the chatbot",async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:900}});let allowed=false,fail=false,current={code:"not_registered",phase:"none",active:false},posts=[];
 await page.addInitScript(()=>{window.registrationStates=[];document.addEventListener("managed-registration-state",e=>window.registrationStates.push(e.detail));});
 await page.route("https://creator.test/**",async route=>{
  const url=new URL(route.request().url()),pathname=url.pathname;
  if(pathname===path){
   if(!allowed)return route.fulfill({status:404});
   if(fail)return route.fulfill({status:503});
   if(route.request().method()==="POST"){
    const body=route.request().postDataJSON();posts.push(body);
    current=body.action==="register"?{code:"registration_pending",phase:"pending_verification",active:false}:{code:"provider_enabled",phase:"verified",active:false};
   }
   return route.fulfill({status:200,json:current});
  }
  const file=pathname==="/admin/chatbot"?"admin-chatbot.html":pathname.slice(1);
  if(!/^admin-(?:chatbot(?:-[\w-]+)?|managed-bot-(?:registration|operator)|integrations|stream-workspace)\.(?:html|css|js)$/.test(file))return route.fulfill({status:404});
  return route.fulfill({status:200,body:await readFile(new URL(file,base),"utf8"),contentType:file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html"});
 });
 async function navigate(){const loaded=page.waitForResponse(r=>r.url().endsWith(path));await page.goto("https://creator.test/admin/chatbot");await loaded;await page.locator("#bot-overview-tab").click();}
 await navigate();assert.equal(await page.locator("#managed-registration-panel").isVisible(),false);assert.equal(posts.length,0);
 allowed=true;await navigate();const panel=page.locator("#managed-registration-panel"),action=page.locator("#managed-registration-action"),confirm=page.locator("#managed-registration-confirm");
 await panel.waitFor({state:"visible"});assert.equal(posts.length,0);assert.equal(await action.isDisabled(),true);
 assert.equal(await panel.locator("a").count(),0,"cross-module navigation stays in the shared admin menu");
 await confirm.check();await action.click();await page.waitForFunction(()=>document.getElementById("managed-registration-phase").textContent==="Twitch-hitelesítésre vár");
 assert.deepEqual(posts,[{confirm:true,action:"register"}]);assert.equal(await action.isDisabled(),true);
 await confirm.check();await action.click();await page.waitForFunction(()=>document.getElementById("managed-registration-phase").textContent==="Ellenőrzött kapcsolat");
 assert.deepEqual(posts,[{confirm:true,action:"register"},{confirm:true,action:"reconcile"}]);assert.match(await panel.textContent(),/még nem aktív chatbot/);
 // Local GET is stored correlation evidence, not proof of a current
 // provider state. A registered bot must not be sent through fresh setup.
 current={code:"reconcile_required",phase:"verified",active:false};await page.locator("#managed-registration-refresh").click();
 await page.waitForFunction(()=>document.querySelector("#managed-registration-phase").textContent.includes("rögzített állapot"));
 assert.match(await panel.locator("#managed-registration-status").textContent(),/nem kell újra csatlakoztatni/);
 assert.equal(await action.textContent(),"Twitch-állapot ellenőrzése");assert.ok(await action.isDisabled());
 assert.deepEqual(await page.evaluate(()=>window.registrationStates.at(-1)),{phase:"verified",code:"reconcile_required",available:true});
 current={code:"operator_recovery_required",phase:"uncertain",active:false};await page.locator("#managed-registration-refresh").click();
 await action.waitFor({state:"hidden"});assert.equal(posts.length,2);
 fail=true;await page.locator("#managed-registration-refresh").click();
 await page.waitForFunction(()=>document.querySelector("#managed-registration-status").textContent.includes("nem frissíthető"));
 assert.equal(await panel.locator("#managed-registration-phase").textContent(),"");assert.ok(await action.isDisabled());
 assert.deepEqual(await page.evaluate(()=>window.registrationStates.at(-1)),{phase:null,code:null,available:false});
});

test("moderator onboarding requires explicit consent, obtains and verifies role before new registration, and never enables messages",async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:900}}),rolePath="/api/admin/chatbot/managed-moderator";
 let current={code:"not_registered",phase:"none",active:false},role={code:"role_result_unconfirmed",canGrant:true},posts=[];
 await page.route("https://creator.test/**",async route=>{
  const pathname=new URL(route.request().url()).pathname;
  if(pathname===path){
   if(route.request().method()==="POST"){
    const body=route.request().postDataJSON();posts.push(["registration",body]);
    if(body.action==="connect"&&role.code==="role_result_unconfirmed")return route.fulfill({status:503,json:{...current,code:"role_result_unconfirmed",moderatorVerified:false,canGrant:role.canGrant}});
    current={code:"registration_pending",phase:"pending_verification",active:false};
    if(body.action==="connect")return route.fulfill({status:200,json:{...current,moderatorVerified:true,canGrant:true}});
   }
   return route.fulfill({status:200,json:current});
  }
  if(pathname===rolePath){
   const body=route.request().postDataJSON();posts.push(["role",body]);
   return route.fulfill({status:role.code==="role_result_unconfirmed"?503:200,json:role});
  }
  const file=pathname==="/admin/chatbot"?"admin-chatbot.html":pathname.slice(1);
  if(!/^admin-(?:chatbot(?:-[\w-]+)?|managed-bot-(?:registration|operator)|integrations|stream-workspace)\.(?:html|css|js)$/.test(file))return route.fulfill({status:404});
  return route.fulfill({status:200,body:await readFile(new URL(file,base),"utf8"),contentType:file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html"});
 });
 await page.goto("https://creator.test/admin/chatbot");
 await page.locator("#bot-overview-tab").click();
 const rolePanel=page.locator("#managed-moderator-panel"),roleConfirm=page.locator("#managed-moderator-confirm"),grant=page.locator("#managed-moderator-grant"),check=page.locator("#managed-moderator-check"),action=page.locator("#managed-registration-action"),confirm=page.locator("#managed-registration-confirm"),roleStatus=page.locator("#managed-moderator-status");
 await rolePanel.waitFor({state:"visible"});assert.deepEqual(posts,[]);assert.ok(await grant.isDisabled());assert.equal(await grant.isVisible(),false);assert.ok(await action.isDisabled());
 assert.equal(await rolePanel.locator("a").count(),0,"cross-module navigation stays in the shared admin menu");
 await confirm.check();await roleConfirm.check();assert.ok(await action.isDisabled());assert.equal(await confirm.isChecked(),false);
 assert.equal(await action.textContent(),"Csatlakoztatás moderátorként");await confirm.check();await action.click();
 await page.waitForFunction(()=>document.getElementById("managed-moderator-status").textContent.includes("nem igazolt"));
 assert.deepEqual(posts,[["registration",{confirm:true,action:"connect"}]]);assert.ok(await grant.isDisabled());assert.ok(await roleConfirm.isDisabled());
 await page.locator("#managed-registration-refresh").click();await page.waitForFunction(()=>!document.querySelector("#managed-registration-refresh").disabled);
 assert.ok(await roleConfirm.isDisabled());assert.match(await roleStatus.textContent(),/helyi frissítés nem oldja fel/);assert.equal(posts.length,1);
 role={code:"moderator_missing",canGrant:false};await check.click();await page.waitForFunction(()=>document.getElementById("managed-moderator-status").textContent.includes("bővítened"));
 assert.equal(posts[1][1].action,"check");assert.ok(await roleConfirm.isDisabled());assert.ok(await grant.isDisabled());
 role={code:"moderator_missing",canGrant:true};await check.click();await page.waitForFunction(()=>document.getElementById("managed-moderator-status").textContent.includes("automatikusan megadja"));
 assert.equal(posts[2][1].action,"check");assert.ok(await roleConfirm.isEnabled());
 role={code:"moderator_verified",canGrant:true};await roleConfirm.check();await confirm.check();await action.click();
 await page.waitForFunction(()=>document.getElementById("managed-registration-phase").textContent==="Twitch-hitelesítésre vár");
 assert.deepEqual(posts,[["registration",{confirm:true,action:"connect"}],["role",{confirm:true,action:"check"}],["role",{confirm:true,action:"check"}],["registration",{confirm:true,action:"connect"}]]);
 assert.match(await roleStatus.textContent(),/Twitch igazolta/);assert.ok(await grant.isDisabled());
});


test("existing recorded connection exposes independent role check/grant, not a second registration; stale projections clear",async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:320,height:900}}),rolePath="/api/admin/chatbot/managed-moderator",commandPath="/api/admin/chatbot/managed-command-runtime";
 let role={code:"moderator_verified",canGrant:false},roleStatusCode=200,commandFail=false,posts=[];
 await page.addInitScript(()=>{
  window.roleStates=[];window.commandStates=[];
  document.addEventListener("managed-moderator-state",e=>window.roleStates.push(e.detail));
  document.addEventListener("managed-command-state",e=>window.commandStates.push(e.detail));
 });
 await page.route("https://creator.test/**",async route=>{
  const pathname=new URL(route.request().url()).pathname;
  if(pathname===path){
   assert.equal(route.request().method(),"GET");
   return route.fulfill({status:200,json:{code:"reconcile_required",phase:"verified",active:false}});
  }
  if(pathname===rolePath){
   const body=route.request().postDataJSON();posts.push(body);
   return route.fulfill({status:roleStatusCode,json:role});
  }
  if(pathname===commandPath){
   assert.equal(route.request().method(),"GET");
   if(commandFail)return route.fulfill({status:503});
   return route.fulfill({status:200,json:{status:"active",code:"active",eligibilityCode:"unsupported_draft",active:true,paused:false,activationVersion:1,draftRevision:2,activeRevision:1,canActivate:false,issues:[{kind:"command",id:"a",reasons:["availability"],secret:"NO_RAW_DATA"},{kind:"evil",reasons:["not_valid"]}]}});
  }
  const file=pathname==="/admin/chatbot"?"admin-chatbot.html":pathname.slice(1);
  if(!/^admin-(?:chatbot(?:-[\w-]+)?|managed-bot-(?:registration|operator)|integrations|stream-workspace)\.(?:html|css|js)$/.test(file))return route.fulfill({status:404});
  return route.fulfill({status:200,body:await readFile(new URL(file,base),"utf8"),contentType:file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html"});
 });
 await page.goto("https://creator.test/admin/chatbot");
 await page.locator("#bot-overview-tab").click();
 const rolePanel=page.locator("#managed-moderator-panel"),check=page.locator("#managed-moderator-check"),grant=page.locator("#managed-moderator-grant"),consent=page.locator("#managed-moderator-confirm"),status=page.locator("#managed-moderator-status");
 await rolePanel.waitFor({state:"visible"});await page.locator("#managed-command-runtime-panel").waitFor({state:"visible"});
 assert.equal(posts.length,0);assert.equal(await page.locator("#managed-registration-action").textContent(),"Twitch-állapot ellenőrzése");
 await check.click();await page.waitForFunction(()=>document.querySelector("#managed-moderator-status").textContent.includes("Twitch igazolta"));
 assert.ok(await consent.isDisabled());assert.equal(await grant.isVisible(),false);
 assert.deepEqual(await page.evaluate(()=>window.roleStates.at(-1)),{code:"moderator_verified",verified:true,available:true});assert.deepEqual(posts,[{confirm:true,action:"check"}]);
 const command=await page.evaluate(()=>window.commandStates.at(-1));
 assert.equal(command.active,true);assert.equal(command.available,true);assert.equal(command.eligibilityCode,"unsupported_draft");
 assert.deepEqual(command.issues,[{kind:"command",id:"a",reasons:["availability"]}]);
 // A failed refresh must not keep showing an old active revision as current.
 commandFail=true;await page.locator("#managed-command-refresh").click();
 await page.waitForFunction(()=>document.querySelector("#managed-command-runtime-status").textContent.includes("nem elérhető"));
 assert.equal(await page.locator("#managed-command-runtime-revisions").textContent(),"");assert.ok(await page.locator("#managed-command-pause").isDisabled());
 assert.equal((await page.evaluate(()=>window.commandStates.at(-1))).available,false);
 // HTTP failure carrying a positive code may not assert provider proof.
 roleStatusCode=503;await check.click();await page.waitForFunction(()=>document.querySelector("#managed-moderator-status").textContent.includes("nem igazolt"));
 assert.ok(await consent.isDisabled());assert.equal((await page.evaluate(()=>window.roleStates.at(-1))).verified,false);
 role={code:"moderator_missing",canGrant:true};roleStatusCode=200;await check.click();await page.waitForFunction(()=>!document.querySelector("#managed-moderator-confirm").disabled);
 assert.equal(await grant.isVisible(),true);await consent.check();role={code:"moderator_verified",canGrant:true};await grant.click();
 await page.waitForFunction(()=>document.querySelector("#managed-moderator-status").textContent.includes("Twitch igazolta"));
 assert.deepEqual(posts,[{confirm:true,action:"check"},{confirm:true,action:"check"},{confirm:true,action:"check"},{confirm:true,action:"grant"}]);
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));}
});

test("stale verified registration can be recovered only with explicit consent and never implicitly activates a release",async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:320,height:900}}),commandPath="/api/admin/chatbot/managed-command-runtime",timerPath="/api/admin/chatbot/managed-timer-runtime";
 const recovery={code:"recovery_required",phase:"verified",active:false};
 let current={code:"connection_changed",phase:"verified",active:false},outcome={status:503,data:{code:"provider_unavailable",phase:"verified",active:false}},requests=[],commandReads=0,recovered=false;
 await page.addInitScript(()=>{window.registrationStates=[];document.addEventListener("managed-registration-state",e=>window.registrationStates.push(e.detail));});
 await page.route("https://creator.test/**",async route=>{
  const pathname=new URL(route.request().url()).pathname,method=route.request().method();
  if(method==="POST")requests.push([pathname,route.request().postDataJSON()]);
  if(pathname===path){
   if(method==="POST"){
    if(outcome.data.code==="recovered"&&outcome.status===200){recovered=true;current={code:"reconcile_required",phase:"verified",active:false};}
    return route.fulfill({status:outcome.status,json:outcome.data});
   }
   return route.fulfill({status:200,json:current});
  }
  if(pathname===commandPath){commandReads++;return route.fulfill({status:200,json:{status:"paused",code:"ready",eligibilityCode:"ready",active:false,paused:true,activationVersion:2,draftRevision:1,activeRevision:1,canActivate:true}});}
  if(pathname===timerPath)return route.fulfill({status:200,json:{status:"paused",code:recovered?"command_activation_required":"ready",eligibilityCode:recovered?"command_activation_required":"ready",active:false,paused:true,timerActivationVersion:1,commandActivationVersion:2,draftRevision:1,activeRevision:1,canActivate:!recovered,timerCount:1,timers:[]}});
  if(pathname==="/api/admin/chatbot/status")return route.fulfill({status:200,json:{ok:true,data:{draftRevision:1,draft:{prefix:"!",commands:[],timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}},activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[]}}});
  const file=pathname==="/admin/chatbot"?"admin-chatbot.html":pathname.slice(1);
  if(!/^admin-(?:chatbot(?:-[\w-]+)?|managed-bot-(?:registration|operator)|integrations|stream-workspace)\.(?:html|css|js)$/.test(file))return route.fulfill({status:404});
  return route.fulfill({status:200,body:await readFile(new URL(file,base),"utf8"),contentType:file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html"});
 });
 await page.goto("https://creator.test/admin/chatbot");
 await page.locator("#bot-overview-tab").click();
 const panel=page.locator("#managed-registration-panel"),action=page.locator("#managed-registration-action"),confirm=page.locator("#managed-registration-confirm"),refresh=page.locator("#managed-registration-refresh"),status=page.locator("#managed-registration-status"),activate=page.locator("#managed-command-activate");
 await panel.waitFor({state:"visible"});assert.ok(await action.isHidden());assert.match(await status.textContent(),/Üzemeltetői ellenőrzés/);assert.deepEqual(requests,[]);
 // Only the exact fresh recovery_required status is allowed to expose recovery.
 current=recovery;await refresh.click();await page.waitForFunction(()=>document.querySelector("#managed-registration-action").textContent==="Meglévő kapcsolat helyreállítása");
 assert.ok(await action.isDisabled());assert.ok(await activate.isDisabled());assert.ok(await page.locator("#managed-moderator-grant").isHidden());assert.match(await panel.locator("label:has(#managed-registration-confirm)").textContent(),/helyreállítását.*időzítők ettől nem indulnak/);
 await page.locator("#bot-timers-tab").click();await page.locator("#managed-timer-refresh").click();await page.waitForFunction(()=>!document.querySelector("#managed-timer-refresh").disabled);assert.ok(await page.locator("#managed-timer-activate").isDisabled());
 await page.locator("#bot-overview-tab").click();assert.deepEqual(requests,[]);
 await confirm.check();await action.click();await page.waitForFunction(()=>document.querySelector("#managed-registration-status").textContent.includes("Újabb művelet előtt frissítsd"));
 assert.match(await status.textContent(),/Twitch jelenleg nem elérhető/);assert.ok(await action.isHidden());assert.ok(await activate.isDisabled());assert.deepEqual(requests,[[path,{confirm:true,action:"recover"}]]);
 // A refresh is read-only and requires a new checkbox approval.
 await refresh.click();await action.waitFor({state:"visible"});assert.ok(await action.isDisabled());assert.equal(await confirm.isChecked(),false);assert.equal(requests.length,1);
 outcome={status:200,data:{code:"recovered",phase:"verified",active:false}};await confirm.check();await action.click();
 await page.waitForFunction(()=>document.querySelector("#managed-registration-phase").textContent==="Helyreállított kapcsolat");assert.match(await status.textContent(),/nem aktiválta a parancsmódot.*külön aktiváld/);
 assert.equal(await action.textContent(),"Twitch-állapot ellenőrzése");assert.ok(await action.isDisabled());assert.equal(await confirm.isChecked(),false);
 await page.waitForFunction(()=>!document.querySelector("#managed-command-activate").disabled);assert.ok(commandReads>=3);assert.deepEqual(requests,[[path,{confirm:true,action:"recover"}],[path,{confirm:true,action:"recover"}]]);
 assert.deepEqual(await page.evaluate(()=>window.registrationStates.at(-1)),{phase:"verified",code:"recovered",available:true});
 await page.locator("#bot-timers-tab").click();assert.ok(await page.locator("#managed-timer-activate").isDisabled());await page.locator("#managed-timer-refresh").click();await page.waitForFunction(()=>!document.querySelector("#managed-timer-refresh").disabled);assert.ok(await page.locator("#managed-timer-activate").isDisabled());assert.equal(requests.length,2);
 // A malformed phase or HTTP failure cannot certify a recovered registration.
 await page.locator("#bot-overview-tab").click();current={...recovery,phase:"pending_verification"};await refresh.click();await page.waitForFunction(()=>document.querySelector("#managed-registration-status").textContent.includes("nem frissíthető"));assert.ok(await action.isHidden());
 current=recovery;await refresh.click();await action.waitFor({state:"visible"});outcome={status:503,data:{code:"recovered",phase:"verified",active:false}};await confirm.check();await action.click();await page.waitForFunction(()=>document.querySelector("#managed-registration-status").textContent.includes("eredménye nem igazolt"));assert.ok(await action.isHidden());assert.ok(await activate.isDisabled());assert.equal(requests.length,3);assert.deepEqual(await page.evaluate(()=>window.registrationStates.at(-1)),{phase:null,code:null,available:false});
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));}
});

test("late approved recovery cannot restore a revoked workspace in Chromium (both admin shells)",async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const source=await readFile(new URL("admin-managed-bot-registration.js",base),"utf8");
 for(const tenant of [false,true]){
  const page=await browser.newPage({viewport:{width:375,height:900}});
  await page.setContent('<main id="bot-overview-panel"></main><section id="bot-health-panel"></section><section id="bot-timers-panel"></section><div id="draft-indicator"></div><button id="save"></button>');
  await page.evaluate(tenant=>{
   document.body.dataset.tenantManagedChatbot=String(tenant);
   window.calls=[];window.events=[];window.recoveryReply=null;
   for(const name of ["managed-registration-state","managed-moderator-state","managed-command-state","managed-registration-recovery-finished"])document.addEventListener(name,e=>window.events.push([name,e.detail]));
   window.fetch=async (url,options)=>{
    window.calls.push([url,options.method||"GET"]);
    if(url.endsWith("/managed-registration")){
     if(options.method==="POST")return new Promise(resolve=>{window.recoveryReply=()=>resolve(new Response(JSON.stringify({code:"recovered",phase:"verified",active:false}),{status:200}));});
     return new Response(JSON.stringify({code:"recovery_required",phase:"verified",active:false}),{status:200});
    }
    if(url.endsWith("/managed-command-runtime"))return new Response(JSON.stringify({status:"active",code:"active",eligibilityCode:"ready",active:true,paused:false,canActivate:true,activationVersion:5,draftRevision:3,activeRevision:3}),{status:200});
    return new Response(null,{status:404});
   };
  },tenant);
  await page.addScriptTag({content:source});await page.locator("#managed-registration-panel").waitFor({state:"visible"});
  await page.locator("#managed-registration-confirm").check();await page.locator("#managed-registration-action").click();
  await page.waitForFunction(()=>typeof window.recoveryReply==="function");
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent("chatbot-workspace-invalidated")));
  const before=await page.evaluate(()=>({calls:window.calls.length,events:window.events.length}));
  await page.evaluate(async()=>{window.recoveryReply();await new Promise(r=>setTimeout(r,0));document.dispatchEvent(new CustomEvent("chatbot-status",{detail:{draftRevision:3}}));});
  for(const id of ["managed-registration-refresh","managed-registration-action","managed-moderator-check","managed-command-activate","managed-command-pause","managed-timer-refresh","managed-command-diagnostics-refresh"])assert.ok(await page.locator("#"+id).isDisabled(),id);
  assert.equal(await page.locator("#managed-registration-phase").textContent(),"");assert.equal(await page.locator("#managed-command-runtime-revisions").textContent(),"");
  assert.deepEqual(await page.evaluate(()=>({calls:window.calls.length,events:window.events.length})),before);
  await page.close();
 }
});
