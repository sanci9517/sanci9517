import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeTwitchChattersCursor,
  readTwitchChatters,
  TWITCH_CHATTERS_PAGE_SIZE,
  TWITCH_CHATTERS_READ_SCOPE
} from "../src/core/twitch-chatters.ts";

const originalFetch = globalThis.fetch;
const input = { clientId: "chatters-client", accessToken: "chatters-secret", broadcasterId: "12345" };

test("chatters requires only the official read scope and bounds opaque cursors", () => {
  assert.equal(TWITCH_CHATTERS_READ_SCOPE, "moderator:read:chatters");
  assert.equal(TWITCH_CHATTERS_PAGE_SIZE, 100);
  assert.equal(normalizeTwitchChattersCursor(undefined), null);
  assert.equal(normalizeTwitchChattersCursor(null), null);
  assert.equal(normalizeTwitchChattersCursor("opaque/+= cursor"), "opaque/+= cursor");
  assert.equal(normalizeTwitchChattersCursor("x".repeat(4097)), undefined);
  assert.equal(normalizeTwitchChattersCursor("bad\ncursor"), undefined);
  assert.equal(normalizeTwitchChattersCursor({}), undefined);
});

test("chatters pages use the server-owned broadcaster identity and project only public list fields", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init = {}) => {
    calls.push({ url: new URL(String(target)), init });
    return Response.json({
      data: [{ user_id: "9001", user_login: "viewer_one", user_name: "<img src=x onerror=alert(1)>" }],
      pagination: { cursor: "next/opaque==" }, total: 34
    });
  };
  const page = await readTwitchChatters({ ...input, cursor: "page one/+=" });
  assert.deepEqual(page, { items: [{ id: "9001", login: "viewer_one", name: "<img src=x onerror=alert(1)>" }], total: 34, nextCursor: "next/opaque==" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url.origin + calls[0].url.pathname, "https://api.twitch.tv/helix/chat/chatters");
  assert.equal(calls[0].url.searchParams.get("broadcaster_id"), "12345");
  assert.equal(calls[0].url.searchParams.get("moderator_id"), "12345");
  assert.equal(calls[0].url.searchParams.get("first"), "100");
  assert.equal(calls[0].url.searchParams.get("after"), "page one/+=");
  assert.equal(calls[0].init.headers.Authorization, "Bearer chatters-secret");
  assert.equal(calls[0].init.redirect, "manual");
  assert.equal(calls[0].init.signal instanceof AbortSignal, true);
  assert.doesNotMatch(JSON.stringify(page), /chatters-secret|broadcaster_id|moderator_id/u);
});

test("chatters rejects bad identity, cursor and malformed provider pages before leaking data", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  let calls = 0;
  globalThis.fetch = async () => { calls++; return Response.json({ data: [], total: 0 }); };
  await assert.rejects(readTwitchChatters({ ...input, broadcasterId: "12345&moderator_id=9" }), { message: "TWITCH_CHATTERS_INVALID_REQUEST" });
  await assert.rejects(readTwitchChatters({ ...input, cursor: "bad\ncursor" }), { message: "TWITCH_CHATTERS_INVALID_REQUEST" });
  assert.equal(calls, 0);

  globalThis.fetch = async () => Response.json({ data: [{ user_id: "not-an-id", user_login: "viewer", user_name: "Viewer" }], total: 1 });
  await assert.rejects(readTwitchChatters(input), { message: "TWITCH_CHATTERS_INVALID_RESPONSE" });
  globalThis.fetch = async () => Response.json({ data: [], total: 1.5 });
  await assert.rejects(readTwitchChatters(input), { message: "TWITCH_CHATTERS_INVALID_RESPONSE" });
  globalThis.fetch = async () => Response.json({ data: [], pagination: { cursor: "x".repeat(4097) }, total: 0 });
  await assert.rejects(readTwitchChatters(input), { message: "TWITCH_CHATTERS_INVALID_RESPONSE" });
});

test("chatters maps provider permissions, rate limits and transport failures", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  for (const [status, code] of [[401, "TWITCH_CHATTERS_AUTHORIZATION_FAILED"], [403, "TWITCH_CHATTERS_FORBIDDEN"], [404, "TWITCH_CHATTERS_NOT_FOUND"], [429, "TWITCH_CHATTERS_RATE_LIMITED"], [400, "TWITCH_CHATTERS_PROVIDER_REJECTED"], [503, "TWITCH_CHATTERS_UNAVAILABLE"]]) {
    globalThis.fetch = async () => new Response(null, { status });
    await assert.rejects(readTwitchChatters(input), { message: code });
  }
  globalThis.fetch = async () => { const error = new Error("offline"); error.name = "TypeError"; throw error; };
  await assert.rejects(readTwitchChatters(input), { message: "TWITCH_CHATTERS_UNAVAILABLE" });
});
