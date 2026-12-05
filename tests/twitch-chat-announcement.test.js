import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeTwitchChatAnnouncement,
  sendTwitchChatAnnouncement,
  TWITCH_CHAT_ANNOUNCEMENT_SCOPE
} from "../src/core/twitch-chat-announcement.ts";

const originalFetch = globalThis.fetch;
const input = { clientId: "announcement-client", accessToken: "announcement-token", broadcasterId: "12345", moderatorId: "12345", message: "  Öt perc múlva!  ", color: "purple" };

test("chat announcement validates the bounded color/message contract", () => {
  assert.equal(TWITCH_CHAT_ANNOUNCEMENT_SCOPE, "moderator:manage:announcements");
  assert.deepEqual(normalizeTwitchChatAnnouncement({ message: " e\u0301 ", color: "blue" }), { message: "é", color: "blue" });
  assert.deepEqual(normalizeTwitchChatAnnouncement({ message: "ready" }), { message: "ready", color: "primary" });
  assert.equal(normalizeTwitchChatAnnouncement({ message: "😀".repeat(501) }), null);
  assert.equal(normalizeTwitchChatAnnouncement({ message: "   " }), null);
  assert.equal(normalizeTwitchChatAnnouncement({ message: "line one\nline two" }), null);
  assert.equal(normalizeTwitchChatAnnouncement({ message: "hello", color: "red" }), null);
  assert.equal(normalizeTwitchChatAnnouncement({ message: "hello", broadcaster_id: "999" }), null);
  assert.equal(normalizeTwitchChatAnnouncement(null), null);
});

test("announcement is sent to Twitch with fixed Helix host, connected moderator and 204-only success", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init) => { calls.push({ url: new URL(String(target)), init }); return new Response(null, { status: 204 }); };
  assert.deepEqual(await sendTwitchChatAnnouncement(input), { sent: true, color: "purple" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url.origin + calls[0].url.pathname, "https://api.twitch.tv/helix/chat/announcements");
  assert.equal(calls[0].url.searchParams.get("broadcaster_id"), "12345");
  assert.equal(calls[0].url.searchParams.get("moderator_id"), "12345");
  assert.equal(calls[0].url.searchParams.has("for_source_only"), false, "user-token requests must not send the app-token-only parameter");
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.headers.Authorization, "Bearer announcement-token");
  assert.deepEqual(JSON.parse(calls[0].init.body), { message: "Öt perc múlva!", color: "purple" });
  assert.equal(calls[0].init.redirect, "manual");
});

test("announcement writes reject forged sender IDs before network access", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response(null, { status: 204 }); };
  await assert.rejects(sendTwitchChatAnnouncement({ ...input, moderatorId: "999" }), { message: "TWITCH_CHAT_ANNOUNCEMENT_INVALID_REQUEST" });
  await assert.rejects(sendTwitchChatAnnouncement({ ...input, broadcasterId: "12&x=1" }), { message: "TWITCH_CHAT_ANNOUNCEMENT_INVALID_REQUEST" });
  await assert.rejects(sendTwitchChatAnnouncement({ ...input, color: "yellow" }), { message: "TWITCH_CHAT_ANNOUNCEMENT_INVALID_REQUEST" });
  assert.equal(calls, 0);
});

test("announcement API statuses are safe and ambiguous non-idempotent sends are not retried", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  for (const [status, code] of [[401, "TWITCH_CHAT_ANNOUNCEMENT_AUTHORIZATION_FAILED"], [403, "TWITCH_CHAT_ANNOUNCEMENT_FORBIDDEN"], [429, "TWITCH_CHAT_ANNOUNCEMENT_RATE_LIMITED"], [400, "TWITCH_CHAT_ANNOUNCEMENT_PROVIDER_REJECTED"], [503, "TWITCH_CHAT_ANNOUNCEMENT_RESULT_UNCONFIRMED"], [200, "TWITCH_CHAT_ANNOUNCEMENT_RESULT_UNCONFIRMED"]]) {
    globalThis.fetch = async () => new Response(null, { status });
    await assert.rejects(sendTwitchChatAnnouncement(input), { message: code });
  }
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error("connection lost after Twitch may accept write"); };
  await assert.rejects(sendTwitchChatAnnouncement(input), { message: "TWITCH_CHAT_ANNOUNCEMENT_RESULT_UNCONFIRMED" });
  assert.equal(calls, 1);
});
