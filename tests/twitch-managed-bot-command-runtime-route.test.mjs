import test from "node:test";
import assert from "node:assert/strict";
import {managedBotCommandRuntimeRoute,MANAGED_COMMAND_RUNTIME_ADMIN_PATH} from "../src/routes/admin/managed-bot-command-runtime.ts";
const site="site-default",origin="https://creator.test",path=origin+MANAGED_COMMAND_RUNTIME_ADMIN_PATH;
function setup(role="admin"){
 let reads=0;
 const DB={prepare(sql){reads++;if(sql.includes("FROM sessions"))return {bind(){return {first:async()=>({id:"admin",email:"admin@test.invalid",displayName:"Admin",role})}}};throw Error("missing review-only schema")}};
 const env={DB,TWITCH_MANAGED_BOT_SCHEMA_READY:"enabled"};
 return {env,reads:()=>reads};
}
const request=(method="GET",body,extra={},url=path)=>new Request(url,{method,headers:{Cookie:"sanci9517_session=fixture",Origin:origin,"Content-Type":"application/json",...extra},...(body===undefined?{}:{body})});
test("managed command admin rejects unresolved or unauthorized sites, installed schema gate and admin session",async()=>{
 const {env,reads}=setup();
 assert.equal((await managedBotCommandRuntimeRoute(request(),{...env,TWITCH_MANAGED_BOT_SCHEMA_READY:undefined},site)).status,404);
 assert.equal((await managedBotCommandRuntimeRoute(request(),env,"other")).status,404);
 assert.equal((await managedBotCommandRuntimeRoute(request("GET",undefined,{},path+"?site=other"),env,site)).status,404);
 assert.equal((await managedBotCommandRuntimeRoute(request("GET",undefined,{},path.replace("https:","http:")),env,site)).status,404);
 assert.equal(reads(),0);
 assert.equal((await managedBotCommandRuntimeRoute(new Request(path),env,site)).status,401);
 assert.equal((await managedBotCommandRuntimeRoute(request(),setup("editor").env,site)).status,403);
 assert.equal((await managedBotCommandRuntimeRoute(request("DELETE"),env,site)).status,405);
});
test("runtime activation and pause syntax reject forged origin, missing confirmation, wrong CAS and injected IDs before touching activation storage",async()=>{
 const {env,reads}=setup();let calls=0;const original=globalThis.fetch;globalThis.fetch=async()=>{calls++;throw Error("unexpected provider")};
 try{
  const valid='{"confirm":true,"action":"activate","expectedDraftRevision":1,"expectedActivationVersion":0}';
  for(const headers of [{Origin:"https://evil.test"},{"Sec-Fetch-Site":"cross-site"},{"Sec-Fetch-Site":"same-site"},{"Content-Type":"text/plain"}])
   assert.equal((await managedBotCommandRuntimeRoute(request("POST",valid,headers),env,site)).status,403);
  for(const invalid of ['{"confirm":false,"action":"activate","expectedDraftRevision":1,"expectedActivationVersion":0}','{"confirm":true,"action":"activate","expectedDraftRevision":0,"expectedActivationVersion":0}','{"confirm":true,"action":"activate","expectedDraftRevision":2147483648,"expectedActivationVersion":0}','{"confirm":true,"action":"activate","expectedDraftRevision":1,"expectedActivationVersion":0,"botId":"123"}','{"confirm":true,"action":"pause","expectedActivationVersion":0}','{"confirm":true,"action":"pause","expectedActivationVersion":1,"confirm":true}'," ".repeat(257)+valid]){
   const before=reads();assert.equal((await managedBotCommandRuntimeRoute(request("POST",invalid),env,site)).status,400);assert.equal(reads(),before+1);
  }
  assert.equal(calls,0);
 }finally{globalThis.fetch=original;}
});
test("confirmed action returns only redacted current status and does not send anything on missing or disabled schema",async t=>{
 const {env}=setup();let calls=0;const old=globalThis.fetch;globalThis.fetch=async()=>{calls++;throw Error("unexpected provider")};t.after(()=>globalThis.fetch=old);
 const get=await managedBotCommandRuntimeRoute(request(),env,site);assert.equal(get.status,200);assert.equal(get.headers.get("Cache-Control"),"no-store");
 const expectedKeys=["activationVersion","active","activeRevision","canActivate","code","draftRevision","eligibilityCode","issues","paused","status"];
 const value=await get.json();assert.deepEqual(Object.keys(value).sort(),expectedKeys);assert.equal(value.active,false);assert.equal(value.canActivate,false);
 const registered=await managedBotCommandRuntimeRoute(request("POST",'{"confirm":true,"action":"activate","expectedDraftRevision":1,"expectedActivationVersion":0}'),env,site);assert.equal(registered.status,409);assert.equal((await registered.json()).code,"disabled");
 const pause=await managedBotCommandRuntimeRoute(request("POST",'{"confirm":true,"action":"pause","expectedActivationVersion":1}'),env,site);assert.equal(pause.status,503);assert.equal((await pause.json()).code,"storage_unavailable");assert.equal(calls,0);
});
