import assert from 'node:assert/strict';
import test from 'node:test';
import { createTwitchInsightsReader, TWITCH_FOLLOWER_READ_SCOPE, TWITCH_SUBSCRIPTION_READ_SCOPE, TWITCH_INSIGHTS_REQUEST_BUDGET } from '../src/core/twitch-insights.ts';

const input = (overrides = {}) => ({
  clientId: 'fixture-client', clientSecret: 'fixture-secret', siteId: 'site-a', connectionId: 'connection-generation-1', broadcasterId: '12345',
  followerAccess: { status: 'available', accessToken: 'user-token-secret' },
  subscriptionAccess: { status: 'available', accessToken: 'user-token-secret' }, ...overrides
});
const response = body => Response.json(body);

test('Twitch insights project canonical live data, five recent VODs and follower total only', async () => {
  const calls = [];
  let time = Date.parse('2026-12-03T10:00:00.000Z');
  let failing = false;
  let subscriptionTotal = 8;
  const reader = createTwitchInsightsReader({ now: () => time, fetchImpl: async (target, init) => {
    const url = new URL(String(target)); calls.push({ url, init });
    if (failing && url.hostname === 'api.twitch.tv') return new Response('', { status: 503 });
    if (url.hostname === 'id.twitch.tv') return response({ access_token: 'app-token', expires_in: 3600, token_type: 'bearer' });
    if (url.pathname.endsWith('/streams')) return response({ data: [{ user_id: '12345', type: 'live', viewer_count: 7, title: '<script>alert(1)</script>', game_name: 'Just Chatting', started_at: '2026-12-03T09:00:00Z', secret_field: 'do not project' }] });
    if (url.pathname.endsWith('/videos')) return response({ data: [
      { id: '987654321', user_id: '12345', title: '<img src=x onerror=alert(1)> VOD', view_count: 321, created_at: '2026-12-02T09:00:00Z', duration: '2h3m', thumbnail_url: 'https://static-cdn.jtvnw.net/cf_vods/hash/thumb-%{width}x%{height}.jpg', arbitrary: 'secret' },
      { id: '123456789', user_id: '12345', title: 'Második', view_count: 79, created_at: '2026-12-01T09:00:00Z', duration: '1h', thumbnail_url: 'https://evil.example/track.jpg' }
    ] });
    if (url.pathname.endsWith('/clips')) return response({ data: [
      { id: 'PopularClip-123', broadcaster_id: '12345', broadcaster_name: 'Broadcaster Private Name', creator_id: 'private-clip-creator-id', creator_name: 'Private Clip Creator', title: 'Klip <script>alert(1)</script>', view_count: 51, created_at: '2026-12-02T10:00:00Z', duration: 18.4, thumbnail_url: 'https://clips-media-assets2.twitch.tv/clip-480x272.jpg' },
      { id: 'Second_Clip', broadcaster_id: '12345', creator_name: 'Another Private Creator', title: 'Második klip', view_count: 21, created_at: '2026-12-01T10:00:00Z', duration: 12, thumbnail_url: 'https://evil.example/track.jpg' }
    ] });
    if (url.pathname.endsWith('/followers')) return response({ total: 25, data: [{ user_id: 'private-user-id', user_login: 'private-login', user_name: 'Private Person' }] });
    if (url.pathname.endsWith('/subscriptions')) return response({ total: subscriptionTotal, data: [{ user_id: 'private-subscriber-id', user_login: 'private-subscriber', user_name: 'Private Subscriber' }] });
    throw new Error(`Unexpected provider request ${url}`);
  } });

  const result = await reader.read(input());
  assert.equal(result.freshness, 'fresh');
  assert.equal(result.live.status, 'live');
  assert.equal(result.live.viewerCount, 7);
  assert.equal(result.live.title, '<script>alert(1)</script>');
  assert.equal(result.live.category, 'Just Chatting');
  assert.deepEqual(result.videos.items.map(item => item.id), ['987654321', '123456789']);
  assert.equal(result.videos.viewsTotal, 400);
  assert.equal(result.videos.items[0].url, 'https://www.twitch.tv/videos/987654321');
  assert.equal(result.videos.items[0].thumbnailUrl, 'https://static-cdn.jtvnw.net/cf_vods/hash/thumb-320x180.jpg');
  assert.equal(result.videos.items[1].thumbnailUrl, null);
  assert.deepEqual(Object.keys(result.videos.items[0]).sort(), ['createdAt', 'duration', 'id', 'thumbnailUrl', 'title', 'url', 'views']);
  assert.deepEqual(result.clips.items, [
    { id: 'PopularClip-123', title: 'Klip <script>alert(1)</script>', url: 'https://clips.twitch.tv/PopularClip-123', thumbnailUrl: 'https://clips-media-assets2.twitch.tv/clip-480x272.jpg', views: 51, createdAt: '2026-12-02T10:00:00.000Z', durationSeconds: 18.4 },
    { id: 'Second_Clip', title: 'Második klip', url: 'https://clips.twitch.tv/Second_Clip', thumbnailUrl: null, views: 21, createdAt: '2026-12-01T10:00:00.000Z', durationSeconds: 12 }
  ]);
  assert.equal(result.clips.viewsTotal, 72);
  assert.equal(result.clips.status, 'available');
  assert.deepEqual(result.followers, { status: 'available', total: 25 });
  assert.deepEqual(result.subscriptions, { status: 'available', total: 8 });
  assert.equal(result.clips.items[0].url, 'https://clips.twitch.tv/PopularClip-123');
  assert.doesNotMatch(JSON.stringify(result), /private-user-id|private-login|Private Person|private-subscriber-id|private-subscriber|Private Subscriber|private-clip-creator-id|Private Clip Creator|Another Private Creator|Broadcaster Private Name|user-token-secret|app-token|do not project/);
  const followerCall = calls.find(call => call.url.pathname.endsWith('/followers'));
  assert.equal(followerCall.url.searchParams.get('broadcaster_id'), '12345');
  assert.equal(followerCall.url.searchParams.get('moderator_id'), '12345');
  assert.equal(followerCall.url.searchParams.get('first'), '1');
  assert.equal(followerCall.init.headers.Authorization, 'Bearer user-token-secret');
  const subscriptionCall = calls.find(call => call.url.pathname.endsWith('/subscriptions'));
  assert.equal(subscriptionCall.url.searchParams.get('broadcaster_id'), '12345');
  assert.equal(subscriptionCall.url.searchParams.get('first'), '1');
  assert.equal(subscriptionCall.init.headers.Authorization, 'Bearer user-token-secret');
  const clipCall = calls.find(call => call.url.pathname.endsWith('/clips'));
  assert.equal(clipCall.url.searchParams.get('broadcaster_id'), '12345');
  assert.equal(clipCall.url.searchParams.get('first'), '5');
  assert.equal(clipCall.init.headers.Authorization, 'Bearer app-token');

  assert.deepEqual(await reader.read(input()), result, 'fresh cache avoids extra API calls');
  assert.equal(calls.length, 6);
  subscriptionTotal = 9;
  const relinked = await reader.read(input({ connectionId: 'connection-generation-2' }));
  assert.equal(relinked.subscriptions.total, 9, 'same site/broadcaster/scopes after OAuth relink must not reuse the previous connection cache');
  assert.equal(calls.length, 11, 'new OAuth connection generation fetches a fresh insight snapshot while reusing the app token');
  failing = true;
  time += 60_001;
  const stale = await reader.read(input());
  assert.equal(stale.freshness, 'stale');
  assert.equal(stale.live.viewerCount, 7);
  time += 240_001;
  assert.equal((await reader.read(input())).freshness, 'unavailable', 'expired stale data is never served indefinitely');
  assert.equal(TWITCH_FOLLOWER_READ_SCOPE, 'moderator:read:followers');
  assert.equal(TWITCH_SUBSCRIPTION_READ_SCOPE, 'channel:read:subscriptions');
});

test('manual Twitch refresh bypasses the fresh snapshot but still uses the shared app token and bounded provider calls', async () => {
  let views = 12;
  const calls = [];
  const reader = createTwitchInsightsReader({ fetchImpl: async target => {
    const url = new URL(String(target)); calls.push(url);
    if (url.hostname === 'id.twitch.tv') return response({ access_token: 'app-token', expires_in: 3600, token_type: 'bearer' });
    if (url.pathname.endsWith('/streams')) return response({ data: [] });
    if (url.pathname.endsWith('/videos')) return response({ data: [{ id: '123456789', user_id: '12345', title: 'VOD', view_count: views, created_at: '2026-12-03T00:00:00Z', duration: '1m' }] });
    if (url.pathname.endsWith('/clips')) return response({ data: [] });
    throw new Error(`Unexpected provider request ${url}`);
  } });

  const first = await reader.read(input({ followerAccess: { status: 'permission_required' }, subscriptionAccess: { status: 'permission_required' } }));
  assert.equal(first.videos.viewsTotal, 12);
  assert.equal(calls.length, 4, 'one app token plus three public Helix endpoints');
  views = 19;
  assert.equal((await reader.read(input({ followerAccess: { status: 'permission_required' }, subscriptionAccess: { status: 'permission_required' } }))).videos.viewsTotal, 12,
    'ordinary page loads continue to use the fresh site-scoped snapshot');
  assert.equal(calls.length, 4);

  const refreshed = await reader.read(input({ forceRefresh: true, followerAccess: { status: 'permission_required' }, subscriptionAccess: { status: 'permission_required' } }));
  assert.equal(refreshed.videos.viewsTotal, 19, 'explicit refresh fetches a new Twitch snapshot');
  assert.equal(calls.length, 7, 'manual refresh reuses the app token and stays within the 72-call/minute provider budget');
  for (let index = 0; index < 30; index++) {
    await reader.read(input({ forceRefresh: true, followerAccess: { status: 'permission_required' }, subscriptionAccess: { status: 'permission_required' } }));
  }
  assert.equal(calls.length, TWITCH_INSIGHTS_REQUEST_BUDGET, 'repeated manual refreshes remain capped by the isolate-wide provider budget');
});

test('a failed manual Twitch refresh preserves the last good data but reports it as stale', async () => {
  let time = Date.parse('2026-12-03T11:00:00.000Z');
  let failing = false;
  const reader = createTwitchInsightsReader({ now: () => time, fetchImpl: async target => {
    const url = new URL(String(target));
    if (url.hostname === 'id.twitch.tv') return response({ access_token: 'app-token', expires_in: 3600, token_type: 'bearer' });
    if (failing) return new Response('', { status: 503 });
    if (url.pathname.endsWith('/streams')) return response({ data: [{ user_id: '12345', type: 'live', viewer_count: 21, title: 'Élő', game_name: 'Just Chatting', started_at: '2026-12-03T10:59:00Z' }] });
    if (url.pathname.endsWith('/videos')) return response({ data: [{ id: '123456789', user_id: '12345', title: 'Korábbi adás', view_count: 321, created_at: '2026-12-03T10:00:00Z', duration: '1h' }] });
    if (url.pathname.endsWith('/clips')) return response({ data: [] });
    throw new Error('All user-scoped reads are disabled for this test');
  } });
  const options = { followerAccess: { status: 'unavailable' }, subscriptionAccess: { status: 'unavailable' } };
  const first = await reader.read(input(options));
  assert.equal(first.freshness, 'fresh');
  assert.equal(first.videos.viewsTotal, 321);
  failing = true;
  time += 5_000;
  const refreshed = await reader.read(input({ ...options, forceRefresh: true }));
  assert.equal(refreshed.freshness, 'stale', 'an unsuccessful explicit refresh never presents the previous snapshot as newly fetched');
  assert.equal(refreshed.observedAt, first.observedAt, 'the original successful sampling time is preserved');
  assert.equal(refreshed.live.viewerCount, 21, 'last known safe data remains available as a stale fallback');
  assert.equal(refreshed.videos.viewsTotal, 321);
});

test('public live/VOD statistics work without follower authorization and do not call the follower endpoint', async () => {
  const paths = [];
  const reader = createTwitchInsightsReader({ fetchImpl: async target => {
    const url = new URL(String(target)); paths.push(url.pathname);
    if (url.hostname === 'id.twitch.tv') return response({ access_token: 'app-token', expires_in: 3600, token_type: 'bearer' });
    if (url.pathname.endsWith('/streams')) return response({ data: [] });
    if (url.pathname.endsWith('/videos')) return response({ data: [] });
    if (url.pathname.endsWith('/clips')) return response({ data: [] });
    throw new Error('Follower API must not be called without scope');
  } });
  const result = await reader.read(input({ followerAccess: { status: 'permission_required' }, subscriptionAccess: { status: 'permission_required' } }));
  assert.equal(result.live.status, 'not_listed');
  assert.deepEqual(result.videos, { status: 'empty', items: [], viewsTotal: 0 });
  assert.deepEqual(result.followers, { status: 'permission_required', total: null });
  assert.deepEqual(result.subscriptions, { status: 'permission_required', total: null });
  assert.deepEqual(result.clips, { status: 'empty', items: [], viewsTotal: 0 });
  assert.equal(paths.some(path => path.endsWith('/followers')), false);
  assert.equal(paths.some(path => path.endsWith('/subscriptions')), false);
});

test('Twitch top clips report safe provider status and accept only the documented clip CDN and valid rows', async () => {
  for (const [status, expected] of [[401, 'authorization_failed'], [403, 'access_denied'], [429, 'rate_limited'], [503, 'unavailable']]) {
    const reader = createTwitchInsightsReader({ fetchImpl: async target => {
      const url = new URL(String(target));
      if (url.hostname === 'id.twitch.tv') return response({ access_token: 'app-token', expires_in: 3600, token_type: 'bearer' });
      if (url.pathname.endsWith('/streams') || url.pathname.endsWith('/videos')) return response({ data: [] });
      if (url.pathname.endsWith('/clips')) return new Response(JSON.stringify({ message: 'private-provider-error' }), { status });
      throw new Error('No user-scoped API request expected');
    } });
    const result = await reader.read(input({ siteId: `clip-status-${status}`, followerAccess: { status: 'permission_required' }, subscriptionAccess: { status: 'permission_required' } }));
    assert.deepEqual(result.clips, { status: expected, items: [], viewsTotal: null });
    assert.doesNotMatch(JSON.stringify(result), /private-provider-error|app-token/u);
  }

  for (const invalid of [
    { id: 'foreign-broadcaster', broadcaster_id: '99999', view_count: 1, duration: 10, created_at: '2026-12-01T00:00:00Z' },
    { id: 'bad/slug', broadcaster_id: '12345', view_count: 1, duration: 10, created_at: '2026-12-01T00:00:00Z' },
    { id: 'BadDuration', broadcaster_id: '12345', view_count: 1, duration: Number.NaN, created_at: '2026-12-01T00:00:00Z' }
  ]) {
    const reader = createTwitchInsightsReader({ fetchImpl: async target => {
      const url = new URL(String(target));
      if (url.hostname === 'id.twitch.tv') return response({ access_token: 'app-token', expires_in: 3600, token_type: 'bearer' });
      if (url.pathname.endsWith('/streams') || url.pathname.endsWith('/videos')) return response({ data: [] });
      if (url.pathname.endsWith('/clips')) return response({ data: [{ ...invalid, title: 'Private row', creator_name: 'Private Creator', thumbnail_url: 'https://clips-media-assets2.twitch.tv/clip-480x272.jpg' }] });
      throw new Error('No user-scoped API request expected');
    } });
    const result = await reader.read(input({ siteId: `clip-invalid-${invalid.id}`, followerAccess: { status: 'permission_required' }, subscriptionAccess: { status: 'permission_required' } }));
    assert.deepEqual(result.clips, { status: 'invalid_response', items: [], viewsTotal: null });
    assert.doesNotMatch(JSON.stringify(result), /Private Creator|Private row/u);
  }
});

test('Twitch aggregate failures retain only a safe diagnostic category', async () => {
  const cases = [
    { status: 401, expected: 'authorization_failed' },
    { status: 403, expected: 'access_denied' },
    { status: 429, expected: 'rate_limited' },
    { status: 503, expected: 'unavailable' },
    { status: 200, body: { total: '8', message: 'provider-private-detail' }, expected: 'invalid_response' }
  ];
  for (const [index, scenario] of cases.entries()) {
    const reader = createTwitchInsightsReader({ fetchImpl: async target => {
      const url = new URL(String(target));
      if (url.hostname === 'id.twitch.tv') return response({ access_token: 'app-token', expires_in: 3600, token_type: 'bearer' });
      if (url.pathname.endsWith('/streams')) return response({ data: [] });
      if (url.pathname.endsWith('/videos')) return response({ data: [] });
      if (url.pathname.endsWith('/clips')) return response({ data: [] });
      if (url.pathname.endsWith('/followers')) {
        return scenario.body
          ? Response.json(scenario.body, { status: scenario.status })
          : new Response(JSON.stringify({ message: 'provider-private-detail' }), { status: scenario.status });
      }
      if (url.pathname.endsWith('/subscriptions')) {
        return scenario.body
          ? Response.json(scenario.body, { status: scenario.status })
          : new Response(JSON.stringify({ message: 'provider-private-detail' }), { status: scenario.status });
      }
      throw new Error(`Unexpected aggregate diagnostic request: ${url}`);
    } });
    const result = await reader.read(input({ siteId: `diagnostic-${index}` }));
    assert.deepEqual(result.followers, { status: scenario.expected, total: null });
    assert.deepEqual(result.subscriptions, { status: scenario.expected, total: null });
    assert.doesNotMatch(JSON.stringify(result), /provider-private-detail|user-token-secret|app-token/);
  }
});

test('malformed or foreign VOD rows fail closed and arbitrary broadcaster ids are rejected before fetch', async () => {
  let calls = 0;
  const reader = createTwitchInsightsReader({ fetchImpl: async target => {
    calls++;
    const url = new URL(String(target));
    if (url.hostname === 'id.twitch.tv') return response({ access_token: 'app-token', expires_in: 3600, token_type: 'bearer' });
    if (url.pathname.endsWith('/streams')) return response({ data: [] });
    if (url.pathname.endsWith('/videos')) return response({ data: [{ id: '123', user_id: 'foreign-broadcaster', title: 'leak', view_count: 2, created_at: '2026-12-01T00:00:00Z', duration: '1m' }] });
    if (url.pathname.endsWith('/clips')) return response({ data: [] });
    throw new Error('Unexpected request');
  } });
  const result = await reader.read(input({ followerAccess: { status: 'permission_required' }, subscriptionAccess: { status: 'permission_required' } }));
  assert.equal(result.videos.status, 'unavailable');
  assert.deepEqual(result.videos.items, []);
  const invalid = await reader.read(input({ siteId: 'site-b', broadcasterId: '12&user_id=999' }));
  assert.equal(invalid.freshness, 'unavailable');
  assert.equal(calls, 4);
});

test('VOD views aggregate fails closed when the total exceeds safe integer precision', async () => {
  const reader = createTwitchInsightsReader({ fetchImpl: async target => {
    const url = new URL(String(target));
    if (url.hostname === 'id.twitch.tv') return response({ access_token: 'app-token', expires_in: 3600, token_type: 'bearer' });
    if (url.pathname.endsWith('/streams')) return response({ data: [] });
    if (url.pathname.endsWith('/videos')) return response({ data: [
      { id: '123', user_id: '12345', title: 'One', view_count: Number.MAX_SAFE_INTEGER, created_at: '2026-12-01T00:00:00Z', duration: '1m' },
      { id: '456', user_id: '12345', title: 'Two', view_count: 1, created_at: '2026-12-01T00:00:00Z', duration: '1m' }
    ] });
    if (url.pathname.endsWith('/clips')) return response({ data: [] });
    throw new Error('Unexpected request');
  } });
  const result = await reader.read(input({ followerAccess: { status: 'permission_required' }, subscriptionAccess: { status: 'permission_required' } }));
  assert.equal(result.videos.status, 'unavailable');
  assert.deepEqual(result.videos.items, []);
  assert.equal(result.videos.viewsTotal, null);
});

test('provider call budget and isolate cache remain bounded across requested sites', async () => {
  let calls = 0;
  const reader = createTwitchInsightsReader({ fetchImpl: async target => {
    calls++;
    const url = new URL(String(target));
    if (url.hostname === 'id.twitch.tv') return response({ access_token: 'app-token', expires_in: 3600, token_type: 'bearer' });
    if (url.pathname.endsWith('/streams')) return response({ data: [] });
    if (url.pathname.endsWith('/videos')) return response({ data: [] });
    if (url.pathname.endsWith('/clips')) return response({ data: [] });
    throw new Error('No follower request expected');
  } });
  for (let index = 0; index < 70; index++) await reader.read(input({ siteId: `site-${index}`, followerAccess: { status: 'permission_required' }, subscriptionAccess: { status: 'permission_required' } }));
  assert.ok(calls <= TWITCH_INSIGHTS_REQUEST_BUDGET);
  assert.equal(TWITCH_INSIGHTS_REQUEST_BUDGET, 72);
});

test('concurrent sites share one Twitch app-token request without sharing their statistics cache', async () => {
  const calls = [];
  const reader = createTwitchInsightsReader({ fetchImpl: async target => {
    const url = new URL(String(target)); calls.push(url.pathname);
    if (url.hostname === 'id.twitch.tv') {
      await new Promise(resolve => setTimeout(resolve, 10));
      return response({ access_token: 'app-token', expires_in: 3600, token_type: 'bearer' });
    }
    if (url.pathname.endsWith('/streams')) {
      const userId = url.searchParams.get('user_id');
      return response({ data: [{ user_id: userId, type: 'live', viewer_count: userId === '12345' ? 7 : 19 }] });
    }
    if (url.pathname.endsWith('/videos')) return response({ data: [] });
    throw new Error('No follower request expected');
  } });
  const [siteA, siteB] = await Promise.all([
    reader.read(input({ siteId: 'site-a', broadcasterId: '12345', followerAccess: { status: 'permission_required' }, subscriptionAccess: { status: 'permission_required' } })),
    reader.read(input({ siteId: 'site-b', broadcasterId: '67890', followerAccess: { status: 'permission_required' }, subscriptionAccess: { status: 'permission_required' } }))
  ]);
  assert.equal(calls.filter(path => path === '/oauth2/token').length, 1);
  assert.equal(calls.filter(path => path.endsWith('/streams')).length, 2);
  assert.equal(calls.filter(path => path.endsWith('/videos')).length, 2);
  assert.equal(calls.filter(path => path.endsWith('/clips')).length, 2);
  assert.equal(siteA.live.viewerCount, 7);
  assert.equal(siteB.live.viewerCount, 19);
});
