import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";
const root=resolve(import.meta.dirname,"../../public");
test("content library filters pages and prepares existing creator tools without triggering writes",async t=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox"]});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:375,height:812}});
  const html=(await readFile(resolve(root,"admin-integrations.html"),"utf8")).replace(/<script[^>]*admin-integrations\.js[^>]*><\/script>/u,"").replace(/<link rel="stylesheet"[^>]*>/gu,"");
  await page.route("https://library.test/**",r=>r.fulfill({status:200,contentType:"text/html",body:html}));
  await page.goto("https://library.test/admin/twitch");
  await page.evaluate(()=>{
    window.__library=[];window.__writes=[];window.__tools=[];
    const respond=data=>Response.json({ok:true,data});
    window.fetch=async (input,init={})=>{
      const url=new URL(typeof input==="string"?input:input.url,location.origin);
      if(init.method==="POST")window.__writes.push(url.pathname);
      if(url.pathname==="/api/integrations")return respond({schemaReady:true,providers:[{provider:"twitch",configured:true,requestedScopes:["channel:manage:clips","channel:manage:broadcast"],connection:{connected:true,status:"connected",account:{id:"123",name:"Test Channel"},scopes:["channel:manage:clips","channel:manage:broadcast"],accessTokenExpiresAt:new Date(Date.now()+3600000).toISOString()}}]});
      if(url.pathname==="/api/integrations/twitch/content-library"){
        window.__library.push(url.search);
        if(url.searchParams.has("after"))return respond({items:[],nextCursor:null});
        if(url.searchParams.get("kind")==="clips")return respond({items:[{id:"ClipSlug",title:"Clip",viewCount:2,durationSeconds:30,createdAt:"2026-01-01T10:00:00Z",featured:true,vodId:"234",vodOffset:12}],nextCursor:null});
        return respond({items:[{id:"234",title:"<img src=x onerror=alert(1)>",type:"archive",viewCount:4,durationSeconds:120,createdAt:"2026-01-01T10:00:00Z",thumbnailUrl:"https://evil.test/image"}],nextCursor:"next"});
      }
      if(url.pathname==="/api/integrations/twitch/insights")return respond({videos:{items:[]},clips:{items:[]},live:{status:"not_listed"}});
      if(url.pathname==="/api/integrations/twitch/account-tools"){window.__tools.push(url.search);return respond({items:[],nextCursor:null});}
      return Response.json({ok:false,error:{code:"NOT_FOUND"}},{status:404});
    };
  });
  await page.addScriptTag({path:resolve(root,"admin-integrations.js")});
  await page.getByRole("tab",{name:"Tartalmak és analitika"}).click();
  const section=page.locator(".twitch-content-library");
  await section.getByRole("heading",{name:"Twitch tartalomtár"}).waitFor();
  assert.equal(await page.evaluate(()=>window.__library.length),0);
  await section.getByLabel("Videótípus").selectOption("archive");
  await section.getByLabel("Rendezés").selectOption("views");
  await section.getByRole("button",{name:"Tartalmak betöltése"}).click();
  await section.getByText("<img src=x onerror=alert(1)>",{exact:true}).waitFor();
  assert.equal(await section.locator("img").count(),0);
  await section.getByRole("button",{name:"VOD-klip előkészítése"}).click();
  assert.equal(await page.getByLabel("Archív adás kiválasztása kliphez").inputValue(),"234");assert.equal(await page.getByLabel("VOD-klip végpontja másodpercben").inputValue(),"120");
  await section.getByRole("button",{name:"Adásmarkerek előkészítése"}).click();
  const tools=page.locator(".twitch-account-extra-read");
  assert.equal(await tools.getByRole("combobox").inputValue(),"markers");assert.equal(await tools.getByRole("textbox").inputValue(),"234");
  assert.equal(await page.evaluate(()=>window.__tools.length),0);assert.equal(await page.evaluate(()=>window.__writes.length),0);
  await section.getByRole("button",{name:"Következő oldal"}).click();
  await section.getByText("Nincs találat a kiválasztott szűrőkkel.").waitFor();
  await section.getByLabel("Tartalomtípus").selectOption("clips");
  await section.getByRole("button",{name:"7 nap",exact:true}).click();
  await section.getByLabel("Klipek kiemelése").selectOption("true");
  await section.getByRole("button",{name:"Tartalmak betöltése"}).click();
  await section.getByText("Kiemelt klip",{exact:true}).waitFor();
  await section.getByRole("button",{name:"Klipletöltés előkészítése"}).click();
  assert.equal(await tools.getByRole("combobox").inputValue(),"clip-download");assert.equal(await tools.getByRole("textbox").inputValue(),"ClipSlug");
  assert.equal(await section.getByRole("link",{name:"Eredeti VOD megnyitása"}).getAttribute("href"),"https://www.twitch.tv/videos/234?t=12s");
  assert.match((await page.evaluate(()=>window.__library))[2],/featured=true&start=.*&end=/);
  assert.equal(await page.evaluate(()=>window.__tools.length),0);assert.equal(await page.evaluate(()=>window.__writes.length),0);
});
