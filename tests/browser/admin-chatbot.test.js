import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chromium} from "playwright";
const base=new URL("../../public/",import.meta.url);
test("chatbot workspace saves a draft and simulates separately, keeps activation gated, and lays out on mobile",async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const calls=[];let revision=0,draft={prefix:"!",commands:[],timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}};
 const files={"admin-chatbot.html":"text/html","admin-chatbot.js":"text/javascript","admin-chatbot-timer-authoring.js":"text/javascript","admin-chatbot-simulator.js":"text/javascript","admin-chatbot-import.js":"text/javascript","admin-chatbot-arguments.js":"text/javascript","admin-chatbot.css":"text/css","admin-chatbot-flow.js":"text/javascript","admin-chatbot-flow.css":"text/css","assets/admin-chatbot-reward-review.js":"text/javascript","admin-chatbot-controls.js":"text/javascript","admin-chatbot-enhancements.js":"text/javascript","admin-chatbot-health.js":"text/javascript","admin-integrations.css":"text/css","admin-stream-workspace.css":"text/css"};
 await page.route("https://creator.test/**",async route=>{
  const url=new URL(route.request().url()),path=url.pathname,action=path.split("/").at(-1);
  if(path.startsWith("/api/admin/chatbot/")){
   const body=route.request().method()==="POST"?route.request().postDataJSON():null;calls.push(action);
   let data;
   if(action==="status") data={draftRevision:revision,draft,activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[],oauthRedirect:"https://sanci9517-streamer-brand.sandor-bogadi95.workers.dev/api/integrations/twitch/chatbot/callback"};
   else if(action==="save"){assert.equal(body.revision,revision);draft=body.draft;revision++;data={revision,draft};}
   else if(action==="simulate"){data={simulationOnly:true,command:{status:"ready",intent:{message:"Szia!"}}};}
   else throw Error("Unexpected action: "+action);
   return route.fulfill({status:200,json:{ok:true,data}});
  }
  const file=path==="/admin/chatbot"?"admin-chatbot.html":path.slice(1);
  if(!files[file])return route.fulfill({status:404,body:"not found"});
  return route.fulfill({status:200,body:await readFile(new URL(file,base),"utf8"),contentType:files[file]});
 });
 await page.goto("https://creator.test/admin/chatbot");await page.waitForFunction(()=>!document.getElementById("save").disabled);
 assert.match(await page.locator("#managed-overview-headline").innerText(),/beüzemelés/);assert.equal(await page.locator("#bot-private-setup").getAttribute("open"),null);assert.equal(await page.locator("#bot-getting-started .beginner-step").count(),4);
 assert.ok(await page.locator("#activate").isDisabled());
 await page.locator("#bot-commands-tab").click();
 assert.equal(await page.locator('#bot-commands-panel .v3-command-panel-heading h2').textContent(),'Parancsok');
 assert.equal(await page.locator('#bot-commands-panel .v3-command-panel-heading #add').count(),1);
 await page.locator("#add").click();await page.locator("#new-command-trigger").fill("hello");await page.locator("#new-command-template").fill("Szia!");await page.locator(".v3-command-extra-actions summary").click();await page.locator("#new-command-stage").click();
 await page.locator("#save").click();await page.waitForFunction(()=>document.getElementById("status").textContent.includes("Piszkozat mentve: 1"));
 await page.locator("#bot-automation-tab").click();
 await page.locator("#result-command").selectOption("!hello");await page.locator("#result-use-command").click();
 assert.equal(await page.locator("#message").inputValue(),"!hello");
 await page.locator("#simulate").click();await page.waitForFunction(()=>document.getElementById("result").textContent.includes("Szia!"));
 assert.match(await page.locator("#bot-result-summary").textContent(),/Szia!/);
 await page.locator("#role").selectOption("founder");assert.doesNotMatch(await page.locator("#result").textContent(),/Szia!/);assert.match(await page.locator("#bot-result-summary").textContent(),/megváltozott/);
 assert.deepEqual(calls,["status","save","simulate"]);assert.equal(draft.commands[0].trigger,"hello");
 assert.ok(await page.locator("#activate").isDisabled());
 await page.locator("#bot-commands-tab").click();await page.getByText("Haladó konfiguráció – parancsok, időzítők, moderáció, folyamatok",{exact:true}).click();
 for(const width of [320,390,1280]){
  await page.setViewportSize({width,height:900});
  const overflow=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,elements:[...document.querySelectorAll("body *")].filter(el=>el.getBoundingClientRect().right>innerWidth+2).map(el=>el.tagName+"#"+el.id+"."+el.className).slice(0,20)}));assert.ok(overflow.scrollWidth<=overflow.width+2,JSON.stringify(overflow));
 }
 await page.setViewportSize({width:1280,height:900});assert.equal(await page.locator("h1").textContent(),"Chatbot Studio");
 await page.locator("#bot-tool-search").fill("Időzítők");await page.locator(".stream-search-results button").first().click();
 await page.locator("#timer-add").click();await page.locator("#timer-create-form [name=message]").fill("Időzítő próba");await page.locator("#timer-create-submit").click();await page.getByLabel("Ismétlés (mp)").fill("900");await page.getByLabel("Ismétlés (mp)").blur();
 let timer=JSON.parse(await page.locator("#draft").inputValue()).timers[0];assert.equal(timer.schedule.intervalSeconds,900);assert.equal(timer.enabled,false);
 await page.locator("#timer-editor select").filter({has:page.locator("option[value=command]")}).selectOption("command");timer=JSON.parse(await page.locator("#draft").inputValue()).timers[0];assert.equal(timer.rotation.items[0].kind,"command");assert.equal(timer.rotation.items[0].value,draft.commands[0].id);
 await page.locator("#bot-tool-search").fill("");await page.locator("#bot-timers-tab").focus();await page.keyboard.press("ArrowDown");assert.equal(await page.locator("#bot-moderation-tab").getAttribute("aria-selected"),"true");
 assert.deepEqual(calls,["status","save","simulate"]);assert.equal(new URL(page.url()).hash,"#bot-moderation");

});

test("moderation edits are draft-only and reward and provider actions require explicit confirmation",async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const calls=[];let reward=null,redemption=null,connected=false;
 const draft={prefix:"!",commands:[],timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}};
 const files={"admin-chatbot.html":"text/html","admin-chatbot.js":"text/javascript","admin-chatbot-timer-authoring.js":"text/javascript","admin-chatbot-simulator.js":"text/javascript","admin-chatbot-import.js":"text/javascript","admin-chatbot-arguments.js":"text/javascript","admin-chatbot.css":"text/css","admin-chatbot-flow.js":"text/javascript","admin-chatbot-flow.css":"text/css","assets/admin-chatbot-reward-review.js":"text/javascript","admin-chatbot-controls.js":"text/javascript","admin-chatbot-enhancements.js":"text/javascript","admin-chatbot-health.js":"text/javascript","admin-integrations.css":"text/css","admin-stream-workspace.css":"text/css"};
 await page.route("https://creator.test/**",async route=>{
  const path=new URL(route.request().url()).pathname, action=path.split("/").at(-1);
  if(path.startsWith("/api/admin/chatbot/")){
   const body=route.request().method()==="POST"?route.request().postDataJSON():null;calls.push({action,body});let data;
   if(action==="status") data={draftRevision:0,draft,activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,activationAvailable:false,providerEventsAvailable:true,overlay:null,metrics:[],timerStates:[],oauthRedirect:"https://creator.test/callback"};
   else if(action==="provider-events-list")data={events:[{type:"channel.raid",version:"1",status:connected?"enabled":"not_subscribed",scopeAvailable:true},{type:"channel.follow",version:"2",status:"not_subscribed",scopeAvailable:false,requiredScope:"moderator:read:followers"},{type:"channel.bits.use",version:"1",status:"not_subscribed",schemaAvailable:false,scopeAvailable:false,requiredScope:"bits:read"},{type:"channel.custom_power_up_redemption.add",version:"1",status:"not_subscribed",schemaAvailable:true,scopeAvailable:true,requiredScope:"bits:read"},{type:"channel.ad_break.begin",version:"1",status:"not_subscribed",schemaAvailable:false,scopeAvailable:false,requiredScope:"channel:read:ads"},{type:"channel.shoutout.create",version:"1",status:"not_subscribed",schemaAvailable:false,scopeAvailable:false,requiredScope:"moderator:read:shoutouts",alternateScope:"moderator:manage:shoutouts"},{type:"channel.shoutout.receive",version:"1",status:"not_subscribed",schemaAvailable:false,scopeAvailable:false,requiredScope:"moderator:read:shoutouts",alternateScope:"moderator:manage:shoutouts"},{type:"channel.hype_train.progress",version:"2",status:"not_subscribed",schemaAvailable:false,scopeAvailable:false,requiredScope:"channel:read:hype_train"},{type:"channel.goal.begin",version:"1",status:"not_subscribed",schemaAvailable:false,scopeAvailable:false,requiredScope:"channel:read:goals"},{type:"channel.goal.progress",version:"1",status:"not_subscribed",schemaAvailable:false,scopeAvailable:false,requiredScope:"channel:read:goals"},{type:"channel.goal.end",version:"1",status:"not_subscribed",schemaAvailable:false,scopeAvailable:false,requiredScope:"channel:read:goals"}]};
   else if(action==="provider-events-subscribe"){assert.equal(body.confirm,true);assert.equal(body.type,"channel.raid");connected=true;data={status:"enabled"};}
   else if(action==="reward-list")data={catalog:reward?[reward]:[],redemptions:redemption?[redemption]:[],reservationAvailable:true,pointsKind:"sanci_virtual",sampledAtMs:Date.now()};
   else if(action==="reward-save"){assert.equal(body.confirm,true);assert.equal(body.expectedRevision,0);reward={reward_id:body.rewardId,revision:1,title:body.title,description:body.description,cost:body.cost,enabled:Number(body.enabled),stock:body.stock,cooldown_seconds:body.cooldownSeconds,starts_at_ms:null,ends_at_ms:null,actor_id:"owner",updated_at_ms:Date.now(),claimed_stock:0};data={status:"applied",entry:reward};}
   else if(action==="reward-reserve"){assert.equal(body.confirm,true);assert.equal(body.userId,"123");assert.equal(body.expectedRewardRevision,1);redemption={redemption_id:body.redemptionId,reward_title:reward.title,status:"reserved",cost:reward.cost,user_id:body.userId,created_at_ms:Date.now(),platform:"twitch",reward_id:reward.reward_id,reward_revision:reward.revision,reward_description:reward.description,active_revision:1,status_revision:1,actor_id:"owner",reason:null};redemption.updated_at_ms=redemption.created_at_ms;data={status:"applied",entry:redemption};}
   else if(action==="reward-history")data={sampledAtMs:Date.now(),history:[{status:"reserved",status_revision:1,actor_id:"owner",reason:null,created_at_ms:redemption.created_at_ms},...(redemption.status==="refunded"?[{status:"refunded",status_revision:2,actor_id:"owner",reason:redemption.reason,created_at_ms:redemption.updated_at_ms}]:[])]};
   else if(action==="reward-resolve"){assert.equal(body.confirm,true);assert.equal(body.expectedStatus,"reserved");assert.equal(body.decision,"confirmed_failed");redemption.status="refunded";redemption.status_revision=2;redemption.reason=body.reason;redemption.updated_at_ms=Date.now();data={status:"applied",entry:redemption};}
   else throw Error("Unexpected action: "+action);
   return route.fulfill({status:200,json:{ok:true,data}});
  }
  const file=path==="/admin/chatbot"?"admin-chatbot.html":path.slice(1);
  if(!files[file])return route.fulfill({status:404,body:"not found"});
  return route.fulfill({status:200,body:await readFile(new URL(file,base),"utf8"),contentType:files[file]});
 });
 let approve=false;page.on("dialog",d=>approve?d.accept():d.dismiss());
 await page.goto("https://creator.test/admin/chatbot");
 await page.waitForFunction(()=>!document.getElementById("moderationAdd").disabled);
 await page.locator("#bot-moderation-tab").click();await page.locator("#moderationAdd").click();await page.locator("#moderationKind").selectOption("emote");await page.locator("#moderation-create-form button[type=submit]").click();
 const savedDraft=JSON.parse(await page.locator("#draft").inputValue());assert.equal(savedDraft.moderation.rules[0].kind,"emote");assert.equal(savedDraft.moderation.rules[0].enabled,false);assert.equal(savedDraft.moderation.mode,"dry-run");
 assert.deepEqual(calls.map(x=>x.action),["status"]);
 await page.locator("#bot-events-tab").click();await page.locator("#eventsRefresh").click();await page.locator("#eventCards .bot-card").nth(1).waitFor();assert.ok(await page.locator("#eventCards .bot-card").nth(1).getByRole("button",{name:"Csatlakoztatás"}).isDisabled());
 const bitsCard=page.locator("#eventCards .bot-card").filter({hasText:"Beépített Power-up (Bits Use)"});assert.ok(await bitsCard.getByRole("button",{name:"Csatlakoztatás"}).isDisabled());assert.match(await bitsCard.innerText(),/nem számoljuk kétszer/);
 const customCard=page.locator("#eventCards .bot-card").filter({hasText:"Egyéni Power-up beváltása"});assert.ok(await customCard.getByRole("button",{name:"Csatlakoztatás"}).isEnabled());assert.match(await customCard.innerText(),/0 Bits/);
 const adCard=page.locator("#eventCards .bot-card").filter({hasText:"Reklámszünet indul"});assert.ok(await adCard.getByRole("button",{name:"Csatlakoztatás"}).isDisabled());assert.match(await adCard.innerText(),/Nem indít reklámot/);
 const hypeCard=page.locator("#eventCards .bot-card").filter({hasText:"Hype Train haladás"});assert.ok(await hypeCard.getByRole("button",{name:"Csatlakoztatás"}).isDisabled());assert.match(await hypeCard.innerText(),/Nem azonosít támogatót/);
 for(const name of ["Cél indult","Cél módosult","Cél lezárult"]){const card=page.locator("#eventCards .bot-card").filter({hasText:name});assert.ok(await card.getByRole("button",{name:"Csatlakoztatás"}).isDisabled());assert.match(await card.innerText(),/Nem módosít célt/);}
 for(const name of ["Shoutout elküldve","Shoutout érkezett"]){const card=page.locator("#eventCards .bot-card").filter({hasText:name});assert.ok(await card.getByRole("button",{name:"Csatlakoztatás"}).isDisabled());assert.match(await card.innerText(),/Nem küld automatikusan shoutoutot/);}
 await page.locator("#eventCards .bot-card").first().getByRole("button",{name:"Csatlakoztatás"}).click();assert.equal(calls.filter(x=>x.action==="provider-events-subscribe").length,0);
 approve=true;await page.locator("#eventCards .bot-card").first().getByRole("button",{name:"Csatlakoztatás"}).click();await page.waitForFunction(()=>document.querySelector("#eventCards .bot-card .bot-pill")?.textContent.includes("Aktív"));
 await page.locator("#bot-points-tab").click();await page.locator("#rewardRefresh").click();await page.waitForFunction(()=>!document.querySelector("#rewardFields").disabled);await page.locator("#rewardNew").click();await page.locator("#rewardId").fill("demo");await page.locator("#rewardTitle").fill("<img src=x onerror=alert(1)>");await page.locator("#rewardCost").fill("20");await page.locator("#rewardEnabled").check();await page.locator("#rewardSave").click();await page.locator("#rewardCards h3").waitFor();assert.equal(await page.locator("#rewardCards img").count(),0);
 await page.locator("#rewardUser").fill("123");const requestId=await page.locator("#rewardRequestId").inputValue();await page.locator("#rewardReserve").click();await page.locator("#redemptionCards").getByRole("button",{name:"Részletek"}).click();await page.waitForFunction(()=>document.querySelector("#rewardHistory")?.textContent.includes("reserved"));assert.equal(calls.find(x=>x.action==="reward-reserve").body.redemptionId,requestId);
 await page.locator("#rewardDecision").selectOption("confirmed_failed");await page.locator("#rewardReason").fill("Nem teljesült");await page.locator("#rewardResolve").click();await page.locator("#redemptionCards").getByRole("button",{name:"Részletek"}).click();await page.waitForFunction(()=>document.querySelector("#rewardHistory")?.textContent.includes("refunded"));assert.ok(await page.locator("#rewardResolve").isDisabled());
 assert.equal(calls.some(x=>x.action==="activate"),false);
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));}
});

test("viewer rewards stay draft-only, health refresh is manual, and OBS settings and alerts require confirmation",async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:844}});const calls=[];let approve=false;
 page.on("dialog",d=>approve?d.accept():d.dismiss());
 const config={prefix:"!",commands:[],timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60},viewerRewards:{enabled:false}};
 const settings={sound:"off",tts:false,muted:false,volume:35,durationMs:5000,locale:"hu-HU"};
 const files=["admin-chatbot.html","admin-chatbot.js","admin-chatbot-timer-authoring.js","admin-chatbot-simulator.js","admin-chatbot.css","admin-chatbot-flow.js","admin-chatbot-flow.css","admin-chatbot-controls.js","admin-chatbot-enhancements.js","admin-chatbot-health.js","admin-integrations.css"];
 await page.route("https://creator.test/**",async route=>{
  const path=new URL(route.request().url()).pathname,action=path.split("/").at(-1);
  if(path.startsWith("/api/admin/chatbot/")){
   const body=route.request().method()==="POST"?route.request().postDataJSON():null;calls.push({action,body});let data;
   if(action==="status")data={draftRevision:1,draft:config,activeRevision:null,paused:true,connectionAvailable:false,activationAvailable:false,overlay:{enabled:1,expires_at_ms:Date.now()+60000},metrics:[],timerStates:[]};
   else if(action==="health"){assert.equal(route.request().method(),"GET");const at=Date.now();data={source:"stored_site_telemetry",sampledAtMs:at,privateTimeline:{source:"stored_private_activity_timeline",liveProviderCheck:false,historyCorrelated:false,windowMs:86400000,limit:20,code:"partial",available:["send","provider"],limited:false,events:[{kind:"send",code:"uncertain",atMs:at-1,finalizedAtMs:null,revision:1,detail:null},{kind:"provider",code:"received",atMs:at-2,finalizedAtMs:null,revision:1,detail:"channel.follow"}],raw:"PRIVATE_TOKEN_SHOULD_NOT_RENDER"},readiness:"no_active_config",connection:{chatScopesMissing:["PRIVATE_TOKEN_SHOULD_NOT_RENDER"]},managed:{source:"stored_managed_setup",liveProviderCheck:false,reason:"tenant_scope_missing",grantCode:"tenant_scope_missing",registration:null,release:null,secret:"PRIVATE_TOKEN_SHOULD_NOT_RENDER"}};}
   else if(action==="overlay-settings")data={settings};
   else if(action==="overlay-settings-save"){assert.equal(body.confirm,true);data={settings:body.settings};}
   else if(action==="overlay-test"){assert.equal(body.confirm,true);assert.equal(body.kind,"raid");assert.equal(body.text,"Próba");data={test:true};}
   else throw Error("Unexpected "+action);
   return route.fulfill({status:200,json:{ok:true,data}});
  }
  const file=path==="/admin/chatbot"?"admin-chatbot.html":path.slice(1);if(!files.includes(file))return route.fulfill({status:404});
  return route.fulfill({status:200,body:await readFile(new URL(file,base),"utf8"),contentType:file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html"});
 });
 await page.goto("https://creator.test/admin/chatbot");await page.waitForFunction(()=>!document.getElementById("loyaltyPolicyFields").disabled);
 await page.locator("#bot-points-tab").click();assert.ok(await page.locator("#viewerRewardEnabled").isDisabled());assert.deepEqual(calls.map(x=>x.action),["status"]);
 await page.locator("#loyaltyEnabled").check();await page.locator("#viewerRewardEnabled").check();
 assert.equal(JSON.parse(await page.locator("#draft").inputValue()).viewerRewards.enabled,true);
 assert.deepEqual(calls.map(x=>x.action),["status"]);
 await page.locator("#bot-health-tab").click();await page.getByRole("button",{name:"Diagnosztika lekérése"}).click();await page.getByText(/^Helyi pillanatkép:/).waitFor();assert.equal(await page.getByText("PRIVATE_TOKEN_SHOULD_NOT_RENDER").count(),0);await page.getByRole("heading",{name:"Közös bot · beállítási állapot"}).waitFor();await page.getByRole("heading",{name:"Saját bot · Kapcsolati készültség"}).waitFor();await page.getByRole("heading",{name:"Saját bot · aktivitási idővonal · 24 óra"}).waitFor();await page.getByText(/Küldési nyugta · Bizonytalan/).waitFor();await page.getByText(/Twitch-esemény nyugta · Rögzítve · Követés/).waitFor();await page.getByText(/Hiányos tárolási minta/).waitFor();await page.getByText("Engedélyezd újra a csatornafiókot channel:bot jogosultsággal.").waitFor();
 await page.locator("#bot-overlays-tab").click();await page.locator("#overlaySettingsLoad").click();await page.waitForFunction(()=>!document.getElementById("overlaySettingsFields").disabled);await page.locator("#overlaySound").selectOption("chime");
 await page.locator("#overlaySettingsSave").click();assert.equal(calls.filter(x=>x.action==="overlay-settings-save").length,0);
 approve=true;await page.locator("#overlaySettingsSave").click();await page.waitForFunction(()=>document.getElementById("overlaySettingsStatus").textContent.includes("rendben"));assert.equal(calls.find(x=>x.action==="overlay-settings-save").body.settings.sound,"chime");
 await page.locator("#overlayTestKind").selectOption("raid");await page.locator("#overlayTestText").fill("Próba");await page.locator("#overlayTestDetails").click();await page.waitForFunction(()=>document.getElementById("status").textContent.includes("Tesztjelzés létrejött"));
 assert.deepEqual(calls.map(x=>x.action),["status","health","overlay-settings","overlay-settings-save","overlay-test"]);
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));}
});

test("beginner onboarding, safe migration preview and reusable command templates are draft-only",async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:360,height:800}}),calls=[],errors=[];page.on("pageerror",e=>errors.push(e.message));page.on("dialog",d=>d.dismiss());
 const draft={prefix:"!",commands:[],timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}};
 const files={"admin-chatbot.html":"text/html","admin-chatbot.js":"text/javascript","admin-chatbot-timer-authoring.js":"text/javascript","admin-chatbot-simulator.js":"text/javascript","admin-chatbot-import.js":"text/javascript","admin-chatbot-arguments.js":"text/javascript","admin-chatbot.css":"text/css","admin-chatbot-flow.js":"text/javascript","admin-chatbot-flow.css":"text/css","assets/admin-chatbot-reward-review.js":"text/javascript","admin-chatbot-controls.js":"text/javascript","admin-chatbot-enhancements.js":"text/javascript","admin-chatbot-health.js":"text/javascript","admin-integrations.css":"text/css","admin-stream-workspace.css":"text/css"};
 await page.route("https://creator.test/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==="/api/admin/chatbot/status"){calls.push(path);return route.fulfill({status:200,json:{ok:true,data:{draftRevision:1,draft,activeRevision:1,paused:false,broadcaster:{id:"100",login:"creator",status:"connected"},bot:{channel_id:"100",bot_login:"creatorbot",status:"connected"},subscription:{status:"enabled"},connectionAvailable:true,inboxConfigured:true,activationAvailable:true,overlay:null,metrics:[],timerStates:[],providerEventsAvailable:false}}});}
  const file=path==="/admin/chatbot"?"admin-chatbot.html":path.slice(1);return files[file]?route.fulfill({status:200,body:await readFile(new URL(file,base),"utf8"),contentType:files[file]}):route.fulfill({status:404,body:"not found"});
 });
 await page.goto("https://creator.test/admin/chatbot");await page.waitForFunction(()=>!document.getElementById("save").disabled);
 assert.ok(await page.locator("#activate").isEnabled());assert.equal(await page.locator("#bot-getting-started .beginner-step[data-done=true]").count(),4);
 await page.locator("#bot-commands-tab").click();await page.getByRole("button",{name:"Köszönés !szia"}).click();
 assert.match(await page.locator("#draft-indicator").textContent(),/Nincs mentve/);assert.ok(await page.locator("#activate").isDisabled());
 await page.locator("#command-migration summary").first().click();await page.locator("#bot-import-file").setInputFiles({name:"nightbot.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify({status:200,commands:[{name:"!hello",message:"Hi $(user)",coolDown:10,userLevel:"everyone"},{name:"!szia",message:"duplicate",coolDown:10,userLevel:"everyone"},{name:"!bad",message:"$(eval 1+1)",coolDown:10,userLevel:"everyone"}]}))});await page.locator("#bot-import-preview").click();await page.waitForFunction(()=>document.querySelector("#bot-import-results").textContent.includes("1 átvehető"));
 assert.ok(await page.locator("#bot-import-apply").isEnabled());await page.locator("#bot-import-apply").click();await page.waitForFunction(()=>document.querySelector("#bot-import-results").textContent.includes("1 kikapcsolt"));
 const result=await page.locator("#draft").evaluate(el=>JSON.parse(el.value));assert.equal(result.commands.length,2);assert.equal(result.commands.find(c=>c.trigger==="hello").enabled,false);assert.equal(result.commands.find(c=>c.trigger==="hello").template,"Hi {{user.display_name}}");
 await page.locator("#commands .v3-command-open").first().click();await page.getByRole("button",{name:"Kipróbálás",exact:true}).first().click();assert.equal(await page.locator("#message").inputValue(),"!szia");
 await page.locator("#reload").click();assert.equal(await page.locator("#draft").evaluate(el=>JSON.parse(el.value).commands.length),2);
 assert.deepEqual(calls,["/api/admin/chatbot/status"]);assert.deepEqual(errors,[]);
});

test("managed moderation diagnostics are manual, provenance-scoped, bounded, and clear stale or untrusted results",async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:900}}),calls=[],errors=[];page.on("pageerror",error=>errors.push(error.message));
 const counts=(allow,dryRun,cancelled,pendingRecent,pendingStale)=>({total:allow+dryRun+cancelled+pendingRecent+pendingStale,allow,dryRun,cancelled,pendingRecent,pendingStale,proposals:{warn:dryRun,delete:0,timeout:0,ban:0}});
 const makeWindows=()=>({last24h:counts(3,2,1,1,0),last48h:counts(6,4,1,1,1)});
 let failure=false,result={source:"stored_managed_moderation_sample",code:"ready",runtimeGate:"disabled",complete:true,sampledRows:22,futureRows:0,unclassifiedRows:9,windows:makeWindows(),storedActivation:{activationVersion:4,draftRevision:8,paused:true,policyMode:"dry-run",rules:[{id:"rule-01",kind:"link",selectedLast24h:2,selectedLast48h:4}]},releases:[{activationVersion:4,draftRevision:8,windows:makeWindows()}],omittedReleases:0,sharedSamplingQuota:{lastMinute:{used:4,limit:100,remaining:96},last24h:{used:14,limit:600,remaining:586}},enforcement:{available:false,code:"managed_dry_run_only",operatorGrantProfile:"chat",operatorGrantReady:false,missingOperatorScopes:["moderator:manage:warnings","PRIVATE_TOKEN_SHOULD_NOT_RENDER"],automaticBanAvailable:false},untrustedContent:"RAW_CHAT_SHOULD_NOT_RENDER"};
 const config={prefix:"!",commands:[],timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60},viewerRewards:{enabled:false}};
 const allowed=/^(admin-chatbot(?:-[\w-]+)?\.(?:html|css|js)|admin-integrations\.css|admin-stream-workspace\.css)$/;
 await page.route("https://creator.test/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path.startsWith("/api/admin/chatbot/")){
   calls.push([path.split("/").at(-1),route.request().method()]);
   if(path.endsWith("/status"))return route.fulfill({status:200,json:{ok:true,data:{draftRevision:1,draft:config,activeRevision:null,paused:true,connectionAvailable:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[]}}});
   if(path.endsWith("/managed-moderation-diagnostics"))return route.fulfill({status:failure?503:200,json:result});
   return route.fulfill({status:404});
  }
  const file=path==="/admin/chatbot"?"admin-chatbot.html":path.slice(1);if(!allowed.test(file))return route.fulfill({status:404});
  return route.fulfill({status:200,body:await readFile(new URL(file,base),"utf8"),contentType:file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html"});
 });
 await page.goto("https://creator.test/admin/chatbot");await page.waitForFunction(()=>!document.getElementById("save").disabled);await page.locator("#bot-health-tab").click();
 const panel=page.locator("#managed-moderation-diagnostics"),refresh=panel.getByRole("button",{name:"Központi minta frissítése"}),status=panel.locator("#managed-moderation-diagnostics-status"),results=panel.locator("#managed-moderation-diagnostics-results"),draft=page.locator("#draft"),snapshot=await draft.inputValue();
 assert.deepEqual(calls,[["status","GET"]]);assert.match(await panel.textContent(),/tényleges Twitch-szankció/);await refresh.click();await page.waitForFunction(()=>document.getElementById("managed-moderation-diagnostics-status").textContent.includes("Helyi próbaminta lekérve"));
 const text=await results.textContent();assert.match(text,/Üzemeltetői kapu zárva/);assert.match(text,/Éles moderáció: Nem érhető el/);assert.match(text,/Tárolt üzemeltetői engedélyprofil: Csak chat/);assert.match(text,/Link · rule-01: 2 \/ 4/);assert.match(text,/Kiválasztott legerősebb szabály/);assert.match(text,/Eredetjelölés nélküli \/ saját bot nyugták: 9/);assert.match(text,/maradt: 96/);assert.match(text,/nem Twitch- vagy Cloudflare-kvóta/);assert.match(text,/teljes Twitch-chatforgalomról nem ad információt/);assert.doesNotMatch(text,/PRIVATE_TOKEN|RAW_CHAT/);
 result={...result,complete:false,enforcement:{...result.enforcement,operatorGrantProfile:"moderation",operatorGrantReady:true,missingOperatorScopes:[]},sharedSamplingQuota:{lastMinute:{used:4,limit:100,remaining:null},last24h:{used:14,limit:600,remaining:null}}};await refresh.click();await page.waitForFunction(()=>document.getElementById("managed-moderation-diagnostics-status").textContent.includes("Korlátozott helyi próbaminta"));assert.match(await results.textContent(),/maradt: Ismeretlen/);assert.match(await results.textContent(),/Tárolt teljes moderációs profil friss: Igen/);assert.match(await results.textContent(),/Nincs hiányzó a tárolt profilban/);assert.match(await results.textContent(),/Éles moderáció: Nem érhető el/);assert.doesNotMatch(await results.textContent(),/maradt: 96/);
 failure=true;await refresh.click();await page.waitForFunction(()=>document.getElementById("managed-moderation-diagnostics-status").textContent.includes("nem érhető el"));assert.equal(await results.textContent(),"");
 failure=false;result={...result,code:"disabled",windows:null,storedActivation:null};await refresh.click();await page.waitForFunction(()=>document.getElementById("managed-moderation-diagnostics-status").textContent.includes("nincs engedélyezve"));assert.doesNotMatch(await results.textContent(),/Utolsó 24 óra · közös minta/);
 result={...result,code:"ready",source:"untrusted"};await refresh.click();await page.waitForFunction(()=>document.getElementById("managed-moderation-diagnostics-status").textContent.includes("nem érhető el"));assert.equal(await results.textContent(),"");
 assert.equal(await draft.inputValue(),snapshot);assert.deepEqual(calls,[["status","GET"],...Array.from({length:5},()=>["managed-moderation-diagnostics","GET"])]);assert.deepEqual(errors,[]);
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));}
});

test("loyalty policy validates bounds and fixed reward commands, previews presets and local hypothetical activity without ledger changes",async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:900}}),calls=[],errors=[];page.on("pageerror",error=>errors.push(error.message));
 const config={prefix:"!",commands:[{id:"reserved",trigger:"test",template:"Teszt",aliases:["PONT"],enabled:false}],timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60},viewerRewards:{enabled:false}};
 const allowed=/^(admin-chatbot(?:-[\w-]+)?\.(?:html|css|js)|admin-integrations\.css|admin-stream-workspace\.css)$/;
 await page.route("https://creator.test/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path.startsWith("/api/admin/chatbot/")){
   calls.push([path.split("/").at(-1),route.request().method()]);
   if(path.endsWith("/status"))return route.fulfill({status:200,json:{ok:true,data:{draftRevision:1,draft:config,activeRevision:null,paused:true,connectionAvailable:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[]}}});
   return route.fulfill({status:404});
  }
  const file=path==="/admin/chatbot"?"admin-chatbot.html":path.slice(1);if(!allowed.test(file))return route.fulfill({status:404});
  return route.fulfill({status:200,body:await readFile(new URL(file,base),"utf8"),contentType:file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html"});
 });
 await page.goto("https://creator.test/admin/chatbot");await page.waitForFunction(()=>!document.getElementById("save").disabled);await page.locator("#bot-points-tab").click();
 const draft=page.locator("#draft"),get=async()=>JSON.parse(await draft.inputValue()),cap=page.locator("#loyaltyCap"),award=page.locator("#loyaltyAward"),status=page.locator("#loyaltyPolicyStatus"),sample=page.locator("#loyaltySampleResult"),apply=page.locator("#loyaltyPresetApply");
 assert.ok(await page.locator("#viewerRewardEnabled").isDisabled());assert.match(await sample.textContent(),/Pontszerzés kikapcsolva/);
 const initial=await draft.inputValue();await award.fill("51");await award.blur();assert.equal(await draft.inputValue(),initial);assert.match(await status.textContent(),/legalább a díj/);assert.equal(await award.inputValue(),"1");
 await page.locator("#loyaltyEnabled").check();assert.equal((await get()).loyalty.enabled,true);await page.locator("#viewerRewardEnabled").click();assert.ok(!(await page.locator("#viewerRewardEnabled").isChecked()));assert.equal((await get()).viewerRewards.enabled,false);assert.match(await status.textContent(),/Ütközés/);
 await page.locator("#loyaltyPresetChoice").selectOption("community");await page.locator("#loyaltyPresetPreview").click();assert.ok(await apply.isEnabled());assert.equal((await get()).loyalty.award,1);assert.match(await page.locator("#loyaltyPresetResult").textContent(),/Díj: 1 → 2/);
 await draft.evaluate(el=>{el.value+=" ";el.dispatchEvent(new Event("input"));});assert.ok(await apply.isDisabled());await page.locator("#loyaltyPresetPreview").click();await apply.click();let d=await get();assert.deepEqual(d.loyalty,{enabled:true,award:2,dailyCap:100,minIntervalSeconds:60});assert.equal(d.viewerRewards.enabled,false);assert.deepEqual(d.commands,config.commands);
 await page.locator("#loyaltySampleEarned").fill("99");assert.match(await sample.textContent(),/részpont nem jár/);await page.locator("#loyaltySampleEarned").fill("98");await page.locator("#loyaltySampleElapsed").fill("59");assert.match(await sample.textContent(),/Még 1 mp/);await page.locator("#loyaltySampleElapsed").fill("60");assert.match(await sample.textContent(),/\+2 SANCI.*100/);
 await page.locator("#loyaltySampleKind").selectOption("bot");assert.match(await sample.textContent(),/Bot \/ automatizáció: nincs pont/);await page.locator("#loyaltySampleKind").selectOption("local");await page.locator("#loyaltySampleBalance").fill("1000000");assert.match(await sample.textContent(),/egyenlegkorlát/);
 await draft.evaluate(el=>{const d=JSON.parse(el.value);d.prefix="?";el.value=JSON.stringify(d,null,2);el.dispatchEvent(new Event("change"));el.dispatchEvent(new Event("chatbot-draft-changed"));});await page.locator("#viewerRewardEnabled").check();assert.equal((await get()).viewerRewards.enabled,true);
 await page.locator("#loyaltyEnabled").uncheck();assert.equal((await get()).viewerRewards.enabled,false);assert.ok(await page.locator("#viewerRewardEnabled").isDisabled());assert.match(await page.locator("#loyaltyCapability").textContent(),/points.balance.*nem támogatott/);assert.deepEqual(calls,[["status","GET"]]);assert.deepEqual(errors,[]);
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));}
});

test("first-site managed viewer reward opt-in respects server readiness, confirmation and independent stored release",async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:375,height:900}}),calls=[],errors=[];page.on("pageerror",error=>errors.push(error.message));let approve=false;page.on("dialog",d=>approve?d.accept():d.dismiss());
 let revision=1,ready=false,revoked=false,draft={prefix:"!",commands:[],timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:true,award:1,dailyCap:50,minIntervalSeconds:60},viewerRewards:{enabled:false}};
 const storedActivation={activationVersion:9,draftRevision:1,paused:false,enabled:false};
 const allowed=/^(admin-chatbot(?:-[\w-]+)?\.(?:html|css|js)|admin-integrations\.css|admin-stream-workspace\.css)$/;
 await page.route("https://creator.test/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path.startsWith("/api/admin/chatbot/")){
   const action=path.split("/").at(-1);calls.push(action);
   if(action==="status"){if(revoked)return route.fulfill({status:403,json:{ok:false,error:{code:"SITE_ACCESS_DENIED"}}});return route.fulfill({status:200,json:{ok:true,data:{draftRevision:revision,draft,activeRevision:null,paused:true,privateModeBlocked:true,connectionAvailable:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[],managedViewerRewards:{ready,releaseKnown:true,storedActivation}}}});}
   if(action==="save"){const body=route.request().postDataJSON();assert.equal(body.revision,revision);draft=body.draft;revision++;return route.fulfill({status:200,json:{ok:true,data:{revision,draft}}});}
   throw Error("Unexpected action "+action);
  }
  const file=path==="/admin/chatbot"?"admin-chatbot.html":path.slice(1);if(!allowed.test(file))return route.fulfill({status:404});
  return route.fulfill({status:200,body:await readFile(new URL(file,base),"utf8"),contentType:file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html"});
 });
 await page.goto("https://creator.test/admin/chatbot");await page.waitForFunction(()=>!document.getElementById("loyaltyPolicyFields").disabled);await page.locator("#bot-points-tab").click();
 const toggle=page.locator("#viewerRewardEnabled"),info=page.locator("#loyaltyCapability"),local=async()=>JSON.parse(await page.locator("#draft").inputValue());
 assert.equal(await toggle.isDisabled(),true);assert.match(await info.textContent(),/9\. kiadás, 1\. piszkozat.*letiltva/);
 ready=true;await page.locator("#reload").click();await page.waitForFunction(()=>!document.getElementById("viewerRewardEnabled").disabled);
 await toggle.click();assert.equal((await local()).viewerRewards.enabled,false);assert.equal(draft.viewerRewards.enabled,false);
 approve=true;await toggle.click();assert.equal((await local()).viewerRewards.enabled,true);assert.equal(draft.viewerRewards.enabled,false);assert.deepEqual(calls,["status","status"]);
 await page.locator("#save").click();await page.waitForFunction(()=>document.getElementById("status").textContent.includes("Piszkozat mentve: 2"));
 assert.match(await info.textContent(),/Mentett 2\. piszkozat: engedélyezve/);assert.match(await info.textContent(),/9\. kiadás, 1\. piszkozat.*letiltva/);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.equal(calls.includes("activate"),false);
 revoked=true;await page.locator("#reload").click();await page.waitForFunction(()=>document.getElementById("viewerRewardEnabled").disabled);assert.doesNotMatch(await info.textContent(),/9\. kiadás/);assert.deepEqual(errors,[]);
});

test("first-site portable chatbot v1 bundle previews and downloads only allowed config, then appends disabled draft",async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:375,height:900},acceptDownloads:true});const calls=[],errors=[];
 let revision=1,draft={prefix:"!",commands:[{id:"sensitive-source-id",trigger:"original",template:"Hi",enabled:true}],timers:[],flows:[],moderation:{mode:"dry-run",allowUserIds:["123456789"],regularUserIds:["234567890"],rules:[]},loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60},viewerRewards:{enabled:false}},denied=false;
 page.on("pageerror",e=>errors.push(e.message));
 await page.route("https://creator.test/**",async route=>{
  const path=new URL(route.request().url()).pathname,action=path.split("/").at(-1);
  if(path.startsWith("/api/admin/chatbot/")){
   calls.push(action);if(denied)return route.fulfill({status:403,json:{ok:false,error:{code:"SITE_ACCESS_DENIED"}}});
   if(action==="status")return route.fulfill({status:200,json:{ok:true,data:{draftRevision:revision,draft,activeRevision:null,paused:true,connectionAvailable:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[]}}});
   if(action==="save"){const body=route.request().postDataJSON();assert.equal(body.revision,revision);draft=body.draft;return route.fulfill({status:200,json:{ok:true,data:{revision:++revision,draft}}});}
   throw Error("Unexpected "+action);
  }
  const file=path==="/admin/chatbot"?"admin-chatbot.html":path.slice(1);
  if(!/^(?:admin-chatbot(?:-import|-flow|-controls|-enhancements|-health|-arguments)?\.js|admin-chatbot\.html|admin-chatbot(?:-flow)?\.css|admin-integrations\.css|admin-stream-workspace\.css)$/u.test(file))return route.fulfill({status:404});
  return route.fulfill({status:200,body:await readFile(new URL(file,base),"utf8"),contentType:file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html"});
 });
 await page.goto("https://creator.test/admin/chatbot");await page.waitForFunction(()=>!document.getElementById("save").disabled);await page.locator("#bot-commands-tab").click();await page.locator("#portable-panel > summary").click();
 await page.locator("#export").click();await page.waitForFunction(()=>!document.getElementById("portable-download").disabled);
 assert.doesNotMatch(await page.locator("#portable-results").textContent(),/sensitive-source-id|123456789|234567890|allowUserIds|regularUserIds/);
 const downloadPromise=page.waitForEvent("download");await page.locator("#portable-download").click();const download=await downloadPromise;assert.equal(download.suggestedFilename(),"sanci-chatbot-portable-v1.json");const src=JSON.parse(await readFile(await download.path(),"utf8"));assert.equal(src.version,1);assert.equal(src.commands[0].trigger,"original");assert.equal(src.commands[0].id,undefined);
 const bundle={...src,commands:[{...src.commands[0],trigger:"transferred",template:"Bundle"}]};
 const original=structuredClone(draft);await page.locator("#import").setInputFiles({name:"portable.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(bundle))});await page.locator("#portable-preview").click();await page.waitForFunction(()=>!document.getElementById("portable-apply").disabled);
 assert.deepEqual(draft,original);assert.deepEqual(calls,["status"]);await page.locator("#portable-apply").click();const local=JSON.parse(await page.locator("#draft").inputValue());assert.equal(local.commands.length,2);assert.equal(local.commands[1].enabled,false);assert.deepEqual(local.moderation,original.moderation);assert.deepEqual(calls,["status"]);
 await page.locator("#save").click();await page.waitForFunction(()=>document.getElementById("draft-indicator").dataset.dirty==="false");assert.equal(revision,2);assert.equal(draft.commands[1].enabled,false);assert.deepEqual(calls,["status","save"]);
 await page.locator("#export").click();await page.waitForFunction(()=>!document.getElementById("portable-download").disabled);denied=true;await page.locator("#reload").click();await page.waitForFunction(()=>document.getElementById("portable-download").disabled);assert.equal(await page.locator("#portable-results").textContent(),"");assert.equal(await page.locator("#export").isDisabled(),true);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);assert.deepEqual(errors,[]);
});
