import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {encryptTwitchToken} from "../src/core/twitch-crypto.ts";
import {createManagedBotOperatorGrantStore} from "../src/core/twitch-managed-bot-operator-store.ts";
import {prepareInitialManagedBotGrant,prepareReplacementManagedBotGrant,maintainStoredManagedBotGrant} from "../src/core/twitch-managed-bot-renewal.ts";
import {serializeManagedCommandConfig} from "../src/core/twitch-managed-bot-keyword-replies.ts";
import {compileDraft,emptyDraft} from "../src/core/chatbot-workspace.ts";
import {prepareManagedBotCommandNotification} from "../src/core/twitch-managed-bot-command-runtime.ts";
import {readCurrentManagedRegistration} from "../src/core/twitch-managed-bot-registration-store.ts";
import {recoverManagedBotRegistration} from "../src/core/twitch-managed-bot-registration-service.ts";
import {activateManagedCommands,pauseManagedCommands} from "../src/core/twitch-managed-bot-command-activation.ts";
import {deriveManagedTwitchEventSubSecret} from "../src/core/twitch-managed-bot-eventsub-correlation.ts";
import {creatorLiveReader,createCreatorLiveReader} from "../src/core/creator-live.ts";
const migration=n=>readFileSync(new URL("../scripts/pending/"+n+".sql",import.meta.url),"utf8");
const migrations=["0054_twitch_managed_bot_registration","0055_twitch_managed_bot_operator_grant","0057_twitch_managed_bot_registration_correlation","0058_twitch_managed_chatbot_commands","0060_twitch_managed_registration_recovery","0061_twitch_managed_registration_paired_recovery","0067_twitch_managed_registration_reconnect_recovery","0069_twitch_managed_operator_same_epoch_refresh"].map(migration);
const now=Date.parse("2030-01-01T00:00:00Z");
const callback="https://example.test/api/integrations/twitch/chatbot/webhook",root="test_managed_webhook_root_secret_1234567890";
const attemptId="a".repeat(32),activatedAt=now-1000,baseTime=now-5000;
const operator={client_id:"client",user_id:"200",login:"managedbot",scopes:["user:read:chat","user:write:chat","user:bot"],expires_in:7200};
const tenant={client_id:"client",user_id:"100",login:"creator",scopes:["channel:bot"],expires_in:7200};
const subscription={id:"sub-1",status:"enabled",type:"channel.chat.message",version:"1",condition:{broadcaster_user_id:"100",user_id:"200"},transport:{method:"webhook",callback}};
let seedCounter=0;
async function setup({active=true,command={},moderation=emptyDraft.moderation,timers=[]}={}){
  const sqlite=new DatabaseSync(":memory:");sqlite.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);INSERT INTO sites VALUES('site-default','Creator','active'),('site-other','Other','active');
    CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
    CREATE TABLE schedule_items(id TEXT,site_id TEXT,title TEXT,platform TEXT,starts_at TEXT,status TEXT);
    CREATE TABLE twitch_eventsub_events(site_id TEXT,broadcaster_id TEXT,event_type TEXT,event_json TEXT,received_at TEXT,occurred_at TEXT);
    CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT NOT NULL UNIQUE REFERENCES sites(id),broadcaster_id TEXT NOT NULL,status TEXT NOT NULL,scopes_json TEXT NOT NULL,access_token_ciphertext TEXT NOT NULL,access_token_iv TEXT NOT NULL,refresh_token_ciphertext TEXT NOT NULL,refresh_token_iv TEXT NOT NULL,access_token_expires_at TEXT NOT NULL,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT);
    CREATE TABLE bot_connections(site_id TEXT PRIMARY KEY,status TEXT NOT NULL);
    CREATE TABLE chatbot_subscriptions(site_id TEXT PRIMARY KEY,status TEXT NOT NULL);
    CREATE TABLE chatbot_configs(site_id TEXT PRIMARY KEY,draft_revision INTEGER,draft_json TEXT,active_revision INTEGER,active_json TEXT,paused INTEGER,updated_at INTEGER);`);
  const moderationSQL=migration("0044_chatbot_automation");sqlite.exec(moderationSQL.slice(moderationSQL.indexOf("CREATE TABLE IF NOT EXISTS chatbot_moderation_events"),moderationSQL.indexOf("CREATE TABLE IF NOT EXISTS chatbot_flow_runs")));
  const reads=[],writes=[];
  const DB={prepare(sql){
    const stmt=sqlite.prepare(sql),query=args=>({first:async()=>{(/\bRETURNING\b/i.test(sql)?writes:reads).push(sql);return stmt.get(...args)??null;},all:async()=>({results:stmt.all(...args)}),run:async()=>{writes.push(sql);return {success:true,meta:{changes:Number(stmt.run(...args).changes)}};}});
    return {...query([]),bind:(...args)=>query(args)};
  }};
  const env={DB,TWITCH_CLIENT_ID:"client",TWITCH_CLIENT_SECRET:"runtime_secret_"+(++seedCounter),TWITCH_TOKEN_ENCRYPTION_KEY:"tenant_encryption_key",TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY:"operator_separate_encryption_key_1234",TWITCH_MANAGED_BOT_ENABLED:"enabled",TWITCH_MANAGED_BOT_SCHEMA_READY:"enabled",TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE:"d1",TWITCH_MANAGED_BOT_REGISTRATION_READY:"enabled",TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL:callback,TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET:root,TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY:"enabled",TWITCH_MANAGED_BOT_USER_ID:"200"};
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
  const compiled=compileDraft({...emptyDraft,moderation,timers,commands:[{id:"greet",trigger:"hello",aliases:["hi"],template:"Hello {{user.display_name}} {{args[0]}}",replyMode:"reply",...command}]},{siteId:"site-default",channelId:"100",botUserId:"200"},1);
  assert.equal(compiled.ok,true);
  sqlite.prepare("INSERT INTO chatbot_configs VALUES(?,1,?,NULL,NULL,1,?)").run("site-default",JSON.stringify(compiled.draft),baseTime);
  if(active)sqlite.prepare("INSERT INTO twitch_managed_chatbot_command_activations(site_id,attempt_id,subscription_id,registration_version,activation_version,draft_revision,channel_connection_id,channel_user_id,channel_generation,operator_generation,bot_user_id,client_id,callback,compiled_commands_json,paused,activated_at_ms,updated_at_ms) VALUES(?,?,?,4,1,1,?,?,?,?,?,?,?, ?,0,?,?)").run("site-default",attemptId,"sub-1","connection-a","100",generation,"1","200","client",callback,serializeManagedCommandConfig(compiled.commands,[],compiled.moderation.rules.some(r=>r.enabled)?compiled.moderation:null),activatedAt,activatedAt);
  const registration=(await readCurrentManagedRegistration(DB,"site-default")).record;
  return {sqlite,env,registration,reads,writes};
}
async function request(registration,{messageId="msg-a",deliveryId="delivery-a",text="!hello world",userId="300",displayName="Viewer",login="viewer",when=now,sourceChannelId,callbackUrl=callback,sub=registration.subscriptionId,secretOverride,badges=[]}={}){
  const secret=secretOverride??await deriveManagedTwitchEventSubSecret(root,registration),timestamp=new Date(when).toISOString();
  const body=JSON.stringify({subscription:{...subscription,id:sub,condition:{broadcaster_user_id:registration.channelUserId,user_id:registration.botUserId}},event:{broadcaster_user_id:registration.channelUserId,chatter_user_id:userId,chatter_user_name:displayName,chatter_user_login:login,message_id:messageId,message:{text},badges:badges.map(set_id=>({set_id,id:"1",info:""})),...(sourceChannelId===undefined?{}:{source_broadcaster_user_id:sourceChannelId})}});
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const sig=Buffer.from(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(deliveryId+timestamp+body))).toString("hex");
  return new Request(callbackUrl,{method:"POST",headers:{"Twitch-Eventsub-Message-Id":deliveryId,"Twitch-Eventsub-Message-Timestamp":timestamp,"Twitch-Eventsub-Message-Signature":"sha256="+sig,"Twitch-Eventsub-Message-Type":"notification","Twitch-Eventsub-Subscription-Type":"channel.chat.message","Twitch-Eventsub-Subscription-Version":"1"},body});
}
function stub(t,{onRead=()=>Response.json({data:[subscription]}),onSend=()=>Response.json({data:[{is_sent:true,message_id:"sent-message",drop_reason:null}]})}={}){
  const calls=[],old=globalThis.fetch;
  globalThis.fetch=async(url,input)=>{
    const target=new URL(url),method=input.method;assert.equal(input.redirect,"manual");assert.ok(input.signal);
    if(target.origin==="https://id.twitch.tv"&&target.pathname==="/oauth2/validate"){
      const token=input.headers.Authorization;calls.push({kind:"validate",token});assert.equal(method,"GET");return Response.json(token.startsWith("OAuth operator_access")?operator:token==="OAuth tenant_other"?{...tenant,user_id:"101",login:"other"}:tenant);
    }
    if(target.origin==="https://id.twitch.tv"&&target.pathname==="/oauth2/token"){
      calls.push({kind:"app-token"});assert.equal(method,"POST");return Response.json({access_token:"app_access",expires_in:7200,token_type:"bearer"});
    }
    assert.equal(target.origin,"https://api.twitch.tv");assert.equal(input.headers.Authorization,"Bearer app_access");
    if(target.pathname==="/helix/eventsub/subscriptions"){
      assert.equal(method,"GET");const id=target.searchParams.get("subscription_id");assert.ok(["sub-1","sub-2"].includes(id));calls.push({kind:"read"});return onRead(id);
    }
    assert.equal(target.pathname,"/helix/chat/messages");assert.equal(method,"POST");
    const body=JSON.parse(input.body);calls.push({kind:"send",body});return onSend(body);
  };
  t.after(()=>{globalThis.fetch=old;});return calls;
}
const receipts=sqlite=>sqlite.prepare("SELECT * FROM twitch_managed_chatbot_command_receipts ORDER BY message_id").all();
const sendCount=calls=>calls.filter(c=>c.kind==="send").length;
test("gates off zero I/O; invalid HMAC cannot be authenticated inactive",async t=>{
  const {env,registration,reads,writes}=await setup({active:false});const calls=stub(t);
  const baselineReads=reads.length;
  assert.equal((await prepareManagedBotCommandNotification({...env,TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY:undefined},"site-default",await request(registration),now)).code,"disabled");
  assert.equal(reads.length,baselineReads);assert.deepEqual(writes,[]);
  assert.equal((await prepareManagedBotCommandNotification(env,"site-default",await request(registration,{secretOverride:"wrong-secret"}),now)).code,"invalid");
  assert.equal((await prepareManagedBotCommandNotification(env,"site-default",await request(registration),now)).code,"inactive");
  assert.equal((await prepareManagedBotCommandNotification(env,"site-other",await request(registration),now)).code,"disabled");
  assert.deepEqual(calls,[]);assert.deepEqual(writes,[]);
});
test("managed timer activity accepts signed unique local chat only; commands remain independent of activity storage",async t=>{
  const timer={id:"activity",revision:1,enabled:true,timezone:"UTC",schedule:{kind:"interval",anchorAt:now,intervalSeconds:60},rotation:{mode:"sequential",items:[{id:"a",kind:"text",value:"Activity timer"}]},activity:{windowSeconds:300,minMessages:1,minContributors:1}};
  const {env,registration,sqlite}=await setup({timers:[timer]});t.after(()=>sqlite.close());
  const calls=stub(t);
  sqlite.exec(migration("0059_twitch_managed_chatbot_timers"));sqlite.exec(migration("0064_twitch_managed_chatbot_timer_activity_v2"));
  const normalized=JSON.parse(sqlite.prepare("SELECT draft_json FROM chatbot_configs WHERE site_id='site-default'").get().draft_json).timers;
  sqlite.prepare(`INSERT INTO twitch_managed_chatbot_timer_activations(site_id,command_activation_version,timer_activation_version,draft_revision,attempt_id,channel_user_id,timers_json,paused,activated_at_ms,updated_at_ms) VALUES('site-default',1,1,1,?,'100',?,0,?,?)`).run(attemptId,JSON.stringify(normalized.map(x=>({...x,channelId:"100"}))),activatedAt,activatedAt);
  env.TWITCH_MANAGED_BOT_TIMER_SCHEMA_READY="enabled";env.TWITCH_MANAGED_BOT_TIMER_RUNTIME_READY="enabled";
  const count=()=>sqlite.prepare("SELECT count(*) AS n FROM twitch_managed_chatbot_timer_activity_v2").get().n;
  const notify=async options=>prepareManagedBotCommandNotification(env,"site-default",await request(registration,options),now);
  assert.equal((await notify({text:"Ordinary chat",messageId:"before-gate"})).code,"ignored");assert.equal(count(),0);
  env.TWITCH_MANAGED_BOT_TIMER_ACTIVITY_SCHEMA_READY="enabled";
  for(const [options,code] of [[{secretOverride:"wrong-secret"},"invalid"],[{userId:"200"},"ignored"],[{sourceChannelId:"999"},"ignored"],[{when:activatedAt-1},"ignored"]]){assert.equal((await notify(options)).code,code);assert.equal(count(),0);}
  assert.equal((await notify({text:"Ordinary chat",messageId:"private-message",deliveryId:"private-delivery",userId:"987654321"})).code,"ignored");assert.equal(count(),1);
  assert.equal((await notify({text:"Ordinary chat",messageId:"private-message",deliveryId:"another-id",userId:"987654321"})).code,"ignored");assert.equal(count(),1);
  assert.equal((await notify({text:"Ordinary chat",messageId:"another-message",deliveryId:"private-delivery",userId:"987654321"})).code,"ignored");assert.equal(count(),1);
  assert.doesNotMatch(JSON.stringify(sqlite.prepare("SELECT * FROM twitch_managed_chatbot_timer_activity_v2").all()),/private-message|private-delivery|987654321|Ordinary chat/);
  assert.deepEqual(calls,[]);
  sqlite.exec("DROP TABLE twitch_managed_chatbot_timer_activity_v2");
  const reply=await notify({messageId:"command-message",deliveryId:"command-delivery"});assert.equal(reply.code,"reserved");assert.deepEqual(calls,[]);
});
test("signed exact command reserves before ACK, then one app-token send, no private table writes",async t=>{
  const {env,registration,sqlite,writes}=await setup();
  const calls=stub(t,{onSend:body=>{
    assert.equal(receipts(sqlite)[0].state,"sending");
    assert.deepEqual(body,{broadcaster_id:"100",sender_id:"200",message:"Hello Viewer world",for_source_only:true,reply_parent_message_id:"msg-a"});
    return Response.json({data:[{is_sent:true,message_id:"sent-message",drop_reason:null}]});
  }});
  const result=await prepareManagedBotCommandNotification(env,"site-default",await request(registration),now);
  assert.equal(result.code,"reserved");assert.deepEqual(calls,[]);assert.equal(receipts(sqlite)[0].state,"reserved");
  assert.deepEqual(Object.keys(result).sort(),["code","dispatch"]);
  await result.dispatch();await result.dispatch();
  assert.equal(sendCount(calls),1);assert.equal(receipts(sqlite)[0].state,"sent");
  assert.doesNotMatch(JSON.stringify(receipts(sqlite)),/Hello|world|Viewer|app_access|tenant_access/);
  assert.ok(writes.every(sql=>sql.includes("twitch_managed_chatbot_command_receipts")));
});
test("signature, binding, bot-self, shared chat, older activation and unsupported input never reserve or send",async t=>{
  const {env,registration,sqlite}=await setup();const calls=stub(t);
  for(const [options,code] of [[{sub:"other-sub"},"invalid"],[{callbackUrl:"https://other.invalid/api/integrations/twitch/chatbot/webhook"},"invalid"],[{secretOverride:"wrong-secret"},"invalid"],[{userId:"200"},"ignored"],[{sourceChannelId:"999"},"ignored"],[{when:activatedAt-1},"ignored"],[{text:"not a command"},"ignored"],[{text:"!unknown"},"ignored"]]){
    assert.equal((await prepareManagedBotCommandNotification(env,"site-default",await request(registration,options),now)).code,code);
  }
  assert.equal(receipts(sqlite).length,0);assert.deepEqual(calls,[]);
});
test("duplicate message or delivery cannot reserve twice across concurrent admissions",async t=>{
  const {env,registration,sqlite}=await setup();const calls=stub(t);
  const a=await request(registration),b=await request(registration,{deliveryId:"delivery-b"});
  const results=await Promise.all([prepareManagedBotCommandNotification(env,"site-default",a,now),prepareManagedBotCommandNotification(env,"site-default",b,now)]);
  assert.equal(results.filter(r=>r.code==="reserved").length,1);assert.equal(receipts(sqlite).length,1);
  const original=receipts(sqlite)[0].delivery_id;
  assert.equal((await prepareManagedBotCommandNotification(env,"site-default",await request(registration,{messageId:"different",deliveryId:original}),now)).code,"duplicate_or_capped");
  await results.find(r=>r.code==="reserved").dispatch();
  assert.equal(sendCount(calls),1);
});
test("live-shaped padded delivery ID reserves and sends once, with exact HMAC and durable retry exclusion",async t=>{
  const {env,registration,sqlite}=await setup();const calls=stub(t);
  const deliveryId="Ab_-".repeat(10)+"AAA=";
  const a=await prepareManagedBotCommandNotification(env,"site-default",await request(registration,{deliveryId}),now);
  assert.equal(a.code,"reserved");
  assert.match(receipts(sqlite)[0].delivery_id,/^twitch-opaque-v1-[0-9a-f]{64}$/);
  const retry=await prepareManagedBotCommandNotification(env,"site-default",await request(registration,{deliveryId,messageId:"another-id"}),now);
  assert.equal(retry.code,"duplicate_or_capped");
  await a.dispatch();assert.equal(receipts(sqlite)[0].state,"sent");assert.equal(sendCount(calls),1);
});
test("post-ACK activation or generation drift cancels before send",async t=>{
  const {env,registration,sqlite}=await setup();const calls=stub(t,{onRead:()=>{
    sqlite.exec("UPDATE twitch_managed_chatbot_command_activations SET paused=1,activation_version=2,updated_at_ms="+(now+1000));return Response.json({data:[subscription]});
  }});
  const admitted=await prepareManagedBotCommandNotification(env,"site-default",await request(registration),now);
  assert.equal(admitted.code,"reserved");await admitted.dispatch();
  assert.equal(sendCount(calls),0);assert.equal(receipts(sqlite)[0].state,"cancelled");
});
test("uncertain send is terminal, no retry on duplicate or repeated closure",async t=>{
  const {env,registration,sqlite}=await setup();const calls=stub(t,{onSend:()=>{throw Error("uncertain raw message");}});
  const admitted=await prepareManagedBotCommandNotification(env,"site-default",await request(registration),now);
  assert.equal(admitted.code,"reserved");await admitted.dispatch();await admitted.dispatch();
  assert.equal(receipts(sqlite)[0].state,"uncertain");
  assert.equal((await prepareManagedBotCommandNotification(env,"site-default",await request(registration,{deliveryId:"retry-delivery"}),now+1000)).code,"duplicate_or_capped");
  assert.equal(sendCount(calls),1);
});
for(const [providerCode,projectedCode] of [["followers_only_mode","followers_only_mode"],["private-provider-code","msg_rejected"]]){
  test("managed drop logs only the allowlisted code and is terminal: "+projectedCode,async t=>{
    const {env,registration,sqlite}=await setup();
    const calls=stub(t,{onSend:()=>Response.json({data:[{is_sent:false,drop_reason:{code:providerCode,message:"private-provider-response"}}]})});
    const warnings=[],oldWarn=console.warn;console.warn=(...args)=>warnings.push(args);
    t.after(()=>{console.warn=oldWarn;});
    const admitted=await prepareManagedBotCommandNotification(env,"site-default",await request(registration),now);
    assert.equal(admitted.code,"reserved");await admitted.dispatch();await admitted.dispatch();
    assert.equal(receipts(sqlite)[0].state,"dropped");assert.equal(sendCount(calls),1);
    assert.deepEqual(warnings,[["Managed chatbot send dropped: "+projectedCode]]);
    assert.equal((await prepareManagedBotCommandNotification(env,"site-default",await request(registration,{deliveryId:"retry-delivery"}),now+1000)).code,"duplicate_or_capped");
  });
}
test("missing args or unauthorized role does not consume durable budget",async t=>{
  const ordinary=await setup(),role=await setup({command:{roles:{anyOf:["moderator"],allOf:[],noneOf:[],ownerBypass:false}}}),calls=stub(t);
  assert.equal((await prepareManagedBotCommandNotification(ordinary.env,"site-default",await request(ordinary.registration,{text:"!hello"}),now)).code,"ignored");
  assert.equal((await prepareManagedBotCommandNotification(role.env,"site-default",await request(role.registration),now)).code,"ignored");
  assert.equal(receipts(ordinary.sqlite).length,0);assert.equal(receipts(role.sqlite).length,0);assert.deepEqual(calls,[]);
});
test("real webhook route ACKs signed reserved command before awaited provider effect",async t=>{
  const {env,registration,sqlite}=await setup();
  const originalNow=Date.now;Date.now=()=>now;t.after(()=>{Date.now=originalNow;});
  let unblock;const gate=new Promise(resolve=>{unblock=resolve;});
  const calls=stub(t,{onRead:async()=>{await gate;return Response.json({data:[subscription]});}});
  const {twitchChatbotWebhook}=await import("../src/routes/integrations/twitch-chatbot.ts");
  const pending=[],response=await twitchChatbotWebhook(await request(registration),env,"site-default",{waitUntil(promise){pending.push(promise);}});
  assert.equal(response.status,204);assert.equal(pending.length,1);assert.equal(receipts(sqlite)[0].state,"reserved");assert.equal(sendCount(calls),0);
  unblock();await Promise.all(pending);assert.equal(receipts(sqlite)[0].state,"sent");assert.equal(sendCount(calls),1);
  const duplicate=await twitchChatbotWebhook(await request(registration,{deliveryId:"retry"}),env,"site-default",{waitUntil(promise){pending.push(promise);}});
  assert.equal(duplicate.status,204);assert.equal(pending.length,1);assert.equal(sendCount(calls),1);
});

test("managed channel, site link and next schedule use only site-owned local data before ACK",async t=>{
  const {env,registration,sqlite}=await setup({command:{template:"{{channel.name}} · {{site.url}} · {{schedule.next}}"}});
  const add=sqlite.prepare("INSERT INTO schedule_items VALUES(?,?,?,?,?,?)");
  add.run("past","site-default","Past","twitch",new Date(now-60000).toISOString(),"scheduled");
  add.run("wrong-site","site-other","PRIVATE OTHER","twitch",new Date(now+10000).toISOString(),"scheduled");
  add.run("wrong-platform","site-default","Other platform","youtube",new Date(now+20000).toISOString(),"scheduled");
  add.run("scheduled","site-default","Fortnite","twitch",new Date(now+60000).toISOString(),"scheduled");
  const calls=stub(t);
  const a=await prepareManagedBotCommandNotification(env,"site-default",await request(registration),now);
  assert.equal(a.code,"reserved");assert.deepEqual(calls,[]);
  await a.dispatch();assert.equal(receipts(sqlite)[0].state,"sent");
  const sent=calls.find(c=>c.kind==="send").body;
  assert.match(sent.message,/^creator · https:\/\/example.test\/ · .*01:01.*Fortnite$/u);
  assert.doesNotMatch(sent.message,/PRIVATE|Other platform|Past/);
});
test("missing or stale managed channel/domain evidence never reserves quota",async t=>{
  const stale=await setup({command:{template:"{{channel.name}}"}});
  stale.sqlite.prepare("UPDATE site_twitch_connections SET last_validated_at=?").run(new Date(now-3600001).toISOString());
  const domain=await setup({command:{template:"{{site.url}}"}});
  domain.sqlite.exec("UPDATE site_domains SET site_id='site-other' WHERE hostname='example.test'");
  const calls=stub(t);
  for(const f of [stale,domain]){
    const a=await prepareManagedBotCommandNotification(f.env,"site-default",await request(f.registration),now);
    assert.equal(a.code,"ignored");assert.equal(receipts(f.sqlite).length,0);
  }
  assert.deepEqual(calls,[]);
});
test("managed context drift after ACK stops send without retry",async t=>{
  const {env,registration,sqlite}=await setup({command:{template:"{{site.url}}"}});
  const calls=stub(t,{onRead:()=>{
    sqlite.exec("UPDATE site_domains SET status='revoked' WHERE hostname='example.test'");
    return Response.json({data:[subscription]});
  }});
  const a=await prepareManagedBotCommandNotification(env,"site-default",await request(registration),now);
  assert.equal(a.code,"reserved");assert.deepEqual(calls,[]);
  await a.dispatch();assert.equal(sendCount(calls),0);assert.equal(receipts(sqlite)[0].state,"cancelled");
});

test("managed site link domain revocation during final receipt claim blocks the provider effect",async t=>{
  const f=await setup({command:{template:"{{site.url}}"}}),calls=stub(t),db=f.env.DB;
  f.env.DB={prepare(sql){
    if(sql.startsWith("UPDATE twitch_managed_chatbot_command_receipts SET state='sending'")&&sql.includes("site_domains"))f.sqlite.exec("UPDATE site_domains SET status='revoked' WHERE hostname='example.test'");
    return db.prepare(sql);
  }};
  const a=await prepareManagedBotCommandNotification(f.env,"site-default",await request(f.registration),now);
  assert.equal(a.code,"reserved");await a.dispatch();assert.equal(sendCount(calls),0);assert.equal(receipts(f.sqlite)[0].state,"cancelled");
});
test("managed command.count counts only prior confirmed sends, with no private outbox dependency",async t=>{
 const {env,registration,sqlite,reads}=await setup({command:{template:"Count: {{command.count}}",globalCooldownSeconds:0,userCooldownSeconds:0}});
 let outcome="sent";const calls=stub(t,{onSend:()=>outcome==="sent"?Response.json({data:[{is_sent:true,message_id:"sent-message",drop_reason:null}]}):Response.json({data:[{is_sent:false,message_id:"",drop_reason:{code:"followers_only_mode",message:"ignored"}}]})});
 const countRead=()=>reads.filter(sql=>sql.includes("SELECT count(*) AS total FROM (")).length;
 const first=await prepareManagedBotCommandNotification(env,"site-default",await request(registration),now);assert.equal(first.code,"reserved");assert.equal(calls.length,0);assert.equal(countRead(),0);await first.dispatch();assert.equal(countRead(),1);
 outcome="dropped";
 const second=await prepareManagedBotCommandNotification(env,"site-default",await request(registration,{messageId:"msg-b",deliveryId:"delivery-b",userId:"301",when:now+1000}),now+1000);assert.equal(second.code,"reserved");await second.dispatch();
 outcome="sent";
 const third=await prepareManagedBotCommandNotification(env,"site-default",await request(registration,{messageId:"msg-c",deliveryId:"delivery-c",userId:"302",when:now+2000}),now+2000);assert.equal(third.code,"reserved");await third.dispatch();
 assert.deepEqual(calls.filter(x=>x.kind==="send").map(x=>x.body.message),["Count: 0","Count: 1","Count: 1"]);assert.deepEqual(receipts(sqlite).map(r=>r.state),["sent","dropped","sent"]);assert.equal(countRead(),3);
});
test("managed command.count storage failure after ACK cancels rather than inventing a count or sending",async t=>{
 const {env,registration,sqlite}=await setup({command:{template:"Count: {{command.count}}"}});
 const calls=stub(t),db=env.DB;
 env.DB={prepare(sql){if(sql.includes("SELECT count(*) AS total FROM ("))throw Error("count unavailable");return db.prepare(sql);}};
 const reserved=await prepareManagedBotCommandNotification(env,"site-default",await request(registration),now);assert.equal(reserved.code,"reserved");assert.equal(calls.length,0);
 await reserved.dispatch();assert.equal(receipts(sqlite)[0].state,"cancelled");assert.equal(sendCount(calls),0);
});

function streamReader(t,{live=true,wrongBroadcaster=false,unavailable=false,title="Arena – live"}={}){
 const calls=[],original=creatorLiveReader.read;
 const reader=createCreatorLiveReader({now:()=>now,fetchImpl:async(url,input)=>{
  const u=new URL(url);calls.push(u.pathname);assert.equal(input.redirect,"manual");
  if(u.hostname==="id.twitch.tv")return Response.json({access_token:"stream-app-token",expires_in:3600,token_type:"bearer"});
  assert.equal(u.pathname,"/helix/streams");assert.equal(u.searchParams.get("user_id"),"100");assert.equal(input.headers.Authorization,"Bearer stream-app-token");
  if(unavailable)return new Response("private failure",{status:503});
  return Response.json({data:live?[{user_id:wrongBroadcaster?"999":"100",type:"live",game_id:"123",game_name:"Fortnite",title,viewer_count:4,started_at:new Date(now-5400000).toISOString()}]:[]});
 }});
 creatorLiveReader.read=reader.read;t.after(()=>{creatorLiveReader.read=original;});return calls;
}
const addStreamEvent=(db,type,site="site-default",broadcaster="100",when=now,event={})=>db.prepare("INSERT INTO twitch_eventsub_events VALUES(?,?,?,?,?,?)").run(site,broadcaster,type,JSON.stringify(event),new Date(when).toISOString(),new Date(when).toISOString());
test("managed live command reads bounded stream proof only after durable reservation and renders category + localized uptime",async t=>{
 const {env,registration,sqlite}=await setup({command:{availability:"live",template:"{{stream.game}} · {{stream.uptime}} · {{stream.uptime_human}} · {{stream.uptime_human_en}}",globalCooldownSeconds:0,userCooldownSeconds:0}});
 const liveCalls=streamReader(t),calls=stub(t);
 addStreamEvent(sqlite,"stream.offline","site-other");addStreamEvent(sqlite,"channel.update","site-default","999",now,{category_id:"456"});
 const result=await prepareManagedBotCommandNotification(env,"site-default",await request(registration),now);assert.equal(result.code,"reserved");assert.deepEqual(liveCalls,[]);assert.deepEqual(calls,[]);
 await result.dispatch();assert.deepEqual(liveCalls,["/oauth2/token","/helix/streams"]);assert.equal(receipts(sqlite)[0].state,"sent");assert.equal(calls.find(c=>c.kind==="send").body.message,"Fortnite · 5400 · 1 óra 30 perc · 1 hour 30 minutes");
});
test("stream-dependent pre-admission rejects unauthorized roles and missing args before budget or any provider lookup",async t=>{
 const calls=streamReader(t),provider=stub(t);
 const role=await setup({command:{availability:"live",template:"{{stream.game}}",roles:{anyOf:["moderator"],allOf:[],noneOf:[],ownerBypass:false}}});
 const args=await setup({command:{availability:"live",template:"{{stream.game}} {{args[2]}}"}});
 for(const row of [role,args]){assert.equal((await prepareManagedBotCommandNotification(row.env,"site-default",await request(row.registration),now)).code,"ignored");assert.equal(receipts(row.sqlite).length,0);}
 assert.deepEqual(calls,[]);assert.deepEqual(provider,[]);
});
for(const [label,options,offlineProof,expected] of [["not listed without signed event",{live:false},false,"cancelled"],["recent same-broadcaster signed offline",{live:false},true,"sent"],["outage",{unavailable:true},false,"cancelled"],["foreign broadcaster result",{wrongBroadcaster:true},false,"cancelled"]]){
 test("managed offline gate: "+label,async t=>{
  const f=await setup({command:{availability:"offline",template:"Visszatérünk!"}});const liveCalls=streamReader(t,options),calls=stub(t);
  if(offlineProof)addStreamEvent(f.sqlite,"stream.offline","site-default","100",now-1000);
  else addStreamEvent(f.sqlite,"stream.offline","site-other","100",now-1000);
  const r=await prepareManagedBotCommandNotification(f.env,"site-default",await request(f.registration),now);assert.equal(r.code,"reserved");assert.deepEqual(liveCalls,[]);await r.dispatch();assert.equal(receipts(f.sqlite)[0].state,expected);assert.equal(sendCount(calls),expected==="sent"?1:0);
 });
}
test("stream change during exact final managed send claim cancels before Twitch chat POST for English uptime",async t=>{
 const f=await setup({command:{availability:"live",template:"{{stream.game}} · {{stream.uptime_human_en}}"}}),live=streamReader(t),calls=stub(t);
 const db=f.env.DB;
 f.env.DB={prepare(sql){if(sql.startsWith("UPDATE twitch_managed_chatbot_command_receipts SET state='sending'")&&sql.includes("twitch_eventsub_events"))addStreamEvent(f.sqlite,"channel.update","site-default","100",now+1,{category_id:"456"});return db.prepare(sql);}};
 const r=await prepareManagedBotCommandNotification(f.env,"site-default",await request(f.registration),now);assert.equal(r.code,"reserved");await r.dispatch();assert.equal(live.length,2);assert.equal(receipts(f.sqlite)[0].state,"cancelled");assert.equal(sendCount(calls),0);
});

test("0060 original per-attempt HMAC still authenticates after recovery, but only a new explicit activation may dispatch",async t=>{
 const {env,registration,sqlite}=await setup(),calls=stub(t);
 const old=await prepareManagedBotCommandNotification(env,"site-default",await request(registration),now);assert.equal(old.code,"reserved");
 sqlite.exec("UPDATE site_twitch_connections SET access_token_expires_at='2030-01-01T03:00:00Z' WHERE site_id='site-default'");
 assert.equal((await recoverManagedBotRegistration(env,"site-default",now+100)).code,"recovered");
 await old.dispatch();assert.equal(sendCount(calls),0);assert.equal(receipts(sqlite)[0].state,"cancelled");
 assert.equal((await prepareManagedBotCommandNotification(env,"site-default",await request(registration,{messageId:"msg-blocked",deliveryId:"delivery-blocked",when:now+200}),now+200)).code,"inactive");
 assert.equal((await activateManagedCommands(env,"site-default",1,2,now+300)).active,true);
 const fresh=await prepareManagedBotCommandNotification(env,"site-default",await request(registration,{messageId:"msg-new",deliveryId:"delivery-new",when:now+1000}),now+1000);
 assert.equal(fresh.code,"reserved");await fresh.dispatch();assert.equal(sendCount(calls),1);assert.equal(receipts(sqlite).find(r=>r.message_id==="msg-new").state,"sent");
 assert.equal((await readCurrentManagedRegistration(env.DB,"site-default")).record.channelGeneration,registration.channelGeneration);
 const later=await prepareManagedBotCommandNotification(env,"site-default",await request(registration,{messageId:"msg-drift",deliveryId:"delivery-drift",when:now+1500}),now+1500);assert.equal(later.code,"reserved");
 sqlite.exec("UPDATE site_twitch_connections SET access_token_expires_at='2030-01-01T04:00:00Z' WHERE site_id='site-default'");
 await later.dispatch();assert.equal(sendCount(calls),1);assert.equal(receipts(sqlite).find(r=>r.message_id==="msg-drift").state,"cancelled");
});

test("managed FAQ literal flows trigger only full unprefixed words, first matching flow, source-channel-only, one-shot and shared quotas",async t=>{
 const f=await setup({active:false});const {env,sqlite,registration}=f;const calls=stub(t);
 const flow=(id,word,text)=>({schemaVersion:1,id,enabled:true,trigger:{kind:"chat.keyword",reference:word},entry:"reply",nodes:[{id:"reply",kind:"action",action:{kind:"chat.reply",text}}],edges:[]});
 const draft=JSON.parse(sqlite.prepare("SELECT draft_json FROM chatbot_configs").get().draft_json);
 draft.flows=[flow("rules","szabály","Kérlek, légy tiszteletteljes."),flow("game","játék","Üdv a játékban!")];
 sqlite.prepare("UPDATE chatbot_configs SET draft_json=?").run(JSON.stringify(draft));
 const activated=await activateManagedCommands(env,"site-default",1,0,now-500);assert.equal(activated.active,true,JSON.stringify(activated));calls.length=0;
 const ask=async(text,n,time=now,userId="300",extra={})=>prepareManagedBotCommandNotification(env,"site-default",await request(registration,{text,messageId:"kw-"+n,deliveryId:"delivery-kw-"+n,when:time,userId,...extra}),time);
 for(const [text,n] of [["szabaly","accent"],["szabályzat","substring"],["!unknown szabály","prefixed"],[" ! szabály","prefix-invalid"]])assert.equal((await ask(text,n)).code,"ignored");
 assert.equal((await ask("SZABÁLY", "self",now,"200")).code,"ignored");
 assert.equal((await ask("szabály","shared",now,"300",{sourceChannelId:"999"})).code,"ignored");
 assert.deepEqual(calls,[]);
 const hit=await ask("Játék! SZABÁLY?",1);assert.equal(hit.code,"reserved");assert.deepEqual(calls,[]);assert.equal(receipts(sqlite)[0].command_id,"flow:rules");
 await hit.dispatch();await hit.dispatch();assert.equal(sendCount(calls),1);assert.deepEqual(calls.find(c=>c.kind==="send").body,{broadcaster_id:"100",sender_id:"200",message:"Kérlek, légy tiszteletteljes.",for_source_only:true});
 assert.equal((await ask("Játék! SZABÁLY?",1)).code,"duplicate_or_capped");
 assert.equal((await ask("szabály",2,now+1000,"301")).code,"duplicate_or_capped");
 const other=await ask("játék",3,now+2000);assert.equal(other.code,"reserved");await other.dispatch();assert.equal(sendCount(calls),2);
 assert.ok(receipts(sqlite).every(r=>!JSON.stringify(r).includes("Kérlek")&&!JSON.stringify(r).includes("SZABÁLY")));
 const pending=await ask("szabály",4,now+61000);assert.equal(pending.code,"reserved");
 sqlite.exec("UPDATE site_twitch_connections SET access_token_expires_at='2030-01-01T04:00:00Z' WHERE site_id='site-default'");
 await pending.dispatch();assert.equal(sendCount(calls),2);assert.equal(receipts(sqlite).find(r=>r.message_id==="kw-4").state,"cancelled");
});

test("managed dry-run moderation observes signed exact-source messages, private content never persisted, no provider mutation",async t=>{
 const policy={mode:"dry-run",allowUserIds:["401"],rules:[
  {id:"phrase",kind:"phrase",terms:["sensitive"],action:{kind:"warn"}},
  {id:"duplicate",kind:"duplicate",minMessages:2,windowSeconds:30,action:{kind:"delete"}},
  {id:"flood",kind:"flood",minMessages:3,windowSeconds:30,action:{kind:"timeout",durationSeconds:30}}]};
 const {env,registration,sqlite}=await setup({moderation:policy});const calls=stub(t);
 const send=async (i,opts={},at=now+i*1000)=>prepareManagedBotCommandNotification(env,"site-default",await request(registration,{messageId:"mod-"+i,deliveryId:"mod-delivery-"+i,text:"sensitive secret text",when:at,...opts}),at);
 await send(1);await send(2);await send(3,{text:"different secret text"});
 await send(2);await send(4,{userId:"401"});await send(5,{sourceChannelId:"999"});await send(6,{userId:"200"});await send(7,{userId:"100"});await send(8,{badges:["moderator"]});await send(9,{secretOverride:"invalid"});
 const rows=sqlite.prepare("SELECT * FROM chatbot_moderation_events ORDER BY message_id").all();
 assert.deepEqual(rows.map(x=>[x.rule_id,x.proposed_action,x.status]),[["phrase","warn","dry_run"],["duplicate","delete","dry_run"],["flood","timeout","dry_run"]]);
 assert.ok(rows.every(x=>/^[a-f0-9]{64}$/.test(x.user_key)&&/^[a-f0-9]{64}$/.test(x.body_digest)));
 assert.doesNotMatch(JSON.stringify(rows),/sensitive|secret text|Viewer|"300"|operator_access/);
 assert.equal(calls.length,0);assert.equal(receipts(sqlite).length,0);
 // A saved draft edit alone cannot alter the immutable active observation.
 sqlite.prepare("UPDATE chatbot_configs SET draft_json=?,draft_revision=2").run(JSON.stringify(emptyDraft));
 await send(10,{userId:"402"});assert.equal(sqlite.prepare("SELECT status FROM chatbot_moderation_events WHERE message_id='mod-10'").get().status,"dry_run");
 // Channel generation drift closes both moderation and future send admission.
 sqlite.prepare("UPDATE site_twitch_connections SET last_validated_at=NULL,scopes_json='[]'").run();
 await send(11);assert.equal(sqlite.prepare("SELECT count(*) n FROM chatbot_moderation_events").get().n,4);
 assert.equal(calls.length,0);
});

test("0061 original signed notifications remain valid after paired recovery but stale claims and revoked operator epochs never dispatch",async t=>{
 const {env,registration,sqlite}=await setup(),calls=stub(t);
 const store=createManagedBotOperatorGrantStore(env.DB);
 const advance=async at=>{const previous=await store.read();const prepared=await prepareReplacementManagedBotGrant(env,previous,"operator_access_"+(previous.generation+1),"operator_refresh_"+(previous.generation+1),async()=>Response.json(operator),at);assert.equal(prepared.code,"prepared");assert.equal(await store.compareAndSwap(previous.revision,prepared.row),true);};
 const old=await prepareManagedBotCommandNotification(env,"site-default",await request(registration),now);assert.equal(old.code,"reserved");
 await advance(now+50);sqlite.exec("UPDATE site_twitch_connections SET access_token_expires_at='2030-01-01T03:00:00Z' WHERE site_id='site-default'");
 assert.equal((await recoverManagedBotRegistration(env,"site-default",now+100)).code,"recovered");assert.equal(sendCount(calls),0);
 await old.dispatch();assert.equal(sendCount(calls),0);assert.equal(receipts(sqlite)[0].state,"cancelled");
 assert.equal((await prepareManagedBotCommandNotification(env,"site-default",await request(registration,{messageId:"msg-blocked",deliveryId:"delivery-blocked",when:now+200}),now+200)).code,"inactive");
 assert.equal((await activateManagedCommands(env,"site-default",1,2,now+300)).active,true);
 const fresh=await prepareManagedBotCommandNotification(env,"site-default",await request(registration,{messageId:"msg-new",deliveryId:"delivery-new",when:now+1000}),now+1000);
 assert.equal(fresh.code,"reserved");await fresh.dispatch();assert.equal(sendCount(calls),1);assert.equal(receipts(sqlite).find(r=>r.message_id==="msg-new").state,"sent");
 assert.deepEqual((await readCurrentManagedRegistration(env.DB,"site-default")).record,registration);
 const later=await prepareManagedBotCommandNotification(env,"site-default",await request(registration,{messageId:"msg-drift",deliveryId:"delivery-drift",when:now+1500}),now+1500);assert.equal(later.code,"reserved");
 await advance(now+1510);
 await later.dispatch();assert.equal(sendCount(calls),1);assert.equal(receipts(sqlite).find(r=>r.message_id==="msg-drift").state,"cancelled");
});

test("managed dry-run storage failure does not interrupt an otherwise eligible command",async t=>{
 const policy={mode:"dry-run",allowUserIds:[],rules:[{id:"phrase",kind:"phrase",terms:["hello"],action:{kind:"warn"}}]};
 const {env,registration,sqlite}=await setup({moderation:policy});const calls=stub(t);
 const original=env.DB.prepare.bind(env.DB);
 env.DB.prepare=sql=>{if(sql.includes("INSERT INTO chatbot_moderation_events"))throw new Error("simulated advisory ledger failure");return original(sql);};
 const admitted=await prepareManagedBotCommandNotification(env,"site-default",await request(registration),now);
 assert.equal(admitted.code,"reserved");assert.equal(sendCount(calls),0);
 await admitted.dispatch();assert.equal(sendCount(calls),1);
 assert.equal(receipts(sqlite)[0].state,"sent");
 assert.equal(sqlite.prepare("SELECT count(*) n FROM chatbot_moderation_events").get().n,0);
});

test("verified scheduled operator refresh preserves existing signed registration and active command release without recovery",async t=>{
 const {env,registration,sqlite}=await setup();const store=createManagedBotOperatorGrantStore(env.DB);
 const original=await store.read(),when=original.nextValidationDueAt-300000;
 const activation=sqlite.prepare("SELECT * FROM twitch_managed_chatbot_command_activations").get();
 const maintained=await maintainStoredManagedBotGrant({...env,TWITCH_MANAGED_BOT_MAINTENANCE_READY:"enabled"},store,async(url,init)=>{
   if(init.method==="POST"){assert.equal((await store.read()).status,"refreshing");return Response.json({access_token:"operator_access_rotated",refresh_token:"operator_refresh_rotated",expires_in:7200,scope:operator.scopes,token_type:"bearer"});}
   return init.headers.Authorization==="OAuth operator_access"?new Response("401",{status:401}):Response.json(operator);
 },when);
 assert.equal(maintained.code,"renewed");assert.equal(maintained.generation,original.generation);
 assert.deepEqual(sqlite.prepare("SELECT * FROM twitch_managed_chatbot_command_activations").get(),activation);
 assert.deepEqual((await readCurrentManagedRegistration(env.DB,"site-default")).record,registration);
 assert.equal(sqlite.prepare("SELECT count(*) n FROM twitch_managed_registration_paired_recovery_proofs").get().n,0);
 const calls=stub(t);
 const admitted=await prepareManagedBotCommandNotification(env,"site-default",await request(registration,{when:when+100}),when+100);
 assert.equal(admitted.code,"reserved");assert.equal(sendCount(calls),0);
 await admitted.dispatch();assert.equal(sendCount(calls),1);assert.equal(receipts(sqlite)[0].state,"sent");
 assert.ok(calls.some(c=>c.kind==="validate"&&c.token==="OAuth operator_access_rotated"));
});

test("managed keyword graph executes only signed branch decision and uses shared one-shot receipt",async t=>{
 const {env,sqlite,registration}=await setup({active:false});const calls=stub(t);
 const draft=JSON.parse(sqlite.prepare("SELECT draft_json FROM chatbot_configs").get().draft_json);
 const graph={schemaVersion:1,id:"subscriber",enabled:true,trigger:{kind:"chat.keyword",reference:"jutalom"},entry:"role",
  nodes:[{id:"role",kind:"condition",variable:"role.subscriber",operator:"eq",value:true},{id:"reply",kind:"action",action:{kind:"chat.reply",text:"Szia {{user.display_name}}!"}},{id:"stop",kind:"stop"}],
  edges:[{from:"role",to:"reply",when:"true"},{from:"role",to:"stop",when:"false"}]};
 const literal={schemaVersion:1,id:"fallback",enabled:true,trigger:{kind:"chat.keyword",reference:"jutalom"},entry:"reply",nodes:[{id:"reply",kind:"action",action:{kind:"chat.reply",text:"Fallback"}}],edges:[]};
 draft.flows=[graph,literal];sqlite.prepare("UPDATE chatbot_configs SET draft_json=?").run(JSON.stringify(draft));
 const activated=await activateManagedCommands(env,"site-default",1,0,now-500);assert.equal(activated.active,true,JSON.stringify(activated));calls.length=0;
 const persisted=JSON.parse(sqlite.prepare("SELECT compiled_commands_json FROM twitch_managed_chatbot_command_activations").get().compiled_commands_json);
 assert.deepEqual(persisted.managedKeywordRulesV2.map(x=>x.id),["flow:subscriber","flow:fallback"]);assert.equal(persisted.managedKeywordRepliesV1,undefined);
 const handle=async(opts={})=>prepareManagedBotCommandNotification(env,"site-default",await request(registration,{text:"jutalom",...opts}),now);
 assert.equal((await handle({messageId:"not-subscriber",deliveryId:"not-subscriber-delivery"})).code,"ignored");
 assert.equal((await handle({messageId:"tamper",deliveryId:"tamper-delivery",badges:["subscriber"],secretOverride:"invalid"})).code,"invalid");
 assert.equal((await handle({messageId:"prefixed",deliveryId:"prefixed-delivery",text:"!unknown jutalom",badges:["subscriber"]})).code,"ignored");
 assert.deepEqual(calls,[]);assert.deepEqual(receipts(sqlite),[]);
 const eligible=await handle({messageId:"subscriber",deliveryId:"subscriber-delivery",badges:["founder"]});
 assert.equal(eligible.code,"reserved");assert.deepEqual(calls,[]);
 await eligible.dispatch();await eligible.dispatch();
 assert.equal(sendCount(calls),1);assert.equal(calls.find(c=>c.kind==="send").body.message,"Szia Viewer!");
 assert.equal(receipts(sqlite)[0].command_id,"flow:subscriber");
 assert.equal((await handle({messageId:"subscriber",deliveryId:"subscriber-delivery",badges:["founder"]})).code,"duplicate_or_capped");
});

test("same-account OAuth reconnect fences prior dispatch, pauses release, requires explicit activation, and sends only with exact current proof",async t=>{
 const {env,sqlite,registration}=await setup();const calls=stub(t);
 const old=await prepareManagedBotCommandNotification(env,"site-default",await request(registration,{messageId:"old-reconnect",deliveryId:"old-reconnect-delivery"}),now);
 assert.equal(old.code,"reserved");
 sqlite.exec("UPDATE site_twitch_connections SET id='new-connection-id' WHERE site_id='site-default'");
 await old.dispatch();assert.equal(sendCount(calls),0);
 assert.equal((await recoverManagedBotRegistration(env,"site-default",now+100)).code,"recovered");
 assert.equal(sqlite.prepare("SELECT paused FROM twitch_managed_chatbot_command_activations").get().paused,1);
 assert.equal((await prepareManagedBotCommandNotification(env,"site-default",await request(registration,{messageId:"blocked-reconnect",deliveryId:"blocked-reconnect-delivery",when:now+200}),now+200)).code,"inactive");
 assert.equal((await activateManagedCommands(env,"site-default",1,2,now+300)).active,true);
 const fresh=await prepareManagedBotCommandNotification(env,"site-default",await request(registration,{messageId:"fresh-reconnect",deliveryId:"fresh-reconnect-delivery",when:now+1000}),now+1000);
 assert.equal(fresh.code,"reserved");await fresh.dispatch();assert.equal(sendCount(calls),1);
 const later=await prepareManagedBotCommandNotification(env,"site-default",await request(registration,{messageId:"raced-reconnect",deliveryId:"raced-reconnect-delivery",when:now+1500}),now+1500);
 assert.equal(later.code,"reserved");sqlite.exec("UPDATE site_twitch_connections SET id='newer-connection-id' WHERE site_id='site-default'");
 await later.dispatch();assert.equal(sendCount(calls),1);
 assert.deepEqual((await readCurrentManagedRegistration(env.DB,"site-default")).record,registration);
});

test("two verified tenants admit colliding logical message/delivery/command IDs, authenticate independently and send to their own channel only",async t=>{
 const f=await setup({command:{template:"Hello {{user.display_name}} {{args[0]}} {{site.url}} | {{user.roles}} | {{args.count}} | {{user.login}} | {{channel.id}} | {{user.id}} | {{command.invoked}}"}});
 const {sqlite,env,registration}=f,site="site-other",channel="101",attempt="b".repeat(32);
 Object.assign(env,{SITE_TENANT_ADMIN_ENABLED:"enabled",SITE_MEMBERSHIP_ENFORCEMENT:"enabled",SITE_SCOPED_SETTINGS_ENABLED:"enabled",TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:"enabled"});
 const cipher=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,"tenant_other");
 sqlite.prepare("INSERT INTO site_twitch_connections(id,site_id,broadcaster_id,status,scopes_json,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,access_token_expires_at,last_validated_at,broadcaster_login) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").run("connection-b",site,channel,"connected",'["channel:bot"]',cipher.ciphertext,cipher.iv,"refresh","iv","2030-01-01T02:00:00.000Z",new Date(baseTime).toISOString(),"other");
 const generation=sqlite.prepare("SELECT generation FROM twitch_managed_channel_generations WHERE site_id=?").get(site).generation;
 sqlite.prepare("INSERT INTO twitch_managed_bot_registrations(attempt_id,site_id,channel_connection_id,channel_user_id,channel_generation,operator_generation,bot_user_id,client_id,callback,version,state,created_at_ms,expires_at_ms,updated_at_ms,subscription_id) VALUES(?,?,?,?,?,?,?,?,?,1,'reserved',?,?,?,NULL)").run(attempt,site,"connection-b",channel,generation,"1","200","client",callback,baseTime,baseTime+120000,baseTime);
 sqlite.prepare("UPDATE twitch_managed_bot_registrations SET version=2,state='submitted',updated_at_ms=? WHERE attempt_id=?").run(baseTime+1,attempt);
 sqlite.prepare("INSERT INTO twitch_managed_registration_challenge_proofs VALUES(?,?,?,?,?,?,?)").run(attempt,site,"sub-2","challenge-delivery-other",2,baseTime+2,baseTime+2);
 sqlite.prepare("UPDATE twitch_managed_bot_registrations SET version=3,state='pending_verification',subscription_id='sub-2',updated_at_ms=? WHERE attempt_id=?").run(baseTime+3,attempt);
 sqlite.prepare("UPDATE twitch_managed_bot_registrations SET version=4,state='verified',updated_at_ms=? WHERE attempt_id=?").run(baseTime+4,attempt);
 const compiled=compileDraft({...emptyDraft,commands:[{id:"greet",trigger:"hello",aliases:["hi"],template:"Other {{user.display_name}} {{args[0]}} {{site.url}} | {{user.roles}} | {{args.count}} | {{user.login}} | {{channel.id}} | {{user.id}} | {{command.invoked}}",replyMode:"reply"}]},{siteId:site,channelId:channel,botUserId:"200"},1);
 assert.equal(compiled.ok,true);
 sqlite.prepare("INSERT INTO chatbot_configs VALUES(?,1,?,NULL,NULL,1,?)").run(site,JSON.stringify(compiled.draft),baseTime);
 sqlite.prepare("INSERT INTO twitch_managed_chatbot_command_activations(site_id,attempt_id,subscription_id,registration_version,activation_version,draft_revision,channel_connection_id,channel_user_id,channel_generation,operator_generation,bot_user_id,client_id,callback,compiled_commands_json,paused,activated_at_ms,updated_at_ms) VALUES(?,?,?,4,1,1,?,?,?,?,?,?,?, ?,0,?,?)").run(site,attempt,"sub-2","connection-b",channel,generation,"1","200","client",callback,serializeManagedCommandConfig(compiled.commands,[],null),activatedAt,activatedAt);
 const other=(await readCurrentManagedRegistration(env.DB,site)).record;
 const calls=stub(t,{onRead:id=>Response.json({data:[id==="sub-2"?{...subscription,id:"sub-2",condition:{broadcaster_user_id:channel,user_id:"200"}}:subscription]})});
 assert.equal((await prepareManagedBotCommandNotification(env,site,await request(registration),now)).code,"invalid");
 assert.equal((await prepareManagedBotCommandNotification(env,"site-default",await request(other),now)).code,"invalid");
 const a=await prepareManagedBotCommandNotification(env,"site-default",await request(registration,{badges:["moderator"],login:"AlphaLogin"}),now);
 const b=await prepareManagedBotCommandNotification(env,site,await request(other,{badges:["subscriber"],text:"!hi world extra",login:"BetaLogin"}),now);
 assert.equal(a.code,"reserved");assert.equal(b.code,"reserved");assert.equal(calls.length,0);
 await a.dispatch();await b.dispatch();
 assert.deepEqual(calls.filter(c=>c.kind==="send").map(c=>[c.body.broadcaster_id,c.body.sender_id,c.body.message]),[["100","200","Hello Viewer world https://example.test/ | viewer, moderator | 1 | alphalogin | 100 | 300 | hello"],["101","200","Other Viewer world https://other.test/ | viewer, subscriber | 2 | betalogin | 101 | 300 | hi"]]);
 assert.deepEqual(sqlite.prepare("SELECT site_id,command_id,message_id,delivery_id,state FROM twitch_managed_chatbot_command_receipts ORDER BY site_id").all().map(row=>({...row})),[
 {site_id:"site-default",command_id:"greet",message_id:"msg-a",delivery_id:"delivery-a",state:"sent"},
 {site_id:site,command_id:"greet",message_id:"msg-a",delivery_id:"delivery-a",state:"sent"}]);
 // Verify secondary link ownership independent from the common webhook host.
 const drift=await prepareManagedBotCommandNotification(env,site,await request(other,{messageId:"domain-msg",deliveryId:"domain-delivery",when:now+60000}),now+60000);
 assert.equal(drift.code,"reserved");
 env.SITE_HOST_BINDINGS=JSON.stringify({"example.test":"site-default","other.test":"site-default"});
 await drift.dispatch();assert.equal(sendCount(calls),2);
 assert.equal(sqlite.prepare("SELECT state FROM twitch_managed_chatbot_command_receipts WHERE site_id=? AND message_id='domain-msg'").get(site).state,"cancelled");
 assert.equal((await prepareManagedBotCommandNotification(env,site,await request(other,{messageId:"no-domain",deliveryId:"no-domain-delivery",when:now+120000}),now+120000)).code,"ignored");
 env.SITE_HOST_BINDINGS=JSON.stringify({"example.test":"site-default","other.test":"site-other"});
 const next=await prepareManagedBotCommandNotification(env,site,await request(other,{messageId:"archive-msg",deliveryId:"archive-delivery",when:now+120000}),now+120000);
 assert.equal(next.code,"reserved");
 sqlite.exec("UPDATE sites SET status='archived' WHERE id='site-other'");
 await next.dispatch();
 assert.equal(sendCount(calls),2);
 assert.equal(sqlite.prepare("SELECT state FROM twitch_managed_chatbot_command_receipts WHERE site_id=? AND message_id='archive-msg'").get(site).state,"cancelled");
 assert.equal((await prepareManagedBotCommandNotification(env,site,await request(other,{messageId:"new",deliveryId:"new",when:now+121000}),now+121000)).code,"inactive");
});

test("stale deployed app/bot binding rejects otherwise signed notification before a new receipt",async t=>{
 const {env,registration,sqlite}=await setup();const calls=stub(t);
 for(const changed of [{TWITCH_CLIENT_ID:"retired-client"},{TWITCH_MANAGED_BOT_USER_ID:"999"}]){
  const admission=await prepareManagedBotCommandNotification({...env,...changed},"site-default",await request(registration),now);
  assert.equal(admission.code,"inactive");
  assert.equal(receipts(sqlite).length,0);
 }
 assert.equal(calls.length,0);
});
test("app binding changes during provider verification after ACK cannot send using stale app-token proof",async t=>{
 const {env,registration,sqlite}=await setup();const calls=stub(t,{onRead:()=>{
  env.TWITCH_CLIENT_ID="changed-client";
  return Response.json({data:[subscription]});
 }});
 const admitted=await prepareManagedBotCommandNotification(env,"site-default",await request(registration),now);
 assert.equal(admitted.code,"reserved");await admitted.dispatch();
 assert.equal(sendCount(calls),0);assert.equal(receipts(sqlite)[0].state,"cancelled");
});

test("site-defined regular exemptions are rule-specific, signed badge regular is not privileged, active policy is immutable",async t=>{
 const policy={mode:"dry-run",allowUserIds:[],regularUserIds:["401"],rules:[
  {id:"exempt-regular",kind:"phrase",terms:["sensitive"],exemptRoles:["regular"],action:{kind:"warn"}},
  {id:"other-rule",kind:"phrase",terms:["sensitive"],action:{kind:"delete"}}]};
 const {env,registration,sqlite}=await setup({moderation:policy});const calls=stub(t);
 const send=async(i,userId,badges=[])=>{const at=now+i*1000;return prepareManagedBotCommandNotification(env,"site-default",await request(registration,{messageId:"regular-"+i,deliveryId:"regular-delivery-"+i,text:"sensitive secret text",userId,badges,when:at}),at);};
 await send(1,"401");await send(2,"402",["regular"]);
 // A draft-only edit removing the regular list cannot alter the active rule.
 sqlite.prepare("UPDATE chatbot_configs SET draft_revision=2,draft_json=?").run(JSON.stringify({...emptyDraft,moderation:{...policy,regularUserIds:[]}}));
 await send(3,"401");
 const rows=sqlite.prepare("SELECT message_id,rule_id,status FROM chatbot_moderation_events ORDER BY message_id").all();
 assert.deepEqual(rows.map(x=>[x.message_id,x.rule_id,x.status]),[["regular-1","other-rule","dry_run"],["regular-2","other-rule","dry_run"],["regular-3","other-rule","dry_run"]]);
 // On forged badge the earlier rule must be eligible. A more severe delete
 // may win final projection, therefore assert explicitly using a policy with
 // only the rule-specific exemption in the separate signed activation.
 const first=await setup({moderation:{...policy,rules:[policy.rules[0]]}});
 const firstSend=async(i,userId,badges)=>{const at=now+i*1000;return prepareManagedBotCommandNotification(first.env,"site-default",await request(first.registration,{messageId:"regular-only-"+i,deliveryId:"regular-only-delivery-"+i,text:"sensitive",userId,badges,when:at}),at);};
 await firstSend(1,"401",[]);await firstSend(2,"402",["regular"]);
 first.sqlite.prepare("UPDATE chatbot_configs SET draft_revision=2,draft_json=?").run(JSON.stringify(emptyDraft));
 await firstSend(3,"401",[]);
 assert.deepEqual(first.sqlite.prepare("SELECT message_id,rule_id FROM chatbot_moderation_events ORDER BY message_id").all().map(x=>[x.message_id,x.rule_id]),[["regular-only-1",null],["regular-only-2","exempt-regular"],["regular-only-3",null]]);
 assert.equal(calls.length,0);
});

test('INT-011 typed command activation snapshot and admission: malformed arguments do not reserve or invoke provider',async t=>{
 const argumentPolicy={fields:[{kind:'integer',required:true,min:1,max:10},{kind:'choice',required:false,values:['red','blue']}]};
 const {env,registration,sqlite}=await setup({active:false,command:{argumentPolicy}});const calls=stub(t);
 const activated=await activateManagedCommands(env,'site-default',1,0,now-500);assert.equal(activated.active,true,JSON.stringify(activated));calls.length=0;
 const stored=JSON.parse(sqlite.prepare('SELECT compiled_commands_json FROM twitch_managed_chatbot_command_activations').get().compiled_commands_json);
 assert.deepEqual(stored.commands[0].argumentPolicy,argumentPolicy);
 for(const text of ['!hello','!hello 11','!hello 01','!hello 4 green','!hello 4 red extra']){
  const result=await prepareManagedBotCommandNotification(env,'site-default',await request(registration,{text}),now);
  assert.equal(result.code,'ignored');assert.equal(receipts(sqlite).length,0);assert.deepEqual(calls,[]);
 }
 const valid=await prepareManagedBotCommandNotification(env,'site-default',await request(registration,{text:'!hi 4 blue'}),now);assert.equal(valid.code,'reserved');assert.deepEqual(calls,[]);
 await valid.dispatch();assert.equal(receipts(sqlite)[0].state,'sent');assert.equal(sendCount(calls),1);assert.equal(calls.find(c=>c.kind==='send').body.message,'Hello Viewer 4');
});

test('signed managed exact subcommand uses same resolver: unknown or trailing input has no receipt; exact free reply is one send',async t=>{
 const {env,registration,sqlite}=await setup({command:{trigger:'info rules',aliases:[],template:'Rules for {{user.display_name}}'}});const calls=stub(t,{onSend:body=>{assert.equal(body.message,'Rules for Viewer');assert.equal(body.reply_parent_message_id,'exact');return Response.json({data:[{is_sent:true,message_id:'sent-message',drop_reason:null}]});}});
 for(const [i,text] of ['!info','!info missing','!info rules tail','!info\u00a0rules'].entries())assert.equal((await prepareManagedBotCommandNotification(env,'site-default',await request(registration,{text,messageId:'bad-'+i,deliveryId:'bad-delivery-'+i}),now)).code,'ignored');
 assert.equal(receipts(sqlite).length,0);assert.deepEqual(calls,[]);
 const exact=await prepareManagedBotCommandNotification(env,'site-default',await request(registration,{text:'!INFO RULES',messageId:'exact',deliveryId:'exact-delivery'}),now);assert.equal(exact.code,'reserved');assert.deepEqual(calls,[]);await exact.dispatch();await exact.dispatch();assert.equal(sendCount(calls),1);assert.equal(receipts(sqlite)[0].state,'sent');
});

test('managed typed two-token subcommand uses the bounded shared resolver and rejects bad tails before receipt',async t=>{
 const f=await setup({command:{trigger:'info vote',aliases:[],template:'Vote {{args[0]}} · {{args[1]}}',argumentPolicy:{fields:[{kind:'choice',required:true,values:['blue','red']},{kind:'integer',required:true,min:1,max:5}]}}});t.after(()=>f.sqlite.close());
 const calls=stub(t,{onSend:body=>{assert.equal(body.message,'Vote red · 3');return Response.json({data:[{is_sent:true,message_id:'typed-sent',drop_reason:null}]});}});
 for(const [i,text] of ['!info vote','!info vote red 0','!info vote red 3 extra','!info vote purple 3'].entries())assert.equal((await prepareManagedBotCommandNotification(f.env,'site-default',await request(f.registration,{text,messageId:'typed-bad-'+i,deliveryId:'typed-bad-delivery-'+i}),now)).code,'ignored');
 assert.equal(receipts(f.sqlite).length,0);assert.deepEqual(calls,[]);
 const exact=await prepareManagedBotCommandNotification(f.env,'site-default',await request(f.registration,{text:'!INFO VOTE red 3',messageId:'typed-exact',deliveryId:'typed-exact-delivery'}),now);assert.equal(exact.code,'reserved');assert.deepEqual(calls,[]);await exact.dispatch();await exact.dispatch();assert.equal(sendCount(calls),1);assert.equal(calls.find(x=>x.kind==='send').body.message,'Vote red · 3');assert.equal(receipts(f.sqlite)[0].state,'sent');
});


test("managed signed command sends a literal ASCII mention and fails closed for invalid mentions",async t=>{
 const f=await setup({command:{template:"Target {{args.mention}} / {{args.count}}",globalCooldownSeconds:0,userCooldownSeconds:0}});t.after(()=>f.sqlite.close());
 const calls=stub(t);const good=await prepareManagedBotCommandNotification(f.env,"site-default",await request(f.registration,{text:"!hello @MixedCase two"}),now);
 assert.equal(good.code,"reserved");await good.dispatch();assert.equal(sendCount(calls),1);assert.equal(calls.find(x=>x.kind==="send").body.message,"Target mixedcase / 2");
 const bad=await prepareManagedBotCommandNotification(f.env,"site-default",await request(f.registration,{text:"!hello @K",messageId:"bad-mention",deliveryId:"bad-mention-delivery",when:now+60000}),now+60000);
 assert.notEqual(bad.code,"reserved");assert.equal(sendCount(calls),1);
});


test("managed title and category ID are verified after durable reservation and final signed contradiction vetoes a send",async t=>{
 const f=await setup({command:{template:"{{stream.title}} · {{stream.category_id}}",globalCooldownSeconds:0,userCooldownSeconds:0}});t.after(()=>f.sqlite.close());
 const live=streamReader(t),calls=stub(t);const good=await prepareManagedBotCommandNotification(f.env,"site-default",await request(f.registration),now);
 assert.equal(good.code,"reserved");assert.deepEqual(live,[]);await good.dispatch();assert.equal(sendCount(calls),1);assert.equal(calls.find(x=>x.kind==="send").body.message,"Arena – live · 123");
 const rejected=await prepareManagedBotCommandNotification(f.env,"site-default",await request(f.registration,{messageId:"conflict",deliveryId:"conflict-delivery",when:now+1000}),now+1000);assert.equal(rejected.code,"reserved");
 const db=f.env.DB;f.env.DB={...db,prepare(sql){if(sql.startsWith("UPDATE twitch_managed_chatbot_command_receipts SET state='sending'")&&sql.includes("twitch_eventsub_events"))addStreamEvent(f.sqlite,"channel.update","site-default","100",now+1000,{title:"Changed",category_id:"123"});return db.prepare(sql);}};
 await rejected.dispatch();assert.equal(sendCount(calls),1);assert.equal(receipts(f.sqlite).find(x=>x.message_id==='conflict').state,'cancelled');
});

test("managed identity variable requires the signed login, never a display-name or caller-provided fallback",async t=>{
 const f=await setup({command:{template:"{{user.login}} · {{channel.id}}",globalCooldownSeconds:0,userCooldownSeconds:0}});t.after(()=>f.sqlite.close());const calls=stub(t);
 const absent=await prepareManagedBotCommandNotification(f.env,"site-default",await request(f.registration,{login:null,displayName:"PretendLogin"}),now);
 assert.notEqual(absent.code,"reserved");assert.deepEqual(calls,[]);assert.equal(receipts(f.sqlite).length,0);
 const fresh=await prepareManagedBotCommandNotification(f.env,"site-default",await request(f.registration,{login:"Actual_Login",displayName:"different",deliveryId:"new-delivery",messageId:"new-msg",when:now+1000}),now+1000);
 assert.equal(fresh.code,"reserved");await fresh.dispatch();assert.equal(calls.find(x=>x.kind==="send").body.message,"actual_login · 100");
});

test("explicit managed role-branch command uses one native command receipt, alias, signed role, immutable release and cooldown",async t=>{
 const {env,sqlite,registration}=await setup({active:false});
 const calls=stub(t);
 const draft=JSON.parse(sqlite.prepare("SELECT draft_json FROM chatbot_configs").get().draft_json);
 Object.assign(draft.commands[0],{replyMode:"none",template:null,actionRef:"flow:conditional",globalCooldownSeconds:10,userCooldownSeconds:30,roles:{anyOf:["moderator"],allOf:[],noneOf:[],ownerBypass:false}});
 draft.flows=[{schemaVersion:1,id:"conditional",enabled:true,trigger:{kind:"chat.command",reference:"greet"},entry:"role",nodes:[
  {id:"role",kind:"condition",variable:"role.subscriber",operator:"eq",value:true},
  {id:"yes",kind:"action",action:{kind:"chat.reply",text:"Feliratkozó {{user.display_name}}!"}},
  {id:"no",kind:"action",action:{kind:"chat.reply",text:"Üdvözlünk!"}}],edges:[{from:"role",to:"yes",when:"true"},{from:"role",to:"no",when:"false"}]}];
 sqlite.prepare("UPDATE chatbot_configs SET draft_json=?").run(JSON.stringify(draft));
 const activated=await activateManagedCommands(env,"site-default",1,0,now-500);
 assert.equal(activated.active,true,JSON.stringify(activated));calls.length=0;
 const stored=JSON.parse(sqlite.prepare("SELECT compiled_commands_json FROM twitch_managed_chatbot_command_activations").get().compiled_commands_json);
 assert.equal(stored.managedCommandFlowsV1.length,1);assert.equal(stored.managedCommandFlowsV1[0].commandId,"greet");
 const handle=async(id,options={},at=now)=>prepareManagedBotCommandNotification(env,"site-default",await request(registration,{messageId:id,deliveryId:id+"-delivery",when:at,...options}),at);
 assert.equal((await handle("denied",{badges:["subscriber"]})).code,"ignored");
 assert.equal((await handle("external",{badges:["subscriber","moderator"],sourceChannelId:"999"})).code,"ignored");
 assert.equal((await handle("forged",{badges:["subscriber","moderator"],secretOverride:"invalid"})).code,"invalid");
 assert.equal((await handle("unknown",{text:"!unknown",badges:["moderator"]})).code,"ignored");
 assert.deepEqual(calls,[]);assert.deepEqual(receipts(sqlite),[]);
 const first=await handle("first",{badges:["founder","moderator"],text:"!hi"});
 assert.equal(first.code,"reserved");assert.deepEqual(calls,[]);
 // Draft drift must neither rewrite the dispatched content nor release.
 draft.flows[0].nodes[1].action.text="DRAFT CHANGE";
 sqlite.prepare("UPDATE chatbot_configs SET draft_revision=2,draft_json=?").run(JSON.stringify(draft));
 await first.dispatch();await first.dispatch();assert.equal(sendCount(calls),1);
 assert.equal(calls.find(c=>c.kind==="send").body.message,"Feliratkozó Viewer!");
 assert.equal(receipts(sqlite)[0].command_id,"greet");
 assert.equal((await handle("first",{badges:["founder","moderator"],text:"!hi"})).code,"duplicate_or_capped");
 assert.equal((await handle("tooSoon",{badges:["moderator"]},now+11000)).code,"duplicate_or_capped");
 const second=await handle("second",{badges:["moderator"]},now+31000);assert.equal(second.code,"reserved");
 await second.dispatch();assert.equal(calls.filter(c=>c.kind==="send").at(-1).body.message,"Üdvözlünk!");
 assert.equal(sendCount(calls),2);
 const raced=await handle("revoked",{badges:["moderator"]},now+62000);assert.equal(raced.code,"reserved");
 assert.equal((await pauseManagedCommands(env,"site-default",1,now+62001)).code,"paused");
 await raced.dispatch();assert.equal(sendCount(calls),2);
 assert.equal(receipts(sqlite).find(r=>r.message_id==="revoked").state,"cancelled");
});

test('managed admission wall clock uses one baseline and never lags own live observation',async()=>{
 const {createManagedCommandAdmissionClock}=await import('../src/core/twitch-managed-bot-command-runtime.ts');
 let wall=1000;const real=createManagedCommandAdmissionClock(undefined,()=>wall++);assert.equal(real.initialNow,1000);assert.equal(real.current(),1001);assert.equal(real.current(),1002);
 wall=2000;const fixture=createManagedCommandAdmissionClock(100,()=>wall++);assert.equal(fixture.initialNow,100);assert.equal(fixture.current(),101);wall=1999;assert.equal(fixture.current(),100);
});
