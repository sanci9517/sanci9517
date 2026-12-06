import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chromium} from "playwright";
const base=new URL("../../public/",import.meta.url);
test("chatbot workspace saves a draft and simulates separately, keeps activation gated, and lays out on mobile",async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const calls=[];let revision=0,draft={prefix:"!",commands:[],timers:[],moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}};
 const files={"admin-chatbot.html":"text/html","admin-chatbot.js":"text/javascript","admin-chatbot.css":"text/css","admin-integrations.css":"text/css"};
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
