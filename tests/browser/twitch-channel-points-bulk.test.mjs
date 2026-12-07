import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";
const root=resolve(import.meta.dirname,"../../public");
test("channel points templates, exact selected bulk write and read-only queue",async t=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox"]});t.after(()=>browser.close());
  const html=(await readFile(resolve(root,"admin-integrations.html"),"utf8")).replace(/<script[^>]*admin-integrations\.js[^>]*><\/script>/u,"").replace(/<link rel="stylesheet"[^>]*>/gu,"");
  async function setup(manage){
    const page=await browser.newPage({viewport:{width:375,height:812}});
    await page.route("https://points.test/**",r=>r.fulfill({status:200,contentType:"text/html",body:html}));
    await page.goto("https://points.test/admin/twitch");
    await page.evaluate(manage=>{
      const scope=manage?"channel:manage:redemptions":"channel:read:redemptions";
      window.__pointsWrites=[];window.__queueReads=0;
      const respond=data=>Response.json({ok:true,data});
      window.fetch=async (input,init={})=>{
        const url=new URL(typeof input==="string"?input:input.url,location.origin);
        if(url.pathname==="/api/integrations")return respond({schemaReady:true,providers:[{provider:"twitch",configured:true,requestedScopes:[scope],connection:{connected:true,status:"connected",account:{id:"123",name:"Test Channel"},scopes:[scope],accessTokenExpiresAt:new Date(Date.now()+3600000).toISOString()}}]});
        if(url.pathname==="/api/integrations/twitch/channel-points"){
          if(init.method==="POST"){window.__pointsWrites.push(JSON.parse(init.body));return respond({bulk:{updatedIds:["111"],unconfirmedIds:["222"],complete:false}});}
          if(url.searchParams.has("rewardId")){
            window.__queueReads++;
            const ids=window.__pointsWrites.length?["222"]:["111","222"];
            return respond({redemptions:{items:ids.map(id=>({id,userName:"Viewer "+id,userLogin:"viewer",rewardCost:500,status:"UNFULFILLED",redeemedAt:"2026-01-01T10:00:00Z"})),cursor:null}});
          }
          return respond({rewards:[{id:"reward",title:"Hydrate",cost:500,manageable:true,enabled:true,inStock:true}],total:1});
        }
        return Response.json({ok:false,error:{code:"NOT_FOUND"}},{status:404});
      };
    },manage);
    await page.addScriptTag({path:resolve(root,"admin-integrations.js")});
    const section=page.locator(".twitch-channel-points");
    const tab=page.getByRole("tab",{name:"Közösség és pontok"});
    if(await tab.count())await tab.click();
    await section.getByRole("heading",{name:"Hydrate"}).waitFor();
    return {page,section};
  }
  const {page,section}=await setup(true);
  await section.getByRole("button",{name:"Hidratálás sablon"}).click();
  assert.equal(await section.getByLabel("Jutalom neve",{exact:true}).inputValue(),"Igyál egy pohár vizet");
  assert.equal(await page.evaluate(()=>window.__pointsWrites.length),0);
  await section.getByRole("button",{name:"Beváltások megtekintése"}).click();
  await section.getByRole("button",{name:"Látható függők kijelölése"}).click();
  assert.equal(await section.getByText("2 kijelölve (max. 50)",{exact:true}).count(),1);
  page.once("dialog",dialog=>dialog.dismiss());
  await section.getByRole("button",{name:"Kijelöltek teljesítése"}).click();
  assert.equal(await page.evaluate(()=>window.__pointsWrites.length),0);
  page.once("dialog",dialog=>dialog.accept());
  await section.getByRole("button",{name:"Kijelöltek teljesítése"}).click();
  await section.getByText(/1 beváltást igazolt a Twitch, 1 állapotát nem/).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.__pointsWrites),[{action:"redemption-bulk-status",rewardId:"reward",redemptionIds:["111","222"],status:"FULFILLED",confirm:true,confirmed:true,expectedBroadcasterId:"123"}]);
  assert.equal(await section.getByRole("button",{name:"Kijelöltek teljesítése"}).isDisabled(),true);
  await section.getByRole("button",{name:"Twitch-jutalmak frissítése"}).click();
  await section.getByText(/Állapot frissítve/).waitFor();
  assert.equal(await section.getByRole("checkbox",{name:"Beváltás kijelölése: Viewer 111"}).count(),0);
  assert.equal(await section.getByRole("checkbox",{name:"Beváltás kijelölése: Viewer 222"}).count(),1);
  const readonly=await setup(false);
  await readonly.section.getByRole("button",{name:"Beváltások megtekintése"}).click();
  await readonly.section.getByText("Viewer 111").waitFor();
  assert.equal(await readonly.section.getByRole("button",{name:"Beváltás teljesítése"}).count(),0);
  assert.equal(await readonly.page.evaluate(()=>window.__queueReads),1);
  assert.equal(await readonly.page.evaluate(()=>window.__pointsWrites.length),0);
});
