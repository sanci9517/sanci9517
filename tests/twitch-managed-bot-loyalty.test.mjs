import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {encryptTwitchToken} from "../src/core/twitch-crypto.ts";
import {prepareInitialManagedBotGrant} from "../src/core/twitch-managed-bot-renewal.ts";
import {compileManagedKeywordGraph} from "../src/core/twitch-managed-bot-keyword-flow.ts";
import {serializeManagedCommandConfig} from "../src/core/twitch-managed-bot-keyword-replies.ts";
import {compileDraft,emptyDraft} from "../src/core/chatbot-workspace.ts";
import {prepareManagedBotCommandNotification} from "../src/core/twitch-managed-bot-command-runtime.ts";
import {readCurrentManagedRegistration} from "../src/core/twitch-managed-bot-registration-store.ts";
import {readManagedCommandActivation,pauseManagedCommands,activateManagedCommands,reserveManagedCommandSend,confirmManagedCommandSendCurrent,purgeManagedCommandReceipts} from "../src/core/twitch-managed-bot-command-activation.ts";
import {deriveManagedTwitchEventSubSecret} from "../src/core/twitch-managed-bot-eventsub-correlation.ts";
import {awardManagedBotLoyaltyActivity,readManagedLoyaltyBalance,purgeManagedLoyaltyReceipts} from "../src/core/twitch-managed-bot-loyalty.ts";
import {saveChatbotReward,reserveChatbotReward,resolveChatbotReward,listChatbotRedemptions} from "../src/core/chatbot-rewards.ts";
import {managedViewerRewardsReady} from "../src/core/twitch-managed-bot-viewer-rewards-capability.ts";
import {managedCostCommandsReady} from "../src/core/twitch-managed-bot-cost-command-capability.ts";
import {managedCostHoldReviewReady,listManagedCostHolds,readManagedCostAvailability,resolveManagedCostHold} from "../src/core/twitch-managed-bot-cost-hold-review.ts";
import {readChatbotPoints,readChatbotPointsHistory,readChatbotPointsLeaderboard} from "../src/core/chatbot-loyalty.ts";
const migration=n=>readFileSync(new URL("../scripts/pending/"+n+".sql",import.meta.url),"utf8");
const migrations=["0044_chatbot_automation","0045_chatbot_rewards","0054_twitch_managed_bot_registration","0055_twitch_managed_bot_operator_grant","0057_twitch_managed_bot_registration_correlation","0058_twitch_managed_chatbot_commands","0060_twitch_managed_registration_recovery","0061_twitch_managed_registration_paired_recovery","0067_twitch_managed_registration_reconnect_recovery","0065_twitch_managed_chatbot_loyalty"].map(migration);
const now=Date.parse("2030-01-01T00:00:00Z");
const callback="https://example.test/api/integrations/twitch/chatbot/webhook",root="test_managed_webhook_root_secret_1234567890";
const attemptId="a".repeat(32),activatedAt=now-1000,baseTime=now-5000;
const operator={client_id:"client",user_id:"200",login:"managedbot",scopes:["user:read:chat","user:write:chat","user:bot"],expires_in:7200};
const subscription={id:"sub-1",status:"enabled",type:"channel.chat.message",version:"1",condition:{broadcaster_user_id:"100",user_id:"200"},transport:{method:"webhook",callback}};
let seedCounter=0;
const policy={enabled:true,award:5,dailyCap:10,minIntervalSeconds:30};
async function setup(t,{active=true,loyalty=policy,gate=true,schema=true,command={},second=false,flows=[],viewerRewards=false,viewerSchema=false,viewerGate=false,costCandidate=false,costMarker=false,d1TotalChanges=false}={}){
  const sqlite=new DatabaseSync(":memory:");sqlite.exec(`PRAGMA foreign_keys=ON;
    CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);INSERT INTO sites VALUES('site-default','Creator','active'),('site-other','Other','active');
    CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
    CREATE TABLE schedule_items(id TEXT,site_id TEXT,title TEXT,platform TEXT,starts_at TEXT,status TEXT);
    CREATE TABLE twitch_eventsub_events(site_id TEXT,broadcaster_id TEXT,event_type TEXT,event_json TEXT,received_at TEXT,occurred_at TEXT);
    CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT NOT NULL UNIQUE REFERENCES sites(id),broadcaster_id TEXT NOT NULL,status TEXT NOT NULL,scopes_json TEXT NOT NULL,access_token_ciphertext TEXT NOT NULL,access_token_iv TEXT NOT NULL,refresh_token_ciphertext TEXT NOT NULL,refresh_token_iv TEXT NOT NULL,access_token_expires_at TEXT NOT NULL,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT);
    CREATE TABLE bot_connections(site_id TEXT PRIMARY KEY,status TEXT NOT NULL,channel_id TEXT,bot_user_id TEXT);
    CREATE TABLE chatbot_subscriptions(site_id TEXT PRIMARY KEY,status TEXT NOT NULL,subscription_id TEXT,broadcaster_id TEXT,bot_id TEXT,callback TEXT);
    CREATE TABLE chatbot_configs(site_id TEXT PRIMARY KEY,draft_revision INTEGER,draft_json TEXT,active_revision INTEGER,active_json TEXT,paused INTEGER,updated_at INTEGER);`);
  t.after(()=>sqlite.close());
  const reads=[],writes=[];
  const DB={prepare(sql){
    const stmt=sqlite.prepare(sql),query=args=>({first:async()=>{(/\bRETURNING\b/i.test(sql)?writes:reads).push(sql);return stmt.get(...args)??null;},all:async()=>({results:stmt.all(...args)}),run:async()=>{writes.push(sql);
     // Workerd D1 meta.changes includes nested trigger writes, unlike SQLite
     // StatementSync.run().changes. Reproduce that contract for escrow tests.
     const previous=d1TotalChanges?Number(sqlite.prepare("SELECT total_changes() n").get().n):0;
     const direct=Number(stmt.run(...args).changes);
     return {success:true,meta:{changes:d1TotalChanges?Number(sqlite.prepare("SELECT total_changes() n").get().n)-previous:direct}};
    }});
    return {...query([]),bind:(...args)=>{assert.ok(args.length<=100,"D1 parameter bound");return query(args);}};
  }};
  const env={DB,TWITCH_CLIENT_ID:"client",TWITCH_CLIENT_SECRET:"runtime_secret_"+(++seedCounter),TWITCH_TOKEN_ENCRYPTION_KEY:"tenant_encryption_key",TWITCH_MANAGED_BOT_TOKEN_ENCRYPTION_KEY:"operator_separate_encryption_key_1234",TWITCH_MANAGED_BOT_ENABLED:"enabled",TWITCH_MANAGED_BOT_SCHEMA_READY:"enabled",TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE:"d1",TWITCH_MANAGED_BOT_REGISTRATION_READY:"enabled",TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL:callback,TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET:root,TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY:"enabled",TWITCH_MANAGED_BOT_USER_ID:"200"};
  if(gate)env.TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY="enabled";
  if(viewerGate)env.TWITCH_MANAGED_BOT_VIEWER_REWARDS_SCHEMA_READY="enabled";
  const ciphertext=await encryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,"tenant_access");
  sqlite.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run("connection-a","site-default","100","connected",'["channel:bot"]',ciphertext.ciphertext,ciphertext.iv,"refresh-placeholder","iv-placeholder","2030-01-01T02:00:00.000Z",null,null,null);
  sqlite.exec("ALTER TABLE site_twitch_connections ADD COLUMN broadcaster_login TEXT");
  sqlite.prepare("UPDATE site_twitch_connections SET broadcaster_login=?,last_validated_at=? WHERE site_id=?").run("creator",new Date(baseTime).toISOString(),"site-default");
  sqlite.prepare("INSERT INTO site_domains VALUES(?,?,?,?)").run("example.test","site-default","verified",new Date(baseTime).toISOString());
  sqlite.prepare("INSERT INTO site_domains VALUES(?,?,?,?)").run("other.test","site-other","verified",new Date(baseTime).toISOString());
  env.SITE_HOST_BINDINGS=JSON.stringify({"example.test":"site-default","other.test":"site-other"});
  for(const sql of migrations.slice(0,schema?migrations.length:-1))sqlite.exec(sql);
  if(viewerSchema||costCandidate){for(const name of ["0059_twitch_managed_chatbot_timers","0068_twitch_managed_global_send_budget","0069_twitch_managed_operator_same_epoch_refresh","0070_twitch_managed_viewer_rewards"])sqlite.exec(migration(name));}
  if(costCandidate)sqlite.exec(migration("0071_twitch_managed_cost_command_escrow"));
  const serialize=(...args)=>{const json=serializeManagedCommandConfig(...args);return costMarker?JSON.stringify({...JSON.parse(json),managedCostCommandsV1:{enabled:true}}):json;};
  const initial=await prepareInitialManagedBotGrant(env,"operator_access","operator_refresh",async()=>Response.json(operator),baseTime);
  assert.equal(initial.code,"prepared");const r=initial.row;
  sqlite.prepare("INSERT INTO twitch_managed_bot_operator_grant VALUES(1,?,?,?,?,?,?,?,?,?,?)").run(r.generation,r.revision,r.status,r.clientId,r.botUserId,r.verifiedAt,r.expiresAt,r.nextValidationDueAt,r.ciphertext,r.iv);
  const generation=sqlite.prepare("SELECT generation FROM twitch_managed_channel_generations WHERE site_id='site-default'").get().generation;
  sqlite.prepare("INSERT INTO twitch_managed_bot_registrations(attempt_id,site_id,channel_connection_id,channel_user_id,channel_generation,operator_generation,bot_user_id,client_id,callback,version,state,created_at_ms,expires_at_ms,updated_at_ms,subscription_id) VALUES(?,?,?,?,?,?,?,?,?,1,'reserved',?,?,?,NULL)").run(attemptId,"site-default","connection-a","100",generation,"1","200","client",callback,baseTime,baseTime+120000,baseTime);
  sqlite.prepare("UPDATE twitch_managed_bot_registrations SET version=2,state='submitted',updated_at_ms=? WHERE attempt_id=?").run(baseTime+1,attemptId);
  sqlite.prepare("INSERT INTO twitch_managed_registration_challenge_proofs VALUES(?,?,?,?,?,?,?)").run(attemptId,"site-default","sub-1","challenge-delivery",2,baseTime+2,baseTime+2);
  sqlite.prepare("UPDATE twitch_managed_bot_registrations SET version=3,state='pending_verification',subscription_id='sub-1',updated_at_ms=? WHERE attempt_id=?").run(baseTime+3,attemptId);
  sqlite.prepare("UPDATE twitch_managed_bot_registrations SET version=4,state='verified',updated_at_ms=? WHERE attempt_id=?").run(baseTime+4,attemptId);
  const compiled=compileDraft({...emptyDraft,loyalty,flows,viewerRewards:{enabled:viewerRewards},commands:[{id:"greet",trigger:"hello",aliases:["hi"],template:"Hello {{user.display_name}} {{args[0]}}",replyMode:"reply",...command}]},{siteId:"site-default",channelId:"100",botUserId:"200"},1);
  assert.equal(compiled.ok,true);
  sqlite.prepare("INSERT INTO chatbot_configs VALUES(?,1,?,NULL,NULL,1,?)").run("site-default",JSON.stringify(compiled.draft),baseTime);
  if(active)sqlite.prepare("INSERT INTO twitch_managed_chatbot_command_activations(site_id,attempt_id,subscription_id,registration_version,activation_version,draft_revision,channel_connection_id,channel_user_id,channel_generation,operator_generation,bot_user_id,client_id,callback,compiled_commands_json,paused,activated_at_ms,updated_at_ms) VALUES(?,?,?,4,1,1,?,?,?,?,?,?,?, ?,0,?,?)").run("site-default",attemptId,"sub-1","connection-a","100",generation,"1","200","client",callback,serialize(compiled.commands,compiled.draft.flows.map(flow=>{const graph=compileManagedKeywordGraph(flow,{...compiled.commands,loyaltyEnabled:compiled.draft.loyalty.enabled});assert.ok(graph);return graph;}),null,compiled.draft.loyalty.enabled?compiled.draft.loyalty:null,viewerRewards),activatedAt,activatedAt);
  const registration=(await readCurrentManagedRegistration(DB,"site-default")).record;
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
  const compiled=compileDraft({...emptyDraft,loyalty:{...policy,award:7,dailyCap:14},flows,viewerRewards:{enabled:viewerRewards},commands:[{id:"greet",trigger:"hello",aliases:["hi"],template:"Hello {{user.display_name}} {{args[0]}}",replyMode:"reply",...command}]},{siteId:"site-other",channelId:"101",botUserId:"200"},1);
  assert.equal(compiled.ok,true);
  sqlite.prepare("INSERT INTO chatbot_configs VALUES(?,1,?,NULL,NULL,1,?)").run("site-other",JSON.stringify(compiled.draft),baseTime);
  sqlite.prepare("INSERT INTO twitch_managed_chatbot_command_activations(site_id,attempt_id,subscription_id,registration_version,activation_version,draft_revision,channel_connection_id,channel_user_id,channel_generation,operator_generation,bot_user_id,client_id,callback,compiled_commands_json,paused,activated_at_ms,updated_at_ms) VALUES(?,?,?,4,1,1,?,?,?,?,?,?,?, ?,0,?,?)").run("site-other",otherAttempt,"sub-2","connection-b","101",generation,"1","200","client",callback,serialize(compiled.commands,compiled.draft.flows.map(flow=>{const graph=compileManagedKeywordGraph(flow,{...compiled.commands,loyaltyEnabled:compiled.draft.loyalty.enabled});assert.ok(graph);return graph;}),null,compiled.draft.loyalty.enabled?compiled.draft.loyalty:null,viewerRewards),activatedAt,activatedAt);
  }
  return {sqlite,env,registration,reads,writes};
}
async function request(registration,{messageId="msg-a",deliveryId="delivery-a",text="ordinary signed chat",userId="300",displayName="Viewer",when=now,sourceChannelId,callbackUrl=callback,sub=registration.subscriptionId,channelId=registration.channelUserId,secretOverride,badges=[]}={}){
  const secret=secretOverride??await deriveManagedTwitchEventSubSecret(root,registration),timestamp=new Date(when).toISOString();
  const body=JSON.stringify({subscription:{...subscription,id:sub,condition:{broadcaster_user_id:channelId,user_id:"200"}},event:{broadcaster_user_id:channelId,chatter_user_id:userId,chatter_user_name:displayName,chatter_user_login:"viewer",message_id:messageId,message:{text},badges:badges.map(set_id=>({set_id,id:"1",info:""})),...(sourceChannelId===undefined?{}:{source_broadcaster_user_id:sourceChannelId})}});
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const sig=Buffer.from(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(deliveryId+timestamp+body))).toString("hex");
  return new Request(callbackUrl,{method:"POST",headers:{"Twitch-Eventsub-Message-Id":deliveryId,"Twitch-Eventsub-Message-Timestamp":timestamp,"Twitch-Eventsub-Message-Signature":"sha256="+sig,"Twitch-Eventsub-Message-Type":"notification","Twitch-Eventsub-Subscription-Type":"channel.chat.message","Twitch-Eventsub-Subscription-Version":"1"},body});
}
const SITE="site-default",DAY=86400000;
const account=userId=>({siteId:SITE,platform:"twitch",userId});
const points=(f,id)=>readChatbotPoints(f.env.DB,account(id));
const receipts=f=>f.sqlite.prepare("SELECT * FROM twitch_managed_chatbot_loyalty_receipts ORDER BY received_at_ms,message_id").all();
const ledger=f=>f.sqlite.prepare("SELECT * FROM chatbot_loyalty_ledger ORDER BY created_at_ms,source_key").all();
const limit=f=>f.sqlite.prepare("SELECT * FROM twitch_managed_chatbot_loyalty_limits WHERE site_id=?").get(SITE);
const deliver=async(f,options={})=>prepareManagedBotCommandNotification(f.env,SITE,await request(f.registration,options),options.when??now);
function noProvider(t){const old=globalThis.fetch;globalThis.fetch=()=>{throw Error("UNEXPECTED_PROVIDER_CALL");};t.after(()=>globalThis.fetch=old);}
const event=(id,userId,when,overrides={})=>({verified:true,siteId:SITE,platform:"twitch",channelId:"100",sourceChannelId:null,userId,messageId:id,occurredAtMs:when,text:"viewer's private chat",displayName:"Private Name",badges:[],...overrides});
function seedEarn(f,userId,messageId,delta,at){
 const balance=f.sqlite.prepare("SELECT balance FROM chatbot_loyalty_balances WHERE site_id=? AND platform='twitch' AND user_id=?").get(SITE,userId)?.balance??0;
 f.sqlite.prepare("INSERT INTO chatbot_loyalty_ledger(site_id,platform,user_id,source_key,kind,delta,balance_after,created_at_ms,earn_day) VALUES(?,'twitch',?,?,'earn',?,?,?,?)").run(SITE,userId,"activity:"+messageId,delta,balance+delta,at,Math.floor(at/DAY));
}

test("signed ordinary chat awards canonical virtual points and never contacts provider; no raw text stored",async t=>{
 const f=await setup(t);noProvider(t);
 const res=await deliver(f,{text:"PRIVATE_CHAT_PAYLOAD",displayName:"PRIVATE_DISPLAY",messageId:"chat-one",deliveryId:"delivery-one"});assert.equal(res.code,"ignored");
 assert.equal(await points(f,"300"),5);assert.equal(await points(f,"301"),0);
 const rows=ledger(f),meta=receipts(f);assert.equal(rows.length,1);assert.equal(rows[0].source_key,"activity:chat-one");assert.equal(rows[0].kind,"earn");assert.equal(meta.length,1);assert.equal(meta[0].outcome,"earned");
 assert.doesNotMatch(JSON.stringify({rows,meta}),/PRIVATE_CHAT_PAYLOAD|PRIVATE_DISPLAY|operator_access|tenant_access|root_secret|delivery-one/);
 assert.equal(limit(f).admitted_count,1);assert.equal(limit(f).retained_count,1);
 assert.equal((await readChatbotPointsHistory(f.env.DB,account("300")))[0].delta,5);
 assert.equal((await readChatbotPointsLeaderboard(f.env.DB,{siteId:SITE,platform:"twitch"}))[0].balance,5);
 assert.equal(f.sqlite.prepare("SELECT active_json FROM chatbot_configs WHERE site_id=?").get(SITE).active_json,null);
 assert.equal(f.sqlite.prepare("SELECT count(*) AS n FROM chatbot_reward_redemptions").get().n,0);
 assert.equal(f.sqlite.prepare("SELECT count(*) AS n FROM bot_connections").get().n,0);
});

test("authenticity, source/site binding, bot-loop, grant, and policy gates fail closed before writes",async t=>{
 const f=await setup(t);noProvider(t);
 for(const options of [{secretOverride:"invalid"},{sub:"foreign"},{sourceChannelId:"999"},{userId:"200"},{when:activatedAt-1}]){
  const req=await request(f.registration,options);
  assert.notEqual((await prepareManagedBotCommandNotification(f.env,SITE,req,now)).code,"reserved");
 }
 assert.equal((await prepareManagedBotCommandNotification(f.env,"site-other",await request(f.registration),now)).code,"disabled");
 assert.equal(ledger(f).length,0);assert.equal(receipts(f).length,0);
 f.env.TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY="disabled";
 assert.equal((await deliver(f)).code,"ignored");assert.equal(receipts(f).length,0);assert.ok(!f.reads.some(s=>s.includes("twitch_managed_chatbot_loyalty_limits")));
 f.env.TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY="enabled";
 const a=await readManagedCommandActivation(f.env.DB,SITE,now);assert.ok(a);
 assert.equal((await awardManagedBotLoyaltyActivity(f.env,{...a},event("false","300",now),"delivery-new",now)).status,"blocked");
 assert.equal((await awardManagedBotLoyaltyActivity(f.env,a,event("false","300",now,{verified:false}),"delivery-new",now)).status,"blocked");
 assert.equal((await awardManagedBotLoyaltyActivity(f.env,a,event("false","300",now,{text:"   "}),"delivery-new",now)).status,"blocked");
 f.sqlite.exec("UPDATE site_twitch_connections SET scopes_json='[]' WHERE site_id='site-default'");
 assert.equal((await awardManagedBotLoyaltyActivity(f.env,a,event("false","300",now),"delivery-new",now)).status,"blocked");
 assert.equal(ledger(f).length,0);assert.equal(receipts(f).length,0);
});

test("dedup independent of viewer/callback duplication, per-user cooldown and UTC daily cap",async t=>{
 const f=await setup(t);noProvider(t);
 await Promise.all([deliver(f,{messageId:"same",deliveryId:"first"}),deliver(f,{messageId:"same",deliveryId:"second",userId:"301"})]);
 assert.equal(receipts(f).length,1);const winner=receipts(f)[0];assert.equal(ledger(f).length,1);
 // The winning delivery could be either in a real concurrent isolate;
 // deterministically replay the winning ID with different message and user.
 await deliver(f,{messageId:"different",deliveryId:winner.user_id==="300"?"first":"second",userId:"302"});
 const actualDelivery=winner.delivery_hash;assert.match(actualDelivery,/^[0-9a-f]{64}$/);assert.equal(receipts(f).length,1);const before=receipts(f).length;
 // A second signed request using the winner's message ID is always blocked.
 await deliver(f,{messageId:"same",deliveryId:"third",userId:"303"});assert.equal(receipts(f).length,before);
 const user=winner.user_id;
 let at=winner.received_at_ms+100;
 await deliver(f,{messageId:"too-fast",deliveryId:"fast",userId:user,when:at});assert.equal(await points(f,user),5);
 at=winner.received_at_ms+31000;
 await deliver(f,{messageId:"second-earn",deliveryId:"d-second-earn",userId:user,when:at});assert.equal(await points(f,user),10);
 const last=receipts(f).find(r=>r.message_id==="second-earn");assert.ok(last);
 at=last.received_at_ms+31000;
 await deliver(f,{messageId:"cap-hit",deliveryId:"d-cap-hit",userId:user,when:at});assert.equal(await points(f,user),10);
 assert.equal(receipts(f).find(r=>r.message_id==="cap-hit").outcome,"user-cap");assert.ok(actualDelivery);
 // Isolated site ledger remains independent.
 assert.equal(await readChatbotPoints(f.env.DB,{siteId:"site-other",platform:"twitch",userId:user}),0);
});

test("existing canonical private-mode earnings preserve cross-mode dedup/cooldown and balance continuity",async t=>{
 const f=await setup(t);noProvider(t);
 // Existing canonical ledger, not private bot config; old private-mode source
 // keys remain globally equivalent for the same site/provider/user account.
 seedEarn(f,"300","prior",4,now-120000);
 await deliver(f,{messageId:"prior",deliveryId:"replay"});assert.equal(await points(f,"300"),4);assert.equal(receipts(f)[0].outcome,"duplicate");
 const after=receipts(f)[0].received_at_ms+31000;
 await deliver(f,{messageId:"new",deliveryId:"new",when:after});assert.equal(await points(f,"300"),9);
 seedEarn(f,"301","past-private",5,now-2000);
 await deliver(f,{messageId:"cooldown-cross-mode",deliveryId:"new2",userId:"301",when:now+1000});assert.equal(await points(f,"301"),5);
 assert.equal(receipts(f).find(r=>r.message_id==="cooldown-cross-mode").outcome,"cooldown");
 assert.equal(ledger(f).length,3);
});

test("exact active immutable policy and private self-balance context; draft edits cannot change earned amount",async t=>{
 const f=await setup(t);noProvider(t);const a=await readManagedCommandActivation(f.env.DB,SITE,now);assert.ok(a&&Object.isFrozen(a.loyalty));
 f.sqlite.prepare("UPDATE chatbot_configs SET draft_revision=2,draft_json=? WHERE site_id=?").run(JSON.stringify({...emptyDraft,loyalty:{enabled:true,award:100,dailyCap:100,minIntervalSeconds:30}}),SITE);
 await deliver(f,{messageId:"decide",deliveryId:"decide"});assert.equal(await points(f,"300"),5);
 const e=event("self","300",now);
 assert.equal(await readManagedLoyaltyBalance(f.env,a,e,now+100),5);
 assert.equal(await readManagedLoyaltyBalance(f.env,a,{...e,siteId:"site-other"},now+100),undefined);
 assert.equal(await readManagedLoyaltyBalance(f.env,{...a},e,now+100),undefined);
 assert.equal((await pauseManagedCommands(f.env,SITE,1,now+200)).code,"paused");
 assert.equal((await awardManagedBotLoyaltyActivity(f.env,a,event("paused","301",now+300),"paused-new",now+300)).status,"blocked");
 assert.equal(await readManagedLoyaltyBalance(f.env,a,e,now+300),undefined);assert.equal(await points(f,"301"),0);
});

test("shared site hard cap is latched once; managed quota precheck and retention never reopen cap or delete ledger",async t=>{
 const f=await setup(t);noProvider(t);f.sqlite.exec("BEGIN IMMEDIATE");
 try{for(let i=0;i<2000;i++)seedEarn(f,String(1000+i),"old-"+i,1,now+1);f.sqlite.exec("COMMIT");}catch(e){f.sqlite.exec("ROLLBACK");throw e;}
 // The shared hard-cap includes existing private/community activity.
 await deliver(f,{messageId:"site-cap",deliveryId:"site-cap",userId:"901",when:now+200});assert.equal(receipts(f)[0].outcome,"site-cap");assert.equal(ledger(f).length,2000);assert.equal(limit(f).shared_cap,1);
 const a=await readManagedCommandActivation(f.env.DB,SITE,now+300),reads=f.reads.length;
 assert.equal((await awardManagedBotLoyaltyActivity(f.env,a,event("capped","902",now+300),"capped",now+300)).reason,"budget-exhausted");
 assert.equal(f.reads.length-reads,1);assert.ok(f.reads.at(-1).includes("loyalty_limits"));assert.equal(receipts(f).length,1);
 const expiry=receipts(f)[0].expires_at_ms;
 assert.equal(await purgeManagedLoyaltyReceipts(f.env.DB,"site-other",expiry),0);
 assert.equal(await purgeManagedLoyaltyReceipts(f.env.DB,SITE,expiry-1),0);
 assert.equal(await purgeManagedLoyaltyReceipts(f.env.DB,SITE,expiry),1);assert.equal(receipts(f).length,0);assert.equal(ledger(f).length,2000);assert.equal(limit(f).admitted_count,1);assert.equal(limit(f).retained_count,0);
});

test("schema-off/missing migration remains fail-closed and ordinary commands unaffected",async t=>{
 const f=await setup(t,{schema:false,gate:false});noProvider(t);
 assert.equal((await deliver(f)).code,"ignored");assert.equal(await points(f,"300"),0);
 f.env.TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY="enabled";
 assert.equal((await deliver(f,{messageId:"different",deliveryId:"different"})).code,"ignored");assert.equal(await points(f,"300"),0);
});

function provider(t,{onRead=()=>Response.json({data:[subscription]}),onSend=()=>Response.json({data:[{is_sent:true,message_id:"sent-msg",drop_reason:null}]})}={}){
 const calls=[],old=globalThis.fetch;
 globalThis.fetch=async(url,input)=>{
  const u=new URL(url),method=input.method;assert.equal(input.redirect,"manual");assert.ok(input.signal);
  if(u.origin==="https://id.twitch.tv"&&u.pathname==="/oauth2/validate"){
   const token=input.headers.Authorization;calls.push({kind:"validate"});assert.equal(method,"GET");
   return Response.json(token.startsWith("OAuth operator_access")?operator:{client_id:"client",user_id:token==="OAuth tenant_access_b"?"101":"100",login:token==="OAuth tenant_access_b"?"creator2":"creator",scopes:["channel:bot"],expires_in:7200});
  }
  if(u.origin==="https://id.twitch.tv"&&u.pathname==="/oauth2/token"){
   calls.push({kind:"app-token"});assert.equal(method,"POST");return Response.json({access_token:"app_access",expires_in:7200,token_type:"bearer"});
  }
  assert.equal(u.origin,"https://api.twitch.tv");assert.equal(input.headers.Authorization,"Bearer app_access");
  if(u.pathname==="/helix/eventsub/subscriptions"){calls.push({kind:"read"});assert.equal(method,"GET");return onRead(u.searchParams.get("subscription_id"));}
  assert.equal(u.pathname,"/helix/chat/messages");assert.equal(method,"POST");calls.push({kind:"send",body:JSON.parse(input.body)});
  return onSend();
 };
 t.after(()=>globalThis.fetch=old);return calls;
}

test("explicit signed self-balance command renders only invoking viewer's current balance after reservation",async t=>{
 const f=await setup(t,{command:{trigger:"points",aliases:[],template:"Pontjaid: {{points.balance}}"}});const calls=provider(t);
 seedEarn(f,"301","other-viewer",100,now-120000);
 await deliver(f,{messageId:"earned-one",deliveryId:"earned-one",userId:"300"});assert.equal(await points(f,"300"),5);
 const res=await deliver(f,{messageId:"my-points",deliveryId:"my-points",userId:"300",when:now+1000,text:"!points"});
 assert.equal(res.code,"reserved");assert.deepEqual(calls,[]);
 await res.dispatch();await res.dispatch();
 const send=calls.filter(c=>c.kind==="send");assert.equal(send.length,1);assert.deepEqual(send[0].body,{broadcaster_id:"100",sender_id:"200",message:"Pontjaid: 5",reply_parent_message_id:"my-points",for_source_only:true});
 assert.equal(await points(f,"300"),5);assert.equal(await points(f,"301"),100);assert.ok(ledger(f).every(row=>row.kind==="earn"));
 // The loyalty gate off after admission cannot authorize a provider POST.
 const next=await deliver(f,{messageId:"next-balance",deliveryId:"next-balance",userId:"302",when:now+32000,text:"!points"});
 assert.equal(next.code,"reserved");f.env.TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY="disabled";const before=calls.length;await next.dispatch();assert.equal(calls.length,before);
});

test("points spend remains unsupported; managed site attempt quota is an independent bounded guard",async t=>{
 const f=await setup(t);noProvider(t);
 const a=await readManagedCommandActivation(f.env.DB,SITE,now);assert.ok(a);
 assert.equal((await awardManagedBotLoyaltyActivity(f.env,a,event("seed","300",now),"seed",now)).status,"applied");
 f.sqlite.prepare("UPDATE twitch_managed_chatbot_loyalty_limits SET admitted_count=500 WHERE site_id=?").run(SITE);
 const before=f.reads.length;
 assert.equal((await awardManagedBotLoyaltyActivity(f.env,a,event("capped","301",now+1000),"capped",now+1000)).reason,"budget-exhausted");assert.equal(f.reads.length-before,1);
 assert.equal(await points(f,"301"),0);
 const raw={...emptyDraft,loyalty:policy,commands:[{id:"buy",trigger:"buy",template:"spend",pointsCost:1}]};
 f.sqlite.prepare("UPDATE chatbot_configs SET draft_revision=2,draft_json=? WHERE site_id=?").run(JSON.stringify(raw),SITE);
 const activated=await activateManagedCommands(f.env,SITE,2,1,now+2000);assert.equal(activated.active,false);assert.ok(activated.issues.some(i=>i.reasons.includes("points_cost")),JSON.stringify(activated));
 assert.ok(ledger(f).every(row=>row.kind==="earn"));
});

test("managed receipt UTC-day rollover preserves cross-midnight per-user cooldown",async t=>{
 const f=await setup(t);noProvider(t);
 const a=await readManagedCommandActivation(f.env.DB,SITE,now-300);assert.ok(a);
 assert.equal((await awardManagedBotLoyaltyActivity(f.env,a,event("early","300",now-300),"early",now-300)).status,"applied");
 const prev=limit(f);assert.equal(prev.utc_day,Math.floor(now/DAY)-1);
 assert.equal((await awardManagedBotLoyaltyActivity(f.env,a,event("midnight-fast","300",now+1000),"midnight-fast",now+1000)).status,"blocked");
 assert.equal((await awardManagedBotLoyaltyActivity(f.env,a,event("midnight-new-viewer","301",now+2000),"midnight-new-viewer",now+2000)).status,"applied");
 assert.equal(limit(f).utc_day,Math.floor(now/DAY));assert.equal(limit(f).admitted_count,1);assert.equal(limit(f).retained_count,2);assert.equal(await points(f,"300"),5);assert.equal(await points(f,"301"),5);
});

test("atomic managed earning rechecks grant/activation inside final SQL after budget read",async t=>{
 const f=await setup(t);noProvider(t);const a=await readManagedCommandActivation(f.env.DB,SITE,now);assert.ok(a);
 const prepare=f.env.DB.prepare.bind(f.env.DB);let changed=false;
 f.env.DB.prepare=sql=>{
  if(!changed&&sql.includes("INSERT INTO twitch_managed_chatbot_loyalty_receipts")){changed=true;f.sqlite.exec("UPDATE site_twitch_connections SET scopes_json='[]' WHERE site_id='site-default'");}
  return prepare(sql);
 };
 assert.equal((await awardManagedBotLoyaltyActivity(f.env,a,event("fenced","300",now),"fenced",now)).status,"blocked");
 assert.equal(changed,true);assert.equal(ledger(f).length,0);assert.equal(receipts(f).length,0);
});

test("balance change during verified provider preflight cancels the command's stale self-balance",async t=>{
 const f=await setup(t,{command:{trigger:"points",aliases:[],template:"Pontjaid: {{points.balance}}"}});
 const calls=provider(t,{onRead:()=>{seedEarn(f,"300","other-act",7,now+1000);return Response.json({data:[subscription]});}});
 const res=await deliver(f,{messageId:"check-points",deliveryId:"check-points",text:"!points"});assert.equal(res.code,"reserved");
 await res.dispatch();assert.equal(calls.filter(c=>c.kind==="send").length,0);assert.equal(await points(f,"300"),12);assert.ok(ledger(f).every(row=>row.kind==="earn"));
});

test("two verified tenants award the same logical message and viewer IDs independently; balance, retention and archive are isolated",async t=>{
 const f=await setup(t,{second:true});noProvider(t);
 const a=await readManagedCommandActivation(f.env.DB,SITE,now),b=await readManagedCommandActivation(f.env.DB,"site-other",now);
 assert.ok(a);assert.ok(b);
 assert.notEqual((await prepareManagedBotCommandNotification(f.env,"site-other",await request(f.registration),now)).code,"reserved");
 assert.equal(ledger(f).length,0);
 const ea=event("same-message","300",now),eb={...ea,siteId:"site-other",channelId:"101"};
 assert.equal((await awardManagedBotLoyaltyActivity(f.env,a,ea,"same-delivery",now)).status,"applied");
 assert.equal((await awardManagedBotLoyaltyActivity(f.env,b,eb,"same-delivery",now)).status,"applied");
 assert.equal(await readManagedLoyaltyBalance(f.env,a,ea,now+100),5);
 assert.equal(await readManagedLoyaltyBalance(f.env,b,eb,now+100),7);
 assert.equal(await readManagedLoyaltyBalance(f.env,a,eb,now+100),undefined);
 assert.equal((await awardManagedBotLoyaltyActivity(f.env,a,eb,"foreign-delivery",now+100)).status,"blocked");
 assert.equal(await points(f,"300"),5);
 assert.equal(await readChatbotPoints(f.env.DB,{siteId:"site-other",platform:"twitch",userId:"300"}),7);
 const rows=receipts(f);assert.equal(rows.length,2);
 assert.notEqual(rows[0].delivery_hash,rows[1].delivery_hash);
 const expiry=rows.find(r=>r.site_id===SITE).expires_at_ms;
 assert.equal(await purgeManagedLoyaltyReceipts(f.env.DB,SITE,expiry),1);
 assert.equal(receipts(f).length,1);assert.equal(receipts(f)[0].site_id,"site-other");
 f.sqlite.exec("UPDATE sites SET status='archived' WHERE id='site-other'");
 assert.equal(await readManagedLoyaltyBalance(f.env,b,eb,now+100),undefined);
 assert.equal((await awardManagedBotLoyaltyActivity(f.env,b,{...eb,messageId:"after-archive",occurredAtMs:now+31000},"new-delivery",now+31000)).status,"blocked");
 assert.equal(ledger(f).length,2);
});

const balanceFlow=(overrides={})=>({schemaVersion:1,id:"perks",enabled:true,trigger:{kind:"chat.keyword",reference:"perks"},entry:"threshold",nodes:[{id:"threshold",kind:"condition",variable:"points.balance",operator:"gte",value:6},{id:"yes",kind:"action",action:{kind:"chat.reply",text:"Eligible perks"}},{id:"no",kind:"action",action:{kind:"chat.reply",text:"Keep collecting"}}],edges:[{from:"threshold",to:"yes",when:"true"},{from:"threshold",to:"no",when:"false"}],...overrides});
const cmdReceipts=f=>f.sqlite.prepare("SELECT site_id,message_id,state FROM twitch_managed_chatbot_command_receipts ORDER BY site_id,message_id").all();
const postCalls=calls=>calls.filter(c=>c.kind==="send");
test("managed balance-conditioned keyword automation activates only with opted-in loyalty; cost and credit actions remain unavailable",async t=>{
 const f=await setup(t,{active:false,flows:[balanceFlow()]}),calls=provider(t);
 f.env.TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY="disabled";
 const denied=await activateManagedCommands(f.env,SITE,1,0,now+100);assert.equal(denied.active,false);assert.ok(denied.issues.some(i=>i.reasons.includes("flow_not_supported")));assert.equal(calls.length,0);
 f.env.TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY="enabled";
 const accepted=await activateManagedCommands(f.env,SITE,1,0,now+200);assert.equal(accepted.active,true,JSON.stringify(accepted));
 const admitted=await deliver(f,{text:"perks",when:now+1000});assert.equal(admitted.code,"reserved");
 assert.equal(postCalls(calls).length,0);
 await admitted.dispatch();assert.equal(postCalls(calls)[0].body.message,"Keep collecting");
 assert.ok(ledger(f).every(row=>row.kind==="earn"));
});
test("two independently signed tenant balance-conditioned flows choose only their own viewer's ledger and preserve colliding IDs",async t=>{
 const f=await setup(t,{second:true,flows:[balanceFlow()]}),calls=provider(t,{onRead:id=>Response.json({data:[id==="sub-1"?subscription:{...subscription,id:"sub-2",condition:{broadcaster_user_id:"101",user_id:"200"}}]})});
 const registrationB=(await readCurrentManagedRegistration(f.env.DB,"site-other")).record;
 seedEarn(f,"301","other-viewer",100,now-120000);
 const opts={text:"perks",messageId:"same-message",deliveryId:"same-delivery",userId:"300"};
 assert.notEqual((await prepareManagedBotCommandNotification(f.env,"site-other",await request(f.registration,opts),now)).code,"reserved");
 const a=await deliver(f,opts),b=await prepareManagedBotCommandNotification(f.env,"site-other",await request(registrationB,opts),now);
 assert.equal(a.code,"reserved");assert.equal(b.code,"reserved");assert.equal(postCalls(calls).length,0);
 assert.ok(!f.reads.some(sql=>sql.includes("AS balance WHERE")),"self-balance read occurs only after receipt reservation");
 await a.dispatch();await b.dispatch();await b.dispatch();
 assert.deepEqual(postCalls(calls).map(c=>[c.body.broadcaster_id,c.body.message,c.body.for_source_only]),[["100","Keep collecting",true],["101","Eligible perks",true]]);
 assert.deepEqual(cmdReceipts(f).map(r=>[r.site_id,r.message_id,r.state]),[[SITE,"same-message","sent"],["site-other","same-message","sent"]]);
 assert.equal(await points(f,"300"),5);assert.equal(await readChatbotPoints(f.env.DB,{siteId:"site-other",platform:"twitch",userId:"300"}),7);
 assert.ok(ledger(f).every(row=>row.kind==="earn"));
});
for(const graph of [true,false]){
 test("final atomic balance proof blocks drift for "+(graph?"keyword graph":"free command"),async t=>{
  const f=await setup(t,graph?{flows:[balanceFlow()]}:{command:{trigger:"points",aliases:[],template:"Points: {{points.balance}}"}}),calls=provider(t);
  const a=await deliver(f,{text:graph?"perks":"!points"});assert.equal(a.code,"reserved");
  const original=f.env.DB.prepare.bind(f.env.DB);let raced=false;
  f.env.DB.prepare=sql=>{if(sql.includes("UPDATE twitch_managed_chatbot_command_receipts SET state='sending'")&&sql.includes("balanceEligibility")){seedEarn(f,"300","raced",7,now+1000);raced=true;}return original(sql);};
  await a.dispatch();assert.equal(raced,true);assert.equal(postCalls(calls).length,0);assert.equal(cmdReceipts(f)[0].state,"cancelled");assert.equal(await points(f,"300"),12);assert.ok(ledger(f).every(row=>row.kind==="earn"));
  await a.dispatch();assert.equal(postCalls(calls).length,0);
 });
}
test("gate-off, missing balance storage and stopped keyword branches never send or fall through",async t=>{
 const flow=balanceFlow({nodes:[{id:"threshold",kind:"condition",variable:"points.balance",operator:"gte",value:6},{id:"yes",kind:"action",action:{kind:"chat.reply",text:"Eligible"}},{id:"no",kind:"stop"}]});
 const f=await setup(t,{flows:[flow,balanceFlow({id:"fallback",entry:"yes",nodes:[{id:"yes",kind:"action",action:{kind:"chat.reply",text:"Fallback"}}],edges:[]})]}),calls=provider(t);
 const first=await deliver(f,{text:"perks"});assert.equal(first.code,"reserved");await first.dispatch();assert.equal(calls.length,0);assert.equal(cmdReceipts(f)[0].state,"cancelled");
 const second=await deliver(f,{messageId:"next",deliveryId:"next",text:"perks",when:now+61000});assert.equal(second.code,"reserved");f.env.TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY="disabled";await second.dispatch();assert.equal(calls.length,0);
 f.env.TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY="enabled";
 const third=await deliver(f,{messageId:"third",deliveryId:"third",text:"perks",when:now+122000});assert.equal(third.code,"reserved");
 const prepare=f.env.DB.prepare.bind(f.env.DB);
 f.env.DB.prepare=sql=>{if(sql.includes("AS balance WHERE"))throw Error("unavailable ledger");return prepare(sql);};
 await third.dispatch();assert.equal(calls.length,0);assert.ok(cmdReceipts(f).every(r=>r.state==="cancelled"));
});

test("managed free self-balance site link and stream command final claim fits combined D1 parameter bound",async t=>{
 const f=await setup(t,{command:{template:"{{points.balance}} {{stream.game}} {{site.url}}"}});
 seedEarn(f,"300","balance-seed",20,now-120000);
 const a=await readManagedCommandActivation(f.env.DB,SITE,now);assert.ok(a);
 const claim=await reserveManagedCommandSend(f.env.DB,a,{userId:"300",messageId:"mixed",deliveryId:"mixed",occurredAtMs:now},{commandId:"greet",globalCooldownSeconds:0,userCooldownSeconds:0},now);
 assert.equal(claim.ok,true);
 const stream={liveState:"live",observedAt:now,gameId:"123",gameName:"Fortnite",startedAt:new Date(now-100000).toISOString()};
 assert.equal(await confirmManagedCommandSendCurrent(f.env.DB,a,claim.reservation,now+1,stream,"example.test"),false,"no account sample");
 assert.equal(await confirmManagedCommandSendCurrent(f.env.DB,a,claim.reservation,now+1,stream,"example.test",20),true);
 assert.equal(await confirmManagedCommandSendCurrent(f.env.DB,a,claim.reservation,now+1,stream,"example.test",20),false);
});

const saveManagedReward=async(f,site=SITE,changes={})=>saveChatbotReward(f.env.DB,{siteId:site},{rewardId:"gift",expectedRevision:0,title:"Tenant gift",description:"Private fulfillment notes",cost:10,enabled:true,stock:1,cooldownSeconds:60,startsAtMs:null,endsAtMs:null,actorId:"admin",nowMs:now-1000,...changes});
const viewerSetup=(t,options={})=>setup(t,{viewerRewards:true,viewerSchema:true,viewerGate:true,...options});
const rewardRows=f=>f.sqlite.prepare("SELECT site_id,redemption_id,user_id,reward_id,cost,status FROM chatbot_reward_redemptions ORDER BY site_id,redemption_id").all();
const rewardProofs=f=>f.sqlite.prepare("SELECT * FROM twitch_managed_chatbot_reward_claims ORDER BY site_id,redemption_id").all();
test("managed viewer policy activation requires explicit opt-in flag and full 0070 guard installation",async t=>{
 const f=await setup(t,{active:false,viewerRewards:true,viewerGate:true}),calls=provider(t);
 assert.equal(await managedViewerRewardsReady(f.env),false);
 assert.equal((await activateManagedCommands(f.env,SITE,1,0,now)).active,false);assert.equal(calls.length,0);
 const sql=migration("0070_twitch_managed_viewer_rewards");
 f.sqlite.exec(sql.replace("DROP TRIGGER IF EXISTS chatbot_reward_reservation_guard;",""));
 assert.equal(await managedViewerRewardsReady(f.env),false,"old private-only guard remains while partial candidate installed");
 f.sqlite.exec(sql);assert.equal(await managedViewerRewardsReady(f.env),true);
 f.env.TWITCH_MANAGED_BOT_VIEWER_REWARDS_SCHEMA_READY="disabled";
 assert.equal((await activateManagedCommands(f.env,SITE,1,0,now)).active,false);
 f.env.TWITCH_MANAGED_BOT_VIEWER_REWARDS_SCHEMA_READY="enabled";
 const status=await activateManagedCommands(f.env,SITE,1,0,now+100);assert.equal(status.active,true,JSON.stringify(status));
 // Activation records request time plus actual elapsed work. Use its exact
 // persisted timestamp, rather than assuming a loaded runner finishes in 100ms.
 const committed=f.sqlite.prepare("SELECT activated_at_ms,updated_at_ms,activation_version FROM twitch_managed_chatbot_command_activations WHERE site_id=?").get(SITE);
 assert.ok(Number.isSafeInteger(committed.activated_at_ms)&&committed.activated_at_ms>=now+100);assert.equal(committed.updated_at_ms,committed.activated_at_ms);assert.equal(committed.activation_version,1);
 assert.equal(await readManagedCommandActivation(f.env.DB,SITE,committed.activated_at_ms-1),null);
 assert.equal((await readManagedCommandActivation(f.env.DB,SITE,committed.activated_at_ms)).viewerRewards,true);
});
test("managed signed viewers redeem one manual canonical reward per site with colliding IDs and independent balances",async t=>{
 const f=await viewerSetup(t,{second:true}),calls=provider(t,{onRead:id=>Response.json({data:[id==="sub-1"?subscription:{...subscription,id:"sub-2",condition:{broadcaster_user_id:"101",user_id:"200"}}]})});
 assert.equal((await saveManagedReward(f)).status,"applied");assert.equal((await saveManagedReward(f,"site-other",{title:"Other reward",cost:6})).status,"applied");
 seedEarn(f,"300","seed",20,now-120000);
 const bReg=(await readCurrentManagedRegistration(f.env.DB,"site-other")).record,options={messageId:"same-viewer-reward",deliveryId:"same-reward-delivery",text:"!bevált gift"};
 assert.notEqual((await prepareManagedBotCommandNotification(f.env,"site-other",await request(f.registration,options),now)).code,"reserved");
 const a=await deliver(f,options),b=await prepareManagedBotCommandNotification(f.env,"site-other",await request(bReg,options),now);
 assert.equal(a.code,"reserved");assert.equal(b.code,"reserved");assert.equal(rewardRows(f).length,0,"no debit before ACK");assert.equal(calls.length,0);
 await Promise.all([a.dispatch(),a.dispatch()]);await b.dispatch();
 assert.deepEqual(rewardRows(f).map(r=>[r.site_id,r.cost,r.status]),[[SITE,10,"reserved"],["site-other",6,"reserved"]]);
 assert.equal(rewardProofs(f).length,2);assert.notEqual(rewardRows(f)[0].redemption_id,rewardRows(f)[1].redemption_id);
 assert.equal(await points(f,"300"),15);assert.equal(await readChatbotPoints(f.env.DB,{siteId:"site-other",platform:"twitch",userId:"300"}),1);
 assert.deepEqual(postCalls(calls).map(c=>[c.body.broadcaster_id,c.body.message,c.body.for_source_only]),[["100","SANCI jutalom lefoglalva: gift (10 pont). Kézi teljesítésre vár.",true],["101","SANCI jutalom lefoglalva: gift (6 pont). Kézi teljesítésre vár.",true]]);
 assert.notEqual((await deliver(f,options)).code,"reserved");assert.equal(ledger(f).filter(r=>r.kind==="spend").length,2);
 assert.doesNotMatch(JSON.stringify(rewardProofs(f)),/same-viewer-reward|Private fulfillment notes|same-reward-delivery/);
});
test("managed reward rejects quote/activation drift at atomic claim and preserves manual reservation when acknowledgement fails",async t=>{
 const f=await viewerSetup(t),calls=provider(t,{onSend:()=>{throw Error("lost acknowledgement")}});
 await saveManagedReward(f,SITE,{stock:null});seedEarn(f,"300","seed",80,now-120000);
 let a=await deliver(f,{text:"!bevalt gift"});assert.equal(a.code,"reserved");
 const prepare=f.env.DB.prepare.bind(f.env.DB);let raced=false;
 f.env.DB.prepare=sql=>{if(sql.includes("INSERT INTO twitch_managed_chatbot_reward_claims")&&!raced){raced=true;f.sqlite.exec("UPDATE chatbot_reward_catalog SET revision=2,cost=12 WHERE site_id='site-default' AND reward_id='gift'");}return prepare(sql);};
 await a.dispatch();assert.equal(raced,true);assert.equal(rewardRows(f).length,0);assert.equal(await points(f,"300"),85);
 a=await deliver(f,{text:"!bevalt gift",messageId:"second",deliveryId:"second",when:now+61000});assert.equal(a.code,"reserved");await a.dispatch();
 assert.equal(rewardRows(f).length,1);assert.equal(rewardRows(f)[0].status,"reserved");assert.equal(await points(f,"300"),78);
 const n=postCalls(calls).length;await a.dispatch();assert.equal(postCalls(calls).length,n);
 const row=rewardRows(f)[0];
 f.sqlite.prepare("UPDATE chatbot_loyalty_balances SET balance=1000000 WHERE site_id=? AND user_id='300'").run(SITE);
 const blocked=await resolveChatbotReward(f.env.DB,{siteId:SITE},{redemptionId:row.redemption_id,expectedStatus:"reserved",decision:"confirmed_failed",actorId:"admin",reason:"manual",nowMs:now+62000});
 assert.equal(blocked.status,"blocked");assert.equal(rewardRows(f)[0].status,"reserved","full balance requires later manual reconciliation; no false fulfillment/refund");
});
test("managed signed reward fails closed on revoked exact grant during final local reservation",async t=>{
 const f=await viewerSetup(t),calls=provider(t);await saveManagedReward(f,SITE);seedEarn(f,"300","seed",20,now-120000);
 const a=await deliver(f,{text:"!bevalt gift"});assert.equal(a.code,"reserved");const prepare=f.env.DB.prepare.bind(f.env.DB);let changed=false;
 f.env.DB.prepare=sql=>{if(sql.includes("INSERT INTO twitch_managed_chatbot_reward_claims")){changed=true;f.sqlite.exec("UPDATE site_twitch_connections SET scopes_json='[]' WHERE site_id='site-default'");}return prepare(sql);};
 await a.dispatch();assert.equal(changed,true);assert.equal(rewardRows(f).length,0);assert.equal(postCalls(calls).length,0);assert.equal(await points(f,"300"),25);
});
test("0070 preserves canonical private guard and denies forged managed proof or stale receipt",async t=>{
 const f=await viewerSetup(t);await saveManagedReward(f);seedEarn(f,"300","seed",20,now-120000);
 assert.throws(()=>f.sqlite.prepare("INSERT INTO twitch_managed_chatbot_reward_claims VALUES(?,?,?,?,?,?)").run(SITE,"viewer-"+"f".repeat(64),"e".repeat(64),"gift",1,now),/managed_reward_inactive/);
 assert.equal(rewardRows(f).length,0);
 f.sqlite.exec("UPDATE chatbot_configs SET active_revision=1,active_json=draft_json,paused=0 WHERE site_id='site-default'; INSERT INTO bot_connections VALUES('site-default','connected','100','201'); INSERT INTO chatbot_subscriptions VALUES('site-default','enabled','private-sub','100','201','https://example.test/');");
 assert.equal((await reserveChatbotReward(f.env.DB,account("300"),{rewardId:"gift",expectedRewardRevision:1,redemptionId:"private-redemption",actorId:"admin",nowMs:now})).status,"applied");
 assert.equal(await points(f,"300"),10);assert.equal(rewardProofs(f).length,0);
});

test("managed viewer fixed shortcuts list only local public catalog and caller balance; malformed shortcut cannot debit",async t=>{
 const f=await viewerSetup(t,{second:true}),calls=provider(t);
 await saveManagedReward(f);await saveManagedReward(f,"site-other",{rewardId:"foreign",title:"Foreign"});
 seedEarn(f,"300","seed",20,now-120000);
 assert.equal((await deliver(f,{text:"!bevalt gift 999"})).code,"ignored");
 const a=await deliver(f,{text:"!jutalmak",messageId:"catalog",deliveryId:"catalog",when:now+1000});assert.equal(a.code,"reserved");await a.dispatch();
 const msg=postCalls(calls)[0].body.message;assert.match(msg,/gift.*10 pont/);assert.doesNotMatch(msg,/Private fulfillment notes|Foreign|foreign/);
 const tooFast=await deliver(f,{text:"!pont",messageId:"fast",deliveryId:"fast",when:now+3000});assert.notEqual(tooFast.code,"reserved");
 // The production cooldown uses real elapsed dispatch time in addition to the signed timestamp.
 // Keep the accepted fixture strictly beyond 15 s, not at a millisecond-sensitive boundary.
 const b=await deliver(f,{text:"!pont",messageId:"balance",deliveryId:"balance",when:now+17000});assert.equal(b.code,"reserved");await b.dispatch();
 assert.match(postCalls(calls)[1].body.message,/25\./);assert.equal(rewardRows(f).length,0);
});

// REVIEW ONLY: the candidate has no runtime admission flag. Manually seed an
// exact hypothetical future activation to test the SQL primitive in isolation.
const costHoldRows=f=>f.sqlite.prepare("SELECT * FROM twitch_managed_chatbot_cost_holds ORDER BY site_id,receipt_nonce").all();
function costAdjust(f,site,user,delta,key,at=now){
 const balance=f.sqlite.prepare("SELECT balance FROM chatbot_loyalty_balances WHERE site_id=? AND platform='twitch' AND user_id=?").get(site,user)?.balance??0;
 f.sqlite.prepare("INSERT INTO chatbot_loyalty_ledger(site_id,platform,user_id,source_key,kind,delta,balance_after,created_at_ms,actor_id,reason) VALUES(?,'twitch',?,?,'adjust',?,?,?,'test-admin','fixture')").run(site,user,key,delta,balance+delta,at);
}
function costReceipt(f,site,n,user="300",at=now){
 const a=f.sqlite.prepare("SELECT * FROM twitch_managed_chatbot_command_activations WHERE site_id=?").get(site),nonce=(site===SITE?"a":"b")+n.toString(16).padStart(63,"0");
 f.sqlite.prepare("INSERT INTO twitch_managed_chatbot_command_receipts(site_id,channel_user_id,message_id,delivery_id,attempt_id,activation_version,draft_revision,nonce,user_id,command_id,state,occurred_at_ms,reserved_at_ms,lease_until_ms,expires_at_ms,finalized_at_ms) VALUES(?,?,?,?,?,?,?,?,?,?,'reserved',?,?,?,?,NULL)")
  .run(site,a.channel_user_id,"cost-message-"+n,"cost-delivery-"+n,a.attempt_id,a.activation_version,a.draft_revision,nonce,user,"greet",at,at,at+30000,at+172800000);
 return nonce;
}
const claimCost=(f,site,nonce)=>f.sqlite.prepare("UPDATE twitch_managed_chatbot_command_receipts SET state='sending' WHERE site_id=? AND nonce=? AND state='reserved'").run(site,nonce);
const finishCost=(f,site,nonce,state,at=now+1000)=>f.sqlite.prepare("UPDATE twitch_managed_chatbot_command_receipts SET state=?,finalized_at_ms=? WHERE site_id=? AND nonce=? AND state='sending'").run(state,at,site,nonce);
const costBalance=(f,site,user="300")=>f.sqlite.prepare("SELECT balance FROM chatbot_loyalty_balances WHERE site_id=? AND platform='twitch' AND user_id=?").get(site,user)?.balance??0;

test("0071 cost escrow candidate holds at exact sending claim; confirmed sent settles once; colliding tenant/viewer IDs stay isolated",async t=>{
 const f=await setup(t,{command:{pointsCost:30},second:true,costCandidate:true,costMarker:true});
 costAdjust(f,SITE,"300",60,"initial-a");costAdjust(f,"site-other","300",50,"initial-b");
 const a=costReceipt(f,SITE,1),b=costReceipt(f,"site-other",1);
 assert.equal(claimCost(f,SITE,a).changes,1);assert.equal(claimCost(f,"site-other",b).changes,1);
 assert.deepEqual(costHoldRows(f).map(x=>[x.site_id,x.user_id,x.cost,x.state]),[[SITE,"300",30,"held"],["site-other","300",30,"held"]]);
 assert.equal(costBalance(f,SITE),60);assert.equal(costBalance(f,"site-other"),50);
 assert.throws(()=>costAdjust(f,SITE,"300",-31,"overspend-a"),/managed_cost_unavailable/);
 assert.throws(()=>costAdjust(f,"site-other","300",-21,"overspend-b"),/managed_cost_unavailable/);
 costAdjust(f,"site-other","300",-20,"available-b");
 assert.equal(finishCost(f,SITE,a,"sent").changes,1);
 assert.equal(finishCost(f,SITE,a,"sent").changes,0);
 assert.equal(costBalance(f,SITE),30);assert.equal(costBalance(f,"site-other"),30);
 assert.equal(finishCost(f,"site-other",b,"dropped").changes,1);assert.equal(costBalance(f,"site-other"),30);
 assert.equal(ledger(f).filter(x=>x.kind==="spend").length,1);
 assert.deepEqual(costHoldRows(f).map(x=>x.state),["settled","released"]);
 assert.throws(()=>f.sqlite.prepare("UPDATE twitch_managed_chatbot_cost_holds SET state='released' WHERE site_id=?").run(SITE),/managed_cost_hold_transition_invalid/);
 assert.throws(()=>f.sqlite.prepare("DELETE FROM twitch_managed_chatbot_cost_holds WHERE site_id=?").run(SITE),/managed_cost_hold_immutable/);
 assert.throws(()=>f.sqlite.prepare("INSERT INTO chatbot_loyalty_ledger(site_id,platform,user_id,source_key,kind,delta,balance_after,created_at_ms) VALUES(?,'twitch','300','spend:managedcmd:fake','spend',-1,29,?)").run(SITE,now+1000),/managed_cost_settlement_invalid/);
 assert.throws(()=>f.sqlite.prepare("INSERT INTO chatbot_loyalty_ledger(site_id,platform,user_id,source_key,kind,delta,balance_after,created_at_ms,reversal_of) VALUES(?,'twitch','300','refund:fake','refund',30,60,?,?)").run(SITE,now+1001,"spend:managedcmd:"+a),/managed_cost_settlement_invalid/);
 // Unrelated private message source beginning with the same word is untouched.
 f.sqlite.prepare("INSERT INTO chatbot_loyalty_ledger(site_id,platform,user_id,source_key,kind,delta,balance_after,created_at_ms) VALUES(?,'twitch','300','spend:managedcmd-private','spend',-1,29,?)").run(SITE,now+1001);
});

test("0071 cost escrow candidate preserves cap headroom, releases only definite no-send, and retains uncertainty/crash across receipt expiry",async t=>{
 const f=await setup(t,{command:{pointsCost:10},costCandidate:true,costMarker:true});costAdjust(f,SITE,"300",999990,"initial");
 const a=costReceipt(f,SITE,1);assert.equal(claimCost(f,SITE,a).changes,1);
 costAdjust(f,SITE,"300",10,"earn-to-cap");
 assert.equal(finishCost(f,SITE,a,"rate_limited").changes,1);assert.equal(costBalance(f,SITE),1000000);
 // 429 global throttle must expire before another claim.
 const b=costReceipt(f,SITE,2,"300",now+62000),c=costReceipt(f,SITE,3,"300",now+62000);
 assert.equal(claimCost(f,SITE,b).changes,1);assert.equal(claimCost(f,SITE,c).changes,1);
 assert.equal(finishCost(f,SITE,b,"uncertain",now+63000).changes,1);
 assert.equal(f.sqlite.prepare("DELETE FROM twitch_managed_chatbot_command_receipts WHERE site_id=? AND expires_at_ms<=?").run(SITE,now+172862000).changes,3);
 assert.deepEqual(costHoldRows(f).map(x=>x.state),["released","review_required","review_required"]);
 assert.equal(costBalance(f,SITE),1000000);assert.equal(ledger(f).filter(x=>x.kind==="spend"||x.kind==="refund").length,0);
 assert.throws(()=>costAdjust(f,SITE,"300",-999981,"spend-held"),/managed_cost_unavailable/);
 costAdjust(f,SITE,"300",-999980,"spend-available");
 assert.equal(costBalance(f,SITE),20);
});

test("0071 cost escrow candidate fails closed without opt-in, with insufficient funds and revoked tenant connection; signed paid commands remain blocked",async t=>{
 const f=await setup(t,{command:{pointsCost:10},costCandidate:true,second:true});noProvider(t);
 costAdjust(f,SITE,"300",100,"initial-a");costAdjust(f,"site-other","300",5,"initial-b");
 const a=costReceipt(f,SITE,1);
 assert.throws(()=>claimCost(f,SITE,a),/managed_cost_receipt_invalid/);assert.equal(costHoldRows(f).length,0);
 const paid=await deliver(f,{text:"!hello PRIVATE_VIEWER_ARGUMENT",messageId:"signed-paid",deliveryId:"signed-delivery"});
 assert.notEqual(paid.code,"reserved");assert.equal(costBalance(f,SITE)>=100,true);
 // Test fixture only: add the future marker while preserving original lineage.
 f.sqlite.prepare("UPDATE twitch_managed_chatbot_command_activations SET activation_version=activation_version+1,compiled_commands_json=json_set(compiled_commands_json,'$.managedCostCommandsV1.enabled',json('true')),activated_at_ms=?,updated_at_ms=?").run(now,now);
 const b=costReceipt(f,"site-other",2,"300",now+1000);
 assert.throws(()=>claimCost(f,"site-other",b),/managed_cost_hold_invalid/);
 const c=costReceipt(f,SITE,3,"300",now+1000);
 f.sqlite.prepare("UPDATE site_twitch_connections SET status='revoked' WHERE site_id=?").run(SITE);
 assert.throws(()=>claimCost(f,SITE,c),/managed_cost_receipt_invalid/);
 assert.equal(costHoldRows(f).length,0);assert.equal(ledger(f).filter(x=>x.kind==="spend").length,0);
 assert.doesNotMatch(JSON.stringify(ledger(f)),/PRIVATE_VIEWER_ARGUMENT|operator_access|tenant_access/);
});

test("0071 cost escrow candidate bounds unresolved per-viewer holds separately in each tenant; cancel releases a slot",async t=>{
 const f=await setup(t,{command:{pointsCost:1},costCandidate:true,costMarker:true,second:true});
 costAdjust(f,SITE,"300",100,"initial-a");costAdjust(f,"site-other","300",100,"initial-b");
 const ids=[];
 for(let n=1;n<=4;n++){const a=costReceipt(f,SITE,n);ids.push(a);assert.equal(claimCost(f,SITE,a).changes,1);}
 const fifth=costReceipt(f,SITE,5);
 assert.throws(()=>claimCost(f,SITE,fifth),/managed_cost_hold_invalid/);
 const independent=costReceipt(f,"site-other",1);assert.equal(claimCost(f,"site-other",independent).changes,1);
 assert.equal(finishCost(f,SITE,ids[0],"cancelled").changes,1);assert.equal(claimCost(f,SITE,fifth).changes,1);
 assert.equal(costHoldRows(f).filter(x=>x.site_id===SITE&&x.state==="held").length,4);
 assert.equal(costBalance(f,SITE),100);assert.equal(costBalance(f,"site-other"),100);
});

async function reviewFixture(t,applyReview=true,extra={}){
 const f=await setup(t,{command:{pointsCost:30},second:true,costCandidate:true,costMarker:true,d1TotalChanges:true,...extra});
 f.sqlite.exec(`CREATE TABLE users(id TEXT PRIMARY KEY,role TEXT,is_active INTEGER);
  CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,expires_at TEXT);
  INSERT INTO users VALUES('admin-a','admin',1),('admin-b','admin',1),('editor-b','admin',1);
  INSERT INTO sessions VALUES('session-a','admin-a','2030-01-02T00:00:00.000Z'),('session-b','admin-b','2030-01-02T00:00:00.000Z'),('session-editor','editor-b','2030-01-02T00:00:00.000Z');`);
 f.sqlite.exec(migration("0026_site_memberships"));
 // Independent memberships despite global admin account roles.
 f.sqlite.exec(`DELETE FROM site_memberships WHERE site_id='site-default' AND user_id<>'admin-a';
  INSERT INTO site_memberships(site_id,user_id,role,status) VALUES('site-other','admin-b','admin','active'),('site-other','editor-b','editor','active');`);
 if(applyReview)f.sqlite.exec(migration("0072_twitch_managed_cost_hold_review"));
 f.env.TWITCH_MANAGED_BOT_COST_HOLD_REVIEW_SCHEMA_READY="enabled";
 const actor=(siteId,userId,hash)=>{const hostname=siteId===SITE?"example.test":"other.test";return {userId,sessionHash:hash,host:{origin:"https://"+hostname,hostname,siteId,requiresVerifiedDomain:true}};};
 const a=actor(SITE,"admin-a","session-a"),b=actor("site-other","admin-b","session-b"),editor=actor("site-other","editor-b","session-editor");
 return {...f,a,b,editor,actor};
}
const reviewRows=f=>f.sqlite.prepare("SELECT * FROM twitch_managed_chatbot_cost_reviews ORDER BY site_id,receipt_nonce").all();
const reviewInput=(receiptNonce,decision="confirmed_sent",expectedUpdatedAtMs=now+1000,reason="Verified by operator")=>({receiptNonce,decision,expectedUpdatedAtMs,reason});
const reviewTime=now+2000;
function uncertainCost(f,site,n,at=now){const id=costReceipt(f,site,n,"300",at);assert.equal(claimCost(f,site,id).changes,1);assert.equal(finishCost(f,site,id,"uncertain",at+1000).changes,1);return id;}

test("0072 cost review keeps two tenants' available balances and audit scoped; only exact confirmed outcome settles once",async t=>{
 const f=await reviewFixture(t);noProvider(t);
 assert.equal(await managedCostHoldReviewReady(f.env),true);
 assert.deepEqual(await listManagedCostHolds(f.env,SITE,f.a,reviewTime),[]);
 costAdjust(f,SITE,"300",100,"initial-a");costAdjust(f,"site-other","300",50,"initial-b");
 const a=uncertainCost(f,SITE,1),b=uncertainCost(f,"site-other",1);
 assert.deepEqual(await readManagedCostAvailability(f.env,SITE,"300",f.a,reviewTime),{balance:100,held:30,available:70});
 assert.deepEqual(await readManagedCostAvailability(f.env,"site-other","300",f.b,reviewTime),{balance:50,held:30,available:20});
 assert.equal(await listManagedCostHolds(f.env,SITE,f.b,reviewTime),null);
 assert.equal(await readManagedCostAvailability(f.env,"site-other","300",f.a,reviewTime),null);
 assert.equal((await listManagedCostHolds(f.env,SITE,f.a,reviewTime))[0].receiptNonce,a);
 assert.equal((await listManagedCostHolds(f.env,"site-other",f.b,reviewTime))[0].receiptNonce,b);
 assert.deepEqual(await resolveManagedCostHold(f.env,SITE,f.a,reviewInput(b),reviewTime),{ok:false,code:"not_found_or_conflict"});
 assert.deepEqual(await resolveManagedCostHold(f.env,"site-other",f.editor,reviewInput(b),reviewTime),{ok:false,code:"not_found_or_conflict"});
 assert.deepEqual(await resolveManagedCostHold(f.env,SITE,f.a,reviewInput(a,"confirmed_sent",now),reviewTime),{ok:false,code:"not_found_or_conflict"});
 const settled=await resolveManagedCostHold(f.env,SITE,f.a,reviewInput(a),reviewTime);
 assert.equal(settled.ok,true);assert.equal(settled.code,"resolved");assert.equal(settled.hold.state,"settled");assert.equal(settled.hold.reviewedBy,"admin-a");
 assert.equal((await resolveManagedCostHold(f.env,SITE,f.a,reviewInput(a),reviewTime+1)).code,"duplicate");
 assert.deepEqual(await resolveManagedCostHold(f.env,SITE,f.a,reviewInput(a,"confirmed_not_sent"),reviewTime+1),{ok:false,code:"not_found_or_conflict"});
 const released=await resolveManagedCostHold(f.env,"site-other",f.b,reviewInput(b,"confirmed_not_sent"),reviewTime);
 assert.equal(released.code,"resolved");assert.equal(released.hold.state,"released");
 assert.deepEqual(await readManagedCostAvailability(f.env,SITE,"300",f.a,reviewTime),{balance:70,held:0,available:70});
 assert.deepEqual(await readManagedCostAvailability(f.env,"site-other","300",f.b,reviewTime),{balance:50,held:0,available:50});
 assert.deepEqual(reviewRows(f).map(x=>[x.site_id,x.actor_id,x.decision]),[[SITE,"admin-a","confirmed_sent"],["site-other","admin-b","confirmed_not_sent"]]);
 assert.equal(ledger(f).filter(x=>x.kind==="spend").length,1);assert.equal(ledger(f).filter(x=>x.kind==="refund").length,0);
 assert.throws(()=>f.sqlite.prepare("UPDATE twitch_managed_chatbot_cost_reviews SET reason='forged' WHERE site_id=?").run(SITE),/managed_cost_review_immutable/);
 assert.throws(()=>f.sqlite.prepare("DELETE FROM twitch_managed_chatbot_cost_reviews WHERE site_id=?").run(SITE),/managed_cost_review_immutable/);
});

test("0072 cost review blocks absent flag/schema, expired/copied sessions, forged host, role revocation during final write",async t=>{
 const f=await reviewFixture(t,false);noProvider(t);
 assert.equal(await managedCostHoldReviewReady(f.env),false);
 f.sqlite.exec(migration("0072_twitch_managed_cost_hold_review"));
 f.env.TWITCH_MANAGED_BOT_COST_HOLD_REVIEW_SCHEMA_READY="disabled";assert.equal(await managedCostHoldReviewReady(f.env),false);
 assert.equal(await listManagedCostHolds(f.env,SITE,f.a,reviewTime),null);
 f.env.TWITCH_MANAGED_BOT_COST_HOLD_REVIEW_SCHEMA_READY="enabled";assert.equal(await managedCostHoldReviewReady(f.env),true);
 costAdjust(f,SITE,"300",100,"initial-a");const a=uncertainCost(f,SITE,1);
 const input=reviewInput(a);
 const copied=f.actor(SITE,"admin-a","session-b"),forged={...f.a,host:{...f.a.host,origin:"https://other.test"}};
 assert.equal(await listManagedCostHolds(f.env,SITE,copied,reviewTime),null);
 assert.deepEqual(await resolveManagedCostHold(f.env,SITE,forged,input,reviewTime),{ok:false,code:"not_found_or_conflict"});
 f.sqlite.prepare("UPDATE sessions SET expires_at=? WHERE token_hash='session-a'").run(new Date(now).toISOString());
 assert.deepEqual(await resolveManagedCostHold(f.env,SITE,f.a,input,reviewTime),{ok:false,code:"not_found_or_conflict"});
 f.sqlite.prepare("UPDATE sessions SET expires_at='2030-01-02T00:00:00.000Z' WHERE token_hash='session-a'").run();
 const real=f.env.DB;
 f.env.DB={prepare(sql){
  if(sql.startsWith("INSERT INTO twitch_managed_chatbot_cost_reviews"))f.sqlite.prepare("UPDATE site_memberships SET role='viewer' WHERE site_id=? AND user_id='admin-a'").run(SITE);
  return real.prepare(sql);
 }};
 assert.deepEqual(await resolveManagedCostHold(f.env,SITE,f.a,input,reviewTime),{ok:false,code:"not_found_or_conflict"});
 assert.equal(reviewRows(f).length,0);assert.equal(costHoldRows(f)[0].state,"review_required");assert.equal(costBalance(f,SITE),100);
 f.sqlite.prepare("UPDATE site_memberships SET role='admin' WHERE site_id=? AND user_id='admin-a'").run(SITE);
 f.env.DB={prepare(sql){
  if(sql.startsWith("INSERT INTO twitch_managed_chatbot_cost_reviews"))f.sqlite.prepare("UPDATE site_domains SET status='revoked' WHERE site_id=?").run(SITE);
  return real.prepare(sql);
 }};
 assert.deepEqual(await resolveManagedCostHold(f.env,SITE,f.a,input,reviewTime),{ok:false,code:"not_found_or_conflict"});
 assert.equal(reviewRows(f).length,0);assert.equal(costBalance(f,SITE),100);
});

test("0072 cost review rejects held/unverified result, preserves 0071 settlement, and safely reconciles crash after receipt purge",async t=>{
 const f=await reviewFixture(t);noProvider(t);
 costAdjust(f,SITE,"300",60,"initial");
 const a=costReceipt(f,SITE,1),b=costReceipt(f,SITE,2);
 assert.equal(claimCost(f,SITE,a).changes,1);assert.equal(claimCost(f,SITE,b).changes,1);
 assert.deepEqual(await resolveManagedCostHold(f.env,SITE,f.a,reviewInput(a,"confirmed_sent",now),reviewTime),{ok:false,code:"not_found_or_conflict"});
 assert.equal(finishCost(f,SITE,a,"sent").changes,1);assert.equal(costBalance(f,SITE),30);
 const expired=now+172800000;assert.equal(f.sqlite.prepare("DELETE FROM twitch_managed_chatbot_command_receipts WHERE site_id=? AND expires_at_ms<=?").run(SITE,expired).changes,2);
 f.sqlite.prepare("UPDATE sessions SET expires_at='2030-01-04T00:00:00.000Z' WHERE token_hash='session-a'").run();
 assert.deepEqual(await readManagedCostAvailability(f.env,SITE,"300",f.a,expired+1),{balance:30,held:30,available:0});
 assert.equal((await resolveManagedCostHold(f.env,SITE,f.a,reviewInput(b,"confirmed_not_sent",expired),expired+1)).code,"resolved");
 assert.deepEqual(await readManagedCostAvailability(f.env,SITE,"300",f.a,expired+1),{balance:30,held:0,available:30});
 assert.equal(ledger(f).filter(x=>x.kind==="spend").length,1);
 const blocked=await deliver(f,{text:"!hello PRIVATE_VIEWER_ARGUMENT",messageId:"still-paid-blocked",deliveryId:"still-paid-blocked-delivery"});
 assert.notEqual(blocked.code,"reserved");
 assert.doesNotMatch(JSON.stringify(reviewRows(f)),/PRIVATE_VIEWER_ARGUMENT|operator_access|session-a|tenant_access/);
});

test("signed managed paid command atomically holds on exact final claim then settles once; two tenants with colliding IDs",async t=>{
 const f=await reviewFixture(t);f.env.TWITCH_MANAGED_BOT_COST_COMMAND_RUNTIME_READY="enabled";
 assert.equal(await managedCostCommandsReady(f.env),true);
 const other=(await readCurrentManagedRegistration(f.env.DB,"site-other")).record;
 costAdjust(f,SITE,"300",100,"initial-a");costAdjust(f,"site-other","300",50,"initial-b");
 let count=0;
 const calls=provider(t,{onRead:id=>Response.json({data:[id==="sub-2"?{...subscription,id:"sub-2",condition:{broadcaster_user_id:"101",user_id:"200"}}:subscription]}),onSend:()=>{
  count++;const h=costHoldRows(f).filter(x=>x.state==="held");assert.equal(h.length,1);assert.equal(h[0].cost,30);
  assert.equal(costBalance(f,h[0].site_id),h[0].site_id===SITE?105:57);
  return count===1?Response.json({data:[{is_sent:true,message_id:"sent-msg",drop_reason:null}]}):Response.json({data:[{is_sent:false,drop_reason:{code:"msg_rejected"}}]});
 }});
 const opts={text:"!hello PRIVATE_ARGUMENT",messageId:"same-paid",deliveryId:"same-paid-delivery"};
 const a=await deliver(f,opts),b=await prepareManagedBotCommandNotification(f.env,"site-other",await request(other,opts),now);
 assert.equal(a.code,"reserved");assert.equal(b.code,"reserved");assert.equal(calls.length,0);assert.equal(costHoldRows(f).length,0);
 assert.notEqual((await prepareManagedBotCommandNotification(f.env,"site-other",await request(f.registration,opts),now)).code,"reserved");
 await a.dispatch();await a.dispatch();await b.dispatch();
 assert.equal(count,2);assert.equal(costBalance(f,SITE),75);assert.equal(costBalance(f,"site-other"),57);
 assert.deepEqual(costHoldRows(f).map(x=>[x.site_id,x.state]),[[SITE,"settled"],["site-other","released"]]);
 assert.equal(ledger(f).filter(x=>x.kind==="spend").length,1);assert.equal(ledger(f).filter(x=>x.kind==="refund").length,0);
 assert.notEqual((await deliver(f,opts)).code,"reserved");
 assert.doesNotMatch(JSON.stringify(costHoldRows(f)),/PRIVATE_ARGUMENT|operator_access|tenant_access/);
});

test("signed paid command uncertainty retains held points; stage-off preserves held availability and prevents replay",async t=>{
 const f=await reviewFixture(t);f.env.TWITCH_MANAGED_BOT_COST_COMMAND_RUNTIME_READY="enabled";
 costAdjust(f,SITE,"300",100,"initial");
 const calls=provider(t,{onSend:()=>{throw Error("transport uncertain");}});
 const a=await deliver(f,{text:"!hello first",messageId:"unknown-one",deliveryId:"unknown-one"});assert.equal(a.code,"reserved");await a.dispatch();await a.dispatch();
 assert.equal(calls.filter(x=>x.kind==="send").length,1);assert.equal(costBalance(f,SITE),105);
 assert.equal(costHoldRows(f)[0].state,"review_required");
 const active=await readManagedCommandActivation(f.env.DB,SITE,now+1000);
 // Flag changes never make outstanding holds spendable.
 f.env.TWITCH_MANAGED_BOT_COST_COMMAND_RUNTIME_READY="disabled";
 const before=calls.length;
 assert.equal(await readManagedLoyaltyBalance(f.env,active,event("self","300",now+1000),now+1000),75);
 assert.notEqual((await deliver(f,{text:"!hello again",messageId:"next-paid",deliveryId:"next-paid",when:now+1000})).code,"reserved");assert.equal(calls.length,before);
 const review=await resolveManagedCostHold(f.env,SITE,f.a,reviewInput(costHoldRows(f)[0].receipt_nonce,"confirmed_not_sent",costHoldRows(f)[0].updated_at_ms),now+2000);
 assert.equal(review.ok,true);assert.equal(costBalance(f,SITE),105);assert.equal(costHoldRows(f)[0].state,"released");
});

test("signed paid command fails closed on insufficient balance, final atomic balance drift, revocation and stage removal",async t=>{
 const f=await reviewFixture(t);f.env.TWITCH_MANAGED_BOT_COST_COMMAND_RUNTIME_READY="enabled";const calls=provider(t);
 const poor=await deliver(f,{text:"!hello poor",messageId:"poor-id",deliveryId:"poor-delivery",userId:"301"});assert.equal(poor.code,"reserved");await poor.dispatch();assert.equal(calls.length,0);
 costAdjust(f,SITE,"300",40,"initial");
 const a=await deliver(f,{text:"!hello drift",messageId:"drift-id",deliveryId:"drift-delivery",when:now+1000});assert.equal(a.code,"reserved");
 const real=f.env.DB;f.env.DB={prepare(sql){
  if(sql.includes("UPDATE twitch_managed_chatbot_command_receipts SET state='sending'")){costAdjust(f,SITE,"300",-20,"final-drift",now+1001);}
  return real.prepare(sql);
 }};
 await a.dispatch();assert.equal(calls.filter(x=>x.kind==="send").length,0);assert.equal(costHoldRows(f).length,0);f.env.DB=real;
 costAdjust(f,SITE,"300",100,"restored");
 const b=await deliver(f,{text:"!hello revoke",messageId:"revoke-id",deliveryId:"revoke-delivery",when:now+2000});assert.equal(b.code,"reserved");
 f.env.TWITCH_MANAGED_BOT_COST_COMMAND_RUNTIME_READY="disabled";await b.dispatch();assert.equal(calls.filter(x=>x.kind==="send").length,0);
 f.env.TWITCH_MANAGED_BOT_COST_COMMAND_RUNTIME_READY="enabled";
 const c=await deliver(f,{text:"!hello revoke",messageId:"channel-revoke",deliveryId:"channel-revoke-delivery",when:now+3000});assert.equal(c.code,"reserved");
 f.sqlite.prepare("UPDATE site_twitch_connections SET status='revoked' WHERE site_id=?").run(SITE);await c.dispatch();
 assert.equal(calls.filter(x=>x.kind==="send").length,0);assert.equal(costHoldRows(f).length,0);
});

test("managed paid command activation requires separate flags, complete review schema, loyalty and no same-command balance variable",async t=>{
 const f=await reviewFixture(t);const calls=provider(t);
 const a=await readManagedCommandActivation(f.env.DB,SITE,now);assert.equal(a.costCommands,true);
 const draft={...emptyDraft,loyalty:policy,commands:[{id:"greet",trigger:"hello",template:"Points reward",pointsCost:30}]};
 f.sqlite.prepare("UPDATE chatbot_configs SET draft_revision=2,draft_json=? WHERE site_id=?").run(JSON.stringify(draft),SITE);
 const off=await activateManagedCommands(f.env,SITE,2,1,now+1000,f.a);assert.equal(off.code,"unsupported_draft");assert.equal(calls.length,0);
 f.env.TWITCH_MANAGED_BOT_COST_COMMAND_RUNTIME_READY="enabled"; const on=await activateManagedCommands(f.env,SITE,2,1,now+1000,f.a);assert.equal(on.active,true);
 const published=await readManagedCommandActivation(f.env.DB,SITE,now+2000);assert.equal(published.costCommands,true);assert.equal(published.draftRevision,2);
 f.sqlite.prepare("UPDATE chatbot_configs SET draft_revision=3,draft_json=? WHERE site_id=?").run(JSON.stringify({...draft,commands:[{...draft.commands[0],template:"{{points.balance}}"}]}),SITE);
 assert.equal((await activateManagedCommands(f.env,SITE,3,2,now+2000,f.a)).code,"unsupported_draft");
});

test("managed viewer reward availability never spends an unresolved paid-command hold",async t=>{
 const f=await reviewFixture(t,true,{viewerRewards:true,viewerGate:true});
 f.env.TWITCH_MANAGED_BOT_COST_COMMAND_RUNTIME_READY="enabled";
 let sends=0;const calls=provider(t,{onSend:()=>{if(++sends===1)throw Error("uncertain paid command");return Response.json({data:[{is_sent:true,message_id:"sent-msg",drop_reason:null}]});}});
 costAdjust(f,SITE,"300",45,"initial");await saveManagedReward(f,SITE,{cost:25});
 const paid=await deliver(f,{text:"!hello paid",messageId:"paid-unresolved",deliveryId:"paid-unresolved"});assert.equal(paid.code,"reserved");await paid.dispatch();
 assert.equal(costBalance(f,SITE),50);assert.equal(costHoldRows(f)[0].state,"review_required");
 const unavailable=await deliver(f,{text:"!bevalt gift",messageId:"reward-unavailable",deliveryId:"reward-unavailable",when:now+1000});assert.equal(unavailable.code,"reserved");await unavailable.dispatch();
 assert.equal(rewardRows(f).length,0);assert.equal(costBalance(f,SITE),50);
 assert.match(postCalls(calls).at(-1).body.message,/most nem váltható be/);
 await saveManagedReward(f,SITE,{cost:20,expectedRevision:1,nowMs:now+2000});
 const available=await deliver(f,{text:"!bevalt gift",messageId:"reward-available",deliveryId:"reward-available",when:now+17000});assert.equal(available.code,"reserved");await available.dispatch();
 assert.equal(rewardRows(f).length,1);assert.equal(rewardRows(f)[0].cost,20);assert.equal(costBalance(f,SITE),30);
 assert.match(postCalls(calls).at(-1).body.message,/lefoglalva/);
 assert.equal(ledger(f).filter(x=>x.kind==="spend").length,1);assert.equal(costHoldRows(f)[0].state,"review_required");
});

test("paid stage refuses incomplete schema and revocation immediately after hold claim releases without POST",async t=>{
 const incomplete=await reviewFixture(t,false);incomplete.env.TWITCH_MANAGED_BOT_COST_COMMAND_RUNTIME_READY="enabled";
 const f=await reviewFixture(t);f.env.TWITCH_MANAGED_BOT_COST_COMMAND_RUNTIME_READY="enabled";
 const calls=provider(t);
 assert.equal(await managedCostCommandsReady(incomplete.env),false);
 assert.notEqual((await deliver(incomplete,{text:"!hello incomplete"})).code,"reserved");assert.equal(calls.length,0);
 costAdjust(f,SITE,"300",100,"initial");
 const pending=await deliver(f,{text:"!hello revoked",messageId:"post-claim-revoked",deliveryId:"post-claim-revoked"});assert.equal(pending.code,"reserved");
 const real=f.env.DB;let raced=false;f.env.DB={prepare(sql){
  if(sql.startsWith("SELECT 1 AS held FROM twitch_managed_chatbot_cost_holds")){assert.equal(costHoldRows(f)[0].state,"held");raced=true;f.sqlite.prepare("UPDATE site_twitch_connections SET status='revoked' WHERE site_id=?").run(SITE);}
  return real.prepare(sql);
 }};
 await pending.dispatch();
 assert.equal(raced,true);assert.equal(postCalls(calls).length,0);assert.equal(costHoldRows(f)[0].state,"released");assert.equal(costBalance(f,SITE),105);
 assert.equal(ledger(f).filter(x=>x.kind==="spend"||x.kind==="refund").length,0);
});


test("D1-style nested trigger changes never inflate primary expired paid receipt purge count",async t=>{
 const f=await reviewFixture(t);noProvider(t);
 costAdjust(f,SITE,"300",100,"initial");
 const id=costReceipt(f,SITE,1);assert.equal(claimCost(f,SITE,id).changes,1);
 assert.equal(await purgeManagedCommandReceipts(f.env.DB,SITE,now+172800000),1);
 assert.equal(costHoldRows(f)[0].state,"review_required");
 assert.equal(await purgeManagedCommandReceipts(f.env.DB,SITE,now+172800000),0);
});
