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
async function launch(t){
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:900}}),calls=[],errors=[],dialogs=[];page.on("pageerror",error=>errors.push(error.message));let approve=false;page.on("dialog",d=>{dialogs.push(d.message());approve?d.accept():d.dismiss();});
 const allowed=/^(admin-chatbot(?:-[\w-]+)?\.(?:html|css|js)|admin-integrations\.css|admin-stream-workspace\.css)$/;
 await page.route("https://creator.test/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path.startsWith("/api/admin/chatbot/")){
   calls.push(path.split("/").at(-1));
   if(path.endsWith("/status"))return route.fulfill({status:200,json:{ok:true,data:{draftRevision:1,draft:{prefix:"?",commands:initial,timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}},activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[]}}});
   return route.fulfill({status:500,json:{ok:false,error:"unexpected"}});
  }
  const file=path==="/admin/chatbot"?"admin-chatbot.html":path.slice(1);
  if(!allowed.test(file))return route.fulfill({status:404});
  return route.fulfill({status:200,body:await readFile(new URL(file,base),"utf8"),contentType:file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html"});
 });
 await page.goto("https://creator.test/admin/chatbot");await page.waitForFunction(()=>!document.getElementById("save").disabled);await page.locator("#bot-commands-tab").click();return {page,calls,errors,dialogs,confirm(){approve=true;},dismiss(){approve=false;}};
}

test("presentation sort leaves the serialized draft unchanged and duplicate uses a free disabled trigger",async t=>{
 const {page,calls,errors}=await launch(t),draft=page.locator("#draft"),snapshot=await draft.inputValue(),parse=async()=>JSON.parse(await draft.inputValue());
 const ids=async()=>page.locator("#commands > .command-card").evaluateAll(rows=>rows.map(r=>r.dataset.commandId));
 const sort=page.locator("#command-sort");
 await sort.selectOption("trigger");assert.deepEqual(await ids(),["four","three","one","two"]);assert.equal(await draft.inputValue(),snapshot);
 await sort.selectOption("enabled");assert.deepEqual(await ids(),["three","one","four","two"]);assert.equal(await draft.inputValue(),snapshot);
 await sort.selectOption("group");assert.deepEqual(await ids(),["four","two","three","one"]);assert.equal(await draft.inputValue(),snapshot);
 await sort.selectOption("draft");assert.deepEqual(await ids(),initial.map(c=>c.id));
 const source=page.locator('[data-command-id="one"]');
 await source.getByLabel("Válasz",{exact:true}).fill("Nem mentett válasz");await source.getByLabel("Válasz",{exact:true}).blur();
 await page.locator("#command-enabled-filter").selectOption("true");await page.locator("#command-search").fill("szia");
 await source.getByRole("button",{name:"Duplikálás piszkozatba"}).click();
 const d=await parse(),copy=d.commands.at(-1);assert.equal(d.commands.length,5);assert.equal(d.commands[0].template,"Nem mentett válasz");assert.deepEqual(d.commands.slice(1,4),initial.slice(1));assert.notEqual(copy.id,initial[0].id);assert.deepEqual(copy,{...d.commands[0],id:copy.id,trigger:"szia_copy2",aliases:[],enabled:false});
 assert.equal(await page.locator("#command-search").inputValue(),"");assert.equal(await page.locator("#command-enabled-filter").inputValue(),"all");assert.equal(await page.locator("#commands > .command-card").last().getByLabel("Parancs (kezdőjel nélkül)").evaluate(e=>e===document.activeElement),true);
 assert.match(await page.locator("#status").textContent(),/kikapcsolt másolat/);assert.match(await page.locator("#draft-indicator").textContent(),/Nincs mentve/);assert.ok(await page.locator("#activate").isDisabled());
 await page.locator("#command-sort").selectOption("trigger");const before=await parse();
 await page.locator('[data-command-id="two"]').getByLabel("Válasz",{exact:true}).fill("Rendezett lista módosítása");await page.locator('[data-command-id="two"]').getByLabel("Válasz",{exact:true}).blur();const after=await parse();assert.equal(after.commands[1].template,"Rendezett lista módosítása");assert.deepEqual(after.commands.filter(c=>c.id!=="two"),before.commands.filter(c=>c.id!=="two"));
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
 await page.locator('[data-command-id="one"]').getByRole("button",{name:"Duplikálás piszkozatba"}).click();assert.match(await status.textContent(),/parancstár változott/);assert.equal(await draft.inputValue(),stale);
 await draft.evaluate(el=>el.dispatchEvent(new Event("input")));assert.ok(await apply.isDisabled());
 assert.match(await page.locator("#draft-indicator").textContent(),/Nincs mentve/);assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});
test("command library links target existing functions and sorting fits mobile viewport",async t=>{
 const {page,calls,errors}=await launch(t);
 const library=page.locator(".command-library-links");assert.equal(await library.getByRole("link").count(),3);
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
