import test from "node:test";
import assert from "node:assert/strict";
import {createHmac} from "node:crypto";
import {readFileSync} from "node:fs";
import {DatabaseSync} from "node:sqlite";
import {normalizeChatbotKeyword,chatbotKeywordWords,chatbotKeywordCandidates} from "../src/core/chatbot-keywords.ts";
import {compileDraft,emptyDraft} from "../src/core/chatbot-workspace.ts";
import {encryptTwitchToken} from "../src/core/twitch-crypto.ts";
import {createChatbotFlowRun} from "../src/core/chatbot-flow-runtime.ts";
import {startChatbotKeywordFlows,runDueChatbotFlows} from "../src/core/chatbot-flow-dispatch.ts";
import {twitchChatbotWebhook} from "../src/routes/integrations/twitch-chatbot.ts";
import {admitChatbotNotification,processChatbotInbox} from "../src/core/chatbot-ingress.ts";
import {verifyTwitchChatbotEventSub,projectTwitchChatbotEventSub} from "../src/core/twitch-chatbot-eventsub.ts";

const site="site-default",secret="fixture-signature-secret",key="fixture-encryption-key-not-production";
const callback="https://creator.test/api/integrations/twitch/chatbot/webhook";
const sub={subscription_id:"sub-a",broadcaster_id:"100",bot_id:"101",callback,status:"enabled",updated_at:0};
const hit="kulcsszó", confidential="confidential viewer private text";
function flow(id,action={kind:"overlay.emit",overlayId:"main",event:"custom"}){
 return {schemaVersion:1,id,revision:1,enabled:true,trigger:{kind:"chat.keyword",reference:"KULCSSZÓ"},entry:"act",nodes:[{id:"act",kind:"action",action}],edges:[]};
}
function fixture(t,action,refs=["KULCSSZÓ","KULCSSZÓ"]){
 const now=Date.now(),activation=now-120000,db=new DatabaseSync(":memory:");t.after(()=>db.close());
 db.exec("PRAGMA foreign_keys=ON;CREATE TABLE sites(id TEXT PRIMARY KEY);INSERT INTO sites VALUES('site-default'),('other');CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT,broadcaster_id TEXT,status TEXT,scopes_json TEXT);INSERT INTO site_twitch_connections VALUES('channel-a','site-default','100','connected','[]');");
 for(const n of ["0043_chatbot_foundation.sql","0044_chatbot_automation.sql","0050_chatbot_chat_inbox.sql"])db.exec(readFileSync(new URL("../scripts/pending/"+n,import.meta.url),"utf8"));
 const draft=compileDraft({...emptyDraft,flows:[{...flow("first",action),trigger:{kind:"chat.keyword",reference:refs[0]}},{...flow("second",action),trigger:{kind:"chat.keyword",reference:refs[1]}}]},{siteId:site,channelId:"100",botUserId:"101"},1);
 assert.equal(draft.ok,true,JSON.stringify(draft));
 assert.equal(draft.draft.flows[0].trigger.reference,normalizeChatbotKeyword(refs[0]));
 db.prepare("INSERT INTO chatbot_configs VALUES(?,1,?,1,?,0,?)").run(site,JSON.stringify(draft.draft),JSON.stringify(draft.draft),activation);
 db.prepare("INSERT INTO chatbot_subscriptions VALUES(?,?,?,?,?,?,?)").run(site,sub.subscription_id,sub.broadcaster_id,sub.bot_id,sub.callback,sub.status,activation);
 db.prepare("INSERT INTO bot_connections(id,site_id,connected_by_user_id,channel_id,bot_user_id,bot_login,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status,updated_at) VALUES('bot-a',?,'admin','100','101','fixture','fake','fake','fake','fake','[]','2999-01-01','connected','2026-01-01')").run(site);
 db.prepare("INSERT INTO chatbot_overlay_tokens(site_id,overlay_id,token_hash,enabled,expires_at_ms) VALUES(?, 'main', 'fixture-hash', 1, ?)").run(site,now+86400000);
 let hook=null,insertHook=null;
 const env={TWITCH_TOKEN_ENCRYPTION_KEY:key,TWITCH_CHATBOT_EVENTSUB_SECRET:secret,DB:{prepare(sql){
   const stmt=db.prepare(sql);let params=[];return {bind(...args){params=args;return this;},async first(){return stmt.get(...params)??null;},async all(){return {success:true,results:stmt.all(...params)};},async run(){if(hook&&sql.includes("INSERT INTO chatbot_flow_runs")){const call=hook;hook=null;call();}if(insertHook&&sql.includes("INSERT INTO chatbot_outbox")){const call=insertHook;insertHook=null;call();}return {success:true,meta:{changes:Number(stmt.run(...params).changes)}};}};
  },async batch(stmts){db.exec("BEGIN");try{const results=[];for(const stmt of stmts)results.push(await stmt.run());db.exec("COMMIT");return results;}catch(e){db.exec("ROLLBACK");throw e;}}}};
 return {db,env,sub:{...sub,site_id:site,updated_at:activation},hook:fn=>hook=fn,sendHook:fn=>insertHook=fn,runs:()=>db.prepare("SELECT * FROM chatbot_flow_runs ORDER BY created_at").all(),inbox:()=>db.prepare("SELECT * FROM chatbot_chat_inbox ORDER BY message_id").all()};
}
function request(now,id,text,user="102",extra={}){
 const stamp=new Date(now).toISOString(),delivery="delivery-"+id;
 const body=JSON.stringify({subscription:{id:sub.subscription_id,type:"channel.chat.message",version:"1",status:"enabled",condition:{broadcaster_user_id:"100",user_id:"101"},transport:{method:"webhook",callback}},event:{broadcaster_user_id:"100",chatter_user_id:user,chatter_user_name:"Fixture",chatter_user_login:"fixture",message_id:id,badges:[],message:{text},...extra}});
 const signature=createHmac("sha256",secret).update(delivery+stamp+body).digest("hex");
 return new Request(callback,{method:"POST",headers:{"Twitch-Eventsub-Message-Id":delivery,"Twitch-Eventsub-Message-Timestamp":stamp,"Twitch-Eventsub-Message-Type":"notification","Twitch-Eventsub-Subscription-Type":"channel.chat.message","Twitch-Eventsub-Subscription-Version":"1","Twitch-Eventsub-Message-Signature":"sha256="+signature},body});
}
const verified=(now,id,text,user,extra)=>verifyTwitchChatbotEventSub(request(now,id,text,user,extra),secret,now);
async function accept(f,now,id,text,processor){
 const v=await verified(now,id,text);
 assert.equal((await admitChatbotNotification(f.env,site,v,f.sub,now)).status,"queued");
 let result,called=false;
 assert.equal(await processChatbotInbox(f.env,site,id,async(evt,signed,s,rev)=>{
  called=true;
  result=processor?await processor(evt,signed,s,rev):await startChatbotKeywordFlows(f.env,evt,s,rev,signed,now);
  return "done";
 },()=>now),true);
 assert.equal(called,true);
 assert.equal(f.inbox().find(r=>r.message_id===id).state,"done");
 return result;
}
test("literal Hungarian matching is Unicode-aware, bounded, and exact whole-word only",()=>{
 assert.equal(normalizeChatbotKeyword("  ÁRVÍZTŰRŐ  "),"árvíztűrő");
 assert.equal(normalizeChatbotKeyword("A\u0301"),"á");
 assert.equal(normalizeChatbotKeyword("teszt-42"),"teszt-42");
 for(const invalid of ["","hello .* world","a.*","\\d","^x$","-hello","hello-","_hello","hello_","x".repeat(41),"foo\u0000","foo\u202e"])assert.equal(normalizeChatbotKeyword(invalid),null,invalid);
 const words=chatbotKeywordWords("🙂 KULCSSZÓ! kulcsszo, KULCSSZO\u0301.");
 assert.deepEqual([...words],[hit,"kulcsszo"]);
 for(const text of ["xkulcsszó","kulcsszóx","kulcsszó_2","kulcsszó-2","kulcsszo","kulcsszó-","_kulcsszó","x".repeat(501)+" "+hit,hit+"\n"])assert.equal(chatbotKeywordWords(text).has(hit),false,text);
 assert.equal(chatbotKeywordWords("["+hit+"]").has(hit),true);
});
test("literal phrases use contiguous whole words, preserve accents, reject regex, invalid gaps and excessive bounds",()=>{
 const phrase="árvíz tűrő",input="  A\u0301RVI\u0301Z\u00a0  TŰRŐ ";
 assert.equal(normalizeChatbotKeyword(input),phrase);
 assert.equal(normalizeChatbotKeyword("egy két három négy öt"),"egy két három négy öt");
 for(const invalid of ["a b c d e f","foo .* bar","foo-bar_ baz","foo \u0000 bar","foo\u2028bar","x".repeat(39)+" y"])assert.equal(normalizeChatbotKeyword(invalid),null,invalid);
 for(const text of ["🙂 ÁRVÍZ TŰRŐ!","így "+input+" most"])assert.equal(chatbotKeywordCandidates(text).has(phrase),true,text);
 for(const text of ["árvíz, tűrő","árvíz 🧩 tűrő","árvíz _ tűrő","árvíz x tűrő","árvíz-tűrő","árviz tűrő","árvíz tűrők","xárvíz tűrő","árvíz\n tűrő","árvíz "+"a".repeat(41)+" tűrő"])assert.equal(chatbotKeywordCandidates(text).has(phrase),false,text);
 const words=chatbotKeywordCandidates("a b c d e f g");assert.ok(words.has("a b c d e"));assert.equal(words.has("a b c d e f"),false);assert.ok(words.size<=35);
 assert.equal(chatbotKeywordCandidates("x".repeat(501)).size,0);
});
test("signed private inbox dispatch selects the first contiguous phrase, with command prefix and punctuation barriers",async t=>{
 const f=fixture(t,undefined,["NÉZŐI KÉRDÉS","kérdés"]),now=Date.now()-65_000;
 assert.equal(await accept(f,now,"miss","nézői, kérdés"),true);assert.equal(f.runs()[0].flow_id,"second");
 assert.equal(await accept(f,now+1,"prefix"," !nézői kérdés"),false);
 assert.equal(await accept(f,now+2,"phrase","NÉZŐI\u00a0KÉRDÉS!"),true);assert.deepEqual(f.runs().map(r=>r.flow_id),["second","first"]);
 assert.equal(await accept(f,now+3,"repeat","nézői kérdés"),false,"first match cooldown does not fall through");
 assert.ok(!JSON.stringify([...f.runs(),...f.inbox()]).includes("NÉZŐI"));
});
test("only exact verified processing inbox occurrence can admit the first matching graph; no raw chat retained",async t=>{
 const f=fixture(t),now=Date.now(),id="msg-a",v=await verified(now,id,hit+"! "+confidential);
 const projected=projectTwitchChatbotEventSub(v,{siteId:site,subscriptionId:sub.subscription_id,broadcasterId:"100",botId:"101",callback});
 assert.equal(projected.kind,"event");
 assert.equal(await startChatbotKeywordFlows(f.env,projected.event,sub,1,v,now),false);
 assert.equal((await admitChatbotNotification(f.env,site,v,f.sub,now)).status,"queued");
 assert.equal(await startChatbotKeywordFlows(f.env,projected.event,sub,1,v,now),false);
 let claimed=false;
 await processChatbotInbox(f.env,site,id,async(evt,signed,s,rev)=>{
  assert.equal(await startChatbotKeywordFlows(f.env,evt,s,rev,{...signed},now),false);
  assert.equal(await startChatbotKeywordFlows(f.env,evt,s,rev, signed,now),true);
  // A second enabled matching flow cannot reserve the same occurrence even
  // if another trusted adapter attempts to bypass first-match priority.
  const second=await createChatbotFlowRun(f.env.DB,{siteId:site,channelId:"100",flowId:"second",verified:true,trigger:{kind:"chat.keyword",reference:hit},expectedRevision:1,keywordInbox:{deliveryId:"delivery-"+id,subscriptionId:"sub-a"},occurrenceId:id,occurredAtMs:now},now);
  assert.equal(second.status,"blocked");
  claimed=true;return "done";
 },()=>now);
 assert.equal(claimed,true);
 assert.equal(f.runs().length,1);assert.equal(f.runs()[0].flow_id,"first");
 assert.deepEqual(JSON.parse(f.runs()[0].variables_json),{});
 assert.equal(f.inbox()[0].sealed_text,null);
 assert.ok(!JSON.stringify([...f.runs(),...f.inbox()]).includes(confidential));
 assert.equal((await admitChatbotNotification(f.env,site,v,f.sub,now)).status,"duplicate");
 assert.equal(await startChatbotKeywordFlows(f.env,projected.event,sub,1,v,now),false);
 assert.equal((await createChatbotFlowRun(f.env.DB,{siteId:site,channelId:"100",flowId:"second",verified:true,trigger:{kind:"chat.keyword",reference:hit},occurrenceId:id,occurredAtMs:now},now)).reason,"KEYWORD_INBOX_REQUIRED");
});
test("chat text and IDs are reprojected from signature, prefix/substring skip, and first flow has fixed 60 s cooldown",async t=>{
 const f=fixture(t),now=Date.now()-65_000;
 assert.equal(await accept(f,now,"a","rész"+hit,async(evt,signed,s,rev)=>startChatbotKeywordFlows(f.env,{...evt,text:hit},s,rev,signed,now)),false);
 assert.equal(await accept(f,now+1,"b","  !foo "+hit),false);
 assert.equal(await accept(f,now+2,"c",hit,async(evt,signed,s,rev)=>{
  assert.equal(await startChatbotKeywordFlows(f.env,{...evt,messageId:"fake"},s,rev,signed,now+2),false);
  return startChatbotKeywordFlows(f.env,{...evt,text:"other"},s,rev,signed,now+2);
 }),true);
 assert.equal(await accept(f,now+59_999,"d",hit),false);
 assert.equal(await accept(f,now+60_002,"e",hit),true);
 assert.deepEqual(f.runs().map(r=>r.flow_id),["first","first"]);
});
test("pause, revision or connection change atomically prevents stale keyword run reservation",async t=>{
 for(const change of ["UPDATE chatbot_configs SET paused=1","UPDATE chatbot_configs SET active_revision=2","UPDATE bot_connections SET id='other-bot'","UPDATE site_twitch_connections SET id='other-channel'","UPDATE chatbot_subscriptions SET subscription_id='other-sub'"]){
  const f=fixture(t),now=Date.now();
  f.hook(()=>f.db.exec(change));
  assert.equal(await accept(f,now,"msg",hit),false,change);
  assert.equal(f.runs().length,0,change);
 }
});
test("due runner dispatches one typed overlay from a completed verified receipt; cannot cross receipt/revision/reconnect freeze",async t=>{
 const good=fixture(t),now=Date.now();
 assert.equal(await accept(good,now,"msg",hit),true);
 await runDueChatbotFlows(good.env);
 assert.equal(good.db.prepare("SELECT count(*) AS n FROM chatbot_overlay_events").get().n,1);
 assert.equal(good.db.prepare("SELECT state FROM chatbot_flow_effects").get().state,"succeeded");
 await runDueChatbotFlows(good.env);
 assert.equal(good.db.prepare("SELECT count(*) AS n FROM chatbot_overlay_events").get().n,1);
 for(const change of ["UPDATE chatbot_chat_inbox SET state='uncertain'","DELETE FROM chatbot_chat_inbox","UPDATE bot_connections SET id='other-bot'","UPDATE site_twitch_connections SET id='other-channel'","UPDATE chatbot_subscriptions SET subscription_id='other-sub'","UPDATE chatbot_configs SET paused=1","UPDATE chatbot_configs SET active_revision=2"]){
  const f=fixture(t);
  assert.equal(await accept(f,Date.now(),"msg",hit),true);
  f.db.exec(change);
  await runDueChatbotFlows(f.env);
  assert.equal(f.db.prepare("SELECT count(*) AS n FROM chatbot_overlay_events").get().n,0,change);
 }
});
async function grant(f){
 const clock=Date.now(),stamp=new Date(clock).toISOString(),expiry=new Date(clock+3600000).toISOString();
 for(const col of ["broadcaster_login","access_token_ciphertext","access_token_iv","refresh_token_ciphertext","refresh_token_iv","access_token_expires_at","last_validated_at"])f.db.exec("ALTER TABLE site_twitch_connections ADD COLUMN "+col+" TEXT");
 const encrypted=await encryptTwitchToken(key,"owner-token");
 f.db.prepare("UPDATE site_twitch_connections SET broadcaster_login='owner',scopes_json=?,access_token_ciphertext=?,access_token_iv=?,refresh_token_ciphertext=?,refresh_token_iv=?,access_token_expires_at=?,last_validated_at=?").run('["channel:bot"]',encrypted.ciphertext,encrypted.iv,encrypted.ciphertext,encrypted.iv,expiry,stamp);
 f.db.prepare("UPDATE bot_connections SET scopes_json=?,last_validated_at=?,access_token_expires_at=?").run('["user:read:chat","user:write:chat","user:bot"]',stamp,expiry);
 Object.assign(f.env,{TWITCH_CLIENT_ID:"fixture-client",TWITCH_CLIENT_SECRET:"fixture-app-secret"});
}
test("chat keyword reply uses real typed Twitch sender and shared outbox reservation; caps and binding race prevent send",async t=>{
 const reply={kind:"chat.reply",text:"Configured reply only"},sends=[];
 const fetchBefore=globalThis.fetch;
 globalThis.fetch=async (input,init)=>{
  const url=String(input);
  if(url==="https://id.twitch.tv/oauth2/token")return Response.json({access_token:"fixture-app-token",expires_in:3600,token_type:"bearer"});
  assert.equal(url,"https://api.twitch.tv/helix/chat/messages");
  assert.equal(init.method,"POST");
  assert.equal(new Headers(init.headers).get("Authorization"),"Bearer fixture-app-token");
  sends.push(JSON.parse(init.body));
  return Response.json({data:[{is_sent:true,message_id:"sent-message",drop_reason:null}]});
 };
 t.after(()=>{globalThis.fetch=fetchBefore;});
 const good=fixture(t,reply);await grant(good);
 assert.equal(await accept(good,Date.now(),"msg",hit+" "+confidential),true);
 await runDueChatbotFlows(good.env);
 assert.deepEqual(sends,[{broadcaster_id:"100",sender_id:"101",message:reply.text,for_source_only:true}]);
 assert.equal(good.db.prepare("SELECT status FROM chatbot_outbox").get().status,"sent");
 assert.equal(good.db.prepare("SELECT state FROM chatbot_flow_effects").get().state,"succeeded");
 await runDueChatbotFlows(good.env);assert.equal(sends.length,1);
 const capped=fixture(t,reply);await grant(capped);
 assert.equal(await accept(capped,Date.now(),"msg",hit),true);
 for(let i=0;i<10;i++)capped.db.prepare("INSERT INTO chatbot_outbox VALUES(?, ?, 1, 'other-command', '102', ?, 'sent')").run(site,"sent-"+i,Date.now());
 await runDueChatbotFlows(capped.env);
 assert.equal(sends.length,1);assert.equal(capped.db.prepare("SELECT count(*) AS n FROM chatbot_outbox").get().n,10);
 const stale=fixture(t,reply);await grant(stale);
 assert.equal(await accept(stale,Date.now(),"msg",hit),true);
 stale.sendHook(()=>stale.db.exec("UPDATE site_twitch_connections SET id='other-channel'"));
 await runDueChatbotFlows(stale.env);
 assert.equal(sends.length,1);assert.equal(stale.db.prepare("SELECT count(*) AS n FROM chatbot_outbox").get().n,0);
});
test("signed webhook/inbox processor acknowledges and actually dispatches a configured keyword; shared copies and bot echoes stay ignored",async t=>{
 const f=fixture(t),waits=[],ctx={waitUntil(p){waits.push(p);}};
 assert.equal((await twitchChatbotWebhook(request(Date.now(),"msg",hit+" "+confidential),f.env,site,ctx)).status,204);
 await Promise.all(waits);
 assert.equal(f.inbox()[0].state,"done");
 assert.equal(f.runs().length,1);
 await runDueChatbotFlows(f.env);
 assert.equal(f.db.prepare("SELECT count(*) AS n FROM chatbot_overlay_events").get().n,1);
 assert.equal((await twitchChatbotWebhook(request(Date.now(),"bot",hit,"101"),f.env,site,ctx)).status,204);
 assert.equal((await twitchChatbotWebhook(request(Date.now(),"other",hit,"102",{source_broadcaster_user_id:"999",source_message_id:"src-msg"}),f.env,site,ctx)).status,204);
 assert.equal(f.inbox().length,1);
 assert.equal(f.runs().length,1);
});
