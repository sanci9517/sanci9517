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
  const rawDb = new DatabaseSync(':memory:');
  t.after(() => rawDb.close());
  rawDb.exec(`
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
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async (target, init) => {
    const url = new URL(String(target));
    calls.push({ url, init });
    if (helixStatus === 403) return Response.json({ message: 'private upstream detail and token=secret' }, { status: 403 });
    if (url.pathname.endsWith('/search/categories')) return Response.json({ data: [{ id: '509658', name: 'Just Chatting', box_art_url: 'private-provider-field', internal: 'must not escape' }] });
    if (url.pathname.endsWith('/channels') && init.method === 'PATCH') {
      if (failPatchTransport) throw new TypeError('simulated lost Twitch response');
      return new Response(null, { status: 204 });
    }
    if (url.pathname.endsWith('/channels')) return Response.json({ data: [{ broadcaster_id: '1144260301', title: 'Current title', game_id: '509658', game_name: 'Just Chatting', broadcaster_name: 'private name' }] });
    throw new Error('Unexpected Twitch API path');
  };
  t.after(() => { globalThis.fetch = oldFetch; });
  const { socialProviderRoute } = await import('../src/routes/integrations/social.ts');
  const request = (user, path, init = {}) => new Request(`https://creator.test/api/integrations/twitch/${path}`, {
    ...init,
    headers: { Cookie: `sanci9517_session=${user}-cookie`, ...(init.headers || {}) }
  });

  assert.equal((await socialProviderRoute(request('viewer', 'broadcast'), env, 'twitch', 'broadcast')).status, 403);
  const requestedScopes = await socialProviderRoute(request('admin', 'connection'), env, 'twitch', 'connection');
  assert.equal(requestedScopes.status, 200);
  assert.equal((await socialProviderRoute(request('admin', 'broadcast'), env, 'twitch', 'broadcast')).status, 403, 'the current saved connection lacks the broadcast-write consent');
  assert.equal((await socialProviderRoute(request('admin', 'categories?q=Just'), env, 'twitch', 'categories')).status, 403);
  assert.equal(calls.length, 0, 'no broadcaster API request is sent without the exact Twitch scope');

  scopes.push('channel:manage:broadcast');
  rawDb.prepare('UPDATE site_twitch_connections SET scopes_json=? WHERE id=?').run(JSON.stringify(scopes), 'twitch-site-connection');
  const viewerSearch = await socialProviderRoute(request('viewer', 'categories?q=Just'), env, 'twitch', 'categories');
  assert.equal(viewerSearch.status, 403, 'non-admin users cannot search or invoke connected-account APIs');
  const shortQuery = await socialProviderRoute(request('admin', 'categories?q=x'), env, 'twitch', 'categories');
  assert.equal(shortQuery.status, 400);
  assert.equal(calls.length, 0, 'invalid category searches do not reach Twitch');

  const categories = await socialProviderRoute(request('admin', 'categories?q=Just%20Chatting'), env, 'twitch', 'categories');
  assert.equal(categories.status, 200);
  assert.deepEqual((await categories.json()).data.items, [{ id: '509658', name: 'Just Chatting' }]);
  const categoryCall = calls.at(-1);
  assert.equal(categoryCall.url.searchParams.get('query'), 'Just Chatting');
  assert.equal(categoryCall.url.searchParams.get('first'), '20');
  assert.equal(categoryCall.init.headers.Authorization, `Bearer ${ACCESS}`);
  assert.equal(categoryCall.init.redirect, 'manual');

  const info = await socialProviderRoute(request('admin', 'broadcast'), env, 'twitch', 'broadcast');
  assert.equal(info.status, 200);
  const infoPayload = await info.json();
  assert.deepEqual(infoPayload.data.channel, { title: 'Current title', categoryId: '509658', categoryName: 'Just Chatting' });
  assert.doesNotMatch(JSON.stringify(infoPayload), /broadcaster_name|private name|accessToken|user-token|broadcast-secret/u);

  const noOrigin = await socialProviderRoute(request('admin', 'broadcast', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Should not update' }) }), env, 'twitch', 'broadcast');
  assert.equal(noOrigin.status, 403);
  assert.equal(calls.filter(call => call.init.method === 'PATCH').length, 0);
  const invalid = await socialProviderRoute(request('admin', 'broadcast', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Changed', extra: 'unexpected' }) }), env, 'twitch', 'broadcast');
  assert.equal(invalid.status, 400);
  assert.equal(calls.filter(call => call.init.method === 'PATCH').length, 0);
  const oversized = await socialProviderRoute(request('admin', 'broadcast', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json', 'Content-Length': '4097' }, body: JSON.stringify({ title: 'x' }) }), env, 'twitch', 'broadcast');
  assert.equal(oversized.status, 413);
  assert.equal(calls.filter(call => call.init.method === 'PATCH').length, 0, 'oversized bodies fail before any provider mutation');

  for (const update of [{ title: 'New stream title' }, { categoryId: '509658' }, { categoryId: '0' }]) {
    const saved = await socialProviderRoute(request('admin', 'broadcast', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify(update) }), env, 'twitch', 'broadcast');
    assert.equal(saved.status, 200);
    assert.deepEqual((await saved.json()).data.updated, [Object.keys(update)[0]]);
  }
  const patches = calls.filter(call => call.init.method === 'PATCH');
  assert.deepEqual(patches.map(call => JSON.parse(call.init.body)), [{ title: 'New stream title' }, { game_id: '509658' }, { game_id: '0' }]);
  assert.ok(patches.every(call => call.url.searchParams.get('broadcaster_id') === '1144260301'), 'the patched broadcaster comes only from the site-owned validated connection');
  assert.ok(patches.every(call => call.init.headers.Authorization === `Bearer ${ACCESS}` && call.init.redirect === 'manual'));
  const audit = rawDb.prepare('SELECT action,entity_id,metadata_json FROM audit_log').all();
  assert.equal(audit.length, 3);
  assert.ok(audit.every(row => row.action === 'integration.twitch.broadcast.update_requested' && !row.metadata_json.includes('New stream title')));
  assert.doesNotMatch(JSON.stringify(await rawDb.prepare('SELECT * FROM audit_log').all()), /connected-broadcaster-token|broadcast-secret/u);

  helixStatus = 403;
  const providerDenied = await socialProviderRoute(request('admin', 'broadcast'), env, 'twitch', 'broadcast');
  assert.equal(providerDenied.status, 403);
  const deniedBody = await providerDenied.text();
  assert.match(deniedBody, /TWITCH_BROADCAST_SCOPE_REQUIRED/u);
  assert.doesNotMatch(deniedBody, /private upstream detail|secret/u);

  helixStatus = 200;
  failPatchTransport = true;
  const beforeUnconfirmed = calls.filter(call => call.init.method === 'PATCH').length;
  const unconfirmed = await socialProviderRoute(request('admin', 'broadcast', { method: 'POST', headers: { Origin: 'https://creator.test', 'Content-Type': 'application/json' }, body: JSON.stringify({ title: 'Maybe updated' }) }), env, 'twitch', 'broadcast');
  assert.equal(unconfirmed.status, 502);
  assert.equal((await unconfirmed.json()).error.code, 'TWITCH_BROADCAST_RESULT_UNCONFIRMED');
  assert.equal(calls.filter(call => call.init.method === 'PATCH').length, beforeUnconfirmed + 1,
    'a lost Twitch response is surfaced as unconfirmed and the Worker never retries the write');
  const finalAudit = rawDb.prepare('SELECT action,metadata_json FROM audit_log').all();
  assert.equal(finalAudit.length, 4, 'the intent is audited once even if Twitch accepted the request before the network response was lost');
  assert.doesNotMatch(JSON.stringify(finalAudit), /Maybe updated|connected-broadcaster-token|broadcast-secret/u);
});
