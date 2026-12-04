import assert from 'node:assert/strict';
import test from 'node:test';
import { createTwitchClip, normalizeTwitchClipInput, TWITCH_CLIP_EDIT_SCOPE } from '../src/core/twitch-clips.ts';

const originalFetch = globalThis.fetch;

test('live clip request input is strict, bounded and defaults to Twitch’s 30 second capture', () => {
  assert.equal(TWITCH_CLIP_EDIT_SCOPE, 'clips:edit');
  assert.deepEqual(normalizeTwitchClipInput({}), { duration: 30 });
  assert.deepEqual(normalizeTwitchClipInput({ title: '  Highlight  ', duration: 45.5 }), { title: 'Highlight', duration: 45.5 });
  for (const invalid of [null, [], { broadcasterId: 'other' }, { title: '  ' }, { title: 'x'.repeat(141) },
    { title: 'unsafe\nname' }, { duration: 4.9 }, { duration: 60.1 }, { duration: 30.01 }, { duration: '30' },
    { title: 4 }, { extra: true }]) {
    assert.equal(normalizeTwitchClipInput(invalid), null, `rejected ${JSON.stringify(invalid).slice(0, 60)}`);
  }
});

test('clip creation uses one owner-bound user-token Helix POST and projects safe links only', async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init) => {
    calls.push({ url: new URL(String(target)), init });
    return Response.json({ data: [{ id: 'FunPoisedGiraffe-KDy2fwLNuUEHU', edit_url: 'https://clips.twitch.tv/FunPoisedGiraffe-KDy2fwLNuUEHU/edit', secret: 'private' }] }, { status: 202 });
  };
  const clip = await createTwitchClip({ clientId: 'client-id', accessToken: 'user-token', broadcasterId: '1144260301', clip: { title: 'Highlight & moment', duration: 45 } });
  assert.deepEqual(clip, {
    id: 'FunPoisedGiraffe-KDy2fwLNuUEHU', url: 'https://clips.twitch.tv/FunPoisedGiraffe-KDy2fwLNuUEHU',
    editUrl: 'https://clips.twitch.tv/FunPoisedGiraffe-KDy2fwLNuUEHU/edit', duration: 45
  });
  assert.equal(calls.length, 1, 'a successful explicit click causes a single request');
  assert.equal(calls[0].url.origin, 'https://api.twitch.tv');
  assert.equal(calls[0].url.pathname, '/helix/clips');
  assert.equal(calls[0].url.searchParams.get('broadcaster_id'), '1144260301');
  assert.equal(calls[0].url.searchParams.get('title'), 'Highlight & moment');
  assert.equal(calls[0].url.searchParams.get('duration'), '45');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.redirect, 'manual');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer user-token');
  assert.equal(calls[0].init.headers['Client-Id'], 'client-id');
  assert.doesNotMatch(JSON.stringify(clip), /private|secret|user-token/u);
});

test('lost, redirected, malformed and 5xx clip responses are unconfirmed and never retried', async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  let calls = 0;
  const input = { clientId: 'client-id', accessToken: 'user-token', broadcasterId: '1144260301', clip: { duration: 30 } };
  globalThis.fetch = async () => { calls++; throw new TypeError('provider detail with token=user-token'); };
  await assert.rejects(createTwitchClip(input), { message: 'TWITCH_CLIP_RESULT_UNCONFIRMED' });
  globalThis.fetch = async () => { calls++; return new Response(null, { status: 302, headers: { Location: 'https://attacker.invalid/steal' } }); };
  await assert.rejects(createTwitchClip(input), { message: 'TWITCH_CLIP_RESULT_UNCONFIRMED' });
  globalThis.fetch = async () => { calls++; return new Response('private response', { status: 500 }); };
  await assert.rejects(createTwitchClip(input), { message: 'TWITCH_CLIP_RESULT_UNCONFIRMED' });
  globalThis.fetch = async () => { calls++; return Response.json({ data: [] }, { status: 202 }); };
  await assert.rejects(createTwitchClip(input), { message: 'TWITCH_CLIP_RESULT_UNCONFIRMED' });
  assert.equal(calls, 4);
});

test('provider clip restrictions, scope, auth, rate limit and title moderation have safe typed failures', async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const input = { clientId: 'client-id', accessToken: 'user-token', broadcasterId: '1144260301', clip: { duration: 30 } };
  for (const [status, code] of [[401, 'TWITCH_CLIP_AUTHORIZATION_FAILED'], [403, 'TWITCH_CLIP_NOT_AVAILABLE'], [404, 'TWITCH_CLIP_NOT_AVAILABLE'], [429, 'TWITCH_CLIP_RATE_LIMITED'], [400, 'TWITCH_CLIP_REQUEST_REJECTED']]) {
    globalThis.fetch = async () => new Response('private provider details', { status });
    await assert.rejects(createTwitchClip(input), { message: code });
  }
});
