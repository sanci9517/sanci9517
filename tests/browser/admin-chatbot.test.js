import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chromium} from "playwright";
const base=new URL("../../public/",import.meta.url);
test("chatbot workspace saves a draft and simulates separately, keeps activation gated, and lays out on mobile",async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const calls=[];let revision=0,draft={prefix:"!",commands:[],timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}};
 const files={"admin-chatbot.html":"text/html","admin-chatbot.js":"text/javascript","admin-chatbot.css":"text/css","admin-chatbot-flow.js":"text/javascript","admin-chatbot-flow.css":"text/css","admin-chatbot-controls.js":"text/javascript","admin-integrations.css":"text/css"};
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
 assert.ok(await page.locator("#activate").isDisabled());
 await page.locator("#add").click();await page.locator(".command-card input").first().fill("hello");await page.locator(".command-card input").first().blur();
 await page.locator("#save").click();await page.waitForFunction(()=>document.getElementById("status").textContent.includes("Piszkozat mentve: 1"));
 await page.locator("#simulate").click();await page.waitForFunction(()=>document.getElementById("result").textContent.includes("Szia!"));
 assert.deepEqual(calls,["status","save","simulate"]);assert.equal(draft.commands[0].trigger,"hello");
 assert.ok(await page.locator("#activate").isDisabled());
 await page.locator("details summary").click();
 for(const width of [320,390,1280]){
  await page.setViewportSize({width,height:900});
  const overflow=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,elements:[...document.querySelectorAll("body *")].filter(el=>el.getBoundingClientRect().right>innerWidth+2).map(el=>el.tagName+"#"+el.id+"."+el.className).slice(0,20)}));assert.ok(overflow.scrollWidth<=overflow.width+2,JSON.stringify(overflow));
 }
 await page.setViewportSize({width:1280,height:900});assert.equal(await page.locator("h1").textContent(),"Chatbot vezérlőközpont");
});

test("moderation edits are draft-only and reward and provider actions require explicit confirmation",async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const calls=[];let reward=null,redemption=null,connected=false;
 const draft={prefix:"!",commands:[],timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}};
 const files={"admin-chatbot.html":"text/html","admin-chatbot.js":"text/javascript","admin-chatbot.css":"text/css","admin-chatbot-flow.js":"text/javascript","admin-chatbot-flow.css":"text/css","admin-chatbot-controls.js":"text/javascript","admin-integrations.css":"text/css"};
 await page.route("https://creator.test/**",async route=>{
  const path=new URL(route.request().url()).pathname, action=path.split("/").at(-1);
  if(path.startsWith("/api/admin/chatbot/")){
   const body=route.request().method()==="POST"?route.request().postDataJSON():null;calls.push({action,body});let data;
   if(action==="status") data={draftRevision:0,draft,activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,activationAvailable:false,providerEventsAvailable:true,overlay:null,metrics:[],timerStates:[],oauthRedirect:"https://creator.test/callback"};
   else if(action==="provider-events-list")data={events:[{type:"channel.raid",version:"1",status:connected?"enabled":"not_subscribed",scopeAvailable:true},{type:"channel.follow",version:"2",status:"not_subscribed",scopeAvailable:false,requiredScope:"moderator:read:followers"}]};
   else if(action==="provider-events-subscribe"){assert.equal(body.confirm,true);assert.equal(body.type,"channel.raid");connected=true;data={status:"enabled"};}
   else if(action==="reward-list")data={catalog:reward?[reward]:[],redemptions:redemption?[redemption]:[]};
   else if(action==="reward-save"){assert.equal(body.confirm,true);assert.equal(body.expectedRevision,0);reward={reward_id:body.rewardId,revision:1,title:body.title,description:body.description,cost:body.cost,enabled:Number(body.enabled),stock:body.stock,cooldown_seconds:body.cooldownSeconds};data={status:"saved",entry:reward};}
   else if(action==="reward-reserve"){assert.equal(body.confirm,true);assert.equal(body.userId,"123");assert.equal(body.expectedRewardRevision,1);redemption={redemption_id:body.redemptionId,reward_title:reward.title,status:"reserved",cost:reward.cost,user_id:body.userId,created_at_ms:Date.now()};data={status:"reserved",entry:redemption};}
   else if(action==="reward-history")data={history:[{status:redemption.status}]};
   else if(action==="reward-resolve"){assert.equal(body.confirm,true);assert.equal(body.expectedStatus,"reserved");assert.equal(body.decision,"confirmed_failed");redemption.status="refunded";data={status:"refunded",entry:redemption};}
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
 await page.locator("#moderationKind").selectOption("emote");await page.locator("#moderationAdd").click();
 const savedDraft=JSON.parse(await page.locator("#draft").inputValue());assert.equal(savedDraft.moderation.rules[0].kind,"emote");assert.equal(savedDraft.moderation.rules[0].enabled,false);assert.equal(savedDraft.moderation.mode,"dry-run");
 assert.deepEqual(calls.map(x=>x.action),["status"]);
 await page.locator("#eventsRefresh").click();await page.locator("#eventCards .bot-card").nth(1).waitFor();assert.ok(await page.locator("#eventCards .bot-card").nth(1).getByRole("button",{name:"Csatlakoztatás"}).isDisabled());
 await page.locator("#eventCards .bot-card").first().getByRole("button",{name:"Csatlakoztatás"}).click();assert.equal(calls.filter(x=>x.action==="provider-events-subscribe").length,0);
 approve=true;await page.locator("#eventCards .bot-card").first().getByRole("button",{name:"Csatlakoztatás"}).click();await page.waitForFunction(()=>document.querySelector("#eventCards .bot-card .bot-pill")?.textContent.includes("Aktív"));
 await page.locator("#rewardRefresh").click();await page.waitForFunction(()=>!document.querySelector("#rewardFields").disabled);await page.locator("#rewardId").fill("demo");await page.locator("#rewardTitle").fill("<img src=x onerror=alert(1)>");await page.locator("#rewardCost").fill("20");await page.locator("#rewardEnabled").check();await page.locator("#rewardSave").click();await page.locator("#rewardCards h3").waitFor();assert.equal(await page.locator("#rewardCards img").count(),0);
 await page.locator("#rewardUser").fill("123");const requestId=await page.locator("#rewardRequestId").inputValue();await page.locator("#rewardReserve").click();await page.waitForFunction(()=>document.querySelector("#rewardHistory")?.textContent.includes("reserved"));assert.equal(calls.find(x=>x.action==="reward-reserve").body.redemptionId,requestId);
 await page.locator("#rewardDecision").selectOption("confirmed_failed");await page.locator("#rewardReason").fill("Nem teljesült");await page.locator("#rewardResolve").click();await page.waitForFunction(()=>document.querySelector("#rewardHistory")?.textContent.includes("refunded"));assert.ok(await page.locator("#rewardResolve").isDisabled());
 assert.equal(calls.some(x=>x.action==="activate"),false);
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));}
});
