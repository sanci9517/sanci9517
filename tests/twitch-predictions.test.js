import assert from "node:assert/strict";
import test from "node:test";
import {
  createTwitchPrediction, endTwitchPrediction, normalizeTwitchPredictionCreate, normalizeTwitchPredictionEnd,
  readTwitchPredictions, TWITCH_PREDICTION_MANAGE_SCOPE
} from "../src/core/twitch-predictions.ts";

const PREDICTION = "d6676d5c-e302-42d2-bfc4-100fb48f0656";
const YES = "021e9234-5893-49b4-982e-cfe9a0aaddd9";
const NO = "ded84c26-13cb-4b48-8cb5-5bae3ec3a66e";
const originalFetch = globalThis.fetch;
function fixture(status = "ACTIVE", overrides = {}) {
  return { id: PREDICTION, broadcaster_id: "12345", broadcaster_name: "private broadcaster", title: "Will this work?", winning_outcome_id: null,
    outcomes: [{ id: YES, title: "Yes", users: 3, channel_points: 120, top_predictors: [{ user_name: "private viewer", channel_points_used: 120 }] },
      { id: NO, title: "No", users: 2, channel_points: 40, top_predictors: null }],
    prediction_window: 300, status, created_at: "2026-12-04T18:00:00Z", ended_at: status === "ACTIVE" ? null : "2026-12-04T18:05:00Z",
    locked_at: status === "ACTIVE" ? null : "2026-12-04T18:05:00Z", ...overrides };
}

test("prediction inputs match Twitch bounds and reject duplicate or injected data", () => {
  assert.equal(TWITCH_PREDICTION_MANAGE_SCOPE, "channel:manage:predictions");
  const valid = { title: "Will the run finish?", outcomes: [{ title: "Yes" }, { title: "No" }], window: 300 };
  assert.deepEqual(normalizeTwitchPredictionCreate(valid), valid);
  for (const invalid of [
    { ...valid, title: "x".repeat(46) }, { ...valid, outcomes: [{ title: "only one" }] },
    { ...valid, outcomes: Array.from({ length: 11 }, (_, i) => ({ title: `x${i}` })) },
    { ...valid, outcomes: [{ title: "same" }, { title: " SAME " }] }, { ...valid, outcomes: [{ title: "x".repeat(26) }, { title: "No" }] },
    { ...valid, window: 0 }, { ...valid, window: 1801 }, { ...valid, window: 2.5 }, { ...valid, extra: true },
    { ...valid, outcomes: [{ title: "Yes", id: YES }, { title: "No" }] }
  ]) assert.equal(normalizeTwitchPredictionCreate(invalid), null, `rejected ${JSON.stringify(invalid).slice(0, 100)}`);
  assert.deepEqual(normalizeTwitchPredictionEnd({ id: PREDICTION, status: "RESOLVED", winningOutcomeId: YES }), { id: PREDICTION, status: "RESOLVED", winningOutcomeId: YES });
  assert.deepEqual(normalizeTwitchPredictionEnd({ id: PREDICTION, status: "LOCKED" }), { id: PREDICTION, status: "LOCKED" });
  for (const invalid of [{ id: PREDICTION, status: "RESOLVED" }, { id: PREDICTION, status: "LOCKED", winningOutcomeId: YES },
    { id: "../../other", status: "CANCELED" }, { id: PREDICTION, status: "ACTIVE" }, { id: PREDICTION, status: "CANCELED", extra: true }]) {
    assert.equal(normalizeTwitchPredictionEnd(invalid), null);
  }
});

test("prediction listing uses provider pagination and projects no broadcaster or predictor identity", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init) => { calls.push({ url: new URL(String(target)), init }); return Response.json({ data: [fixture()], pagination: { cursor: "opaque+cursor/=" } }); };
  const result = await readTwitchPredictions({ clientId: "client", accessToken: "secret-token", broadcasterId: "12345", after: "opaque" });
  assert.equal(calls[0].url.href, "https://api.twitch.tv/helix/predictions?broadcaster_id=12345&first=20&after=opaque");
  assert.equal(calls[0].init.redirect, "manual");
  assert.deepEqual(result, { items: [{ id: PREDICTION, title: "Will this work?", outcomes: [
    { id: YES, title: "Yes", users: 3, channelPoints: 120 }, { id: NO, title: "No", users: 2, channelPoints: 40 }
  ], winningOutcomeId: null, status: "ACTIVE", window: 300, createdAt: "2026-12-04T18:00:00.000Z", endedAt: null, lockedAt: null }], cursor: "opaque+cursor/=" });
  assert.doesNotMatch(JSON.stringify(result), /private broadcaster|private viewer|secret-token|top_predictors|broadcaster_id/u);
  globalThis.fetch = async () => Response.json({ data: [fixture("ACTIVE", { broadcaster_id: "999" })] });
  await assert.rejects(readTwitchPredictions({ clientId: "client", accessToken: "token", broadcasterId: "12345" }), { message: "TWITCH_PREDICTION_INVALID_RESPONSE" });
  await assert.rejects(readTwitchPredictions({ clientId: "client", accessToken: "token", broadcasterId: "12345", after: "bad\ncursor" }), { message: "TWITCH_PREDICTION_CURSOR_INVALID" });
});

test("prediction create is a single explicit write and uncertain outcomes are never retried", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init) => { calls.push({ url: new URL(String(target)), init }); return Response.json({ data: [fixture()] }); };
  const input = { clientId: "client", accessToken: "user-token", broadcasterId: "12345" };
  const created = await createTwitchPrediction({ ...input, prediction: { title: "Question?", outcomes: [{ title: "A" }, { title: "B" }], window: 300 } });
  assert.equal(created.status, "ACTIVE");
  assert.equal(calls[0].init.method, "POST");
  assert.deepEqual(JSON.parse(calls[0].init.body), { broadcaster_id: "12345", title: "Question?", outcomes: [{ title: "A" }, { title: "B" }], prediction_window: 300 });
  assert.equal(calls[0].init.redirect, "manual");
  let count = 0;
  globalThis.fetch = async () => { count++; return new Response(null, { status: 302, headers: { Location: "https://evil.example/" } }); };
  await assert.rejects(createTwitchPrediction({ ...input, prediction: { title: "Q", outcomes: [{ title: "A" }, { title: "B" }], window: 60 } }), { message: "TWITCH_PREDICTION_RESULT_UNCONFIRMED" });
  assert.equal(count, 1);
});

test("prediction transitions re-read Twitch state and only resolve a current locked outcome", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const input = { clientId: "client", accessToken: "user-token", broadcasterId: "12345" };
  const calls = [];
  let current = fixture("LOCKED");
  globalThis.fetch = async (target, init = {}) => {
    const url = new URL(String(target)); calls.push({ url, init });
    if (init.method === "PATCH") {
      const body = JSON.parse(init.body); current = fixture(body.status, { winning_outcome_id: body.winning_outcome_id ?? null });
      return Response.json({ data: [current] });
    }
    return Response.json({ data: [current] });
  };
  const resolved = await endTwitchPrediction({ ...input, prediction: { id: PREDICTION, status: "RESOLVED", winningOutcomeId: YES } });
  assert.equal(resolved.status, "RESOLVED");
  assert.deepEqual(calls.map(x => x.init.method ?? "GET"), ["GET", "PATCH"]);
  assert.deepEqual(JSON.parse(calls[1].init.body), { broadcaster_id: "12345", id: PREDICTION, status: "RESOLVED", winning_outcome_id: YES });

  current = fixture("ACTIVE"); calls.length = 0;
  await assert.rejects(endTwitchPrediction({ ...input, prediction: { id: PREDICTION, status: "RESOLVED", winningOutcomeId: YES } }), { message: "TWITCH_PREDICTION_INVALID_TRANSITION" });
  assert.equal(calls.length, 1, "stale provider state prevents mutation");
  current = fixture("LOCKED"); calls.length = 0;
  await assert.rejects(endTwitchPrediction({ ...input, prediction: { id: PREDICTION, status: "RESOLVED", winningOutcomeId: "52b6f986-37a0-4b18-994f-42f12f9a2cde" } }), { message: "TWITCH_PREDICTION_OUTCOME_NOT_FOUND" });
  assert.equal(calls.length, 1);
});

test("exact owned predictions IDs and page sizes are bounded and response IDs verified",async t=>{
  t.after(()=>{globalThis.fetch=originalFetch;});
  const input={clientId:"client",accessToken:"token",broadcasterId:"12345"},another="12345678-4321-4321-a123-123456789abc",calls=[];
  globalThis.fetch=async target=>{calls.push(new URL(String(target)));return Response.json({data:[fixture()]});};
  const result=await readTwitchPredictions({...input,ids:[PREDICTION,another],first:2});
  assert.equal(result.items.length,1);assert.deepEqual(calls[0].searchParams.getAll("id"),[PREDICTION,another]);assert.equal(calls[0].searchParams.get("first"),"2");
  for(const params of [{ids:[PREDICTION,PREDICTION]},{ids:["bad"]},{ids:[PREDICTION],after:"cursor"},{first:26},{first:0}])await assert.rejects(readTwitchPredictions({...input,...params}),{message:"TWITCH_PREDICTION_INVALID_REQUEST"});
  assert.equal(calls.length,1);
  await assert.rejects(readTwitchPredictions({...input,ids:[another]}),{message:"TWITCH_PREDICTION_INVALID_RESPONSE"});
});
