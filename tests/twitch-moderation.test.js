import assert from "node:assert/strict";
import test from "node:test";
import { banTwitchUser, normalizeTwitchBanInput, normalizeTwitchModerationCursor, readTwitchBans, TWITCH_MODERATION_MANAGE_BANS_SCOPE, TWITCH_MODERATION_PAGE_SIZE, TWITCH_MODERATION_READ_SCOPE, unbanTwitchUser } from "../src/core/twitch-moderation.ts";

const originalFetch = globalThis.fetch;
const input = { clientId: "moderation-client", accessToken: "moderation-secret", broadcasterId: "12345", moderatorId: "12345" };

test("moderation scopes, opaque cursors and ban inputs obey Twitch bounds", () => {
  assert.equal(TWITCH_MODERATION_READ_SCOPE, "moderation:read");
  assert.equal(TWITCH_MODERATION_MANAGE_BANS_SCOPE, "moderator:manage:banned_users");
  assert.equal(TWITCH_MODERATION_PAGE_SIZE, 100);
  assert.equal(normalizeTwitchModerationCursor(undefined), null);
  assert.equal(normalizeTwitchModerationCursor("opaque/+="), "opaque/+=");
  assert.equal(normalizeTwitchModerationCursor("x".repeat(4097)), undefined);
  assert.equal(normalizeTwitchModerationCursor("line\nbreak"), undefined);
  assert.deepEqual(normalizeTwitchBanInput({ userId: "987", duration: 1, reason: " ok " }), { userId: "987", duration: 1, reason: "ok" });
  assert.deepEqual(normalizeTwitchBanInput({ userId: "987", duration: null }), { userId: "987", duration: null, reason: null });
  for (const bad of [null, {}, { userId: "x", duration: null }, { userId: "987", duration: 0 }, { userId: "987", duration: 1_209_601 }, { userId: "987", duration: null, reason: "\n" }, { userId: "987", duration: null, reason: "x".repeat(501) }]) assert.equal(normalizeTwitchBanInput(bad), null);
});

test("banned users read uses only fixed Twitch Helix identity and projects safe fields", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init) => { calls.push({ url: new URL(String(target)), init }); return Response.json({ data: [{ user_id: "9001", user_login: "sample", user_name: "<script>bad</script>", created_at: "2026-12-01T10:00:00Z", expires_at: "" }], pagination: { cursor: "next==" } }); };
  const page = await readTwitchBans({ ...input, cursor: "cursor/one" });
  assert.deepEqual(page, { items: [{ id: "9001", login: "sample", name: "<script>bad</script>", createdAt: "2026-12-01T10:00:00Z", expiresAt: null }], nextCursor: "next==" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url.origin + calls[0].url.pathname, "https://api.twitch.tv/helix/moderation/banned");
  assert.equal(calls[0].url.searchParams.get("broadcaster_id"), "12345");
  assert.equal(calls[0].url.searchParams.get("first"), "100");
  assert.equal(calls[0].url.searchParams.get("after"), "cursor/one");
  assert.equal(calls[0].init.headers.Authorization, "Bearer moderation-secret");
  assert.equal(calls[0].init.redirect, "manual");
  assert.doesNotMatch(JSON.stringify(page), /moderation-secret|moderator_id|broadcaster_id/u);
});

test("ban and unban derive moderator identity, enforce bounded writes and never retry ambiguity", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init) => {
    calls.push({ url: new URL(String(target)), init });
    if (init.method === "DELETE") return new Response(null, { status: 204 });
    return Response.json({ data: [{ user_id: "9001", created_at: "2026-12-01T10:00:00Z", end_time: "2026-12-01T10:10:00Z" }] });
  };
  const result = await banTwitchUser({ ...input, ban: { userId: "9001", duration: 600, reason: "  rule  " } });
  assert.deepEqual(result, { userId: "9001", createdAt: "2026-12-01T10:00:00Z", endTime: "2026-12-01T10:10:00Z" });
  assert.deepEqual(JSON.parse(calls[0].init.body), { data: { user_id: "9001", duration: 600, reason: "rule" } });
  assert.equal(calls[0].url.searchParams.get("broadcaster_id"), "12345");
  assert.equal(calls[0].url.searchParams.get("moderator_id"), "12345");
  await unbanTwitchUser({ ...input, userId: "9001" });
  assert.equal(calls[1].init.method, "DELETE");
  assert.equal(calls[1].url.searchParams.get("user_id"), "9001");
  await assert.rejects(banTwitchUser({ ...input, moderatorId: "other", ban: { userId: "9001", duration: null, reason: null } }), { message: "TWITCH_MODERATION_INVALID_REQUEST" });
  await assert.rejects(banTwitchUser({ ...input, ban: { userId: "12345", duration: null, reason: null } }), { message: "TWITCH_MODERATION_INVALID_REQUEST" });
  assert.equal(calls.length, 2);

  globalThis.fetch = async () => { throw new Error("possible provider acceptance"); };
  await assert.rejects(unbanTwitchUser({ ...input, userId: "9001" }), { message: "TWITCH_MODERATION_RESULT_UNCONFIRMED" });
});

test("provider failures stay categorized and malformed pages never leak", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  for (const [status, code] of [[401,"TWITCH_MODERATION_AUTHORIZATION_FAILED"],[403,"TWITCH_MODERATION_FORBIDDEN"],[404,"TWITCH_MODERATION_NOT_FOUND"],[409,"TWITCH_MODERATION_CONFLICT"],[429,"TWITCH_MODERATION_RATE_LIMITED"],[400,"TWITCH_MODERATION_PROVIDER_REJECTED"]]) {
    globalThis.fetch = async () => new Response(null, { status });
    const fn = status === 401 ? unbanTwitchUser({ ...input, userId:"9001" }) : readTwitchBans(input);
    await assert.rejects(fn, { message: code });
  }
  globalThis.fetch = async () => new Response("secret", { status: 503 });
  await assert.rejects(banTwitchUser({ ...input, ban: { userId:"9001", duration:null, reason:null } }), { message:"TWITCH_MODERATION_RESULT_UNCONFIRMED" });
  globalThis.fetch = async () => Response.json({ data:[{user_id:"9001",user_login:"bad space",user_name:"Viewer",created_at:"bad",expires_at:null}] });
  await assert.rejects(readTwitchBans(input), { message:"TWITCH_MODERATION_INVALID_RESPONSE" });
});

test("exact moderation identity filters accept permanent empty expiry and reject unintended provider rows",async t=>{
  t.after(()=>globalThis.fetch=originalFetch);
  const calls=[],row={user_id:"9001",user_login:"viewer",user_name:"Viewer",created_at:"2026-12-01T10:00:00Z",expires_at:""};
  globalThis.fetch=async target=>{calls.push(new URL(String(target)));return Response.json({data:[row],pagination:{}});};
  assert.deepEqual(await readTwitchBans({...input,userIds:["9001","9002"]}),{items:[{id:"9001",login:"viewer",name:"Viewer",createdAt:row.created_at,expiresAt:null}],nextCursor:null});
  assert.deepEqual(calls[0].searchParams.getAll("user_id"),["9001","9002"]);assert.equal(calls[0].searchParams.has("first"),false);
  for(const params of [{userIds:["0"]},{userIds:["9001","9001"]},{userIds:["9001"],cursor:"next"},{userIds:["9001"],first:1},{first:101},{first:0},{userIds:Array.from({length:101},(_,i)=>String(i+1))}])await assert.rejects(readTwitchBans({...input,...params}),{message:"TWITCH_MODERATION_INVALID_REQUEST"});
  assert.equal(calls.length,1);
  await assert.rejects(readTwitchBans({...input,userIds:["9002"]}),{message:"TWITCH_MODERATION_INVALID_RESPONSE"});
  globalThis.fetch=async()=>Response.json({data:[row],pagination:{cursor:"unexpected"}});
  await assert.rejects(readTwitchBans({...input,userIds:["9001"]}),{message:"TWITCH_MODERATION_INVALID_RESPONSE"});
});
