import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
const base=new URL("../../public/",import.meta.url);
const capRule=(id="existing")=>({id,kind:"caps",enabled:true,exemptRoles:["subscriber","moderator"],action:{kind:"timeout",durationSeconds:30},steps:[],minLetters:12,minPercent:82});
async function launch(t,existing=[capRule()],mode="enforce"){
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:900}}),calls=[],errors=[];page.on("pageerror",error=>errors.push(error.message));
 const allowed=/^(admin-chatbot(?:-[\w-]+)?\.(?:html|css|js)|admin-integrations\.css|admin-stream-workspace\.css)$/;
 await page.route("https://creator.test/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path.startsWith("/api/admin/chatbot/")){
   calls.push(path.split("/").at(-1));
   if(path.endsWith("/status"))return route.fulfill({status:200,json:{ok:true,data:{draftRevision:1,draft:{prefix:"!",commands:[],timers:[],moderation:{mode,allowUserIds:["123"],rules:existing},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}},activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[]}}});
   return route.fulfill({status:500,json:{ok:false,error:"unexpected"}});
  }
  const file=path==="/admin/chatbot"?"admin-chatbot.html":path.slice(1);
  if(!allowed.test(file))return route.fulfill({status:404});
  return route.fulfill({status:200,body:await readFile(new URL(file,base),"utf8"),contentType:file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html"});
 });
 await page.goto("https://creator.test/admin/chatbot");await page.waitForFunction(()=>!document.getElementById("moderationAdd").disabled);await page.locator("#bot-moderation-tab").click();
 return {page,calls,errors};
}
test("moderation presets are disabled warning-only, preserve existing rules and enforcement mode, invalidate stale previews and expose role exceptions",async t=>{
 const {page,calls,errors}=await launch(t);const parse=async()=>JSON.parse(await page.locator("#draft").inputValue());
 await page.locator("#moderation-preset-library > summary").click();await page.locator("#moderation-preset-select").selectOption("complete");await page.locator("#moderation-preset-preview").click();
 const library=page.locator("#moderation-preset-library");assert.match(await library.textContent(),/jelenleg éles módban/);
 assert.ok(await library.getByRole("checkbox",{name:"Nagybetűk"}).isDisabled());assert.match(await page.locator("#moderation-preset-status").textContent(),/6 kijelölve/);assert.equal((await parse()).moderation.rules.length,1);
 await library.getByRole("checkbox",{name:"Linkszűrő"}).uncheck();await page.locator("#moderation-preset-apply").click();
 let d=await parse();assert.equal(d.moderation.mode,"enforce");assert.deepEqual(d.moderation.allowUserIds,["123"]);assert.equal(d.moderation.rules.length,6);assert.deepEqual(d.moderation.rules[0],capRule());assert.ok(d.moderation.rules.slice(1).every(r=>!r.enabled&&r.action.kind==="warn"&&!r.exemptRoles.length&&!r.steps.length));
 await page.locator("#moderation-preset-preview").click();assert.match(await page.locator("#moderation-preset-status").textContent(),/1 kijelölve/);const existing=page.locator("#moderationRules .bot-rule").first();await page.locator("#moderationRules details > summary").first().click();await existing.getByRole("checkbox",{name:"VIP",exact:true}).check();
 assert.ok(await page.locator("#moderation-preset-apply").isDisabled());assert.match(await page.locator("#moderation-preset-status").textContent(),/új előnézetet/);assert.deepEqual((await parse()).moderation.rules[0].exemptRoles,["subscriber","moderator","vip"]);
 await page.locator("#moderation-preset-preview").click();await page.locator("#moderation-preset-apply").click();await page.locator("#moderation-preset-preview").click();assert.ok(await page.locator("#moderation-preset-apply").isDisabled());assert.equal((await parse()).moderation.rules.filter(r=>r.kind==="link").length,1);
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));}
 await library.getByRole("button",{name:"Ugrás a szimulátorhoz"}).click();assert.equal(await page.locator("#bot-automation-tab").getAttribute("aria-selected"),"true");assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});
test("moderation preset library enforces available capacity with selectable alternatives",async t=>{
 const existing=Array.from({length:31},(_,i)=>capRule("existing"+i));
 const {page,calls,errors}=await launch(t,existing,"dry-run");
 await page.locator("#moderation-preset-library > summary").click();await page.locator("#moderation-preset-select").selectOption("complete");await page.locator("#moderation-preset-preview").click();
 const library=page.locator("#moderation-preset-library");assert.match(await page.locator("#moderation-preset-status").textContent(),/1 kijelölve/);assert.ok(await library.getByRole("checkbox",{name:"Ismétlés",exact:true}).isChecked());
 await library.getByRole("checkbox",{name:"Linkszűrő"}).check();assert.ok(await page.locator("#moderation-preset-apply").isDisabled());assert.match(await page.locator("#moderation-preset-status").textContent(),/Csökkentsd/);
 await library.getByRole("checkbox",{name:"Ismétlés",exact:true}).uncheck();await page.locator("#moderation-preset-apply").click();
 const d=JSON.parse(await page.locator("#draft").inputValue());assert.equal(d.moderation.rules.length,32);assert.deepEqual(d.moderation.rules.slice(0,31),existing);assert.equal(d.moderation.rules[31].kind,"link");assert.equal(d.moderation.rules[31].enabled,false);
 await page.locator("#moderation-preset-preview").click();assert.match(await page.locator("#moderation-preset-status").textContent(),/0 szabad szabályhely/);assert.ok(await page.locator("#moderation-preset-apply").isDisabled());assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});

test("V3 moderation lists actual conditions and effects; keyboard opens just the selected rule",async t=>{
 const {page,calls,errors}=await launch(t,[capRule(),{id:"rule-two",kind:"link",enabled:false,allowDomains:[],allowSubdomains:false,minLinks:2,action:{kind:"warn"},exemptRoles:[],steps:[]}],"dry-run");
 const rows=page.locator("#moderationRules .v3-rule-row");
 assert.equal(await rows.count(),2);assert.equal(await page.locator("#moderationRules details[open]").count(),0);
 assert.match(await rows.first().locator("summary").textContent(),/Nagybetűk.*82.*30 mp némítás.*Engedélyezett/);
 assert.match(await rows.last().locator("summary").textContent(),/Minimum link: 2.*Figyelmeztetés.*Kikapcsolt/);
 assert.equal(await page.locator("#moderationAllow").isVisible(),false);
 await rows.first().locator("summary").focus();await page.keyboard.press("Enter");
 assert.equal(await rows.first().locator(".v3-rule-fields").isVisible(),true);
 assert.equal(await rows.last().locator(".v3-rule-fields").isVisible(),false);
 await rows.first().getByRole("checkbox",{name:"VIP",exact:true}).check();
 assert.equal(await rows.first().getByRole("checkbox",{name:"VIP",exact:true}).isChecked(),true);
 assert.equal(await rows.first().getByRole("checkbox",{name:"VIP",exact:true}).evaluate(n=>n===document.activeElement),true);
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));}
 await page.locator("#moderation-settings summary").click();assert.equal(await page.locator("#moderationAllow").inputValue(),"123");
 assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});
