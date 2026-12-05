import assert from "node:assert/strict";
import test from "node:test";
import { addTwitchBlockedTerm, normalizeTwitchBlockedTerm, normalizeTwitchBlockedTermsCursor, readTwitchBlockedTerms, removeTwitchBlockedTerm } from "../src/core/twitch-moderation-blocked-terms.ts";

test("blocked-term input follows Twitch length and wildcard rules", () => {
  assert.equal(normalizeTwitchBlockedTerm("  bad phrase  "), "bad phrase");
  assert.equal(normalizeTwitchBlockedTerm("*spoiler"), "*spoiler");
  assert.equal(normalizeTwitchBlockedTerm("spoiler*"), "spoiler*");
  assert.equal(normalizeTwitchBlockedTerm("e\u0301x"), "éx");
  for (const value of ["", "x", "*ab", "f*oo", "a*b*c", "foo\nbar", "x".repeat(501), "💛"]) {
    assert.equal(normalizeTwitchBlockedTerm(value), null, JSON.stringify(value));
  }
  assert.equal(normalizeTwitchBlockedTermsCursor("opaque=="), "opaque==");
  assert.equal(normalizeTwitchBlockedTermsCursor("x".repeat(4097)), undefined);
});

test("blocked terms use Twitch pagination and never expose provider response fields beyond the contract", async t => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  let call;
  globalThis.fetch = async (target, init) => {
    call = { url: new URL(String(target)), init };
    return Response.json({ data: [{ id: "term-123", text: "bad phrase", created_at: "2026-12-01T10:00:00Z", updated_at: "2026-12-01T10:00:00Z", expires_at: null, moderator_id: "12345", broadcaster_id: "12345" }], pagination: { cursor: "next==" } });
  };
  const page = await readTwitchBlockedTerms({ clientId: "client", accessToken: "secret", broadcasterId: "12345", moderatorId: "12345", cursor: "opaque==" });
  assert.deepEqual(page, { items: [{ id: "term-123", text: "bad phrase", createdAt: "2026-12-01T10:00:00Z", updatedAt: "2026-12-01T10:00:00Z", expiresAt: null }], nextCursor: "next==" });
  assert.equal(call.url.pathname, "/helix/moderation/blocked_terms");
  assert.equal(call.url.searchParams.get("broadcaster_id"), "12345");
  assert.equal(call.url.searchParams.get("moderator_id"), "12345");
  assert.equal(call.url.searchParams.get("first"), "100");
  assert.equal(call.url.searchParams.get("after"), "opaque==");
  assert.equal(call.init.headers.Authorization, "Bearer secret");
  assert.equal(call.init.signal.aborted, false);
});

test("blocked-term add and delete conform to Helix and do not retry an uncertain write", async t => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  const calls = [];
  globalThis.fetch = async (target, init) => {
    calls.push({ url: new URL(String(target)), init });
    if (init.method === "POST") return Response.json({ data: [{ id: "term-456", text: "bad phrase" }] });
    return new Response(null, { status: 204 });
  };
  assert.deepEqual(await addTwitchBlockedTerm({ clientId: "client", accessToken: "secret", broadcasterId: "12345", moderatorId: "12345", text: " bad phrase " }), { id: "term-456" });
  assert.deepEqual(JSON.parse(calls[0].init.body), { text: "bad phrase" });
  assert.equal(calls[0].url.searchParams.get("moderator_id"), "12345");
  await removeTwitchBlockedTerm({ clientId: "client", accessToken: "secret", broadcasterId: "12345", moderatorId: "12345", id: "term-456" });
  assert.equal(calls[1].init.method, "DELETE");
  assert.equal(calls[1].url.searchParams.get("id"), "term-456");
  globalThis.fetch = async () => { throw new Error("connection dropped"); };
  await assert.rejects(() => addTwitchBlockedTerm({ clientId: "client", accessToken: "secret", broadcasterId: "12345", moderatorId: "12345", text: "blocked phrase" }), /TWITCH_BLOCKED_TERMS_RESULT_UNCONFIRMED/u);
  globalThis.fetch = async () => Response.json({ data: [] });
  await assert.rejects(() => addTwitchBlockedTerm({ clientId: "client", accessToken: "secret", broadcasterId: "12345", moderatorId: "12345", text: "blocked phrase" }), /TWITCH_BLOCKED_TERMS_RESULT_UNCONFIRMED/u, "a malformed success response must not make an operator repeat a possibly applied write");
});
