import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeTwitchChatAction,
  executeTwitchChatAction,
  readTwitchPinnedChatMessage,
  readTwitchSharedChatSession,
  TWITCH_CHAT_ACTIONS_READ_SCOPE,
  TWITCH_CHAT_ACTIONS_MANAGE_SCOPE,
  TWITCH_SHOUTOUT_SCOPE
} from "../src/core/twitch-chat-actions.ts";

const originalFetch = globalThis.fetch;
const input = { clientId: "chat-actions-client", accessToken: "private-token", broadcasterId: "12345" };
const pin = {
  message_id: "abc-def-123-456",
  broadcaster_id: input.broadcasterId,
  sender_user_id: "12826", sender_user_login: "twitch", sender_user_name: "Twitch",
  pinned_by_user_id: "12345", pinned_by_user_login: "sanci9517", pinned_by_user_name: "Sanci",
  message: { text: "<hello> bleedPurple", fragments: [{ type: "emote", private: "ignored" }] },
  starts_at: "2026-05-06T12:30:00Z", ends_at: null,
  updated_at: "2026-05-06T12:30:00Z", private_field: "ignore me"
};
const session = {
  session_id: "359bce59-fa4e-41a5-bd6f-9bc0c8360485", host_broadcaster_id: "198704263",
  participants: [{ broadcaster_id: "198704263", private_field: "ignored" }, { broadcaster_id: input.broadcasterId }],
  created_at: "2024-09-29T19:45:37Z", updated_at: "2024-09-29T19:45:37Z",
  secret: "ignore me"
};

test("chat action normalization uses exact keys, supported durations and nonempty message IDs", () => {
  assert.equal(TWITCH_CHAT_ACTIONS_READ_SCOPE, "moderator:read:chat_messages");
  assert.equal(TWITCH_CHAT_ACTIONS_MANAGE_SCOPE, "moderator:manage:chat_messages");
  assert.equal(TWITCH_SHOUTOUT_SCOPE, "moderator:manage:shoutouts");
  assert.deepEqual(normalizeTwitchChatAction({ action: "pin", messageId: "abc", durationSeconds: 30 }), { action: "pin", messageId: "abc", durationSeconds: 30 });
  assert.deepEqual(normalizeTwitchChatAction({ action: "update-pin", messageId: "abc", durationSeconds: 1800 }), { action: "update-pin", messageId: "abc", durationSeconds: 1800 });
  assert.deepEqual(normalizeTwitchChatAction({ action: "pin", messageId: "abc" }), { action: "pin", messageId: "abc" });
  assert.deepEqual(normalizeTwitchChatAction({ action: "delete-message", messageId: "abc" }), { action: "delete-message", messageId: "abc" });
  assert.deepEqual(normalizeTwitchChatAction({ action: "shoutout", targetBroadcasterId: "98765" }), { action: "shoutout", targetBroadcasterId: "98765" });
  for (const invalid of [
    null, [], {}, { action: "clear-chat" }, { action: "clear-chat", confirmation:"yes" }, { action:"clear-chat", confirmation:"CHAT TÖRLÉSE", messageId:"123" }, { action: "delete-message" }, { action: "delete-message", messageId: "" },
    { action: "delete-message", messageId: "abc&x=1" }, { action: "unpin", messageId: "abc\n" },
    { action: "unpin", messageId: "abc", durationSeconds: 30 }, { action: "pin", messageId: "abc", durationSeconds: 29 },
    { action: "pin", messageId: "abc", durationSeconds: 1801 }, { action: "pin", messageId: "abc", durationSeconds: 30.1 },
    { action: "pin", messageId: "abc", durationSeconds: null }, { action: "pin", messageId: "abc", durationSeconds: "30" },
    { action: "pin", messageId: "abc", moderatorId: "wrong" }, { action: "pin", messageId: "a".repeat(129) },
    { action: "shoutout", targetBroadcasterId: "123&x=1" }, { action: "shoutout", targetBroadcasterId: 123 },
    { action: "shoutout", targetBroadcasterId: "123", broadcasterId: "987" }
  ]) assert.equal(normalizeTwitchChatAction(invalid), null);
});

test("GET pinned chat message derives moderator and broadcaster from the connection and projects safe fields only", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async (target, init) => {
    const url = new URL(String(target));
    assert.equal(url.origin + url.pathname, "https://api.twitch.tv/helix/chat/pins");
    assert.equal(url.searchParams.get("broadcaster_id"), input.broadcasterId);
    assert.equal(url.searchParams.get("moderator_id"), input.broadcasterId);
    assert.equal(init.method, "GET");
    assert.equal(init.headers.Authorization, "Bearer private-token");
    assert.equal(init.redirect, "manual");
    assert.equal(init.signal instanceof AbortSignal, true);
    return Response.json({ data: [pin], secret: "ignore" });
  };
  assert.deepEqual(await readTwitchPinnedChatMessage(input), {
    messageId: pin.message_id,
    senderId: "12826", senderLogin: "twitch", senderName: "Twitch",
    pinnedById: "12345", pinnedByLogin: "sanci9517", pinnedByName: "Sanci",
    text: "<hello> bleedPurple", startsAt: pin.starts_at, endsAt: null
  });
  globalThis.fetch = async () => Response.json({ data: [] });
  assert.equal(await readTwitchPinnedChatMessage(input), null);
  globalThis.fetch = async () => Response.json({ data: [{ ...pin, message: null, ends_at: "2026-05-06T12:35:00Z" }] });
  assert.equal((await readTwitchPinnedChatMessage(input)).text, null);
});

test("GET pinned message rejects malformed provider data and cross-channel leakage", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  for (const data of [
    [{ ...pin, broadcaster_id: "999" }], [pin, pin], [{ ...pin, starts_at: "junk" }],
    [{ ...pin, ends_at: "" }], [{ ...pin, message: { text: "x".repeat(501) } }],
    [{ ...pin, message_id: "" }], [{ ...pin, sender_user_name: "name\nline" }], {}
  ]) {
    globalThis.fetch = async () => Response.json({ data });
    await assert.rejects(readTwitchPinnedChatMessage(input), { message: "TWITCH_CHAT_ACTIONS_INVALID_RESPONSE" });
  }
});

test("GET shared chat returns active participant IDs or null, never credentials/raw payload", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async (target, init) => {
    const url = new URL(String(target));
    assert.equal(url.origin + url.pathname, "https://api.twitch.tv/helix/shared_chat/session");
    assert.equal(url.searchParams.get("broadcaster_id"), input.broadcasterId);
    assert.equal(url.searchParams.has("moderator_id"), false);
    assert.equal(init.method, "GET");
    return Response.json({ data: [session] });
  };
  assert.deepEqual(await readTwitchSharedChatSession(input), {
    sessionId: session.session_id, hostBroadcasterId: session.host_broadcaster_id,
    participantBroadcasterIds: [session.host_broadcaster_id, input.broadcasterId],
    createdAt: session.created_at, updatedAt: session.updated_at
  });
  globalThis.fetch = async () => Response.json({ data: [] });
  assert.equal(await readTwitchSharedChatSession(input), null);
  for (const malformed of [
    { ...session, participants: [{ broadcaster_id: "198704263" }, { broadcaster_id: "999" }] },
    { ...session, participants: [{ broadcaster_id: "198704263" }, { broadcaster_id: input.broadcasterId }, { broadcaster_id: input.broadcasterId }] },
    { ...session, participants: [{ broadcaster_id: input.broadcasterId }] }, { ...session, participants: [] },
    { ...session, session_id: "" }, { ...session, updated_at: "bad" }
  ]) {
    globalThis.fetch = async () => Response.json({ data: [malformed] });
    await assert.rejects(readTwitchSharedChatSession(input), { message: "TWITCH_CHAT_ACTIONS_INVALID_RESPONSE" });
  }
});

test("each mutation sends only documented Helix method/parameters and reports 204 success", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init) => {
    calls.push({ url: new URL(String(target)), init });
    return new Response(null, { status: 204 });
  };
  const expected = [
    [{ action: "pin", messageId: "abc", durationSeconds: 60 }, "PUT", "/chat/pins", { message_id: "abc", duration_seconds: "60" }],
    [{ action: "update-pin", messageId: "abc" }, "PATCH", "/chat/pins", { message_id: "abc" }],
    [{ action: "unpin", messageId: "abc" }, "DELETE", "/chat/pins", { message_id: "abc" }],
    [{ action: "delete-message", messageId: "abc" }, "DELETE", "/moderation/chat", { message_id: "abc" }],
    [{ action: "clear-chat", confirmation:"CHAT TÖRLÉSE" }, "DELETE", "/moderation/chat", {}],
    [{ action: "shoutout", targetBroadcasterId: "987" }, "POST", "/chat/shoutouts", { to_broadcaster_id: "987" }]
  ];
  for (const [action] of expected) assert.deepEqual(await executeTwitchChatAction({ ...input, action }), { ok: true });
  assert.equal(calls.length, expected.length);
  for (const [i, [action, method, path, additional]] of expected.entries()) {
    const { url, init } = calls[i];
    assert.equal(url.origin + url.pathname, "https://api.twitch.tv/helix" + path);
    assert.deepEqual(Object.fromEntries(url.searchParams), {
      [action.action === "shoutout" ? "from_broadcaster_id" : "broadcaster_id"]: input.broadcasterId,
      moderator_id: input.broadcasterId, ...additional
    });
    assert.equal(init.method, method);
    assert.equal(init.redirect, "manual");
    assert.equal(init.headers.Authorization, "Bearer private-token");
    assert.equal(init.headers["Client-Id"], input.clientId);
    assert.equal(init.body, undefined);
  }
});

test("invalid context, forged action identity, self-shoutout and missing IDs make no request", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response(null, { status: 204 }); };
  for (const invalid of [
    { ...input, broadcasterId: "123&y=1", action: { action: "pin", messageId: "abc" } },
    { ...input, action: { action: "shoutout", targetBroadcasterId: input.broadcasterId } },
    { ...input, action: { action: "pin", messageId: "abc", broadcasterId: "999" } },
    { ...input, action: { action: "delete-message" } },
    { ...input, action: { action: "delete-message", messageId: "" } }
  ]) await assert.rejects(executeTwitchChatAction(invalid), { message: "TWITCH_CHAT_ACTIONS_INVALID_REQUEST" });
  await assert.rejects(readTwitchPinnedChatMessage({ ...input, broadcasterId: "abc" }), { message: "TWITCH_CHAT_ACTIONS_INVALID_REQUEST" });
  await assert.rejects(readTwitchSharedChatSession({ ...input, broadcasterId: "abc" }), { message: "TWITCH_CHAT_ACTIONS_INVALID_REQUEST" });
  assert.equal(calls, 0);
});

test("provider status mapping does not leak body or retry ambiguous mutations", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const action = { action: "delete-message", messageId: "abc" };
  const statuses = [
    [400, "PROVIDER_REJECTED"], [401, "AUTHORIZATION_FAILED"], [403, "FORBIDDEN"], [404, "NOT_FOUND"],
    [409, "CONFLICT"], [422, "PROVIDER_REJECTED"], [429, "RATE_LIMITED"], [503, "RESULT_UNCONFIRMED"],
    [200, "RESULT_UNCONFIRMED"], [302, "RESULT_UNCONFIRMED"]
  ];
  for (const [status, code] of statuses) {
    let calls = 0;
    globalThis.fetch = async () => { calls++; return new Response("private provider error", { status }); };
    await assert.rejects(executeTwitchChatAction({ ...input, action }), { message: "TWITCH_CHAT_ACTIONS_" + code });
    assert.equal(calls, 1);
  }
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error("transport uncertain private data"); };
  await assert.rejects(executeTwitchChatAction({ ...input, action }), { message: "TWITCH_CHAT_ACTIONS_RESULT_UNCONFIRMED" });
  assert.equal(calls, 1);
  await assert.rejects(readTwitchPinnedChatMessage(input), { message: "TWITCH_CHAT_ACTIONS_UNAVAILABLE" });
  globalThis.fetch = async () => new Response(null, { status: 204 });
  await assert.rejects(readTwitchSharedChatSession(input), { message: "TWITCH_CHAT_ACTIONS_INVALID_RESPONSE" });
});
