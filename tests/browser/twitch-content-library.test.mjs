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
        if(url.searchParams.get("kind")==="clips")return respond({items:[{id:"ClipSlug",title:"Clip",viewCount:2,durationSeconds:30,createdAt:"2026-01-01T10:00:00Z",featured:true,vodId:"234",vodOffset:12},{id:"SecondClip",title:"Second clip",viewCount:1,durationSeconds:10,createdAt:"2026-01-02T10:00:00Z",featured:true,vodId:null,vodOffset:null}],nextCursor:null});
        return respond({items:[{id:"234",title:"<img src=x onerror=alert(1)>",type:"archive",viewCount:4,durationSeconds:120,createdAt:"2026-01-01T10:00:00Z",thumbnailUrl:"https://evil.test/image"}],nextCursor:"next"});
      }
      if(url.pathname==="/api/integrations/twitch/insights")return respond({videos:{items:[]},clips:{items:[]},live:{status:"not_listed"}});
      if(url.pathname==="/api/integrations/twitch/account-tools"){
        window.__tools.push(url.search);
        if(url.searchParams.get("kind")==="markers")return respond({items:[{id:"mark",videoId:"234",positionSeconds:42,description:"<img src=x onerror=alert(1)> marker",createdAt:"2026-01-01T10:00:00Z"}],nextCursor:null});
        if(url.searchParams.get("kind")==="clip-download-batch")return respond({items:[{clipId:"ClipSlug",landscapeDownloadUrl:"https://production.assets.clips.twitchcdn.net/clip.mp4?sig=temporary",portraitDownloadUrl:"https://evil.test/signed-secret"}],nextCursor:null});
        return respond({items:[],nextCursor:null});
      }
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
  await tools.getByRole("button",{name:"Lekérdezés",exact:true}).click();
  await tools.getByText("Jelölő · 00:00:42",{exact:true}).waitFor();
  assert.equal(await tools.getByRole("link",{name:"VOD megnyitása a jelölőnél"}).getAttribute("href"),"https://www.twitch.tv/videos/234?t=42s");
  assert.equal(await tools.locator("img").count(),0);
  await tools.getByRole("button",{name:"VOD-klip előkészítése a jelölőből"}).click();
  await tools.getByText(/A VOD és jelölő előkészítve/u).waitFor();
  assert.equal(await page.getByLabel("VOD-klip végpontja másodpercben").inputValue(),"57");
  assert.equal(await page.getByRole("spinbutton",{name:"VOD-klip hossza másodpercben",exact:true}).inputValue(),"30");
  assert.equal(await page.evaluate(()=>window.__writes.length),0);
  await section.getByRole("button",{name:"Következő oldal"}).click();
  await section.getByText("Nincs találat a kiválasztott szűrőkkel.").waitFor();
  await section.getByLabel("Tartalomtípus").selectOption("clips");
  await section.getByRole("button",{name:"7 nap",exact:true}).click();
  await section.getByLabel("Klipek kiemelése").selectOption("true");
  await section.getByRole("button",{name:"Tartalmak betöltése"}).click();
  await section.getByText("Kiemelt klip",{exact:true}).first().waitFor();
  await section.getByRole("button",{name:"Klipletöltés előkészítése"}).first().click();
  assert.equal(await tools.getByRole("combobox").inputValue(),"clip-download");assert.equal(await tools.getByRole("textbox").inputValue(),"ClipSlug");
  assert.equal(await section.getByRole("link",{name:"Eredeti VOD megnyitása"}).getAttribute("href"),"https://www.twitch.tv/videos/234?t=12s");
  assert.match((await page.evaluate(()=>window.__library)).at(-1),/featured=true&start=.*&end=/);
  await section.getByRole("checkbox",{name:"Klip kijelölése letöltéshez: ClipSlug"}).check();
  await section.getByRole("checkbox",{name:"Klip kijelölése letöltéshez: SecondClip"}).check();
  await section.getByRole("button",{name:"Kijelölt klipek letöltésének előkészítése (2/10)"}).click();
  assert.equal(await tools.getByRole("combobox").inputValue(),"clip-download-batch");
  assert.equal(await tools.getByRole("textbox").inputValue(),"ClipSlug,SecondClip");
  assert.equal(await page.evaluate(()=>window.__tools.length),1);
  await tools.getByRole("button",{name:"Lekérdezés",exact:true}).click();
  await tools.getByText(/1\/2 klip elérhető/u).waitFor();
  assert.equal(await tools.getByRole("link",{name:"Fekvő változat letöltése"}).getAttribute("referrerpolicy"),"no-referrer");
  assert.equal(await tools.getByRole("link",{name:"Álló változat letöltése"}).count(),0);
  assert.doesNotMatch(await tools.innerText(),/signed-secret|sig=temporary/u);
  assert.equal(await page.evaluate(()=>window.__tools.length),2);assert.equal(await page.evaluate(()=>window.__writes.length),0);
  const query=tools.getByRole("textbox");
  await query.fill("ClipSlug,ClipSlug");
  await tools.getByRole("button",{name:"Lekérdezés",exact:true}).click();
  await tools.getByText(/Adj meg 1–10 különböző érvényes/u).waitFor();
  assert.equal(await tools.getByRole("link",{name:"Fekvő változat letöltése"}).count(),0);
  assert.equal(await page.evaluate(()=>window.__tools.length),2);
});

test("live directory offers scope-free explicit category lookup, filtered pages, and safe public links",async t=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox"]});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:375,height:812}});
  const html=(await readFile(resolve(root,"admin-integrations.html"),"utf8")).replace(/<script[^>]*admin-integrations\.js[^>]*><\/script>/u,"").replace(/<link rel="stylesheet"[^>]*>/gu,"");
  const calls=[];
  await page.route("https://live-directory.test/**",r=>{
    const url=new URL(r.request().url());
    if(url.pathname==="/api/integrations")return r.fulfill({json:{ok:true,data:{schemaReady:true,providers:[{provider:"twitch",configured:true,connection:{connected:true,status:"connected",account:{id:"123",name:"Test Channel"},scopes:[],accessTokenExpiresAt:"2099-01-01"}}]}}});
    if(url.pathname==="/api/integrations/twitch/categories"){
      calls.push({type:"category",method:r.request().method(),params:Object.fromEntries(url.searchParams)});
      return r.fulfill({json:{ok:true,data:{broadcasterId:"123",items:[{id:"509658",name:"Just Chatting"}]}}});
    }
    if(url.pathname==="/api/integrations/twitch/discovery"&&url.searchParams.get("kind")==="live-directory"){
      calls.push({type:"streams",method:r.request().method(),params:Object.fromEntries(url.searchParams)});
      if(url.searchParams.has("after"))return r.fulfill({json:{ok:true,data:{items:[],nextCursor:null}}});
      return r.fulfill({json:{ok:true,data:{items:[{id:"42",userId:"7",login:"first",name:"<img src=x onerror=alert(1)>",gameId:"509658",gameName:"Just Chatting",title:"Live show",viewerCount:125,language:"hu",tags:["Élő magyar adás"],startedAt:"2026-12-01T10:00:00Z"}],nextCursor:"next/opaque=="}}});
    }
    if(url.pathname.startsWith("/api/"))return r.fulfill({status:404,json:{ok:false,error:{code:"NOT_FOUND"}}});
    return r.fulfill({status:200,contentType:"text/html",body:html});
  });
  await page.goto("https://live-directory.test/admin/twitch#twitch-content");await page.addStyleTag({path:resolve(root,"admin-integrations.css")});await page.addScriptTag({path:resolve(root,"admin-integrations.js")});
  const section=page.locator(".twitch-live-directory");
  const submit=section.getByRole("button",{name:"Élő adások lekérdezése"});
  await section.getByRole("heading",{name:"Élő adások böngészése"}).waitFor();
  assert.ok(await submit.isEnabled());assert.deepEqual(calls,[]);
  await section.getByLabel("Kategória neve").fill("Just Chatting");
  await section.getByRole("button",{name:"Kategóriák keresése"}).click();
  await section.getByRole("button",{name:"Just Chatting · 509658 hozzáadása"}).click();
  const game=section.getByLabel("Játék / kategória ID-k (vesszővel)",{exact:true});
  assert.equal(await game.inputValue(),"509658");
  assert.deepEqual(calls,[{type:"category",method:"GET",params:{q:"Just Chatting"}}]);
  const login=section.getByLabel("Csatornanevek (vesszővel elválasztva)",{exact:true});
  await login.fill("first,@First");assert.ok(await submit.isDisabled());
  await login.fill("first, @Second");
  await section.getByLabel("Adás nyelve (kétbetűs kód, vagy other; vesszővel)",{exact:true}).fill("HU, EN");
  await section.getByLabel("Oldalméret (1–100)").fill("0");assert.ok(await submit.isDisabled());
  await section.getByLabel("Oldalméret (1–100)").fill("100");assert.ok(await submit.isEnabled());
  await submit.click();
  await section.getByText("<img src=x onerror=alert(1)> · @first",{exact:true}).waitFor();assert.equal(await section.locator("img").count(),0);
  assert.equal(await section.getByRole("link",{name:"Csatorna megnyitása Twitch-en"}).getAttribute("href"),"https://www.twitch.tv/first");
  const params={kind:"live-directory",first:"100",type:"live",logins:"first,second",gameIds:"509658",languages:"hu,en"};
  assert.deepEqual(calls[1],{type:"streams",method:"GET",params});
  await section.getByRole("button",{name:"Következő lap"}).click();
  await section.getByText("Nincs találat a Twitch aktuális válaszában.",{exact:true}).waitFor();
  assert.deepEqual(calls[2],{type:"streams",method:"GET",params:{...params,after:"next/opaque=="}});
  await section.getByRole("button",{name:"Előző lap újralekérése"}).click();
  await section.getByText("<img src=x onerror=alert(1)> · @first",{exact:true}).waitFor();
  assert.deepEqual(calls[3],{type:"streams",method:"GET",params});
  await game.fill("10");
  assert.equal(await section.locator(".extra-twitch-record").count(),0);
  assert.equal(await section.getByRole("button",{name:"Következő lap"}).isVisible(),false);
  assert.equal(calls.length,4);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
});

test("chat catalog uses exact target, local filters/pages, opt-in safe assets, and scoped personal pagination",async t=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox"]});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:375,height:812}});
  const html=(await readFile(resolve(root,"admin-integrations.html"),"utf8")).replace(/<script[^>]*admin-integrations\.js[^>]*><\/script>/u,"").replace(/<link rel="stylesheet"[^>]*>/gu,"");
  let scopes=[],calls=[];
  await page.route("https://static-cdn.jtvnw.net/**",r=>r.fulfill({status:200,contentType:"image/png",body:""}));
  await page.route("https://chat-catalog.test/**",r=>{
    const url=new URL(r.request().url()),kind=url.searchParams.get("kind"),resource=url.searchParams.get("resource");
    if(url.pathname==="/api/integrations")return r.fulfill({json:{ok:true,data:{schemaReady:true,providers:[{provider:"twitch",configured:true,connection:{connected:true,status:"connected",account:{id:"123",name:"Test Channel"},scopes,accessTokenExpiresAt:"2099-01-01"}}]}}});
    if(url.pathname==="/api/integrations/twitch/discovery"){
      calls.push({method:r.request().method(),params:Object.fromEntries(url.searchParams)});
      if(kind==="users"||kind==="users-by-id")return r.fulfill({json:{ok:true,data:{items:[{id:"77",login:"target",name:"Target"}]}}});
      if(kind==="chat-catalog"){
        const base={kind:"emote",emoteType:"subscriptions",emoteSetId:"2",ownerId:"77",formats:["static","animated"],themes:["dark","light"],scales:["1.0","2.0","3.0"],imageUrl:"https://evil.example/unsafe"};
        const items=resource==="channel-emotes"?Array.from({length:30},(_,i)=>({...base,id:"e"+i,name:i===0?"<img src=x onerror=alert(1)>":"Emote "+i})):url.searchParams.has("after")?[]:[{...base,id:"f1",name:"Follower emote",emoteType:"follower"}];
        return r.fulfill({json:{ok:true,data:{resource,targetId:url.searchParams.get("target"),items,nextCursor:resource==="user-emotes"&&!url.searchParams.has("after")?"next/opaque==":null}}});
      }
    }
    if(url.pathname.startsWith("/api/"))return r.fulfill({status:404,json:{ok:false,error:{code:"NOT_FOUND"}}});
    return r.fulfill({status:200,contentType:"text/html",body:html});
  });
  async function load(){await page.goto("https://chat-catalog.test/admin/twitch#twitch-chat");await page.addStyleTag({path:resolve(root,"admin-integrations.css")});await page.addScriptTag({path:resolve(root,"admin-integrations.js")});}
  const section=page.locator(".twitch-chat-assets"),submit=section.getByRole("button",{name:"Katalógus betöltése"}),select=section.getByLabel("Katalógus",{exact:true});
  await load();await section.getByRole("heading",{name:"Twitch emote-, jelvény- és chatszínkatalógus"}).waitFor();
  assert.deepEqual(calls,[]);assert.ok(await submit.isEnabled());
  const target=section.getByLabel("Célcsatorna @felhasználóneve vagy Twitch ID-ja (opcionális)",{exact:true});
  await target.fill("@Target");assert.ok(await submit.isDisabled());
  await section.getByRole("button",{name:"Célcsatorna azonosítása"}).click();
  await section.getByText("Azonosított csatorna: Target · @target · 77",{exact:true}).waitFor();
  await submit.click();
  await section.getByText("<img src=x onerror=alert(1)>",{exact:true}).waitFor();
  assert.equal(await section.locator("img").count(),0);
  assert.equal(await section.locator(".extra-twitch-record").count(),24);
  await section.getByRole("button",{name:"Következő megjelenítési lap"}).click();assert.equal(await section.locator(".extra-twitch-record").count(),6);
  await section.getByLabel("Keresés a lekért oldalon").fill("Emote 29");assert.equal(await section.locator(".extra-twitch-record").count(),1);
  await section.getByLabel("Kép-előnézet (Twitch CDN)").check();
  await section.getByLabel("Képformátum",{exact:true}).selectOption("animated");
  await section.getByLabel("Kép háttér",{exact:true}).selectOption("light");
  await section.getByLabel("Képméret",{exact:true}).selectOption("3.0");
  assert.equal(await section.locator("img").count(),1);
  assert.equal(await section.locator("img").getAttribute("src"),"https://static-cdn.jtvnw.net/emoticons/v2/e29/animated/light/3.0");
  assert.equal(await section.locator("img").getAttribute("referrerpolicy"),"no-referrer");
  assert.deepEqual(calls,[{method:"GET",params:{kind:"users",query:"target"}},{method:"GET",params:{kind:"chat-catalog",resource:"channel-emotes",target:"77"}}]);
  await select.selectOption("user-emotes");assert.ok(await submit.isDisabled());
  assert.match(await section.getByRole("link",{name:"Saját emote-ok olvasási engedélye"}).getAttribute("href"),/permission=chat&task=user-emotes-catalog/);
  assert.equal(await section.locator(".extra-twitch-record").count(),0);
  scopes=["user:read:emotes"];await load();await select.selectOption("user-emotes");
  await target.fill("77");await section.getByRole("button",{name:"Célcsatorna azonosítása"}).click();await submit.click();
  await section.getByText("Follower emote",{exact:true}).waitFor();
  await section.getByRole("button",{name:"Következő Twitch-oldal"}).click();
  await section.getByText("Nincs találat a lekért Twitch-oldalon.",{exact:true}).waitFor();
  assert.deepEqual(calls.slice(2),[{method:"GET",params:{kind:"users-by-id",query:"77"}},{method:"GET",params:{kind:"chat-catalog",resource:"user-emotes",target:"77"}},{method:"GET",params:{kind:"chat-catalog",resource:"user-emotes",target:"77",after:"next/opaque=="}}]);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
});

test("public catalog exposes native resource filters and safe team member pagination without background provider calls",async t=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox"]});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:375,height:812}});
  const html=(await readFile(resolve(root,"admin-integrations.html"),"utf8")).replace(/<script[^>]*admin-integrations\.js[^>]*><\/script>/u,"").replace(/<link rel="stylesheet"[^>]*>/gu,"");
  await page.route("https://catalog.test/**",r=>r.fulfill({status:200,contentType:"text/html",body:html}));
  await page.route("https://static-cdn.jtvnw.net/**",r=>r.fulfill({status:200,contentType:"image/png",body:""}));
  await page.goto("https://catalog.test/admin/twitch");
  await page.evaluate(()=>{
    window.__catalog=[];window.__writes=[];
    const respond=data=>Response.json({ok:true,data});
    window.fetch=async (input,init={})=>{
      const u=new URL(typeof input==="string"?input:input.url,location.origin);
      if(init.method==="POST")window.__writes.push(u.pathname);
      if(u.pathname==="/api/integrations")return respond({schemaReady:true,providers:[{provider:"twitch",configured:true,requestedScopes:[],connection:{connected:true,status:"connected",account:{id:"123",name:"Test Channel"},scopes:[],accessTokenExpiresAt:new Date(Date.now()+3600000).toISOString()}}]});
      if(u.pathname==="/api/integrations/twitch/discovery"&&u.searchParams.get("kind")==="public-catalog"){
        window.__catalog.push(Object.fromEntries(u.searchParams));const resource=u.searchParams.get("resource");
        if(resource==="team")return respond({resource,items:[{id:"10",teamName:"team",displayName:"Safe Team",memberCount:25,imageUrl:"https://static-cdn.jtvnw.net/team.png"},...Array.from({length:25},(_,i)=>({id:String(i+1),name:"Member "+(i+1),login:"member"+(i+1),teamName:"team"}))],nextCursor:null});
        if(resource==="search-channels")return respond({resource,items:[{id:"17",name:u.searchParams.has("after")?"Page Two":"<script>safe text</script>",live:true,imageUrl:"https://evil.test/image"}],nextCursor:u.searchParams.has("after")?null:"next/="});
        return respond({resource,items:[{id:"14",name:"Example"}],nextCursor:null});
      }
      if(u.pathname==="/api/integrations/twitch/insights")return respond({videos:{items:[]},clips:{items:[]},live:{status:"not_listed"}});
      return Response.json({ok:false,error:{code:"NOT_FOUND"}},{status:404});
    };
  });
  await page.addScriptTag({path:resolve(root,"admin-integrations.js")});
  await page.getByRole("tab",{name:"Tartalmak és analitika"}).click();
  const section=page.locator(".twitch-public-catalog");await section.getByRole("heading").waitFor();
  assert.equal(await page.evaluate(()=>window.__catalog.length),0);
  await section.getByLabel("Katalógus",{exact:true}).selectOption("games");
  await section.getByLabel("Twitch ID-k vesszővel elválasztva (max. 100)").fill("14, 15");
  await section.getByLabel("IGDB játékazonosítók vesszővel elválasztva").fill("987");
  await section.getByLabel("Pontos játék- vagy kategórianevek (soronként egy)").fill("Name, comma\nOther");
  await section.getByRole("button",{name:"Katalógus betöltése"}).click();await section.getByText("Example",{exact:true}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.__catalog[0]),{kind:"public-catalog",resource:"games",ids:"14, 15",igdbIds:"987",names:"Name, comma\nOther"});
  await section.getByLabel("Katalógus",{exact:true}).selectOption("team");
  await section.getByLabel("Csapat URL-neve (a csapatazonosító helyett)").fill("team");
  await section.getByRole("button",{name:"Katalógus betöltése"}).click();await section.getByText("Safe Team",{exact:true}).waitFor();
  assert.equal(await section.locator("article").count(),20);assert.equal(await section.locator("img").count(),0);
  await section.getByLabel("Képek betöltése a Twitch CDN-ről").check();assert.equal(await section.locator("img").count(),1);
  await section.getByRole("button",{name:"További találatok"}).click();await section.getByText("Member 25",{exact:true}).waitFor();assert.equal(await page.evaluate(()=>window.__catalog.length),2);
  await section.getByLabel("Katalógus",{exact:true}).selectOption("search-channels");
  await section.getByLabel("Keresőkifejezés").fill("game & #");await section.getByLabel("Csak élő csatornák").check();await section.getByLabel("Találatok száma Twitch-oldalanként (1–100)").fill("5");
  await section.getByRole("button",{name:"Katalógus betöltése"}).click();await section.getByText("<script>safe text</script>",{exact:true}).waitFor();assert.equal(await section.locator("script,img").count(),0);
  await section.getByRole("button",{name:"Következő Twitch-oldal"}).click();await section.getByText("Page Two",{exact:true}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.__catalog[3]),{kind:"public-catalog",resource:"search-channels",query:"game & #",first:"5",liveOnly:"true",after:"next/="});assert.equal(await page.evaluate(()=>window.__writes.length),0);
  await section.getByLabel("Katalógus",{exact:true}).selectOption("users");
  await section.getByLabel("Twitch ID-k vesszővel elválasztva (max. 100)").fill("71");
  await section.getByLabel("Twitch loginnevek vesszővel elválasztva").fill("sanci9517, twitch");
  await section.getByRole("button",{name:"Katalógus betöltése"}).click();await section.getByText("Example",{exact:true}).waitFor();
  assert.deepEqual(await page.evaluate(()=>window.__catalog[4]),{kind:"public-catalog",resource:"users",ids:"71",logins:"sanci9517, twitch"});
  assert.equal(await page.evaluate(()=>window.__writes.length),0);
});

test("partial native EventSub list displays observations but blocks all mutations",async t=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox"]});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:375,height:812}});
  const html=(await readFile(resolve(root,"admin-integrations.html"),"utf8")).replace(/<script[^>]*admin-integrations\.js[^>]*><\/script>/u,"").replace(/<link rel="stylesheet"[^>]*>/gu,"");
  await page.route("https://eventsub-partial.test/**",r=>r.fulfill({status:200,contentType:"text/html",body:html}));
  await page.goto("https://eventsub-partial.test/admin/twitch");
  await page.evaluate(()=>{
    window.__writes=0;
    const respond=data=>Response.json({ok:true,data});
    window.fetch=async (input,init={})=>{
      const u=new URL(typeof input==="string"?input:input.url,location.origin);
      if(init.method==="POST"||init.method==="DELETE")window.__writes++;
      if(u.pathname==="/api/integrations")return respond({schemaReady:true,providers:[{provider:"twitch",configured:true,requestedScopes:[],connection:{connected:true,status:"connected",account:{id:"123",name:"Test Channel"},scopes:[],accessTokenExpiresAt:new Date(Date.now()+3600000).toISOString()}}]});
      if(u.pathname==="/api/integrations/twitch/eventsub")return respond({transportScope:"app_webhook_conduit",total:1,totalCost:1,blockedByOtherCallbackTypes:[],truncated:true,webhookConfigured:true,supportedTypes:["stream.online","stream.offline","channel.update"],historyCorrelated:false,historyScope:"stored_site_channel_receipts",historyLimit:50,events:[],subscriptions:[{id:"evt-id",type:"stream.online",version:"1",status:"webhook_callback_verification_pending",transportMethod:"webhook",managedByThisSite:true,createdAt:"2026-01-01T10:00:00.000Z",cost:1,batchingEnabled:false}]});
      return Response.json({ok:false,error:{code:"NOT_FOUND"}},{status:404});
    };
  });
  await page.addScriptTag({path:resolve(root,"assets/admin-native-eventsub-review.js")});
  await page.addScriptTag({path:resolve(root,"admin-integrations.js")});
  await page.getByRole("tab",{name:"Overlay és események"}).click();
  const section=page.locator(".twitch-eventsub");
  await section.getByText(/A módosítás részleges listából nem engedélyezett/u).waitFor();
  assert.match(await section.locator(".native-eventsub-review").first().innerText(),/Részleges előfizetéslista/);
  assert.equal(await section.locator(".eventsub-entry").count(),1);
  assert.match(await section.locator(".eventsub-entry").innerText(),/webhook_callback_verification_pending/);
  assert.equal(await section.locator(".eventsub-controls button:disabled").count(),3);
  const stop=section.getByRole("button",{name:"stream.online webhook leállítása"});
  assert.equal(await stop.isDisabled(),true);
  await stop.evaluate(b=>b.dispatchEvent(new MouseEvent("click",{bubbles:true})));
  assert.equal(await page.evaluate(()=>window.__writes),0);
});

test("public media finder resolves category names, filters or exact IDs, safely previews and paginates without writes",async t=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox"]});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:375,height:812}});
  const html=(await readFile(resolve(root,"admin-integrations.html"),"utf8")).replace(/<script[^>]*admin-integrations\.js[^>]*><\/script>/u,"").replace(/<link rel="stylesheet"[^>]*>/gu,"");
  await page.route("https://public-media.test/**",r=>r.fulfill({status:200,contentType:"text/html",body:html}));
  await page.route("https://clips-media-assets.twitch.tv/**",r=>r.fulfill({status:200,contentType:"image/png",body:""}));
  await page.goto("https://public-media.test/admin/twitch");
  await page.evaluate(()=>{
    window.__mediaCalls=[];window.__mediaWrites=[];
    const respond=data=>Response.json({ok:true,data});
    window.fetch=async (input,init={})=>{
      const url=new URL(typeof input==="string"?input:input.url,location.origin);
      if(init.method==="POST")window.__mediaWrites.push(url.pathname);
      if(url.pathname==="/api/integrations")return respond({schemaReady:true,providers:[{provider:"twitch",configured:true,requestedScopes:[],connection:{connected:true,status:"connected",account:{id:"123",name:"Test Channel"},scopes:[],accessTokenExpiresAt:"2099-01-01"}}]});
      if(url.pathname==="/api/integrations/twitch/discovery"){
        const p=Object.fromEntries(url.searchParams);window.__mediaCalls.push(p);
        if(p.kind==="public-catalog")return respond({resource:p.resource,items:[{id:"509658",name:"Just Chatting"}],nextCursor:null});
        if(p.kind==="public-media"){
          const common={targetKind:p.targetKind,resource:p.resource,target:p.target||null};
          if(p.after)return respond({...common,items:[],nextCursor:null});
          const row={broadcasterId:"987",broadcasterName:"Public Channel",language:"hu",title:"<img src=x onerror=alert(1)>",viewCount:12,durationSeconds:30,createdAt:"2026-01-01T10:00:00.000Z"};
          if(p.resource==="clips")return respond({...common,items:[{...row,id:"ClipSlug",featured:false,gameId:"509658",thumbnailUrl:"https://clips-media-assets.twitch.tv/clip.png",vodId:"456",vodOffset:42},{...row,id:"OtherSlug",title:"Other clip",featured:false,gameId:"509658",thumbnailUrl:"https://evil.test/image"}],nextCursor:"next/opaque=="});
          return respond({...common,items:[{...row,id:"123",type:"archive",thumbnailUrl:null}],nextCursor:null});
        }
      }
      if(url.pathname==="/api/integrations/twitch/insights")return respond({videos:{items:[]},clips:{items:[]},live:{status:"not_listed"}});
      return Response.json({ok:false,error:{code:"NOT_FOUND"}},{status:404});
    };
  });
  await page.addStyleTag({path:resolve(root,"admin-integrations.css")});await page.addScriptTag({path:resolve(root,"admin-integrations.js")});
  await page.getByRole("tab",{name:"Tartalmak és analitika"}).click();
  const section=page.locator(".twitch-public-media"),submit=section.getByRole("button",{name:"Nyilvános tartalom betöltése"});
  await section.getByRole("heading",{name:"Nyilvános Twitch-videók és klipek"}).waitFor();
  assert.ok(await submit.isDisabled());assert.deepEqual(await page.evaluate(()=>window.__mediaCalls),[]);
  assert.equal(await section.getByRole("button",{name:"Következő 20 találat"}).isVisible(),false);
  await section.getByLabel("Nyilvános tartalom típusa").selectOption("clips");
  await section.getByLabel("Keresés módja").selectOption("game");
  await section.getByLabel("Csatornanév (@login) vagy kategórianév").fill("Just Chatting");
  await section.getByRole("button",{name:"Twitch-azonosító keresése"}).click();
  await section.getByRole("button",{name:"Just Chatting (ID: 509658)"}).click();
  assert.equal(await section.getByLabel("Pontos Twitch csatorna- vagy kategóriaazonosító").inputValue(),"509658");
  await section.getByLabel("Nyilvános klipek kiemelése").selectOption("false");
  await section.getByLabel("Nyilvános klip kezdődátuma (UTC)").fill("2026-01-01");assert.ok(await submit.isDisabled());
  await section.getByLabel("Nyilvános klip záródátuma (UTC)").fill("2026-01-03");
  await section.getByLabel("Twitch-oldal találatai (1–100)").fill("100");await submit.click();
  await section.getByText("<img src=x onerror=alert(1)>",{exact:true}).waitFor();assert.equal(await section.locator("img").count(),0);
  assert.equal(await section.getByRole("link",{name:"Nyilvános tartalom megnyitása Twitchen"}).first().getAttribute("href"),"https://clips.twitch.tv/ClipSlug");
  assert.equal(await section.getByRole("link",{name:"Eredeti nyilvános VOD"}).getAttribute("href"),"https://www.twitch.tv/videos/456?t=42s");
  await section.getByLabel("Képek betöltése a Twitch CDN-ről").check();
  assert.equal(await section.locator("img").count(),1);assert.equal(await section.locator("img").getAttribute("referrerpolicy"),"no-referrer");
  await section.getByRole("button",{name:"Következő Twitch-oldal"}).click();
  await section.getByText("Nincs találat a megadott szűrőkkel.",{exact:true}).waitFor();
  await section.getByRole("button",{name:"Előző Twitch-oldal"}).click();await section.getByText("Other clip",{exact:true}).waitFor();
  const params={kind:"public-media",resource:"clips",targetKind:"game",target:"509658",first:"100",featured:"false",start:"2026-01-01",end:"2026-01-03"};
  assert.deepEqual(await page.evaluate(()=>window.__mediaCalls),[{kind:"public-catalog",resource:"search-categories",query:"Just Chatting",first:"20"},params,{...params,after:"next/opaque=="},params]);
  await section.getByLabel("Nyilvános tartalom típusa").selectOption("videos");
  await section.getByLabel("Keresés módja").selectOption("ids");
  const ids=section.getByLabel("Pontos tartalomazonosítók, vesszővel vagy új sorral (max. 100)");
  await ids.fill("123, 123");assert.ok(await submit.isDisabled());
  assert.equal(await section.getByLabel("Nyilvános videótípus").isVisible(),false);
  await ids.fill("123\n456");await submit.click();await section.getByText(/1\/2 elérhető nyilvános tartalom/u).waitFor();
  assert.deepEqual((await page.evaluate(()=>window.__mediaCalls)).at(-1),{kind:"public-media",resource:"videos",targetKind:"ids",ids:"123,456"});
  assert.equal(await section.getByRole("button",{name:"Következő Twitch-oldal"}).isVisible(),false);
  assert.equal(await section.getByRole("link",{name:"Nyilvános tartalom megnyitása Twitchen"}).getAttribute("href"),"https://www.twitch.tv/videos/123");
  assert.deepEqual(await page.evaluate(()=>window.__mediaWrites),[]);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
});
