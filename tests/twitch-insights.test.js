import assert from 'node:assert/strict';
import test from 'node:test';
import { createTwitchInsightsReader, TWITCH_FOLLOWER_READ_SCOPE, TWITCH_SUBSCRIPTION_READ_SCOPE, TWITCH_GOALS_READ_SCOPE, TWITCH_INSIGHTS_REQUEST_BUDGET } from '../src/core/twitch-insights.ts';

const input = (overrides = {}) => ({
  clientId: 'c', clientSecret: 's', siteId: 'site-a', connectionId: 'connection-generation-1', broadcasterId: '0',
  followerAccess: { status: 'available', accessToken: 'u' },
  subscriptionAccess: { status: 'available', accessToken: 'u' }, ...overrides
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
    if (url.hostname === 'id.twitch.tv') return response({ access_token: 'a', expires_in: 3600, token_type: 'bearer' });
    if (url.pathname.endsWith('/streams')) return response({ data: [{ user_id: '0', type: 'live', viewer_count: 7, title: '<script>alert(1)</script>', game_name: 'Just Chatting', started_at: '2026-12-03T09:00:00Z', secret_field: 'do not project' }] });
    if (url.pathname.endsWith('/videos')) return response({ data: [
      { id: '1', user_id: '0', title: '<img src=x onerror=alert(1)> VOD', view_count: 321, created_at: '2026-12-02T09:00:00Z', duration: '2h3m', thumbnail_url: 'https://static-cdn.jtvnw.net/cf_vods/hash/thumb-%{width}x%{height}.jpg', arbitrary: 'secret' },
      { id: '06789', user_id: '0', title: 'Második', view_count: 79, created_at: '2026-12-01T09:00:00Z', duration: '1h', thumbnail_url: 'https://evil.example/track.jpg' }
    ] });
    if (url.pathname.endsWith('/clips')) return response({ data: [
      { id: 'fixture-clip-1', broadcaster_id: '0', broadcaster_name: 'Test Broadcaster', creator_id: 'creator-001', creator_name: 'Test Clip Creator', title: 'Klip <script>alert(1)</script>', view_count: 51, created_at: '2026-12-02T10:00:00Z', duration: 18.4, thumbnail_url: 'https://clips-media-assets2.twitch.tv/clip-480x272.jpg' },
      { id: 'fixture-clip-2', broadcaster_id: '0', creator_name: 'Another Test Creator', title: 'Második klip', view_count: 21, created_at: '2026-12-01T10:00:00Z', duration: 12, thumbnail_url: 'https://evil.example/track.jpg' }
    ] });
    if (url.pathname.endsWith('/followers')) return response({ total: 25, data: [{ user_id: 'viewer-001', user_login: 'viewer-login-001', user_name: 'Test Viewer' }] });
    if (url.pathname.endsWith('/subscriptions')) return response({ total: subscriptionTotal, data: [{ user_id: 'subscriber-001', user_login: 'subscriber-login-001', user_name: 'Test Subscriber' }] });
    throw new Error(`Unexpected provider request ${url}`);
  } });

  const result = await reader.read(input());
  assert.equal(result.freshness, 'fresh');
  assert.equal(result.diagnostics.status, 'ok');
  assert.equal(result.diagnostics.appAuth, 'ready');
  assert.equal(result.diagnostics.metrics.videos, 'available');
  assert.match(result.diagnostics.attemptedAt, /^2026-12-03T10:00:00/);
  assert.equal(result.live.status, 'live');
  assert.equal(result.live.viewerCount, 7);
  assert.equal(result.live.title, '<script>alert(1)</script>');
  assert.equal(result.live.category, 'Just Chatting');
  assert.deepEqual(result.videos.items.map(item => item.id), ['1', '06789']);
  assert.equal(result.videos.viewsTotal, 400);
  assert.equal(result.videos.items[0].url, 'https://www.twitch.tv/videos/1');
  assert.equal(result.videos.items[0].thumbnailUrl, 'https://static-cdn.jtvnw.net/cf_vods/hash/thumb-320x180.jpg');
  assert.equal(result.videos.items[1].thumbnailUrl, null);
  assert.deepEqual(Object.keys(result.videos.items[0]).sort(), ['createdAt', 'duration', 'durationSeconds', 'id', 'thumbnailUrl', 'title', 'url', 'views']);
  assert.equal(result.videos.items[0].durationSeconds, 7380);
  assert.deepEqual(result.clips.items, [
    { id: 'fixture-clip-1', title: 'Klip <script>alert(1)</script>', url: 'https://clips.twitch.tv/fixture-clip-1', thumbnailUrl: 'https://clips-media-assets2.twitch.tv/clip-480x272.jpg', views: 51, createdAt: '2026-12-02T10:00:00.000Z', durationSeconds: 18.4 },
    { id: 'fixture-clip-2', title: 'Második klip', url: 'https://clips.twitch.tv/fixture-clip-2', thumbnailUrl: null, views: 21, createdAt: '2026-12-01T10:00:00.000Z', durationSeconds: 12 }
  ]);
  assert.equal(result.clips.viewsTotal, 72);
  assert.equal(result.clips.status, 'available');
  assert.deepEqual(result.followers, { status: 'available', total: 25 });
  assert.deepEqual(result.subscriptions, { status: 'available', total: 8 });
  assert.equal(result.clips.items[0].url, 'https://clips.twitch.tv/fixture-clip-1');
  assert.doesNotMatch(JSON.stringify(result), /Bearer [ua]\d*|viewer-001|viewer-login-001|Test Viewer|subscriber-001|subscriber-login-001|Test Subscriber|creator-001|Test Clip Creator|Another Test Creator|Test Broadcaster|do not project/);
  const followerCall = calls.find(call => call.url.pathname.endsWith('/followers'));
  assert.equal(followerCall.url.searchParams.get('broadcaster_id'), '0');
  assert.equal(followerCall.url.searchParams.get('moderator_id'), '0');
  assert.equal(followerCall.url.searchParams.get('first'), '1');
  assert.equal(followerCall.init.headers.Authorization, 'Bearer u');
  const subscriptionCall = calls.find(call => call.url.pathname.endsWith('/subscriptions'));
  assert.equal(subscriptionCall.url.searchParams.get('broadcaster_id'), '0');
  assert.equal(subscriptionCall.url.searchParams.get('first'), '1');
  assert.equal(subscriptionCall.init.headers.Authorization, 'Bearer u');
  const clipCall = calls.find(call => call.url.pathname.endsWith('/clips'));
  assert.equal(clipCall.url.searchParams.get('broadcaster_id'), '0');
  assert.equal(clipCall.url.searchParams.get('first'), '5');
  assert.equal(clipCall.init.headers.Authorization, 'Bearer a');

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

test('Twitch Creator Goals require the broadcaster scope and project only safe progress fields', async () => {
  const calls = [];
  let goalsBody = { data: [{ id: 'goal-123', broadcaster_id: '0', type: 'follower', description: '<img src=x onerror=alert(1)>', current_amount: 12, target_amount: 50, created_at: '2026-12-03T09:00:00Z', broadcaster_name: 'Private Broadcaster', private_value: 'do not expose' }] };
  const reader = createTwitchInsightsReader({ fetchImpl: async (target, init) => {
    const url = new URL(String(target)); calls.push({ url, init });
    if (url.hostname === 'id.twitch.tv') return response({ access_token: 'app-token', expires_in: 3600, token_type: 'bearer' });
    if (url.pathname.endsWith('/streams')) return response({ data: [] });
    if (url.pathname.endsWith('/videos') || url.pathname.endsWith('/clips')) return response({ data: [] });
    if (url.pathname.endsWith('/goals')) return response(goalsBody);
    throw new Error(`Unexpected provider request ${url}`);
  } });

  const noConsent = await reader.read(input({ siteId: 'goal-consent', followerAccess: { status: 'permission_required' },
    subscriptionAccess: { status: 'permission_required' }, goalsAccess: { status: 'permission_required' } }));
  assert.deepEqual(noConsent.goals, { status: 'permission_required', items: [] });
  assert.equal(calls.some(call => call.url.pathname.endsWith('/goals')), false, 'no goals request is made before Twitch grants its dedicated read scope');

  const allowed = await reader.read(input({ siteId: 'goal-consent', goalsAccess: { status: 'available', accessToken: 'broadcaster-user-token' },
    followerAccess: { status: 'permission_required' }, subscriptionAccess: { status: 'permission_required' } }));
  assert.deepEqual(allowed.goals, { status: 'available', items: [{ id: 'goal-123', type: 'follower', description: '<img src=x onerror=alert(1)>', currentAmount: 12, targetAmount: 50, createdAt: '2026-12-03T09:00:00.000Z' }] });
  assert.equal(allowed.diagnostics.metrics.goals, 'available');
  assert.doesNotMatch(JSON.stringify(allowed), /broadcaster_id|broadcaster_name|Private Broadcaster|private_value|do not expose|broadcaster-user-token/);
  const goalsRequest = calls.find(call => call.url.pathname.endsWith('/goals'));
  assert.equal(goalsRequest.url.searchParams.get('broadcaster_id'), '0');
  assert.equal(goalsRequest.init.headers.Authorization, 'Bearer broadcaster-user-token', 'Creator Goals use the connected broadcaster user token, never the app token');
  assert.equal(goalsRequest.init.headers['Client-Secret'], undefined);

  goalsBody = { data: [] };
  const empty = await reader.read(input({ siteId: 'goal-empty', goalsAccess: { status: 'available', accessToken: 'broadcaster-user-token' },
    followerAccess: { status: 'permission_required' }, subscriptionAccess: { status: 'permission_required' } }));
  assert.deepEqual(empty.goals, { status: 'empty', items: [] });
  assert.equal(empty.diagnostics.status, 'ok', 'a broadcaster with no active goals is a successful response');

  goalsBody = { data: [{ id: 'goal-123', broadcaster_id: 'another-broadcaster', type: 'follower', current_amount: 1, target_amount: 2, created_at: '2026-12-03T09:00:00Z' }] };
  const wrongOwner = await reader.read(input({ siteId: 'goal-wrong-owner', goalsAccess: { status: 'available', accessToken: 'broadcaster-user-token' },
    followerAccess: { status: 'permission_required' }, subscriptionAccess: { status: 'permission_required' } }));
  assert.deepEqual(wrongOwner.goals, { status: 'invalid_response', items: [] }, 'a provider row for a different broadcaster is rejected');
  assert.equal(wrongOwner.diagnostics.status, 'partial', 'an invalid optional metric does not hide usable public Twitch metrics');
  assert.equal(TWITCH_GOALS_READ_SCOPE, 'channel:read:goals');
});

test('manual Twitch refresh bypasses the fresh snapshot but still uses the shared app token and bounded provider calls', async () => {
  let views = 12;
  const calls = [];
  const reader = createTwitchInsightsReader({ fetchImpl: async (target, init) => {
    const url = new URL(String(target)); calls.push(url);
    if (url.hostname === 'id.twitch.tv') return response({ access_token: 'a', expires_in: 3600, token_type: 'bearer' });
    if (url.pathname.endsWith('/streams')) return response({ data: [] });
    if (url.pathname.endsWith('/videos')) return response({ data: [{ id: '06789', user_id: '0', title: 'VOD', view_count: views, created_at: '2026-12-03T00:00:00Z', duration: '1m' }] });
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
    if (url.hostname === 'id.twitch.tv') return response({ access_token: 'a', expires_in: 3600, token_type: 'bearer' });
    if (failing) return new Response('', { status: 503 });
    if (url.pathname.endsWith('/streams')) return response({ data: [{ user_id: '0', type: 'live', viewer_count: 21, title: 'Élő', game_name: 'Just Chatting', started_at: '2026-12-03T10:59:00Z' }] });
    if (url.pathname.endsWith('/videos')) return response({ data: [{ id: '06789', user_id: '0', title: 'Korábbi adás', view_count: 321, created_at: '2026-12-03T10:00:00Z', duration: '1h' }] });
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
  assert.equal(refreshed.diagnostics.status, 'failed');
  assert.equal(refreshed.diagnostics.metrics.videos, 'unavailable', 'stale fallback keeps the latest refresh failure visible');
  assert.match(refreshed.diagnostics.attemptedAt, /^2026-12-03T11:00:05/);
});

test('Twitch app-auth diagnostics identify missing or rejected Worker secrets without returning provider details', async () => {
  const cases = [
    { overrides: { clientId: '' }, expected: 'missing_client_id', expectedDetail: null, fetchStatus: null },
    { overrides: { clientSecret: '' }, expected: 'missing_client_secret', expectedDetail: null, fetchStatus: null },
    { overrides: { clientSecret: 'bad secret with spaces' }, expected: 'invalid_configuration', expectedDetail: null, fetchStatus: null },
    { overrides: {}, expected: 'credentials_rejected', expectedDetail: 'http_401', fetchStatus: 401 },
    { overrides: {}, expected: 'rate_limited', expectedDetail: 'http_429', fetchStatus: 429 },
    { overrides: {}, expected: 'unavailable', expectedDetail: 'http_302', fetchStatus: 302 },
    { overrides: {}, expected: 'unavailable', expectedDetail: 'http_503', fetchStatus: 503 },
    { overrides: {}, expected: 'invalid_response', expectedDetail: 'invalid_json', fetchStatus: 200, invalidJson: true },
    { overrides: {}, expected: 'invalid_response', expectedDetail: 'invalid_token_response', fetchStatus: 200, body: { access_token: 'unsafe token', expires_in: 3600, token_type: 'bearer' } },
    { overrides: {}, expected: 'unavailable', expectedDetail: 'network_timeout', timeout: true },
    { overrides: {}, expected: 'unavailable', expectedDetail: 'network_refused', cause: { code: 'ECONNREFUSED', message: 'connect ECONNREFUSED private-secret' } },
    { overrides: {}, expected: 'unavailable', expectedDetail: 'network_error', throws: true }
  ];
  for (const [index, scenario] of cases.entries()) {
    let tokenCalls = 0;
    const reader = createTwitchInsightsReader({ fetchImpl: async (target, init) => {
      const url = new URL(String(target));
      if (url.hostname !== 'id.twitch.tv') throw new Error('Public API should not be called without a valid app token');
      assert.equal(init.redirect, 'manual', 'OAuth redirects are surfaced without forwarding credentials');
      tokenCalls++;
      if (scenario.timeout) throw Object.assign(new Error('private timeout detail'), { name: 'TimeoutError' });
      if (scenario.cause) {
        const cause = Object.assign(new Error(scenario.cause.message), { code: scenario.cause.code });
        throw Object.assign(new TypeError('fetch failed'), { cause });
      }
      if (scenario.throws) throw new Error('mock-provider-error');
      if (scenario.invalidJson) return new Response('private-provider-body');
      if (scenario.fetchStatus === 200) return Response.json(scenario.body);
      return new Response(JSON.stringify({ message: 'mock-provider-error' }), { status: scenario.fetchStatus });
    } });
    const result = await reader.read(input({ siteId: `auth-diagnostic-${index}`, ...scenario.overrides,
      followerAccess: { status: 'permission_required' }, subscriptionAccess: { status: 'permission_required' } }));
  assert.equal(result.diagnostics.status, 'failed');
    assert.equal(result.diagnostics.appAuth, scenario.expected);
    assert.equal(result.diagnostics.appAuthFailureDetail, scenario.expectedDetail);
    assert.equal(result.diagnostics.metrics.live, 'unavailable');
    assert.doesNotMatch(JSON.stringify(result), /mock-provider-error|private-provider-body|unsafe token|private-secret|ECONNREFUSED|"(?:s|a|u)"/u);
    assert.equal(tokenCalls, scenario.fetchStatus === null ? 0 : 1);
  }
});

test('Twitch app-token and Helix diagnostics classify nested Worker transport causes without exposing them', async () => {
  const scenarios = [
    { code: 'EAI_AGAIN', message: 'DNS lookup failed private-token', expected: 'network_dns' },
    { code: 'EHOSTUNREACH', message: 'connect route private-token', expected: 'network_route' },
    { code: 'ECONNREFUSED', message: 'connect refused private-token', expected: 'network_refused' },
    { code: 'ECONNRESET', message: 'socket reset private-token', expected: 'network_reset' },
    { code: 'ERR_TLS_CERT_ALTNAME_INVALID', message: 'TLS handshake private-token', expected: 'network_tls' },
    { code: 'UND_ERR_CONNECT_TIMEOUT', message: 'connect deadline private-token', expected: 'network_timeout' }
  ];
  for (const [index, scenario] of scenarios.entries()) {
    const transportLogs = [];
    const makeError = () => {
      const inner = Object.assign(new Error(scenario.message), { code: scenario.code });
      const middle = Object.assign(new TypeError('fetch failed; private-token'), { cause: inner });
      return Object.assign(new Error('platform fetch wrapper; private-token'), { cause: middle });
    };
    const reader = createTwitchInsightsReader({ fetchImpl: async () => { throw makeError(); }, onTransportFailure: event => transportLogs.push(event) });
    const result = await reader.read(input({ siteId: `nested-network-${index}` }));
    assert.equal(result.diagnostics.appAuthFailureDetail, scenario.expected);
    assert.equal(result.diagnostics.providerFailureDetails.live, scenario.expected);
    assert.equal(result.diagnostics.providerFailureDetails.videos, scenario.expected);
    assert.equal(result.diagnostics.providerFailureDetails.clips, scenario.expected);
    assert.equal(result.diagnostics.providerFailureDetails.followers, scenario.expected);
    assert.equal(result.diagnostics.providerFailureDetails.subscriptions, scenario.expected);
    assert.doesNotMatch(JSON.stringify(result), /private-token|DNS lookup failed|connect route|connect refused|socket reset|TLS handshake|UND_ERR_CONNECT_TIMEOUT/u);
    assert.equal(transportLogs.length, 6, 'OAuth and each of the five Helix requests are observed with a bounded safe event');
    assert.equal(transportLogs[0].event, 'twitch_upstream_transport_failure');
    assert.deepEqual(transportLogs[0], { event: 'twitch_upstream_transport_failure', endpoint: 'oauth', detail: scenario.expected });
    assert.deepEqual(transportLogs.slice(1).map(event => [event.endpoint, event.metric, event.detail]), [
      ['helix', 'live', scenario.expected], ['helix', 'videos', scenario.expected], ['helix', 'clips', scenario.expected],
      ['helix', 'followers', scenario.expected], ['helix', 'subscriptions', scenario.expected]
    ]);
    assert.doesNotMatch(JSON.stringify(transportLogs), /private-token|DNS lookup failed|connect route|connect refused|socket reset|TLS handshake|EAI_AGAIN|ERR_TLS|UND_ERR/u,
      'Worker observability receives fixed categories only, never raw provider/runtime failure text');
  }
});

test('manual Twitch refresh retries a transient app-token failure but preserves credential and 429 backoff', async () => {
  let time = Date.parse('2026-12-03T12:00:00.000Z');
  let mode = 'transient';
  let tokenCalls = 0;
  const reader = createTwitchInsightsReader({ now: () => time, fetchImpl: async target => {
    const url = new URL(String(target));
    if (url.hostname === 'id.twitch.tv') {
      tokenCalls++;
      if (mode === 'transient') throw new Error('network detail must not escape');
      if (mode === 'rate_limited') return new Response('', { status: 429 });
      return response({ access_token: 'a', expires_in: 3600, token_type: 'bearer' });
    }
    if (url.pathname.endsWith('/streams')) return response({ data: [] });
    if (url.pathname.endsWith('/videos') || url.pathname.endsWith('/clips')) return response({ data: [] });
    throw new Error('Unexpected request');
  } });
  const noUserScopes = { followerAccess: { status: 'permission_required' }, subscriptionAccess: { status: 'permission_required' } };

  const first = await reader.read(input({ siteId: 'transient-recovery', ...noUserScopes }));
  assert.equal(first.diagnostics.appAuth, 'unavailable');
  assert.equal(tokenCalls, 1);

  mode = 'ready';
  const recovered = await reader.read(input({ siteId: 'transient-recovery', ...noUserScopes, forceRefresh: true }));
  assert.equal(recovered.diagnostics.appAuth, 'ready', 'explicit refresh rechecks a transiently failed OAuth endpoint immediately');
  assert.equal(recovered.diagnostics.status, 'ok');
  assert.equal(tokenCalls, 2);

  const limitedReader = createTwitchInsightsReader({ now: () => time, fetchImpl: async target => {
    if (new URL(String(target)).hostname === 'id.twitch.tv') { tokenCalls++; return new Response('', { status: 429 }); }
    throw new Error('Helix must not be queried without an app token');
  } });
  const limitedFirst = await limitedReader.read(input({ siteId: 'rate-limit-recovery', ...noUserScopes }));
  assert.equal(limitedFirst.diagnostics.appAuth, 'rate_limited');
  const limitedForced = await limitedReader.read(input({ siteId: 'rate-limit-recovery', ...noUserScopes, forceRefresh: true }));
  assert.equal(limitedForced.diagnostics.appAuth, 'rate_limited');
  assert.equal(tokenCalls, 3, 'manual refresh does not retry the provider while the 429 backoff is active');

  let rejectedCalls = 0;
  const rejectedReader = createTwitchInsightsReader({ fetchImpl: async () => {
    rejectedCalls++;
    return new Response('', { status: 401 });
  } });
  const rejected = await rejectedReader.read(input({ siteId: 'credential-rejection', ...noUserScopes }));
  assert.equal(rejected.diagnostics.appAuth, 'credentials_rejected');
  const rejectedForced = await rejectedReader.read(input({ siteId: 'credential-rejection', ...noUserScopes, forceRefresh: true }));
  assert.equal(rejectedForced.diagnostics.appAuth, 'credentials_rejected');
  assert.equal(rejectedCalls, 1, 'manual refresh does not retry rejected app credentials before the backoff expires');
});

test('a revoked Twitch app token is reissued once during the same insight request', async () => {
  let issue = 0;
  const reader = createTwitchInsightsReader({ fetchImpl: async (target, init) => {
    const url = new URL(String(target));
    if (url.hostname === 'id.twitch.tv') return Response.json({ access_token: `a${++issue}`, expires_in: 3600, token_type: 'bearer' });
    if (url.pathname.endsWith('/followers') || url.pathname.endsWith('/subscriptions')) return Response.json({ total: 1 });
    if (init?.headers?.Authorization === 'Bearer a1') return new Response('', { status: 401 });
    if (url.pathname.endsWith('/streams')) return Response.json({ data: [] });
    if (url.pathname.endsWith('/videos') || url.pathname.endsWith('/clips')) return Response.json({ data: [] });
    throw new Error(`Unexpected API request ${url}`);
  } });
  const options = { followerAccess: { status: 'permission_required' }, subscriptionAccess: { status: 'permission_required' } };
  const recovered = await reader.read(input({ ...options, siteId: 'expired-a' }));
  assert.equal(recovered.live.status, 'not_listed');
  assert.equal(recovered.diagnostics.status, 'ok');
  assert.equal(issue, 2, 'a rejected token is replaced before the admin receives a failed data response');
});

test('Twitch app credential recovery retries stay inside the shared per-minute request budget', async () => {
  let calls = 0;
  let tokenId = 0;
  const reader = createTwitchInsightsReader({ fetchImpl: async (target, init) => {
    calls++;
    const url = new URL(String(target));
    if (url.hostname === 'id.twitch.tv') return Response.json({ access_token: `a${++tokenId}`, expires_in: 3600, token_type: 'bearer' });
    if (url.pathname.endsWith('/followers') || url.pathname.endsWith('/subscriptions')) return Response.json({ total: 1 });
    assert.match(init.headers.Authorization, /^Bearer a\d+$/u);
    return new Response('', { status: 401 });
  } });
  const options = { followerAccess: { status: 'permission_required' }, subscriptionAccess: { status: 'permission_required' } };
  for (let index = 0; index < 20; index++) {
    await reader.read(input({ ...options, siteId: `rejected-token-${index}`, forceRefresh: true }));
  }
  assert.ok(calls <= TWITCH_INSIGHTS_REQUEST_BUDGET, `actual calls ${calls} exceed ${TWITCH_INSIGHTS_REQUEST_BUDGET}`);
});

test('public live/VOD statistics work without follower authorization and do not call the follower endpoint', async () => {
  const paths = [];
  const reader = createTwitchInsightsReader({ fetchImpl: async target => {
    const url = new URL(String(target)); paths.push(url.pathname);
    if (url.hostname === 'id.twitch.tv') return response({ access_token: 'a', expires_in: 3600, token_type: 'bearer' });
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
      if (url.hostname === 'id.twitch.tv') return response({ access_token: 'a', expires_in: 3600, token_type: 'bearer' });
      if (url.pathname.endsWith('/streams') || url.pathname.endsWith('/videos')) return response({ data: [] });
      if (url.pathname.endsWith('/clips')) return new Response(JSON.stringify({ message: 'mock-provider-error' }), { status });
      throw new Error('No user-scoped API request expected');
    } });
    const result = await reader.read(input({ siteId: `clip-status-${status}`, followerAccess: { status: 'permission_required' }, subscriptionAccess: { status: 'permission_required' } }));
    assert.deepEqual(result.clips, { status: expected, items: [], viewsTotal: null });
    assert.doesNotMatch(JSON.stringify(result), /mock-provider-error|"a"/u);
  }

  for (const invalid of [
    { id: 'foreign-broadcaster', broadcaster_id: '99999', view_count: 1, duration: 10, created_at: '2026-12-01T00:00:00Z' },
    { id: 'bad/slug', broadcaster_id: '0', view_count: 1, duration: 10, created_at: '2026-12-01T00:00:00Z' },
    { id: 'BadDuration', broadcaster_id: '0', view_count: 1, duration: Number.NaN, created_at: '2026-12-01T00:00:00Z' }
  ]) {
    const reader = createTwitchInsightsReader({ fetchImpl: async target => {
      const url = new URL(String(target));
      if (url.hostname === 'id.twitch.tv') return response({ access_token: 'a', expires_in: 3600, token_type: 'bearer' });
      if (url.pathname.endsWith('/streams') || url.pathname.endsWith('/videos')) return response({ data: [] });
      if (url.pathname.endsWith('/clips')) return response({ data: [{ ...invalid, title: 'Mock row', creator_name: 'Mock Creator', thumbnail_url: 'https://clips-media-assets2.twitch.tv/clip-480x272.jpg' }] });
      throw new Error('No user-scoped API request expected');
    } });
    const result = await reader.read(input({ siteId: `clip-invalid-${invalid.id}`, followerAccess: { status: 'permission_required' }, subscriptionAccess: { status: 'permission_required' } }));
    assert.deepEqual(result.clips, { status: 'invalid_response', items: [], viewsTotal: null });
    assert.doesNotMatch(JSON.stringify(result), /Test Creator|Mock row/u);
  }
});

test('Twitch aggregate failures retain only a safe diagnostic category', async () => {
  const cases = [
    { status: 401, expected: 'authorization_failed' },
    { status: 403, expected: 'access_denied' },
    { status: 429, expected: 'rate_limited' },
    { status: 503, expected: 'unavailable' },
    { status: 200, body: { total: '8', message: 'mock-provider-error' }, expected: 'invalid_response' }
  ];
  for (const [index, scenario] of cases.entries()) {
    const reader = createTwitchInsightsReader({ fetchImpl: async target => {
      const url = new URL(String(target));
      if (url.hostname === 'id.twitch.tv') return response({ access_token: 'a', expires_in: 3600, token_type: 'bearer' });
      if (url.pathname.endsWith('/streams')) return response({ data: [] });
      if (url.pathname.endsWith('/videos')) return response({ data: [] });
      if (url.pathname.endsWith('/clips')) return response({ data: [] });
      if (url.pathname.endsWith('/followers')) {
        return scenario.body
          ? Response.json(scenario.body, { status: scenario.status })
          : new Response(JSON.stringify({ message: 'mock-provider-error' }), { status: scenario.status });
      }
      if (url.pathname.endsWith('/subscriptions')) {
        return scenario.body
          ? Response.json(scenario.body, { status: scenario.status })
          : new Response(JSON.stringify({ message: 'mock-provider-error' }), { status: scenario.status });
      }
      throw new Error(`Unexpected aggregate diagnostic request: ${url}`);
    } });
    const result = await reader.read(input({ siteId: `diagnostic-${index}` }));
    assert.deepEqual(result.followers, { status: scenario.expected, total: null });
    assert.deepEqual(result.subscriptions, { status: scenario.expected, total: null });
    assert.doesNotMatch(JSON.stringify(result), /mock-provider-error|"(?:u|a\d*)"/);
  }
});

test('malformed or foreign VOD rows fail closed and arbitrary broadcaster ids are rejected before fetch', async () => {
  let calls = 0;
  const reader = createTwitchInsightsReader({ fetchImpl: async target => {
    calls++;
    const url = new URL(String(target));
    if (url.hostname === 'id.twitch.tv') return response({ access_token: 'a', expires_in: 3600, token_type: 'bearer' });
    if (url.pathname.endsWith('/streams')) return response({ data: [] });
    if (url.pathname.endsWith('/videos')) return response({ data: [{ id: '123', user_id: 'foreign-broadcaster', title: 'leak', view_count: 2, created_at: '2026-12-01T00:00:00Z', duration: '1m' }] });
    if (url.pathname.endsWith('/clips')) return response({ data: [] });
    throw new Error('Unexpected request');
  } });
  const result = await reader.read(input({ followerAccess: { status: 'permission_required' }, subscriptionAccess: { status: 'permission_required' } }));
  assert.equal(result.videos.status, 'invalid_response');
  assert.deepEqual(result.videos.items, []);
  const invalid = await reader.read(input({ siteId: 'site-b', broadcasterId: '12&user_id=999' }));
  assert.equal(invalid.freshness, 'unavailable');
  assert.equal(calls, 4);
});

test('VOD views aggregate fails closed when the total exceeds safe integer precision', async () => {
  const reader = createTwitchInsightsReader({ fetchImpl: async target => {
    const url = new URL(String(target));
    if (url.hostname === 'id.twitch.tv') return response({ access_token: 'a', expires_in: 3600, token_type: 'bearer' });
    if (url.pathname.endsWith('/streams')) return response({ data: [] });
    if (url.pathname.endsWith('/videos')) return response({ data: [
      { id: '123', user_id: '0', title: 'One', view_count: Number.MAX_SAFE_INTEGER, created_at: '2026-12-01T00:00:00Z', duration: '1m' },
      { id: '456', user_id: '0', title: 'Two', view_count: 1, created_at: '2026-12-01T00:00:00Z', duration: '1m' }
    ] });
    if (url.pathname.endsWith('/clips')) return response({ data: [] });
    throw new Error('Unexpected request');
  } });
  const result = await reader.read(input({ followerAccess: { status: 'permission_required' }, subscriptionAccess: { status: 'permission_required' } }));
  assert.equal(result.videos.status, 'invalid_response');
  assert.deepEqual(result.videos.items, []);
  assert.equal(result.videos.viewsTotal, null);
});

test('provider call budget and isolate cache remain bounded across requested sites', async () => {
  let calls = 0;
  const reader = createTwitchInsightsReader({ fetchImpl: async target => {
    calls++;
    const url = new URL(String(target));
    if (url.hostname === 'id.twitch.tv') return response({ access_token: 'a', expires_in: 3600, token_type: 'bearer' });
    if (url.pathname.endsWith('/streams')) return response({ data: [] });
    if (url.pathname.endsWith('/videos')) return response({ data: [] });
    if (url.pathname.endsWith('/clips')) return response({ data: [] });
    throw new Error('No follower request expected');
  } });
  for (let index = 0; index < 70; index++) await reader.read(input({ siteId: `site-${index}`, followerAccess: { status: 'permission_required' }, subscriptionAccess: { status: 'permission_required' } }));
  assert.ok(calls <= TWITCH_INSIGHTS_REQUEST_BUDGET);
  assert.equal(TWITCH_INSIGHTS_REQUEST_BUDGET, 72);
});

test('concurrent sites share one Twitch app credential request without sharing their statistics cache', async () => {
  const calls = [];
  const reader = createTwitchInsightsReader({ fetchImpl: async target => {
    const url = new URL(String(target)); calls.push(url.pathname);
    if (url.hostname === 'id.twitch.tv') {
      await new Promise(resolve => setTimeout(resolve, 10));
      return response({ access_token: 'a', expires_in: 3600, token_type: 'bearer' });
    }
    if (url.pathname.endsWith('/streams')) {
      const userId = url.searchParams.get('user_id');
      return response({ data: [{ user_id: userId, type: 'live', viewer_count: userId === '0' ? 7 : 19 }] });
    }
    if (url.pathname.endsWith('/videos')) return response({ data: [] });
    throw new Error('No follower request expected');
  } });
  const [siteA, siteB] = await Promise.all([
    reader.read(input({ siteId: 'site-a', broadcasterId: '0', followerAccess: { status: 'permission_required' }, subscriptionAccess: { status: 'permission_required' } })),
    reader.read(input({ siteId: 'site-b', broadcasterId: '1', followerAccess: { status: 'permission_required' }, subscriptionAccess: { status: 'permission_required' } }))
  ]);
  assert.equal(calls.filter(path => path === '/oauth2/token').length, 1);
  assert.equal(calls.filter(path => path.endsWith('/streams')).length, 2);
  assert.equal(calls.filter(path => path.endsWith('/videos')).length, 2);
  assert.equal(calls.filter(path => path.endsWith('/clips')).length, 2);
  assert.equal(siteA.live.viewerCount, 7);
  assert.equal(siteB.live.viewerCount, 19);
});


test('Twitch public insights fall back to the connected account token when app OAuth transport fails', async () => {
  const apiCalls = [];
  const reader = createTwitchInsightsReader({ fetchImpl: async (target, init) => {
    const url = new URL(String(target));
    if (url.hostname === 'id.twitch.tv') throw new TypeError('simulated network failure must not escape');
    assert.equal(url.hostname, 'api.twitch.tv');
    assert.equal(init.headers.Authorization, 'Bearer u', 'the connected token authorizes public metrics without appearing in diagnostics');
    apiCalls.push(url.pathname);
    if (url.pathname.endsWith('/streams')) return response({ data: [{ user_id: '0', type: 'live', viewer_count: 7, title: 'Élő', game_name: 'Just Chatting', started_at: '2026-12-04T02:00:00Z' }] });
    if (url.pathname.endsWith('/videos')) return response({ data: [{ id: '42', user_id: '0', title: 'VOD', view_count: 19, created_at: '2026-12-04T01:00:00Z', duration: '1h' }] });
    if (url.pathname.endsWith('/clips')) return response({ data: [{ id: 'safe-clip-42', broadcaster_id: '0', title: 'Klip', view_count: 3, created_at: '2026-12-04T01:30:00Z', duration: 9, thumbnail_url: 'https://clips-media-assets2.twitch.tv/thumb.jpg' }] });
    if (url.pathname.endsWith('/followers')) return response({ total: 25, data: [{ user_id: 'must-not-leak' }] });
    if (url.pathname.endsWith('/subscriptions')) return response({ total: 8, data: [{ user_id: 'must-not-leak' }] });
    throw new Error('Unexpected request');
  } });
  const result = await reader.read(input({ siteId: 'connected-account-fallback' }));
  assert.equal(result.diagnostics.status, 'partial', 'data is usable while app-auth degradation remains visible');
  assert.equal(result.diagnostics.appAuth, 'unavailable');
  assert.equal(result.diagnostics.appAuthFailureDetail, 'network_error');
  assert.equal(result.diagnostics.publicDataTokenSource, 'connected_account');
  assert.equal(result.live.viewerCount, 7);
  assert.equal(result.videos.viewsTotal, 19);
  assert.equal(result.clips.viewsTotal, 3);
  assert.equal(result.followers.total, 25);
  assert.equal(result.subscriptions.total, 8);
  assert.deepEqual(apiCalls, ['/helix/streams', '/helix/videos', '/helix/clips', '/helix/channels/followers', '/helix/subscriptions']);
  assert.doesNotMatch(JSON.stringify(result), /Bearer u|access_token|refresh_token|must-not-leak/);
});

test('Twitch Helix transport, redirects and authorization failures remain distinguishable without leaking provider details', async () => {
  const scenarios = [
    { name: 'network', fetch: async target => {
      const url = new URL(String(target));
      if (url.hostname === 'id.twitch.tv') throw new TypeError('oauth-route-secret');
      throw new TypeError('private-upstream-body user-token-secret');
    }, expectedStatus: 'unavailable', expectedDetail: 'network_error' },
    { name: 'redirect', fetch: async (target, init) => {
      const url = new URL(String(target));
      assert.equal(init.redirect, 'manual', 'Helix redirects are never followed with bearer credentials');
      if (url.hostname === 'id.twitch.tv') throw new TypeError('oauth-route-secret');
      return new Response('private-redirect-target', { status: 302, headers: { Location: 'https://redirect-secret.invalid/' } });
    }, expectedStatus: 'unavailable', expectedDetail: 'http_302' },
    { name: 'unauthorized', fetch: async target => {
      const url = new URL(String(target));
      if (url.hostname === 'id.twitch.tv') throw new TypeError('oauth-route-secret');
      return new Response('private-upstream-body user-token-secret', { status: 401 });
    }, expectedStatus: 'authorization_failed', expectedDetail: 'http_401' }
  ];
  for (const scenario of scenarios) {
    const reader = createTwitchInsightsReader({ fetchImpl: scenario.fetch });
    const result = await reader.read(input({ siteId: `helix-diagnostic-${scenario.name}` }));
    assert.equal(result.diagnostics.appAuthFailureDetail, 'network_error');
    assert.equal(result.diagnostics.publicDataTokenSource, 'connected_account');
    assert.deepEqual(result.diagnostics.providerFailureDetails, {
      live: scenario.expectedDetail, videos: scenario.expectedDetail, clips: scenario.expectedDetail,
      followers: scenario.expectedDetail, subscriptions: scenario.expectedDetail
    });
    assert.deepEqual([result.live.status, result.videos.status, result.clips.status, result.followers.status, result.subscriptions.status],
      Array(5).fill(scenario.expectedStatus));
    assert.doesNotMatch(JSON.stringify(result), /oauth-route-secret|private-upstream-body|private-redirect-target|redirect-secret|user-token-secret|Bearer u|access_token|refresh_token/);
  }
});

test('a failed app-token renewal after Helix 401 is not misreported as a Helix network failure', async () => {
  let tokenCalls = 0;
  const reader = createTwitchInsightsReader({ fetchImpl: async target => {
    const url = new URL(String(target));
    if (url.hostname === 'id.twitch.tv') {
      tokenCalls++;
      if (tokenCalls === 1) return response({ access_token: 'app-token', expires_in: 3600, token_type: 'bearer' });
      throw new TypeError('private OAuth transport detail');
    }
    if (url.pathname.endsWith('/streams')) return new Response('private Helix response', { status: 401 });
    if (url.pathname.endsWith('/videos') || url.pathname.endsWith('/clips')) return response({ data: [] });
    throw new Error('Unexpected request');
  } });
  const result = await reader.read(input({ siteId: 'app-token-renewal-diagnostic',
    followerAccess: { status: 'permission_required' }, subscriptionAccess: { status: 'permission_required' } }));
  assert.equal(tokenCalls, 2);
  assert.equal(result.diagnostics.appAuth, 'unavailable');
  assert.equal(result.diagnostics.appAuthFailureDetail, 'network_error');
  assert.equal(result.diagnostics.providerFailureDetails.live, 'app_token_refresh_failed');
  assert.equal(result.live.status, 'unavailable');
  assert.doesNotMatch(JSON.stringify(result), /private OAuth transport detail|private Helix response|app-token/u);
});

test('missing Twitch app auth and missing scoped account token keeps public data unavailable', async () => {
  const reader = createTwitchInsightsReader({ fetchImpl: async target => {
    assert.equal(new URL(String(target)).hostname, 'id.twitch.tv');
    throw new TypeError('simulated network failure');
  } });
  const result = await reader.read(input({ siteId: 'no-fallback-token',
    followerAccess: { status: 'permission_required' }, subscriptionAccess: { status: 'permission_required' } }));
  assert.equal(result.diagnostics.publicDataTokenSource, 'unavailable');
  assert.equal(result.diagnostics.status, 'failed');
  assert.equal(result.live.status, 'unavailable');
});
