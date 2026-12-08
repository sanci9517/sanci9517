import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {managedBotRegistrationRoute,MANAGED_REGISTRATION_ADMIN_PATH} from "../src/routes/admin/managed-bot-registration.ts";
import {hashTenantSessionToken,generateTenantSessionToken} from "../src/core/auth/session.ts";
import {encryptTwitchToken} from "../src/core/twitch-crypto.ts";
import {createManagedBotOperatorGrantStore} from "../src/core/twitch-managed-bot-operator-store.ts";
import {prepareInitialManagedBotGrant,prepareReplacementManagedBotGrant} from "../src/core/twitch-managed-bot-renewal.ts";
import {readManagedRegistrationPreflight} from "../src/core/twitch-managed-bot-registration-preflight.ts";
import {managedRegistrationAvailability,readManagedBotRegistrationStatus,startManagedBotRegistration,reconcileManagedBotRegistration,recoverManagedBotRegistration} from "../src/core/twitch-managed-bot-registration-service.ts";
import {readCurrentManagedRegistration,reserveManagedRegistration,persistCorrelatedManagedRegistrationChallenge,persistCorrelatedManagedRegistrationRevocation} from "../src/core/twitch-managed-bot-registration-store.ts";
import {deriveManagedTwitchEventSubSecret,verifyManagedTwitchRegistrationChallenge,verifyManagedTwitchRegistrationRevocation} from "../src/core/twitch-managed-bot-eventsub-correlation.ts";
const migration=n=>readFileSync(new URL("../scripts/pending/"+n+".sql",import.meta.url),"utf8");
const migrations=["0054_twitch_managed_bot_registration","0055_twitch_managed_bot_operator_grant","0057_twitch_managed_bot_registration_correlation","0058_twitch_managed_chatbot_commands","0060_twitch_managed_registration_recovery","0061_twitch_managed_registration_paired_recovery","0067_twitch_managed_registration_reconnect_recovery"].map(migration);
const now=Date.parse("2030-01-01T00:00:00Z");
const callback="https://example.test/api/integrations/twitch/chatbot/webhook",root="test_managed_webhook_root_secret_1234567890";
const operator={client_id:"client",user_id:"200",login:"managedbot",scopes:["user:read:chat","user:write:chat","user:bot"],expires_in:7200};
const tenant={client_id:"client",user_id:"100",login:"creator",scopes:["channel:bot"],expires_in:7200};
let seedCounter=0;
async function setup({correlation=true,clock=now}={}){
  const sqlite=new DatabaseSync(":memory:");sqlite.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT NOT NULL DEFAULT 'active');INSERT INTO sites(id) VALUES('site-a'),('site-other');
    CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT NOT NULL UNIQUE REFERENCES sites(id),broadcaster_id TEXT NOT NULL,status TEXT NOT NULL,scopes_json TEXT NOT NULL,access_token_ciphertext TEXT NOT NULL,access_token_iv TEXT NOT NULL,refresh_token_ciphertext TEXT NOT NULL,refresh_token_iv TEXT NOT NULL,access_token_expires_at TEXT NOT NULL,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT);
    CREATE TABLE bot_connections(site_id TEXT PRIMARY KEY,status TEXT NOT NULL);
    CREATE TABLE chatbot_subscriptions(site_id TEXT PRIMARY KEY,status TEXT NOT NULL);`);
  const reads=[],writes=[];
  const DB={prepare(sql){
    const stmt=sqlite.prepare(sql),query=args=>({first:async()=>{reads.push(sql);return stmt.get(...args)??null;},run:async()=>{writes.push(sql);return {success:true,meta:{changes:Number(stmt.run(...args).changes)}};}});
    return {...query([]),bind:(...args)=>query(args)};
  }};
  const env={DB,TWITCH_CLIENT_ID:"client",TWITCH_CLIENT_SECRET:"test_secret_"+(++seedCounter),TWITCH_TOKEN_ENCRYPTION_KEY:"tenant_encryption_key",TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY:"operator_separate_encryption_key_1234",TWITCH_MANAGED_BOT_ENABLED:"enabled",TWITCH_MANAGED_BOT_SCHEMA_READY:"enabled",TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE:"d1",TWITCH_MANAGED_BOT_REGISTRATION_READY:"enabled",TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL:callback,TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET:root,TWITCH_MANAGED_BOT_USER_ID:"200"};
  const ciphertext=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,"tenant_access");
  sqlite.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run("connection-a","site-a","100","connected",'["channel:bot"]',ciphertext.ciphertext,ciphertext.iv,"refresh-placeholder","iv-placeholder",new Date(clock+7200000).toISOString(),null,null,null);
  sqlite.exec(migrations[0]);sqlite.exec(migrations[1]);if(correlation){sqlite.exec(migrations[2]);sqlite.exec(migrations[3]);sqlite.exec(migrations[4]);sqlite.exec(migrations[5]);sqlite.exec(migrations[6]);}
  const initial=await prepareInitialManagedBotGrant(env,"operator_access","operator_refresh",async()=>Response.json(operator),clock);
  assert.equal(initial.code,"prepared");const r=initial.row;
  sqlite.prepare("INSERT INTO twitch_managed_bot_operator_grant VALUES(1,?,?,?,?,?,?,?,?,?,?)").run(r.generation,r.revision,r.status,r.clientId,r.botUserId,r.verifiedAt,r.expiresAt,r.nextValidationDueAt,r.ciphertext,r.iv);
  return {sqlite,env,reads,writes};
}
async function advanceOperator(env,at){
 const store=createManagedBotOperatorGrantStore(env.DB),previous=await store.read();
 const prepared=await prepareReplacementManagedBotGrant(env,previous,"operator_access_"+(previous.generation+1),"operator_refresh_"+(previous.generation+1),async()=>Response.json(operator),at);
 assert.equal(prepared.code,"prepared");assert.equal(await store.compareAndSwap(previous.revision,prepared.row),true);
 return prepared.row.generation;
}
const subscription=(status="webhook_callback_verification_pending",overrides={})=>({id:"sub-1",status,type:"channel.chat.message",version:"1",condition:{broadcaster_user_id:"100",user_id:"200"},transport:{method:"webhook",callback},...overrides});
const created=(status,overrides)=>Response.json({data:[subscription(status,overrides)]},{status:202});
function stub(t,{onCreate=()=>created(),onGet=()=>Response.json({data:[subscription("enabled")]}),onAppToken}={}){
  const calls=[];
  const old=globalThis.fetch;
  globalThis.fetch=async(url,input)=>{
    const target=new URL(url),method=input.method;assert.equal(input.redirect,"manual");assert.ok(input.signal);
    if(target.origin==="https://id.twitch.tv"&&target.pathname==="/oauth2/validate"){
      const token=input.headers.Authorization;calls.push({kind:"validate",token});assert.equal(method,"GET");return Response.json(token.startsWith("OAuth operator_access")?operator:token==="OAuth peer_access"?{...tenant,user_id:"300"}:tenant);
    }
    if(target.origin==="https://id.twitch.tv"&&target.pathname==="/oauth2/token"){
      calls.push({kind:"app-token"});assert.equal(method,"POST");assert.equal(new URLSearchParams(input.body).get("grant_type"),"client_credentials");onAppToken?.();return Response.json({access_token:"app_access",expires_in:7200,token_type:"bearer"});
    }
    assert.equal(target.origin,"https://api.twitch.tv");assert.equal(target.pathname,"/helix/eventsub/subscriptions");assert.equal(input.headers.Authorization,"Bearer app_access");
    if(method==="POST"){const body=JSON.parse(input.body);calls.push({kind:"create",body});return onCreate(body);}
    assert.equal(method,"GET");assert.equal(target.searchParams.get("subscription_id"),"sub-1");calls.push({kind:"read"});return onGet();
  };
  t.after(()=>{globalThis.fetch=old;});return calls;
}
async function signAndPersist(env,record,when,revocation=false){
  const secret=await deriveManagedTwitchEventSubSecret(root,record),timestamp=new Date(when).toISOString(),delivery=(revocation?"revoke-":"delivery-")+record.attemptId.slice(0,8);
  const body=JSON.stringify(revocation?{subscription:subscription("authorization_revoked")}:{challenge:"challenge-value",subscription:subscription()});
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const sig=Buffer.from(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(delivery+timestamp+body))).toString("hex");
  const request=new Request(callback,{method:"POST",headers:{"Twitch-Eventsub-Message-Id":delivery,"Twitch-Eventsub-Message-Timestamp":timestamp,"Twitch-Eventsub-Message-Signature":"sha256="+sig,"Twitch-Eventsub-Message-Type":revocation?"revocation":"webhook_callback_verification","Twitch-Eventsub-Subscription-Type":"channel.chat.message","Twitch-Eventsub-Subscription-Version":"1"},body});
  if(revocation){const proof=await verifyManagedTwitchRegistrationRevocation(request,root,record,record.subscriptionId,when);return persistCorrelatedManagedRegistrationRevocation(env.DB,record,proof,when);}
  const proof=await verifyManagedTwitchRegistrationChallenge(request,root,record,when);
  return persistCorrelatedManagedRegistrationChallenge(env.DB,record,proof,when);
}
const current=async env=>(await readCurrentManagedRegistration(env.DB,"site-a")).record;
const count=(calls,kind)=>calls.filter(c=>c.kind===kind).length;
function redacted(result){assert.deepEqual(Object.keys(result).sort(),["active","code","phase"]);assert.equal(result.active,false);assert.doesNotMatch(JSON.stringify(result),/sub-1|operator_access|app_access|tenant_access|root_secret|connection-a/);}
test("gates fail before storage/provider, including equal private/root secrets and missing correlation schema",async t=>{
  const {env,reads,writes}=await setup(),calls=stub(t);
  for(const key of ["TWITCH_MANAGED_BOT_ENABLED","TWITCH_MANAGED_BOT_SCHEMA_READY","TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE","TWITCH_MANAGED_BOT_REGISTRATION_READY"]){
    const blocked={...env,[key]:undefined};assert.equal(managedRegistrationAvailability(blocked),"disabled");
    for(const action of [readManagedBotRegistrationStatus,startManagedBotRegistration,reconcileManagedBotRegistration,recoverManagedBotRegistration])assert.equal((await action(blocked,"site-a",now)).code,"disabled");
  }
  for(const config of [{TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET:"short"},{TWITCH_CHATBOT_EVENTSUB_SECRET:root},{TWITCH_EVENTSUB_SECRET:root},{TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL:"https://evil.invalid/wrong"}]){
    assert.equal((await startManagedBotRegistration({...env,...config},"site-a",now)).code,"configuration_invalid");
  }
  assert.equal((await startManagedBotRegistration(env,"site-a' OR 1=1",now)).code,"configuration_invalid");
  assert.deepEqual(reads,[]);assert.deepEqual(writes,[]);assert.deepEqual(calls,[]);
  const missing=await setup({correlation:false});
  assert.equal((await startManagedBotRegistration(missing.env,"site-a",now)).code,"storage_unavailable");assert.deepEqual(missing.writes,[]);assert.deepEqual(calls,[]);
});
test("start reserves and durably submits before one create; status is local, exact reconcile needs signed challenge",async t=>{
  const {env,sqlite,writes}=await setup();
  const calls=stub(t,{onCreate:async body=>{
    const row=await current(env);assert.equal(row.state,"submitted");
    assert.equal(body.transport.callback,callback);assert.equal(body.transport.secret,await deriveManagedTwitchEventSubSecret(root,row));
    assert.deepEqual(body.condition,{broadcaster_user_id:"100",user_id:"200"});
    assert.doesNotMatch(JSON.stringify(row),new RegExp(body.transport.secret));return created();
  }});
  assert.equal((await readManagedBotRegistrationStatus(env,"site-a",now)).code,"not_registered");assert.deepEqual(calls,[]);
  const started=await startManagedBotRegistration(env,"site-a",now);redacted(started);
  assert.equal(started.code,"registration_pending");assert.equal(started.phase,"pending_verification");assert.equal(count(calls,"create"),1);
  const beforeWrites=writes.length,beforeCalls=calls.length;
  assert.equal((await readManagedBotRegistrationStatus(env,"site-a",now+1000)).code,"registration_pending");
  assert.equal(writes.length,beforeWrites);assert.equal(calls.length,beforeCalls);
  assert.equal((await startManagedBotRegistration(env,"site-a",now+1000)).code,"existing_attempt");assert.equal(count(calls,"create"),1);
  assert.equal((await reconcileManagedBotRegistration(env,"site-a",now+1000)).code,"registration_pending");assert.equal(count(calls,"read"),0);
  const challenge=await signAndPersist(env,await current(env),now+2000);assert.equal(challenge.ok,true);assert.equal(challenge.challenge,"challenge-value");
  assert.equal((await readManagedBotRegistrationStatus(env,"site-a",now+3000)).code,"reconcile_required");
  const reconciled=await reconcileManagedBotRegistration(env,"site-a",now+3000);redacted(reconciled);assert.equal(reconciled.code,"provider_enabled");assert.equal(count(calls,"read"),1);assert.equal(count(calls,"create"),1);
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM chatbot_subscriptions").get().n,0);
});
test("early signed challenge while POST is in flight correlates independent create response",async t=>{
  const {env}=await setup();
  const calls=stub(t,{onCreate:async()=>{
    const row=await current(env);assert.equal(row.state,"submitted");
    const persisted=await signAndPersist(env,row,row.updatedAtMs);assert.equal(persisted.ok,true);assert.equal(persisted.record.state,"submitted");
    return created("enabled");
  }});
  const response=await startManagedBotRegistration(env,"site-a",now);redacted(response);assert.equal(response.code,"reconcile_required");assert.equal(response.phase,"verified");
  assert.equal(count(calls,"create"),1);assert.equal(count(calls,"read"),0);
  assert.equal((await reconcileManagedBotRegistration(env,"site-a",now+1000)).code,"provider_enabled");
});
test("parallel start and repeated explicit action produce at most one create",async t=>{
  const {env}=await setup(),calls=stub(t);
  const results=await Promise.all([startManagedBotRegistration(env,"site-a",now),startManagedBotRegistration(env,"site-a",now)]);
  assert.equal(count(calls,"create"),1);assert.equal(results.filter(r=>r.phase==="pending_verification").length,1);
  assert.equal((await startManagedBotRegistration(env,"site-a",now+1000)).code,"existing_attempt");assert.equal(count(calls,"create"),1);
  assert.equal((await readManagedBotRegistrationStatus(env,"site-other",now+1000)).code,"not_registered");
});
test("ambiguous create freezes durable attempt; no retry or deletion",async t=>{
  const {env}=await setup(),calls=stub(t,{onCreate:()=>{throw Error("provider uncertain app_access");}});
  const r=await startManagedBotRegistration(env,"site-a",now);redacted(r);assert.equal(r.code,"operator_recovery_required");assert.equal(r.phase,"uncertain");
  assert.equal((await current(env)).state,"uncertain");
  assert.equal((await startManagedBotRegistration(env,"site-a",now+1000)).code,"operator_recovery_required");
  assert.equal((await reconcileManagedBotRegistration(env,"site-a",now+200000)).code,"operator_recovery_required");
  assert.equal(count(calls,"create"),1);assert.equal(count(calls,"read"),0);
});
test("binding changes after create force uncertainty instead of persisting unsafe observation",async t=>{
  const {env,sqlite}=await setup(),calls=stub(t,{onCreate:()=>{
    sqlite.exec("UPDATE site_twitch_connections SET scopes_json='[]' WHERE site_id='site-a'");return created();
  }});
  assert.equal((await startManagedBotRegistration(env,"site-a",now)).phase,"uncertain");
  assert.equal((await current(env)).state,"uncertain");assert.equal(count(calls,"create"),1);
});
test("explicit reconciliation cancels expired reserved attempt only, then new explicit start required",async t=>{
  const {env}=await setup(),calls=stub(t);
  const proof=await readManagedRegistrationPreflight(env,"site-a",fetch,now);assert.equal(proof.ok,true);
  const reserved=await reserveManagedRegistration(env.DB,proof.snapshot,proof.grant,"a".repeat(32),now+1000);assert.equal(reserved.ok,true);
  assert.equal((await startManagedBotRegistration(env,"site-a",now+2000)).code,"existing_attempt");
  assert.equal((await reconcileManagedBotRegistration(env,"site-a",now+121001)).code,"cancelled");assert.equal(count(calls,"create"),0);
  assert.equal((await readManagedBotRegistrationStatus(env,"site-a",now+122000)).code,"not_registered");
  assert.equal((await startManagedBotRegistration(env,"site-a",now+122000)).code,"registration_pending");assert.equal(count(calls,"create"),1);
});
test("provider status/mismatch never activates; reconcile rechecks binding after exact GET",async t=>{
  const {env,sqlite}=await setup();let mode="pending";
  const calls=stub(t,{onGet:()=>{
    if(mode==="pending")return Response.json({data:[subscription()]});
    if(mode==="mismatch")return Response.json({data:[subscription("enabled",{id:"different"})]});
    sqlite.exec("UPDATE site_twitch_connections SET scopes_json='[]' WHERE site_id='site-a'");return Response.json({data:[subscription("enabled")]});
  }});
  assert.equal((await startManagedBotRegistration(env,"site-a",now)).code,"registration_pending");
  assert.equal((await signAndPersist(env,await current(env),now+1000)).ok,true);
  for(const [m,code] of [["pending","provider_not_enabled"],["mismatch","provider_unavailable"],["drift","connection_changed"]]){
    mode=m;const r=await reconcileManagedBotRegistration(env,"site-a",now+2000);redacted(r);assert.equal(r.code,code);
  }
  assert.equal(count(calls,"create"),1);assert.equal(count(calls,"read"),3);
});

test("0060 explicit same-connection recovery checks the provider exactly once and preserves signed registration and immutable proofs",async t=>{
 const {env,sqlite}=await setup();let mode="pending";const calls=stub(t,{onGet:()=>{
  if(mode==="pending")return Response.json({data:[subscription()]});
  if(mode==="wrong")return Response.json({data:[subscription("enabled",{condition:{broadcaster_user_id:"999",user_id:"200"}})]});
  if(mode==="drift")sqlite.exec("UPDATE site_twitch_connections SET access_token_expires_at='2030-01-01T04:00:00Z' WHERE site_id='site-a'");
  return Response.json({data:[subscription("enabled")]});
 }});
 assert.equal((await startManagedBotRegistration(env,"site-a",now)).code,"registration_pending");
 assert.equal((await signAndPersist(env,await current(env),now+1000)).ok,true);
 const original=await current(env),secret=await deriveManagedTwitchEventSubSecret(root,original),signed=sqlite.prepare("SELECT * FROM twitch_managed_registration_challenge_proofs").get();
 const snapshot=()=>sqlite.prepare("SELECT * FROM twitch_managed_registration_recovery_proofs").all();
 sqlite.exec("UPDATE site_twitch_connections SET access_token_expires_at='2030-01-01T03:00:00Z' WHERE site_id='site-a'");
 assert.notEqual(sqlite.prepare("SELECT generation FROM twitch_managed_channel_generations WHERE site_id='site-a'").get().generation,original.channelGeneration);
 const before=calls.length;assert.equal((await readManagedBotRegistrationStatus(env,"site-a",now+2000)).code,"recovery_required");assert.equal(calls.length,before);assert.equal((await reconcileManagedBotRegistration(env,"site-a",now+2000)).code,"recovery_required");assert.equal(calls.length,before);
 assert.equal((await recoverManagedBotRegistration(env,"site-other",now+2000)).code,"not_registered");assert.deepEqual(snapshot(),[]);assert.equal(calls.length,before);
 for(const [m,expected] of [["pending","provider_not_enabled"],["wrong","provider_unavailable"],["drift","connection_changed"]]){
  mode=m;const r=await recoverManagedBotRegistration(env,"site-a",now+3000);redacted(r);assert.equal(r.code,expected);assert.deepEqual(snapshot(),[]);
 }
 mode="enabled";const beforeSuccess=count(calls,"read"),result=await recoverManagedBotRegistration(env,"site-a",now+4000);
 assert.equal(result.code,"recovered",JSON.stringify(result));redacted(result);assert.equal(count(calls,"read"),beforeSuccess+1);assert.equal(count(calls,"create"),1);
 const [attestation]=snapshot();assert.equal(attestation.attempt_id,original.attemptId);assert.equal(attestation.registration_version,original.version);assert.equal(attestation.subscription_id,original.subscriptionId);assert.equal(attestation.current_generation,sqlite.prepare("SELECT generation FROM twitch_managed_channel_generations WHERE site_id='site-a'").get().generation);
 assert.equal(attestation.channel_connection_id,"connection-a");assert.ok(attestation.verified_at_ms>=attestation.validated_at_ms&&attestation.grant_expires_at_ms>attestation.verified_at_ms);
 assert.deepEqual(await current(env),original);assert.equal(await deriveManagedTwitchEventSubSecret(root,await current(env)),secret);assert.deepEqual(sqlite.prepare("SELECT * FROM twitch_managed_registration_challenge_proofs").get(),signed);
 assert.throws(()=>sqlite.exec("UPDATE twitch_managed_registration_recovery_proofs SET verified_at_ms=verified_at_ms+1"),/immutable_managed_registration_recovery/);
 assert.throws(()=>sqlite.exec("DELETE FROM twitch_managed_registration_recovery_proofs"),/immutable_managed_registration_recovery/);
 const callsAfter=calls.length;
 assert.equal((await readManagedBotRegistrationStatus(env,"site-a",now+5000)).code,"reconcile_required");
 assert.equal((await recoverManagedBotRegistration(env,"site-a",now+5000)).code,"reconcile_required");assert.equal(calls.length,callsAfter);assert.deepEqual(snapshot(),[attestation]);
 assert.equal((await reconcileManagedBotRegistration(env,"site-a",now+6000)).code,"provider_enabled");
 assert.equal(sqlite.prepare("SELECT count(*) AS n FROM chatbot_subscriptions").get().n,0);
 // A legacy channel-only proof cannot be combined with a newer operator.
 await advanceOperator(env,now+7000);
 assert.equal((await readManagedBotRegistrationStatus(env,"site-a",now+7001)).code,"recovery_required");
 const pre=calls.length;assert.equal((await reconcileManagedBotRegistration(env,"site-a",now+7001)).code,"recovery_required");
 assert.equal(calls.length,pre);assert.deepEqual(snapshot(),[attestation]);
 assert.equal(sqlite.prepare("SELECT count(*) n FROM twitch_managed_registration_paired_recovery_proofs").get().n,0);
 assert.equal((await recoverManagedBotRegistration(env,"site-a",now+8000)).code,"recovered");
 const pair=sqlite.prepare("SELECT * FROM twitch_managed_registration_paired_recovery_proofs").get();
 assert.equal(pair.current_channel_generation,attestation.current_generation);assert.equal(pair.current_operator_generation,2);
 assert.deepEqual(snapshot(),[attestation]);assert.deepEqual(await current(env),original);
});

test("0060 revocation received during exact provider GET cannot be recovered or replayed",async t=>{
 const {env,sqlite}=await setup();let original;
 const calls=stub(t,{onGet:async()=>{
  const revoked=await signAndPersist(env,original,now+3000,true);assert.equal(revoked.ok,true);
  return Response.json({data:[subscription("enabled")]});
 }});
 assert.equal((await startManagedBotRegistration(env,"site-a",now)).code,"registration_pending");
 assert.equal((await signAndPersist(env,await current(env),now+1000)).ok,true);original=await current(env);
 sqlite.exec("UPDATE site_twitch_connections SET access_token_expires_at='2030-01-01T03:00:00Z' WHERE site_id='site-a'");
 assert.equal((await readManagedBotRegistrationStatus(env,"site-a",now+2000)).code,"recovery_required");
 const r=await recoverManagedBotRegistration(env,"site-a",now+3000);redacted(r);assert.equal(r.code,"connection_changed");
 assert.equal(sqlite.prepare("SELECT count(*) n FROM twitch_managed_registration_recovery_proofs").get().n,0);
 assert.equal((await readManagedBotRegistrationStatus(env,"site-a",now+4000)).phase,"revoked");
 const before=calls.length;assert.equal((await recoverManagedBotRegistration(env,"site-a",now+4000)).code,"operator_recovery_required");assert.equal(calls.length,before);assert.equal(count(calls,"create"),1);
});

test("0061 attests each exact current paired generation only by explicit recovery; original HMAC and proof stay intact",async t=>{
 const {env,sqlite}=await setup();let mode="enabled";const calls=stub(t,{onGet:async()=>{
  if(mode==="op-race")await advanceOperator(env,now+5000);
  if(mode==="channel-race")sqlite.exec("UPDATE site_twitch_connections SET access_token_expires_at='2030-01-01T04:00:00Z' WHERE site_id='site-a'");
  if(mode==="wrong")return Response.json({data:[subscription("enabled",{condition:{broadcaster_user_id:"999",user_id:"200"}})]});
  if(mode==="pending")return Response.json({data:[subscription()]});
  return Response.json({data:[subscription("enabled")]});
 }});
 assert.equal((await startManagedBotRegistration(env,"site-a",now)).code,"registration_pending");
 assert.equal((await signAndPersist(env,await current(env),now+1000)).ok,true);
 const original=await current(env),secret=await deriveManagedTwitchEventSubSecret(root,original),signed=sqlite.prepare("SELECT * FROM twitch_managed_registration_challenge_proofs").get();
 const rows=()=>sqlite.prepare("SELECT * FROM twitch_managed_registration_paired_recovery_proofs ORDER BY current_operator_generation,verified_at_ms").all();
 sqlite.exec("UPDATE site_twitch_connections SET access_token_expires_at='2030-01-01T03:00:00Z' WHERE site_id='site-a'");
 await advanceOperator(env,now+2000);
 const oldCalls=calls.length;
 assert.equal((await readManagedBotRegistrationStatus(env,"site-a",now+2100)).code,"recovery_required");
 assert.equal((await reconcileManagedBotRegistration(env,"site-a",now+2100)).code,"recovery_required");
 assert.equal((await recoverManagedBotRegistration(env,"site-other",now+2100)).code,"not_registered");assert.equal(calls.length,oldCalls);
 for(const [m,expected,when] of [["pending","provider_not_enabled",3000],["wrong","provider_unavailable",4000],["op-race","connection_changed",5000],["channel-race","connection_changed",6000]]){
  mode=m;const r=await recoverManagedBotRegistration(env,"site-a",now+when);assert.equal(r.code,expected,JSON.stringify(r));assert.deepEqual(rows(),[]);
 }
 mode="enabled";const reads=count(calls,"read");
 const result=await recoverManagedBotRegistration(env,"site-a",now+7000);
 assert.equal(result.code,"recovered",JSON.stringify(result));redacted(result);assert.equal(count(calls,"read"),reads+1);assert.equal(count(calls,"create"),1);
 const [first]=rows();assert.equal(first.current_operator_generation,3);assert.equal(first.current_channel_generation,sqlite.prepare("SELECT generation FROM twitch_managed_channel_generations WHERE site_id='site-a'").get().generation);
 assert.equal(first.site_id,original.siteId);assert.equal(first.attempt_id,original.attemptId);assert.equal(first.subscription_id,original.subscriptionId);
 assert.deepEqual(await current(env),original);assert.equal(await deriveManagedTwitchEventSubSecret(root,await current(env)),secret);assert.deepEqual(sqlite.prepare("SELECT * FROM twitch_managed_registration_challenge_proofs").get(),signed);
 assert.throws(()=>sqlite.exec("UPDATE twitch_managed_registration_paired_recovery_proofs SET verified_at_ms=verified_at_ms+1"),/immutable_managed_registration_paired_recovery/);
 assert.throws(()=>sqlite.exec("DELETE FROM twitch_managed_registration_paired_recovery_proofs"),/immutable_managed_registration_paired_recovery/);
 assert.equal((await reconcileManagedBotRegistration(env,"site-a",now+8000)).code,"provider_enabled");
 const after=calls.length;assert.equal((await recoverManagedBotRegistration(env,"site-a",now+8100)).code,"reconcile_required");assert.equal(calls.length,after);
 // Subsequent operator-only change cannot mix previous pair proof with current operator.
 await advanceOperator(env,now+9000);
 assert.equal((await readManagedBotRegistrationStatus(env,"site-a",now+9100)).code,"recovery_required");
 assert.equal((await recoverManagedBotRegistration(env,"site-a",now+10000)).code,"recovered");
 assert.equal(rows().length,2);assert.equal(rows()[1].current_operator_generation,4);assert.equal(rows()[1].current_channel_generation,first.current_channel_generation);
 // Subsequent channel-only change with newer operator also requires a paired proof.
 sqlite.exec("UPDATE site_twitch_connections SET access_token_expires_at='2030-01-01T05:00:00Z' WHERE site_id='site-a'");
 assert.equal((await readManagedBotRegistrationStatus(env,"site-a",now+11000)).code,"recovery_required");
 assert.equal((await recoverManagedBotRegistration(env,"site-a",now+12000)).code,"recovered");
 assert.equal(rows().length,3);assert.notEqual(rows()[2].current_channel_generation,first.current_channel_generation);assert.equal(rows()[2].current_operator_generation,4);
 assert.equal(sqlite.prepare("SELECT count(*) n FROM twitch_managed_registration_recovery_proofs").get().n,0);
 assert.equal(count(calls,"create"),1);
 // The original signed revocation is still authoritative after all recoveries.
 assert.equal((await signAndPersist(env,original,now+13000,true)).ok,true);
 assert.equal((await readManagedBotRegistrationStatus(env,"site-a",now+14000)).phase,"revoked");
 assert.equal((await recoverManagedBotRegistration(env,"site-a",now+14000)).code,"operator_recovery_required");
});
test("paired recovery requires original tenant, broadcaster, client and bot identity and no conflicts",async t=>{
 const {env,sqlite}=await setup();const calls=stub(t);
 assert.equal((await startManagedBotRegistration(env,"site-a",now)).code,"registration_pending");assert.equal((await signAndPersist(env,await current(env),now+1000)).ok,true);
 const original=await current(env);await advanceOperator(env,now+2000);
 const conn=sqlite.prepare("SELECT * FROM site_twitch_connections WHERE site_id='site-a'").get();
 sqlite.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run("connection-other","site-other","999","connected",conn.scopes_json,conn.access_token_ciphertext,conn.access_token_iv,conn.refresh_token_ciphertext,conn.refresh_token_iv,conn.access_token_expires_at,null,null,null);
 const before=calls.length;
 for(const [change,restore] of [
  ["UPDATE twitch_managed_bot_operator_grant SET client_id='other-client'","UPDATE twitch_managed_bot_operator_grant SET client_id='client'"],
  ["UPDATE twitch_managed_bot_operator_grant SET bot_user_id='999'","UPDATE twitch_managed_bot_operator_grant SET bot_user_id='200'"],
  ["UPDATE site_twitch_connections SET broadcaster_id='999' WHERE site_id='site-a'","UPDATE site_twitch_connections SET broadcaster_id='100' WHERE site_id='site-a'"],
  ["INSERT INTO bot_connections VALUES('site-a','connected')","DELETE FROM bot_connections WHERE site_id='site-a'"],
 ]){
   sqlite.exec(change);
   assert.equal((await recoverManagedBotRegistration(env,"site-a",now+3000)).code,"connection_changed");
   assert.equal(calls.length,before);sqlite.exec(restore);
 }
 assert.equal((await recoverManagedBotRegistration(env,"site-other",now+3000)).code,"not_registered");assert.equal(calls.length,before);
 sqlite.prepare("INSERT INTO twitch_managed_registration_conflicts VALUES(?,?,?,?,?,?)").run(original.attemptId,original.siteId,original.subscriptionId,"other-sub","challenge",now+4000);
 assert.equal((await recoverManagedBotRegistration(env,"site-a",now+4001)).code,"operator_recovery_required");
 assert.equal(calls.length,before);assert.equal(sqlite.prepare("SELECT count(*) n FROM twitch_managed_registration_paired_recovery_proofs").get().n,0);
 const g=sqlite.prepare("SELECT generation FROM twitch_managed_channel_generations WHERE site_id='site-a'").get().generation;
 assert.throws(()=>sqlite.prepare("INSERT INTO twitch_managed_registration_paired_recovery_proofs VALUES(?,?,?,?,?,?,?,?,?,?)").run(original.attemptId,original.siteId,original.version,original.subscriptionId,original.channelConnectionId,g,2,now+4000,now+4001,now+600000),/invalid_managed_registration_paired_recovery/);
});

test("0067 same-account OAuth reconnect requires explicit exact read-only recovery, rejects races and preserves original signed identity",async t=>{
 const {env,sqlite}=await setup();let mode="enabled";
 const calls=stub(t,{onGet:async()=>{
  if(mode==="race")sqlite.exec("UPDATE site_twitch_connections SET id='connection-raced' WHERE site_id='site-a'");
  if(mode==="wrong")return Response.json({data:[subscription("enabled",{condition:{broadcaster_user_id:"999",user_id:"200"}})]});
  if(mode==="pending")return Response.json({data:[subscription()]});
  return Response.json({data:[subscription("enabled")]});
 }});
 assert.equal((await startManagedBotRegistration(env,"site-a",now)).code,"registration_pending");
 assert.equal((await signAndPersist(env,await current(env),now+1000)).ok,true);
 const original=await current(env),secret=await deriveManagedTwitchEventSubSecret(root,original),signed=sqlite.prepare("SELECT * FROM twitch_managed_registration_challenge_proofs").get();
 const rows=()=>sqlite.prepare("SELECT * FROM twitch_managed_registration_reconnect_recovery_proofs").all();
 sqlite.exec("UPDATE site_twitch_connections SET id='connection-new',broadcaster_id='999' WHERE site_id='site-a'");
 const before=calls.length;
 assert.equal((await recoverManagedBotRegistration(env,"site-a",now+2000)).code,"connection_changed");assert.equal(calls.length,before);
 sqlite.exec("UPDATE site_twitch_connections SET broadcaster_id='100' WHERE site_id='site-a'");
 assert.equal((await readManagedBotRegistrationStatus(env,"site-a",now+2100)).code,"recovery_required");
 assert.equal((await reconcileManagedBotRegistration(env,"site-a",now+2100)).code,"recovery_required");
 assert.equal((await recoverManagedBotRegistration(env,"site-other",now+2100)).code,"not_registered");assert.equal(calls.length,before);
 for(const [m,expected,when] of [["pending","provider_not_enabled",3000],["wrong","provider_unavailable",4000],["race","connection_changed",5000]]){
  mode=m;assert.equal((await recoverManagedBotRegistration(env,"site-a",now+when)).code,expected);assert.deepEqual(rows(),[]);
 }
 mode="enabled";
 assert.equal((await recoverManagedBotRegistration(env,"site-a",now+6000)).code,"recovered");
 const [first]=rows();assert.equal(first.original_channel_connection_id,original.channelConnectionId);
 assert.equal(first.current_channel_connection_id,"connection-raced");assert.equal(first.current_operator_generation,1);
 assert.equal(first.current_channel_generation,sqlite.prepare("SELECT generation FROM twitch_managed_channel_generations WHERE site_id='site-a'").get().generation);
 assert.deepEqual(await current(env),original);assert.equal(await deriveManagedTwitchEventSubSecret(root,await current(env)),secret);assert.deepEqual(sqlite.prepare("SELECT * FROM twitch_managed_registration_challenge_proofs").get(),signed);
 assert.throws(()=>sqlite.exec("UPDATE twitch_managed_registration_reconnect_recovery_proofs SET verified_at_ms=verified_at_ms+1"),/immutable_managed_registration_reconnect_recovery/);
 assert.throws(()=>sqlite.exec("DELETE FROM twitch_managed_registration_reconnect_recovery_proofs"),/immutable_managed_registration_reconnect_recovery/);
 assert.equal((await reconcileManagedBotRegistration(env,"site-a",now+7000)).code,"provider_enabled");
 await advanceOperator(env,now+8000);
 assert.equal((await readManagedBotRegistrationStatus(env,"site-a",now+8100)).code,"recovery_required");
 assert.equal((await recoverManagedBotRegistration(env,"site-a",now+9000)).code,"recovered");assert.equal(rows().length,2);
 assert.equal(count(calls,"create"),1);
 assert.equal((await signAndPersist(env,original,now+10000,true)).ok,true);
 assert.equal((await recoverManagedBotRegistration(env,"site-a",now+11000)).code,"operator_recovery_required");
});

test("two verified tenant hosts use their own actor/channel but the same configured platform EventSub callback",async t=>{
 const clock=Date.now()-1000,{sqlite,env}=await setup({clock});t.after(()=>sqlite.close());
 sqlite.exec(`ALTER TABLE sites ADD COLUMN name TEXT DEFAULT 'Creator';
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
 INSERT INTO site_domains VALUES('a.test','site-a','verified','2026-01-01'),('b.test','site-other','verified','2026-01-01');
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 INSERT INTO users VALUES('actor-a','a@test','A','admin',1),('actor-b','b@test','B','admin',1);
 CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,expires_at TEXT);
 CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,role TEXT,status TEXT);
 INSERT INTO site_memberships VALUES('actor-a','site-a','admin','active'),('actor-b','site-other','admin','active');`);
 const enc=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,"peer_access");
 sqlite.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run("connection-b","site-other","300","connected",'["channel:bot"]',enc.ciphertext,enc.iv,"refresh","iv",new Date(clock+7200000).toISOString(),null,null,null);
 Object.assign(env,{SITE_HOST_BINDINGS:JSON.stringify({"a.test":"site-a","b.test":"site-other"}),SITE_TENANT_ADMIN_ENABLED:"enabled",SITE_MEMBERSHIP_ENFORCEMENT:"enabled",SITE_SCOPED_SETTINGS_ENABLED:"enabled",TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:"enabled"});
 const credentials=[];
 for(const [actor,siteId,origin] of [["actor-a","site-a","https://a.test"],["actor-b","site-other","https://b.test"]]){
  const cookie=generateTenantSessionToken(),url=origin+MANAGED_REGISTRATION_ADMIN_PATH;
  const hash=await hashTenantSessionToken(cookie,siteId,new Request(url));
  sqlite.prepare("INSERT INTO sessions VALUES(?,?,?)").run(hash,actor,new Date(clock+7200000).toISOString());
  credentials.push({cookie,url,origin,siteId,actor,hash});
 }
 const [a,b]=credentials;
 const req=(tenant,actor=tenant,method="POST",origin=tenant.origin,action="register")=>new Request(tenant.url,{method,headers:{Cookie:"sanci9517_session="+actor.cookie,Origin:origin,"Content-Type":"application/json"},...(method==="POST"?{body:JSON.stringify({confirm:true,action})}:{})});
 const restoreSession=x=>sqlite.prepare("INSERT INTO sessions VALUES(?,?,?) ON CONFLICT(token_hash) DO UPDATE SET expires_at=excluded.expires_at").run(x.hash,x.actor,new Date(clock+7200000).toISOString());
 const logout=x=>sqlite.prepare("DELETE FROM sessions WHERE token_hash=?").run(x.hash);
 const altCookie=generateTenantSessionToken(),alt={...b,cookie:altCookie,hash:await hashTenantSessionToken(altCookie,b.siteId,new Request(b.url))};
 restoreSession(alt);
 let logoutOnProviderCreate=false;
 const calls=stub(t,{onCreate:body=>{assert.equal(body.transport.callback,callback);const broadcaster=body.condition.broadcaster_user_id;
  if(logoutOnProviderCreate&&broadcaster==="300")logout(b);
  return created("webhook_callback_verification_pending",{id:broadcaster==="100"?"sub-1":"sub-b",condition:body.condition});}});
 const baseDB=env.DB;
 const raceWrite=(predicate,callback,kind="run",after=false)=>{
  let raced=false;
  env.DB={prepare(sql){
   const stmt=baseDB.prepare(sql);
   if(!predicate(sql))return stmt;
   return {...stmt,bind(...args){const bound=stmt.bind(...args);return {...bound,[kind]:async()=>{
    if(!after&&!raced){raced=true;callback();}
    const result=await bound[kind]();
    if(after&&!raced){raced=true;callback();}
    return result;
   }};}};
  }};
  return ()=>{env.DB=baseDB;assert.equal(raced,true,"the injected race reached the exact SQL operation");};
 };
 assert.equal((await managedBotRegistrationRoute(req(b,a),env,b.siteId)).status,401);
 assert.equal((await managedBotRegistrationRoute(req(b,b,"POST",a.origin),env,b.siteId)).status,403);
 assert.equal((await managedBotRegistrationRoute(req(a),env,b.siteId)).status,404);
 assert.equal(count(calls,"create"),0);
 assert.equal((await managedBotRegistrationRoute(req(a),env,a.siteId)).status,200);
 assert.equal((await (await managedBotRegistrationRoute(req(b,b,"GET"),env,b.siteId)).json()).code,"not_registered");
 // The route rechecked the actor immediately before reservation, then the
 // initiating session is revoked at the actual atomic SQL write.
 let endRace=raceWrite(sql=>sql.startsWith("INSERT INTO twitch_managed_bot_registrations("),()=>logout(b));
 let response=await managedBotRegistrationRoute(req(b),env,b.siteId);
 endRace();assert.equal(response.status,403);assert.deepEqual(await response.json(),{code:"connection_changed",phase:"none",active:false});
 assert.equal((await readCurrentManagedRegistration(env.DB,b.siteId)).record,null);
 assert.ok(sqlite.prepare("SELECT 1 FROM sessions WHERE token_hash=?").get(alt.hash));
 assert.equal(count(calls,"create"),1);
 restoreSession(b);
 const revokeDomain=tenant=>sqlite.prepare("UPDATE site_domains SET status='revoked' WHERE site_id=?").run(tenant.siteId);
 const restoreDomain=tenant=>sqlite.prepare("UPDATE site_domains SET status='verified' WHERE site_id=?").run(tenant.siteId);
 // A still-valid session is insufficient when the verified host is lost
 // at the exact durable registration reservation.
 endRace=raceWrite(sql=>sql.startsWith("INSERT INTO twitch_managed_bot_registrations("),()=>revokeDomain(b));
 response=await managedBotRegistrationRoute(req(b),env,b.siteId);endRace();assert.equal(response.status,403);
 assert.equal((await readCurrentManagedRegistration(env.DB,b.siteId)).record,null);assert.equal(count(calls,"create"),1);
 restoreDomain(b);
 // Now revoke the initiating session at the durable reserved -> submitted CAS.
 endRace=raceWrite(sql=>sql.startsWith("UPDATE twitch_managed_bot_registrations SET version="),()=>logout(b));
 response=await managedBotRegistrationRoute(req(b),env,b.siteId);
 endRace();assert.equal(response.status,403);assert.deepEqual(await response.json(),{code:"connection_changed",phase:"none",active:false});
 const reserved=(await readCurrentManagedRegistration(env.DB,b.siteId)).record;assert.equal(reserved.state,"reserved");assert.equal(count(calls,"create"),1);
 // Expire only this pre-dispatch reservation; a new explicit register remains
 // necessary. Reconciliation CAS must not cancel as a logged-out administrator.
 const realNow=Date.now;Date.now=()=>reserved.expiresAtMs+1;
 t.after(()=>Date.now=realNow);
 endRace=raceWrite(sql=>sql.startsWith("UPDATE twitch_managed_bot_registrations SET version="),()=>logout(alt));
 response=await managedBotRegistrationRoute(req(b,alt,"POST",b.origin,"reconcile"),env,b.siteId);
 endRace();assert.equal(response.status,403);
 assert.equal((await readCurrentManagedRegistration(env.DB,b.siteId)).record.state,"reserved");
 restoreSession(b);
 endRace=raceWrite(sql=>sql.startsWith("UPDATE twitch_managed_bot_registrations SET version="),()=>revokeDomain(b));
 response=await managedBotRegistrationRoute(req(b,b,"POST",b.origin,"reconcile"),env,b.siteId);endRace();assert.equal(response.status,403);
 assert.equal((await readCurrentManagedRegistration(env.DB,b.siteId)).record.state,"reserved");restoreDomain(b);
 response=await managedBotRegistrationRoute(req(b,b,"POST",b.origin,"reconcile"),env,b.siteId);
 assert.equal(response.status,200);assert.equal((await response.json()).code,"cancelled");
 // Once the POST was issued while authorized, its provider observation MUST
 // still be saved even if the initiating session disappears before return.
 restoreSession(alt);logoutOnProviderCreate=true;
 response=await managedBotRegistrationRoute(req(b),env,b.siteId);
 assert.equal(response.status,403);
 assert.deepEqual(await response.json(),{code:"connection_changed",phase:"none",active:false});
 assert.equal((await readCurrentManagedRegistration(env.DB,b.siteId)).record.subscriptionId,"sub-b");
 assert.equal((await managedBotRegistrationRoute(req(b,b,"GET"),env,b.siteId)).status,401);
 restoreSession(b);Date.now=realNow;
 const createdBodies=calls.filter(c=>c.kind==="create").map(c=>c.body);
 assert.deepEqual(createdBodies.map(body=>body.condition.broadcaster_user_id),["100","300"]);
 assert.notEqual(createdBodies[0].transport.secret,createdBodies[1].transport.secret);
 // Exact provider GET authorizes recovery of A's same account reconnect, but
 // the initiating session is gone by the proof INSERT RETURNING operation.
 let original=(await readCurrentManagedRegistration(env.DB,a.siteId)).record;
 assert.equal((await signAndPersist(env,original,original.updatedAtMs+1)).ok,true);
 sqlite.exec("UPDATE site_twitch_connections SET id='connection-a-reconnect' WHERE site_id='site-a'");
 endRace=raceWrite(sql=>sql.startsWith("INSERT INTO twitch_managed_registration_reconnect_recovery_proofs("),()=>logout(a),"first");
 response=await managedBotRegistrationRoute(req(a,a,"POST",a.origin,"recover"),env,a.siteId);
 endRace();assert.equal(response.status,403);assert.deepEqual(await response.json(),{code:"connection_changed",phase:"none",active:false});
 assert.equal(sqlite.prepare("SELECT count(*) n FROM twitch_managed_registration_reconnect_recovery_proofs").get().n,0);
 restoreSession(a);
 endRace=raceWrite(sql=>sql.startsWith("INSERT INTO twitch_managed_registration_reconnect_recovery_proofs("),()=>revokeDomain(a),"first");
 response=await managedBotRegistrationRoute(req(a,a,"POST",a.origin,"recover"),env,a.siteId);endRace();assert.equal(response.status,403);
 assert.equal(sqlite.prepare("SELECT count(*) n FROM twitch_managed_registration_reconnect_recovery_proofs").get().n,0);
 restoreDomain(a);
 response=await managedBotRegistrationRoute(req(a,a,"POST",a.origin,"recover"),env,a.siteId);
 assert.equal(response.status,200,await response.clone().text());assert.equal((await response.json()).code,"recovered");
 assert.equal(sqlite.prepare("SELECT count(*) n FROM twitch_managed_registration_reconnect_recovery_proofs WHERE site_id='site-a'").get().n,1);
 assert.equal(sqlite.prepare("SELECT count(*) n FROM twitch_managed_registration_reconnect_recovery_proofs WHERE site_id='site-other'").get().n,0);
 assert.equal(count(calls,"create"),2);
 // The registration status is private after its initial grant succeeds:
 // exact session loss at the completed local status read withholds phase.
 endRace=raceWrite(sql=>sql.includes("FROM twitch_managed_bot_registrations WHERE site_id=? AND state NOT IN"),()=>logout(b),"first",true);
 response=await managedBotRegistrationRoute(req(b,b,"GET"),env,b.siteId);
 endRace();assert.equal(response.status,403);assert.equal(await response.text(),"");restoreSession(b);
 assert.equal((await managedBotRegistrationRoute(req(b,alt,"GET"),env,b.siteId)).status,200);
 endRace=raceWrite(sql=>sql.includes("FROM twitch_managed_bot_registrations WHERE site_id=? AND state NOT IN"),()=>sqlite.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='site-other'"),"first",true);
 response=await managedBotRegistrationRoute(req(b,b,"GET"),env,b.siteId);
 endRace();assert.equal(response.status,403);assert.equal(await response.text(),"");
 sqlite.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='site-other'");
 assert.equal((await managedBotRegistrationRoute(req(b,b,"GET"),env,b.siteId)).status,403);
 assert.equal((await managedBotRegistrationRoute(req(a,a,"GET"),env,a.siteId)).status,200);
});
test("membership loss while obtaining the app token blocks the actual EventSub POST",async t=>{
 const {env}=await setup();let allowed=true;
 const calls=stub(t,{onAppToken:()=>{allowed=false;}});
 const result=await startManagedBotRegistration(env,"site-a",now,async()=>allowed);
 assert.equal(result.phase,"uncertain");
 assert.equal(count(calls,"app-token"),1);assert.equal(count(calls,"create"),0);
});
