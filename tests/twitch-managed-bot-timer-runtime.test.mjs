import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {encryptTwitchToken} from "../src/core/twitch-crypto.ts";
import {prepareInitialManagedBotGrant} from "../src/core/twitch-managed-bot-renewal.ts";
import {compileDraft,emptyDraft} from "../src/core/chatbot-workspace.ts";
import {runDueManagedChatbotTimers} from "../src/core/twitch-managed-bot-timer-runtime.ts";
import {readCurrentManagedRegistration} from "../src/core/twitch-managed-bot-registration-store.ts";
import {recoverManagedBotRegistration} from "../src/core/twitch-managed-bot-registration-service.ts";
import {activateManagedCommands} from "../src/core/twitch-managed-bot-command-activation.ts";
import {activateManagedTimers} from "../src/core/twitch-managed-bot-timer-store.ts";

const migration=n=>readFileSync(new URL("../scripts/pending/"+n+".sql",import.meta.url),"utf8");
const migrations=["0054_twitch_managed_bot_registration","0055_twitch_managed_bot_operator_grant","0057_twitch_managed_bot_registration_correlation","0058_twitch_managed_chatbot_commands","0059_twitch_managed_chatbot_timers","0060_twitch_managed_registration_recovery"].map(migration);
const SITE="site-default";
const now=Date.parse("2030-01-01T00:00:00Z");
const callback="https://example.test/api/integrations/twitch/chatbot/webhook",root="test_managed_webhook_root_secret_1234567890";
const attemptId="a".repeat(32),activatedAt=now-1000,baseTime=now-5000;
const operator={client_id:"client",user_id:"200",login:"managedbot",scopes:["user:read:chat","user:write:chat","user:bot"],expires_in:7200};
const tenant={client_id:"client",user_id:"100",login:"creator",scopes:["channel:bot"],expires_in:7200};
const subscription={id:"sub-1",status:"enabled",type:"channel.chat.message",version:"1",condition:{broadcaster_user_id:"100",user_id:"200"},transport:{method:"webhook",callback}};
let seedCounter=0;
const mkTimer=(overrides={})=>({id:"welcome",revision:1,enabled:true,timezone:"UTC",schedule:{kind:"interval",anchorAt:now,intervalSeconds:60},rotation:{mode:"sequential",items:[{id:"a",kind:"text",value:"Szia!"},{id:"b",kind:"text",value:"Hello!"}]},...overrides});
async function setup(t,{active=true,timers=[mkTimer()]}={}){
  const sqlite=new DatabaseSync(":memory:");sqlite.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);INSERT INTO sites VALUES('site-default','Creator','active'),('site-other','Other','active');
    CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
    CREATE TABLE schedule_items(id TEXT,site_id TEXT,title TEXT,platform TEXT,starts_at TEXT,status TEXT);
    CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT NOT NULL UNIQUE REFERENCES sites(id),broadcaster_id TEXT NOT NULL,status TEXT NOT NULL,scopes_json TEXT NOT NULL,access_token_ciphertext TEXT NOT NULL,access_token_iv TEXT NOT NULL,refresh_token_ciphertext TEXT NOT NULL,refresh_token_iv TEXT NOT NULL,access_token_expires_at TEXT NOT NULL,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT);
    CREATE TABLE bot_connections(site_id TEXT PRIMARY KEY,status TEXT NOT NULL);
    CREATE TABLE chatbot_subscriptions(site_id TEXT PRIMARY KEY,status TEXT NOT NULL);
    CREATE TABLE chatbot_configs(site_id TEXT PRIMARY KEY,draft_revision INTEGER,draft_json TEXT,active_revision INTEGER,active_json TEXT,paused INTEGER,updated_at INTEGER);`);
  t.after(()=>sqlite.close());
  const reads=[],writes=[];
  const DB={prepare(sql){
    const stmt=sqlite.prepare(sql),query=args=>({first:async()=>{reads.push(sql);return stmt.get(...args)??null;},all:async()=>{reads.push(sql);return {success:true,results:stmt.all(...args)};},runSync:()=>{writes.push(sql);return {success:true,meta:{changes:Number(stmt.run(...args).changes)}};},run:async()=>{writes.push(sql);return {success:true,meta:{changes:Number(stmt.run(...args).changes)}};}});
    return {...query([]),bind:(...args)=>query(args)};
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
  const initial=await prepareInitialManagedBotGrant(env,"operator_access","operator_refresh",async()=>Response.json(operator),baseTime);
  assert.equal(initial.code,"prepared");const r=initial.row;
  sqlite.prepare("INSERT INTO twitch_managed_bot_operator_grant VALUES(1,?,?,?,?,?,?,?,?,?,?)").run(r.generation,r.revision,r.status,r.clientId,r.botUserId,r.verifiedAt,r.expiresAt,r.nextValidationDueAt,r.ciphertext,r.iv);
  const generation=sqlite.prepare("SELECT generation FROM twitch_managed_channel_generations WHERE site_id='site-default'").get().generation;
  sqlite.prepare("INSERT INTO twitch_managed_bot_registrations(attempt_id,site_id,channel_connection_id,channel_user_id,channel_generation,operator_generation,bot_user_id,client_id,callback,version,state,created_at_ms,expires_at_ms,updated_at_ms,subscription_id) VALUES(?,?,?,?,?,?,?,?,?,1,'reserved',?,?,?,NULL)").run(attemptId,"site-default","connection-a","100",generation,"1","200","client",callback,baseTime,baseTime+120000,baseTime);
  sqlite.prepare("UPDATE twitch_managed_bot_registrations SET version=2,state='submitted',updated_at_ms=? WHERE attempt_id=?").run(baseTime+1,attemptId);
  sqlite.prepare("INSERT INTO twitch_managed_registration_challenge_proofs VALUES(?,?,?,?,?,?,?)").run(attemptId,"site-default","sub-1","challenge-delivery",2,baseTime+2,baseTime+2);
  sqlite.prepare("UPDATE twitch_managed_bot_registrations SET version=3,state='pending_verification',subscription_id='sub-1',updated_at_ms=? WHERE attempt_id=?").run(baseTime+3,attemptId);
  sqlite.prepare("UPDATE twitch_managed_bot_registrations SET version=4,state='verified',updated_at_ms=? WHERE attempt_id=?").run(baseTime+4,attemptId);
  const compiled=compileDraft({...emptyDraft,timers},{siteId:SITE,channelId:"100",botUserId:"200"},1);
  assert.equal(compiled.ok,true);
  sqlite.prepare("INSERT INTO chatbot_configs VALUES(?,1,?,NULL,NULL,1,?)").run("site-default",JSON.stringify(compiled.draft),baseTime);
  if(active)sqlite.prepare("INSERT INTO twitch_managed_chatbot_command_activations(site_id,attempt_id,subscription_id,registration_version,activation_version,draft_revision,channel_connection_id,channel_user_id,channel_generation,operator_generation,bot_user_id,client_id,callback,compiled_commands_json,paused,activated_at_ms,updated_at_ms) VALUES(?,?,?,4,1,1,?,?,?,?,?,?,?, ?,0,?,?)").run("site-default",attemptId,"sub-1","connection-a","100",generation,"1","200","client",callback,JSON.stringify(compiled.commands),activatedAt,activatedAt);
  const registration=(await readCurrentManagedRegistration(DB,"site-default")).record;
  if(active)sqlite.prepare(`INSERT INTO twitch_managed_chatbot_timer_activations(site_id,command_activation_version,timer_activation_version,draft_revision,attempt_id,channel_user_id,timers_json,paused,activated_at_ms,updated_at_ms) VALUES(?,1,1,1,?,?,?,0,?,?)`)
    .run(SITE,attemptId,"100",JSON.stringify(compiled.draft.timers.map(timer=>({...timer,channelId:"100"}))),activatedAt,activatedAt);
  return {sqlite,env,registration,reads,writes};
}
function stub(t,{onValidate=token=>Response.json(token==="OAuth operator_access"?operator:tenant),onRead=()=>Response.json({data:[subscription]}),onSend=()=>Response.json({data:[{is_sent:true,message_id:"sent-message",drop_reason:null}]})}={}){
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
      assert.equal(method,"GET");assert.equal(target.searchParams.get("subscription_id"),"sub-1");calls.push({kind:"read"});return onRead();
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
