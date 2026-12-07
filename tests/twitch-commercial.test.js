import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeTwitchCommercialInput, startTwitchCommercial, TWITCH_COMMERCIAL_LENGTHS, TWITCH_COMMERCIAL_SCOPE } from '../src/core/twitch-commercial.ts';

const originalFetch = globalThis.fetch;

test('Twitch commercial requests require an explicit confirmation and one documented length', () => {
  assert.equal(TWITCH_COMMERCIAL_SCOPE, 'channel:edit:commercial');
  assert.deepEqual(TWITCH_COMMERCIAL_LENGTHS, [30, 60, 90, 120, 150, 180]);
  assert.deepEqual(normalizeTwitchCommercialInput({ length: 60, confirmed: true }), { length: 60 });
  for (const invalid of [null, [], {}, { length: 30 }, { length: 31, confirmed: true }, { length: '30', confirmed: true }, { length: 30, confirmed: false }, { length: 60, confirmed: true, broadcasterId: '999' }]) {
    assert.equal(normalizeTwitchCommercialInput(invalid), null);
  }
});

test('Twitch commercial starts exactly one broadcaster-bound request and returns only validated fields', async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init) => {
    calls.push({ url: new URL(String(target)), init });
    return Response.json({ data: [{ length: 60, message: 'Commercial break started', retry_after: 300, broadcaster_id: '1144260301', access_token: 'secret' }] });
  };
  const result = await startTwitchCommercial({ clientId: 'client-id', accessToken: 'user-token', broadcasterId: '1144260301', length: 60 });
  assert.deepEqual(result, { length: 60, message: 'Commercial break started', retryAfter: 300 });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url.href, 'https://api.twitch.tv/helix/channels/commercial');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.redirect, 'manual');
  assert.deepEqual(JSON.parse(calls[0].init.body), { broadcaster_id: '1144260301', length: 60 });
  assert.equal(calls[0].init.headers.Authorization, 'Bearer user-token');
  assert.equal(calls[0].init.headers['Client-Id'], 'client-id');
  assert.doesNotMatch(JSON.stringify(result), /broadcaster_id|1144260301|secret|user-token/u);
});

test('Twitch commercial rejects unsafe values and never retries uncertain writes', async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const valid = { clientId: 'client-id', accessToken: 'user-token', broadcasterId: '1144260301', length: 30 };
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response('private error detail', { status: 500 }); };
  await assert.rejects(startTwitchCommercial(valid), { message: 'TWITCH_COMMERCIAL_RESULT_UNCONFIRMED' });
  globalThis.fetch = async () => { calls++; throw new TypeError('lost response'); };
  await assert.rejects(startTwitchCommercial(valid), { message: 'TWITCH_COMMERCIAL_RESULT_UNCONFIRMED' });
  assert.equal(calls, 2);
  globalThis.fetch = async () => new Response('secret', { status: 403 });
  await assert.rejects(startTwitchCommercial(valid), { message: 'TWITCH_COMMERCIAL_SCOPE_REQUIRED' });
  globalThis.fetch = async () => new Response('secret', { status: 429, headers: { 'Retry-After': '120' } });
  await assert.rejects(startTwitchCommercial(valid), error => error.message === 'TWITCH_COMMERCIAL_RATE_LIMITED' && error.retryAfter === 120);
  globalThis.fetch = async () => Response.json({ data: [{ length: 31, message: 'bad', retry_after: 3 }] });
  await assert.rejects(startTwitchCommercial(valid), { message: 'TWITCH_COMMERCIAL_RESULT_UNCONFIRMED' });
  globalThis.fetch = async () => Response.json({ data: [{ length: 30, message: 'bad\u0000message', retry_after: 3 }] });
  await assert.rejects(startTwitchCommercial(valid), { message: 'TWITCH_COMMERCIAL_RESULT_UNCONFIRMED' });
  await assert.rejects(startTwitchCommercial({ ...valid, broadcasterId: 'other' }), { message: 'TWITCH_COMMERCIAL_INVALID_REQUEST' });
});
