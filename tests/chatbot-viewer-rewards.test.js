import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {normalizeChatbotViewerRewardsPolicy,parseChatbotViewerRewardCommand,handleChatbotViewerReward,CHATBOT_VIEWER_REWARD_DAILY_LIMIT} from '../src/core/chatbot-viewer-rewards.ts';
import {saveChatbotReward,listChatbotRedemptions,listChatbotPublicRewards,readChatbotPublicReward,resolveChatbotReward,prepareChatbotViewerRewardReservation} from '../src/core/chatbot-rewards.ts';
import {adjustChatbotPoints,readChatbotPoints,readChatbotPointsHistory} from '../src/core/chatbot-loyalty.ts';
const schema=['0043_chatbot_foundation.sql','0044_chatbot_automation.sql','0045_chatbot_rewards.sql'].map(f=>readFileSync(new URL('../scripts/pending/'+f,import.meta.url),'utf8'));
const D1=sqlite=>({
 prepare(sql){const stmt=args=>({bind:(...v)=>stmt(v),async first(){const result=sqlite.prepare(sql).get(...args);return result?{...result}:null;},async all(){return {results:sqlite.prepare(sql).all(...args).map(x=>({...x})),meta:{changes:sqlite.prepare('SELECT changes() n').get().n}};},async run(){return {meta:sqlite.prepare(sql).run(...args)};}});return stmt([]);},
 async batch(statements){sqlite.exec('BEGIN IMMEDIATE');try{let result=[];for(const stmt of statements)result.push(await stmt.all());sqlite.exec('COMMIT');return result;}catch(e){sqlite.exec('ROLLBACK');throw e;}}
});
const day=86400000,now=Math.floor(1800000000000/day)*day+3600000,site={siteId:'a-site'},other={siteId:'b-site'},acc={...site,platform:'twitch',userId:'123'},acc2={...site,platform:'twitch',userId:'456'},otherAcc={...acc,...other};
const sub={subscription_id:'sub-a',broadcaster_id:'200',bot_id:'201',callback:'https://example.test/a',status:'enabled',updated_at:now};
const config={loyalty:{enabled:true,award:10,dailyCap:50,minIntervalSeconds:60},viewerRewards:{enabled:true}};
const event=(overrides={})=>({...acc,verified:true,messageId:'msg-a',channelId:'200',text:'!pont',badges:[],sourceChannelId:null,displayName:'NEVER_EMIT_DISPLAY_NAME',occurredAtMs:now,...overrides});
function setup(){
 const sqlite=new DatabaseSync(':memory:');sqlite.exec("PRAGMA foreign_keys=ON; CREATE TABLE sites(id TEXT PRIMARY KEY); INSERT INTO sites VALUES ('a-site'),('b-site'); CREATE TABLE site_twitch_connections(site_id TEXT PRIMARY KEY,broadcaster_id TEXT,status TEXT,id TEXT UNIQUE NOT NULL);");
 for(const sql of schema)sqlite.exec(sql);
 for(const [id,broadcaster,bot,suffix] of [['a-site','200','201','a'],['b-site','300','301','b']]){
  const json=JSON.stringify(config);
  sqlite.prepare('INSERT INTO chatbot_configs VALUES(?,1,?,1,?,0,?)').run(id,json,json,now);
  sqlite.prepare("INSERT INTO chatbot_subscriptions VALUES(?,?,?,?,?,'enabled',?)").run(id,'sub-'+suffix,broadcaster,bot,'https://example.test/'+suffix,now);
  sqlite.prepare("INSERT INTO bot_connections(id,site_id,connected_by_user_id,channel_id,bot_user_id,bot_login,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status,updated_at) VALUES(?,?, 'admin',?,?,'bot','cipher','iv','cipher','iv','[]','2030-01-01','connected','2026-01-01')").run(id,id,broadcaster,bot);
  sqlite.prepare("INSERT INTO site_twitch_connections VALUES(?,?,'connected',?)").run(id,broadcaster,'channel-'+id);
 }
 const db=D1(sqlite),env={DB:db};let clock=now;
 const messages=[],auth=[];
 const opts={suppressDownstream:false,expectedRevision:1,now:()=>clock,authorizeReply:async(_,e,s)=>{auth.push({site:e.siteId,channel:s.broadcaster_id});return async m=>{messages.push(m);return {status:'sent',messageId:'sent-a'};};}};
 return {db,env,sqlite,messages,auth,opts,time:n=>{clock=n;},close:()=>sqlite.close()};
}
const save=(db,values={},s=site)=>saveChatbotReward(db,s,{rewardId:'badge',expectedRevision:0,title:'Közösségi jelvény',description:'PRIVATE_ADMIN_DESCRIPTION',cost:50,enabled:true,stock:1,cooldownSeconds:60,startsAtMs:null,endsAtMs:null,actorId:'PRIVATE_ADMIN_ACTOR',nowMs:now,...values});
const topup=(db,amount=100,a=acc,id='funds')=>adjustChatbotPoints(db,a,{sourceId:id,delta:amount,actorId:'PRIVATE_ADMIN_ACTOR',reason:'PRIVATE_ADJUST_REASON',nowMs:now});
async function run(f,overrides={},delivery='delivery-a',subscription=sub,options={}){return handleChatbotViewerReward(f.env,event(overrides),delivery,subscription,{...f.opts,...options});}
const empty=f=>{assert.equal(f.sqlite.prepare('SELECT count(*) n FROM chatbot_receipts').get().n,0);assert.equal(f.sqlite.prepare('SELECT count(*) n FROM chatbot_outbox').get().n,0);assert.equal(f.sqlite.prepare('SELECT count(*) n FROM chatbot_reward_redemptions').get().n,0);};

test('CB-06 viewer builtins exact and accented, old drafts default off, malformed commands recognized but never delegated when active',async t=>{
 assert.deepEqual(normalizeChatbotViewerRewardsPolicy(undefined),{enabled:false});assert.deepEqual(normalizeChatbotViewerRewardsPolicy({enabled:true}),{enabled:true});assert.equal(normalizeChatbotViewerRewardsPolicy({enabled:'true'}),null);assert.equal(normalizeChatbotViewerRewardsPolicy({enabled:true,publicLedger:true}),null);
 for(const [s,k] of [['!pont','balance'],['!PONT','balance'],['  !jutalmak  ','catalog'],['!bevált Badge-1','redeem'],['!BEVA\u0301LT Badge-1','redeem'],['!bevalt Badge-1','redeem'],['!pont 123','invalid'],['!jutalmak @user','invalid'],['!bevalt','invalid'],['!bevalt ../bad','invalid'],['!bevalt id 123','invalid'],['!bevalt\tid','invalid'],['!pont '+ 'x'.repeat(1001),'invalid']])assert.equal(parseChatbotViewerRewardCommand(s)?.kind,k,s);
 for(const s of ['!pontx','hi !pont','/pont','!pont123','!beváltx','pont'])assert.equal(parseChatbotViewerRewardCommand(s),null,s);
 const f=setup();t.after(f.close);await save(f.db);await topup(f.db);
 for(const text of ['!pont 456','!bevalt badge 456','!bevált ../../badge','!pont\u0000'])assert.equal((await run(f,{text})).send,undefined);
 empty(f);
 f.sqlite.exec("UPDATE chatbot_configs SET active_json=json_remove(active_json,'$.viewerRewards') WHERE site_id='a-site'");assert.deepEqual(await run(f,{text:'!pont'}),{handled:false});empty(f);
 f.sqlite.exec("UPDATE chatbot_configs SET active_json=json_set(active_json,'$.viewerRewards',json('{\"enabled\":false}')) WHERE site_id='a-site'");assert.deepEqual(await run(f,{text:'!bevalt badge'}),{handled:false});empty(f);
});

test('CB-06 viewer verified local same-site current scope only; moderation suppression zero writes, no external sends',async t=>{
 const f=setup();t.after(f.close);await save(f.db);await topup(f.db);
 for(const e of [{verified:false},{siteId:'b-site'},{channelId:'300'},{platform:'youtube'},{userId:'201'},{sourceChannelId:'300'},{sourceChannelId:undefined},{occurredAtMs:now-120001},{occurredAtMs:now+30001},{messageId:'?'}])assert.equal((await run(f,{text:'!bevalt badge',...e})).send,undefined);
 for(const s of [{...sub,status:'revoked'},{...sub,subscription_id:'wrong'},{...sub,callback:'https://evil.test'},{...sub,bot_id:'301'}])assert.equal((await run(f,{text:'!bevalt badge'},'delivery-a',s)).send,undefined);
 assert.equal((await run(f,{text:'!bevalt badge'},'delivery-a',sub,{suppressDownstream:true})).send,undefined);assert.equal((await run(f,{text:'!bevalt badge'},'delivery-a',sub,{expectedRevision:2})).send,undefined);
 for(const [sql,undo] of [["UPDATE chatbot_configs SET paused=1 WHERE site_id='a-site'","UPDATE chatbot_configs SET paused=0 WHERE site_id='a-site'"],["UPDATE bot_connections SET status='revoked' WHERE site_id='a-site'","UPDATE bot_connections SET status='connected' WHERE site_id='a-site'"],["UPDATE site_twitch_connections SET broadcaster_id='999' WHERE site_id='a-site'","UPDATE site_twitch_connections SET broadcaster_id='200' WHERE site_id='a-site'"],["UPDATE chatbot_configs SET active_json=json_set(active_json,'$.loyalty.enabled',json('false')) WHERE site_id='a-site'","UPDATE chatbot_configs SET active_json=json_set(active_json,'$.loyalty.enabled',json('true')) WHERE site_id='a-site'"]]){f.sqlite.exec(sql);assert.equal((await run(f,{text:'!bevalt badge'})).send,undefined);f.sqlite.exec(undo);}
 empty(f);assert.equal(await readChatbotPoints(f.db,acc),100);assert.equal(f.auth.length,0);
});

test('CB-06 viewer balance reports sole requesting viewer, public catalog strips private reward fields and caps eligibility',async t=>{
 const f=setup();t.after(f.close);await topup(f.db,150);await topup(f.db,777,acc2);await topup(f.db,888,otherAcc);await save(f.db);await save(f.db,{rewardId:'b-disabled',enabled:false});await save(f.db,{rewardId:'c-expired',endsAtMs:now});await save(f.db,{rewardId:'d-stock',stock:0});await save(f.db,{rewardId:'e-big',stock:1001});await save(f.db,{rewardId:'f-future',startsAtMs:now+1});await save(f.db,{rewardId:'g-unlimited',stock:null,title:'@foo'});await save(f.db,{title:'Other Tenant'},other);
 const r=await run(f);assert.equal(r.handled,true);await r.send();await r.send();assert.equal(f.messages.length,1);assert.match(f.messages[0],/150/);assert.doesNotMatch(f.messages[0],/777|888|123|PRIVATE|NEVER_EMIT/);
 f.time(now+16000);const cat=await run(f,{text:'!jutalmak',messageId:'cat-a',occurredAtMs:now+16000},'delivery-cat');await cat.send();assert.match(f.messages[1],/badge/);assert.match(f.messages[1],/g-unlimited/);assert.doesNotMatch(f.messages[1],/b-disabled|c-expired|d-stock|e-big|PRIVATE|Other Tenant|@foo/); // f-future now available
 assert.ok([...f.messages[1]].length<=480);assert.deepEqual(Object.keys((await readChatbotPublicReward(f.db,site,'badge',now))).sort(),['cost','revision','reward_id','title']);assert.equal((await listChatbotPublicRewards(f.db,site,now,6)),null);
 const rows=await listChatbotRedemptions(f.db,site);assert.deepEqual(rows,[]);
});

test('CB-06 same D1 batch reserves receipt, outbox, atomic reward spend; duplicate message or delivery cannot charge or reply twice',async t=>{
 const f=setup();t.after(f.close);await topup(f.db,100);await save(f.db,{stock:null,cooldownSeconds:0});
 const r=await run(f,{text:'!bevált badge'});assert.equal(r.handled,true);assert.ok(r.send);assert.equal(await readChatbotPoints(f.db,acc),50);
 const claims=await listChatbotRedemptions(f.db,site);assert.equal(claims.length,1);assert.match(claims[0].redemption_id,/^viewer-[0-9a-f]{64}$/);assert.equal(claims[0].actor_id,'viewer:123');assert.equal(claims[0].status,'reserved');assert.equal(claims[0].user_id,'123');
 const spend=(await readChatbotPointsHistory(f.db,acc)).find(x=>x.kind==='spend');assert.equal(spend.source_key,'spend:reward:'+claims[0].redemption_id);
 assert.equal((await run(f,{text:'!bevált badge'},'delivery-a')).send,undefined);
 assert.equal((await run(f,{text:'!bevált badge'},'delivery-new')).send,undefined);
 assert.equal((await run(f,{text:'!bevált badge',messageId:'another'},'delivery-a')).send,undefined);
 await r.send();assert.equal(f.messages.length,1);assert.match(f.messages[0],/lefoglalva.*50 pont/);assert.doesNotMatch(f.messages[0],/viewer:123|PRIVATE|NEVER_EMIT|\b123\b/);assert.equal(await readChatbotPoints(f.db,acc),50);
 assert.equal(f.sqlite.prepare('SELECT status FROM chatbot_outbox').get().status,'sent');
 // The same old identity still cannot be charged after receipt/outbox
 // retention, even with a synthetic fresh time and duplicate message ID.
 f.sqlite.exec('DELETE FROM chatbot_receipts; DELETE FROM chatbot_outbox');f.time(now+16000);const replay=await run(f,{text:'!bevalt badge',occurredAtMs:now+16000},'delivery-replayed');await replay.send();assert.equal(await readChatbotPoints(f.db,acc),50);assert.equal((await listChatbotRedemptions(f.db,site)).length,1);assert.doesNotMatch(f.messages[1],/lefoglalva/);
});

test('CB-06 viewer unavailable and cooldown replies do not disclose why another account might be ineligible or debit funds',async t=>{
 const f=setup();t.after(f.close);await topup(f.db,100);await topup(f.db,100,acc2);await save(f.db,{stock:1,cooldownSeconds:60});
 const first=await run(f,{text:'!bevalt badge'});await first.send();
 f.time(now+16000);const exhausted=await run(f,{text:'!bevalt badge',userId:'456',messageId:'sold-out',occurredAtMs:now+16000},'delivery-sold');await exhausted.send();assert.match(f.messages[1],/nem váltható be/);assert.equal(await readChatbotPoints(f.db,acc2),100);
 const claim=(await listChatbotRedemptions(f.db,site))[0];const refund=await resolveChatbotReward(f.db,site,{redemptionId:claim.redemption_id,expectedStatus:'reserved',decision:'confirmed_failed',actorId:'admin',reason:'Not fulfilled',nowMs:now+16000});assert.equal(refund.status,'applied');
 f.time(now+32000);const cooldown=await run(f,{text:'!bevalt badge',messageId:'cooldown',occurredAtMs:now+32000},'delivery-cooldown');await cooldown.send();assert.match(f.messages[2],/nem váltható be/);assert.equal(await readChatbotPoints(f.db,acc),100);
 f.time(now+64000);const eligible=await run(f,{text:'!bevalt badge',messageId:'eligible',occurredAtMs:now+64000},'delivery-eligible');await eligible.send();assert.match(f.messages[3],/lefoglalva/);assert.equal(await readChatbotPoints(f.db,acc),50);
});

test('CB-06 viewer reservation guard cannot debit without matching receipt/outbox/revision; active switch races fail closed',async t=>{
 const f=setup();t.after(f.close);await topup(f.db,100);await save(f.db);
 const guard={messageId:'msg-a',deliveryId:'delivery-a',nonce:'nonce',activeRevision:1,workspaceUpdatedAt:now,subscriptionId:sub.subscription_id,broadcasterId:sub.broadcaster_id,botId:sub.bot_id,callback:sub.callback,commandId:'builtin-viewer-reward-redeem'};
 const p=prepareChatbotViewerRewardReservation(f.db,acc,{rewardId:'badge',expectedRewardRevision:1,redemptionId:'viewer-'+'a'.repeat(64),actorId:'viewer:123',nowMs:now},guard);assert.ok(p);assert.equal(await p.first(),null);empty(f);
 const batch=f.db.batch.bind(f.db);f.db.batch=async stmts=>{f.sqlite.exec("UPDATE chatbot_configs SET paused=1 WHERE site_id='a-site'");return batch(stmts);};
 assert.equal((await run(f,{text:'!bevalt badge'})).send,undefined);assert.equal(await readChatbotPoints(f.db,acc),100);empty(f);
 f.sqlite.exec("UPDATE chatbot_configs SET paused=0 WHERE site_id='a-site'");f.db.batch=async stmts=>batch([...stmts,f.db.prepare('INSERT INTO missing_table VALUES(1)')]);
 await assert.rejects(run(f,{text:'!bevalt badge'}),/no such table/);assert.equal(await readChatbotPoints(f.db,acc),100);empty(f);
});

test('CB-06 viewer uncertain or definite chat failure does not refund; late pause/revision fencing prevents provider send',async t=>{
 const f=setup();t.after(f.close);await topup(f.db,200);await save(f.db,{stock:null,cooldownSeconds:0});let attempts=0;
 let r=await run(f,{text:'!bevalt badge'},'delivery-a',sub,{authorizeReply:async()=>async()=>{attempts++;return {status:'uncertain'};}});await r.send();await r.send();assert.equal(attempts,1);assert.equal(await readChatbotPoints(f.db,acc),150);assert.equal(f.sqlite.prepare("SELECT status FROM chatbot_outbox WHERE message_id='msg-a'").get().status,'uncertain');
 f.time(now+16000);r=await run(f,{text:'!bevalt badge',messageId:'dropped',occurredAtMs:now+16000},'delivery-dropped',sub,{authorizeReply:async()=>async()=>{attempts++;return {status:'dropped',dropCode:'msg_rejected'};}});await r.send();assert.equal(await readChatbotPoints(f.db,acc),100);assert.equal(f.sqlite.prepare("SELECT status FROM chatbot_outbox WHERE message_id='dropped'").get().status,'dropped');
 f.time(now+32000);r=await run(f,{text:'!bevalt badge',messageId:'pause',occurredAtMs:now+32000},'delivery-pause',sub,{authorizeReply:async()=>{f.sqlite.exec("UPDATE chatbot_configs SET paused=1 WHERE site_id='a-site'");return async()=>{attempts++;return {status:'sent',messageId:'send'};};}});await r.send();assert.equal(attempts,2);assert.equal(await readChatbotPoints(f.db,acc),50);assert.equal(f.sqlite.prepare("SELECT status FROM chatbot_outbox WHERE message_id='pause'").get().status,'cancelled');
 assert.ok((await listChatbotRedemptions(f.db,site)).every(x=>x.status==='reserved'));assert.equal((await readChatbotPointsHistory(f.db,acc)).filter(x=>x.kind==='refund').length,0);
});

test('CB-06 viewer global rolling reply budget and per-user cooldown reserve receipts but block further charges',async t=>{
 const f=setup();t.after(f.close);await topup(f.db,200);await save(f.db,{cost:1,stock:null,cooldownSeconds:0});
 const r=await run(f,{text:'!pont'});await r.send();
 f.time(now+10000);assert.equal((await run(f,{text:'!bevalt badge',messageId:'too-fast',occurredAtMs:now+10000},'delivery-fast')).send,undefined);assert.equal(await readChatbotPoints(f.db,acc),200);
 const insert=f.sqlite.prepare("INSERT INTO chatbot_outbox VALUES ('a-site',?,1,'builtin-viewer-reward-pont',?,?,'sent')");
 for(let i=1;i<CHATBOT_VIEWER_REWARD_DAILY_LIMIT;i++)insert.run('prior-'+i,String(1000+i),now-120000);
 f.time(now+61000);assert.equal((await run(f,{text:'!bevalt badge',messageId:'over-daily',occurredAtMs:now+61000},'delivery-over')).send,undefined);assert.equal(await readChatbotPoints(f.db,acc),200);
});

test('CB-06 actual local D1 receipt/outbox/debit batch is atomic and reply uncertainty leaves reserved claim', {timeout:30000}, async t=>{
 const {Miniflare,convertV4MiniflareOptions}=await import('miniflare');
 const {execFileSync}=await import('node:child_process');
 const sql=JSON.parse(execFileSync('python3',['-c',`import sqlite3,json,sys\ns=sys.stdin.read();b='';out=[]\nfor line in s.splitlines(True):\n b+=line\n if sqlite3.complete_statement(b):out.append(b);b=''\nassert not b.strip()\nprint(json.dumps(out))`],{input:schema.join('\n'),encoding:'utf8'}));
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'',d1Databases:{DB:'chatbot-viewer-reward-test'}}));t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB'),env={DB:db};
 await db.batch(["CREATE TABLE sites(id TEXT PRIMARY KEY)","INSERT INTO sites VALUES ('a-site')","CREATE TABLE site_twitch_connections(site_id TEXT PRIMARY KEY,broadcaster_id TEXT,status TEXT,id TEXT UNIQUE NOT NULL)",...sql].map(x=>db.prepare(x)));
 const json=JSON.stringify(config);
 await db.batch([
  db.prepare("INSERT INTO chatbot_configs VALUES('a-site',1,?,1,?,0,?)").bind(json,json,now),
  db.prepare("INSERT INTO chatbot_subscriptions VALUES('a-site','sub-a','200','201','https://example.test/a','enabled',?)").bind(now),
  db.prepare("INSERT INTO bot_connections(id,site_id,connected_by_user_id,channel_id,bot_user_id,bot_login,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status,updated_at) VALUES('bot','a-site','admin','200','201','bot','cipher','iv','cipher','iv','[]','2030-01-01','connected','2026-01-01')"),
  db.prepare("INSERT INTO site_twitch_connections VALUES('a-site','200','connected','channel-a')")
 ]);
 await save(db);await topup(db,100);let attempts=0;
 const opts={suppressDownstream:false,expectedRevision:1,now:()=>now,authorizeReply:async()=>async message=>{assert.match(message,/lefoglalva.*50 pont/);attempts++;return {status:'uncertain'};}};
 const e=event({text:'!bevalt badge'});
 const q=await handleChatbotViewerReward(env,e,'delivery-a',sub,opts);assert.ok(q.send);assert.equal(await readChatbotPoints(db,acc),50);
 assert.equal((await handleChatbotViewerReward(env,e,'delivery-b',sub,opts)).send,undefined);await q.send();assert.equal(attempts,1);
 assert.equal((await listChatbotRedemptions(db,site))[0].status,'reserved');assert.equal(await readChatbotPoints(db,acc),50);
 assert.equal(await db.prepare("SELECT status FROM chatbot_outbox WHERE site_id='a-site' AND message_id='msg-a'").first('status'),'uncertain');
 // Local Workerd D1 also exercises the optional historical hold table.
 // This is the exact 0071 table DDL only, not migration or admission activation.
 const holdSchema=readFileSync(new URL('../scripts/pending/0071_twitch_managed_cost_command_escrow.sql',import.meta.url),'utf8').match(/CREATE TABLE IF NOT EXISTS twitch_managed_chatbot_cost_holds \([\s\S]*?\n\);/u)?.[0];assert.ok(holdSchema);
 await db.batch([db.prepare(holdSchema),db.prepare("INSERT INTO twitch_managed_chatbot_cost_holds VALUES('a-site',?,'123','historical',20,'review_required',1,1)").bind('a'.repeat(64))]);
 const messages=[];const later=now+16000;
 const balance=await handleChatbotViewerReward(env,event({messageId:'balance-after-reward',occurredAtMs:later}),'balance-delivery',sub,{...opts,now:()=>later,authorizeReply:async()=>async message=>{messages.push(message);return {status:'sent',messageId:'reply'};}});
 assert.ok(balance.send);await balance.send();assert.match(messages[0],/pontjaid: 30\./);assert.equal(await readChatbotPoints(db,acc),50);
 assert.deepEqual(await db.prepare('PRAGMA foreign_key_check').raw(),[]);
 assert.deepEqual(await db.prepare('PRAGMA quick_check').raw(),[['ok']]);
});

test('CB-06 private !pont reports spendable balance for each tenant, cancels changed holds and rejects unknown storage',async t=>{
 const f=setup();t.after(f.close);await topup(f.db,150);await topup(f.db,888,otherAcc);await topup(f.db,777,acc2);
 const sql=readFileSync(new URL('../scripts/pending/0071_twitch_managed_cost_command_escrow.sql',import.meta.url),'utf8');
 const table=sql.match(/CREATE TABLE IF NOT EXISTS twitch_managed_chatbot_cost_holds \([\s\S]*?\n\);/u)?.[0];assert.ok(table);f.sqlite.exec(table);
 const write=f.sqlite.prepare('INSERT INTO twitch_managed_chatbot_cost_holds VALUES(?,?,?,?,?,?,?,?)');
 for(const [site,user,nonce,cost,state] of [['a-site','123','a',40,'held'],['a-site','123','b',20,'review_required'],['a-site','123','c',100,'settled'],['a-site','123','d',99,'released'],['a-site','456','e',500,'held'],['b-site','123','a',8,'held']])write.run(site,nonce.repeat(64),user,'historical',cost,state,1,1);
 const own=await run(f);await own.send();const peerSub={...sub,site_id:'b-site',subscription_id:'sub-b',broadcaster_id:'300',bot_id:'301',callback:'https://example.test/b'};
 const peer=await run(f,{siteId:'b-site',channelId:'300'},'delivery-a',peerSub);await peer.send();assert.match(f.messages[0],/pontjaid: 90\./);assert.match(f.messages[1],/pontjaid: 880\./);
 assert.equal(await readChatbotPoints(f.db,acc),150);assert.equal(await readChatbotPoints(f.db,otherAcc),888);
 f.time(now+16000);const changed=await run(f,{messageId:'stale',occurredAtMs:now+16000},'delivery-stale');assert.ok(changed.send);
 f.sqlite.prepare("UPDATE twitch_managed_chatbot_cost_holds SET state='released' WHERE site_id='a-site' AND receipt_nonce=?").run('a'.repeat(64));
 await changed.send();assert.equal(f.messages.length,2);assert.equal(f.sqlite.prepare("SELECT status FROM chatbot_outbox WHERE site_id='a-site' AND message_id='stale'").get().status,'cancelled');
 f.time(now+32000);const staleConnection=await run(f,{messageId:'stale-connection',occurredAtMs:now+32000},'delivery-stale-connection');assert.ok(staleConnection.send);const authBefore=f.auth.length;
 f.sqlite.exec("UPDATE site_twitch_connections SET id='replacement-channel' WHERE site_id='a-site'");await staleConnection.send();assert.equal(f.auth.length,authBefore);assert.equal(f.messages.length,2);
 f.time(now+48000);const before=f.sqlite.prepare('SELECT count(*) n FROM chatbot_receipts').get().n,prepare=f.db.prepare.bind(f.db);
 f.db.prepare=sql=>{if(sql.includes('sqlite_master')&&sql.includes('twitch_managed_chatbot_cost_holds'))throw Error('unknown storage');return prepare(sql);};
 assert.equal((await run(f,{messageId:'unreadable',occurredAtMs:now+48000},'delivery-unreadable')).send,undefined);assert.equal(f.sqlite.prepare('SELECT count(*) n FROM chatbot_receipts').get().n,before);assert.equal(f.messages.length,2);
});
