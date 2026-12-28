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
const migrations=["0054_twitch_managed_bot_registration","0055_twitch_managed_bot_operator_grant","0057_twitch_managed_bot_registration_correlation","0058_twitch_managed_chatbot_commands","0059_twitch_managed_chatbot_timers","0060_twitch_managed_registration_recovery","0061_twitch_managed_registration_paired_recovery","0067_twitch_managed_registration_reconnect_recovery"].map(migration);
const now=Date.parse("2030-01-01T00:00:00Z");
const callback="https://example.test/api/integrations/twitch/chatbot/webhook",root="test_managed_webhook_root_secret_1234567890";
const operator={client_id:"client",user_id:"200",login:"managedbot",scopes:["user:read:chat","user:write:chat","user:bot"],expires_in:7200};
const tenant={client_id:"client",user_id:"100",login:"creator",scopes:["channel:bot"],expires_in:7200};
let seedCounter=0;
async function setup({correlation=true,activation=true,activity=false}={}){
  const sqlite=new DatabaseSync(":memory:");sqlite.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT NOT NULL DEFAULT 'active',name TEXT NOT NULL DEFAULT 'Fixture');INSERT INTO sites(id) VALUES('site-default'),('other');
    CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT NOT NULL UNIQUE REFERENCES sites(id),broadcaster_id TEXT NOT NULL,status TEXT NOT NULL,scopes_json TEXT NOT NULL,access_token_ciphertext TEXT NOT NULL,access_token_iv TEXT NOT NULL,refresh_token_ciphertext TEXT NOT NULL,refresh_token_iv TEXT NOT NULL,access_token_expires_at TEXT NOT NULL,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT);
    CREATE TABLE bot_connections(site_id TEXT PRIMARY KEY,status TEXT NOT NULL);
    CREATE TABLE chatbot_subscriptions(site_id TEXT PRIMARY KEY,status TEXT NOT NULL);
    CREATE TABLE twitch_eventsub_events(site_id TEXT,broadcaster_id TEXT,event_type TEXT,event_json TEXT,received_at TEXT,occurred_at TEXT);
    CREATE TABLE chatbot_configs(site_id TEXT PRIMARY KEY,draft_revision INTEGER NOT NULL,draft_json TEXT NOT NULL,active_revision INTEGER,active_json TEXT,paused INTEGER NOT NULL DEFAULT 1,updated_at INTEGER NOT NULL);`);
  const reads=[],writes=[];
  const DB={prepare(sql){
    const stmt=sqlite.prepare(sql),query=args=>({first:async()=>{reads.push(sql);return stmt.get(...args)??null;},all:async()=>{reads.push(sql);return {success:true,results:stmt.all(...args)}} ,run:async()=>{writes.push(sql);return {success:true,meta:{changes:Number(stmt.run(...args).changes)}};}});
    return {...query([]),bind:(...args)=>{assert.ok(args.length<=100,"D1 bound parameter limit: "+args.length);return query(args);}};
  }};
  const env={DB,TWITCH_CLIENT_ID:"client",TWITCH_CLIENT_SECRET:"test_secret_"+(++seedCounter),TWITCH_TOKEN_ENCRYPTION_KEY:"tenant_encryption_key",TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY:"operator_separate_encryption_key_1234",TWITCH_MANAGED_BOT_ENABLED:"enabled",TWITCH_MANAGED_BOT_SCHEMA_READY:"enabled",TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE:"d1",TWITCH_MANAGED_BOT_REGISTRATION_READY:"enabled",TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL:callback,TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET:root,TWITCH_MANAGED_BOT_USER_ID:"200",TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY:"enabled",TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY:"enabled",TWITCH_MANAGED_BOT_TIMER_RUNTIME_READY:"enabled"};
  const ciphertext=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,"tenant_access");
  sqlite.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run("connection-a","site-default","100","connected",'["channel:bot"]',ciphertext.ciphertext,ciphertext.iv,"refresh-placeholder","iv-placeholder","2030-01-01T02:00:00.000Z",null,null,null);
  sqlite.exec(migrations[0]);sqlite.exec(migrations[1]);if(correlation)sqlite.exec(migrations[2]);if(activation){sqlite.exec(migrations[3]);sqlite.exec(migrations[4]);if(correlation){sqlite.exec(migrations[5]);sqlite.exec(migrations[6]);sqlite.exec(migrations[7]);}}
  if(activity){sqlite.exec(migration("0064_twitch_managed_chatbot_timer_activity_v2"));env.TWITCH_MANAGED_BOT_TIMER_ACTIVITY_SCHEMA_READY="enabled";}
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
      const token=input.headers.Authorization;calls.push({kind:"validate",token});assert.equal(method,"GET");return Response.json(token.startsWith("OAuth operator_access")?operator:token==="OAuth tenant_other_access"?{...tenant,user_id:"101",login:"other"}:tenant);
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
 const f=await setup(options);const calls=stub(t,options);draft(f.sqlite,{...emptyDraft,commands:options.commands??[command()],timers:options.timers??[timer()]});
 const started=await startManagedBotRegistration(f.env,SITE,now);assert.equal(started.phase,"pending_verification");
 const proof=await signAndPersist(f.env,await current(f.env),now+2000);assert.equal(proof.ok,true);assert.equal(proof.record.state,"verified");
 return {...f,calls};
}
async function activate(f,revision=1,expected=0,at=now+3000){
 const a=await activateManagedCommands(f.env,SITE,revision,expected,at);
 assert.equal(a.code,"active",JSON.stringify(a));assert.equal(a.active,true);
 const stored=f.sqlite.prepare("SELECT activated_at_ms FROM twitch_managed_chatbot_command_activations WHERE site_id=?").get(SITE);
 const active=await readManagedCommandActivation(f.env.DB,SITE,Math.max(at+100,stored.activated_at_ms));
 assert.ok(active);return active;
}
const evt=(a,n=1,userId="300",time=a.activatedAtMs+1)=>({messageId:"message-"+n,deliveryId:"delivery-"+n,userId,occurredAtMs:time});
const cmd=(a)=>({commandId:a.config.commands[0].id,globalCooldownSeconds:a.config.commands[0].globalCooldownSeconds,userCooldownSeconds:a.config.commands[0].userCooldownSeconds});
import {readManagedTimerStatus,activateManagedTimers,pauseManagedTimers,readDueManagedTimers,reserveManagedTimerRun,confirmManagedTimerSendCurrent,finalizeManagedTimerSend,purgeManagedTimerReceipts,recordManagedTimerActivity,purgeManagedTimerActivity} from "../src/core/twitch-managed-bot-timer-store.ts";

function timer(overrides={}){return {id:"notice",enabled:true,revision:1,timezone:"UTC",schedule:{kind:"interval",anchorAt:now,intervalSeconds:60},rotation:{mode:"sequential",items:[{id:"one",kind:"text",value:"First notice",weight:1},{id:"two",kind:"text",value:"Second notice",weight:1}]},...overrides};}
async function activated(t,options={}){
 const f=await ready(t,options);f.command=await activate(f);
 const a=await activateManagedTimers(f.env,SITE,1,1,0,now+4000);
 assert.equal(a.code,"active",JSON.stringify(a));assert.equal(a.active,true);
 return f;
}
const due=async(f,at=now+60000)=>await readDueManagedTimers(f.env,SITE,at);
const reserve=async(f,at=now+60000,row)=>await reserveManagedTimerRun(f.env,row??(await due(f,at))[0],at,0.2);

test("explicit timer CAS requires current managed command revision and provider GET; no past occurrence or private changes",async t=>{
 const f=await ready(t);
 assert.equal((await readManagedTimerStatus(f.env,SITE,now+3000)).code,"command_activation_required");
 assert.equal((await activateManagedTimers(f.env,SITE,1,1,0,now+3000)).code,"command_activation_required");
 f.command=await activate(f);
 const before=f.calls.length;
 const local=await readManagedTimerStatus(f.env,SITE,now+3500);
 assert.equal(local.canActivate,true);assert.equal(local.active,false);assert.equal(local.timerCount,1);assert.equal(f.calls.length,before);
 assert.equal((await due(f)).length,0);
 assert.equal((await activateManagedTimers(f.env,SITE,1,99,0,now+4000)).code,"revision_conflict");
 const a=await activateManagedTimers(f.env,SITE,1,1,0,now+4000);
 assert.equal(a.active,true,JSON.stringify(a));assert.equal(a.timerActivationVersion,1);assert.equal(a.commandActivationVersion,1);
 assert.equal(a.timers[0].nextDueAt,now+60000);assert.equal(count(f.calls,"read"),2);assert.equal(count(f.calls,"create"),1);
 assert.doesNotMatch(JSON.stringify(a),/sub-1|operator_access|First notice|connection-a|private-untouched/);
 assert.equal((await activateManagedTimers(f.env,SITE,1,1,0,now+4100)).code,"revision_conflict");
 assert.equal((await due(f,now+50000)).length,0);assert.equal((await due(f)).length,1);
 assert.equal(f.sqlite.prepare("SELECT active_json FROM chatbot_configs").get().active_json,"private-untouched");
});

test("one-shot durable reservation and confirmation; rotation changes solely on confirmed sent, no duplicate",async t=>{
 const f=await activated(t),r=(await due(f))[0],at=now+60000;
 const x=await reserve(f,at,r);assert.ok(x.reservation,JSON.stringify(x));assert.equal(x.message,"First notice");
 assert.equal((await reserve(f,at,r)).claimed,false);
 assert.equal(await finalizeManagedTimerSend(f.env,r,x.reservation,"sent",at+1),false);
 assert.equal(await confirmManagedTimerSendCurrent(f.env,{...r},x.reservation,at+1),false);
 assert.equal(await confirmManagedTimerSendCurrent(f.env,r,x.reservation,at+1),true);
 assert.equal(await confirmManagedTimerSendCurrent(f.env,r,x.reservation,at+2),false);
 assert.equal(await finalizeManagedTimerSend(f.env,r,x.reservation,"sent",at+3),true);
 assert.equal(await finalizeManagedTimerSend(f.env,r,x.reservation,"sent",at+4),false);
 assert.equal((await due(f,at+5)).length,0);
 let s=await readManagedTimerStatus(f.env,SITE,at+5);
 assert.equal(s.timers[0].lastResult,"sent");assert.equal(s.timers[0].lastSuccessAt,at+3);
 const next=at+60000,r2=(await due(f,next))[0],x2=await reserve(f,next,r2);
 assert.equal(x2.message,"Second notice");assert.equal(await confirmManagedTimerSendCurrent(f.env,r2,x2.reservation,next+1),true);
 assert.equal(await finalizeManagedTimerSend(f.env,r2,x2.reservation,"uncertain",next+2),true);
 const third=next+60000,r3=(await due(f,third))[0];
 assert.equal((await reserve(f,third,r3)).message,"Second notice");
 const stored=JSON.stringify(f.sqlite.prepare("SELECT * FROM twitch_managed_chatbot_timer_receipts").all());
 assert.doesNotMatch(stored,/First notice|Second notice|operator_access|tenant_access/);
});
test("timer emergency control remains available without draft or receipt diagnostics and never mutates commands",async t=>{
 const f=await activated(t),at=now+60000,r=(await due(f,at))[0],reserved=await reserve(f,at,r);
 assert.ok(reserved.reservation);
 const raw=f.env.DB,beforeCalls=f.calls.length,beforeWrites=f.writes.length;
 const commandRow=f.sqlite.prepare("SELECT * FROM twitch_managed_chatbot_command_activations WHERE site_id=?").get(SITE);
 let failure="states";
 f.env.DB={prepare(sql){
  if(failure==="states"&&sql.includes("AS lastResult")&&sql.includes("FROM twitch_managed_chatbot_timer_states")
    ||failure==="draft"&&sql.startsWith("SELECT draft_revision AS draftRevision,draft_json AS draftJson FROM chatbot_configs")
    ||failure==="snapshot"&&sql.includes("timers_json AS timersJson")&&sql.includes("FROM twitch_managed_chatbot_timer_activations WHERE"))throw Error("projection unavailable");
  return raw.prepare(sql);
 }};
 for(const source of ["states","snapshot","draft"]){
  failure=source;const degraded=await readManagedTimerStatus(f.env,SITE,at);
  assert.equal(degraded.code,"storage_unavailable");assert.equal(degraded.active,false);assert.equal(degraded.canActivate,false);assert.equal(degraded.paused,false);
  assert.equal(degraded.timerActivationVersion,1);assert.equal(degraded.activeRevision,1);assert.deepEqual(degraded.timers,[]);
  assert.doesNotMatch(JSON.stringify(degraded),/notice|sub-1|operator_access|First notice|connection-a|private-untouched/);
 }
 assert.equal(f.writes.length,beforeWrites);assert.equal(f.calls.length,beforeCalls);
 const paused=await pauseManagedTimers(f.env,SITE,1,at+1);
 assert.equal(paused.code,"paused");assert.equal(paused.eligibilityCode,"storage_unavailable");assert.equal(paused.paused,true);assert.equal(paused.active,false);assert.equal(paused.canActivate,false);
 assert.equal(paused.timerActivationVersion,2);assert.equal(paused.activeRevision,1);
 assert.deepEqual(f.sqlite.prepare("SELECT * FROM twitch_managed_chatbot_command_activations WHERE site_id=?").get(SITE),commandRow);
 assert.equal((await pauseManagedTimers(f.env,SITE,1,at+2)).code,"revision_conflict");assert.equal((await pauseManagedTimers(f.env,SITE,2,at+2)).code,"paused");
 assert.equal(f.writes.length,beforeWrites+1);assert.equal(f.calls.length,beforeCalls);
 f.env.DB=raw;
 assert.equal(await confirmManagedTimerSendCurrent(f.env,r,reserved.reservation,at+3),false);
 assert.equal(await finalizeManagedTimerSend(f.env,r,reserved.reservation,"cancelled",at+4),true);
 assert.equal((await readManagedCommandActivationStatus(f.env,SITE,at+4)).active,true);
 assert.equal((await readManagedTimerStatus(f.env,SITE,at+4)).paused,true);
 assert.equal((await due(f,at+60000)).length,0);
});

test("timer emergency CAS never reports paused for a concurrently renewed release",async t=>{
 const f=await activated(t),at=now+60000,raw=f.env.DB;
 // A later independent explicit release commits between the optional read
 // and final local control verification. Simulate exactly that SQL update.
 const race=(when,newVersion)=>{let reads=0;f.env.DB={prepare(sql){const stmt=raw.prepare(sql);
  if(!sql.startsWith("SELECT site_id AS siteId,command_activation_version AS commandActivationVersion,timer_activation_version AS timerActivationVersion,draft_revision AS draftRevision,paused,"))return stmt;
  return {...stmt,bind(...args){const bound=stmt.bind(...args);return {...bound,first:async()=>{
   if(++reads===3)f.sqlite.prepare("UPDATE twitch_managed_chatbot_timer_activations SET paused=0,timer_activation_version=?,activated_at_ms=?,updated_at_ms=? WHERE site_id=?").run(newVersion,when,when,SITE);
   return bound.first();
  }};}};
 }};};
 race(at+2,3);
 let result=await pauseManagedTimers(f.env,SITE,1,at+1);assert.equal(result.code,"revision_conflict");assert.equal(result.timerActivationVersion,3);assert.equal(result.paused,false);
 f.env.DB=raw;assert.equal((await readManagedTimerStatus(f.env,SITE,at+3)).active,true);
 assert.equal((await pauseManagedTimers(f.env,SITE,3,at+4)).code,"paused");
 race(at+6,5);result=await pauseManagedTimers(f.env,SITE,4,at+5);assert.equal(result.code,"revision_conflict");assert.equal(result.timerActivationVersion,5);assert.equal(result.paused,false);
 f.env.DB=raw;assert.equal((await readManagedTimerStatus(f.env,SITE,at+7)).active,true);
});

import {managedBotTimerRuntimeRoute,MANAGED_TIMER_RUNTIME_ADMIN_PATH} from "../src/routes/admin/managed-bot-timer-runtime.ts";
import {generateTenantSessionToken,hashTenantSessionToken,hashSessionToken} from "../src/core/auth/session.ts";
test("timer-only degraded emergency pause is exact host and actor fenced across two tenants and logout after commit",async t=>{
 const secondSub=status=>subscription(status,{id:"sub-2",condition:{broadcaster_user_id:"101",user_id:"200"}});
 const f=await activated(t,{onCreate:b=>Response.json({data:[b.condition.broadcaster_user_id==="101"?secondSub("webhook_callback_verification_pending"):subscription()]},{status:202}),onGet:id=>Response.json({data:[id==="sub-2"?secondSub("enabled"):subscription("enabled")]})});
 f.sqlite.exec(`CREATE TABLE users(id TEXT PRIMARY KEY,is_active INTEGER,email TEXT NOT NULL DEFAULT 'fixture@example.test',display_name TEXT NOT NULL DEFAULT 'Fixture',role TEXT NOT NULL DEFAULT 'admin');INSERT INTO users(id,is_active) VALUES('admin-a',1),('admin-b',1);
 CREATE TABLE sessions(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,token_hash TEXT NOT NULL UNIQUE,expires_at TEXT NOT NULL);
 CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,role TEXT,status TEXT);INSERT INTO site_memberships VALUES('admin-a','site-default','admin','active'),('admin-b','other','admin','active');
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT NOT NULL,status TEXT NOT NULL,verified_at TEXT);INSERT INTO site_domains VALUES('first.example.test','site-default','verified','2029-01-01'),('second.example.test','other','verified','2029-01-01');`);
 Object.assign(f.env,{SITE_TENANT_ADMIN_ENABLED:"enabled",SITE_MEMBERSHIP_ENFORCEMENT:"enabled",SITE_SCOPED_SETTINGS_ENABLED:"enabled",TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:"enabled",SITE_HOST_BINDINGS:JSON.stringify({"first.example.test":SITE,"second.example.test":"other"})});
 const cipher=await encryptTwitchToken(f.env.TWITCH_TOKEN_ENCRYPTION_KEY,"tenant_other_access");
 f.sqlite.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run("connection-other","other","101","connected",'["channel:bot"]',cipher.ciphertext,cipher.iv,"refresh-other","iv-other","2030-01-01T02:00:00Z",null,null,null);
 draft(f.sqlite,{...emptyDraft,commands:[command({template:"Other tenant commands"})],timers:[timer()]},1,"other");
 assert.equal((await startManagedBotRegistration(f.env,"other",now)).phase,"pending_verification");
 const registration=(await readCurrentManagedRegistration(f.env.DB,"other")).record;
 assert.equal((await signAndPersist(f.env,registration,now+2000,secondSub("webhook_callback_verification_pending"))).ok,true);
 const firstOrigin="https://first.example.test",secondOrigin="https://second.example.test",firstToken="first-http-token",secondToken=generateTenantSessionToken(),alternateToken=generateTenantSessionToken();
 const firstHash=await hashSessionToken(firstToken),secondHash=await hashTenantSessionToken(secondToken,"other",new Request(secondOrigin)),alternateHash=await hashTenantSessionToken(alternateToken,"other",new Request(secondOrigin));
 const setSession=(id,user,hash,expires="2031-01-01T00:00:00.000Z")=>f.sqlite.prepare("INSERT INTO sessions VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET token_hash=excluded.token_hash,expires_at=excluded.expires_at").run(id,user,hash,expires);
 setSession("first","admin-a",firstHash);setSession("second","admin-b",secondHash);setSession("alternate","admin-b",alternateHash);
 const secondActor={userId:"admin-b",sessionHash:secondHash};
 assert.equal((await activateManagedCommands(f.env,"other",1,0,now+3000,secondActor)).active,true);
 assert.equal((await activateManagedTimers(f.env,"other",1,1,0,now+4000,secondActor)).active,true);
 const at=now+60000,origNow=Date.now;Date.now=()=>at;t.after(()=>Date.now=origNow);
 const call=(origin,siteId,token,body)=>managedBotTimerRuntimeRoute(new Request(origin+MANAGED_TIMER_RUNTIME_ADMIN_PATH,{method:body?"POST":"GET",headers:{Cookie:"sanci9517_session="+token,...(body?{Origin:origin,"Content-Type":"application/json","Sec-Fetch-Site":"same-origin"}:{})},...(body?{body:JSON.stringify(body)}:{})}),f.env,siteId);
 const pause={confirm:true,action:"pause",expectedTimerActivationVersion:1},raw=f.env.DB,beforeCalls=f.calls.length;
 const first=(await readDueManagedTimers(f.env,SITE,at))[0],second=(await readDueManagedTimers(f.env,"other",at))[0];assert.equal(first.timer.id,second.timer.id);
 const firstReservation=(await reserveManagedTimerRun(f.env,first,at,.2)).reservation,secondReservation=(await reserveManagedTimerRun(f.env,second,at,.2)).reservation;assert.ok(firstReservation&&secondReservation);
 const commands=f.sqlite.prepare("SELECT site_id,activation_version,paused FROM twitch_managed_chatbot_command_activations ORDER BY site_id").all();
 const wrap=(moment,effect)=>{f.env.DB={prepare(sql){const stmt=raw.prepare(sql);
  if(sql.startsWith("SELECT draft_revision AS draftRevision,draft_json AS draftJson FROM chatbot_configs"))return {...stmt,bind(...args){if(args[0]==="other")throw Error("other draft unavailable");return stmt.bind(...args);}};
  if(moment==="read"&&sql.startsWith("SELECT site_id AS siteId,command_activation_version AS commandActivationVersion,timer_activation_version AS timerActivationVersion,draft_revision AS draftRevision,paused,"))return {...stmt,bind(...args){const bound=stmt.bind(...args);return {...bound,first:async()=>{const result=await bound.first();effect();return result;}};}};
  if(!sql.startsWith("UPDATE twitch_managed_chatbot_timer_activations SET paused=1"))return stmt;
  return {...stmt,bind(...args){const bound=stmt.bind(...args);return {...bound,run:async()=>{if(moment==="before")effect();const result=await bound.run();if(moment==="after")effect();return result;}};}};
 }};};
 const role=role=>f.sqlite.prepare("UPDATE site_memberships SET role=? WHERE user_id='admin-b'").run(role),domain=status=>f.sqlite.prepare("UPDATE site_domains SET status=? WHERE site_id='other'").run(status);
 wrap(null,()=>{});let response=await call(secondOrigin,"other",secondToken);assert.equal(response.status,200);const degraded=await response.json();
 assert.equal(degraded.code,"storage_unavailable");assert.equal(degraded.timerActivationVersion,1);assert.equal(degraded.paused,false);assert.equal(degraded.canActivate,false);
 assert.equal((await call(firstOrigin,SITE,firstToken)).status,200);
 assert.equal((await call(secondOrigin,"other",firstToken,pause)).status,401);assert.equal((await call(firstOrigin,SITE,secondToken,pause)).status,401);
 assert.equal((await call(secondOrigin,"other",secondToken,{...pause,expectedTimerActivationVersion:2})).status,409);
 wrap("read",()=>domain("pending"));response=await call(secondOrigin,"other",secondToken);assert.equal(response.status,403);assert.equal(await response.text(),"");domain("verified");
 for(const revoke of [()=>role("viewer"),()=>domain("pending"),()=>setSession("second","admin-b",secondHash,"2029-01-01T00:00:00.000Z")]){
  wrap("before",revoke);response=await call(secondOrigin,"other",secondToken,pause);assert.equal(response.status,403);assert.deepEqual(await response.json(),{code:"authorization_changed"});
  assert.equal(f.sqlite.prepare("SELECT paused FROM twitch_managed_chatbot_timer_activations WHERE site_id='other'").get().paused,0);role("admin");domain("verified");setSession("second","admin-b",secondHash);
 }
 // Grant is revoked locally while eligibility storage is unavailable. The
 // exact timer pause still commits, but a logout after CAS removes disclosure.
 f.sqlite.exec("UPDATE site_twitch_connections SET status='disconnected' WHERE site_id='other'");
 wrap("after",()=>f.sqlite.prepare("DELETE FROM sessions WHERE token_hash=?").run(secondHash));response=await call(secondOrigin,"other",secondToken,pause);
 assert.equal(response.status,403);assert.deepEqual(await response.json(),{code:"authorization_changed"});
 wrap(null,()=>{});response=await call(secondOrigin,"other",alternateToken);assert.equal(response.status,200);const paused=await response.json();assert.equal(paused.paused,true);assert.equal(paused.timerActivationVersion,2);assert.equal(paused.canActivate,false);
 assert.equal((await call(secondOrigin,"other",alternateToken,pause)).status,409);
 assert.equal((await call(secondOrigin,"other",alternateToken,{...pause,expectedTimerActivationVersion:2})).status,200);
 f.env.DB=raw;
 assert.equal((await readManagedTimerStatus(f.env,SITE,at)).active,true);assert.equal((await readManagedTimerStatus(f.env,"other",at)).active,false);
 assert.deepEqual(f.sqlite.prepare("SELECT site_id,activation_version,paused FROM twitch_managed_chatbot_command_activations ORDER BY site_id").all(),commands);
 assert.equal(await confirmManagedTimerSendCurrent(f.env,first,firstReservation,at+1),true);assert.equal(await confirmManagedTimerSendCurrent(f.env,second,secondReservation,at+1),false);
 assert.equal(f.calls.length,beforeCalls);
});

test("pause with runtime gate off, command version drift and private identity fence block claimed send",async t=>{
 const f=await activated(t),r=(await due(f))[0],at=now+60000,x=await reserve(f,at,r);
 assert.ok(x.reservation);
 f.env.TWITCH_MANAGED_BOT_TIMER_RUNTIME_READY="disabled";
 const p=await pauseManagedTimers(f.env,SITE,1,at+1);assert.equal(p.code,"paused");assert.equal(p.timerActivationVersion,2);
 assert.equal(await confirmManagedTimerSendCurrent(f.env,r,x.reservation,at+2),false);
 assert.equal(await finalizeManagedTimerSend(f.env,r,x.reservation,"cancelled",at+3),true);
 f.env.TWITCH_MANAGED_BOT_TIMER_RUNTIME_READY="enabled";
 assert.equal((await activateManagedTimers(f.env,SITE,1,1,2,at+4)).active,true);
 assert.equal((await due(f,at+500)).length,0);
 const next=at+60000,r2=(await due(f,next))[0],x2=await reserve(f,next,r2);assert.ok(x2.reservation);
 assert.equal((await pauseManagedCommands(f.env,SITE,1,next+1)).code,"paused");
 assert.equal(await confirmManagedTimerSendCurrent(f.env,r2,x2.reservation,next+2),false);
 assert.equal(await finalizeManagedTimerSend(f.env,r2,x2.reservation,"cancelled",next+3),true);
 await activate(f,1,2,next+100);
 assert.equal((await readManagedTimerStatus(f.env,SITE,next+500)).active,false);
 assert.equal((await due(f,next+60000)).length,0);
 assert.equal((await activateManagedTimers(f.env,SITE,1,3,3,next+600)).active,true);
 const third=next+60000,r3=(await due(f,third))[0],x3=await reserve(f,third,r3);assert.ok(x3.reservation);
 f.sqlite.prepare("INSERT INTO bot_connections VALUES(?,?)").run(SITE,"connected");
 assert.equal(await confirmManagedTimerSendCurrent(f.env,r3,x3.reservation,third+1),false);
 assert.equal((await due(f,third+60000)).length,0);
 assert.equal((await readDueManagedTimers(f.env,"other",third+60000)).length,0);
});
test("shared timer spacing and native command admission enforce combined quota during gate changes",async t=>{
 const f=await activated(t,{timers:[timer({id:"notice-a",priority:10}),timer({id:"notice-b",priority:5})]});
 const at=now+60000,rs=await due(f,at);assert.equal(rs.length,2);
 const x=await reserve(f,at,rs[0]);assert.ok(x.reservation);
 const y=await reserve(f,at,rs[1]);assert.equal(y.claimed,true);assert.equal(y.reason,"shared-timer-spacing");assert.equal(y.reservation,undefined);
 assert.equal(await confirmManagedTimerSendCurrent(f.env,rs[0],x.reservation,at+1),true);
 assert.equal(await finalizeManagedTimerSend(f.env,rs[0],x.reservation,"sent",at+2),true);
 // Both flags off does not bypass migration's physical shared-cap trigger.
 f.env.TWITCH_MANAGED_BOT_TIMER_RUNTIME_READY="disabled";f.env.TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY="disabled";
 const a=await readManagedCommandActivation(f.env.DB,SITE,at+3);assert.ok(a);
 for(let i=1;i<=9;i++){const at2=at+3+i;const cmdResult=await reserveManagedCommandSend(f.env.DB,a,evt(a,i,"300",at2),cmd(a),at2);assert.equal(cmdResult.ok,true,JSON.stringify(cmdResult));}
 const ten=await reserveManagedCommandSend(f.env.DB,a,evt(a,10,"300",at+14),cmd(a),at+14);assert.equal(ten.ok,false);
 const last=f.sqlite.prepare("SELECT state,command_id FROM twitch_managed_chatbot_command_receipts WHERE message_id='message-10'").get();
 assert.deepEqual({...last},{state:"ignored",command_id:null});
 assert.equal(f.sqlite.prepare("SELECT count(*) n FROM twitch_managed_chatbot_command_receipts WHERE command_id IS NOT NULL").get().n,9);
});
test("shared timer spacing fences a delayed finalized send rather than only the earlier reservation timestamp",async t=>{
 const f=await activated(t,{timers:[timer({id:"first",priority:10}),timer({id:"second"})]}),at=now+60000;
 const rows=await due(f,at),first=rows[0],claim=await reserve(f,at,first);assert.ok(claim.reservation);
 assert.equal((await reserve(f,at,rows[1])).reason,"shared-timer-spacing");
 assert.equal(await confirmManagedTimerSendCurrent(f.env,first,claim.reservation,at+18000),true);
 assert.equal(await finalizeManagedTimerSend(f.env,first,claim.reservation,"sent",at+19000),true);
 // The next minute starts 60s after the reservation but only 41s after
 // completion. The colliding occurrence is consumed, not deferred/replayed.
 const next=at+60000,second=(await due(f,next))[0];assert.equal(second.timer.id,"second");
 assert.equal((await reserve(f,next,second)).reason,"shared-timer-spacing");
 assert.ok(!(await due(f,next+10000)).some(r=>r.timer.id==="second"));
 const remaining=(await due(f,next))[0];assert.equal((await reserve(f,next,remaining)).reason,"shared-timer-spacing");
 const later=at+120000,allowed=(await due(f,later))[0];assert.equal(allowed.timer.id,"second");
 assert.ok((await reserve(f,later,allowed)).reservation);
});

test("unresolved sending lease fences new timers without permanently blocking after expiry",async t=>{
 const f=await activated(t,{timers:[timer({id:"first",priority:10}),timer({id:"second"})]}),at=now+60000;
 const rows=await due(f,at),first=rows[0],claim=await reserve(f,at,first);assert.ok(claim.reservation);
 assert.equal((await reserve(f,at,rows[1])).reason,"shared-timer-spacing");
 assert.equal(await confirmManagedTimerSendCurrent(f.env,first,claim.reservation,at+18000),true);
 // Even if its Worker crashed before finalization, the sending receipt can
 // have caused a POST at the end of the 20s lease. Do not retry its occurrence.
 const next=at+60000,r=(await due(f,next))[0];assert.equal(r.timer.id,"second");
 assert.equal((await reserve(f,next,r)).reason,"shared-timer-spacing");
 const atNew=at+71000,newRow=(await due(f,atNew))[0],newClaim=await reserve(f,atNew,newRow);assert.ok(newClaim.reservation);
 // The old send lease expired more than 50s ago. The old attempt cannot
 // replay; delayed finalization beyond its lease must not stall new attempts.
 assert.equal(await finalizeManagedTimerSend(f.env,first,claim.reservation,"uncertain",atNew+1),true);
 assert.equal(await confirmManagedTimerSendCurrent(f.env,newRow,newClaim.reservation,atNew+2),true);
 assert.equal(await finalizeManagedTimerSend(f.env,newRow,newClaim.reservation,"sent",atNew+3),true);
 assert.equal((await due(f,atNew+4)).length,0);
 const later=at+180000;assert.ok((await reserve(f,later)).reservation,"stale unresolved proof cannot permanently block future occurrences");
});

test("actual disposable D1 enforces fair collision debt and late-effect spacing with original receipt triggers",{timeout:30000},async t=>{
 const fixture=await activated(t,{timers:[timer({id:"first",priority:10}),timer({id:"second"})]});t.after(()=>fixture.sqlite.close());
 const {Miniflare,convertV4MiniflareOptions}=await import("miniflare");
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:"",d1Databases:{DB:"managed-timer-fairness-local"}}));t.after(()=>mf.dispose());
 const DB=await mf.getD1Database("DB"),objects=fixture.sqlite.prepare("SELECT type,name,sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY rowid").all(),tables=objects.filter(o=>o.type==="table");
 // Import only the already verified synthetic fixture. Install every exact
 // index and original trigger before any tested runtime operation.
 await DB.batch(tables.map(o=>DB.prepare(o.sql)));
 for(const table of tables){
  const name='"'+table.name.replaceAll('"','""')+'"',rows=fixture.sqlite.prepare(`SELECT * FROM ${name}`).all();
  if(rows.length)await DB.batch(rows.map(row=>DB.prepare(`INSERT INTO ${name} VALUES(${Object.keys(row).map(()=>"?").join(",")})`).bind(...Object.values(row))));
 }
 await DB.batch(objects.filter(o=>o.type!=="table").map(o=>DB.prepare(o.sql)));
 assert.deepEqual(await DB.prepare("PRAGMA foreign_key_check").raw(),[]);
 const f={...fixture,env:{...fixture.env,DB}},at=now+60000;
 let rows=await due(f,at);assert.deepEqual(rows.map(row=>row.timer.id),["first","second"]);
 const first=await reserve(f,at,rows[0]);assert.ok(first.reservation,JSON.stringify(first));
 assert.equal((await reserve(f,at,rows[1])).reason,"shared-timer-spacing");
 assert.equal(await confirmManagedTimerSendCurrent(f.env,rows[0],first.reservation,at+18000),true);
 assert.equal(await finalizeManagedTimerSend(f.env,rows[0],first.reservation,"sent",at+19000),true);
 rows=await due(f,at+60000);assert.deepEqual(rows.map(row=>row.timer.id),["second","first"]);
 for(const row of rows)assert.equal((await reserve(f,at+60000,row)).reason,"shared-timer-spacing");
 rows=await due(f,at+120000);const secondRow=rows[0],second=await reserve(f,at+120000,secondRow);assert.equal(secondRow.timer.id,"second");assert.ok(second.reservation);
 // Leave the second receipt reserved, then race its late completion against
 // an independently admitted next receipt. The final gate must recheck it.
 assert.equal((await reserve(f,at+120000,rows[1])).reason,"shared-timer-spacing");
 const late=at+180000,nextRow=(await due(f,late))[0],next=await reserve(f,late,nextRow);assert.equal(nextRow.timer.id,"first");assert.ok(next.reservation);
 assert.equal(await finalizeManagedTimerSend(f.env,secondRow,second.reservation,"uncertain",late+1),true);
 assert.equal(await confirmManagedTimerSendCurrent(f.env,nextRow,next.reservation,late+2),false);
 assert.equal(await finalizeManagedTimerSend(f.env,nextRow,next.reservation,"cancelled",late+3),true);
 assert.deepEqual(await DB.prepare("PRAGMA foreign_key_check").raw(),[]);
 assert.deepEqual(await DB.prepare("PRAGMA quick_check").raw(),[["ok"]]);
 assert.equal(await DB.prepare("SELECT count(*) n FROM twitch_managed_chatbot_timer_receipts WHERE state='sent'").first("n"),1);
 assert.equal(await DB.prepare("SELECT count(*) n FROM twitch_managed_chatbot_timer_receipts WHERE state IN ('sending','reserved')").first("n"),0);
});

test("managed timer scheduling history and spacing use bounded existing receipt indexes",async t=>{
 const f=await activated(t,{timers:[timer({id:"first",priority:10}),timer({id:"second"})]}),at=now+60000;
 const row=(await due(f,at))[0],claim=await reserve(f,at,row);assert.ok(claim.reservation);
 assert.equal(await confirmManagedTimerSendCurrent(f.env,row,claim.reservation,at+1),true);
 const explain=sql=>f.sqlite.prepare("EXPLAIN QUERY PLAN "+sql).all(...Array((sql.match(/\?/g)||[]).length).fill(null)).map(r=>r.detail);
 const fairness=explain(f.reads.find(sql=>sql.includes(" AS lastServiceAt")));
 const reservation=explain(f.writes.find(sql=>sql.includes("shared-timer-spacing")));
 const final=explain(f.writes.find(sql=>sql.includes("UPDATE twitch_managed_chatbot_timer_receipts SET state='sending'")));
 assert.ok(fairness.some(line=>line.includes("SEARCH r USING INDEX twitch_managed_timer_receipts_cooldown")&&line.includes("reserved_at_ms>?")&&line.includes("reserved_at_ms<?")),fairness.join("\n"));
 assert.ok(reservation.some(line=>line.includes("SEARCH r USING INDEX twitch_managed_timer_receipts_budget")&&line.includes("reserved_at_ms>?")),reservation.join("\n"));
 assert.ok(final.some(line=>line.includes("SEARCH r USING INDEX twitch_managed_timer_receipts_budget")&&line.includes("reserved_at_ms>?")),final.join("\n"));
});

test("native command cap and provider rate limit both consume timer occurrence without chat claim",async t=>{
 const f=await activated(t),at=now+60000,a=await readManagedCommandActivation(f.env.DB,SITE,at);
 for(let i=0;i<10;i++){let time=at+i;assert.equal((await reserveManagedCommandSend(f.env.DB,a,evt(a,i,"300",time),cmd(a),time)).ok,true);}
 let r=(await due(f,at+11))[0],result=await reserve(f,at+11,r);
 assert.equal(result.claimed,true);assert.equal(result.reason,"budget-exhausted");assert.equal(result.reservation,undefined);
 const next=at+60000+20,b=await readManagedCommandActivation(f.env.DB,SITE,next);
 const v=await reserveManagedCommandSend(f.env.DB,b,evt(b,100,"300",next),cmd(b),next);
 assert.equal(v.ok,true);assert.equal(await confirmManagedCommandSendCurrent(f.env.DB,b,v.reservation,next+1),true);
 assert.equal(await finalizeManagedCommandSend(f.env.DB,v.reservation,"rate_limited",next+2),true);
 r=(await due(f,next+3))[0];result=await reserve(f,next+3,r);
 assert.equal(result.claimed,true);assert.equal(result.reason,"rate-limited");
});
test("quiet and expired occurrences are consumed; 48h retention bounded and does not erase processed marker",async t=>{
 const f=await activated(t,{timers:[timer({quietHours:{startMinute:0,endMinute:30}})]});
 const at=now+60000,r=(await due(f,at))[0],x=await reserve(f,at,r);assert.equal(x.reason,"quiet-hours");assert.equal(x.claimed,true);
 assert.equal(await purgeManagedTimerReceipts(f.env.DB,SITE,at+172799999),0);
 assert.equal(await purgeManagedTimerReceipts(f.env.DB,SITE,at+172800000),1);
 assert.equal(f.sqlite.prepare("SELECT last_processed_ms FROM twitch_managed_chatbot_timer_states").get().last_processed_ms,at);
 assert.equal((await reserve(f,at,r)).claimed,false);
});
test("repeat activation is idempotent and preserves the successful rotation marker",async t=>{
 const f=await activated(t),at=now+60000,r=(await due(f,at))[0],x=await reserve(f,at,r);
 assert.equal(await confirmManagedTimerSendCurrent(f.env,r,x.reservation,at+1),true);
 assert.equal(await finalizeManagedTimerSend(f.env,r,x.reservation,"sent",at+2),true);
 const called=f.calls.length,repeat=await activateManagedTimers(f.env,SITE,1,1,1,at+100);
 assert.equal(repeat.code,"already_active");assert.equal(repeat.active,true);assert.equal(repeat.timerActivationVersion,1);
 assert.equal(f.calls.length,called);
 assert.equal((await reserve(f,at+60000)).message,"Second notice");
});
test("timer 429 blocks native command even if command reserved before the throttle",async t=>{
 const f=await activated(t),at=now+60000,r=(await due(f,at))[0],x=await reserve(f,at,r),a=await readManagedCommandActivation(f.env.DB,SITE,at);
 assert.ok(x.reservation);const prior=await reserveManagedCommandSend(f.env.DB,a,evt(a,1,"300",at+1),cmd(a),at+1);assert.equal(prior.ok,true);
 assert.equal(await confirmManagedTimerSendCurrent(f.env,r,x.reservation,at+2),true);
 assert.equal(await finalizeManagedTimerSend(f.env,r,x.reservation,"rate_limited",at+3),true);
 f.env.TWITCH_MANAGED_BOT_TIMER_RUNTIME_READY="disabled";f.env.TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY="disabled";
 assert.equal(await confirmManagedCommandSendCurrent(f.env.DB,a,prior.reservation,at+4),false);
 const second=await reserveManagedCommandSend(f.env.DB,a,evt(a,2,"300",at+5),cmd(a),at+5);
 assert.equal(second.ok,false);
 const last=f.sqlite.prepare("SELECT state,command_id FROM twitch_managed_chatbot_command_receipts WHERE message_id='message-2'").get();
 assert.deepEqual({...last},{state:"ignored",command_id:null});
});
test("rolling 500/day cap combines both ledgers even outside the last-minute window",async t=>{
 const f=await activated(t),a=f.command,at=now+20000;
 for(let i=0;i<499;i++){
  const time=at+Math.floor(i/10)*61000+i%10;
  assert.equal((await reserveManagedCommandSend(f.env.DB,a,evt(a,i,"300",time),cmd(a),time)).ok,true,i.toString());
 }
 const next=at+50*61000+1000;
 const r=(await due(f,next))[0],x=await reserve(f,next,r);
 assert.ok(x.reservation,JSON.stringify(x));
 const after=next+1000,blocked=await reserveManagedCommandSend(f.env.DB,a,evt(a,499,"300",after),cmd(a),after);
 assert.equal(blocked.ok,false);
 const nextOccurrence=r.scheduledAt+70000;
 const r2=(await due(f,nextOccurrence))[0],blockedTimer=await reserve(f,nextOccurrence,r2);
 assert.equal(blockedTimer.claimed,true);assert.equal(blockedTimer.reason,"budget-exhausted");
 assert.equal(f.sqlite.prepare("SELECT count(*) n FROM twitch_managed_chatbot_command_receipts WHERE command_id IS NOT NULL").get().n,499);
});

test("0060 recovery atomically pauses previous commands and fences existing timer and command claims until explicit new releases",async t=>{
 const f=await activated(t),at=now+60000,row=(await due(f,at))[0];
 const timerRun=await reserve(f,at,row);assert.ok(timerRun.reservation);
 const commandRun=await reserveManagedCommandSend(f.env.DB,f.command,evt(f.command,101,"302",at+1),cmd(f.command),at+1);assert.ok(commandRun.reservation);
 const old=await current(f.env),before=f.sqlite.prepare("SELECT * FROM chatbot_configs").get();
 f.sqlite.exec("UPDATE site_twitch_connections SET access_token_expires_at='2030-01-01T03:00:00Z' WHERE site_id='site-default'");
 const changed=await readManagedCommandActivationStatus(f.env,SITE,at+2);assert.equal(changed.active,false);assert.equal(changed.canActivate,false);
 assert.equal((await readManagedTimerStatus(f.env,SITE,at+2)).active,false);
 assert.equal((await reconcileManagedBotRegistration(f.env,SITE,at+2)).code,"recovery_required");
 const readCount=count(f.calls,"read"),recovered=await recoverManagedBotRegistration(f.env,SITE,at+100);
 assert.equal(recovered.code,"recovered",JSON.stringify(recovered));assert.equal(count(f.calls,"read"),readCount+1);assert.equal(count(f.calls,"create"),1);
 const paused=await readManagedCommandActivationStatus(f.env,SITE,at+200);
 assert.equal(paused.active,false);assert.equal(paused.paused,true);assert.equal(paused.activationVersion,2);assert.equal(paused.canActivate,true);
 assert.equal(await confirmManagedCommandSendCurrent(f.env.DB,f.command,commandRun.reservation,at+200),false);
 assert.equal(await confirmManagedTimerSendCurrent(f.env,row,timerRun.reservation,at+200),false);
 assert.equal((await readManagedTimerStatus(f.env,SITE,at+200)).active,false);
 assert.equal((await due(f,at+60000)).length,0);
 assert.deepEqual(await current(f.env),old);assert.deepEqual(f.sqlite.prepare("SELECT * FROM chatbot_configs").get(),before);
 assert.equal((await activateManagedCommands(f.env,SITE,1,1,at+300)).code,"revision_conflict");
 const newCommand=await activate(f,1,2,at+400);assert.equal(newCommand.activationVersion,3);
 // The service intentionally anchors simulated timestamps to real elapsed
 // execution time. Under parallel CI a successful activation may finish
 // after the next originally fixed fixture tick; keep subsequent reads
 // strictly after its observed persisted timestamp, without relaxing fences.
 const afterCommand=Math.max(at+500,newCommand.activatedAtMs+10);
 assert.equal((await readManagedTimerStatus(f.env,SITE,afterCommand)).active,false);
 assert.equal((await reserveManagedCommandSend(f.env.DB,newCommand,evt(newCommand,101,"302",newCommand.activatedAtMs+1),cmd(newCommand),newCommand.activatedAtMs+2)).ok,false);
 assert.equal((await activateManagedTimers(f.env,SITE,1,1,1,afterCommand+100)).code,"revision_conflict");
 const timerActivation=await activateManagedTimers(f.env,SITE,1,3,1,afterCommand+200);
 assert.equal(timerActivation.active,true,JSON.stringify(timerActivation));assert.equal(timerActivation.commandActivationVersion,3);assert.equal(timerActivation.timerActivationVersion,2);
 assert.equal((await due(f,at+60000)).length,1);assert.equal(count(f.calls,"create"),1);
 assert.equal(await confirmManagedTimerSendCurrent(f.env,row,timerRun.reservation,at+800),false);
});

test("conditional managed timer activates separately, reserves provisional budget and requires fresh matching evidence on final claim",async t=>{
 const f=await ready(t,{timers:[timer({livePolicy:"live-only",gameIds:["123"],rotation:{mode:"sequential",items:[{id:"one",kind:"text",value:"Playing {{stream.game}}"}]}})]});
 f.command=await activate(f);const active=await activateManagedTimers(f.env,SITE,1,1,0,now+4000);assert.equal(active.active,true,JSON.stringify(active));
 const before=f.calls.length,at=now+60000,row=(await due(f,at))[0],claim=await reserve(f,at,row);
 assert.ok(claim.reservation);assert.equal(claim.message,"Playing {{stream.game}}");assert.equal(f.calls.length,before);
 const stream={liveState:"live",observedAt:at,gameId:"123",gameName:"Fortnite",startedAt:new Date(at-60000).toISOString()};
 assert.equal(await confirmManagedTimerSendCurrent(f.env,row,claim.reservation,at+1),false);
 assert.equal(await confirmManagedTimerSendCurrent(f.env,row,claim.reservation,at+1,{...stream,observedAt:at-30000}),false);
 assert.equal(await confirmManagedTimerSendCurrent(f.env,row,claim.reservation,at+1,{...stream,gameId:"456"}),false);
 assert.equal(await confirmManagedTimerSendCurrent(f.env,row,claim.reservation,at+1,{...stream,gameName:null}),false);
 assert.equal(await confirmManagedTimerSendCurrent(f.env,row,claim.reservation,at+1,stream),true);
 assert.equal(await confirmManagedTimerSendCurrent(f.env,row,claim.reservation,at+1,stream),false);
 assert.equal(await finalizeManagedTimerSend(f.env,row,claim.reservation,"sent",at+2),true);
 assert.equal(f.calls.length,before);
 assert.doesNotMatch(JSON.stringify(f.sqlite.prepare("SELECT * FROM twitch_managed_chatbot_timer_receipts").all()),/Fortnite|Playing/);
});

test("command-reference activation resolves from immutable active snapshot, consumes one occurrence and no native command receipt",async t=>{
 const referencedTimer=timer({rotation:{mode:"sequential",items:[{id:"reference",kind:"command",value:"hello"},{id:"text",kind:"text",value:"Second notice"}]}});
 const f=await activated(t,{commands:[command({template:"Verified reference"})],timers:[referencedTimer]});
 const at=now+60000,r=(await due(f,at))[0],claim=await reserve(f,at,r);
 assert.ok(claim.reservation,JSON.stringify(claim));assert.equal(claim.message,"Verified reference");assert.equal(claim.itemId,"reference");assert.equal(claim.commandId,"hello");
 draft(f.sqlite,{...emptyDraft,commands:[command({template:"Unsaved active revision replacement"})],timers:[referencedTimer]},2);
 assert.equal((await reserve(f,at,r)).claimed,false);
 assert.equal(await confirmManagedTimerSendCurrent(f.env,r,claim.reservation,at+1),true);
 assert.equal(await finalizeManagedTimerSend(f.env,r,claim.reservation,"sent",at+2),true);
 assert.equal(f.sqlite.prepare("SELECT count(*) n FROM twitch_managed_chatbot_command_receipts").get().n,0);
 assert.doesNotMatch(JSON.stringify(f.sqlite.prepare("SELECT * FROM twitch_managed_chatbot_timer_receipts").all()),/Verified reference|Unsaved active revision replacement/);
 const at2=at+60000,r2=(await due(f,at2))[0],claim2=await reserve(f,at2,r2);
 assert.equal(claim2.message,"Second notice");assert.equal(claim2.commandId,null);assert.equal(claim2.itemId,"text");
 assert.equal(await confirmManagedTimerSendCurrent(f.env,r2,claim2.reservation,at2+1),true);
 assert.equal(await finalizeManagedTimerSend(f.env,r2,claim2.reservation,"sent",at2+2),true);
 const at3=at2+60000,r3=(await due(f,at3))[0],claim3=await reserve(f,at3,r3);
 assert.equal(claim3.message,"Verified reference");
 await activate(f,2,1,at3+1);
 assert.equal(await confirmManagedTimerSendCurrent(f.env,r3,claim3.reservation,at3+100),false);
 assert.equal((await readManagedTimerStatus(f.env,SITE,at3+100)).active,false);
 assert.equal((await activateManagedTimers(f.env,SITE,2,2,1,at3+100)).active,true);
 const next=at3+60000,r4=(await due(f,next))[0],claim4=await reserve(f,next,r4);
 assert.equal(claim4.message,"Unsaved active revision replacement");
});

test("0061 paired recovery atomically fences old commands and timers; after explicit releases original record remains immutable",async t=>{
 const f=await activated(t),at=now+60000,row=(await due(f,at))[0];
 const timerRun=await reserve(f,at,row);assert.ok(timerRun.reservation);
 const prior=await reserveManagedCommandSend(f.env.DB,f.command,evt(f.command,101,"302",at+1),cmd(f.command),at+1);assert.ok(prior.reservation);
 const original=await current(f.env),oldProof=f.sqlite.prepare("SELECT * FROM twitch_managed_registration_challenge_proofs").get();
 // A second tenant's historical verified registration and release share the
 // operator but never this tenant's recovery proof or pause side effects.
 const otherToken=await encryptTwitchToken(f.env.TWITCH_TOKEN_ENCRYPTION_KEY,"tenant_other_access");
 f.sqlite.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run("connection-other","other","101","connected",'["channel:bot"]',otherToken.ciphertext,otherToken.iv,"refresh-other","iv-other","2030-01-01T02:00:00Z",null,null,null);
 const otherEpoch=f.sqlite.prepare("SELECT generation FROM twitch_managed_channel_generations WHERE site_id='other'").get().generation;
 const otherAttempt="b".repeat(32);
 f.sqlite.prepare("INSERT INTO twitch_managed_bot_registrations(attempt_id,site_id,channel_connection_id,channel_user_id,channel_generation,operator_generation,bot_user_id,client_id,callback,version,state,created_at_ms,expires_at_ms,updated_at_ms,subscription_id) VALUES(?,?,?,?,?,?,?,?,?,1,'reserved',?,?,?,NULL)").run(otherAttempt,"other","connection-other","101",otherEpoch,original.operatorGeneration,original.botUserId,original.clientId,original.callback,now,now+120000,now);
 f.sqlite.prepare("UPDATE twitch_managed_bot_registrations SET version=2,state='submitted',updated_at_ms=? WHERE attempt_id=?").run(now+1,otherAttempt);
 f.sqlite.prepare("INSERT INTO twitch_managed_registration_challenge_proofs VALUES(?,?,?,?,?,?,?)").run(otherAttempt,"other","sub-other","delivery-other",2,now+2,now+2);
 f.sqlite.prepare("UPDATE twitch_managed_bot_registrations SET version=3,state='pending_verification',subscription_id='sub-other',updated_at_ms=? WHERE attempt_id=?").run(now+3,otherAttempt);
 f.sqlite.prepare("UPDATE twitch_managed_bot_registrations SET version=4,state='verified',updated_at_ms=? WHERE attempt_id=?").run(now+4,otherAttempt);
 f.sqlite.prepare("INSERT INTO twitch_managed_chatbot_command_activations(site_id,attempt_id,subscription_id,registration_version,activation_version,draft_revision,channel_connection_id,channel_user_id,channel_generation,operator_generation,bot_user_id,client_id,callback,compiled_commands_json,paused,activated_at_ms,updated_at_ms) VALUES(?,?,?,4,1,1,?,?,?,?,?,?,?, ?,0,?,?)").run("other",otherAttempt,"sub-other","connection-other","101",otherEpoch,original.operatorGeneration,original.botUserId,original.clientId,original.callback,JSON.stringify({...f.command.config,siteId:"other",channelId:"101"}),now+3000,now+3000);
 const otherActive=f.sqlite.prepare("SELECT * FROM twitch_managed_chatbot_command_activations WHERE site_id='other'").get();
 await advanceOperator(f.env,at+1);
 f.sqlite.exec("UPDATE site_twitch_connections SET access_token_expires_at='2030-01-01T03:00:00Z' WHERE site_id='site-default'");
 assert.equal((await readManagedCommandActivationStatus(f.env,SITE,at+2)).active,false);
 assert.equal((await readManagedTimerStatus(f.env,SITE,at+2)).active,false);
 assert.equal((await reconcileManagedBotRegistration(f.env,SITE,at+2)).code,"recovery_required");
 const recovered=await recoverManagedBotRegistration(f.env,SITE,at+20);assert.equal(recovered.code,"recovered",JSON.stringify(recovered));
 const paused=await readManagedCommandActivationStatus(f.env,SITE,at+100);
 assert.equal(paused.active,false);assert.equal(paused.paused,true);assert.equal(paused.activationVersion,2);assert.equal(paused.canActivate,true);
 assert.deepEqual(f.sqlite.prepare("SELECT * FROM twitch_managed_chatbot_command_activations WHERE site_id='other'").get(),otherActive);
 const pair=f.sqlite.prepare("SELECT * FROM twitch_managed_registration_paired_recovery_proofs").get();
 assert.equal(pair.site_id,SITE);
 assert.throws(()=>f.sqlite.prepare("INSERT INTO twitch_managed_registration_paired_recovery_proofs VALUES(?,?,?,?,?,?,?,?,?,?)").run(otherAttempt,SITE,4,"sub-other","connection-other",otherEpoch,2,at+20,at+20,at+600000),/invalid_managed_registration_paired_recovery/);
 assert.equal(await confirmManagedCommandSendCurrent(f.env.DB,f.command,prior.reservation,at+100),false);
 assert.equal(await confirmManagedTimerSendCurrent(f.env,row,timerRun.reservation,at+100),false);
 assert.equal((await due(f,at+60000)).length,0);
 assert.deepEqual(await current(f.env),original);assert.deepEqual(f.sqlite.prepare("SELECT * FROM twitch_managed_registration_challenge_proofs").get(),oldProof);
 const next=await activate(f,1,2,at+200);assert.equal(next.activationVersion,3);
 assert.equal((await readManagedTimerStatus(f.env,SITE,at+300)).active,false);
 const timerActive=await activateManagedTimers(f.env,SITE,1,3,1,at+400);assert.equal(timerActive.active,true,JSON.stringify(timerActive));
 const nextRun=await reserve(f,at+60000);assert.ok(nextRun.reservation,JSON.stringify(nextRun));
 assert.equal(count(f.calls,"create"),1);
});


const activityTimer=(policy={windowSeconds:60,minMessages:3,minContributors:2})=>timer({activity:policy});
const activityEvent=(id,userId,when,overrides={})=>({verified:true,siteId:SITE,platform:"twitch",channelId:"100",sourceChannelId:null,userId,messageId:"msg-"+id,occurredAtMs:when,text:"PRIVATE-CHAT-MESSAGE",displayName:"PRIVATE-DISPLAY-NAME",badges:[],...overrides});
const activityRows=f=>f.sqlite.prepare("SELECT * FROM twitch_managed_chatbot_timer_activity_v2 ORDER BY occurred_at_ms,message_hash").all();
const record=(f,a,id,userId,when,overrides={},delivery="delivery-"+id)=>recordManagedTimerActivity(f.env,a,activityEvent(id,userId,when,overrides),delivery,when);

test("managed activity schema is separate and counts only local verified non-bot unique events for current activation",async t=>{
 const f=await activated(t,{activity:true,timers:[activityTimer()]}),at=now+60000;
 const a=await readManagedCommandActivation(f.env.DB,SITE,at-10000);
 assert.ok(a);
 const time=at-10000;
 for(const overrides of [{verified:false},{siteId:"other"},{channelId:"999"},{sourceChannelId:"999"},{userId:"200"},{occurredAtMs:now},{occurredAtMs:time+1}])assert.equal(await record(f,a,"bad","300",time,overrides),false,JSON.stringify(overrides));
 assert.equal(await record(f,{...a},"untrusted","300",time),false);
 f.env.TWITCH_MANAGED_BOT_TIMER_ACTIVITY_SCHEMA_READY="disabled";const reads=f.reads.length,writes=f.writes.length;
 assert.equal(await record(f,a,"off","300",time),false);assert.equal(f.reads.length,reads);assert.equal(f.writes.length,writes);
 f.env.TWITCH_MANAGED_BOT_TIMER_ACTIVITY_SCHEMA_READY="enabled";
 assert.equal(await record(f,a,"one","300",time),true);
 assert.equal(await record(f,a,"one","301",time+1),false);
 assert.equal(await record(f,a,"three","301",time+2,{},"delivery-one"),false);
 assert.equal(await record(f,a,"two","300",time+3),true);
 assert.equal(await record(f,a,"three","301",time+4),true);
 const rows=activityRows(f);assert.equal(rows.length,3);assert.equal(new Set(rows.map(r=>r.contributor_hash)).size,2);assert.equal(new Set(rows.map(r=>r.scope_hash)).size,1);
 for(const r of rows)for(const h of [r.scope_hash,r.message_hash,r.delivery_hash,r.contributor_hash])assert.match(h,/^[0-9a-f]{64}$/);
 assert.doesNotMatch(JSON.stringify(rows),/PRIVATE-CHAT-MESSAGE|PRIVATE-DISPLAY-NAME|msg-one|delivery-one|root_secret/);
 assert.deepEqual({...f.sqlite.prepare("SELECT accepted_count,retained_count FROM twitch_managed_chatbot_timer_activity_v2_limits WHERE site_id=?").get(SITE)},{accepted_count:3,retained_count:3});
 const dueRow=(await due(f,at))[0],claim=await reserve(f,at,dueRow);assert.ok(claim.reservation,JSON.stringify(claim));
 assert.equal(await confirmManagedTimerSendCurrent(f.env,dueRow,claim.reservation,at+1),true);
 assert.equal(await finalizeManagedTimerSend(f.env,dueRow,claim.reservation,"sent",at+2),true);
 assert.equal(await purgeManagedTimerActivity(f.env.DB,"other",time+90000004),0);
 assert.equal(await purgeManagedTimerActivity(f.env.DB,SITE,time+89999999),0);
 assert.equal(await purgeManagedTimerActivity(f.env.DB,SITE,time+90000004),3);
 assert.equal(f.sqlite.prepare("SELECT retained_count FROM twitch_managed_chatbot_timer_activity_v2_limits WHERE site_id=?").get(SITE).retained_count,0);
 assert.equal(f.sqlite.prepare("SELECT accepted_count FROM twitch_managed_chatbot_timer_activity_v2_limits WHERE site_id=?").get(SITE).accepted_count,3);
});

test("activity thresholds produce durable skipped receipts, duplicates never inflate distinct contributors",async t=>{
 const f=await activated(t,{activity:true,timers:[activityTimer()]}),at=now+60000;
 let a=await readManagedCommandActivation(f.env.DB,SITE,at);
 assert.equal(await record(f,a,"one","300",at-10000),true);
 let row=(await due(f,at))[0],claim=await reserve(f,at,row);
 assert.equal(claim.reason,"insufficient-messages");assert.equal(claim.claimed,true);assert.equal(claim.reservation,undefined);
 const next=at+60000;
 a=await readManagedCommandActivation(f.env.DB,SITE,next);
 for(let i=0;i<3;i++)assert.equal(await record(f,a,"again"+i,"300",next-10000+i),true);
 assert.equal(await record(f,a,"future","301",next-9999,{occurredAtMs:next+100}),false);
 row=(await due(f,next))[0];claim=await reserve(f,next,row);assert.equal(claim.reason,"insufficient-contributors");assert.equal(claim.claimed,true);
 assert.equal(f.sqlite.prepare("SELECT last_success_ms FROM twitch_managed_chatbot_timer_states WHERE site_id=?").get(SITE).last_success_ms,null);
});

test("activity must survive final lease horizon, gate/revision drift and new activation never inherit prior evidence",async t=>{
 const f=await activated(t,{activity:true,timers:[activityTimer({windowSeconds:60,minMessages:1,minContributors:1})]}),at=now+60000;
 let a=await readManagedCommandActivation(f.env.DB,SITE,at);
 assert.equal(await record(f,a,"early","300",at-50000),true);
 const row=(await due(f,at))[0],claim=await reserve(f,at,row);assert.ok(claim.reservation,JSON.stringify(claim));
 assert.equal(await confirmManagedTimerSendCurrent(f.env,row,claim.reservation,at+1),false,"activity could age out before the actual provider POST");
 assert.equal(await record(f,a,"fresh","301",at+2),true);
 f.env.TWITCH_MANAGED_BOT_TIMER_ACTIVITY_SCHEMA_READY="disabled";assert.equal(await confirmManagedTimerSendCurrent(f.env,row,claim.reservation,at+3),false);
 f.env.TWITCH_MANAGED_BOT_TIMER_ACTIVITY_SCHEMA_READY="enabled";
 assert.equal(await confirmManagedTimerSendCurrent(f.env,row,claim.reservation,at+3),true);
 assert.equal(await finalizeManagedTimerSend(f.env,row,claim.reservation,"sent",at+4),true);
 const previous=activityRows(f).find(r=>r.occurred_at_ms===at+2);
 const paused=await pauseManagedTimers(f.env,SITE,1,at+10);assert.equal(paused.code,"paused");
 assert.equal(await record(f,a,"paused","315",at+11),false);
 const restarted=await activateManagedTimers(f.env,SITE,1,1,2,at+12);assert.equal(restarted.code,"active");
 const actualActivation=f.sqlite.prepare("SELECT activated_at_ms FROM twitch_managed_chatbot_timer_activations WHERE site_id=?").get(SITE).activated_at_ms;
 const afterActivation=actualActivation+1;
 // A provider reconciliation can take longer than the synthetic fixed
 // offset under concurrent test load; use the actual persisted activation.
 assert.equal(await record(f,a,"fresh","301",actualActivation-1),false,"pre-activation delivery rejected");
 a=await readManagedCommandActivation(f.env.DB,SITE,afterActivation);
 assert.equal(await record(f,a,"fresh","301",afterActivation),true,"new activation has isolated digest namespace");
 const current=activityRows(f).find(r=>r.occurred_at_ms===afterActivation);assert.notEqual(current.scope_hash,previous.scope_hash);assert.notEqual(current.contributor_hash,previous.contributor_hash);assert.notEqual(current.message_hash,previous.message_hash);
 assert.equal(await confirmManagedTimerSendCurrent(f.env,row,claim.reservation,afterActivation+1),false);
});

test("activity migration caps admission by UTC day with immutable bounded retention counters",async t=>{
 const f=await activated(t,{activity:true,timers:[activityTimer()]}),at=now+60000;
 const a=await readManagedCommandActivation(f.env.DB,SITE,at);
 // The trigger is independent of the application guard and the counters are
 // updated only by successful inserts/deletes. Simulate prior daily budget.
 assert.equal(await record(f,a,"first","301",at-50),true);
 f.sqlite.prepare("UPDATE twitch_managed_chatbot_timer_activity_v2_limits SET accepted_count=2000 WHERE site_id=?").run(SITE);
 const readBefore=f.reads.length,writeBefore=f.writes.length;
 assert.equal(await record(f,a,"capped","302",at-40),false);assert.equal(f.writes.length,writeBefore);assert.equal(f.reads.length-readBefore,1);
 const sample=activityRows(f)[0];
 const direct=f.sqlite.prepare("INSERT INTO twitch_managed_chatbot_timer_activity_v2 VALUES(?,?,?,?,?,?,?,?,?,?,?,?)");
 assert.throws(()=>direct.run(sample.site_id,sample.attempt_id,sample.command_activation_version,sample.timer_activation_version,sample.draft_revision,sample.scope_hash,"b".repeat(64),"c".repeat(64),sample.contributor_hash,at,at,at+90000000),/invalid_managed_timer_activity/);
 assert.throws(()=>f.sqlite.exec("UPDATE twitch_managed_chatbot_timer_activity_v2 SET contributor_hash='"+"a".repeat(64)+"'"),/immutable_managed_timer_activity/);
 f.sqlite.prepare("UPDATE twitch_managed_chatbot_timer_activity_v2_limits SET utc_day=utc_day-1 WHERE site_id=?").run(SITE);
 assert.equal(await record(f,a,"new-day","301",at-30),true);
 assert.equal(f.sqlite.prepare("SELECT accepted_count FROM twitch_managed_chatbot_timer_activity_v2_limits WHERE site_id=?").get(SITE).accepted_count,1);
 f.sqlite.exec("DROP TABLE twitch_managed_chatbot_timer_activity_v2;");
 assert.equal(await record(f,a,"unavailable","301",at-20),false);
 const dueRow=(await due(f,at))[0],claim=await reserve(f,at,dueRow);assert.equal(claim.claimed,false);assert.equal(claim.reason,"storage-unavailable");
});

test("repeat exact already-live command activation is a no-op preserving its timer snapshot and pending receipt",async t=>{
 const f=await activated(t),at=now+60000,row=(await due(f,at))[0];
 const claim=await reserve(f,at,row);assert.ok(claim.reservation);
 const before=f.calls.length;
 const repeated=await activateManagedCommands(f.env,SITE,1,1,at+1);
 assert.equal(repeated.code,"already_active");assert.equal(repeated.activationVersion,1);assert.equal(repeated.active,true);
 assert.equal(f.calls.length,before);
 const timerStatus=await readManagedTimerStatus(f.env,SITE,at+2);
 assert.equal(timerStatus.active,true);assert.equal(timerStatus.timerActivationVersion,1);assert.equal(timerStatus.commandActivationVersion,1);
 assert.equal(await confirmManagedTimerSendCurrent(f.env,row,claim.reservation,at+3),true);
 assert.equal(await finalizeManagedTimerSend(f.env,row,claim.reservation,"sent",at+4),true);
});

test('actual disposable D1 title+category+activity guard rejects delayed contradictory title and permits exact tenant-local evidence',{timeout:30000},async t=>{
 const fixture=await activated(t,{activity:true,timers:[timer({titleEquals:' Exact Raw Title ',gameIds:['123'],activity:{windowSeconds:60,minMessages:1,minContributors:1}})]});t.after(()=>fixture.sqlite.close());
 const {Miniflare,convertV4MiniflareOptions}=await import('miniflare');
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'',d1Databases:{DB:'managed-timer-title-local'}}));t.after(()=>mf.dispose());
 const DB=await mf.getD1Database('DB'),objects=fixture.sqlite.prepare("SELECT type,name,sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY rowid").all(),tables=objects.filter(o=>o.type==='table');
 await DB.batch(tables.map(o=>DB.prepare(o.sql)));
 for(const table of tables){const name='"'+table.name.replaceAll('"','""')+'"',rows=fixture.sqlite.prepare(`SELECT * FROM ${name}`).all();if(rows.length)await DB.batch(rows.map(row=>DB.prepare(`INSERT INTO ${name} VALUES(${Object.keys(row).map(()=>'?').join(',')})`).bind(...Object.values(row))));}
 await DB.batch(objects.filter(o=>o.type!=='table').map(o=>DB.prepare(o.sql)));assert.deepEqual(await DB.prepare('PRAGMA foreign_key_check').raw(),[]);
 const f={...fixture,env:{...fixture.env,DB}},first=now+60000;
 const claim=async at=>{const a=await readManagedCommandActivation(DB,SITE,at-500);assert.ok(a);assert.equal(await recordManagedTimerActivity(f.env,a,{verified:true,siteId:SITE,platform:'twitch',channelId:'100',sourceChannelId:null,userId:'300',messageId:'activity-'+at,occurredAtMs:at-500,text:'discarded',displayName:'discarded',badges:[]},'delivery-'+at,at-500),true);const row=(await due(f,at))[0];assert.ok(row);const result=await reserve(f,at,row);assert.ok(result.reservation,JSON.stringify(result));return {row,r:result.reservation,stream:{liveState:'live',observedAt:at-1000,gameId:'123',gameName:'Game',startedAt:null,titleExact:' Exact Raw Title '}};};
 const a=await claim(first),event=async(site,channel,at,occurred,title)=>DB.prepare('INSERT INTO twitch_eventsub_events VALUES(?,?,?,?,?,?)').bind(site,channel,'channel.update',JSON.stringify({title,category_id:'123'}),new Date(at).toISOString(),new Date(occurred).toISOString()).run();
 await event(SITE,'100',first,first-3000,'Different');assert.equal(await confirmManagedTimerSendCurrent(f.env,a.row,a.r,first+1,a.stream),false);assert.equal(await finalizeManagedTimerSend(f.env,a.row,a.r,'cancelled',first+2),true);
 const next=first+60000,b=await claim(next);await event('other','100',next,next,'Different');await event(SITE,'999',next,next,'Different');await event(SITE,'100',next,next,' Exact Raw Title ');
 assert.equal(await confirmManagedTimerSendCurrent(f.env,b.row,b.r,next+1,b.stream),true);assert.equal(await finalizeManagedTimerSend(f.env,b.row,b.r,'sent',next+2),true);
 assert.deepEqual((await DB.prepare('SELECT state FROM twitch_managed_chatbot_timer_receipts ORDER BY reserved_at_ms').all()).results.map(r=>r.state),['cancelled','sent']);
 // The actual disposable D1 validates the independent emergency CAS even
 // if the optional draft read is broken. No provider call and no timer send.
 const third=next+60000,c=await claim(third),before=fixture.calls.length;
 const degradedEnv={...f.env,DB:{prepare(sql){if(sql.startsWith('SELECT draft_revision AS draftRevision,draft_json AS draftJson FROM chatbot_configs'))throw Error('draft unavailable');return DB.prepare(sql);}}};
 const degraded=await readManagedTimerStatus(degradedEnv,SITE,third+1);assert.equal(degraded.code,'storage_unavailable');assert.equal(degraded.timerActivationVersion,1);assert.equal(degraded.paused,false);
 const paused=await pauseManagedTimers(degradedEnv,SITE,1,third+2);assert.equal(paused.code,'paused');assert.equal(paused.eligibilityCode,'storage_unavailable');assert.equal(paused.timerActivationVersion,2);assert.equal(paused.canActivate,false);
 assert.equal(await confirmManagedTimerSendCurrent(f.env,c.row,c.r,third+3,c.stream),false);assert.equal(await finalizeManagedTimerSend(f.env,c.row,c.r,'cancelled',third+4),true);
 assert.equal((await readManagedCommandActivationStatus(f.env,SITE,third+5)).active,true);assert.equal(fixture.calls.length,before);
 assert.deepEqual(await DB.prepare('PRAGMA foreign_key_check').raw(),[]);
});

test('read-only exact timer comparison uses normalized saved draft and bound stored release, detects command changes, and clears stale/paused/malformed states',async t=>{
 const old=[timer({id:'same'}),timer({id:'changed'}),timer({id:'removed'}),timer({id:'disabled-now'}),timer({id:'command-timer',rotation:{mode:'sequential',items:[{id:'ref',kind:'command',value:'hello',weight:1}]}})];
 const f=await activated(t,{timers:old,commands:[command({template:'Private initial message'})]}),at=now+5000;
 let result=await readManagedTimerStatus(f.env,SITE,at,true);assert.ok(result.comparison,JSON.stringify(result));assert.equal(result.comparison.rows.length,5);assert.ok(result.comparison.rows.every(r=>r.state==='unchanged'&&r.draftSupported===true));
 const newTimers=[old[0],{...old[1],timezone:'Europe/Budapest',schedule:{kind:'weekly',weekdays:[0,6],minuteOfDay:150},titleEquals:'Private title'},{...old[3],enabled:false},old[4],timer({id:'added'}),timer({id:'disabled-only',enabled:false}),timer({id:'unsupported',rotation:{mode:'sequential',items:[{id:'action',kind:'action',value:'unsafe',weight:1}]}})];
 draft(f.sqlite,{...emptyDraft,commands:[command({template:'Private changed message'})],timers:newTimers},2);const beforeWrites=f.writes.length,beforeCalls=f.calls.length,stored=f.sqlite.prepare('SELECT * FROM twitch_managed_chatbot_timer_activations WHERE site_id=?').get(SITE);
 result=await readManagedTimerStatus(f.env,SITE,at+1,true);assert.ok(result.active);assert.equal(result.canActivate,false);const p=result.comparison;assert.ok(p,JSON.stringify(result));assert.equal(p.draftRevision,2);assert.equal(p.releaseRevision,1);assert.equal(p.activeCount,5);assert.equal(p.draftCount,7);assert.deepEqual(p.rows.map(r=>[r.id,r.state,r.fields,r.draftSupported]),[['added','added',[],true],['changed','modified',['schedule','timezone','stream-conditions'],true],['command-timer','modified',['command-reference'],true],['disabled-now','disabled-in-draft',[],null],['disabled-only','disabled',[],null],['removed','removed',[],null],['same','unchanged',[],true],['unsupported','added',[],false]]);assert.doesNotMatch(JSON.stringify(p),/Private|First notice|Second notice|operator_access|tenant_access|connection-a|hello|unsafe/);assert.equal(f.writes.length,beforeWrites);assert.equal(f.calls.length,beforeCalls);assert.deepEqual(f.sqlite.prepare('SELECT * FROM twitch_managed_chatbot_timer_activations WHERE site_id=?').get(SITE),stored);
 const raw=f.env.DB;let raced=false;f.env.DB={prepare(sql){if(!raced&&sql.startsWith('SELECT 1 AS verified WHERE')){raced=true;draft(f.sqlite,{...emptyDraft,commands:[command({template:'Private changed message'})],timers:newTimers},3);}return raw.prepare(sql);}};const stale=await readManagedTimerStatus(f.env,SITE,at+2,true);assert.ok(raced);assert.equal(stale.comparison,null);assert.equal(stale.timerActivationVersion,1);assert.equal(stale.paused,false);f.env.DB=raw;
 f.sqlite.prepare('UPDATE chatbot_configs SET draft_json=? WHERE site_id=?').run('{malformed',SITE);assert.equal((await readManagedTimerStatus(f.env,SITE,at+3,true)).comparison,null);
 assert.equal((await readManagedTimerStatus(f.env,'other',at+4,true)).comparison??null,null);assert.equal(f.calls.length,beforeCalls);assert.equal(f.writes.length,beforeWrites);
 const paused=await pauseManagedTimers(f.env,SITE,1,at+5);assert.equal(paused.code,'paused');assert.equal((await readManagedTimerStatus(f.env,SITE,at+6,true)).comparison,null);
});

test('timer comparison canonical field groups cover windows, quiet/activity, limits and rotation; identity and version mismatch fail closed',async()=>{
 const {compareManagedTimerRelease}=await import('../src/core/twitch-managed-bot-timer-comparison.ts');
 const {compileDraft:compile}=await import('../src/core/chatbot-workspace.ts');const identity={siteId:SITE,channelId:'100',botUserId:'200'},versions={draftRevision:2,releaseRevision:1,timerActivationVersion:1,commandActivationVersion:1};
 const baseline=timer({id:'grouped',livePolicy:'live-only',gameIds:['111','222'],quietHours:{startMinute:60,endMinute:120},activity:{windowSeconds:300,minMessages:5,minContributors:2},cooldownSeconds:60,maxLatenessSeconds:180,priority:2,startAt:now,endAt:now+86400000});
 const source=compile({...emptyDraft,commands:[command({template:'Private'})],timers:[baseline]},identity,1);assert.ok(source.ok);const active=source.draft.timers.map(t=>({...t,channelId:identity.channelId}));
 const compileNext=t=>{const out=compile({...emptyDraft,commands:[command({template:'Private'})],timers:[t]},identity,2);assert.ok(out.ok,JSON.stringify(out));return out;};
 let next=compileNext({...baseline,gameIds:['222','111']});let result=compareManagedTimerRelease(active,next.draft.timers,source.commands,next.commands,versions,true);assert.equal(result.rows[0].state,'unchanged');
 next=compileNext({...baseline,startAt:now+60000,endAt:now+2*86400000,quietHours:{startMinute:90,endMinute:120},activity:{windowSeconds:600,minMessages:6,minContributors:3},cooldownSeconds:120,maxLatenessSeconds:90,priority:3,rotation:{mode:'weighted',items:[{id:'one',kind:'text',value:'Changed text',weight:2},{id:'two',kind:'text',value:'Second notice',weight:1}]}});result=compareManagedTimerRelease(active,next.draft.timers,source.commands,next.commands,versions,true);assert.deepEqual(result.rows[0].fields,['window','quiet-hours','activity','delivery-limits','rotation']);assert.doesNotMatch(JSON.stringify(result),/Changed text|Private|First notice|Second notice/);
 for(const draftCommands of [{...next.commands,siteId:'other'},{...next.commands,channelId:'999'},{...next.commands,botUserId:'999'},{...next.commands,revision:3}])assert.equal(compareManagedTimerRelease(active,next.draft.timers,source.commands,draftCommands,versions,true),null);
 assert.equal(compareManagedTimerRelease(active,next.draft.timers,source.commands,next.commands,{...versions,draftRevision:0},true),null);assert.equal(compareManagedTimerRelease(active,[...next.draft.timers,...next.draft.timers],source.commands,next.commands,versions,true),null);assert.equal(compareManagedTimerRelease([{...active[0],channelId:'999'}],next.draft.timers,source.commands,next.commands,versions,true),null);
});
