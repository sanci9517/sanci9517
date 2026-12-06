import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { encryptTwitchToken } from "../src/core/twitch-crypto.ts";
import { readManagedTwitchBotReadiness, verifyManagedTwitchBotReadiness, TWITCH_MANAGED_BOT_REQUIRED_OPERATOR_SCOPES } from "../src/core/twitch-managed-bot.ts";
const now = Date.parse("2030-01-01T00:00:00Z");
const future = "2030-01-01T01:00:00Z";
const operatorToken = "operator_token";
const tenantToken = "tenant_token";
const key = "test-key-not-production";
const scopes = JSON.stringify(["channel:bot"]);
async function setup() {
  const db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE site_twitch_connections(site_id TEXT PRIMARY KEY,id TEXT,broadcaster_id TEXT,status TEXT,scopes_json TEXT,access_token_expires_at TEXT,access_token_ciphertext TEXT,access_token_iv TEXT);
  CREATE TABLE bot_connections(site_id TEXT,status TEXT); CREATE TABLE chatbot_subscriptions(site_id TEXT,status TEXT);`);
  const token = await encryptTwitchToken(key, tenantToken);
  const insert = db.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?)");
  insert.run("tenant-a","connection-a","100","connected",scopes,future,token.ciphertext,token.iv);
  insert.run("tenant-other","connection-other","300","connected",scopes,future,token.ciphertext,token.iv);
  const reads=[];
  const DB = {prepare(sql) {assert.match(sql,/^SELECT /); return {bind(siteId){reads.push(siteId);return {first:async()=>db.prepare(sql).get(siteId)}}}}};
  const env = {DB,TWITCH_CLIENT_ID:"client",TWITCH_CLIENT_SECRET:"secret",TWITCH_TOKEN_ENCRYPTION_KEY:key,TWITCH_CHATBOT_EVENTSUB_SECRET:"testsecretlong",TWITCH_MANAGED_BOT_ENABLED:"enabled",TWITCH_MANAGED_BOT_USER_ID:"200",TWITCH_MANAGED_BOT_USER_ACCESS_TOKEN:operatorToken};
  return {db,env,reads};
}
const tokenPayload = token => ({client_id:"client",login:token===operatorToken?"centralbot":"creator",user_id:token===operatorToken?"200":"100",expires_in:3600,scopes:token===operatorToken?[...TWITCH_MANAGED_BOT_REQUIRED_OPERATOR_SCOPES]:["channel:bot"]});
function fakeProvider(callback = ({token})=>Response.json(tokenPayload(token))) {
  const calls=[];
  const fetcher=async(url,options)=>{
    assert.equal(url,"https://id.twitch.tv/oauth2/validate"); assert.equal(options.method,"GET");assert.equal(options.redirect,"manual");assert.ok(options.signal);
    const token=options.headers.Authorization.replace(/^OAuth /,"");
    calls.push(token);return callback({token,calls});
  };
  return {fetcher,calls};
}
test("disabled and operator config missing fail before storage or provider",async()=>{
  const {env,reads}=await setup(); const {fetcher,calls}=fakeProvider();
  assert.equal((await verifyManagedTwitchBotReadiness({...env,TWITCH_MANAGED_BOT_ENABLED:"true"},"tenant-a",fetcher,now)).code,"disabled");
  assert.equal((await verifyManagedTwitchBotReadiness({...env,TWITCH_MANAGED_BOT_USER_ACCESS_TOKEN:undefined},"tenant-a",fetcher,now)).code,"operator_unconfigured");
  assert.deepEqual(reads,[]);assert.deepEqual(calls,[]);
});
test("snapshot is site-bound, redacted, and does not claim activation",async()=>{
  const {env,reads}=await setup();
  const r=await readManagedTwitchBotReadiness(env,"tenant-a",now);
  assert.equal(r.code,"verification_required");assert.equal(r.active,false);assert.equal(r.verification,"not_checked");
  assert.equal((await readManagedTwitchBotReadiness(env,"missing",now)).code,"tenant_disconnected");
  assert.equal((await readManagedTwitchBotReadiness(env,"tenant-a' OR 1=1",now)).code,"storage_unavailable");
  assert.deepEqual(reads,["tenant-a","missing"]);
  assert.doesNotMatch(JSON.stringify(r),/operator_token|tenant_token|connection-a|100|200/);
});
test("existing subscription/private bot, absent grants, expired token and collision prevent preflight",async()=>{
  const {db,env}=await setup();
  const {fetcher,calls}=fakeProvider();
  const check=async code=>assert.equal((await verifyManagedTwitchBotReadiness(env,"tenant-a",fetcher,now)).code,code);
  db.exec("INSERT INTO bot_connections VALUES('tenant-a','active')");await check("private_bot_connected");
  db.exec("UPDATE bot_connections SET status='revoked';INSERT INTO chatbot_subscriptions VALUES('tenant-a','pending')");await check("subscription_exists");
  db.exec("DELETE FROM chatbot_subscriptions;UPDATE site_twitch_connections SET scopes_json='[]' WHERE site_id='tenant-a'");await check("tenant_scope_missing");
  db.prepare("UPDATE site_twitch_connections SET scopes_json=?,access_token_expires_at=? WHERE site_id='tenant-a'").run(scopes,"2030-01-01T00:00:10Z");await check("tenant_token_expired");
  db.exec("UPDATE site_twitch_connections SET broadcaster_id='200' WHERE site_id='tenant-a'");await check("distinct_account_required");
  assert.deepEqual(calls,[]);
});
test("separately validates scoped operator and tenant grants with no writes or secret disclosure",async()=>{
  const {db,env,reads}=await setup(); const {fetcher,calls}=fakeProvider();
  const get=()=>db.prepare("SELECT * FROM site_twitch_connections ORDER BY site_id").all();
  const before=get();
  const r=await verifyManagedTwitchBotReadiness(env,"tenant-a",fetcher,now);
  assert.equal(r.code,"grants_verified");assert.equal(r.active,false);assert.equal(r.verification,"live_provider");
  assert.deepEqual(calls,[operatorToken,tenantToken]);assert.deepEqual(reads,["tenant-a","tenant-a"]);assert.deepEqual(get(),before);
  assert.doesNotMatch(JSON.stringify(r),/operator_token|tenant_token|connection-a|100|200/);
});
test("live validation enforces operator application, dedicated user, and all required scopes",async()=>{
  const {env}=await setup();
  for(const override of [{user_id:"100"},{client_id:"different"},{scopes:["user:read:chat","user:write:chat"]},{expires_in:30},{scopes:[...TWITCH_MANAGED_BOT_REQUIRED_OPERATOR_SCOPES,"channel:manage:broadcast"]}]){
    const {fetcher,calls}=fakeProvider(({token})=>Response.json({...tokenPayload(token),...override}));
    assert.equal((await verifyManagedTwitchBotReadiness(env,"tenant-a",fetcher,now)).code,"operator_grant_invalid");
    assert.deepEqual(calls,[operatorToken]);
  }
});
test("live validation enforces tenant-specific identity, same app and broadcaster channel:bot grant",async()=>{
  const {env}=await setup();
  for(const override of [{user_id:"300"},{client_id:"different"},{scopes:[]},{expires_in:30}]){
    const {fetcher,calls}=fakeProvider(({token})=>Response.json({...tokenPayload(token),...(token===tenantToken?override:{})}));
    assert.equal((await verifyManagedTwitchBotReadiness(env,"tenant-a",fetcher,now)).code,"tenant_grant_invalid");
    assert.deepEqual(calls,[operatorToken,tenantToken]);
  }
});
test("provider failures are bounded and redacted",async()=>{
  const {env}=await setup();
  for(const reply of [()=>new Response("bad",{status:429}),()=>new Response("{}",{status:302,headers:{Location:"https://evil.invalid"}}),()=>new Response("{"),()=>new Response("x".repeat(20000)),()=>{throw Error("operator_token leaked")}]) {
    const {fetcher,calls}=fakeProvider(reply);
    const r=await verifyManagedTwitchBotReadiness(env,"tenant-a",fetcher,now);
    assert.equal(r.code,"provider_unavailable");assert.equal(calls.length,1);assert.doesNotMatch(JSON.stringify(r),/operator_token/);
  }
  const {fetcher}=fakeProvider(()=>new Response("revoked",{status:401}));
  assert.equal((await verifyManagedTwitchBotReadiness(env,"tenant-a",fetcher,now)).code,"operator_grant_invalid");
});
test("connection replacement during provider verification is rejected",async()=>{
  const {db,env}=await setup(); const {fetcher}=fakeProvider(({token})=>{
    if(token===tenantToken)db.exec("UPDATE site_twitch_connections SET id='new-generation' WHERE site_id='tenant-a'");
    return Response.json(tokenPayload(token));
  });
  assert.equal((await verifyManagedTwitchBotReadiness(env,"tenant-a",fetcher,now)).code,"connection_changed");
});
