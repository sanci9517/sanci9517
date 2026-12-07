import assert from 'node:assert/strict';
import test from 'node:test';
import { createTwitchClip, createTwitchVodClip, normalizeTwitchClipInput, normalizeTwitchVodClipInput, parseTwitchVideoDurationSeconds, TWITCH_CLIP_EDIT_SCOPE, TWITCH_CLIP_FROM_VOD_SCOPE } from '../src/core/twitch-clips.ts';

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

test('VOD clip input and Twitch video durations are strictly bounded', () => {
  assert.equal(TWITCH_CLIP_FROM_VOD_SCOPE, 'channel:manage:clips');
  assert.deepEqual(normalizeTwitchVodClipInput({ vodId: '123456789', title: 'Moment', duration: 30, vodOffset: 300 }),
    { vodId: '123456789', title: 'Moment', duration: 30, vodOffset: 300 });
  for (const invalid of [null, [], { vodId: 'abc', title: 'Moment', duration: 30, vodOffset: 300 },
    { vodId: '123', title: ' ', duration: 30, vodOffset: 300 }, { vodId: '123', title: 'Moment', duration: 4, vodOffset: 300 },
    { vodId: '123', title: 'Moment', duration: 30.01, vodOffset: 300 }, { vodId: '123', title: 'Moment', duration: 30, vodOffset: 29 },
    { vodId: '123', title: 'Moment', duration: 30, vodOffset: 300.5 }, { vodId: '123', title: 'Moment', duration: 30, vodOffset: 172801 },
    { vodId: '123', title: 'Moment', duration: 30, vodOffset: 300, broadcasterId: 'other' }]) {
    assert.equal(normalizeTwitchVodClipInput(invalid), null);
  }
  assert.equal(parseTwitchVideoDurationSeconds('1h2m3s'), 3723);
  assert.equal(parseTwitchVideoDurationSeconds('5m'), 300);
  assert.equal(parseTwitchVideoDurationSeconds('30.5s'), 30.5);
  for (const invalid of ['0s', '', '1h60m', '1m60s', '5x', '2d', '1000h', 30]) assert.equal(parseTwitchVideoDurationSeconds(invalid), null);
});

test('VOD clip verifies VOD ownership before one asynchronous write and returns only safe Twitch URLs', async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init) => {
    const url = new URL(String(target)); calls.push({ url, init });
    if (url.pathname === '/helix/videos') return Response.json({ data: [{ id: '123456789', user_id: '1144260301', type: 'archive', duration: '1h2m3s', private: 'drop' }] });
    return Response.json({ data: [{ id: 'MomentSlug-123', edit_url: 'https://www.twitch.tv/sanci9517/clip/MomentSlug-123', secret: 'drop' }] }, { status: 202 });
  };
  const clip = await createTwitchVodClip({ clientId: 'client-id', accessToken: 'user-token', broadcasterId: '1144260301', broadcasterLogin: 'sanci9517',
    vodClip: { vodId: '123456789', title: 'A VOD-pillanat', duration: 45.5, vodOffset: 300 } });
  assert.deepEqual(clip, { id: 'MomentSlug-123', url: 'https://www.twitch.tv/sanci9517/clip/MomentSlug-123', editUrl: clip.url, duration: 45.5, vodId: '123456789', vodOffset: 300 });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url.pathname, '/helix/videos');
  assert.equal(calls[0].url.searchParams.get('id'), '123456789');
  assert.equal(calls[0].url.searchParams.get('user_id'), null);
  assert.equal(calls[1].url.pathname, '/helix/videos/clips');
  assert.deepEqual(Object.fromEntries(calls[1].url.searchParams), { broadcaster_id: '1144260301', editor_id: '1144260301', vod_id: '123456789', vod_offset: '300', duration: '45.5', title: 'A VOD-pillanat' });
  assert.equal(calls[0].init.headers.Authorization, 'Bearer user-token');
  assert.equal(calls[1].init.method, 'POST');
  assert.equal(calls[1].init.redirect, 'manual');
  assert.doesNotMatch(JSON.stringify(clip), /secret|private|user-token|A VOD-pillanat/u);
});

test('VOD clip rejects foreign VODs, offsets beyond duration, and uncertain writes without retry', async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const input = { clientId: 'client-id', accessToken: 'user-token', broadcasterId: '1144260301', broadcasterLogin: 'sanci9517', vodClip: { vodId: '123456789', title: 'Moment', duration: 30, vodOffset: 300 } };
  let posts = 0;
  globalThis.fetch = async target => {
    const url = new URL(String(target));
    if (url.pathname === '/helix/videos') return Response.json({ data: [{ id: '123456789', user_id: 'other-owner', type: 'archive', duration: '2h' }] });
    posts++;
    return new Response('private provider detail', { status: 500 });
  };
  await assert.rejects(createTwitchVodClip(input), { message: 'TWITCH_VOD_CLIP_NOT_AVAILABLE' });
  assert.equal(posts, 0, 'foreign or malformed provider content never reaches the non-idempotent clip creation endpoint');
  globalThis.fetch = async () => Response.json({ data: [{ id: '123456789', user_id: '1144260301', type: 'archive', duration: '2m' }] });
  await assert.rejects(createTwitchVodClip(input), { message: 'TWITCH_VOD_CLIP_INVALID_REQUEST' });
  assert.equal(posts, 0, 'an offset beyond the actual VOD duration never reaches Twitch');
  let calls = 0;
  globalThis.fetch = async target => {
    calls++;
    if (new URL(String(target)).pathname === '/helix/videos') return Response.json({ data: [{ id: '123456789', user_id: '1144260301', type: 'archive', duration: '1h' }] });
    throw new TypeError('lost provider response');
  };
  await assert.rejects(createTwitchVodClip(input), { message: 'TWITCH_VOD_CLIP_RESULT_UNCONFIRMED' });
  assert.equal(calls, 2, 'the uncertain one-shot write is never retried');
});

test('live clip accepts the current Twitch edit URL only for the connected login and exact clip ID', async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const input={clientId:'client-id',accessToken:'user-token',broadcasterId:'1144260301',broadcasterLogin:'sanci9517',clip:{duration:30}};
  for (const [url,expected] of [
    ['https://www.twitch.tv/sanci9517/clip/ClipSlug','https://www.twitch.tv/sanci9517/clip/ClipSlug'],
    ['https://www.twitch.tv/elsewhere/clip/ClipSlug',null],
    ['https://www.twitch.tv/sanci9517/clip/Foreign',null],
    ['https://www.twitch.tv:8443/sanci9517/clip/ClipSlug',null],
    ['https://clips.twitch.tv:8443/ClipSlug/edit',null],
    ['https://www.twitch.tv/sanci9517/clip/ClipSlug?secret=x',null]
  ]) {
    globalThis.fetch=async()=>Response.json({data:[{id:'ClipSlug',edit_url:url}]},{status:202});
    assert.equal((await createTwitchClip(input)).editUrl,expected);
  }
});
