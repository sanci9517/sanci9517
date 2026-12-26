import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
const base=new URL("../../public/",import.meta.url);
const initial=[
 {id:"one",trigger:"szia",template:"Szia, NÉV!",category:"Közösség",enabled:true,aliases:["hello"]},
 {id:"two",trigger:"jatek",template:"Játék.",category:"Adás",enabled:false}
];
async function launch(t){
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:900}}),calls=[],errors=[];page.on("pageerror",error=>errors.push(error.message));
 const allowed=/^(admin-chatbot(?:-[\w-]+)?\.(?:html|css|js)|admin-integrations\.css|admin-stream-workspace\.css)$/;
 await page.route("https://creator.test/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path.startsWith("/api/admin/chatbot/")){
   calls.push(path.split("/").at(-1));
   if(path.endsWith("/status"))return route.fulfill({status:200,json:{ok:true,data:{draftRevision:1,draft:{prefix:"?",commands:initial,timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}},activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[]}}});
   if(path.endsWith("/named-counters"))return route.fulfill({status:200,json:{code:"ok",counters:[{counterId:"wins",revision:1,value:77,archived:false,updatedAtMs:1},{counterId:"hidden",revision:2,value:99,archived:true,updatedAtMs:1}]}});
   return route.fulfill({status:500,json:{ok:false,error:"unexpected"}});
  }
  const file=path==="/admin/chatbot"?"admin-chatbot.html":path.slice(1);
  if(!allowed.test(file)&&!["assets/admin-chatbot-named-counters.js","assets/admin-chatbot-named-counters.css"].includes(file))return route.fulfill({status:404});
  return route.fulfill({status:200,body:await readFile(new URL(file,base),"utf8"),contentType:file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html"});
 });
 await page.goto("https://creator.test/admin/chatbot");await page.waitForFunction(()=>!document.getElementById("save").disabled);await page.locator("#bot-commands-tab").click();return {page,calls,errors};
}
test("variable picker inserts at remembered selection, keeps other commands untouched, and previews synthetic/live-only data",async t=>{
 const {page,calls,errors}=await launch(t);const parse=async()=>JSON.parse(await page.locator("#draft").inputValue());
 const card=page.locator(".command-card").first(),reply=card.getByLabel("Válasz",{exact:true}),picker=card.locator(".command-variables");
 assert.equal(await page.locator("#named-counter-panel").count(),1);assert.equal(calls.includes("named-counters"),false);
 await card.locator(".v3-command-open").click();await picker.locator("summary").click();assert.equal(await picker.getByLabel("Válaszba illeszthető adat").locator("option").count(),52);
 await reply.focus();await reply.evaluate(el=>el.setSelectionRange(6,9));await picker.getByRole("button",{name:"Beillesztés a kurzorhoz"}).click();
 assert.equal(await reply.inputValue(),"Szia, {{user.display_name}}!");assert.equal((await parse()).commands[0].template,"Szia, {{user.display_name}}!");assert.deepEqual((await parse()).commands[1],initial[1]);assert.match(await picker.locator(".command-variable-example").textContent(),/Szia, TesztNéző!/);
 await reply.fill("Most: ");await picker.getByLabel("Válaszba illeszthető adat").selectOption("stream.game");await picker.getByRole("button",{name:"Beillesztés a kurzorhoz"}).click();assert.equal((await parse()).commands[0].template,"Most: {{stream.game}}");assert.match(await picker.locator(".command-variable-example").textContent(),/Tesztjáték/);
 await picker.getByLabel("Minta adásállapota").selectOption("offline");assert.match(await picker.locator(".command-variable-example").textContent(),/Valódi futáskor ilyen esetben nincs válasz/);
 await reply.fill("X {{nem.letezik}}");assert.match(await picker.locator(".command-variable-example").textContent(),/Ismeretlen változó/);
 await reply.fill("{{random.choice}}");await picker.getByLabel("Válaszba illeszthető adat").selectOption("random.choice");assert.match(await picker.textContent(),/2–10 különböző/);assert.match(await picker.locator(".command-variable-example").textContent(),/pizza/);
 for(const [name,example] of [["user.roles","viewer, moderator"],["args.count","2"],["args.mention","mintanezo"],["user.login","tesztnezo"],["user.id","102"],["channel.id","100"],["command.invoked","parancs"],["commands.public","!info, !menetrend"],["channel.followers","1234"],["channel.subscribers","56"],["random.number","7"],["math.add","8"],["math.sub","-2"],["math.mul","15"],["math.div","2.5"],["text.repeat","🎮🎮🎮"],["math.round","1.01"],["text.url_encode","Szia%20vil%C3%A1g"],["text.url_decode","Szia világ"],["clock.utc_iso","2026-03-29T01:30:00.000Z"],["clock.budapest_time","03:30:00"]]){await reply.fill("Eredmény: ");await picker.getByLabel("Válaszba illeszthető adat").selectOption(name);await picker.getByRole("button",{name:"Beillesztés a kurzorhoz"}).click();assert.equal((await parse()).commands[0].template,"Eredmény: {{"+name+"}}");assert.ok((await picker.locator(".command-variable-example").textContent()).includes(example));}
 for(const [name,example] of [["stream.title","Tesztadás címe"],["stream.category_id","123"]]){await reply.fill("Adás: ");await picker.getByLabel("Minta adásállapota").selectOption("live");await picker.getByLabel("Válaszba illeszthető adat").selectOption(name);await picker.getByRole("button",{name:"Beillesztés a kurzorhoz"}).click();assert.equal((await parse()).commands[0].template,"Adás: {{"+name+"}}");assert.ok((await picker.locator(".command-variable-example").textContent()).includes(example));await picker.getByLabel("Minta adásállapota").selectOption("offline");assert.match(await picker.locator(".command-variable-example").textContent(),/Valódi futáskor ilyen esetben nincs válasz/);}
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));}
 assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});
test("command search supports actual prefix, alias, group and enabled draft filter with count",async t=>{
 const {page,calls,errors}=await launch(t);const search=page.locator("#command-search"),filter=page.locator("#command-enabled-filter"),count=page.locator("#command-search-count");
 assert.match(await count.textContent(),/2 \/ 2/);await search.fill("?HELLO");assert.match(await count.textContent(),/1 \/ 2/);
 await search.fill("Adás");assert.match(await count.textContent(),/1 \/ 2/);await filter.selectOption("true");assert.match(await count.textContent(),/Nincs találat/);await search.fill("");assert.match(await count.textContent(),/1 \/ 2/);await filter.selectOption("false");assert.match(await count.textContent(),/1 \/ 2/);await page.locator(".command-card:visible .v3-command-open").click();await page.locator(".command-card:visible").getByRole("checkbox",{name:"Engedélyezett"}).click();assert.match(await count.textContent(),/0 \/ 2/);assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});

test("primary counter disclosure is explicit, per-command, no current value preview or automatic save",async t=>{
 const {page,calls,errors}=await launch(t);const parse=async()=>JSON.parse(await page.locator("#draft").inputValue());
 const card=page.locator(".command-card").first();await card.locator(".v3-command-open").click();
 const panel=card.locator(".command-counter-binding");await panel.locator("summary").click();
 assert.deepEqual(calls,["status"]);await panel.getByRole("button",{name:"Saját számlálók kiválasztása"}).click();
 const sel=panel.getByLabel("Parancshoz kötött számláló");await sel.locator("option[value=wins]").waitFor({state:"attached"});
 assert.equal(await sel.locator("option").count(),2);assert.ok(!(await panel.textContent()).includes("77"));await sel.selectOption("wins");
 const apply=panel.getByRole("button",{name:"Kötés alkalmazása a piszkozatban"});assert.equal(await apply.isDisabled(),true);
 await panel.getByLabel("Engedélyezem a számláló értékének megjelenítését a Twitch chatben").check();await apply.click();
 const d=await parse();assert.deepEqual(d.commands[0].counterBinding,{counterId:"wins",discloseToChat:true});assert.equal(d.commands[0].enabled,false);assert.equal(d.commands[0].template,"Számláló: {{counter.value}}");assert.deepEqual(d.commands[1],initial[1]);
 assert.equal(await card.getByRole("checkbox",{name:"Nyilvános parancslistában szerepelhet"}).isDisabled(),true);
 assert.deepEqual(calls,["status","named-counters"]);assert.deepEqual(errors,[]);
});

test("owner-only fixed counter mutation requires separate explicit confirmation and saves no draft automatically",async t=>{
 const {page,calls,errors}=await launch(t);const parse=async()=>JSON.parse(await page.locator("#draft").inputValue());
 const card=page.locator(".command-card").last();await card.locator(".v3-command-open").click();
 const panel=card.locator(".command-counter-mutation");await panel.locator("summary").click();assert.deepEqual(calls,["status"]);
 await panel.getByRole("button",{name:"Saját módosítható számlálók lekérése"}).click();
 const sel=panel.getByLabel("Módosítandó saját számláló");await sel.locator("option[value=wins]").waitFor({state:"attached"});await sel.selectOption("wins");
 const op=panel.getByLabel("Fix számlálóművelet"),amount=panel.getByLabel("Fix számlálómennyiség"),confirm=panel.getByLabel("Engedélyezem a tulajdonosi parancs fix számlálómódosítását"),apply=panel.getByRole("button",{name:"Tulajdonosi művelet alkalmazása a piszkozatban"});
 await op.selectOption("add");await amount.fill("0");await confirm.check();assert.equal(await apply.isDisabled(),true);
 await amount.fill("2");assert.equal(await confirm.isChecked(),false);await confirm.check();assert.equal(await apply.isDisabled(),false);await apply.click();
 const d=await parse();assert.deepEqual(d.commands[1].counterMutation,{counterId:"wins",operation:"add",argument:2,confirmed:true});assert.deepEqual(d.commands[1].roles,{anyOf:["owner"],allOf:[],noneOf:[],ownerBypass:false});assert.equal(d.commands[1].enabled,false);assert.equal(d.commands[1].actionRef,"named-counter:mutate");assert.deepEqual(d.commands[0],initial[0]);assert.deepEqual(calls,["status","named-counters"]);assert.deepEqual(errors,[]);
});

test("fixed UTC countdown target is a disabled local draft with exact event-clock preview",async t=>{
 const {page,calls,errors}=await launch(t);const parse=async()=>JSON.parse(await page.locator("#draft").inputValue());
 const card=page.locator(".command-card").last();await card.locator(".v3-command-open").click();
 const panel=card.locator(".command-time-target");await panel.waitFor({state:"attached"});
 await panel.evaluate(n=>n.addEventListener("toggle",e=>e.stopImmediatePropagation(),true)); // deterministically delay the native toggle initialization
 await card.getByLabel("Válasz",{exact:true}).fill("Hátra: {{time.until}}");
 await card.getByLabel("Válasz",{exact:true}).press("Tab");
 await panel.locator("summary").click();await panel.getByLabel("Rögzített célidő UTC").fill("2026-03-30T01:30");
 await panel.getByRole("button",{name:"Célidő alkalmazása a piszkozatban"}).click();
 const d=await parse();assert.equal(d.commands[1].timeTarget,"2026-03-30T01:30:00Z");assert.equal(d.commands[1].enabled,false);assert.equal(d.commands[1].template,"Hátra: {{time.until}}");assert.deepEqual(d.commands[0],initial[0]);
 assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});

test("self-followage panel requires explicit disclosure, creates disabled local draft, cannot duplicate or list",async t=>{
 const {page,calls,errors}=await launch(t);const parse=async()=>JSON.parse(await page.locator("#draft").inputValue());
 const card=page.locator(".command-card").last();await card.locator(".v3-command-open").click();
 const panel=card.locator(".command-follow-age");await panel.evaluate(n=>n.addEventListener("toggle",e=>e.stopImmediatePropagation(),true));await panel.locator("summary").click();
 const apply=panel.getByRole("button",{name:"Saját követési idő parancs alkalmazása"});assert.equal(await apply.isDisabled(),true);
 await panel.getByLabel("Engedélyezem a kérdező saját követési időtartamának chatbeli megjelenítését.").check();
 await apply.click();const d=await parse();assert.equal(d.commands[1].followAgeDisclosure,true);assert.equal(d.commands[1].enabled,false);assert.equal(d.commands[1].template,"Követési időd: {{user.follow_age}}");assert.equal(d.commands[1].replyMode,"reply");assert.deepEqual(d.commands[0],initial[0]);
 assert.equal(await card.getByRole("checkbox",{name:"Nyilvános parancslistában szerepelhet"}).isDisabled(),true);
 await card.locator(".command-duplicate").click();assert.equal((await parse()).commands.length,2);
 await panel.locator("summary").click();await panel.getByRole("button",{name:"Követési idő engedély eltávolítása"}).click();
 const cleared=await parse();assert.equal(cleared.commands[1].followAgeDisclosure,undefined);assert.equal(cleared.commands[1].enabled,false);
 assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});
