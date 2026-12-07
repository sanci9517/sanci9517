import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {createHmac} from "node:crypto";
import {twitchChatbotWebhook} from "../src/routes/integrations/twitch-chatbot.ts";
import {readManagedRegistrationChannel,reserveManagedRegistration,submitManagedRegistration,persistCorrelatedManagedRegistrationObservation,readCurrentManagedRegistration,readManagedRegistrationCorrelation,isManagedRegistrationCorrelationComplete} from "../src/core/twitch-managed-bot-registration-store.ts";
import {deriveManagedTwitchEventSubSecret} from "../src/core/twitch-managed-bot-eventsub-correlation.ts";

const SITE="site-default",CALLBACK="https://creator.test/api/integrations/twitch/chatbot/webhook";
const ROOT="test-only-managed-eventsub-root-secret-not-production",PRIVATE="test-private-signature-secret";
const ATTEMPT="a".repeat(32),SUB="provider-sub";
function fixture(t,{managedSchema=true,correlation=true}={}){
 const db=new DatabaseSync(":memory:");t.after(()=>db.close());
 db.exec(`PRAGMA foreign_keys=ON;CREATE TABLE sites(id TEXT PRIMARY KEY);INSERT INTO sites VALUES('site-default'),('other');
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT NOT NULL UNIQUE REFERENCES sites(id),broadcaster_id TEXT NOT NULL,status TEXT NOT NULL,scopes_json TEXT NOT NULL,access_token_ciphertext TEXT NOT NULL,access_token_iv TEXT NOT NULL,refresh_token_ciphertext TEXT NOT NULL,refresh_token_iv TEXT NOT NULL,access_token_expires_at TEXT NOT NULL,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT);
 INSERT INTO site_twitch_connections VALUES('channel-a','site-default','100','connected','["channel:bot"]','fake-encrypted-token','iv','fake-refresh','iv','2999-01-01T01:00:00Z',NULL,NULL,NULL);
 INSERT INTO site_twitch_connections VALUES('channel-b','other','101','connected','["channel:bot"]','fake-token-b','iv','fake-refresh-b','iv','2999-01-01T01:00:00Z',NULL,NULL,NULL);`);
 function migration(name){db.exec(readFileSync(new URL("../scripts/pending/"+name,import.meta.url),"utf8"))}
 migration("0043_chatbot_foundation.sql");
 if(managedSchema){
  migration("0054_twitch_managed_bot_registration.sql");migration("0055_twitch_managed_bot_operator_grant.sql");
  if(correlation){migration("0057_twitch_managed_bot_registration_correlation.sql");migration("0058_twitch_managed_chatbot_commands.sql");migration("0060_twitch_managed_registration_recovery.sql");migration("0061_twitch_managed_registration_paired_recovery.sql");}
 }
 const start=Date.now()-2000;
 if(managedSchema)db.prepare("INSERT INTO twitch_managed_bot_operator_grant VALUES(1,1,1,'ready','client','200',?,?,?,?,?)").run(start-1000,start+3600000,start+600000,"fake-operator","a".repeat(16));
 let onWrite,dispatch=0;const sqlLog=[];
 const DB={prepare(sql){sqlLog.push(sql);return {bind(...args){return {first:async()=>db.prepare(sql).get(...args)??null,run:async()=>{onWrite?.(sql);return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}},all:async()=>({results:db.prepare(sql).all(...args)})}}}},async batch(stmts){db.exec("BEGIN");try{const results=[];for(const stmt of stmts)results.push(await stmt.run());db.exec("COMMIT");return results}catch(e){db.exec("ROLLBACK");throw e}}};
 const env={DB,TWITCH_MANAGED_BOT_ENABLED:"enabled",TWITCH_MANAGED_BOT_SCHEMA_READY:"enabled",TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE:"d1",TWITCH_MANAGED_BOT_REGISTRATION_READY:"enabled",TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL:CALLBACK,TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET:ROOT,TWITCH_CHATBOT_EVENTSUB_SECRET:PRIVATE};
 const call=(req,siteId=SITE)=>twitchChatbotWebhook(req,env,siteId,{waitUntil(){dispatch++;throw Error("managed notification must not dispatch")}});
 const legacy=()=>db.prepare("INSERT INTO chatbot_subscriptions VALUES(?,?,?,?,?,?,?)").run(SITE,null,"100","200",CALLBACK,"registering",Date.now());
 return {db,DB,env,start,call,legacy,sqlLog,hook:fn=>{onWrite=fn},dispatch:()=>dispatch};
}
async function submitted(f,siteId=SITE){
 const c=await readManagedRegistrationChannel(f.DB,siteId);assert.equal(c.ok,true);
 const identity={siteId,channelConnectionId:c.channel.connectionId,channelUserId:c.channel.channelUserId,channelGeneration:c.channel.generation,operatorGeneration:"1",botUserId:"200",clientId:"client",callback:CALLBACK};
 const snapshot={...identity,enabled:true,channelConnected:true,conflict:false},grant={...identity,validatedAtMs:f.start,expiresAtMs:f.start+3600000,channelScopes:["channel:bot"],botScopes:["user:bot","user:read:chat","user:write:chat"]};
 const reserve=await reserveManagedRegistration(f.DB,snapshot,grant,ATTEMPT,f.start);assert.equal(reserve.ok,true);
 const submit=await submitManagedRegistration(f.DB,reserve.record,snapshot,grant,f.start+1);assert.equal(submit.ok,true);
 return {record:submit.record,snapshot};
}
const observation={attemptId:ATTEMPT,id:SUB,type:"channel.chat.message",version:"1",broadcasterId:"100",botId:"200",callback:CALLBACK,status:"webhook_callback_verification_pending"};
function request(secret,{kind="challenge",id=SUB,delivery="delivery-proof",time=Date.now()-20,url=CALLBACK,bodyCallback=CALLBACK,channel="100",bot="200",invalid=false,completeNotification=false}={}){
 const status=kind==="challenge"?"webhook_callback_verification_pending":kind==="revocation"?"authorization_revoked":"enabled";
 const body=JSON.stringify({...kind==="challenge"?{challenge:"signed-challenge-text"}:kind==="notification"?{event:{broadcaster_user_id:channel,chatter_user_id:"999",message:{text:"confidential private payload"},...(completeNotification?{message_id:"event-message",chatter_user_name:"Viewer",badges:[]}: {})}}:{},subscription:{id,status,type:"channel.chat.message",version:"1",condition:{broadcaster_user_id:channel,user_id:bot},transport:{method:"webhook",callback:bodyCallback}}});
 const stamp=new Date(time).toISOString(),sig=createHmac("sha256",secret).update(delivery+stamp+body).digest("hex");
 return new Request(url,{method:"POST",headers:{"Twitch-Eventsub-Message-Id":delivery,"Twitch-Eventsub-Message-Timestamp":stamp,"Twitch-Eventsub-Message-Signature":"sha256="+(invalid?"0".repeat(64):sig),"Twitch-Eventsub-Message-Type":kind==="challenge"?"webhook_callback_verification":kind,"Twitch-Eventsub-Subscription-Type":"channel.chat.message","Twitch-Eventsub-Subscription-Version":"1"},body});
}
async function assertEmpty(response,status){assert.equal(response.status,status);assert.equal(await response.text(),"");}
test("gated real webhook persists early per-attempt challenge before acknowledgement; retries safe, no runtime effects",async t=>{
 const f=fixture(t),{record,snapshot}=await submitted(f),secret=await deriveManagedTwitchEventSubSecret(ROOT,record);
 const first=await f.call(request(secret));assert.equal(first.status,200);assert.equal(await first.text(),"signed-challenge-text");assert.equal(first.headers.get("cache-control"),"no-store");
 const current=(await readCurrentManagedRegistration(f.DB,SITE)).record;assert.equal(current.state,"submitted");assert.equal(current.subscriptionId,null);
 assert.equal((await readManagedRegistrationCorrelation(f.DB,SITE,ATTEMPT)).evidence.challengeSubscriptionId,SUB);
 assert.equal(await isManagedRegistrationCorrelationComplete(f.DB,current,Date.now()),false);
 const retry=await f.call(request(secret,{delivery:"retry-delivery"}));assert.equal(retry.status,200);
 assert.equal(await retry.text(),"signed-challenge-text");
 assert.equal(f.db.prepare("SELECT count(*) n FROM twitch_managed_registration_challenge_proofs").get().n,1);
 const late=await persistCorrelatedManagedRegistrationObservation(f.DB,current,snapshot,observation,Date.now());assert.equal(late.record.state,"verified");
 assert.equal(await isManagedRegistrationCorrelationComplete(f.DB,late.record,Date.now()),true);
 await assertEmpty(await f.call(request(secret,{kind:"notification"})),403);
 // Valid subscriptions may receive notifications before the runtime is
 // enabled. Acknowledge only exact authenticated messages, with no effects.
 await assertEmpty(await f.call(request(secret,{kind:"notification",completeNotification:true})),204);
 await assertEmpty(await f.call(request(secret,{kind:"notification",completeNotification:true,invalid:true})),403);
 await assertEmpty(await f.call(request(PRIVATE,{kind:"notification",completeNotification:true})),403);
 await assertEmpty(await f.call(request(secret,{kind:"notification",completeNotification:true,id:"wrong-sub"})),403);
 assert.equal(f.dispatch(),0);assert.equal(f.db.prepare("SELECT count(*) n FROM chatbot_subscriptions").get().n,0);
 assert.doesNotMatch(JSON.stringify(f.db.prepare("SELECT * FROM twitch_managed_registration_challenge_proofs").all()),/signed-challenge-text|test-only/);
});
test("response-first completes after HMAC challenge; signed revocation persists despite expired grants and repeats",async t=>{
 const f=fixture(t),{record,snapshot}=await submitted(f),secret=await deriveManagedTwitchEventSubSecret(ROOT,record);
 const response=await persistCorrelatedManagedRegistrationObservation(f.DB,record,snapshot,observation,Date.now()-30);assert.equal(response.record.state,"pending_verification");
 const proof=await f.call(request(secret));assert.equal(proof.status,200);assert.equal(await proof.text(),"signed-challenge-text");
 const complete=(await readCurrentManagedRegistration(f.DB,SITE)).record;assert.equal(complete.state,"verified");assert.equal(await isManagedRegistrationCorrelationComplete(f.DB,complete,Date.now()),true);
 f.db.exec("UPDATE twitch_managed_bot_operator_grant SET generation=2,revision=2,status='uncertain'");
 f.db.exec("UPDATE site_twitch_connections SET status='revoked' WHERE site_id='site-default'");
 await assertEmpty(await f.call(request(secret,{kind:"revocation",delivery:"revoked-delivery"})),204);
 await assertEmpty(await f.call(request(secret,{kind:"revocation",delivery:"revoked-retry"})),204);
 assert.equal((await readManagedRegistrationCorrelation(f.DB,SITE,ATTEMPT)).evidence.revoked,true);
 assert.equal(await isManagedRegistrationCorrelationComplete(f.DB,complete,Date.now()),false);
 assert.equal(f.db.prepare("SELECT count(*) n FROM twitch_managed_registration_revocation_proofs").get().n,1);
 assert.equal(f.dispatch(),0);
});
test("managed binding never falls back to private HMAC; malformed or forged proof never writes",async t=>{
 const f=fixture(t),{record}=await submitted(f),secret=await deriveManagedTwitchEventSubSecret(ROOT,record);
 // Deliberately simulate a pre-existing legacy row, which must not receive
 // a valid legacy challenge when managed selection is already occupied.
 f.legacy();
 await assertEmpty(await f.call(request(PRIVATE)),403);
 await assertEmpty(await f.call(request(secret,{invalid:true})),403);
 await assertEmpty(await f.call(request(secret,{channel:"999"})),403);
 await assertEmpty(await f.call(request(secret,{bodyCallback:"https://other.test/api/integrations/twitch/chatbot/webhook"})),403);
 await assertEmpty(await f.call(request(secret,{url:CALLBACK+"?ignored=1"})),503);
 await assertEmpty(await f.call(request(secret,{url:CALLBACK.replace("creator.test","other.test")})),503);
 await assertEmpty(await f.call(request(secret,{kind:"notification"})),403);
 await assertEmpty(await f.call(request(secret),"other"),403);
 assert.equal(f.db.prepare("SELECT count(*) n FROM twitch_managed_registration_challenge_proofs").get().n,0);
 assert.equal(f.db.prepare("SELECT subscription_id FROM chatbot_subscriptions").get().subscription_id,null);
 assert.equal(f.dispatch(),0);
});
test("each disabled/misconfigured gate blocks occupied managed site without fallback or response data",async t=>{
 const f=fixture(t),{record}=await submitted(f),secret=await deriveManagedTwitchEventSubSecret(ROOT,record);
 f.legacy();
 for(const [field,value] of [["TWITCH_MANAGED_BOT_ENABLED","true"],["TWITCH_MANAGED_BOT_REGISTRATION_READY","true"],["TWITCH_MANAGED_BOT_CREDENTIAL_SOURCE","env"],["TWITCH_MANAGED_BOT_EVENTSUB_ROOT_SECRET",PRIVATE],["TWITCH_MANAGED_BOT_REGISTRATION_CALLBACK_URL",CALLBACK+"?broken=1"]]){
  const original=f.env[field];f.env[field]=value;
  await assertEmpty(await f.call(request(secret)),503);
  await assertEmpty(await f.call(request(PRIVATE)),503);
  f.env[field]=original;
 }
 assert.equal(f.db.prepare("SELECT subscription_id FROM chatbot_subscriptions").get().subscription_id,null);
});
test("proof CAS or storage failure returns no challenge, missing gated schema fails closed",async t=>{
 const f=fixture(t),{record}=await submitted(f),secret=await deriveManagedTwitchEventSubSecret(ROOT,record);
 f.hook(sql=>{if(sql.startsWith("INSERT INTO twitch_managed_registration_challenge_proofs"))f.db.exec("UPDATE twitch_managed_bot_operator_grant SET status='refreshing'")});
 await assertEmpty(await f.call(request(secret)),503);
 assert.equal(f.db.prepare("SELECT count(*) n FROM twitch_managed_registration_challenge_proofs").get().n,0);
 const missing=fixture(t,{managedSchema:true,correlation:false}),m=await submitted(missing),ms=await deriveManagedTwitchEventSubSecret(ROOT,m.record);
 await assertEmpty(await missing.call(request(ms)),503);
 const absent=fixture(t,{managedSchema:false});absent.legacy();
 await assertEmpty(await absent.call(request(PRIVATE)),503);
 assert.equal(absent.db.prepare("SELECT subscription_id FROM chatbot_subscriptions").get().subscription_id,null);
});
test("legacy challenge unchanged when schema gate off or no managed row exists",async t=>{
 const off=fixture(t,{managedSchema:false});off.legacy();delete off.env.TWITCH_MANAGED_BOT_SCHEMA_READY;
 const p=await off.call(request(PRIVATE));assert.equal(p.status,200);assert.equal(await p.text(),"signed-challenge-text");
 assert.ok(!off.sqlLog.some(sql=>sql.includes("twitch_managed_bot_registrations")));
 const clean=fixture(t);clean.legacy();
 const q=await clean.call(request(PRIVATE));assert.equal(q.status,200);assert.equal(await q.text(),"signed-challenge-text");
 assert.equal(clean.db.prepare("SELECT status FROM chatbot_subscriptions").get().status,"enabled");
});
test("managed webhook needs no legacy secret; early signed revocation blocks late create response",async t=>{
 const f=fixture(t),{record,snapshot}=await submitted(f),secret=await deriveManagedTwitchEventSubSecret(ROOT,record);
 delete f.env.TWITCH_CHATBOT_EVENTSUB_SECRET;
 const early=await f.call(request(secret));assert.equal(early.status,200);assert.equal(await early.text(),"signed-challenge-text");
 const current=(await readCurrentManagedRegistration(f.DB,SITE)).record;assert.equal(current.state,"submitted");
 await assertEmpty(await f.call(request(secret,{kind:"revocation",delivery:"early-revocation"})),204);
 assert.equal((await readManagedRegistrationCorrelation(f.DB,SITE,ATTEMPT)).evidence.revoked,true);
 const late=await persistCorrelatedManagedRegistrationObservation(f.DB,current,snapshot,observation,Date.now());
 assert.equal(late.ok,false);
 assert.equal(await isManagedRegistrationCorrelationComplete(f.DB,current,Date.now()),false);
 await assertEmpty(await f.call(request(secret,{delivery:"after-revocation"})),503);
 assert.equal(f.dispatch(),0);
});
