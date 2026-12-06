import assert from "node:assert/strict";
import test from "node:test";
import {
  createTwitchPoll,
  endTwitchPoll,
  normalizeTwitchPollCreate,
  normalizeTwitchPollEnd,
  readTwitchPolls,
  TWITCH_POLL_MANAGE_SCOPE
} from "../src/core/twitch-polls.ts";

const originalFetch = globalThis.fetch;
const POLL_ID = "ed961efd-8a3f-4cf5-a9d0-e616c590cd2a";
const CHOICE_A = "4c123012-1351-4f33-84b7-43856e7a0f47";
const CHOICE_B = "279087e3-54a7-467e-bcd0-c1393fcea4f0";
const basePoll = (overrides = {}) => ({
  id: POLL_ID, broadcaster_id: "12345", broadcaster_name: "Private Broadcaster", title: "Which one?",
  ended_at: null,
  choices: [
    { id: CHOICE_A, title: "First", votes: 4, channel_points_votes: 2, secret: "strip" },
    { id: CHOICE_B, title: "Second", votes: 3, channel_points_votes: 1 }
  ], channel_points_voting_enabled: true, channel_points_per_vote: 100,
  status: "ACTIVE", duration: 300, started_at: "2026-12-04T18:00:00Z", ...overrides
});

test("poll creation validates Twitch limits, unique options and explicit Channel Points settings", () => {
  assert.equal(TWITCH_POLL_MANAGE_SCOPE, "channel:manage:polls");
  const valid = { title: "  Melyik legyen? ", choices: [{ title: "Igen" }, { title: "Nem" }], duration: 300, channelPointsVotingEnabled: false, channelPointsPerVote: 0 };
  assert.deepEqual(normalizeTwitchPollCreate(valid), { ...valid, title: "Melyik legyen?", choices: valid.choices });
  assert.deepEqual(normalizeTwitchPollCreate({ ...valid, channelPointsVotingEnabled: true, channelPointsPerVote: 100 }), { ...valid, title: "Melyik legyen?", channelPointsVotingEnabled: true, channelPointsPerVote: 100 });
  for (const invalid of [
    null, [], {}, { ...valid, title: " " }, { ...valid, title: "x".repeat(61) }, { ...valid, title: "bad\u0000title" },
    { ...valid, choices: [{ title: "same" }, { title: " SAME " }] }, { ...valid, choices: [{ title: "one" }] },
    { ...valid, choices: Array.from({ length: 6 }, (_, index) => ({ title: `x${index}` })) },
    { ...valid, choices: [{ title: "x".repeat(26) }, { title: "other" }] }, { ...valid, duration: 14 },
    { ...valid, duration: 1801 }, { ...valid, duration: 15.5 }, { ...valid, extra: true },
    { ...valid, channelPointsVotingEnabled: true, channelPointsPerVote: 0 },
    { ...valid, channelPointsVotingEnabled: false, channelPointsPerVote: 1 }
  ]) assert.equal(normalizeTwitchPollCreate(invalid), null, `rejected ${JSON.stringify(invalid).slice(0, 90)}`);
  assert.deepEqual(normalizeTwitchPollEnd({ id: POLL_ID, status: "ARCHIVED" }), { id: POLL_ID, status: "ARCHIVED" });
  for (const invalid of [{ id: "../../other", status: "TERMINATED" }, { id: POLL_ID, status: "ACTIVE" }, { id: POLL_ID, status: "TERMINATED", extra: true }]) {
    assert.equal(normalizeTwitchPollEnd(invalid), null);
  }
});

test("poll read is paginated, bound to the broadcaster and exposes only validated public fields", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init) => {
    calls.push({ url: new URL(String(target)), init });
    return Response.json({ data: [basePoll()], pagination: { cursor: "opaque+cursor/=" } });
  };
  const result = await readTwitchPolls({ clientId: "client", accessToken: "secret-token", broadcasterId: "12345", after: "opaque" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url.href, "https://api.twitch.tv/helix/polls?broadcaster_id=12345&first=20&after=opaque");
  assert.equal(calls[0].init.redirect, "manual");
  assert.equal(calls[0].init.headers.Authorization, "Bearer secret-token");
  assert.deepEqual(result, { items: [{ id: POLL_ID, title: "Which one?", choices: [
    { id: CHOICE_A, title: "First", votes: 4, channelPointsVotes: 2 }, { id: CHOICE_B, title: "Second", votes: 3, channelPointsVotes: 1 }
  ], status: "ACTIVE", duration: 300, startedAt: "2026-12-04T18:00:00.000Z", endedAt: null, channelPointsVotingEnabled: true, channelPointsPerVote: 100 }], cursor: "opaque+cursor/=" });
  assert.doesNotMatch(JSON.stringify(result), /Private Broadcaster|secret-token|strip|broadcaster_id/u);

  globalThis.fetch = async () => Response.json({ data: [basePoll({ broadcaster_id: "999" })] });
  await assert.rejects(readTwitchPolls({ clientId: "client", accessToken: "token", broadcasterId: "12345" }), { message: "TWITCH_POLL_INVALID_RESPONSE" });
  await assert.rejects(readTwitchPolls({ clientId: "client", accessToken: "token", broadcasterId: "12345", after: "x\n" }), { message: "TWITCH_POLL_CURSOR_INVALID" });
});

test("create and end each make one deliberate Helix write and never retry uncertain outcomes", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init) => {
    const url = new URL(String(target)); calls.push({ url, init });
    if (init.method === "POST") return Response.json({ data: [basePoll()] });
    if (!init.method || init.method === "GET") return Response.json({ data: [basePoll()] });
    return Response.json({ data: [basePoll({ status: "TERMINATED", ended_at: "2026-12-04T18:05:00Z" })] });
  };
  const input = { clientId: "client", accessToken: "user-token", broadcasterId: "12345" };
  const created = await createTwitchPoll({ ...input, poll: { title: "Question?", choices: [{ title: "A" }, { title: "B" }], duration: 300, channelPointsVotingEnabled: false, channelPointsPerVote: 0 } });
  assert.equal(created.status, "ACTIVE");
  assert.equal(calls[0].url.href, "https://api.twitch.tv/helix/polls");
  assert.deepEqual(JSON.parse(calls[0].init.body), { broadcaster_id: "12345", title: "Question?", choices: [{ title: "A" }, { title: "B" }], duration: 300, channel_points_voting_enabled: false });
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.redirect, "manual");

  const ended = await endTwitchPoll({ ...input, poll: { id: POLL_ID, status: "TERMINATED" } });
  assert.equal(ended.status, "TERMINATED");
  assert.equal(calls[1].init.method, undefined, "ending re-reads current provider state before mutation");
  assert.equal(calls[1].url.searchParams.get("id"), POLL_ID);
  assert.equal(calls[2].init.method, "PATCH");
  assert.deepEqual(JSON.parse(calls[2].init.body), { broadcaster_id: "12345", id: POLL_ID, status: "TERMINATED" });

  let writeCalls = 0;
  globalThis.fetch = async () => { writeCalls++; throw new TypeError("network response lost"); };
  await assert.rejects(createTwitchPoll({ ...input, poll: { title: "Q", choices: [{ title: "A" }, { title: "B" }], duration: 60, channelPointsVotingEnabled: false, channelPointsPerVote: 0 } }), { message: "TWITCH_POLL_UNAVAILABLE" });
  assert.equal(writeCalls, 1, "one non-idempotent create request is never retried");
});

test("poll writes distinguish a stale state from an unconfirmed mutation and respect provider errors", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const input = { clientId: "client", accessToken: "user-token", broadcasterId: "12345", poll: { id: POLL_ID, status: "ARCHIVED" } };
  globalThis.fetch = async (_url,init={}) => Response.json({data:[basePoll({status:init.method==="PATCH"?"ARCHIVED":"COMPLETED",ended_at:"2026-12-04T18:05:00Z"})]});
  assert.equal((await endTwitchPoll(input)).status,"ARCHIVED");
  await assert.rejects(endTwitchPoll({...input,poll:{...input.poll,status:"TERMINATED"}}), { message: "TWITCH_POLL_NOT_ACTIVE" });
  globalThis.fetch = async () => new Response("secret upstream detail", { status: 429 });
  await assert.rejects(readTwitchPolls({ clientId: "client", accessToken: "token", broadcasterId: "12345" }), { message: "TWITCH_POLL_RATE_LIMITED" });
  let calls = 0;
  globalThis.fetch = async () => { calls++; return new Response(null, { status: 302, headers: { Location: "https://evil.example/?token=user-token" } }); };
  await assert.rejects(createTwitchPoll({ clientId: "client", accessToken: "user-token", broadcasterId: "12345", poll: { title: "Q", choices: [{ title: "A" }, { title: "B" }], duration: 60, channelPointsVotingEnabled: false, channelPointsPerVote: 0 } }), { message: "TWITCH_POLL_RESULT_UNCONFIRMED" });
  assert.equal(calls, 1);
});

test("exact owned polls IDs and page sizes are bounded and response IDs verified",async t=>{
  t.after(()=>{globalThis.fetch=originalFetch;});
  const input={clientId:"client",accessToken:"token",broadcasterId:"12345"},another="12345678-4321-4321-a123-123456789abc",calls=[];
  globalThis.fetch=async target=>{calls.push(new URL(String(target)));return Response.json({data:[basePoll()]});};
  const result=await readTwitchPolls({...input,ids:[POLL_ID,another],first:2});
  assert.equal(result.items.length,1);assert.deepEqual(calls[0].searchParams.getAll("id"),[POLL_ID,another]);assert.equal(calls[0].searchParams.get("first"),"2");
  for(const params of [{ids:[POLL_ID,POLL_ID]},{ids:["bad"]},{ids:[POLL_ID],after:"cursor"},{first:21},{first:0}])await assert.rejects(readTwitchPolls({...input,...params}),{message:"TWITCH_POLL_INVALID_REQUEST"});
  assert.equal(calls.length,1);
  await assert.rejects(readTwitchPolls({...input,ids:[another]}),{message:"TWITCH_POLL_INVALID_RESPONSE"});
});
