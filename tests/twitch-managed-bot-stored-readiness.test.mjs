import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { encryptTwitchToken } from "../src/core/twitch-crypto.ts";
import { prepareInitialManagedBotGrant, inspectStoredManagedBotGrant, verifyStoredManagedBotGrant } from "../src/core/twitch-managed-bot-renewal.ts";
import { createManagedBotOperatorGrantStore } from "../src/core/twitch-managed-bot-operator-store.ts";
import { readManagedTwitchBotReadiness,verifyManagedTwitchBotReadiness } from "../src/core/twitch-managed-bot.ts";
const now=Date.parse("2030-01-01T00:00:00Z");
const tenantKey="test_tenant_encryption_key", storedAccess="stored_operator_access", storedRefresh="stored_operator_refresh", envAccess="old_env_operator_access", tenantAccess="tenant_access";
const operatorPayload={client_id:"client",user_id:"200",login:"managedbot",scopes:["user:read:chat","user:write:chat","user:bot"],expires_in:7200};
const tenantPayload={client_id:"client",user_id:"100",login:"creator",scopes:["channel:bot"],expires_in:7200};
const migration=readFileSync(new URL("../scripts/pending/0055_twitch_managed_bot_operator_grant.sql",import.meta.url),"utf8");
const envBase={TWITCH_CLIENT_ID:"client",TWITCH_CLIENT_SECRET:"secret",TWITCH_TOKEN_ENCRYPTION_KEY:tenantKey,TWITCH_CHATBOT_EVENTSUB_SECRET:"testsecretlong",TWITCH_MANAGED_BOT_ENABLED:"enabled",TWITCH_MANAGED_BOT_SCHEMA_READY:"enabled",TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE:"d1",TWITCH_MANAGED_BOT_USER_ID:"200",TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY:"test_operator_separate_encryption_key_1234",TWITCH_MANAGED_BOT_USER_ACCESS_TOKEN:envAccess};
function provider(onToken=(token)=>Response.json(token===tenantAccess?tenantPayload:operatorPayload)){
  const calls=[];
  const fetcher=async(url,init)=>{
    assert.equal(url,"https://id.twitch.tv/oauth2/validate");assert.equal(init.method,"GET");assert.equal(init.redirect,"manual");assert.ok(init.signal);
    const token=init.headers.Authorization.replace(/^OAuth /,"");calls.push(token);
    return onToken(token);
  };
  return {calls,fetcher};
}
async function setup({schema=true,seed=true,verifiedAt=now}={}){
  const sqlite=new DatabaseSync(":memory:");const reads=[];
  sqlite.exec(`CREATE TABLE site_twitch_connections(site_id TEXT PRIMARY KEY,id TEXT,broadcaster_id TEXT,status TEXT,scopes_json TEXT,access_token_expires_at TEXT,access_token_ciphertext TEXT,access_token_iv TEXT);
    CREATE TABLE bot_connections(site_id TEXT,status TEXT); CREATE TABLE chatbot_subscriptions(site_id TEXT,status TEXT);`);
  const tenant=await encryptTwitchToken(tenantKey,tenantAccess);
  sqlite.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?)").run("site-a","connection-a","100","connected",'["channel:bot"]',"2030-01-01T03:00:00Z",tenant.ciphertext,tenant.iv);
  if(schema)sqlite.exec(migration);
  if(schema&&seed){
    const p=provider(), initial=await prepareInitialManagedBotGrant(envBase,storedAccess,storedRefresh,p.fetcher,verifiedAt);
    assert.equal(initial.code,"prepared");assert.deepEqual(p.calls,[storedAccess]);
    const r=initial.row;
    sqlite.prepare("INSERT INTO twitch_managed_bot_operator_grant VALUES(1,?,?,?,?,?,?,?,?,?,?)").run(r.generation,r.revision,r.status,r.clientId,r.botUserId,r.verifiedAt,r.expiresAt,r.nextValidationDueAt,r.ciphertext,r.iv);
  }
  const DB={prepare(sql){
    assert.match(sql,/^SELECT /);reads.push(sql);
    const stmt=sqlite.prepare(sql);
    const query=args=>({first:async()=>stmt.get(...args)??null});
    return {...query([]),bind:(...args)=>query(args)};
  }};
  return {sqlite,env:{...envBase,DB},reads,store:createManagedBotOperatorGrantStore(DB)};
}
test("D1 mode never consults env token; snapshot and two-GET live preflight use stored grant without writes",async()=>{
  const {sqlite,env,reads}=await setup();const p=provider();
  const before=sqlite.prepare("SELECT * FROM twitch_managed_bot_operator_grant").get();
  const snapshot=await readManagedTwitchBotReadiness({...env,TWITCH_MANAGED_BOT_USER_ACCESS_TOKEN:undefined},"site-a",now);
  assert.equal(snapshot.code,"verification_required");assert.equal(snapshot.verification,"not_checked");assert.deepEqual(p.calls,[]);
  const r=await verifyManagedTwitchBotReadiness(env,"site-a",p.fetcher,now);
  assert.equal(r.code,"grants_verified");assert.equal(r.active,false);assert.equal(r.verification,"live_provider");
  assert.deepEqual(p.calls,[storedAccess,tenantAccess]);assert.deepEqual(sqlite.prepare("SELECT * FROM twitch_managed_bot_operator_grant").get(),before);
  assert.equal(reads.filter(r=>r.includes("FROM twitch_managed_bot_operator_grant")).length,4);
  assert.doesNotMatch(JSON.stringify(r),/stored_operator|tenant_access|old_env_operator/);
});
test("disabled or unrecognized source and missing schema flag fail before any DB access",async()=>{
  const {env,reads}=await setup();const p=provider();
  for(const [overrides,code] of [[{TWITCH_MANAGED_BOT_ENABLED:undefined},"disabled"],[{TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE:"invalid"},"operator_unconfigured"],[{TWITCH_MANAGED_BOT_SCHEMA_READY:undefined},"operator_unconfigured"],[{TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY:"short"},"operator_unconfigured"]]){
    const r=await verifyManagedTwitchBotReadiness({...env,...overrides},"site-a",p.fetcher,now);
    assert.equal(r.code,code);assert.equal(r.verification,"not_checked");
  }
  assert.deepEqual(reads,[]);assert.deepEqual(p.calls,[]);
});
test("missing D1 table/row must not fall back to valid legacy environment token",async()=>{
  for(const [options,code] of [[{schema:false},"storage_unavailable"],[{seed:false},"operator_unconfigured"]]){
    const {env}=await setup(options);const p=provider();
    assert.equal((await readManagedTwitchBotReadiness(env,"site-a",now)).code,code);
    const r=await verifyManagedTwitchBotReadiness(env,"site-a",p.fetcher,now);
    assert.equal(r.code,code);assert.equal(r.verification,"not_checked");assert.deepEqual(p.calls,[]);
  }
});
test("stale hourly deadline, blocked state, wrong identity/generation and corrupted ciphertext fail closed",async()=>{
  const stale=await setup({verifiedAt:now-3600000});
  assert.equal((await inspectStoredManagedBotGrant(stale.env,stale.store,now)).code,"validation_due");
  for(const mutation of [
    "UPDATE twitch_managed_bot_operator_grant SET status='refreshing',revision=2",
    "UPDATE twitch_managed_bot_operator_grant SET status='uncertain',revision=2",
    "UPDATE twitch_managed_bot_operator_grant SET bot_user_id='777'",
    "UPDATE twitch_managed_bot_operator_grant SET generation=2,revision=2",
    "UPDATE twitch_managed_bot_operator_grant SET ciphertext='wrong'",
    "UPDATE twitch_managed_bot_operator_grant SET expires_at=expires_at+1000",
  ]){
    const {sqlite,env}=await setup();sqlite.exec(mutation);const p=provider();
    assert.equal((await readManagedTwitchBotReadiness(env,"site-a",now)).code,"operator_grant_invalid");
    assert.equal((await verifyManagedTwitchBotReadiness(env,"site-a",p.fetcher,now)).code,"operator_grant_invalid");assert.deepEqual(p.calls,[]);
  }
  const p=provider();assert.equal((await verifyManagedTwitchBotReadiness(stale.env,"site-a",p.fetcher,now)).code,"operator_grant_invalid");assert.deepEqual(p.calls,[]);
});
test("stored token independent Twitch validation rejects wrong user, excess permission, 401 and provider failure",async()=>{
  const {env}=await setup();
  for(const [response,code] of [[()=>Response.json({...operatorPayload,user_id:"777"}),"operator_grant_invalid"],[()=>Response.json({...operatorPayload,scopes:[...operatorPayload.scopes,"channel:manage:broadcast"]}),"operator_grant_invalid"],[()=>new Response("revoked",{status:401}),"operator_grant_invalid"],[()=>new Response("unavailable",{status:503}),"provider_unavailable"]]){
    const p=provider(response);const r=await verifyManagedTwitchBotReadiness(env,"site-a",p.fetcher,now);
    assert.equal(r.code,code);assert.equal(r.verification,"live_provider");assert.deepEqual(p.calls,[storedAccess]);
  }
});
test("exact operator row rechecked after operator and tenant GET; same-revision mutation rejected",async()=>{
  for(const during of [storedAccess,tenantAccess]){
    const {sqlite,env}=await setup();const p=provider(token=>{
      if(token===during)sqlite.exec("UPDATE twitch_managed_bot_operator_grant SET ciphertext='different'");
      return Response.json(token===tenantAccess?tenantPayload:operatorPayload);
    });
    const r=await verifyManagedTwitchBotReadiness(env,"site-a",p.fetcher,now);
    assert.equal(r.code,"connection_changed");assert.equal(r.verification,"live_provider");
    assert.deepEqual(p.calls,during===storedAccess?[storedAccess]:[storedAccess,tenantAccess]);
  }
});
test("legacy source remains independent of schema and stored token",async()=>{
  const {env,reads}=await setup({schema:false});
  for(const source of [undefined,"env"]){
    const p=provider();const e={...env,TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE:source,TWITCH_MANAGED_BOT_SCHEMA_READY:undefined,TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY:undefined};
    assert.equal((await verifyManagedTwitchBotReadiness(e,"site-a",p.fetcher,now)).code,"grants_verified");
    assert.deepEqual(p.calls,[envAccess,tenantAccess]);
  }
  assert.equal(reads.filter(r=>r.includes("FROM twitch_managed_bot_operator_grant")).length,0);
});
test("read-only stored helper provides server-only current-row closure without exposing token or ciphertext",async()=>{
  const {sqlite,env,store}=await setup();const p=provider();
  const r=await verifyStoredManagedBotGrant(env,store,p.fetcher,now);
  assert.equal(r.code,"verified");assert.equal(r.active,false);assert.equal(await r.checkCurrent(),"current");
  const ciphertext=sqlite.prepare("SELECT ciphertext FROM twitch_managed_bot_operator_grant").get().ciphertext;
  assert.ok(!JSON.stringify(r).includes(ciphertext));assert.doesNotMatch(JSON.stringify(r),/stored_operator/);
  sqlite.exec("UPDATE twitch_managed_bot_operator_grant SET status='reauthorization_required',revision=2");
  assert.equal(await r.checkCurrent(),"changed");
});
