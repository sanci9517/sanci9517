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
 async function navigate(){const loaded=page.waitForResponse(r=>r.url().endsWith(path));await page.goto("https://creator.test/admin/chatbot");await loaded;}
 await navigate();assert.equal(await page.locator("#managed-registration-panel").isVisible(),false);assert.equal(posts.length,0);
 allowed=true;await navigate();const panel=page.locator("#managed-registration-panel"),action=page.locator("#managed-registration-action"),confirm=page.locator("#managed-registration-confirm");
 await panel.waitFor({state:"visible"});assert.equal(posts.length,0);assert.equal(await action.isDisabled(),true);
 assert.equal(await panel.locator("a").getAttribute("href"),"/admin/integrations?provider=twitch");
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
   if(route.request().method()==="POST"){const body=route.request().postDataJSON();posts.push(["registration",body]);current={code:"registration_pending",phase:"pending_verification",active:false};}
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
 const rolePanel=page.locator("#managed-moderator-panel"),roleConfirm=page.locator("#managed-moderator-confirm"),grant=page.locator("#managed-moderator-grant"),check=page.locator("#managed-moderator-check"),action=page.locator("#managed-registration-action"),confirm=page.locator("#managed-registration-confirm"),roleStatus=page.locator("#managed-moderator-status");
 await rolePanel.waitFor({state:"visible"});assert.deepEqual(posts,[]);assert.ok(await grant.isDisabled());assert.equal(await grant.isVisible(),false);assert.ok(await action.isDisabled());
 assert.match(await rolePanel.locator("a").getAttribute("href"),/setup=managed-bot-moderator/);
 await confirm.check();await roleConfirm.check();assert.ok(await action.isDisabled());assert.equal(await confirm.isChecked(),false);
 assert.equal(await action.textContent(),"Csatlakoztatás moderátorként");await confirm.check();await action.click();
 await page.waitForFunction(()=>document.getElementById("managed-moderator-status").textContent.includes("nem igazolt"));
 assert.deepEqual(posts,[["role",{confirm:true,action:"grant"}]]);assert.ok(await grant.isDisabled());assert.ok(await roleConfirm.isDisabled());
 await page.locator("#managed-registration-refresh").click();await page.waitForFunction(()=>!document.querySelector("#managed-registration-refresh").disabled);
 assert.ok(await roleConfirm.isDisabled());assert.match(await roleStatus.textContent(),/helyi frissítés nem oldja fel/);assert.equal(posts.length,1);
 role={code:"moderator_missing",canGrant:false};await check.click();await page.waitForFunction(()=>document.getElementById("managed-moderator-status").textContent.includes("bővítened"));
 assert.equal(posts[1][1].action,"check");assert.ok(await roleConfirm.isDisabled());assert.ok(await grant.isDisabled());
 role={code:"moderator_missing",canGrant:true};await check.click();await page.waitForFunction(()=>document.getElementById("managed-moderator-status").textContent.includes("automatikusan megadja"));
 assert.equal(posts[2][1].action,"check");assert.ok(await roleConfirm.isEnabled());
 role={code:"moderator_verified",canGrant:true};await roleConfirm.check();await confirm.check();await action.click();
 await page.waitForFunction(()=>document.getElementById("managed-registration-phase").textContent==="Twitch-hitelesítésre vár");
 assert.deepEqual(posts,[["role",{confirm:true,action:"grant"}],["role",{confirm:true,action:"check"}],["role",{confirm:true,action:"check"}],["role",{confirm:true,action:"grant"}],["registration",{confirm:true,action:"register"}]]);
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
