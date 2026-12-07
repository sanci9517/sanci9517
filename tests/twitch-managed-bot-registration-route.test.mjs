import test from "node:test";
import assert from "node:assert/strict";
import { managedBotRegistrationRoute,MANAGED_REGISTRATION_ADMIN_PATH } from "../src/routes/admin/managed-bot-registration.ts";
const origin="https://creator.test",site="site-default",path=origin+MANAGED_REGISTRATION_ADMIN_PATH;
const gates={TWITCH_MANAGED_BOT_ENABLED:"enabled",TWITCH_MANAGED_BOT_SCHEMA_READY:"enabled",TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE:"d1",TWITCH_MANAGED_BOT_REGISTRATION_READY:"enabled",TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL:origin+"/api/integrations/twitch/chatbot/webhook",TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET:"a-distinct-managed-eventsub-root-secret"};
function setup(role="admin",unavailable=false){
 let reads=0;
 const DB={prepare(sql){if(sql.includes("FROM site_domains d"))return {bind(_host,id){return {first:async()=>({siteId:id,siteName:"Creator"})}}};reads++;if(sql.includes("FROM sessions"))return {bind(){return {first:async()=>({id:"admin",email:"admin@test.invalid",displayName:"Admin",role})}}};if(unavailable)throw new Error("storage");return {bind(){return {first:async()=>null,all:async()=>({results:[]})}}};}};
 return {env:{...gates,SITE_HOST_BINDINGS:JSON.stringify({"creator.test":site}),DB},reads:()=>reads};
}
function request(method="GET",body,extra={},url=path){
 return new Request(url,{method,headers:{Cookie:"sanci9517_session=fixture",Origin:origin,"Content-Type":"application/json",...extra},...(body===undefined?{}:{body})});
}
test("gates, canonical host and site hide disabled registration before any storage access",async()=>{
 const {env,reads}=setup();
 for (const [req,settings,tenant] of [
 [request(),{...env,TWITCH_MANAGED_BOT_REGISTRATION_READY:undefined},site],
 [request(),{...env,TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET:undefined},site],
 [request(),env,"other-site"],
 [request("GET",undefined,{}, "https://evil.test"+MANAGED_REGISTRATION_ADMIN_PATH),env,site],
 [request("GET",undefined,{},path+"?site=other"),env,site]
 ])assert.equal((await managedBotRegistrationRoute(req,settings,tenant)).status,404);
 assert.equal(reads(),0);
});
test("site-admin authentication, strict confirmation, same origin and bounded inputs",async()=>{
 const {env,reads}=setup();
 assert.equal((await managedBotRegistrationRoute(new Request(path),env,site)).status,401);
 assert.equal((await managedBotRegistrationRoute(request(),setup("editor").env,site)).status,403);
 assert.equal((await managedBotRegistrationRoute(request("DELETE"),env,site)).status,405);
 for(const headers of [{Origin:"https://evil.test"},{"Sec-Fetch-Site":"cross-site"},{"Sec-Fetch-Site":"same-site"},{"Content-Type":"text/plain"}])
 assert.equal((await managedBotRegistrationRoute(request("POST",'{"confirm":true,"action":"register"}',headers),env,site)).status,403);
 for(const body of ['{"confirm":false,"action":"recover"}','{"confirm":true,"action":"recover","subscriptionId":"forged"}','{"confirm":false,"action":"register"}','{"confirm":true,"action":"activate"}','{"confirm":true,"action":"register","botId":"123"}','{"confirm":true,"confirm":true,"action":"register"}'," ".repeat(129)+'{"confirm":true,"action":"register"}']){
 const before=reads();assert.equal((await managedBotRegistrationRoute(request("POST",body),env,site)).status,400);assert.equal(reads(),before+1);
 }
});
test("GET redacts status, never calls Twitch or changes registration; explicit reconcile not registration",async t=>{
 const {env}=setup();let calls=0;const original=globalThis.fetch;globalThis.fetch=async()=>{calls++;throw new Error("unexpected provider")};t.after(()=>globalThis.fetch=original);
 const response=await managedBotRegistrationRoute(request(),env,site);
 assert.equal(response.status,200);assert.equal(response.headers.get("Cache-Control"),"no-store");assert.equal(response.headers.get("Referrer-Policy"),"no-referrer");
 assert.deepEqual(await response.json(),{code:"not_registered",phase:"none",active:false});
 const reconcile=await managedBotRegistrationRoute(request("POST",'{"confirm":true,"action":"reconcile"}'),env,site);
 assert.equal(reconcile.status,409);assert.deepEqual(await reconcile.json(),{code:"not_registered",phase:"none",active:false});
 const recover=await managedBotRegistrationRoute(request("POST",'{"confirm":true,"action":"recover"}'),env,site);assert.equal(recover.status,409);assert.deepEqual(await recover.json(),{code:"not_registered",phase:"none",active:false});
 const unavailable=await managedBotRegistrationRoute(request(),setup("admin",true).env,site);
 assert.deepEqual(await unavailable.json(),{code:"storage_unavailable",phase:"none",active:false});
 assert.equal(calls,0);
});
