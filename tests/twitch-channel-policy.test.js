import test from "node:test";
import assert from "node:assert/strict";
import {
  TWITCH_CHANNEL_POLICY_WRITE_SCOPES, TWITCH_MUTABLE_CLASSIFICATION_LABELS,
  normalizeTwitchChannelPolicyAction, normalizeTwitchChannelPolicySnapshot, sameTwitchChannelPolicy, readTwitchChannelPolicy, executeTwitchChannelPolicyAction
} from "../src/core/twitch-channel-policy.ts";

const originalFetch = globalThis.fetch;
const input = { clientId: "test-client", accessToken: "test-user-token", broadcasterId: "12345" };
const error = suffix => ({ message: "TWITCH_CHANNEL_POLICY_" + suffix });
const labels = ["DebatedSocialIssuesAndPolitics", "DrugsIntoxication", "SexualThemes", "ViolentGraphic", "Gambling", "ProfanityVulgarity"];
const row = { broadcaster_id: input.broadcasterId, broadcaster_language: "hu", delay: 0,
  content_classification_labels: ["Gambling", "MatureGame"], is_branded_content: false,
  private: "not projected", token: "provider-token" };
const body = data => Response.json({ data });

function mock(t, ...responses) {
  t.after(() => { globalThis.fetch = originalFetch; });
  const calls = [];
  globalThis.fetch = async (target, init) => {
    assert.equal(String(target), `https://api.twitch.tv/helix/channels?broadcaster_id=${input.broadcasterId}`);
    assert.equal(init.redirect, "manual");
    assert.ok(init.signal instanceof AbortSignal);
    assert.deepEqual(init.headers, { "Client-Id": input.clientId, Authorization: "Bearer " + input.accessToken, ...(init.method === "PATCH" ? { "Content-Type": "application/json" } : {}) });
    calls.push({ method: init.method, body: init.body === undefined ? undefined : JSON.parse(init.body) });
    assert.ok(responses.length, "no automatic retries");
    const result = responses.shift();
    if (result instanceof Error) throw result;
    return result;
  };
  return calls;
}

test("policy exposes exactly the documented alternate write scopes and six mutable labels", () => {
  assert.deepEqual(TWITCH_CHANNEL_POLICY_WRITE_SCOPES, ["channel:manage:broadcast", "user:edit:broadcast"]);
  assert.deepEqual(TWITCH_MUTABLE_CLASSIFICATION_LABELS, labels);
});

test("strict action normalization: canonical language codes, delay integer bounds, one known CCL or explicit branded state", () => {
  for (const language of ["hu", "en", "ja", "pt", "zh", "other"]) {
    assert.deepEqual(normalizeTwitchChannelPolicyAction({ action: "set-language", language }), { action: "set-language", language });
  }
  for (const delaySeconds of [0, 1, 900]) {
    assert.deepEqual(normalizeTwitchChannelPolicyAction({ action: "set-delay", delaySeconds }), { action: "set-delay", delaySeconds });
  }
  for (const labelId of labels) for (const enabled of [true, false]) {
    assert.deepEqual(normalizeTwitchChannelPolicyAction({ action: "set-label", labelId, enabled }), { action: "set-label", labelId, enabled });
  }
  for (const enabled of [true, false]) assert.deepEqual(normalizeTwitchChannelPolicyAction({ action: "set-branded-content", enabled }), { action: "set-branded-content", enabled });
  for (const bad of [null, [], {}, "x",
    { action: "set-language", language: "EN" }, { action: "set-language", language: "zz" }, { action: "set-language", language: "en-US" },
    { action: "set-language", language: "hu\n" }, { action: "set-language", language: 1 },
    { action: "set-delay", delaySeconds: "60" }, { action: "set-delay", delaySeconds: 1.5 }, { action: "set-delay", delaySeconds: -1 }, { action: "set-delay", delaySeconds: 901 }, { action: "set-delay", delaySeconds: NaN }, { action: "set-delay", delaySeconds: Infinity },
    { action: "set-label", labelId: "MatureGame", enabled: false }, { action: "set-label", labelId: "Gambling", enabled: "false" }, { action: "set-label", labelId: ["Gambling"], enabled: true },
    { action: "set-label", labelId: "Gambling", enabled: false, language: "hu" }, { action: "set-branded-content", enabled: 0 },
    { action: "set-delay", delaySeconds: 60, broadcasterId: "999" }, { action: "set-language", language: "hu", accessToken: "forged" },
    { action: "arbitrary", body: { is_branded_content: true } }
  ]) assert.equal(normalizeTwitchChannelPolicyAction(bad), null);
});

test("owner policy read projects only language, delay, classification including MatureGame, branded content", async t => {
  const calls = mock(t, body([row]), body([{ ...row, broadcaster_language: "other", delay: 900, content_classification_labels: [], is_branded_content: true }]));
  assert.deepEqual(await readTwitchChannelPolicy(input), { language: "hu", delaySeconds: 0, classificationLabels: ["Gambling", "MatureGame"], brandedContent: false });
  assert.deepEqual(await readTwitchChannelPolicy(input), { language: "other", delaySeconds: 900, classificationLabels: [], brandedContent: true });
  assert.deepEqual(calls, [{ method: "GET", body: undefined }, { method: "GET", body: undefined }]);
});

test("invalid identity, duplicate labels, forged owner or additional rows, and out-of-bounds JSON all fail closed", async t => {
  const calls = mock(t,
    body([]), body([row, row]), body([{ ...row, broadcaster_id: "999" }]),
    body([{ ...row, broadcaster_language: "wrong" }]), body([{ ...row, delay: -1 }]), body([{ ...row, delay: 901 }]),
    body([{ ...row, content_classification_labels: ["MatureGame", "MatureGame"] }]), body([{ ...row, content_classification_labels: ["UnknownLabel"] }]),
    body([{ ...row, is_branded_content: "true" }]),
    body([{ ...row, huge: "x".repeat(131072) }]), new Response(Uint8Array.from([0xff])),
    new Response("{}", { headers: { "content-length": "123456789" } })
  );
  for (const forged of [{ broadcasterId: "1&broadcaster_id=999" }, { clientId: "client\n" }, { accessToken: "token\n" }]) {
    await assert.rejects(readTwitchChannelPolicy({ ...input, ...forged }), error("INVALID_REQUEST"));
  }
  await assert.rejects(readTwitchChannelPolicy(input), error("NOT_FOUND"));
  for (let i = 0; i < 11; i++) await assert.rejects(readTwitchChannelPolicy(input), error("INVALID_RESPONSE"));
  assert.equal(calls.length, 12);
});

test("single-property owner PATCH sends only intended data and treats 204 as confirmed; no other fields or MatureGame changes", async t => {
  const calls = mock(t, ...Array.from({ length: 7 }, () => new Response(null, { status: 204 })));
  const actions = [
    { action: "set-language", language: "hu" },
    { action: "set-delay", delaySeconds: 600 },
    { action: "set-delay", delaySeconds: 0 },
    { action: "set-label", labelId: "Gambling", enabled: true },
    { action: "set-label", labelId: "Gambling", enabled: false },
    { action: "set-branded-content", enabled: true },
    { action: "set-branded-content", enabled: false }
  ];
  for (const action of actions) assert.deepEqual(await executeTwitchChannelPolicyAction({ ...input, action }), { ok: true });
  assert.deepEqual(calls, [
    { method: "PATCH", body: { broadcaster_language: "hu" } },
    { method: "PATCH", body: { delay: 600 } },
    { method: "PATCH", body: { delay: 0 } },
    { method: "PATCH", body: { content_classification_labels: [{ id: "Gambling", is_enabled: true }] } },
    { method: "PATCH", body: { content_classification_labels: [{ id: "Gambling", is_enabled: false }] } },
    { method: "PATCH", body: { is_branded_content: true } },
    { method: "PATCH", body: { is_branded_content: false } }
  ]);
  await assert.rejects(executeTwitchChannelPolicyAction({ ...input, action: { action: "set-label", labelId: "MatureGame", enabled: false } }), error("INVALID_REQUEST"));
  await assert.rejects(executeTwitchChannelPolicyAction({ ...input, action: { action: "set-label", labelId: "Gambling", enabled: false, broadcasterId: "999" } }), error("INVALID_REQUEST"));
  assert.equal(calls.length, 7);
});

test("provider retains eligibility and moderation authority; conflict/429 and uncertain write delivery are bounded, never retried", async t => {
  const statuses = [[400, "PROVIDER_REJECTED"], [401, "AUTHORIZATION_FAILED"], [403, "FORBIDDEN"], [404, "NOT_FOUND"], [409, "CONFLICT"], [429, "RATE_LIMITED"], [500, "RESULT_UNCONFIRMED"], [302, "RESULT_UNCONFIRMED"], [200, "RESULT_UNCONFIRMED"]];
  const calls = mock(t, ...statuses.map(([status]) => new Response("private provider body", { status })), new Error("transport lost after PATCH"), new Response(null, { status: 503 }));
  const action = { action: "set-delay", delaySeconds: 900 };
  for (const [, expected] of statuses) await assert.rejects(executeTwitchChannelPolicyAction({ ...input, action }), error(expected));
  await assert.rejects(executeTwitchChannelPolicyAction({ ...input, action }), error("RESULT_UNCONFIRMED"));
  await assert.rejects(readTwitchChannelPolicy(input), error("UNAVAILABLE"));
  assert.equal(calls.length, statuses.length + 2);
});

test("expected policy is an exact immutable snapshot and label order is not a state change",()=>{
 const value={language:"hu",delaySeconds:0,classificationLabels:["Gambling","MatureGame"],brandedContent:false};
 const normalized=normalizeTwitchChannelPolicySnapshot(value);
 assert.deepEqual(normalized,value);assert.notEqual(normalized.classificationLabels,value.classificationLabels);
 assert.equal(sameTwitchChannelPolicy(normalized,{...value,classificationLabels:["MatureGame","Gambling"]}),true);
 for(const changed of [{...value,language:"en"},{...value,delaySeconds:1},{...value,classificationLabels:["MatureGame"]},{...value,brandedContent:true}])assert.equal(sameTwitchChannelPolicy(normalized,changed),false);
 for(const invalid of [null,[],{...value,unexpected:true},{...value,language:"zz"},{...value,delaySeconds:901},{...value,brandedContent:"false"},{...value,classificationLabels:["Gambling","Gambling"]},{...value,classificationLabels:["Unknown"]},{language:"hu",delaySeconds:0,classificationLabels:[]}])assert.equal(normalizeTwitchChannelPolicySnapshot(invalid),null);
});
