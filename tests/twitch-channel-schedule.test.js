import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createTwitchScheduleSegment, deleteTwitchScheduleSegment, normalizeTwitchScheduleCreate,
  normalizeTwitchScheduleUpdate, normalizeTwitchScheduleVacation, readTwitchChannelSchedule,
  updateTwitchScheduleSegment, updateTwitchScheduleVacation
} from '../src/core/twitch-channel-schedule.ts';

const now = Date.parse('2026-12-04T12:00:00Z');
const input = { clientId: 'client-id', accessToken: 'user-token', broadcasterId: '1144260301' };
const startAt = '2026-12-05T19:00:00+01:00';

test('Twitch schedule inputs are bounded, timezone-aware, and reject unexpected fields', () => {
  assert.deepEqual(normalizeTwitchScheduleCreate({ startAt, timezone: 'Europe/Budapest', duration: 120, title: 'Fortnite este', isRecurring: true }, now), {
    startAt: '2026-12-05T18:00:00.000Z', timezone: 'Europe/Budapest', duration: 120, title: 'Fortnite este', isRecurring: true
  });
  for (const value of [
    { startAt: '2026-12-05T19:00', timezone: 'Europe/Budapest', duration: 120, isRecurring: false },
    { startAt, timezone: 'Mars/Olympus', duration: 120, isRecurring: false },
    { startAt, timezone: 'Europe/Budapest', duration: 29, isRecurring: false },
    { startAt, timezone: 'Europe/Budapest', duration: 1381, isRecurring: false },
    { startAt, timezone: 'Europe/Budapest', duration: 120, isRecurring: false, title: ' ' },
    { startAt, timezone: 'Europe/Budapest', duration: 120, isRecurring: false, broadcasterId: 'attacker' }
  ]) assert.equal(normalizeTwitchScheduleCreate(value, now), null);
  assert.equal(normalizeTwitchScheduleCreate({ startAt: '2026-12-04T12:05:00Z', timezone: 'UTC', duration: 30, isRecurring: false }, now), null,
    'near-immediate schedules are refused to avoid stale/accidental calendar edits');
  assert.deepEqual(normalizeTwitchScheduleUpdate({ segmentId: 'segment_123=', title: 'Új cím', duration: 60 }), { segmentId: 'segment_123=', title: 'Új cím', duration: 60 });
  assert.deepEqual(normalizeTwitchScheduleUpdate({ segmentId: 'segment+/=', title: 'Opaque Twitch ID' }), { segmentId: 'segment+/=', title: 'Opaque Twitch ID' });
  assert.equal(normalizeTwitchScheduleUpdate({ segmentId: 'segment', startAt }), null);
  assert.deepEqual(normalizeTwitchScheduleUpdate({ segmentId: 'segment', startAt, timezone: 'Europe/Budapest' }, now), { segmentId: 'segment', startAt: '2026-12-05T18:00:00.000Z', timezone: 'Europe/Budapest' });
  assert.deepEqual(normalizeTwitchScheduleUpdate({ segmentId: 'segment', isCanceled: true, confirmNextOccurrenceCancellation: true }, now), { segmentId: 'segment', isCanceled: true, confirmNextOccurrenceCancellation: true });
  assert.equal(normalizeTwitchScheduleUpdate({ segmentId: 'segment', isCanceled: true, confirmNextOccurrenceCancellation: false }, now), null);
  assert.equal(normalizeTwitchScheduleUpdate({ segmentId: 'segment', startAt, timezone: 'Europe/Budapest' }, Date.parse('2026-12-05T19:00:00Z')), null);
  assert.equal(normalizeTwitchScheduleUpdate({ segmentId: 'segment', duration: 10 }), null);
  assert.deepEqual(normalizeTwitchScheduleVacation({ enabled: true, startAt, endAt: '2026-12-12T19:00:00+01:00', timezone: 'Europe/Budapest' }, now), {
    enabled: true, startAt: '2026-12-05T18:00:00.000Z', endAt: '2026-12-12T18:00:00.000Z', timezone: 'Europe/Budapest'
  });
  assert.deepEqual(normalizeTwitchScheduleVacation({ enabled: false }, now), { enabled: false });
  assert.equal(normalizeTwitchScheduleVacation({ enabled: false, startAt }, now), null);
  assert.equal(normalizeTwitchScheduleVacation({ enabled: true, startAt, endAt: '2026-12-05T17:30:00Z', timezone: 'UTC' }, now), null);
});

test('Twitch schedule read safely projects up to 25 upcoming segments and vacation state', async t => {
  const calls = [];
  const fetchImpl = async (target, init) => {
    calls.push({ url: new URL(String(target)), init });
    return Response.json({ data: {
      segments: [{ id: 'opaque_123=', start_time: '2026-12-05T18:00:00Z', end_time: '2026-12-05T19:00:00Z', title: 'Gaming', canceled_until: null, category: { id: '509658', name: 'Just Chatting', private: 'drop' }, is_recurring: false, broadcaster_id: 'private' }],
      vacation: { start_time: startAt, end_time: '2026-12-12T19:00:00+01:00', timezone: 'Europe/Budapest', private: 'drop' }
    }, pagination: { cursor: 'opaque-page-token' } });
  };
  const snapshot = await readTwitchChannelSchedule({ ...input, fetchImpl });
  assert.deepEqual(snapshot, {
    segments: [{ id: 'opaque_123=', startAt: '2026-12-05T18:00:00.000Z', endAt: '2026-12-05T19:00:00.000Z', title: 'Gaming', canceledUntil: null, categoryId: '509658', categoryName: 'Just Chatting', isRecurring: false }],
    vacation: { startAt: '2026-12-05T18:00:00.000Z', endAt: '2026-12-12T18:00:00.000Z', timezone: 'Europe/Budapest' }, hasMore: true, cursor: 'opaque-page-token'
  });
  assert.equal(calls[0].url.origin, 'https://api.twitch.tv');
  assert.equal(calls[0].url.pathname, '/helix/schedule');
  assert.equal(calls[0].url.searchParams.get('broadcaster_id'), input.broadcasterId);
  assert.equal(calls[0].url.searchParams.get('first'), '25');
  assert.equal(calls[0].init.redirect, 'manual');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer user-token');
  assert.doesNotMatch(JSON.stringify(snapshot), /private|broadcaster_id/u);
  const secondPage = await readTwitchChannelSchedule({ ...input, cursor: snapshot.cursor, fetchImpl: async target => {
    assert.equal(new URL(String(target)).searchParams.get('after'), 'opaque-page-token');
    return Response.json({ data: { segments: [] }, pagination: {} });
  } });
  assert.equal(secondPage.cursor, null);
  await assert.rejects(readTwitchChannelSchedule({ ...input, cursor: 'bad\nheader', fetchImpl }), { message: 'TWITCH_SCHEDULE_INVALID_REQUEST' });

  const noSchedule = await readTwitchChannelSchedule({ ...input, fetchImpl: async () => new Response('private provider text', { status: 404 }) });
  assert.deepEqual(noSchedule, { segments: [], vacation: null, hasMore: false, cursor: null });
  await assert.rejects(readTwitchChannelSchedule({ ...input, fetchImpl: async () => Response.json({ data: { segments: [{ id: 'bad', start_time: 'x' }] } }) }), { message: 'TWITCH_SCHEDULE_INVALID_RESPONSE' });
  await assert.rejects(readTwitchChannelSchedule({ ...input, fetchImpl: async () => new Response('hidden response', { status: 403 }) }), { message: 'TWITCH_SCHEDULE_FORBIDDEN' });
  await assert.rejects(readTwitchChannelSchedule({ ...input, fetchImpl: async () => { throw new TypeError('network'); } }), { message: 'TWITCH_SCHEDULE_UNAVAILABLE' });
});

test('Twitch schedule create, edit, delete, and vacation writes use one explicit scoped user-token request each', async t => {
  const calls = [];
  const fetchImpl = async (target, init) => {
    calls.push({ url: new URL(String(target)), init });
    if (init.method === undefined || init.method === 'POST') return Response.json({ data: { segments: [{ id: 'created_123', start_time: '2026-12-05T18:00:00Z', end_time: '2026-12-05T19:00:00Z', title: 'Fortnite este', canceled_until: null, category: null, is_recurring: true }] } });
    return new Response(null, { status: 204 });
  };
  const created = await createTwitchScheduleSegment({ ...input, fetchImpl, segment: { startAt: '2026-12-05T18:00:00.000Z', timezone: 'Europe/Budapest', duration: 60, title: 'Fortnite este', isRecurring: true } });
  assert.deepEqual(created, { id: 'created_123', startAt: '2026-12-05T18:00:00.000Z', endAt: '2026-12-05T19:00:00.000Z', title: 'Fortnite este', canceledUntil: null, categoryId: null, categoryName: null, isRecurring: true });
  await updateTwitchScheduleSegment({ ...input, fetchImpl, update: { segmentId: 'created_123', title: 'Új téma', duration: 90, categoryId: null, confirmRecurringSeriesEdit:true } });
  await deleteTwitchScheduleSegment({ ...input, fetchImpl, segmentId: 'created_123' });
  await updateTwitchScheduleVacation({ ...input, fetchImpl, vacation: { enabled: true, startAt: '2026-12-05T18:00:00.000Z', endAt: '2026-12-12T18:00:00.000Z', timezone: 'Europe/Budapest' } });
  await updateTwitchScheduleVacation({ ...input, fetchImpl, vacation: { enabled: false } });
  assert.equal(calls.length, 6);
  assert.deepEqual(JSON.parse(calls[0].init.body), { start_time: '2026-12-05T18:00:00.000Z', timezone: 'Europe/Budapest', duration: 60, is_recurring: true, title: 'Fortnite este' });
  assert.deepEqual(JSON.parse(calls[2].init.body), { title: 'Új téma', duration: 90, category_id: '' });
  assert.equal(calls[2].url.searchParams.get('id'), 'created_123');
  assert.equal(calls[3].init.method, 'DELETE');
  assert.equal(calls[4].url.pathname, '/helix/schedule/settings');
  assert.equal(calls[4].url.searchParams.get('vacation_start_time'), '2026-12-05T18:00:00.000Z');
  assert.equal(calls[5].url.searchParams.get('is_vacation_enabled'), 'false');
  assert.equal(calls[5].url.searchParams.get('vacation_start_time'), null);
  assert.ok(calls.every(call => call.init.redirect === 'manual' && call.init.headers.Authorization === 'Bearer user-token' && call.init.headers['Client-Id'] === 'client-id'));

  let attempts = 0;
  await assert.rejects(createTwitchScheduleSegment({ ...input, segment: { startAt: '2026-12-05T18:00:00.000Z', timezone: 'UTC', duration: 60, isRecurring: false }, fetchImpl: async () => { attempts++; throw new TypeError('lost response'); } }), { message: 'TWITCH_SCHEDULE_RESULT_UNCONFIRMED' });
  assert.equal(attempts, 1, 'a lost non-idempotent schedule-creation response is not retried');
  await assert.rejects(updateTwitchScheduleSegment({ ...input, update: { segmentId: 'created_123', title: 'x',confirmRecurringSeriesEdit:true }, fetchImpl: async (target,init) => init.method==='PATCH'?new Response('secret', { status: 503 }):fetchImpl(target,init) }), { message: 'TWITCH_SCHEDULE_RESULT_UNCONFIRMED' });
  await assert.rejects(deleteTwitchScheduleSegment({ ...input, segmentId: 'created_123', fetchImpl: async () => new Response('secret', { status: 429 }) }), { message: 'TWITCH_SCHEDULE_RATE_LIMITED' });
  await assert.rejects(updateTwitchScheduleVacation({ ...input, vacation: { enabled: false }, fetchImpl: async () => Response.redirect('https://elsewhere.test') }), { message: 'TWITCH_SCHEDULE_RESULT_UNCONFIRMED' });
});

test('one-off reschedule and recurring cancellation re-read Twitch state before mutation', async t => {
  t.mock.method(Date,'now',()=>Date.parse('2026-12-09T12:00:00Z'));
  const calls = [];
  const fetchImpl = async (target, init) => {
    const url = new URL(String(target)); calls.push({ url, init });
    if (url.pathname === '/helix/schedule' && init.method === undefined) {
      const recurring = url.searchParams.get('id') === 'weekly-123';
      return Response.json({ data: { segments: [{ id: recurring ? 'weekly-123' : 'once+/=', start_time: '2026-12-10T18:00:00Z', end_time: '2026-12-10T19:00:00Z', title: 'Scheduled stream', canceled_until: null, category: null, is_recurring: recurring }] } });
    }
    return new Response(null, { status: 204 });
  };
  await updateTwitchScheduleSegment({ ...input, fetchImpl, update: { segmentId: 'once+/=', startAt: '2026-12-11T18:00:00.000Z', timezone: 'Europe/Budapest' } });
  const lookup = calls[0];
  assert.equal(lookup.url.searchParams.get('broadcaster_id'), input.broadcasterId);
  assert.equal(lookup.url.searchParams.get('id'), 'once+/=', 'opaque Base64 IDs are safely URL-encoded and round-trip');
  assert.deepEqual(JSON.parse(calls[1].init.body), { start_time: '2026-12-11T18:00:00.000Z', timezone: 'Europe/Budapest' });

  await assert.rejects(updateTwitchScheduleSegment({ ...input, fetchImpl, update: { segmentId: 'weekly-123', startAt: '2026-12-11T18:00:00.000Z', timezone: 'UTC' } }), { message: 'TWITCH_SCHEDULE_RECURRING_START_IMMUTABLE' });
  assert.equal(calls.filter(call => call.url.pathname === '/helix/schedule/segment').length, 1, 'a recurring segment is rejected before any mutation');
  await assert.rejects(updateTwitchScheduleSegment({ ...input, fetchImpl, update: { segmentId: 'weekly-123', isCanceled: true } }), { message: 'TWITCH_SCHEDULE_RECURRING_CANCEL_CONFIRM_REQUIRED' });
  assert.equal(calls.filter(call => call.url.pathname === '/helix/schedule/segment').length, 1, 'unconfirmed recurring cancellation never reaches Twitch');
  await updateTwitchScheduleSegment({ ...input, fetchImpl, update: { segmentId: 'weekly-123', isCanceled: true, confirmNextOccurrenceCancellation: true } });
  assert.deepEqual(JSON.parse(calls.at(-1).init.body), { is_canceled: true });
  assert.equal(calls.at(-1).url.searchParams.get('id'), 'weekly-123');
});

test("schedule filters use Helix exact IDs/date bounds and accept documented nullable end and vacation timezone omission",async()=>{
 const calls=[],segment={id:"opaque+/=",start_time:"2026-12-05T18:00:00Z",end_time:null,title:"No duration",is_recurring:false};
 const fetchImpl=async target=>{calls.push(new URL(String(target)));return Response.json({data:{broadcaster_id:input.broadcasterId,segments:[segment],vacation:{start_time:"2026-12-07T18:00:00Z",end_time:"2026-12-09T18:00:00Z"}},pagination:{}});};
 const result=await readTwitchChannelSchedule({...input,ids:[segment.id],fetchImpl});
 assert.equal(result.segments[0].endAt,null);assert.equal(result.vacation.timezone,null);
 assert.deepEqual(calls[0].searchParams.getAll("id"),[segment.id]);assert.equal(calls[0].searchParams.has("first"),false);
 await readTwitchChannelSchedule({...input,startAt:"2026-12-04T00:00:00+01:00",first:1,fetchImpl});
 assert.equal(calls[1].searchParams.get("start_time"),"2026-12-03T23:00:00.000Z");assert.equal(calls[1].searchParams.get("first"),"1");
 for(const bad of [{ids:[segment.id],cursor:"next"},{ids:[segment.id,segment.id]},{first:26},{startAt:"2026-12-05"},{startAt:"12/05/2026"},{startAt:"2026-02-31T00:00:00Z"}])await assert.rejects(readTwitchChannelSchedule({...input,...bad,fetchImpl}),{message:"TWITCH_SCHEDULE_INVALID_REQUEST"});
 assert.equal(calls.length,2);
 await assert.rejects(readTwitchChannelSchedule({...input,ids:["wrong"],fetchImpl}),{message:"TWITCH_SCHEDULE_INVALID_RESPONSE"});
 await assert.rejects(readTwitchChannelSchedule({...input,fetchImpl:async()=>Response.json({data:{broadcaster_id:"123",segments:[segment]}})}),{message:"TWITCH_SCHEDULE_INVALID_RESPONSE"});
});
test("recurring series edits require fresh exact segment confirmation and never write ambiguously selected rows",async()=>{
 const calls=[],fetchImpl=async(target,init)=>{calls.push({url:new URL(String(target)),init});if(init.method==="PATCH")return new Response(null,{status:204});return Response.json({data:{segments:[{id:"weekly",start_time:"2026-12-10T18:00:00Z",end_time:null,title:"",is_recurring:true}]}});};
 const update={segmentId:"weekly",duration:120};
 await assert.rejects(updateTwitchScheduleSegment({...input,update,fetchImpl}),{message:"TWITCH_SCHEDULE_RECURRING_EDIT_CONFIRM_REQUIRED"});
 assert.equal(calls.length,1);await updateTwitchScheduleSegment({...input,update:{...update,confirmRecurringSeriesEdit:true},fetchImpl});
 assert.deepEqual(JSON.parse(calls.at(-1).init.body),{duration:120});assert.equal(calls.at(-1).init.method,"PATCH");
 assert.equal(normalizeTwitchScheduleUpdate({segmentId:"weekly",confirmRecurringSeriesEdit:true}),null);
});
