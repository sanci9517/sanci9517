import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";
const root=resolve(import.meta.dirname,"../../public");
test("developer report UI offers explicit date presets, scope gating and only trusted short-lived CSV links",async t=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox"]});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:375,height:812}});
  const html=(await readFile(resolve(root,"admin-integrations.html"),"utf8")).replace(/<script[^>]*admin-integrations\.js[^>]*><\/script>/u,"").replace(/<link rel="stylesheet"[^>]*>/gu,"");
  await page.route("https://analytics.test/**",r=>r.fulfill({status:200,contentType:"text/html",body:html}));
  await page.goto("https://analytics.test/admin/twitch");
  await page.evaluate(()=>{
    window.__reports=[];
    const respond=data=>Response.json({ok:true,data});
    window.fetch=async input=>{
      const url=new URL(typeof input==="string"?input:input.url,location.origin);
      if(url.pathname==="/api/integrations")return respond({schemaReady:true,providers:[{provider:"twitch",configured:true,requestedScopes:["analytics:read:extensions","analytics:read:games"],connection:{connected:true,status:"connected",account:{id:"123",name:"Test Channel"},scopes:["analytics:read:extensions"],accessTokenExpiresAt:new Date(Date.now()+3600000).toISOString()}}]});
      if(url.pathname==="/api/integrations/twitch/developer-analytics"){
        window.__reports.push(url.search);
        if(url.searchParams.has("after"))return respond({items:[],nextCursor:null});
        return respond({items:[{resourceId:"owned",startedAt:"2026-01-01",endedAt:"2026-03-01",reportUrl:"https://twitch-piper-reports.s3-us-west-2.amazonaws.com/dynamic/report.csv?sig=private",linkExpiresAt:new Date(Date.now()+200000).toISOString()},{resourceId:"bad",startedAt:"2026-01-01",endedAt:"2026-03-01",reportUrl:"https://evil.test/report.csv",linkExpiresAt:new Date(Date.now()+200000).toISOString()}],nextCursor:"next"});
      }
      return Response.json({ok:false,error:{code:"NOT_FOUND"}},{status:404});
    };
  });
  await page.addScriptTag({path:resolve(root,"admin-integrations.js")});
  await page.getByRole("tab",{name:"Haladó és API"}).click();
  const section=page.locator(".twitch-developer-analytics");
  await section.getByRole("heading",{name:"Fejlesztői CSV-riportok"}).waitFor();
  assert.equal(await page.evaluate(()=>window.__reports.length),0);
  await section.getByRole("button",{name:"30 nap",exact:true}).click();
  const start=await section.getByLabel("Időszak kezdete (UTC)").inputValue(), end=await section.getByLabel("Időszak vége (UTC)").inputValue();
  assert.equal((Date.parse(end)-Date.parse(start))/86400000,29);
  await section.getByRole("button",{name:"Riportok betöltése"}).click();
  const link=section.getByRole("link",{name:"CSV-riport megnyitása / letöltése"});
  await link.waitFor();assert.equal(await link.count(),1);
  assert.match(await link.getAttribute("href"),/^https:\/\/twitch-piper-reports\.s3-us-west-2\.amazonaws\.com\/dynamic\//);
  assert.equal(await link.getAttribute("referrerpolicy"),"no-referrer");
  assert.equal(await section.locator('a[href*="evil.test"]').count(),0);
  assert.match((await page.evaluate(()=>window.__reports))[0],/start=.*&end=/);
  await section.getByRole("button",{name:"Következő oldal"}).click();
  await section.getByText("Nincs elérhető riport ehhez a fiókhoz és időszakhoz.").waitFor();
  assert.equal(await link.count(),0);
  await section.getByRole("combobox").selectOption("games");
  assert.equal(await section.getByRole("button",{name:"Riportok betöltése"}).isDisabled(),true);
  assert.match(await section.getByRole("link",{name:"Fejlesztői analitika jogosultságai"}).getAttribute("href"),/permission=developer-analytics/);
});
