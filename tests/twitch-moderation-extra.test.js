import assert from "node:assert/strict";
import test from "node:test";
import {
  checkTwitchAutoModMessages, checkTwitchAutoModStatus, manageTwitchHeldAutoModMessage,
  normalizeTwitchAutoModMessage, normalizeTwitchModeratedChannelsCursor, normalizeTwitchSuspiciousStatus,
  normalizeTwitchSuspiciousUserId, readTwitchModeratedChannels, setTwitchSuspiciousStatus
} from "../src/core/twitch-moderation-extra.ts";

const originalFetch = globalThis.fetch;
const input = { clientId: "test-client", accessToken: "test-token", broadcasterId: "123", moderatorId: "123" };
const fixture = { user_id: "456", broadcaster_id: "123", moderator_id: "123", status: "RESTRICTED", updated_at: "2026-01-01T10:00:00Z", types: ["DETECTED_BAN_EVADER"], private: "never return" };

test("AutoMod check uses explicit simulation and correlates shuffled results without leaking message text", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async (target, init) => {
    const url = new URL(target);
    assert.equal(url.href, "https://api.twitch.tv/helix/moderation/enforcements/status?broadcaster_id=123");
    assert.equal(init.method, "POST");
    assert.equal(init.redirect, "manual");
    assert.equal(init.headers.Authorization, "Bearer test-token");
    assert.deepEqual(JSON.parse(init.body), { data: [{ msg_id: "1", msg_text: "Teszt" }, { msg_id: "2", msg_text: "Másik" }] });
    return Response.json({ data: [{ msg_id: "2", is_permitted: false, private: "not projected" }, { msg_id: "1", is_permitted: true }] });
  };
  assert.deepEqual(await checkTwitchAutoModMessages({ ...input, messages: [" Teszt ", "Másik"] }), [{ permitted: true }, { permitted: false }]);
  globalThis.fetch = async () => Response.json({ data: [{ msg_id: "1", is_permitted: false }] });
  assert.deepEqual(await checkTwitchAutoModStatus({ ...input, message: "Teszt" }), { permitted: false });
});

test("AutoMod input and result validation fails closed", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  let calls = 0;
  globalThis.fetch = async () => { calls++; return Response.json({ data: [] }); };
  assert.equal(normalizeTwitchAutoModMessage(" e\u0301 "), "é");
  assert.equal([...normalizeTwitchAutoModMessage("😀".repeat(500))].length, 500);
  for (const bad of [null, "\nfoo", "", "😀".repeat(501)]) {
    assert.equal(normalizeTwitchAutoModMessage(bad), null);
    await assert.rejects(checkTwitchAutoModStatus({ ...input, message: bad }), { message: "TWITCH_MODERATION_EXTRA_INVALID_REQUEST" });
  }
  for (const bad of [[], new Array(1), Array(101).fill("a")]) {
    await assert.rejects(checkTwitchAutoModMessages({ ...input, messages: bad }), { message: "TWITCH_MODERATION_EXTRA_INVALID_REQUEST" });
  }
  await assert.rejects(checkTwitchAutoModStatus({ ...input, broadcasterId: "123&x=1", message: "hi" }), { message: "TWITCH_MODERATION_EXTRA_INVALID_REQUEST" });
  assert.equal(calls, 0);
  await assert.rejects(checkTwitchAutoModStatus({ ...input, message: "hi" }), { message: "TWITCH_MODERATION_EXTRA_INVALID_RESPONSE" });
  for (const body of [
    { data: [{ msg_id: "2", is_permitted: true }] },
    { data: [{ msg_id: "1", is_permitted: "true" }] },
    { data: [{ msg_id: "1", is_permitted: true }, { msg_id: "1", is_permitted: false }] }
  ]) {
    globalThis.fetch = async () => Response.json(body);
    await assert.rejects(checkTwitchAutoModStatus({ ...input, message: "hi" }), { message: "TWITCH_MODERATION_EXTRA_INVALID_RESPONSE" });
  }
  globalThis.fetch = async () => { throw new Error("private provider error"); };
  await assert.rejects(checkTwitchAutoModStatus({ ...input, message: "hi" }), { message: "TWITCH_MODERATION_EXTRA_UNAVAILABLE" });
});

test("Held AutoMod write requires broadcaster-bound server-resolved record and documented action", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  let calls = 0;
  const held = { broadcasterId: "123", moderatorId: "123", messageId: "held-1" };
  globalThis.fetch = async (target, init) => {
    calls++;
    assert.equal(String(target), "https://api.twitch.tv/helix/moderation/automod/message");
    assert.equal(init.method, "POST");
    assert.deepEqual(JSON.parse(init.body), { user_id: "123", msg_id: "held-1", action: "DENY" });
    return new Response(null, { status: 204 });
  };
  for (const bad of [
    { ...input, moderatorId: "321", held, action: "ALLOW" },
    { ...input, held: { ...held, broadcasterId: "321" }, action: "DENY" },
    { ...input, held: { ...held, moderatorId: "321" }, action: "DENY" },
    { ...input, held: { ...held, messageId: "bad&x=1" }, action: "DENY" },
    { ...input, held, action: "DELETE" },
    { ...input, messageId: "held-1", action: "DENY" }
  ]) await assert.rejects(manageTwitchHeldAutoModMessage(bad), { message: "TWITCH_MODERATION_EXTRA_INVALID_REQUEST" });
  assert.equal(calls, 0);
  await manageTwitchHeldAutoModMessage({ ...input, held, action: "DENY" });
  assert.equal(calls, 1);
});

test("Suspicious status add/update POST and removal DELETE check ownership and response", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  let calls = 0;
  globalThis.fetch = async (target, init) => {
    calls++;
    const url = new URL(target);
    assert.equal(url.pathname, "/helix/moderation/suspicious_users");
    assert.equal(url.searchParams.get("broadcaster_id"), "123");
    assert.equal(url.searchParams.get("moderator_id"), "123");
    assert.equal(init.redirect, "manual");
    if (init.method === "DELETE") {
      assert.equal(init.body, undefined);
      assert.equal(url.searchParams.get("user_id"), "456");
      return Response.json({ data: [{ ...fixture, status: "NO_TREATMENT" }] });
    }
    assert.equal(init.method, "POST");
    assert.equal(url.searchParams.has("user_id"), false);
    assert.deepEqual(JSON.parse(init.body), { user_id: "456", status: "RESTRICTED" });
    return Response.json({ data: [fixture] });
  };
  assert.equal(normalizeTwitchSuspiciousStatus("ACTIVE_MONITORING"), "ACTIVE_MONITORING");
  assert.equal(normalizeTwitchSuspiciousStatus("bad"), null);
  assert.equal(normalizeTwitchSuspiciousUserId(123), null);
  for (const bad of [{ userId: "123" }, { userId: "000" }, { userId: "1&x=2" }, { moderatorId: "321" }, { status: "unknown" }]) {
    await assert.rejects(setTwitchSuspiciousStatus({ ...input, userId: "456", status: "RESTRICTED", ...bad }), { message: "TWITCH_MODERATION_EXTRA_INVALID_REQUEST" });
  }
  assert.equal(calls, 0);
  assert.deepEqual(await setTwitchSuspiciousStatus({ ...input, userId: "456", status: "RESTRICTED" }), { status: "RESTRICTED" });
  assert.deepEqual(await setTwitchSuspiciousStatus({ ...input, userId: "456", status: "NO_TREATMENT" }), { status: "NO_TREATMENT" });
  assert.equal(calls, 2);
});

test("Moderated channels derives user from broadcaster, projects safe fields and validates cursor", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const cursor = "x+/=opaque";
  globalThis.fetch = async (target, init) => {
    const url = new URL(target);
    assert.equal(url.pathname, "/helix/moderation/channels");
    assert.equal(url.searchParams.get("user_id"), "123");
    assert.equal(url.searchParams.get("first"), "100");
    assert.equal(url.searchParams.get("after"), cursor);
    assert.equal(init.method, "GET");
    return Response.json({ data: [{ broadcaster_id: "456", broadcaster_login: "some_channel", broadcaster_name: "Some Channel", private: "not returned" }], pagination: { cursor: "next" } });
  };
  assert.deepEqual(await readTwitchModeratedChannels({ ...input, userId: "999", cursor }), { items: [{ id: "456", login: "some_channel", name: "Some Channel" }], nextCursor: "next" });
  assert.equal(normalizeTwitchModeratedChannelsCursor("x\n"), undefined);
  assert.equal(normalizeTwitchModeratedChannelsCursor(null), null);
  globalThis.fetch = async () => Response.json({ data: [{ broadcaster_id: "123", broadcaster_login: "owner", broadcaster_name: "Owner" }] });
  await assert.rejects(readTwitchModeratedChannels(input), { message: "TWITCH_MODERATION_EXTRA_INVALID_RESPONSE" });
  globalThis.fetch = async () => Response.json({ data: Array(2).fill({ broadcaster_id: "456", broadcaster_login: "some_channel", broadcaster_name: "Some Channel" }) });
  await assert.rejects(readTwitchModeratedChannels(input), { message: "TWITCH_MODERATION_EXTRA_INVALID_RESPONSE" });
  globalThis.fetch = async () => Response.json({ data: [], private: "x".repeat(1_048_576) });
  await assert.rejects(readTwitchModeratedChannels(input), { message: "TWITCH_MODERATION_EXTRA_INVALID_RESPONSE" });
  globalThis.fetch = async () => Response.json({ data: [], pagination: { cursor } });
  await assert.rejects(readTwitchModeratedChannels({ ...input, cursor }), { message: "TWITCH_MODERATION_EXTRA_INVALID_RESPONSE" });
});

test("Mutation failures are bounded and uncertain operations never retried", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  let calls = 0;
  const write = () => setTwitchSuspiciousStatus({ ...input, userId: "456", status: "RESTRICTED" });
  for (const [status, code] of [[401, "AUTHORIZATION_FAILED"], [403, "FORBIDDEN"], [404, "NOT_FOUND"], [409, "CONFLICT"], [429, "RATE_LIMITED"], [400, "PROVIDER_REJECTED"], [503, "RESULT_UNCONFIRMED"], [302, "RESULT_UNCONFIRMED"], [204, "RESULT_UNCONFIRMED"]]) {
    globalThis.fetch = async () => { calls++; return new Response(null, { status }); };
    const previous = calls;
    await assert.rejects(write(), { message: "TWITCH_MODERATION_EXTRA_" + code });
    assert.equal(calls, previous + 1);
  }
  globalThis.fetch = async () => { calls++; throw new Error("private provider detail"); };
  const previous = calls;
  await assert.rejects(write(), { message: "TWITCH_MODERATION_EXTRA_RESULT_UNCONFIRMED" });
  assert.equal(calls, previous + 1);
  for (const body of [ { data: [{ ...fixture, user_id: "999" }] }, { data: [{ ...fixture, broadcaster_id: "999" }] }, { data: [{ ...fixture, status: "ACTIVE_MONITORING" }] }, { data: [fixture, fixture] } ]) {
    globalThis.fetch = async () => Response.json(body);
    await assert.rejects(write(), { message: "TWITCH_MODERATION_EXTRA_RESULT_UNCONFIRMED" });
  }
});
