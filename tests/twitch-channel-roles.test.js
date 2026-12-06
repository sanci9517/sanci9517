import assert from "node:assert/strict";
import test from "node:test";
import { mutateTwitchChannelRole, normalizeTwitchChannelRoleCursor, normalizeTwitchChannelRoleMutation, readTwitchChannelRoles } from "../src/core/twitch-channel-roles.ts";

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
  assert.equal(normalizeTwitchChannelRoleMutation({ kind: "moderators", operation: "add", userId: "0" }), null);
  await assert.rejects(readTwitchChannelRoles({ ...input, broadcasterId: "0", kind: "moderators" }), { message: "TWITCH_CHANNEL_ROLES_INVALID_REQUEST" });
  globalThis.fetch = async () => Response.json({ data: [{ user_id: "1", user_login: "bad login", user_name: "Bad" }] });
  await assert.rejects(readTwitchChannelRoles({ ...input, kind: "vips" }), { message: "TWITCH_CHANNEL_ROLES_INVALID_RESPONSE" });
  globalThis.fetch = async () => new Response(null, { status: 403 });
  await assert.rejects(readTwitchChannelRoles({ ...input, kind: "moderators" }), { message: "TWITCH_CHANNEL_ROLES_FORBIDDEN" });
  await assert.rejects(readTwitchChannelRoles({ ...input, kind: "moderators", broadcasterId: "bad" }), { message: "TWITCH_CHANNEL_ROLES_INVALID_REQUEST" });
});

test("role add and remove use scoped official Helix endpoints without automatic retries", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  assert.deepEqual(normalizeTwitchChannelRoleMutation({ kind: "vips", operation: "add", userId: "9001" }), { kind: "vips", operation: "add", userId: "9001" });
  assert.equal(normalizeTwitchChannelRoleMutation({ kind: "vips", operation: "remove", userId: "1\n" }), null);
  assert.equal(normalizeTwitchChannelRoleMutation({ kind: "admins", operation: "add", userId: "9001" }), null);
  const calls = [];
  globalThis.fetch = async (target, init) => { calls.push({ url: new URL(String(target)), init }); return new Response(null, { status: 204 }); };
  await mutateTwitchChannelRole({ ...input, kind: "moderators", operation: "add", userId: "9001" });
  await mutateTwitchChannelRole({ ...input, kind: "vips", operation: "remove", userId: "9002" });
  assert.equal(calls[0].url.href, "https://api.twitch.tv/helix/moderation/moderators?broadcaster_id=12345&user_id=9001");
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[1].url.href, "https://api.twitch.tv/helix/channels/vips?broadcaster_id=12345&user_id=9002");
  assert.equal(calls[1].init.method, "DELETE");
  assert.equal(calls[0].init.headers.Authorization, "Bearer secret");
  await assert.rejects(mutateTwitchChannelRole({ ...input, kind: "vips", operation: "add", userId: input.broadcasterId }), { message: "TWITCH_CHANNEL_ROLES_INVALID_REQUEST" });
  globalThis.fetch = async () => new Response(null, { status: 422 });
  await assert.rejects(mutateTwitchChannelRole({ ...input, kind: "vips", operation: "add", userId: "9001" }), { message: "TWITCH_CHANNEL_ROLES_CONFLICT" });
  let attempts = 0;
  globalThis.fetch = async () => { attempts++; throw new Error("connection reset after request send"); };
  await assert.rejects(mutateTwitchChannelRole({ ...input, kind: "moderators", operation: "remove", userId: "9001" }), { message: "TWITCH_CHANNEL_ROLES_RESULT_UNCONFIRMED" });
  assert.equal(attempts, 1, "an ambiguous provider response never triggers a duplicate role mutation");
});

test("exact moderator and VIP membership queries omit pagination and reject unintended rows",async t=>{
  t.after(()=>globalThis.fetch=originalFetch);
  const calls=[],row={user_id:"9001",user_login:"viewer",user_name:"Viewer"};
  globalThis.fetch=async target=>{calls.push(new URL(String(target)));return Response.json({data:[row],pagination:{}});};
  for(const kind of ["moderators","vips"]){
    assert.equal((await readTwitchChannelRoles({...input,kind,userIds:["9001","9002"]})).items[0].id,"9001");
    assert.deepEqual(calls.at(-1).searchParams.getAll("user_id"),["9001","9002"]);assert.equal(calls.at(-1).searchParams.has("first"),false);
    await assert.rejects(readTwitchChannelRoles({...input,kind,userIds:["9002"]}),{message:"TWITCH_CHANNEL_ROLES_INVALID_RESPONSE"});
    for(const params of [{userIds:["9001","9001"]},{userIds:["9001"],cursor:"next"},{first:101},{first:0}])await assert.rejects(readTwitchChannelRoles({...input,kind,...params}),{message:"TWITCH_CHANNEL_ROLES_INVALID_REQUEST"});
  }
});
