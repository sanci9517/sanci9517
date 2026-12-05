import assert from 'node:assert/strict';
import test from 'node:test';

import { encryptTwitchToken, decryptTwitchToken, hashTwitchOAuthState } from '../src/core/twitch-crypto.ts';
import { exchangeTwitchCode, refreshTwitchConnection } from '../src/core/twitch-oauth.ts';

const CONNECTION_ID = 'connection-test';
const SITE_ID = 'site-a';
const OTHER_SITE_ID = 'site-b';
const USER_ID = 'user-test';
const ENCRYPTION_KEY = 'test-encryption-key';
const CLIENT_ID = 'test-client-id';
const CLIENT_SECRET = 'test-client-secret';
const INITIAL_ACCESS_TOKEN = 'initial-access-token';
const INITIAL_REFRESH_TOKEN = 'initial-refresh-token';
const REFRESHED_ACCESS_TOKEN = 'refreshed-access-token';
const REFRESHED_REFRESH_TOKEN = 'refreshed-refresh-token';

function createD1Fake(initialRow) {
  const row = structuredClone(initialRow);

  return {
    row,
    prepare(sql) {
      let binds = [];

      const statement = {
        bind(...values) {
          binds = values;
          return statement;
        },

        async first() {
          if (sql.startsWith('SELECT id,broadcaster_id AS broadcasterId,broadcaster_login AS broadcasterLogin')) {
            if (binds[0] !== CONNECTION_ID || binds[1] !== SITE_ID) return null;
            return structuredClone(row);
          }

          throw new Error('Unexpected D1 first() query: ' + sql);
        },

        async run() {
          if (sql.startsWith('UPDATE site_twitch_connections SET refresh_lock_token=?,refresh_lock_until=?')) {
            const [lockToken, lockUntil, connectionId, siteId] = binds;
            const lockExpired = row.refreshLockUntil === null || Date.parse(row.refreshLockUntil) <= Date.now();

            if (connectionId !== CONNECTION_ID || siteId !== SITE_ID || row.status !== 'connected' || !lockExpired) {
              return { meta: { changes: 0 } };
            }

            row.refreshLockToken = lockToken;
            row.refreshLockUntil = lockUntil;
            return { meta: { changes: 1 } };
          }

          if (sql.startsWith('UPDATE site_twitch_connections SET refresh_lock_token=NULL,refresh_lock_until=NULL')) {
            const [connectionId, siteId, lockToken] = binds;
            if (connectionId === CONNECTION_ID && siteId === SITE_ID && row.refreshLockToken === lockToken) {
              row.refreshLockToken = null;
              row.refreshLockUntil = null;
              return { meta: { changes: 1 } };
            }
            return { meta: { changes: 0 } };
          }

          if (sql.startsWith('UPDATE site_twitch_connections SET access_token_ciphertext=?')) {
            const [
              accessCiphertext,
              accessIv,
              refreshCiphertext,
              refreshIv,
              scopesJson,
              accessTokenExpiresAt,
              connectionId,
              siteId,
              lockToken
            ] = binds;

            if (connectionId !== CONNECTION_ID || siteId !== SITE_ID || row.refreshLockToken !== lockToken) {
              return { meta: { changes: 0 } };
            }

            row.accessCiphertext = accessCiphertext;
            row.accessIv = accessIv;
            row.refreshCiphertext = refreshCiphertext;
            row.refreshIv = refreshIv;
            row.scopesJson = scopesJson;
            row.accessTokenExpiresAt = accessTokenExpiresAt;
            row.status = 'connected';
            row.refreshLockToken = null;
            row.refreshLockUntil = null;
            return { meta: { changes: 1 } };
          }

          if (sql.startsWith('UPDATE site_twitch_connections SET status=\'reauthorization_required\'')) {
            const [connectionId, siteId, lockToken] = binds;
            if (connectionId === CONNECTION_ID && siteId === SITE_ID && row.refreshLockToken === lockToken) {
              row.status = 'reauthorization_required';
              return { meta: { changes: 1 } };
            }
            return { meta: { changes: 0 } };
          }

          throw new Error('Unexpected D1 run() query: ' + sql);
        }
      };

      return statement;
    }
  };
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' }
  });
}

test('Twitch valid-token lookup rejects a cross-site connection before touching Twitch', async () => {
  const initialAccess = await encryptTwitchToken(ENCRYPTION_KEY, INITIAL_ACCESS_TOKEN);
  const initialRefresh = await encryptTwitchToken(ENCRYPTION_KEY, INITIAL_REFRESH_TOKEN);
  const db = createD1Fake({
    id: CONNECTION_ID,
    userId: USER_ID,
    broadcasterId: '1144260301',
    broadcasterLogin: 'sanci9517',
    accessCiphertext: initialAccess.ciphertext,
    accessIv: initialAccess.iv,
    refreshCiphertext: initialRefresh.ciphertext,
    refreshIv: initialRefresh.iv,
    scopesJson: '[]',
    accessTokenExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
    status: 'connected',
    lastValidatedAt: null,
    refreshLockToken: null,
    refreshLockUntil: null
  });
  const env = {
    DB: db,
    TWITCH_CLIENT_ID: CLIENT_ID,
    TWITCH_CLIENT_SECRET: CLIENT_SECRET,
    TWITCH_TOKEN_ENCRYPTION_KEY: ENCRYPTION_KEY
  };

  await assert.rejects(
    () => import('../src/core/twitch-oauth.ts').then(({ getValidTwitchAccessToken }) =>
      getValidTwitchAccessToken(env, OTHER_SITE_ID, USER_ID, CONNECTION_ID, { forceValidation: true })
    ),
    (err) => {
      assert.ok(err instanceof Error);
      assert.equal(err.message, 'TWITCH_CONNECTION_NOT_FOUND');
      return true;
    }
  );
});

test('Twitch refresh uses one D1 lock for two concurrent refresh calls', async () => {
  const initialAccess = await encryptTwitchToken(ENCRYPTION_KEY, INITIAL_ACCESS_TOKEN);
  const initialRefresh = await encryptTwitchToken(ENCRYPTION_KEY, INITIAL_REFRESH_TOKEN);

  const db = createD1Fake({
    id: CONNECTION_ID,
    userId: 'user-test',
    broadcasterId: '1144260301',
    broadcasterLogin: 'sanci9517',
    accessCiphertext: initialAccess.ciphertext,
    accessIv: initialAccess.iv,
    refreshCiphertext: initialRefresh.ciphertext,
    refreshIv: initialRefresh.iv,
    scopesJson: '[]',
    accessTokenExpiresAt: new Date(Date.now() + 60_000).toISOString(),
    status: 'connected',
    lastValidatedAt: null,
    refreshLockToken: null,
    refreshLockUntil: null
  });

  const env = {
    DB: db,
    TWITCH_CLIENT_ID: CLIENT_ID,
    TWITCH_CLIENT_SECRET: CLIENT_SECRET,
    TWITCH_TOKEN_ENCRYPTION_KEY: ENCRYPTION_KEY
  };

  let refreshRequests = 0;
  let releaseRefreshResponse;
  const refreshResponseReady = new Promise((resolve) => {
    releaseRefreshResponse = resolve;
  });

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    assert.equal(url, 'https://id.twitch.tv/oauth2/token');
    assert.equal(init?.method, 'POST');

    refreshRequests += 1;
    assert.equal(refreshRequests, 1, 'only one caller may reach Twitch refresh');

    await refreshResponseReady;

    return jsonResponse({
      access_token: REFRESHED_ACCESS_TOKEN,
      refresh_token: REFRESHED_REFRESH_TOKEN,
      expires_in: 3600,
      scope: []
    });
  };

  try {
    const first = refreshTwitchConnection(env, SITE_ID, USER_ID, CONNECTION_ID, initialAccess.ciphertext);
    await new Promise((resolve) => setTimeout(resolve, 10));

    const second = refreshTwitchConnection(env, SITE_ID, USER_ID, CONNECTION_ID, initialAccess.ciphertext);

    releaseRefreshResponse();

    const [firstToken, secondToken] = await Promise.all([first, second]);

    assert.equal(firstToken, REFRESHED_ACCESS_TOKEN);
    assert.equal(secondToken, REFRESHED_ACCESS_TOKEN);
    assert.equal(refreshRequests, 1);

    assert.equal(db.row.status, 'connected');
    assert.equal(db.row.refreshLockToken, null);
    assert.equal(db.row.refreshLockUntil, null);

    const storedAccessToken = await decryptTwitchToken(
      ENCRYPTION_KEY,
      db.row.accessCiphertext,
      db.row.accessIv
    );
    const storedRefreshToken = await decryptTwitchToken(
      ENCRYPTION_KEY,
      db.row.refreshCiphertext,
      db.row.refreshIv
    );

    assert.equal(storedAccessToken, REFRESHED_ACCESS_TOKEN);
    assert.equal(storedRefreshToken, REFRESHED_REFRESH_TOKEN);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Twitch invalid access token requires reauthorization after refresh failure', async () => {
  const initialAccess = await encryptTwitchToken(ENCRYPTION_KEY, INITIAL_ACCESS_TOKEN);
  const initialRefresh = await encryptTwitchToken(ENCRYPTION_KEY, INITIAL_REFRESH_TOKEN);
  const db = createD1Fake({
    id: CONNECTION_ID, userId: 'user-test', broadcasterId: '1144260301', broadcasterLogin: 'sanci9517',
    accessCiphertext: initialAccess.ciphertext, accessIv: initialAccess.iv,
    refreshCiphertext: initialRefresh.ciphertext, refreshIv: initialRefresh.iv,
    scopesJson: '[]', accessTokenExpiresAt: new Date(Date.now() + 3600_000).toISOString(),
    status: 'connected', lastValidatedAt: null, refreshLockToken: null, refreshLockUntil: null
  });
  const env = {
    DB: db, TWITCH_CLIENT_ID: CLIENT_ID, TWITCH_CLIENT_SECRET: CLIENT_SECRET,
    TWITCH_TOKEN_ENCRYPTION_KEY: ENCRYPTION_KEY
  };
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    requests.push({ url, init });
    if (url === 'https://id.twitch.tv/oauth2/validate') return jsonResponse({ error: 'Unauthorized' }, 401);
    if (url === 'https://id.twitch.tv/oauth2/token') return jsonResponse({ error: 'invalid_grant' }, 400);
    throw new Error('Unexpected fetch URL: ' + url);
  };
  try {
    await assert.rejects(
      () => import('../src/core/twitch-oauth.ts').then(({ getValidTwitchAccessToken }) =>
        getValidTwitchAccessToken(env, SITE_ID, USER_ID, CONNECTION_ID, { forceValidation: true })
      ),
      (err) => {
        assert.ok(err instanceof Error);
        assert.equal(err.message, 'TWITCH_REFRESH_FAILED');
        const message = String(err.message);
        assert.equal(message.includes(INITIAL_ACCESS_TOKEN), false);
        assert.equal(message.includes(INITIAL_REFRESH_TOKEN), false);
        assert.equal(message.includes(CLIENT_SECRET), false);
        return true;
      }
    );
    assert.equal(requests.length, 2);
    assert.equal(requests[0].url, 'https://id.twitch.tv/oauth2/validate');
    assert.equal(requests[1].url, 'https://id.twitch.tv/oauth2/token');
    assert.equal(db.row.status, 'reauthorization_required');
    assert.equal(db.row.refreshLockToken, null);
    assert.equal(db.row.refreshLockUntil, null);
  } finally {
    globalThis.fetch = originalFetch;
  }
});


test('B.13 exposes disconnect atomicity gap when Twitch revoke succeeds but D1 state update fails', async () => {
  const initialAccess = await encryptTwitchToken(ENCRYPTION_KEY, INITIAL_ACCESS_TOKEN);
  let status = 'connected';
  let revokeRequests = 0;

  const db = {
    prepare(sql) {
      let binds = [];
      const statement = {
        bind(...values) {
          binds = values;
          return statement;
        },
        async first() {
          assert.match(sql, /^SELECT access_token_ciphertext AS ciphertext,access_token_iv AS iv/);
          assert.equal(binds[0], CONNECTION_ID);
          return {
            ciphertext: initialAccess.ciphertext,
            iv: initialAccess.iv
          };
        },
        async run() {
          assert.equal(binds[0], CONNECTION_ID);
          if (/SET status='revocation_pending'/.test(sql) && /WHERE id=\? AND site_id=\? AND status='connected'/.test(sql)) {
            const [connectionId, siteId] = binds;
            if (connectionId !== CONNECTION_ID || siteId !== SITE_ID) {
              return { meta: { changes: 0 } };
            }
            status = 'revocation_pending';
            return { meta: { changes: 1 } };
          }
          assert.match(sql, /SET status='revoked'/);
          throw new Error('SIMULATED_D1_STATE_UPDATE_FAILURE');
        }
      };
      return statement;
    }
  };

  const env = {
    DB: db,
    TWITCH_CLIENT_ID: CLIENT_ID,
    TWITCH_CLIENT_SECRET: CLIENT_SECRET,
    TWITCH_TOKEN_ENCRYPTION_KEY: ENCRYPTION_KEY
  };

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    assert.equal(url, 'https://id.twitch.tv/oauth2/revoke');
    assert.equal(init?.method, 'POST');
    revokeRequests += 1;
    return jsonResponse({}, 200);
  };

  try {
    await assert.rejects(
      () => import('../src/core/twitch-oauth.ts').then(({ revokeTwitchConnection }) =>
        revokeTwitchConnection(env, SITE_ID, USER_ID, CONNECTION_ID)
      ),
      (err) => {
        assert.ok(err instanceof Error);
        assert.equal(err.message, 'SIMULATED_D1_STATE_UPDATE_FAILURE');
        return true;
      }
    );

    assert.equal(revokeRequests, 1);
    assert.equal(status, 'revocation_pending', 'a post-revoke D1 failure must never leave the connection falsely marked connected');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

await import('./twitch-site-ownership.test.js');


test('Twitch OAuth stores one site-owned connection while retaining initiator-bound one-time state', async () => {
  const state = 'site-owned-twitch-state';
  const stateHash = await hashTwitchOAuthState(state);
  const calls = [];
  let connection = { id: 'existing-site-connection' };
  let consumed = false;
  const DB = {
    prepare(sql) {
      let binds = [];
      const statement = {
        bind(...values) { binds = values; return statement; },
        async first() {
          calls.push({ type: 'first', sql, binds });
          if (sql.includes('FROM twitch_oauth_states')) {
            if (consumed || binds[0] !== stateHash || binds[1] !== USER_ID || binds[2] !== SITE_ID) return null;
            return { id: 'oauth-state-1', userId: USER_ID, siteId: SITE_ID };
          }
          if (sql.includes('FROM site_twitch_connections WHERE site_id=?')) return connection ? { id: connection.id } : null;
          throw new Error('Unexpected first() query: ' + sql);
        },
        async run() {
          calls.push({ type: 'run', sql, binds });
          if (sql.startsWith('UPDATE twitch_oauth_states SET used_at=')) {
            if (consumed || binds[0] !== 'oauth-state-1' || binds[1] !== USER_ID || binds[2] !== SITE_ID) return { meta: { changes: 0 } };
            consumed = true;
            return { meta: { changes: 1 } };
          }
          if (sql.startsWith('INSERT INTO site_twitch_connections')) {
            connection = { id: binds[0], siteId: binds[1], connectedByUserId: binds[2], broadcasterId: binds[3], broadcasterLogin: binds[4], accessCiphertext: binds[5], scopesJson: binds[9] };
            return { meta: { changes: 1 } };
          }
          throw new Error('Unexpected run() query: ' + sql);
        }
      };
      return statement;
    }
  };
  const env = { DB, TWITCH_CLIENT_ID: CLIENT_ID, TWITCH_CLIENT_SECRET: CLIENT_SECRET, TWITCH_TOKEN_ENCRYPTION_KEY: ENCRYPTION_KEY };
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url === 'https://id.twitch.tv/oauth2/token') return jsonResponse({ access_token: INITIAL_ACCESS_TOKEN, refresh_token: INITIAL_REFRESH_TOKEN, expires_in: 3600, scope: ['unverified:scope'] });
    if (url === 'https://id.twitch.tv/oauth2/validate') return jsonResponse({ client_id: CLIENT_ID, scopes: ['channel:manage:schedule', 'channel:manage:broadcast', 'channel:edit:commercial', 'channel:read:ads', 'channel:manage:ads', 'clips:edit', 'channel:manage:clips', 'moderator:read:followers', 'moderator:read:chatters', 'user:write:chat', 'moderator:manage:chat_messages', 'channel:read:subscriptions', 'channel:read:vips', 'channel:manage:vips', 'channel:manage:moderators', 'channel:read:goals', 'channel:manage:redemptions', 'moderator:read:chat_settings', 'moderator:manage:chat_settings', 'moderation:read', 'moderator:manage:banned_users', 'moderator:read:automod_settings', 'moderator:manage:automod_settings', 'moderator:read:shield_mode', 'moderator:manage:shield_mode', 'moderator:manage:warnings', 'moderator:read:blocked_terms', 'moderator:manage:blocked_terms', 'moderator:read:unban_requests', 'moderator:manage:unban_requests'], expires_in: 3600, login: 'sanci9517', user_id: '1144260301' });
    throw new Error('Unexpected fetch URL: ' + url);
  };
  try {
    const id = await exchangeTwitchCode(new Request('https://example.test/api/integrations/twitch/callback'), env, 'authorization-code', state, USER_ID, SITE_ID);
    assert.notEqual(id, 'existing-site-connection', 'a reauthorized credential set gets a new connection generation');
    assert.match(calls.find(call => call.type === 'run' && call.sql.startsWith('INSERT INTO site_twitch_connections')).sql, /id=excluded\.id/);
    assert.equal(connection?.id, id);
    assert.equal(connection?.siteId, SITE_ID);
    assert.equal(connection?.connectedByUserId, USER_ID, 'the actor remains audit-only metadata');
    assert.equal(connection?.broadcasterId, '1144260301');
    assert.deepEqual(JSON.parse(connection?.scopesJson || '[]').sort(), ['channel:edit:commercial', 'channel:manage:ads', 'channel:manage:broadcast', 'channel:manage:clips', 'channel:manage:moderators', 'channel:manage:redemptions', 'channel:manage:schedule', 'channel:manage:vips', 'channel:read:ads', 'channel:read:goals', 'channel:read:subscriptions', 'channel:read:vips', 'clips:edit', 'moderation:read', 'moderator:manage:automod_settings', 'moderator:manage:banned_users', 'moderator:manage:chat_settings', 'moderator:manage:chat_messages', 'moderator:manage:shield_mode', 'moderator:manage:warnings', 'moderator:read:automod_settings', 'moderator:read:chat_settings', 'moderator:read:chatters', 'moderator:read:followers', 'moderator:read:blocked_terms', 'moderator:read:shield_mode', 'moderator:read:unban_requests', 'moderator:manage:blocked_terms', 'moderator:manage:unban_requests', 'user:write:chat'].sort());
    assert.ok(connection?.accessCiphertext && !connection.accessCiphertext.includes(INITIAL_ACCESS_TOKEN));
    await assert.rejects(() => exchangeTwitchCode(new Request('https://example.test/api/integrations/twitch/callback'), env, 'again', state, USER_ID, SITE_ID), /TWITCH_OAUTH_STATE_INVALID/);
    assert.equal(calls.filter(call => call.type === 'run' && call.sql.startsWith('INSERT INTO site_twitch_connections')).length, 1);
  } finally { globalThis.fetch = originalFetch; }
});
