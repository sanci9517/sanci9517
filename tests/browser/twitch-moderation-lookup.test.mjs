import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";
const root=resolve(import.meta.dirname,"../../public");
test("moderation lookup resolves exact Twitch identity, reads membership, prepares only on explicit click",async t=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox"]});t.after(()=>browser.close());
  const html=(await readFile(resolve(root,"admin-integrations.html"),"utf8")).replace(/<script[^>]*admin-integrations\.js[^>]*><\/script>/u,"").replace(/<link rel="stylesheet"[^>]*>/gu,"");
  async function setup(manage){
    const page=await browser.newPage({viewport:{width:375,height:812}});
    await page.route("https://moderation.test/**",r=>r.fulfill({status:200,contentType:"text/html",body:html}));
    await page.goto("https://moderation.test/admin/twitch");
    await page.evaluate(manage=>{
      const scopes=manage?["moderator:manage:banned_users","channel:manage:moderators","channel:manage:vips"]:["moderation:read","channel:read:vips"];
      window.__moderationCalls=[];
      const respond=data=>Response.json({ok:true,data});
      window.fetch=async (input,init={})=>{
        const url=new URL(typeof input==="string"?input:input.url,location.origin);
        if(url.pathname==="/api/integrations")return respond({schemaReady:true,providers:[{provider:"twitch",configured:true,requestedScopes:scopes,connection:{connected:true,status:"connected",account:{id:"123",name:"Test Channel"},scopes,accessTokenExpiresAt:new Date(Date.now()+3600000).toISOString()}}]});
        if(url.pathname.endsWith("/moderation-bans")||url.pathname.endsWith("/channel-roles")||url.pathname.endsWith("/discovery")){
          window.__moderationCalls.push({url:url.pathname+url.search,method:init.method||"GET"});
          if(url.pathname.endsWith("/discovery")){
            if(url.searchParams.get("query")==="missing")return respond({items:[],nextCursor:null});
            return respond({items:[{id:"9001",login:"viewer",name:"Viewer"}],nextCursor:null});
          }
          if(url.pathname.endsWith("/moderation-bans"))return respond({items:[{id:"9001",login:"viewer",name:"Viewer",createdAt:"2026-01-01T10:00:00Z",expiresAt:null}],nextCursor:null});
          return respond({items:url.searchParams.get("kind")==="vips"?[]:[{id:"9001",login:"viewer",name:"Viewer"}],nextCursor:null});
        }
        return Response.json({ok:false,error:{code:"NOT_FOUND"}},{status:404});
      };
    },manage);
    await page.addScriptTag({path:resolve(root,"admin-integrations.js")});
    await page.locator("#twitch-module-moderation-tab").click();
    return page;
  }
  const manager=await setup(true),bans=manager.locator(".twitch-moderation"),roles=manager.locator(".twitch-channel-roles");
  const lookup=bans.getByRole("region",{name:"Tiltásellenőrzés"});
  await lookup.getByLabel("Tiltásellenőrzés keresett fiók").fill("@VIEWER");
  await lookup.getByRole("button",{name:"Fiók ellenőrzése"}).click();
  await lookup.getByText("@viewer (9001) · Végleges tiltás",{exact:true}).waitFor();
  assert.equal(await bans.getByLabel("Twitch felhasználóazonosító",{exact:true}).inputValue(),"");
  await lookup.getByRole("button",{name:"Azonosító átvitele a szerkesztőbe"}).click();
  assert.equal(await bans.getByLabel("Twitch felhasználóazonosító",{exact:true}).inputValue(),"9001");
  await bans.getByRole("button",{name:"1 óra",exact:true}).click();
  assert.equal(await bans.getByLabel(/Timeout hossza másodpercben/).inputValue(),"3600");
  assert.deepEqual((await manager.evaluate(()=>window.__moderationCalls)).filter(x=>x.url.includes("user_id=")).map(x=>x.url),["/api/integrations/twitch/moderation-bans?user_id=9001"]);
  const roleLookup=roles.getByRole("region",{name:"Szerepkörellenőrzés"});
  await roleLookup.getByLabel("Szerepkörellenőrzés keresési mód").selectOption("id");
  await roleLookup.getByLabel("Szerepkörellenőrzés keresett fiók").fill("9001");
  await roleLookup.getByRole("button",{name:"Fiók ellenőrzése"}).click();
  await roleLookup.getByText("@viewer (9001) · Jelenleg moderátor",{exact:true}).waitFor();
  await roles.getByLabel("Lista",{exact:true}).selectOption("vips");
  assert.equal(await roleLookup.getByRole("button",{name:"Azonosító átvitele a szerkesztőbe"}).isVisible(),false);
  await roleLookup.getByRole("button",{name:"Fiók ellenőrzése"}).click();
  await roleLookup.getByText(/nincs a kiválasztott Twitch-szerepkörlistában/u).waitFor();
  assert.equal((await manager.evaluate(()=>window.__moderationCalls)).filter(x=>x.method!=="GET").length,0);
  const readonly=await setup(false),readonlyLookup=readonly.locator(".twitch-moderation").getByRole("region",{name:"Tiltásellenőrzés"});
  await readonlyLookup.getByLabel("Tiltásellenőrzés keresett fiók").fill("@viewer");
  await readonlyLookup.getByRole("button",{name:"Fiók ellenőrzése"}).click();
  await readonlyLookup.getByText("@viewer (9001) · Végleges tiltás",{exact:true}).waitFor();
  assert.equal(await readonlyLookup.getByRole("button",{name:"Azonosító átvitele a szerkesztőbe"}).isVisible(),false);
  await readonlyLookup.getByLabel("Tiltásellenőrzés keresett fiók").fill("@missing");
  await readonlyLookup.getByRole("button",{name:"Fiók ellenőrzése"}).click();
  await readonlyLookup.getByText(/Nincs ilyen pontos Twitch-bejelentkezési név/).waitFor();
});
