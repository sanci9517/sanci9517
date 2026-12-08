import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { compileDraft, emptyDraft } from '../src/core/chatbot-workspace.ts';
import { chatbotTimerStateStatements, recordChatbotTimerActivity, runDueChatbotTimers, purgeChatbotTimerData } from '../src/core/chatbot-timer-runtime.ts';
import { handleChatbotCommand } from '../src/core/chatbot-runtime.ts';
import { createCreatorLiveReader, LIVE_FRESH_MS } from '../src/core/creator-live.ts';

const SITE = 'site-default', CHANNEL = '100', BOT = '101';
const BASE = Date.parse('2026-12-06T08:00:00Z');
const MIN = 60000;
const sub = { subscription_id: 'sub', broadcaster_id: CHANNEL, bot_id: BOT, callback: 'https://creator.test/api/integrations/twitch/chatbot/webhook', status: 'enabled', updated_at: BASE };
const mkTimer = (overrides = {}) => ({
  id: 'welcome', enabled: true, timezone: 'Europe/Budapest', revision: 1,
  schedule: { kind: 'interval', anchorAt: BASE, intervalSeconds: 60 },
  rotation: { mode: 'sequential', items: [{ id: 'a', kind: 'text', value: 'Szia!' }, { id: 'b', kind: 'text', value: 'Hello!' }] },
  ...overrides,
});
function fixture(t) {
  const db = new DatabaseSync(':memory:');
  db.exec(`PRAGMA foreign_keys=ON;CREATE TABLE sites(id TEXT PRIMARY KEY);INSERT INTO sites VALUES('${SITE}'),('other');
    CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,broadcaster_id TEXT,status TEXT);INSERT INTO site_twitch_connections VALUES('channel-${SITE}','${SITE}','${CHANNEL}','connected'),('channel-other','other','200','connected');`);
  for (const migration of ['0042_twitch_eventsub_delivery_log.sql', '0043_chatbot_foundation.sql', '0044_chatbot_automation.sql']) {
    const sql = readFileSync(new URL('../scripts/pending/' + migration, import.meta.url), 'utf8'); db.exec(sql); db.exec(sql);
  }
  t.after(() => db.close());
  const env = { TWITCH_CLIENT_ID: 'client', DB: {
    prepare(sql) {
      const stmt = db.prepare(sql); let params = [];
      return { bind(...args) { params = args; return this; }, async first() { return stmt.get(...params) ?? null; }, async all() { return { results: stmt.all(...params) }; },
        runSync() { return { meta: { changes: Number(stmt.run(...params).changes) } }; }, async run() { return this.runSync(); } };
    }, async batch(stmts) { db.exec('BEGIN'); try { const result = stmts.map(stmt => stmt.runSync()); db.exec('COMMIT'); return result; } catch (e) { db.exec('ROLLBACK'); throw e; } }
  } };
  function identity(siteId = SITE, channel = CHANNEL, bot = BOT) {
    db.prepare(`INSERT INTO bot_connections(id,site_id,connected_by_user_id,channel_id,bot_user_id,bot_login,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run('bot-' + siteId, siteId, 'user', channel, bot, 'chatbot', 'cipher', 'iv', 'cipher', 'iv', '[]', '2027-01-01', 'connected', '2026-12-06');
    db.prepare('INSERT INTO chatbot_subscriptions VALUES(?,?,?,?,?,?,?)').run(siteId, siteId === SITE ? sub.subscription_id : 'sub-other', channel, bot, sub.callback, sub.status, BASE);
  }
  identity();
  let now = BASE;
  const sends = [], grants = [];
  const ports = {
    now: () => now, random: () => 0.1,
    liveReader: async () => ({ state: 'fresh', observedAt: new Date(now).toISOString(), streamStatus: 'live', viewerCount: 1 }),
    validateBot: async (_env, siteId) => ({ id: 'bot-' + siteId, siteId, channelId: CHANNEL, botUserId: BOT, scopes: ['user:write:chat','user:read:chat','user:bot'], status: 'connected' }),
    channelGrant: async (_env, ...args) => { grants.push(args); return { broadcasterScopes: ['channel:bot'], botIsModerator: false }; },
    appToken: async () => 'app-token',
    send: async input => { sends.push(input); return { status: 'sent', messageId: 'message' }; },
  };
  const move = ms => { now = ms; };
  async function activate(timers, revision = 1, activatedAt = now, options = {}) {
    const siteId = options.siteId ?? SITE, channelId = options.channelId ?? CHANNEL, botUserId = options.botUserId ?? BOT;
    const compiled = compileDraft({ ...emptyDraft, timers, commands: options.commands ?? [] }, { siteId, channelId, botUserId }, revision);
    assert.equal(compiled.ok, true, JSON.stringify(compiled));
    const json = JSON.stringify(compiled.draft);
    db.prepare(`INSERT INTO chatbot_configs(site_id,draft_revision,draft_json,paused,updated_at) VALUES(?,?,?,1,?) ON CONFLICT(site_id) DO UPDATE SET draft_revision=excluded.draft_revision,draft_json=excluded.draft_json`).run(siteId, revision, json, activatedAt);
    const result = await env.DB.batch([
      env.DB.prepare('UPDATE chatbot_configs SET active_revision=draft_revision,active_json=draft_json,paused=0,updated_at=? WHERE site_id=? AND draft_revision=?').bind(activatedAt, siteId, revision),
      ...chatbotTimerStateStatements(env, siteId, revision, compiled.draft.timers, activatedAt),
    ]);
    assert.equal(result[0].meta.changes, 1);
    return compiled.draft.timers;
  }
  const state = (id = 'welcome', site = SITE) => db.prepare('SELECT * FROM chatbot_timer_state WHERE site_id=? AND timer_id=?').get(site, id);
  const runs = () => db.prepare('SELECT * FROM chatbot_timer_runs ORDER BY scheduled_at,timer_id').all();
  const outbox = () => db.prepare('SELECT * FROM chatbot_outbox ORDER BY created_at,message_id').all();
  const run = overrides => runDueChatbotTimers(env, { ...ports, ...overrides });
  const evt = (messageId, userId = '104', changes = {}) => ({ verified:true, siteId:SITE, platform:'twitch', channelId:CHANNEL, messageId, userId, text:'secret text', badges:[], sourceChannelId:null, displayName:'secret name', occurredAtMs:now, ...changes });
  const record = (e, s = sub) => recordChatbotTimerActivity(env, e, s, now);
  return { db, env, identity, ports, sends, grants, activate, move, state, runs, outbox, run, evt, record };
}

test('CB03 runtime activation is draft/revision/activation-time guarded, schedules future only; pause and inactive connection do not send', async t => {
  const f = fixture(t);
  assert.equal((await f.run()).considered, 0);
  const timers = await f.activate([mkTimer()]);
  assert.equal(f.state().next_due_at, BASE + MIN);
  await f.env.DB.batch(chatbotTimerStateStatements(f.env, SITE, 1, [], BASE + 1));
  assert.ok(f.state(), 'stale activation cannot delete state');
  await f.env.DB.batch(chatbotTimerStateStatements(f.env, SITE, 2, timers, BASE));
  assert.equal(f.state().revision, 1);
  f.move(BASE + MIN);
  f.db.exec('UPDATE chatbot_configs SET paused=1');
  assert.equal((await f.run()).considered, 0);
  f.db.exec('UPDATE chatbot_configs SET paused=0;UPDATE bot_connections SET status=\'revoked\'');
  assert.equal((await f.run()).considered, 0);
  assert.equal(f.sends.length, 0);
});

test('CB03 runtime latest-only durable occurrence claim and confirmed sequential rotation across ticks', async t => {
  const f = fixture(t); await f.activate([mkTimer()]);
  f.move(BASE + 6 * MIN + 1000);
  assert.deepEqual(await f.run(), { considered: 1, sent: 1, skipped: 0, failed: 0, remaining: false });
  assert.equal(f.sends[0].message, 'Szia!');
  assert.equal(f.sends[0].broadcasterId, CHANNEL); assert.equal(f.sends[0].botId, BOT);
  assert.equal(f.sends[0].replyParentMessageId, undefined);
  assert.equal(f.runs().length, 1); assert.equal(f.runs()[0].scheduled_at, BASE + 6 * MIN);
  assert.equal(f.runs()[0].status, 'sent'); assert.equal(f.outbox()[0].status, 'sent');
  assert.equal(f.state().last_success_at, BASE + 6 * MIN + 1000);
  assert.equal(f.state().next_due_at, BASE + 7 * MIN);
  assert.equal(JSON.parse(f.state().rotation_json).lastId, 'a');
  assert.equal(f.state().lease_token, null);
  assert.equal((await f.run()).considered, 0);
  f.move(BASE + 7*MIN + 1000);
  assert.equal((await f.run()).sent, 1); assert.equal(f.sends[1].message, 'Hello!');
  assert.equal(f.runs().length, 2);
});

test('CB03 runtime concurrent cron reservation is unique with same occurrence across workers', async t => {
  const f = fixture(t); await f.activate([mkTimer()]); f.move(BASE+MIN);
  let release; const wait = new Promise(resolve => { release = resolve; });
  let started; const startedSending = new Promise(resolve => { started = resolve; });
  const first = f.run({ send: async input => { f.sends.push(input); started(); await wait; return { status: 'sent', messageId:'provider-id' }; } });
  await startedSending;
  assert.equal((await f.run()).considered, 0);
  release(); assert.equal((await first).sent, 1);
  assert.equal(f.sends.length, 1); assert.equal(f.runs().length, 1); assert.equal(f.outbox().length, 1);
});

const publicCommand = (overrides = {}) => ({ id:'welcome-command', trigger:'hello', enabled:true, template:'  Szia, közösség!  ', ...overrides });
const commandItem = { id:'ref', kind:'command', value:'welcome-command' };
const commandTimer = (overrides = {}) => mkTimer({ rotation:{mode:'sequential',items:[commandItem]}, ...overrides });

test('INT-011 command reference sends literal compiled text, exact ID and same occurrence only once, then rotates', async t => {
  const f = fixture(t);
  await f.activate([commandTimer({rotation:{mode:'sequential',items:[commandItem,{id:'text',kind:'text',value:'Másik üzenet'}]}})], 1, BASE,
    {commands:[publicCommand({aliases:['hi']})]});
  f.move(BASE+MIN);
  const summaries=await Promise.all([f.run(),f.run()]);
  assert.equal(summaries.reduce((n,x)=>n+x.sent,0),1);
  assert.equal(f.sends.length,1); assert.equal(f.sends[0].message,'Szia, közösség!');
  assert.equal(f.sends[0].botId,BOT); assert.equal(f.sends[0].replyParentMessageId,undefined);
  assert.equal(f.outbox()[0].command_id,'welcome-command');
  assert.equal(f.outbox()[0].user_id,BOT); // real sender, not a fictional viewer
  assert.equal(f.outbox()[0].message_id,`timer:welcome:${BASE+MIN}`);
  assert.equal(f.runs().length,1); assert.equal(f.runs()[0].status,'sent');
  f.move(BASE+2*MIN); await f.run();
  assert.deepEqual(f.sends.map(s=>s.message),['Szia, közösség!','Másik üzenet']);
  assert.equal(f.outbox()[1].command_id,'!timer:welcome');
});

test('INT-011 command global cooldown is shared with actual native chat reservations in both directions and across timers',async t=>{
  const f=fixture(t);
  let now=BASE;
  t.mock.method(Date,'now',()=>now);
  await f.activate([commandTimer({id:'alpha',priority:10}),commandTimer({id:'beta'})],1,BASE,{commands:[publicCommand({globalCooldownSeconds:120})]});
  const chat=(suffix)=>handleChatbotCommand(f.env,f.evt('chat-'+suffix,'104',{text:'!hello',occurredAtMs:now}),'delivery-'+suffix,sub,1);
  now=BASE+30_000;f.move(now);
  assert.equal(typeof await chat('first'),'function'); // reserve only; no provider call
  now=BASE+MIN;f.move(now);await f.run();
  assert.deepEqual(f.runs().map(r=>r.reason),['command-global-cooldown','command-global-cooldown']);
  assert.equal(f.grants.length,0); assert.equal(f.sends.length,0);
  now=BASE+3*MIN;f.move(now); await f.run();
  assert.equal(f.sends.length,1); assert.equal(f.runs().find(r=>r.timer_id==='alpha'&&r.scheduled_at===now).status,'sent');
  assert.equal(f.runs().find(r=>r.timer_id==='beta'&&r.scheduled_at===now).reason,'command-global-cooldown');
  now+=1000;f.move(now);
  assert.equal(await chat('blocked-by-timer'),undefined);
  now=BASE+5*MIN;f.move(now);
  assert.equal(typeof await chat('after-cooldown'),'function');
  assert.equal(f.outbox().filter(r=>r.command_id==='welcome-command').length,3);
});

test('INT-011 timer cooldown survives uncertain refs, crosses revisions and mixed text/ref rotation, without prefix collision',async t=>{
  const f=fixture(t);
  const commands=[publicCommand()];
  const mixed=[commandItem,{id:'text',kind:'text',value:'Később!'}];
  await f.activate([commandTimer({id:'timer:7',cooldownSeconds:180,rotation:{mode:'sequential',items:mixed}})],1,BASE,{commands});
  f.move(BASE+MIN);
  await f.run({send:async input=>{f.sends.push(input);throw Error('timeout')}});
  assert.equal(f.runs()[0].status,'uncertain');
  // A sibling timer ID sharing the prefix must not consume this timer's budget.
  await f.activate([commandTimer({id:'timer',cooldownSeconds:180}),commandTimer({id:'timer:7',cooldownSeconds:180,
    rotation:{mode:'sequential',items:[mixed[1],mixed[0]]}})],2,BASE+MIN,{commands});
  f.move(BASE+2*MIN); await f.run();
  assert.equal(f.runs().find(r=>r.timer_id==='timer'&&r.scheduled_at===BASE+2*MIN).status,'sent');
  assert.equal(f.runs().find(r=>r.timer_id==='timer:7'&&r.scheduled_at===BASE+2*MIN).reason,'cooldown');
  f.move(BASE+4*MIN); await f.run();
  assert.equal(f.runs().find(r=>r.timer_id==='timer:7'&&r.scheduled_at===BASE+4*MIN).status,'sent');
  assert.deepEqual(f.sends.map(s=>s.message),['Szia, közösség!','Szia, közösség!','Később!']);
});

test('INT-011 incompatible or unknown refs fail closed even if stored configuration bypassed activation validation',async t=>{
  const f=fixture(t);
  const cases=[
    [{enabled:false},'command-disabled'], [{roles:{anyOf:['moderator']}},'command-role-restricted'],
    [{roles:{noneOf:['vip']}},'command-role-restricted'], [{roles:{allOf:['viewer']}},'command-role-restricted'],
    [{roles:{ownerBypass:true}},'command-role-restricted'], [{pointsCost:1},'command-points-cost'],
    [{userCooldownSeconds:1},'command-user-cooldown'], [{actionRef:'timeout'},'command-action-ref'],
    [{replyMode:'reply'},'command-reply-mode'], [{availability:'live'},'command-availability-conflict'],
    [{template:'Hello {{user.display_name}}'},'command-dynamic-template'], [{template:' /ban victim'},'command-template-invalid'],
    [{id:'different',aliases:['welcome-command']},'command-not-found'],
  ];
  for(let i=0;i<cases.length;i++){
    const [override,reason]=cases[i]; const activation=BASE+i*MIN;
    await f.activate([commandTimer()],i+1,activation,{commands:[publicCommand(override)]});
    f.move(activation+MIN); await f.run();
    assert.equal(f.runs().at(-1).reason,reason,JSON.stringify(override));
  }
  assert.equal(f.outbox().length,0); assert.equal(f.sends.length,0); assert.equal(f.grants.length,0);
});

test('INT-011 live-only command refs require matching fresh stream evidence and final exact revision check',async t=>{
  const f=fixture(t);
  const commands=[publicCommand({availability:'live'})];
  await f.activate([commandTimer({livePolicy:'live-only'})],1,BASE,{commands});
  f.move(BASE+MIN);
  await f.run({liveReader:async()=>({state:'stale',observedAt:new Date(BASE).toISOString(),streamStatus:'live',viewerCount:1})});
  assert.equal(f.runs()[0].reason,'live-required');assert.equal(f.outbox().length,0);
  f.move(BASE+2*MIN);
  await f.run({appToken:async()=>{await f.activate([commandTimer({livePolicy:'live-only'})],2,BASE+2*MIN,{commands});return 'app';}});
  assert.equal(f.sends.length,0);assert.equal(f.runs().at(-1).reason,'final-gate');
  f.move(BASE+3*MIN); await f.run();
  assert.equal(f.sends.length,1);assert.equal(f.outbox().at(-1).revision,2);
});

test('CB03 runtime uncertain/drop responses consume occurrences; rotation state advances only on positive confirmation', async t => {
  const f = fixture(t); await f.activate([mkTimer()]); f.move(BASE+MIN);
  const ambiguous = await f.run({ send: async input => { f.sends.push(input); throw Error('timeout'); } });
  assert.equal(ambiguous.failed, 1); assert.equal(f.runs()[0].status, 'uncertain'); assert.equal(f.state().rotation_json, null);
  assert.equal((await f.run()).considered, 0);
  f.move(BASE+2*MIN);
  await f.run({ send: async input => { f.sends.push(input); return { status:'dropped',dropCode:'automod_held' }; } });
  assert.equal(f.runs()[1].status, 'dropped'); assert.equal(f.state().rotation_json, null);
  f.move(BASE+3*MIN); await f.run();
  assert.deepEqual(f.sends.map(s => s.message), ['Szia!','Szia!','Szia!']);
  assert.equal(JSON.parse(f.state().rotation_json).lastId, 'a');
});

test('CB03 runtime shared budget, outbox cooldown and durable provider Retry-After', async t => {
  const f = fixture(t); await f.activate([mkTimer()]); f.move(BASE+MIN);
  await f.run({ send: async input => { f.sends.push(input); return { status:'rate_limited',retryAfterSeconds:180 }; } });
  assert.equal(f.runs()[0].status, 'rate_limited'); assert.equal(f.state().rotation_json, null);
  assert.equal(f.db.prepare('SELECT until_at FROM chatbot_rate_limits WHERE site_id=?').get(SITE).until_at, BASE+4*MIN);
  f.move(BASE+2*MIN); await f.run(); assert.equal(f.runs()[1].reason, 'rate-limited');
  f.move(BASE+4*MIN+1);
  for (let i=0;i<10;i++) f.db.prepare('INSERT INTO chatbot_outbox VALUES(?,?,?,?,?,?,?)').run(SITE,'command-'+i,1,'hello','104',BASE+4*MIN,'sent');
  await f.run(); assert.equal(f.runs()[2].reason, 'budget-exhausted'); assert.equal(f.sends.length, 1);
  f.move(BASE+5*MIN+1);
  await f.run(); assert.equal(f.sends.length, 2); assert.equal(f.runs()[3].status, 'sent');
});

test('CB03 runtime detects pause, identity mismatch, missing grants, revision changes after reservation and before provider effect', async t => {
  const f = fixture(t); await f.activate([mkTimer()]); f.move(BASE+MIN);
  await f.run({ validateBot: async(...a) => { f.db.exec('UPDATE chatbot_configs SET paused=1'); return f.ports.validateBot(...a); } });
  assert.equal(f.runs()[0].status, 'cancelled'); assert.equal(f.sends.length, 0);
  await f.activate([mkTimer()],2,BASE+MIN);
  f.move(BASE+2*MIN);
  await f.run({ validateBot: async(...a) => ({ ...await f.ports.validateBot(...a), botUserId:'999' }) });
  assert.equal(f.runs()[1].status, 'cancelled'); assert.equal(f.sends.length, 0);
  f.move(BASE+3*MIN);
  await f.run({ channelGrant: async() => ({ broadcasterScopes:[], botIsModerator:false }) });
  assert.equal(f.runs()[2].status, 'cancelled'); assert.equal(f.sends.length, 0);
  f.move(BASE+4*MIN);
  await f.run({ channelGrant: async(...a) => { await f.activate([mkTimer()],3,BASE+4*MIN); return f.ports.channelGrant(...a); } });
  assert.equal(f.runs()[3].status, 'cancelled'); assert.equal(f.sends.length, 0); assert.equal(f.state().revision,3); assert.equal(f.state().rotation_json,null);
});

test('CB03 runtime fails closed on stale or unknown current stream evidence, offline requires fresh signed matching event', async t => {
  const f = fixture(t); await f.activate([mkTimer({ livePolicy:'live-only' })]); f.move(BASE+MIN);
  await f.run({ liveReader: async () => ({ state:'stale',observedAt:new Date(BASE).toISOString(),streamStatus:'live',viewerCount:5 }) });
  assert.equal(f.runs()[0].reason,'live-required'); assert.equal(f.grants.length,0);
  f.move(BASE+2*MIN); await f.run(); assert.equal(f.sends.length,1);
  await f.activate([mkTimer({ livePolicy:'offline-only' })],2,BASE+2*MIN);
  const notListed = async () => ({ state:'fresh',observedAt:new Date(current).toISOString(),streamStatus:'not_listed',viewerCount:null });
  let current=BASE+3*MIN; f.move(current); await f.run({ liveReader:notListed });
  assert.equal(f.runs()[2].reason,'offline-required');
  current=BASE+4*MIN; f.move(current);
  f.db.prepare('INSERT INTO twitch_eventsub_events VALUES(?,?,?,?,?,?,?,?)').run(SITE,'offline','stream.offline',CHANNEL,new Date(current-1000).toISOString(),new Date(current-1000).toISOString(),current+MIN,'{}');
  await f.run({liveReader:notListed}); assert.equal(f.runs()[3].status,'sent'); assert.equal(f.sends.length,2);
  current=BASE+5*MIN; f.move(current); await f.run({liveReader:notListed}); assert.equal(f.runs()[4].reason,'offline-required');
});

test('INT-011 game/category ID conditions reuse one bounded Helix sample, even for an always-policy timer and send recheck',async t=>{
  const f=fixture(t);
  f.env.TWITCH_CLIENT_SECRET='secret';
  const calls=[];
  const reader=createCreatorLiveReader({now:f.ports.now,fetchImpl:async(url)=>{
    const u=new URL(url); calls.push(u);
    if(u.hostname==='id.twitch.tv')return Response.json({access_token:'app-token',expires_in:3600,token_type:'bearer'});
    assert.equal(u.pathname,'/helix/streams');assert.equal(u.searchParams.get('user_id'),CHANNEL);
    return Response.json({data:[{user_id:CHANNEL,type:'live',viewer_count:0,game_id:'494131',game_name:'Little Nightmares'}]});
  }});
  const scopes=[];
  await f.activate([mkTimer({id:'matching',gameIds:['99','494131'],priority:10}),mkTimer({id:'different',gameIds:['99']})]);
  f.move(BASE+MIN);
  await f.run({liveReader:async (env,site,broadcaster)=>{scopes.push([site,broadcaster]);return reader.read(env,site,broadcaster)}});
  assert.equal(f.sends.length,1);assert.equal(f.outbox().length,1);assert.equal(f.runs().find(r=>r.timer_id==='matching').status,'sent');
  assert.equal(f.runs().find(r=>r.timer_id==='different').reason,'game-mismatch');
  assert.deepEqual(scopes,[[SITE,CHANNEL],[SITE,CHANNEL],[SITE,CHANNEL]]);
  assert.equal(calls.length,2,'one token request and one Get Streams; no per-timer or recheck provider polls');
});

test('INT-011 category filtering never trusts stale, unknown, future, offline, absent or malformed game IDs',async t=>{
  const f=fixture(t);
  await f.activate([mkTimer({gameIds:['494131']})]);
  const cases=[
    [{state:'stale',streamGameId:'494131'},'game-unavailable'],
    [{state:'fresh',streamGameId:'494131'},'game-unavailable',-LIVE_FRESH_MS],
    [{state:'fresh',streamGameId:'494131'},'game-unavailable',1],
    [{state:'fresh',streamStatus:'not_listed',streamGameId:'494131'},'game-unavailable'],
    [{state:'fresh',streamGameId:undefined,streamCategory:'Little Nightmares'},'game-unavailable'],
    [{state:'fresh',streamGameId:494131},'game-unavailable'],
    [{state:'fresh',streamGameId:'0494131'},'game-unavailable'],
    [{state:'fresh',streamGameId:'99'},'game-mismatch'],
  ];
  for(let i=0;i<cases.length;i++){
    const now=BASE+(i+1)*MIN, [changes,reason,offset=0]=cases[i]; f.move(now);
    await f.run({liveReader:async()=>({state:'fresh',streamStatus:'live',observedAt:new Date(now+offset).toISOString(),viewerCount:5,...changes})});
    assert.equal(f.runs().at(-1).reason,reason,JSON.stringify(changes));
  }
  assert.equal(f.grants.length,0); assert.equal(f.outbox().length,0);assert.equal(f.sends.length,0);
  // Contradictory offline configuration must fail closed even if stored by
  // bypassing the activation validator; no provider observation needed.
  await f.activate([mkTimer({livePolicy:'offline-only',gameIds:['494131']})],2,BASE+cases.length*MIN);
  f.move(BASE+(cases.length+1)*MIN);
  await f.run({liveReader:async()=>{assert.fail('offline game conflict must not poll')}});
  assert.equal(f.runs().at(-1).reason,'game-offline-conflict');
});

test('INT-011 newer verified category or stream transitions invalidate cached evidence before send; other tenant and channel events do not',async t=>{
  const f=fixture(t);
  await f.activate([mkTimer({gameIds:['494131']})]);
  let now=BASE+MIN;
  const gameRead=async()=>({state:'fresh',streamStatus:'live',observedAt:new Date(now-2000).toISOString(),viewerCount:5,streamGameId:'494131'});
  const insert=(site,id,type,channel,json,occurredAt=now-1000)=>f.db.prepare('INSERT INTO twitch_eventsub_events VALUES(?,?,?,?,?,?,?,?)')
    .run(site,id,type,channel,new Date(occurredAt).toISOString(),new Date(now-1000).toISOString(),now+MIN,JSON.stringify(json));
  f.move(now);
  await f.run({liveReader:gameRead,channelGrant:async(...a)=>{insert(SITE,'update','channel.update',CHANNEL,{category_id:'99'});return f.ports.channelGrant(...a);}});
  assert.equal(f.runs().at(-1).status,'cancelled');assert.equal(f.runs().at(-1).reason,'game-unavailable');
  assert.equal(f.sends.length,0); assert.equal(f.state().rotation_json,null);
  now+=MIN;f.move(now);
  await f.run({liveReader:gameRead,channelGrant:async(...a)=>{insert(SITE,'offline','stream.offline',CHANNEL,{});return f.ports.channelGrant(...a);}});
  assert.equal(f.runs().at(-1).status,'cancelled');assert.equal(f.runs().at(-1).reason,'game-unavailable');
  assert.equal(f.sends.length,0);
  now+=MIN;f.move(now);
  insert('other','other-update','channel.update',CHANNEL,{category_id:'99'});
  insert(SITE,'wrong-channel','stream.offline','999',{});
  insert(SITE,'same-category','channel.update',CHANNEL,{category_id:'494131'});
  insert(SITE,'older-update','channel.update',CHANNEL,{category_id:'99'},now-3000);
  await f.run({liveReader:gameRead});
  assert.equal(f.sends.length,1);assert.equal(f.runs().at(-1).status,'sent');
});

test('INT-011 fresher mismatching category and expired evidence at final D1 gate never send or advance rotation',async t=>{
  const f=fixture(t);await f.activate([mkTimer({gameIds:['494131']})]);
  let now=BASE+MIN;f.move(now);
  let reads=0;
  await f.run({liveReader:async()=>({state:'fresh',streamStatus:'live',observedAt:new Date(now).toISOString(),viewerCount:5,streamGameId:++reads===1?'494131':'99'})});
  assert.equal(f.runs().at(-1).status,'cancelled');assert.equal(f.runs().at(-1).reason,'game-mismatch');
  assert.equal(f.sends.length,0);assert.equal(f.state().rotation_json,null);
  now+=MIN;f.move(now);
  const original=f.env.DB.prepare;
  f.env.DB.prepare=(sql)=>{
    const stmt=original(sql);
    if(sql.includes('FROM chatbot_timer_state st JOIN chatbot_outbox')){
      const first=stmt.first;
      stmt.first=async()=>{const result=await first.call(stmt); f.move(now+2000);return result};
    }
    return stmt;
  };
  await f.run({liveReader:async()=>({state:'fresh',streamStatus:'live',observedAt:new Date(now-LIVE_FRESH_MS+1000).toISOString(),viewerCount:5,streamGameId:'494131'})});
  assert.equal(f.runs().at(-1).status,'cancelled');assert.equal(f.runs().at(-1).reason,'game-unavailable');
  assert.equal(f.sends.length,0);assert.equal(f.state().rotation_json,null);
  // A signed conflicting event arriving only after the final recheck must
  // also be seen by the existing D1 readiness SELECT, without another poll.
  now+=MIN;f.move(now);
  f.env.DB.prepare=(sql)=>{
    const stmt=original(sql);
    if(sql.includes('FROM chatbot_timer_state st JOIN chatbot_outbox')){
      const first=stmt.first;
      stmt.first=async()=>{
        f.db.prepare('INSERT INTO twitch_eventsub_events VALUES(?,?,?,?,?,?,?,?)')
          .run(SITE,'late-category','channel.update',CHANNEL,new Date(now).toISOString(),new Date(now).toISOString(),now+MIN,'{"category_id":"99"}');
        return first.call(stmt);
      };
    }
    return stmt;
  };
  await f.run({liveReader:async()=>({state:'fresh',streamStatus:'live',observedAt:new Date(now-1000).toISOString(),viewerCount:5,streamGameId:'494131'})});
  assert.equal(f.runs().at(-1).status,'cancelled');assert.equal(f.runs().at(-1).reason,'game-unavailable');
  assert.equal(f.sends.length,0);assert.equal(f.state().rotation_json,null);
});

test('CB03 runtime quiet hours, stale occurrence, unsupported action, unavailable game and deadline never send', async t => {
  const f=fixture(t); await f.activate([
    mkTimer({id:'quiet',quietHours:{startMinute:9*60,endMinute:10*60},priority:100}),
    mkTimer({id:'stale',maxLatenessSeconds:0,priority:99}),
    mkTimer({id:'game',gameIds:['99'],priority:98}),
    mkTimer({id:'unsupported',rotation:{mode:'sequential',items:[{id:'action',kind:'action',value:'send'}]},priority:97}),
  ]);
  f.move(BASE+MIN+1000); assert.equal((await f.run()).remaining,true);
  assert.deepEqual(Object.fromEntries(f.runs().map(r=>[r.timer_id,r.reason])), {game:'game-unavailable',quiet:'quiet-hours',stale:'stale-occurrence'});
  await f.run(); assert.equal(f.runs().find(r=>r.timer_id==='unsupported').reason,'unsupported-message-kind');
  assert.equal(f.sends.length,0); assert.equal(f.grants.length,0);
  await f.activate([mkTimer()],2,BASE+MIN+1000); f.move(BASE+2*MIN);
  await f.run({ appToken: async() => { f.move(BASE+2*MIN+21_000); return 'app'; } });
  assert.equal(f.runs().find(r=>r.timer_id==='welcome').reason,'deadline'); assert.equal(f.sends.length,0);
});

test('CB03 runtime chat activity requires local verified, unique incoming events for active subscription and minimum contributors', async t => {
  const f=fixture(t);
  assert.equal(await f.record(f.evt('before')),false);
  await f.activate([mkTimer({activity:{windowSeconds:300,minMessages:3,minContributors:2}})]);
  f.move(BASE+MIN);
  assert.equal(await f.record(f.evt('one','104')),true);
  assert.equal(await f.record(f.evt('one','104')),false);
  assert.equal(await f.record(f.evt('two','104')),true);
  assert.equal(await f.record(f.evt('three','104')),true);
  assert.equal(await f.record(f.evt('own',BOT)),false);
  assert.equal(await f.record(f.evt('shared','105',{sourceChannelId:'999'})),false);
  assert.equal(await f.record(f.evt('unverified','105',{verified:false})),false);
  assert.equal(await f.record(f.evt('stale','105',{occurredAtMs:BASE-1})),false);
  assert.equal(await f.record(f.evt('bad-sub','105'),{...sub,subscription_id:'other-sub'}),false);
  await f.run(); assert.equal(f.runs()[0].reason,'insufficient-contributors');
  f.move(BASE+2*MIN); assert.equal(await f.record(f.evt('four','105')),true);
  await f.run(); assert.equal(f.sends.length,1);
  assert.equal(f.db.prepare('SELECT count(*) n FROM chatbot_activity').get().n,4);
  const contents=JSON.stringify(f.db.prepare('SELECT * FROM chatbot_activity').all()); assert.ok(!contents.includes('secret text')); assert.ok(!contents.includes('secret name'));
  f.move(BASE+8*MIN); await f.run(); assert.equal(f.runs()[2].reason,'insufficient-messages');
});

test('CB03 runtime canonical site only, scheduled activity can be retired and retention resolves abandoned reservations without retry', async t => {
  const f=fixture(t); f.identity('other','200','201');
  await f.activate([mkTimer()],1,BASE,{siteId:'other',channelId:'200',botUserId:'201'});
  await f.activate([mkTimer()],1,BASE);
  f.move(BASE+MIN); await f.run(); assert.equal(f.sends.length,1); assert.equal(f.runs().every(r=>r.site_id===SITE),true);
  f.db.prepare('UPDATE chatbot_outbox SET status=\'reserved\'').run();
  f.db.prepare('UPDATE chatbot_timer_runs SET status=\'reserved\'').run();
  await purgeChatbotTimerData(f.env,BASE+4*MIN);
  assert.equal(f.runs()[0].status,'uncertain'); assert.equal(f.outbox()[0].status,'uncertain');
  await purgeChatbotTimerData(f.env,BASE+8*86_400_000); assert.equal(f.runs().length,0);
  await f.activate([],2,BASE+8*86_400_000); assert.equal(f.state(),undefined); assert.ok(f.state('welcome','other'));
});

test('CB03 same-revision pause/reactivation invalidates older in-flight reservations', async t => {
  const f=fixture(t); await f.activate([mkTimer()]); f.move(BASE+MIN);
  await f.run({ channelGrant: async(...a) => {
    f.db.prepare('UPDATE chatbot_configs SET paused=1,updated_at=? WHERE site_id=?').run(BASE+MIN+1,SITE);
    f.move(BASE+MIN+2); await f.activate([mkTimer()],1,BASE+MIN+2);
    return f.ports.channelGrant(...a);
  } });
  assert.equal(f.runs()[0].status,'cancelled'); assert.equal(f.sends.length,0);
  assert.equal(f.state().next_due_at,BASE+2*MIN); assert.equal(f.state().last_processed_at,BASE+MIN);
});

test('CB03 timer final gate refuses newly applied global rate throttle', async t => {
  const f=fixture(t); await f.activate([mkTimer()]); f.move(BASE+MIN);
  await f.run({ appToken: async() => {
    f.db.prepare('INSERT INTO chatbot_rate_limits VALUES(?,?)').run(SITE,BASE+5*MIN);
    return 'token';
  } });
  assert.equal(f.runs()[0].status,'cancelled'); assert.equal(f.runs()[0].reason,'rate-limited'); assert.equal(f.sends.length,0);
});

test('INT-011 shared timer spacing atomically excludes competing timers and preserves priority/rotation', async t => {
  const f=fixture(t);
  await f.activate([mkTimer({id:'alpha',priority:10}),mkTimer({id:'beta'})]);
  f.move(BASE+MIN);
  const results=await Promise.all([f.run(),f.run(),f.run()]);
  assert.equal(results.reduce((n,r)=>n+r.sent,0),1);
  assert.equal(f.outbox().length,1);
  assert.equal(f.sends.length,1);
  assert.equal(f.runs().find(r=>r.timer_id==='alpha').status,'sent');
  assert.equal(f.runs().find(r=>r.timer_id==='beta').reason,'shared-timer-spacing');
  assert.equal(f.state('beta').rotation_json,null);
  assert.equal(f.state('beta').lease_token,null);
  assert.equal(f.grants.length,1);
});

test('INT-011 spacing survives timer replacement and uncertain effect; exact durable boundary allows a new timer',async t=>{
  const f=fixture(t);await f.activate([mkTimer({id:'first'})]);
  const start=BASE+MIN;
  f.move(start);
  // Worst-case previous initiation near its 20s deadline.
  await f.run({appToken:async()=>{f.move(start+19_999);return 'app';},send:async()=>{throw Error('response lost');}});
  assert.equal(f.runs()[0].status,'uncertain');
  await f.activate([mkTimer({id:'second',schedule:{kind:'interval',anchorAt:start+20_000,intervalSeconds:60}})],2,start+19_999);
  f.move(start+49_999);await f.run();
  assert.equal(f.runs().find(r=>r.timer_id==='second').reason,'shared-timer-spacing');
  assert.equal(f.grants.length,1);
  // A new timer's due time at the exact 50s reservation boundary is allowed.
  await f.activate([mkTimer({id:'third',schedule:{kind:'interval',anchorAt:start+50_000,intervalSeconds:60}})],3,start+49_999);
  f.move(start+50_000);assert.equal((await f.run()).sent,1);
  assert.equal(f.sends.length,1);assert.equal(f.outbox().length,2);
});

test('INT-011 outstanding timer blocks overlap even after ordinary spacing; stale reservation cannot block forever',async t=>{
  const f=fixture(t);await f.activate([mkTimer()]);
  f.db.prepare('INSERT INTO chatbot_outbox VALUES(?,?,?,?,?,?,?)').run(SITE,'timer:other:'+BASE,1,'!timer:other',BOT,BASE,'reserved');
  // Unrelated site and normal viewer messages must not consume timer spacing.
  f.db.prepare('INSERT INTO chatbot_outbox VALUES(?,?,?,?,?,?,?)').run('other','timer:other:'+(BASE+2*MIN),1,'!timer:other',BOT,BASE+2*MIN,'reserved');
  f.db.prepare('INSERT INTO chatbot_outbox VALUES(?,?,?,?,?,?,?)').run(SITE,'viewer-message',1,'hello','104',BASE+3*MIN,'reserved');
  f.move(BASE+MIN);await f.run();
  assert.equal(f.runs()[0].reason,'shared-timer-spacing');
  f.move(BASE+3*MIN);assert.equal((await f.run()).sent,1);
  assert.equal(f.sends.length,1);
});

test('private scheduled timer callback/channel connection drift and managed-mode exclusion fail closed without lifting canonical gate',async t=>{
 const f=fixture(t);await f.activate([mkTimer()]);f.move(BASE+MIN);
 f.db.exec("CREATE TABLE twitch_managed_bot_registrations(site_id TEXT PRIMARY KEY,state TEXT);INSERT INTO twitch_managed_bot_registrations VALUES('other','verified')");
 f.env.TWITCH_MANAGED_BOT_SCHEMA_READY='enabled';
 const result=await f.run({channelGrant:async(_env,...args)=>{f.grants.push(args);f.db.prepare('UPDATE site_twitch_connections SET id=? WHERE site_id=?').run('replacement-channel',SITE);return {broadcasterScopes:['channel:bot'],botIsModerator:false};}});
 assert.equal(result.sent,0);assert.equal(f.grants.length,1);assert.equal(f.sends.length,0);assert.equal(f.outbox()[0].status,'cancelled');
 f.db.exec("INSERT INTO twitch_managed_bot_registrations VALUES('site-default','uncertain')");f.move(BASE+2*MIN);
 assert.equal((await f.run()).considered,0);assert.equal(f.grants.length,1);assert.equal(f.sends.length,0);
});

test('private timer activity does not survive reactivation/revision or changed subscription callback',async t=>{
 const f=fixture(t),active=mkTimer({activity:{windowSeconds:120,minMessages:1,minContributors:1}});
 await f.activate([active]);f.move(BASE+1000);
 assert.equal(await f.record(f.evt('old','104')),true);
 assert.equal(await f.record(f.evt('foreign-callback','105'),{...sub,callback:'https://other.test/api/integrations/twitch/chatbot/webhook'}),false);
 f.move(BASE+2000);await f.activate([active],2,BASE+2000);f.move(BASE+MIN);
 const result=await f.run();assert.equal(result.sent,0);assert.equal(f.sends.length,0);assert.ok(f.runs().every(row=>row.status==='skipped'));
 assert.equal(f.runs()[0].reason,'insufficient-messages');
 f.move(BASE+MIN+1000);assert.equal(await f.record(f.evt('fresh','104')),true);f.move(BASE+2*MIN);
 assert.equal((await f.run()).sent,1);assert.equal(f.sends.length,1);
});

test('INT-011 private exact title only uses lossless same-site Get Streams and rejects stale/malformed/mismatched samples before grants',async t=>{
 const f=fixture(t),title=' Őszi Kaland 🎮 ';f.env.TWITCH_CLIENT_SECRET='secret';let now=BASE+MIN;
 await f.activate([mkTimer({titleEquals:title})]);
 for(const [changes,reason,offset] of [
  [{state:'stale',streamTitleExact:title},'title-unavailable',0],[{streamTitleExact:title},'title-unavailable',-LIVE_FRESH_MS],[{streamTitleExact:title},'title-unavailable',1],
  [{streamTitle:title},'title-unavailable',0],[{streamTitleExact:title,streamStatus:'not_listed'},'title-unavailable',0],[{streamTitleExact:41},'title-unavailable',0],[{streamTitleExact:title.trim()},'title-mismatch',0],[{streamTitleExact:title.toLowerCase()},'title-mismatch',0]
 ]){
  f.move(now);await f.run({liveReader:async()=>({state:'fresh',streamStatus:'live',observedAt:new Date(now+offset).toISOString(),viewerCount:5,...changes})});
  assert.equal(f.runs().at(-1).reason,reason);now+=MIN;
 }
 assert.equal(f.sends.length,0);assert.equal(f.grants.length,0);assert.equal(f.outbox().length,0);
 const calls=[],reader=createCreatorLiveReader({now:f.ports.now,fetchImpl:async(url)=>{
  const u=new URL(url);calls.push(u.pathname);if(u.hostname==='id.twitch.tv')return Response.json({access_token:'app-token',expires_in:3600,token_type:'bearer'});
  assert.equal(u.searchParams.get('user_id'),CHANNEL);return Response.json({data:[{user_id:CHANNEL,type:'live',viewer_count:1,title}]});
 }});
 f.move(now);await f.run({liveReader:reader.read});assert.equal(f.sends.length,1);assert.deepEqual(calls,['/oauth2/token','/helix/streams']);assert.equal(f.runs().at(-1).status,'sent');
});

test('INT-011 private exact title fences delayed and malformed signed title events at final SQL, excludes neighboring tenant/channel events',async t=>{
 const f=fixture(t),title='Exact title';await f.activate([mkTimer({titleEquals:title})]);let now=BASE+MIN;
 const read=async()=>({state:'fresh',streamStatus:'live',observedAt:new Date(now-1000).toISOString(),viewerCount:1,streamTitleExact:title});
 const insert=(site,id,type,channel,json,occurredAt=now-3000,receivedAt=now)=>f.db.prepare('INSERT INTO twitch_eventsub_events VALUES(?,?,?,?,?,?,?,?)').run(site,id,type,channel,new Date(occurredAt).toISOString(),new Date(receivedAt).toISOString(),now+MIN,JSON.stringify(json));
 const original=f.env.DB.prepare;
 for(const [id,payload,when] of [['changed',{title:'Different'},now-3000],['missing',{},now+MIN],['future',{title:'Different'},now+3*MIN]]){
  f.move(now);f.env.DB.prepare=sql=>{const stmt=original(sql);if(sql.includes('FROM chatbot_timer_state st JOIN chatbot_outbox')){const first=stmt.first;stmt.first=async()=>{insert(SITE,id,'channel.update',CHANNEL,payload,when);return first.call(stmt);};}return stmt;};
  await f.run({liveReader:read});assert.equal(f.runs().at(-1).status,'cancelled');assert.equal(f.runs().at(-1).reason,'title-unavailable');assert.equal(f.state().rotation_json,null);now+=MIN;
 }
 f.env.DB.prepare=original;f.move(now);insert('other','foreign','channel.update',CHANNEL,{title:'Mismatch'},now);insert(SITE,'wrong-channel','stream.offline','999',{},now);insert(SITE,'same-title','channel.update',CHANNEL,{title},now);
 await f.run({liveReader:read});assert.equal(f.sends.length,1);assert.equal(f.runs().at(-1).status,'sent');
});
