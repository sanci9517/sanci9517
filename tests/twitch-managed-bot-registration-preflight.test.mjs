import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {encryptTwitchToken} from "../src/core/twitch-crypto.ts";
import {prepareInitialManagedBotGrant} from "../src/core/twitch-managed-bot-renewal.ts";
import {readManagedRegistrationPreflight} from "../src/core/twitch-managed-bot-registration-preflight.ts";
import {prepareManagedRegistration} from "../src/core/twitch-managed-bot-registration.ts";
const migration54=readFileSync(new URL("../scripts/pending/0054_twitch_managed_bot_registration.sql",import.meta.url),"utf8");
const migration55=readFileSync(new URL("../scripts/pending/0055_twitch_managed_bot_operator_grant.sql",import.meta.url),"utf8");
const now=Date.parse("2030-01-01T00:00:00Z");
const callback="https://example.test/api/integrations/twitch/chatbot/webhook";
const envBase={TWITCH_CLIENT_ID:"client",TWITCH_CLIENT_SECRET:"secret",TWITCH_TOKEN_ENCRYPTION_KEY:"tenant_encryption_key",TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY:"operator_separate_encryption_key_1234",TWITCH_MANAGED_BOT_USER_ACCESS_TOKEN:"legacy_env_token",TWITCH_MANAGED_BOT_ENABLED:"enabled",TWITCH_MANAGED_BOT_SCHEMA_READY:"enabled",TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE:"d1",TWITCH_MANAGED_BOT_REGISTRATION_READY:"enabled",TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL:callback,TWITCH_MANAGED_BOT_USER_ID:"200"};
const operator={client_id:"client",user_id:"200",login:"managedbot",scopes:["user:read:chat","user:write:chat","user:bot"],expires_in:7200};
const tenant={client_id:"client",user_id:"100",login:"creator",scopes:["channel:bot","channel:read:subscriptions"],expires_in:1800};
function provider(onToken=token=>Response.json(token==="operator_access"?operator:tenant)){
  const calls=[];
  const fetcher=async(url,init)=>{
    assert.equal(url,"https://id.twitch.tv/oauth2/validate");assert.equal(init.method,"GET");assert.equal(init.redirect,"manual");assert.ok(init.signal);
    const token=init.headers.Authorization.replace(/^OAuth /,"");calls.push(token);return onToken(token);
  };
  return {calls,fetcher};
}
async function setup({schema54=true,schema55=true,seedOperator=true,verifiedAt=now}={}){
  const sqlite=new DatabaseSync(":memory:");sqlite.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT NOT NULL DEFAULT 'active');INSERT INTO sites(id) VALUES('site-a'),('site-b');
    CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT NOT NULL UNIQUE REFERENCES sites(id),broadcaster_id TEXT NOT NULL,status TEXT NOT NULL,scopes_json TEXT NOT NULL,access_token_ciphertext TEXT NOT NULL,access_token_iv TEXT NOT NULL,refresh_token_ciphertext TEXT NOT NULL,refresh_token_iv TEXT NOT NULL,access_token_expires_at TEXT NOT NULL,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT);
    CREATE TABLE bot_connections(site_id TEXT PRIMARY KEY,status TEXT NOT NULL);
    CREATE TABLE chatbot_subscriptions(site_id TEXT PRIMARY KEY,status TEXT NOT NULL);`);
  const ciphertext=await encryptTwitchToken(envBase.TWITCH_TOKEN_ENCRYPTION_KEY,"tenant_access"),other=await encryptTwitchToken(envBase.TWITCH_TOKEN_ENCRYPTION_KEY,"other_tenant_access");
  const insert=sqlite.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)");
  insert.run("connection-a","site-a","100","connected",'["channel:bot"]',ciphertext.ciphertext,ciphertext.iv,"refresh-placeholder","iv-placeholder","2030-01-01T01:00:00.000Z",null,null,null);
  insert.run("connection-b","site-b","300","connected",'["channel:bot"]',other.ciphertext,other.iv,"refresh-placeholder","iv-placeholder","2030-01-01T01:00:00.000Z",null,null,null);
  if(schema54)sqlite.exec(migration54);
  if(schema55)sqlite.exec(migration55);
  if(schema55&&seedOperator){
    const p=provider(), initial=await prepareInitialManagedBotGrant(envBase,"operator_access","operator_refresh",p.fetcher,verifiedAt);
    assert.equal(initial.code,"prepared");const r=initial.row;
    sqlite.prepare("INSERT INTO twitch_managed_bot_operator_grant VALUES(1,?,?,?,?,?,?,?,?,?,?)").run(r.generation,r.revision,r.status,r.clientId,r.botUserId,r.verifiedAt,r.expiresAt,r.nextValidationDueAt,r.ciphertext,r.iv);
  }
  const reads=[];
  const DB={prepare(sql){
    assert.match(sql,/^SELECT /);reads.push(sql);
    const stmt=sqlite.prepare(sql),query=args=>({first:async()=>stmt.get(...args)??null});
    return {...query([]),bind:(...args)=>query(args)};
  }};
  return {sqlite,env:{...envBase,DB},reads};
}
test("explicit trusted gates, canonical callback and syntactic site id fail before storage/network",async()=>{
  const {env,reads}=await setup();const p=provider();
  for(const key of ["TWITCH_MANAGED_BOT_ENABLED","TWITCH_MANAGED_BOT_SCHEMA_READY","TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE","TWITCH_MANAGED_BOT_REGISTRATION_READY"]){
    assert.equal((await readManagedRegistrationPreflight({...env,[key]:undefined},"site-a",p.fetcher,now)).code,"disabled");
  }
  for(const bad of ["http://example.test/api/integrations/twitch/chatbot/webhook","https://example.test/wrong","https://example.test/api/integrations/twitch/chatbot/webhook?q=1","https://user@example.test/api/integrations/twitch/chatbot/webhook",undefined]){
    assert.equal((await readManagedRegistrationPreflight({...env,TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL:bad},"site-a",p.fetcher,now)).code,"configuration_invalid");
  }
  assert.equal((await readManagedRegistrationPreflight(env,"site-a' OR 1=1",p.fetcher,now)).code,"configuration_invalid");
  assert.deepEqual(reads,[]);assert.deepEqual(p.calls,[]);
});
test("read-only proof assembles actual tenant/operator generations, exact scopes and conservative provider TTL",async()=>{
  const {sqlite,env,reads}=await setup();const p=provider();
  const before=sqlite.prepare("SELECT * FROM site_twitch_connections ORDER BY id").all();
  const opBefore=sqlite.prepare("SELECT * FROM twitch_managed_bot_operator_grant").get();
  const proof=await readManagedRegistrationPreflight(env,"site-a",p.fetcher,now);
  assert.equal(proof.ok,true);assert.equal(proof.active,false);assert.equal(proof.snapshot.siteId,"site-a");
  assert.equal(proof.snapshot.channelConnectionId,"connection-a");assert.equal(proof.snapshot.channelUserId,"100");
  assert.equal(proof.snapshot.channelGeneration,sqlite.prepare("SELECT generation FROM twitch_managed_channel_generations WHERE site_id='site-a'").get().generation);
  assert.equal(proof.snapshot.operatorGeneration,"1");assert.equal(proof.snapshot.botUserId,"200");assert.equal(proof.snapshot.callback,callback);
  assert.deepEqual(proof.grant.channelScopes,["channel:bot"]);assert.deepEqual(proof.grant.botScopes,operator.scopes);
  assert.equal(proof.grant.expiresAtMs,now+1800000);assert.equal(proof.grant.validatedAtMs,now);
  assert.equal(prepareManagedRegistration(proof.snapshot,proof.grant,"a".repeat(32),now+1000).ok,true);
  assert.deepEqual(p.calls,["operator_access","tenant_access"]);
  const tenantReads=reads.filter(sql=>sql.includes("FROM site_twitch_connections"));
  assert.equal(tenantReads.length,2,"one scoped D1 query before validation and one after");
  assert.ok(tenantReads.every(sql=>sql.includes("refresh_lock_token")&&sql.includes("bot_connections")&&sql.includes("status='active'")));
  assert.deepEqual(sqlite.prepare("SELECT * FROM site_twitch_connections ORDER BY id").all(),before);
  assert.deepEqual(sqlite.prepare("SELECT * FROM twitch_managed_bot_operator_grant").get(),opBefore);
  assert.doesNotMatch(JSON.stringify(proof),/operator_access|operator_refresh|tenant_access|legacy_env_token|channel:read:subscriptions/);
  assert.ok(Object.isFrozen(proof)&&Object.isFrozen(proof.grant)&&Object.isFrozen(proof.snapshot));
});
test("local conflicts, missing channel and invalid local permission/lock block before provider GET",async()=>{
  for(const [sql,code] of [["DELETE FROM site_twitch_connections WHERE site_id='site-a'","channel_disconnected"],["INSERT INTO bot_connections VALUES('site-a','connected')","channel_conflict"],["INSERT INTO chatbot_subscriptions VALUES('site-a','pending')","channel_conflict"],["UPDATE site_twitch_connections SET broadcaster_id='200' WHERE site_id='site-a'","channel_conflict"],["UPDATE site_twitch_connections SET scopes_json='[]' WHERE site_id='site-a'","channel_grant_invalid"],["UPDATE site_twitch_connections SET refresh_lock_token='lock' WHERE site_id='site-a'","channel_grant_invalid"],["UPDATE site_twitch_connections SET access_token_ciphertext='invalid' WHERE site_id='site-a'","channel_grant_invalid"],["UPDATE site_twitch_connections SET access_token_expires_at='2030-01-01T00:00:30Z' WHERE site_id='site-a'","channel_grant_invalid"]]){
    const {sqlite,env}=await setup();sqlite.exec(sql);const p=provider();
    assert.equal((await readManagedRegistrationPreflight(env,"site-a",p.fetcher,now)).code,code);assert.deepEqual(p.calls,[]);
  }
});
test("operator store is required with no legacy token fallback and no provider GET on stale deadline",async()=>{
  for(const [options,code] of [[{schema54:false},"storage_unavailable"],[{schema55:false},"storage_unavailable"],[{seedOperator:false},"operator_grant_invalid"],[{verifiedAt:now-3600000},"operator_grant_invalid"]]){
    const {env}=await setup(options);const p=provider();
    assert.equal((await readManagedRegistrationPreflight(env,"site-a",p.fetcher,now)).code,code);assert.deepEqual(p.calls,[]);
  }
});
test("operator and tenant live provider scopes, client identity and distinct channel identity must match",async()=>{
  for(const [token,bad,code] of [["operator_access",{user_id:"100"},"operator_grant_invalid"],["operator_access",{scopes:[...operator.scopes,"channel:manage:broadcast"]},"operator_grant_invalid"],["tenant_access",{user_id:"300"},"channel_grant_invalid"],["tenant_access",{client_id:"other"},"channel_grant_invalid"],["tenant_access",{scopes:[]},"channel_grant_invalid"],["tenant_access",{expires_in:60},"channel_grant_invalid"]]){
    const {env}=await setup();const p=provider(t=>Response.json({...t==="operator_access"?operator:tenant,...t===token?bad:{}}));
    assert.equal((await readManagedRegistrationPreflight(env,"site-a",p.fetcher,now)).code,code);
    assert.deepEqual(p.calls,token==="operator_access"?["operator_access"]:["operator_access","tenant_access"]);
  }
});
test("provider ambiguity bounded and redacted; no redirect or retry",async()=>{
  for(const reply of [()=>new Response("rate limit",{status:429}),()=>new Response("redirect",{status:302,headers:{Location:"https://evil.invalid"}}),()=>new Response("x".repeat(20000)),()=>{throw Error("tenant_access")} ]){
    const {env}=await setup();const p=provider(token=>token==="operator_access"?Response.json(operator):reply());
    const r=await readManagedRegistrationPreflight(env,"site-a",p.fetcher,now);
    assert.equal(r.code,"provider_unavailable");assert.deepEqual(p.calls,["operator_access","tenant_access"]);assert.doesNotMatch(JSON.stringify(r),/tenant_access/);
  }
});
test("rechecks tenant credential/generation/conflict and exact operator row after GETs",async()=>{
  for(const sql of ["UPDATE sites SET status='inactive' WHERE id='site-a'","UPDATE site_twitch_connections SET scopes_json='[]' WHERE site_id='site-a'","UPDATE site_twitch_connections SET refresh_lock_token='busy' WHERE site_id='site-a'","INSERT INTO bot_connections VALUES('site-a','connected')","UPDATE twitch_managed_bot_operator_grant SET ciphertext='changed'","UPDATE twitch_managed_bot_operator_grant SET revision=2"]){
    const {sqlite,env}=await setup();const p=provider(token=>{
      if(token==="tenant_access")sqlite.exec(sql);
      return Response.json(token==="operator_access"?operator:tenant);
    });
    assert.equal((await readManagedRegistrationPreflight(env,"site-a",p.fetcher,now)).code,"connection_changed");
  }
});
test("proof expiry is limited by persisted operator hourly deadline, not merely provider TTL",async()=>{
  const {env}=await setup({verifiedAt:now-3500000});const p=provider();
  const result=await readManagedRegistrationPreflight(env,"site-a",p.fetcher,now);
  assert.equal(result.ok,true);assert.equal(result.grant.expiresAtMs,now+100000);
  const stale=await setup({verifiedAt:now-3550000});
  assert.equal((await readManagedRegistrationPreflight(stale.env,"site-a",provider().fetcher,now)).code,"operator_grant_invalid");
});
