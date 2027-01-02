import assert from "node:assert/strict";
import test from "node:test";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {compileDraft,emptyDraft,saveDraft,readWorkspace,simulateDraft,syntheticIdentity} from "../src/core/chatbot-workspace.ts";
import {handleChatbotCommand} from "../src/core/chatbot-runtime.ts";
const siteId="site-default",identity=syntheticIdentity(siteId);
const draft={...emptyDraft,commands:[{id:"hello",trigger:"hello",template:"Szia, {{user.display_name}}!",enabled:true,globalCooldownSeconds:30,userCooldownSeconds:30}]};
function fixture(t){
 const db=new DatabaseSync(":memory:");db.exec("CREATE TABLE sites(id TEXT PRIMARY KEY);INSERT INTO sites VALUES('site-default'),('other');CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,broadcaster_id TEXT,status TEXT);INSERT INTO site_twitch_connections VALUES('channel-site-default','site-default','100','connected');");
 const migration=readFileSync(new URL("../scripts/pending/0043_chatbot_foundation.sql",import.meta.url),"utf8");db.exec(migration);db.exec(migration);db.exec(readFileSync(new URL("../scripts/pending/0044_chatbot_automation.sql",import.meta.url),"utf8"));
 db.exec("INSERT INTO bot_connections(id,site_id,connected_by_user_id,channel_id,bot_user_id,bot_login,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status,updated_at) VALUES('bot-site-default','site-default','admin','100','101','fixture','fake','fake','fake','fake','[]','2999-01-01','connected','2026-01-01')");t.after(()=>db.close());
 const env={DB:{prepare(sql){const stmt=db.prepare(sql);let params=[];return {bind(...args){params=args;return this;},async first(){return stmt.get(...params)??null;},async all(){return {results:stmt.all(...params)};},async run(){if(/RETURNING/i.test(sql)){const results=stmt.all(...params);return {results,meta:{changes:results.length}};}return {results:[],meta:{changes:Number(stmt.run(...params).changes)}};}};},async batch(stmts){db.exec("BEGIN");try{const result=[];for(const stmt of stmts)result.push(await stmt.run());db.exec("COMMIT");return result;}catch(e){db.exec("ROLLBACK");throw e;}}}};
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

import {awardVerifiedActivity,readSubscription} from "../src/core/chatbot-runtime.ts";
import {readChatbotPoints} from "../src/core/chatbot-loyalty.ts";
function tenantBindings(db,at){
 // Deliberately identical Twitch identities but different sites, exact
 // subscriptions/callbacks, and connection row IDs. The grant belongs to the
 // site, not to a broadcaster ID that another workspace may also contain.
 db.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?)").run("channel-other","other","100","connected");
 db.exec("INSERT INTO bot_connections(id,site_id,connected_by_user_id,channel_id,bot_user_id,bot_login,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status,updated_at) VALUES('bot-other','other','admin','100','101','fixture','fake','fake','fake','fake','[]','2999-01-01','connected','2026-01-01')");
 for(const site of [siteId,"other"]){
  const config=compileDraft({...draft,loyalty:{enabled:true,award:site===siteId?2:7,dailyCap:50,minIntervalSeconds:60}},{siteId:site,channelId:"100",botUserId:"101"},1);assert.equal(config.ok,true);
  db.prepare("INSERT INTO chatbot_configs VALUES(?,1,?,1,?,0,?)").run(site,JSON.stringify(config.draft),JSON.stringify(config.draft),at);
  db.prepare("INSERT INTO chatbot_subscriptions VALUES(?,?,?,?,?,?,?)").run(site,"sub-"+site,"100","101",`https://${site}.test/api/integrations/twitch/chatbot/webhook`,"enabled",at);
 }
}
const tenantEvent=(site,messageId)=>({verified:true,siteId:site,platform:"twitch",channelId:"100",messageId,userId:"102",text:"!hello",badges:[],sourceChannelId:null,displayName:"Viewer",occurredAtMs:Date.now()});
const tenantPoints=(env,site)=>readChatbotPoints(env.DB,{siteId:site,platform:"twitch",userId:"102"});

test("same Twitch identities in two workspaces cannot mint foreign receipts, sends or loyalty awards",async t=>{
 const {db,env}=fixture(t),at=Date.now();tenantBindings(db,at);
 const a=await readSubscription(env,siteId),b=await readSubscription(env,"other");assert.notEqual(a.subscription_id,b.subscription_id);
 const foreign=tenantEvent("other","same-message");
 assert.equal(await handleChatbotCommand(env,foreign,"same-delivery",a,1),undefined);
 // Even a copied adapter that omits its site label cannot use a foreign
 // subscription ID/callback to consume the recipient workspace's budget.
 const {site_id:_site,...unlabelled}=a;
 assert.equal(await handleChatbotCommand(env,foreign,"same-delivery",unlabelled,1),undefined);
 await awardVerifiedActivity(env,foreign,unlabelled,1);
 assert.equal(db.prepare("SELECT count(*) n FROM chatbot_receipts").get().n,0);assert.equal(db.prepare("SELECT count(*) n FROM chatbot_outbox").get().n,0);
 assert.equal(await tenantPoints(env,"other"),0);
 await awardVerifiedActivity(env,foreign,b,1);await awardVerifiedActivity(env,tenantEvent(siteId,"same-message"),a,1);
 assert.equal(await tenantPoints(env,"other"),7);assert.equal(await tenantPoints(env,siteId),2);
 const reservations=[await handleChatbotCommand(env,foreign,"same-delivery",b,1),await handleChatbotCommand(env,tenantEvent(siteId,"same-message"),"same-delivery",a,1)];
 assert.ok(reservations.every(send=>typeof send==="function"));
 assert.deepEqual(db.prepare("SELECT site_id FROM chatbot_receipts ORDER BY site_id").all().map(row=>row.site_id),["other",siteId]);
 assert.deepEqual(db.prepare("SELECT site_id FROM chatbot_outbox ORDER BY site_id").all().map(row=>row.site_id),["other",siteId]);
});

test("private admission and loyalty INSERT recheck exact subscription and reciprocal managed mode atomically",async t=>{
 const {db,env}=fixture(t),at=Date.now();tenantBindings(db,at);
 let sub=await readSubscription(env,siteId),prepare=env.DB.prepare.bind(env.DB),swapped=false;
 env.DB.prepare=sql=>{
  if(!swapped&&sql.includes("INSERT INTO chatbot_receipts")){swapped=true;db.prepare("UPDATE chatbot_subscriptions SET updated_at=?,callback=? WHERE site_id=?").run(at+1,"https://moved.test/api/integrations/twitch/chatbot/webhook",siteId);}
  return prepare(sql);
 };
 assert.equal(await handleChatbotCommand(env,tenantEvent(siteId,"race"),"race-delivery",sub,1),undefined);assert.equal(swapped,true);
 assert.equal(db.prepare("SELECT count(*) n FROM chatbot_receipts").get().n,0);assert.equal(db.prepare("SELECT count(*) n FROM chatbot_outbox").get().n,0);
 sub=await readSubscription(env,siteId);swapped=false;
 env.DB.prepare=sql=>{
  if(!swapped&&sql.includes("INSERT INTO chatbot_loyalty_ledger")){swapped=true;db.prepare("UPDATE chatbot_subscriptions SET updated_at=? WHERE site_id=?").run(at+2,siteId);}
  return prepare(sql);
 };
 await awardVerifiedActivity(env,tenantEvent(siteId,"raced-award"),sub,1);assert.equal(swapped,true);assert.equal(await tenantPoints(env,siteId),0);
 env.DB.prepare=prepare;
 // A managed binding in one workspace does not suppress private execution in
 // a different tenant, and disabling managed runtime is not an escape hatch.
 db.exec("CREATE TABLE twitch_managed_bot_registrations(site_id TEXT PRIMARY KEY,state TEXT);INSERT INTO twitch_managed_bot_registrations VALUES('site-default','verified')");
 env.TWITCH_MANAGED_BOT_SCHEMA_READY="enabled";env.TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY="disabled";
 const own=await readSubscription(env,siteId),other=await readSubscription(env,"other");
 assert.equal(await handleChatbotCommand(env,tenantEvent(siteId,"blocked"),"blocked",own,1),undefined);await awardVerifiedActivity(env,tenantEvent(siteId,"blocked"),own,1);assert.equal(await tenantPoints(env,siteId),0);
 assert.equal(typeof await handleChatbotCommand(env,tenantEvent("other","allowed"),"allowed",other,1),"function");await awardVerifiedActivity(env,tenantEvent("other","allowed"),other,1);assert.equal(await tenantPoints(env,"other"),7);
});

test("queued private command loses exact channel connection and is cancelled without touching other tenant/provider",async t=>{
 const {db,env}=fixture(t),at=Date.now();tenantBindings(db,at);
 const a=await readSubscription(env,siteId),b=await readSubscription(env,"other");
 const send=await handleChatbotCommand(env,tenantEvent(siteId,"pending"),"pending",a,1);
 const other=await handleChatbotCommand(env,tenantEvent("other","pending"),"pending",b,1);assert.equal(typeof other,"function");assert.equal(typeof send,"function");
 db.prepare("UPDATE site_twitch_connections SET id=? WHERE site_id=?").run("replacement-channel",siteId);
 const old=globalThis.fetch;let provider=0;globalThis.fetch=async()=>{provider++;throw Error("unexpected provider");};t.after(()=>globalThis.fetch=old);
 await send();await send();assert.equal(provider,0);
 assert.equal(db.prepare("SELECT status FROM chatbot_outbox WHERE site_id=? AND message_id='pending'").get(siteId).status,"cancelled");
 assert.equal(db.prepare("SELECT status FROM chatbot_outbox WHERE site_id=? AND message_id='pending'").get("other").status,"reserved");
});

import {encryptTwitchToken} from '../src/core/twitch-crypto.ts';
// Use the exact proposed table DDL (no candidate activation, no provider-side
// acquisition): these rows model preserved historical holds from managed mode.
function installHistoricalHolds(db){
 const sql=readFileSync(new URL('../scripts/pending/0071_twitch_managed_cost_command_escrow.sql',import.meta.url),'utf8');
 const table=sql.match(/CREATE TABLE IF NOT EXISTS twitch_managed_chatbot_cost_holds \([\s\S]*?\n\);/u)?.[0];assert.ok(table);db.exec(table);
 const hold=db.prepare('INSERT INTO twitch_managed_chatbot_cost_holds VALUES(?,?,?,?,?,?,?,?)');
 const add=(site,user,nonce,cost,state)=>hold.run(site,nonce.repeat(64),user,'historical',cost,state,1,1);
 add(siteId,'102','a',30,'held');add(siteId,'102','b',40,'review_required');
 add(siteId,'102','c',90,'settled');add(siteId,'102','d',90,'released');
 add(siteId,'103','e',99,'held');add('other','102','a',5,'review_required');
}
async function grantFixture({db,env},at){
 for(const field of ['broadcaster_login','access_token_ciphertext','access_token_iv','refresh_token_ciphertext','refresh_token_iv','access_token_expires_at','last_validated_at','scopes_json'])db.exec('ALTER TABLE site_twitch_connections ADD COLUMN '+field+' TEXT');
 const key='fixture-balance-key',token=await encryptTwitchToken(key,'fixture-owner-token');
 const stamp=new Date(at).toISOString(),expiry=new Date(at+3600000).toISOString();
 db.prepare("UPDATE site_twitch_connections SET broadcaster_login='owner',scopes_json=?,access_token_ciphertext=?,access_token_iv=?,refresh_token_ciphertext=?,refresh_token_iv=?,access_token_expires_at=?,last_validated_at=?").run('["channel:bot"]',token.ciphertext,token.iv,token.ciphertext,token.iv,expiry,stamp);
 db.prepare('UPDATE bot_connections SET scopes_json=?,last_validated_at=?,access_token_expires_at=?').run('["user:read:chat","user:write:chat","user:bot"]',stamp,expiry);
 Object.assign(env,{TWITCH_CLIENT_ID:'fixture-client',TWITCH_CLIENT_SECRET:'fixture-secret',TWITCH_TOKEN_ENCRYPTION_KEY:key});
}
test('private points.balance and command admission exclude unresolved managed holds across two tenants even when runtime flags are off',async t=>{
 const f=fixture(t),{db,env}=f,at=Date.now();tenantBindings(db,at);installHistoricalHolds(db);await grantFixture(f,at);
 for(const site of [siteId,'other']){
  const compiled=compileDraft({...draft,loyalty:{enabled:true,award:1,dailyCap:50,minIntervalSeconds:60},commands:[{id:'balance',trigger:'balance',template:'Spendable {{points.balance}}',enabled:true},{id:'costly',trigger:'costly',template:'cost',enabled:true,pointsCost:31},{id:'racy',trigger:'racy',template:'cost',enabled:true,pointsCost:10},{id:'stale',trigger:'stale',template:'Spendable {{points.balance}}',enabled:true}]},{siteId:site,channelId:'100',botUserId:'101'},1);assert.equal(compiled.ok,true);
  db.prepare('UPDATE chatbot_configs SET active_json=?,draft_json=? WHERE site_id=?').run(JSON.stringify(compiled.draft),JSON.stringify(compiled.draft),site);
  const bal=site===siteId?100:200;
  db.prepare("INSERT INTO chatbot_loyalty_ledger(site_id,platform,user_id,source_key,kind,delta,balance_after,created_at_ms,actor_id,reason) VALUES(?,'twitch','102','adjust:seed','adjust',?,?,?,'admin','fixture')").run(site,bal,bal,at);
 }
 const original=globalThis.fetch,messages=[];t.after(()=>globalThis.fetch=original);
 globalThis.fetch=async (input,init)=>{
  if(String(input)==='https://id.twitch.tv/oauth2/token')return Response.json({access_token:'fixture-app-token',expires_in:3600,token_type:'bearer'});
  assert.equal(String(input),'https://api.twitch.tv/helix/chat/messages');messages.push(JSON.parse(init.body).message);return Response.json({data:[{is_sent:true,message_id:'sent-message',drop_reason:null}]});
 };
 // A previously managed tenant has unresolved holds after switching to private.
 const a=await readSubscription(env,siteId),b=await readSubscription(env,'other');
 const event=(site,id,cmd)=>({...tenantEvent(site,id),text:'!'+cmd});
 assert.equal(await handleChatbotCommand(env,event('other','cross','balance'),'foreign',a,1),undefined);
 for(const [site,subscription] of [[siteId,a],['other',b]]){const send=await handleChatbotCommand(env,event(site,'same-message','balance'),'same-delivery',subscription,1);assert.equal(typeof send,'function');await send();await send();}
 assert.deepEqual(messages,['Spendable 30','Spendable 195']);
 assert.equal(await handleChatbotCommand(env,event(siteId,'too-costly','costly'),'costly',a,1),undefined);
 assert.equal(typeof await handleChatbotCommand(env,event('other','too-costly','costly'),'costly',b,1),'function');
 assert.equal(await tenantPoints(env,siteId),100);assert.equal(await tenantPoints(env,'other'),169);
 assert.equal(db.prepare("SELECT count(*) n FROM chatbot_loyalty_ledger WHERE kind='spend'").get().n,1);
 assert.equal(db.prepare('SELECT count(*) n FROM twitch_managed_chatbot_cost_holds').get().n,6);
 // Hold state changes after balance read must not admit a paid command or
 // publish a now-incorrect queued balance reply, even without the SQL trigger.
 const prepare=env.DB.prepare.bind(env.DB),stale=await handleChatbotCommand(env,event(siteId,'stale','stale'),'stale',a,1);assert.equal(typeof stale,'function');
 db.prepare("UPDATE twitch_managed_chatbot_cost_holds SET state='released' WHERE site_id=? AND receipt_nonce=?").run(siteId,'a'.repeat(64));
 await stale();assert.deepEqual(messages,['Spendable 30','Spendable 195']);
 assert.equal(db.prepare("SELECT status FROM chatbot_outbox WHERE site_id=? AND message_id='stale'").get(siteId).status,'cancelled');
 let raced=false;env.DB.prepare=sql=>{if(!raced&&sql.includes('INSERT INTO chatbot_outbox')){raced=true;db.prepare("INSERT INTO twitch_managed_chatbot_cost_holds VALUES(?,?,'102','historical',55,'held',1,1)").run(siteId,'f'.repeat(64));}return prepare(sql);};
 assert.equal(await handleChatbotCommand(env,event(siteId,'raced','racy'),'raced',a,1),undefined);assert.equal(raced,true);
 assert.equal(db.prepare("SELECT count(*) n FROM chatbot_outbox WHERE message_id='raced'").get().n,0);assert.equal(await tenantPoints(env,siteId),100);
 // No authoritative schema read -> no fabricated balance, no new receipt.
 env.DB.prepare=sql=>{if(sql.includes('sqlite_master')&&sql.includes('twitch_managed_chatbot_cost_holds'))throw Error('schema unreadable');return prepare(sql);};
 assert.equal(await handleChatbotCommand(env,event(siteId,'schema-failure','costly'),'schema-failure',a,1),undefined);
 assert.equal(db.prepare("SELECT count(*) n FROM chatbot_receipts WHERE message_id='schema-failure'").get().n,0);
});

test('private points command refuses an optional hold-schema transition before atomic spend admission',async t=>{
 const {db,env}=fixture(t),at=Date.now();tenantBindings(db,at);
 const compiled=compileDraft({...draft,loyalty:{enabled:true,award:1,dailyCap:50,minIntervalSeconds:60},commands:[{id:'costly',trigger:'costly',template:'cost',enabled:true,pointsCost:3}]},identity,1);assert.equal(compiled.ok,true);
 db.prepare('UPDATE chatbot_configs SET active_json=?,draft_json=? WHERE site_id=?').run(JSON.stringify(compiled.draft),JSON.stringify(compiled.draft),siteId);
 db.prepare("INSERT INTO chatbot_loyalty_ledger(site_id,platform,user_id,source_key,kind,delta,balance_after,created_at_ms,actor_id,reason) VALUES(?,'twitch','102','adjust:seed','adjust',100,100,?,'admin','fixture')").run(siteId,at);
 const sub=await readSubscription(env,siteId),prepare=env.DB.prepare.bind(env.DB);let installed=false;
 env.DB.prepare=sql=>{if(!installed&&sql.includes('INSERT INTO chatbot_outbox')){installed=true;installHistoricalHolds(db);}return prepare(sql);};
 assert.equal(await handleChatbotCommand(env,{...tenantEvent(siteId,'schema-transition'),text:'!costly'},'schema-transition',sub,1),undefined);assert.equal(installed,true);
 assert.equal(await tenantPoints(env,siteId),100);assert.equal(db.prepare("SELECT count(*) n FROM chatbot_outbox").get().n,0);assert.equal(db.prepare("SELECT count(*) n FROM chatbot_loyalty_ledger WHERE kind='spend'").get().n,0);
});

test('private runtime and synthetic preview resolve only exact free subcommands, never unknown family or dependency',async t=>{
 const {db,env}=fixture(t),raw={...emptyDraft,commands:[{id:'rules',trigger:'info rules',template:'Rules for {{user.display_name}}',replyMode:'reply'},{id:'faq',trigger:'info faq',template:'FAQ'},{id:'vote',trigger:'info vote',template:'Vote {{args[0]}} · {{args[1]}}',argumentPolicy:{fields:[{kind:'choice',required:true,values:['blue','red']},{kind:'integer',required:true,min:1,max:5}]}}]},compiled=compileDraft(raw,identity,1);assert.ok(compiled.ok);
 const simulation=simulateDraft(raw,siteId,1,'!INFO RULES',[],'unknown');assert.equal(simulation.command.intent.commandId,'rules');assert.equal(simulation.command.intent.message,'Rules for TesztNéző');assert.equal(simulateDraft(raw,siteId,1,'!info unknown',[],'unknown').command.reason,'COMMAND_UNKNOWN');
 assert.equal(simulateDraft(raw,siteId,1,'!info vote red 3',[],'unknown').command.intent.message,'Vote red · 3');assert.equal(simulateDraft(raw,siteId,1,'!info vote red 99',[],'unknown').command.reason,'ARGUMENT_POLICY_DENIED');
 const loyalty={enabled:true,award:1,dailyCap:50,minIntervalSeconds:60};assert.equal(compileDraft({...raw,loyalty,viewerRewards:{enabled:true},commands:[{id:'root',trigger:'pont extra',template:'x'}]},identity,1).ok,false);
 const tmr={id:'timer',enabled:false,timezone:'Europe/Budapest',schedule:{kind:'interval',anchorAt:Date.now(),intervalSeconds:600},startAt:null,endAt:null,livePolicy:'always',channelId:null,gameIds:[],quietHours:null,activity:null,cooldownSeconds:0,maxLatenessSeconds:60,priority:0,rotation:{mode:'sequential',items:[{id:'i',kind:'command',value:'rules',weight:1}]}};
 const flow={schemaVersion:1,id:'flow',enabled:false,trigger:{kind:'chat.command',reference:'rules'},entry:'action',nodes:[{id:'action',kind:'action',action:{kind:'chat.reply',text:'Hi'}}],edges:[]};
 assert.ok(compileDraft({...raw,timers:[{...tmr,rotation:{mode:'sequential',items:[{id:'i',kind:'text',value:'Hi',weight:1}]}}]},identity,1).ok);assert.deepEqual(compileDraft({...raw,timers:[tmr]},identity,1),{ok:false,errors:['SUBCOMMAND_DEPENDENCY_UNSUPPORTED']});
 assert.deepEqual(compileDraft({...raw,timers:[{...tmr,rotation:{mode:'sequential',items:[{id:'i',kind:'command',value:'vote',weight:1}]}}]},identity,1),{ok:false,errors:['SUBCOMMAND_DEPENDENCY_UNSUPPORTED']});
 assert.ok(compileDraft({...raw,flows:[{...flow,trigger:{kind:'chat.command',reference:'other'}}]},identity,1).ok);assert.deepEqual(compileDraft({...raw,flows:[flow]},identity,1),{ok:false,errors:['SUBCOMMAND_DEPENDENCY_UNSUPPORTED']});
 assert.deepEqual(compileDraft({...raw,flows:[{...flow,trigger:{kind:'chat.command',reference:'vote'}}]},identity,1),{ok:false,errors:['SUBCOMMAND_DEPENDENCY_UNSUPPORTED']});
 assert.ok(await saveDraft(env,siteId,0,compiled.draft));const sub={subscription_id:'sub',broadcaster_id:'100',bot_id:'101',callback:'https://creator.test/api/integrations/twitch/chatbot/webhook',status:'enabled',updated_at:Date.now()};
 db.prepare('INSERT INTO chatbot_subscriptions VALUES(?,?,?,?,?,?,?)').run(siteId,sub.subscription_id,sub.broadcaster_id,sub.bot_id,sub.callback,sub.status,sub.updated_at);
 db.exec('UPDATE chatbot_configs SET active_revision=draft_revision,active_json=draft_json,paused=0');
 const evt={verified:true,siteId,platform:'twitch',channelId:'100',messageId:'sub-msg',userId:'102',text:'!info rules',badges:[],sourceChannelId:null,displayName:'Viewer',occurredAtMs:Date.now()};
 for(const [index,text] of ['!info','!info missing','!info rules extra'].entries())assert.equal(await handleChatbotCommand(env,{...evt,messageId:'bad-'+index,text},'delivery-'+index,sub),undefined);
 assert.equal(db.prepare('SELECT count(*) n FROM chatbot_outbox').get().n,0);assert.equal(typeof await handleChatbotCommand(env,evt,'delivery-sub',sub),'function');assert.deepEqual({...db.prepare('SELECT command_id,status FROM chatbot_outbox').get()},{command_id:'rules',status:'reserved'});
 const typed={...evt,messageId:'typed-message',text:'!info vote red 3'};assert.equal(typeof await handleChatbotCommand(env,typed,'delivery-typed',sub),'function');assert.deepEqual({...db.prepare('SELECT command_id,status FROM chatbot_outbox WHERE command_id=?').get('vote')},{command_id:'vote',status:'reserved'});
 assert.equal(await handleChatbotCommand(env,{...evt,messageId:'typed-bad',text:'!info vote red 3 extra'},'delivery-typed-bad',sub),undefined);
 assert.equal(await handleChatbotCommand(env,evt,'repeat-sub',sub),undefined);assert.equal(db.prepare("SELECT count(*) n FROM chatbot_loyalty_ledger WHERE kind='spend'").get().n,0);
});


test('private exact live title/category commands send scoped values for two creators, cancel on a late final-fence contradiction',async t=>{
 const f=fixture(t),{db,env}=f,at=Date.now();tenantBindings(db,at);await grantFixture(f,at);
 db.exec('CREATE TABLE twitch_eventsub_events(site_id TEXT,broadcaster_id TEXT,event_type TEXT,event_json TEXT,occurred_at TEXT,received_at TEXT)');
 for(const site of [siteId,'other']){const c=compileDraft({...draft,commands:[{id:'live',trigger:'live',template:'{{stream.title}} · {{stream.category_id}}',enabled:true,globalCooldownSeconds:0,userCooldownSeconds:0}]},{siteId:site,channelId:'100',botUserId:'101'},1);assert.ok(c.ok);db.prepare('UPDATE chatbot_configs SET active_json=?,draft_json=? WHERE site_id=?').run(JSON.stringify(c.draft),JSON.stringify(c.draft),site);}
 const {creatorLiveReader}=await import('../src/core/creator-live.ts');const reader=creatorLiveReader.read;creatorLiveReader.read=async (_env,site,broadcaster)=>{assert.equal(broadcaster,'100');return {state:'fresh',streamStatus:'live',observedAt:new Date(at-100).toISOString(),streamGameId:site===siteId?'9':'8',streamTitleExact:site===siteId?'First Creator':'Second Creator'};};t.after(()=>creatorLiveReader.read=reader);
 const original=globalThis.fetch,messages=[];t.after(()=>globalThis.fetch=original);globalThis.fetch=async (input,init)=>{if(String(input)==='https://id.twitch.tv/oauth2/token')return Response.json({access_token:'fixture-app-token',expires_in:3600,token_type:'bearer'});assert.equal(String(input),'https://api.twitch.tv/helix/chat/messages');messages.push(JSON.parse(init.body).message);return Response.json({data:[{is_sent:true,message_id:'sent-message',drop_reason:null}]});};
 const a=await readSubscription(env,siteId),b=await readSubscription(env,'other');const evt=(site,id)=>({...tenantEvent(site,id),text:'!live'});
 assert.equal(await handleChatbotCommand(env,evt('other','foreign'),'foreign',a,1),undefined);
 for(const [site,subscription] of [[siteId,a],['other',b]]){const send=await handleChatbotCommand(env,evt(site,'same-message'),'same-delivery',subscription,1);assert.equal(typeof send,'function');await send();}
 assert.deepEqual(messages,['First Creator · 9','Second Creator · 8']);
 const send=await handleChatbotCommand(env,evt(siteId,'raced'),'raced',a,1);assert.equal(typeof send,'function');
 const prepare=env.DB.prepare.bind(env.DB);let finalReads=0;env.DB.prepare=(sql)=>{if(sql.startsWith('SELECT 1 WHERE')&&sql.includes('twitch_eventsub_events')&&++finalReads===2)db.prepare('INSERT INTO twitch_eventsub_events VALUES(?,?,?,?,?,?)').run(siteId,'100','channel.update',JSON.stringify({title:'Modified',category_id:'9'}),new Date(at-1000).toISOString(),new Date().toISOString());return prepare(sql);};
 await send();assert.equal(finalReads,2);assert.equal(messages.length,2);assert.equal(db.prepare("SELECT status FROM chatbot_outbox WHERE site_id=? AND message_id='raced'").get(siteId).status,'cancelled');
});

test('fixed creator reply pool is immutable draft-only data, deterministic simulation and no timer/flow dependencies',async t=>{
 const {db,env}=fixture(t),raw={...emptyDraft,commands:[{id:'quote',trigger:'quote',enabled:true,template:'{{random.choice}}',replyPool:['First quote','Second quote']}]};
 const compiled=compileDraft(raw,identity,1);assert.ok(compiled.ok);assert.deepEqual(compiled.draft.commands[0].replyPool,['First quote','Second quote']);assert.ok(await saveDraft(env,siteId,0,compiled.draft));
 assert.equal((await readWorkspace(env,siteId)).active_revision,null);
 assert.equal(simulateDraft(raw,siteId,1,'!quote',[],'unknown').command.intent.message,'First quote');
 assert.equal(simulateDraft(raw,siteId,1,'!quote injected',[],'unknown').command.reason,'ARGUMENT_POLICY_DENIED');
 const tmr={id:'timer',enabled:false,timezone:'Europe/Budapest',schedule:{kind:'interval',anchorAt:Date.now(),intervalSeconds:600},startAt:null,endAt:null,livePolicy:'always',channelId:null,gameIds:[],quietHours:null,activity:null,cooldownSeconds:0,maxLatenessSeconds:60,priority:0,rotation:{mode:'sequential',items:[{id:'i',kind:'command',value:'quote',weight:1}]}};
 const flow={schemaVersion:1,id:'flow',enabled:false,trigger:{kind:'chat.command',reference:'quote'},entry:'action',nodes:[{id:'action',kind:'action',action:{kind:'chat.reply',text:'Hi'}}],edges:[]};
 assert.deepEqual(compileDraft({...raw,timers:[tmr]},identity,1),{ok:false,errors:['REPLY_POOL_DEPENDENCY_UNSUPPORTED']});
 assert.deepEqual(compileDraft({...raw,flows:[flow]},identity,1),{ok:false,errors:['REPLY_POOL_DEPENDENCY_UNSUPPORTED']});
 assert.equal(db.prepare("SELECT count(*) n FROM chatbot_outbox").get().n,0);
});

test('private bot fixed reply pool is tenant-local, active-snapshot-only, no provider lookup for a quote',async t=>{
 const f=fixture(t),{db,env}=f,at=Date.now();tenantBindings(db,at);await grantFixture(f,at);
 const pool=site=>['Quote '+site+' first','Quote '+site+' second'];
 for(const site of [siteId,'other']){
  const c=compileDraft({...draft,commands:[{id:'quote',trigger:'quote',template:'{{random.choice}}',replyPool:pool(site),enabled:true,globalCooldownSeconds:0,userCooldownSeconds:0}]},{siteId:site,channelId:'100',botUserId:'101'},1);assert.ok(c.ok);
  db.prepare('UPDATE chatbot_configs SET active_json=?,draft_json=? WHERE site_id=?').run(JSON.stringify(c.draft),JSON.stringify({...c.draft,commands:[{...c.draft.commands[0],replyPool:['Draft only first','Draft only second']}]}),site);
 }
 const original=globalThis.fetch,messages=[];t.after(()=>globalThis.fetch=original);globalThis.fetch=async (input,init)=>{if(String(input)==='https://id.twitch.tv/oauth2/token')return Response.json({access_token:'fixture-app-token',expires_in:3600,token_type:'bearer'});assert.equal(String(input),'https://api.twitch.tv/helix/chat/messages');messages.push(JSON.parse(init.body).message);return Response.json({data:[{is_sent:true,message_id:'sent-message',drop_reason:null}]});};
 const a=await readSubscription(env,siteId),b=await readSubscription(env,'other');
 for(const [site,subscription] of [[siteId,a],['other',b]]){
  const evt={...tenantEvent(site,'same-quote'),text:'!quote'};const send=await handleChatbotCommand(env,evt,'same-delivery',subscription,1);assert.equal(typeof send,'function');await send();assert.ok(pool(site).includes(messages.at(-1)));
  assert.equal(await handleChatbotCommand(env,{...evt,messageId:'injected',text:'!quote viewer | injection'},'bad',subscription,1),undefined);
  assert.equal(await handleChatbotCommand(env,evt,'repeat',subscription,1),undefined);
 }
 assert.equal(messages.length,2);
});

test('private quote command uses independently gated exact catalog revisions after admission, two-tenant isolation and final revocation fence',async t=>{
 const f=fixture(t),{db,env}=f,at=Date.now();tenantBindings(db,at);await grantFixture(f,at);
 db.exec("ALTER TABLE sites ADD COLUMN status TEXT NOT NULL DEFAULT 'active'");
 db.exec(readFileSync(new URL('../scripts/pending/0088_community_quote_library.sql',import.meta.url),'utf8'));
 Object.assign(env,{SITE_MEMBERSHIP_ENFORCEMENT:'enabled',SITE_SCOPED_SETTINGS_ENABLED:'enabled',SITE_TENANT_ADMIN_ENABLED:'enabled',TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY:'enabled',CREATOR_QUOTE_LIBRARY_READY:'enabled',TWITCH_MANAGED_BOT_QUOTE_COMMAND_READY:'enabled'});
 const id='aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
 for(const site of [siteId,'other']){
  const text=site===siteId?'Private Alpha':'Private Beta';
  db.prepare("INSERT INTO community_quote_library VALUES(?,?,1,?,'active',?,?,'create',?,?)").run(site,id,text,crypto.randomUUID(),'admin',at,at);
  const c=compileDraft({...draft,commands:['quote','race'].map(trigger=>({id:trigger,trigger,template:'{{random.choice}}',quoteBinding:{quotes:[{quoteId:id,revision:1}],discloseToChat:true},enabled:true,globalCooldownSeconds:5,userCooldownSeconds:15}))},{siteId:site,channelId:'100',botUserId:'101'},1);assert.equal(c.ok,true,JSON.stringify(c));
  db.prepare('UPDATE chatbot_configs SET active_json=?,draft_json=? WHERE site_id=?').run(JSON.stringify(c.draft),JSON.stringify(c.draft),site);
 }
 const original=globalThis.fetch,messages=[];t.after(()=>globalThis.fetch=original);
 globalThis.fetch=async (input,init)=>{if(String(input)==='https://id.twitch.tv/oauth2/token')return Response.json({access_token:'fixture-app-token',expires_in:3600,token_type:'bearer'});assert.equal(String(input),'https://api.twitch.tv/helix/chat/messages');messages.push(JSON.parse(init.body).message);return Response.json({data:[{is_sent:true,message_id:'sent-message',drop_reason:null}]});};
 const a=await readSubscription(env,siteId),b=await readSubscription(env,'other');
 const event=(site,name,trigger='quote')=>({...tenantEvent(site,name),text:'!'+trigger});
 const originalPrepare=env.DB.prepare.bind(env.DB);let reads=0,quoteChecks=0,race=false;
 env.DB.prepare=(sql)=>{if(sql.startsWith('SELECT q.quote_id,q.revision,q.quote_text'))reads++;
  if(race&&sql.includes('SELECT count(*) FROM community_quote_library')&&sql.includes('chatbot_outbox')&&++quoteChecks===2){
   db.prepare("UPDATE community_quote_library SET revision=2,quote_text='Edited privately',last_request_id=?,operation='update',updated_at_ms=? WHERE site_id=? AND quote_id=?").run(crypto.randomUUID(),Date.now(),siteId,id);
  }
  return originalPrepare(sql);
 };
 assert.equal(await handleChatbotCommand(env,event(siteId,'off'),'off',a,1),undefined);assert.equal(reads,0);
 env.TWITCH_PRIVATE_BOT_QUOTE_COMMAND_READY='enabled';
 for(const [site,subscription] of [[siteId,a],['other',b]]){
  const before=reads,send=await handleChatbotCommand(env,event(site,'same-quote'),'same-delivery',subscription,1);assert.equal(typeof send,'function');assert.equal(reads,before,'no quote lookup before durable admission');await send();await send();assert.equal(reads,before+1);
  assert.equal(await handleChatbotCommand(env,{...event(site,'injected'),text:'!quote viewer | injection'},'bad',subscription,1),undefined);
  assert.equal(await handleChatbotCommand(env,event(site,'same-quote'),'repeat',subscription,1),undefined);
 }
 assert.deepEqual(messages,['Private Alpha','Private Beta']);
 const pending=await handleChatbotCommand(env,event(siteId,'race','race'),'race',a,1);assert.equal(typeof pending,'function');race=true;await pending();assert.equal(quoteChecks,2);assert.equal(messages.length,2);
 assert.equal(db.prepare("SELECT status FROM chatbot_outbox WHERE site_id=? AND message_id='race'").get(siteId).status,'cancelled');
 assert.equal(db.prepare("SELECT quote_text FROM community_quote_library WHERE site_id=? AND quote_id=?").get('other',id).quote_text,'Private Beta');
});
