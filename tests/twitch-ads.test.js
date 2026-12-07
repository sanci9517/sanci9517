import assert from "node:assert/strict";
import test from "node:test";
import { readTwitchAdSchedule, snoozeTwitchNextAd, TWITCH_AD_SCHEDULE_READ_SCOPE, TWITCH_AD_SNOOZE_SCOPE } from "../src/core/twitch-ads.ts";

const originalFetch = globalThis.fetch;
const input = { clientId: "client-id", accessToken: "user-token", broadcasterId: "123456", confirmed: true };

test("Twitch ad schedule uses the documented read endpoint and returns a strict safe projection", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  assert.equal(TWITCH_AD_SCHEDULE_READ_SCOPE, "channel:read:ads");
  assert.equal(TWITCH_AD_SNOOZE_SCOPE, "channel:manage:ads");
  const calls = [];
  globalThis.fetch = async (target, init) => {
    calls.push({ url: new URL(String(target)), init });
    return Response.json({ data: [{ snooze_count: 2, snooze_refresh_at: 1700000100, next_ad_at: 1700000200, duration: 90, last_ad_at: 1700000000, preroll_free_time: 75, private: "drop", token: "drop" }] });
  };
  assert.deepEqual(await readTwitchAdSchedule(input), { snoozeCount: 2, snoozeRefreshAt: 1700000100, nextAdAt: 1700000200, duration: 90, lastAdAt: 1700000000, prerollFreeTime: 75 });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url.href, "https://api.twitch.tv/helix/channels/ads?broadcaster_id=123456");
  assert.equal(calls[0].init.method, "GET");
  assert.equal(calls[0].init.headers.Authorization, "Bearer user-token");
  assert.doesNotMatch(JSON.stringify(await readTwitchAdSchedule(input)), /private|token/u);
});

test("Twitch ad snooze is confirmed, exact, privacy-limited and never blindly retried", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init) => {
    calls.push({ url: new URL(String(target)), init });
    return Response.json({ data: [{ snooze_count: 1, snooze_refresh_at: 1700000500, next_ad_at: 1700000800, private: "drop", token: "drop" }] });
  };
  const { confirmed: _confirmed, ...snoozeInput } = input;
  await assert.rejects(snoozeTwitchNextAd({ ...snoozeInput, confirmed: false }), { message: "TWITCH_AD_SNOOZE_INVALID_REQUEST" });
  assert.equal(calls.length, 0);
  assert.deepEqual(await snoozeTwitchNextAd(input), { snoozeCount: 1, snoozeRefreshAt: 1700000500, nextAdAt: 1700000800 });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url.href, "https://api.twitch.tv/helix/channels/ads/schedule/snooze?broadcaster_id=123456");
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.body, undefined);

  let attempts = 0;
  globalThis.fetch = async () => { attempts++; throw new TypeError("lost response"); };
  await assert.rejects(snoozeTwitchNextAd(input), { message: "TWITCH_AD_SNOOZE_RESULT_UNCONFIRMED" });
  assert.equal(attempts, 1);
  globalThis.fetch = async () => new Response("private", { status: 429 });
  await assert.rejects(snoozeTwitchNextAd(input), { message: "TWITCH_ADS_RATE_LIMITED" });
  globalThis.fetch = async () => Response.json({ data: [{ snooze_count: "1", snooze_refresh_at: 0, next_ad_at: 0 }] });
  await assert.rejects(snoozeTwitchNextAd(input), { message: "TWITCH_AD_SNOOZE_RESULT_UNCONFIRMED" });
});

test("Twitch ad API rejects malformed channel/token and schedule data", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  await assert.rejects(readTwitchAdSchedule({ ...input, broadcasterId: "other" }), { message: "TWITCH_ADS_INVALID_REQUEST" });
  await assert.rejects(readTwitchAdSchedule({ ...input, accessToken: "bad token" }), { message: "TWITCH_ADS_INVALID_REQUEST" });
  globalThis.fetch = async () => Response.json({ data: [{ snooze_count: -1, snooze_refresh_at: 0, next_ad_at: 0, duration: 0, last_ad_at: 0, preroll_free_time: 0 }] });
  await assert.rejects(readTwitchAdSchedule(input), { message: "TWITCH_ADS_INVALID_RESPONSE" });
  globalThis.fetch = async () => Response.json({ data: [{ broadcaster_id:"999", snooze_count:2,snooze_refresh_at:0,next_ad_at:0,duration:90,last_ad_at:0,preroll_free_time:0 }] });
  await assert.rejects(readTwitchAdSchedule(input), { message: "TWITCH_ADS_INVALID_RESPONSE" });
  globalThis.fetch = async () => Response.json({ data: [] });
  await assert.rejects(readTwitchAdSchedule(input), { message: "TWITCH_ADS_INVALID_RESPONSE" });
});
