import assert from "node:assert/strict";
import test from "node:test";
import { normalizeTwitchUnbanRequestCursor, normalizeTwitchUnbanRequestId, normalizeTwitchUnbanResolution, normalizeTwitchUnbanResolutionText, readTwitchUnbanRequests, resolveTwitchUnbanRequest } from "../src/core/twitch-unban-requests.ts";

test("unban request IDs, cursors and resolution states are strictly bounded", () => {
  assert.equal(normalizeTwitchUnbanRequestId("92af127c-7326-4483-a52b-b0da0be61c01"), "92af127c-7326-4483-a52b-b0da0be61c01");
  for (const value of ["", "has space", "<script>", "x".repeat(129), "a?b"]) assert.equal(normalizeTwitchUnbanRequestId(value), null);
  assert.equal(normalizeTwitchUnbanRequestCursor("cursor=="), "cursor==");
  assert.equal(normalizeTwitchUnbanRequestCursor("bad\nvalue"), undefined);
  assert.equal(normalizeTwitchUnbanResolution("approved"), "approved");
  assert.equal(normalizeTwitchUnbanResolution("pending"), null);
  assert.equal(normalizeTwitchUnbanResolutionText("  Thanks for your request  "), "Thanks for your request");
  assert.equal(normalizeTwitchUnbanResolutionText(""), null);
  assert.equal(normalizeTwitchUnbanResolutionText("x".repeat(501)), undefined);
  assert.equal(normalizeTwitchUnbanResolutionText("bad\nmessage"), undefined);
});

test("unban requests use bounded status-aware pagination and keep only required user text", async t => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  let request;
  globalThis.fetch = async (target, init) => {
    request = { url: new URL(String(target)), init };
    return Response.json({ data: [{ id: "92af127c-7326-4483-a52b-b0da0be61c01", broadcaster_id: "12345", moderator_id: "12345", user_id: "9001", user_login: "viewer_one", user_name: "<img src=x>", text: "please reconsider", status: "pending", created_at: "2026-12-01T10:00:00Z", resolution_text: "private resolver note" }], pagination: { cursor: null } });
  };
  const page = await readTwitchUnbanRequests({ clientId: "client", accessToken: "secret", broadcasterId: "12345", moderatorId: "12345", status: "pending" });
  assert.deepEqual(page, { items: [{ id: "92af127c-7326-4483-a52b-b0da0be61c01", userId: "9001", login: "viewer_one", name: "<img src=x>", text: "please reconsider", status: "pending", createdAt: "2026-12-01T10:00:00Z" }], nextCursor: null });
  assert.equal(request.url.searchParams.get("broadcaster_id"), "12345");
  assert.equal(request.url.searchParams.get("moderator_id"), "12345");
  assert.equal(request.url.searchParams.get("status"), "pending");
  assert.equal(request.url.searchParams.get("first"), "100");
  assert.equal(request.init.method, "GET");
});

test("unban request resolution uses Twitch PATCH query fields and reports pending retry-required state", async t => {
  const original = globalThis.fetch;
  t.after(() => { globalThis.fetch = original; });
  let call;
  globalThis.fetch = async (target, init) => {
    call = { url: new URL(String(target)), init };
    return Response.json({ data: [{ id: "request-1", status: "pending" }] });
  };
  const id = "request-1";
  assert.deepEqual(await resolveTwitchUnbanRequest({ clientId: "client", accessToken: "secret", broadcasterId: "12345", moderatorId: "12345", id, status: "approved", resolutionText: "Thanks for your request" }), { id, status: "pending" });
  assert.equal(call.url.searchParams.get("unban_request_id"), id);
  assert.equal(call.url.searchParams.get("status"), "approved");
  assert.equal(call.url.searchParams.get("resolution_text"), "Thanks for your request");
  assert.equal(call.init.method, "PATCH");
  assert.equal(call.init.body, undefined);
  globalThis.fetch = async () => { throw new Error("connection dropped"); };
  await assert.rejects(() => resolveTwitchUnbanRequest({ clientId: "client", accessToken: "secret", broadcasterId: "12345", moderatorId: "12345", id, status: "denied" }), /TWITCH_UNBAN_REQUESTS_RESULT_UNCONFIRMED/u);
  globalThis.fetch = async () => Response.json({ data: [] });
  await assert.rejects(() => resolveTwitchUnbanRequest({ clientId: "client", accessToken: "secret", broadcasterId: "12345", moderatorId: "12345", id, status: "denied" }), /TWITCH_UNBAN_REQUESTS_RESULT_UNCONFIRMED/u, "a malformed success response is an uncertain write, not a safe retry");
});
