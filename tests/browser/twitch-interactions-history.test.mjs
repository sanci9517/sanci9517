import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";
const root=resolve(import.meta.dirname,"../../public");
const pollId="ed961efd-8a3f-4cf5-a9d0-e616c590cd2a",predictionId="d6676d5c-e302-42d2-bfc4-100fb48f0656";
test("poll and prediction read-only history, accurate vote counts, exact lookup and editable presets",async t=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox"]});t.after(()=>browser.close());
  const html=(await readFile(resolve(root,"admin-integrations.html"),"utf8")).replace(/<script[^>]*admin-integrations\.js[^>]*><\/script>/u,"").replace(/<link rel="stylesheet"[^>]*>/gu,"");
  async function setup(manage){
    const page=await browser.newPage({viewport:{width:375,height:812}});
    await page.route("https://interactions.test/**",r=>r.fulfill({status:200,contentType:"text/html",body:html}));
    await page.goto("https://interactions.test/admin/twitch");
    await page.evaluate(({manage,pollId,predictionId})=>{
      const scopes=["channel:"+ (manage?"manage":"read")+":polls","channel:"+(manage?"manage":"read")+":predictions"];
      const poll={id:pollId,title:"What to play?",status:"COMPLETED",duration:60,channelPointsVotingEnabled:true,channelPointsPerVote:50,choices:[{title:"Yes",votes:8,channelPointsVotes:3},{title:"No",votes:2,channelPointsVotes:0}]};
      const prediction={id:predictionId,title:"Run success?",status:"LOCKED",window:120,outcomes:[{id:"yes",title:"Yes",users:2,channelPoints:75},{id:"no",title:"No",users:1,channelPoints:25}]};
      window.__interactionCalls=[];
      window.fetch=async (input,init={})=>{
        const url=new URL(typeof input==="string"?input:input.url,location.origin);
        const respond=data=>Response.json({ok:true,data});
        if(url.pathname==="/api/integrations")return respond({schemaReady:true,providers:[{provider:"twitch",configured:true,requestedScopes:scopes,connection:{connected:true,status:"connected",account:{id:"123",name:"Test Channel"},scopes,accessTokenExpiresAt:new Date(Date.now()+3600000).toISOString()}}]});
        if(url.pathname.endsWith("/polls")||url.pathname.endsWith("/predictions")){
          window.__interactionCalls.push({url:url.pathname+url.search,method:init.method||"GET"});
          return respond({items:[url.pathname.endsWith("/polls")?poll:prediction],cursor:null});
        }
        return Response.json({ok:false,error:{code:"NOT_FOUND"}},{status:404});
      };
    },{manage,pollId,predictionId});
    await page.addScriptTag({path:resolve(root,"admin-integrations.js")});
    await page.locator("#twitch-module-interactions-tab").click();
    await page.getByText("What to play?",{exact:true}).waitFor();return page;
  }
  const viewer=await setup(false);
  const poll=viewer.locator(".twitch-polls"),prediction=viewer.locator(".twitch-predictions");
  assert.match(await poll.locator(".poll-outcome-count").first().innerText(),/8 szavazat · 80% .*3 csatornapontos/u);
  assert.equal(await poll.getByRole("button",{name:"Szavazás indítása a Twitchen"}).count(),0);
  assert.equal(await prediction.getByRole("button",{name:"Előrejelzés indítása a Twitchen"}).count(),0);
  assert.equal(await poll.locator(".poll-end").count(),0);assert.equal(await prediction.locator(".prediction-end").count(),0);
  await poll.getByLabel("Szavazás szűrése a betöltött előzményekben").fill("not present");
  await poll.getByText("Nincs találat a betöltött előzményekben.").waitFor();
  await poll.getByLabel("Szavazás szűrése a betöltött előzményekben").fill("");
  await poll.getByText("Pontos azonosító keresése").click();
  await poll.getByLabel("Szavazás Twitch-azonosító").fill(pollId);
  await poll.getByRole("button",{name:"Azonosító keresése"}).click();
  await poll.getByText("What to play? · COMPLETED · Yes / No",{exact:true}).waitFor();
  assert.ok((await viewer.evaluate(()=>window.__interactionCalls)).some(call=>call.url.endsWith("?id="+pollId)&&call.method==="GET"));
  assert.match(await prediction.getByRole("progressbar",{name:"Yes: 75% pontarány"}).getAttribute("value"),/^75$/u);
  const manager=await setup(true);
  await manager.getByRole("button",{name:"Gyors döntés sablon"}).click();
  assert.equal(await manager.getByLabel("Twitch-szavazás kérdése").inputValue(),"Folytassuk?");
  assert.equal(await manager.getByLabel("Csatornapontos extra szavazás engedélyezése").isChecked(),false);
  assert.equal(await manager.getByRole("button",{name:"Előrejelzés indítása a Twitchen"}).isDisabled(),true,"locked unresolved prediction prevents creation");
  assert.equal((await manager.evaluate(()=>window.__interactionCalls)).filter(x=>x.method==="POST").length,0);
});
