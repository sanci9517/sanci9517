import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";
const root=resolve(import.meta.dirname,"../../public");
test("schedule filters preserve pagination, nullable native data and explicit recurring editor confirmation",async t=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox"]});t.after(()=>browser.close());
  const html=(await readFile(resolve(root,"admin-integrations.html"),"utf8")).replace(/<script[^>]*admin-integrations\.js[^>]*><\/script>/u,"").replace(/<link rel="stylesheet"[^>]*>/gu,"");
  async function setup(manage){
    const page=await browser.newPage({viewport:{width:375,height:812},timezoneId:"Europe/Budapest"});
    await page.route("https://calendar.test/**",r=>r.fulfill({status:200,contentType:"text/html",body:html}));
    await page.goto("https://calendar.test/admin/twitch");
    await page.evaluate(manage=>{
      const scopes=manage?["channel:manage:schedule"]:[];
      window.__scheduleCalendar=[];
      const respond=data=>Response.json({ok:true,data});
      const segment={id:"weekly+",title:"Weekly without duration",startAt:"2026-12-10T18:00:00Z",endAt:null,isRecurring:true,canceledUntil:null,categoryId:null,categoryName:null};
      window.fetch=async (input,init={})=>{
        const url=new URL(typeof input==="string"?input:input.url,location.origin);
        if(url.pathname==="/api/integrations")return respond({schemaReady:true,providers:[{provider:"twitch",configured:true,requestedScopes:scopes,connection:{connected:true,status:"connected",account:{id:"123",name:"Test Channel"},scopes,accessTokenExpiresAt:new Date(Date.now()+3600000).toISOString()}}]});
        if(url.pathname==="/api/integrations/twitch/schedule"){
          window.__scheduleCalendar.push({method:init.method||"GET",query:url.search,body:init.body?JSON.parse(init.body):null});
          if(init.method==="PATCH")return respond({updated:["duration"]});
          return respond({schedule:{segments:url.searchParams.has("cursor")?[{...segment,id:"next",title:"Next page",startAt:"2026-12-12T18:00:00Z"}]:[segment],vacation:{startAt:"2026-12-11T00:00:00Z",endAt:"2026-12-14T00:00:00Z",timezone:null},hasMore:!url.searchParams.has("cursor")&&!url.searchParams.has("id"),cursor:url.searchParams.has("cursor")||url.searchParams.has("id")?null:"opaque+"}});
        }
        return Response.json({ok:false,error:{code:"NOT_FOUND"}},{status:404});
      };
    },manage);
    await page.addScriptTag({path:resolve(root,"admin-integrations.js")});
    await page.locator("#twitch-module-schedule-tab").click();
    await page.getByText("Weekly without duration",{exact:true}).waitFor();return page;
  }
  const viewer=await setup(false),view=viewer.locator(".twitch-schedule");
  await view.getByText(/időtartam nélkül/u).waitFor();
  await view.getByText(/a Twitch nem közöl forrás-időzónát/u).waitFor();
  assert.equal(await view.getByRole("button",{name:"Menetrend elem mentése"}).count(),0);
  assert.equal(await view.getByRole("button",{name:"Távollét beállítása"}).count(),0);
  await view.getByLabel("Menetrend megjelenítése ettől a naptól").fill("2026-12-10");
  await view.getByRole("button",{name:"Időszak megnyitása"}).click();
  await view.getByText("A Twitch-menetrend betöltve.",{exact:true}).waitFor();
  await view.getByRole("button",{name:"További Twitch-menetrend betöltése"}).click();
  await view.getByText("Next page",{exact:true}).waitFor();
  const calls=await viewer.evaluate(()=>window.__scheduleCalendar);
  const last=new URLSearchParams(calls.at(-1).query);assert.equal(last.get("start_time"),"2026-12-09T23:00:00.000Z");assert.equal(last.get("cursor"),"opaque+");
  await view.getByText("Pontos menetrendazonosító keresése",{exact:true}).click();
  await view.getByLabel("Pontos Twitch-menetrendazonosító").fill("weekly+");
  await view.getByRole("button",{name:"Menetrendazonosító keresése"}).click();
  await view.getByText(/Weekly without duration · /u).waitFor();
  assert.equal(new URLSearchParams((await viewer.evaluate(()=>window.__scheduleCalendar)).at(-1).query).get("id"),"weekly+");
  const manager=await setup(true),manage=manager.locator(".twitch-schedule");
  await manage.getByRole("button",{name:"Heti adás sablon"}).click();
  assert.equal(await manage.getByLabel("Hetente ismétlődő adás").isChecked(),true);
  assert.equal(await manage.getByLabel("Menetrend időtartama percben").inputValue(),"120");
  await manage.getByRole("button",{name:"1 hét távollét",exact:true}).click();
  assert.equal((await manager.evaluate(()=>window.__scheduleCalendar)).filter(c=>c.method!=="GET").length,0);
  await manage.getByLabel("Menetrend időtartamának módosítása").fill("60");
  manager.once("dialog",dialog=>dialog.dismiss());
  await manage.getByRole("button",{name:"Menetrend elem mentése"}).click();
  assert.equal((await manager.evaluate(()=>window.__scheduleCalendar)).filter(c=>c.method==="PATCH").length,0);
  manager.once("dialog",dialog=>dialog.accept());
  await manage.getByRole("button",{name:"Menetrend elem mentése"}).click();
  await manage.getByText("A Twitch-menetrend frissült.",{exact:true}).waitFor();
  const writes=(await manager.evaluate(()=>window.__scheduleCalendar)).filter(c=>c.method==="PATCH");
  assert.deepEqual(writes.map(x=>x.body),[{segmentId:"weekly+",duration:60,confirmRecurringSeriesEdit:true,confirmed:true,expectedBroadcasterId:"123"}]);
});
