import assert from "node:assert/strict";
import test from "node:test";
import { readTwitchInstalledExtensions, readTwitchActiveExtensions, normalizeTwitchExtensionUpdate, updateTwitchUserExtension, normalizeTwitchWhisper, sendTwitchWhisper, readTwitchUserAuthorization, normalizeTwitchUserExtraAction } from "../src/core/twitch-user-extras.ts";

const originalFetch = globalThis.fetch;
const ctx = { clientId: "client-test", accessToken: "owner-token", broadcasterId: "123" };
const old = { active: true, id: "old-ext", version: "1.0.0", name: "Old", private: "discard" };
const replacement = { id: "new-ext", version: "2.0.0", name: "New", can_activate: true, type: ["panel", "component"], private: "discard" };
const full = { panel: { "1": old, "2": { active: false }, "3": { active: false } }, overlay: { "1": { active: false } }, component: { "1": { active: false }, "2": { active: false }, "3": { active: false } } };
const change = { kind: "panel", slot: 1, expected: { id: "old-ext", version: "1.0.0" }, operation: { type: "replace", id: "new-ext", version: "2.0.0" } };
const deactivate = { ...change, operation: { type: "deactivate" } };
const err = value => ({ message: `TWITCH_USER_EXTRAS_${value}` });

// Each test owns and restores the global fetch mock; no provider I/O.
test("owner extension reads omit user_id, use the user token and project exact data", async t => {
  t.after(() => globalThis.fetch = originalFetch);
  globalThis.fetch = async (target, init) => {
    const url = new URL(target);
    assert.equal(url.origin, "https://api.twitch.tv");
    assert.equal(url.search, "");
    assert.equal(init.method, "GET");
    assert.equal(init.redirect, "manual");
    assert.equal(init.headers.Authorization, "Bearer owner-token");
    if (url.pathname === "/helix/users/extensions/list") return Response.json({ data: [replacement] });
    assert.equal(url.pathname, "/helix/users/extensions");
    return Response.json({ data: full });
  };
  assert.deepEqual(await readTwitchInstalledExtensions(ctx), { items: [{ id: "new-ext", version: "2.0.0", name: "New", canActivate: true, types: ["panel", "component"] }] });
  const { slots } = await readTwitchActiveExtensions(ctx);
  assert.equal(slots.length, 7);
  assert.deepEqual(slots[0], { kind: "panel", slot: 1, active: true, id: "old-ext", version: "1.0.0", name: "Old" });
  assert.deepEqual(slots[5], { kind: "component", slot: 2, active: false });
  assert.deepEqual(slots[6], { kind: "component", slot: 3, active: false });
  for (const bad of [{ data: [replacement, replacement] }, { data: [{ ...replacement, type: ["another"] }] }, { data: [{ ...replacement, can_activate: "true" }] }]) {
    globalThis.fetch = async () => Response.json(bad);
    await assert.rejects(readTwitchInstalledExtensions(ctx), err("INVALID_RESPONSE"));
  }
  for (const bad of [{ data: {} }, { data: { panel: { "4": { active: false } } } }, { data: { component: { "1": old } } }, { data: { component: { "4": { active: false } } } }, { data: { panel: { "1": { active: "false" } } } }]) {
    globalThis.fetch = async () => Response.json(bad);
    await assert.rejects(readTwitchActiveExtensions(ctx), err("INVALID_RESPONSE"));
  }
});

test("extension write normalizer rejects arbitrary type, slots, fields and invalid expected position", () => {
  assert.deepEqual(normalizeTwitchExtensionUpdate(change), change);
  for (const bad of [null, { ...change, broadcasterId: "456" }, { ...change, slot: 4 }, { ...change, kind: "mobile" }, { ...change, slot: "1" }, { ...change, operation: { type: "activate", id: "new-ext", version: "1" } }, { ...change, expected: { active: false } }, { ...change, expected: { ...change.expected, x: 1 } }, { ...change, kind: "component" }, { ...change, operation: { type: "deactivate", raw: {} } }, { ...change, operation: { type: "replace", id: "old-ext", version: "1.0.0" } }]) assert.equal(normalizeTwitchExtensionUpdate(bad), null);
  assert.deepEqual(normalizeTwitchUserExtraAction({ action: "update-extension", update: change }), { action: "update-extension", update: change });
  assert.equal(normalizeTwitchUserExtraAction({ action: "update-extension", update: change, broadcasterId: "456" }), null);
  assert.equal(normalizeTwitchUserExtraAction({ action: "whisper", targetUserId: "456", message: "yes", sender: "789" }), null);
});

test("extension update mutates exactly one known active slot, verifies installed metadata and preserves position", async t => {
  t.after(() => globalThis.fetch = originalFetch);
  let calls = [];
  const component = { ...old, x: 0, y: 1 };
  const state = { ...full, panel: { ...full.panel, "1": { active: false } }, component: { ...full.component, "3": component } };
  globalThis.fetch = async (target, init) => {
    const url = new URL(target);
    calls.push(`${init.method} ${url.pathname}`);
    assert.equal(url.search, "");
    assert.equal(init.redirect, "manual");
    if (init.method === "GET") return Response.json({ data: url.pathname.endsWith("/list") ? [replacement] : state });
    assert.deepEqual(JSON.parse(init.body), { data: { component: { "3": { active: true, id: "new-ext", version: "2.0.0", x: 0, y: 1 } } } });
    return Response.json({ data: { component: { "3": { active: true, id: "new-ext", version: "2.0.0", name: "New", x: 0, y: 1 } } } });
  };
  const update = { ...change, kind: "component", slot: 3, expected: { ...change.expected, x: 0, y: 1 } };
  assert.deepEqual(await updateTwitchUserExtension({ ...ctx, update }), { updated: true, slot: { active: true, kind: "component", slot: 3, id: "new-ext", version: "2.0.0", name: "New", x: 0, y: 1 } });
  assert.deepEqual(calls, ["GET /helix/users/extensions", "GET /helix/users/extensions/list", "PUT /helix/users/extensions"]);
  calls = [];
  globalThis.fetch = async (target, init) => {
    calls.push(init.method);
    if (init.method === "GET") return Response.json({ data: full });
    assert.deepEqual(JSON.parse(init.body), { data: { panel: { "1": { active: false } } } });
    return Response.json({ data: { panel: { "1": { active: false } } } });
  };
  assert.deepEqual(await updateTwitchUserExtension({ ...ctx, update: deactivate }), { updated: true, slot: { kind: "panel", slot: 1, active: false } });
  assert.deepEqual(calls, ["GET", "PUT"]);
});

test("stale, hidden/unknown, duplicate or uninstalled extension changes are rejected without PUT", async t => {
  t.after(() => globalThis.fetch = originalFetch);
  const wrongVersion = { ...full, panel: { ...full.panel, "1": { ...old, version: "3.0.0" } } };
  const hidden = { ...full, panel: { ...full.panel, "1": { active: false } } };
  const duplicate = { ...full, component: { ...full.component, "1": { ...replacement, active: true, x: 0, y: 1 } } };
  for (const [state, installed] of [ [wrongVersion, replacement], [hidden, replacement], [duplicate, replacement], [full, { ...replacement, can_activate: false }], [full, { ...replacement, type: ["overlay"] }], [full, { ...replacement, version: "9.0.0" }], [{ panel: full.panel }, replacement] ]) {
    let writes = 0;
    globalThis.fetch = async (target, init) => {
      if (init.method === "PUT") writes++;
      return Response.json({ data: new URL(target).pathname.endsWith("/list") ? [installed] : state });
    };
    await assert.rejects(updateTwitchUserExtension({ ...ctx, update: change }), err("CONFLICT"));
    assert.equal(writes, 0);
  }
});

test("extension PUT uncertain result fails without retry, even malformed successful responses", async t => {
  t.after(() => globalThis.fetch = originalFetch);
  for (const outcome of [() => { throw Error("sensitive"); }, () => new Response("sensitive", { status: 503 }), () => Response.json({ data: { panel: { "1": old } } }), () => new Response("invalid", { status: 200 })]) {
    let writes = 0;
    globalThis.fetch = async (target, init) => {
      if (init.method === "GET") return Response.json({ data: full });
      writes++; return outcome();
    };
    await assert.rejects(updateTwitchUserExtension({ ...ctx, update: deactivate }), err("RESULT_UNCONFIRMED"));
    assert.equal(writes, 1);
  }
});

test("manual whisper bounded, own sender and explicit distinct recipient; 204 is not delivery", async t => {
  t.after(() => globalThis.fetch = originalFetch);
  let calls = 0;
  globalThis.fetch = async (target, init) => {
    calls++;
    assert.equal(String(target), "https://api.twitch.tv/helix/whispers?from_user_id=123&to_user_id=456");
    assert.equal(init.method, "POST");
    assert.equal(init.redirect, "manual");
    assert.deepEqual(JSON.parse(init.body), { message: "é" });
    return new Response(null, { status: 204 });
  };
  for (const bad of [null, { targetUserId: "123", message: "self" }, { targetUserId: "4&x=y", message: "test" }, { targetUserId: "456", message: "\n" }, { targetUserId: "456", message: " " }, { targetUserId: "456", message: "😀".repeat(501) }]) await assert.rejects(sendTwitchWhisper({ ...ctx, ...bad }), err("INVALID_REQUEST"));
  assert.equal(calls, 0);
  assert.ok(normalizeTwitchWhisper({ targetUserId: "456", message: "😀".repeat(500) }));
  const normalized = normalizeTwitchUserExtraAction({ action: "whisper", targetUserId: "456", message: " e\u0301 " });
  assert.deepEqual(normalized, { action: "whisper", targetUserId: "456", message: "é" });
  assert.deepEqual(await sendTwitchWhisper({ ...ctx, ...normalized }), { accepted: true, deliveryConfirmed: false });
  assert.equal(calls, 1);
  globalThis.fetch = async () => { calls++; throw Error("sensitive payload"); };
  await assert.rejects(sendTwitchWhisper({ ...ctx, ...normalized }), err("RESULT_UNCONFIRMED"));
  assert.equal(calls, 2);
});

test("owner authorization lookup uses app credentials solely on fixed token endpoint and owner-only query", async t => {
  t.after(() => globalThis.fetch = originalFetch);
  const cfg = { clientId: ctx.clientId, clientSecret: "secret-test", broadcasterId: ctx.broadcasterId };
  let calls = 0;
  let authData = [{ user_id: "123", user_login: "hidden", user_name: "Hidden", has_authorized: true, scopes: ["user:read:broadcast", "channel:manage:extensions"] }];
  globalThis.fetch = async (target, init) => {
    calls++;
    assert.equal(init.redirect, "manual");
    if (init.method === "POST") {
      assert.equal(String(target), "https://id.twitch.tv/oauth2/token");
      assert.equal(init.body.toString(), "client_id=client-test&client_secret=secret-test&grant_type=client_credentials");
      return Response.json({ access_token: "app-token", token_type: "bearer", expires_in: 60 });
    }
    assert.equal(String(target), "https://api.twitch.tv/helix/authorization/users?user_id=123");
    assert.equal(init.headers.Authorization, "Bearer app-token");
    assert.equal(init.headers["Client-Id"], "client-test");
    assert.equal(init.body, undefined);
    return Response.json({ data: authData });
  };
  assert.deepEqual(await readTwitchUserAuthorization(cfg), { hasAuthorized: true, scopes: ["user:read:broadcast", "channel:manage:extensions"] });
  authData = [{ user_id: "123", has_authorized: false, scopes: [] }];
  assert.deepEqual(await readTwitchUserAuthorization(cfg), { hasAuthorized: false, scopes: [] });
  authData = [{ user_id: "456", has_authorized: false, scopes: [] }];
  await assert.rejects(readTwitchUserAuthorization(cfg), err("INVALID_RESPONSE"));
  authData = [{ user_id: "123", has_authorized: false, scopes: ["user:read:broadcast"] }];
  await assert.rejects(readTwitchUserAuthorization(cfg), err("INVALID_RESPONSE"));
  assert.equal(calls, 8);
  await assert.rejects(readTwitchUserAuthorization({ ...cfg, broadcasterId: "3&x=2" }), err("INVALID_REQUEST"));
  assert.equal(calls, 8);
});
