import assert from 'node:assert/strict';
import test from 'node:test';

import { publicPagesRoute } from '../src/routes/public/pages.ts';
import { createTwitchAuthorizationUrl } from '../src/core/twitch-oauth.ts';
import { getTwitchScheduleConnectionIdentity } from '../src/core/schedule/twitch-sync.ts';
import { validateSiteId } from '../src/core/site-context.ts';

const SITE_ID = 'site-default';
const USER_ID = 'user-test';

function emptyPagesDb() {
  const calls = [];
  return {
    calls,
    prepare(sql) {
      let binds = [];
      const statement = {
        bind(...values) {
          binds = values;
          return statement;
        },
        async all() {
          calls.push({ method: 'all', sql, binds });
          assert.match(sql, /FROM pages WHERE site_id=?/);
          assert.equal(binds[0], SITE_ID);
          return { results: [] };
        },
        async first() {
          calls.push({ method: 'first', sql, binds });
          assert.match(sql, /FROM pages WHERE site_id=\?1 AND archived_at IS NULL AND published_slug=\?2/);
          assert.equal(binds[0], SITE_ID);
          assert.equal(binds[1], 'about');
          return null;
        }
      };
      return statement;
    }
  };
}

function oauthStateDb() {
  const calls = [];
  return {
    calls,
    async batch(statements) {
      calls.push(...statements);
    },
    prepare(sql) {
      const statement = {
        sql,
        binds: [],
        async first() { assert.match(sql, /FROM site_twitch_connections/); return null; },
        bind(...values) {
          statement.binds = values;
          return statement;
        }
      };
      return statement;
    }
  };
}

test('public page list is site-scoped', async () => {
  const DB = emptyPagesDb();
  const env = { DB };
  const response = await publicPagesRoute(
    new Request('https://example.test/api/public/pages'),
    env
  );

  assert.equal(response.status, 200);
  assert.equal(DB.calls.length, 1);
});

test('public page lookup is site-scoped', async () => {
  const DB = emptyPagesDb();
  const env = { DB };
  const response = await publicPagesRoute(
    new Request('https://example.test/api/public/pages?slug=about'),
    env
  );

  assert.equal(response.status, 404);
  assert.equal(DB.calls.length, 1);
});

test('Twitch OAuth state creation writes site ownership atomically', async () => {
  const DB = oauthStateDb();
  const env = {
    DB,
    TWITCH_CLIENT_ID: 'test-client-id',
    TWITCH_CLIENT_SECRET: 'test-client-secret',
    TWITCH_TOKEN_ENCRYPTION_KEY: 'test-encryption-key'
  };

  const target = await createTwitchAuthorizationUrl(
    new Request('https://example.test/api/integrations/twitch/connect'),
    env,
    USER_ID,
    SITE_ID
  );

  assert.equal(new URL(target).pathname, '/oauth2/authorize');
  assert.deepEqual(new URL(target).searchParams.get('scope').split(' ').sort(), ['channel:edit:commercial', 'channel:manage:ads', 'channel:manage:broadcast', 'channel:manage:clips', 'channel:manage:moderators', 'channel:manage:polls', 'channel:manage:predictions', 'channel:manage:redemptions', 'channel:manage:schedule', 'channel:manage:vips', 'channel:read:ads', 'channel:read:goals', 'channel:read:subscriptions', 'channel:read:vips', 'clips:edit', 'moderation:read', 'moderator:manage:announcements', 'moderator:manage:automod', 'moderator:manage:automod_settings', 'moderator:manage:banned_users', 'moderator:manage:chat_messages', 'moderator:manage:chat_settings', 'moderator:manage:shield_mode', 'moderator:manage:warnings', 'moderator:read:automod_settings', 'moderator:read:chat_settings', 'moderator:read:chatters', 'moderator:read:followers', 'moderator:read:blocked_terms', 'moderator:read:shield_mode', 'moderator:read:unban_requests', 'moderator:manage:blocked_terms', 'moderator:manage:unban_requests', 'user:write:chat', 'moderator:manage:shoutouts', 'moderator:manage:suspicious_users', 'user:read:moderated_channels', 'user:read:emotes', 'channel:read:charity', 'channel:read:hype_train', 'channel:read:editors', 'user:read:follows', 'user:manage:blocked_users', 'user:manage:chat_color', 'user:edit', 'channel:manage:videos', 'channel:manage:raids', 'bits:read', 'user:read:subscriptions', 'channel:manage:guest_star', 'channel:manage:extensions', 'user:manage:whispers'].sort());
  assert.equal(DB.calls.length, 2);
  assert.equal(DB.calls[1].sql.includes('INSERT INTO twitch_oauth_states (id,user_id,site_id,state_hash,expires_at)'), true);
  assert.deepEqual(DB.calls[1].binds.slice(1, 3), [USER_ID, SITE_ID]);
});


test('site context rejects missing or invalid site IDs', () => {
  for (const value of [undefined, null, '', '   ', 123, {}, []]) {
    assert.throws(() => validateSiteId(value), /SITE_CONTEXT_INVALID/);
  }

  assert.equal(validateSiteId(' site-default '), 'site-default');
});

test('Twitch Schedule connection identity is site-scoped and survives initiator changes', async () => {
  const calls = [];
  const DB = {
    prepare(sql) {
      let binds = [];
      const statement = {
        bind(...values) {
          binds = values;
          return statement;
        },
        async first() {
          calls.push({ sql, binds });
          assert.match(sql, /FROM site_twitch_connections WHERE id=\? AND site_id=\? LIMIT 1/);
          if (binds[0] !== 'connection-a' || binds[1] !== SITE_ID) return null;
          return { broadcasterId: 'broadcaster-a' };
        }
      };
      return statement;
    }
  };

  const identity = await getTwitchScheduleConnectionIdentity(
    { DB },
    SITE_ID,
    USER_ID,
    'connection-a'
  );
  assert.deepEqual(identity, { broadcasterId: 'broadcaster-a' });

  const afterInitiatorDeletion = await getTwitchScheduleConnectionIdentity({ DB }, SITE_ID, 'different-admin', 'connection-a');
  assert.deepEqual(afterInitiatorDeletion, { broadcasterId: 'broadcaster-a' });
  await assert.rejects(() => getTwitchScheduleConnectionIdentity({ DB }, 'other-site', USER_ID, 'connection-a'), /TWITCH_CONNECTION_NOT_FOUND/);
  assert.equal(calls.length, 3);
});


test('public lookup excludes unpublished draft slugs and disables caching', async () => {
  const DB = emptyPagesDb();
  const response = await publicPagesRoute(
    new Request('https://example.test/api/public/pages?slug=about'),
    { DB }
  );
  assert.equal(response.status, 404);
  assert.ok(DB.calls[0].sql.includes('published_slug=?2'));
  assert.match(DB.calls[0].sql, /is_published=1/);
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store, max-age=0');
  assert.equal(response.headers.get('Vary'), 'Cookie');
});

test('public page list only selects published pages', async () => {
  const DB = emptyPagesDb();
  const response = await publicPagesRoute(
    new Request('https://example.test/api/public/pages'),
    { DB }
  );
  assert.equal(response.status, 200);
  assert.match(DB.calls[0].sql, /is_published=1/);
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store, max-age=0');
});
