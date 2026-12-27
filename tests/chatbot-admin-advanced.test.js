import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {adminChatbotRoute} from '../src/routes/admin/chatbot.ts';
import {hashSessionToken} from '../src/core/auth/session.ts';
const origin='https://creator.test',site='site-default';
async function fixture(t){
 const db=new DatabaseSync(':memory:');t.after(()=>db.close());
 db.exec(`PRAGMA foreign_keys=ON;CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT NOT NULL DEFAULT 'active');INSERT INTO sites(id) VALUES('site-default'),('other');CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);INSERT INTO users VALUES('admin','admin@test','Admin','admin',1),('viewer','viewer@test','Viewer','viewer',1);CREATE TABLE sessions(token_hash TEXT,user_id TEXT,expires_at TEXT);CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,status TEXT,scopes_json TEXT,updated_at TEXT);INSERT INTO site_twitch_connections VALUES('owner-connection','site-default','100','owner','connected','[]','2026-01-01');`);
 for(const name of ['0043_chatbot_foundation.sql','0044_chatbot_automation.sql','0045_chatbot_rewards.sql','0046_chatbot_provider_events.sql','0049_chatbot_overlay_alerts.sql','0050_chatbot_chat_inbox.sql','0051_chatbot_provider_redemptions.sql','0053_chatbot_provider_aggregates.sql'])db.exec(readFileSync(new URL('../scripts/pending/'+name,import.meta.url),'utf8'));
 for(const user of ['admin','viewer'])db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(await hashSessionToken(user),user,'2999-01-01T00:00:00Z');
 const env={TWITCH_CLIENT_ID:'test-client',TWITCH_CLIENT_SECRET:'test-secret',TWITCH_TOKEN_ENCRYPTION_KEY:'test-key',TWITCH_CHATBOT_EVENTSUB_SECRET:'1234567890123456',DB:{prepare(sql){const stmt=db.prepare(sql);let params=[];return {bind(...args){params=args;return this;},async first(){return stmt.get(...params)??null;},async all(){return {results:stmt.all(...params)};},async run(){return {success:true,meta:{changes:Number(stmt.run(...params).changes)}};}};},async batch(stmts){db.exec('BEGIN');try{const results=[];for(const stmt of stmts)results.push(await stmt.run());db.exec('COMMIT');return results;}catch(e){db.exec('ROLLBACK');throw e;}}}};
 const call=(action,body,session='admin',opOrigin=origin,siteId=site)=>adminChatbotRoute(new Request(origin+'/api/admin/chatbot/'+action,{method:body===undefined?'GET':'POST',headers:{...(session?{Cookie:`sanci9517_session=${session}`}:{}) ,...(body===undefined?{}:{Origin:opOrigin,'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})}),env,siteId,action);
 return {db,env,call};
}
const reward={rewardId:'game-queue',expectedRevision:0,title:'Közös játék',description:'Kézi jutalom',cost:50,enabled:false,stock:5,cooldownSeconds:60,startsAtMs:null,endsAtMs:null,confirm:true};
test('advanced admin endpoints require site-admin, same origin and explicit writes; saved reward cannot activate bot',async t=>{
 const {call,db}=await fixture(t);assert.equal((await call('reward-list',{},'')).status,401);assert.equal((await call('reward-save',reward,'viewer')).status,403);assert.equal((await call('reward-save',reward,'admin','https://evil.test')).status,400);assert.equal((await call('reward-save',{...reward,confirm:false})).status,400);
 assert.equal((await call('reward-save',{...reward,actorId:'forged',siteId:'other'})).status,400);const res=await call('reward-save',reward);assert.equal(res.status,200);const row=(await res.json()).data.entry;assert.equal(row.actor_id,'admin');assert.equal(db.prepare('SELECT site_id FROM chatbot_reward_catalog').get().site_id,site);
 const result=await (await call('reward-list',{})).json();assert.equal(result.data.catalog.length,1);assert.equal(result.data.redemptions.length,0);assert.equal((await call('reward-list',{},'admin',origin,'other')).status,403);
 assert.equal((await call('reward-reserve',{rewardId:reward.rewardId,expectedRewardRevision:1,userId:'101',redemptionId:'r-1',confirm:true})).status,409);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM chatbot_reward_redemptions').get().n,0);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM chatbot_configs').get().n,0);
 const status=(await (await call('status')).json()).data;assert.equal(status.activationAvailable,false);assert.equal(status.paused,true);assert.equal(status.moderationScopes.length,0);assert.equal(status.providerEventsAvailable,true);
});
test('bot moderation connection is explicitly opt-in; events remain unconfigured with read-only list',async t=>{
 const {call,db}=await fixture(t);assert.equal((await call('connect-moderation',{})).status,400);const result=await (await call('connect-moderation',{confirm:true})).json();assert.equal(result.ok,true);const auth=new URL(result.data.authorizationUrl);assert.equal(auth.origin,'https://id.twitch.tv');assert.ok(auth.searchParams.get('scope').includes('moderator:manage:chat_messages'));assert.equal(db.prepare('SELECT COUNT(*) AS n FROM bot_connections').get().n,0);
 const plain=new URL((await (await call('connect',{})).json()).data.authorizationUrl);assert.equal(plain.searchParams.get('scope'),'user:read:chat user:write:chat user:bot');
 const events=(await (await call('provider-events-list',{})).json()).data.events;assert.equal(events.length,20);assert.ok(events.every(e=>e.status==='not_subscribed'));for(const type of ['channel.bits.use','channel.custom_power_up_redemption.add','channel.ad_break.begin','channel.shoutout.create','channel.shoutout.receive','channel.hype_train.progress','channel.goal.begin','channel.goal.progress','channel.goal.end']){const power=events.find(e=>e.type===type);assert.equal(power.schemaAvailable,false);assert.equal(power.scopeAvailable,false);}assert.equal(events.find(e=>e.type==='channel.follow').scopeAvailable,false);
 assert.equal((await call('provider-events-subscribe',{type:'channel.raid'})).status,400);assert.equal((await call('provider-events-subscribe',{type:'bogus',confirm:true})).status,409);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM chatbot_provider_event_subscriptions').get().n,0);
});
test('health is read-only and site-admin only; overlay details require explicit confirmation and valid token',async t=>{
 const {call,db}=await fixture(t);
 assert.equal((await call('health',undefined,'')).status,401);
 assert.equal((await call('health',undefined,'viewer')).status,403);
 assert.equal((await call('health',undefined,'admin',origin,'other')).status,403);
 const status=await call('health');assert.equal(status.status,200);assert.equal((await status.json()).data.source,'stored_site_telemetry');
 const settings={sound:'chime',tts:true,muted:false,volume:30,durationMs:5000,locale:'hu-HU'};
 assert.equal((await call('overlay-settings-save',{confirm:true,settings})).status,409);
 assert.equal((await call('overlay-settings-save',{settings})).status,400);
 assert.equal((await call('overlay-create',{confirm:true})).status,200);
 assert.equal((await call('overlay-settings-save',{confirm:true,settings})).status,200);
 assert.deepEqual((await (await call('overlay-settings',{})).json()).data.settings,settings);
 assert.equal((await call('overlay-test',{kind:'raid',text:'Próba'})).status,400);
 assert.equal((await call('overlay-test',{confirm:true,kind:'raid',text:'x'.repeat(121)})).status,400);
 assert.equal((await call('overlay-test',{confirm:true,kind:'raid',text:'Próba',amount:42})).status,200);
 assert.equal(db.prepare('SELECT count(*) n FROM chatbot_overlay_events').get().n,1);
 assert.equal(db.prepare('SELECT count(*) n FROM chatbot_overlay_event_details').get().n,1);
 assert.equal(db.prepare('SELECT count(*) n FROM chatbot_outbox').get().n,0);
 assert.equal((await call('overlay-revoke',{confirm:true})).status,200);
 assert.equal((await call('overlay-test',{confirm:true,kind:'raid'})).status,409);
});
