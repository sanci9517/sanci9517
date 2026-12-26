import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {verifyTwitchChatbotEventSub,projectTwitchChatbotEventSub,sealTwitchChatbotNotification,openTwitchChatbotNotification} from "../src/core/twitch-chatbot-eventsub.ts";
import {admitChatbotNotification,processChatbotInbox,maintainChatbotInbox,purgeChatbotInbox} from "../src/core/chatbot-ingress.ts";
import {twitchChatbotWebhook} from "../src/routes/integrations/twitch-chatbot.ts";
import {emptyDraft} from "../src/core/chatbot-workspace.ts";
const site="site-default",secret="fixture-signature-secret",key="fixture-encryption-key-not-a-production-secret";const callback="https://creator.test/api/integrations/twitch/chatbot/webhook";
const sub={subscription_id:"sub-a",broadcaster_id:"100",bot_id:"101",callback,status:"enabled",updated_at:0};
function request(now,id="message-a",delivery="delivery-a",options={}){
 const stamp=new Date(now).toISOString();
 const obj={subscription:{id:sub.subscription_id,type:"channel.chat.message",version:"1",status:"enabled",condition:{broadcaster_user_id:"100",user_id:"101"},transport:{method:"webhook",callback}},event:{broadcaster_user_id:"100",chatter_user_id:options.user??"102",chatter_user_name:"Fixture",chatter_user_login:Object.hasOwn(options,"login")?options.login:"fixture",message_id:id,badges:[],message:{text:options.text??"confidential example chat"}}};
 const body=JSON.stringify(obj),signature=createHmac("sha256",secret).update(delivery+stamp+body).digest("hex");
 return new Request(callback,{method:"POST",headers:{"Twitch-Eventsub-Message-Id":delivery,"Twitch-Eventsub-Message-Timestamp":stamp,"Twitch-Eventsub-Message-Type":"notification","Twitch-Eventsub-Subscription-Type":"channel.chat.message","Twitch-Eventsub-Subscription-Version":"1","Twitch-Eventsub-Message-Signature":"sha256="+(options.bad?"0".repeat(64):signature)},body});
}
function fixture(t,now=Date.now()){
 const db=new DatabaseSync(":memory:");t.after(()=>db.close());
 db.exec("PRAGMA foreign_keys=ON;CREATE TABLE sites(id TEXT PRIMARY KEY);INSERT INTO sites VALUES('site-default'),('other');CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT,broadcaster_id TEXT,status TEXT,scopes_json TEXT);INSERT INTO site_twitch_connections VALUES('channel-a','site-default','100','connected','[]');");
 for(const n of ["0043_chatbot_foundation.sql","0044_chatbot_automation.sql","0050_chatbot_chat_inbox.sql"])db.exec(readFileSync(new URL("../scripts/pending/"+n,import.meta.url),"utf8"));
 db.exec(readFileSync(new URL("../scripts/pending/0050_chatbot_chat_inbox.sql",import.meta.url),"utf8"));
 db.prepare("INSERT INTO chatbot_configs VALUES(?,1,?,1,?,0,?)").run(site,JSON.stringify(emptyDraft),JSON.stringify(emptyDraft),now);
 db.prepare("INSERT INTO chatbot_subscriptions VALUES(?,?,?,?,?,?,?)").run(site,sub.subscription_id,sub.broadcaster_id,sub.bot_id,sub.callback,sub.status,now);
 db.prepare("INSERT INTO bot_connections(id,site_id,connected_by_user_id,channel_id,bot_user_id,bot_login,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status,updated_at) VALUES('bot-a',?,'admin','100','101','fixture','fake','fake','fake','fake','[]','2999-01-01','connected','2026-01-01')").run(site);
 let fail=false;const env={TWITCH_TOKEN_ENCRYPTION_KEY:key,TWITCH_CHATBOT_EVENTSUB_SECRET:secret,DB:{prepare(sql){if(fail&&sql.includes("INSERT INTO chatbot_chat_inbox"))throw Error("simulated storage error");const stmt=db.prepare(sql);let params=[];return {bind(...args){params=args;return this;},async first(){return stmt.get(...params)??null;},async all(){return {success:true,results:stmt.all(...params)};},async run(){return {success:true,meta:{changes:Number(stmt.run(...params).changes)}};}};},async batch(stmts){db.exec("BEGIN");try{const results=[];for(const stmt of stmts)results.push(await stmt.run());db.exec("COMMIT");return results;}catch(e){db.exec("ROLLBACK");throw e;}}}};
 return {db,env,setFail:v=>fail=v,rows:()=>db.prepare("SELECT * FROM chatbot_chat_inbox ORDER BY message_id").all()};
}
const verify=(now,id,delivery,opts)=>verifyTwitchChatbotEventSub(request(now,id,delivery,opts),secret,now);
test("durable admission deduplicates both IDs and stores only a 90s encrypted projection",async t=>{
 const now=Date.now(),{env,db,rows}=fixture(t,now),v=await verify(now);
 assert.equal((await admitChatbotNotification(env,site,v,{...sub,updated_at:now},now)).status,"queued");
 assert.equal(rows()[0].state,"queued");assert.equal(rows()[0].expires_at_ms,now+90000);
 assert.ok(!JSON.stringify(rows()).includes("confidential example chat"));assert.equal(rows()[0].sealed_iv.length,16);
 assert.equal((await admitChatbotNotification(env,site,await verify(now,"message-a","delivery-b"),{...sub,updated_at:now},now)).status,"duplicate");
 assert.equal((await admitChatbotNotification(env,site,await verify(now,"message-b","delivery-a"),{...sub,updated_at:now},now)).status,"limited");
 assert.equal((await admitChatbotNotification(env,"other",v,{...sub,updated_at:now},now)).status,"inactive");
 assert.equal(rows().length,1);assert.deepEqual(db.prepare("PRAGMA integrity_check").all().map(x=>x.integrity_check),["ok"]);
});
test("sealed projection cannot be forged, rebound, modified or opened after expiry",async()=>{
 const now=Date.now(),v=await verify(now),b={siteId:site,subscriptionId:sub.subscription_id,broadcasterId:sub.broadcaster_id,botId:sub.bot_id,callback,revision:1,acceptedAtMs:now,expiresAtMs:now+90000};
 await assert.rejects(sealTwitchChatbotNotification({...v},b,key));
 const s=await sealTwitchChatbotNotification(v,b,key);
 const restored=await openTwitchChatbotNotification(s,b,key,now+1000);
 assert.equal(projectTwitchChatbotEventSub(restored,b).event.text,"confidential example chat");
 await assert.rejects(openTwitchChatbotNotification(s,{...b,revision:2},key,now+1000));await assert.rejects(openTwitchChatbotNotification(s,{...b,siteId:"other"},key,now+1000));
 await assert.rejects(openTwitchChatbotNotification({...s,ciphertext:(s.ciphertext[0]==="A"?"B":"A")+s.ciphertext.slice(1)},b,key,now+1000));
 await assert.rejects(openTwitchChatbotNotification(s,b,key,now+90000));
});
test("recover only queued/expired lease; erase ciphertext before effects and never retry uncertain processing",async t=>{
 const now=Date.now(),{env,db,rows}=fixture(t,now),v=await verify(now);
 await admitChatbotNotification(env,site,v,{...sub,updated_at:now},now);
 db.prepare("UPDATE chatbot_chat_inbox SET state='leased',lease_token='lost',lease_until_ms=?").run(now+15000);
 let calls=0;const p=async(evt,verified,s,revision)=>{calls++;assert.equal(revision,1);assert.equal(evt.messageId,"message-a");assert.equal(rows()[0].sealed_text,null);assert.equal(rows()[0].state,"processing");throw Error("uncertain effect");};
 assert.equal(await processChatbotInbox(env,site,"message-a",p,()=>now+10000),false);
 assert.equal(await processChatbotInbox(env,site,"message-a",p,()=>now+16000),true);
 assert.equal(rows()[0].state,"uncertain");assert.equal(calls,1);assert.equal(await processChatbotInbox(env,site,"message-a",p,()=>now+17000),false);
 await purgeChatbotInbox(env,now+86400001);assert.equal(rows().length,0);
});
test("revision, pause and expiration cancel queued actions without effects",async t=>{
 const now=Date.now(),{env,db,rows}=fixture(t,now);let calls=0;const p=async()=>{calls++;return "done";};
 await admitChatbotNotification(env,site,await verify(now),{...sub,updated_at:now},now);
 db.exec("UPDATE chatbot_configs SET active_revision=2");
 await processChatbotInbox(env,site,"message-a",p,()=>now+1);assert.equal(rows()[0].state,"cancelled");assert.equal(rows()[0].sealed_text,null);
 await admitChatbotNotification(env,site,await verify(now,"message-b","delivery-b"),{...sub,updated_at:now},now);
 db.exec("UPDATE chatbot_configs SET paused=1");
 await processChatbotInbox(env,site,"message-b",p,()=>now+1);assert.equal(rows()[1].state,"cancelled");
 db.exec("UPDATE chatbot_configs SET paused=0");
 await admitChatbotNotification(env,site,await verify(now,"message-c","delivery-c"),{...sub,updated_at:now},now);
 await maintainChatbotInbox(env,site,p,now+90000);assert.equal(rows()[2].state,"expired");assert.equal(rows()[2].sealed_text,null);assert.equal(calls,0);
});
test("minute cap is atomic and never stores ignored bot echoes",async t=>{
 const now=Date.now(),{env,rows}=fixture(t,now);
 for(let i=0;i<60;i++)assert.equal((await admitChatbotNotification(env,site,await verify(now,"msg-"+i,"d-"+i),{...sub,updated_at:now},now)).status,"queued");
 assert.equal((await admitChatbotNotification(env,site,await verify(now,"msg-over","d-over"),{...sub,updated_at:now},now)).status,"limited");
 assert.equal((await admitChatbotNotification(env,site,await verify(now,"bot-msg","d-bot",{user:"101"}),{...sub,updated_at:now},now)).status,"inactive");assert.equal(rows().length,60);
});
test("real webhook returns 503 when admission fails and 204 only after durable row; no unauthenticated writes",async t=>{
 const now=Date.now(),{env,rows,setFail}=fixture(t,now);let pending=[];const ctx={waitUntil(p){pending.push(p);}};
 setFail(true);assert.equal((await twitchChatbotWebhook(request(now),env,site,ctx)).status,503);assert.equal(rows().length,0);assert.equal(pending.length,0);
 setFail(false);assert.equal((await twitchChatbotWebhook(request(now,"bad","bad",{bad:true}),env,site,ctx)).status,403);
 assert.equal((await twitchChatbotWebhook(request(now),env,site,ctx)).status,204);assert.equal(rows().length,1);assert.equal(pending.length,1);await Promise.all(pending);assert.equal(rows()[0].state,"done");assert.equal(rows()[0].sealed_text,null);
});

test("signed inbox acceptance cannot be rebound across sites sharing the same Twitch identities; same-revision reactivation cancels queued effects",async t=>{
 const now=Date.now(),{env,db,rows}=fixture(t,now),v=await verify(now);
 db.prepare("INSERT INTO site_twitch_connections VALUES('other-channel','other','100','connected','[]')").run();
 db.prepare("INSERT INTO chatbot_configs VALUES('other',1,?,1,?,0,?)").run(JSON.stringify(emptyDraft),JSON.stringify(emptyDraft),now);
 db.prepare("INSERT INTO chatbot_subscriptions VALUES('other','other-sub','100','101','https://other.test/api/integrations/twitch/chatbot/webhook','enabled',?)").run(now);
 db.exec("INSERT INTO bot_connections(id,site_id,connected_by_user_id,channel_id,bot_user_id,bot_login,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status,updated_at) VALUES('other-bot','other','admin','100','101','fixture','fake','fake','fake','fake','[]','2999-01-01','connected','2026-01-01')");
 assert.equal((await admitChatbotNotification(env,"other",v,{...sub,updated_at:now},now)).status,"inactive");assert.equal(rows().length,0);
 assert.equal((await admitChatbotNotification(env,site,v,{...sub,updated_at:now},now)).status,"queued");
 // Same numeric active revision can be paused/released again, but cannot
 // inherit an older accepted encrypted chat occurrence.
 db.prepare("UPDATE chatbot_configs SET updated_at=? WHERE site_id=?").run(now+1,site);
 let calls=0;const processor=async()=>{calls++;return "done";};
 assert.equal(await processChatbotInbox(env,site,"message-a",processor,()=>now+2),true);assert.equal(calls,0);assert.equal(rows()[0].state,"cancelled");assert.equal(rows()[0].sealed_text,null);
});

test("private inbox queued recovery refuses newly unresolved managed binding and schema gate fails closed",async t=>{
 const now=Date.now(),{env,db,rows}=fixture(t,now),v=await verify(now);
 assert.equal((await admitChatbotNotification(env,site,v,{...sub,updated_at:now},now)).status,"queued");
 db.exec("CREATE TABLE twitch_managed_bot_registrations(site_id TEXT PRIMARY KEY,state TEXT);INSERT INTO twitch_managed_bot_registrations VALUES('site-default','verified')");
 env.TWITCH_MANAGED_BOT_SCHEMA_READY="enabled";env.TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY="disabled";
 let calls=0;const processor=async()=>{calls++;return "done";};
 assert.equal(await processChatbotInbox(env,site,"message-a",processor,()=>now+2),true);assert.equal(calls,0);assert.equal(rows()[0].state,"cancelled");
 assert.equal((await admitChatbotNotification(env,site,await verify(now,"new","new"),{...sub,updated_at:now},now)).status,"inactive");assert.equal(rows().length,1);
});

test("private signed encrypted inbox preserves login and exact context without using viewer display name",async t=>{
 const {evaluateChatbotCommand}=await import("../src/core/chatbot-commands.ts"),now=Date.now(),f=fixture(t,now);
 const config={siteId:site,platform:"twitch",channelId:"100",botUserId:"101",revision:1,enabled:true,prefix:"!",commands:[{id:"hello",trigger:"hello",aliases:["hi"],template:"{{user.login}} · {{user.id}} · {{channel.id}} · {{command.invoked}} · {{clock.utc_iso}}"}]};
 const proc=async evt=>{const out=evaluateChatbotCommand(config,evt,{nowMs:now+1000,liveStatus:"offline",remainingMessageBudget:2});if(evt.messageId==="signed-a"){assert.equal(out.intent.message,"private_login · 102 · 100 · hi · "+new Date(now).toISOString());}else {assert.equal(out.reason,"TEMPLATE_VARIABLE_UNAVAILABLE");}assert.equal(f.rows().find(r=>r.message_id===evt.messageId).sealed_text,null);return "done";};
 for(const [id,login] of [["signed-a","Private_Login"],["signed-b",null]]){
  const v=await verify(now,id,"d-"+id,{login,text:"!HI"});
  assert.equal((await admitChatbotNotification(f.env,site,v,{...sub,updated_at:now},now)).status,"queued");
  assert.ok(!JSON.stringify(f.rows()).includes("Private_Login"));assert.equal(await processChatbotInbox(f.env,site,id,proc,()=>now),true);
 }
});
