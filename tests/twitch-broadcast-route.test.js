import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { encryptTwitchToken } from '../src/core/twitch-crypto.ts';
import { hashSessionToken } from '../src/core/auth/session.ts';

const SITE = 'site-default';
const CLIENT = 'broadcast-client';
const SECRET = 'broadcast-secret';
const KEY = 'broadcast-encryption-key';
const ACCESS = 'connected-broadcaster-token';

test('Twitch broadcast management is admin/site/scope/origin-bound and never returns provider secrets', async t => {
  // Keep write fixtures in the future relative to the real runner clock.
  const scheduleBase=Date.now();
  const scheduleTime=(days,hours=0)=>new Date(scheduleBase+days*86400000+hours*3600000).toISOString();
  const rawDb = new DatabaseSync(':memory:');
  t.after(() => rawDb.close());
  rawDb.exec(`
    CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT);
    INSERT INTO sites VALUES('site-default','active');
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
    CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,expires_at TEXT);
    CREATE TABLE site_twitch_connections(
      id TEXT PRIMARY KEY,site_id TEXT,connected_by_user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,
      access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,
      scopes_json TEXT,access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,
      refresh_lock_token TEXT,refresh_lock_until TEXT
    );
    CREATE TABLE audit_log(id TEXT PRIMARY KEY,user_id TEXT,action TEXT,entity_type TEXT,entity_id TEXT,metadata_json TEXT);
    INSERT INTO users VALUES ('admin','admin@example.test','Admin','admin',1),('viewer','viewer@example.test','Viewer','viewer',1);
  `);
  for (const [user, cookie] of [['admin', 'admin-cookie'], ['viewer', 'viewer-cookie']]) {
    rawDb.prepare('INSERT INTO sessions VALUES (?,?,?)').run(await hashSessionToken(cookie), user, '2999-01-01T00:00:00Z');
  }
  const access = await encryptTwitchToken(KEY, ACCESS);
  const refresh = await encryptTwitchToken(KEY, 'connected-refresh-token');
  const scopes = ['channel:manage:schedule'];
  const insertConnection = () => rawDb.prepare(`INSERT OR REPLACE INTO site_twitch_connections
    (id,site_id,connected_by_user_id,broadcaster_id,broadcaster_login,access_token_ciphertext,access_token_iv,
     refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status,last_validated_at,updated_at,refresh_lock_token,refresh_lock_until)
    VALUES ('twitch-site-connection',?,'admin','1144260301','sanci9517',?,?,?,?,?,?,'connected',?,CURRENT_TIMESTAMP,NULL,NULL)`)
    .run(SITE, access.ciphertext, access.iv, refresh.ciphertext, refresh.iv, JSON.stringify(scopes), new Date(Date.now() + 3_600_000).toISOString(), new Date().toISOString());
  insertConnection();
  const DB = {
    prepare(sql) {
      const statement = rawDb.prepare(sql);
      let params = [];
      return {
        sql,
        bind(...values) { params = values; this.params = values; return this; },
        async first() { return statement.get(...params) ?? null; },
        async run() { return statement.run(...params); }
      };
    },
    async batch(statements) {
      return statements.map(item => {
        const values = item.params || [];
        const result = rawDb.prepare(item.sql).run(...values);
        return { meta: { changes: result.changes } };
      });
    }
  };
  const env = { DB, SITE_MEMBERSHIP_ENFORCEMENT: 'disabled', TWITCH_CLIENT_ID: CLIENT, TWITCH_CLIENT_SECRET: SECRET, TWITCH_TOKEN_ENCRYPTION_KEY: KEY };
  const calls = [];
  let helixStatus = 200;
  let failPatchTransport = false;
  let patchStatus = 204;
  let failMarkerTransport = false;
  let failClipTransport = false;
  let clipHttpStatus = 202;
  let scheduleStatus = 200;
  let failScheduleTransport = false;
  let commercialStatus = 200;
  let failCommercialTransport = false;
  let adsStatus = 200;
  let failAdsTransport = false;
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async (target, init) => {
    const url = new URL(String(target));
    calls.push({ url, init });
    if (url.pathname === '/helix/schedule' && (init.method || 'GET') === 'GET') {
      if (failScheduleTransport) throw new TypeError('simulated lost Twitch schedule response');
      if (scheduleStatus !== 200) return new Response('private Twitch schedule response', { status: scheduleStatus });
      if (url.searchParams.get('id') === 'once+/=') return Response.json({ data: { segments: [{ id: 'once+/=', start_time: scheduleTime(2), end_time: scheduleTime(2,2), title: 'One-off', canceled_until: null, category: null, is_recurring: false }] } });
      return Response.json({ data: { segments: [{ id: 'weekly-123', start_time: '2026-12-05T18:00:00Z', end_time: '2026-12-05T20:00:00Z', title: 'Weekly stream', canceled_until: null, category: { id: '509658', name: 'Just Chatting', secret: 'private' }, is_recurring: true, broadcaster_id: 'private' }], vacation: null }, pagination: url.searchParams.has('id') ? {} : { cursor: 'private-cursor' } });
    }
    if (url.pathname === '/helix/schedule/segment') {
      if (failScheduleTransport) throw new TypeError('simulated lost Twitch schedule mutation response');
      if (scheduleStatus !== 200) return new Response('private Twitch schedule response', { status: scheduleStatus });
      if (init.method === 'POST') return Response.json({ data: { segments: [{ id: 'created-456', start_time: JSON.parse(init.body).start_time, end_time: scheduleTime(2,1), title: 'New stream', canceled_until: null, category: null, is_recurring: false, private: 'drop' }] } });
      return new Response(null, { status: 204 });
    }
    if (url.pathname === '/helix/schedule/settings') {
      if (failScheduleTransport) throw new TypeError('simulated lost Twitch vacation response');
      if (scheduleStatus !== 200) return new Response('private Twitch schedule response', { status: scheduleStatus });
      return new Response(null, { status: 204 });
    }
    if (url.pathname === '/helix/channels/commercial') {
      if (failCommercialTransport) throw new TypeError('simulated lost commercial response');
      if (commercialStatus !== 200) return new Response('private Twitch commercial response', { status: commercialStatus, headers: commercialStatus === 429 ? { 'Retry-After': '120' } : {} });
      return Response.json({ data: [{ length: JSON.parse(init.body).length, message: 'Commercial started', retry_after: 300, access_token: 'must-not-leak' }] });
    }
    if (url.pathname === '/helix/channels/ads') {
      if (failAdsTransport) throw new TypeError('simulated lost Twitch ads response');
      if (adsStatus !== 200) return new Response('private Twitch ads response', { status: adsStatus });
      return Response.json({ data: [{ snooze_count: 2, snooze_refresh_at: 1700000100, next_ad_at: 1700000200, duration: 90, last_ad_at: 1700000000, preroll_free_time: 75, private: 'do-not-return' }] });
    }
    if (url.pathname === '/helix/channels/ads/schedule/snooze') {
      if (failAdsTransport) throw new TypeError('simulated lost Twitch ads snooze response');
      if (adsStatus !== 200) return new Response('private Twitch ads response', { status: adsStatus });
      return Response.json({ data: [{ snooze_count: 1, snooze_refresh_at: 1700000500, next_ad_at: 1700000800, private: 'do-not-return' }] });
    }
    if (helixStatus === 403) return Response.json({ message: 'private upstream detail and token=secret' }, { status: 403 });
    if (url.pathname.endsWith('/search/categories')) return Response.json({ data: [{ id: '509658', name: 'Just Chatting', box_art_url: 'private-provider-field', internal: 'must not escape' }] });
    if (url.pathname.endsWith('/streams/markers')) {
      if (failMarkerTransport) throw new TypeError('simulated lost Twitch marker response');
      return Response.json({ data: [{ id: 'marker-123', created_at: '2026-12-04T11:00:00Z', position_seconds: 321, url: 'https://private.example/token=secret' }] });
    }
    if (url.pathname === '/helix/videos') return Response.json({ data: [{ id: '123456789', user_id: '1144260301', type: 'archive', duration: '1h2m3s', private: 'provider-only' }] });
    if (url.pathname === '/helix/videos/clips') {
      if (failClipTransport) throw new TypeError('simulated lost Twitch VOD clip response');
      if (clipHttpStatus !== 202) return new Response('private Twitch response', { status: clipHttpStatus });
      return Response.json({ data: [{ id: 'MomentSlug-123', edit_url: 'https://www.twitch.tv/sanci9517/clip/MomentSlug-123', provider_secret: 'private' }] }, { status: 202 });
    }
    if (url.pathname.endsWith('/clips')) {
      if (failClipTransport) throw new TypeError('simulated lost Twitch clip response');
      if (clipHttpStatus !== 202) return new Response('private Twitch response', { status: clipHttpStatus });
      return Response.json({ data: [{ id: 'FunPoisedGiraffe-KDy2fwLNuUEHU', edit_url: 'https://clips.twitch.tv/FunPoisedGiraffe-KDy2fwLNuUEHU/edit', provider_secret: 'private' }] }, { status: 202 });
    }
    if (url.pathname.endsWith('/channels') && init.method === 'PATCH') {
      if (failPatchTransport) throw new TypeError('simulated lost Twitch response');
      return new Response(null, { status: patchStatus });
    }
    if (url.pathname.endsWith('/channels')) return Response.json({ data: [{ broadcaster_id: '1144260301', title: 'Current title', game_id: '509658', game_name: 'Just Chatting', tags: ['Gaming', 'Árvíztűrő'], broadcaster_name: 'private name' }] });
    throw new Error('Unexpected Twitch API path');
  };
  t.after(() => { globalThis.fetch = oldFetch; });
  const { socialProviderRoute } = await import('../src/routes/integrations/social.ts');
  const request = (user, path, init = {}) => new Request(`https://creator.test/api/integrations/twitch/${path}`, {
    ...init,
    headers: { Cookie: `sanci9517_session=${user}-cookie`, ...(init.headers || {}) }
  });

  assert.equal((await socialProviderRoute(request('viewer', 'broadcast'), env, 'twitch', 'broadcast', 'site-default')).status, 403);
  const requestedScopes = await socialProviderRoute(request('admin', 'connection'), env, 'twitch', 'connection', 'site-default');
  assert.equal(requestedScopes.status, 200);
  assert.equal((await socialProviderRoute(request('admin', 'broadcast'), env, 'twitch', 'broadcast', 'site-default')).status, 403, 'the current saved connection lacks the broadcast-write consent');
  const categoriesWithoutBroadcastScope = await socialProviderRoute(request('admin', 'categories?q=Just'), env, 'twitch', 'categories', 'site-default');
  assert.equal(categoriesWithoutBroadcastScope.status, 200, 'public category search does not require the separate live-broadcast write scope');
  const noCommercialScope = await socialProviderRoute(request('admin', 'commercial', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ length: 30, confirmed: true }) }), env, 'twitch', 'commercial', 'site-default');
  assert.equal(noCommercialScope.status, 403, 'commercials require the separately granted channel:edit:commercial scope');
  assert.equal((await socialProviderRoute(request('admin', 'ads'), env, 'twitch', 'ads', 'site-default')).status, 403, 'ad schedule reads require the exact channel:read:ads scope');
  assert.equal((await socialProviderRoute(request('admin', 'markers', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: '{}' }), env, 'twitch', 'markers', 'site-default')).status, 403,
    'stream markers require the same explicitly consented channel:manage:broadcast scope');
  assert.equal((await socialProviderRoute(request('admin', 'clips', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: '{}' }), env, 'twitch', 'clips', 'site-default')).status, 403,
    'clip creation requires its separate explicitly consented clips:edit scope');
  assert.equal((await socialProviderRoute(request('admin', 'vod-clips', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ vodId: '123456789', title: 'Moment', duration: 30, vodOffset: 300 }) }), env, 'twitch', 'vod-clips', 'site-default')).status, 403,
    'VOD clip creation requires the distinct Twitch channel:manage:clips consent');
  assert.equal(calls.filter(call => call.url.pathname === '/helix/channels').length, 0, 'no channel mutation or private channel read is sent without its exact Twitch scope');

  scopes.push('channel:manage:broadcast');
  scopes.push('channel:edit:commercial');
  rawDb.prepare('UPDATE site_twitch_connections SET scopes_json=? WHERE id=?').run(JSON.stringify(scopes), 'twitch-site-connection');
  const viewerSearch = await socialProviderRoute(request('viewer', 'categories?q=Just'), env, 'twitch', 'categories', 'site-default');
  assert.equal(viewerSearch.status, 403, 'non-admin users cannot search or invoke connected-account APIs');
  assert.equal((await categoriesWithoutBroadcastScope.json()).data.items[0].name, 'Just Chatting');
  const shortQuery = await socialProviderRoute(request('admin', 'categories?q=x'), env, 'twitch', 'categories', 'site-default');
  assert.equal(shortQuery.status, 400);
  assert.equal(calls.filter(call => call.url.pathname.endsWith('/search/categories')).length, 1, 'invalid category searches do not reach Twitch');

  const categories = await socialProviderRoute(request('admin', 'categories?q=Just%20Chatting'), env, 'twitch', 'categories', 'site-default');
  assert.equal(categories.status, 200);
  assert.deepEqual((await categories.json()).data.items, [{ id: '509658', name: 'Just Chatting' }]);
  const categoryCall = calls.at(-1);
  assert.equal(categoryCall.url.searchParams.get('query'), 'Just Chatting');
  assert.equal(categoryCall.url.searchParams.get('first'), '20');
  assert.equal(categoryCall.init.headers.Authorization, `Bearer ${ACCESS}`);
  assert.equal(categoryCall.init.redirect, 'manual');

  const info = await socialProviderRoute(request('admin', 'broadcast'), env, 'twitch', 'broadcast', 'site-default');
  assert.equal(info.status, 200);
  const infoPayload = await info.json();
  assert.deepEqual(infoPayload.data.channel, { title: 'Current title', categoryId: '509658', categoryName: 'Just Chatting', tags: ['Gaming', 'Árvíztűrő'] });
  assert.doesNotMatch(JSON.stringify(infoPayload), /broadcaster_name|private name|accessToken|user-token|broadcast-secret/u);

  const noOrigin = await socialProviderRoute(request('admin', 'broadcast', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Should not update' }) }), env, 'twitch', 'broadcast', 'site-default');
  assert.equal(noOrigin.status, 403);
  assert.equal(calls.filter(call => call.init.method === 'PATCH').length, 0);
  const invalid = await socialProviderRoute(request('admin', 'broadcast', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Changed', extra: 'unexpected' }) }), env, 'twitch', 'broadcast', 'site-default');
  assert.equal(invalid.status, 400);
  const blankTitle = await socialProviderRoute(request('admin', 'broadcast', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ title: '   ' }) }), env, 'twitch', 'broadcast', 'site-default');
  assert.equal(blankTitle.status, 400, 'empty and whitespace-only Twitch titles are rejected before the provider call');
  assert.equal(calls.filter(call => call.init.method === 'PATCH').length, 0);
  const oversized = await socialProviderRoute(request('admin', 'broadcast', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json', 'Content-Length': '4097' }, body: JSON.stringify({ title: 'x' }) }), env, 'twitch', 'broadcast', 'site-default');
  assert.equal(oversized.status, 413);
  assert.equal(calls.filter(call => call.init.method === 'PATCH').length, 0, 'oversized bodies fail before any provider mutation');

  const beforeInvalidTags = calls.filter(call => call.init.method === 'PATCH').length;
  for (const tags of [Array(11).fill('tag'), ['has space'], ['punctuation!'], ['A', 'a']]) {
    const invalidTags = await socialProviderRoute(request('admin', 'broadcast', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ tags }) }), env, 'twitch', 'broadcast', 'site-default');
    assert.equal(invalidTags.status, 400);
  }
  assert.equal(calls.filter(call => call.init.method === 'PATCH').length, beforeInvalidTags, 'invalid Twitch tags are rejected before the provider write');

  for (const update of [{ title: 'New stream title' }, { categoryId: '509658' }, { categoryId: '0' }, { tags: ['Gaming', 'Árvíztűrő'] }]) {
    const saved = await socialProviderRoute(request('admin', 'broadcast', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify(update) }), env, 'twitch', 'broadcast', 'site-default');
    assert.equal(saved.status, 200);
    assert.deepEqual((await saved.json()).data.updated, [Object.keys(update)[0]]);
  }
  const patches = calls.filter(call => call.init.method === 'PATCH');
  assert.deepEqual(patches.map(call => JSON.parse(call.init.body)), [{ title: 'New stream title' }, { game_id: '509658' }, { game_id: '0' }, { tags: ['Gaming', 'Árvíztűrő'] }]);
  assert.ok(patches.every(call => call.url.searchParams.get('broadcaster_id') === '1144260301'), 'the patched broadcaster comes only from the site-owned validated connection');
  assert.ok(patches.every(call => call.init.headers.Authorization === `Bearer ${ACCESS}` && call.init.redirect === 'manual'));
  const audit = rawDb.prepare('SELECT action,entity_id,metadata_json FROM audit_log').all();
  assert.equal(audit.length, 4);
  assert.ok(audit.every(row => row.action === 'integration.twitch.broadcast.update_requested' && !row.metadata_json.includes('New stream title') && !row.metadata_json.includes('Árvíztűrő')));
  assert.doesNotMatch(JSON.stringify(await rawDb.prepare('SELECT * FROM audit_log').all()), /connected-broadcaster-token|broadcast-secret/u);

  assert.equal((await socialProviderRoute(request('viewer', 'commercial', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ length: 30, confirmed: true }) }), env, 'twitch', 'commercial', 'site-default')).status, 403,
    'commercials are site-admin-only');
  assert.equal((await socialProviderRoute(request('admin', 'commercial'), env, 'twitch', 'commercial', 'site-default')).status, 405);
  assert.equal((await socialProviderRoute(request('admin', 'commercial', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ length: 30, confirmed: true }) }), env, 'twitch', 'commercial', 'site-default')).status, 403,
    'starting an ad requires same-origin protection');
  const unconfirmedCommercial = await socialProviderRoute(request('admin', 'commercial', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ length: 30, confirmed: false }) }), env, 'twitch', 'commercial', 'site-default');
  assert.equal(unconfirmedCommercial.status, 400);
  assert.equal(calls.filter(call => call.url.pathname === '/helix/channels/commercial').length, 0,
    'missing scope, non-admin, cross-origin, and unconfirmed requests are blocked before Helix');
  const commercialResponse = await socialProviderRoute(request('admin', 'commercial', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ length: 60, confirmed: true }) }), env, 'twitch', 'commercial', 'site-default');
  assert.equal(commercialResponse.status, 200);
  const commercialPayload = await commercialResponse.json();
  assert.deepEqual(commercialPayload.data.commercial, { length: 60, message: 'Commercial started', retryAfter: 300 });
  assert.doesNotMatch(JSON.stringify(commercialPayload), /must-not-leak|connected-broadcaster-token|broadcast-secret/u);
  const commercialCall = calls.filter(call => call.url.pathname === '/helix/channels/commercial').at(-1);
  assert.equal(commercialCall.url.searchParams.has('broadcaster_id'), false);
  assert.deepEqual(JSON.parse(commercialCall.init.body), { broadcaster_id: '1144260301', length: 60 });
  assert.equal(commercialCall.init.headers.Authorization, `Bearer ${ACCESS}`);
  const commercialAudit = rawDb.prepare("SELECT action,entity_id,metadata_json FROM audit_log WHERE action='integration.twitch.commercial.start_requested'").all();
  assert.deepEqual(commercialAudit.map(row => ({ action: row.action, entity_id: row.entity_id, metadata_json: JSON.parse(row.metadata_json) })), [{ action: 'integration.twitch.commercial.start_requested', entity_id: `${SITE}:1144260301`, metadata_json: { length: 60 } }]);

  scopes.push('channel:read:ads', 'channel:manage:ads');
  rawDb.prepare('UPDATE site_twitch_connections SET scopes_json=? WHERE id=?').run(JSON.stringify(scopes), 'twitch-site-connection');
  const adRead = await socialProviderRoute(request('admin', 'ads'), env, 'twitch', 'ads', 'site-default');
  assert.equal(adRead.status, 200);
  const adReadPayload = await adRead.json();
  assert.deepEqual(adReadPayload.data.schedule, { snoozeCount: 2, snoozeRefreshAt: 1700000100, nextAdAt: 1700000200, duration: 90, lastAdAt: 1700000000, prerollFreeTime: 75 });
  const adReadCall = calls.filter(call => call.url.pathname === '/helix/channels/ads').at(-1);
  assert.equal(adReadCall.url.searchParams.get('broadcaster_id'), '1144260301', 'the ads API broadcaster always comes from the site-owned connection');
  assert.equal(adReadCall.init.method || 'GET', 'GET');
  assert.doesNotMatch(JSON.stringify(adReadPayload), /do-not-return|connected-broadcaster-token/u);
  assert.equal((await socialProviderRoute(request('viewer', 'ads'), env, 'twitch', 'ads', 'site-default')).status, 403, 'ad schedule reads remain site-admin only');
  assert.equal((await socialProviderRoute(request('admin', 'ads', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirmed: true }) }), env, 'twitch', 'ads', 'site-default')).status, 403, 'ad snoozes require same-origin protection');
  assert.equal((await socialProviderRoute(request('admin', 'ads', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ confirmed: false }) }), env, 'twitch', 'ads', 'site-default')).status, 400);
  assert.equal((await socialProviderRoute(request('admin', 'ads', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ confirmed: true, broadcasterId: 'other' }) }), env, 'twitch', 'ads', 'site-default')).status, 400);
  const snoozed = await socialProviderRoute(request('admin', 'ads', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ confirmed: true }) }), env, 'twitch', 'ads', 'site-default');
  assert.equal(snoozed.status, 200);
  assert.deepEqual((await snoozed.json()).data.snooze, { snoozeCount: 1, snoozeRefreshAt: 1700000500, nextAdAt: 1700000800 });
  const snoozeCall = calls.filter(call => call.url.pathname === '/helix/channels/ads/schedule/snooze').at(-1);
  assert.equal(snoozeCall.url.searchParams.get('broadcaster_id'), '1144260301');
  assert.equal(snoozeCall.init.method, 'POST');
  assert.equal(snoozeCall.init.body, undefined);
  assert.deepEqual(JSON.parse(rawDb.prepare("SELECT metadata_json FROM audit_log WHERE action='integration.twitch.ads.snooze_requested'").get().metadata_json), {});
  failAdsTransport = true;
  const uncertainSnooze = await socialProviderRoute(request('admin', 'ads', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ confirmed: true }) }), env, 'twitch', 'ads', 'site-default');
  assert.equal(uncertainSnooze.status, 502, 'an ambiguous non-idempotent snooze response is not retried');
  assert.equal(calls.filter(call => call.url.pathname === '/helix/channels/ads/schedule/snooze').length, 2);
  failAdsTransport = false;
  scopes.splice(scopes.indexOf('channel:manage:ads'), 1);
  rawDb.prepare('UPDATE site_twitch_connections SET scopes_json=? WHERE id=?').run(JSON.stringify(scopes), 'twitch-site-connection');
  const snoozeWithoutManage = await socialProviderRoute(request('admin', 'ads', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ confirmed: true }) }), env, 'twitch', 'ads', 'site-default');
  assert.equal(snoozeWithoutManage.status, 403, 'read-scope consent never grants the ad snooze mutation');
  assert.equal((await socialProviderRoute(request('admin', 'ads'), env, 'twitch', 'ads', 'site-default')).status, 200, 'schedule reading works independently from the ads mutation scope');

  assert.equal((await socialProviderRoute(request('viewer', 'markers', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: '{}' }), env, 'twitch', 'markers', 'site-default')).status, 403,
    'viewers cannot create broadcaster markers');
  assert.equal((await socialProviderRoute(request('admin', 'markers'), env, 'twitch', 'markers', 'site-default')).status, 405,
    'marker creation is explicit POST only');
  const markerNoOrigin = await socialProviderRoute(request('admin', 'markers', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }), env, 'twitch', 'markers', 'site-default');
  assert.equal(markerNoOrigin.status, 403);
  const markerInvalid = await socialProviderRoute(request('admin', 'markers', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ description: 'safe', broadcasterId: 'other-channel' }) }), env, 'twitch', 'markers', 'site-default');
  assert.equal(markerInvalid.status, 400, 'client-supplied broadcaster IDs and extra fields are rejected');
  const markerOversized = await socialProviderRoute(request('admin', 'markers', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json', 'Content-Length': '4097' }, body: '{}' }), env, 'twitch', 'markers', 'site-default');
  assert.equal(markerOversized.status, 413);
  assert.equal(calls.filter(call => call.url.pathname.endsWith('/streams/markers')).length, 0,
    'invalid, oversized, cross-origin and non-admin requests are rejected before reaching Twitch');
  const markerResponse = await socialProviderRoute(request('admin', 'markers', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ description: '  Highlight  ' }) }), env, 'twitch', 'markers', 'site-default');
  assert.equal(markerResponse.status, 200);
  const markerPayload = await markerResponse.json();
  assert.deepEqual(markerPayload.data.marker, { id: 'marker-123', createdAt: '2026-12-04T11:00:00.000Z', positionSeconds: 321, description: 'Highlight' });
  assert.doesNotMatch(JSON.stringify(markerPayload), /private\.example|secret|connected-broadcaster-token/u);
  const markerCall = calls.filter(call => call.url.pathname.endsWith('/streams/markers')).at(-1);
  assert.equal(markerCall.url.search, '', 'the official marker endpoint takes broadcaster ID in the JSON body');
  assert.equal(markerCall.init.method, 'POST');
  assert.equal(markerCall.init.redirect, 'manual');
  assert.deepEqual(JSON.parse(markerCall.init.body), { user_id: '1144260301', description: 'Highlight' },
    'broadcaster identity comes only from the site-owned validated Twitch connection');
  assert.equal(markerCall.init.headers.Authorization, `Bearer ${ACCESS}`);
  const markerAudit = rawDb.prepare("SELECT action,entity_id,metadata_json FROM audit_log WHERE action='integration.twitch.marker.create_requested'").all();
  assert.equal(markerAudit.length, 1);
  assert.equal(markerAudit[0].entity_id, `${SITE}:1144260301`);
  assert.deepEqual(JSON.parse(markerAudit[0].metadata_json), { descriptionProvided: true });
  assert.doesNotMatch(JSON.stringify(markerAudit), /Highlight|connected-broadcaster-token|broadcast-secret/u);

  helixStatus = 403;
  const providerDenied = await socialProviderRoute(request('admin', 'broadcast'), env, 'twitch', 'broadcast', 'site-default');
  assert.equal(providerDenied.status, 403);
  const deniedBody = await providerDenied.text();
  assert.match(deniedBody, /TWITCH_BROADCAST_SCOPE_REQUIRED/u);
  assert.doesNotMatch(deniedBody, /private upstream detail|secret/u);

  helixStatus = 200;
  failPatchTransport = true;
  const beforeUnconfirmed = calls.filter(call => call.init.method === 'PATCH').length;
  const unconfirmed = await socialProviderRoute(request('admin', 'broadcast', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Maybe updated' }) }), env, 'twitch', 'broadcast', 'site-default');
  assert.equal(unconfirmed.status, 502);
  assert.equal((await unconfirmed.json()).error.code, 'TWITCH_BROADCAST_RESULT_UNCONFIRMED');
  assert.equal(calls.filter(call => call.init.method === 'PATCH').length, beforeUnconfirmed + 1,
    'a lost Twitch response is surfaced as unconfirmed and the Worker never retries the write');
  failPatchTransport = false;
  patchStatus = 500;
  const uncertainProviderWrite = await socialProviderRoute(request('admin', 'broadcast', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ tags: ['MaybeCommitted'] }) }), env, 'twitch', 'broadcast', 'site-default');
  assert.equal(uncertainProviderWrite.status, 502);
  assert.equal((await uncertainProviderWrite.json()).error.code, 'TWITCH_BROADCAST_RESULT_UNCONFIRMED');
  assert.equal(calls.filter(call => call.init.method === 'PATCH').length, beforeUnconfirmed + 2, 'the Worker does not retry the 5xx PATCH');
  const finalAudit = rawDb.prepare('SELECT action,metadata_json FROM audit_log').all();
  assert.equal(finalAudit.length, 10, 'each explicitly requested write is audited once, including uncertain responses');
  assert.doesNotMatch(JSON.stringify(finalAudit), /Maybe updated|MaybeCommitted|Árvíztűrő|Highlight|connected-broadcaster-token|broadcast-secret/u);

  failMarkerTransport = true;
  const markerCallsBeforeUnconfirmed = calls.filter(call => call.url.pathname.endsWith('/streams/markers')).length;
  const markerUnconfirmed = await socialProviderRoute(request('admin', 'markers', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ description: 'Maybe created' }) }), env, 'twitch', 'markers', 'site-default');
  assert.equal(markerUnconfirmed.status, 502);
  assert.equal((await markerUnconfirmed.json()).error.code, 'TWITCH_MARKER_RESULT_UNCONFIRMED');
  assert.equal(calls.filter(call => call.url.pathname.endsWith('/streams/markers')).length, markerCallsBeforeUnconfirmed + 1,
    'a lost marker response is not retried automatically because Twitch marker creation is not idempotent');
  const finalRows = rawDb.prepare('SELECT action,metadata_json FROM audit_log').all();
  assert.equal(finalRows.length, 11);
  assert.doesNotMatch(JSON.stringify(finalRows), /Maybe created|Highlight|connected-broadcaster-token|broadcast-secret/u);

  assert.equal((await socialProviderRoute(request('admin', 'clips', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }), env, 'twitch', 'clips', 'site-default')).status, 403,
    'clip creation requires the exact same-origin header');
  assert.equal((await socialProviderRoute(request('admin', 'clips'), env, 'twitch', 'clips', 'site-default')).status, 405,
    'clip creation is an explicit POST only');
  const invalidClip = await socialProviderRoute(request('admin', 'clips', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ duration: 30, broadcasterId: 'other-channel' }) }), env, 'twitch', 'clips', 'site-default');
  assert.equal(invalidClip.status, 400, 'client-supplied broadcaster IDs and extra properties are rejected');
  const oversizedClip = await socialProviderRoute(request('admin', 'clips', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json', 'Content-Length': '4097' }, body: '{}' }), env, 'twitch', 'clips', 'site-default');
  assert.equal(oversizedClip.status, 413);
  assert.equal(calls.filter(call => call.url.pathname.endsWith('/clips')).length, 0,
    'CSRF, method, malformed and oversized clip requests do not reach Twitch');

  scopes.push('clips:edit');
  rawDb.prepare('UPDATE site_twitch_connections SET scopes_json=? WHERE id=?').run(JSON.stringify(scopes), 'twitch-site-connection');
  const clipResponse = await socialProviderRoute(request('admin', 'clips', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ title: '  Highlight  ', duration: 45 }) }), env, 'twitch', 'clips', 'site-default');
  assert.equal(clipResponse.status, 200);
  const clipPayload = await clipResponse.json();
  assert.deepEqual(clipPayload.data.clip, { id: 'FunPoisedGiraffe-KDy2fwLNuUEHU', url: 'https://clips.twitch.tv/FunPoisedGiraffe-KDy2fwLNuUEHU', editUrl: 'https://clips.twitch.tv/FunPoisedGiraffe-KDy2fwLNuUEHU/edit', duration: 45 });
  assert.doesNotMatch(JSON.stringify(clipPayload), /provider_secret|private|connected-broadcaster-token|broadcast-secret/u);
  const clipCall = calls.filter(call => call.url.pathname.endsWith('/clips')).at(-1);
  assert.equal(clipCall.url.searchParams.get('broadcaster_id'), '1144260301', 'the broadcaster comes only from the site-owned Twitch connection');
  assert.equal(clipCall.url.searchParams.get('title'), 'Highlight');
  assert.equal(clipCall.url.searchParams.get('duration'), '45');
  assert.equal(clipCall.init.method, 'POST');
  assert.equal(clipCall.init.redirect, 'manual');
  assert.equal(clipCall.init.headers.Authorization, `Bearer ${ACCESS}`);
  const clipAudit = rawDb.prepare("SELECT action,entity_id,metadata_json FROM audit_log WHERE action='integration.twitch.clip.create_requested'").all();
  assert.equal(clipAudit.length, 1);
  assert.equal(clipAudit[0].entity_id, `${SITE}:1144260301`);
  assert.deepEqual(JSON.parse(clipAudit[0].metadata_json), { titleProvided: true, duration: 45 });
  assert.doesNotMatch(JSON.stringify(clipAudit), /Highlight|connected-broadcaster-token|broadcast-secret/u);

  clipHttpStatus = 403;
  const restrictedClip = await socialProviderRoute(request('admin', 'clips', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: '{}' }), env, 'twitch', 'clips', 'site-default');
  assert.equal(restrictedClip.status, 409, 'channel-level clip restrictions are surfaced without leaking Twitch body details');
  assert.equal((await restrictedClip.json()).error.code, 'TWITCH_CLIP_NOT_AVAILABLE');
  clipHttpStatus = 202;
  failClipTransport = true;
  const clipCallsBeforeUnconfirmed = calls.filter(call => call.url.pathname.endsWith('/clips')).length;
  const unconfirmedClip = await socialProviderRoute(request('admin', 'clips', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: '{}' }), env, 'twitch', 'clips', 'site-default');
  assert.equal(unconfirmedClip.status, 502);
  assert.equal((await unconfirmedClip.json()).error.code, 'TWITCH_CLIP_RESULT_UNCONFIRMED');
  assert.equal(calls.filter(call => call.url.pathname.endsWith('/clips')).length, clipCallsBeforeUnconfirmed + 1,
    'a lost asynchronous clip-creation response is never retried automatically');
  failClipTransport = false;
  scopes.push('channel:manage:clips');
  rawDb.prepare('UPDATE site_twitch_connections SET scopes_json=? WHERE id=?').run(JSON.stringify(scopes), 'twitch-site-connection');
  const invalidVodId = await socialProviderRoute(request('admin', 'vod-clips', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ vodId: 'other', title: 'Moment', duration: 30, vodOffset: 300, broadcasterId: 'other' }) }), env, 'twitch', 'vod-clips', 'site-default');
  assert.equal(invalidVodId.status, 400, 'client broadcaster IDs and malformed VOD IDs cannot select another creator account');
  assert.equal((await socialProviderRoute(request('admin', 'vod-clips', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ vodId: '123456789', title: 'Moment', duration: 30, vodOffset: 300 }) }), env, 'twitch', 'vod-clips', 'site-default')).status, 403,
    'VOD clip writes require an exact same-origin header');
  const vodClipResponse = await socialProviderRoute(request('admin', 'vod-clips', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ vodId: '123456789', title: '  Archive highlight  ', duration: 30, vodOffset: 300 }) }), env, 'twitch', 'vod-clips', 'site-default');
  assert.equal(vodClipResponse.status, 200);
  const vodClipPayload = await vodClipResponse.json();
  assert.deepEqual(vodClipPayload.data.clip, { id: 'MomentSlug-123', url: 'https://www.twitch.tv/sanci9517/clip/MomentSlug-123', editUrl: 'https://www.twitch.tv/sanci9517/clip/MomentSlug-123', duration: 30, vodId: '123456789', vodOffset: 300 });
  assert.doesNotMatch(JSON.stringify(vodClipPayload), /provider_secret|private|connected-broadcaster-token|broadcast-secret|Archive highlight/u);
  const vodRead = calls.find(call => call.url.pathname === '/helix/videos');
  assert.equal(vodRead.url.searchParams.get('id'), '123456789');
  assert.equal(vodRead.url.searchParams.get('user_id'), null, 'Get Videos ID and user_id are mutually exclusive; the returned owner is verified before write');
  const vodWrite = calls.find(call => call.url.pathname === '/helix/videos/clips');
  assert.deepEqual(Object.fromEntries(vodWrite.url.searchParams), { broadcaster_id: '1144260301', editor_id: '1144260301', vod_id: '123456789', vod_offset: '300', duration: '30', title: 'Archive highlight' });
  assert.equal(vodWrite.init.method, 'POST');
  assert.equal(vodWrite.init.redirect, 'manual');
  const vodAudit = rawDb.prepare("SELECT action,metadata_json FROM audit_log WHERE action='integration.twitch.vod_clip.create_requested'").all();
  assert.equal(vodAudit.length, 1);
  assert.deepEqual(JSON.parse(vodAudit[0].metadata_json), { duration: 30, vodOffset: 300 });
  assert.doesNotMatch(JSON.stringify(vodAudit), /Archive highlight|123456789|connected-broadcaster-token/u);
  const allAudits = rawDb.prepare('SELECT action,metadata_json FROM audit_log').all();
  assert.equal(allAudits.length, 15);
  assert.doesNotMatch(JSON.stringify(allAudits), /Highlight|connected-broadcaster-token|broadcast-secret|private Twitch response/u);

  const scheduleRead = await socialProviderRoute(request('admin', 'schedule?cursor=opaque-page-token'), env, 'twitch', 'schedule', 'site-default');
  assert.equal(scheduleRead.status, 200);
  const schedulePayload = await scheduleRead.json();
  assert.deepEqual(schedulePayload.data.schedule, {
    segments: [{ id: 'weekly-123', startAt: '2026-12-05T18:00:00.000Z', endAt: '2026-12-05T20:00:00.000Z', title: 'Weekly stream', canceledUntil: null, categoryId: '509658', categoryName: 'Just Chatting', isRecurring: true }], vacation: null, hasMore: true, cursor: 'private-cursor'
  });
  const scheduleGetCall = calls.at(-1);
  assert.equal(scheduleGetCall.url.searchParams.get('broadcaster_id'), '1144260301');
  assert.equal(scheduleGetCall.url.searchParams.get('after'), 'opaque-page-token');
  assert.equal(scheduleGetCall.init.headers.Authorization, `Bearer ${ACCESS}`);
  assert.doesNotMatch(JSON.stringify(schedulePayload), /private Twitch schedule response/u);
  const filteredSchedule=await socialProviderRoute(request('admin','schedule?start_time=2026-12-04T00%3A00%3A00Z&first=1'),env,'twitch','schedule', 'site-default');
  assert.equal(filteredSchedule.status,200);assert.equal(calls.at(-1).url.searchParams.get('start_time'),'2026-12-04T00:00:00.000Z');assert.equal(calls.at(-1).url.searchParams.get('first'),'1');
  const exactSchedule=await socialProviderRoute(request('admin','schedule?id=once%2B%2F%3D'),env,'twitch','schedule', 'site-default');
  assert.equal(exactSchedule.status,200);assert.equal(calls.at(-1).url.searchParams.get('id'),'once+/=');
  assert.equal((await socialProviderRoute(request('admin','schedule?id=weekly-123&cursor=x'),env,'twitch','schedule', 'site-default')).status,400);
  const badCursor = await socialProviderRoute(request('admin', `schedule?cursor=${encodeURIComponent('bad\nvalue')}`), env, 'twitch', 'schedule', 'site-default');
  assert.equal(badCursor.status, 400);
  assert.equal((await socialProviderRoute(request('viewer', 'schedule'), env, 'twitch', 'schedule', 'site-default')).status, 403, 'only a site admin may read the connected channel schedule');

  scopes.splice(scopes.indexOf('channel:manage:schedule'), 1);
  rawDb.prepare('UPDATE site_twitch_connections SET scopes_json=? WHERE id=?').run(JSON.stringify(scopes), 'twitch-site-connection');
  const readableWithoutManage = await socialProviderRoute(request('admin', 'schedule'), env, 'twitch', 'schedule', 'site-default');
  assert.equal(readableWithoutManage.status, 200, 'Twitch schedule reads need a validated token but not channel:manage:schedule');
  const writesBeforeMissingScope = calls.filter(call => call.url.pathname === '/helix/schedule/segment').length;
  const noManageWrite = await socialProviderRoute(request('admin', 'schedule', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ startAt: scheduleTime(2), timezone: 'UTC', duration: 60, isRecurring: true }) }), env, 'twitch', 'schedule', 'site-default');
  assert.equal(noManageWrite.status, 403);
  assert.equal((await noManageWrite.json()).error.code, 'TWITCH_SCHEDULE_SCOPE_REQUIRED');
  assert.equal(calls.filter(call => call.url.pathname === '/helix/schedule/segment').length, writesBeforeMissingScope);
  scopes.push('channel:manage:schedule');
  rawDb.prepare('UPDATE site_twitch_connections SET scopes_json=? WHERE id=?').run(JSON.stringify(scopes), 'twitch-site-connection');

  const scheduleNoOrigin = await socialProviderRoute(request('admin', 'schedule', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ startAt: scheduleTime(2), timezone: 'UTC', duration: 60, isRecurring: true }) }), env, 'twitch', 'schedule', 'site-default');
  assert.equal(scheduleNoOrigin.status, 403);
  const scheduleBadDelete = await socialProviderRoute(request('admin', 'schedule', { method: 'DELETE', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: 'null' }), env, 'twitch', 'schedule', 'site-default');
  assert.equal(scheduleBadDelete.status, 400, 'malformed DELETE values are rejected instead of throwing');
  const scheduleCreate = await socialProviderRoute(request('admin', 'schedule', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ startAt: scheduleTime(2), timezone: 'UTC', duration: 60, isRecurring: true, title: 'Secret schedule title', categoryId: '509658' }) }), env, 'twitch', 'schedule', 'site-default');
  assert.equal(scheduleCreate.status, 200);
  assert.deepEqual((await scheduleCreate.json()).data.segment, { id: 'created-456', startAt: scheduleTime(2), endAt: scheduleTime(2,1), title: 'New stream', canceledUntil: null, categoryId: null, categoryName: null, isRecurring: false });
  const schedulePost = calls.find(call => call.url.pathname === '/helix/schedule/segment' && call.init.method === 'POST');
  assert.equal(schedulePost.url.searchParams.get('broadcaster_id'), '1144260301');
  assert.deepEqual(JSON.parse(schedulePost.init.body), { start_time: scheduleTime(2), timezone: 'UTC', duration: 60, is_recurring: true, title: 'Secret schedule title', category_id: '509658' });
  assert.equal(schedulePost.init.headers.Authorization, `Bearer ${ACCESS}`);
  assert.doesNotMatch(JSON.stringify((await rawDb.prepare("SELECT action,entity_id,metadata_json FROM audit_log WHERE action LIKE 'integration.twitch.schedule.%'").all())), /Secret schedule title|connected-broadcaster-token|broadcast-secret/u);

  const scheduleMissingConfirmation = await socialProviderRoute(request('admin', 'schedule', { method:'PATCH', headers:{Origin:'https://creator.test','Content-Type':'application/json'}, body:JSON.stringify({segmentId:'weekly-123',title:'Unconfirmed series edit'}) }), env,'twitch','schedule', 'site-default');
  assert.equal(scheduleMissingConfirmation.status,409);
  assert.equal((await scheduleMissingConfirmation.json()).error.code,'TWITCH_SCHEDULE_RECURRING_EDIT_CONFIRM_REQUIRED');
  const scheduleUpdate = await socialProviderRoute(request('admin', 'schedule', { method: 'PATCH', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ segmentId: 'weekly-123', title: 'Updated weekly title', duration: 90, confirmRecurringSeriesEdit:true }) }), env, 'twitch', 'schedule', 'site-default');
  assert.equal(scheduleUpdate.status, 200);
  const schedulePatch = calls.filter(call => call.url.pathname === '/helix/schedule/segment' && call.init.method === 'PATCH').at(-1);
  assert.equal(schedulePatch.url.searchParams.get('id'), 'weekly-123');
  assert.deepEqual(JSON.parse(schedulePatch.init.body), { title: 'Updated weekly title', duration: 90 });
  const reschedule = await socialProviderRoute(request('admin', 'schedule', { method: 'PATCH', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ segmentId: 'once+/=', startAt: scheduleTime(3), timezone: 'Europe/Budapest' }) }), env, 'twitch', 'schedule', 'site-default');
  assert.equal(reschedule.status, 200);
  const rescheduleLookup = calls.filter(call => call.url.pathname === '/helix/schedule' && call.url.searchParams.get('id') === 'once+/=').at(-1);
  assert.equal(rescheduleLookup.url.searchParams.get('broadcaster_id'), '1144260301', 'the server checks the selected segment against this broadcaster before editing its time');
  const reschedulePatch = calls.filter(call => call.url.pathname === '/helix/schedule/segment' && call.init.method === 'PATCH').at(-1);
  assert.deepEqual(JSON.parse(reschedulePatch.init.body), { start_time: scheduleTime(3), timezone: 'Europe/Budapest' });
  const unconfirmedCancel = await socialProviderRoute(request('admin', 'schedule', { method: 'PATCH', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ segmentId: 'weekly-123', isCanceled: true }) }), env, 'twitch', 'schedule', 'site-default');
  assert.equal(unconfirmedCancel.status, 409);
  assert.equal((await unconfirmedCancel.json()).error.code, 'TWITCH_SCHEDULE_RECURRING_CANCEL_CONFIRM_REQUIRED');
  const recurringCancel = await socialProviderRoute(request('admin', 'schedule', { method: 'PATCH', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ segmentId: 'weekly-123', isCanceled: true, confirmNextOccurrenceCancellation: true }) }), env, 'twitch', 'schedule', 'site-default');
  assert.equal(recurringCancel.status, 200);
  assert.deepEqual(JSON.parse(calls.filter(call => call.url.pathname === '/helix/schedule/segment' && call.init.method === 'PATCH').at(-1).init.body), { is_canceled: true });
  const recurringReschedule = await socialProviderRoute(request('admin', 'schedule', { method: 'PATCH', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ segmentId: 'weekly-123', startAt: scheduleTime(3), timezone: 'UTC' }) }), env, 'twitch', 'schedule', 'site-default');
  assert.equal(recurringReschedule.status, 409, 'the server refuses to reschedule a weekly series even if the client submits a future time');
  assert.equal((await recurringReschedule.json()).error.code, 'TWITCH_SCHEDULE_RECURRING_START_IMMUTABLE');
  const scheduleDelete = await socialProviderRoute(request('admin', 'schedule', { method: 'DELETE', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ segmentId: 'weekly+/=', confirmSeriesDeletion: true }) }), env, 'twitch', 'schedule', 'site-default');
  assert.equal(scheduleDelete.status, 200);
  const scheduleDeleteCall = calls.filter(call => call.url.pathname === '/helix/schedule/segment' && call.init.method === 'DELETE').at(-1);
  assert.equal(scheduleDeleteCall.url.searchParams.get('id'), 'weekly+/=');
  assert.equal(scheduleDeleteCall.url.searchParams.get('broadcaster_id'), '1144260301');

  const vacation = await socialProviderRoute(request('admin', 'schedule-vacation', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: true, startAt: scheduleTime(2), endAt: scheduleTime(3), timezone: 'UTC' }) }), env, 'twitch', 'schedule-vacation', 'site-default');
  assert.equal(vacation.status, 200);
  const vacationCall = calls.filter(call => call.url.pathname === '/helix/schedule/settings').at(-1);
  assert.equal(vacationCall.url.searchParams.get('broadcaster_id'), '1144260301');
  assert.equal(vacationCall.url.searchParams.get('is_vacation_enabled'), 'true');
  assert.equal(vacationCall.url.searchParams.get('timezone'), 'UTC');
  assert.equal(vacationCall.init.method, 'PATCH');
  assert.equal(vacationCall.init.headers.Authorization, `Bearer ${ACCESS}`);

  scheduleStatus = 403;
  const notEligible = await socialProviderRoute(request('admin', 'schedule', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ startAt: scheduleTime(2), timezone: 'UTC', duration: 60, isRecurring: false }) }), env, 'twitch', 'schedule', 'site-default');
  assert.equal(notEligible.status, 403);
  assert.equal((await notEligible.json()).error.code, 'TWITCH_SCHEDULE_FORBIDDEN');
  scheduleStatus = 200;
  failScheduleTransport = true;
  const scheduleMutationsBeforeLostResponse = calls.filter(call => call.url.pathname === '/helix/schedule/segment' && call.init.method === 'POST').length;
  const unknownResult = await socialProviderRoute(request('admin', 'schedule', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ startAt: scheduleTime(2), timezone: 'UTC', duration: 60, isRecurring: false }) }), env, 'twitch', 'schedule', 'site-default');
  assert.equal(unknownResult.status, 502);
  assert.equal((await unknownResult.json()).error.code, 'TWITCH_SCHEDULE_RESULT_UNCONFIRMED');
  assert.equal(calls.filter(call => call.url.pathname === '/helix/schedule/segment' && call.init.method === 'POST').length, scheduleMutationsBeforeLostResponse + 1,
    'the route never retries a non-idempotent schedule write after a lost response');
});
