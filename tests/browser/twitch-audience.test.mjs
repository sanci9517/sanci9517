import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";
const root=resolve(import.meta.dirname,"../../public");
test("audience UI is opt-in, scope-aware, paginated and renders provider values as text",async t=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox"]});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:375,height:812}});
  const html=(await readFile(resolve(root,"admin-integrations.html"),"utf8")).replace(/<script[^>]*admin-integrations\.js[^>]*><\/script>/u,"").replace(/<link rel="stylesheet"[^>]*>/gu,"");
  await page.route("https://audience.test/**",r=>r.fulfill({status:200,contentType:"text/html",body:html}));
  await page.goto("https://audience.test/admin/twitch");
  await page.evaluate(()=>{
    window.__audience=[];
    const respond=data=>Response.json({ok:true,data});
    window.fetch=async input=>{
      const url=new URL(typeof input==="string"?input:input.url,location.origin);
      if(url.pathname==="/api/integrations")return respond({schemaReady:true,providers:[{provider:"twitch",configured:true,requestedScopes:["moderator:read:followers","channel:read:subscriptions"],connection:{connected:true,status:"connected",account:{id:"123",name:"Test Channel"},scopes:["moderator:read:followers"],accessTokenExpiresAt:new Date(Date.now()+3600000).toISOString()}}]});
      if(url.pathname==="/api/integrations/twitch/audience"){
        window.__audience.push(url.search);
        if(url.searchParams.has("after"))return respond({items:[],total:4,points:null,nextCursor:null});
        if(url.searchParams.has("query"))return respond({items:[],total:4,points:null,nextCursor:null});
        return respond({items:[{userName:"<img src=x onerror=alert(1)>",userLogin:"test_user",userId:"234",followedAt:"2026-12-01T10:00:00Z"}],total:4,points:null,nextCursor:"next/opaque=="});
      }
      return Response.json({ok:false,error:{code:"NOT_FOUND"}},{status:404});
    };
  });
  await page.addScriptTag({path:resolve(root,"admin-integrations.js")});
  await page.getByRole("tab",{name:"Közösség és pontok"}).click();
  const section=page.locator(".twitch-audience");
  await section.getByRole("heading",{name:"Követők és feliratkozók"}).waitFor();
  assert.equal(await page.evaluate(()=>window.__audience.length),0);
  await section.getByRole("button",{name:"Közönség betöltése"}).click();
  await section.getByText("<img src=x onerror=alert(1)>",{exact:true}).waitFor();
  assert.equal(await section.locator("img").count(),0);
  await section.getByText("Követők összesen: 4",{exact:true}).waitFor();
  await section.getByRole("button",{name:"Következő oldal"}).click();
  await section.getByText("Ezen az oldalon nincs további találat.").waitFor();
  assert.equal(await section.getByRole("button",{name:"Következő oldal"}).isVisible(),false);
  await section.getByRole("textbox").fill("234");
  await section.getByRole("button",{name:"Közönség betöltése"}).click();
  await section.getByText("A megadott felhasználó nem található a listában.").waitFor();
  assert.deepEqual(await page.evaluate(()=>window.__audience),["?kind=followers","?kind=followers&after=next%2Fopaque%3D%3D","?kind=followers&query=234"]);
  await section.getByRole("combobox").selectOption("subscribers");
  assert.equal(await section.getByRole("button",{name:"Közönség betöltése"}).isDisabled(),true);
  assert.match(await section.getByRole("link",{name:"Twitch-jogosultságok kezelése"}).getAttribute("href"),/permission=insights/);
  assert.equal(await section.locator(".extra-twitch-record").count(),0);
});
