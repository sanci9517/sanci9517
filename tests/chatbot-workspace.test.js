import assert from "node:assert/strict";
import test from "node:test";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {compileDraft,emptyDraft,saveDraft,readWorkspace,simulateDraft,syntheticIdentity} from "../src/core/chatbot-workspace.ts";
import {handleChatbotCommand} from "../src/core/chatbot-runtime.ts";
const siteId="site-default",identity=syntheticIdentity(siteId);
const draft={...emptyDraft,commands:[{id:"hello",trigger:"hello",template:"Szia, {{user.display_name}}!",enabled:true,globalCooldownSeconds:30,userCooldownSeconds:30}]};
function fixture(t){
 const db=new DatabaseSync(":memory:");db.exec("CREATE TABLE sites(id TEXT PRIMARY KEY);INSERT INTO sites VALUES('site-default'),('other');");
 const migration=readFileSync(new URL("../scripts/pending/0043_chatbot_foundation.sql",import.meta.url),"utf8");db.exec(migration);db.exec(migration);db.exec(readFileSync(new URL("../scripts/pending/0044_chatbot_automation.sql",import.meta.url),"utf8"));t.after(()=>db.close());
 const env={DB:{prepare(sql){const stmt=db.prepare(sql);let params=[];return {bind(...args){params=args;return this;},async first(){return stmt.get(...params)??null;},async run(){if(/RETURNING/i.test(sql)){const results=stmt.all(...params);return {results,meta:{changes:results.length}};}return {results:[],meta:{changes:Number(stmt.run(...params).changes)}};}};},async batch(stmts){db.exec("BEGIN");try{const result=[];for(const stmt of stmts)result.push(await stmt.run());db.exec("COMMIT");return result;}catch(e){db.exec("ROLLBACK");throw e;}}}};
 return {db,env};
}
test("draft validation, CAS, and simulation cannot activate or call Twitch",async t=>{
 const {db,env}=fixture(t);const compiled=compileDraft(draft,identity,1);assert.equal(compiled.ok,true);
 assert.equal(compileDraft(compiled.draft,identity,2).ok,true);
 assert.equal(await saveDraft(env,siteId,0,compiled.draft),true);
 assert.equal(await saveDraft(env,siteId,0,compiled.draft),false);
 assert.equal(await saveDraft(env,siteId,1,compiled.draft),true);
 assert.equal(await saveDraft(env,siteId,1,compiled.draft),false);
 const row=await readWorkspace(env,siteId);assert.equal(row.draft_revision,2);assert.equal(row.active_revision,null);assert.equal(row.paused,1);
 const sim=simulateDraft(compiled.draft,siteId,2,"!hello",[],"unknown");assert.equal(sim.command.status,"ready");assert.equal(sim.command.intent.message,"Szia, TesztNéző!");
 assert.equal(db.prepare("SELECT count(*) n FROM chatbot_outbox").get().n,0);
 assert.equal(await readWorkspace(env,"other"),null);
 assert.equal(compileDraft({...draft,flows:[{nodes:[]}]},identity,1).ok,false);
});
test("atomic idempotency, cooldown, pause and site binding before provider call",async t=>{
 const {db,env}=fixture(t);const compiled=compileDraft(draft,identity,1);await saveDraft(env,siteId,0,compiled.draft);
 const sub={subscription_id:"sub",broadcaster_id:"100",bot_id:"101",callback:"https://creator.test/api/integrations/twitch/chatbot/webhook",status:"enabled",updated_at:Date.now()};
 db.prepare("INSERT INTO chatbot_subscriptions VALUES(?,?,?,?,?,?,?)").run(siteId,sub.subscription_id,sub.broadcaster_id,sub.bot_id,sub.callback,sub.status,sub.updated_at);
 const evt={verified:true,siteId,platform:"twitch",channelId:"100",messageId:"message-a",userId:"102",text:"!hello",badges:[],sourceChannelId:null,displayName:"Viewer",occurredAtMs:Date.now()};
 assert.equal(await handleChatbotCommand(env,evt,"delivery-a",sub),undefined);
 db.exec("UPDATE chatbot_configs SET active_revision=draft_revision,active_json=draft_json,paused=0");
 const reservation=await handleChatbotCommand(env,evt,"delivery-a",sub);assert.equal(typeof reservation,"function");
 assert.equal(await handleChatbotCommand(env,evt,"delivery-b",sub),undefined);
 assert.equal(await handleChatbotCommand(env,{...evt,messageId:"message-b"},"delivery-a",sub),undefined);
 assert.equal(await handleChatbotCommand(env,{...evt,messageId:"message-c"},"delivery-c",sub),undefined);
 assert.equal(db.prepare("SELECT count(*) n FROM chatbot_outbox").get().n,1);
 db.exec("UPDATE chatbot_configs SET paused=1");
 assert.equal(await handleChatbotCommand(env,{...evt,messageId:"message-d"},"delivery-d",sub),undefined);
 assert.equal(db.prepare("SELECT count(*) n FROM chatbot_outbox").get().n,1);
});

test("points command reserves its spend in the same SQL transaction and never double charges",async t=>{
 const {db,env}=fixture(t);const compiled=compileDraft({...draft,loyalty:{enabled:true,award:1,dailyCap:50,minIntervalSeconds:60},commands:[{...draft.commands[0],pointsCost:3}]},identity,1);
 assert.equal(compiled.ok,true);await saveDraft(env,siteId,0,compiled.draft);
 const sub={subscription_id:"sub",broadcaster_id:"100",bot_id:"101",callback:"https://creator.test/api/integrations/twitch/chatbot/webhook",status:"enabled",updated_at:Date.now()};
 db.prepare("INSERT INTO chatbot_subscriptions VALUES(?,?,?,?,?,?,?)").run(siteId,sub.subscription_id,sub.broadcaster_id,sub.bot_id,sub.callback,sub.status,sub.updated_at);
 db.exec("UPDATE chatbot_configs SET active_revision=draft_revision,active_json=draft_json,paused=0");
 db.prepare("INSERT INTO chatbot_loyalty_ledger(site_id,platform,user_id,source_key,kind,delta,balance_after,created_at_ms,actor_id,reason) VALUES(?,'twitch','102','adjust:seed','adjust',5,5,?,'admin','fixture')").run(siteId,Date.now());
 const evt={verified:true,siteId,platform:"twitch",channelId:"100",messageId:"points-msg",userId:"102",text:"!hello",badges:[],sourceChannelId:null,displayName:"Viewer",occurredAtMs:Date.now()};
 assert.equal(typeof await handleChatbotCommand(env,evt,"delivery-points",sub),"function");
 assert.equal(db.prepare("SELECT balance FROM chatbot_loyalty_balances WHERE site_id=? AND user_id='102'").get(siteId).balance,2);
 assert.equal(await handleChatbotCommand(env,evt,"delivery-points-dup",sub),undefined);
 assert.equal(db.prepare("SELECT count(*) n FROM chatbot_loyalty_ledger WHERE kind='spend'").get().n,1);
});
test("viewer commands require enabled virtual points and cannot shadow reserved aliases",()=>{
 const loyalty={enabled:true,award:1,dailyCap:50,minIntervalSeconds:60},viewerRewards={enabled:true};
 assert.equal(compileDraft({...draft,viewerRewards},identity,1).ok,false);
 assert.equal(compileDraft({...draft,loyalty,viewerRewards},identity,1).ok,true);
 assert.equal(compileDraft({...draft,loyalty,viewerRewards,commands:[{...draft.commands[0],trigger:"pont"}]},identity,1).ok,false);
 assert.equal(compileDraft({...draft,loyalty,viewerRewards:{enabled:true,unknown:true}},identity,1).ok,false);
});
