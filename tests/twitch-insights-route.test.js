import assert from 'node:assert/strict';
import test from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { encryptTwitchToken } from '../src/core/twitch-crypto.ts';
import { hashSessionToken } from '../src/core/auth/session.ts';

const SITE = 'site-default';
const CLIENT = 'route-client';
const SECRET = 'route-secret';
const ENCRYPTION = 'route-encryption-key';
const ACCESS = 'stored-user-token';

test('Twitch insights route is site-admin-only and uses follower OAuth only when its specific read scope is granted', async t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(`
    CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
    CREATE TABLE sessions(token_hash TEXT PRIMARY KEY,user_id TEXT,expires_at TEXT);
    CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT NOT NULL);
    INSERT INTO sites VALUES ('site-default','active');
    CREATE TABLE site_twitch_connections(
      id TEXT PRIMARY KEY,site_id TEXT,connected_by_user_id TEXT,broadcaster_id TEXT,broadcaster_login TEXT,
      access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,
      scopes_json TEXT,access_token_expires_at TEXT,status TEXT,last_validated_at TEXT,updated_at TEXT,
      refresh_lock_token TEXT,refresh_lock_until TEXT
    );
    INSERT INTO users VALUES ('admin','admin@example.test','Admin','admin',1),('viewer','viewer@example.test','Viewer','viewer',1);
  `);
  const adminHash = await hashSessionToken('admin-cookie');
  const viewerHash = await hashSessionToken('viewer-cookie');
  db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(adminHash, 'admin', '2999-01-01T00:00:00Z');
  db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(viewerHash, 'viewer', '2999-01-01T00:00:00Z');
  const access = await encryptTwitchToken(ENCRYPTION, ACCESS);
  const refresh = await encryptTwitchToken(ENCRYPTION, 'stored-refresh-token');
  const row = { scopes: ['channel:manage:schedule'] };
  const insertConnection = () => db.prepare(`INSERT OR REPLACE INTO site_twitch_connections
    (id,site_id,connected_by_user_id,broadcaster_id,broadcaster_login,access_token_ciphertext,access_token_iv,
     refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status,last_validated_at,updated_at,refresh_lock_token,refresh_lock_until)
    VALUES ('twitch-1',?,'admin','12345','fixture',?,?,?,?,?,?,'connected',?,CURRENT_TIMESTAMP,NULL,NULL)`)
    .run(SITE, access.ciphertext, access.iv, refresh.ciphertext, refresh.iv, JSON.stringify(row.scopes), new Date(Date.now() + 3_600_000).toISOString(), new Date().toISOString());
  insertConnection();
  const env = {
    DB: { prepare(sql) { const statement = db.prepare(sql); let binds = []; return { bind(...values) { binds = values; return this; }, async first() { return statement.get(...binds) ?? null; } }; } },
    SITE_MEMBERSHIP_ENFORCEMENT: 'disabled', TWITCH_CLIENT_ID: CLIENT, TWITCH_CLIENT_SECRET: SECRET, TWITCH_TOKEN_ENCRYPTION_KEY: ENCRYPTION
  };
  const requests = [];
  let subscriptionDenied = true;
  let subscriptionTotal = 3;
  let goalsBody = { data: [{ id: 'route-goal', broadcaster_id: '12345', type: 'follower', description: 'Közösségi cél', current_amount: 11, target_amount: 50, created_at: '2026-12-03T08:00:00Z', broadcaster_name: 'Private Broadcaster' }] };
  let simulateTwitchIdentityOutage = false;
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async (target, init) => {
    const url = new URL(String(target)); requests.push({ url, init });
    if (url.hostname === 'id.twitch.tv') {
      if (simulateTwitchIdentityOutage) throw new TypeError('private Twitch network detail');
      if (url.pathname.endsWith('/oauth2/validate')) return Response.json({ client_id: CLIENT, user_id: '12345', login: 'fixture', scopes: row.scopes, expires_in: 1200 });
      return Response.json({ access_token: 'server-app-token', expires_in: 3600, token_type: 'bearer' });
    }
    if (url.pathname.endsWith('/streams')) return Response.json({ data: [] });
    if (url.pathname.endsWith('/videos')) return Response.json({ data: [] });
    if (url.pathname.endsWith('/clips')) return Response.json({ data: [{ id: 'RouteClip', broadcaster_id: '12345', creator_name: 'Private Clip Maker', title: 'Route clip', view_count: 7, created_at: '2026-12-03T00:00:00Z', duration: 10, thumbnail_url: 'https://clips-media-assets2.twitch.tv/clip-480x272.jpg' }] });
    if (url.pathname.endsWith('/followers')) return Response.json({ total: 14, data: [{ user_id: 'private-id', user_login: 'private-login', user_name: 'Private Person' }] });
    if (url.pathname.endsWith('/subscriptions')) return subscriptionDenied
      ? Response.json({ message: 'provider-private-detail' }, { status: 403 })
      : Response.json({ total: subscriptionTotal, data: [{ user_id: 'private-subscriber-id', user_login: 'private-subscriber', user_name: 'Private Subscriber' }] });
    if (url.pathname.endsWith('/goals')) return Response.json(goalsBody);
    throw new Error('Unexpected Twitch API URL');
  };
  try {
    const { socialProviderRoute } = await import('../src/routes/integrations/social.ts');
    const makeRequest = (user, refresh = false) => new Request(`https://creator.test/api/integrations/twitch/insights${refresh ? '?refresh=1' : ''}`, { headers: { Cookie: `sanci9517_session=${user}-cookie` } });
    const denied = await socialProviderRoute(makeRequest('viewer'), env, 'twitch', 'insights', 'site-default');
    assert.equal(denied.status, 403);
    assert.equal(requests.length, 0, 'non-admin users cannot trigger provider API work');
    assert.equal((await socialProviderRoute(makeRequest('viewer', true), env, 'twitch', 'insights', 'site-default')).status, 403);
    assert.equal(requests.length, 0, 'non-admin users cannot bypass the snapshot cache or trigger a forced provider refresh');

    const withoutScope = await socialProviderRoute(makeRequest('admin'), env, 'twitch', 'insights', 'site-default');
    assert.equal(withoutScope.status, 200);
    let payload = await withoutScope.json();
    assert.ok(payload.data.diagnostics, 'the admin-only response carries safe per-endpoint diagnostics');
    assert.equal(payload.data.diagnostics.appAuth, 'ready');
    assert.equal(payload.data.diagnostics.metrics.videos, 'empty');
    assert.deepEqual(payload.data.followers, { status: 'permission_required', total: null });
    assert.deepEqual(payload.data.subscriptions, { status: 'permission_required', total: null });
    assert.deepEqual(payload.data.goals, { status: 'permission_required', items: [] });
    assert.equal(requests.some(call => call.url.pathname.endsWith('/followers')), false);
    assert.equal(requests.some(call => call.url.pathname.endsWith('/subscriptions')), false);
    assert.equal(requests.some(call => call.url.pathname.endsWith('/goals')), false, 'the route never calls the Creator Goals endpoint without its separately granted scope');

    row.scopes = ['channel:manage:schedule', 'moderator:read:followers'];
    db.prepare('UPDATE site_twitch_connections SET scopes_json=? WHERE id=?').run(JSON.stringify(row.scopes), 'twitch-1');
    const followerOnly = await socialProviderRoute(makeRequest('admin'), env, 'twitch', 'insights', 'site-default');
    assert.equal(followerOnly.status, 200);
    payload = await followerOnly.json();
    assert.deepEqual(payload.data.followers, { status: 'available', total: 14 });
    assert.deepEqual(payload.data.subscriptions, { status: 'permission_required', total: null });
    assert.deepEqual(payload.data.goals, { status: 'permission_required', items: [] });
    assert.equal(requests.some(call => call.url.pathname.endsWith('/subscriptions')), false,
      'the subscription endpoint is not called until its own scope is granted');
    assert.equal(requests.some(call => call.url.pathname.endsWith('/goals')), false,
      'follower permission does not imply Creator Goals permission');

    row.scopes = ['channel:manage:schedule', 'moderator:read:followers', 'channel:read:subscriptions', 'channel:read:goals'];
    db.prepare('UPDATE site_twitch_connections SET scopes_json=? WHERE id=?').run(JSON.stringify(row.scopes), 'twitch-1');
    const withScope = await socialProviderRoute(makeRequest('admin'), env, 'twitch', 'insights', 'site-default');
    assert.equal(withScope.status, 200);
    payload = await withScope.json();
    assert.deepEqual(payload.data.followers, { status: 'available', total: 14 });
    assert.deepEqual(payload.data.subscriptions, { status: 'access_denied', total: null });
    assert.deepEqual(payload.data.goals, { status: 'available', items: [{ id: 'route-goal', type: 'follower', description: 'Közösségi cél', currentAmount: 11, targetAmount: 50, createdAt: '2026-12-03T08:00:00.000Z' }] });
    assert.equal(payload.data.diagnostics.metrics.subscriptions, 'access_denied');
    assert.equal(payload.data.diagnostics.metrics.goals, 'available');
    assert.doesNotMatch(JSON.stringify(payload), /private-id|private-login|Private Person|private-subscriber-id|private-subscriber|Private Subscriber|Private Broadcaster|broadcaster_id|stored-user-token|server-app-token|route-secret/);
    const followerRequest = requests.find(call => call.url.pathname.endsWith('/followers'));
    assert.equal(followerRequest.init.headers.Authorization, `Bearer ${ACCESS}`);
    assert.equal(followerRequest.url.searchParams.get('broadcaster_id'), '12345');
    assert.equal(followerRequest.url.searchParams.get('moderator_id'), '12345');
    const subscriptionRequest = requests.find(call => call.url.pathname.endsWith('/subscriptions'));
    assert.equal(subscriptionRequest.init.headers.Authorization, `Bearer ${ACCESS}`);
    assert.equal(subscriptionRequest.url.searchParams.get('broadcaster_id'), '12345');
    assert.equal(subscriptionRequest.url.searchParams.get('first'), '1');
    const goalRequest = requests.find(call => call.url.pathname.endsWith('/goals'));
    assert.equal(goalRequest.init.headers.Authorization, `Bearer ${ACCESS}`);
    assert.equal(goalRequest.url.searchParams.get('broadcaster_id'), '12345');
    assert.equal(payload.data.live.status, 'not_listed');
    assert.equal(payload.data.videos.status, 'empty');
    assert.deepEqual(payload.data.clips, {
      status: 'available',
      items: [{ id: 'RouteClip', title: 'Route clip', url: 'https://clips.twitch.tv/RouteClip', thumbnailUrl: 'https://clips-media-assets2.twitch.tv/clip-480x272.jpg', views: 7, createdAt: '2026-12-03T00:00:00.000Z', durationSeconds: 10 }],
      viewsTotal: 7
    });
    assert.equal(requests.find(call => call.url.pathname.endsWith('/clips')).init.headers.Authorization, 'Bearer server-app-token');
    assert.doesNotMatch(JSON.stringify(payload), /Private Clip Maker|creator_name|creator_id/);

    subscriptionDenied = false;
    db.prepare('UPDATE site_twitch_connections SET id=? WHERE id=?').run('twitch-relinked', 'twitch-1');
    const afterRelink = await socialProviderRoute(makeRequest('admin'), env, 'twitch', 'insights', 'site-default');
    payload = await afterRelink.json();
    assert.deepEqual(payload.data.subscriptions, { status: 'available', total: 3 },
      'reauthorizing the same broadcaster with the same scopes must invalidate cached provider denial');
    assert.equal(payload.data.goals.status, 'available', 'the goal snapshot is refreshed with a new OAuth connection generation');
    assert.equal(requests.filter(call => call.url.pathname.endsWith('/subscriptions')).length, 2);
    const providerCallsAfterRelink = requests.length;
    subscriptionTotal = 4;
    const cachedRead = await socialProviderRoute(makeRequest('admin'), env, 'twitch', 'insights', 'site-default');
    assert.equal((await cachedRead.json()).data.subscriptions.total, 3);
    assert.equal(requests.length, providerCallsAfterRelink, 'normal reads retain the site-scoped fresh cache');
    const forcedRead = await socialProviderRoute(makeRequest('admin', true), env, 'twitch', 'insights', 'site-default');
    payload = await forcedRead.json();
    assert.equal(payload.data.subscriptions.total, 4, 'site admins can explicitly bypass the cache and see updated Twitch data');
    assert.equal(requests.length, providerCallsAfterRelink + 6, 'forced refresh repeats three public and three scope-authorized Helix reads using cached credentials');
    assert.doesNotMatch(JSON.stringify(payload), /provider-private-detail|stored-user-token|server-app-token|route-secret/);

    // The app-token request and the hourly /validate check can fail together.
    // A previously validated, still-unexpired site token should nevertheless
    // reach read-only Helix insights; revoked tokens are still rejected by
    // Helix and the user-scoped schedule/explicit-validation paths stay strict.
    db.prepare('UPDATE site_twitch_connections SET last_validated_at=? WHERE id=?')
      .run(new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(), 'twitch-relinked');
    env.TWITCH_CLIENT_ID = 'route-client-during-oauth-outage';
    simulateTwitchIdentityOutage = true;
    const callsBeforeOutage = requests.length;
    const duringIdentityOutage = await socialProviderRoute(makeRequest('admin', true), env, 'twitch', 'insights', 'site-default');
    assert.equal(duringIdentityOutage.status, 200);
    payload = await duringIdentityOutage.json();
    assert.equal(payload.data.diagnostics.appAuth, 'unavailable');
    assert.equal(payload.data.diagnostics.publicDataTokenSource, 'connected_account');
    assert.equal(payload.data.diagnostics.status, 'partial');
    assert.equal(payload.data.live.status, 'not_listed');
    assert.equal(payload.data.videos.status, 'empty');
    assert.equal(payload.data.clips.status, 'available');
    assert.deepEqual(payload.data.followers, { status: 'available', total: 14 });
    assert.deepEqual(payload.data.subscriptions, { status: 'available', total: 4 });
    const outageHelixCalls = requests.slice(callsBeforeOutage).filter(call => call.url.hostname === 'api.twitch.tv');
    assert.equal(outageHelixCalls.length, 6);
    assert.ok(outageHelixCalls.every(call => call.init.headers.Authorization === `Bearer ${ACCESS}`),
      'insight-only fallback uses the decrypted, still-unexpired connected-account token');
    assert.doesNotMatch(JSON.stringify(payload), /private Twitch network detail|stored-user-token|route-secret|server-app-token/);
    const explicitValidation = await socialProviderRoute(new Request('https://creator.test/api/integrations/twitch/validation', {
      method: 'POST', headers: { Cookie: 'sanci9517_session=admin-cookie', Origin: 'https://creator.test' }
    }), env, 'twitch', 'validation', 'site-default');
    assert.equal(explicitValidation.status, 503,
      'an explicit connection check reports a temporary Twitch identity service outage, not an invalid credential');
    const validationFailure = await explicitValidation.json();
    assert.equal(validationFailure.ok, false);
    assert.equal(validationFailure.error.code, 'TWITCH_TOKEN_VALIDATION_UNAVAILABLE');
    assert.equal(db.prepare('SELECT status FROM site_twitch_connections WHERE id=?').get('twitch-relinked').status, 'connected',
      'an identity service outage must not disconnect the existing broadcaster');
    assert.doesNotMatch(JSON.stringify(validationFailure), /private Twitch network detail|stored-user-token|route-secret|server-app-token/);

    // Public streams/VODs/clips do not require the optional follower or
    // subscription scopes. The already-connected broadcaster token remains a
    // valid read-only fallback for public data when app OAuth is unavailable.
    row.scopes = [];
    db.prepare('UPDATE site_twitch_connections SET scopes_json=? WHERE id=?').run(JSON.stringify(row.scopes), 'twitch-relinked');
    db.prepare('UPDATE site_twitch_connections SET last_validated_at=? WHERE id=?')
      .run(new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(), 'twitch-relinked');
    const callsBeforePublicOnlyOutage = requests.length;
    const publicOnlyDuringOutage = await socialProviderRoute(makeRequest('admin', true), env, 'twitch', 'insights', 'site-default');
    assert.equal(publicOnlyDuringOutage.status, 200);
    payload = await publicOnlyDuringOutage.json();
    assert.equal(payload.data.diagnostics.appAuth, 'unavailable');
    assert.equal(payload.data.diagnostics.publicDataTokenSource, 'connected_account');
    assert.equal(payload.data.live.status, 'not_listed');
    assert.equal(payload.data.videos.status, 'empty');
    assert.equal(payload.data.clips.status, 'available');
    assert.deepEqual(payload.data.followers, { status: 'permission_required', total: null });
    assert.deepEqual(payload.data.subscriptions, { status: 'permission_required', total: null });
    assert.deepEqual(payload.data.goals, { status: 'permission_required', items: [] });
    const publicOnlyHelixCalls = requests.slice(callsBeforePublicOnlyOutage).filter(call => call.url.hostname === 'api.twitch.tv');
    assert.equal(publicOnlyHelixCalls.length, 3);
    assert.ok(publicOnlyHelixCalls.every(call => call.init.headers.Authorization === `Bearer ${ACCESS}`),
      'scope-free public reads use the site-owned user token without unlocking private aggregates');
    assert.equal(publicOnlyHelixCalls.some(call => call.url.pathname.endsWith('/followers') || call.url.pathname.endsWith('/subscriptions')), false);
    assert.doesNotMatch(JSON.stringify(payload), /private Twitch network detail|stored-user-token|route-secret|server-app-token/);
  } finally { globalThis.fetch = oldFetch; }
});

test('Twitch insights denies unsupported provider actions and non-GET access', async () => {
  const { socialProviderRoute } = await import('../src/routes/integrations/social.ts');
  const env = { DB: { prepare() { throw new Error('Authentication must not reach Twitch without valid input'); } } };
  const anonymous = new Request('https://creator.test/api/integrations/youtube/insights');
  assert.equal((await socialProviderRoute(anonymous, env, 'youtube', 'insights', 'site-default')).status, 401);
});
