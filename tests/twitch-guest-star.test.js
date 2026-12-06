import assert from "node:assert/strict";
import test from "node:test";
import {
  TWITCH_GUEST_STAR_READ_SCOPE, TWITCH_GUEST_STAR_MANAGE_SCOPE,
  normalizeTwitchGuestStarAction, isTwitchGuestStarReadAction, executeTwitchGuestStarAction
} from "../src/core/twitch-guest-star.ts";

const originalFetch = globalThis.fetch;
const input = { clientId: "client", accessToken: "private-token", broadcasterId: "12345" };
const sessionId = "2KFRQbFtpmfyD3IevNRnCzOPRJI";
const at = "2023-01-02T04:16:53Z";
const media = { is_available: true, is_host_enabled: false, is_guest_enabled: true, private_token: "do not leak" };
const settings = { is_moderator_send_live_enabled: true, slot_count: 4, is_browser_source_audio_enabled: false,
  group_layout: "TILED", browser_source_token: "do not leak" };
const guest = { slot_id: "0", user_id: input.broadcasterId, is_live: true, volume: 100, assigned_at: at, audio: media, video: media,
  private_join_url: "do not leak" };
const session = { id: sessionId, guests: [guest], private_token: "do not leak" };
const invite = { user_id: "987", invited_at: at, status: "INVITED", is_audio_enabled: false,
  is_video_enabled: true, is_audio_available: true, is_video_available: false, private_token: "do not leak" };
const action = (action, params = {}) => ({ action, ...params });
const withSession = (name, params = {}) => action(name, { sessionId, ...params });

test("all documented Guest Star operations normalize to a closed schema with distinct scope requirements", () => {
  assert.equal(TWITCH_GUEST_STAR_READ_SCOPE, "channel:read:guest_star");
  assert.equal(TWITCH_GUEST_STAR_MANAGE_SCOPE, "channel:manage:guest_star");
  const actions = [
    action("get-settings"), action("get-session"), withSession("get-invites"),
    action("update-settings", { isModeratorSendLiveEnabled: false, slotCount: 6, isBrowserSourceAudioEnabled: false, groupLayout: "SCREENSHARE", regenerateBrowserSources: true }),
    action("create-session"), withSession("end-session"),
    withSession("send-invite", { guestId: "987" }), withSession("delete-invite", { guestId: "987" }),
    withSession("assign-slot", { guestId: "987", slotId: "1" }), withSession("move-slot", { sourceSlotId: "1", destinationSlotId: "5" }),
    withSession("delete-slot", { guestId: "987", slotId: "3", shouldReinviteGuest: false }),
    withSession("update-slot-settings", { slotId: "SCREENSHARE", isAudioEnabled: false, isVideoEnabled: false, isLive: true }),
  ];
  for (const [i, value] of actions.entries()) {
    assert.deepEqual(normalizeTwitchGuestStarAction(value), value);
    assert.equal(isTwitchGuestStarReadAction(value), i < 3);
  }
  for (const invalid of [
    null, [], {}, action("arbitrary"), action("get-settings", { moderatorId: "987" }), action("get-session", { broadcasterId: "999" }),
    action("update-settings"), action("update-settings", { slotCount: 0 }), action("update-settings", { slotCount: 7 }),
    action("update-settings", { slotCount: "4" }), action("update-settings", { slotCount: 3.5 }),
    action("update-settings", { regenerateBrowserSources: false }), action("update-settings", { groupLayout: "NONE" }),
    action("update-settings", { isBrowserSourceAudioEnabled: "false" }), action("update-settings", { browserSourceToken: "fake" }),
    action("create-session", { sessionId }), action("get-invites", { sessionId: "abc&x=1" }),
    action("send-invite", { sessionId }), withSession("send-invite", { guestId: "987&x=1" }),
    withSession("assign-slot", { slotId: "0", guestId: "987" }), withSession("assign-slot", { slotId: "7", guestId: "987" }),
    withSession("move-slot", { sourceSlotId: "0", destinationSlotId: "1" }),
    withSession("move-slot", { sourceSlotId: "1", destinationSlotId: "1" }),
    withSession("move-slot", { sourceSlotId: "1", destinationSlotId: "6" }),
    withSession("delete-slot", { guestId: "987", slotId: "0" }), withSession("delete-slot", { guestId: "987", slotId: "1", shouldReinviteGuest: "true" }),
    withSession("update-slot-settings", { slotId: "1" }), withSession("update-slot-settings", { slotId: "1", isLive: "true" }),
    withSession("update-slot-settings", { slotId: "1", volume: 200 }),
  ]) assert.equal(normalizeTwitchGuestStarAction(invalid), null, JSON.stringify(invalid));
});

test("GET operations use the owned broadcaster and exact query parameters and never leak browser tokens/URLs", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init) => {
    const url = new URL(String(target)); calls.push({ url, init });
    return Response.json({ data: [url.pathname.endsWith("/channel_settings") ? settings : url.pathname.endsWith("/session") ? session : invite] });
  };
  const expected = [
    [action("get-settings"), "/channel_settings", {}],
    [action("get-session"), "/session", {}],
    [withSession("get-invites"), "/invites", { session_id: sessionId }]
  ];
  const results = [];
  for (const [value] of expected) results.push(await executeTwitchGuestStarAction({ ...input, action: value }));
  assert.deepEqual(results[0], { settings: { isModeratorSendLiveEnabled: true, slotCount: 4,
    isBrowserSourceAudioEnabled: false, groupLayout: "TILED" } });
  assert.deepEqual(results[1], { session: { id: sessionId, guests: [{
    slotId: "0", userId: input.broadcasterId, isLive: true, volume: 100, assignedAt: at,
    audio: { isHostEnabled: false, isGuestEnabled: true, isAvailable: true },
    video: { isHostEnabled: false, isGuestEnabled: true, isAvailable: true }
  }] } });
  assert.deepEqual(results[2], { invites: [{ userId: "987", invitedAt: at, status: "INVITED",
    isAudioEnabled: false, isVideoEnabled: true, isAudioAvailable: true, isVideoAvailable: false }] });
  assert.doesNotMatch(JSON.stringify(results), /token|do not leak|private_join_url/);
  for (const [i, [, path, extra]] of expected.entries()) {
    const { url, init } = calls[i];
    assert.equal(url.origin + url.pathname, "https://api.twitch.tv/helix/guest_star" + path);
    assert.deepEqual(Object.fromEntries(url.searchParams), { broadcaster_id: input.broadcasterId, moderator_id: input.broadcasterId, ...extra });
    assert.equal(init.method, "GET");
    assert.equal(init.headers.Authorization, "Bearer private-token");
    assert.equal(init.headers["Client-Id"], "client");
    assert.equal(init.redirect, "manual");
    assert.equal(init.signal instanceof AbortSignal, true);
  }
  globalThis.fetch = async () => Response.json({ data: [] });
  assert.deepEqual(await executeTwitchGuestStarAction({ ...input, action: action("get-session") }), { session: null });
  assert.deepEqual(await executeTwitchGuestStarAction({ ...input, action: withSession("get-invites") }), { invites: [] });
});

test("all 9 mutations use documented verbs, query/body placement, owned identities and expected status", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init) => {
    const url = new URL(String(target)); calls.push({ url, init });
    return url.pathname.endsWith("/session") ? Response.json({ data: [session] }) : new Response(null, { status: 204 });
  };
  const ops = [
    [action("update-settings", { isModeratorSendLiveEnabled: false, slotCount: 1, isBrowserSourceAudioEnabled: false, groupLayout: "SCREENSHARE", regenerateBrowserSources: true }),
      "PATCH", "/channel_settings", false, {}, { is_moderator_send_live_enabled: false, slot_count: 1, is_browser_source_audio_enabled: false,
        group_layout: "SCREENSHARE", regenerate_browser_sources: true }],
    [action("create-session"), "POST", "/session", false, {}],
    [withSession("end-session"), "DELETE", "/session", false, { session_id: sessionId }],
    [withSession("send-invite", { guestId: "987" }), "POST", "/invites", true, { session_id: sessionId, guest_id: "987" }],
    [withSession("delete-invite", { guestId: "987" }), "DELETE", "/invites", true, { session_id: sessionId, guest_id: "987" }],
    [withSession("assign-slot", { guestId: "987", slotId: "1" }), "POST", "/slot", true, { session_id: sessionId, guest_id: "987", slot_id: "1" }],
    [withSession("move-slot", { sourceSlotId: "1", destinationSlotId: "5" }), "PATCH", "/slot", true, { session_id: sessionId, source_slot_id: "1", destination_slot_id: "5" }],
    [withSession("delete-slot", { guestId: "987", slotId: "3", shouldReinviteGuest: false }), "DELETE", "/slot", true, { session_id: sessionId, guest_id: "987", slot_id: "3", should_reinvite_guest: "false" }],
    [withSession("update-slot-settings", { slotId: "SCREENSHARE", isAudioEnabled: false, isVideoEnabled: true, isLive: false }), "PATCH", "/slot_settings", true,
      { session_id: sessionId, slot_id: "SCREENSHARE", is_audio_enabled: "false", is_video_enabled: "true", is_live: "false" }]
  ];
  for (const [value, , path] of ops) {
    const result = await executeTwitchGuestStarAction({ ...input, action: value });
    assert.equal(result.ok, true);
    if (path === "/session") assert.equal(result.session.id, sessionId);
    else assert.deepEqual(result, { ok: true });
    assert.doesNotMatch(JSON.stringify(result), /token|do not leak/);
  }
  assert.equal(calls.length, 9);
  for (const [i, [, method, path, moderator, extra, body]] of ops.entries()) {
    const { url, init } = calls[i];
    assert.equal(url.origin + url.pathname, "https://api.twitch.tv/helix/guest_star" + path);
    assert.deepEqual(Object.fromEntries(url.searchParams),
      { broadcaster_id: input.broadcasterId, ...(moderator ? { moderator_id: input.broadcasterId } : {}), ...extra });
    assert.equal(init.method, method);
    assert.equal(init.redirect, "manual");
    if (body) {
      assert.equal(init.headers["Content-Type"], "application/json");
      assert.deepEqual(JSON.parse(init.body), body);
    } else assert.equal(init.body, undefined);
  }
});

test("invalid identity, self-target and malformed action are rejected before network", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response(null, { status: 204 }); };
  for (const invalid of [
    { ...input, broadcasterId: "123&x=1", action: action("get-session") },
    { ...input, action: withSession("send-invite", { guestId: input.broadcasterId }) },
    { ...input, action: withSession("delete-slot", { guestId: input.broadcasterId, slotId: "1" }) },
    { ...input, action: action("create-session", { moderatorId: "987" }) },
    { ...input, action: withSession("update-slot-settings", { slotId: "1", isLive: "false" }) }
  ]) await assert.rejects(executeTwitchGuestStarAction(invalid), { message: "TWITCH_GUEST_STAR_INVALID_REQUEST" });
  assert.equal(calls, 0);
});

test("malformed results and incorrect owner host slot fail closed", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  for (const data of [
    [{ ...session, guests: [{ ...guest, user_id: "987" }] }],
    [{ ...session, guests: [{ ...guest, volume: 201 }] }],
    [{ ...session, guests: [{ ...guest, audio: null }] }],
    [{ ...session, guests: [guest, guest] }],
    [{ ...session, guests: [{ ...guest, assigned_at: "invalid" }] }],
    [session, session], {}
  ]) {
    globalThis.fetch = async () => Response.json({ data });
    await assert.rejects(executeTwitchGuestStarAction({ ...input, action: action("get-session") }), { message: "TWITCH_GUEST_STAR_INVALID_RESPONSE" });
  }
  // The host may leave an existing session while guests remain connected.
  globalThis.fetch = async () => Response.json({ data: [{ ...session, guests: [{ ...guest, slot_id: "1", user_id: "987" }] }] });
  assert.equal((await executeTwitchGuestStarAction({ ...input, action: action("get-session") })).session.guests[0].slotId, "1");
  globalThis.fetch = async () => Response.json({ data: [{ ...settings, slot_count: 0 }] });
  await assert.rejects(executeTwitchGuestStarAction({ ...input, action: action("get-settings") }), { message: "TWITCH_GUEST_STAR_INVALID_RESPONSE" });
  globalThis.fetch = async () => Response.json({ data: [invite, invite] });
  await assert.rejects(executeTwitchGuestStarAction({ ...input, action: withSession("get-invites") }), { message: "TWITCH_GUEST_STAR_INVALID_RESPONSE" });
});

test("uncertain write failures, non-204 actions and invalid session write responses never retry", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const write = withSession("send-invite", { guestId: "987" });
  for (const [status, code] of [[400, "PROVIDER_REJECTED"], [401, "AUTHORIZATION_FAILED"], [403, "FORBIDDEN"], [404, "NOT_FOUND"],
    [409, "CONFLICT"], [429, "RATE_LIMITED"], [503, "RESULT_UNCONFIRMED"], [200, "RESULT_UNCONFIRMED"], [302, "RESULT_UNCONFIRMED"]]) {
    let calls = 0;
    globalThis.fetch = async () => { calls++; return new Response("private provider error", { status }); };
    await assert.rejects(executeTwitchGuestStarAction({ ...input, action: write }), { message: "TWITCH_GUEST_STAR_" + code });
    assert.equal(calls, 1);
  }
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error("private provider token"); };
  await assert.rejects(executeTwitchGuestStarAction({ ...input, action: write }), { message: "TWITCH_GUEST_STAR_RESULT_UNCONFIRMED" });
  assert.equal(calls, 1);
  await assert.rejects(executeTwitchGuestStarAction({ ...input, action: action("get-session") }), { message: "TWITCH_GUEST_STAR_UNAVAILABLE" });
  for (const bad of [[], [{ ...session, id: "different-session" }]]) {
    let calls = 0;
    globalThis.fetch = async () => { calls++; return Response.json({ data: bad }); };
    await assert.rejects(executeTwitchGuestStarAction({ ...input, action: withSession("end-session") }), { message: "TWITCH_GUEST_STAR_RESULT_UNCONFIRMED" });
    assert.equal(calls, 1);
  }
  globalThis.fetch = async () => Response.json({ data: [{ ...session, guests: [] }] });
  await assert.rejects(executeTwitchGuestStarAction({ ...input, action: action("create-session") }), { message: "TWITCH_GUEST_STAR_RESULT_UNCONFIRMED" });
});
