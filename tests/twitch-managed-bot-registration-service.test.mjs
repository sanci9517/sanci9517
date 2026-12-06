import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {encryptTwitchToken} from "../src/core/twitch-crypto.ts";
import {prepareInitialManagedBotGrant} from "../src/core/twitch-managed-bot-renewal.ts";
import {readManagedRegistrationPreflight} from "../src/core/twitch-managed-bot-registration-preflight.ts";
import {managedRegistrationAvailability,readManagedBotRegistrationStatus,startManagedBotRegistration,reconcileManagedBotRegistration,recoverManagedBotRegistration} from "../src/core/twitch-managed-bot-registration-service.ts";
import {readCurrentManagedRegistration,reserveManagedRegistration,persistCorrelatedManagedRegistrationChallenge,persistCorrelatedManagedRegistrationRevocation} from "../src/core/twitch-managed-bot-registration-store.ts";
import {deriveManagedTwitchEventSubSecret,verifyManagedTwitchRegistrationChallenge,verifyManagedTwitchRegistrationRevocation} from "../src/core/twitch-managed-bot-eventsub-correlation.ts";
const migration=n=>readFileSync(new URL("../scripts/pending/"+n+".sql",import.meta.url),"utf8");
const migrations=["0054_twitch_managed_bot_registration","0055_twitch_managed_bot_operator_grant","0057_twitch_managed_bot_registration_correlation","0058_twitch_managed_chatbot_commands","0060_twitch_managed_registration_recovery"].map(migration);
const now=Date.parse("2030-01-01T00:00:00Z");
const callback="https://example.test/api/integrations/twitch/chatbot/webhook",root="test_managed_webhook_root_secret_1234567890";
const operator={client_id:"client",user_id:"200",login:"managedbot",scopes:["user:read:chat","user:write:chat","user:bot"],expires_in:7200};
const tenant={client_id:"client",user_id:"100",login:"creator",scopes:["channel:bot"],expires_in:7200};
let seedCounter=0;
async function setup({correlation=true}={}){
  const sqlite=new DatabaseSync(":memory:");sqlite.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE sites(id TEXT PRIMARY KEY);INSERT INTO sites VALUES('site-a'),('site-other');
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
  sqlite.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run("connection-a","site-a","100","connected",'["channel:bot"]',ciphertext.ciphertext,ciphertext.iv,"refresh-placeholder","iv-placeholder","2030-01-01T02:00:00.000Z",null,null,null);
  sqlite.exec(migrations[0]);sqlite.exec(migrations[1]);if(correlation){sqlite.exec(migrations[2]);sqlite.exec(migrations[3]);sqlite.exec(migrations[4]);}
  const initial=await prepareInitialManagedBotGrant(env,"operator_access","operator_refresh",async()=>Response.json(operator),now);
  assert.equal(initial.code,"prepared");const r=initial.row;
  sqlite.prepare("INSERT INTO twitch_managed_bot_operator_grant VALUES(1,?,?,?,?,?,?,?,?,?,?)").run(r.generation,r.revision,r.status,r.clientId,r.botUserId,r.verifiedAt,r.expiresAt,r.nextValidationDueAt,r.ciphertext,r.iv);
  return {sqlite,env,reads,writes};
}
const subscription=(status="webhook_callback_verification_pending",overrides={})=>({id:"sub-1",status,type:"channel.chat.message",version:"1",condition:{broadcaster_user_id:"100",user_id:"200"},transport:{method:"webhook",callback},...overrides});
const created=(status,overrides)=>Response.json({data:[subscription(status,overrides)]},{status:202});
function stub(t,{onCreate=()=>created(),onGet=()=>Response.json({data:[subscription("enabled")]})}={}){
  const calls=[];
  const old=globalThis.fetch;
  globalThis.fetch=async(url,input)=>{
    const target=new URL(url),method=input.method;assert.equal(input.redirect,"manual");assert.ok(input.signal);
    if(target.origin==="https://id.twitch.tv"&&target.pathname==="/oauth2/validate"){
      const token=input.headers.Authorization;calls.push({kind:"validate",token});assert.equal(method,"GET");return Response.json(token==="OAuth operator_access"?operator:tenant);
    }
    if(target.origin==="https://id.twitch.tv"&&target.pathname==="/oauth2/token"){
      calls.push({kind:"app-token"});assert.equal(method,"POST");assert.equal(new URLSearchParams(input.body).get("grant_type"),"client_credentials");return Response.json({access_token:"app_access",expires_in:7200,token_type:"bearer"});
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
 // A later changed operator lineage is not a recoverable channel renewal.
 sqlite.exec("UPDATE twitch_managed_bot_operator_grant SET generation=2,revision=2");
 assert.equal((await readManagedBotRegistrationStatus(env,"site-a",now+7000)).code,"connection_changed");const pre=calls.length;
 assert.equal((await recoverManagedBotRegistration(env,"site-a",now+7000)).code,"connection_changed");assert.equal(calls.length,pre);assert.deepEqual(snapshot(),[attestation]);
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
