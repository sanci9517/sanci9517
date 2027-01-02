import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
const base=new URL("../../public/",import.meta.url);
const initial=[
 {id:"one",trigger:"szia",template:"Szia, NÉV!",category:"Közösség",enabled:true,aliases:["hello"]},
 {id:"two",trigger:"jatek",template:"Játék.",category:"Adás",enabled:false}
];
async function launch(t,options={}){
 let currentRevision=1,currentCommands=structuredClone(initial);const fixtureDraft=()=>({prefix:"?",commands:currentCommands,timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}});
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:900}}),calls=[],errors=[];page.on("pageerror",error=>errors.push(error.message));
 const allowed=/^(admin-chatbot(?:-[\w-]+)?\.(?:html|css|js)|admin-integrations\.css|admin-stream-workspace\.css)$/;
 await page.route("https://creator.test/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==="/api/admin/community/quotes"){calls.push("quotes");assert.equal(route.request().method(),"GET");return route.fulfill({status:200,json:{code:"ok",context:"a".repeat(64),sampledAt:Date.now(),runtimeReadiness:{managed:false,private:false},quotes:[{quoteId:"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",revision:4,text:"Creator idézet",state:"active",createdAtMs:1,updatedAtMs:1}]}});}
  if(path.startsWith("/api/admin/chatbot/")){
   calls.push(path.split("/").at(-1));
   if(path.endsWith("/status"))return route.fulfill({status:200,json:{ok:true,data:{draftRevision:currentRevision,draft:fixtureDraft(),activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[]}}});
   if(options.history&&path.endsWith("/managed-config-diff")){
    const blocked=options.history.blocked;return route.fulfill({status:200,json:{ok:true,data:{scope:"managed-command-release",fullRestoreAvailable:false,draftRevision:currentRevision,available:true,activationVersion:7,releaseDraftRevision:1,releasePaused:true,identical:false,sections:[{key:"commands",draftCount:2,activeCount:2,orderChanged:false,changes:[{id:"one",label:"szia",kind:"changed",fields:["template","publicListed"]}]}],settings:[],canRestore:!blocked,restoreBlocker:blocked?"incompatible-draft":null,restoreIssues:blocked?[{kind:"timer",id:"own-timer",commandId:"missing",reason:"missing_command"}]:[],restoreIssuesTruncated:false}}});
   }
   if(options.history&&path.endsWith("/restore-managed-commands")){
    assert.deepEqual(route.request().postDataJSON(),{confirm:true,expectedDraftRevision:currentRevision,expectedActivationVersion:7,expectedReleaseDraftRevision:1});currentRevision++;currentCommands=[{...initial[0],template:"Restored"},initial[1]];return route.fulfill({status:200,json:{ok:true,data:{scope:"managed-command-release",revision:currentRevision,activationVersion:7,releaseDraftRevision:1,draft:fixtureDraft()}}});
   }
   if(path.endsWith("/named-counters"))return route.fulfill({status:200,json:{code:"ok",counters:[{counterId:"wins",revision:1,value:77,archived:false,updatedAtMs:1},{counterId:"hidden",revision:2,value:99,archived:true,updatedAtMs:1}]}});
   return route.fulfill({status:500,json:{ok:false,error:"unexpected"}});
  }
  const file=path==="/admin/chatbot"?"admin-chatbot.html":path.slice(1);
  if(!allowed.test(file)&&!["assets/admin-chatbot-named-counters.js","assets/admin-chatbot-named-counters.css","assets/admin-community-quote-library.js","assets/admin-community-quote-library.css","assets/admin-chatbot-quote-command.js","assets/admin-community-quote-sample.js","assets/admin-chatbot-point-drop-status.js","assets/admin-chatbot-reward-status.js","assets/admin-chatbot-reward-web.js","assets/admin-chatbot-reward-cover.js","assets/admin-chatbot-viewer-auth.js","assets/admin-chatbot-viewer-history.js","assets/admin-chatbot-viewer-redeem.js","assets/admin-community-point-drop-drafts.js","assets/admin-community-point-drop-sessions.js","assets/admin-community-point-drop-chat-controls.js"].includes(file))return route.fulfill({status:404});
  return route.fulfill({status:200,body:await readFile(new URL(file,base),"utf8"),contentType:file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html"});
 });
 await page.goto("https://creator.test/admin/chatbot");await page.waitForFunction(()=>!document.getElementById("save").disabled);await page.locator("#bot-commands-tab").click();return {page,calls,errors};
}
test("variable picker inserts at remembered selection, keeps other commands untouched, and previews synthetic/live-only data",async t=>{
 const {page,calls,errors}=await launch(t);const parse=async()=>JSON.parse(await page.locator("#draft").inputValue());
 const card=page.locator(".command-card").first(),reply=card.getByLabel("Válasz",{exact:true}),picker=card.locator(".command-variables");
 assert.equal(await page.locator("#named-counter-panel").count(),1);assert.equal(await page.locator("#commands + [data-quote-library]").count(),1);assert.equal(calls.includes("named-counters"),false);
 await card.locator(".v3-command-open").click();await picker.locator("summary").click();assert.equal(await picker.getByLabel("Válaszba illeszthető adat").locator("option").count(),61);
 await reply.focus();await reply.evaluate(el=>el.setSelectionRange(6,9));await picker.getByRole("button",{name:"Beillesztés a kurzorhoz"}).click();
 assert.equal(await reply.inputValue(),"Szia, {{user.display_name}}!");assert.equal((await parse()).commands[0].template,"Szia, {{user.display_name}}!");assert.deepEqual((await parse()).commands[1],initial[1]);assert.match(await picker.locator(".command-variable-example").textContent(),/Szia, TesztNéző!/);
 await reply.fill("Most: ");await picker.getByLabel("Válaszba illeszthető adat").selectOption("stream.game");await picker.getByRole("button",{name:"Beillesztés a kurzorhoz"}).click();assert.equal((await parse()).commands[0].template,"Most: {{stream.game}}");assert.match(await picker.locator(".command-variable-example").textContent(),/Tesztjáték/);
 await picker.getByLabel("Minta adásállapota").selectOption("offline");assert.match(await picker.locator(".command-variable-example").textContent(),/Valódi futáskor ilyen esetben nincs válasz/);
 await reply.fill("X {{nem.letezik}}");assert.match(await picker.locator(".command-variable-example").textContent(),/Ismeretlen változó/);
 await reply.fill("{{random.choice}}");await picker.getByLabel("Válaszba illeszthető adat").selectOption("random.choice");assert.match(await picker.textContent(),/2–10 különböző/);assert.match(await picker.locator(".command-variable-example").textContent(),/pizza/);
 for(const [name,example] of [["user.roles","viewer, moderator"],["args.count","2"],["args.mention","mintanezo"],["user.login","tesztnezo"],["user.id","102"],["channel.id","100"],["command.invoked","parancs"],["commands.public","!info, !menetrend"],["channel.followers","1234"],["channel.subscribers","56"],["random.number","7"],["math.add","8"],["math.sub","-2"],["math.mul","15"],["math.div","2.5"],["text.repeat","🎮🎮🎮"],["math.round","1.01"],["text.url_encode","Szia%20vil%C3%A1g"],["text.url_decode","Szia világ"],["clock.utc_iso","2026-03-29T01:30:00.000Z"],["clock.budapest_time","03:30:00"],["clock.utc_date_hu","2026. március 29."],["clock.utc_time_hu","01:30:00"],["clock.utc_date_en","March 29, 2026"],["clock.utc_time_en","01:30:00 AM"],["clock.budapest_date_hu","2026. március 29."],["clock.budapest_time_hu","03:30:00"],["clock.budapest_date_en","March 29, 2026"],["clock.budapest_time_en","03:30:00 AM"]]){await reply.fill("Eredmény: ");await picker.getByLabel("Válaszba illeszthető adat").selectOption(name);await picker.getByRole("button",{name:"Beillesztés a kurzorhoz"}).click();assert.equal((await parse()).commands[0].template,"Eredmény: {{"+name+"}}");assert.ok((await picker.locator(".command-variable-example").textContent()).includes(example));}
 for(const [name,example] of [["stream.title","Tesztadás címe"],["stream.category_id","123"],["stream.uptime_human_en","1 hour 30 minutes"]]){await reply.fill("Adás: ");await picker.getByLabel("Minta adásállapota").selectOption("live");await picker.getByLabel("Válaszba illeszthető adat").selectOption(name);await picker.getByRole("button",{name:"Beillesztés a kurzorhoz"}).click();assert.equal((await parse()).commands[0].template,"Adás: {{"+name+"}}");assert.ok((await picker.locator(".command-variable-example").textContent()).includes(example));await picker.getByLabel("Minta adásállapota").selectOption("offline");assert.match(await picker.locator(".command-variable-example").textContent(),/Valódi futáskor ilyen esetben nincs válasz/);}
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

test("primary managed history separately compares exact saved commands, names dependencies and confirms only draft restore",async t=>{
 const options={history:{blocked:true}}, {page,calls,errors}=await launch(t,options);let approve=false;page.on("dialog",d=>approve?d.accept():d.dismiss());await page.locator("#bot-overview-tab").click();
 const panel=page.locator("#bot-managed-config-comparison"),compare=panel.locator("#bot-managed-config-diff-load"),restore=panel.locator("#bot-managed-config-restore");
 assert.deepEqual(calls,["status"]);assert.equal(await restore.isDisabled(),true);
 await compare.click();await panel.getByText("Időzítő · own-timer · parancs: missing · A hivatkozott parancs hiányozna.").waitFor();
 assert.equal(await restore.isDisabled(),true);assert.match(await panel.textContent(),/publicListed/);assert.deepEqual(calls,["status","managed-config-diff"]);
 options.history.blocked=false;await compare.click();await page.waitForFunction(()=>!document.getElementById("bot-managed-config-restore").disabled);
 await page.locator("#draft").evaluate(el=>{el.value+=" ";el.dispatchEvent(new Event("input"));});assert.equal(await restore.isDisabled(),true);
 await page.locator("#draft").evaluate(el=>{el.value=el.value.trimEnd();el.dispatchEvent(new Event("input"));});assert.equal(await restore.isDisabled(),false);
 await restore.click();assert.ok(!calls.includes("restore-managed-commands"));approve=true;await restore.click();await page.waitForFunction(()=>JSON.parse(document.getElementById("draft").value).commands[0].template==="Restored");
 assert.ok(calls.includes("restore-managed-commands"));assert.ok(!calls.includes("activate"));assert.equal(await restore.isDisabled(),true);assert.deepEqual(errors,[]);
});

test("primary quote binding uses an explicit exact revision, changes only the disabled local draft",async t=>{
 const {page,calls,errors}=await launch(t);const card=page.locator(".command-card").filter({hasText:"jatek"}).first();
 await card.locator(".v3-command-open").click();const panel=card.locator(".quote-command-binding");await panel.locator("summary").click();assert.equal(calls.includes("quotes"),false);
 await panel.getByRole("button",{name:"Idézetek betöltése"}).click();await panel.getByLabel("Creator idézet · v4").check();
 assert.equal(await panel.getByRole("button",{name:"Piszkozat előnézete"}).isDisabled(),true);
 await panel.getByLabel(/kijelölt verziók szövege/iu).check();await panel.getByRole("button",{name:"Piszkozat előnézete"}).click();
 const before=JSON.parse(await page.locator("#draft").inputValue());assert.equal(before.commands[1].quoteBinding,undefined);
 await panel.getByRole("button",{name:"Kikapcsolt piszkozatba"}).click();
 await page.waitForFunction(()=>JSON.parse(document.getElementById("draft").value).commands[1].quoteBinding);
 const after=JSON.parse(await page.locator("#draft").inputValue());assert.deepEqual(after.commands[1].quoteBinding,{quotes:[{quoteId:"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",revision:4}],discloseToChat:true});assert.equal(after.commands[1].enabled,false);assert.equal(after.commands[1].template,"{{random.choice}}");assert.deepEqual(after.commands[0],initial[0]);assert.deepEqual(calls,["status","quotes"]);assert.deepEqual(errors,[]);
 const afterPanel=card.locator(".quote-command-binding");if(!await afterPanel.evaluate(e=>e.open))await afterPanel.locator("summary").click();
 await afterPanel.getByRole("button",{name:"Idézetkötés eltávolítása"}).click();await afterPanel.getByRole("button",{name:"Kikapcsolt piszkozatba"}).click();
 const removed=JSON.parse(await page.locator("#draft").inputValue()).commands[1];assert.equal(removed.quoteBinding,undefined);assert.equal(removed.enabled,false);assert.deepEqual(calls,["status","quotes"]);
});

test("primary point-drop status disclosure exact local disabled draft, owner/mod roles and no silent duplication",async t=>{
 const {page,calls,errors}=await launch(t);const parse=async()=>JSON.parse(await page.locator("#draft").inputValue());
 const card=page.locator(".command-card").last();await card.locator(".v3-command-open").click();
 let panel=card.locator(".point-drop-status-command");await panel.locator("summary").click();
 const preview=panel.getByRole("button",{name:"Állapotparancs előnézete"});assert.equal(await preview.isDisabled(),true);
 await panel.getByLabel(/Engedélyezem az összesített pontesőállapot/u).check();await panel.getByLabel(/hitelesített saját csatorna moderátorai/u).check();await preview.click();
 assert.match(await panel.locator("pre").textContent(),/Tulajdonos és hitelesített moderátorok/u);
 assert.equal((await parse()).commands[1].pointDropStatusDisclosure,undefined);
 await panel.getByRole("button",{name:"Piszkozat módosításának megerősítése"}).click();
 const d=await parse();assert.equal(d.commands[1].pointDropStatusDisclosure,true);assert.equal(d.commands[1].enabled,false);assert.equal(d.commands[1].template,"{{pointdrop.status}}");assert.deepEqual(d.commands[1].roles,{anyOf:["owner","moderator"],allOf:[],noneOf:[],ownerBypass:false});assert.deepEqual(d.commands[0],initial[0]);
 assert.equal(await card.getByRole("checkbox",{name:"Nyilvános parancslistában szerepelhet"}).isDisabled(),true);
 await card.locator(".command-duplicate").click();assert.equal((await parse()).commands.length,2);
 panel=card.locator(".point-drop-status-command");await panel.locator("summary").click();await panel.getByRole("button",{name:"Állapotkötés eltávolítása"}).click();await panel.getByRole("button",{name:"Piszkozat módosításának megerősítése"}).click();
 const removed=await parse();assert.equal(removed.commands[1].pointDropStatusDisclosure,undefined);assert.equal(removed.commands[1].enabled,false);assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});

test("primary own reward status disclosure exact local disabled draft, voluntary self-only and no silent duplication",async t=>{
 const {page,calls,errors}=await launch(t);const parse=async()=>JSON.parse(await page.locator("#draft").inputValue());
 const card=page.locator(".command-card").last();await card.locator(".v3-command-open").click();
 let panel=card.locator(".reward-status-command");await panel.locator("summary").click();
 const preview=panel.getByRole("button",{name:"Beváltásállapot előnézete"});assert.equal(await preview.isDisabled(),true);
 await panel.getByLabel(/Engedélyezem, hogy a néző saját/u).check();await preview.click();
 assert.match(await panel.locator("pre").textContent(),/Saját utolsó 2 beváltásod/u);
 assert.equal((await parse()).commands[1].rewardStatusDisclosure,undefined);
 await panel.getByRole("button",{name:"Piszkozat módosításának megerősítése"}).click();
 const d=await parse();assert.equal(d.commands[1].rewardStatusDisclosure,true);assert.equal(d.commands[1].enabled,false);assert.equal(d.commands[1].template,"{{reward.status}}");assert.deepEqual(d.commands[1].roles,{anyOf:[],allOf:[],noneOf:[],ownerBypass:false});assert.deepEqual(d.commands[0],initial[0]);
 assert.equal(await card.getByRole("checkbox",{name:"Nyilvános parancslistában szerepelhet"}).isDisabled(),true);
 await card.locator(".command-duplicate").click();assert.equal((await parse()).commands.length,2);
 panel=card.locator(".reward-status-command");await panel.locator("summary").click();await panel.getByRole("button",{name:"Beváltásállapot-kötés eltávolítása"}).click();await panel.getByRole("button",{name:"Piszkozat módosításának megerősítése"}).click();
 const removed=await parse();assert.equal(removed.commands[1].rewardStatusDisclosure,undefined);assert.equal(removed.commands[1].enabled,false);assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});

test('P2.1 BR02 actual both authenticated command shells: current/changed/archived/missing exact quote revisions, shared sample gates and local disabled compiler',async t=>{
 const {register}=await import('node:module');register(new URL('../ts-extension-loader.mjs',import.meta.url));
 const {compileDraft,syntheticIdentity}=await import('../../src/core/chatbot-workspace.ts');
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());const colors=new Map();
 const qid=i=>'aaaaaaaa-aaaa-aaaa-aaaa-'+String(i).padStart(12,'0');
 for(const primary of [true,false])for(const theme of ['dark','light']){
  const name=(primary?'primary':'peer')+'-'+theme,origin='https://quote-binding-'+name+'.test',page=await browser.newPage({viewport:{width:390,height:900}}),calls=[],writes=[],errors=[],at=Date.now(),prefs={ownerUserId:'fixture-'+name,theme,experience:'advanced',focusModules:[],recentRoutes:[],revision:1};let sampledAt=at,mode='ok',delayStart=null,delayRelease=null;page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(at)});
  const stored={prefix:'!',commands:[{id:'bound',trigger:'quote',template:'{{random.choice}}',enabled:false,globalCooldownSeconds:5,userCooldownSeconds:15,quoteBinding:{quotes:[{quoteId:qid(1),revision:1},{quoteId:qid(2),revision:1},{quoteId:qid(3),revision:1},{quoteId:qid(4),revision:1}],discloseToChat:true}},{id:'other',trigger:'other',template:'Private other '+name,enabled:false,aliases:['else']}],timers:[],moderation:{mode:'dry-run',allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}};
  const row=(i,state,revision,label,age)=>({quoteId:qid(i),revision,text:label+' '+name,state,createdAtMs:sampledAt-age,updatedAtMs:sampledAt-age});
  const rows=()=>[row(1,'active',1,'Árvíz',4000),row(2,'active',2,'Changed',3000),row(3,'archived',2,'Archived',2000),row(5,'active',1,'Fresh',1000)];
  await page.route('**/*',async r=>{const req=r.request(),url=new URL(req.url()),path=url.pathname;if(url.origin!==origin)return r.abort();
   if(path==='/api/auth/session')return r.fulfill({json:{ok:true,data:{authenticated:true,user:{id:prefs.ownerUserId,role:'admin'}}}});
   if(path==='/api/admin/ui-preferences')return r.fulfill({json:{ok:true,data:prefs}});
   if(path==='/api/admin/community/quotes'){calls.push(req.method());assert.equal(req.method(),'GET');if(mode==='disabled')return r.fulfill({status:503,json:{code:'disabled'}});if(mode==='denied')return r.fulfill({status:403,json:{code:'authorization_changed'}});const list=rows(),runtimeReadiness={managed:!primary,private:false};if(mode==='delay'){delayStart?.();await new Promise(resolve=>{delayRelease=resolve;});}if(mode==='order')list.reverse();if(mode==='malformed')list[0].state='archived';if(mode==='duplicate')list[1].quoteId=list[0].quoteId;if(mode==='field')list[0].actorId='private';if(mode==='future')list[0].updatedAtMs=sampledAt+1;if(mode==='gate')runtimeReadiness.private='enabled';return r.fulfill({json:{code:'ok',context:'a'.repeat(64),sampledAt:mode==='stale'?sampledAt-120000:sampledAt,quotes:list,runtimeReadiness}});}
   if(path==='/api/admin/chatbot/status')return r.fulfill({json:{ok:true,data:{draftRevision:1,draft:stored,activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[],tenantOAuthRedirectConfigured:false,managedPointsReadAvailable:false}}});
   if(path.startsWith('/api/')){if(req.method()!=='GET')writes.push([req.method(),path]);return r.fulfill({status:503,json:{ok:false,error:'FIXTURE_ONLY'}});}
   const asset=path==='/admin/chatbot'?(primary?'admin-chatbot.html':'admin-tenant-chatbot.html'):path.slice(1);if(!/^(?:admin-[\w-]+\.(?:html|css|js)|assets\/[\w-]+\.(?:js|css))$/u.test(asset))return r.fulfill({status:404});let body;try{body=await readFile(new URL(asset,base),'utf8');}catch{return r.fulfill({status:404});}if(asset==='assets/admin-community-quote-sample.js')assert.equal(url.search,'?v=1');if(asset==='assets/admin-chatbot-quote-command.js')assert.equal(url.search,'?v=2-review');if(asset==='assets/admin-community-quote-library.css')assert.equal(url.search,'?v=7-point-drop-review');return r.fulfill({body,contentType:asset.endsWith('.html')?'text/html':asset.endsWith('.css')?'text/css':'text/javascript'});
  });
  await page.goto(origin+'/admin/chatbot');await page.waitForFunction(theme=>document.documentElement.dataset.theme===theme,theme);await page.waitForFunction(()=>!document.getElementById('save').disabled);await page.waitForLoadState('networkidle');if(primary){await page.locator('#bot-commands-tab').click();await page.locator('.command-card').filter({hasText:'quote'}).first().locator('.v3-command-open').click();}
  const panel=page.locator('.quote-command-binding').first(),load=panel.getByRole('button',{name:'Idézetek betöltése'}),status=panel.locator('[role=status]'),preview=panel.getByRole('button',{name:'Piszkozat előnézete'}),confirm=panel.getByRole('button',{name:'Kikapcsolt piszkozatba'}),search=panel.getByLabel('Idézet keresése'),sample=panel.locator('[data-quote-sample]'),review=panel.locator('[data-quote-bound-review]'),consent=panel.getByLabel(/kijelölt verziók szövege/iu);
  await panel.locator('summary').click();assert.equal(calls.length,0);await load.click();await status.getByText(/Válassz legfeljebb/u).waitFor();assert.equal(await review.locator('li').count(),4);for(const state of ['current','changed','archived','missing'])assert.equal(await review.locator('[data-bound-state='+state+']').count(),1);assert.match(await panel.locator('[data-quote-runtime]').textContent(),primary?/központi bot KIKAPCSOLVA; saját bot KIKAPCSOLVA/u:/központi bot engedélyezett; saját bot KIKAPCSOLVA/u);assert.match(await sample.textContent(),/3 aktív, 1 archivált.*60 mp/u);assert.equal(await panel.getByLabel('Árvíz '+name+' · v1').isChecked(),true);assert.equal(await panel.getByLabel('Changed '+name+' · v2').isChecked(),false);assert.equal(await panel.getByLabel('Archived '+name+' · v2').count(),0);
  colors.set(name,await page.evaluate(()=>getComputedStyle(document.body).backgroundColor));for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),name+' '+width);assert.ok(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+2));}
  await search.fill('CHANGED');assert.equal(await panel.locator('[data-quote-choices] input').count(),1);await panel.getByLabel('Changed '+name+' · v2').check();await consent.check();await preview.click();assert.match(await panel.locator('pre').textContent(),/Árvíz.*\nChanged/u);await search.fill('Fresh');assert.ok(!(await confirm.isVisible()));assert.match(await panel.locator('[data-quote-selection]').textContent(),/2 \/ 20/u);await search.fill('');await preview.click();assert.ok(await confirm.isVisible());await page.clock.fastForward(61000);sampledAt+=61000;assert.ok(await preview.isDisabled());assert.equal(await review.textContent(),'');assert.equal(await sample.textContent(),'');assert.match(await status.textContent(),/lejárt/u);
  for(const modeValue of ['order','malformed','duplicate','field','future','gate','stale','disabled','denied']){mode=modeValue;await load.click();await status.getByText(/nem elérhető/u).waitFor();assert.ok(await preview.isDisabled());assert.equal(await review.textContent(),'');assert.equal(await panel.locator('[data-quote-runtime]').textContent(),'');}
  mode='ok';await load.click();await status.getByText(/Válassz legfeljebb/u).waitFor();await panel.locator('summary').click();await panel.locator('summary').click();assert.equal(await review.textContent(),'');assert.ok(await preview.isDisabled());await load.click();await status.getByText(/Válassz legfeljebb/u).waitFor();
  if(primary&&theme==='dark'){await page.locator('#bot-timers-tab').click();await page.locator('#bot-commands-tab').click();assert.equal(await review.textContent(),'');await load.click();await status.getByText(/Válassz legfeljebb/u).waitFor();await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden;delete document.visibilityState;document.dispatchEvent(new Event('visibilitychange'));});assert.equal(await review.textContent(),'');mode='delay';const started=new Promise(resolve=>delayStart=resolve);await load.click();await started;await panel.locator('summary').click();await panel.locator('summary').click();delayRelease();mode='ok';await page.waitForLoadState('networkidle');assert.equal(await sample.textContent(),'');await load.click();await status.getByText(/Válassz legfeljebb/u).waitFor();await page.evaluate(()=>window.dispatchEvent(new HashChangeEvent('hashchange')));assert.equal(await sample.textContent(),'');await load.click();await status.getByText(/Válassz legfeljebb/u).waitFor();}
  if(primary&&theme==='dark'){await panel.getByLabel('Changed '+name+' · v2').check();await consent.check();await preview.click();assert.ok(await confirm.isVisible());await page.locator('#draft').evaluate(el=>{const d=JSON.parse(el.value);d.commands[0].category='Changed local category';el.value=JSON.stringify(d);el.dispatchEvent(new Event('input',{bubbles:true}));});assert.ok(!(await confirm.isVisible()));assert.equal(await review.textContent(),'');assert.equal(JSON.parse(await page.locator('#draft').inputValue()).commands[0].quoteBinding.quotes.length,4);await load.click();await status.getByText(/Válassz legfeljebb/u).waitFor();}
  if(theme==='light'){assert.deepEqual(JSON.parse(await page.locator('#draft').inputValue()).commands,stored.commands);await page.evaluate(()=>document.dispatchEvent(new CustomEvent('chatbot-workspace-invalidated')));await page.waitForFunction(()=>{const box=document.querySelector('.quote-command-binding');if(!box)return document.getElementById('save').disabled;const buttons=[...box.querySelectorAll('button')];return buttons.find(b=>b.textContent==='Idézetek betöltése')?.disabled&&buttons.find(b=>b.textContent==='Piszkozat előnézete')?.disabled&&!box.querySelector('[data-quote-bound-review]')?.textContent;});}
  else{await panel.getByLabel('Changed '+name+' · v2').check();await consent.check();await preview.click();assert.ok(await confirm.isVisible());await confirm.click();const after=JSON.parse(await page.locator('#draft').inputValue());assert.equal(after.commands[0].enabled,false);assert.deepEqual(after.commands[0].quoteBinding,{quotes:[{quoteId:qid(1),revision:1},{quoteId:qid(2),revision:2}],discloseToChat:true});assert.deepEqual(after.commands[1],stored.commands[1]);const compiled=compileDraft(after,syntheticIdentity(primary?'site-default':'creator_b'),1);assert.ok(compiled.ok,JSON.stringify(compiled));assert.deepEqual(compiled.draft.commands[0].quoteBinding,after.commands[0].quoteBinding);assert.equal(compiled.draft.commands[0].enabled,false);}
  assert.ok(calls.every(m=>m==='GET'));assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);await page.close();
 }
 assert.notEqual(colors.get('primary-dark'),colors.get('primary-light'));assert.notEqual(colors.get('peer-dark'),colors.get('peer-light'));
});

test('P2.1 BR09 shared own reward-status gate and local consent in actual authenticated both shells, themes and viewport widths',async t=>{
 const {register}=await import('node:module');register(new URL('../ts-extension-loader.mjs',import.meta.url));const {compileDraft,syntheticIdentity}=await import('../../src/core/chatbot-workspace.ts');
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});t.after(()=>browser.close());const colors=new Map();
 for(const primary of [true,false])for(const theme of ['dark','light']){
  const name=(primary?'primary':'peer')+'-'+theme,origin='https://reward-status-'+name+'.test',page=await browser.newPage({viewport:{width:390,height:900}}),calls=[],writes=[],errors=[],at=Date.now(),prefs={ownerUserId:'fixture-'+name,theme,experience:'advanced',focusModules:[],recentRoutes:[],revision:1};let sampledAt=at,mode=primary?'gate_off':'schema_ready';page.on('pageerror',e=>errors.push(e.message));await page.clock.install({time:new Date(at)});
  const stored={prefix:'!',commands:[{id:'bound',trigger:'ownstatus',template:'Own '+name,enabled:false},{id:'other',trigger:'other',template:'Private other '+name,enabled:false,aliases:['else']}],timers:[],moderation:{mode:'dry-run',allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}};
  const review=()=>({source:'stored_managed_reward_status',liveProviderCheck:false,sampledAtMs:sampledAt,stage:mode,releaseKnown:true,storedActivation:{activationVersion:primary?7:3,draftRevision:1,paused:false,loyalty:!primary,viewerRewards:!primary,boundCommandIds:primary?[]:['bound'],binding:primary?'unverified':'matched'}});
  await page.route('**/*',async r=>{const req=r.request(),url=new URL(req.url()),path=url.pathname;if(url.origin!==origin)return r.abort();
   if(path==='/api/auth/session')return r.fulfill({json:{ok:true,data:{authenticated:true,user:{id:prefs.ownerUserId,role:'admin'}}}});
   if(path==='/api/admin/ui-preferences')return r.fulfill({json:{ok:true,data:prefs}});
   if(path==='/api/admin/chatbot/status'){calls.push('status');return r.fulfill({json:{ok:true,data:{draftRevision:1,draft:stored,activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[],tenantOAuthRedirectConfigured:false,managedPointsReadAvailable:false,managedRewardStatus:review()}}});}
   if(path.startsWith('/api/')){if(req.method()!=='GET')writes.push([req.method(),path]);return r.fulfill({status:503,json:{ok:false,error:'FIXTURE_ONLY'}});}
   const asset=path==='/admin/chatbot'?(primary?'admin-chatbot.html':'admin-tenant-chatbot.html'):path.slice(1);if(!/^(?:admin-[\w-]+\.(?:html|css|js)|assets\/[\w-]+\.(?:js|css))$/u.test(asset))return r.fulfill({status:404});let body;try{body=await readFile(new URL(asset,base),'utf8');}catch{return r.fulfill({status:404});}if(asset==='assets/admin-chatbot-reward-status.js')assert.equal(url.search,'?v=2');return r.fulfill({body,contentType:asset.endsWith('.html')?'text/html':asset.endsWith('.css')?'text/css':'text/javascript'});
  });
  await page.goto(origin+'/admin/chatbot');await page.waitForFunction(theme=>document.documentElement.dataset.theme===theme,theme);await page.waitForFunction(()=>!document.getElementById('save').disabled);await page.waitForLoadState('networkidle');if(primary){await page.locator('#bot-commands-tab').click();await page.locator('.command-card').filter({hasText:'ownstatus'}).first().locator('.v3-command-open').click();}
  const panel=page.locator('.reward-status-command').first(),ready=panel.locator('[data-reward-status-readiness]'),preview=panel.getByRole('button',{name:'Beváltásállapot előnézete'}),confirm=panel.getByRole('button',{name:'Piszkozat módosításának megerősítése'}),consent=panel.getByLabel(/Engedélyezem, hogy a néző saját/u);
  await panel.locator('summary').click();assert.match(await ready.textContent(),primary?/Külön futtatási kapu zárva.*v7.*bot-kötés nem igazolt/u:/Séma és futtatási feltételek ellenőrizve.*v3.*tárolt bot-kötés egyezik/u);assert.match(await ready.textContent(),/nem élő Twitch-ellenőrzés/u);assert.ok(await preview.isDisabled());assert.equal(calls.length,1);
  colors.set(name,await page.evaluate(()=>getComputedStyle(document.body).backgroundColor));for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),name+' '+width);assert.ok(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+2));}
  await consent.check();await preview.click();assert.match(await panel.locator('pre').textContent(),/helyi szintetikus minta, nem valódi nézői adat/u);assert.ok(await confirm.isVisible());
  await page.clock.fastForward(61000);sampledAt+=61000;assert.ok(!(await confirm.isVisible()));assert.match(await ready.textContent(),/lejárt/u);assert.equal(JSON.parse(await page.locator('#draft').inputValue()).commands[0].rewardStatusDisclosure,undefined);
  await preview.click();await page.evaluate(()=>window.dispatchEvent(new HashChangeEvent('hashchange')));assert.ok(!(await confirm.isVisible()));assert.ok(await preview.isDisabled());
  await consent.check();await preview.click();await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));delete document.hidden;});assert.ok(!(await confirm.isVisible()));assert.ok(await preview.isDisabled());
  if(theme==='light'){await page.evaluate(()=>document.dispatchEvent(new CustomEvent('chatbot-workspace-invalidated')));await page.waitForFunction(()=>{const box=document.querySelector('.reward-status-command');if(!box)return document.getElementById('save').disabled;return [...box.querySelectorAll('button')].find(b=>b.textContent==='Beváltásállapot előnézete')?.disabled&&box.querySelector('pre')?.textContent==='';});assert.ok(!(await confirm.isVisible()));}
  else {await consent.check();await preview.click();await confirm.click();const after=JSON.parse(await page.locator('#draft').inputValue());assert.equal(after.commands[0].enabled,false);assert.equal(after.commands[0].rewardStatusDisclosure,true);assert.equal(after.commands[0].template,'{{reward.status}}');assert.deepEqual(after.commands[1],stored.commands[1]);const compiled=compileDraft(after,syntheticIdentity(primary?'site-default':'creator_b'),1);assert.ok(compiled.ok,JSON.stringify(compiled));}
  assert.deepEqual(writes,[]);assert.deepEqual(errors,[]);await page.close();
 }
 assert.notEqual(colors.get('primary-dark'),colors.get('primary-light'));assert.notEqual(colors.get('peer-dark'),colors.get('peer-light'));
});
