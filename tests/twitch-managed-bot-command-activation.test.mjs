import {decodeManagedCommandConfig} from "../src/core/twitch-managed-bot-keyword-replies.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {encryptTwitchToken} from "../src/core/twitch-crypto.ts";
import {createManagedBotOperatorGrantStore} from "../src/core/twitch-managed-bot-operator-store.ts";
import {prepareInitialManagedBotGrant,prepareReplacementManagedBotGrant} from "../src/core/twitch-managed-bot-renewal.ts";
import {readManagedRegistrationPreflight} from "../src/core/twitch-managed-bot-registration-preflight.ts";
import {managedRegistrationAvailability,readManagedBotRegistrationStatus,startManagedBotRegistration,reconcileManagedBotRegistration,recoverManagedBotRegistration} from "../src/core/twitch-managed-bot-registration-service.ts";
import {readCurrentManagedRegistration,reserveManagedRegistration,persistCorrelatedManagedRegistrationChallenge} from "../src/core/twitch-managed-bot-registration-store.ts";
import {deriveManagedTwitchEventSubSecret,verifyManagedTwitchRegistrationChallenge} from "../src/core/twitch-managed-bot-eventsub-correlation.ts";
const migration=n=>readFileSync(new URL("../scripts/pending/"+n+".sql",import.meta.url),"utf8");
const migrations=["0054_twitch_managed_bot_registration","0055_twitch_managed_bot_operator_grant","0057_twitch_managed_bot_registration_correlation","0058_twitch_managed_chatbot_commands","0060_twitch_managed_registration_recovery","0061_twitch_managed_registration_paired_recovery","0067_twitch_managed_registration_reconnect_recovery"].map(migration);
const now=Date.parse("2030-01-01T00:00:00Z");
const callback="https://example.test/api/integrations/twitch/chatbot/webhook",root="test_managed_webhook_root_secret_1234567890";
const operator={client_id:"client",user_id:"200",login:"managedbot",scopes:["user:read:chat","user:write:chat","user:bot"],expires_in:7200};
const tenant={client_id:"client",user_id:"100",login:"creator",scopes:["channel:bot"],expires_in:7200};
let seedCounter=0;
async function setup({correlation=true,activation=true}={}){
  const sqlite=new DatabaseSync(":memory:");sqlite.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT NOT NULL DEFAULT 'active',name TEXT NOT NULL DEFAULT 'Fixture');INSERT INTO sites(id) VALUES('site-default'),('other');
    CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT NOT NULL,status TEXT NOT NULL,verified_at TEXT);
    INSERT INTO site_domains VALUES('first.example.test','site-default','verified','2029-01-01'),('second.example.test','other','verified','2029-01-01');
    CREATE TABLE users(id TEXT PRIMARY KEY,is_active INTEGER,email TEXT NOT NULL DEFAULT 'test@example.test',display_name TEXT NOT NULL DEFAULT 'Fixture',role TEXT NOT NULL DEFAULT 'admin');
    INSERT INTO users(id,is_active) VALUES('admin-a',1),('admin-b',1);
    CREATE TABLE sessions(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,token_hash TEXT NOT NULL UNIQUE,expires_at TEXT NOT NULL);
    INSERT INTO sessions VALUES('session-a','admin-a','hash-a','2031-01-01T00:00:00Z'),('session-b','admin-b','hash-b','2031-01-01T00:00:00Z'),('session-b-2','admin-b','hash-b-2','2031-01-01T00:00:00Z');
    CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,role TEXT,status TEXT);
    INSERT INTO site_memberships VALUES('admin-a','site-default','admin','active'),('admin-b','other','admin','active');
    CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT NOT NULL UNIQUE REFERENCES sites(id),broadcaster_id TEXT NOT NULL,status TEXT NOT NULL,scopes_json TEXT NOT NULL,access_token_ciphertext TEXT NOT NULL,access_token_iv TEXT NOT NULL,refresh_token_ciphertext TEXT NOT NULL,refresh_token_iv TEXT NOT NULL,access_token_expires_at TEXT NOT NULL,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT);
    CREATE TABLE bot_connections(site_id TEXT PRIMARY KEY,status TEXT NOT NULL);
    CREATE TABLE chatbot_subscriptions(site_id TEXT PRIMARY KEY,status TEXT NOT NULL);
    CREATE TABLE chatbot_configs(site_id TEXT PRIMARY KEY,draft_revision INTEGER NOT NULL,draft_json TEXT NOT NULL,active_revision INTEGER,active_json TEXT,paused INTEGER NOT NULL DEFAULT 1,updated_at INTEGER NOT NULL);`);
  const reads=[],writes=[];
  const DB={prepare(sql){
    const stmt=sqlite.prepare(sql),query=args=>({first:async()=>{(/\bRETURNING\b/i.test(sql)?writes:reads).push(sql);return stmt.get(...args)??null;},all:async()=>{reads.push(sql);return {success:true,results:stmt.all(...args)};},run:async()=>{writes.push(sql);return {success:true,meta:{changes:Number(stmt.run(...args).changes)}};}});
    return {...query([]),bind:(...args)=>{assert.ok(args.length<=100,"D1 bound parameter limit: "+args.length);return query(args);}};
  }};
  const env={DB,TWITCH_CLIENT_ID:"client",TWITCH_CLIENT_SECRET:"test_secret_"+(++seedCounter),TWITCH_TOKEN_ENCRYPTION_KEY:"tenant_encryption_key",TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY:"operator_separate_encryption_key_1234",TWITCH_MANAGED_BOT_ENABLED:"enabled",TWITCH_MANAGED_BOT_SCHEMA_READY:"enabled",TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE:"d1",TWITCH_MANAGED_BOT_REGISTRATION_READY:"enabled",TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL:callback,TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET:root,TWITCH_MANAGED_BOT_USER_ID:"200",TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY:"enabled"};
  const ciphertext=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,"tenant_access");
  sqlite.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run("connection-a","site-default","100","connected",'["channel:bot"]',ciphertext.ciphertext,ciphertext.iv,"refresh-placeholder","iv-placeholder","2030-01-01T02:00:00.000Z",null,null,null);
  sqlite.exec(migrations[0]);sqlite.exec(migrations[1]);if(correlation)sqlite.exec(migrations[2]);if(activation){sqlite.exec(migrations[3]);if(correlation){sqlite.exec(migrations[4]);sqlite.exec(migrations[5]);sqlite.exec(migrations[6]);}}
  const initial=await prepareInitialManagedBotGrant(env,"operator_access","operator_refresh",async()=>Response.json(operator),now);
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
function stub(t,{onCreate=()=>created(),onGet=()=>Response.json({data:[subscription("enabled")]})}={}){
  const calls=[];
  const old=globalThis.fetch;
  globalThis.fetch=async(url,input)=>{
    const target=new URL(url),method=input.method;assert.equal(input.redirect,"manual");assert.ok(input.signal);
    if(target.origin==="https://id.twitch.tv"&&target.pathname==="/oauth2/validate"){
      const token=input.headers.Authorization;calls.push({kind:"validate",token});assert.equal(method,"GET");return Response.json(token.startsWith("OAuth operator_access")?operator:token==="OAuth tenant_other"?{...tenant,user_id:"101",login:"other"}:tenant);
    }
    if(target.origin==="https://id.twitch.tv"&&target.pathname==="/oauth2/token"){
      calls.push({kind:"app-token"});assert.equal(method,"POST");assert.equal(new URLSearchParams(input.body).get("grant_type"),"client_credentials");return Response.json({access_token:"app_access",expires_in:7200,token_type:"bearer"});
    }
    assert.equal(target.origin,"https://api.twitch.tv");assert.equal(target.pathname,"/helix/eventsub/subscriptions");assert.equal(input.headers.Authorization,"Bearer app_access");
    if(method==="POST"){const body=JSON.parse(input.body);calls.push({kind:"create",body});return onCreate(body);}
    assert.equal(method,"GET");const id=target.searchParams.get("subscription_id");assert.ok(["sub-1","sub-2"].includes(id));calls.push({kind:"read"});return onGet(id);
  };
  t.after(()=>{globalThis.fetch=old;});return calls;
}
async function signAndPersist(env,record,when,sub=subscription()){
  const secret=await deriveManagedTwitchEventSubSecret(root,record),timestamp=new Date(when).toISOString(),delivery="delivery-"+record.attemptId.slice(0,8);
  const body=JSON.stringify({challenge:"challenge-value",subscription:sub});
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const sig=Buffer.from(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(delivery+timestamp+body))).toString("hex");
  const request=new Request(callback,{method:"POST",headers:{"Twitch-Eventsub-Message-Id":delivery,"Twitch-Eventsub-Message-Timestamp":timestamp,"Twitch-Eventsub-Message-Signature":"sha256="+sig,"Twitch-Eventsub-Message-Type":"webhook_callback_verification","Twitch-Eventsub-Subscription-Type":"channel.chat.message","Twitch-Eventsub-Subscription-Version":"1"},body});
  const proof=await verifyManagedTwitchRegistrationChallenge(request,root,record,when);
  return persistCorrelatedManagedRegistrationChallenge(env.DB,record,proof,when);
}
const current=async env=>(await readCurrentManagedRegistration(env.DB,"site-default")).record;
const count=(calls,kind)=>calls.filter(c=>c.kind===kind).length;
function redacted(result){assert.deepEqual(Object.keys(result).sort(),["active","code","phase"]);assert.equal(result.active,false);assert.doesNotMatch(JSON.stringify(result),/sub-1|operator_access|app_access|tenant_access|root_secret|connection-a/);}
import {emptyDraft} from "../src/core/chatbot-workspace.ts";
import {activateManagedCommands,pauseManagedCommands,readManagedCommandActivationStatus,readManagedCommandActivation,
 reserveManagedCommandSend,confirmManagedCommandSendCurrent,finalizeManagedCommandSend,recordManagedCommandReceipt,purgeManagedCommandReceipts} from "../src/core/twitch-managed-bot-command-activation.ts";
const SITE="site-default";
const command=(overrides={})=>({id:"hello",trigger:"hello",enabled:true,template:"Hello {{user.display_name}}",globalCooldownSeconds:0,userCooldownSeconds:0,...overrides});
function draft(sqlite,raw={...emptyDraft,commands:[command()]},revision=1,siteId=SITE){
 sqlite.prepare("INSERT INTO chatbot_configs VALUES(?,?,?,7,'private-untouched',0,?) ON CONFLICT(site_id) DO UPDATE SET draft_revision=excluded.draft_revision,draft_json=excluded.draft_json").run(siteId,revision,JSON.stringify(raw),now);
}
async function ready(t,options={}){
 const f=await setup(options);const calls=stub(t,options);draft(f.sqlite);
 const started=await startManagedBotRegistration(f.env,SITE,now);assert.equal(started.phase,"pending_verification");
 const proof=await signAndPersist(f.env,await current(f.env),now+2000);assert.equal(proof.ok,true);assert.equal(proof.record.state,"verified");
 return {...f,calls};
}
async function activate(f,revision=1,expected=0,at=now+3000){
 const a=await activateManagedCommands(f.env,SITE,revision,expected,at);
 assert.equal(a.code,"active",JSON.stringify(a));assert.equal(a.active,true);
 const storedAt=f.sqlite.prepare("SELECT activated_at_ms FROM twitch_managed_chatbot_command_activations WHERE site_id=?").get(SITE).activated_at_ms;
 const active=await readManagedCommandActivation(f.env.DB,SITE,storedAt+1);
 assert.ok(active);return active;
}
const evt=(a,n=1,userId="300",time=a.activatedAtMs+1)=>({messageId:"message-"+n,deliveryId:"delivery-"+n,userId,occurredAtMs:time});
const cmd=(a)=>({commandId:a.config.commands[0].id,globalCooldownSeconds:a.config.commands[0].globalCooldownSeconds,userCooldownSeconds:a.config.commands[0].userCooldownSeconds});
test("local readiness redacted; exact provider-enabled GET + expected draft/activation CAS creates only managed snapshot",async t=>{
 const f=await ready(t);const beforeCalls=f.calls.length;
 const local=await readManagedCommandActivationStatus(f.env,SITE,now+3000);
 assert.equal(local.canActivate,true);assert.equal(local.active,false);assert.equal(local.activationVersion,0);assert.equal(f.calls.length,beforeCalls);
 const a=await activate(f);assert.equal(a.draftRevision,1);assert.equal(a.registration.subscriptionId,"sub-1");assert.equal(a.activationVersion,1);
 assert.equal(count(f.calls,"read"),1);assert.equal(count(f.calls,"create"),1);
 const privateRow=f.sqlite.prepare("SELECT active_revision,active_json,paused FROM chatbot_configs").get();
 assert.deepEqual({...privateRow},{active_revision:7,active_json:"private-untouched",paused:0});
 const status=await readManagedCommandActivationStatus(f.env,SITE,now+4000);
 assert.equal(status.status,"active");assert.ok(status.active);assert.equal(status.activeRevision,1);
 assert.doesNotMatch(JSON.stringify(status),/site-default|sub-1|operator_access|tenant_access|Hello/);
 assert.equal((await activateManagedCommands(f.env,SITE,1,0,now+4000)).code,"revision_conflict");
});
test("pause is explicit and independent of current grants; reactivation requires new provider check and expected versions",async t=>{
 const f=await ready(t),a=await activate(f);
 f.env.TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY="disabled";
 const before=f.calls.length;
 const paused=await pauseManagedCommands(f.env,SITE,1,now+5000);assert.equal(paused.code,"paused");assert.equal(paused.activationVersion,2);assert.equal(paused.active,false);assert.equal(paused.paused,true);
 assert.equal(f.calls.length,before);assert.equal(await readManagedCommandActivation(f.env.DB,SITE,now+5001),null);
 assert.equal((await pauseManagedCommands(f.env,SITE,1,now+5100)).code,"revision_conflict");
 f.env.TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY="enabled";draft(f.sqlite,{...emptyDraft,commands:[command({template:"Upgraded message"})]},2);
 const updated=await activate(f,2,2,now+6000);
 assert.equal(updated.activationVersion,3);assert.equal(updated.config.commands[0].template,"Upgraded message");
 assert.equal((await reserveManagedCommandSend(f.env.DB,a,evt(a),cmd(a),now+6100)).ok,false);
 assert.equal(count(f.calls,"read"),2);
});
test("emergency pause keeps exact local control when draft and correlation evidence are unavailable",async t=>{
 const f=await ready(t);await activate(f);
 const rawDB=f.env.DB,beforeCalls=f.calls.length,beforeWrites=f.writes.length,at=now+5000;
 let failDraft=false,failProof=true;
 f.env.DB={prepare(sql){
  if(failDraft&&sql.startsWith("SELECT c.draft_revision AS draftRevision")||failProof&&sql.includes("AS challengeCount"))throw Error("fixture unavailable");
  return rawDB.prepare(sql);
 }};
 for(const draftFailure of [false,true]){
  failDraft=draftFailure;
  const local=await readManagedCommandActivationStatus(f.env,SITE,at);
  assert.equal(local.code,"storage_unavailable");assert.equal(local.canActivate,false);assert.equal(local.active,false);
  assert.equal(local.paused,false);assert.equal(local.activationVersion,1);assert.equal(local.activeRevision,1);
  assert.equal(local.draftRevision,draftFailure?0:1);
  assert.doesNotMatch(JSON.stringify(local),/site-default|sub-1|operator_access|tenant_access|Hello/);
 }
 assert.equal(f.writes.length,beforeWrites);assert.equal(f.calls.length,beforeCalls);
 const paused=await pauseManagedCommands(f.env,SITE,1,at);
 assert.equal(paused.code,"paused");assert.equal(paused.eligibilityCode,"storage_unavailable");assert.equal(paused.canActivate,false);
 assert.equal(paused.active,false);assert.equal(paused.paused,true);assert.equal(paused.activationVersion,2);assert.equal(paused.activeRevision,1);
 assert.deepEqual({...f.sqlite.prepare("SELECT paused,activation_version FROM twitch_managed_chatbot_command_activations WHERE site_id=?").get(SITE)},{paused:1,activation_version:2});
 assert.deepEqual({...f.sqlite.prepare("SELECT active_revision,active_json,paused FROM chatbot_configs WHERE site_id=?").get(SITE)},{active_revision:7,active_json:"private-untouched",paused:0});
 assert.equal((await pauseManagedCommands(f.env,SITE,1,at+1)).code,"revision_conflict");
 assert.equal((await pauseManagedCommands(f.env,SITE,2,at+1)).code,"paused");
 assert.equal(f.writes.length,beforeWrites+1);assert.equal(f.calls.length,beforeCalls);
 f.env.DB=rawDB;
 const restored=await readManagedCommandActivationStatus(f.env,SITE,at+2);
 assert.equal(restored.active,false);assert.equal(restored.paused,true);assert.equal(restored.activationVersion,2);assert.equal(restored.canActivate,true);
});
test("unsupported enabled draft features fail before provider reconciliation; no implicit functionality",async t=>{
 const f=await ready(t),initial=f.calls.length;
 for(const raw of [
  {...emptyDraft,commands:[command({template:"Points {{points.balance}}"})]},
  {...emptyDraft,commands:[command({pointsCost:1})]},
  {...emptyDraft,commands:[command({actionRef:"future"})]},
  {...emptyDraft,commands:[command({replyMode:"none"})]},
  {...emptyDraft,commands:[command()],moderation:{...emptyDraft.moderation,mode:"enforce"}},
  {...emptyDraft,commands:[command()],loyalty:{...emptyDraft.loyalty,enabled:true}}
 ]){
  draft(f.sqlite,raw);const s=await activateManagedCommands(f.env,SITE,1,0,now+3000);
  assert.equal(s.code,"unsupported_draft",JSON.stringify(raw));
 }
 assert.equal(f.calls.length,initial);
 assert.equal(f.sqlite.prepare("SELECT count(*) n FROM twitch_managed_chatbot_command_activations").get().n,0);
});
test("activity timer compatibility requires independent schema readiness and bounded thresholds",async t=>{
 const f=await ready(t);const timer={id:"activity",revision:1,enabled:true,timezone:"UTC",schedule:{kind:"interval",anchorAt:now,intervalSeconds:60},rotation:{mode:"sequential",items:[{id:"a",kind:"text",value:"Activity timer"}]},activity:{windowSeconds:300,minMessages:5,minContributors:2}};
 const save=timer=>draft(f.sqlite,{...emptyDraft,commands:[command()],timers:[timer]});save(timer);
 const before=f.calls.length;const status=()=>readManagedCommandActivationStatus(f.env,SITE,now+3000);
 assert.deepEqual((await status()).issues,[{kind:"timer",id:"activity",reasons:["timer_not_ready"]}]);
 f.env.TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY="enabled";f.env.TWITCH_MANAGED_BOT_TIMER_RUNTIME_READY="enabled";
 assert.deepEqual((await status()).issues,[{kind:"timer",id:"activity",reasons:["timer_activity_not_ready"]}]);
 f.env.TWITCH_MANAGED_BOT_TIMER_ACTIVITY_SCHEMA_READY="enabled";
 const eligible=await status();assert.equal(eligible.canActivate,true);assert.deepEqual(eligible.issues,[]);
 save({...timer,activity:{...timer.activity,minMessages:2001}});assert.deepEqual((await status()).issues,[{kind:"timer",id:"activity",reasons:["unsupported_timer"]}]);
 assert.equal(f.calls.length,before);
});
test("activation provider pending/mismatched response and draft change during GET cannot persist activation",async t=>{
 let mode="pending";let fixture;
 const f=await ready(t,{onGet:()=>{
  if(mode==="pending")return Response.json({data:[subscription()]});
  if(mode==="mismatch")return Response.json({data:[subscription("enabled",{id:"different"})]});
  draft(fixture.sqlite,{...emptyDraft,commands:[command()]},2);
  return Response.json({data:[subscription("enabled")]});
 }});fixture=f;
 assert.equal((await activateManagedCommands(f.env,SITE,1,0,now+3000)).code,"provider_not_enabled");
 mode="mismatch";assert.equal((await activateManagedCommands(f.env,SITE,1,0,now+3100)).code,"provider_unavailable");
 mode="draft";assert.equal((await activateManagedCommands(f.env,SITE,1,0,now+3200)).code,"revision_conflict");
 assert.equal(f.sqlite.prepare("SELECT count(*) n FROM twitch_managed_chatbot_command_activations").get().n,0);
});
test("durable send receipt deduplicates message and delivery; one-shot claim and exact finalization",async t=>{
 const f=await ready(t),a=await activate(f),at=a.activatedAtMs+2;
 const event=evt(a),meta=cmd(a);
 const results=await Promise.all([reserveManagedCommandSend(f.env.DB,a,event,meta,at),reserveManagedCommandSend(f.env.DB,a,event,meta,at)]);
 assert.equal(results.filter(r=>r.ok).length,1);const reserved=results.find(r=>r.ok).reservation;
 assert.equal((await reserveManagedCommandSend(f.env.DB,a,{...event,messageId:"other"},meta,at+1)).ok,false);
 assert.equal((await reserveManagedCommandSend(f.env.DB,a,{...event,deliveryId:"other"},meta,at+1)).ok,false);
 assert.equal(await confirmManagedCommandSendCurrent(f.env.DB,{...a},reserved,at+1),false);
 assert.equal(await confirmManagedCommandSendCurrent(f.env.DB,a,{...reserved},at+1),false);
 const claims=await Promise.all([confirmManagedCommandSendCurrent(f.env.DB,a,reserved,at+1),confirmManagedCommandSendCurrent(f.env.DB,a,reserved,at+1)]);
 assert.equal(claims.filter(Boolean).length,1);
 assert.equal(await finalizeManagedCommandSend(f.env.DB,reserved,"sent",at+2),true);
 assert.equal(await finalizeManagedCommandSend(f.env.DB,reserved,"sent",at+3),false);
 assert.equal(f.sqlite.prepare("SELECT state FROM twitch_managed_chatbot_command_receipts").get().state,"sent");
 assert.doesNotMatch(JSON.stringify(f.sqlite.prepare("SELECT * FROM twitch_managed_chatbot_command_receipts").all()),/Hello|operator_access|tenant_access/);
});
test("global/user cooldown, min/day budgets and ignored dedup are atomic and conservative",async t=>{
 const f=await ready(t);draft(f.sqlite,{...emptyDraft,commands:[command({globalCooldownSeconds:2,userCooldownSeconds:5})]});
 let a=await activate(f),at=a.activatedAtMs+10;
 const r=await reserveManagedCommandSend(f.env.DB,a,evt(a,1),cmd(a),at);assert.equal(r.ok,true);
 assert.equal((await reserveManagedCommandSend(f.env.DB,a,evt(a,2,"301",at+1),cmd(a),at+1)).ok,false);
 assert.equal((await reserveManagedCommandSend(f.env.DB,a,evt(a,3,"300",at+2100),cmd(a),at+2100)).ok,false);
 assert.equal((await reserveManagedCommandSend(f.env.DB,a,evt(a,4,"301",at+2100),cmd(a),at+2100)).ok,true);
 const ignored=evt(a,5,"301",at+2200);assert.equal(await recordManagedCommandReceipt(f.env.DB,a,ignored,at+2200),true);
 assert.equal(await recordManagedCommandReceipt(f.env.DB,a,ignored,at+2201),false);
 draft(f.sqlite,{...emptyDraft,commands:[command()]},2);a=await activate(f,2,1,at+10000);
 for(let i=0;i<8;i++){assert.equal((await reserveManagedCommandSend(f.env.DB,a,evt(a,10+i,"400",a.activatedAtMs+1),cmd(a),a.activatedAtMs+2)).ok,true);}
 assert.equal((await reserveManagedCommandSend(f.env.DB,a,evt(a,18,"400",a.activatedAtMs+1),cmd(a),a.activatedAtMs+2)).ok,false);
 assert.equal(f.sqlite.prepare("SELECT count(*) n FROM twitch_managed_chatbot_command_receipts WHERE command_id IS NOT NULL").get().n,10);
 assert.equal(f.sqlite.prepare("SELECT count(*) n FROM twitch_managed_chatbot_command_receipts WHERE state='ignored'").get().n,4);
});
test("pause, generation drift, stale event, lease expiry and retention never enable a send",async t=>{
 const f=await ready(t),a=await activate(f),at=a.activatedAtMs+10;
 assert.equal((await reserveManagedCommandSend(f.env.DB,a,evt(a,1,"200"),cmd(a),at)).ok,false);
 assert.equal((await reserveManagedCommandSend(f.env.DB,a,evt(a,2,"300",a.activatedAtMs-1),cmd(a),at)).ok,false);
 const r=await reserveManagedCommandSend(f.env.DB,a,evt(a,3),cmd(a),at);assert.equal(r.ok,true);
 assert.equal(await confirmManagedCommandSendCurrent(f.env.DB,a,r.reservation,at+30000),false);
 const r2=await reserveManagedCommandSend(f.env.DB,a,evt(a,4),cmd(a),at+1);assert.equal(r2.ok,true);
 f.sqlite.exec("UPDATE twitch_managed_bot_operator_grant SET generation=2,revision=2");
 assert.equal(await confirmManagedCommandSendCurrent(f.env.DB,a,r2.reservation,at+2),false);
 const status=await readManagedCommandActivationStatus(f.env,SITE,at+2);
 assert.equal(status.active,false);assert.equal(status.paused,false);assert.equal(status.activationVersion,1);
 assert.equal((await pauseManagedCommands(f.env,SITE,1,at+3)).code,"paused");
 assert.equal(await finalizeManagedCommandSend(f.env.DB,r2.reservation,"cancelled",at+4),true);
 assert.equal(await purgeManagedCommandReceipts(f.env.DB,SITE,at+86400000),0);
 assert.equal(await purgeManagedCommandReceipts(f.env.DB,SITE,at+172800001),2);
 assert.equal(await readManagedCommandActivation(f.env.DB,"other",at+2),null);
});
test("status distinguishes missing schema/draft/registration, unsupported new draft from old active snapshot",async t=>{
 const missing=await setup({activation:false});draft(missing.sqlite);
 assert.equal((await readManagedCommandActivationStatus(missing.env,SITE,now)).code,"storage_unavailable");
 const incomplete=await setup();draft(incomplete.sqlite);
 assert.equal((await readManagedCommandActivationStatus(incomplete.env,SITE,now)).code,"registration_not_ready");
 incomplete.sqlite.exec("DELETE FROM chatbot_configs");
 assert.equal((await readManagedCommandActivationStatus(incomplete.env,SITE,now)).code,"no_draft");
 const f=await ready(t);const active=await activate(f);
 let s=await readManagedCommandActivationStatus(f.env,SITE,now+4000);
 assert.equal(s.canActivate,false);assert.equal(s.eligibilityCode,"already_active");
 draft(f.sqlite,{...emptyDraft,commands:[command({template:"{{points.balance}}"})]},2);
 s=await readManagedCommandActivationStatus(f.env,SITE,now+4000);
 assert.equal(s.active,true);assert.equal(s.activeRevision,active.draftRevision);assert.equal(s.draftRevision,2);assert.equal(s.canActivate,false);assert.equal(s.eligibilityCode,"unsupported_draft");assert.deepEqual(s.issues,[{kind:"command",id:command().id,reasons:["unsupported_variable"]}]);
 assert.equal((await pauseManagedCommands(f.env,SITE,1,now+5000)).code,"paused");
 s=await readManagedCommandActivationStatus(f.env,SITE,now+5100);
 assert.equal(s.status,"paused");assert.equal(s.code,"unsupported_draft");assert.equal(s.active,false);assert.equal(s.paused,true);
});

test("activation supports verified local site context without live or private dependencies",async t=>{
 const f=await ready(t);
 draft(f.sqlite,{...emptyDraft,commands:[command({template:"{{channel.name}} {{site.url}} {{schedule.next}}"})]});
 const a=await activate(f);
 assert.equal(a.config.commands[0].template,"{{channel.name}} {{site.url}} {{schedule.next}}");
});

test("timer-compatible draft is gated and command activation never creates timer state",async t=>{
 const f=await ready(t);
 const timer={id:"welcome",revision:1,enabled:true,timezone:"Europe/Budapest",schedule:{kind:"interval",anchorAt:now,intervalSeconds:600},rotation:{mode:"sequential",items:[{id:"a",kind:"text",value:"Welcome!"}]}};
 draft(f.sqlite,{...emptyDraft,commands:[command()],timers:[timer]});
 assert.equal((await readManagedCommandActivationStatus(f.env,SITE,now+3000)).eligibilityCode,"unsupported_draft");
 f.env.TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY="enabled";
 assert.equal((await readManagedCommandActivationStatus(f.env,SITE,now+3000)).eligibilityCode,"unsupported_draft");
 f.env.TWITCH_MANAGED_BOT_TIMER_RUNTIME_READY="enabled";
 for(const changed of [{livePolicy:"offline-only",gameIds:["33214"]},{activity:{windowSeconds:60,minMessages:1,minContributors:0}},{rotation:{mode:"sequential",items:[{id:"a",kind:"command",value:"hello"}]}},{rotation:{mode:"sequential",items:[{id:"a",kind:"text",value:"{{user.display_name}}"}]}}]){
   draft(f.sqlite,{...emptyDraft,commands:[command()],timers:[{...timer,...changed}]});
   assert.equal((await readManagedCommandActivationStatus(f.env,SITE,now+3000)).eligibilityCode,"unsupported_draft");
 }
 // Tenant-owned timer variables now qualify, but command activation still
 // must not write or activate the independently released timer state.
 const localTimer={...timer,rotation:{mode:"sequential",items:[{id:"a",kind:"text",value:"{{channel.name}} {{site.url}} {{schedule.next}}"}]}};
 draft(f.sqlite,{...emptyDraft,commands:[command()],timers:[localTimer]});
 assert.equal((await readManagedCommandActivationStatus(f.env,SITE,now+3000)).canActivate,true);
 await activate(f);
 assert.ok(!f.sqlite.prepare("SELECT name FROM sqlite_master WHERE name='twitch_managed_chatbot_timer_activations'").get());
 assert.equal(f.sqlite.prepare("SELECT active_revision FROM chatbot_configs").get().active_revision,7);
});

test("managed draft readiness identifies every enabled blocker without disclosing templates or calling Twitch",async t=>{
 const f=await ready(t),before=f.calls.length;
 const raw={...emptyDraft,commands:[command({availability:"live",pointsCost:2,template:"SENSITIVE RESPONSE {{points.balance}}"})],loyalty:{...emptyDraft.loyalty,enabled:true}};
 draft(f.sqlite,raw);
 const result=await readManagedCommandActivationStatus(f.env,SITE,now+3000);
 assert.equal(result.eligibilityCode,"unsupported_draft");
 assert.deepEqual(result.issues,[{kind:"command",id:command().id,reasons:["points_cost","unsupported_variable"]},{kind:"configuration",reasons:["loyalty_not_ready"]}]);
 assert.doesNotMatch(JSON.stringify(result),/SENSITIVE RESPONSE|points.balance|app_access|tenant_access/);
 assert.equal(result.canActivate,false);assert.equal(f.calls.length,before);
 const denied=await activateManagedCommands(f.env,SITE,1,0,now+3000);
 assert.deepEqual(denied.issues,result.issues);assert.equal(f.calls.length,before);
});

test("managed activation accepts explicit live/offline conditions and stream variables without runtime provider reads",async t=>{
 const f=await ready(t);
 draft(f.sqlite,{...emptyDraft,commands:[command({availability:"live",template:"{{stream.game}} · {{stream.uptime_human}} · {{stream.uptime_human_en}}"}),command({id:"offline",trigger:"offline",availability:"offline",template:"Offline"})]});
 const countBefore=f.calls.length,read=await readManagedCommandActivationStatus(f.env,SITE,now+3000);
 assert.equal(read.canActivate,true);assert.deepEqual(read.issues,[]);assert.equal(f.calls.length,countBefore);
 const a=await activate(f);assert.deepEqual(a.config.commands.map(x=>x.availability),["live","offline"]);
 assert.equal(count(f.calls,"read"),1);
});

test("0060 concurrent recovered generation after exact provider check fences even an initial command activation",async t=>{
 const f=await ready(t),baseDB=f.env.DB;let injected=false,recoveryResult=null;
 // Interleave after the provider read + its exact-record recheck, before the
 // activation computes its SQL timestamp and final INSERT with expected=0.
 f.env.DB={prepare(sql){
  const stmt=baseDB.prepare(sql);
  if(!sql.includes("FROM twitch_managed_bot_registrations WHERE site_id=? AND state NOT IN"))return stmt;
  return {...stmt,bind(...args){const bound=stmt.bind(...args);return {...bound,first:async()=>{
   if(!injected&&count(f.calls,"read")===1){injected=true;
    f.sqlite.exec("UPDATE site_twitch_connections SET access_token_expires_at='2030-01-01T03:00:00Z' WHERE site_id='site-default'");
    recoveryResult=await recoverManagedBotRegistration(f.env,SITE,now+3000);
   }
   return bound.first();
  }};}};
 }};
 const conflicted=await activateManagedCommands(f.env,SITE,1,0,now+3000);
 assert.equal(injected,true);assert.equal(recoveryResult.code,"recovered",JSON.stringify(recoveryResult));
 assert.equal(conflicted.code,"revision_conflict",JSON.stringify(conflicted));assert.equal(conflicted.active,false);assert.equal(f.sqlite.prepare("SELECT count(*) n FROM twitch_managed_chatbot_command_activations").get().n,0);
 assert.equal(f.sqlite.prepare("SELECT count(*) n FROM twitch_managed_registration_recovery_proofs").get().n,1);
 assert.equal(count(f.calls,"create"),1);assert.equal(count(f.calls,"read"),2);
 f.env.DB=baseDB;const fresh=await activate(f,1,0,now+4000);assert.equal(fresh.activationVersion,1);assert.equal(count(f.calls,"read"),3);assert.equal(count(f.calls,"create"),1);
});

const keywordFlow=(id="faq1",keyword="szabály",text="A szabály: légy kedves.",changes={})=>({schemaVersion:1,id,enabled:true,trigger:{kind:"chat.keyword",reference:keyword},entry:"reply",nodes:[{id:"reply",kind:"action",action:{kind:"chat.reply",text}}],edges:[],...changes});
test("managed static FAQ snapshot is explicit, backward compatible, immutable and bounded by existing command receipt budget",async t=>{
 const f=await ready(t);draft(f.sqlite,{...emptyDraft,commands:[command()],flows:[keywordFlow(),keywordFlow("faq2","játék","Játsszunk!")]});
 const before=f.calls.length,read=await readManagedCommandActivationStatus(f.env,SITE,now+3000);assert.equal(read.canActivate,true,JSON.stringify(read));assert.equal(f.calls.length,before);
 const a=await activate(f);assert.deepEqual(a.keywordReplies,[{id:"flow:faq1",keyword:"szabály",message:"A szabály: légy kedves."},{id:"flow:faq2",keyword:"játék",message:"Játsszunk!"}]);assert.ok(Object.isFrozen(a.keywordReplies[0]));
 const snapshot=JSON.parse(f.sqlite.prepare("SELECT compiled_commands_json FROM twitch_managed_chatbot_command_activations").get().compiled_commands_json);assert.equal(snapshot.siteId,SITE);assert.equal(snapshot.revision,1);assert.deepEqual(snapshot.managedKeywordRepliesV1,a.keywordReplies);assert.equal(snapshot.commands.length,1);
 assert.equal((await reserveManagedCommandSend(f.env.DB,a,evt(a),{commandId:"flow:faq1",globalCooldownSeconds:0,userCooldownSeconds:0},now+4000)).ok,false);
 const reserved=await reserveManagedCommandSend(f.env.DB,a,evt(a,2),{commandId:"flow:faq1",globalCooldownSeconds:60,userCooldownSeconds:60},now+4000);assert.equal(reserved.ok,true);
 assert.equal(await confirmManagedCommandSendCurrent(f.env.DB,a,reserved.reservation,now+4100),true);assert.equal(await confirmManagedCommandSendCurrent(f.env.DB,a,reserved.reservation,now+4200),false);
 assert.equal((await reserveManagedCommandSend(f.env.DB,a,evt(a,3,"301"),{commandId:"flow:faq1",globalCooldownSeconds:60,userCooldownSeconds:60},now+5000)).ok,false);
 draft(f.sqlite,{...emptyDraft,commands:[command()],flows:[keywordFlow("faq1","szabály","Új draft")]},2);
 assert.equal((await readManagedCommandActivation(f.env.DB,SITE,now+6000)).keywordReplies[0].message,"A szabály: légy kedves.");
 assert.equal(f.sqlite.prepare("SELECT active_json FROM chatbot_configs").get().active_json,"private-untouched");
});
test("managed keyword activation rejects variables, slash actions, graph expansions and identity collisions without provider reads",async t=>{
 const f=await ready(t);const before=f.calls.length;
 const invalid=[
  [keywordFlow("faq","szabály","{{user.id}}")],
  [keywordFlow("faq","szabály","/ban user")],
  [keywordFlow("faq","szabály","hello",{trigger:{kind:"chat.command",reference:"hello"}})],
  [keywordFlow("faq","szabály","hello",{nodes:[{id:"reply",kind:"action",action:{kind:"chat.reply",text:"hello"}},{id:"stop",kind:"stop"}],edges:[{from:"reply",to:"stop",when:"success"}]})],
  [keywordFlow("faq"),keywordFlow("faq","játék")],
  [keywordFlow("x".repeat(124))]
 ];
 for(const flows of invalid){
  draft(f.sqlite,{...emptyDraft,commands:[command()],flows});
  const result=await readManagedCommandActivationStatus(f.env,SITE,now+3000);
  assert.equal(result.canActivate,false,JSON.stringify(result));assert.equal(result.eligibilityCode,"unsupported_draft",JSON.stringify(result));
  assert.equal((await activateManagedCommands(f.env,SITE,1,0,now+3000)).active,false);
 }
 draft(f.sqlite,{...emptyDraft,commands:[command({id:"flow:faq"})],flows:[keywordFlow("faq")]});
 assert.equal((await readManagedCommandActivationStatus(f.env,SITE,now+3000)).canActivate,false);
 assert.equal(f.calls.length,before);
});


test("managed release preserves exact dry-run policy and admits viewer-free timer reference",async t=>{
 const f=await ready(t);
 f.env.TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY="enabled";f.env.TWITCH_MANAGED_BOT_TIMER_RUNTIME_READY="enabled";
 const moderation={mode:"dry-run",rules:[{id:"rule1",kind:"phrase",terms:["sensitive"],action:{kind:"warn"}}]};
 const timer={id:"welcome",revision:1,enabled:true,timezone:"Europe/Budapest",schedule:{kind:"interval",anchorAt:now,intervalSeconds:600},rotation:{mode:"sequential",items:[{id:"a",kind:"command",value:"hello"}]}};
 draft(f.sqlite,{...emptyDraft,commands:[command({template:"Welcome!"})],timers:[timer],moderation});
 assert.equal((await readManagedCommandActivationStatus(f.env,SITE,now+3000)).canActivate,true);
 const a=await activate(f);
 assert.equal(a.moderation.mode,"dry-run");assert.equal(a.moderation.rules[0].id,"rule1");assert.equal(a.moderation.revision,1);
 assert.ok(Object.isFrozen(a.moderation.rules[0]));
 draft(f.sqlite,{...emptyDraft,commands:[command()],moderation:{...moderation,mode:"enforce"}},2);
 assert.equal((await readManagedCommandActivationStatus(f.env,SITE,now+4000)).eligibilityCode,"unsupported_draft");
 assert.equal((await readManagedCommandActivation(f.env.DB,SITE,now+4000)).moderation.mode,"dry-run");
});

test("0061 operator-only race after provider reconciliation cannot install a stale initial release even after new recovery",async t=>{
 const f=await ready(t),baseDB=f.env.DB;let injected=false,recoveryResult=null;
 f.env.DB={prepare(sql){
  const stmt=baseDB.prepare(sql);
  if(!sql.includes("FROM twitch_managed_bot_registrations WHERE site_id=? AND state NOT IN"))return stmt;
  return {...stmt,bind(...args){const bound=stmt.bind(...args);return {...bound,first:async()=>{
   if(!injected&&count(f.calls,"read")===1){injected=true;
    await advanceOperator(f.env,now+3000);
    recoveryResult=await recoverManagedBotRegistration(f.env,SITE,now+3100);
   }
   return bound.first();
  }};}};
 }};
 // The exact channel stays unchanged: only binding the operator epoch in the
 // final SQL (in addition to the pair proof) prevents this stale activation.
 const result=await activateManagedCommands(f.env,SITE,1,0,now+3000);
 assert.equal(injected,true);assert.equal(recoveryResult.code,"recovered",JSON.stringify(recoveryResult));
 assert.equal(result.active,false);assert.equal(result.code,"revision_conflict");assert.equal(f.sqlite.prepare("SELECT count(*) n FROM twitch_managed_chatbot_command_activations").get().n,0);
 f.env.DB=baseDB;const newActive=await activate(f,1,0,now+4000);assert.equal(newActive.activationVersion,1);
 assert.equal(count(f.calls,"create"),1);assert.equal(count(f.calls,"read"),3);
});

test("managed loyalty readiness is opt-in and immutable; viewer rewards still require their own runtime",async t=>{
 const f=await ready(t),loyalty={enabled:true,award:3,dailyCap:30,minIntervalSeconds:60};
 draft(f.sqlite,{...emptyDraft,commands:[command()],loyalty});
 const status=()=>readManagedCommandActivationStatus(f.env,SITE,now+3000);
 assert.deepEqual((await status()).issues,[{kind:"configuration",reasons:["loyalty_not_ready"]}]);
 f.env.TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY="enabled";
 assert.equal((await status()).canActivate,true);
 const a=await activate(f);
 assert.deepEqual(a.loyalty,loyalty);assert.ok(Object.isFrozen(a.loyalty));
 const snapshot=JSON.parse(f.sqlite.prepare("SELECT compiled_commands_json FROM twitch_managed_chatbot_command_activations").get().compiled_commands_json);
 assert.deepEqual(snapshot.managedLoyaltyV1,loyalty);
 draft(f.sqlite,{...emptyDraft,commands:[command()],loyalty:{...loyalty,award:5}},2);
 assert.deepEqual((await readManagedCommandActivation(f.env.DB,SITE,now+5000)).loyalty,loyalty);
 draft(f.sqlite,{...emptyDraft,commands:[command()],loyalty,viewerRewards:{enabled:true}},3);
 assert.deepEqual((await readManagedCommandActivationStatus(f.env,SITE,now+5000)).issues,[{kind:"configuration",reasons:["viewer_rewards_enabled"]}]);
});

test("activation and send fences materialize the independent live proof to stay within production D1 expression limits",async t=>{
 const f=await ready(t);const a=await activate(f);
 const at=a.activatedAtMs+10;
 const r=await reserveManagedCommandSend(f.env.DB,a,evt(a,777,"300",at),cmd(a),at);
 assert.equal(r.ok,true);
 assert.equal(await confirmManagedCommandSendCurrent(f.env.DB,a,r.reservation,at+1),true);
 for(const sql of f.writes.filter(s=>s.includes("INSERT INTO twitch_managed_chatbot_command_activations")||s.includes("INSERT INTO twitch_managed_chatbot_command_receipts")||s.includes("SET state='sending'"))){
  assert.match(sql,/EXISTS\(WITH live_ready AS MATERIALIZED\(SELECT r\.attempt_id FROM twitch_managed_bot_registrations r WHERE r\.site_id=\? AND r\.attempt_id=\?/);
 }
 assert.equal(f.writes.filter(s=>s.includes("WITH live_ready AS MATERIALIZED")).length,3);
});

test("two connected tenants share no activation, draft, cooldown, deduplication, pause or authorization state",async t=>{
 const secondSub=status=>subscription(status,{id:"sub-2",condition:{broadcaster_user_id:"101",user_id:"200"}});
 let fixture, revokeOnGet=false;
 const f=await ready(t,{
  onCreate:body=>Response.json({data:[body.condition.broadcaster_user_id==="101"?secondSub("webhook_callback_verification_pending"):subscription()]},{status:202}),
  onGet:id=>{
   if(revokeOnGet)fixture.sqlite.exec("UPDATE site_memberships SET status='revoked' WHERE user_id='admin-b'");
   return Response.json({data:[id==="sub-2"?secondSub("enabled"):subscription("enabled")]});
  }
 });fixture=f;
 Object.assign(f.env,{SITE_TENANT_ADMIN_ENABLED:"enabled",SITE_MEMBERSHIP_ENFORCEMENT:"enabled",SITE_SCOPED_SETTINGS_ENABLED:"enabled",TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:"enabled"});
 const cipher=await encryptTwitchToken(f.env.TWITCH_TOKEN_ENCRYPTION_KEY,"tenant_other");
 f.sqlite.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run("connection-b","other","101","connected",'["channel:bot"]',cipher.ciphertext,cipher.iv,"refresh","iv","2030-01-01T02:00:00.000Z",null,null,null);
 draft(f.sqlite,{...emptyDraft,commands:[command({template:"Second tenant reply"})]},1,"other");
 assert.equal((await startManagedBotRegistration(f.env,"other",now)).phase,"pending_verification");
 const otherRegistration=(await readCurrentManagedRegistration(f.env.DB,"other")).record;
 assert.equal((await signAndPersist(f.env,otherRegistration,now+2000,secondSub("webhook_callback_verification_pending"))).ok,true);
 assert.equal((await activateManagedCommands(f.env,SITE,1,0,now+3000,{userId:"admin-a",sessionHash:"hash-a"})).active,true);
 const a=await readManagedCommandActivation(f.env.DB,SITE,now+3500);
 assert.equal((await activateManagedCommands(f.env,"other",1,0,now+4000,{userId:"admin-a",sessionHash:"hash-a"})).code,"authorization_changed","first tenant admin cannot mutate second");
 revokeOnGet=true;
 assert.equal((await activateManagedCommands(f.env,"other",1,0,now+4100,{userId:"admin-b",sessionHash:"hash-b"})).code,"authorization_changed","revocation racing provider GET fences activation");
 revokeOnGet=false;
 f.sqlite.exec("UPDATE site_memberships SET status='active' WHERE user_id='admin-b'");
 assert.equal((await activateManagedCommands(f.env,"other",1,0,now+4200,{userId:"admin-b",sessionHash:"hash-b"})).active,true);
 const b=await readManagedCommandActivation(f.env.DB,"other",now+5000);
 const providerCalls=f.calls.length;
 // Even correctly correlated durable registrations cannot remain eligible
 // when the deployed shared app or bot has changed.
 for(const change of [{TWITCH_CLIENT_ID:"retired-client"},{TWITCH_MANAGED_BOT_USER_ID:"999"}]){
  const mismatched={...f.env,...change};
  for(const [tenant,actor] of [[SITE,{userId:"admin-a",sessionHash:"hash-a"}],["other",{userId:"admin-b",sessionHash:"hash-b"}]]){
   const current=await readManagedCommandActivationStatus(mismatched,tenant,now+5000);
   assert.equal(current.active,false);assert.equal(current.canActivate,false);assert.equal(current.code,"connection_changed");
   assert.equal((await activateManagedCommands(mismatched,tenant,1,1,now+5000,actor)).code,"registration_not_ready");
  }
 }
 // Repeating the current second tenant revision is a local no-op. No
 // provider re-read or generation bump occurs in either tenant.
 const repeated=await activateManagedCommands(f.env,"other",1,1,now+5000,{userId:"admin-b",sessionHash:"hash-b"});
 assert.equal(repeated.code,"already_active");assert.equal(repeated.active,true);assert.equal(repeated.activationVersion,1);
 assert.equal(f.calls.length,providerCalls);
 assert.equal(b.config.commands[0].id,a.config.commands[0].id);
 assert.notEqual(b.config.commands[0].template,a.config.commands[0].template);
 const at=now+6000,event=evt(a,777,"300",at);
 const ar=await reserveManagedCommandSend(f.env.DB,a,event,cmd(a),at),br=await reserveManagedCommandSend(f.env.DB,b,event,cmd(b),at);
 assert.ok(ar.ok&&br.ok,"tenant-local identical IDs must reserve independently");
 assert.equal(await confirmManagedCommandSendCurrent(f.env.DB,a,br.reservation,at+1),false);
 assert.equal(await confirmManagedCommandSendCurrent(f.env.DB,a,ar.reservation,at+1),true);
 assert.equal(await finalizeManagedCommandSend(f.env.DB,ar.reservation,"sent",at+2),true);
 assert.equal((await pauseManagedCommands(f.env,"other",1,at+3,{userId:"admin-a",sessionHash:"hash-a"})).code,"authorization_changed");
 const rawDB=f.env.DB;
 // Only the second tenant's draft becomes unreadable; the first tenant's
 // release remains eligible. The second site's exact pause still works.
 f.env.DB={prepare(sql){const stmt=rawDB.prepare(sql);if(!sql.startsWith("SELECT c.draft_revision AS draftRevision"))return stmt;
  return {...stmt,bind(...args){if(args[0]==="other")throw Error("second tenant draft unavailable");return stmt.bind(...args);}};
 }};
 const degraded=await readManagedCommandActivationStatus(f.env,"other",at+3);
 assert.equal(degraded.code,"storage_unavailable");assert.equal(degraded.active,false);assert.equal(degraded.canActivate,false);assert.equal(degraded.paused,false);assert.equal(degraded.activationVersion,1);
 assert.equal((await readManagedCommandActivationStatus(f.env,SITE,at+3)).active,true);
 assert.equal((await pauseManagedCommands(f.env,"other",1,at+3,{userId:"admin-a",sessionHash:"hash-a"})).code,"authorization_changed");
 const paused=await pauseManagedCommands(f.env,"other",1,at+3,{userId:"admin-b",sessionHash:"hash-b"});
 assert.equal(paused.code,"paused");assert.equal(paused.eligibilityCode,"storage_unavailable");assert.equal(paused.canActivate,false);
 assert.equal(f.calls.length,providerCalls);
 f.env.DB=rawDB;
 assert.equal(await confirmManagedCommandSendCurrent(f.env.DB,b,br.reservation,at+4),false);
 assert.equal((await readManagedCommandActivationStatus(f.env,SITE,at+5)).active,true);
 assert.equal((await readManagedCommandActivationStatus(f.env,"other",at+5)).paused,true);
 assert.equal((await activateManagedCommands(f.env,"other",1,2,at+6,{userId:"admin-b",sessionHash:"hash-b"})).active,true);
 const persisted=f.sqlite.prepare("SELECT activated_at_ms FROM twitch_managed_chatbot_command_activations WHERE site_id=?").get("other").activated_at_ms;
 const replayAt=Math.max(at+100,persisted+1); // activation includes real elapsed provider-check time
 const b2=await readManagedCommandActivation(f.env.DB,"other",replayAt);assert.ok(b2);assert.equal(b2.activationVersion,3);
 const r=await reserveManagedCommandSend(f.env.DB,b2,evt(b2,778,"300",replayAt),cmd(b2),replayAt);assert.ok(r.ok);
 f.sqlite.exec("UPDATE sites SET status='archived' WHERE id='other'");
 assert.equal(await confirmManagedCommandSendCurrent(f.env.DB,b2,r.reservation,replayAt+1),false);
 assert.equal(await readManagedCommandActivation(f.env.DB,"other",replayAt+1),null);
 assert.equal((await readManagedCommandActivationStatus(f.env,"other",replayAt+1)).code,"invalid");
 assert.equal((await pauseManagedCommands(f.env,"other",3,replayAt+1,{userId:"admin-b",sessionHash:"hash-b"})).code,"invalid");
 assert.equal((await readManagedCommandActivationStatus(f.env,SITE,replayAt+1)).active,true);
});

import {managedBotCommandRuntimeRoute,MANAGED_COMMAND_RUNTIME_ADMIN_PATH} from "../src/routes/admin/managed-bot-command-runtime.ts";
import {managedBotTimerRuntimeRoute,MANAGED_TIMER_RUNTIME_ADMIN_PATH} from "../src/routes/admin/managed-bot-timer-runtime.ts";
import {readManagedTimerStatus} from "../src/core/twitch-managed-bot-timer-store.ts";
import {generateTenantSessionToken,hashTenantSessionToken,hashSessionToken} from "../src/core/auth/session.ts";
test("managed command HTTP CAS rechecks the exact host-bound session across grant checks and the final write",async t=>{
 const secondSub=status=>subscription(status,{id:"sub-2",condition:{broadcaster_user_id:"101",user_id:"200"}});
 let fixture,changeSession=null;
 const f=await ready(t,{
  onCreate:body=>Response.json({data:[body.condition.broadcaster_user_id==="101"?secondSub("webhook_callback_verification_pending"):subscription()]},{status:202}),
  onGet:id=>{
   if(changeSession)changeSession(fixture.sqlite);
   return Response.json({data:[id==="sub-2"?secondSub("enabled"):subscription("enabled")]});
  }
 });fixture=f;
 Object.assign(f.env,{SITE_TENANT_ADMIN_ENABLED:"enabled",SITE_MEMBERSHIP_ENFORCEMENT:"enabled",SITE_SCOPED_SETTINGS_ENABLED:"enabled",TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:"enabled",SITE_HOST_BINDINGS:JSON.stringify({"first.example.test":SITE,"second.example.test":"other"}),
  TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY:"enabled",TWITCH_MANAGED_BOT_TIMER_RUNTIME_READY:"enabled"});
 f.sqlite.exec(migration("0059_twitch_managed_chatbot_timers"));
 const timer=value=>({id:"same-timer",enabled:true,revision:1,timezone:"UTC",schedule:{kind:"interval",anchorAt:now,intervalSeconds:60},rotation:{mode:"sequential",items:[{id:"same-item",kind:"text",value,weight:1}]}});
 draft(f.sqlite,{...emptyDraft,commands:[command()],timers:[timer("First private timer")]});
 const cipher=await encryptTwitchToken(f.env.TWITCH_TOKEN_ENCRYPTION_KEY,"tenant_other");
 f.sqlite.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run("connection-b","other","101","connected",'["channel:bot"]',cipher.ciphertext,cipher.iv,"refresh","iv","2030-01-01T02:00:00.000Z",null,null,null);
 draft(f.sqlite,{...emptyDraft,commands:[command({template:"Only second tenant"})],timers:[timer("Second private timer")]},1,"other");
 assert.equal((await startManagedBotRegistration(f.env,"other",now)).phase,"pending_verification");
 const otherRegistration=(await readCurrentManagedRegistration(f.env.DB,"other")).record;
 assert.equal((await signAndPersist(f.env,otherRegistration,now+2000,secondSub("webhook_callback_verification_pending"))).ok,true);
 const firstOrigin="https://first.example.test",secondOrigin="https://second.example.test";
 const firstToken="old-first-session",secondToken=generateTenantSessionToken(),alternateToken=generateTenantSessionToken();
 const firstHash=await hashSessionToken(firstToken),secondHash=await hashTenantSessionToken(secondToken,"other",new Request(secondOrigin)),alternateHash=await hashTenantSessionToken(alternateToken,"other",new Request(secondOrigin));
 const setSession=(id,user,hash,expires="2031-01-01T00:00:00.000Z")=>f.sqlite.prepare("INSERT INTO sessions VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET token_hash=excluded.token_hash,expires_at=excluded.expires_at").run(id,user,hash,expires);
 // Keep another session for both users; losing just the initiating session
 // must deny even if the actor still has an active admin role and another login.
 setSession("first-http","admin-a",firstHash);
 setSession("second-http","admin-b",secondHash);
 setSession("second-alternate","admin-b",alternateHash);
 const origNow=Date.now;
 let at=now+3000;Date.now=()=>at;t.after(()=>Date.now=origNow);
 const request=(origin,siteId,token,body)=>managedBotCommandRuntimeRoute(new Request(origin+MANAGED_COMMAND_RUNTIME_ADMIN_PATH,{method:"POST",headers:{Cookie:"sanci9517_session="+token,Origin:origin,"Content-Type":"application/json","Sec-Fetch-Site":"same-origin"},body:JSON.stringify(body)}),f.env,siteId);
 const activation={confirm:true,action:"activate",expectedDraftRevision:1,expectedActivationVersion:0};
 assert.equal((await request(secondOrigin,"other",firstToken,activation)).status,401);
 assert.equal((await request(firstOrigin,SITE,secondToken,activation)).status,401);
 assert.equal((await request(firstOrigin,SITE,firstToken,activation)).status,200,"first-site legacy session remains compatible");
 at+=1000;
 changeSession=db=>db.prepare("DELETE FROM sessions WHERE token_hash=?").run(secondHash);
 let response=await request(secondOrigin,"other",secondToken,activation);
 assert.equal(response.status,403);assert.equal((await response.json()).code,"authorization_changed");
 assert.equal(f.sqlite.prepare("SELECT count(*) n FROM twitch_managed_chatbot_command_activations WHERE site_id='other'").get().n,0);
 assert.ok(f.sqlite.prepare("SELECT 1 FROM sessions WHERE token_hash=?").get(alternateHash));
 setSession("second-http","admin-b",secondHash);
 at+=1000;changeSession=db=>db.prepare("UPDATE sessions SET expires_at=? WHERE token_hash=?").run(new Date(at).toISOString(),secondHash);
 response=await request(secondOrigin,"other",secondToken,activation);
 assert.equal(response.status,403);assert.equal((await response.json()).code,"authorization_changed");
 assert.equal(f.sqlite.prepare("SELECT count(*) n FROM twitch_managed_chatbot_command_activations WHERE site_id='other'").get().n,0);
 at+=1000;changeSession=db=>db.exec("UPDATE site_domains SET status='revoked' WHERE hostname='second.example.test'");
 response=await request(secondOrigin,"other",alternateToken,activation);
 assert.equal(response.status,403);assert.equal((await response.json()).code,"authorization_changed");
 assert.equal(f.sqlite.prepare("SELECT count(*) n FROM twitch_managed_chatbot_command_activations WHERE site_id='other'").get().n,0);
 f.sqlite.exec("UPDATE site_domains SET status='verified' WHERE hostname='second.example.test'");
 changeSession=null;at+=1000;
 const activationDB=f.env.DB;
 f.env.DB={prepare(sql){const stmt=activationDB.prepare(sql);if(!sql.startsWith("INSERT INTO twitch_managed_chatbot_command_activations("))return stmt;
  return {...stmt,bind(...args){const bound=stmt.bind(...args);return {...bound,run:async()=>{f.sqlite.exec("UPDATE site_domains SET status='revoked' WHERE hostname='second.example.test'");return bound.run();}};}};
 }};
 response=await request(secondOrigin,"other",alternateToken,activation);
 assert.equal(response.status,403);assert.equal((await response.json()).code,"authorization_changed");
 assert.equal(f.sqlite.prepare("SELECT count(*) n FROM twitch_managed_chatbot_command_activations WHERE site_id='other'").get().n,0);
 f.env.DB=activationDB;f.sqlite.exec("UPDATE site_domains SET status='verified' WHERE hostname='second.example.test'");
 response=await request(secondOrigin,"other",alternateToken,activation);assert.equal(response.status,200,await response.clone().text());
 assert.equal((await response.json()).activationVersion,1);
 // Race specifically at the pause mutation after the route and core checks.
 const rawDB=f.env.DB;
 f.env.DB={prepare(sql){
  const stmt=rawDB.prepare(sql);
  if(!sql.startsWith("UPDATE twitch_managed_chatbot_command_activations SET paused=1"))return stmt;
  return {...stmt,bind(...args){const bound=stmt.bind(...args);return {...bound,run:async()=>{
   f.sqlite.prepare("DELETE FROM sessions WHERE token_hash=?").run(alternateHash);
   return bound.run();
  }};}};
 }};
 at+=1000;
 response=await request(secondOrigin,"other",alternateToken,{confirm:true,action:"pause",expectedActivationVersion:1});
 assert.equal(response.status,403);assert.equal((await response.json()).code,"authorization_changed");
 f.env.DB=rawDB;
 const statuses=await Promise.all([readManagedCommandActivationStatus(f.env,SITE,at),readManagedCommandActivationStatus(f.env,"other",at)]);
 assert.deepEqual(statuses.map(s=>[s.active,s.activationVersion]),[[true,1],[true,1]]);
 assert.equal((await readManagedCommandActivation(f.env.DB,"other",at)).config.commands[0].template,"Only second tenant");
 // A GET may finish reading private activation details before the initiating
 // cookie expires or the site admin is demoted. Another session for the
 // same user must not make the in-flight response authorized.
 setSession("second-http","admin-b",secondHash);setSession("second-alternate","admin-b",alternateHash);
 const get=(token,origin,siteId)=>managedBotCommandRuntimeRoute(new Request(origin+MANAGED_COMMAND_RUNTIME_ADMIN_PATH,{headers:{Cookie:"sanci9517_session="+token}}),f.env,siteId);
 const hookRead=effect=>{f.env.DB={prepare(sql){const stmt=rawDB.prepare(sql);if(!sql.includes("FROM twitch_managed_chatbot_command_activations a JOIN sites"))return stmt;
  return {...stmt,bind(...args){const bound=stmt.bind(...args);return {...bound,first:async()=>{const row=await bound.first();effect();return row;}};}};
 }}};
 hookRead(()=>f.sqlite.prepare("DELETE FROM sessions WHERE token_hash=?").run(secondHash));
 response=await get(secondToken,secondOrigin,"other");assert.equal(response.status,403);assert.equal(await response.text(),"");f.env.DB=rawDB;
 assert.equal((await get(alternateToken,secondOrigin,"other")).status,200);
 setSession("second-http","admin-b",secondHash);
 hookRead(()=>f.sqlite.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='other'"));
 response=await get(secondToken,secondOrigin,"other");assert.equal(response.status,403);assert.equal(await response.text(),"");f.env.DB=rawDB;
 f.sqlite.exec("UPDATE site_memberships SET role='admin' WHERE site_id='other'");
 assert.equal((await get(firstToken,firstOrigin,SITE)).status,200);
 // Revoke the verified host after private activation reads. The still
 // valid site-bound session must not disclose its site's metadata.
 const revokeDomain=()=>f.sqlite.exec("UPDATE site_domains SET status='revoked' WHERE hostname='second.example.test'");
 const restoreDomain=()=>f.sqlite.exec("UPDATE site_domains SET status='verified' WHERE hostname='second.example.test'");
 hookRead(revokeDomain);
 response=await get(secondToken,secondOrigin,"other");
 assert.equal(response.status,403);assert.equal(await response.text(),"");f.env.DB=rawDB;
 assert.equal((await get(firstToken,firstOrigin,SITE)).status,200);restoreDomain();
 // Revoke the domain precisely at the pause statement; the authenticated
 // membership and independent session are unchanged. The CAS must be inert.
 f.env.DB={prepare(sql){const stmt=rawDB.prepare(sql);if(!sql.startsWith("UPDATE twitch_managed_chatbot_command_activations SET paused=1"))return stmt;
  return {...stmt,bind(...args){const bound=stmt.bind(...args);return {...bound,run:async()=>{revokeDomain();return bound.run();}};}};
 }};
 response=await request(secondOrigin,"other",secondToken,{confirm:true,action:"pause",expectedActivationVersion:1});
 assert.equal(response.status,403);assert.deepEqual((await response.json()).code,"authorization_changed");f.env.DB=rawDB;restoreDomain();
 assert.equal((await readManagedCommandActivationStatus(f.env,SITE,at)).active,true);
 assert.equal((await readManagedCommandActivationStatus(f.env,"other",at)).active,true);
 // Timers use the same host-aware fence, but independent versioned CAS.
 const timerCall=(origin,siteId,token,body)=>managedBotTimerRuntimeRoute(new Request(origin+MANAGED_TIMER_RUNTIME_ADMIN_PATH,{method:body?"POST":"GET",headers:{Cookie:"sanci9517_session="+token,...(body?{Origin:origin,"Content-Type":"application/json","Sec-Fetch-Site":"same-origin"}:{})},...(body?{body:JSON.stringify(body)}:{})}),f.env,siteId);
 const timerActivate={confirm:true,action:"activate",expectedDraftRevision:1,expectedCommandActivationVersion:1,expectedTimerActivationVersion:0};
 assert.equal((await timerCall(firstOrigin,SITE,firstToken,timerActivate)).status,200);
 assert.equal((await timerCall(secondOrigin,"other",firstToken,timerActivate)).status,401);
 const timerRace=(prefix,effect)=>{f.env.DB={prepare(sql){const stmt=rawDB.prepare(sql);if(!sql.startsWith(prefix))return stmt;
  return {...stmt,bind(...args){const bound=stmt.bind(...args);return {...bound,run:async()=>{effect();return bound.run();}};}};
 }};};
 timerRace("INSERT INTO twitch_managed_chatbot_timer_activations(",revokeDomain);
 response=await timerCall(secondOrigin,"other",secondToken,timerActivate);
 assert.equal(response.status,403,await response.clone().text());assert.equal((await response.json()).code,"authorization_changed");
 assert.equal(f.sqlite.prepare("SELECT count(*) n FROM twitch_managed_chatbot_timer_activations WHERE site_id='other'").get().n,0);
 f.env.DB=rawDB;restoreDomain();
 assert.equal((await timerCall(secondOrigin,"other",secondToken,timerActivate)).status,200);
 const timerPause={confirm:true,action:"pause",expectedTimerActivationVersion:1};
 timerRace("UPDATE twitch_managed_chatbot_timer_activations SET paused=1",revokeDomain);
 response=await timerCall(secondOrigin,"other",secondToken,timerPause);
 assert.equal(response.status,403,await response.clone().text());assert.equal((await response.json()).code,"authorization_changed");
 f.env.DB=rawDB;restoreDomain();
 assert.equal((await readManagedTimerStatus(f.env,SITE,at)).active,true);
 assert.equal((await readManagedTimerStatus(f.env,"other",at)).active,true);
 f.env.DB={prepare(sql){const stmt=rawDB.prepare(sql);if(!sql.includes("FROM twitch_managed_chatbot_timer_activations WHERE"))return stmt;
  return {...stmt,bind(...args){const bound=stmt.bind(...args);return {...bound,first:async()=>{const result=await bound.first();revokeDomain();return result;}};}};
 }};
 response=await timerCall(secondOrigin,"other",secondToken);assert.equal(response.status,403);assert.equal(await response.text(),"");f.env.DB=rawDB;restoreDomain();
 assert.equal((await timerCall(firstOrigin,SITE,firstToken)).status,200);
 assert.equal((await timerCall(secondOrigin,"other",secondToken,timerPause)).status,200);
 assert.equal((await readManagedTimerStatus(f.env,"other",at)).paused,true);
 assert.equal((await readManagedTimerStatus(f.env,SITE,at)).active,true);
 // If the CAS committed while authorized, later logout must not roll it
 // back or report the now-private release metadata to that old browser.
 f.env.DB={prepare(sql){const stmt=rawDB.prepare(sql);
  if(sql.startsWith("SELECT c.draft_revision AS draftRevision"))return {...stmt,bind(...args){if(args[0]==="other")throw Error("second site's draft unavailable");return stmt.bind(...args);}};
  if(!sql.startsWith("UPDATE twitch_managed_chatbot_command_activations SET paused=1"))return stmt;
  return {...stmt,bind(...args){const bound=stmt.bind(...args);return {...bound,run:async()=>{const result=await bound.run();f.sqlite.prepare("DELETE FROM sessions WHERE token_hash=?").run(secondHash);return result;}};}};
 }};
 response=await get(secondToken,secondOrigin,"other");assert.equal(response.status,200);const degradedStatus=await response.json();
 assert.equal(degradedStatus.code,"storage_unavailable");assert.equal(degradedStatus.activationVersion,1);assert.equal(degradedStatus.paused,false);assert.equal(degradedStatus.active,false);assert.equal(degradedStatus.canActivate,false);
 at+=1000;response=await request(secondOrigin,"other",secondToken,{confirm:true,action:"pause",expectedActivationVersion:1});
 assert.equal(response.status,403);assert.deepEqual(await response.json(),{code:"authorization_changed"});f.env.DB=rawDB;
 assert.equal((await readManagedCommandActivationStatus(f.env,"other",at)).paused,true);
 assert.equal((await readManagedCommandActivationStatus(f.env,SITE,at)).active,true);
 assert.equal((await get(alternateToken,secondOrigin,"other")).status,200);
 // First-site legacy membership-off HTTP operations still use their
 // initiating global admin session at the actual mutation, unlike trusted
 // server-internal compatibility helpers without an HTTP actor.
 f.env.SITE_MEMBERSHIP_ENFORCEMENT="disabled";
 const firstPause={confirm:true,action:"pause",expectedActivationVersion:1};
 timerRace("UPDATE twitch_managed_chatbot_command_activations SET paused=1",()=>f.sqlite.prepare("DELETE FROM sessions WHERE token_hash=?").run(firstHash));
 response=await request(firstOrigin,SITE,firstToken,firstPause);
 assert.equal(response.status,403,await response.clone().text());assert.equal((await response.json()).code,"authorization_changed");
 f.env.DB=rawDB;setSession("first-http","admin-a",firstHash);
 assert.equal((await readManagedCommandActivationStatus(f.env,SITE,at)).active,true);
 timerRace("UPDATE twitch_managed_chatbot_timer_activations SET paused=1",()=>f.sqlite.exec("UPDATE users SET role='viewer' WHERE id='admin-a'"));
 response=await timerCall(firstOrigin,SITE,firstToken,timerPause);
 assert.equal(response.status,403,await response.clone().text());assert.equal((await response.json()).code,"authorization_changed");
 f.env.DB=rawDB;f.sqlite.exec("UPDATE users SET role='admin' WHERE id='admin-a'");
 assert.equal((await readManagedTimerStatus(f.env,SITE,at)).active,true);
 f.env.SITE_MEMBERSHIP_ENFORCEMENT="enabled";
 assert.equal((await readManagedTimerStatus(f.env,"other",at)).paused,true);
});

test("activation and idempotent pause cannot report success for a newer concurrent release",async t=>{
 const f=await ready(t);
 const original=f.env.DB;
 let installed=false;
 const updateSnapshot=()=>{
  const existing=f.sqlite.prepare("SELECT activation_version,compiled_commands_json FROM twitch_managed_chatbot_command_activations WHERE site_id=?").get(SITE);
  const updated=JSON.parse(existing.compiled_commands_json);updated.revision=2;updated.commands[0].template="Concurrent release";
  draft(f.sqlite,{...emptyDraft,commands:[command({template:"Concurrent release"})]},2);
  f.sqlite.prepare("UPDATE twitch_managed_chatbot_command_activations SET activation_version=activation_version+1,draft_revision=2,compiled_commands_json=?,paused=0,activated_at_ms=updated_at_ms WHERE site_id=?").run(JSON.stringify(updated),SITE);
 };
 f.env.DB={prepare(sql){
  const stmt=original.prepare(sql);
  if(!sql.startsWith("INSERT INTO twitch_managed_chatbot_command_activations("))return stmt;
  return {...stmt,bind(...args){const bound=stmt.bind(...args);return {...bound,run:async()=>{
   const result=await bound.run();
   if(result.meta.changes===1){installed=true;updateSnapshot();}
   return result;
  }};}};
 }};
 const requested=await activateManagedCommands(f.env,SITE,1,0,now+3000);
 assert.equal(installed,true);
 assert.equal(requested.code,"revision_conflict");assert.equal(requested.active,false);
 f.env.DB=original;
 const current=await readManagedCommandActivation(f.env.DB,SITE,now+4000);
 assert.equal(current.activationVersion,2);assert.equal(current.draftRevision,2);assert.equal(current.config.commands[0].template,"Concurrent release");
 assert.equal((await pauseManagedCommands(f.env,SITE,2,now+5000)).code,"paused");
 // Simulate recovery from a legitimate pause by another admin just after
 // the idempotent pause request captured its old version.
 let changed=false;
 f.env.DB={prepare(sql){
  const stmt=original.prepare(sql);
  if(!sql.startsWith("SELECT a.site_id AS siteId")||!sql.includes("JOIN sites s ON s.id=a.site_id"))return stmt;
  return {...stmt,bind(...args){const bound=stmt.bind(...args);return {...bound,first:async()=>{
   const row=await bound.first();
   if(!changed&&row?.paused===1){changed=true;updateSnapshot();}
   return row;
  }};}};
 }};
 const repeated=await pauseManagedCommands(f.env,SITE,3,now+6000);
 assert.equal(changed,true);
 assert.equal(repeated.code,"revision_conflict");
 f.env.DB=original;
 assert.deepEqual(await readManagedCommandActivationStatus(f.env,SITE,now+7000).then(r=>[r.active,r.activationVersion,r.activeRevision]),[true,4,2]);
});

test("stored managed health explains setup and local release per tenant without provider calls or writes",async t=>{
 const {readManagedChatbotHealth}=await import("../src/core/chatbot-health.ts");
 const f=await ready(t);
 f.env.TWITCH_CHATBOT_EVENTSUB_SECRET="private-webhook-secret-fixture";
 const read=async(siteId=SITE,env=f.env)=>{
  const before=[f.calls.length,f.writes.length],beforeReads=f.reads.length;
  const result=await readManagedChatbotHealth(env,siteId,now+6000);
  assert.deepEqual([f.calls.length,f.writes.length],before);
  assert.ok(f.reads.length-beforeReads<=30,"bounded local setup lookups");
  assert.equal(result.source,"stored_managed_setup");assert.equal(result.liveProviderCheck,false);
  assert.doesNotMatch(JSON.stringify(result),/site-default|sub-1|operator_access|operator_refresh|tenant_access|tenant_other|connection-a|connection-b|root_secret|Hello|private-untouched/);
  return result;
 };
 assert.equal((await read()).reason,"not_activated");
 assert.equal((await read(SITE,{...f.env,TWITCH_CHATBOT_EVENTSUB_SECRET:undefined})).reason,"not_activated","no private EventSub secret required for managed registration");
 const beforeReads=f.reads.length;
 assert.equal((await read("other")).reason,"disabled");assert.equal(f.reads.length,beforeReads);
 const a=await activate(f);
 assert.equal((await read()).reason,"active_recorded");
 Object.assign(f.env,{SITE_TENANT_ADMIN_ENABLED:"enabled",SITE_MEMBERSHIP_ENFORCEMENT:"enabled",SITE_SCOPED_SETTINGS_ENABLED:"enabled",TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:"enabled"});
 assert.equal((await read("other")).reason,"tenant_disconnected");
 const c=await encryptTwitchToken(f.env.TWITCH_TOKEN_ENCRYPTION_KEY,"tenant_other");
 f.sqlite.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run("connection-b","other","101","connected","[]",c.ciphertext,c.iv,"refresh","iv","2030-01-01T02:00:00.000Z",null,null,null);
 assert.equal((await read("other")).reason,"tenant_scope_missing");
 f.sqlite.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?").run('["channel:bot"]',"other");
 assert.equal((await read("other")).reason,"not_registered");assert.equal((await read()).reason,"active_recorded");
 f.sqlite.exec("UPDATE sites SET status='inactive' WHERE id='other'");
 assert.equal((await read("other")).reason,"site_unavailable");
 draft(f.sqlite,{...emptyDraft,commands:[command({template:"New draft"})]},2);
 const older=await read();assert.equal(older.reason,"older_release_active");
 assert.deepEqual(older.release,{activationVersion:1,draftRevision:2,activeRevision:1,canActivate:true});
 assert.equal((await pauseManagedCommands({...f.env,SITE_MEMBERSHIP_ENFORCEMENT:"disabled"},SITE,a.activationVersion,now+5000)).code,"paused");
 assert.equal((await read()).reason,"paused");
 // A missing reviewed schema must never be treated as ready/not registered.
 f.sqlite.exec("DROP TABLE twitch_managed_chatbot_command_activations");
 assert.equal((await read()).reason,"storage_unavailable");
});

test("managed command graph requires exact action-only opt-in and rejects conflicting or unsupported paths",async t=>{
 const f=await ready(t),before=f.calls.length;
 const base=command({replyMode:"none",template:null,actionRef:"flow:conditional"});
 const graph={schemaVersion:1,id:"conditional",enabled:true,trigger:{kind:"chat.command",reference:"hello"},entry:"reply",nodes:[{id:"reply",kind:"action",action:{kind:"chat.reply",text:"Hello"}}],edges:[]};
 const rejected=[
  {commands:[command()],flows:[graph]},
  {commands:[base],flows:[]},
  {commands:[{...base,actionRef:"flow:other"}],flows:[graph]},
  {commands:[{...base,pointsCost:1}],flows:[graph]},
  {commands:[{...base,availability:"live"}],flows:[graph]},
  {commands:[{...base,enabled:false}],flows:[graph]},
  {commands:[base],flows:[{...graph,enabled:false}]},
  {commands:[base],flows:[graph,{...graph,id:"duplicate"}]},
  {commands:[base],flows:[{...graph,nodes:[{id:"reply",kind:"action",action:{kind:"chat.reply",text:"/ban other"}}]}]},
 ];
 for(const raw of rejected){
  draft(f.sqlite,{...emptyDraft,...raw});
  const result=await readManagedCommandActivationStatus(f.env,SITE,now+3000);
  assert.equal(result.canActivate,false,JSON.stringify(result));assert.equal(result.eligibilityCode,"unsupported_draft",JSON.stringify(result));
 }
 assert.equal(f.calls.length,before);
 draft(f.sqlite,{...emptyDraft,commands:[base],flows:[graph]});
 const a=await activate(f);assert.equal(a.commandFlows.length,1);assert.equal(a.commandFlows[0].commandId,"hello");assert.ok(Object.isFrozen(a.commandFlows[0].flow));
 const row=f.sqlite.prepare("SELECT compiled_commands_json FROM twitch_managed_chatbot_command_activations").get();
 const tampered=JSON.parse(row.compiled_commands_json);tampered.managedCommandFlowsV1[0].flow.channelId="999";
 assert.equal(decodeManagedCommandConfig(tampered),null);
 assert.ok(await readManagedCommandActivation(f.env.DB,SITE,now+5000));
});

test("managed native stream release refuses absent correlation/schema, disabled draft is compatible",async t=>{
 const f=await ready(t),before=f.calls.length;
 const stream={schemaVersion:1,id:"online",enabled:true,trigger:{kind:"stream.online"},entry:"reply",nodes:[{id:"reply",kind:"action",action:{kind:"chat.reply",text:"Welcome!"}}],edges:[]};
 draft(f.sqlite,{...emptyDraft,commands:[command()],flows:[stream]});
 let s=await readManagedCommandActivationStatus(f.env,SITE,now+3000);assert.equal(s.canActivate,false);assert.ok(s.issues.some(x=>x.reasons.includes("stream_flow_not_ready")));
 Object.assign(f.env,{TWITCH_MANAGED_BOT_STREAM_FLOW_READY:"enabled",TWITCH_EVENTSUB_DELIVERY_READY:"enabled",TWITCH_EVENTSUB_CORRELATION_READY:"enabled"});
 s=await readManagedCommandActivationStatus(f.env,SITE,now+3000);assert.equal(s.canActivate,false);assert.ok(s.issues.some(x=>x.reasons.includes("stream_flow_not_ready")));
 draft(f.sqlite,{...emptyDraft,commands:[command()],flows:[{...stream,enabled:false}]});
 assert.equal((await readManagedCommandActivationStatus(f.env,SITE,now+3000)).canActivate,true);
 assert.equal(f.calls.length,before);
});

test("welcome receipt uses a stable 24-hour viewer cooldown after the global minute expires",async t=>{
 const f=await ready(t);
 const welcome={schemaVersion:1,id:"welcome",enabled:true,trigger:{kind:"chat.welcome"},entry:"reply",nodes:[{id:"reply",kind:"action",action:{kind:"chat.reply",text:"Welcome!"}}],edges:[]};
 draft(f.sqlite,{...emptyDraft,commands:[command()],flows:[welcome]});
 const a=await activate(f);assert.deepEqual(a.welcomeRule,{id:"flow:welcome",message:"Welcome!"});
 const meta={commandId:"builtin-welcome-24h",globalCooldownSeconds:60,userCooldownSeconds:86400};
 const at=a.activatedAtMs+10;
 const first=await reserveManagedCommandSend(f.env.DB,a,evt(a,1,"300",at),meta,at);assert.ok(first.ok);
 assert.ok(await confirmManagedCommandSendCurrent(f.env.DB,a,first.reservation,at+1));assert.ok(await finalizeManagedCommandSend(f.env.DB,first.reservation,"uncertain",at+2));
 const later=at+60001;
 assert.equal((await reserveManagedCommandSend(f.env.DB,a,evt(a,2,"300",later),meta,later)).ok,false);
 assert.equal((await reserveManagedCommandSend(f.env.DB,a,evt(a,3,"301",later+1),meta,later+1)).ok,true);
 assert.equal((await reserveManagedCommandSend(f.env.DB,a,evt(a,4,"302",later+2),{...meta,userCooldownSeconds:0},later+2)).ok,false);
 assert.equal((await reserveManagedCommandSend(f.env.DB,a,evt(a,5,"100",later+2),meta,later+2)).ok,false);
 // Neither editing nor replacing a flow changes the reserved receipt ID.
 const newer={...welcome,id:"welcome-new"};
 draft(f.sqlite,{...emptyDraft,commands:[command()],flows:[newer]},2);
 const b=await activate(f,2,1,later+5000);
 assert.equal(b.welcomeRule.id,"flow:welcome-new");
 const after=b.activatedAtMs+60001;
 assert.equal((await reserveManagedCommandSend(f.env.DB,b,evt(b,6,"300",after),meta,after)).ok,false);
 const receipts=f.sqlite.prepare("SELECT count(*) n FROM twitch_managed_chatbot_command_receipts WHERE command_id='builtin-welcome-24h'").get();assert.equal(receipts.n,2);
});
test("duplicate or colliding welcome release is rejected before activation",async t=>{
 const f=await ready(t);
 const flow={schemaVersion:1,id:"welcome",enabled:true,trigger:{kind:"chat.welcome"},entry:"reply",nodes:[{id:"reply",kind:"action",action:{kind:"chat.reply",text:"Welcome!"}}],edges:[]};
 for(const [i,raw] of [[1,{...emptyDraft,commands:[command()],flows:[flow,{...flow,id:"welcome-2"}]}],[2,{...emptyDraft,commands:[command({id:"builtin-welcome-24h"})],flows:[flow]}],[3,{...emptyDraft,commands:[command()],flows:[{...flow,nodes:[{id:"reply",kind:"action",action:{kind:"chat.reply",text:"{{user.display_name}}"}}]}]}]]){
  draft(f.sqlite,raw,i);
  const a=await activateManagedCommands(f.env,SITE,i,0,now+3000+i);
  assert.equal(a.code,"unsupported_draft",JSON.stringify(a));
 }
 assert.equal(f.sqlite.prepare("SELECT count(*) n FROM twitch_managed_chatbot_command_activations").get().n,0);
});

test("welcome cooldown burst is zero receipt writes while ordinary command denied decisions remain durable",async t=>{
 const f=await ready(t);
 const welcome={schemaVersion:1,id:"welcome",enabled:true,trigger:{kind:"chat.welcome"},entry:"reply",nodes:[{id:"reply",kind:"action",action:{kind:"chat.reply",text:"Welcome!"}}],edges:[]};
 draft(f.sqlite,{...emptyDraft,commands:[command({globalCooldownSeconds:2,userCooldownSeconds:5})],flows:[welcome]});
 const a=await activate(f),at=a.activatedAtMs+10,m={commandId:"builtin-welcome-24h",globalCooldownSeconds:60,userCooldownSeconds:86400};
 const first=await reserveManagedCommandSend(f.env.DB,a,evt(a,1,"300",at),m,at);assert.ok(first.ok);
 assert.ok(await confirmManagedCommandSendCurrent(f.env.DB,a,first.reservation,at+1));assert.ok(await finalizeManagedCommandSend(f.env.DB,first.reservation,"uncertain",at+2));
 for(let n=2;n<202;n++){const time=at+3;assert.equal((await reserveManagedCommandSend(f.env.DB,a,evt(a,n,n%2?"300":"301",time),m,time)).ok,false);}
 assert.equal(f.sqlite.prepare("SELECT count(*) n FROM twitch_managed_chatbot_command_receipts").get().n,1);
 const later=at+60001;
 for(let n=202;n<402;n++)assert.equal((await reserveManagedCommandSend(f.env.DB,a,evt(a,n,"300",later),m,later)).ok,false);
 assert.equal(f.sqlite.prepare("SELECT count(*) n FROM twitch_managed_chatbot_command_receipts").get().n,1);
 const regular=await reserveManagedCommandSend(f.env.DB,a,evt(a,500,"302",later+1),cmd(a),later+1);assert.ok(regular.ok);
 assert.equal((await reserveManagedCommandSend(f.env.DB,a,evt(a,501,"302",later+2),cmd(a),later+2)).ok,false);
 assert.deepEqual(f.sqlite.prepare("SELECT state FROM twitch_managed_chatbot_command_receipts WHERE message_id='message-501'").get().state,"ignored");
 assert.equal(f.sqlite.prepare("SELECT count(*) n FROM twitch_managed_chatbot_command_receipts").get().n,3);
});
