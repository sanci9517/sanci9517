import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
const base=new URL("../../public/",import.meta.url),path="/api/admin/chatbot/managed-registration";
test("managed channel registration hides when disabled and never activates the chatbot",async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:900}});let allowed=false,current={code:"not_registered",phase:"none",active:false},posts=[];
 await page.route("https://creator.test/**",async route=>{
  const url=new URL(route.request().url()),pathname=url.pathname;
  if(pathname===path){
   if(!allowed)return route.fulfill({status:404});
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
 current={code:"operator_recovery_required",phase:"uncertain",active:false};await page.locator("#managed-registration-refresh").click();
 await action.waitFor({state:"hidden"});assert.equal(posts.length,2);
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
 await rolePanel.waitFor({state:"visible"});assert.deepEqual(posts,[]);assert.ok(await grant.isDisabled());assert.ok(await action.isDisabled());
 assert.match(await rolePanel.locator("a").getAttribute("href"),/setup=managed-bot-moderator/);
 await roleConfirm.check();assert.equal(await action.textContent(),"Csatlakoztatás moderátorként");await confirm.check();await action.click();
 await page.waitForFunction(()=>document.getElementById("managed-moderator-status").textContent.includes("nem igazolt"));
 assert.deepEqual(posts,[["role",{confirm:true,action:"grant"}]]);assert.ok(await grant.isDisabled());assert.ok(await roleConfirm.isDisabled());
 role={code:"moderator_missing",canGrant:true};await check.click();await page.waitForFunction(()=>document.getElementById("managed-moderator-status").textContent.includes("még nem moderátor"));
 assert.equal(posts[1][1].action,"check");assert.ok(await roleConfirm.isEnabled());
 role={code:"moderator_verified",canGrant:true};await roleConfirm.check();await confirm.check();await action.click();
 await page.waitForFunction(()=>document.getElementById("managed-registration-phase").textContent==="Twitch-hitelesítésre vár");
 assert.deepEqual(posts,[["role",{confirm:true,action:"grant"}],["role",{confirm:true,action:"check"}],["role",{confirm:true,action:"grant"}],["registration",{confirm:true,action:"register"}]]);
 assert.match(await roleStatus.textContent(),/Twitch igazolta/);assert.ok(await grant.isDisabled());
});
