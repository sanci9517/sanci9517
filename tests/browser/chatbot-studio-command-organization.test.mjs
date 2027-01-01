import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
const base=new URL("../../public/",import.meta.url);
const initial=[
 {id:"one",trigger:"szia",template:"Szia!",category:"Közösség",tags:["Kezdők","Üdvözlés"],enabled:true,aliases:["hello","szia_copy"],globalCooldownSeconds:18},
 {id:"two",trigger:"valassz",template:"{{random.choice}}",category:"Játék",tags:["Kezdők","Mini"],enabled:false,availability:"live"},
 {id:"three",trigger:"szabaly",template:"Tisztelet.",category:"Közösség",tags:["Szabály","a","b","c","d","e","f","g"],enabled:true},
 {id:"four",trigger:"info",template:"{{args[9]}}",enabled:false}
];
async function launch(t,{commands=initial,timers=[],flows=[]}={}){
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:900}}),calls=[],errors=[],dialogs=[];page.on("pageerror",error=>errors.push(error.message));let approve=false;page.on("dialog",d=>{dialogs.push(d.message());approve?d.accept():d.dismiss();});
 const allowed=/^(admin-chatbot(?:-[\w-]+)?\.(?:html|css|js)|admin-integrations\.css|admin-stream-workspace\.css)$/;
 await page.route("https://creator.test/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path.startsWith("/api/admin/chatbot/")){
   calls.push(path.split("/").at(-1));
   if(path.endsWith("/status"))return route.fulfill({status:200,json:{ok:true,data:{draftRevision:1,draft:{prefix:"?",commands,timers,moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows,loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}},activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[]}}});
   return route.fulfill({status:500,json:{ok:false,error:"unexpected"}});
  }
  const file=path==="/admin/chatbot"?"admin-chatbot.html":path.slice(1);
  if(!allowed.test(file))return route.fulfill({status:404});
  return route.fulfill({status:200,body:await readFile(new URL(file,base),"utf8"),contentType:file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html"});
 });
 await page.goto("https://creator.test/admin/chatbot");await page.waitForFunction(()=>!document.getElementById("save").disabled);await page.locator("#bot-commands-tab").click();await page.locator("#command-refine > summary").click();await page.locator("#command-selection-tools > summary").click();return {page,calls,errors,dialogs,confirm(){approve=true;},dismiss(){approve=false;}};
}

test("presentation sort leaves the serialized draft unchanged and duplicate uses a free disabled trigger",async t=>{
 const {page,calls,errors}=await launch(t),draft=page.locator("#draft"),snapshot=await draft.inputValue(),parse=async()=>JSON.parse(await draft.inputValue());
 const ids=async()=>page.locator("#commands > .command-card").evaluateAll(rows=>rows.map(r=>r.dataset.commandId));
 const sort=page.locator("#command-sort");
 await sort.selectOption("trigger");assert.deepEqual(await ids(),["four","three","one","two"]);assert.equal(await draft.inputValue(),snapshot);
 await sort.selectOption("enabled");assert.deepEqual(await ids(),["three","one","four","two"]);assert.equal(await draft.inputValue(),snapshot);
 await sort.selectOption("group");assert.deepEqual(await ids(),["four","two","three","one"]);assert.equal(await draft.inputValue(),snapshot);
 await sort.selectOption("draft");assert.deepEqual(await ids(),initial.map(c=>c.id));
 const source=page.locator('[data-command-id="one"]');await source.locator(".v3-command-open").click();
 await source.getByLabel("Válasz",{exact:true}).fill("Nem mentett válasz");await source.getByLabel("Válasz",{exact:true}).blur();
 await page.locator("#command-enabled-filter").selectOption("true");await page.locator("#command-search").fill("szia");
 await source.getByRole("button",{name:"Duplikálás piszkozatba"}).click();
 const d=await parse(),copy=d.commands.at(-1);assert.equal(d.commands.length,5);assert.equal(d.commands[0].template,"Nem mentett válasz");assert.deepEqual(d.commands.slice(1,4),initial.slice(1));assert.notEqual(copy.id,initial[0].id);assert.deepEqual(copy,{...d.commands[0],id:copy.id,trigger:"szia_copy2",aliases:[],enabled:false});
 assert.equal(await page.locator("#command-search").inputValue(),"");assert.equal(await page.locator("#command-enabled-filter").inputValue(),"all");assert.equal(await page.locator("#commands > .command-card").last().getByLabel("Parancs (kezdőjel nélkül)").evaluate(e=>e===document.activeElement),true);
 assert.match(await page.locator("#status").textContent(),/kikapcsolt másolat/);assert.match(await page.locator("#draft-indicator").textContent(),/Nincs mentve/);assert.ok(await page.locator("#activate").isDisabled());
 await page.locator("#command-sort").selectOption("trigger");const before=await parse();
 await page.locator('[data-command-id="two"] .v3-command-open').click();await page.locator('[data-command-id="two"]').getByLabel("Válasz",{exact:true}).fill("Rendezett lista módosítása");await page.locator('[data-command-id="two"]').getByLabel("Válasz",{exact:true}).blur();const after=await parse();assert.equal(after.commands[1].template,"Rendezett lista módosítása");assert.deepEqual(after.commands.filter(c=>c.id!=="two"),before.commands.filter(c=>c.id!=="two"));
 assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});

test("duplicating a three-token route keeps its exact parent path",async t=>{
 const nested={id:"nested",trigger:"manual one two",template:"Nested reply",enabled:false};
 const {page,calls,errors}=await launch(t,{commands:[...initial,nested]}),parse=async()=>JSON.parse(await page.locator("#draft").inputValue());
 const source=page.locator('[data-command-id="nested"]');await source.locator(".v3-command-open").click();
 await source.getByRole("button",{name:"Duplikálás piszkozatba"}).click();
 const copy=(await parse()).commands.at(-1);assert.equal(copy.trigger,"manual one two_copy");assert.equal(copy.enabled,false);assert.deepEqual(copy.aliases,[]);
 assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});
test("bulk metadata is filtered, cancellable, atomic at the tag limit, and rejects stale cards",async t=>{
 const {page,calls,errors,confirm,dismiss,dialogs}=await launch(t),draft=page.locator("#draft"),parse=async()=>JSON.parse(await draft.inputValue());
 const mode=page.locator("#command-bulk-metadata-mode"),value=page.locator("#command-bulk-metadata-value"),apply=page.locator("#command-bulk-metadata-apply"),status=page.locator("#command-bulk-status"),all=page.locator("#command-select-visible");
 await page.locator(".command-bulk-metadata summary").click();assert.ok(await apply.isDisabled());
 await page.locator("#command-group-filter").selectOption("value:közösség");await all.check();await value.fill("Új csoport");await apply.click();assert.equal((await parse()).commands[0].category,initial[0].category);assert.match(dialogs[0],/2 kijelölt/);
 confirm();await value.focus();await page.keyboard.press("Enter");let d=await parse();assert.deepEqual(d.commands.map(c=>c.category),["Új csoport","Játék","Új csoport",undefined]);assert.deepEqual(d.commands[1],initial[1]);assert.deepEqual(d.commands[3],initial[3]);
 await page.locator("#command-group-filter").selectOption("value:új csoport");await all.check();await mode.selectOption("tag-add");await value.fill("Teszt");const before=await draft.inputValue();await apply.click();assert.equal(await draft.inputValue(),before);assert.match(await status.textContent(),/8 címkét.*Egyetlen/);
 await page.locator("#command-search").fill("szia");await value.fill("KEZDŐK");await apply.click();assert.equal(await draft.inputValue(),before);assert.match(await status.textContent(),/Nincs szükség/);
 await value.fill("Teszt");await apply.click();d=await parse();assert.deepEqual(d.commands[0].tags,["Kezdők","Üdvözlés","Teszt"]);assert.deepEqual(d.commands[2].tags,initial[2].tags);
 await all.check();await mode.selectOption("tag-remove");await value.fill("kezdők");await apply.click();assert.deepEqual((await parse()).commands[0].tags,["Üdvözlés","Teszt"]);
 await all.check();await mode.selectOption("category-clear");assert.ok(await value.isDisabled());dismiss();await apply.click();assert.equal((await parse()).commands[0].category,"Új csoport");confirm();await apply.click();assert.equal((await parse()).commands[0].category,"");
 await page.locator("#command-group-filter").selectOption("all");await page.locator("#command-search").fill("szia");await all.check();
 await draft.evaluate(el=>{const d=JSON.parse(el.value);d.commands[0].globalCooldownSeconds=99;el.value=JSON.stringify(d,null,2);});
 const stale=await draft.inputValue();await mode.selectOption("category");await value.fill("Stale");await apply.click();assert.match(await status.textContent(),/parancstár változott/);assert.equal(await draft.inputValue(),stale);
 await page.locator('[data-command-id="one"] .v3-command-open').click();await page.locator('[data-command-id="one"]').getByRole("button",{name:"Duplikálás piszkozatba"}).click();assert.match(await status.textContent(),/parancstár változott/);assert.equal(await draft.inputValue(),stale);
 await draft.evaluate(el=>el.dispatchEvent(new Event("input")));assert.ok(await apply.isDisabled());
 assert.match(await page.locator("#draft-indicator").textContent(),/Nincs mentve/);assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});
test("command library links target existing functions and sorting fits mobile viewport",async t=>{
 const {page,calls,errors}=await launch(t);
 const library=page.locator(".command-library-links");assert.equal(await library.getByRole("link").count(),4);
 const publicLink=library.getByRole("link",{name:"Nyilvános parancslista"});assert.equal(await publicLink.getAttribute("href"),"/chatbot/commands");assert.equal(await publicLink.getAttribute("target"),"_blank");assert.match(await publicLink.getAttribute("rel"),/noopener/);
 await library.getByRole("link",{name:"Sablonok és kezdőcsomagok"}).click();assert.equal(new URL(page.url()).hash,"#command-starter");assert.ok(await page.locator("#command-starter").isVisible());
 await library.getByRole("link",{name:"Parancsimportálás"}).click();assert.equal(new URL(page.url()).hash,"#command-migration");assert.ok(await page.locator("#command-migration").isVisible());
 await library.getByRole("link",{name:"Szimulátor"}).click();assert.equal(new URL(page.url()).hash,"#bot-simulator");assert.ok(await page.locator("#message").isVisible());
 await page.locator("#bot-commands-tab").click();await page.locator(".command-bulk-metadata summary").click();
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),`horizontal overflow at ${width}px`);}
 assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});
test("preset locale changes only the template library, invalidates previews, and guards aliases",async t=>{
 const {page,calls,errors}=await launch(t),draft=page.locator("#draft"),snapshot=await draft.inputValue();
 const locale=page.locator("#command-preset-locale"),preview=page.locator("#bot-kit-preview"),apply=page.locator("#bot-kit-apply");
 await page.locator("#bot-kit-select").selectOption("complete");await preview.click();assert.ok(await apply.isEnabled());
 await locale.selectOption("en");assert.ok(await apply.isDisabled());assert.equal(await draft.inputValue(),snapshot);
 assert.ok(await page.getByRole("button",{name:"Greeting ?hello"}).isDisabled());assert.ok(await page.getByRole("button",{name:"Chat rules ?rules"}).isEnabled());
 await preview.click();assert.ok(await page.getByRole("checkbox",{name:"Greeting · ?hello"}).isDisabled());assert.match(await page.locator("#bot-kit-status").textContent(),/8 kijelölve/);
 await page.getByRole("checkbox",{name:"Website · ?website"}).uncheck();await apply.click();
 const result=JSON.parse(await draft.inputValue());assert.deepEqual(result.commands.slice(0,4),initial);assert.equal(result.commands.length,11);assert.ok(result.commands.slice(4).every(c=>!c.enabled));assert.equal(result.commands.find(c=>c.trigger==="game").template,"We are playing {{stream.game}}.");assert.equal(result.commands.find(c=>c.trigger==="game").availability,"live");
 await locale.selectOption("hu");assert.ok(await page.getByRole("button",{name:"Köszönés ?szia"}).isDisabled());assert.equal(await draft.inputValue(),JSON.stringify(result,null,2));
 assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});

test("policy preview updates only selected fields and surfaces linked timer consequences",async t=>{
 const timer={id:"linked-timer",enabled:true,livePolicy:"always",rotation:{mode:"sequential",items:[{id:"line",kind:"command",value:"one",weight:1}]}};
 const {page,calls,errors}=await launch(t,{timers:[timer]}),draft=page.locator("#draft"),before=await draft.inputValue(),parse=async()=>JSON.parse(await draft.inputValue());
 const panel=page.locator(".command-bulk-policy"),preview=page.locator("#command-policy-preview"),apply=page.locator("#command-policy-apply"),result=page.locator("#command-policy-result"),status=page.locator("#command-policy-status");
 await panel.locator("summary").click();assert.ok(await preview.isDisabled());assert.ok(await apply.isDisabled());
 await page.locator("#command-group-filter").selectOption("value:közösség");await page.locator("#command-select-visible").check();assert.ok(await preview.isDisabled());
 await page.locator("#command-policy-availability").selectOption("live");await page.locator("#command-policy-globalCooldownSeconds").fill("0");await page.locator("#command-policy-userCooldownSeconds").fill("90");await page.locator("#command-policy-replyMode").selectOption("reply");
 await preview.click();assert.equal(await draft.inputValue(),before);assert.ok(await apply.isEnabled());assert.match(await result.textContent(),/2 parancs változna a 2 kijelöltből/);assert.match(await result.textContent(),/18 mp.*0 mp/);assert.match(await result.textContent(),/szia → linked-timer: nézőnkénti várakozás, üzenetre válaszolás, eltérő adásállapot/);
 await apply.click();let d=await parse();assert.deepEqual(d.commands,[{...initial[0],availability:"live",globalCooldownSeconds:0,userCooldownSeconds:90,replyMode:"reply"},initial[1],{...initial[2],availability:"live",userCooldownSeconds:90,replyMode:"reply"},initial[3]]);
 assert.deepEqual(d.timers,[timer]);assert.match(await status.textContent(),/2 parancs.*Még nincs mentve/);assert.ok(await apply.isDisabled());assert.match(await page.locator("#draft-indicator").textContent(),/Nincs mentve/);
 await page.locator("#command-select-visible").check();await preview.click();assert.match(await status.textContent(),/nincs tényleges változás/);assert.ok(await apply.isDisabled());
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),`horizontal overflow at ${width}px`);}
 assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});
test("policy previews expire on filter, edit and raw draft changes and reject invalid bounds",async t=>{
 const {page,calls,errors}=await launch(t),draft=page.locator("#draft"),before=await draft.inputValue(),panel=page.locator(".command-bulk-policy"),preview=page.locator("#command-policy-preview"),apply=page.locator("#command-policy-apply"),status=page.locator("#command-policy-status"),cooldown=page.locator("#command-policy-globalCooldownSeconds"),all=page.locator("#command-select-visible");
 await panel.locator("summary").click();await all.check();
 for(const invalid of ["-1","86401","1.5"]){await cooldown.fill(invalid);await preview.click();assert.match(await status.textContent(),/86400/);assert.ok(await apply.isDisabled());assert.equal(await draft.inputValue(),before);}
 await cooldown.fill("86400");await preview.click();assert.ok(await apply.isEnabled());
 await page.locator("#command-search").fill("szia");assert.ok(await apply.isDisabled());assert.match(await status.textContent(),/már nem aktuális/);
 await preview.click();assert.ok(await apply.isEnabled());await cooldown.fill("300");assert.ok(await apply.isDisabled());await preview.click();assert.ok(await apply.isEnabled());
 await draft.evaluate(el=>{const d=JSON.parse(el.value);d.commands[0].template="Másik szerkesztés";el.value=JSON.stringify(d,null,2);});
 const changed=await draft.inputValue();await apply.click();assert.equal(await draft.inputValue(),changed);assert.match(await status.textContent(),/már nem aktuális/);assert.ok(await apply.isDisabled());
 await preview.click();assert.match(await status.textContent(),/parancstár változott/);assert.equal(await draft.inputValue(),changed);
 assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});
test("bulk reply mode never silently converts an action-only command",async t=>{
 const action={id:"action",trigger:"special",template:null,actionRef:"special-action",replyMode:"none",enabled:false};
 const {page,calls,errors}=await launch(t,{commands:[...initial,action]}),draft=page.locator("#draft"),before=await draft.inputValue(),preview=page.locator("#command-policy-preview"),apply=page.locator("#command-policy-apply"),status=page.locator("#command-policy-status");
 await page.locator(".command-bulk-policy summary").click();await page.locator("#command-select-visible").check();await page.locator("#command-policy-replyMode").selectOption("reply");await preview.click();
 assert.match(await status.textContent(),/special: nincs szöveges válasz/);assert.equal(await draft.inputValue(),before);assert.ok(await apply.isDisabled());
 await page.locator("#command-policy-replyMode").selectOption("");await page.locator("#command-policy-globalCooldownSeconds").fill("30");await preview.click();await apply.click();
 const result=JSON.parse(await draft.inputValue());assert.deepEqual(result.commands.at(-1),{...action,globalCooldownSeconds:30});assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});

const linkedTimer={id:"linked-timer",revision:1,enabled:false,timezone:"Europe/Budapest",schedule:{kind:"interval",anchorAt:1893456000000,intervalSeconds:600},startAt:null,endAt:null,livePolicy:"always",channelId:null,gameIds:[],quietHours:null,activity:null,cooldownSeconds:60,maxLatenessSeconds:180,priority:0,rotation:{mode:"sequential",items:[{id:"timer-line",kind:"command",value:"one",weight:1}]}};
const linkedFlow=(id,kind,reference)=>({schemaVersion:1,id,enabled:false,trigger:{kind,reference},entry:"node",nodes:[{id:"node",kind:"action",action:{kind:"chat.send",text:"Teszt"}}],edges:[]});
test("structured command role predicates preserve all groups, preview exact sample semantics, and reject contradictions and stale role edits",async t=>{
 const commands=[{...initial[0],roles:{anyOf:["moderator","subscriber"],allOf:["viewer"],noneOf:["vip"],ownerBypass:false}},...initial.slice(1)];
 const {page,calls,errors}=await launch(t,{commands,timers:[linkedTimer]}),draft=page.locator("#draft"),snapshot=await draft.inputValue(),parse=async()=>JSON.parse(await draft.inputValue());
 const card=page.locator('[data-command-id="one"]'),editor=card.locator(".command-roles"),preview=editor.locator(".command-role-preview"),apply=editor.locator(".command-role-apply");
 await card.locator(".v3-command-open").click();await card.locator(".command-extras > summary").click();await editor.locator("summary").click();
 const byRole=(label)=>editor.getByRole("checkbox",{name:label,exact:true});
 assert.ok(await byRole("Legalább egy (VAGY): Moderátor").isChecked());assert.ok(await byRole("Mind szükséges (ÉS): Néző").isChecked());assert.ok(await byRole("Egyik sem lehet (kizárás): VIP").isChecked());
 assert.match(await preview.textContent(),/Néző · Nem felel meg/);assert.match(await preview.textContent(),/Moderátor · Megfelel/);assert.match(await preview.textContent(),/Csatornatulajdonos · Nem felel meg/);assert.match(await preview.textContent(),/hivatkozott időzítő/);assert.ok(await apply.isDisabled());
 await byRole("Mind szükséges (ÉS): VIP").check();assert.ok(await apply.isDisabled());assert.match(await preview.textContent(),/egyszerre kötelező és kizárt/);assert.equal(await draft.inputValue(),snapshot);
 await byRole("Mind szükséges (ÉS): VIP").uncheck();await byRole("Legalább egy (VAGY): Moderátor").uncheck();await byRole("Egyik sem lehet (kizárás): Feliratkozó").check();assert.ok(await apply.isDisabled());assert.match(await preview.textContent(),/Minden választható szerepkör/);
 await editor.getByRole("button",{name:"Beállítás visszaállítása"}).click();assert.ok(await apply.isDisabled());
 await byRole("Legalább egy (VAGY): Moderátor").uncheck();await byRole("Mind szükséges (ÉS): Feliratkozó").check();await editor.getByRole("checkbox",{name:"A csatornatulajdonos felülírhatja ezeket a szerepkörfeltételeket"}).check();
 assert.equal(await draft.inputValue(),snapshot);assert.match(await preview.textContent(),/Csatornatulajdonos · Megfelel/);assert.ok(await apply.isEnabled());
 await apply.click();let d=await parse();assert.deepEqual(d.commands[0].roles,{anyOf:["subscriber"],allOf:["viewer","subscriber"],noneOf:["vip"],ownerBypass:true});assert.deepEqual(d.commands.slice(1),commands.slice(1));assert.deepEqual(d.timers,[linkedTimer]);assert.match(await page.locator("#draft-indicator").textContent(),/Nincs mentve/);assert.ok(await apply.isDisabled());
 await byRole("Egyik sem lehet (kizárás): Néző").check();assert.ok(await apply.isDisabled());await byRole("Mind szükséges (ÉS): Néző").uncheck();assert.ok(await apply.isEnabled());assert.match(await preview.textContent(),/minden chatelőt kizár/);
 await draft.evaluate(el=>{const d=JSON.parse(el.value);d.commands[0].roles.ownerBypass=false;el.value=JSON.stringify(d,null,2);});
 const stale=await draft.inputValue();await apply.click();assert.equal(await draft.inputValue(),stale);assert.match(await editor.locator(".command-role-status").textContent(),/megváltoztak/);
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));}
 assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});
test("command and timer reference safeguards block disabled references and navigate exact consumers, with explicit confirmation and stale-ID safety",async t=>{
 const flows=[linkedFlow("command-flow","chat.command","one"),linkedFlow("timer-flow","timer","linked-timer")];
 const {page,calls,errors,confirm,dismiss,dialogs}=await launch(t,{timers:[linkedTimer],flows}),draft=page.locator("#draft"),snapshot=await draft.inputValue(),parse=async()=>JSON.parse(await draft.inputValue());
 const cmd=page.locator('[data-command-id="one"]');await cmd.locator(".v3-command-open").click();
 await cmd.getByRole("button",{name:"Törlés",exact:true}).click();assert.equal(await draft.inputValue(),snapshot);assert.match(await page.locator("#status").textContent(),/2 kapcsolódó elem/);assert.deepEqual(dialogs,[]);
 await cmd.locator(".command-references summary").click();assert.match(await cmd.locator(".command-references").textContent(),/Kikapcsolt a piszkozatban/);
 await cmd.getByRole("button",{name:"Megnyitás: Időzítő · linked-timer"}).click();const timer=page.locator('[data-timer-id="linked-timer"]');assert.ok(await timer.evaluate(el=>el.open));assert.ok(await timer.isVisible());assert.match(await timer.locator("summary").first().textContent(),/Parancs: \?szia.*10 percenként.*Kikapcsolt/);
 await timer.getByRole("button",{name:"Időzítő törlése piszkozatból"}).click();assert.equal(await draft.inputValue(),snapshot);assert.match(await page.locator("#status").textContent(),/1 kapcsolódó elem/);assert.deepEqual(dialogs,[]);
 await timer.locator(".timer-references summary").click();await timer.getByRole("button",{name:"Megnyitás: Automatizáció · timer-flow"}).click();assert.equal(await page.locator("#cb-flow-picker").inputValue(),"1");
 await page.locator("#bot-commands-tab").click();await cmd.getByRole("button",{name:"Megnyitás: Automatizáció · command-flow"}).click();assert.equal(await page.locator("#cb-flow-picker").inputValue(),"0");
 await page.locator("#bot-commands-tab").click();const unreferenced=page.locator('[data-command-id="two"]');await unreferenced.locator(".v3-command-open").click();
 await unreferenced.getByRole("button",{name:"Törlés",exact:true}).click();assert.equal(await draft.inputValue(),snapshot);assert.match(dialogs[0],/mentett és aktív kiadás nem változik/);
 confirm();await draft.evaluate(el=>{const d=JSON.parse(el.value);d.commands.reverse();el.value=JSON.stringify(d,null,2);});
 await unreferenced.getByRole("button",{name:"Törlés",exact:true}).click();assert.deepEqual((await parse()).commands.map(c=>c.id),["four","three","one"]);assert.deepEqual((await parse()).timers,[linkedTimer]);assert.deepEqual((await parse()).flows,flows);
 dismiss();assert.equal(dialogs.length,2);assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});
