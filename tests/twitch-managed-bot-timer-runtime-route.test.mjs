import test from "node:test";
import assert from "node:assert/strict";
import {managedBotTimerRuntimeRoute,MANAGED_TIMER_RUNTIME_ADMIN_PATH} from "../src/routes/admin/managed-bot-timer-runtime.ts";
const site="site-default",origin="https://creator.test",path=origin+MANAGED_TIMER_RUNTIME_ADMIN_PATH;
function setup(role="admin"){
 let reads=0;
 const DB={prepare(sql){reads++;if(sql.includes("FROM sessions"))return {bind(){return {first:async()=>({id:"admin",email:"admin@test.invalid",displayName:"Admin",role})}}};throw Error("missing review-only schema")}};
 const env={DB,TWITCH_MANAGED_BOT_SCHEMA_READY:"enabled",TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY:"enabled"};
 return {env,reads:()=>reads};
}
const request=(method="GET",body,extra={},url=path)=>new Request(url,{method,headers:{Cookie:"sanci9517_session=fixture",Origin:origin,"Content-Type":"application/json",...extra},...(body===undefined?{}:{body})});
const activation='{"confirm":true,"action":"activate","expectedDraftRevision":1,"expectedCommandActivationVersion":1,"expectedTimerActivationVersion":0}';
test("managed timer route requires exact tenant HTTPS, schema, admin and GET or POST only",async()=>{
 const {env,reads}=setup();
 assert.equal((await managedBotTimerRuntimeRoute(request(),{...env,TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY:undefined},site)).status,404);
 assert.equal((await managedBotTimerRuntimeRoute(request(),env,"other")).status,404);
 assert.equal((await managedBotTimerRuntimeRoute(request("GET",undefined,{},path+"?site=other"),env,site)).status,404);
 assert.equal((await managedBotTimerRuntimeRoute(request("GET",undefined,{},path.replace("https:","http:")),env,site)).status,404);
 assert.equal(reads(),0);
 assert.equal((await managedBotTimerRuntimeRoute(new Request(path),env,site)).status,401);
 assert.equal((await managedBotTimerRuntimeRoute(request(),setup("editor").env,site)).status,403);
 assert.equal((await managedBotTimerRuntimeRoute(request("DELETE"),env,site)).status,405);
});
test("timer activation rejects origin, wrong parent revision and duplicate or injected body fields before storage",async()=>{
 const {env,reads}=setup();let calls=0;const original=globalThis.fetch;globalThis.fetch=async()=>{calls++;throw Error("unexpected provider")};
 try{
  for(const headers of [{Origin:"https://evil.test"},{"Sec-Fetch-Site":"cross-site"},{"Sec-Fetch-Site":"same-site"},{"Content-Type":"text/plain"}])
   assert.equal((await managedBotTimerRuntimeRoute(request("POST",activation,headers),env,site)).status,403);
  for(const invalid of [activation.replace('"confirm":true','"confirm":false'),activation.replace('"expectedDraftRevision":1','"expectedDraftRevision":0'),activation.replace('"expectedCommandActivationVersion":1','"expectedCommandActivationVersion":0'),activation.replace('"expectedTimerActivationVersion":0','"expectedTimerActivationVersion":2147483648'),activation.slice(0,-1)+',"timerId":"x"}','{"confirm":true,"action":"pause","expectedTimerActivationVersion":0}','{"confirm":true,"action":"pause","expectedTimerActivationVersion":1,"confirm":true}'," ".repeat(385)+activation]){
   const before=reads();assert.equal((await managedBotTimerRuntimeRoute(request("POST",invalid),env,site)).status,400);assert.equal(reads(),before+1);
  }
  assert.equal(calls,0);
 }finally{globalThis.fetch=original;}
});
test("timer runtime with gate off or missing schema cannot enable or send",async t=>{
 const {env}=setup();let calls=0;const old=globalThis.fetch;globalThis.fetch=async()=>{calls++;throw Error("unexpected provider")};t.after(()=>globalThis.fetch=old);
 const get=await managedBotTimerRuntimeRoute(request(),env,site);assert.equal(get.status,200);assert.equal(get.headers.get("Cache-Control"),"no-store");const value=await get.json();assert.equal(value.active,false);assert.equal(value.canActivate,false);
 const registered=await managedBotTimerRuntimeRoute(request("POST",activation),env,site);assert.ok([409,503].includes(registered.status));assert.equal((await registered.json()).active,false);
 assert.equal(calls,0);
});
