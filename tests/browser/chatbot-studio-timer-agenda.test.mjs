import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";
const base=new URL("../../public/",import.meta.url),repo=new URL("../../",import.meta.url);
const now=Date.parse("2027-03-27T12:00:00Z");
const timer=(id,value,schedule,timezone="Europe/Budapest",enabled=true)=>({id,revision:1,enabled,timezone,schedule,startAt:null,endAt:null,livePolicy:"live-only",channelId:null,gameIds:[],quietHours:null,activity:null,cooldownSeconds:60,maxLatenessSeconds:180,priority:0,rotation:{mode:"sequential",items:[{id:id+"-text",kind:"text",value,weight:1}]}});
const initial=[
 timer("dst-gap","Nem létező helyi idő",{kind:"weekly",weekdays:[0],minuteOfDay:150}),
 timer("dst-after","Létező helyi idő",{kind:"weekly",weekdays:[0],minuteOfDay:210}),
 timer("ny","New York-i időzóna",{kind:"weekly",weekdays:[0],minuteOfDay:60},"America/New_York",false),
 timer("past","Lejárt egyszeri időzítő",{kind:"once",localDate:"2027-01-01",minuteOfDay:720})
];
function simulate(body){
 const script="import {simulateDraft} from './src/core/chatbot-workspace.ts';const raw=await Array.fromAsync(process.stdin);const {body,now}=JSON.parse(raw.join(''));process.stdout.write(JSON.stringify(simulateDraft(body.draft,'site-default',body.revision+1,body.text,body.badges,body.liveStatus,now)));";
 return JSON.parse(execFileSync(process.execPath,["--experimental-loader","./tests/ts-extension-loader.mjs","--input-type=module","-e",script],{cwd:repo,input:JSON.stringify({body,now}),stdio:["pipe","pipe","pipe"]}));
}
async function launch(t,existing=initial){
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROMIUM_PATH||undefined,args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:390,height:900}}),calls=[],errors=[];page.on("pageerror",error=>errors.push(error.message));await page.addInitScript(stamp=>{Date.now=()=>stamp;},now);
 const allowed=/^(admin-chatbot(?:-[\w-]+)?\.(?:html|css|js)|admin-integrations\.css|admin-stream-workspace\.css)$/;let pending=null,last=null;
 await page.route("https://creator.test/**",async route=>{
  const path=new URL(route.request().url()).pathname;
  if(path.startsWith("/api/admin/chatbot/")){
   const action=path.split("/").at(-1);calls.push(action);
   if(action==="status")return route.fulfill({status:200,json:{ok:true,data:{draftRevision:1,draft:{prefix:"?",commands:[],timers:existing,moderation:{mode:"dry-run",allowUserIds:[],rules:[]},flows:[],loyalty:{enabled:false,award:1,dailyCap:50,minIntervalSeconds:60}},activeRevision:null,paused:true,broadcaster:null,bot:null,subscription:null,connectionAvailable:false,inboxConfigured:false,activationAvailable:false,overlay:null,metrics:[],timerStates:[]}}});
   if(action==="simulate"){const body=route.request().postDataJSON();assert.equal(body.revision,1);assert.equal(body.text,"?timerpreview");assert.deepEqual(body.badges,[]);last=simulate(body);assert.equal(last.ok,true,JSON.stringify(last));if(pending){pending.started();await pending.released;}return route.fulfill({status:200,json:{ok:true,data:last}});}
   return route.fulfill({status:500,json:{ok:false,error:"unexpected"}});
  }
  const file=path==="/admin/chatbot"?"admin-chatbot.html":path.slice(1);
  if(!allowed.test(file))return route.fulfill({status:404});
  return route.fulfill({status:200,body:await readFile(new URL(file,base),"utf8"),contentType:file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html"});
 });
 await page.goto("https://creator.test/admin/chatbot");await page.waitForFunction(()=>!document.getElementById("save").disabled);await page.locator("#bot-timers-tab").click();
 return {page,calls,errors,last:()=>last,defer(){let started,release;const sent=new Promise(r=>started=r),released=new Promise(r=>release=r);pending={started,released};return {sent,release};}};
}
test("timer agenda uses real server dry-run output, groups DST-aware next occurrences only, and exposes edit links",async t=>{
 const {page,calls,errors,last}=await launch(t);assert.deepEqual(calls,["status"]);await page.locator("#timer-agenda-preview").click();await page.waitForFunction(()=>document.querySelector("#timer-agenda-status").textContent.includes("3 / 4"));
 assert.equal(await page.locator(".timer-week .timer-day").count(),7);assert.equal(last().timers.find(r=>r.id==="dst-after").nextDueAt,Date.parse("2027-03-28T01:30:00Z"));assert.equal(last().timers.find(r=>r.id==="dst-gap").nextDueAt,Date.parse("2027-04-04T00:30:00Z"));
 const week=page.locator(".timer-week"),later=page.locator(".timer-agenda-other").filter({hasText:"A következő 7 napon kívül"});assert.match(await week.textContent(),/Létező helyi idő/);assert.match(await later.textContent(),/Nem létező helyi idő/);assert.match(await week.textContent(),/America\/New_York/);assert.match(await week.textContent(),/Kikapcsolt a piszkozatban/);assert.match(await page.locator("#timer-agenda-results").textContent(),/Lejárt egyszeri időzítő/);
 await week.getByRole("button",{name:"Létező helyi idő – időzítő szerkesztése"}).click();const edit=page.locator('#timer-list [data-timer-id="dst-after"]');assert.equal(await edit.getAttribute("open"),"");assert.ok(await edit.locator(":scope > summary").evaluate(el=>document.activeElement===el));
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:900});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));}
 assert.deepEqual(calls,["status","simulate"]);assert.deepEqual(errors,[]);
});
test("timer weekday and minute controls preserve valid draft; changed draft invalidates delayed agenda",async t=>{
 const {page,calls,errors,defer}=await launch(t,[timer("weekly","Heti",{kind:"weekly",weekdays:[1],minuteOfDay:720}),timer("interval","Percenként",{kind:"interval",anchorAt:now,intervalSeconds:75})]);
 const weekly=page.locator('[data-timer-id="weekly"]');await weekly.locator(":scope > summary").click();await weekly.getByRole("checkbox",{name:"Hétfő"}).click();assert.ok(await weekly.getByRole("checkbox",{name:"Hétfő"}).isChecked());
 await weekly.getByRole("button",{name:"Hétvége"}).click();assert.deepEqual(JSON.parse(await page.locator("#draft").inputValue()).timers[0].schedule.weekdays,[0,6]);assert.ok(await weekly.getByRole("button",{name:"Hétvége"}).evaluate(el=>document.activeElement===el));
 await weekly.getByRole("checkbox",{name:"Szombat"}).click();assert.deepEqual(JSON.parse(await page.locator("#draft").inputValue()).timers[0].schedule.weekdays,[0]);
 const interval=page.locator('[data-timer-id="interval"]');await interval.locator(":scope > summary").click();assert.equal(await interval.getByLabel("Ismétlés percekben (gyors)").inputValue(),"custom");await interval.getByLabel("Ismétlés percekben (gyors)").selectOption("15");assert.equal(JSON.parse(await page.locator("#draft").inputValue()).timers[1].schedule.intervalSeconds,900);
 const pending=defer();await page.locator("#timer-agenda-preview").click();await pending.sent;await page.locator("#timer-add").click();await page.locator("#timer-create-form [name=message]").fill("Időzítő próba");await page.locator("#timer-create-submit").click();pending.release();await page.waitForFunction(()=>!document.getElementById("timer-agenda-preview").disabled);assert.match(await page.locator("#timer-agenda-status").textContent(),/Futtasd újra/);assert.equal(await page.locator(".timer-week").count(),0);
 assert.deepEqual(calls,["status","simulate"]);assert.deepEqual(errors,[]);
});
