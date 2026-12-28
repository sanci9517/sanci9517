import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {encryptTwitchToken} from "../src/core/twitch-crypto.ts";
import {prepareInitialManagedBotGrant} from "../src/core/twitch-managed-bot-renewal.ts";
import {readManagedRegistrationPreflight,readManagedProviderSourceProof,isManagedProviderSourceProof} from "../src/core/twitch-managed-bot-registration-preflight.ts";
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


test("managed dedicated source exact selected scope proof is separate, credential-free and cannot be forged",async()=>{
 const {env,sqlite}=await setup();const p=provider();
 assert.equal((await readManagedProviderSourceProof(env,"site-a","channel.subscribe",p.fetcher,now)).code,"disabled");assert.deepEqual(p.calls,[]);
 env.TWITCH_MANAGED_PROVIDER_SOURCE_READY="enabled";
 assert.equal((await readManagedProviderSourceProof(env,"site-a","channel.bits.use",p.fetcher,now)).code,"configuration_invalid");assert.deepEqual(p.calls,[]);
 assert.equal((await readManagedProviderSourceProof(env,"site-a","channel.subscribe",p.fetcher,now)).code,"channel_grant_invalid");assert.deepEqual(p.calls,[]);
 sqlite.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify(["channel:bot","channel:read:subscriptions","bits:read","moderator:read:followers"]));
 const before=sqlite.prepare("SELECT * FROM site_twitch_connections ORDER BY id").all();
 const denied=provider(token=>Response.json(token==="operator_access"?operator:{...tenant,scopes:["channel:bot"]}));
 assert.equal((await readManagedProviderSourceProof(env,"site-a","channel.subscribe",denied.fetcher,now)).code,"channel_grant_invalid");
 assert.equal((await readManagedProviderSourceProof(env,"site-a","channel.cheer",p.fetcher,now)).code,"channel_grant_invalid");
 const result=await readManagedProviderSourceProof(env,"site-a","channel.subscribe",p.fetcher,now);
 assert.equal(result.ok,true);const proof=result.proof;
 assert.equal(proof.eventType,"channel.subscribe");assert.equal(proof.scope,"channel:read:subscriptions");assert.equal(proof.clientId,"client");assert.equal(proof.connectionId,"connection-a");
 assert.equal(proof.channelGeneration,result.preflight.snapshot.channelGeneration);assert.equal(proof.operatorGeneration,result.preflight.snapshot.operatorGeneration);assert(isManagedProviderSourceProof(proof));assert(!isManagedProviderSourceProof({...proof}));assert(Object.isFrozen(proof));
 assert(!Object.hasOwn(proof,"accessToken"));assert.doesNotMatch(JSON.stringify(result),/tenant_access|operator_access|bits:read|moderator:read:followers/);
 assert.equal(await proof.stillCurrent(),true);assert.deepEqual(sqlite.prepare("SELECT * FROM site_twitch_connections ORDER BY id").all(),before);
 sqlite.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(JSON.stringify(["channel:bot"]));assert.equal(await proof.stillCurrent(),false);
 sqlite.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id='site-a'").run(before[0].scopes_json);env.TWITCH_MANAGED_PROVIDER_SOURCE_READY=undefined;assert.equal(await proof.stillCurrent(),false);
});
test("managed raid preflight requires exact current channel bot proof but no additional OAuth scope",async()=>{
 const {env,sqlite}=await setup();const p=provider();env.TWITCH_MANAGED_PROVIDER_SOURCE_READY="enabled";
 assert.equal((await readManagedProviderSourceProof(env,"site-a","channel.raid",p.fetcher,now)).code,"configuration_invalid");assert.deepEqual(p.calls,[]);
 env.TWITCH_MANAGED_PROVIDER_RAID_READY="enabled";
 const before=sqlite.prepare("SELECT * FROM site_twitch_connections ORDER BY id").all();
 const exact=provider(token=>Response.json(token==="operator_access"?operator:{...tenant,scopes:["channel:bot"]}));
 const result=await readManagedProviderSourceProof(env,"site-a","channel.raid",exact.fetcher,now);
 assert.equal(result.ok,true);assert.equal(result.proof.eventType,"channel.raid");assert.equal(result.proof.scope,"");assert.equal(await result.proof.stillCurrent(),true);
 assert.equal((await readManagedProviderSourceProof(env,"site-a","channel.follow",exact.fetcher,now)).ok,false);
 assert.deepEqual(sqlite.prepare("SELECT * FROM site_twitch_connections ORDER BY id").all(),before);
 env.TWITCH_MANAGED_PROVIDER_RAID_READY=undefined;assert.equal(await result.proof.stillCurrent(),false);
});
import {createHmac} from "node:crypto";
import {deriveChatbotProviderEventSecret,verifyChatbotProviderEvent} from "../src/core/chatbot-provider-events.ts";
import {resolveRequestSite} from "../src/core/site-domain.ts";
import {readManagedProviderSourceCandidate,reserveManagedProviderSourceAttempt,receiveManagedProviderSourceCallback,createManagedProviderSource,reconcileManagedProviderSource,deleteManagedProviderSource,managedProviderSourceRuntimeAllowed} from "../src/core/twitch-managed-provider-source-store.ts";
test("managed source reservation exact preview, fresh selected scope, current registration and role at write; no provider create or legacy shadow",async()=>{
 const {env,sqlite}=await setup();
 Object.assign(env,{TWITCH_MANAGED_PROVIDER_SOURCE_READY:"enabled",TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:"enabled",SITE_MEMBERSHIP_ENFORCEMENT:"enabled",SITE_SCOPED_SETTINGS_ENABLED:"enabled",SITE_TENANT_ADMIN_ENABLED:"enabled",SITE_HOST_BINDINGS:JSON.stringify({"a.test":"site-a","b.test":"site-b"}),TWITCH_CHATBOT_EVENTSUB_SECRET:"fixture-managed-source-callback-root"});
 sqlite.exec(`ALTER TABLE sites ADD COLUMN name TEXT DEFAULT 'Creator';CREATE TABLE users(id TEXT PRIMARY KEY,is_active INTEGER);CREATE TABLE sessions(user_id TEXT,token_hash TEXT,expires_at TEXT);CREATE TABLE site_memberships(site_id TEXT,user_id TEXT,role TEXT,status TEXT);
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
 CREATE TABLE chatbot_provider_event_subscriptions(site_id TEXT,event_type TEXT,provider_subscription_id TEXT,connection_id TEXT,broadcaster_id TEXT,callback TEXT,generation TEXT,status TEXT,updated_at INTEGER,enabled_at INTEGER,PRIMARY KEY(site_id,event_type));CREATE TABLE chatbot_provider_aggregate_subscriptions(site_id TEXT,event_type TEXT,provider_subscription_id TEXT,connection_id TEXT,broadcaster_id TEXT,callback TEXT,generation TEXT,status TEXT,updated_at INTEGER,enabled_at INTEGER,PRIMARY KEY(site_id,event_type));
 INSERT INTO users VALUES('admin-a',1),('admin-b',1);INSERT INTO sessions VALUES('admin-a','session-a','2099-01-01'),('admin-b','session-b','2099-01-01');
 INSERT INTO site_memberships VALUES('site-a','admin-a','admin','active'),('site-b','admin-b','admin','active');
 INSERT INTO site_domains VALUES('a.test','site-a','verified','2026-01-01'),('b.test','site-b','verified','2026-01-01');`);
 for(const n of ["0057_twitch_managed_bot_registration_correlation","0060_twitch_managed_registration_recovery","0061_twitch_managed_registration_paired_recovery","0067_twitch_managed_registration_reconnect_recovery","0138_twitch_managed_provider_source_attempts","0141_managed_raid_source_and_overlay"])sqlite.exec(readFileSync(new URL("../scripts/pending/"+n+".sql",import.meta.url),"utf8"));
 for(const [who,channel] of [["a","100"],["b","300"]]){
  const site="site-"+who,conn="connection-"+who,attempt=who.repeat(32),sub="managed-"+who;
  sqlite.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?").run('["channel:bot","moderator:read:followers"]',site);
  const generation=sqlite.prepare("SELECT generation FROM twitch_managed_channel_generations WHERE site_id=?").get(site).generation;
  sqlite.prepare("INSERT INTO twitch_managed_bot_registrations(attempt_id,site_id,channel_connection_id,channel_user_id,channel_generation,operator_generation,bot_user_id,client_id,callback,version,state,created_at_ms,expires_at_ms,updated_at_ms,subscription_id) VALUES(?,?,?,?,?,?,?,?,?,1,'reserved',?,?,?,NULL)").run(attempt,site,conn,channel,generation,"1","200","client",callback,now-1000,now+119000,now-1000);
  sqlite.prepare("UPDATE twitch_managed_bot_registrations SET version=2,state='submitted',updated_at_ms=? WHERE attempt_id=?").run(now-900,attempt);
  sqlite.prepare("INSERT INTO twitch_managed_registration_challenge_proofs VALUES(?,?,?,?,?,?,?)").run(attempt,site,sub,"challenge-"+who,2,now-800,now-800);
  sqlite.prepare("UPDATE twitch_managed_bot_registrations SET version=3,state='pending_verification',subscription_id=?,updated_at_ms=? WHERE attempt_id=?").run(sub,now-700,attempt);
  sqlite.prepare("UPDATE twitch_managed_bot_registrations SET version=4,state='verified',updated_at_ms=? WHERE attempt_id=?").run(now-600,attempt);
 }
 let race=null;
 env.DB={prepare(sql){const stmt=sqlite.prepare(sql),query=args=>({first:async()=>{if(sql.includes("INSERT INTO twitch_managed_provider_source_attempts")&&race){const rr=race;race=null;rr();}return stmt.get(...args)??null;},all:async()=>({results:stmt.all(...args)})});return {...query([]),bind:(...args)=>query(args)};}};
 const actor=who=>({userId:"admin-"+who,sessionHash:"session-"+who,host:{origin:"https://"+who+".test",hostname:who+".test",siteId:"site-"+who,requiresVerifiedDomain:true}});
 const read=who=>readManagedProviderSourceCandidate(env,"site-"+who,actor(who),"channel.follow",now);
 const p=provider(token=>Response.json(token==="operator_access"?operator:{...tenant,user_id:token==="tenant_access"?"100":"300",scopes:["channel:bot","moderator:read:followers"]}));
 const a=await read("a"),b=await read("b");assert.equal(a.code,"ok");assert.equal(b.code,"ok");assert(a.available&&b.available);assert.notEqual(a.context,b.context);assert.deepEqual(p.calls,[]);
 const proof=await readManagedProviderSourceProof(env,"site-a","channel.follow",p.fetcher,now);assert.equal(proof.ok,true);
 const reserve=(ctx,confirm=true,selected=proof,who="a")=>reserveManagedProviderSourceAttempt(env,"site-"+who,actor(who),"channel.follow",ctx,confirm,selected,now);
 assert.equal(await reserve(a.context,false),null);assert.equal(await reserve(b.context),null);assert.equal(await reserve(a.context,true,{...proof,proof:{...proof.proof}}),null);
 assert.equal(await reserve(b.context,true,proof,"b"),null);
 race=()=>sqlite.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='site-a'");assert.equal(await reserve(a.context),null);sqlite.exec("UPDATE site_memberships SET role='admin' WHERE site_id='site-a'");
 const saved=await reserve(a.context);assert(saved);assert.equal(saved.siteId,"site-a");assert.equal(saved.state,"submitted");assert.equal(saved.createId,null);assert.equal(saved.challengeId,null);assert.match(saved.callback,/^https:\/\/a\.test\/api\/integrations\/twitch\/chatbot\/managed-events\/webhook\?generation=/);
 assert.equal((await read("a")).state,"submitted");assert.equal((await read("a")).available,false);assert.equal((await read("b")).available,true);
 assert.equal(await reserve(a.context),null);
 // Only a real HMAC-verified same-host challenge may record its half.
 const signedCallback=async(kind="webhook_callback_verification",delivery="source-challenge-a",sourceId="provider-a")=>{
  const at=now+1000,stamp=new Date(at).toISOString();
  const subscription={id:sourceId,status:kind==="revocation"?"authorization_revoked":"webhook_callback_verification_pending",type:"channel.follow",version:"2",condition:{broadcaster_user_id:"100",moderator_user_id:"100"},transport:{method:"webhook",callback:saved.callback}};
  const raw=JSON.stringify(kind==="revocation"?{subscription}:{subscription,challenge:"verified-fixture-challenge"}),secret=await deriveChatbotProviderEventSecret(env,"site-a","channel.follow",saved.attemptId,true);
  const sig=createHmac("sha256",secret).update(delivery+stamp+raw).digest("hex");
  const req=new Request(saved.callback,{method:"POST",headers:{"Twitch-Eventsub-Message-Id":delivery,"Twitch-Eventsub-Message-Timestamp":stamp,"Twitch-Eventsub-Message-Signature":"sha256="+sig,"Twitch-Eventsub-Message-Type":kind,"Twitch-Eventsub-Subscription-Type":"channel.follow","Twitch-Eventsub-Subscription-Version":"2"},body:raw});
  await resolveRequestSite(req,env);const evt=await verifyChatbotProviderEvent(req,env,"site-a",at);
  return {req,evt,at};
 };
 const originalRoot=env.TWITCH_CHATBOT_EVENTSUB_SECRET;env.TWITCH_CHATBOT_EVENTSUB_SECRET="rotated-unrelated-fixture-root";
 const drift=await signedCallback();assert.equal(await receiveManagedProviderSourceCallback(env,"site-a",drift.req,drift.evt,drift.at),null);
 env.TWITCH_CHATBOT_EVENTSUB_SECRET=originalRoot;
 const challenge=await signedCallback();assert.equal(await receiveManagedProviderSourceCallback(env,"site-a",challenge.req,{...challenge.evt},challenge.at),null);
 assert.equal(await receiveManagedProviderSourceCallback(env,"site-b",challenge.req,challenge.evt,challenge.at),null);
 const first=await receiveManagedProviderSourceCallback(env,"site-a",challenge.req,challenge.evt,challenge.at);
 assert.deepEqual(first,{kind:"challenge",challenge:"verified-fixture-challenge"});
 const row=()=>sqlite.prepare("SELECT version,state,create_id,challenge_id FROM twitch_managed_provider_source_attempts WHERE site_id='site-a'").get();
 assert.deepEqual({...row()},{version:2,state:"submitted",create_id:null,challenge_id:"provider-a"});
 const duplicate=await signedCallback();assert.deepEqual(await receiveManagedProviderSourceCallback(env,"site-a",duplicate.req,duplicate.evt,duplicate.at),first);assert.equal(row().version,2);
 const revocation=await signedCallback("revocation","source-revoke-a");assert.deepEqual(await receiveManagedProviderSourceCallback(env,"site-a",revocation.req,revocation.evt,revocation.at),{kind:"revocation"});assert.equal(row().state,"revoked");
 assert.deepEqual(p.calls,["operator_access","tenant_access"]);
 const realFetch=globalThis.fetch;let appCalls=0,sourcePosts=0,failPost=false;
 globalThis.fetch=async (url,init)=>{assert.equal(String(url),"https://id.twitch.tv/oauth2/token");assert.equal(init.method,"POST");appCalls++;return Response.json({access_token:"fixture-app-access",expires_in:3600,token_type:"bearer"});};
 try{
  const fetcher=async(url,init)=>{
   if(String(url)==="https://id.twitch.tv/oauth2/validate"){const token=init.headers.Authorization.replace(/^OAuth /,"");return Response.json(token==="operator_access"?operator:{...tenant,user_id:token==="tenant_access"?"100":"300",scopes:["channel:bot","moderator:read:followers"]});}
   assert.equal(String(url),"https://api.twitch.tv/helix/eventsub/subscriptions");assert.equal(init.method,"POST");assert.equal(init.redirect,"manual");sourcePosts++;
   const body=JSON.parse(init.body);assert.equal(body.type,"channel.follow");assert.equal(body.version,"2");
   const who=body.condition.broadcaster_user_id==="300"?"b":"a",site="site-"+who;
   assert.deepEqual(body.condition,{broadcaster_user_id:who==="b"?"300":"100",moderator_user_id:who==="b"?"300":"100"});
   const r=sqlite.prepare("SELECT * FROM twitch_managed_provider_source_attempts WHERE site_id=? AND state='submitted'").get(site);assert(r);assert.equal(body.transport.callback,r.callback);assert.equal(body.transport.secret,await deriveChatbotProviderEventSecret(env,site,"channel.follow",r.attempt_id,true));
   if(failPost)return new Response("fixture uncertain",{status:500});
   const sub={id:"provider-b",status:"webhook_callback_verification_pending",...body,transport:{method:"webhook",callback:r.callback}};
   const at=r.created_at_ms,stamp=new Date(at).toISOString(),delivery="callback-b",raw=JSON.stringify({subscription:sub,challenge:"second-fixture-challenge"}),sig=createHmac("sha256",body.transport.secret).update(delivery+stamp+raw).digest("hex");
   const req=new Request(r.callback,{method:"POST",headers:{"Twitch-Eventsub-Message-Id":delivery,"Twitch-Eventsub-Message-Timestamp":stamp,"Twitch-Eventsub-Message-Signature":"sha256="+sig,"Twitch-Eventsub-Message-Type":"webhook_callback_verification","Twitch-Eventsub-Subscription-Type":"channel.follow","Twitch-Eventsub-Subscription-Version":"2"},body:raw});
   await resolveRequestSite(req,env);const evt=await verifyChatbotProviderEvent(req,env,site,at);
   assert.deepEqual(await receiveManagedProviderSourceCallback(env,site,req,evt,at),{kind:"challenge",challenge:"second-fixture-challenge"});
   return Response.json({data:[sub]},{status:202});
  };
  assert.equal((await createManagedProviderSource(env,"site-b",actor("b"),"channel.follow",b.context,false,fetcher,now)).code,"unavailable");assert.equal(sourcePosts,0);
  const completed=await createManagedProviderSource(env,"site-b",actor("b"),"channel.follow",b.context,true,fetcher,now);
  assert.deepEqual(completed,{code:"accepted",state:"matched"});
  const bRow=sqlite.prepare("SELECT state,create_id,challenge_id FROM twitch_managed_provider_source_attempts WHERE site_id='site-b'").get();assert.deepEqual({...bRow},{state:"matched",create_id:"provider-b",challenge_id:"provider-b"});
  assert.equal((await createManagedProviderSource(env,"site-b",actor("b"),"channel.follow",b.context,true,fetcher,now)).code,"unavailable");assert.equal(sourcePosts,1);
  const fresh=await read("a");assert.equal(fresh.available,true);failPost=true;
  const uncertain=await createManagedProviderSource(env,"site-a",actor("a"),"channel.follow",fresh.context,true,fetcher,now+2000);assert.deepEqual(uncertain,{code:"uncertain",state:"uncertain"});
  assert.equal((await createManagedProviderSource(env,"site-a",actor("a"),"channel.follow",fresh.context,true,fetcher,now+2000)).code,"unavailable");assert.equal(sourcePosts,2);assert.equal(appCalls,1);
  const readyB=sqlite.prepare("SELECT callback,create_id FROM twitch_managed_provider_source_attempts WHERE site_id='site-b'").get();
  assert.equal(await managedProviderSourceRuntimeAllowed(env,"site-b","channel.follow",readyB.callback,readyB.create_id,now+2100),true);
  assert.equal(await managedProviderSourceRuntimeAllowed(env,"site-a","channel.follow",readyB.callback,readyB.create_id,now+2100),false);
  env.TWITCH_MANAGED_PROVIDER_SOURCE_READY=undefined;assert.equal(await managedProviderSourceRuntimeAllowed(env,"site-b","channel.follow",readyB.callback,readyB.create_id,now+2100),false);env.TWITCH_MANAGED_PROVIDER_SOURCE_READY="enabled";
  sqlite.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='site-b'");assert.equal(await managedProviderSourceRuntimeAllowed(env,"site-b","channel.follow",readyB.callback,readyB.create_id,now+2100),false);sqlite.exec("UPDATE site_memberships SET role='admin' WHERE site_id='site-b'");
  const newTime=now+130000,ra=await readManagedProviderSourceCandidate(env,"site-a",actor("a"),"channel.follow",newTime),rb=await readManagedProviderSourceCandidate(env,"site-b",actor("b"),"channel.follow",newTime);
  assert.equal(ra.canReconcile,true);assert.equal(rb.active,true);assert.equal(rb.canDelete,true);
  let inventoryReads=0,deletes=0;
  const cleanupFetcher=async(url,init)=>{
   if(String(url)==="https://id.twitch.tv/oauth2/validate"){const token=init.headers.Authorization.replace(/^OAuth /,"");return Response.json(token==="operator_access"?operator:{...tenant,user_id:token==="tenant_access"?"100":"300",scopes:["channel:bot","moderator:read:followers"]});}
   const u=new URL(String(url));assert.equal(u.origin,"https://api.twitch.tv");assert.equal(u.pathname,"/helix/eventsub/subscriptions");assert.equal(init.redirect,"manual");
   if(init.method==="DELETE"){deletes++;assert.equal(u.searchParams.get("id"),readyB.create_id);return new Response(null,{status:204});}
   assert.equal(init.method,"GET");inventoryReads++;
   if(u.searchParams.get("type")==="channel.follow")return Response.json({data:[],pagination:{}});
   assert.equal(u.searchParams.get("subscription_id"),readyB.create_id);
   return Response.json({data:[{id:readyB.create_id,type:"channel.follow",version:"2",status:"enabled",condition:{broadcaster_user_id:"300",moderator_user_id:"300"},transport:{method:"webhook",callback:readyB.callback}}],pagination:{}});
  };
  assert.equal((await reconcileManagedProviderSource(env,"site-a",actor("a"),"channel.follow",ra.context,false,cleanupFetcher,newTime)).code,"unavailable");assert.equal(inventoryReads,0);
  assert.deepEqual(await reconcileManagedProviderSource(env,"site-a",actor("a"),"channel.follow",ra.context,true,cleanupFetcher,newTime),{code:"accepted",state:"absent"});assert.equal(inventoryReads,1);
  assert.equal((await readManagedProviderSourceCandidate(env,"site-a",actor("a"),"channel.follow",newTime)).available,true);
  assert.deepEqual(await deleteManagedProviderSource(env,"site-b",actor("b"),"channel.follow",rb.context,true,cleanupFetcher,newTime),{code:"accepted",state:"deleted"});assert.equal(deletes,1);assert.equal(inventoryReads,2);
  assert.equal(await managedProviderSourceRuntimeAllowed(env,"site-b","channel.follow",readyB.callback,readyB.create_id,newTime),false);assert.equal(sourcePosts,2);
  // Exact Twitch incoming-raid inventory has blank outgoing broadcaster.
  // Verification-failed provider creation cannot be re-sent or promoted as
  // matched. Recover only the authenticated own callback ID after lease;
  // explicitly delete the failed subscription and verify local terminal state.
  env.TWITCH_MANAGED_PROVIDER_RAID_READY="enabled";
  let raidPosts=0,raidInventory=0,raidDeletes=0,failedRaid=null;
  const raidFetcher=async(url,init)=>{
   if(String(url)==="https://id.twitch.tv/oauth2/validate"){const token=init.headers.Authorization.replace(/^OAuth /,"");return Response.json(token==="operator_access"?operator:{...tenant,user_id:token==="tenant_access"?"100":"300",scopes:["channel:bot","moderator:read:followers"]});}
   const u=new URL(String(url));assert.equal(u.origin,"https://api.twitch.tv");assert.equal(u.pathname,"/helix/eventsub/subscriptions");
   if(init.method==="POST"){raidPosts++;const body=JSON.parse(init.body);assert.deepEqual(body.condition,{to_broadcaster_user_id:"100"});failedRaid={id:"raid-failed-a",status:"webhook_callback_verification_failed",type:"channel.raid",version:"1",condition:{to_broadcaster_user_id:"100",from_broadcaster_user_id:""},transport:{method:"webhook",callback:body.transport.callback}};return new Response(null,{status:500});}
   if(init.method==="DELETE"){raidDeletes++;assert.equal(u.searchParams.get("id"),failedRaid.id);return new Response(null,{status:204});}
   assert.equal(init.method,"GET");raidInventory++;assert.ok(u.searchParams.get("type")==="channel.raid"||u.searchParams.get("subscription_id")===failedRaid.id);return Response.json({data:[failedRaid],pagination:{}});
  };
  const raidPreview=await readManagedProviderSourceCandidate(env,"site-a",actor("a"),"channel.raid",now+3000);
  assert.equal(raidPreview.available,true);
  assert.deepEqual(await createManagedProviderSource(env,"site-a",actor("a"),"channel.raid",raidPreview.context,true,raidFetcher,now+3000),{code:"uncertain",state:"uncertain"});assert.equal(raidPosts,1);
  const raidEarly=await readManagedProviderSourceCandidate(env,"site-a",actor("a"),"channel.raid",now+4000);assert.equal(raidEarly.canReconcile,false);
  assert.equal((await reconcileManagedProviderSource(env,"site-a",actor("a"),"channel.raid",raidEarly.context,true,raidFetcher,now+4000)).code,"unavailable");assert.equal(raidInventory,0);
  const raidExpired=await readManagedProviderSourceCandidate(env,"site-a",actor("a"),"channel.raid",newTime);assert.equal(raidExpired.canReconcile,true);assert.equal(raidExpired.canDelete,false);
  assert.deepEqual(await reconcileManagedProviderSource(env,"site-a",actor("a"),"channel.raid",raidExpired.context,true,raidFetcher,newTime),{code:"uncertain",state:"uncertain"});assert.equal(raidInventory,1);
  const raidRow=sqlite.prepare("SELECT state,create_id,challenge_id FROM twitch_managed_raid_source_attempts WHERE site_id='site-a'").get();assert.deepEqual({...raidRow},{state:"uncertain",create_id:failedRaid.id,challenge_id:null});assert.equal(await managedProviderSourceRuntimeAllowed(env,"site-a","channel.raid",failedRaid.transport.callback,failedRaid.id,newTime),false);
  // The fake lifecycle clock must advance past the timestamp committed by
  // reconcile. Its service includes actual async elapsed milliseconds.
  // Reusing newTime may go backwards on a slower CI host and the real CAS
  // correctly fails closed. Prove a deliberately stale clock sends no DELETE,
  // then prove terminal cleanup using a fresh monotonic fixture timestamp.
  const observedAt=sqlite.prepare("SELECT updated_at_ms FROM twitch_managed_raid_source_attempts WHERE site_id='site-a'").get().updated_at_ms;
  const staleAt=observedAt-1000;
  const staleCleanup=await readManagedProviderSourceCandidate(env,"site-a",actor("a"),"channel.raid",staleAt);
  assert.equal(staleCleanup.canDelete,true);
  assert.equal((await deleteManagedProviderSource(env,"site-a",actor("a"),"channel.raid",staleCleanup.context,true,raidFetcher,staleAt)).code,"uncertain");
  assert.equal(raidDeletes,0);assert.equal(sqlite.prepare("SELECT state FROM twitch_managed_raid_source_attempts WHERE site_id='site-a'").get().state,"uncertain");
  const cleanupAt=observedAt+1000,raidCleanup=await readManagedProviderSourceCandidate(env,"site-a",actor("a"),"channel.raid",cleanupAt);assert.equal(raidCleanup.canDelete,true);assert.equal(raidCleanup.active,false);
  assert.deepEqual(await deleteManagedProviderSource(env,"site-a",actor("a"),"channel.raid",raidCleanup.context,true,raidFetcher,cleanupAt),{code:"accepted",state:"deleted"});assert.equal(raidDeletes,1);assert.equal(raidPosts,1);
  const closedAt=sqlite.prepare("SELECT updated_at_ms FROM twitch_managed_raid_source_attempts WHERE site_id='site-a'").get().updated_at_ms;
  assert.equal((await readManagedProviderSourceCandidate(env,"site-a",actor("a"),"channel.raid",closedAt+1)).available,true);

 }finally{globalThis.fetch=realFetch;}
 assert.equal(sqlite.prepare("SELECT count(*) n FROM chatbot_provider_event_subscriptions").get().n,0);
 assert.equal(sqlite.prepare("SELECT count(*) n FROM chatbot_provider_aggregate_subscriptions").get().n,0);
});
