import assert from "node:assert/strict";
import test from "node:test";
import {
  createTwitchCustomReward,
  deleteTwitchCustomReward,
  normalizeTwitchRewardSettings,
  normalizeTwitchRedemptionStatus,
  readTwitchChannelPoints,
  readTwitchRewardRedemptions,
  updateTwitchCustomReward,
  updateTwitchRedemptionStatus,
  updateTwitchRedemptionsBulk,
  normalizeTwitchRedemptionIds,
  TWITCH_REDEMPTIONS_MANAGE_SCOPE,
  TWITCH_REDEMPTIONS_READ_SCOPE
} from "../src/core/twitch-channel-points.ts";

const originalFetch = globalThis.fetch;
const input = { clientId: "client", accessToken: "user-token", broadcasterId: "1144260301" };
const rewardId = "1a2b3c4d-1234-5678-9abc-123456789abc";
function reward(overrides = {}) {
  return { id: rewardId, broadcaster_id: input.broadcasterId, title: "Hydrate", prompt: "", cost: 1000, background_color: "#9147ff",
    is_enabled: true, is_user_input_required: false, is_paused: false, is_in_stock: true,
    should_redemptions_skip_request_queue: false,
    redemptions_redeemed_current_stream: 2, cooldown_expires_at: null,
    max_per_stream_setting: { is_enabled: true, max_per_stream: 10 },
    max_per_user_per_stream_setting: { is_enabled: true, max_per_user_per_stream: 2 },
    global_cooldown_setting: { is_enabled: true, global_cooldown_seconds: 30 }, ...overrides };
}
function redemption(overrides = {}) {
  return { id: "987654321", broadcaster_id: input.broadcasterId, user_id: "123456789012", user_name: "viewer", user_login: "viewer",
    user_input: "hello", status: "UNFULFILLED", redeemed_at: "2026-12-05T02:00:00Z",
    reward: { id: rewardId, title: "Hydrate", prompt: "", cost: 1000 }, ...overrides };
}
const settings = { title: "Hydrate", cost: 1000, prompt: "", backgroundColor: "#9147FF", enabled: true,
  userInputRequired: false, maxPerStreamEnabled: true, maxPerStream: 10, maxPerUserPerStreamEnabled: true,
  maxPerUserPerStream: 2, globalCooldownEnabled: true, globalCooldownSeconds: 30, paused: false, skipRequestQueue: false };

test("channel points validates Twitch reward limits and accepted provider IDs", () => {
  assert.equal(TWITCH_REDEMPTIONS_MANAGE_SCOPE, "channel:manage:redemptions");
  assert.equal(TWITCH_REDEMPTIONS_READ_SCOPE, "channel:read:redemptions");
  assert.deepEqual(normalizeTwitchRewardSettings(settings), settings);
  assert.equal(normalizeTwitchRewardSettings({ ...settings, title: "x".repeat(46) }), null);
  assert.equal(normalizeTwitchRewardSettings({ ...settings, cost: 0 }), null);
  assert.equal(normalizeTwitchRewardSettings({ ...settings, userInputRequired: true }), null);
  assert.equal(normalizeTwitchRewardSettings({ ...settings, maxPerStreamEnabled: true, maxPerStream: 0 }), null);
  assert.equal(normalizeTwitchRewardSettings({ ...settings, maxPerStream: 100001 })?.maxPerStream, 100001, "do not invent a lower per-stream cap than Twitch's API defines");
  assert.equal(normalizeTwitchRewardSettings({ ...settings, extra: true }), null);
  assert.equal(normalizeTwitchRedemptionStatus("UNFULFILLED"), "UNFULFILLED");
  assert.equal(normalizeTwitchRedemptionStatus("PENDING"), null);
});

test("reward reads distinguish app-manageable rewards and never return provider secrets", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init) => {
    const url = new URL(String(target)); calls.push({ url, init });
    return Response.json({ data: [reward()] });
  };
  const result = await readTwitchChannelPoints(input);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls.map(x => x.url.searchParams.get("only_manageable_rewards")), ["false", "true"]);
  assert.deepEqual(result.rewards.map(x => x.manageable), [true]);
  assert.equal(result.rewards[0].redemptionsRedeemedCurrentStream, 2);
  assert.doesNotMatch(JSON.stringify(result), /broadcaster_id|user_id|user-token/u);
  assert.equal(calls[0].init.headers.Authorization, "Bearer user-token");

  const highLimitReward = reward({ max_per_stream_setting: { is_enabled: true, max_per_stream: 100_001 },
    max_per_user_per_stream_setting: { is_enabled: true, max_per_user_per_stream: 100_001 } });
  globalThis.fetch = async () => Response.json({ data: [highLimitReward] });
  const highLimitResult = await readTwitchChannelPoints(input);
  assert.equal(highLimitResult.rewards[0].maxPerStream, 100_001, "accept provider values above an arbitrary application cap");
  assert.equal(highLimitResult.rewards[0].maxPerUserPerStream, 100_001);

  globalThis.fetch = async target => Response.json({ data: [reward({ broadcaster_id: "999" })] });
  await assert.rejects(readTwitchChannelPoints(input), { message: "TWITCH_REDEMPTIONS_INVALID_RESPONSE" });
});

test("redemption reads accept numeric Twitch IDs and page with opaque cursors", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init) => {
    const url = new URL(String(target)); calls.push({ url, init });
    if (url.pathname.endsWith("/custom_rewards")) return Response.json({ data: [reward()] });
    return Response.json({ data: [redemption()], pagination: { cursor: "cursor+/=" } });
  };
  const result = await readTwitchRewardRedemptions({ ...input, rewardId, status: "UNFULFILLED", after: "cursor0" });
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url.searchParams.get("after"), "cursor0");
  assert.equal(calls[1].url.searchParams.get("first"), "50");
  assert.equal(result.cursor, "cursor+/=");
  assert.equal(result.items[0].userLogin, "viewer");
  assert.doesNotMatch(JSON.stringify(result), /broadcaster_id|user_id|user-token/u);

  globalThis.fetch = async target => new URL(String(target)).pathname.endsWith("/custom_rewards")
    ? Response.json({ data: [reward()] }) : Response.json({ data: [redemption({ user_id: "../secret" })] });
  await assert.rejects(readTwitchRewardRedemptions({ ...input, rewardId, status: "UNFULFILLED" }), { message: "TWITCH_REDEMPTIONS_INVALID_RESPONSE" });
});

test("reward mutations use complete paired settings, app ownership and no blind retry", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init = {}) => {
    const url = new URL(String(target)); calls.push({ url, init });
    if (url.pathname.endsWith("/custom_rewards") && init.method === "POST") return Response.json({ data: [reward()] });
    if (url.pathname.endsWith("/custom_rewards") && init.method === "DELETE") return new Response(null, { status: 204 });
    if (url.pathname.endsWith("/custom_rewards") && init.method === "PATCH") return Response.json({ data: [reward()] });
    return Response.json({ data: [reward()] });
  };
  assert.equal((await createTwitchCustomReward({ ...input, settings })).id, rewardId);
  const createBody = JSON.parse(calls[0].init.body);
  assert.equal(createBody.max_per_stream, 10);
  assert.equal(createBody.is_max_per_stream_enabled, true);
  assert.equal(createBody.is_global_cooldown_enabled, true);
  assert.equal(calls[0].init.redirect, "manual");
  await updateTwitchCustomReward({ ...input, rewardId, settings: { ...settings, cost: 1500 } });
  assert.equal(calls[1].url.searchParams.get("only_manageable_rewards"), "true");
  assert.equal(calls[2].init.method, "PATCH");
  assert.equal(JSON.parse(calls[2].init.body).max_per_user_per_stream, 2);
  await deleteTwitchCustomReward({ ...input, rewardId });
  assert.deepEqual(calls.slice(-2).map(x => x.init.method ?? "GET"), ["GET", "DELETE"]);

  let writes = 0;
  globalThis.fetch = async (_target, init = {}) => { if (["POST", "PATCH", "DELETE"].includes(init.method)) writes++; throw new TypeError("network response lost"); };
  await assert.rejects(createTwitchCustomReward({ ...input, settings }), { message: "TWITCH_REDEMPTIONS_UNAVAILABLE" });
  assert.equal(writes, 1);
});

test("redemption status only changes a freshly read pending redemption", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init = {}) => {
    const url = new URL(String(target)); calls.push({ url, init });
    if (url.pathname.endsWith("/custom_rewards")) return Response.json({ data: [reward()] });
    if (init.method === "PATCH") return Response.json({ data: [redemption({ status: "FULFILLED" })] });
    return Response.json({ data: [redemption()] });
  };
  const updated = await updateTwitchRedemptionStatus({ ...input, rewardId, redemptionId: "987654321", status: "FULFILLED" });
  assert.equal(updated.status, "FULFILLED");
  assert.equal(calls.at(-2).init.method, undefined, "status is re-read immediately before update");
  assert.equal(calls.at(-1).init.method, "PATCH");
  assert.deepEqual(JSON.parse(calls.at(-1).init.body), { status: "FULFILLED" });
  assert.equal(calls.at(-1).url.searchParams.get("id"), "987654321");

  globalThis.fetch = async target => {
    const url = new URL(String(target));
    if (url.pathname.endsWith("/custom_rewards")) return Response.json({ data: [reward()] });
    return Response.json({ data: [redemption({ status: "FULFILLED" })] });
  };
  await assert.rejects(updateTwitchRedemptionStatus({ ...input, rewardId, redemptionId: "987654321", status: "CANCELED" }), { message: "TWITCH_REDEMPTION_NOT_PENDING" });
});

test("bulk redemptions use explicit repeated IDs, bounded preflight and honest partial results", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const ids = ["987654321", "987654322"], calls = [];
  assert.deepEqual(normalizeTwitchRedemptionIds(ids), ids);
  for (const invalid of [[], [ids[0], ids[0]], ["../bad"], [123], Array.from({length:51},(_,i)=>String(i))]) assert.equal(normalizeTwitchRedemptionIds(invalid),null);
  const items = ids.map(id => redemption({id}));
  let beforeWrite = 0;
  globalThis.fetch = async (target,init={}) => {
    const url=new URL(String(target));calls.push({url,init});
    if(url.pathname.endsWith("/custom_rewards"))return Response.json({data:[reward()]});
    if(init.method==="PATCH"){assert.equal(beforeWrite,1);return Response.json({data:[redemption({status:"FULFILLED"})]});}
    return Response.json({data:items});
  };
  const args={...input,rewardId,redemptionIds:ids,status:"FULFILLED",beforeWrite:async()=>{beforeWrite++;}};
  assert.deepEqual(await updateTwitchRedemptionsBulk(args),{updatedIds:[ids[0]],unconfirmedIds:[ids[1]],complete:false});
  assert.equal(calls.length,3);
  assert.deepEqual(calls.slice(1).map(x=>x.url.searchParams.getAll("id")),[ids,ids]);
  for(const call of calls.slice(1))assert.equal(call.url.searchParams.has("status"),false);
  assert.deepEqual(JSON.parse(calls[2].init.body),{status:"FULFILLED"});
  for(const result of [[items[0]], [items[0],redemption({id:ids[1],status:"CANCELED"})], [items[0],redemption({id:"111"})]]) {
    let patch=0;
    globalThis.fetch=async (target,init={})=>{if(init.method==="PATCH")patch++;return Response.json({data:new URL(String(target)).pathname.endsWith("/custom_rewards")?[reward()]:result});};
    await assert.rejects(updateTwitchRedemptionsBulk(args));assert.equal(patch,0);
  }
  let patch=0;
  globalThis.fetch=async (target,init={})=>{if(init.method==="PATCH"){patch++;throw new Error("Network");}return Response.json({data:new URL(String(target)).pathname.endsWith("/custom_rewards")?[reward()]:items});};
  await assert.rejects(updateTwitchRedemptionsBulk({...args,beforeWrite:async()=>{throw new Error("revoked");}}),{message:"revoked"});assert.equal(patch,0);
  await assert.rejects(updateTwitchRedemptionsBulk(args),{message:"TWITCH_REDEMPTIONS_RESULT_UNCONFIRMED"});assert.equal(patch,1);
});
