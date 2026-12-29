import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";
const base=new URL("../../public/",import.meta.url),repo=new URL("../../",import.meta.url);
function compile(draft){
 const source="import {compileDraft,syntheticIdentity} from './src/core/chatbot-workspace.ts';const raw=await Array.fromAsync(process.stdin);const d=JSON.parse(raw.join(''));process.stdout.write(JSON.stringify(compileDraft(d,syntheticIdentity('site-default'),2)));";
 return JSON.parse(execFileSync(process.execPath,["--experimental-loader","./tests/ts-extension-loader.mjs","--input-type=module","-e",source],{cwd:repo,input:JSON.stringify(draft),stdio:["pipe","pipe","pipe"]}));
}
async function launch(t,existing=[]){
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:900}}),calls=[],errors=[];page.on("pageerror",error=>errors.push(error.message));
 const allowed=/^(admin-chatbot(?:-[\w-]+)?\.(?:html|css|js)|admin-integrations\.css|admin-stream-workspace\.css|assets\/(?:admin-action-dialog\.css|admin-chatbot-command-flow\.js))$/;
 await page.route("https://creator.test/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path.startsWith("/api/admin/chatbot/")){
   calls.push(path.split("/").at(-1));
   if(path.endsWith("/status"))return route.fulfill({status:200,json:{ok:true,data:{draftRevision:1,draft:{prefix:"!",commands:[],timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:existing,loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}},activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[]}}});
   return route.fulfill({status:500,json:{ok:false,error:"unexpected"}});
  }
  const file=path==="/admin/chatbot"?"admin-chatbot.html":path.slice(1);
  if(!allowed.test(file))return route.fulfill({status:404});
  return route.fulfill({status:200,body:await readFile(new URL(file,base),"utf8"),contentType:file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html"});
 });
 await page.goto("https://creator.test/admin/chatbot");await page.waitForFunction(()=>!document.getElementById("save").disabled);await page.locator("#bot-automation-tab").click();
 return {page,calls,errors};
}
test("flow quick start validates literal keywords and event responses, previews draft-only, prevents overlaps and compiles server-side",async t=>{
 const {page,calls,errors}=await launch(t);const parse=async()=>JSON.parse(await page.locator("#draft").inputValue());
 const quick=page.locator("#cb-flow-quick-start");
 await quick.locator("#cb-flow-quick-keyword").fill("több .* szó");await quick.locator("#cb-flow-quick-preview").click();assert.match(await quick.locator("#cb-flow-quick-status").textContent(),/teljes szó/);assert.ok(await quick.locator("#cb-flow-quick-apply").isDisabled());
 await quick.locator("#cb-flow-quick-keyword").fill("ÁRVÍZ");await quick.locator("#cb-flow-quick-text").fill("/ban valaki");await quick.locator("#cb-flow-quick-preview").click();assert.ok(await quick.locator("#cb-flow-quick-apply").isDisabled());
 await quick.locator("#cb-flow-quick-text").fill("Szia {{stream.game}}");await quick.locator("#cb-flow-quick-preview").click();assert.match(await quick.locator("#cb-flow-quick-status").textContent(),/változója/);
 await quick.locator("#cb-flow-quick-text").fill("Hasznos szabály az árvízhez.");await quick.locator("#cb-flow-quick-preview").click();assert.equal((await parse()).flows.length,0);assert.match(await quick.locator(".cb-flow-quick-results").textContent(),/árvíz/);
 await quick.locator("#cb-flow-quick-text").fill("Új válasz.");assert.ok(await quick.locator("#cb-flow-quick-apply").isDisabled());
 await quick.locator("#cb-flow-quick-preview").click();await quick.locator("#cb-flow-quick-apply").click();const first=(await parse()).flows[0];assert.equal(first.enabled,false);assert.deepEqual(first.trigger,{kind:"chat.keyword",reference:"árvíz"});assert.equal(first.nodes[0].action.text,"Új válasz.");
 await quick.locator("#cb-flow-quick-keyword").fill("A\u0301rvíz");await quick.locator("#cb-flow-quick-preview").click();assert.match(await quick.locator("#cb-flow-quick-status").textContent(),/Ütközés/);
 for(const id of ["follow-thanks","sub-thanks","raid-welcome","stream-online"]){await quick.locator("#cb-flow-quick-template").selectOption(id);await quick.locator("#cb-flow-quick-preview").click();assert.ok(await quick.locator("#cb-flow-quick-apply").isEnabled());await quick.locator("#cb-flow-quick-apply").click();}
 const d=await parse();assert.equal(d.flows.length,5);assert.ok(d.flows.every(f=>!f.enabled));const raid=d.flows.find(f=>f.trigger.kind==="channel.raid");assert.equal(raid.nodes.length,2);assert.equal(raid.edges[0].when,"success");assert.equal(raid.nodes[1].action.event,"raid");assert.equal(compile(d).ok,true);
 const enabled=structuredClone(d);enabled.flows.forEach(f=>f.enabled=true);assert.equal(compile(enabled).ok,true);
 await quick.locator("#cb-flow-quick-preview").click();assert.match(await quick.locator("#cb-flow-quick-status").textContent(),/Ütközés/);
 // Preview is invalidated even if JSON is edited without leaving this tab.
 await quick.locator("#cb-flow-quick-template").selectOption("keyword-rules");await quick.locator("#cb-flow-quick-keyword").fill("második");await quick.locator("#cb-flow-quick-preview").click();await page.locator("#draft").evaluate(el=>{el.value+=" ";el.dispatchEvent(new Event("input"));});assert.ok(await quick.locator("#cb-flow-quick-apply").isDisabled());
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));}
 await quick.getByRole("button",{name:"Twitch-eseménykapcsolatok"}).click();assert.equal(await page.locator("#bot-events-tab").getAttribute("aria-selected"),"true");assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});
test("flow quick start reports capacity and does not replace existing flows",async t=>{
 const existing=Array.from({length:40},(_,i)=>({schemaVersion:1,id:"flow"+i,enabled:false,trigger:{kind:"chat.keyword",reference:"keyword"+i},entry:"node"+i,nodes:[{id:"node"+i,kind:"stop"}],edges:[]}));
 const {page,calls,errors}=await launch(t,existing);await page.locator("#cb-flow-quick-preview").click();assert.match(await page.locator("#cb-flow-quick-status").textContent(),/40 folyamat korlátját/);assert.ok(await page.locator("#cb-flow-quick-apply").isDisabled());assert.deepEqual(JSON.parse(await page.locator("#draft").inputValue()).flows,existing);assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});

const keywordFlow=(id,word,enabled,text)=>({schemaVersion:1,id,enabled,trigger:{kind:"chat.keyword",reference:word},entry:"node-"+id,nodes:[{id:"node-"+id,kind:"action",action:{kind:"chat.reply",text}}],edges:[]});
test("FAQ inventory matches whole NFC words, shows configuration priority, preserves unrelated flows, and edits only the draft",async t=>{
 const schedule=keywordFlow("schedule","menetrend",true,"A következő adásról információ a weboldalon.");
 const event={...keywordFlow("stream","placeholder",false,"Üdv a streamen!"),trigger:{kind:"stream.online"}};
 const flood=keywordFlow("flood","árvíz",true,"Első válasz.");
 const disabled=keywordFlow("later","árvíz",false,"Másik válasz.");
 const {page,calls,errors}=await launch(t,[schedule,event,flood,disabled]);const parse=async()=>JSON.parse(await page.locator("#draft").inputValue());
 const faq=page.locator("#cb-flow-faq"),list=faq.locator("#cb-flow-faq-list"),match=faq.locator("#cb-flow-faq-match");
 assert.match(await faq.textContent(),/A központi bot egylépéses, változó nélküli szöveges kulcsszóválaszokat támogat/i);
 assert.match(await faq.locator("#cb-flow-faq-count").textContent(),/3 \/ 3.*2 engedélyezve/);
 assert.equal(await list.locator("article").count(),3);assert.match(await list.locator("article").first().textContent(),/Központi bot: támogatott statikus válasz/);assert.match(await list.locator('[data-flow-id="later"]').textContent(),/Azonos kulcsszó/);
 await faq.locator("#cb-flow-faq-search").fill("másik");assert.equal(await list.locator("article").count(),1);
 assert.equal(await list.locator("article").getAttribute("data-flow-id"),"later");
 await faq.locator("#cb-flow-faq-search").fill("");await faq.locator("#cb-flow-faq-filter").selectOption("enabled");assert.equal(await list.locator("article").count(),2);await faq.locator("#cb-flow-faq-filter").selectOption("all");
 await faq.locator("#cb-flow-faq-sample-box > summary").click();
 const testMessage=async value=>{await faq.locator("#cb-flow-faq-sample").fill(value);await faq.locator("#cb-flow-faq-test").click();return match.textContent();};
 assert.match(await testMessage("A\u0301RVI\u0301Z 🧩 menetrend."),/Első illeszkedő engedélyezett folyamat: menetrend/);
 assert.match(await match.textContent(),/Alacsonyabb prioritású találatok: árvíz/);
 assert.match(await testMessage("arviz és árvíz-info"),/Nincs engedélyezett találat/);
 assert.match(await testMessage("  !árvíz menetrend"),/Parancsüzenet: nincs kulcsszóindítás/);
 await list.locator('[data-flow-id="flood"]').locator("summary").click();await list.locator('[data-flow-id="flood"]').getByRole("button",{name:"árvíz · előrébb"}).click();
 assert.deepEqual((await parse()).flows.map(f=>f.id),["flood","stream","schedule","later"]);assert.deepEqual((await parse()).flows[1],event);
 assert.match(await match.textContent(),/indíts helyi illeszkedési próbát/);
 assert.match(await testMessage("menetrend, ÁRVÍZ!"),/Első illeszkedő engedélyezett folyamat: árvíz/);
 assert.match(await match.textContent(),/Első válasz/);
 await list.locator('[data-flow-id="flood"]').locator("summary").click();await list.locator('[data-flow-id="flood"]').getByRole("button",{name:"Kikapcsolás a piszkozatban"}).click();
 assert.equal((await parse()).flows[0].enabled,false);
 assert.match(await testMessage("árvíz"),/Nincs engedélyezett találat/);
 await list.locator('[data-flow-id="later"]').locator("summary").click();await list.locator('[data-flow-id="later"]').getByRole("button",{name:"Engedélyezés a piszkozatban"}).click();
 assert.match(await testMessage("árvíz"),/Másik válasz/);
 // Graph edits on input must immediately update the FAQ projection, without
 // replacing the underlying graph model or waiting for the server.
 await list.locator('[data-flow-id="later"]').locator("summary").click();await list.locator('[data-flow-id="later"]').getByRole("button",{name:"Szerkesztés a folyamatábrán"}).click();
 await page.locator("#cb-flow-text").fill("Átdolgozott válasz.");
 assert.match(await list.locator('[data-flow-id="later"]').textContent(),/Átdolgozott válasz/);
 assert.match(await testMessage("árvíz"),/Átdolgozott válasz/);
 assert.equal((await parse()).flows[3].nodes[0].action.text,"Átdolgozott válasz.");
 assert.equal(compile(await parse()).ok,true);
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));}
 assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});
test("FAQ phrase preview uses exact contiguous Unicode words and preserves configured order",async t=>{
 const {page,calls,errors}=await launch(t,[keywordFlow("phrase","nézői kérdés",true,"Pontos válasz."),keywordFlow("word","kérdés",true,"Általános válasz.")]);
 const faq=page.locator("#cb-flow-faq"),match=faq.locator("#cb-flow-faq-match");
 await faq.locator("#cb-flow-faq-sample-box > summary").click();
 const sample=async value=>{await faq.locator("#cb-flow-faq-sample").fill(value);await faq.locator("#cb-flow-faq-test").click();return match.textContent();};
 assert.match(await sample("NÉZŐI\u00a0KÉRDÉS!"),/Pontos válasz/);assert.match(await sample("nézői, kérdés"),/Általános válasz/);assert.match(await sample("!nézői kérdés"),/Parancsüzenet/);assert.match(await sample("nézői-kérdés"),/Nincs engedélyezett találat/);
 const quick=page.locator("#cb-flow-quick-start");await quick.locator("#cb-flow-quick-keyword").fill("ÚJ KÉRDÉS");await quick.locator("#cb-flow-quick-preview").click();assert.ok(await quick.locator("#cb-flow-quick-apply").isEnabled());await quick.locator("#cb-flow-quick-apply").click();const draft=JSON.parse(await page.locator("#draft").inputValue());assert.equal(draft.flows.at(-1).trigger.reference,"új kérdés");assert.equal(draft.flows.at(-1).enabled,false);assert.equal(compile(draft).ok,true);assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});
test("FAQ batch preview is all-or-nothing, collision and stale checked, and creates disabled compiler-valid flows",async t=>{
 const existing=keywordFlow("existing","árvíz",false,"Meglévő válasz.");
 const {page,calls,errors}=await launch(t,[existing]);const parse=async()=>JSON.parse(await page.locator("#draft").inputValue());
 const faq=page.locator("#cb-flow-faq"),batch=faq.locator("#cb-flow-faq-batch"),preview=batch.locator("#cb-flow-faq-batch-preview"),apply=batch.locator("#cb-flow-faq-batch-apply"),status=batch.locator("#cb-flow-faq-batch-status");
 await batch.locator("summary").click();
 await batch.locator("#cb-flow-faq-key-0").fill("A\u0301rvíz");await batch.locator("#cb-flow-faq-reply-0").fill("Ütköző válasz.");
 await preview.click();assert.match(await status.textContent(),/már szerepel/);assert.ok(await apply.isDisabled());assert.deepEqual((await parse()).flows,[existing]);
 await batch.locator("#cb-flow-faq-key-0").fill("Discord");await batch.locator("#cb-flow-faq-reply-0").fill("A közösség elérhetősége a weboldalon.");
 await batch.locator("#cb-flow-faq-batch-add").click();await batch.locator("#cb-flow-faq-key-1").fill("discord");await batch.locator("#cb-flow-faq-reply-1").fill("Második.");
 await preview.click();assert.match(await status.textContent(),/2. sor.*már szerepel/);assert.ok(await apply.isDisabled());
 await batch.locator("#cb-flow-faq-key-1").fill("játék");await batch.locator("#cb-flow-faq-reply-1").fill("/ban valaki");await preview.click();assert.ok(await apply.isDisabled());assert.match(await status.textContent(),/2. sor/);
 await batch.locator("#cb-flow-faq-reply-1").fill("Szia {{stream.game}}!");await preview.click();assert.ok(await apply.isDisabled());assert.match(await status.textContent(),/változója/);
 await batch.locator("#cb-flow-faq-reply-1").fill("A közös játék szabályai a leírásban vannak.");
 await preview.click();assert.ok(await apply.isEnabled());assert.match(await batch.locator("#cb-flow-faq-batch-preview-result").textContent(),/2 kikapcsolt folyamat/);assert.deepEqual((await parse()).flows,[existing]);
 await page.locator("#draft").evaluate(el=>{el.value+=" ";el.dispatchEvent(new Event("input"));});
 assert.ok(await apply.isDisabled());await faq.locator("#cb-flow-faq-refresh").click();
 await preview.click();assert.ok(await apply.isEnabled());await apply.click();
 const result=await parse();assert.equal(result.flows.length,3);assert.deepEqual(result.flows[0],existing);
 assert.deepEqual(result.flows.slice(1).map(f=>f.trigger.reference),["discord","játék"]);assert.ok(result.flows.slice(1).every(f=>!f.enabled));
 assert.equal(compile(result).ok,true);assert.match(await faq.locator("#cb-flow-faq-status").textContent(),/2 kikapcsolt GYIK-folyamat/);
 assert.match(await faq.locator("#cb-flow-faq-count").textContent(),/3 \/ 3/);
 assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});
test("FAQ batch capacity prevents partial additions",async t=>{
 const existing=Array.from({length:39},(_,i)=>keywordFlow("flow"+i,"word"+i,false,"Eredeti."));
 const {page,calls,errors}=await launch(t,existing);const batch=page.locator("#cb-flow-faq-batch");
 await batch.locator("summary").click();await batch.locator("#cb-flow-faq-key-0").fill("közösség");await batch.locator("#cb-flow-faq-reply-0").fill("Első.");
 await batch.locator("#cb-flow-faq-batch-add").click();await batch.locator("#cb-flow-faq-key-1").fill("játék");await batch.locator("#cb-flow-faq-reply-1").fill("Második.");
 await batch.locator("#cb-flow-faq-batch-preview").click();assert.ok(await batch.locator("#cb-flow-faq-batch-apply").isDisabled());
 assert.match(await batch.locator("#cb-flow-faq-batch-status").textContent(),/1 szabad folyamathely/);
 assert.deepEqual(JSON.parse(await page.locator("#draft").inputValue()).flows,existing);assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});

test("managed keyword role/chance presets are disabled drafts, template-safe, branch-limited and server-compiler valid",async t=>{
 const {page,calls,errors}=await launch(t),quick=page.locator("#cb-flow-quick-start"),draft=page.locator("#draft"),read=async()=>JSON.parse(await draft.inputValue()),preview=quick.locator("#cb-flow-quick-preview"),apply=quick.locator("#cb-flow-quick-apply");
 await quick.locator("#cb-flow-quick-template").selectOption("keyword-role");await quick.locator("#cb-flow-quick-role").selectOption("role.vip");await quick.locator("#cb-flow-quick-keyword").fill("VIPSEGÍTSÉG");
 await quick.locator("#cb-flow-quick-text").fill("Szia {{user.id}}");await preview.click();assert.match(await quick.locator(".cb-flow-quick-results").textContent(),/Közös bot: nem támogatott/);
 await quick.locator("#cb-flow-quick-text").fill("Szia {{user.display_name}}!");await preview.click();assert.ok(await apply.isEnabled());assert.equal((await read()).flows.length,0);assert.match(await quick.locator(".cb-flow-quick-results").textContent(),/Közös bot: helyi szerkezetileg támogatott/);
 await apply.click();let f=(await read()).flows[0];assert.equal(f.enabled,false);assert.equal(f.trigger.reference,"vipsegítség");assert.equal(f.nodes[0].kind,"condition");assert.equal(f.nodes[0].variable,"role.vip");assert.equal(f.nodes[0].value,true);assert.equal(f.nodes[1].action.text,"Szia {{user.display_name}}!");assert.deepEqual(f.edges.map(e=>e.when),["true","false"]);assert.equal(f.nodes[2].kind,"stop");
 assert.match(await page.locator("#cb-flow-faq-list").textContent(),/támogatott kulcsszavas feltétel/);assert.match(await page.locator("#chatbot-flow-editor").textContent(),/Saját bot:.*változója.*Közös bot: szerkezetileg támogatott/s);
 await quick.locator("#cb-flow-quick-template").selectOption("keyword-chance");await quick.locator("#cb-flow-quick-chance").fill("101");await preview.click();assert.ok(await apply.isDisabled());assert.match(await quick.locator("#cb-flow-quick-status").textContent(),/0–100/);
 await quick.locator("#cb-flow-quick-chance").fill("25");await preview.click();assert.ok(await apply.isEnabled());await quick.locator("#cb-flow-quick-chance").fill("40");assert.ok(await apply.isDisabled());await preview.click();await apply.click();
 const d=await read();assert.equal(d.flows.length,2);assert.equal(d.flows[1].nodes[0].kind,"chance");assert.equal(d.flows[1].nodes[0].percent,40);assert.ok(d.flows.every(f=>!f.enabled));assert.equal(compile(d).ok,true);assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));}
});

test("V3 FAQ deep link is a focused inventory with a centered draft-only creation dialog",async t=>{
 const original=keywordFlow("existing","adásrend",true,"A weboldalon.");
 const {page,calls,errors}=await launch(t,[original]);
 await page.evaluate(()=>location.hash="#cb-flow-faq");
 await page.waitForFunction(()=>document.querySelector("#bot-automation-panel").classList.contains("v3-faq-only"));
 const panel=page.locator("#cb-flow-faq"),dialog=panel.locator("#cb-flow-faq-dialog"),open=panel.locator("#cb-flow-faq-new");
 assert.equal(await page.locator("#cb-flow-quick-start").isVisible(),false);
 assert.equal(await panel.locator("#cb-flow-faq-list details[open]").count(),0);
 assert.equal(await panel.locator("#cb-flow-faq-sample-box input").isVisible(),false);
 for(const width of [320,390,1280]){
  await page.setViewportSize({width,height:900});await open.click();
  const b=await dialog.boundingBox();assert.ok(b&&b.x>=0&&b.x+b.width<=width&&Math.abs(b.x+b.width/2-width/2)<3);
  assert.equal(await page.locator("#cb-flow-faq-new-keyword").evaluate(n=>n===document.activeElement),true);
  await page.keyboard.press("Escape");assert.equal(await dialog.isVisible(),false);
  await page.waitForFunction(()=>document.activeElement?.id==="cb-flow-faq-new");
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 }
 await open.click();const keyword=dialog.locator("#cb-flow-faq-new-keyword"),reply=dialog.locator("#cb-flow-faq-new-reply");
 await keyword.fill("ADA\u0301SREND");await reply.fill("Piszkozat válasza.");
 const add=dialog.getByRole("button",{name:"Hozzáadás a piszkozathoz"});await add.click();
 assert.match(await dialog.locator("#cb-flow-faq-new-error").textContent(),/már szerepel/);assert.equal(await reply.inputValue(),"Piszkozat válasza.");
 await keyword.fill("JÁTÉK");await reply.fill("/ban valaki");await add.click();
 assert.match(await dialog.locator("#cb-flow-faq-new-error").textContent(),/perjeles parancs nélkül/);
 await reply.fill("A játékról a weboldalon találsz infót.");await add.click();
 assert.equal(await dialog.isVisible(),false);assert.match(await panel.locator("#cb-flow-faq-status").textContent(),/Még nincs mentve/);
 const draft=JSON.parse(await page.locator("#draft").inputValue());assert.deepEqual(draft.flows[0],original);assert.equal(draft.flows[1].enabled,false);assert.equal(draft.flows[1].trigger.reference,"játék");assert.equal(compile(draft).ok,true);
 const last=panel.locator("#cb-flow-faq-list article").last();await last.locator("summary").click();await last.getByRole("button",{name:"Szerkesztés a folyamatábrán"}).click();
 assert.equal(await page.locator("#cb-flow-quick-start").isVisible(),true);assert.equal(new URL(page.url()).hash,"#bot-automation");
 await page.goBack();assert.equal(await page.locator("#cb-flow-quick-start").isVisible(),false);
 assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});

test("first Creator with 20 previous enabled flows can add a disabled conditional pair without replacing them",async t=>{
 const existing=Array.from({length:20},(_,i)=>keywordFlow("flow"+i,"word"+i,true,"Existing "+i));
 const {page,calls,errors}=await launch(t,existing);const pair=page.locator("#managed-command-flow-builder");
 await pair.locator("#managed-command-flow-trigger").fill("community");await pair.locator("#managed-command-flow-yes").fill("Thanks {{user.display_name}}");
 await pair.locator("#managed-command-flow-no").fill("Welcome");await pair.locator("#managed-command-flow-add").click();
 const saved=JSON.parse(await page.locator("#draft").inputValue());assert.equal(saved.commands.length,1);assert.equal(saved.flows.length,21);assert.deepEqual(saved.flows.slice(0,20),existing);
 assert.equal(saved.flows[20].enabled,false);assert.equal(saved.commands[0].enabled,false);assert.ok(compile(saved).ok);
 const stream=page.locator('#managed-stream-flow-builder');await stream.locator('#managed-stream-flow-type').selectOption('stream.offline');await stream.locator('#managed-stream-flow-message').fill('Viszlát a következő adásban!');await stream.locator('#managed-stream-flow-add').click();
 const latest=JSON.parse(await page.locator('#draft').inputValue());assert.equal(latest.flows.length,22);assert.equal(latest.flows[21].trigger.kind,'stream.offline');assert.equal(latest.flows[21].enabled,false);assert.ok(compile(latest).ok);

 assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});

test("managed welcome quickstart is explicitly rolling 24-hour eligible chat, one draft, no external action",async t=>{
 const {page,calls,errors}=await launch(t,[]);const quick=page.locator("#cb-flow-quick-start");
 await quick.locator("#cb-flow-quick-template").selectOption("viewer-welcome");
 assert.match(await quick.textContent(),/24 óránként egyszer/);assert.match(await quick.textContent(),/Nem a Twitch első/);
 await quick.locator("#cb-flow-quick-text").fill("Szia {{user.display_name}}!");await quick.locator("#cb-flow-quick-preview").click();assert.ok(await quick.locator("#cb-flow-quick-apply").isDisabled());
 await quick.locator("#cb-flow-quick-text").fill("Üdv a chatben!");await quick.locator("#cb-flow-quick-preview").click();assert.ok(await quick.locator("#cb-flow-quick-apply").isEnabled());await quick.locator("#cb-flow-quick-apply").click();
 const d=JSON.parse(await page.locator("#draft").inputValue());assert.equal(d.flows.length,1);assert.deepEqual(d.flows[0].trigger,{kind:"chat.welcome"});assert.equal(d.flows[0].enabled,false);assert.equal(d.flows[0].nodes[0].action.text,"Üdv a chatben!");assert.ok(compile(d).ok);
 await quick.locator("#cb-flow-quick-preview").click();assert.match(await quick.locator("#cb-flow-quick-status").textContent(),/Ütközés/);
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));}
 assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});

test("grouped greeting keywords are canonical, disabled-only and duplicate-safe in primary visual quickstart",async t=>{
 const original=keywordFlow("existing","szabály",true,"A szabály.");
 const {page,calls,errors}=await launch(t,[original]);const quick=page.locator("#cb-flow-quick-start");
 await quick.locator("#cb-flow-quick-template").selectOption("greeting-aliases");
 await quick.locator("#cb-flow-quick-keyword").fill("szia | SZIA");await quick.locator("#cb-flow-quick-preview").click();assert.ok(await quick.locator("#cb-flow-quick-apply").isDisabled());
 await quick.locator("#cb-flow-quick-keyword").fill("szabály | hello");await quick.locator("#cb-flow-quick-preview").click();assert.match(await quick.locator("#cb-flow-quick-status").textContent(),/Ütközés/);
 await quick.locator("#cb-flow-quick-keyword").fill(" SZIA | Jo\u0301 este\u0301t | hello ");await quick.locator("#cb-flow-quick-text").fill("Üdv!");await quick.locator("#cb-flow-quick-preview").click();assert.ok(await quick.locator("#cb-flow-quick-apply").isEnabled());await quick.locator("#cb-flow-quick-apply").click();
 const d=JSON.parse(await page.locator("#draft").inputValue());assert.deepEqual(d.flows[0],original);assert.equal(d.flows[1].enabled,false);assert.deepEqual(d.flows[1].trigger,{kind:"chat.keyword.any",reference:"szia | jó estét | hello"});assert.ok(compile(d).ok);
 await quick.locator("#cb-flow-quick-template").selectOption("keyword-rules");await quick.locator("#cb-flow-quick-keyword").fill("hello");await quick.locator("#cb-flow-quick-preview").click();assert.match(await quick.locator("#cb-flow-quick-status").textContent(),/Ütközés/);
 await page.setViewportSize({width:320,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});

test('P1.2 shared FAQ batch authoring in both full authenticated shells, literal alias safety, local stale/denied guards and exact compiler',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 for(const primary of [true,false])for(const theme of ['dark','light']){
  const name=(primary?'primary':'peer')+'-'+theme,origin='https://faq-'+name+'.test',page=await browser.newPage({viewport:{width:390,height:900}}),errors=[],calls=[],effects=[];page.on('pageerror',e=>errors.push(e.message));const prefs={ownerUserId:'fixture-'+name,theme,experience:'advanced',focusModules:[],recentRoutes:[],revision:1};
  const grouped={...keywordFlow('own-aliased-'+name,'árvíz',false,'Own '+name),trigger:{kind:'chat.keyword.any',reference:'ÁRVÍZ | nézői kérdés'}};
  const typed={schemaVersion:1,id:'typed-'+name,enabled:false,trigger:{kind:'chat.keyword',reference:'közösség'},entry:'role',nodes:[{id:'role',kind:'condition',variable:'role.vip',operator:'eq',value:true},{id:'yes',kind:'action',action:{kind:'chat.reply',text:'Own typed '+name}},{id:'no',kind:'stop'}],edges:[{from:'role',to:'yes',when:'true'},{from:'role',to:'no',when:'false'}]};
  const draft={prefix:'!',commands:[],timers:[],moderation:{mode:'dry-run',allowUserIds:[],rules:[]},flows:[grouped,typed],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}};
  await page.route('**/*',async r=>{const req=r.request(),url=new URL(req.url()),path=url.pathname;if(url.origin!==origin)return r.abort();
   if(path==='/api/auth/session')return r.fulfill({json:{ok:true,data:{authenticated:true,user:{id:prefs.ownerUserId,role:'admin'}}}});
   if(path==='/api/admin/ui-preferences')return r.fulfill({json:{ok:true,data:prefs}});
   if(path==='/api/admin/chatbot/status'){calls.push('status');return r.fulfill({json:{ok:true,data:{draftRevision:1,draft,activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[],tenantOAuthRedirectConfigured:false,managedPointsReadAvailable:false}}});}
   if(path.startsWith('/api/')){if(req.method()!=='GET')effects.push([req.method(),path]);return r.fulfill({status:503,json:{ok:false,error:'FIXTURE_ONLY'}});}
   const asset=path==='/admin/chatbot'?(primary?'admin-chatbot.html':'admin-tenant-chatbot.html'):path.slice(1);if(!/^(?:admin-[\w-]+\.(?:html|css|js)|assets\/[\w-]+\.(?:js|css))$/u.test(asset))return r.fulfill({status:404});let body;try{body=await readFile(new URL(asset,base),'utf8');}catch{return r.fulfill({status:404});}return r.fulfill({body,contentType:asset.endsWith('.html')?'text/html':asset.endsWith('.css')?'text/css':'text/javascript'});
  });
  await page.goto(origin+'/admin/chatbot');await page.waitForFunction(()=>!document.getElementById('save').disabled);await page.waitForFunction(theme=>document.documentElement.dataset.theme===theme&&document.querySelector('#adminThemeToggle')?.disabled===false,theme);await page.waitForLoadState('networkidle');await page.locator(primary?'#bot-automation-tab':'#bot-faq-tab').click();
  const prefix=primary?'cb-flow-faq':'tenant-faq',batch=page.locator('#'+prefix+'-batch'),preview=batch.locator('#'+prefix+'-batch-preview'),apply=batch.locator('#'+prefix+'-batch-apply'),status=batch.locator('#'+prefix+'-batch-status'),result=batch.locator('#'+prefix+'-batch-preview-result'),draftEl=page.locator('#draft');const before=await draftEl.inputValue();await batch.locator('summary').click();
  const fill=async(i,key,reply)=>{await batch.locator('#'+prefix+'-key-'+i).fill(key);await batch.locator('#'+prefix+'-reply-'+i).fill(reply);};
  await fill(0,'A\u0301rvíz','Alias collision');await preview.click();assert.match(await status.textContent(),/már szerepel/);assert.ok(await apply.isDisabled());assert.equal(await draftEl.inputValue(),before);
  await fill(0,'közösség','Typed collision');await preview.click();assert.match(await status.textContent(),/már szerepel/);assert.ok(await apply.isDisabled());await fill(0,' ÚJ\u00a0KÉRDÉS ','Szia {{user.display_name}}!');await batch.locator('#'+prefix+'-batch-add').click();await fill(1,'új kérdés','Duplicate');await preview.click();assert.match(await status.textContent(),/2. sor.*már szerepel/);assert.ok(await apply.isDisabled());
  await fill(1,'discord','/ban viewer');await preview.click();assert.ok(await apply.isDisabled());await fill(1,'discord','Szia {{stream.game}}');await preview.click();assert.ok(await apply.isDisabled());await fill(1,'discord','Own '+name+' <img src=bad>');await preview.click();assert.ok(await apply.isEnabled());assert.match(await result.textContent(),/2 kikapcsolt folyamat/);assert.equal(await result.locator('img').count(),0);assert.equal(await draftEl.inputValue(),before);assert.deepEqual(effects,[]);
  for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),name+' '+width);assert.ok(await batch.evaluate(e=>e.scrollWidth<=e.clientWidth+2));}await preview.focus();assert.ok(await preview.evaluate(e=>document.activeElement===e));if(process.env.FAQ_BATCH_SCREENSHOT_DIR)await batch.screenshot({path:process.env.FAQ_BATCH_SCREENSHOT_DIR+'/'+name+'.png'});
  await batch.locator('summary').click();await batch.locator('summary').click();await page.waitForFunction(id=>document.getElementById(id).disabled,prefix+'-batch-apply');await preview.click();assert.ok(await apply.isEnabled());
  await page.evaluate(()=>{const e=document.getElementById('draft');e.value+=' ';e.dispatchEvent(new Event('input',{bubbles:true}));});assert.ok(await apply.isDisabled());if(primary)await page.locator('#cb-flow-faq-refresh').click();await preview.click();assert.ok(await apply.isEnabled());await apply.click();const after=JSON.parse(await draftEl.inputValue());assert.deepEqual(after.flows.slice(0,2),draft.flows);assert.equal(after.flows.length,4);assert.deepEqual(after.flows.slice(2).map(f=>f.trigger.reference),['új kérdés','discord']);assert.ok(after.flows.slice(2).every(f=>!f.enabled));assert.equal(compile(after).ok,true);assert.deepEqual(effects,[]);
  // Reopened/new local candidate cannot survive workspace invalidation.
  if(!await batch.evaluate(e=>e.open))await batch.locator('summary').click();await fill(0,'utolsó','No stale stage');await preview.click();assert.ok(await apply.isEnabled());await page.evaluate(()=>document.dispatchEvent(new CustomEvent('chatbot-workspace-invalidated')));assert.ok(await apply.isDisabled());if(await batch.locator('#'+prefix+'-key-0').count()){assert.equal(await batch.locator('#'+prefix+'-key-0').inputValue(),'');assert.ok(await batch.locator('#'+prefix+'-key-0').isDisabled());}assert.deepEqual(JSON.parse(await draftEl.inputValue()).flows,after.flows);assert.deepEqual(calls,['status']);assert.deepEqual(effects,[]);assert.deepEqual(errors,[]);
 }
});

test('P1.4 shared native stream builder checks exact own dependencies before draft enable, both authenticated shells and themes',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 for(const primary of [true,false])for(const theme of ['dark','light']){
  const name=(primary?'primary':'peer')+'-'+theme,origin='https://native-flow-'+name+'.test',page=await browser.newPage({viewport:{width:390,height:900}}),errors=[],calls=[],effects=[];page.on('pageerror',e=>errors.push(e.message));const prefs={ownerUserId:'fixture-'+name,theme,experience:'advanced',focusModules:[],recentRoutes:[],revision:1};let mode='ok';
  const original=keywordFlow('own-'+name,'szia',false,'Own '+name),draft={prefix:'!',commands:[],timers:[],moderation:{mode:'dry-run',allowUserIds:[],rules:[]},flows:[original],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}};
  await page.route('**/*',async r=>{const req=r.request(),url=new URL(req.url()),path=url.pathname;if(url.origin!==origin)return r.abort();
   if(path==='/api/auth/session')return r.fulfill({json:{ok:true,data:{authenticated:true,user:{id:prefs.ownerUserId,role:'admin'}}}});
   if(path==='/api/admin/ui-preferences')return r.fulfill({json:{ok:true,data:prefs}});
   if(path==='/api/admin/chatbot/status'){calls.push('status');return r.fulfill({json:{ok:true,data:{draftRevision:1,draft,activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[],tenantOAuthRedirectConfigured:false,managedPointsReadAvailable:false}}});}
   if(path==='/api/admin/chatbot/managed-stream-readiness'){assert.equal(req.method(),'GET');assert.equal(url.search,'');calls.push('readiness');if(mode==='denied')return r.fulfill({status:403});return r.fulfill({json:{code:'ok',sources:['channel.follow','channel.subscribe','channel.subscription.gift','channel.cheer','channel.raid'].map(type=>({type,state:'matched',sourceActive:true,alertActive:true})),overlayToken:'active',chat:{localRegistration:'verified',activation:'paused',activeRevision:null},timerRuntime:'not_active',nativeChatFlows:{draftRevision:mode==='stale'?2:1,rows:[{type:'stream.online',state:primary?'ready':'dependency_not_verified'},{type:mode==='forged'?'channel.raid':'stream.offline',state:'disabled'}]},receipts24h:0,displayProof:'not_measured',checkedAtMs:Date.now()}});}
   if(path.startsWith('/api/')){if(req.method()!=='GET')effects.push([req.method(),path]);return r.fulfill({status:503,json:{ok:false,error:'FIXTURE_ONLY'}});}
   const asset=path==='/admin/chatbot'?(primary?'admin-chatbot.html':'admin-tenant-chatbot.html'):path.slice(1);if(!/^(?:admin-[\w-]+\.(?:html|css|js)|assets\/[\w-]+\.(?:js|css))$/u.test(asset))return r.fulfill({status:404});let body;try{body=await readFile(new URL(asset,base),'utf8');}catch{return r.fulfill({status:404});}return r.fulfill({body,contentType:asset.endsWith('.html')?'text/html':asset.endsWith('.css')?'text/css':'text/javascript'});
  });
  await page.goto(origin+'/admin/chatbot');await page.waitForFunction(()=>!document.getElementById('save').disabled);await page.waitForFunction(theme=>document.documentElement.dataset.theme===theme&&document.querySelector('#adminThemeToggle')?.disabled===false,theme);await page.waitForLoadState('networkidle');await page.locator(primary?'#bot-automation-tab':'#bot-faq-tab').click();
  const stream=page.locator('#managed-stream-flow-builder'),input=stream.locator('#managed-stream-flow-message'),add=stream.locator('#managed-stream-flow-add'),check=stream.locator('#managed-stream-flow-readiness-check'),readStatus=stream.locator('#managed-stream-flow-readiness-state'),rows=stream.locator('#managed-stream-flow-readiness-rows'),draftEl=page.locator('#draft');const before=await draftEl.inputValue();
  for(const text of ['\nSzia','Szia {név}','{{user.display_name}}','/ban viewer','Szia\u202e']){await input.fill(text);await add.click();assert.equal(await draftEl.inputValue(),before);}
  await input.fill(' Jo\u0301 reggelt! ');await add.click();let after=JSON.parse(await draftEl.inputValue());assert.deepEqual(after.flows[0],original);assert.equal(after.flows[1].enabled,false);assert.equal(after.flows[1].nodes[0].action.text,'Jó reggelt!');assert.ok(compile(after).ok);
  const enable=stream.getByRole('button',{name:'Adásfolyamat engedélyezése a piszkozatban'});assert.ok(await enable.isDisabled());assert.deepEqual(calls,['status']);
  await check.click();await rows.waitFor({state:'visible'});assert.equal(await rows.locator('li').count(),2);assert.match(await rows.textContent(),primary?/Helyi függőség igazolt/:/Natív eseménykapcsolat vagy séma nem igazolt/);assert.match(await rows.textContent(),/Kapu kikapcsolt/);assert.equal(await enable.isDisabled(),!primary);
  for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),name+' '+width);assert.ok(await stream.evaluate(e=>e.scrollWidth<=e.clientWidth+2));}
  await page.evaluate(()=>{const e=document.getElementById('draft');e.value+=' ';e.dispatchEvent(new Event('input',{bubbles:true}));});assert.ok(await enable.isDisabled());assert.ok(await rows.isHidden());
  mode='stale';await check.click();await page.waitForFunction(()=>document.getElementById('managed-stream-flow-readiness-state')?.textContent.includes('nem ellenőrizhető'));assert.ok(await enable.isDisabled());mode='forged';await check.click();await page.waitForFunction(()=>document.getElementById('managed-stream-flow-readiness-state')?.textContent.includes('nem ellenőrizhető'));assert.ok(await rows.isHidden());
  mode='ok';await page.clock.install();await check.click();await rows.waitFor({state:'visible'});await page.clock.fastForward(31000);assert.ok(await rows.isHidden());assert.ok(await enable.isDisabled());assert.match(await readStatus.textContent(),/lejárt/);
  await check.click();await rows.waitFor({state:'visible'});if(primary){await enable.click();after=JSON.parse(await draftEl.inputValue());assert.equal(after.flows[1].enabled,true);assert.ok(compile(after).ok);assert.ok(await rows.isHidden());}else assert.ok(await enable.isDisabled());
  await input.fill('Privát helyi szöveg');mode='denied';await check.click();await page.waitForFunction(()=>document.getElementById('managed-stream-flow-readiness-state')?.textContent.includes('nem ellenőrizhető'));assert.equal(await input.inputValue(),'');
  await input.fill('Revoked');await page.evaluate(()=>document.dispatchEvent(new CustomEvent('chatbot-workspace-invalidated')));assert.equal(await input.inputValue(),'');assert.ok(await input.isDisabled());assert.deepEqual(JSON.parse(await draftEl.inputValue()).flows,after.flows);assert.deepEqual(effects,[]);assert.deepEqual(errors,[]);
 }
});

test('P1.4 shared focused synthetic provider flow review in both authenticated shells, typed actions and stale/forged lifecycle',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:['--no-sandbox']});t.after(()=>browser.close());
 const source="import {simulateDraft} from './src/core/chatbot-workspace.ts';const raw=await Array.fromAsync(process.stdin);const x=JSON.parse(raw.join(''));process.stdout.write(JSON.stringify(simulateDraft(x.body.draft,x.site,x.body.revision+1,x.body.text,x.body.badges,x.body.liveStatus,1700000000000)));";
 const runSimulation=(body,site)=>JSON.parse(execFileSync(process.execPath,['--experimental-loader','./tests/ts-extension-loader.mjs','--input-type=module','-e',source],{cwd:repo,input:JSON.stringify({body,site}),stdio:['pipe','pipe','pipe']}));
 for(const primary of [true,false])for(const theme of ['dark','light']){
  const name=(primary?'primary':'peer')+'-'+theme,site=primary?'site-default':'site-other',origin='https://flow-review-'+name+'.test',page=await browser.newPage({viewport:{width:390,height:900}}),errors=[],calls=[],effects=[];page.on('pageerror',e=>errors.push(e.message));const prefs={ownerUserId:'fixture-'+name,theme,experience:'advanced',focusModules:[],recentRoutes:[],revision:1};let mode='ok',hold=null,release;
  const flow=(id,kind,action)=>({schemaVersion:1,id,enabled:false,trigger:{kind},entry:'act',nodes:[{id:'act',kind:'action',action}],edges:[]});
  const draft={prefix:'!',commands:[],timers:[],moderation:{mode:'dry-run',allowUserIds:[],rules:[]},flows:[flow('same-follow','channel.follow',{kind:'chat.reply',text:'Own '+name+' {{user.display_name}} <img src=bad>'}),flow('same-stream','stream.online',{kind:'chat.reply',text:'Own stream '+name}),flow('same-raid','channel.raid',{kind:'chat.reply',text:'Raid {{event.viewer_count}}!'}),flow('same-overlay','channel.subscribe',{kind:'overlay.emit',overlayId:'main',event:'sub',text:'Saját minta'}),flow('same-counter','admin.manual',{kind:'counter.increment',counterId:'fixture',delta:3})],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}};
  await page.route('**/*',async r=>{const req=r.request(),url=new URL(req.url()),path=url.pathname;if(url.origin!==origin)return r.abort();
   if(path==='/api/auth/session')return r.fulfill({json:{ok:true,data:{authenticated:true,user:{id:prefs.ownerUserId,role:'admin'}}}});
   if(path==='/api/admin/ui-preferences')return r.fulfill({json:{ok:true,data:prefs}});
   if(path==='/api/admin/chatbot/status'){calls.push('status');return r.fulfill({json:{ok:true,data:{draftRevision:1,draft,activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[],tenantOAuthRedirectConfigured:false,managedPointsReadAvailable:false}}});}
   if(path==='/api/admin/chatbot/simulate'){assert.equal(req.method(),'POST');assert.equal(url.search,'');calls.push('simulate');const body=req.postDataJSON();assert.equal(body.revision,1);const value=runSimulation(body,site);if(hold){const pending=hold;hold=null;await pending;}if(mode==='forged')value.flows[0].intents[0].executable=true;if(mode==='foreign')value.flows[0].id='foreign';if(mode==='denied')return r.fulfill({status:403,json:{ok:false,error:{code:'SITE_ACCESS_DENIED'}}});return r.fulfill({json:{ok:true,data:value}});}
   if(path.startsWith('/api/')){if(req.method()!=='GET')effects.push([req.method(),path]);return r.fulfill({status:503,json:{ok:false,error:'FIXTURE_ONLY'}});}
   const asset=path==='/admin/chatbot'?(primary?'admin-chatbot.html':'admin-tenant-chatbot.html'):path.slice(1);if(!/^(?:admin-[\w-]+\.(?:html|css|js)|assets\/[\w-]+\.(?:js|css))$/u.test(asset))return r.fulfill({status:404});let body;try{body=await readFile(new URL(asset,base),'utf8');}catch{return r.fulfill({status:404});}if(asset==='admin-chatbot-simulator.js')assert.equal(url.search,'?v=3-flow-review');return r.fulfill({body,contentType:asset.endsWith('.html')?'text/html':asset.endsWith('.css')?'text/css':'text/javascript'});
  });
  await page.goto(origin+'/admin/chatbot');await page.waitForFunction(()=>!document.getElementById('save').disabled);await page.waitForFunction(theme=>document.documentElement.dataset.theme===theme&&document.querySelector('#adminThemeToggle')?.disabled===false,theme);await page.waitForLoadState('networkidle');await page.locator(primary?'#bot-automation-tab':'#bot-commands-tab').click();
  const rawId=primary?'result':'tenant-sim-result',review=page.locator('#'+rawId+'-flow-review'),select=review.locator('#'+rawId+'-flow-select'),detail=review.locator('#'+rawId+'-flow-detail'),status=review.locator('#'+rawId+'-flow-status'),run=page.locator(primary?'#simulate':'#tenant-simulate'),message=page.locator(primary?'#message':'#tenant-sim-message'),draftEl=page.locator('#draft');const before=await draftEl.inputValue();
  await message.fill('!hello');assert.ok(await select.isDisabled());assert.deepEqual(calls,['status']);
  await run.click();await page.waitForFunction(id=>!document.getElementById(id).disabled,rawId+'-flow-select');assert.equal(await select.locator('option').count(),6);
  await select.selectOption('same-follow');assert.match(await detail.textContent(),new RegExp('Own '+name+' TesztNéző'));assert.equal(await detail.locator('img').count(),0);assert.match(await detail.textContent(),/OBS-engedély nem chatfolyamat-engedély/);assert.match(await detail.textContent(),primary?/első munkaterület,/u:/csak az első munkaterületen/u);assert.match(await status.textContent(),/kikapcsolva/);
  await select.selectOption('same-stream');assert.match(await detail.textContent(),/literális válasz szerkezete illeszkedik/);assert.doesNotMatch(await detail.textContent(),/OBS-engedély nem chatfolyamat-engedély/);
  await select.selectOption('same-raid');assert.match(await detail.textContent(),/Blokkolt minta/);assert.match(await detail.textContent(),/hiányzik a művelet adata/);
  await select.selectOption('same-overlay');assert.match(await detail.textContent(),/Minta overlay main · sub/);assert.match(await detail.textContent(),/nincs OBS-kézbesítés/);
  await select.selectOption('same-counter');assert.match(await detail.textContent(),/Minta számláló fixture: \+3; nincs írás/);assert.deepEqual(calls,['status','simulate']);
  for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),name+' '+width);assert.ok(await review.evaluate(e=>e.scrollWidth<=e.clientWidth+2));}
  await message.fill('!changed');assert.ok(await select.isDisabled());assert.equal(await detail.textContent(),'');await message.fill('!hello');
  mode='forged';await run.click();await page.waitForFunction(id=>document.getElementById(id)?.textContent.includes('nem ellenőrizhető'),rawId+'-flow-status');assert.ok(await select.isDisabled());mode='foreign';await run.click();await page.waitForFunction(id=>document.getElementById(id)?.textContent.includes('nem ellenőrizhető'),rawId+'-flow-status');assert.equal(await detail.textContent(),'');
  mode='ok';await page.clock.install();await run.click();await page.waitForFunction(id=>!document.getElementById(id).disabled,rawId+'-flow-select');await select.selectOption('same-follow');await page.clock.fastForward(61000);assert.ok(await select.isDisabled());assert.equal(await detail.textContent(),'');assert.match(await status.textContent(),/lejárt/);
  hold=new Promise(r=>release=r);await run.click();await page.waitForFunction(id=>document.getElementById(id)?.textContent.includes('fut'),rawId+'-flow-status');await page.locator(primary?'#bot-commands-tab':'#bot-faq-tab').click();await page.locator(primary?'#bot-automation-tab':'#bot-commands-tab').click();release();await page.waitForFunction(id=>!document.getElementById(id).disabled,primary?'simulate':'tenant-simulate');assert.ok(await select.isDisabled());assert.equal(await detail.textContent(),'');
  await run.click();await page.waitForFunction(id=>!document.getElementById(id).disabled,rawId+'-flow-select');await select.selectOption('same-follow');await page.evaluate(()=>document.dispatchEvent(new CustomEvent('chatbot-workspace-invalidated')));assert.ok(await select.isDisabled());assert.equal(await detail.textContent(),'');assert.equal(await draftEl.inputValue(),before);assert.deepEqual(effects,[]);assert.deepEqual(errors,[]);
 }
});
