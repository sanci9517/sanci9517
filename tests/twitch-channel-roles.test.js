import assert from "node:assert/strict";
import test from "node:test";
import { normalizeTwitchChannelRoleCursor, readTwitchChannelRoles } from "../src/core/twitch-channel-roles.ts";

const input = { clientId: "client", accessToken: "secret", broadcasterId: "12345" };
const originalFetch = globalThis.fetch;

test("moderator and VIP reads use their official paginated Helix endpoints and project safe fields", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init) => {
    calls.push({ url: new URL(String(target)), init });
    return Response.json({ data: [{ user_id: "9001", user_login: "sample", user_name: "Sample Name", broadcaster_id: "12345", created_at: "2026-12-01T10:00:00Z" }], pagination: { cursor: "opaque/next==" } });
  };
  const moderators = await readTwitchChannelRoles({ ...input, kind: "moderators", cursor: "before" });
  const vips = await readTwitchChannelRoles({ ...input, kind: "vips" });
  assert.deepEqual(moderators, { items: [{ id: "9001", login: "sample", name: "Sample Name" }], nextCursor: "opaque/next==" });
  assert.deepEqual(vips, moderators);
  assert.equal(calls[0].url.href, "https://api.twitch.tv/helix/moderation/moderators?broadcaster_id=12345&first=100&after=before");
  assert.equal(calls[1].url.href, "https://api.twitch.tv/helix/channels/vips?broadcaster_id=12345&first=100");
  assert.equal(calls[0].init.headers.Authorization, "Bearer secret");
  assert.doesNotMatch(JSON.stringify(moderators), /broadcaster_id|created_at|secret/u);
});

test("role cursors and provider responses are validated and failures are categorized", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  assert.equal(normalizeTwitchChannelRoleCursor("opaque"), "opaque");
  assert.equal(normalizeTwitchChannelRoleCursor("bad\nvalue"), undefined);
  assert.equal(normalizeTwitchChannelRoleCursor("x".repeat(4097)), undefined);
  globalThis.fetch = async () => Response.json({ data: [{ user_id: "1", user_login: "bad login", user_name: "Bad" }] });
  await assert.rejects(readTwitchChannelRoles({ ...input, kind: "vips" }), { message: "TWITCH_CHANNEL_ROLES_INVALID_RESPONSE" });
  globalThis.fetch = async () => new Response(null, { status: 403 });
  await assert.rejects(readTwitchChannelRoles({ ...input, kind: "moderators" }), { message: "TWITCH_CHANNEL_ROLES_FORBIDDEN" });
  await assert.rejects(readTwitchChannelRoles({ ...input, kind: "moderators", broadcasterId: "bad" }), { message: "TWITCH_CHANNEL_ROLES_INVALID_REQUEST" });
});
