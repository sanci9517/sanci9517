import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeChatbotTimer,
  resolveChatbotLocalMinute,
  latestChatbotTimerOccurrence,
  nextChatbotTimerOccurrence,
  decideChatbotTimerRun,
  selectChatbotTimerMessage,
  resolveChatbotTimerMessage,
  validateChatbotTimerRuntimeReferences,
} from '../src/core/chatbot-timers.ts';
import { compileChatbotConfig } from '../src/core/chatbot-commands.ts';

const utc = Date.parse;
const anchor = utc('2026-12-06T08:00:00Z');
const config = (override = {}) => ({
  id: 'my-timer', revision: 1, enabled: true, timezone: 'Europe/Budapest',
  schedule: { kind: 'interval', anchorAt: anchor, intervalSeconds: 300 },
  rotation: { mode: 'sequential', items: [{ id: 'a', kind: 'text', value: 'Szia!' }] },
  ...override,
});
function timer(override = {}) {
  const result = normalizeChatbotTimer(config(override));
  assert.ok(result);
  return result;
}
const context = (override = {}) => ({
  now: anchor + 31 * 60_000, activeRevision: 1, killSwitch: false, channelId: '12345', liveState: 'live', remainingMessages: 1,
  ...override,
});
const decision = (override, ctx = {}) => decideChatbotTimerRun(timer(override), context(ctx));
const skip = (reason, override = {}, ctx = {}) => {
  const d = decision(override, ctx);
  assert.equal(d.decision, 'skip');
  assert.equal(d.reason, reason);
  return d;
};

test('INT-011 timer reference validation matches exact compiled IDs and revision/channel, not triggers or aliases', () => {
  const commandId='x'.repeat(128);
  const commands=compileChatbotConfig({siteId:'site-default',platform:'twitch',channelId:'12345',botUserId:'12346',
    revision:1,enabled:true,prefix:'!',commands:[{id:commandId,trigger:'hello',aliases:['hi'],template:' Szia! ',globalCooldownSeconds:37}]});
  assert.equal(commands.ok,true);
  const ref = (value, changes={}) => timer({rotation:{mode:'sequential',items:[{id:'ref',kind:'command',value}]},...changes});
  const valid=ref(commandId);
  assert.deepEqual(validateChatbotTimerRuntimeReferences([valid],commands.config),{ok:true});
  assert.deepEqual(resolveChatbotTimerMessage(valid,valid.rotation.items[0],commands.config),{ok:true,message:'Szia!',commandId,globalCooldownSeconds:37});
  const typed=compileChatbotConfig({...commands.config,commands:commands.config.commands.map(c=>({...c,argumentPolicy:{fields:[]}}))});
  assert.ok(typed.ok);
  assert.deepEqual(resolveChatbotTimerMessage(valid,valid.rotation.items[0],typed.config),{ok:false,reason:'command-argument-policy'});

  for(const name of ['hello','hi']) {
    assert.deepEqual(validateChatbotTimerRuntimeReferences([ref(name)],commands.config),{ok:false,timerId:'my-timer',itemId:'ref',reason:'command-not-found'});
  }
  assert.deepEqual(validateChatbotTimerRuntimeReferences([ref(commandId,{revision:2})],commands.config),
    {ok:false,timerId:'my-timer',itemId:'ref',reason:'command-config-mismatch'});
  assert.deepEqual(validateChatbotTimerRuntimeReferences([ref(commandId,{channelId:'99999'})],commands.config),
    {ok:false,timerId:'my-timer',itemId:'ref',reason:'command-config-mismatch'});
  assert.deepEqual(validateChatbotTimerRuntimeReferences([ref('never', {enabled:false})],commands.config),{ok:true});
  assert.deepEqual(validateChatbotTimerRuntimeReferences([ref(commandId,{gameIds:['494131'],livePolicy:'offline-only'})],commands.config),
    {ok:false,timerId:'my-timer',itemId:'ref',reason:'game-offline-conflict'});
  assert.deepEqual(validateChatbotTimerRuntimeReferences([ref(commandId,{gameIds:['494131'],livePolicy:'always'})],commands.config),{ok:true});
  assert.deepEqual(validateChatbotTimerRuntimeReferences([timer({rotation:{mode:'sequential',items:[{id:'ref',kind:'action',value:'timeout'}]}})],commands.config),
    {ok:false,timerId:'my-timer',itemId:'ref',reason:'unsupported-message-kind'});
  assert.deepEqual(validateChatbotTimerRuntimeReferences([timer({rotation:{mode:'sequential',items:[{id:'ref',kind:'text',value:' /ban victim'}]}})],commands.config),
    {ok:false,timerId:'my-timer',itemId:'ref',reason:'unsupported-message-text'});
});

test('CB-03 timer normalizer is strict, immutable, bounded, and roundtrippable', () => {
  const raw = config({ rotation: { mode: 'weighted', items: [{ id: 'a', kind: 'text', value: '  Szo\u0301!  ', weight: 4 }, { id: 'b', kind: 'command', value: 'welcome-v1' }, { id: 'c', kind: 'action', value: 'action-3' }] } });
  const snapshot = structuredClone(raw);
  const t = normalizeChatbotTimer(raw);
  assert.ok(t);
  assert.deepEqual(normalizeChatbotTimer(t), t);
  assert.deepEqual(raw, snapshot);
  assert.equal(t.rotation.items[0].value, 'Szó!');
  assert.equal(t.rotation.items[1].weight, 1);
  assert.equal(t.startAt, null);
  assert.equal(t.livePolicy, 'always');
  assert.equal(t.maxLatenessSeconds, 180);
  assert.equal(t.cooldownSeconds, 0);
  assert.deepEqual(t.gameIds, []);
  for (const bad of [
    { enabled: 'true' }, { id: 'a b' }, { revision: 0 }, { timezone: '+01:00' }, { timezone: 'No/Zone' }, { siteId: 'tenant-2' },
    { nextDueAt: anchor }, { channelId: '01' }, { gameIds: ['2', '2'] }, { gameIds: [null] },
    { schedule: { kind: 'interval', anchorAt: anchor, intervalSeconds: 59 } },
    { schedule: { kind: 'interval', anchorAt: anchor, intervalSeconds: 604801 } },
    { schedule: { kind: 'interval', anchorAt: anchor - 0.1, intervalSeconds: 300 } },
    { schedule: { kind: 'weekly', weekdays: [1, 1], minuteOfDay: 0 } },
    { schedule: { kind: 'weekly', weekdays: [7], minuteOfDay: 0 } },
    { schedule: { kind: 'weekly', weekdays: [], minuteOfDay: 0 } },
    { schedule: { kind: 'weekly', weekdays: [0], minuteOfDay: 1440 } },
    { schedule: { kind: 'once', localDate: '2026-02-29', minuteOfDay: 0 } },
    { schedule: { kind: 'once', localDate: '2026-1-2', minuteOfDay: 0 } },
    { startAt: anchor, endAt: anchor }, { quietHours: { startMinute: 100, endMinute: 100 } },
    { activity: { windowSeconds: 59, minMessages: 1, minContributors: 1 } }, { activity: { windowSeconds: 300, minMessages: -1, minContributors: 1 } },
    { cooldownSeconds: 604801 }, { maxLatenessSeconds: 3601 }, { priority: 101 },
    { rotation: { mode: 'sequential', items: [] } },
    { rotation: { mode: 'sequential', items: [{ id: 'a', kind: 'text', value: 'a\nb' }] } },
    { rotation: { mode: 'sequential', items: [{ id: 'a', kind: 'text', value: 'a'.repeat(501) }] } },
    { rotation: { mode: 'sequential', items: [{ id: 'a', kind: 'command', value: 'https://x' }] } },
    { rotation: { mode: 'random', items: [{ id: 'a', kind: 'text', value: 'a', weight: 2 }] } },
    { rotation: { mode: 'weighted', items: [{ id: 'a', kind: 'text', value: 'a', weight: 0 }] } },
    { rotation: { mode: 'random', items: [{ id: 'a', kind: 'text', value: 'a' }, { id: 'a', kind: 'text', value: 'b' }] } },
  ]) assert.equal(normalizeChatbotTimer(config(bad)), null, JSON.stringify(bad));
});

test('CB-03 local timezone resolution skips gaps and chooses earlier fold once', () => {
  assert.equal(resolveChatbotLocalMinute('2026-03-29', 150, 'Europe/Budapest'), null);
  assert.equal(resolveChatbotLocalMinute('2026-10-25', 150, 'Europe/Budapest'), utc('2026-10-25T00:30:00Z'));
  assert.equal(resolveChatbotLocalMinute('2026-12-06', 0, 'Europe/Budapest'), utc('2026-12-05T23:00:00Z'));
  assert.equal(resolveChatbotLocalMinute('2026-12-06', 1439, 'Asia/Kathmandu'), utc('2026-12-06T18:14:00Z'));
  assert.equal(resolveChatbotLocalMinute('2026-10-04', 135, 'Australia/Lord_Howe'), null);
  assert.equal(resolveChatbotLocalMinute('2026-04-05', 105, 'Australia/Lord_Howe'), utc('2026-04-04T14:45:00Z'));
  assert.equal(resolveChatbotLocalMinute('2011-12-30', 720, 'Pacific/Apia'), null);
  assert.equal(resolveChatbotLocalMinute('2026-02-29', 90, 'UTC'), null);
});

test('CB-03 weekly schedules do not guarantee an occurrence in DST gap/fold', () => {
  const t = timer({ schedule: { kind: 'weekly', weekdays: [0], minuteOfDay: 150 } });
  assert.equal(nextChatbotTimerOccurrence(t, utc('2026-03-28T15:00:00Z')).scheduledAt, utc('2026-04-05T00:30:00Z'));
  assert.equal(latestChatbotTimerOccurrence(t, utc('2026-03-29T04:00:00Z')).scheduledAt, utc('2026-03-22T01:30:00Z'));
  const fold = nextChatbotTimerOccurrence(t, utc('2026-10-25T00:00:00Z'));
  assert.equal(fold.scheduledAt, utc('2026-10-25T00:30:00Z'));
  assert.equal(nextChatbotTimerOccurrence(t, fold.scheduledAt).scheduledAt, utc('2026-11-01T01:30:00Z'));
  assert.deepEqual(latestChatbotTimerOccurrence(t, utc('2026-10-25T01:30:00Z')), fold);
  assert.equal(latestChatbotTimerOccurrence(t, utc('2026-10-25T01:29:00Z')).occurrenceKey, fold.occurrenceKey);
});

test('CB-03 explicit local calendar date is evaluated only once; nonexistent date time stays skipped', () => {
  const gap = timer({ schedule: { kind: 'once', localDate: '2026-03-29', minuteOfDay: 150 } });
  assert.equal(nextChatbotTimerOccurrence(gap, utc('2026-03-28T00:00:00Z')), null);
  assert.equal(latestChatbotTimerOccurrence(gap, utc('2026-03-30T00:00:00Z')), null);
  const fold = timer({ schedule: { kind: 'once', localDate: '2026-10-25', minuteOfDay: 150 } });
  const first = nextChatbotTimerOccurrence(fold, utc('2026-10-24T00:00:00Z'));
  assert.equal(first.scheduledAt, utc('2026-10-25T00:30:00Z'));
  assert.equal(nextChatbotTimerOccurrence(fold, first.scheduledAt), null);
  assert.deepEqual(latestChatbotTimerOccurrence(fold, utc('2026-10-25T01:30:00Z')), first);
});

test('CB-03 intervals return inclusive latest and exclusive next, with configured start/end bounds', () => {
  const t = timer({ startAt: anchor + 5 * 60_000, endAt: anchor + 35 * 60_000 });
  assert.equal(latestChatbotTimerOccurrence(t, anchor), null);
  assert.equal(nextChatbotTimerOccurrence(t, anchor - 1).scheduledAt, anchor + 5 * 60_000);
  assert.equal(nextChatbotTimerOccurrence(t, anchor + 5 * 60_000).scheduledAt, anchor + 10 * 60_000);
  assert.equal(latestChatbotTimerOccurrence(t, anchor + 5 * 60_000).scheduledAt, anchor + 5 * 60_000);
  assert.equal(nextChatbotTimerOccurrence(t, context().now), null);
  assert.equal(latestChatbotTimerOccurrence(t, anchor + 90 * 60_000).scheduledAt, anchor + 30 * 60_000);
  const key = latestChatbotTimerOccurrence(t, context().now).occurrenceKey;
  assert.equal(latestChatbotTimerOccurrence({ ...t, revision: 2 }, context().now).occurrenceKey, key);
});

test('CB-03 pure decision processes latest occurrence only and reports diagnostics', () => {
  const d = decision({ priority: 80 });
  assert.equal(d.decision, 'run');
  assert.equal(d.occurrence.scheduledAt, anchor + 30 * 60_000);
  assert.equal(d.nextDueAt, anchor + 35 * 60_000);
  assert.equal(d.latenessSeconds, 60);
  assert.equal(d.priority, 80);
  assert.equal(d.message.value, 'Szia!');
  assert.deepEqual(d.nextRotationState, { revision: 1, lastId: 'a', usedIds: [] });
  assert.equal(decision({ maxLatenessSeconds: 60 }).decision, 'run');
  skip('stale-occurrence', { maxLatenessSeconds: 59 });
  skip('stale-occurrence', { maxLatenessSeconds: 60 }, { now: context().now + 1 });
  skip('already-processed', {}, { lastProcessedScheduledAt: d.occurrence.scheduledAt });
  skip('already-processed', {}, { lastSuccessAt: context().now });
  skip('not-due', {}, { now: anchor - 1 });
  skip('before-start', { startAt: anchor + 35 * 60_000 });
  skip('ended', { endAt: context().now });
  skip('disabled', { enabled: false });
  skip('paused', {}, { killSwitch: true });
  skip('paused', {}, { killSwitch: undefined });
  skip('revision-mismatch', {}, { activeRevision: 2 });
  skip('channel-mismatch', { channelId: '6789' });
  skip('channel-mismatch', {}, { channelId: '' });
  skip('invalid-context', {}, { now: NaN });
});

test('CB-03 configured live state, game and local quiet hours fail closed', () => {
  skip('live-required', { livePolicy: 'live-only' }, { liveState: 'unknown' });
  skip('offline-required', { livePolicy: 'offline-only' }, { liveState: 'live' });
  assert.equal(decision({ livePolicy: 'offline-only' }, { liveState: 'offline' }).decision, 'run');
  skip('game-unavailable', { gameIds: ['123'] }, { gameId: null });
  skip('game-unavailable', { gameIds: ['123'] }, { gameId: '123', liveState: 'unknown' });
  skip('game-unavailable', { gameIds: ['123'] }, { gameId: '123', liveState: 'offline' });
  skip('game-offline-conflict', { gameIds: ['123'], livePolicy: 'offline-only' }, { gameId: '123', liveState: 'offline' });
  skip('game-mismatch', { gameIds: ['123'] }, { gameId: '456' });
  assert.equal(decision({ gameIds: ['123'] }, { gameId: '123' }).decision, 'run');
  const night = utc('2026-12-06T22:30:00Z'); // 23:30 Budapest
  const overnight = { schedule: { kind: 'interval', anchorAt: night, intervalSeconds: 300 }, quietHours: { startMinute: 22 * 60, endMinute: 7 * 60 } };
  skip('quiet-hours', overnight, { now: night });
  skip('quiet-hours', overnight, { now: utc('2026-12-07T05:55:00Z') });
  assert.equal(decision(overnight, { now: utc('2026-12-07T06:00:00Z') }).decision, 'run');
  const atQuietEdge = utc('2026-12-07T05:59:00Z');
  const delayed = { ...overnight, schedule: { kind: 'interval', anchorAt: atQuietEdge, intervalSeconds: 300 } };
  // Even if execution is delayed until quiet hours end, do not replay due messages from the quiet period.
  skip('quiet-hours', delayed, { now: atQuietEdge + 60_000 });
  skip('quiet-hours', { quietHours: { startMinute: 9 * 60, endMinute: 10 * 60 } });
});

test('CB-03 activity snapshot requires correct window, freshness and distinct contributors', () => {
  const a = { activity: { windowSeconds: 300, minMessages: 10, minContributors: 5 } };
  const activity = { observedAt: context().now, windowSeconds: 300, messageCount: 10, distinctContributors: 5 };
  assert.equal(decision(a, { activity }).decision, 'run');
  skip('activity-unavailable', a);
  skip('activity-unavailable', a, { activity: { ...activity, observedAt: activity.observedAt - 60_001 } });
  skip('activity-unavailable', a, { activity: { ...activity, observedAt: activity.observedAt + 1 } });
  skip('activity-unavailable', a, { activity: { ...activity, windowSeconds: 60 } });
  skip('activity-unavailable', a, { activity: { ...activity, distinctContributors: 11 } });
  skip('insufficient-messages', a, { activity: { ...activity, messageCount: 9 } });
  skip('insufficient-contributors', a, { activity: { ...activity, distinctContributors: 4 } });
});

test('CB-03 decision enforces cooldown, provider rate gate and explicitly supplied shared budget', () => {
  skip('cooldown', { cooldownSeconds: 120 }, { lastSuccessAt: context().now - 119_000 });
  assert.equal(decision({ cooldownSeconds: 120 }, { lastSuccessAt: context().now - 120_000 }).decision, 'run');
  skip('invalid-context', {}, { lastSuccessAt: context().now + 1 });
  skip('rate-limited', {}, { rateLimitUntil: context().now + 1 });
  assert.equal(decision({}, { rateLimitUntil: context().now }).decision, 'run');
  skip('budget-unavailable', {}, { remainingMessages: undefined });
  skip('budget-unavailable', {}, { remainingMessages: -1 });
  skip('budget-exhausted', {}, { remainingMessages: 0 });
});

const items = ['a', 'b', 'c'].map(id => ({ id, kind: 'text', value: id }));
test('CB-03 rotation: sequential wraps and revision changes reset state', () => {
  const t = timer({ rotation: { mode: 'sequential', items } });
  let state;
  const values = [];
  for (let i = 0; i < 4; i++) {
    const result = selectChatbotTimerMessage(t, state);
    values.push(result.message.id);
    state = result.nextRotationState;
  }
  assert.deepEqual(values, ['a', 'b', 'c', 'a']);
  assert.equal(selectChatbotTimerMessage({ ...t, revision: 2 }, state).message.id, 'a');
  assert.equal(selectChatbotTimerMessage(t, { revision: 1, lastId: 'not-present', usedIds: [] }), null);
});

test('CB-03 rotation: random cycle has no repetitions, including boundary; requires supplied entropy', () => {
  const t = timer({ rotation: { mode: 'random', items } });
  let state;
  const values = [];
  for (const random of [0.99, 0.99, 0.99, 0, 0, 0, 0]) {
    const before = state ? structuredClone(state) : undefined;
    const result = selectChatbotTimerMessage(t, state, random);
    assert.deepEqual(state, before);
    values.push(result.message.id);
    state = result.nextRotationState;
  }
  assert.equal(new Set(values.slice(0, 3)).size, 3);
  assert.equal(new Set(values.slice(3, 6)).size, 3);
  assert.notEqual(values[2], values[3]);
  assert.notEqual(values[5], values[6]);
  assert.equal(selectChatbotTimerMessage(t, state, 1), null);
  assert.equal(selectChatbotTimerMessage(t, state, NaN), null);
  assert.equal(selectChatbotTimerMessage(t, state), null);
  skip('invalid-rotation', { rotation: { mode: 'random', items } });
});

test('CB-03 rotation: weighted boundaries deterministic and permit intentional repeat', () => {
  const t = timer({ rotation: { mode: 'weighted', items: items.map((item, index) => ({ ...item, weight: index + 1 })) } });
  const picks = [0, 1 / 6, 0.499, 0.5, 0.99].map(random => selectChatbotTimerMessage(t, undefined, random).message.id);
  assert.deepEqual(picks, ['a', 'b', 'b', 'c', 'c']);
  const first = selectChatbotTimerMessage(t, undefined, 0.99);
  assert.equal(selectChatbotTimerMessage(t, first.nextRotationState, 0.99).message.id, 'c');
});

test('INT-011 exact title policy preserves raw case, whitespace and Unicode; malformed/unknown/offline never matches',()=>{
 const raw=' Őszi kaland 🎮 ',t=timer({titleEquals:raw});
 assert.equal(t.titleEquals,raw);assert.deepEqual(normalizeChatbotTimer(t),t);assert.equal('titleEquals' in timer(),false);
 for(const value of [null,'','   ','x'.repeat(281),'\x00match','x\u202ey','x\ud800','a\n'])assert.equal(normalizeChatbotTimer(config({titleEquals:value})),null);
 assert.equal(normalizeChatbotTimer(config({tags:['test']})),null,'unsupported tags must not silently disappear');
 assert.equal(decision({titleEquals:raw},{titleExact:raw}).decision,'run');
 for(const titleExact of [raw.trim(),raw.toLowerCase(),raw.normalize('NFD'),'Őszi kaland 🎮'])skip('title-mismatch',{titleEquals:raw},{titleExact});
 for(const titleExact of [undefined,null,123,'\x00',raw+'\n'])skip('title-unavailable',{titleEquals:raw},{titleExact});
 for(const liveState of ['unknown','offline'])skip('title-unavailable',{titleEquals:raw},{liveState,titleExact:raw});
 skip('title-offline-conflict',{titleEquals:raw,livePolicy:'offline-only'},{liveState:'offline',titleExact:raw});
 const c=compileChatbotConfig({siteId:'site-default',platform:'twitch',channelId:'12345',botUserId:'12346',revision:1,enabled:true,prefix:'!',commands:[]});assert.ok(c.ok);
 assert.equal(validateChatbotTimerRuntimeReferences([t],c.config).ok,true);
 assert.deepEqual(validateChatbotTimerRuntimeReferences([timer({titleEquals:raw,livePolicy:'offline-only'})],c.config),{ok:false,timerId:'my-timer',itemId:'a',reason:'title-offline-conflict'});
});

test('portable v1 declines title-bound timers rather than silently dropping a sending condition',async()=>{
 const {createChatbotPortableBundle}=await import('../public/admin-chatbot-import.js');
 const {compileDraft,syntheticIdentity,emptyDraft}=await import('../src/core/chatbot-workspace.ts');
 const source=compileDraft({...emptyDraft,timers:[config({id:'secret-title',titleEquals:'Private raw title'}),config({id:'eligible'})]},syntheticIdentity('tenant-a'),1);assert.ok(source.ok);
 const original=structuredClone(source.draft),bundle=createChatbotPortableBundle(source.draft);assert.ok(bundle.ok);assert.deepEqual(bundle.counts,{ready:1,skipped:1});assert.equal(bundle.bundle.timers.length,1);assert.doesNotMatch(bundle.text,/Private raw title|titleEquals|secret-title/);assert.deepEqual(source.draft,original);
});
