import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {chromium} from "playwright";

const root=resolve(import.meta.dirname,"../../public");
test("native shoutout and raid identify exact targets, preview live status and require separate confirmed writes",async t=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||process.env.CHROMIUM_EXECUTABLE_PATH||"/usr/bin/chromium",args:["--no-sandbox"]});t.after(()=>browser.close());
  const html=(await readFile(resolve(root,"admin-integrations.html"),"utf8")).replace(/<script[^>]*admin-integrations\.js[^>]*><\/script>/u,"");
  async function setup(scopes){
    const page=await browser.newPage({viewport:{width:375,height:812}});
    await page.route("https://targets.test/**",async r=>{
      const path=new URL(r.request().url()).pathname;
      return path.endsWith(".css")?r.fulfill({status:200,contentType:"text/css",body:await readFile(resolve(root,path.slice(1)),"utf8")}):r.fulfill({status:200,contentType:"text/html",body:html});
    });
    await page.goto("https://targets.test/admin/twitch");
    await page.evaluate(scopes=>{
      window.__targetCalls=[];window.__targetDialogs=[];window.__acceptTarget=false;window.__targetFault=null;
      window.confirm=message=>{window.__targetDialogs.push(message);return window.__acceptTarget;};
      const respond=data=>Response.json({ok:true,data});
      const error=(code,status)=>Response.json({ok:false,error:{code}},{status});
      const user=(id,login,name=login)=>({id,login,name,imageUrl:null});
      window.fetch=async (input,init={})=>{
        const url=new URL(typeof input==="string"?input:input.url,location.origin);
        if(url.pathname==="/api/integrations")return respond({schemaReady:true,providers:[{provider:"twitch",configured:true,requestedScopes:scopes,connection:{connected:true,status:"connected",account:{id:"123",name:"fixture"},scopes,accessTokenExpiresAt:new Date(Date.now()+3600000).toISOString()}}]});
        if(["/discovery","/chat-actions","/account-tools"].some(s=>url.pathname.endsWith(s))){
          const method=init.method||"GET";window.__targetCalls.push({url:url.pathname+url.search,method,body:init.body?JSON.parse(init.body):null});
          if(url.pathname.endsWith("/discovery")){
            const kind=url.searchParams.get("kind"),q=url.searchParams.get("query");
            if(kind==="streams-by-id"){
              if(q==="9002")return respond({items:[],nextCursor:null});
              if(q==="9003")return error("TWITCH_EXTRA_UNAVAILABLE",502);
              return respond({items:[{userId:q,viewerCount:42,gameName:"Game",title:"Live"}],nextCursor:null});
            }
            if(q==="stale")return new Promise(done=>{window.__resolveOldTarget=()=>done(respond({items:[user("77","stale")],nextCursor:null}));});
            return respond({items:q==="missing"?[]:q==="self"?[user("123","self")]:q==="mismatch"?[user("42","other")]:q==="9002"?[user("9002","raider")]:q==="9003"?[user("9003","streamunknown")]:[user("9001","friend","<img src=x onerror=alert(1)>")],nextCursor:null});
          }
          if(window.__targetFault)return error(window.__targetFault,window.__targetFault==="TWITCH_EXTRA_CONNECTION_CHANGED"?409:502);
          const action=JSON.parse(init.body).action;
          return respond(action==="start-raid"?{ok:true,status:"pending",createdAt:"2026-01-01T10:00:00Z"}:action==="cancel-raid"?{ok:true,status:"canceled"}:{ok:true});
        }
        return error("NOT_FOUND",404);
      };
    },scopes);
    await page.addScriptTag({path:resolve(root,"admin-integrations.js")});
    await page.locator("#twitch-module-chat-tab").click();
    return page;
  }
  const page=await setup(["moderator:manage:shoutouts","channel:manage:raids"]),chat=page.locator(".twitch-chat-extra-write");
  const calls=()=>page.evaluate(()=>window.__targetCalls),writes=async()=>(await calls()).filter(c=>c.method==="POST");
  const select=section=>section.getByLabel(/– választás$/u),input=section=>section.getByLabel("Célcsatorna @felhasználóneve vagy Twitch ID-ja"),lookup=section=>section.getByRole("button",{name:"Célcsatorna ellenőrzése"}),submit=section=>section.getByRole("button",{name:"Végrehajtás",exact:true});
  const search=async(section,value)=>{await input(section).fill(value);await lookup(section).click();};
  assert.equal((await calls()).length,0,"no background public discovery calls");
  await select(chat).selectOption("shoutout");assert.ok(await submit(chat).isDisabled());assert.ok(await lookup(chat).isDisabled());assert.equal(await chat.getByRole("link",{name:"A szükséges Twitch-jogosultság engedélyezése"}).count(),0);
  await input(chat).fill("https://www.twitch.tv/friend");assert.ok(await lookup(chat).isDisabled());
  await search(chat,"@missing");await chat.getByText("Nincs ilyen pontos Twitch-fiók.").waitFor();assert.ok(await submit(chat).isDisabled());
  await search(chat,"@self");await chat.getByText(/saját csatornádat/u).waitFor();assert.ok(await submit(chat).isDisabled());
  await search(chat,"@mismatch");await chat.getByText(/Twitch-művelet nem igazolható/u).waitFor();assert.ok(await submit(chat).isDisabled());
  await search(chat,"@stale");await page.waitForFunction(()=>typeof window.__resolveOldTarget==="function");
  await search(chat,"@FRIEND");await chat.getByText(/ÉLŐ · 42 néző/u).waitFor();
  await page.evaluate(()=>window.__resolveOldTarget());await chat.getByText("<img src=x onerror=alert(1)>",{exact:true}).waitFor();
  assert.equal(await chat.locator("img").count(),0,"untrusted names are text");assert.equal(await chat.getByRole("link",{name:"Célcsatorna megnyitása Twitchen"}).getAttribute("href"),"https://www.twitch.tv/friend");
  assert.ok(await submit(chat).isEnabled());assert.equal((await writes()).length,0);
  await submit(chat).click();assert.equal((await writes()).length,0);assert.match((await page.evaluate(()=>window.__targetDialogs)).at(-1),/@friend \(Twitch ID: 9001\)/u);
  await input(chat).fill("@another");assert.ok(await submit(chat).isDisabled());
  await search(chat,"@friend");await chat.getByText(/A pontos célcsatorna ellenőrizve/u).waitFor();await page.evaluate(()=>window.__acceptTarget=true);await submit(chat).click();await chat.getByText(/visszaigazolta a shoutoutot @friend/u).waitFor();assert.ok(await submit(chat).isDisabled());
  assert.deepEqual((await writes())[0].body,{action:"shoutout",targetBroadcasterId:"9001",expectedBroadcasterId:"123",confirmed:true});
  await page.locator("#twitch-module-stream-tab").click();const raid=page.locator(".twitch-account-extra-write");await select(raid).selectOption("start-raid");
  await search(raid,"9002");await raid.getByText(/Nincs jelenleg elérhető nyilvános élő adás/u).waitFor();assert.ok(await submit(raid).isEnabled());
  assert.ok((await calls()).some(c=>c.url.includes("kind=users-by-id&query=9002")));assert.ok((await calls()).some(c=>c.url.includes("kind=streams-by-id&query=9002")));
  await submit(raid).click();await raid.getByText(/raid még függőben van/u).waitFor();assert.equal((await writes()).length,2);
  assert.deepEqual((await writes())[1].body,{action:"start-raid",targetBroadcasterId:"9002",expectedBroadcasterId:"123",confirmed:true});
  await raid.getByRole("button",{name:"Függő raid megszakításának előkészítése"}).click();assert.equal(await select(raid).inputValue(),"cancel-raid");assert.equal((await writes()).length,2);
  await submit(raid).click();await raid.getByText(/visszaigazolta a függő raid megszakítását/u).waitFor();assert.deepEqual((await writes())[2].body,{action:"cancel-raid",expectedBroadcasterId:"123",confirmed:true});
  await select(raid).selectOption("start-raid");await search(raid,"9003");await raid.getByText(/Az élő adás állapota most nem ellenőrizhető/u).waitFor();assert.ok(await submit(raid).isEnabled());
  await page.evaluate(()=>window.__targetFault="TWITCH_EXTRA_RESULT_UNCONFIRMED");await submit(raid).click();await raid.getByText(/Bizonytalan eredmény/u).waitFor();assert.ok(await submit(raid).isDisabled());assert.ok(await select(raid).isDisabled());assert.ok(await lookup(raid).isDisabled());assert.equal((await writes()).length,4);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),"mobile view should not overflow");
  const readonly=await setup([]);const noChat=readonly.locator(".twitch-chat-extra-write");await select(noChat).selectOption("shoutout");assert.ok(await submit(noChat).isDisabled());assert.ok(await lookup(noChat).isDisabled());assert.ok(await input(noChat).isDisabled());assert.equal(await noChat.getByRole("link",{name:"A szükséges Twitch-jogosultság engedélyezése"}).getAttribute("href"),"/admin/integrations?provider=twitch&permission=chat#twitch-permission-title");
  const changed=await setup(["moderator:manage:shoutouts"]);const changedChat=changed.locator(".twitch-chat-extra-write");await select(changedChat).selectOption("shoutout");await search(changedChat,"@friend");await changedChat.getByText(/A pontos célcsatorna ellenőrizve/u).waitFor();await changed.evaluate(()=>{window.__targetFault="TWITCH_EXTRA_CONNECTION_CHANGED";window.__acceptTarget=true;});await submit(changedChat).click();await changedChat.getByText(/A kapcsolt Twitch-fiók megváltozott/u).waitFor();assert.ok(await submit(changedChat).isDisabled());
});
