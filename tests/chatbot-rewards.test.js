import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {saveChatbotReward,listChatbotRewards,reserveChatbotReward,resolveChatbotReward,listChatbotRedemptions,readChatbotRewardHistory,readChatbotLoyaltyLevel,CHATBOT_REWARD_CATALOG_LIMIT,CHATBOT_REWARD_DAILY_LIMIT} from '../src/core/chatbot-rewards.ts';
import {adjustChatbotPoints,readChatbotPoints,readChatbotPointsHistory,spendChatbotPoints,refundChatbotPoints} from '../src/core/chatbot-loyalty.ts';
const schema=['0043_chatbot_foundation.sql','0044_chatbot_automation.sql','0045_chatbot_rewards.sql'].map(f=>readFileSync(new URL('../scripts/pending/'+f,import.meta.url),'utf8'));
const D1=sqlite=>({prepare(sql){const stmt=args=>({bind:(...v)=>stmt(v),async first(){const result=sqlite.prepare(sql).get(...args);return result?{...result}:null;},async all(){return {results:sqlite.prepare(sql).all(...args).map(x=>({...x}))};},async run(){return {meta:sqlite.prepare(sql).run(...args)};}});return stmt([]);}});
const day=86400000,now=Math.floor(1800000000000/day)*day+3600000,site={siteId:'a-site'},other={siteId:'b-site'},acc={...site,platform:'twitch',userId:'123'},acc2={...site,platform:'twitch',userId:'456'},otherAcc={...acc,...other};
function setup(path=':memory:'){
 const sqlite=new DatabaseSync(path);sqlite.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=1000; CREATE TABLE sites(id TEXT PRIMARY KEY); INSERT INTO sites VALUES ('a-site'),('b-site'); CREATE TABLE site_twitch_connections(site_id TEXT PRIMARY KEY,broadcaster_id TEXT,status TEXT);");
 for(const sql of schema)sqlite.exec(sql);
 for(const [id,broadcaster,bot] of [['a-site','200','201'],['b-site','300','301']]){
  const config=JSON.stringify({loyalty:{enabled:true,award:10,dailyCap:50,minIntervalSeconds:60}});
  sqlite.prepare('INSERT INTO chatbot_configs VALUES(?,1,?,1,?,0,?)').run(id,config,config,now);
  sqlite.prepare("INSERT INTO chatbot_subscriptions VALUES(?,?,?,?,'https://example.test/','enabled',?)").run(id,id,broadcaster,bot,now);
  sqlite.prepare("INSERT INTO bot_connections(id,site_id,connected_by_user_id,channel_id,bot_user_id,bot_login,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status,updated_at) VALUES(?,?, 'admin',?,?,'bot','cipher','iv','cipher','iv','[]','2030-01-01','connected','2026-01-01')").run(id,id,broadcaster,bot);
  sqlite.prepare("INSERT INTO site_twitch_connections VALUES(?,?,'connected')").run(id,broadcaster);
 }
 return {db:D1(sqlite),sqlite,close:()=>sqlite.close()};
}
const save=(db,values={},s=site)=>saveChatbotReward(db,s,{rewardId:'badge',expectedRevision:0,title:'Közösségi jelvény',description:'Kézi jutalom',cost:50,enabled:true,stock:1,cooldownSeconds:60,startsAtMs:null,endsAtMs:null,actorId:'admin',nowMs:now,...values});
const reserve=(db,values={},a=acc)=>reserveChatbotReward(db,a,{rewardId:'badge',expectedRewardRevision:1,redemptionId:'redeem-1',actorId:'admin',nowMs:now,...values});
const resolve=(db,values={},s=site)=>resolveChatbotReward(db,s,{redemptionId:'redeem-1',expectedStatus:'reserved',decision:'fulfilled',actorId:'admin',reason:'Kézbesítve',nowMs:now+1,...values});
const topup=(db,amount=100,a=acc,id='funds')=>adjustChatbotPoints(db,a,{sourceId:id,delta:amount,actorId:'admin',reason:'Teszt jóváírás',nowMs:now});
const blocked=(x,reason)=>assert.deepEqual(x,{status:'blocked',reason});
function state(x,status,entryStatus){assert.equal(x.status,status,JSON.stringify(x));assert.equal(x.pointsKind,'sanci_virtual');if(entryStatus)assert.equal(x.entry.status,entryStatus);return x.entry;}

test('CB-06 reward catalog rejects malformed or unsafe configuration, normalizes labels and protects revisions',async t=>{
 const {db,close}=setup();t.after(close);
 for(const fields of [{rewardId:'../wrong'},{rewardId:'a'.repeat(81)},{title:' '},{title:'x'.repeat(101)},{description:'\u0000'},{description:'x'.repeat(501)},{cost:0},{cost:1000001},{cost:1.5},{stock:-1},{stock:100001},{enabled:1},{cooldownSeconds:-1},{cooldownSeconds:2592001},{startsAtMs:now,endsAtMs:now},{actorId:''},{expectedRevision:-1},{nowMs:-1}])blocked(await save(db,fields),'INVALID_REWARD');
 const created=state(await save(db,{title:'  Jutalom  '}),'applied');assert.equal(created.revision,1);assert.equal(created.title,'Jutalom');
 assert.equal(state(await save(db,{title:'Jutalom'}),'duplicate').revision,1);
 blocked(await save(db,{title:'Másik'}),'REWARD_REVISION_CONFLICT');
 assert.equal(state(await save(db,{expectedRevision:1,title:'Másik',enabled:false}),'applied').revision,2);
 blocked(await save(db,{expectedRevision:1,title:'Eltérő'}),'REWARD_REVISION_CONFLICT');
 assert.deepEqual(await listChatbotRewards(db,other),[]);
 assert.equal((await listChatbotRewards(db,site))[0].enabled,0);
 assert.equal(await listChatbotRewards(db,{siteId:'bad site'}),null);
});

test('CB-06 reward reservations require active matching bot/channel, enabled exact reward version, balance and local account',async t=>{
 const {db,sqlite,close}=setup();t.after(close);await save(db);await topup(db);
 for(const [sql,undo] of [
  ["UPDATE chatbot_configs SET paused=1 WHERE site_id='a-site'","UPDATE chatbot_configs SET paused=0 WHERE site_id='a-site'"],
  ["UPDATE chatbot_subscriptions SET status='revoked' WHERE site_id='a-site'","UPDATE chatbot_subscriptions SET status='enabled' WHERE site_id='a-site'"],
  ["UPDATE chatbot_subscriptions SET bot_id='999' WHERE site_id='a-site'","UPDATE chatbot_subscriptions SET bot_id='201' WHERE site_id='a-site'"],
  ["UPDATE bot_connections SET status='revoked' WHERE site_id='a-site'","UPDATE bot_connections SET status='connected' WHERE site_id='a-site'"],
  ["UPDATE site_twitch_connections SET broadcaster_id='999' WHERE site_id='a-site'","UPDATE site_twitch_connections SET broadcaster_id='200' WHERE site_id='a-site'"],
  ["UPDATE site_twitch_connections SET status='revoked' WHERE site_id='a-site'","UPDATE site_twitch_connections SET status='connected' WHERE site_id='a-site'"],
  ["UPDATE chatbot_configs SET active_json=json_set(active_json,'$.loyalty.enabled',json('false')) WHERE site_id='a-site'","UPDATE chatbot_configs SET active_json=json_set(active_json,'$.loyalty.enabled',json('true')) WHERE site_id='a-site'"]
 ]){sqlite.exec(sql);blocked(await reserve(db),'REWARD_UNAVAILABLE_OR_INSUFFICIENT_POINTS');sqlite.exec(undo);}
 await topup(db,100,{...acc,userId:'201'});
 blocked(await reserve(db,{}, {...acc,userId:'201'}),'REWARD_UNAVAILABLE_OR_INSUFFICIENT_POINTS');
 blocked(await reserve(db,{expectedRewardRevision:2}),'REWARD_UNAVAILABLE_OR_INSUFFICIENT_POINTS');
 blocked(await reserve(db,{},acc2),'REWARD_UNAVAILABLE_OR_INSUFFICIENT_POINTS');
 blocked(await reserve(db,{},otherAcc),'REWARD_UNAVAILABLE_OR_INSUFFICIENT_POINTS');
 blocked(await reserve(db,{}, {...acc,platform:'native'}),'INVALID_REDEMPTION');
 assert.equal(await readChatbotPoints(db,acc),100);assert.deepEqual(await listChatbotRedemptions(db,site),[]);
 const row=state(await reserve(db),'applied','reserved');assert.equal(row.cost,50);assert.equal(row.reward_revision,1);assert.equal(await readChatbotPoints(db,acc),50);
 assert.equal((await readChatbotPointsHistory(db,acc)).find(x=>x.kind==='spend').source_key,'spend:reward:redeem-1');
 assert.equal((await readChatbotRewardHistory(db,site,'redeem-1'))[0].status,'reserved');
});

test('CB-06 reserve, duplicate retry, review and refund atomically debit once, compensate once, and preserve snapshots',async t=>{
 const {db,sqlite,close}=setup();t.after(close);await save(db);await topup(db);await topup(db,100,acc2);await reserve(db);
 state(await reserve(db,{nowMs:now+1}),'duplicate','reserved');blocked(await reserve(db,{},acc2),'REDEMPTION_ID_CONFLICT');
 assert.equal(await readChatbotPoints(db,acc),50);assert.equal(await readChatbotPoints(db,acc2),100);
 blocked(await reserve(db,{redemptionId:'sold-out'},acc2),'REWARD_UNAVAILABLE_OR_INSUFFICIENT_POINTS');
 await save(db,{expectedRevision:1,cost:70,title:'Új ár',enabled:true});
 assert.equal((await listChatbotRedemptions(db,site))[0].reward_title,'Közösségi jelvény');
 assert.equal((await listChatbotRedemptions(db,site))[0].cost,50);
 state(await resolve(db,{decision:'review_required',reason:'Bizonytalan'}),'applied','review_required');
 assert.equal(await readChatbotPoints(db,acc),50);assert.equal((await listChatbotRewards(db,site))[0].claimed_stock,1);
 state(await resolve(db,{decision:'review_required',reason:'Bizonytalan'}),'duplicate','review_required');
 blocked(await resolve(db,{decision:'confirmed_failed',reason:'Hibás állapot'}),'REWARD_STATE_CONFLICT');
 await assert.rejects(refundChatbotPoints(db,acc,{spendSourceId:'reward:redeem-1',nowMs:now+5,confirmedFailure:true}),/reward_ledger_state/);
 sqlite.exec("UPDATE chatbot_configs SET paused=1 WHERE site_id='a-site'");
 const r=state(await resolve(db,{expectedStatus:'review_required',decision:'confirmed_failed',reason:'Nem lett kézbesítve',nowMs:now+2}),'applied','refunded');assert.equal(r.status_revision,3);
 state(await resolve(db,{expectedStatus:'review_required',decision:'confirmed_failed',reason:'Nem lett kézbesítve',nowMs:now+3}),'duplicate','refunded');
 blocked(await resolve(db,{expectedStatus:'review_required',decision:'fulfilled',reason:'Hibás'}),'REWARD_STATE_CONFLICT');
 assert.equal(await readChatbotPoints(db,acc),100);assert.equal((await listChatbotRewards(db,site))[0].claimed_stock,0);
 const h=await readChatbotRewardHistory(db,site,'redeem-1');assert.deepEqual(h.map(x=>x.status),['reserved','review_required','refunded']);assert.equal(h[2].reason,'Nem lett kézbesítve');
 const ledger=await readChatbotPointsHistory(db,acc);assert.equal(ledger.filter(x=>x.kind==='spend').length,1);assert.equal(ledger.filter(x=>x.kind==='refund').length,1);assert.equal(ledger.find(x=>x.kind==='refund').reversal_of,'spend:reward:redeem-1');
 sqlite.exec("UPDATE chatbot_configs SET paused=0 WHERE site_id='a-site'");
 state(await reserve(db,{redemptionId:'new-price',expectedRewardRevision:2},acc2),'applied','reserved');assert.equal(await readChatbotPoints(db,acc2),30);
});

test('CB-06 availability schedule, stock zero, disabled, cooldown and final fulfillment',async t=>{
 const {db,close}=setup();t.after(close);await topup(db,300);await save(db,{stock:null,startsAtMs:now+1000,endsAtMs:now+120000});
 blocked(await reserve(db),'REWARD_UNAVAILABLE_OR_INSUFFICIENT_POINTS');state(await reserve(db,{nowMs:now+1000}),'applied','reserved');
 blocked(await reserve(db,{redemptionId:'cooldown',nowMs:now+60999}),'REWARD_UNAVAILABLE_OR_INSUFFICIENT_POINTS');
 state(await reserve(db,{redemptionId:'cooldown',nowMs:now+61000}),'applied','reserved');
 blocked(await reserve(db,{redemptionId:'expired',nowMs:now+120000}),'REWARD_UNAVAILABLE_OR_INSUFFICIENT_POINTS');
 await save(db,{expectedRevision:1,stock:0});blocked(await reserve(db,{redemptionId:'zero',expectedRewardRevision:2,nowMs:now+120000}),'REWARD_UNAVAILABLE_OR_INSUFFICIENT_POINTS');
 await save(db,{expectedRevision:2,enabled:false,stock:null});blocked(await reserve(db,{redemptionId:'disabled',expectedRewardRevision:3,nowMs:now+120000}),'REWARD_UNAVAILABLE_OR_INSUFFICIENT_POINTS');
 state(await resolve(db,{nowMs:now+70000}),'applied','fulfilled');
 state(await resolve(db,{nowMs:now+70001}),'duplicate','fulfilled');
 blocked(await resolve(db,{decision:'confirmed_failed',nowMs:now+70000}),'REWARD_STATE_CONFLICT');assert.equal(await readChatbotPoints(db,acc),200);
});

test('CB-06 refund upper balance limit retains reservation for manual reconciliation',async t=>{
 const {db,close}=setup();t.after(close);await save(db);await topup(db,1000000);await reserve(db);await topup(db,50,acc,'later');
 blocked(await resolve(db,{decision:'confirmed_failed',reason:'Nem kézbesítve'}),'REFUND_BLOCKED_BALANCE_LIMIT_OR_STALE_TIME');
 assert.equal((await listChatbotRedemptions(db,site))[0].status,'reserved');assert.equal((await readChatbotRewardHistory(db,site,'redeem-1')).length,1);assert.equal(await readChatbotPoints(db,acc),1000000);
 await topup(db,-50,acc,'correction');state(await resolve(db,{decision:'confirmed_failed',reason:'Nem kézbesítve',nowMs:now+10}),'applied','refunded');assert.equal(await readChatbotPoints(db,acc),1000000);
});

test('CB-06 cross-site isolation, bounded list, cursor and per-tenant immutable history',async t=>{
 const {db,close}=setup();t.after(close);await save(db,{stock:null,cooldownSeconds:0});await save(db,{stock:null,cooldownSeconds:0},other);await topup(db,300);await topup(db,100,otherAcc);
 await reserve(db);await reserve(db,{redemptionId:'redeem-2',nowMs:now+2});await reserve(db,{},otherAcc);
 state(await resolve(db,{decision:'confirmed_failed'},other),'applied','refunded');assert.equal(await readChatbotPoints(db,otherAcc),100);assert.equal(await readChatbotPoints(db,acc),200);
 const first=await listChatbotRedemptions(db,site,{limit:1,status:'reserved'});assert.equal(first[0].redemption_id,'redeem-2');
 const page=await listChatbotRedemptions(db,site,{limit:1,before:{createdAtMs:first[0].created_at_ms,redemptionId:first[0].redemption_id}});assert.equal(page[0].redemption_id,'redeem-1');
 assert.equal((await listChatbotRedemptions(db,other)).length,1);assert.equal((await readChatbotRewardHistory(db,other,'redeem-1')).length,2);assert.equal((await readChatbotRewardHistory(db,site,'redeem-1')).length,1);assert.deepEqual(await readChatbotRewardHistory(db,other,'redeem-2'),[]);
 assert.equal(await listChatbotRedemptions(db,site,{limit:101}),null);
});

test('CB-06 reservation and stock races across independent SQLite connections have one winner',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'chatbot-reward-')),path=join(dir,'db'),a=setup(path),b=new DatabaseSync(path),db2=D1(b);b.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=1000');t.after(()=>{b.close();a.close();rmSync(dir,{recursive:true,force:true});});
 await save(a.db);await topup(a.db,100,acc);await topup(a.db,100,acc2);
 const results=await Promise.all([reserve(a.db),reserve(db2,{redemptionId:'race-2'},acc2)]);assert.equal(results.filter(x=>x.status==='applied').length,1);assert.equal(results.filter(x=>x.status==='blocked').length,1);
 assert.equal((await readChatbotPoints(a.db,acc))+(await readChatbotPoints(a.db,acc2)),150);
 const id=results.find(x=>x.status==='applied').entry.redemption_id;
 const reviews=await Promise.all([resolve(a.db,{redemptionId:id,decision:'confirmed_failed',reason:'Biztosan nem'}),resolve(db2,{redemptionId:id,decision:'confirmed_failed',reason:'Biztosan nem'})]);assert.deepEqual(reviews.map(x=>x.status).sort(),['applied','duplicate']);
 assert.equal((await readChatbotPoints(a.db,acc))+(await readChatbotPoints(a.db,acc2)),200);
});

test('CB-06 migration guards direct forged reward ledger, snapshots and immutable audit, and permits site erasure',async t=>{
 const {db,sqlite,close}=setup();t.after(close);await save(db);await topup(db);await reserve(db);await topup(db,100,otherAcc);
 const query=sqlite.prepare("INSERT OR REPLACE INTO chatbot_reward_redemptions SELECT * FROM chatbot_reward_redemptions WHERE site_id='a-site'");assert.throws(()=>query.run(),/reward_duplicate/);
 assert.throws(()=>sqlite.exec("UPDATE chatbot_reward_redemptions SET cost=1 WHERE site_id='a-site'"),/reward_transition_conflict/);
 assert.throws(()=>sqlite.exec("DELETE FROM chatbot_reward_redemptions WHERE site_id='a-site'"),/reward_immutable/);
 assert.throws(()=>sqlite.exec("UPDATE chatbot_reward_history SET reason='rewritten' WHERE site_id='a-site'"),/reward_immutable/);
 assert.throws(()=>sqlite.exec("DELETE FROM chatbot_reward_history WHERE site_id='a-site'"),/reward_immutable/);
 await assert.rejects(spendChatbotPoints(db,acc,{sourceId:'reward:forged',amount:1,nowMs:now}),/reward_ledger_state/);
 assert.equal(await readChatbotPoints(db,acc),50);sqlite.exec("DELETE FROM sites WHERE id='a-site'");
 for(const name of ['chatbot_reward_catalog','chatbot_reward_redemptions','chatbot_reward_history','chatbot_loyalty_ledger'])assert.equal(sqlite.prepare(`SELECT COUNT(*) c FROM ${name} WHERE site_id='a-site'`).get().c,0);
 assert.equal(await readChatbotPoints(db,otherAcc),100);
});

test('CB-06 levels and badges use bounded verified earns, not admin adjustment, spending, or refund',async t=>{
 const {db,sqlite,close}=setup();t.after(close);await topup(db,100000);assert.equal((await readChatbotLoyaltyLevel(db,acc)).level,1);
 const earn=sqlite.prepare("INSERT INTO chatbot_loyalty_ledger(site_id,platform,user_id,source_key,kind,delta,balance_after,created_at_ms,earn_day) VALUES ('a-site','twitch','123',?,'earn',100,?,?,?)");
 for(let i=0;i<5;i++)earn.run('activity:earn-'+i,100000+(i+1)*100,now+i*60000,Math.floor(now/day));
 const level=await readChatbotLoyaltyLevel(db,acc);assert.equal(level.level,3);assert.equal(level.earnedProgressCapped,500);assert.equal(level.nextLevelAt,2000);assert.equal(level.basis,'verified_activity_earn_only');
 await save(db);await reserve(db);await resolve(db,{decision:'confirmed_failed'});assert.deepEqual(await readChatbotLoyaltyLevel(db,acc),level);
 assert.equal((await readChatbotLoyaltyLevel(db,otherAcc)).level,1);
});

test('CB-06 hard catalog and per-site daily reward cap protect free-tier work',async t=>{
 const {db,sqlite,close}=setup();t.after(close);await save(db,{cost:1,stock:null,cooldownSeconds:0});await topup(db,1000);
 for(let i=1;i<CHATBOT_REWARD_CATALOG_LIMIT;i++)state(await save(db,{rewardId:'reward-'+i}),'applied');blocked(await save(db,{rewardId:'extra'}),'REWARD_CATALOG_LIMIT_OR_SCOPE');
 for(let i=0;i<CHATBOT_REWARD_DAILY_LIMIT;i++)state(await reserve(db,{redemptionId:'redeem-'+i}),'applied','reserved');
 blocked(await reserve(db,{redemptionId:'excess'}),'REWARD_UNAVAILABLE_OR_INSUFFICIENT_POINTS');assert.equal(await readChatbotPoints(db,acc),900);
 state(await reserve(db,{redemptionId:'tomorrow',nowMs:now+day}),'applied','reserved');
 assert.equal(sqlite.prepare('SELECT COUNT(*) c FROM chatbot_reward_history').get().c,CHATBOT_REWARD_DAILY_LIMIT+1);
});

test('CB-06 actual local D1 supports nested ledger/history triggers, replay and migration idempotence', {timeout:30000}, async t=>{
 const {Miniflare,convertV4MiniflareOptions}=await import('miniflare');
 const {execFileSync}=await import('node:child_process');
 const statements=JSON.parse(execFileSync('python3',['-c',`import sqlite3,json,sys\ns=sys.stdin.read();b='';out=[]\nfor line in s.splitlines(True):\n b+=line\n if sqlite3.complete_statement(b):out.append(b);b=''\nassert not b.strip()\nprint(json.dumps(out))`],{input:schema.join('\n'),encoding:'utf8'}));
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:'',d1Databases:{DB:'chatbot-reward-test'}}));t.after(()=>mf.dispose());
 const db=await mf.getD1Database('DB');
 await db.batch(["CREATE TABLE sites(id TEXT PRIMARY KEY)","INSERT INTO sites VALUES ('a-site')","CREATE TABLE site_twitch_connections(site_id TEXT PRIMARY KEY,broadcaster_id TEXT,status TEXT)",...statements].map(x=>db.prepare(x)));
 // Reapply exact idempotent additive DDL. It must not alter existing rows.
 const before=(await db.prepare("SELECT name,sql FROM sqlite_master WHERE name LIKE 'chatbot_reward_%' ORDER BY name").all()).results;
 await db.batch(statements.map(x=>db.prepare(x)));
 assert.deepEqual((await db.prepare("SELECT name,sql FROM sqlite_master WHERE name LIKE 'chatbot_reward_%' ORDER BY name").all()).results,before);
 const config=JSON.stringify({loyalty:{enabled:true,award:10,dailyCap:50,minIntervalSeconds:60}});
 await db.batch([
  db.prepare("INSERT INTO chatbot_configs VALUES('a-site',1,?,1,?,0,?)").bind(config,config,now),
  db.prepare("INSERT INTO chatbot_subscriptions VALUES('a-site','sub','200','201','https://example.test/','enabled',?)").bind(now),
  db.prepare("INSERT INTO bot_connections(id,site_id,connected_by_user_id,channel_id,bot_user_id,bot_login,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status,updated_at) VALUES('bot','a-site','admin','200','201','bot','cipher','iv','cipher','iv','[]','2030-01-01','connected','2026-01-01')"),
  db.prepare("INSERT INTO site_twitch_connections VALUES('a-site','200','connected')")
 ]);
 await save(db);await topup(db,100);state(await reserve(db),'applied','reserved');state(await reserve(db),'duplicate','reserved');assert.equal(await readChatbotPoints(db,acc),50);
 state(await resolve(db,{decision:'review_required',reason:'Ismeretlen'}),'applied','review_required');
 state(await resolve(db,{decision:'confirmed_failed',expectedStatus:'review_required',reason:'Nem kézbesítve',nowMs:now+2}),'applied','refunded');
 state(await resolve(db,{decision:'confirmed_failed',expectedStatus:'review_required',reason:'Nem kézbesítve',nowMs:now+2}),'duplicate','refunded');
 assert.equal(await readChatbotPoints(db,acc),100);assert.equal((await readChatbotRewardHistory(db,site,'redeem-1')).length,3);
 assert.deepEqual(await db.prepare('PRAGMA foreign_key_check').raw(),[]);
 assert.deepEqual(await db.prepare('PRAGMA quick_check').raw(),[['ok']]);
});
