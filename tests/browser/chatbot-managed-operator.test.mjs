import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
const base=new URL("../../public/",import.meta.url);
test("operator setup hidden for ordinary tenant, explicit confirmation before operator OAuth",async t=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:390,height:900}});let allowed=false,state="missing",posts=[],quarantineProof=null;
  await page.addInitScript(()=>{Object.defineProperty(navigator,"clipboard",{value:{writeText:async(value)=>{window.__copiedRedirect=value;}}});});
  await page.route("https://creator.test/**",async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==="/api/admin/managed-bot-operator/connect"){
      if(!allowed)return route.fulfill({status:404});
      if(route.request().method()==="POST"){const data=route.request().postDataJSON();posts.push(data);if(data.mode==="quarantine_refresh"){state="uncertain";quarantineProof=null;return route.fulfill({status:200,json:{code:"quarantined"}});}return route.fulfill({status:409,json:{code:"attempt_pending"}});}
      if(state==="setup_staged"||state==="malformed_staged")return route.fulfill({status:200,json:{state:"setup_staged",oauthEnabled:false,botUserId:"1234567",redirectUri:(state==="setup_staged"?"https://creator.test":"https://evil.test")+"/api/integrations/twitch/managed-bot/operator/callback"}});
      return route.fulfill({status:200,json:{configured:state!=="missing",state,maintenanceEnabled:true,...(quarantineProof?{refreshQuarantineProof:quarantineProof}:{})}});
    }
    const file=path==="/admin/chatbot"?"admin-chatbot.html":path.slice(1);
    if(!/^admin-(?:chatbot(?:-[\w-]+)?|managed-bot-operator|integrations|stream-workspace)\.(?:html|css|js)$/.test(file))return route.fulfill({status:404});
    return route.fulfill({status:200,body:await readFile(new URL(file,base),"utf8"),contentType:file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html"});
  });
  // The v3 chatbot shows one task workspace at a time. Shared bot authorization
  // belongs to Overview; select it before checking provider-authorized content.
  const navigate=async(query="")=>{const r=page.waitForResponse(r=>r.url().endsWith("/api/admin/managed-bot-operator/connect"));await page.goto("https://creator.test/admin/chatbot"+query);await r;await page.locator("#bot-overview-tab").click();};
  await navigate();assert.equal(await page.locator("#managed-operator-panel").isVisible(),false);
  allowed=true;state="setup_staged";await navigate();await page.locator("#managed-operator-panel").waitFor({state:"visible"});
  assert.equal(await page.locator("#managed-operator-setup").isVisible(),true);
  assert.equal(await page.locator("#managed-operator-setup .beginner-step").count(),3);
  assert.equal(await page.locator("#managed-operator-bot-id").textContent(),"1234567");
  assert.equal(await page.locator("#managed-operator-redirect").inputValue(),"https://creator.test/api/integrations/twitch/managed-bot/operator/callback");
  assert.equal(await page.locator("#managed-operator-connect").isVisible(),false);assert.equal(await page.locator("#managed-operator-confirm").isVisible(),false);
  assert.equal(await page.getByRole("link",{name:"Csatornajogosultságok kezelése"}).count(),0,"cross-module navigation stays in the shared admin menu");
  await page.getByRole("button",{name:"Cím másolása"}).click();await page.waitForFunction(()=>window.__copiedRedirect===document.getElementById("managed-operator-redirect").value);assert.match(await page.locator("#managed-operator-copy-status").textContent(),/vágólapra/);
  assert.equal(posts.length,0);
  state="missing";await navigate("?managed_operator=failed");await page.waitForFunction(()=>document.getElementById("managed-operator-status").textContent.includes("legutóbbi hitelesítés sikertelen"));assert.equal(await page.locator("#bot-overview-tab").getAttribute("aria-selected"),"true");assert.equal(new URL(page.url()).searchParams.has("managed_operator"),false);
  state="malformed_staged";await page.getByRole("button",{name:"Jogosultság állapotának frissítése"}).click();await page.locator("#managed-operator-panel").waitFor({state:"hidden"});assert.equal(await page.locator("#managed-operator-redirect").inputValue(),"");
  state="missing";await navigate();await page.locator("#managed-operator-panel").waitFor({state:"visible"});
  assert.equal(await page.locator("#managed-operator-setup").isVisible(),false);
  assert.equal(await page.locator("#managed-operator-connect").isDisabled(),true);
  await page.locator("#managed-operator-confirm").check();assert.equal(await page.locator("#managed-operator-connect").isEnabled(),true);
  await page.locator("#managed-operator-connect").click();await page.waitForFunction(()=>document.getElementById("managed-operator-status").textContent.includes("10 perc"));
  assert.deepEqual(posts,[{confirm:true}]);
  state="ready";await navigate();await page.locator("#managed-operator-panel").waitFor({state:"visible"});
  assert.equal(await page.locator("#managed-operator-connect").isVisible(),false);assert.equal(await page.locator("#managed-operator-confirm").isVisible(),false);
  assert.match(await page.locator("#managed-operator-status").textContent(),/tárolva/);
  const refresh=page.getByRole("button",{name:"Jogosultság állapotának frissítése"});
  state="uncertain";await refresh.click();await page.locator("#managed-operator-connect").waitFor({state:"visible"});
  assert.match(await page.locator("#managed-operator-status").textContent(),/bizonytalan/);
  assert.equal(await page.locator("#managed-operator-connect").isDisabled(),true);
  await page.locator("#managed-operator-confirm").check();await page.locator("#managed-operator-connect").click();
  await page.waitForFunction(()=>document.getElementById("managed-operator-status").textContent.includes("10 perc"));
  assert.deepEqual(posts,[{confirm:true},{confirm:true,mode:"reauthorize"}]);
  for(const s of ["refreshing","configuration_mismatch","validation_due"]){
    state=s;await refresh.click();await page.locator("#managed-operator-connect").waitFor({state:"hidden"});
    assert.equal(await page.locator("#managed-operator-confirm").isVisible(),false);
  }
  state="refreshing";quarantineProof="a".repeat(43);await refresh.click();
  const quarantine=page.locator("#managed-refresh-quarantine"),quarantineConfirm=page.locator("#managed-refresh-quarantine-confirm");
  await quarantine.waitFor({state:"visible"});assert.ok(await quarantine.isDisabled());assert.equal(await page.locator("#managed-operator-connect").isVisible(),false);
  await quarantineConfirm.check();assert.ok(await quarantine.isEnabled());await quarantine.click();await page.locator("#managed-operator-connect").waitFor({state:"visible"});
  assert.deepEqual(posts.at(-1),{confirm:true,mode:"quarantine_refresh",proof:"a".repeat(43)});assert.equal(await quarantine.isVisible(),false);
  assert.ok(await page.locator("#managed-operator-connect").isDisabled());assert.equal(posts.length,3);
});

test("moderation profile switch is operator-only, exact scope and confirmation gated, never automatically activates",async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:900}}),errors=[],posts=[];page.on("pageerror",error=>errors.push(error.message));
 const scopes=["user:read:moderated_channels","moderator:manage:warnings","moderator:manage:chat_messages","moderator:manage:banned_users"];let state="ready",profile="chat",malformed=false,allowed=true;
 await page.route("https://creator.test/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==="/api/admin/managed-bot-operator/connect"){
   if(!allowed)return route.fulfill({status:404});
   if(route.request().method()==="POST"){posts.push(route.request().postDataJSON());return route.fulfill({status:409,json:{code:"profile_change_not_allowed"}});}
   return route.fulfill({status:200,json:{configured:true,state,maintenanceEnabled:true,grantProfile:profile,moderationGrantReady:profile==="moderation"&&state==="ready",canEnableModeration:profile==="chat"&&state==="ready",canDisableModeration:profile==="moderation"&&state==="ready",moderationRequiredScopes:malformed?[...scopes.slice(0,3),"UNTRUSTED_SCOPE"]:scopes}});
  }
  const file=path==="/admin/chatbot"?"admin-chatbot.html":path.slice(1);
  if(!/^admin-(?:chatbot(?:-[\w-]+)?|managed-bot-operator|integrations|stream-workspace)\.(?:html|css|js)$/.test(file))return route.fulfill({status:404});
  return route.fulfill({status:200,body:await readFile(new URL(file,base),"utf8"),contentType:file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html"});
 });
 await page.goto("https://creator.test/admin/chatbot");await page.locator("#bot-overview-tab").click();const panel=page.locator("#managed-operator-grant-profile"),confirm=panel.locator("#managed-operator-profile-confirm"),enable=panel.locator("#managed-operator-enable-moderation"),disable=panel.locator("#managed-operator-disable-moderation"),profileStatus=panel.locator("#managed-operator-profile-status"),refresh=page.getByRole("button",{name:"Jogosultság állapotának frissítése"});
 await panel.waitFor({state:"visible"});assert.deepEqual(posts,[]);assert.ok(await enable.isDisabled());assert.equal(await disable.isVisible(),false);assert.match(await panel.textContent(),/nem kapcsol be éles moderációt/);assert.match(await panel.textContent(),/nem garantálja.*visszavonását/);
 await confirm.check();assert.ok(await enable.isEnabled());await enable.click();await page.waitForFunction(()=>document.getElementById("managed-operator-profile-status").textContent.includes("kimenetele nem igazolt"));assert.deepEqual(posts,[{confirm:true,mode:"enable_moderation"}]);assert.ok(await enable.isDisabled());
 profile="moderation";await refresh.click();await page.waitForFunction(()=>document.getElementById("managed-operator-profile-status").textContent.includes("Chat és moderáció"));assert.match(await profileStatus.textContent(),/hét-scope-os/);assert.equal(await enable.isVisible(),false);assert.ok(await disable.isDisabled());
 await confirm.check();await disable.click();await page.waitForFunction(()=>document.getElementById("managed-operator-profile-status").textContent.includes("kimenetele nem igazolt"));assert.deepEqual(posts,[{confirm:true,mode:"enable_moderation"},{confirm:true,mode:"disable_moderation"}]);assert.ok(await disable.isDisabled());
 state="refreshing";await refresh.click();await page.waitForFunction(()=>document.getElementById("managed-operator-profile-status").textContent.includes("Chat és moderáció"));assert.equal(await confirm.isVisible(),false);assert.equal(await disable.isVisible(),false);
 malformed=true;await refresh.click();await panel.waitFor({state:"hidden"});assert.doesNotMatch(await panel.textContent(),/UNTRUSTED_SCOPE/);
 malformed=false;allowed=false;await refresh.click();await page.locator("#managed-operator-panel").waitFor({state:"hidden"});assert.deepEqual(errors,[]);
});
