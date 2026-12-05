import assert from "node:assert/strict";
import test from "node:test";
import { normalizeTwitchChatMessage, sendTwitchChatMessage, TWITCH_CHAT_PIN_SCOPE, TWITCH_CHAT_WRITE_SCOPE } from "../src/core/twitch-chat-message.ts";

const originalFetch = globalThis.fetch;
const input = { clientId: "chat-send-client", accessToken: "chat-send-token", broadcasterId: "12345", senderId: "12345", message: "  Sziasztok!  " };

test("chat send uses broadcaster-owned user token and only projects Twitch delivery status", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  assert.equal(TWITCH_CHAT_WRITE_SCOPE, "user:write:chat");
  assert.equal(TWITCH_CHAT_PIN_SCOPE, "moderator:manage:chat_messages");
  const calls = [];
  globalThis.fetch = async (target, init) => {
    calls.push({ url: new URL(String(target)), init });
    return Response.json({ data: [{ message_id: "m-123", is_sent: true, drop_reason: null }] });
  };
  assert.deepEqual(await sendTwitchChatMessage(input), { sent: true, messageId: "m-123", dropCode: null, pinned: false });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url.href, "https://api.twitch.tv/helix/chat/messages");
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.headers.Authorization, "Bearer chat-send-token");
  assert.deepEqual(JSON.parse(calls[0].init.body), { broadcaster_id: "12345", sender_id: "12345", message: "Sziasztok!" });

  globalThis.fetch = async () => Response.json({ data: [{ is_sent: false, drop_reason: { code: "automod_held", message: "private provider detail" } }] });
  const dropped = await sendTwitchChatMessage(input);
  assert.deepEqual(dropped, { sent: false, messageId: null, dropCode: "automod_held", pinned: false });
  assert.doesNotMatch(JSON.stringify(dropped), /private provider detail|chat-send-token/u);
});

test("pin is sent in the same Helix request and only confirmed as pinned after Twitch accepts it", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init) => { calls.push({ url: new URL(String(target)), init }); return Response.json({ data: [{ message_id: "m-pin", is_sent: true, drop_reason: null }] }); };
  assert.deepEqual(await sendTwitchChatMessage({ ...input, pin: true }), { sent: true, messageId: "m-pin", dropCode: null, pinned: true });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url.href, "https://api.twitch.tv/helix/chat/messages");
  assert.deepEqual(JSON.parse(calls[0].init.body), { broadcaster_id: "12345", sender_id: "12345", message: "Sziasztok!", pin: true });
  globalThis.fetch = async () => Response.json({ data: [{ message_id: "m-pin", is_sent: false, drop_reason: { code: "automod_held" } }] });
  assert.deepEqual(await sendTwitchChatMessage({ ...input, pin: true }), { sent: false, messageId: null, dropCode: "automod_held", pinned: false });
});

test("chat message normalizer counts Unicode code points and rejects blank, long, multiline and control text", () => {
  assert.equal(normalizeTwitchChatMessage(" e\u0301 "), "é");
  assert.equal([...normalizeTwitchChatMessage("😀".repeat(500))].length, 500);
  assert.equal(normalizeTwitchChatMessage("😀".repeat(501)), null);
  assert.equal(normalizeTwitchChatMessage("  \t "), null);
  assert.equal(normalizeTwitchChatMessage("line one\nline two"), null);
  assert.equal(normalizeTwitchChatMessage({ message: "no" }), null);
});

test("chat sends reject forged sender identity and invalid input before network", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  let calls = 0;
  globalThis.fetch = async () => { calls++; return Response.json({ data: [{ message_id: "id", is_sent: true }] }); };
  await assert.rejects(sendTwitchChatMessage({ ...input, senderId: "999" }), { message: "TWITCH_CHAT_MESSAGE_INVALID_REQUEST" });
  await assert.rejects(sendTwitchChatMessage({ ...input, broadcasterId: "12345&x=1" }), { message: "TWITCH_CHAT_MESSAGE_INVALID_REQUEST" });
  await assert.rejects(sendTwitchChatMessage({ ...input, message: "\n" }), { message: "TWITCH_CHAT_MESSAGE_INVALID_REQUEST" });
  await assert.rejects(sendTwitchChatMessage({ ...input, pin: "true" }), { message: "TWITCH_CHAT_MESSAGE_INVALID_REQUEST" });
  assert.equal(calls, 0);
});

test("chat write errors stay bounded and uncertain sends are not blindly retried", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  for (const [status, code] of [[401, "TWITCH_CHAT_MESSAGE_AUTHORIZATION_FAILED"], [403, "TWITCH_CHAT_MESSAGE_FORBIDDEN"], [404, "TWITCH_CHAT_MESSAGE_NOT_FOUND"], [429, "TWITCH_CHAT_MESSAGE_RATE_LIMITED"], [400, "TWITCH_CHAT_MESSAGE_PROVIDER_REJECTED"], [503, "TWITCH_CHAT_MESSAGE_RESULT_UNCONFIRMED"]]) {
    globalThis.fetch = async () => new Response(null, { status });
    await assert.rejects(sendTwitchChatMessage(input), { message: code });
  }
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error("network lost after send"); };
  await assert.rejects(sendTwitchChatMessage(input), { message: "TWITCH_CHAT_MESSAGE_RESULT_UNCONFIRMED" });
  assert.equal(calls, 1);
  globalThis.fetch = async () => Response.json({ data: [{ is_sent: true, message_id: "m-123" }, { is_sent: true, message_id: "duplicate" }] });
  await assert.rejects(sendTwitchChatMessage(input), { message: "TWITCH_CHAT_MESSAGE_RESULT_UNCONFIRMED" });
});
