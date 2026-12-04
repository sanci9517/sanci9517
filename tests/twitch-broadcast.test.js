import assert from 'node:assert/strict';
import test from 'node:test';
import {
  normalizeTwitchBroadcastUpdate,
  normalizeTwitchStreamMarkerInput,
  readTwitchBroadcastInfo,
  searchTwitchCategories,
  TWITCH_BROADCAST_MANAGE_SCOPE,
  updateTwitchBroadcast,
  createTwitchStreamMarker
} from '../src/core/twitch-broadcast.ts';

const originalFetch = globalThis.fetch;

test('Twitch broadcast edits accept exactly one bounded field and explicit category clearing', () => {
  assert.equal(TWITCH_BROADCAST_MANAGE_SCOPE, 'channel:manage:broadcast');
  assert.deepEqual(normalizeTwitchBroadcastUpdate({ title: 'Cím' }), { title: 'Cím' });
  assert.equal(normalizeTwitchBroadcastUpdate({ title: '' }), null, 'Twitch rejects a blank title');
  assert.equal(normalizeTwitchBroadcastUpdate({ title: '   ' }), null, 'a whitespace-only title is not a visible title');
  assert.deepEqual(normalizeTwitchBroadcastUpdate({ categoryId: '12345' }), { categoryId: '12345' });
  assert.deepEqual(normalizeTwitchBroadcastUpdate({ categoryId: '0' }), { categoryId: '0' }, 'category removal is explicit');
  assert.deepEqual(normalizeTwitchBroadcastUpdate({ tags: ['Gaming', 'Árvíztűrő'] }), { tags: ['Gaming', 'Árvíztűrő'] });
  assert.deepEqual(normalizeTwitchBroadcastUpdate({ tags: [] }), { tags: [] }, 'an explicit empty array clears tags');
  assert.deepEqual(normalizeTwitchBroadcastUpdate({ tags: ['Gaming', 'Árvíztűrő'] }), { tags: ['Gaming', 'Árvíztűrő'] });
  assert.deepEqual(normalizeTwitchBroadcastUpdate({ tags: [] }), { tags: [] }, 'an explicit empty array clears tags');
  for (const invalid of [null, [], {}, { title: 'x'.repeat(141) }, { title: 'bad\u0000title' }, { categoryId: '' }, { categoryId: 'not-an-id' }, { tags: Array(11).fill('tag') }, { tags: ['has space'] }, { tags: ['punctuation!'] }, { tags: ['x'.repeat(26)] }, { tags: ['Á', 'á'] }, { title: 'A', categoryId: '1' }, { title: 'A', extra: true }]) {
    assert.equal(normalizeTwitchBroadcastUpdate(invalid), null, `rejected ${JSON.stringify(invalid).slice(0, 60)}`);
  }
});

test('Twitch stream marker input is optional, trimmed and rejects extra or unsafe fields', () => {
  assert.deepEqual(normalizeTwitchStreamMarkerInput({}), {});
  assert.deepEqual(normalizeTwitchStreamMarkerInput({ description: '  Highlight  ' }), { description: 'Highlight' });
  assert.deepEqual(normalizeTwitchStreamMarkerInput({ description: '' }), {});
  for (const invalid of [null, [], { broadcasterId: '123' }, { description: 'x'.repeat(141) }, { description: 'bad\u0000text' }, { description: 1 }, { description: 'x', extra: true }]) {
    assert.equal(normalizeTwitchStreamMarkerInput(invalid), null, `rejected ${JSON.stringify(invalid).slice(0, 60)}`);
  }
});

test('Twitch stream marker creates one site-bound Helix request and projects only safe marker fields', async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init) => {
    calls.push({ url: new URL(String(target)), init });
    return Response.json({ data: [{ id: 'marker-123', created_at: '2026-12-04T11:00:00Z', position_seconds: 321, url: 'https://private.example/token=secret', owner: 'hidden' }] });
  };
  const marker = await createTwitchStreamMarker({ clientId: 'client-id', accessToken: 'user-token', broadcasterId: '1144260301', description: 'Highlight' });
  assert.deepEqual(marker, { id: 'marker-123', createdAt: '2026-12-04T11:00:00.000Z', positionSeconds: 321, description: 'Highlight' });
  assert.equal(calls.length, 1, 'marker creation is never retried automatically');
  const call = calls[0];
  assert.equal(call.url.href, 'https://api.twitch.tv/helix/streams/markers');
  assert.equal(call.init.method, 'POST');
  assert.equal(call.init.redirect, 'manual');
  assert.deepEqual(JSON.parse(call.init.body), { user_id: '1144260301', description: 'Highlight' });
  assert.equal(call.init.headers.Authorization, 'Bearer user-token');
  assert.equal(call.init.headers['Client-Id'], 'client-id');
  assert.ok(call.init.signal);
  assert.doesNotMatch(JSON.stringify(marker), /private\.example|hidden|secret/u);
});

test('Twitch marker failures distinguish offline/VOD-disabled state from uncertain writes', async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const input = { clientId: 'client-id', accessToken: 'user-token', broadcasterId: '1144260301' };
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response('private Twitch response', { status: 404 }); };
  await assert.rejects(createTwitchStreamMarker(input), { message: 'TWITCH_MARKER_NOT_AVAILABLE' });
  globalThis.fetch = async () => { calls++; return new Response('private Twitch response', { status: 400 }); };
  await assert.rejects(createTwitchStreamMarker(input), { message: 'TWITCH_MARKER_NOT_AVAILABLE' });
  globalThis.fetch = async () => { calls++; throw new TypeError('transport lost'); };
  await assert.rejects(createTwitchStreamMarker(input), { message: 'TWITCH_MARKER_RESULT_UNCONFIRMED' });
  globalThis.fetch = async () => { calls++; return Response.json({ data: [] }); };
  await assert.rejects(createTwitchStreamMarker(input), { message: 'TWITCH_MARKER_RESULT_UNCONFIRMED' });
  globalThis.fetch = async () => { calls++; return new Response('provider error', { status: 500 }); };
  await assert.rejects(createTwitchStreamMarker(input), { message: 'TWITCH_MARKER_RESULT_UNCONFIRMED' });
  globalThis.fetch = async () => { calls++; return new Response(null, { status: 302, headers: { Location: 'https://redirect.example/marker' } }); };
  await assert.rejects(createTwitchStreamMarker(input), { message: 'TWITCH_MARKER_RESULT_UNCONFIRMED' });
  assert.equal(calls, 6, 'each explicit request makes one upstream call and network, malformed, redirect and 5xx failures never trigger a retry');
  globalThis.fetch = async () => new Response('secret detail', { status: 429 });
  await assert.rejects(createTwitchStreamMarker(input), { message: 'TWITCH_BROADCAST_RATE_LIMITED' });
});

test('Twitch channel read, category search and writes use fixed Helix URLs, bounded projections and manual redirects', async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init) => {
    const url = new URL(String(target));
    calls.push({ url, init });
    if (url.pathname.endsWith('/channels') && init.method === 'PATCH') return new Response(null, { status: 204 });
    if (url.pathname.endsWith('/channels')) return Response.json({ data: [{ broadcaster_id: '1144260301', title: 'Élő próba', game_id: '509658', game_name: 'Just Chatting', tags: ['Gaming', 'Árvíztűrő'] }] });
    if (url.pathname.endsWith('/search/categories')) return Response.json({ data: [{ id: '509658', name: 'Just Chatting', box_art_url: 'https://evil.example/box.jpg', private: 'hidden' }] });
    throw new Error('Unexpected provider request');
  };
  const input = { clientId: 'client-id', accessToken: 'user-token', broadcasterId: '1144260301' };
  assert.deepEqual(await readTwitchBroadcastInfo(input), { title: 'Élő próba', categoryId: '509658', categoryName: 'Just Chatting', tags: ['Gaming', 'Árvíztűrő'] });
  assert.deepEqual(await searchTwitchCategories({ ...input, query: '  just chat  ' }), [{ id: '509658', name: 'Just Chatting' }]);
  await updateTwitchBroadcast({ ...input, update: { categoryId: '0' } });
  await updateTwitchBroadcast({ ...input, update: { tags: ['Gaming', 'Árvíztűrő'] } });
  const [channelRead, categorySearch, categoryUpdate, tagsUpdate] = calls;
  assert.equal(channelRead.url.pathname, '/helix/channels');
  assert.equal(channelRead.url.searchParams.get('broadcaster_id'), input.broadcasterId);
  assert.equal(categorySearch.url.searchParams.get('query'), 'just chat');
  assert.equal(categorySearch.url.searchParams.get('first'), '20');
  assert.deepEqual(JSON.parse(categoryUpdate.init.body), { game_id: '0' });
  assert.deepEqual(JSON.parse(tagsUpdate.init.body), { tags: ['Gaming', 'Árvíztűrő'] });
  assert.deepEqual(JSON.parse(tagsUpdate.init.body), { tags: ['Gaming', 'Árvíztűrő'] });
  assert.equal(categoryUpdate.url.searchParams.get('broadcaster_id'), input.broadcasterId);
  assert.ok(calls.every(call => call.init.redirect === 'manual'));
  assert.ok(calls.every(call => call.init.headers.Authorization === 'Bearer user-token'));
  assert.ok(calls.every(call => call.init.headers['Client-Id'] === 'client-id'));
  assert.ok(calls.every(call => !('Client-Secret' in call.init.headers)));
  assert.doesNotMatch(JSON.stringify(await searchTwitchCategories({ ...input, query: 'Twitch' })), /evil\.example|hidden|user-token/);
  await assert.rejects(searchTwitchCategories({ ...input, query: 'x' }), { message: 'TWITCH_CATEGORY_QUERY_INVALID' });

  globalThis.fetch = async (_target, init) => {
    assert.equal(init.redirect, 'manual');
    return Response.redirect('https://untrusted.example/?token=user-token', 302);
  };
  await assert.rejects(readTwitchBroadcastInfo(input), { message: 'TWITCH_BROADCAST_UNAVAILABLE' });
  await assert.rejects(updateTwitchBroadcast({ ...input, update: { title: 'new title' } }), { message: 'TWITCH_BROADCAST_RESULT_UNCONFIRMED' });
});


test('Twitch broadcast PATCH timeout and 5xx outcomes are unconfirmed and never retried', async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const input = { clientId: 'client-id', accessToken: 'user-token', broadcasterId: '1144260301', update: { tags: ['Gaming'] } };
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new TypeError('response lost'); };
  await assert.rejects(updateTwitchBroadcast(input), { message: 'TWITCH_BROADCAST_UNAVAILABLE' });
  globalThis.fetch = async () => { calls++; return new Response('private failure', { status: 500 }); };
  await assert.rejects(updateTwitchBroadcast(input), { message: 'TWITCH_BROADCAST_RESULT_UNCONFIRMED' });
  globalThis.fetch = async () => { calls++; return new Response(null, { status: 302, headers: { Location: 'https://other.invalid' } }); };
  await assert.rejects(updateTwitchBroadcast(input), { message: 'TWITCH_BROADCAST_RESULT_UNCONFIRMED' });
  assert.equal(calls, 3, 'each explicitly requested write is sent once even when the response is uncertain');
});


test('Twitch broadcast PATCH timeout and 5xx outcomes are unconfirmed and never retried', async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const input = { clientId: 'client-id', accessToken: 'user-token', broadcasterId: '1144260301', update: { tags: ['Gaming'] } };
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new TypeError('response lost'); };
  await assert.rejects(updateTwitchBroadcast(input), { message: 'TWITCH_BROADCAST_UNAVAILABLE' });
  globalThis.fetch = async () => { calls++; return new Response('private failure', { status: 500 }); };
  await assert.rejects(updateTwitchBroadcast(input), { message: 'TWITCH_BROADCAST_RESULT_UNCONFIRMED' });
  globalThis.fetch = async () => { calls++; return new Response(null, { status: 302, headers: { Location: 'https://other.invalid' } }); };
  await assert.rejects(updateTwitchBroadcast(input), { message: 'TWITCH_BROADCAST_RESULT_UNCONFIRMED' });
  assert.equal(calls, 3, 'each explicitly requested write is sent once even when the response is uncertain');
});
