import assert from 'node:assert/strict';
import test from 'node:test';
import {
  normalizeTwitchBroadcastUpdate,
  readTwitchBroadcastInfo,
  searchTwitchCategories,
  TWITCH_BROADCAST_MANAGE_SCOPE,
  updateTwitchBroadcast
} from '../src/core/twitch-broadcast.ts';

const originalFetch = globalThis.fetch;

test('Twitch broadcast edits accept exactly one bounded field and explicit category clearing', () => {
  assert.equal(TWITCH_BROADCAST_MANAGE_SCOPE, 'channel:manage:broadcast');
  assert.deepEqual(normalizeTwitchBroadcastUpdate({ title: 'Cím' }), { title: 'Cím' });
  assert.deepEqual(normalizeTwitchBroadcastUpdate({ title: '' }), { title: '' }, 'an intentionally blank title remains an explicit title operation');
  assert.deepEqual(normalizeTwitchBroadcastUpdate({ categoryId: '12345' }), { categoryId: '12345' });
  assert.deepEqual(normalizeTwitchBroadcastUpdate({ categoryId: '0' }), { categoryId: '0' }, 'category removal is explicit');
  for (const invalid of [null, [], {}, { title: 'x'.repeat(141) }, { title: 'bad\u0000title' }, { categoryId: '' }, { categoryId: 'not-an-id' }, { title: 'A', categoryId: '1' }, { title: 'A', extra: true }]) {
    assert.equal(normalizeTwitchBroadcastUpdate(invalid), null, `rejected ${JSON.stringify(invalid).slice(0, 60)}`);
  }
});

test('Twitch channel read, category search and writes use fixed Helix URLs, bounded projections and manual redirects', async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init) => {
    const url = new URL(String(target));
    calls.push({ url, init });
    if (url.pathname.endsWith('/channels') && init.method === 'PATCH') return new Response(null, { status: 204 });
    if (url.pathname.endsWith('/channels')) return Response.json({ data: [{ broadcaster_id: '1144260301', title: 'Élő próba', game_id: '509658', game_name: 'Just Chatting', tags: ['private'] }] });
    if (url.pathname.endsWith('/search/categories')) return Response.json({ data: [{ id: '509658', name: 'Just Chatting', box_art_url: 'https://evil.example/box.jpg', private: 'hidden' }] });
    throw new Error('Unexpected provider request');
  };
  const input = { clientId: 'client-id', accessToken: 'user-token', broadcasterId: '1144260301' };
  assert.deepEqual(await readTwitchBroadcastInfo(input), { title: 'Élő próba', categoryId: '509658', categoryName: 'Just Chatting' });
  assert.deepEqual(await searchTwitchCategories({ ...input, query: '  just chat  ' }), [{ id: '509658', name: 'Just Chatting' }]);
  await updateTwitchBroadcast({ ...input, update: { categoryId: '0' } });
  const [channelRead, categorySearch, categoryUpdate] = calls;
  assert.equal(channelRead.url.pathname, '/helix/channels');
  assert.equal(channelRead.url.searchParams.get('broadcaster_id'), input.broadcasterId);
  assert.equal(categorySearch.url.searchParams.get('query'), 'just chat');
  assert.equal(categorySearch.url.searchParams.get('first'), '20');
  assert.deepEqual(JSON.parse(categoryUpdate.init.body), { game_id: '0' });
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
  await assert.rejects(updateTwitchBroadcast({ ...input, update: { title: 'new title' } }), { message: 'TWITCH_BROADCAST_UNAVAILABLE' });
});
