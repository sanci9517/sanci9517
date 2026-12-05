import assert from "node:assert/strict";
import test from "node:test";
import { normalizeTwitchAutoModUpdate, normalizeTwitchWarning, readTwitchAutoModSettings, readTwitchShieldMode, TWITCH_AUTOMOD_CATEGORIES, updateTwitchAutoModSettings, updateTwitchShieldMode, warnTwitchUser } from "../src/core/twitch-moderation-controls.ts";

const originalFetch = globalThis.fetch;
const input = { clientId: "controls-client", accessToken: "controls-secret", broadcasterId: "12345" };
const settings = { aggression: 1, bullying: 2, disability: 3, misogyny: 4, race_ethnicity_or_religion: 0, sex_based_terms: 1, sexuality_sex_or_gender: 2, swearing: 3 };

test("AutoMod updates require a complete eight-category set or one overall level", () => {
  assert.equal(TWITCH_AUTOMOD_CATEGORIES.length, 8);
  assert.deepEqual(normalizeTwitchAutoModUpdate({ overallLevel: 4 }), { overallLevel: 4 });
  assert.deepEqual(normalizeTwitchAutoModUpdate({ categories: settings }), { categories: settings });
  for (const invalid of [null, {}, { overallLevel: 5 }, { overallLevel: -1 }, { overallLevel: 2, categories: settings }, { categories: { aggression: 4 } }, { categories: { ...settings, unknown: 1 } }, { categories: { ...settings, bullying: 4.5 } }]) assert.equal(normalizeTwitchAutoModUpdate(invalid), null);
  assert.deepEqual(normalizeTwitchWarning({ userId: "987", reason: "  Keep chat respectful  " }), { userId: "987", reason: "Keep chat respectful" });
  for (const invalid of [null, {}, { userId: "self", reason: "x" }, { userId: "123", reason: " " }, { userId: "123", reason: "x".repeat(501) }, { userId: "123", reason: "no\nline" }, { userId: "123", reason: "valid", other: true }]) assert.equal(normalizeTwitchWarning(invalid), null);
});

test("AutoMod read and write bind broadcaster/moderator to the owned account and preserve complete categories", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init) => {
    calls.push({ url: new URL(String(target)), init });
    if (init.method === "GET") return Response.json({ data: [{ broadcaster_id: "12345", moderator_id: "12345", overall_level: null, ...settings }] });
    return new Response(null, { status: 204 });
  };
  assert.deepEqual(await readTwitchAutoModSettings(input), { overallLevel: null, categories: settings });
  await updateTwitchAutoModSettings({ ...input, update: { categories: settings } });
  assert.equal(calls[0].url.pathname, "/helix/moderation/automod/settings");
  assert.equal(calls[0].url.searchParams.get("broadcaster_id"), "12345");
  assert.equal(calls[0].url.searchParams.get("moderator_id"), "12345");
  assert.deepEqual(JSON.parse(calls[1].init.body), settings);
  assert.equal(calls[1].init.method, "PUT");
  assert.equal(calls[1].init.redirect, "manual");
  await updateTwitchAutoModSettings({ ...input, update: { overallLevel: 3 } });
  assert.deepEqual(JSON.parse(calls[2].init.body), { overall_level: 3 });
  await assert.rejects(updateTwitchAutoModSettings({ ...input, broadcasterId: "bad", update: { overallLevel: 1 } }), { message: "TWITCH_MODERATION_CONTROLS_INVALID_REQUEST" });
  assert.equal(calls.length, 3);
});

test("Shield Mode read/toggle and warning writes use official Helix contracts without implicit retry", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init) => {
    calls.push({ url: new URL(String(target)), init });
    if (calls.at(-1).url.pathname.endsWith("shield_mode") && init.method === "GET") return Response.json({ data: [{ is_active: true, last_activated_at: "2026-12-05T10:00:00Z" }] });
    if (calls.at(-1).url.pathname.endsWith("warnings")) return Response.json({ data: [{ user_id: "987", moderator_id: "12345", reason: "Keep chat respectful" }] });
    return Response.json({ data: [{ is_active: false, last_activated_at: "2026-12-05T10:00:00Z" }] });
  };
  assert.deepEqual(await readTwitchShieldMode(input), { active: true, lastActivatedAt: "2026-12-05T10:00:00Z" });
  await updateTwitchShieldMode({ ...input, active: false });
  assert.equal(calls[1].url.searchParams.get("moderator_id"), "12345");
  assert.deepEqual(JSON.parse(calls[1].init.body), { is_active: false });
  await warnTwitchUser({ ...input, warning: { userId: "987", reason: "Keep chat respectful" } });
  assert.equal(calls[2].url.pathname, "/helix/moderation/warnings");
  assert.deepEqual(JSON.parse(calls[2].init.body), { data: { user_id: "987", reason: "Keep chat respectful" } });
  await assert.rejects(warnTwitchUser({ ...input, warning: { userId: "12345", reason: "self" } }), { message: "TWITCH_MODERATION_CONTROLS_INVALID_REQUEST" });
  let attempts = 0;
  globalThis.fetch = async () => { attempts++; throw new Error("response lost"); };
  await assert.rejects(updateTwitchShieldMode({ ...input, active: true }), { message: "TWITCH_MODERATION_CONTROLS_RESULT_UNCONFIRMED" });
  assert.equal(attempts, 1);
});

test("malformed or unauthorized provider responses remain categorized", async t => {
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async () => Response.json({ data: [{ broadcaster_id: "12345", moderator_id: "999", overall_level: null, ...settings }] });
  await assert.rejects(readTwitchAutoModSettings(input), { message: "TWITCH_MODERATION_CONTROLS_INVALID_RESPONSE" });
  globalThis.fetch = async () => new Response(null, { status: 403 });
  await assert.rejects(readTwitchShieldMode(input), { message: "TWITCH_MODERATION_CONTROLS_FORBIDDEN" });
  globalThis.fetch = async () => new Response(null, { status: 429 });
  await assert.rejects(warnTwitchUser({ ...input, warning: { userId: "987", reason: "rule" } }), { message: "TWITCH_MODERATION_CONTROLS_RATE_LIMITED" });
});
