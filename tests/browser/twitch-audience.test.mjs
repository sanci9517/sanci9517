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

test("Bits leaderboard is scope-aware, provider-date bounded, on-demand, and supports all reporting filters",async t=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox"]});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:375,height:812}});
  const html=(await readFile(resolve(root,"admin-integrations.html"),"utf8")).replace(/<script[^>]*admin-integrations\.js[^>]*><\/script>/u,"").replace(/<link rel="stylesheet"[^>]*>/gu,"");
  let scopes=[],requests=[];
  await page.route("https://leaderboard.test/**",r=>{
    const url=new URL(r.request().url());
    if(url.pathname==="/api/integrations")return r.fulfill({json:{ok:true,data:{schemaReady:true,providers:[{provider:"twitch",configured:true,connection:{connected:true,status:"connected",account:{id:"123",name:"Test Channel"},scopes,accessTokenExpiresAt:"2099-01-01"}}]}}});
    if(url.pathname==="/api/integrations/twitch/discovery"){
      requests.push({method:r.request().method(),params:Object.fromEntries(url.searchParams)});
      const period=url.searchParams.get("period");
      if(period==="all")return r.fulfill({json:{ok:true,data:{items:[],nextCursor:null,leaderboard:{period:"all",windowStart:null,windowEnd:null,returnedCount:0}}}});
      return r.fulfill({json:{ok:true,data:{items:[{rank:80,score:1234,name:"<img src=x onerror=alert(1)>",login:"target_user"}],nextCursor:null,leaderboard:{period,windowStart:"2026-11-30T08:00:00.000Z",windowEnd:"2026-12-07T08:00:00.000Z",returnedCount:1}}}});
    }
    if(url.pathname.startsWith("/api/"))return r.fulfill({status:404,json:{ok:false,error:{code:"NOT_FOUND"}}});
    return r.fulfill({status:200,contentType:"text/html",body:html});
  });
  async function load(){await page.goto("https://leaderboard.test/admin/twitch#twitch-community");await page.addStyleTag({path:resolve(root,"admin-integrations.css")});await page.addScriptTag({path:resolve(root,"admin-integrations.js")});}
  const section=page.locator(".twitch-bits-leaderboard");
  const submit=section.getByRole("button",{name:"Bits toplista betöltése"});
  await load();
  await section.getByRole("heading",{name:"Bits toplista"}).waitFor();
  assert.ok(await submit.isDisabled());
  assert.match(await section.getByRole("link",{name:"Bits olvasási engedély megadása"}).getAttribute("href"),/permission=insights&task=bits-leaderboard/);
  assert.deepEqual(requests,[]);
  scopes=["bits:read"];
  await load();
  await section.getByRole("heading",{name:"Bits toplista"}).waitFor();
  assert.ok(await submit.isEnabled());
  assert.equal(await section.getByRole("link",{name:"Bits olvasási engedély megadása"}).count(),0);
  assert.equal(await section.getByLabel("Az időszak egy napja (Twitch PST)").isVisible(),false);
  await section.getByLabel("Időszak",{exact:true}).selectOption("week");
  assert.ok(await submit.isDisabled());
  await section.getByLabel("Az időszak egy napja (Twitch PST)").fill("2026-11-30");
  await section.getByLabel("Megjelenítendő helyezések (1–100)").fill("101");
  assert.ok(await submit.isDisabled());
  await section.getByLabel("Megjelenítendő helyezések (1–100)").fill("100");
  const user=section.getByLabel("Twitch felhasználó ID-ja (opcionális)");
  await user.fill("wrong");assert.ok(await submit.isDisabled());await user.fill("42");
  assert.ok(await submit.isEnabled());assert.deepEqual(requests,[]);
  await submit.click();
  await section.getByText("80. <img src=x onerror=alert(1)>",{exact:true}).waitFor();
  assert.equal(await section.locator("img").count(),0);
  await section.getByText(/Twitch riportablak \(UTC\)/).waitFor();
  await section.getByText("Megjelenített helyezések: 1.",{exact:true}).waitFor();
  assert.deepEqual(requests,[{method:"GET",params:{kind:"bits-leaderboard",period:"week",count:"100",start:"2026-11-30",userId:"42"}}]);
  await section.getByLabel("Időszak",{exact:true}).selectOption("all");
  assert.equal(await section.locator(".extra-twitch-record").count(),0);
  assert.equal(await section.getByLabel("Az időszak egy napja (Twitch PST)").isVisible(),false);
  await user.fill("");await submit.click();
  await section.getByText("A Twitch nem adott vissza rangsorolt támogatót ehhez a szűrőhöz.",{exact:true}).waitFor();
  assert.deepEqual(requests[1],{method:"GET",params:{kind:"bits-leaderboard",period:"all",count:"100"}});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
});

test("subscriber batch validates input, sends one opt-in read, reports partial results without a global count",async t=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox"]});t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:375,height:812}});
  const html=(await readFile(resolve(root,"admin-integrations.html"),"utf8")).replace(/<script[^>]*admin-integrations\.js[^>]*><\/script>/u,"").replace(/<link rel="stylesheet"[^>]*>/gu,"");
  let calls=[];
  await page.route("https://subscriber.test/**",r=>{
    const url=new URL(r.request().url());
    if(url.pathname==="/api/integrations")return r.fulfill({json:{ok:true,data:{schemaReady:true,providers:[{provider:"twitch",configured:true,connection:{connected:true,status:"connected",account:{id:"123",name:"Test Channel"},scopes:["channel:read:subscriptions"],accessTokenExpiresAt:"2099-01-01"}}]}}});
    if(url.pathname==="/api/integrations/twitch/audience"){calls.push({method:r.request().method(),params:Object.fromEntries(url.searchParams)});return r.fulfill({json:{ok:true,data:{items:[{userName:"<img src=x onerror=alert(1)>",userLogin:"test_user",userId:"234",tier:2,isGift:false,isFreeTrial:true}],total:null,points:null,nextCursor:null}}});}
    if(url.pathname.startsWith("/api/"))return r.fulfill({status:404,json:{ok:false,error:{code:"NOT_FOUND"}}});
    return r.fulfill({status:200,contentType:"text/html",body:html});
  });
  await page.goto("https://subscriber.test/admin/twitch#twitch-community");await page.addStyleTag({path:resolve(root,"admin-integrations.css")});await page.addScriptTag({path:resolve(root,"admin-integrations.js")});
  const section=page.locator(".twitch-audience"),viewer=section.getByLabel("Twitch felhasználó ID (opcionális)"),submit=section.getByRole("button",{name:"Közönség betöltése"});
  await section.getByRole("heading",{name:"Követők és feliratkozók"}).waitFor();
  assert.equal(await section.getByLabel("Közönség típusa").inputValue(),"subscribers");assert.deepEqual(calls,[]);
  await viewer.fill("234,234");assert.ok(await submit.isDisabled());
  await viewer.fill(Array.from({length:101},(_,i)=>String(i+1)).join(","));assert.ok(await submit.isDisabled());
  await viewer.fill("234, 345");assert.ok(await submit.isEnabled());await submit.click();
  await section.getByText(/1\/2 feliratkozó megtalálható/u).waitFor();
  assert.equal(await section.locator("img").count(),0);
  assert.equal(await section.getByRole("button",{name:"Következő oldal"}).isVisible(),false);
  assert.doesNotMatch(await section.innerText(),/Feliratkozók összesen|Feliratkozói pontok/);
  assert.match(await section.innerText(),/Ingyenes próbaidőszak aktív/);
  assert.deepEqual(calls,[{method:"GET",params:{kind:"subscribers",query:"234,345"}}]);
  await section.getByLabel("Közönség típusa").selectOption("followers");
  await viewer.fill("123,456");assert.ok(await submit.isDisabled());
  assert.equal(await section.locator(".extra-twitch-record").count(),0);
});

test('own subscription trial read uses exact selected channel and never infers payment from missing legacy field',async t=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH||"/usr/bin/chromium",args:["--no-sandbox"]});t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:375,height:812}});
 const html=(await readFile(resolve(root,"admin-integrations.html"),"utf8")).replace(/<script[^>]*admin-integrations\.js[^>]*><\/script>/u,"").replace(/<link rel="stylesheet"[^>]*>/gu,"");
 let calls=[],trial=true;
 await page.route("https://trial.test/**",r=>{
  const url=new URL(r.request().url());
  if(url.pathname==="/api/integrations")return r.fulfill({json:{ok:true,data:{schemaReady:true,providers:[{provider:"twitch",configured:true,connection:{connected:true,status:"connected",account:{id:"123",name:"Test Channel"},scopes:["user:read:subscriptions"],accessTokenExpiresAt:"2099-01-01"}}]}}});
  if(url.pathname==="/api/integrations/twitch/discovery"&&url.searchParams.get("kind")==="check-subscription"){calls.push({method:r.request().method(),params:Object.fromEntries(url.searchParams)});return r.fulfill({json:{ok:true,data:{items:[{subscribed:true,broadcasterId:"234",name:"<img src=x>",login:"trial_user",tier:"1000",isGift:false,...(trial===undefined?{}:{isFreeTrial:trial})}],nextCursor:null}}});}
  if(url.pathname.startsWith("/api/"))return r.fulfill({status:404,json:{ok:false,error:{code:"NOT_FOUND"}}});
  return r.fulfill({status:200,contentType:"text/html",body:html});
 });
 await page.goto("https://trial.test/admin/twitch#twitch-content");await page.addStyleTag({path:resolve(root,"admin-integrations.css")});await page.addScriptTag({path:resolve(root,"admin-integrations.js")});
 const section=page.locator(".twitch-discovery"),query=section.locator("input"),submit=section.getByRole("button",{name:"Lekérdezés",exact:true});
 await section.locator("select").selectOption("check-subscription");
 await query.fill("234");assert.deepEqual(calls,[]);await submit.click();
 await section.getByText("Ingyenes próbaidőszak aktív",{exact:true}).waitFor();assert.equal(await section.locator("img").count(),0);
 trial=false;await submit.click();await section.getByText("Nem próbaidőszak",{exact:true}).waitFor();
 trial=undefined;await submit.click();await section.getByText("Próbaidőszak: nincs adat",{exact:true}).waitFor();
 assert.equal(calls.length,3);assert.ok(calls.every(call=>call.method==="GET"&&call.params.kind==="check-subscription"&&call.params.query==="234"));
 assert.doesNotMatch(await section.innerText(),/fizetett/);
});
