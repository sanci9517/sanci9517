import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeTwitchChatSettingsUpdate,
  readTwitchChatSettings,
  TWITCH_CHAT_SETTINGS_MANAGE_SCOPE,
  TWITCH_CHAT_SETTINGS_READ_SCOPE,
  updateTwitchChatSettings
} from "../src/core/twitch-chat-settings.ts";

const originalFetch = globalThis.fetch;
const input = { clientId: "chat-client", accessToken: "chat-token", broadcasterId: "12345" };
function helixSettings(overrides = {}) {
  return {
    broadcaster_id: input.broadcasterId, moderator_id: input.broadcasterId,
    emote_mode: false, follower_mode: true, follower_mode_duration: 0,
    subscriber_mode: false, slow_mode: true, slow_mode_wait_time: 30, unique_chat_mode: false,
    non_moderator_chat_delay: true, non_moderator_chat_delay_duration: 4, ...overrides
  };
}

test("chat settings declares distinct read and manage consent and validates only Twitch fields and ranges", () => {
  assert.equal(TWITCH_CHAT_SETTINGS_READ_SCOPE, "moderator:read:chat_settings");
  assert.equal(TWITCH_CHAT_SETTINGS_MANAGE_SCOPE, "moderator:manage:chat_settings");
  assert.deepEqual(normalizeTwitchChatSettingsUpdate({ followerMode: true, followerModeDuration: 129_600, slowMode: true, slowModeWaitTime: 120 }),
    { followerMode: true, followerModeDuration: 129_600, slowMode: true, slowModeWaitTime: 120 });
  assert.equal(normalizeTwitchChatSettingsUpdate({ followerMode: true, followerModeDuration: 129_601 }), null);
  assert.equal(normalizeTwitchChatSettingsUpdate({ followerModeDuration: 5 }), null, "duration cannot be written without enabling follower-only mode");
  assert.equal(normalizeTwitchChatSettingsUpdate({ followerMode: true }), null, "enabled follower-only mode requires an explicit duration");
  assert.equal(normalizeTwitchChatSettingsUpdate({ slowMode: true, slowModeWaitTime: 2 }), null);
  assert.equal(normalizeTwitchChatSettingsUpdate({ slowModeWaitTime: 3 }), null, "wait time cannot be written without its mode flag");
  assert.equal(normalizeTwitchChatSettingsUpdate({ slowMode: true }), null, "enabled slow mode requires an explicit wait time");
  assert.equal(normalizeTwitchChatSettingsUpdate({ nonModeratorChatDelay: true, nonModeratorChatDelayDuration: 3 }), null);
  assert.equal(normalizeTwitchChatSettingsUpdate({ nonModeratorChatDelay: true, nonModeratorChatDelayDuration: "4" }), null, "provider duration stays an integer rather than a coerced string");
  assert.deepEqual(normalizeTwitchChatSettingsUpdate({ nonModeratorChatDelay: true, nonModeratorChatDelayDuration: 6 }),
    { nonModeratorChatDelay: true, nonModeratorChatDelayDuration: 6 });
  assert.equal(normalizeTwitchChatSettingsUpdate({ emoteMode: "yes" }), null);
  assert.equal(normalizeTwitchChatSettingsUpdate({ extra: true }), null);
  assert.equal(normalizeTwitchChatSettingsUpdate({}), null);
  assert.equal(normalizeTwitchChatSettingsUpdate([]), null);
});

test("chat settings reads ask Helix only for the connected broadcaster and safely project optional fields", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init = {}) => {
    calls.push({ url: new URL(String(target)), init });
    return Response.json({ data: [helixSettings()] });
  };
  const result = await readTwitchChatSettings(input);
  assert.deepEqual(result, {
    emoteMode: false, followerMode: true, followerModeDuration: 0, subscriberMode: false,
    slowMode: true, slowModeWaitTime: 30, uniqueChatMode: false,
    nonModeratorChatDelay: true, nonModeratorChatDelayDuration: 4
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url.origin + calls[0].url.pathname, "https://api.twitch.tv/helix/chat/settings");
  assert.equal(calls[0].url.searchParams.get("broadcaster_id"), "12345");
  assert.equal(calls[0].url.searchParams.get("moderator_id"), "12345");
  assert.equal(calls[0].init.headers.Authorization, "Bearer chat-token");
  assert.equal(calls[0].init.redirect, "manual");
  assert.doesNotMatch(JSON.stringify(result), /broadcaster_id|moderator_id|chat-token/u);

  globalThis.fetch = async () => Response.json({ data: [helixSettings({ non_moderator_chat_delay: undefined, non_moderator_chat_delay_duration: undefined })] });
  const noDelayRead = await readTwitchChatSettings(input);
  assert.equal(noDelayRead.nonModeratorChatDelay, null, "do not invent moderator-only fields the provider omitted");
  assert.equal(noDelayRead.nonModeratorChatDelayDuration, null);
});

test("chat settings reads reject mismatched broadcaster and malformed provider state", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async () => Response.json({ data: [helixSettings({ broadcaster_id: "999" })] });
  await assert.rejects(readTwitchChatSettings(input), { message: "TWITCH_CHAT_SETTINGS_INVALID_RESPONSE" });
  globalThis.fetch = async () => Response.json({ data: [helixSettings({ slow_mode_wait_time: 121 })] });
  await assert.rejects(readTwitchChatSettings(input), { message: "TWITCH_CHAT_SETTINGS_INVALID_RESPONSE" });
  globalThis.fetch = async () => Response.json({ data: [helixSettings(), helixSettings()] });
  await assert.rejects(readTwitchChatSettings(input), { message: "TWITCH_CHAT_SETTINGS_INVALID_RESPONSE" });
});

test("chat setting writes send only mapped fields and surface ambiguous results without retry", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init = {}) => {
    calls.push({ url: new URL(String(target)), init });
    return Response.json({ data: [helixSettings({ follower_mode: false, follower_mode_duration: null, slow_mode: false, slow_mode_wait_time: null, non_moderator_chat_delay: false, non_moderator_chat_delay_duration: null })] });
  };
  const updated = await updateTwitchChatSettings({ ...input, update: { followerMode: false, slowMode: false, nonModeratorChatDelay: false } });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].init.method, "PATCH");
  assert.deepEqual(JSON.parse(calls[0].init.body), { follower_mode: false, slow_mode: false, non_moderator_chat_delay: false });
  assert.equal(updated.followerMode, false);

  globalThis.fetch = async () => { throw new Error("network down"); };
  await assert.rejects(updateTwitchChatSettings({ ...input, update: { emoteMode: true } }), { message: "TWITCH_CHAT_SETTINGS_RESULT_UNCONFIRMED" });
  globalThis.fetch = async () => new Response("upstream failure", { status: 503 });
  await assert.rejects(updateTwitchChatSettings({ ...input, update: { emoteMode: true } }), { message: "TWITCH_CHAT_SETTINGS_RESULT_UNCONFIRMED" });
});

test("the Helix writer rejects unvalidated direct input instead of mapping unknown fields to undefined", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; return Response.json({ data: [helixSettings()] }); };
  await assert.rejects(updateTwitchChatSettings({ ...input, update: { unknown: true } }), { message: "TWITCH_CHAT_SETTINGS_INVALID_REQUEST" });
  await assert.rejects(updateTwitchChatSettings({ ...input, update: { followerMode: true } }), { message: "TWITCH_CHAT_SETTINGS_INVALID_REQUEST" });
  assert.equal(calls, 0, "invalid direct core calls do not reach Twitch");
});
