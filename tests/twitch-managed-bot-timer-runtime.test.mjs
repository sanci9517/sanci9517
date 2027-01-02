import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {encryptTwitchToken} from "../src/core/twitch-crypto.ts";
import {createManagedBotOperatorGrantStore} from "../src/core/twitch-managed-bot-operator-store.ts";
import {prepareInitialManagedBotGrant,maintainStoredManagedBotGrant} from "../src/core/twitch-managed-bot-renewal.ts";
import {compileDraft,emptyDraft} from "../src/core/chatbot-workspace.ts";
import {runDueManagedChatbotTimers} from "../src/core/twitch-managed-bot-timer-runtime.ts";
import {readCurrentManagedRegistration} from "../src/core/twitch-managed-bot-registration-store.ts";
import {recoverManagedBotRegistration} from "../src/core/twitch-managed-bot-registration-service.ts";
import {activateManagedCommands,readManagedCommandActivation} from "../src/core/twitch-managed-bot-command-activation.ts";
import {activateManagedTimers,pauseManagedTimers,readManagedTimerStatus,recordManagedTimerActivity,purgeManagedTimerActivity} from "../src/core/twitch-managed-bot-timer-store.ts";
import {managedBotTimerRuntimeRoute,MANAGED_TIMER_RUNTIME_ADMIN_PATH} from "../src/routes/admin/managed-bot-timer-runtime.ts";
import {hashTenantSessionToken,generateTenantSessionToken} from "../src/core/auth/session.ts";
import {creatorLiveReader,createCreatorLiveReader} from "../src/core/creator-live.ts";

const migration=n=>readFileSync(new URL("../scripts/pending/"+n+".sql",import.meta.url),"utf8");
const migrations=["0054_twitch_managed_bot_registration","0055_twitch_managed_bot_operator_grant","0057_twitch_managed_bot_registration_correlation","0058_twitch_managed_chatbot_commands","0059_twitch_managed_chatbot_timers","0060_twitch_managed_registration_recovery","0061_twitch_managed_registration_paired_recovery","0067_twitch_managed_registration_reconnect_recovery","0069_twitch_managed_operator_same_epoch_refresh"].map(migration);
const SITE="site-default";
const now=Date.parse("2030-01-01T00:00:00Z");
const callback="https://example.test/api/integrations/twitch/chatbot/webhook",root="test_managed_webhook_root_secret_1234567890";
const attemptId="a".repeat(32),activatedAt=now-1000,baseTime=now-5000;
const operator={client_id:"client",user_id:"200",login:"managedbot",scopes:["user:read:chat","user:write:chat","user:bot"],expires_in:7200};
const tenant={client_id:"client",user_id:"100",login:"creator",scopes:["channel:bot"],expires_in:7200};
const subscription={id:"sub-1",status:"enabled",type:"channel.chat.message",version:"1",condition:{broadcaster_user_id:"100",user_id:"200"},transport:{method:"webhook",callback}};
let seedCounter=0;
const mkTimer=(overrides={})=>({id:"welcome",revision:1,enabled:true,timezone:"UTC",schedule:{kind:"interval",anchorAt:now,intervalSeconds:60},rotation:{mode:"sequential",items:[{id:"a",kind:"text",value:"Szia!"},{id:"b",kind:"text",value:"Hello!"}]},...overrides});
async function setup(t,{active=true,timers=[mkTimer()],commands=[],activity=false,second=false,otherTimer=mkTimer({rotation:{mode:"sequential",items:[{id:"a",kind:"text",value:"Other site only!"}]}})}={}){
  const sqlite=new DatabaseSync(":memory:");sqlite.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);INSERT INTO sites VALUES('site-default','Creator','active'),('site-other','Other','active');
    CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
    CREATE TABLE schedule_items(id TEXT,site_id TEXT,title TEXT,platform TEXT,starts_at TEXT,status TEXT);
    CREATE TABLE twitch_eventsub_events(site_id TEXT,broadcaster_id TEXT,event_type TEXT,event_json TEXT,received_at TEXT,occurred_at TEXT);
    CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT NOT NULL UNIQUE REFERENCES sites(id),broadcaster_id TEXT NOT NULL,status TEXT NOT NULL,scopes_json TEXT NOT NULL,access_token_ciphertext TEXT NOT NULL,access_token_iv TEXT NOT NULL,refresh_token_ciphertext TEXT NOT NULL,refresh_token_iv TEXT NOT NULL,access_token_expires_at TEXT NOT NULL,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT);
    CREATE TABLE bot_connections(site_id TEXT PRIMARY KEY,status TEXT NOT NULL);
    CREATE TABLE chatbot_subscriptions(site_id TEXT PRIMARY KEY,status TEXT NOT NULL);
    CREATE TABLE chatbot_configs(site_id TEXT PRIMARY KEY,draft_revision INTEGER,draft_json TEXT,active_revision INTEGER,active_json TEXT,paused INTEGER,updated_at INTEGER);`);
  t.after(()=>sqlite.close());
  const reads=[],writes=[];
  const DB={prepare(sql){
    const stmt=sqlite.prepare(sql),query=args=>({first:async()=>{reads.push(sql);return stmt.get(...args)??null;},all:async()=>{reads.push(sql);return {success:true,results:stmt.all(...args)};},runSync:()=>{writes.push(sql);return {success:true,meta:{changes:Number(stmt.run(...args).changes)}};},run:async()=>{writes.push(sql);return {success:true,meta:{changes:Number(stmt.run(...args).changes)}};}});
    return {...query([]),bind:(...args)=>{assert.ok(args.length<=100,"D1 bound parameter limit: "+args.length);return query(args);}};
  },async batch(stmts){sqlite.exec("BEGIN IMMEDIATE");try{const result=stmts.map(stmt=>stmt.runSync());sqlite.exec("COMMIT");return result;}catch(e){sqlite.exec("ROLLBACK");throw e;}}};
  const env={DB,TWITCH_CLIENT_ID:"client",TWITCH_CLIENT_SECRET:"runtime_secret_"+(++seedCounter),TWITCH_TOKEN_ENCRYPTION_KEY:"tenant_encryption_key",TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY:"operator_separate_encryption_key_1234",TWITCH_MANAGED_BOT_ENABLED:"enabled",TWITCH_MANAGED_BOT_SCHEMA_READY:"enabled",TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE:"d1",TWITCH_MANAGED_BOT_REGISTRATION_READY:"enabled",TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL:callback,TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET:root,TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY:"enabled",TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY:"enabled",TWITCH_MANAGED_BOT_TIMER_RUNTIME_READY:"enabled",TWITCH_MANAGED_BOT_USER_ID:"200"};
  const ciphertext=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,"tenant_access");
  sqlite.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run("connection-a","site-default","100","connected",'["channel:bot"]',ciphertext.ciphertext,ciphertext.iv,"refresh-placeholder","iv-placeholder","2030-01-01T02:00:00.000Z",null,null,null);
  sqlite.exec("ALTER TABLE site_twitch_connections ADD COLUMN broadcaster_login TEXT");
  sqlite.prepare("UPDATE site_twitch_connections SET broadcaster_login=?,last_validated_at=? WHERE site_id=?").run("creator",new Date(baseTime).toISOString(),"site-default");
  sqlite.prepare("INSERT INTO site_domains VALUES(?,?,?,?)").run("example.test","site-default","verified",new Date(baseTime).toISOString());
  sqlite.prepare("INSERT INTO site_domains VALUES(?,?,?,?)").run("other.test","site-other","verified",new Date(baseTime).toISOString());
  env.SITE_HOST_BINDINGS=JSON.stringify({"example.test":"site-default","other.test":"site-other"});
  for(const sql of migrations)sqlite.exec(sql);
  if(activity){sqlite.exec(migration("0064_twitch_managed_chatbot_timer_activity_v2"));env.TWITCH_MANAGED_BOT_TIMER_ACTIVITY_SCHEMA_READY="enabled";}
  const initial=await prepareInitialManagedBotGrant(env,"operator_access","operator_refresh",async()=>Response.json(operator),baseTime);
  assert.equal(initial.code,"prepared");const r=initial.row;
  sqlite.prepare("INSERT INTO twitch_managed_bot_operator_grant VALUES(1,?,?,?,?,?,?,?,?,?,?)").run(r.generation,r.revision,r.status,r.clientId,r.botUserId,r.verifiedAt,r.expiresAt,r.nextValidationDueAt,r.ciphertext,r.iv);
  const generation=sqlite.prepare("SELECT generation FROM twitch_managed_channel_generations WHERE site_id='site-default'").get().generation;
  sqlite.prepare("INSERT INTO twitch_managed_bot_registrations(attempt_id,site_id,channel_connection_id,channel_user_id,channel_generation,operator_generation,bot_user_id,client_id,callback,version,state,created_at_ms,expires_at_ms,updated_at_ms,subscription_id) VALUES(?,?,?,?,?,?,?,?,?,1,'reserved',?,?,?,NULL)").run(attemptId,"site-default","connection-a","100",generation,"1","200","client",callback,baseTime,baseTime+120000,baseTime);
  sqlite.prepare("UPDATE twitch_managed_bot_registrations SET version=2,state='submitted',updated_at_ms=? WHERE attempt_id=?").run(baseTime+1,attemptId);
  sqlite.prepare("INSERT INTO twitch_managed_registration_challenge_proofs VALUES(?,?,?,?,?,?,?)").run(attemptId,"site-default","sub-1","challenge-delivery",2,baseTime+2,baseTime+2);
  sqlite.prepare("UPDATE twitch_managed_bot_registrations SET version=3,state='pending_verification',subscription_id='sub-1',updated_at_ms=? WHERE attempt_id=?").run(baseTime+3,attemptId);
  sqlite.prepare("UPDATE twitch_managed_bot_registrations SET version=4,state='verified',updated_at_ms=? WHERE attempt_id=?").run(baseTime+4,attemptId);
  const compiled=compileDraft({...emptyDraft,timers,commands},{siteId:SITE,channelId:"100",botUserId:"200"},1);
  assert.equal(compiled.ok,true);
  sqlite.prepare("INSERT INTO chatbot_configs VALUES(?,1,?,NULL,NULL,1,?)").run("site-default",JSON.stringify(compiled.draft),baseTime);
  if(active)sqlite.prepare("INSERT INTO twitch_managed_chatbot_command_activations(site_id,attempt_id,subscription_id,registration_version,activation_version,draft_revision,channel_connection_id,channel_user_id,channel_generation,operator_generation,bot_user_id,client_id,callback,compiled_commands_json,paused,activated_at_ms,updated_at_ms) VALUES(?,?,?,4,1,1,?,?,?,?,?,?,?, ?,0,?,?)").run("site-default",attemptId,"sub-1","connection-a","100",generation,"1","200","client",callback,JSON.stringify(compiled.commands),activatedAt,activatedAt);
  const registration=(await readCurrentManagedRegistration(DB,"site-default")).record;
  if(active)sqlite.prepare(`INSERT INTO twitch_managed_chatbot_timer_activations(site_id,command_activation_version,timer_activation_version,draft_revision,attempt_id,channel_user_id,timers_json,paused,activated_at_ms,updated_at_ms) VALUES(?,1,1,1,?,?,?,0,?,?)`)
    .run(SITE,attemptId,"100",JSON.stringify(compiled.draft.timers.map(timer=>({...timer,channelId:"100"}))),activatedAt,activatedAt);
  if(second){
   Object.assign(env,{SITE_MEMBERSHIP_ENFORCEMENT:"enabled",SITE_TENANT_ADMIN_ENABLED:"enabled",SITE_SCOPED_SETTINGS_ENABLED:"enabled",TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:"enabled"});
   const otherAttempt="b".repeat(32),otherCiphertext=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,"tenant_access_b");
   sqlite.prepare("INSERT INTO site_twitch_connections(id,site_id,broadcaster_id,status,scopes_json,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,access_token_expires_at,last_validated_at,updated_at,refresh_lock_token,broadcaster_login) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
    .run("connection-b","site-other","101","connected",'["channel:bot"]',otherCiphertext.ciphertext,otherCiphertext.iv,"refresh-placeholder","iv-placeholder","2030-01-01T02:00:00.000Z",new Date(baseTime).toISOString(),null,null,"creator2");
  const generation=sqlite.prepare("SELECT generation FROM twitch_managed_channel_generations WHERE site_id='site-other'").get().generation;
  sqlite.prepare("INSERT INTO twitch_managed_bot_registrations(attempt_id,site_id,channel_connection_id,channel_user_id,channel_generation,operator_generation,bot_user_id,client_id,callback,version,state,created_at_ms,expires_at_ms,updated_at_ms,subscription_id) VALUES(?,?,?,?,?,?,?,?,?,1,'reserved',?,?,?,NULL)").run(otherAttempt,"site-other","connection-b","101",generation,"1","200","client",callback,baseTime,baseTime+120000,baseTime);
  sqlite.prepare("UPDATE twitch_managed_bot_registrations SET version=2,state='submitted',updated_at_ms=? WHERE attempt_id=?").run(baseTime+1,otherAttempt);
  sqlite.prepare("INSERT INTO twitch_managed_registration_challenge_proofs VALUES(?,?,?,?,?,?,?)").run(otherAttempt,"site-other","sub-2","challenge-delivery-b",2,baseTime+2,baseTime+2);
  sqlite.prepare("UPDATE twitch_managed_bot_registrations SET version=3,state='pending_verification',subscription_id='sub-2',updated_at_ms=? WHERE attempt_id=?").run(baseTime+3,otherAttempt);
  sqlite.prepare("UPDATE twitch_managed_bot_registrations SET version=4,state='verified',updated_at_ms=? WHERE attempt_id=?").run(baseTime+4,otherAttempt);
  const compiled=compileDraft({...emptyDraft,timers:[otherTimer],commands},{siteId:"site-other",channelId:"101",botUserId:"200"},1);
  assert.equal(compiled.ok,true);
  sqlite.prepare("INSERT INTO chatbot_configs VALUES(?,1,?,NULL,NULL,1,?)").run("site-other",JSON.stringify(compiled.draft),baseTime);
  sqlite.prepare("INSERT INTO twitch_managed_chatbot_command_activations(site_id,attempt_id,subscription_id,registration_version,activation_version,draft_revision,channel_connection_id,channel_user_id,channel_generation,operator_generation,bot_user_id,client_id,callback,compiled_commands_json,paused,activated_at_ms,updated_at_ms) VALUES(?,?,?,4,1,1,?,?,?,?,?,?,?, ?,0,?,?)").run("site-other",otherAttempt,"sub-2","connection-b","101",generation,"1","200","client",callback,JSON.stringify(compiled.commands),activatedAt,activatedAt);
  sqlite.prepare(`INSERT INTO twitch_managed_chatbot_timer_activations(site_id,command_activation_version,timer_activation_version,draft_revision,attempt_id,channel_user_id,timers_json,paused,activated_at_ms,updated_at_ms) VALUES(?,1,1,1,?,?,?,0,?,?)`)
    .run("site-other",otherAttempt,"101",JSON.stringify(compiled.draft.timers.map(timer=>({...timer,channelId:"101"}))),activatedAt,activatedAt);
  }
  return {sqlite,env,registration,reads,writes};
}
function stub(t,{onValidate=token=>Response.json(token==="OAuth operator_access"?operator:tenant),onRead=()=>Response.json({data:[subscription]}),subscriptionId="sub-1",onSend=()=>Response.json({data:[{is_sent:true,message_id:"sent-message",drop_reason:null}]})}={}){
  const calls=[],old=globalThis.fetch;
  globalThis.fetch=async(url,input)=>{
    const target=new URL(url),method=input.method;assert.equal(input.redirect,"manual");assert.ok(input.signal);
    if(target.origin==="https://id.twitch.tv"&&target.pathname==="/oauth2/validate"){
      const token=input.headers.Authorization;calls.push({kind:"validate",token});assert.equal(method,"GET");return onValidate(token);
    }
    if(target.origin==="https://id.twitch.tv"&&target.pathname==="/oauth2/token"){
      calls.push({kind:"app-token"});assert.equal(method,"POST");return Response.json({access_token:"app_access",expires_in:7200,token_type:"bearer"});
    }
    assert.equal(target.origin,"https://api.twitch.tv");assert.equal(input.headers.Authorization,"Bearer app_access");
    if(target.pathname==="/helix/eventsub/subscriptions"){
      assert.equal(method,"GET");const id=target.searchParams.get("subscription_id");assert.ok(subscriptionId==="both"?["sub-1","sub-2"].includes(id):id===subscriptionId);calls.push({kind:"read"});return onRead(id);
    }
    assert.equal(target.pathname,"/helix/chat/messages");assert.equal(method,"POST");
    const body=JSON.parse(input.body);calls.push({kind:"send",body});return onSend(body);
  };
  t.after(()=>{globalThis.fetch=old;});return calls;
}
const sendCount=calls=>calls.filter(c=>c.kind==="send").length;
const run=(env,when=now,site=SITE)=>runDueManagedChatbotTimers(env,site,when);
const messages=calls=>calls.filter(c=>c.kind==="send").map(c=>c.body.message);
const receipts=sqlite=>sqlite.prepare("SELECT * FROM twitch_managed_chatbot_timer_receipts ORDER BY scheduled_at_ms").all();
function noPrivateRows(sqlite){
  for(const name of ["bot_connections","chatbot_subscriptions"])
    assert.equal(sqlite.prepare(`SELECT COUNT(*) AS n FROM ${name}`).get().n,0);
}

test("managed timer gates off before any DB or provider I/O",async t=>{
  const {env,reads,writes,sqlite}=await setup(t);const calls=stub(t);
  const before=[reads.length,writes.length];
  for(const gate of ["TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY","TWITCH_MANAGED_BOT_TIMER_RUNTIME_READY","TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY","TWITCH_MANAGED_BOT_REGISTRATION_READY","TWITCH_MANAGED_BOT_ENABLED"]){
    const result=await run({...env,[gate]:undefined});assert.equal(result.considered,0,gate);
  }
  assert.deepEqual([reads.length,writes.length],before);assert.deepEqual(calls,[]);noPrivateRows(sqlite);
});
test("missing timer schema and inactive/other-site activation fail closed",async t=>{
  const {env,sqlite}=await setup(t,{active:false});const calls=stub(t);
  assert.equal((await run(env)).sent,0);assert.equal((await run(env,now,"site-other")).sent,0);
  sqlite.exec("DROP TABLE twitch_managed_chatbot_timer_states");assert.equal((await run(env)).sent,0);
  assert.deepEqual(calls,[]);noPrivateRows(sqlite);
});
test("one due occurrence claimed before provider, exact grants and live subscription, source only",async t=>{
  const {env,sqlite}=await setup(t);const calls=stub(t,{onValidate:token=>{
    assert.equal(receipts(sqlite).length,1);assert.equal(receipts(sqlite)[0].state,"reserved");
    return Response.json(token==="OAuth operator_access"?operator:tenant);
  },onRead:()=>{
    assert.equal(receipts(sqlite).length,1);return Response.json({data:[subscription]});
  },onSend:body=>{
    assert.equal(receipts(sqlite).length,1);assert.equal(receipts(sqlite)[0].state,"sending");
    assert.deepEqual(body,{broadcaster_id:"100",sender_id:"200",message:"Szia!",for_source_only:true});
    return Response.json({data:[{is_sent:true,message_id:"sent-message",drop_reason:null}]});
  }});
  assert.equal((await run(env)).sent,1);
  assert.equal(sendCount(calls),1);assert.equal(receipts(sqlite)[0].state,"sent");assert.deepEqual(calls.map(c=>c.kind).sort(),["validate","validate","app-token","read","send"].sort());
  assert.equal((await run(env)).sent,0);assert.equal(sendCount(calls),1);
  assert.doesNotMatch(JSON.stringify(receipts(sqlite)),/Szia|Hello|app_access|tenant_access|operator_access/);noPrivateRows(sqlite);
});
test("race between two cron invocations sends one message; next due rotates after success",async t=>{
  const {env,sqlite}=await setup(t);const calls=stub(t);
  const results=await Promise.all([run(env),run(env),run(env)]);assert.equal(results.reduce((sum,r)=>sum+r.sent,0),1);
  assert.deepEqual(messages(calls),["Szia!"]);assert.equal(receipts(sqlite).length,1);
  assert.equal((await run(env,now+60000)).sent,1);assert.deepEqual(messages(calls),["Szia!","Hello!"]);noPrivateRows(sqlite);
});
test("provider uncertainty is consumed without replay or rotation advance",async t=>{
  const {env,sqlite}=await setup(t);let sendAttempt=0;const calls=stub(t,{onSend:()=>{
    if(++sendAttempt===1)throw new Error("lost response");return Response.json({data:[{is_sent:true,message_id:"next",drop_reason:null}]});
  }});
  assert.equal((await run(env)).failed,1);assert.equal(sendCount(calls),1);
  assert.equal((await run(env)).sent,0);assert.equal(sendCount(calls),1);
  assert.equal((await run(env,now+60000)).sent,1);assert.deepEqual(messages(calls),["Szia!","Szia!"]);assert.equal(receipts(sqlite).length,2);
});
test("wrong live provider subscription does not POST",async t=>{
  const {env,sqlite}=await setup(t);const calls=stub(t,{onRead:()=>Response.json({data:[{...subscription,id:"different-id"}]})});
  assert.equal((await run(env)).sent,0);assert.equal(sendCount(calls),0);assert.equal(receipts(sqlite).length,1);
});
test("slow preflight/GET final gate drift never sends",async t=>{
  const {env,sqlite}=await setup(t);const calls=stub(t,{onRead:()=>{
    env.TWITCH_MANAGED_BOT_TIMER_RUNTIME_READY="disabled";return Response.json({data:[subscription]});
  }});
  assert.equal((await run(env)).sent,0);assert.equal(sendCount(calls),0);assert.equal(receipts(sqlite).length,1);
});
test("invalid provider grant never reaches chat subscription or POST",async t=>{
  const {env,sqlite}=await setup(t);const calls=stub(t,{onValidate:token=>Response.json(token==="OAuth operator_access"?{...operator,scopes:["user:read:chat"]}:tenant)});
  assert.equal((await run(env)).sent,0);assert.equal(sendCount(calls),0);assert.equal(calls.filter(c=>c.kind==="read").length,0);assert.equal(receipts(sqlite).length,1);
});
test("cron long gap selects latest occurrence only; no backlog or catch-up spam",async t=>{
  const {env,sqlite}=await setup(t);const calls=stub(t);
  assert.equal((await run(env,now+60000)).sent,1);assert.equal((await run(env,now+60000)).sent,0);
  assert.equal(sendCount(calls),1);assert.equal(receipts(sqlite).length,1);
});
test("quiet hours and stale occurrences consumed without any provider reads",async t=>{
  const {env,sqlite}=await setup(t,{timers:[mkTimer({id:"quiet",quietHours:{startMinute:1430,endMinute:10}}),mkTimer({id:"stale",maxLatenessSeconds:5})]});
  const calls=stub(t);
  assert.equal((await run(env,now+15000)).sent,0);
  assert.equal(receipts(sqlite).length,2);assert.ok(receipts(sqlite).every(r=>r.state==="skipped"));assert.deepEqual(calls,[]);
  assert.equal((await run(env,now+15000)).sent,0);assert.equal(receipts(sqlite).length,2);
});
test("exact timer activation change after live provider lookup cancels reserved dispatch",async t=>{
  const {env,sqlite}=await setup(t);const calls=stub(t,{onRead:()=>{
    sqlite.prepare(`UPDATE twitch_managed_chatbot_timer_activations SET timer_activation_version=timer_activation_version+1,paused=1,updated_at_ms=? WHERE site_id=?`).run(now,SITE);
    return Response.json({data:[subscription]});
  }});
  assert.equal((await run(env)).sent,0);assert.equal(sendCount(calls),0);assert.equal(receipts(sqlite).length,1);assert.equal(receipts(sqlite)[0].state,"cancelled");
});
test("deadline expiry during provider GET never sends; further cron cannot replay",async t=>{
  const {env,sqlite}=await setup(t);const realNow=Date.now.bind(Date);let offset=0;
  Date.now=()=>realNow()+offset;t.after(()=>{Date.now=realNow;});
  const calls=stub(t,{onRead:()=>{offset=21000;return Response.json({data:[subscription]});}});
  assert.equal((await run(env)).sent,0);assert.equal(sendCount(calls),0);assert.equal(receipts(sqlite).length,1);
  assert.equal((await run(env,now+22000)).sent,0);assert.equal(sendCount(calls),0);
});
test("one cron considers at most three due timers and shared 50 second timer gap",async t=>{
  const {env,sqlite}=await setup(t,{timers:[0,1,2,3,4].map(priority=>mkTimer({id:`timer-${priority}`,priority}))});const calls=stub(t);
  const result=await run(env);assert.equal(result.considered,3);assert.equal(result.sent,1);assert.equal(sendCount(calls),1);assert.ok(result.remaining);
  assert.equal((await run(env)).sent,0);assert.equal(sendCount(calls),1);
});

test("ten colliding schedules receive bounded fair turns across cron scans, even with repeated skipped receipts and another tenant",async t=>{
 const timers=Array.from({length:10},(_,priority)=>mkTimer({id:`fair-${priority}`,priority,rotation:{mode:"sequential",items:[{id:"same",kind:"text",value:`Turn ${priority}`}]}}));
 const {env,sqlite}=await setup(t,{timers,second:true,otherTimer:mkTimer({id:"fair-9",priority:9,rotation:{mode:"sequential",items:[{id:"same",kind:"text",value:"Peer only"}]}})});
 const calls=stub(t,{
  subscriptionId:"both",
  onValidate:token=>Response.json(token==="OAuth operator_access"?operator:token==="OAuth tenant_access_b"?{...tenant,user_id:"101",login:"creator2"}:tenant),
  onRead:id=>Response.json({data:[id==="sub-1"?subscription:{...subscription,id:"sub-2",condition:{broadcaster_user_id:"101",user_id:"200"}}]})
 });
 for(let tick=0;tick<10;tick++){
  const at=now+tick*60000;
  // Repeated same-tick scans can consume every collision, but those skipped
  // rows do not gain a successful turn or advance the rotation. Re-read all
  // scheduling history from the persisted receipts for each new invocation.
  const first=await run({...env},at);assert.equal(first.sent,1,JSON.stringify(first));assert.equal(first.considered,3);
  for(let i=0;i<4;i++){const again=await run({...env},at);assert.equal(again.sent,0);assert.ok(again.considered<=3);}
  if(tick===0||tick===5)assert.equal((await run({...env},at,"site-other")).sent,1);
 }
 const attempted=calls.filter(c=>c.kind==="send").map(c=>[c.body.broadcaster_id,c.body.message]);
 assert.deepEqual(attempted.filter(([id])=>id==="100").map(([,msg])=>msg),Array.from({length:10},(_,i)=>`Turn ${9-i}`));
 assert.deepEqual(attempted.filter(([id])=>id==="101").map(([,msg])=>msg),["Peer only","Peer only"]);
 assert.equal(sqlite.prepare("SELECT count(*) AS n FROM twitch_managed_chatbot_timer_receipts WHERE site_id=? AND state='sent'").get(SITE).n,10);
 assert.equal(sqlite.prepare("SELECT count(*) AS n FROM twitch_managed_chatbot_timer_receipts WHERE site_id=? AND state='skipped' AND reason='shared-timer-spacing'").get(SITE).n,90);
 const covered=sqlite.prepare("SELECT timer_id,last_success_ms FROM twitch_managed_chatbot_timer_states WHERE site_id=?").all(SITE);
 assert.equal(covered.length,10);assert.ok(covered.every(row=>row.last_success_ms!==null));
 assert.equal(sqlite.prepare("SELECT count(*) AS n FROM twitch_managed_chatbot_timer_states WHERE site_id='site-other'").get().n,1);
});

test("persistently ineligible high-priority timers consume a turn instead of starving eligible low-priority timers",async t=>{
 const busy=Array.from({length:5},(_,i)=>mkTimer({id:`quiet-${i}`,priority:100-i,quietHours:{startMinute:0,endMinute:60}}));
 const active=mkTimer({id:"eligible",priority:0,rotation:{mode:"sequential",items:[{id:"same",kind:"text",value:"Eligible"}]}});
 const {env,sqlite}=await setup(t,{timers:[...busy,active]}),calls=stub(t);
 const first=await run(env);assert.equal(first.considered,3);assert.equal(first.sent,0);assert.deepEqual(calls,[]);
 const second=await run(env,now+60000);assert.equal(second.considered,3);assert.equal(second.sent,1);assert.deepEqual(messages(calls),["Eligible"]);
 assert.equal(sqlite.prepare("SELECT count(*) n FROM twitch_managed_chatbot_timer_receipts WHERE reason='quiet-hours'").get().n,5);
 const sent=sqlite.prepare("SELECT timer_id,scheduled_at_ms FROM twitch_managed_chatbot_timer_receipts WHERE state='sent'").get();
 assert.equal(sent.timer_id,"eligible");assert.equal(sent.scheduled_at_ms,now+60000,"never catch up an old occurrence");
});

test("0060 recovered connection requires separate current command and timer release before one scheduled send",async t=>{
 const {env,sqlite}=await setup(t),calls=stub(t);
 sqlite.exec("UPDATE site_twitch_connections SET access_token_expires_at='2030-01-01T03:00:00Z' WHERE site_id='site-default'");
 assert.equal((await run(env,now)).sent,0);assert.deepEqual(calls,[]);
 assert.equal((await recoverManagedBotRegistration(env,SITE,now+100)).code,"recovered");assert.equal(sendCount(calls),0);
 assert.equal((await run(env,now+200)).sent,0);
 assert.equal((await activateManagedCommands(env,SITE,1,2,now+300)).active,true);
 assert.equal((await run(env,now+400)).sent,0);
 const a=await activateManagedTimers(env,SITE,1,3,1,now+500);assert.equal(a.active,true,JSON.stringify(a));assert.equal(sendCount(calls),0);
 assert.equal((await run(env,now+60000)).sent,1);assert.deepEqual(messages(calls),["Szia!"]);assert.equal(receipts(sqlite)[0].state,"sent");
 assert.equal((await run(env,now+60000)).sent,0);assert.equal(sendCount(calls),1);noPrivateRows(sqlite);
});

function timerStreamReader(t,db,{sample=()=>({live:true,gameId:"123"}),clock=()=>now,broadcasters=["100"]}={}){
 const calls=[],original=creatorLiveReader.read;
 const reader=createCreatorLiveReader({now:clock,fetchImpl:async(url,input)=>{
  const u=new URL(url);calls.push(u.pathname);assert.equal(input.redirect,"manual");
  // This includes the app-token request. No read can precede the durable claim.
  assert.ok(receipts(db).some(r=>r.state==="reserved"));
  if(u.hostname==="id.twitch.tv")return Response.json({access_token:"stream-app-token",expires_in:3600,token_type:"bearer"});
  assert.equal(u.pathname,"/helix/streams");const broadcaster=u.searchParams.get("user_id");assert.ok(broadcasters.includes(broadcaster));assert.equal(input.headers.Authorization,"Bearer stream-app-token");
  const current=sample(broadcaster);if(current.unavailable)return new Response("private failure",{status:503});
  return Response.json({data:current.live?[{user_id:current.wrongBroadcaster?"999":broadcaster,type:"live",game_id:current.gameId,game_name:"Fortnite",title:current.title,viewer_count:4,started_at:new Date(clock()-5400000).toISOString()}]:[]});
 }});
 creatorLiveReader.read=reader.read;t.after(()=>{creatorLiveReader.read=original;});return calls;
}
const ev=(db,type,{site=SITE,broadcaster="100",when=now,event={}}={})=>db.prepare("INSERT INTO twitch_eventsub_events VALUES(?,?,?,?,?,?)").run(site,broadcaster,type,JSON.stringify(event),new Date(when).toISOString(),new Date(when).toISOString());

test("managed live category timer reserves before stream reads and sends one exact contextual message",async t=>{
 const timer=mkTimer({livePolicy:"live-only",gameIds:["123"],rotation:{mode:"sequential",items:[{id:"a",kind:"text",value:"{{stream.game}} · {{stream.uptime}} · {{stream.uptime_human}} · {{stream.uptime_human_en}}"}]}});
 const {env,sqlite}=await setup(t,{timers:[timer]}),live=timerStreamReader(t,sqlite),calls=stub(t);
 ev(sqlite,"stream.offline",{site:"site-other"});ev(sqlite,"channel.update",{broadcaster:"999",event:{category_id:"456"}});
 assert.equal((await run(env)).sent,1);assert.deepEqual(messages(calls),["Fortnite · 5400 · 1 óra 30 perc · 1 hour 30 minutes"]);assert.deepEqual(live,["/oauth2/token","/helix/streams"]);
 assert.equal(receipts(sqlite)[0].state,"sent");assert.doesNotMatch(JSON.stringify(receipts(sqlite)),/Fortnite|stream-app-token|5400/);
 assert.equal((await run(env)).sent,0);assert.equal(sendCount(calls),1);assert.equal(live.length,2);
});
for(const [label,config,sample,evidence,expected] of [
 ["offline without signed proof",{livePolicy:"offline-only"},{live:false},null,0],
 ["signed offline proof",{livePolicy:"offline-only"},{live:false},"offline",1],
 ["signed offline from another site",{livePolicy:"offline-only"},{live:false},"foreign",0],
 ["newer signed online transition",{livePolicy:"offline-only"},{live:false},"contradiction",0],
 ["live game mismatch",{gameIds:["123"]},{live:true,gameId:"999"},null,0],
 ["live required while not listed",{livePolicy:"live-only"},{live:false},null,0],
 ["foreign broadcaster",{livePolicy:"live-only"},{live:true,wrongBroadcaster:true,gameId:"123"},null,0],
 ["provider unavailable",{livePolicy:"live-only"},{unavailable:true},null,0],
]){
 test("managed timer stream policy: "+label,async t=>{
  const {env,sqlite}=await setup(t,{timers:[mkTimer(config)]}),live=timerStreamReader(t,sqlite,{sample:()=>sample}),calls=stub(t);
  if(evidence)ev(sqlite,"stream.offline",{site:evidence==="foreign"?"site-other":SITE,when:now-1000});
  if(evidence==="contradiction")ev(sqlite,"stream.online",{when:now});
  assert.equal((await run(env)).sent,expected);assert.equal(sendCount(calls),expected);assert.equal(receipts(sqlite)[0].state,expected?"sent":"cancelled");assert.deepEqual(live,["/oauth2/token","/helix/streams"]);
  assert.equal((await run(env)).sent,0);assert.equal(receipts(sqlite).length,1);assert.equal(sendCount(calls),expected);
 });
}
for(const [type,config,sample,event] of [
 ["channel.update",{gameIds:["123"]},{live:true,gameId:"123"},{category_id:"456"}],
 ["stream.offline",{livePolicy:"live-only"},{live:true,gameId:"123"},{}],
 ["stream.online",{livePolicy:"offline-only"},{live:false},{}],
]){
 test("signed "+type+" during final timer claim prevents chat POST",async t=>{
  const f=await setup(t,{timers:[mkTimer(config)]}),live=timerStreamReader(t,f.sqlite,{sample:()=>sample}),calls=stub(t),db=f.env.DB;
  if(config.livePolicy==="offline-only")ev(f.sqlite,"stream.offline",{when:now-1000});
  f.env.DB={...db,prepare(sql){if(sql.includes("UPDATE twitch_managed_chatbot_timer_receipts SET state='sending'")&&sql.includes("twitch_eventsub_events"))ev(f.sqlite,type,{when:now+1,event});return db.prepare(sql);}};
  assert.equal((await run(f.env)).sent,0);assert.equal(receipts(f.sqlite)[0].state,"cancelled");assert.equal(sendCount(calls),0);assert.equal(live.length,2);
 });
}
test("a missed live condition consumes only that occurrence and never advances rotation",async t=>{
 let clock=now,gameId="456";const f=await setup(t,{timers:[mkTimer({gameIds:["123"]})]}),live=timerStreamReader(t,f.sqlite,{clock:()=>clock,sample:()=>({live:true,gameId})}),calls=stub(t);
 assert.equal((await run(f.env,clock)).sent,0);assert.equal(receipts(f.sqlite)[0].state,"cancelled");assert.equal(f.sqlite.prepare("SELECT rotation_json FROM twitch_managed_chatbot_timer_states").get().rotation_json,null);
 assert.equal((await run(f.env,clock)).sent,0);clock+=60000;gameId="123";
 assert.equal((await run(f.env,clock)).sent,1);assert.deepEqual(messages(calls),["Szia!"]);assert.equal(receipts(f.sqlite).length,2);assert.equal(live.filter(x=>x==="/helix/streams").length,2);
});
test("stream proof aging during the final timer SQL claim blocks send despite a durable reservation",async t=>{
 const f=await setup(t,{timers:[mkTimer({livePolicy:"live-only"})]}),calls=stub(t),live=timerStreamReader(t,f.sqlite,{clock:()=>now-27000}),db=f.env.DB;
 const realNow=Date.now.bind(Date);let offset=0;Date.now=()=>realNow()+offset;t.after(()=>{Date.now=realNow;});
 f.env.DB={...db,prepare(sql){const stmt=db.prepare(sql);if(!sql.includes("UPDATE twitch_managed_chatbot_timer_receipts SET state='sending'"))return stmt;return {...stmt,bind(...args){const bound=stmt.bind(...args);return {...bound,run:async()=>{const r=await bound.run();offset=4000;return r;}};}};}};
 assert.equal((await run(f.env)).sent,0);assert.equal(offset,4000);assert.deepEqual(live,["/oauth2/token","/helix/streams"]);assert.equal(receipts(f.sqlite)[0].state,"cancelled");assert.equal(sendCount(calls),0);
});

test("managed timer rotates a verified command reference with ordinary text, without a synthetic command event",async t=>{
 const timer=mkTimer({rotation:{mode:"sequential",items:[{id:"reference",kind:"command",value:"hello-id"},{id:"text",kind:"text",value:"Literal notice"}]}});
 const {env,sqlite}=await setup(t,{timers:[timer],commands:[{id:"hello-id",trigger:"hello",template:"Reusable verified answer"}]}),calls=stub(t);
 const results=await Promise.all([run(env),run(env),run(env)]);
 assert.equal(results.reduce((sum,r)=>sum+r.sent,0),1);
 assert.deepEqual(messages(calls),["Reusable verified answer"]);
 assert.equal((await run(env,now+60000)).sent,1);assert.deepEqual(messages(calls),["Reusable verified answer","Literal notice"]);
 assert.equal((await run(env,now+120000)).sent,1);assert.deepEqual(messages(calls),["Reusable verified answer","Literal notice","Reusable verified answer"]);
 assert.equal(sqlite.prepare("SELECT count(*) n FROM twitch_managed_chatbot_command_receipts").get().n,0);
 assert.doesNotMatch(JSON.stringify(receipts(sqlite)),/Reusable verified answer|Literal notice/);
 noPrivateRows(sqlite);
});
test("live command reference uses fresh category and stream evidence only after reservation",async t=>{
 const timer=mkTimer({livePolicy:"live-only",gameIds:["123"],rotation:{mode:"sequential",items:[{id:"reference",kind:"command",value:"current-game"}]}});
 const {env,sqlite}=await setup(t,{timers:[timer],commands:[{id:"current-game",trigger:"game",availability:"live",template:"Playing {{stream.game}} for {{stream.uptime_human}}"}]});
 const live=timerStreamReader(t,sqlite),calls=stub(t);
 assert.equal((await run(env)).sent,1);assert.deepEqual(messages(calls),["Playing Fortnite for 1 óra 30 perc"]);assert.deepEqual(live,["/oauth2/token","/helix/streams"]);
 assert.equal(receipts(sqlite)[0].state,"sent");
 assert.equal(sqlite.prepare("SELECT count(*) n FROM twitch_managed_chatbot_command_receipts").get().n,0);
});
test("durable decoder rejects unsupported command reference even if snapshot was restored out of band",async t=>{
 const timer=mkTimer({rotation:{mode:"sequential",items:[{id:"reference",kind:"command",value:"hello-id"}]}});
 const {env,sqlite}=await setup(t,{timers:[timer],commands:[{id:"hello-id",trigger:"hello",template:"Moderators only",roles:{anyOf:["moderator"]}}]}),calls=stub(t);
 assert.equal((await run(env)).sent,0);assert.equal(calls.length,0);assert.equal(receipts(sqlite).length,0);
});

test("managed scheduled timer keeps activation and rotation through verified operator refresh",async t=>{
 const {env,sqlite}=await setup(t);const calls=stub(t,{onValidate:token=>Response.json(token.startsWith("OAuth operator_access")?operator:tenant)});
 assert.equal((await run(env)).sent,1);assert.deepEqual(messages(calls),["Szia!"]);
 const store=createManagedBotOperatorGrantStore(env.DB),before=await store.read();
 const active=sqlite.prepare("SELECT * FROM twitch_managed_chatbot_timer_activations").get();
 const when=Math.ceil((before.nextValidationDueAt-300000)/60000)*60000;
 const report=await maintainStoredManagedBotGrant({...env,TWITCH_MANAGED_BOT_MAINTENANCE_READY:"enabled"},store,async(url,init)=>{
   if(init.method==="POST"){assert.equal((await store.read()).status,"refreshing");return Response.json({access_token:"operator_access_rotated",refresh_token:"operator_refresh_rotated",expires_in:7200,scope:operator.scopes,token_type:"bearer"});}
   return init.headers.Authorization==="OAuth operator_access"?new Response("401",{status:401}):Response.json(operator);
 },when);
 assert.equal(report.code,"renewed");assert.equal(report.generation,before.generation);
 assert.deepEqual(sqlite.prepare("SELECT * FROM twitch_managed_chatbot_timer_activations").get(),active);
 assert.equal((await run(env,when+100)).sent,1);
 assert.deepEqual(messages(calls),["Szia!","Hello!"]);
 assert.equal(receipts(sqlite).length,2);assert.equal((await run(env,when+100)).sent,0);
 assert.ok(calls.some(c=>c.kind==="validate"&&c.token==="OAuth operator_access_rotated"));
 noPrivateRows(sqlite);
});


test("managed activity timer blocks provider reads until durable message and contributor thresholds pass",async t=>{
 const {env,sqlite}=await setup(t,{activity:true,timers:[mkTimer({activity:{windowSeconds:60,minMessages:2,minContributors:2}})]});
 const calls=stub(t),a=await readManagedCommandActivation(env.DB,SITE,now);
 // The first timer occurrence is at `now`, and the active revision was
 // activated one second before. Only its own fresh source events count.
 const record=async(id,userId,when)=>recordManagedTimerActivity(env,a,{verified:true,siteId:SITE,platform:"twitch",channelId:"100",sourceChannelId:null,userId,messageId:"msg-"+id,occurredAtMs:when,text:"discarded chat",displayName:"discarded user",badges:[]},"delivery-"+id,when);
 assert.equal(await record("one","300",now-500),true);
 assert.equal((await run(env)).sent,0);assert.deepEqual(calls,[]);
 assert.equal(receipts(sqlite)[0].reason,"insufficient-messages");
 const at=now+60000;
 assert.equal(await record("two","300",at-500),true);assert.equal(await record("three","301",at-450),true);
 const summary=await run(env,at);assert.equal(summary.sent,1,JSON.stringify(summary));
 assert.equal(sendCount(calls),1);assert.deepEqual(messages(calls),["Szia!"]);assert.equal(receipts(sqlite)[1].state,"sent");
 assert.equal((await run(env,at)).sent,0);assert.equal(sendCount(calls),1);
});

test("activity evidence removed before final SQL prevents all provider chat writes",async t=>{
 const {env,sqlite}=await setup(t,{activity:true,timers:[mkTimer({activity:{windowSeconds:60,minMessages:1,minContributors:1}})]});
 const a=await readManagedCommandActivation(env.DB,SITE,now);
 assert.equal(await recordManagedTimerActivity(env,a,{verified:true,siteId:SITE,platform:"twitch",channelId:"100",sourceChannelId:null,userId:"302",messageId:"message-one",occurredAtMs:now-500,text:"discarded",displayName:"discarded",badges:[]},"delivery-one",now-500),true);
 const calls=stub(t,{onRead:()=>{sqlite.exec("DELETE FROM twitch_managed_chatbot_timer_activity_v2");return Response.json({data:[subscription]});}});
 assert.equal((await run(env)).sent,0);assert.equal(sendCount(calls),0);assert.equal(receipts(sqlite)[0].state,"cancelled");
});


test("managed activity and live category policy combine within D1 parameter bound",async t=>{
 const {env,sqlite}=await setup(t,{activity:true,timers:[mkTimer({livePolicy:"live-only",gameIds:["123"],activity:{windowSeconds:60,minMessages:1,minContributors:1},rotation:{mode:"sequential",items:[{id:"a",kind:"text",value:"{{stream.game}}"}]}})]});
 const a=await readManagedCommandActivation(env.DB,SITE,now);
 assert.equal(await recordManagedTimerActivity(env,a,{verified:true,siteId:SITE,platform:"twitch",channelId:"100",sourceChannelId:null,userId:"302",messageId:"message-one",occurredAtMs:now-500,text:"discarded",displayName:"discarded",badges:[]},"delivery-one",now-500),true);
 const live=timerStreamReader(t,sqlite),calls=stub(t);
 const result=await run(env);assert.equal(result.sent,1,JSON.stringify(result));assert.deepEqual(messages(calls),["Fortnite"]);assert.equal(live.length,2);
});

test("two active tenant timers with colliding IDs send only to their own channel; archive and global provider throttle fail closed",async t=>{
 const {env,sqlite}=await setup(t,{second:true});
 // Each independently registered tenant's grants are provider verified;
 // test-time validation identifies exactly the requested site's connection.
 let sendStatus=200;
 const calls=stub(t,{
  subscriptionId:"both",
  onValidate:token=>Response.json(token==="OAuth operator_access"?operator:token==="OAuth tenant_access_b"?{...tenant,user_id:"101",login:"creator2"}:tenant),
  onRead:id=>Response.json({data:[id==="sub-1"?subscription:{...subscription,id:"sub-2",condition:{broadcaster_user_id:"101",user_id:"200"}}]}),
  onSend:()=>sendStatus===429?new Response(null,{status:429}):Response.json({data:[{is_sent:true,message_id:"sent-message",drop_reason:null}]})
 });
 assert.equal((await run(env)).sent,1);
 assert.equal((await run(env,now,"site-other")).sent,1);
 assert.deepEqual(calls.filter(c=>c.kind==="send").map(({body})=>[body.broadcaster_id,body.message]),[["100","Szia!"],["101","Other site only!"]]);
 const markers=sqlite.prepare("SELECT site_id,timer_id FROM twitch_managed_chatbot_timer_states ORDER BY site_id").all();
 assert.deepEqual(markers.map(r=>[r.site_id,r.timer_id]),[["site-default","welcome"],["site-other","welcome"]]);
 sendStatus=429;
 assert.equal((await run(env,now+60000)).failed,1);
 sendStatus=200;
 assert.equal((await run(env,now+61000,"site-other")).sent,0);
 const skipped=sqlite.prepare("SELECT state,reason FROM twitch_managed_chatbot_timer_receipts WHERE site_id='site-other' ORDER BY reserved_at_ms DESC LIMIT 1").get();
 assert.equal(skipped.state,"skipped");assert.equal(skipped.reason,"rate-limited");
 const before=calls.length;
 sqlite.exec("UPDATE sites SET status='archived' WHERE id='site-other'");
 assert.equal((await run(env,now+180000,"site-other")).considered,0);assert.equal(calls.length,before);
 assert.equal((await run(env,now+180000,"invalid/tenant")).considered,0);
});

test("timer admin APIs bind sessions to the owning active tenant and recheck membership at mutation CAS",async t=>{
 const {env,sqlite}=await setup(t,{second:true});
 sqlite.exec(`CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
  INSERT INTO users VALUES('a','a@test','A','admin',1),('b','b@test','B','viewer',1);
  CREATE TABLE sessions(user_id TEXT,token_hash TEXT,expires_at TEXT);
  CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,role TEXT,status TEXT);
  INSERT INTO site_memberships VALUES('a','site-default','admin','active'),('b','site-other','admin','active');`);
 const a=generateTenantSessionToken(),b=generateTenantSessionToken(),path=MANAGED_TIMER_RUNTIME_ADMIN_PATH;
 for(const [token,user,site,url] of [[a,"a",SITE,"https://example.test"],[b,"b","site-other","https://other.test"]]){
  sqlite.prepare("INSERT INTO sessions VALUES(?,?,?)").run(user,await hashTenantSessionToken(token,site,new Request(url+path)),"2999-01-01T00:00:00Z");
 }
 const oldNow=Date.now;Date.now=()=>now;t.after(()=>Date.now=oldNow);
 const call=(token,origin,site,action)=>managedBotTimerRuntimeRoute(new Request(origin+path,{
  method:action?"POST":"GET",headers:{Cookie:"sanci9517_session="+token,Origin:origin,"Content-Type":"application/json"},...(action?{body:JSON.stringify(action)}:{})
 }),env,site);
 for(const [token,origin,site] of [[a,"https://example.test",SITE],[b,"https://other.test","site-other"]]){
  const r=await call(token,origin,site);assert.equal(r.status,200);assert.equal((await r.json()).active,true);
 }
 const pause={confirm:true,action:"pause",expectedTimerActivationVersion:1};
 assert.equal((await call(a,"https://other.test","site-other",pause)).status,401);
 let result=await call(b,"https://other.test","site-other",pause);assert.equal(result.status,200);assert.equal((await result.json()).paused,true);
 assert.equal((await readManagedTimerStatus(env,SITE,now)).active,true);
 const calls=stub(t,{
  subscriptionId:"sub-2",
  onValidate:token=>Response.json(token==="OAuth operator_access"?operator:{...tenant,user_id:"101",login:"creator2"}),
  onRead:()=>{
   sqlite.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-other'");
   return Response.json({data:[{...subscription,id:"sub-2",condition:{broadcaster_user_id:"101",user_id:"200"}}]});
  }
 });
 const activate={confirm:true,action:"activate",expectedDraftRevision:1,expectedCommandActivationVersion:1,expectedTimerActivationVersion:2};
 result=await call(b,"https://other.test","site-other",activate);assert.equal(result.status,403);
 // Revoked actor receives no timer or release fields, even neutral placeholders.
 assert.deepEqual(await result.json(),{code:"authorization_changed"});
 assert.equal(calls.filter(c=>c.kind==="read").length,1);
 assert.equal(sqlite.prepare("SELECT timer_activation_version FROM twitch_managed_chatbot_timer_activations WHERE site_id='site-other'").get().timer_activation_version,2);
 assert.equal((await call(b,"https://other.test","site-other")).status,403);
 assert.equal((await call(a,"https://example.test",SITE)).status,200);
});

test("timer activity thresholds use only the correct tenant's hashed evidence even for colliding viewer/message IDs",async t=>{
 const activityPolicy={windowSeconds:60,minMessages:1,minContributors:1};
 const {env,sqlite}=await setup(t,{second:true,activity:true,timers:[mkTimer({activity:activityPolicy})],otherTimer:mkTimer({activity:activityPolicy})});
 const a=await readManagedCommandActivation(env.DB,SITE,now-500),b=await readManagedCommandActivation(env.DB,"site-other",now-500);
 assert.ok(a);assert.ok(b);
 const ea={verified:true,siteId:SITE,platform:"twitch",channelId:"100",sourceChannelId:null,userId:"300",messageId:"same",occurredAtMs:now-500,text:"discarded",displayName:"discarded",badges:[]};
 const eb={...ea,siteId:"site-other",channelId:"101"};
 assert.equal(await recordManagedTimerActivity(env,a,ea,"same-delivery",now-500),true);
 assert.equal(await recordManagedTimerActivity(env,a,eb,"same-delivery",now-500),false);
 const calls=stub(t,{
  subscriptionId:"both",
  onValidate:token=>Response.json(token==="OAuth operator_access"?operator:token==="OAuth tenant_access_b"?{...tenant,user_id:"101",login:"creator2"}:tenant),
  onRead:id=>Response.json({data:[id==="sub-1"?subscription:{...subscription,id:"sub-2",condition:{broadcaster_user_id:"101",user_id:"200"}}]})
 });
 assert.equal((await run(env,now,"site-other")).sent,0);assert.equal(calls.length,0);
 assert.equal((await run(env,now,SITE)).sent,1);
 assert.equal(await recordManagedTimerActivity(env,b,eb,"same-delivery",now-500),true);
 const rows=sqlite.prepare("SELECT site_id,message_hash,delivery_hash,contributor_hash FROM twitch_managed_chatbot_timer_activity_v2 ORDER BY site_id").all();
 assert.equal(rows.length,2);
 for(const key of ["message_hash","delivery_hash","contributor_hash"])assert.notEqual(rows[0][key],rows[1][key]);
 const expiry=sqlite.prepare("SELECT expires_at_ms FROM twitch_managed_chatbot_timer_activity_v2 WHERE site_id=?").get(SITE).expires_at_ms;
 assert.equal(await purgeManagedTimerActivity(env.DB,SITE,expiry),1);
 assert.equal(sqlite.prepare("SELECT count(*) n FROM twitch_managed_chatbot_timer_activity_v2 WHERE site_id='site-other'").get().n,1);
});

test("timer release and pause recheck the initiating session, not a second session belonging to the same admin",async t=>{
 const {env,sqlite}=await setup(t,{second:true});
 sqlite.exec(`CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
  INSERT INTO users VALUES('a','a@test','A','admin',1),('b','b@test','B','viewer',1);
  CREATE TABLE sessions(user_id TEXT,token_hash TEXT,expires_at TEXT);
  CREATE TABLE site_memberships(user_id TEXT,site_id TEXT,role TEXT,status TEXT);
  INSERT INTO site_memberships VALUES('a','site-default','admin','active'),('b','site-other','admin','active');`);
 const path=MANAGED_TIMER_RUNTIME_ADMIN_PATH,siteA=SITE,siteB="site-other",originA="https://example.test",originB="https://other.test";
 const a=generateTenantSessionToken(),b1=generateTenantSessionToken(),b2=generateTenantSessionToken(),b3=generateTenantSessionToken(),b4=generateTenantSessionToken();
 const hashes=new Map();
 for(const [token,user,site,origin] of [[a,"a",siteA,originA],[b1,"b",siteB,originB],[b2,"b",siteB,originB],[b3,"b",siteB,originB],[b4,"b",siteB,originB]]){
  const hash=await hashTenantSessionToken(token,site,new Request(origin+path));
  hashes.set(token,hash);sqlite.prepare("INSERT INTO sessions VALUES(?,?,?)").run(user,hash,"2999-01-01T00:00:00Z");
 }
 const oldNow=Date.now;Date.now=()=>now;t.after(()=>Date.now=oldNow);
 const call=(token,origin,site,action)=>managedBotTimerRuntimeRoute(new Request(origin+path,{
  method:action?"POST":"GET",headers:{Cookie:"sanci9517_session="+token,Origin:origin,"Content-Type":"application/json"},...(action?{body:JSON.stringify(action)}:{})
 }),env,site);
 const pause1={confirm:true,action:"pause",expectedTimerActivationVersion:1},activate2={confirm:true,action:"activate",expectedDraftRevision:1,expectedCommandActivationVersion:1,expectedTimerActivationVersion:2},pause3={confirm:true,action:"pause",expectedTimerActivationVersion:3};
 const row=site=>sqlite.prepare("SELECT timer_activation_version,paused FROM twitch_managed_chatbot_timer_activations WHERE site_id=?").get(site);
 // Both tenant timers use version 1 and the same logical timer ID. A copied
 // session, another user's hash, or missing actor cannot mutate either.
 assert.equal((await call(a,originB,siteB,pause1)).status,401);
 assert.equal((await call(b1,originA,siteA,pause1)).status,401);
 assert.equal((await pauseManagedTimers(env,siteB,1,now)).code,"authorization_changed");
 assert.equal((await pauseManagedTimers(env,siteB,1,now,{userId:"b",sessionHash:hashes.get(a)})).code,"authorization_changed");
 assert.equal((await call(b1,originB,siteB,pause1)).status,200);
 assert.equal(row(siteB).timer_activation_version,2);assert.equal(row(siteA).timer_activation_version,1);
 assert.equal((await activateManagedTimers(env,siteB,1,1,2,now)).code,"authorization_changed");
 let mutation="logout";
 const calls=stub(t,{
  subscriptionId:"sub-2",
  onValidate:token=>Response.json(token==="OAuth operator_access"?operator:{...tenant,user_id:"101",login:"creator2"}),
  onRead:()=>{
   if(mutation==="logout")sqlite.prepare("DELETE FROM sessions WHERE token_hash=?").run(hashes.get(b1));
   if(mutation==="expire")sqlite.prepare("UPDATE sessions SET expires_at=? WHERE token_hash=?").run(new Date(now).toISOString(),hashes.get(b2));
   return Response.json({data:[{...subscription,id:"sub-2",condition:{broadcaster_user_id:"101",user_id:"200"}}]});
  }
 });
 const denied=async(token,action)=>{
  const response=await call(token,originB,siteB,action);
  assert.equal(response.status,403);assert.deepEqual(await response.json(),{code:"authorization_changed"});
 };
 // Provider reconciliation leaves the old paused release intact after
 // either deletion or expiry of ONLY the initiating browser's session.
 await denied(b1,activate2);assert.equal(row(siteB).timer_activation_version,2);
 mutation="expire";await denied(b2,activate2);assert.equal(row(siteB).timer_activation_version,2);
 mutation="none";assert.equal((await call(b3,originB,siteB,activate2)).status,200);
 assert.equal(row(siteB).timer_activation_version,3);assert.equal(row(siteB).paused,0);
 assert.equal(calls.filter(c=>c.kind==="read").length,3);
 // After the complete active timer state read, an expired initiating
 // cookie or revoked role must suppress the timer IDs and last outcomes.
 const originalDB=env.DB;
 const hookStateRead=effect=>{env.DB={...originalDB,prepare(sql){const stmt=originalDB.prepare(sql);if(!sql.includes("FROM twitch_managed_chatbot_timer_states s"))return stmt;
  return {...stmt,bind(...args){const bound=stmt.bind(...args);return {...bound,all:async()=>{const result=await bound.all();effect();return result;}};}};
 }}};
 hookStateRead(()=>sqlite.prepare("UPDATE sessions SET expires_at=? WHERE token_hash=?").run(new Date(now).toISOString(),hashes.get(b3)));
 let get=await call(b3,originB,siteB);assert.equal(get.status,403);assert.equal(await get.text(),"");env.DB=originalDB;
 assert.equal((await call(b4,originB,siteB)).status,200);assert.equal((await call(a,originA,siteA)).status,200);
 sqlite.prepare("UPDATE sessions SET expires_at='2999-01-01T00:00:00Z' WHERE token_hash=?").run(hashes.get(b3));
 hookStateRead(()=>sqlite.exec("UPDATE site_memberships SET status='revoked' WHERE site_id='site-other'"));
 get=await call(b3,originB,siteB);assert.equal(get.status,403);assert.equal(await get.text(),"");env.DB=originalDB;
 sqlite.exec("UPDATE site_memberships SET status='active' WHERE site_id='site-other'");
 assert.equal((await call(b4,originB,siteB)).status,200);
 // Logout immediately before execution of the atomic pause UPDATE. The
 // active membership and b4 session deliberately remain unchanged.
 const db=env.DB;
 env.DB={...db,prepare(sql){
  if(sql.includes("UPDATE twitch_managed_chatbot_timer_activations SET paused=1"))sqlite.prepare("DELETE FROM sessions WHERE token_hash=?").run(hashes.get(b3));
  return db.prepare(sql);
 }};
 await denied(b3,pause3);env.DB=db;
 assert.equal(row(siteB).timer_activation_version,3);assert.equal(row(siteB).paused,0);
 assert.equal((await call(b4,originB,siteB,pause3)).status,200);
 assert.equal(row(siteB).timer_activation_version,4);assert.equal(row(siteB).paused,1);
 assert.equal(row(siteA).timer_activation_version,1);assert.equal(row(siteA).paused,0);
 assert.equal(sqlite.prepare("SELECT status FROM site_memberships WHERE site_id=?").get(siteB).status,"active");
});

const tenantVariables="{{channel.name}} | {{site.url}} | {{schedule.next}}";
const tenantVariableTimer=(template=tenantVariables,extra={})=>mkTimer({rotation:{mode:"sequential",items:[{id:"a",kind:"text",value:template}]},...extra});
const addSchedule=(sqlite,site,title,start="2030-01-02T18:00:00+01:00",id="colliding-schedule")=>sqlite.prepare("INSERT INTO schedule_items VALUES(?,?,?,'twitch',?,'scheduled')").run(id,site,title,start);
test("two independent tenant timers resolve current local domain, channel and colliding schedules, never the shared ingress",async t=>{
 const {env,sqlite}=await setup(t,{second:true,timers:[tenantVariableTimer()],otherTimer:tenantVariableTimer()});
 addSchedule(sqlite,SITE,"Első csatorna");addSchedule(sqlite,"site-other","Második csatorna");
 const calls=stub(t,{subscriptionId:"both",onValidate:token=>Response.json(token==="OAuth operator_access"?operator:token==="OAuth tenant_access_b"?{...tenant,user_id:"101",login:"creator2"}:tenant),onRead:id=>Response.json({data:[id==="sub-1"?subscription:{...subscription,id:"sub-2",condition:{broadcaster_user_id:"101",user_id:"200"}}]})});
 assert.equal((await run(env)).sent,1);
 assert.equal((await run(env,now,"site-other")).sent,1);
 const sent=calls.filter(c=>c.kind==="send");
 assert.equal(sent[0].body.broadcaster_id,"100");assert.equal(sent[1].body.broadcaster_id,"101");
 assert.equal(sent[0].body.message,"creator | https://example.test/ | 2030. 01. 02. 18:00 (Budapest) · Első csatorna");
 assert.equal(sent[1].body.message,"creator2 | https://other.test/ | 2030. 01. 02. 18:00 (Budapest) · Második csatorna");
 assert.equal(sent[0].body.for_source_only,true);assert.equal(sent[1].body.for_source_only,true);
 assert.doesNotMatch(JSON.stringify(receipts(sqlite)),/Első csatorna|Második csatorna|https:\/\/other.test/);
 assert.equal(sqlite.prepare("SELECT count(*) n FROM twitch_managed_chatbot_command_receipts").get().n,0);
 noPrivateRows(sqlite);
});
for(const [kind,mutation] of [
 ["site reassignment",f=>f.sqlite.exec("UPDATE site_domains SET site_id='site-other' WHERE hostname='example.test'")],
 ["deployment binding drift",f=>f.env.SITE_HOST_BINDINGS=JSON.stringify({"example.test":"site-other","other.test":"site-other"})],
 ["login rename",f=>f.sqlite.exec("UPDATE site_twitch_connections SET broadcaster_login='renamed' WHERE site_id='site-default'")],
 ["login validation drift",f=>f.sqlite.exec("UPDATE site_twitch_connections SET last_validated_at='2000-01-01T00:00:00.000Z' WHERE site_id='site-default'")],
 ["schedule edit",f=>f.sqlite.exec("UPDATE schedule_items SET title='Changed' WHERE site_id='site-default'")],
 ["earlier schedule insertion",f=>addSchedule(f.sqlite,SITE,"Earlier","2030-01-01T18:00:00+01:00","earlier-schedule")],
 ["schedule cancellation",f=>f.sqlite.exec("UPDATE schedule_items SET status='cancelled' WHERE site_id='site-default'")],
]){
 test("tenant timer final claim fails closed: "+kind,async t=>{
  const f=await setup(t,{second:true,timers:[tenantVariableTimer()],otherTimer:tenantVariableTimer()}),calls=stub(t),db=f.env.DB;
  addSchedule(f.sqlite,SITE,"Original");addSchedule(f.sqlite,"site-other","Other");
  let raced=false;
  f.env.DB={...db,prepare(sql){const stmt=db.prepare(sql);if(!sql.includes("UPDATE twitch_managed_chatbot_timer_receipts SET state='sending'"))return stmt;return {...stmt,bind(...args){const bound=stmt.bind(...args);return {...bound,run:async()=>{mutation(f);raced=true;return bound.run();}};}};}};
  assert.equal((await run(f.env)).sent,0);assert.equal(raced,true);assert.equal(sendCount(calls),0);
  assert.equal(receipts(f.sqlite)[0].state,"cancelled");
  assert.equal((await run(f.env)).sent,0);
 });
}
test("tenant context resolves no schedule; stale near-lease login or near-start schedule fail closed",async t=>{
 const f=await setup(t,{timers:[tenantVariableTimer()]}),calls=stub(t);
 assert.equal((await run(f.env)).sent,1);
 assert.match(messages(calls)[0],/Nincs meghirdetett Twitch-adás\.$/);
 addSchedule(f.sqlite,SITE,"Too close",new Date(now+65000).toISOString());
 assert.equal((await run(f.env,now+60000)).sent,0);
 assert.equal(receipts(f.sqlite)[1].state,"cancelled");
 f.sqlite.prepare("UPDATE site_twitch_connections SET last_validated_at=? WHERE site_id=?").run(new Date(now+120000-3600000+10000).toISOString(),SITE);
 assert.equal((await run(f.env,now+120000)).sent,0);
 assert.equal(receipts(f.sqlite)[2].state,"cancelled");
 assert.equal(sendCount(calls),1);
});
test("mixed tenant context, stream, category and activity timer claim respects the D1 bind cap",async t=>{
 const f=await setup(t,{activity:true,timers:[tenantVariableTimer(tenantVariables+" | {{stream.game}} {{stream.uptime_human}}",{gameIds:["123"],livePolicy:"live-only",activity:{windowSeconds:60,minMessages:1,minContributors:1}})]});
 const a=await readManagedCommandActivation(f.env.DB,SITE,now-500);
 assert.ok(a);
 assert.equal(await recordManagedTimerActivity(f.env,a,{verified:true,siteId:SITE,platform:"twitch",channelId:"100",sourceChannelId:null,userId:"300",messageId:"activity-1",occurredAtMs:now-500,text:"discarded",displayName:"discarded",badges:[]},"delivery-1",now-500),true);
 addSchedule(f.sqlite,SITE,"Next");
 const live=timerStreamReader(t,f.sqlite),calls=stub(t);
 assert.equal((await run(f.env)).sent,1);
 assert.match(messages(calls)[0],/creator \| https:\/\/example.test\/.*Fortnite 1 óra 30 perc$/);
 assert.deepEqual(live,["/oauth2/token","/helix/streams"]);
});

test("mixed tenant context, stream, category, exact title and activity timer claim respects the D1 bind cap",async t=>{
 const f=await setup(t,{activity:true,timers:[tenantVariableTimer(tenantVariables+" | {{stream.game}} {{stream.uptime_human}}",{gameIds:["123"],titleEquals:"Kaland",livePolicy:"live-only",activity:{windowSeconds:60,minMessages:1,minContributors:1}})]});
 const a=await readManagedCommandActivation(f.env.DB,SITE,now-500);
 assert.ok(a);
 assert.equal(await recordManagedTimerActivity(f.env,a,{verified:true,siteId:SITE,platform:"twitch",channelId:"100",sourceChannelId:null,userId:"300",messageId:"activity-1",occurredAtMs:now-500,text:"discarded",displayName:"discarded",badges:[]},"delivery-1",now-500),true);
 addSchedule(f.sqlite,SITE,"Next");
 const live=timerStreamReader(t,f.sqlite,{sample:()=>({live:true,gameId:"123",title:"Kaland"})}),calls=stub(t);
 assert.equal((await run(f.env)).sent,1);
 assert.match(messages(calls)[0],/creator \| https:\/\/example.test\/.*Fortnite 1 óra 30 perc$/);
 assert.deepEqual(live,["/oauth2/token","/helix/streams"]);
});

test("managed timer reads only the referenced local dependency; unavailable domain cannot fall back to another tenant's shared ingress",async t=>{
 const f=await setup(t,{second:true,timers:[tenantVariableTimer("{{site.url}}")],otherTimer:tenantVariableTimer("{{site.url}}")});
 const calls=stub(t,{subscriptionId:"both",onValidate:token=>Response.json(token==="OAuth operator_access"?operator:token==="OAuth tenant_access_b"?{...tenant,user_id:"101",login:"creator2"}:tenant),onRead:id=>Response.json({data:[id==="sub-1"?subscription:{...subscription,id:"sub-2",condition:{broadcaster_user_id:"101",user_id:"200"}}]})});
 assert.equal((await run(f.env)).sent,1);
 assert.deepEqual(messages(calls),["https://example.test/"]);
 assert.ok(!f.reads.some(sql=>sql.includes("schedule_items")||sql.includes("SELECT broadcaster_login,last_validated_at")));
 f.sqlite.exec("UPDATE site_domains SET status='pending' WHERE site_id='site-other'");
 assert.equal((await run(f.env,now,"site-other")).sent,0);
 assert.equal(sendCount(calls),1);
 assert.equal(f.sqlite.prepare("SELECT state FROM twitch_managed_chatbot_timer_receipts WHERE site_id='site-other'").get().state,"cancelled");
});
test("managed timer command reference with tenant-owned variables renders only current data and keeps no command receipt",async t=>{
 const timer=mkTimer({rotation:{mode:"sequential",items:[{id:"a",kind:"command",value:"notice"}]}});
 const f=await setup(t,{timers:[timer],commands:[{id:"notice",trigger:"notice",template:tenantVariables}]}),calls=stub(t);
 addSchedule(f.sqlite,SITE,"Következő");
 assert.equal((await run(f.env)).sent,1);assert.match(messages(calls)[0],/creator \| https:\/\/example.test\/.*Következő$/);
 assert.equal(f.sqlite.prepare("SELECT count(*) n FROM twitch_managed_chatbot_command_receipts").get().n,0);
 // A bounded 101-row candidate set must not deliver a misleading chosen item.
 for(let i=0;i<100;i++)addSchedule(f.sqlite,SITE,"Another event","2030-01-03T18:00:00+01:00","other-"+i);
 assert.equal((await run(f.env,now+60000)).sent,0);assert.equal(sendCount(calls),1);
});

for(const [label,sample,expected] of [
 ["exact",{live:true,title:" Exact title "},1],["trimmed",{live:true,title:"Exact title"},0],["lowercase",{live:true,title:" exact title "},0],
 ["absent",{live:true},0],["malformed",{live:true,title:123},0],["not listed",{live:false,title:" Exact title "},0],["foreign",{live:true,title:" Exact title ",wrongBroadcaster:true},0]
])test("managed exact title: "+label,async t=>{
 const f=await setup(t,{timers:[mkTimer({titleEquals:" Exact title "})]}),live=timerStreamReader(t,f.sqlite,{sample:()=>sample}),calls=stub(t);
 assert.equal((await run(f.env)).sent,expected);assert.equal(sendCount(calls),expected);assert.deepEqual(live,["/oauth2/token","/helix/streams"]);assert.equal(receipts(f.sqlite)[0].state,expected?"sent":"cancelled");
 if(!expected)assert.equal(f.sqlite.prepare("SELECT rotation_json FROM twitch_managed_chatbot_timer_states").get().rotation_json,null);
 assert.equal((await run(f.env)).sent,0);assert.equal(receipts(f.sqlite).length,1);assert.doesNotMatch(JSON.stringify(receipts(f.sqlite)),/Exact title/);
});
for(const [label,event,when] of [["changed",{title:"different"},now+1],["missing",{},now],["delayed",{title:"different"},now-5000]])test("managed exact title final D1 contradicts "+label+" signed event",async t=>{
 const f=await setup(t,{timers:[mkTimer({titleEquals:"Exact title"})]}),live=timerStreamReader(t,f.sqlite,{sample:()=>({live:true,title:"Exact title"})}),calls=stub(t),db=f.env.DB;
 f.env.DB={...db,prepare(sql){if(sql.includes("UPDATE twitch_managed_chatbot_timer_receipts SET state='sending'")&&sql.includes("$.title"))f.sqlite.prepare("INSERT INTO twitch_eventsub_events VALUES(?,?,?,?,?,?)").run(SITE,'100','channel.update',JSON.stringify(event),new Date(when).toISOString(),new Date(now+1).toISOString());return db.prepare(sql);}};
 assert.equal((await run(f.env)).sent,0);assert.equal(receipts(f.sqlite)[0].state,"cancelled");assert.equal(sendCount(calls),0);assert.equal(live.length,2);
});
test("managed timer exact titles isolate two tenants with colliding IDs, same raw title and unrelated signed updates",async t=>{
 const f=await setup(t,{second:true,timers:[mkTimer({titleEquals:"A title"})],otherTimer:mkTimer({titleEquals:"B title",rotation:{mode:"sequential",items:[{id:"a",kind:"text",value:"B only"}]}})});
 const live=timerStreamReader(t,f.sqlite,{broadcasters:["100","101"],sample:broadcaster=>({live:true,title:broadcaster==="100"?"A title":"B title"})});
 const calls=stub(t,{subscriptionId:"both",onValidate:token=>Response.json(token==="OAuth operator_access"?operator:token==="OAuth tenant_access_b"?{...tenant,user_id:"101",login:"creator2"}:tenant),onRead:id=>Response.json({data:[id==="sub-1"?subscription:{...subscription,id:"sub-2",condition:{broadcaster_user_id:"101",user_id:"200"}}]})});
 ev(f.sqlite,"channel.update",{site:"site-other",broadcaster:"100",event:{title:"Different"}});ev(f.sqlite,"channel.update",{site:SITE,broadcaster:"101",event:{title:"Different"}});ev(f.sqlite,"channel.update",{site:"site-other",broadcaster:"101",event:{title:"B title"}});
 assert.equal((await run(f.env)).sent,1);assert.equal((await run(f.env,now,"site-other")).sent,1);assert.deepEqual(messages(calls),["Szia!","B only"]);
 assert.deepEqual(live,["/oauth2/token","/helix/streams","/helix/streams"]);assert.equal(f.sqlite.prepare("SELECT COUNT(*) AS n FROM twitch_managed_chatbot_timer_receipts WHERE state='sent'").get().n,2);
});
