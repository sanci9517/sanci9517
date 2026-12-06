import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  CHATBOT_POINTS_KIND, CHATBOT_POINTS_BALANCE_LIMIT, CHATBOT_POINTS_SITE_DAILY_EARN_ENTRIES_LIMIT, normalizeChatbotLoyaltyPolicy,
  awardChatbotActivity, readChatbotPoints, spendChatbotPoints, refundChatbotPoints,
  adjustChatbotPoints, readChatbotPointsHistory, readChatbotPointsLeaderboard, prepareChatbotCommandSpend
} from '../src/core/chatbot-loyalty.ts';

// Adapter exercises the *actual* service queries against SQLite, not a
// call-list mock. These are the manual migration candidates, never prod D1.
const foundation = readFileSync(new URL('../scripts/pending/0043_chatbot_foundation.sql', import.meta.url), 'utf8');
const schema = readFileSync(new URL('../scripts/pending/0044_chatbot_automation.sql', import.meta.url), 'utf8');
const d1 = sqlite => ({
  prepare(sql) {
    const build = params => ({
      bind: (...values) => build(values),
      async first() { const row=sqlite.prepare(sql).get(...params); return row ? {...row} : null; },
      async all() { return { results: sqlite.prepare(sql).all(...params).map(row=>({...row})) }; },
      async run() { const meta = sqlite.prepare(sql).run(...params); return { meta }; }
    });
    return build([]);
  },
  async batch(statements) {
    sqlite.exec('BEGIN IMMEDIATE');
    try {
      const results = [];
      for (const statement of statements) results.push(await statement.all());
      sqlite.exec('COMMIT');
      return results;
    } catch (e) { sqlite.exec('ROLLBACK'); throw e; }
  }
});
function setup(path = ':memory:') {
  const sqlite = new DatabaseSync(path);
  sqlite.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=1000; CREATE TABLE sites(id TEXT PRIMARY KEY); INSERT INTO sites VALUES ('site-1'),('site-2');");
  sqlite.exec(foundation);
  sqlite.exec(schema);
  sqlite.prepare("INSERT INTO chatbot_configs(site_id,draft_revision,draft_json,active_revision,active_json,paused,updated_at) VALUES('site-1',1,?,1,?,0,?)").run('{}',JSON.stringify({loyalty:policy}),now);
  sqlite.prepare("INSERT INTO chatbot_subscriptions(site_id,subscription_id,broadcaster_id,bot_id,callback,status,updated_at) VALUES('site-1','sub-1','101','102','https://example.test/','enabled',?)").run(now);
  return { sqlite, db:d1(sqlite), close:()=>sqlite.close() };
}
const day = 86400000;
const now = Math.floor(1_800_000_000_000/day)*day + 3600000;
const account = { siteId:'site-1', platform:'twitch', userId:'100' };
const scope = { siteId:'site-1', platform:'twitch', channelId:'101', botUserId:'102', activeRevision:1, automationUserIds:['103'] };
const policy = { enabled:true, award:10, dailyCap:30, minIntervalSeconds:60 };
const event = (overrides = {}) => ({ verified:true, siteId:scope.siteId, platform:'twitch', channelId:scope.channelId, userId:account.userId, messageId:'message-1', text:'Szia streamer!', badges:[], occurredAtMs:now, ...overrides });
const activity = (db,id,time=now,overrides={},p=policy) => awardChatbotActivity(db,scope,p,event({ messageId:id, occurredAtMs:time,...overrides }),time);
const adjustment = (db,id,delta,at=now,a=account) => adjustChatbotPoints(db,a,{ sourceId:id, delta, actorId:'admin-1', reason:'Kézi korrekció', nowMs:at });
function reason(value, expected) { assert.deepEqual(value,{ status:'blocked',reason:expected }); }
function entry(value,status,kind,delta,balance) {
  assert.equal(value.status,status,JSON.stringify(value));
  assert.equal(value.pointsKind,CHATBOT_POINTS_KIND);
  assert.equal(value.entry.kind,kind);
  assert.equal(value.entry.delta,delta);
  assert.equal(value.entry.balance_after,balance);
  return value.entry;
}

test('CB-06 normalized point policy defaults off and rejects malformed/unsafe caps', () => {
  assert.equal(normalizeChatbotLoyaltyPolicy(undefined).enabled,false);
  assert.deepEqual(normalizeChatbotLoyaltyPolicy(policy),policy);
  for(const p of [null, [], {}, {...policy,enabled:'yes'}, {...policy,award:0}, {...policy,award:101}, {...policy,dailyCap:5}, {...policy,dailyCap:1001}, {...policy,minIntervalSeconds:29}, {...policy,minIntervalSeconds:86401}, {...policy,watchtime:5}]) assert.equal(normalizeChatbotLoyaltyPolicy(p),null);
});

test('CB-06 verified activity, duplicate source, interval and UTC cap are atomic and leave no chat text', async t => {
  const {db,sqlite,close}=setup(); t.after(close);
  assert.equal(await readChatbotPoints(db,account),0);
  entry(await activity(db,'a'),'applied','earn',10,10);
  entry(await activity(db,'a',now+1000,{}, {...policy,award:5}),'duplicate','earn',10,10);
  reason(await activity(db,'b',now+59999),'ACTIVITY_LIMIT_OR_INACTIVE');
  entry(await activity(db,'b',now+60000),'applied','earn',10,20);
  entry(await activity(db,'c',now+120000),'applied','earn',10,30);
  reason(await activity(db,'d',now+180000),'ACTIVITY_LIMIT_OR_INACTIVE');
  assert.equal(await readChatbotPoints(db,account),30);
  entry(await activity(db,'d',now+day),'applied','earn',10,40);
  assert.equal(await readChatbotPoints(db,account),40);
  const records = sqlite.prepare('SELECT * FROM chatbot_loyalty_ledger').all();
  assert.equal(records.length,4);
  assert.ok(records.every(row => row.earn_day === Math.floor(row.created_at_ms/day) && row.reason === null && row.actor_id === null));
  assert.ok(!JSON.stringify(records).includes('Szia streamer!'));
  assert.equal(records.reduce((sum,row)=>sum+row.delta,0),40);
});

test('CB-06 rejected activity cannot mint points: verified scope, local chat, freshness and bot exclusion', async t => {
  const {db,sqlite,close}=setup(); t.after(close);
  for(const [overrides,expected] of [
    [{verified:false},'UNVERIFIED_ACTIVITY'],[{siteId:'site-2'},'SCOPE_MISMATCH'],[{channelId:'999'},'SCOPE_MISMATCH'],[{platform:'youtube'},'SCOPE_MISMATCH'],
    [{sourceChannelId:'999'},'SHARED_CHAT_EXTERNAL'],[{sourceChannelId:''},'SHARED_CHAT_EXTERNAL'],[{userId:'102'},'BOT_LOOP'],[{userId:'103'},'BOT_LOOP'],
    [{userId:'not-id'},'INVALID_INPUT'],[{messageId:'?'},'INVALID_INPUT'],[{occurredAtMs:now-600001},'ACTIVITY_INELIGIBLE'],[{occurredAtMs:now+5001},'ACTIVITY_INELIGIBLE'],
    [{occurredAtMs:undefined},'ACTIVITY_INELIGIBLE'],[{text:' '},'ACTIVITY_INELIGIBLE'],[{text:'\u0000'},'ACTIVITY_INELIGIBLE'],[{text:'x'.repeat(501)},'ACTIVITY_INELIGIBLE']
  ]) reason(await activity(db,'a',now,overrides),expected);
  reason(await activity(db,'a',now,{}, {...policy,enabled:false}),'POLICY_DISABLED');
  assert.equal(sqlite.prepare('SELECT COUNT(*) c FROM chatbot_loyalty_ledger').get().c,0);
});

test('CB-06 isolated balances, source conflict, nonnegative spend, deterministic refund and admin correction', async t => {
  const {db,sqlite,close}=setup(); t.after(close);
  const otherSite={...account,siteId:'site-2'}, otherUser={...account,userId:'200'};
  entry(await adjustment(db,'start',100),'applied','adjust',100,100);
  entry(await adjustment(db,'start',100,now+1),'duplicate','adjust',100,100);
  reason(await adjustment(db,'start',101),'SOURCE_CONFLICT');
  entry(await adjustment(db,'start',20,now,otherSite),'applied','adjust',20,20);
  entry(await adjustment(db,'start',30,now,otherUser),'applied','adjust',30,30);
  reason(await spendChatbotPoints(db,account,{sourceId:'too-much',amount:101,nowMs:now}),'INSUFFICIENT_POINTS');
  entry(await spendChatbotPoints(db,account,{sourceId:'order',amount:80,nowMs:now+1}),'applied','spend',-80,20);
  entry(await spendChatbotPoints(db,account,{sourceId:'order',amount:80,nowMs:now+2}),'duplicate','spend',-80,20);
  reason(await spendChatbotPoints(db,account,{sourceId:'order',amount:81,nowMs:now+2}),'SOURCE_CONFLICT');
  reason(await refundChatbotPoints(db,account,{spendSourceId:'order',nowMs:now+3,confirmedFailure:false}),'FAILURE_NOT_CONFIRMED');
  reason(await refundChatbotPoints(db,otherSite,{spendSourceId:'order',nowMs:now+3,confirmedFailure:true}),'SPEND_NOT_FOUND');
  reason(await refundChatbotPoints(db,otherUser,{spendSourceId:'order',nowMs:now+3,confirmedFailure:true}),'SPEND_NOT_FOUND');
  const refund=entry(await refundChatbotPoints(db,account,{spendSourceId:'order',nowMs:now+3,confirmedFailure:true}),'applied','refund',80,100);
  assert.equal(refund.reversal_of,'spend:order');
  entry(await refundChatbotPoints(db,account,{spendSourceId:'order',nowMs:now+4,confirmedFailure:true}),'duplicate','refund',80,100);
  entry(await adjustment(db,'correction',-30,now+4),'applied','adjust',-30,70);
  assert.equal(await readChatbotPoints(db,account),70);
  assert.equal(await readChatbotPoints(db,otherUser),30);
  assert.equal(await readChatbotPoints(db,otherSite),20);
  assert.equal(await readChatbotPoints(db,{...account,platform:'native_channel_points'}),null);
  assert.equal(sqlite.prepare("SELECT balance FROM chatbot_loyalty_balances WHERE site_id='site-1' AND user_id='100'").get().balance,70);
  assert.equal(sqlite.prepare("SELECT SUM(delta) s FROM chatbot_loyalty_ledger WHERE site_id='site-1' AND user_id='100'").get().s,70);
});

test('CB-06 manual adjustment validation, balance upper bound and immutable audit guard', async t => {
  const {db,sqlite,close}=setup(); t.after(close);
  for(const input of [
    {sourceId:'',delta:1,actorId:'admin',reason:'ok',nowMs:now},{sourceId:'x',delta:0,actorId:'admin',reason:'ok',nowMs:now},
    {sourceId:'x',delta:1.2,actorId:'admin',reason:'ok',nowMs:now},{sourceId:'x',delta:1,actorId:'',reason:'ok',nowMs:now},
    {sourceId:'x',delta:1,actorId:'admin',reason:' ',nowMs:now},{sourceId:'x',delta:1,actorId:'admin',reason:'\u0000',nowMs:now},
    {sourceId:'x',delta:1,actorId:'admin',reason:'x'.repeat(257),nowMs:now},{sourceId:'x',delta:1,actorId:'admin',reason:'ok',nowMs:-1}
  ]) reason(await adjustChatbotPoints(db,account,input),'INVALID_INPUT');
  entry(await adjustment(db,'limit',CHATBOT_POINTS_BALANCE_LIMIT),'applied','adjust',CHATBOT_POINTS_BALANCE_LIMIT,CHATBOT_POINTS_BALANCE_LIMIT);
  reason(await adjustment(db,'over',1),'BALANCE_LIMIT_REACHED');
  assert.throws(()=>sqlite.exec("UPDATE chatbot_loyalty_ledger SET reason='rewritten' WHERE site_id='site-1'"));
  assert.throws(()=>sqlite.exec("DELETE FROM chatbot_loyalty_ledger WHERE site_id='site-1'"));
  // Replacing a source can't suppress an earlier audit entry, even with SQLite
  // recursive triggers disabled (the default).
  assert.throws(()=>sqlite.exec(`INSERT OR REPLACE INTO chatbot_loyalty_ledger(site_id,platform,user_id,source_key,kind,delta,balance_after,created_at_ms,actor_id,reason)
  VALUES('site-1','twitch','100','adjust:limit','adjust',-10,999990,${now},'admin','rewrite')`));
  assert.equal(await readChatbotPoints(db,account),CHATBOT_POINTS_BALANCE_LIMIT);
  assert.equal(sqlite.prepare('SELECT reason FROM chatbot_loyalty_ledger').get().reason,'Kézi korrekció');
  // Tenant-wide erasure can cascade; unrelated site rows survive.
  await adjustment(db,'another',15,now,{...account,siteId:'site-2'});
  sqlite.exec("DELETE FROM sites WHERE id='site-1'");
  assert.equal(sqlite.prepare("SELECT count(*) c FROM chatbot_loyalty_ledger WHERE site_id='site-1'").get().c,0);
  assert.equal(sqlite.prepare("SELECT count(*) c FROM chatbot_loyalty_balances WHERE site_id='site-1'").get().c,0);
  assert.equal(await readChatbotPoints(db,{...account,siteId:'site-2'}),15);
});

test('CB-06 SQLite guards reject forged balance, unmatched refund and hard earn cap', async t => {
  const {db,sqlite,close}=setup(); t.after(close);
  const put=sqlite.prepare(`INSERT INTO chatbot_loyalty_ledger(site_id,platform,user_id,source_key,kind,delta,balance_after,created_at_ms,earn_day,reversal_of,actor_id,reason) VALUES ('site-1','twitch','100',?,?,?,?,?,?,?,?,?)`);
  assert.throws(()=>put.run('adjust:forge','adjust',10,999,now,null,null,'admin','invalid'));
  assert.throws(()=>put.run('refund:forge','refund',10,10,now,null,'spend:absent',null,null));
  assert.throws(()=>put.run('activity:wrong-day','earn',10,10,now,Math.floor(now/day)+1,null,null,null));
  assert.throws(()=>put.run('activity:oversize','earn',101,101,now,Math.floor(now/day),null,null,null));
  for(let i=0;i<10;i++) put.run('activity:legitimate'+i,'earn',100,100*(i+1),now+i*60000,Math.floor(now/day),null,null,null);
  assert.throws(()=>put.run('activity:beyond-hard-cap','earn',1,1001,now+600001,Math.floor(now/day),null,null,null));
  assert.equal(await readChatbotPoints(db,account),1000);
});

test('CB-06 private ranked/paginated history and no cross-tenant exposure', async t => {
  const {db,close}=setup(); t.after(close);
  await adjustment(db,'start',10); await adjustment(db,'later',15,now+1); await adjustment(db,'z',1,now+1);
  await adjustment(db,'x',9,now,{...account,userId:'200'}); await adjustment(db,'x',90,now,{...account,siteId:'site-2'});
  const first=await readChatbotPointsHistory(db,account,{limit:2});
  assert.deepEqual(first.map(e=>e.source_key),['adjust:z','adjust:later']);
  const more=await readChatbotPointsHistory(db,account,{limit:2,before:{createdAtMs:first[1].created_at_ms,sourceKey:first[1].source_key}});
  assert.deepEqual(more.map(e=>e.source_key),['adjust:start']);
  assert.equal(await readChatbotPointsHistory(db,account,{limit:101}),null);
  assert.deepEqual(await readChatbotPointsLeaderboard(db,account),[{user_id:'100',balance:26},{user_id:'200',balance:9}]);
  assert.deepEqual(await readChatbotPointsLeaderboard(db,{siteId:'site-2',platform:'twitch'}),[{user_id:'100',balance:90}]);
});

test('CB-06 concurrent service calls against independent SQLite connections cannot double-spend/refund', async t => {
  const folder=mkdtempSync(join(tmpdir(),'chatbot-loyalty-')); const path=join(folder,'ledger.db');
  const a=setup(path), other=new DatabaseSync(path), b=d1(other);
  t.after(()=>{other.close();a.close();rmSync(folder,{recursive:true,force:true});});
  other.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=1000');
  await adjustment(a.db,'initial',100);
  const [first,second]=await Promise.all([
    spendChatbotPoints(a.db,account,{sourceId:'one',amount:70,nowMs:now}),
    spendChatbotPoints(b,account,{sourceId:'two',amount:70,nowMs:now})
  ]);
  assert.equal([first,second].filter(r=>r.status==='applied').length,1);
  assert.equal([first,second].filter(r=>r.status==='blocked').length,1);
  assert.equal(await readChatbotPoints(b,account),30);
  const sourceId=first.status==='applied'?'one':'two';
  const refunds=await Promise.all([refundChatbotPoints(a.db,account,{spendSourceId:sourceId,nowMs:now,confirmedFailure:true}),refundChatbotPoints(b,account,{spendSourceId:sourceId,nowMs:now,confirmedFailure:true})]);
  assert.deepEqual(refunds.map(r=>r.status).sort(),['applied','duplicate']);
  assert.equal(await readChatbotPoints(a.db,account),100);
  const earn=await Promise.all([activity(a.db,'event'),activity(b,'event')]);
  assert.deepEqual(earn.map(r=>r.status).sort(),['applied','duplicate']);
  assert.equal(await readChatbotPoints(a.db,account),110);
});

test('CB-06 command spending requires an exact same-site outbox reservation; failed batch rolls back', async t => {
  const {db,sqlite,close}=setup(); t.after(close);
  await adjustment(db,'start',10);
  const c={sourceId:'command-message',amount:5,nowMs:now,revision:1,commandId:'help'};
  assert.equal(await prepareChatbotCommandSpend(db,account,c).first(),null);
  const reserve=()=>db.prepare("INSERT INTO chatbot_outbox(site_id,message_id,revision,command_id,user_id,created_at,status) VALUES(?,?,?,?,?,?,'reserved') RETURNING message_id").bind(account.siteId,c.sourceId,c.revision,c.commandId,account.userId,c.nowMs);
  await assert.rejects(db.batch([reserve(),prepareChatbotCommandSpend(db,account,c),db.prepare('INSERT INTO missing_table VALUES(1)')]));
  assert.equal(await readChatbotPoints(db,account),10);
  assert.equal(sqlite.prepare('SELECT count(*) c FROM chatbot_outbox').get().c,0);
  const result=await db.batch([reserve(),prepareChatbotCommandSpend(db,account,c)]);
  assert.equal(result[1].results[0].balance_after,5);
  assert.equal(await readChatbotPoints(db,account),5);
  assert.equal(await prepareChatbotCommandSpend(db,account,c).first(),null);
  assert.equal(await readChatbotPoints(db,account),5);
});


test('CB-06 activity mutation rechecks durable active revision, subscription, and exact policy', async t => {
  const {db,sqlite,close}=setup(); t.after(close);
  reason(await awardChatbotActivity(db,{...scope,activeRevision:2},policy,event(),now),'ACTIVITY_LIMIT_OR_INACTIVE');
  reason(await activity(db,'a',now,{}, {...policy,award:20}),'ACTIVITY_LIMIT_OR_INACTIVE');
  sqlite.exec("UPDATE chatbot_configs SET paused=1 WHERE site_id='site-1'");
  reason(await activity(db,'b'),'ACTIVITY_LIMIT_OR_INACTIVE');
  sqlite.exec("UPDATE chatbot_configs SET paused=0 WHERE site_id='site-1'; UPDATE chatbot_subscriptions SET status='revoked' WHERE site_id='site-1'");
  reason(await activity(db,'c'),'ACTIVITY_LIMIT_OR_INACTIVE');
  sqlite.exec("UPDATE chatbot_subscriptions SET status='enabled',bot_id='999' WHERE site_id='site-1'");
  reason(await activity(db,'d'),'ACTIVITY_LIMIT_OR_INACTIVE');
  sqlite.exec("UPDATE chatbot_subscriptions SET bot_id='102' WHERE site_id='site-1'");
  entry(await activity(db,'e'),'applied','earn',10,10);
});

test('CB-06 site-wide daily earning cap blocks distributed activity, resets UTC day, isolates tenants', async t => {
  const {db,sqlite,close}=setup(); t.after(close);
  const put=sqlite.prepare(`INSERT INTO chatbot_loyalty_ledger(site_id,platform,user_id,source_key,kind,delta,balance_after,created_at_ms,earn_day) VALUES ('site-1','twitch',?,?,'earn',1,1,?,?)`);
  sqlite.exec('BEGIN');
  for(let i=0;i<CHATBOT_POINTS_SITE_DAILY_EARN_ENTRIES_LIMIT;i++) put.run(String(10000+i),'activity:raw'+i,now,Math.floor(now/day));
  sqlite.exec('COMMIT');
  reason(await activity(db,'blocked'),'ACTIVITY_LIMIT_OR_INACTIVE');
  assert.throws(()=>put.run('99999','activity:over',now,Math.floor(now/day)));
  sqlite.prepare("INSERT INTO chatbot_configs(site_id,draft_revision,draft_json,active_revision,active_json,paused,updated_at) VALUES('site-2',1,?,1,?,0,?)").run('{}',JSON.stringify({loyalty:policy}),now);
  sqlite.prepare("INSERT INTO chatbot_subscriptions(site_id,subscription_id,broadcaster_id,bot_id,callback,status,updated_at) VALUES('site-2','sub-2','101','102','https://example.test/','enabled',?)").run(now);
  entry(await awardChatbotActivity(db,{...scope,siteId:'site-2'},policy,event({siteId:'site-2'}),now),'applied','earn',10,10);
  entry(await activity(db,'new-day',now+day),'applied','earn',10,10);
});
