import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
const base=new URL("../../public/",import.meta.url);
const initial=[
 {id:"one",trigger:"szia",template:"Szia!",category:"Közösség",tags:["Kezdők","Üdvözlés"],enabled:true,aliases:["hello"]},
 {id:"two",trigger:"valassz",template:"{{random.choice}}",category:"Játék",tags:["Kezdők","Mini"],enabled:false,availability:"live"},
 {id:"three",trigger:"szabaly",template:"Tisztelet.",category:"Közösség",tags:["Szabály"],enabled:true},
 {id:"four",trigger:"info",template:"{{args[9]}}",enabled:false}
];
async function launch(t){
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:900}}),calls=[],errors=[],dialogs=[];page.on("pageerror",error=>errors.push(error.message));let approve=false;page.on("dialog",d=>{dialogs.push(d.message());approve?d.accept():d.dismiss();});
 const allowed=/^(admin-chatbot(?:-[\w-]+)?\.(?:html|css|js)|admin-integrations\.css|admin-stream-workspace\.css|assets\/(?:admin-v3-provider-workspaces\.css|admin-chatbot-public-catalogue\.js))$/;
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
 await page.goto("https://creator.test/admin/chatbot");await page.waitForFunction(()=>!document.getElementById("save").disabled);return {page,calls,errors,dialogs,confirm(){approve=true;}};
}
test("the chatbot opens on the focused commands workspace and keeps task navigation local",async t=>{
 const {page,errors}=await launch(t);
 assert.equal(await page.locator("#bot-commands-tab").getAttribute("aria-selected"),"true");
 assert.equal(await page.locator("#bot-commands-panel").isVisible(),true);
 assert.equal(await page.locator("#bot-overview-panel").isVisible(),false);
 assert.equal(await page.locator(".stream-navigation").evaluate(el=>el.parentElement.classList.contains("stream-content")),true);
 assert.equal(await page.locator("#bot-commands-panel #add").isVisible(),true);
 assert.equal(await page.locator("#command-refine").getAttribute("open"),null);
 assert.equal(await page.locator("#command-selection-tools").getAttribute("open"),null);
 assert.equal(await page.locator(".v3-command-tools").evaluate(el=>!!(document.querySelector("#commands").compareDocumentPosition(el)&Node.DOCUMENT_POSITION_FOLLOWING)),true);
 assert.equal(await page.locator("#command-tools #command-starter").count(),1);
 assert.equal(await page.locator("#command-tools #command-migration").count(),1);
 const opening=await page.locator("#commands").evaluate(el=>({offset:el.getBoundingClientRect().top-document.querySelector(".v3-command-panel-heading").getBoundingClientRect().bottom,above:[...el.parentElement.children].slice(0,[...el.parentElement.children].indexOf(el)).map(n=>[n.id||n.className||n.tagName,Math.round(n.getBoundingClientRect().height)])}));
 assert.ok(opening.offset<325,"command list follows compact controls rather than secondary tools: "+JSON.stringify(opening)+"");
 await page.evaluate(()=>document.body.classList.add("admin-shell-ready"));
 assert.equal(await page.locator(".stream-shell").evaluate(el=>getComputedStyle(el).display),"block");
 assert.equal(await page.locator(".bot-tabs").getAttribute("aria-orientation"),"horizontal");
 assert.equal(await page.locator(".bot-tabs").evaluate(el=>getComputedStyle(el).display),"flex");
 await page.setViewportSize({width:1280,height:900});
 const headingLayout=await page.locator('.v3-command-panel-heading').evaluate(el=>{const title=el.querySelector('h2').getBoundingClientRect(),action=el.querySelector('#add').getBoundingClientRect();return {titleBottom:title.bottom,actionTop:action.top,actionLeft:action.left,titleRight:title.right};});
 assert.ok(headingLayout.actionTop < headingLayout.titleBottom && headingLayout.actionLeft >= headingLayout.titleRight, 'new command action sits beside the list heading on desktop');
 await page.setViewportSize({width:320,height:800});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
 assert.equal(await page.locator('#bot-commands-panel .v3-command-panel-heading #add').isVisible(),true);
 await page.locator("#bot-timers-tab").click();assert.equal(new URL(page.url()).hash,"#bot-timers");
 await page.goBack();await page.waitForFunction(()=>document.getElementById("bot-commands-tab")?.getAttribute("aria-selected")==="true");
 assert.equal(await page.locator("#bot-commands-tab").getAttribute("aria-selected"),"true");assert.deepEqual(errors,[]);
});
test("bulk selection is scoped to visible filtered commands, confirms changes, and preserves unrelated fields",async t=>{
 const {page,calls,errors,dialogs,confirm}=await launch(t);const parse=async()=>JSON.parse(await page.locator("#draft").inputValue());
 await page.locator("#command-refine > summary").click();await page.locator("#command-selection-tools > summary").click();
 const group=page.locator("#command-group-filter"),tag=page.locator("#command-tag-filter"),all=page.locator("#command-select-visible"),selected=page.locator("#command-selected-count");
 await all.check();assert.match(await selected.textContent(),/4 kijelölve/);await group.selectOption("value:közösség");assert.match(await selected.textContent(),/2 kijelölve/);await tag.selectOption("value:kezdők");assert.match(await selected.textContent(),/1 kijelölve/);
 await page.locator("#command-bulk-disable").click();assert.match(dialogs[0],/1 parancsot/);assert.equal((await parse()).commands[0].enabled,true);assert.match(await selected.textContent(),/1 kijelölve/);confirm();await page.locator("#command-bulk-disable").click();
 let d=await parse();assert.equal(d.commands[0].enabled,false);assert.deepEqual(d.commands.slice(1),initial.slice(1));assert.deepEqual({...d.commands[0],enabled:true},initial[0]);assert.match(await selected.textContent(),/0 kijelölve/);assert.match(await page.locator("#draft-indicator").textContent(),/Nincs mentve/);assert.ok(await page.locator("#activate").isDisabled());
 await group.selectOption("all");await tag.selectOption("all");await page.locator("#command-enabled-filter").selectOption("false");await all.check();assert.match(await selected.textContent(),/3 kijelölve/);await page.locator("#command-bulk-enable").click();assert.ok((await parse()).commands.every(c=>c.enabled));assert.match(await selected.textContent(),/0 kijelölve/);
 assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});
test("tags and group search are editable; keyboard selection and quick test use real supported sample inputs",async t=>{
 const {page,calls,errors}=await launch(t);const parse=async()=>JSON.parse(await page.locator("#draft").inputValue());
 const one=page.locator('[data-command-id="one"]'),extras=one.locator(".command-extras");await one.locator(".v3-command-open").click();await extras.locator(":scope > summary").click();const tags=extras.getByLabel("Címkék (vesszővel, legfeljebb 8)");
 await tags.fill("Kezdők, KEZDŐK");await tags.blur();assert.deepEqual((await parse()).commands[0].tags,initial[0].tags);
 await tags.fill("Új, Információ");await tags.blur();assert.deepEqual((await parse()).commands[0].tags,["Új","Információ"]);assert.match(await one.locator(".command-library-chips").textContent(),/Információ/);
 await page.locator("#command-search").fill("információ");assert.match(await page.locator("#command-search-count").textContent(),/1 \/ 4/);
 const checkbox=one.getByRole("checkbox",{name:"Kijelölés: szia"});await checkbox.focus();await page.keyboard.press("Space");assert.match(await page.locator("#command-selected-count").textContent(),/1 kijelölve/);
 await page.locator("#draft").evaluate(el=>{el.value+=" ";el.dispatchEvent(new Event("input"));});assert.match(await page.locator("#command-selected-count").textContent(),/0 kijelölve/);assert.ok(await page.locator("#command-bulk-disable").isDisabled());
 await page.locator("#command-search").fill("");await page.locator('[data-command-id="two"] .v3-command-open').click();await page.locator('[data-command-id="two"]').getByRole("button",{name:"Kipróbálás",exact:true}).click();assert.equal(await page.locator("#message").inputValue(),"?valassz pizza | burger");assert.equal(await page.locator("#live").inputValue(),"live");
 await page.locator("#bot-commands-tab").click();await page.locator('[data-command-id="four"] .v3-command-open').click();await page.locator('[data-command-id="four"]').getByRole("button",{name:"Kipróbálás",exact:true}).click();assert.match(await page.locator("#message").inputValue(),/\?info példa1.*példa10/);await page.locator("#bot-commands-tab").click();
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));}
 assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});

test("compact V3 rows make draft data readable and reveal only the selected editor",async t=>{
 const {page,calls,errors}=await launch(t);
 const first=page.locator('[data-command-id="one"]'),next=page.locator('[data-command-id="two"]');
 const toggle=first.locator(".v3-command-open"),editor=first.locator(".v3-command-editor");
 assert.equal(await first.locator(".v3-command-name").textContent(),"?szia");
 assert.equal(await first.locator(".v3-command-summary-state").textContent(),"Engedélyezett");
 assert.ok(!await editor.isVisible()&&!await next.locator(".v3-command-editor").isVisible());
 for(const width of [320,390,1366]){
  await page.setViewportSize({width,height:900});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  const measures=await first.locator(".v3-command-record").evaluate(el=>{const box=el.getBoundingClientRect();return {width:box.width,children:[...el.children].map(n=>{const a=n.getBoundingClientRect();return [n.className,a.width,a.left-box.left,a.right-box.right];})};});
  assert.ok(measures.children.every(([,w,left,right])=>w>0&&left>=-1&&right<=1),width+":"+JSON.stringify(measures));
 }
 await toggle.press("Enter");
 assert.equal(await toggle.getAttribute("aria-expanded"),"true");
 assert.ok(await editor.isVisible()&&!await next.locator(".v3-command-editor").isVisible());
 await editor.getByLabel("Válasz",{exact:true}).fill("Friss próbaszöveg");
 await editor.getByLabel("Válasz",{exact:true}).blur();
 assert.equal(await first.locator(".v3-command-summary-reply").textContent(),"Friss próbaszöveg");
 await toggle.press("Space");assert.ok(!await editor.isVisible());
 assert.equal(await toggle.evaluate(el=>el===document.activeElement),true);
 assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});

test("public command selection is explicit draft-only; duplicate never inherits publishing opt-in",async t=>{
 const {page,calls,errors,dialogs,confirm}=await launch(t);const parse=async()=>JSON.parse(await page.locator("#draft").inputValue());
 const one=page.locator('[data-command-id="one"]');await one.locator(".v3-command-open").click();
 const checkbox=one.getByRole("checkbox",{name:"Nyilvános parancslistában szerepelhet"});assert.equal(await checkbox.isChecked(),false);
 await checkbox.click();assert.equal((await parse()).commands[0].publicListed,true);assert.equal(dialogs.length,0,"reversible draft selection does not use a blocking browser modal");
 await one.getByRole("button",{name:"Duplikálás piszkozatba"}).click();
 const d=await parse();assert.equal(d.commands[0].publicListed,true);assert.equal(d.commands.at(-1).publicListed,undefined);assert.equal(d.commands.at(-1).enabled,false);
 assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);
});

test("bulk public catalogue selection is preview-only, excludes disabled commands, and fences stale drafts",async t=>{
 const {page,calls,errors,dialogs}=await launch(t);const parse=async()=>JSON.parse(await page.locator("#draft").inputValue());
 const panel=page.locator("#public-command-catalogue");await panel.getByText("Nyilvános parancslista összeállítása",{exact:true}).click();
 await panel.getByRole("button",{name:"Parancslista előnézete"}).click();
 assert.equal(await panel.getByRole("checkbox",{name:"Listázás: ?valassz"}).count(),0);
 await panel.getByRole("checkbox",{name:"Listázás: ?szia"}).check();
 assert.equal((await parse()).commands[0].publicListed,undefined);
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),"public list mobile overflow "+width);}
 await page.locator('[data-command-id="three"] .v3-command-open').click();
 await page.locator('[data-command-id="three"]').getByRole("checkbox",{name:"Nyilvános parancslistában szerepelhet"}).click();
 assert.equal(await panel.getByRole("button",{name:"Listázási kijelölések alkalmazása a piszkozatban"}).isDisabled(),true);
 await panel.getByRole("button",{name:"Parancslista előnézete"}).click();
 await panel.getByRole("checkbox",{name:"Listázás: ?szia"}).check();
 await panel.getByRole("button",{name:"Listázási kijelölések alkalmazása a piszkozatban"}).click();
 const d=await parse();assert.equal(d.commands[0].publicListed,true);assert.equal(d.commands[2].publicListed,true);
 assert.equal(d.commands[1].publicListed,undefined);assert.equal(d.commands[3].publicListed,undefined);
 await panel.getByRole("button",{name:"Parancslista előnézete"}).click();
 await page.evaluate(()=>document.dispatchEvent(new CustomEvent("chatbot-workspace-invalidated")));
 assert.equal(await panel.getByRole("button",{name:"Parancslista előnézete"}).isDisabled(),true);
 assert.equal(await panel.getByRole("button",{name:"Listázási kijelölések alkalmazása a piszkozatban"}).isDisabled(),true);
 assert.equal(await panel.getByRole("checkbox",{name:"Listázás: ?szia"}).count(),0);
 assert.deepEqual(await parse(),d);
 assert.deepEqual(calls,["status"]);assert.deepEqual(errors,[]);assert.deepEqual(dialogs,[]);
});

test("managed readiness guided recovery, safe local simulations and appearance mount in actual workspace tabs, tenant and community",async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 for(const [name,file,width] of [["canonical","admin-chatbot.html",1280],["tenant","admin-tenant-chatbot.html",390],["community","admin-community.html",390]]){
  const page=await browser.newPage({viewport:{width,height:900}}),calls=[],effects=[];
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://'+name+'.test/**',async route=>{
   const req=route.request(),path=new URL(req.url()).pathname;
   if(path==='/api/auth/session')return route.fulfill({json:{ok:true,data:{authenticated:true,user:{id:'fixture-user',role:'admin'}}}});
   if(path==='/api/admin/chatbot/managed-obs-visual'){calls.push([req.method(),path]);return route.fulfill({json:{code:'ok',context:'a'.repeat(64),preset:'original',stored:false,active:false,canSave:true}});}
   if(path==='/api/admin/chatbot/managed-stream-readiness'){calls.push([req.method(),path]);const peer=name==='tenant';return route.fulfill({json:{code:'ok',sources:['channel.follow','channel.subscribe','channel.subscription.gift','channel.cheer','channel.raid'].map((type,i)=>({type,state:peer?['uncertain','submitted','delete_pending','blocked','matched'][i]:'matched',sourceActive:!peer||i===4,alertActive:!peer})),overlayToken:peer?'expired':'active',chat:{localRegistration:peer?'not_verified':'verified',activation:peer?'paused':'active',activeRevision:peer?null:32},timerRuntime:peer?'not_active':'ready',receipts24h:0,nativeChatFlows:{draftRevision:32,rows:[{type:'stream.online',state:'dependency_not_verified'},{type:'stream.offline',state:'disabled'}]},displayProof:'not_measured',checkedAtMs:Date.now()}});}
   if(path==='/api/admin/chatbot/simulate'){calls.push([req.method(),path]);assert.equal(req.method(),'POST');assert.equal(req.postDataJSON().text,'!hello');return route.fulfill({json:{ok:true,data:{simulationOnly:true,command:{status:'ready',intent:{message:'Helyi minta '+name}},moderation:{status:'allow'},timers:[],flows:[]}}});}
   if(/\/(?:managed-provider-source|managed-obs-token|managed-obs-test|managed-obs-settings|save|activate|pause|overlay-test)(?:$|\/)/u.test(path))effects.push([req.method(),path]);
   if(path==='/api/admin/chatbot/status')return route.fulfill({json:{ok:true,data:{draftRevision:1,tenantOAuthRedirectConfigured:false,managedPointsReadAvailable:false,draft:{prefix:'!',commands:[{id:'sample-command',trigger:'hello',template:'Helyi minta',enabled:true}],timers:[],moderation:{mode:'dry-run',allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}},activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[]}}});
   if(path.startsWith('/api/'))return route.fulfill({status:403,json:{ok:false,error:'fixture-only'}});
   const f=path==='/admin/chatbot'||path==='/admin/community'?file:path.slice(1);
   if(!/^(?:admin-[\w-]+\.(?:html|css|js)|assets\/[\w-]+\.(?:js|css))$/.test(f)){return route.fulfill({status:404});}
   try{return route.fulfill({status:200,body:await readFile(new URL(f,base),'utf8'),contentType:f.endsWith('.html')?'text/html':f.endsWith('.js')?'text/javascript':'text/css'});}catch{return route.fulfill({status:404});}
  });
  const route=name==='community'?'/admin/community':'/admin/chatbot';
  await page.goto('https://'+name+'.test'+route+(name==='canonical'?'#bot-overlays':''));
  const visual=page.locator('[data-managed-o-b-s-visual]'),readiness=page.locator('[data-managed-stream-readiness]');
  assert.equal(await visual.count(),1,name+JSON.stringify({errors,dom:await page.evaluate(()=>({scripts:[...document.scripts].map(x=>x.src).filter(x=>x.includes("visual")||x.includes("readiness")),title:document.title,main:!!document.querySelector("main"),host:!!document.getElementById("bot-overlays-panel")}))}));assert.equal(await readiness.count(),1,name);assert.deepEqual(calls,[],name);assert.deepEqual(effects,[],name);
  if(name!=='community'){
   assert.equal(await page.locator('#bot-overlays-panel [data-managed-o-b-s-visual]').count(),1,name);
   assert.equal(await page.locator('#bot-health-panel [data-managed-stream-readiness]').count(),1,name);
   assert.equal(await page.locator('#bot-events-panel [data-managed-provider-source]').count(),1,name);
   for(const selector of ['[data-managed-o-b-s-token]','[data-managed-o-b-s-presentation]','[data-managed-o-b-s-test]','[data-detached-alert-preview]'])assert.equal(await page.locator('#bot-overlays-panel '+selector).count(),1,name+selector);
   assert.equal(await page.locator('#bot-commands-panel [data-managed-o-b-s-visual],#bot-commands-panel [data-managed-stream-readiness]').count(),0,name);
   await page.locator('#bot-overlays-tab').click();
  }
  await visual.locator('summary').click();await visual.locator('[data-load]').click();await visual.getByText('A saját megjelenés ellenőrizve.').waitFor();assert.equal(await visual.locator('[data-preset]').inputValue(),'original');
  if(name!=='community')await page.locator('#bot-health-tab').click();
  await readiness.locator('summary').click();await readiness.locator('[data-load]').click();await readiness.getByText(/A saját készenléti állapot ellenőrizve/u).waitFor();assert.equal(await readiness.locator('[data-sources] li').count(),5);
  assert.deepEqual(calls,[['GET','/api/admin/chatbot/managed-obs-visual'],['GET','/api/admin/chatbot/managed-stream-readiness']],name);
  const guide=readiness.locator('[data-guide]');assert.equal(await guide.isVisible(),true);assert.match(await guide.textContent(),/tényleges OBS-megjelenítés külön bizonyíték/u);
  if(name==='tenant'){const text=await guide.textContent();for(const phrase of ['Bizonytalan korábbi művelet','Ne ismételd meg a létrehozást','Törlés igazolására vár','Ellentmondó kapcsolat','előbb a saját OBS-forrást ellenőrizd','A parancskiadás szünetel','aktuális engedélyt és moderátori állapotot'])assert.ok(text.includes(phrase),phrase);assert.match(text,/0\/5 helyileg/);}
  else assert.match(await guide.textContent(),/5\/5 helyileg/);
  const refresh=async()=>{if(name!=='community')await page.locator('#bot-health-tab').click();if(!(await readiness.locator('details').getAttribute('open')!==null))await readiness.locator('summary').click();await readiness.locator('[data-load]').click();await guide.waitFor({state:'visible'});};
  const before=await page.locator('#draft').count()?await page.locator('#draft').inputValue():null;
  const chooseSource=guide.locator('[data-destination="sources"][data-source-type="channel.raid"]');await chooseSource.click();
  const source=page.locator('[data-managed-provider-source]');assert.equal(await source.locator('[data-type]').inputValue(),'channel.raid');assert.equal(await source.locator('[data-load]').isVisible(),true);
  assert.equal(await guide.isVisible(),false);assert.equal(calls.length,2);assert.deepEqual(effects,[]);
  if(name!=='community'){
   if(name==='canonical')assert.equal(await page.locator('#bot-events-tab').getAttribute('aria-selected'),'true');
   if(name==='tenant'){await refresh();await guide.locator('[data-destination="token"]').click();assert.equal(await page.locator('[data-managed-o-b-s-token] [data-load]').isVisible(),true);assert.deepEqual(effects,[]);}
   await refresh();await guide.locator('[data-destination="simulation"]').click();
   const msg=page.locator(name==='canonical'?'#message':'#tenant-sim-message'),run=page.locator(name==='canonical'?'#simulate':'#tenant-simulate');assert.equal(await msg.isVisible(),true,name+' visible');assert.equal(await msg.evaluate(el=>document.activeElement===el),true,name+' focus '+JSON.stringify(await page.evaluate(()=>({active:document.activeElement?.outerHTML.slice(0,120),disabled:document.querySelector('#tenant-sim-message,#message')?.disabled,status:document.querySelector('#status')?.textContent,hash:location.hash}))));assert.equal(await msg.isEnabled(),true,name+' input enabled');const beforeRun=calls.length;
   await msg.fill('!hello');assert.equal(await run.isEnabled(),true,name+' run enabled');await run.click();await page.getByText('Helyi minta '+name,{exact:true}).waitFor();assert.equal(calls.length,beforeRun+1);assert.deepEqual(calls.at(-1),['POST','/api/admin/chatbot/simulate']);
   assert.equal(await page.locator('#draft').inputValue(),before);assert.deepEqual(effects,[]);
  }
  await refresh();const beforeVisual=calls.length;await guide.locator('[data-destination="preview"]').click();const preview=page.locator('[data-detached-alert-preview]');assert.equal(await preview.locator('[data-play]').isVisible(),true);assert.equal(await preview.locator('[data-alert]').isVisible(),false);await preview.locator('[data-kind]').selectOption('raid');await preview.locator('[data-play]').click();assert.equal(await preview.locator('[data-alert]').isVisible(),true);assert.match(await preview.locator('[data-alert]').textContent(),/HELYI PRÓBA · NEM ÉLŐ/);assert.equal(calls.length,beforeVisual);assert.deepEqual(effects,[]);
  for(const w of [320,390,1280]){await page.setViewportSize({width:w,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),name+' '+w);}
  await refresh();await page.evaluate(()=>document.dispatchEvent(new Event('chatbot-workspace-invalidated')));assert.equal(await guide.isVisible(),false);assert.equal(await guide.locator('button').count(),0);assert.deepEqual(effects,[]);
  assert.deepEqual(errors,[],name);await page.close();
 }
});
