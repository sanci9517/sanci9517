import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluateChatbotModeration,
  normalizeChatbotModerationPolicy,
  normalizeChatbotModerationText,
} from "../src/core/chatbot-moderation.ts";

const warning = { kind: "warn" };
const removal = { kind: "delete" };
const timeout = { kind: "timeout", durationSeconds: 30 };
const ban = { kind: "ban" };
const rule = (kind, fields = {}, id = kind) => ({ id, kind, action: warning, ...fields });
const policy = (rules = [rule("phrase", { terms: ["bad"] })], fields = {}) => ({
  siteId: "site-1", broadcasterId: "101", revision: 1, rules, ...fields
});
const message = (text = "bad", fields = {}) => ({
  siteId: "site-1", broadcasterId: "101", botUserId: "202", userId: "303",
  messageId: "message-1", text, receivedAt: 60_000, roles: [], ...fields
});
const evaluate = (p, event = message(), fields = {}) => evaluateChatbotModeration({
  policy: p, event, ...fields
});

test("normalization is bounded, Unicode scalar safe, and compatible with multilingual text", () => {
  assert.equal(normalizeChatbotModerationText("  ＳＺＩＡ　Árvíz\u200b 🙂  "), "SZIA Árvíz 🙂");
  assert.equal(normalizeChatbotModerationText("😀".repeat(500)), "😀".repeat(500));
  for (const input of ["a".repeat(501), "😀".repeat(501), "a\u0000b", "a\uD800", "\u200b", "", null, {}]) {
    assert.equal(normalizeChatbotModerationText(input), null);
  }
  assert.equal(normalizeChatbotModerationText("ﷺ".repeat(100)), null, "NFKC expansion beyond bound");
});

test("strict policy validation defaults dry-run and canonical policy round-trips", () => {
  const p = normalizeChatbotModerationPolicy(policy([
    rule("link", { allowDomains: ["MÜNCHEN.DE.", "Allowed.com"] }),
    rule("phrase", { terms: ["ÁRVÍZ", "ｂａｄ word"], ignoreDiacritics: true }),
  ]));
  assert.equal(p.mode, "dry-run");
  assert.deepEqual(p.rules[0].allowDomains, ["xn--mnchen-3ya.de", "allowed.com"]);
  assert.deepEqual(p.rules[1].terms, ["arviz", "bad word"]);
  assert.deepEqual(normalizeChatbotModerationPolicy(p), p);
  for (const invalid of [
    policy([], { mode: "live" }), policy([], { extra: true }), policy([], { revision: 0 }),
    policy([], { broadcasterId: "user" }), policy([], { allowUserIds: ["303", "303"] }),
    policy([rule("phrase", { terms: [] })]),
    policy([rule("phrase", { terms: ["["], regexp: true })]),
    policy([rule("phrase", { terms: ["foo", "ＦＯＯ"] })]),
    policy([rule("link", { allowDomains: ["*.allowed.com"] })]),
    policy([rule("link", { allowDomains: ["https://allowed.com"] })]),
    policy([rule("link", { allowDomains: ["127.0.0.1"] })]),
    policy([rule("caps", { minLetters: 3, minPercent: 101 })]),
    policy([rule("phrase", { terms: ["bad"], exemptRoles: ["admin"] })]),
    policy([rule("phrase", { terms: ["bad"], action: { kind: "timeout", durationSeconds: -1 } })]),
    policy([rule("phrase", { terms: ["bad"], action: { kind: "delete", durationSeconds: 1 } })]),
    policy([rule("long", { maxCharacters: 3 }), rule("long", { maxCharacters: 5 })]),
    policy(Array.from({ length: 33 }, (_, n) => rule("long", { maxCharacters: 3 }, "r" + n))),
    policy(new Array(1)),
    Object.create(policy()),
  ]) assert.equal(normalizeChatbotModerationPolicy(invalid), null);
});

test("invalid inputs skip; no action unless policy, kill switch and exact action capability permit", () => {
  assert.equal(evaluate(null).reason, "invalid_policy");
  assert.equal(evaluate(policy(), message("bad", { roles: undefined })).reason, "invalid_event");
  assert.equal(evaluate(policy(), message("bad", { roles: ["bogus"] })).reason, "invalid_event");
  assert.equal(evaluate(policy(), message("bad", { receivedAt: NaN })).reason, "invalid_event");
  assert.equal(evaluate(policy(), message("bad", { emoteCount: -1 })).reason, "invalid_event");
  const dry = evaluate(policy(), message(), { enforcementEnabled: true, grantedActions: ["warn"] });
  assert.equal(dry.status, "match");
  assert.equal(dry.reason, "dry_run");
  assert.deepEqual(dry.proposedAction, warning);
  assert.equal(dry.eligibleAction, null);
  const live = policy(undefined, { mode: "enforce" });
  assert.equal(evaluate(live).reason, "enforcement_paused");
  const paused = evaluate(live, message(), { enforcementEnabled: false, grantedActions: ["warn"] });
  assert.equal(paused.eligibleAction, null);
  assert.equal(evaluate(live, message(), { enforcementEnabled: true, grantedActions: ["delete"] }).reason, "scope_missing");
  assert.deepEqual(evaluate(live, message(), { enforcementEnabled: true, grantedActions: ["warn"] }).eligibleAction, warning);
  assert.equal(evaluate(live, message(), { priorConfirmedViolations: -1 }).reason, "invalid_context");
});

test("protected identities, shared chat, tenant binding, allowed users and rule roles", () => {
  const p = policy([rule("phrase", { terms: ["bad"], exemptRoles: ["vip", "regular"] })]);
  for (const [fields, reason] of [
    [{ siteId: "site-2" }, "tenant_mismatch"],
    [{ broadcasterId: "999" }, "tenant_mismatch"],
    [{ sourceBroadcasterId: "999" }, "shared_chat"],
    [{ userId: "101" }, "self_or_bot"],
    [{ userId: "202" }, "self_or_bot"],
    [{ roles: ["broadcaster"] }, "protected_role"],
    [{ roles: ["moderator"] }, "protected_role"],
    [{ roles: ["vip"] }, "no_match"],
    [{ roles: ["regular"] }, "no_match"],
  ]) assert.equal(evaluate(p, message("bad", fields)).reason, reason);
  assert.equal(evaluate(p, message("bad", { roles: ["subscriber"] })).status, "match");
  assert.equal(evaluate(p, message("bad", { sourceBroadcasterId: "101" })).status, "match");
  assert.equal(evaluate({ ...p, allowUserIds: ["303"] }).reason, "allowlisted_user");
});

test("Unicode phrase boundaries, normalized accent variants and scoped exceptions", () => {
  const p = policy([rule("phrase", {
    terms: ["bad", "árvíz", "bad dog"], exceptions: ["not bad", "bad dog park"], ignoreDiacritics: true
  })]);
  assert.equal(evaluate(p, message("badminton")).status, "allow");
  assert.equal(evaluate(p, message("not bad")).status, "allow");
  assert.equal(evaluate(p, message("at bad dog park")).status, "allow");
  assert.equal(evaluate(p, message("not bad; bad!")).matches[0].count, 1);
  assert.equal(evaluate(p, message("ｂ\u200baｄ-dog")).matches[0].count, 2);
  assert.equal(evaluate(p, message("ARVIZ")).matches[0].count, 1);
  assert.equal(evaluate(policy([rule("phrase", { terms: ["árvíz"] })]), message("arviz")).status, "allow");
});

test("link policy canonicalizes IDN, does not trust deceptive hosts, unknown schemes or credentials", () => {
  const p = policy([rule("link", { allowDomains: ["allowed.com", "münchen.de"] })]);
  for (const text of [
    "https://ALLOWED.com/path.", "(https://münchen.de)", "https://allowed.com/evil.com",
    "allowed.com", "user@example.net", "https://allowed.com:443/a", "https://allowed.com./hi"
  ]) assert.equal(evaluate(p, message(text)).status, "allow", text);
  for (const text of [
    "https://evil.com", "https://allowed.com.evil.com", "https://evil.com/allowed.com",
    "https://allowed.com@evil.com", "https://evil.com@allowed.com", "https://allowed.com:444",
    "ftp://allowed.com", "https://", "https://www.allowed.com", "www.evil.com",
    "https://allowed.com\\@evil.com", "https://127.0.0.1"
  ]) assert.equal(evaluate(p, message(text)).status, "match", text);
  const sub = policy([rule("link", { allowDomains: ["allowed.com"], allowSubdomains: true, minLinks: 2 })]);
  assert.equal(evaluate(sub, message("https://sub.allowed.com https://bad.com")).status, "allow");
  assert.equal(evaluate(sub, message("https://sub.allowed.com https://bad.com https://evilallowed.com")).matches[0].count, 2);
});

test("caps evaluate only cased letters, respect minimum, and multilingual repeated symbols count", () => {
  const p = policy([
    rule("caps", { minLetters: 5, minPercent: 80 }),
    rule("repetition", { minRun: 4 }),
    rule("symbol", { minCharacters: 4, minPercent: 80 }),
    rule("emote", { minEmotes: 3 }),
    rule("long", { maxCharacters: 7 }),
  ]);
  assert.equal(evaluate(p, message("OK!")).status, "allow");
  assert.deepEqual(evaluate(p, message("ÁRVÍZ 1")).matches.map(r => [r.kind, r.count]), [["caps", 100]]);
  assert.deepEqual(evaluate(p, message("😀😀😀😀")).matches.map(r => [r.kind, r.count]), [["repetition", 4], ["symbol", 100]]);
  assert.equal(evaluate(p, message("Kappa Kappa", { emoteCount: 3 })).matches.some(m => m.kind === "emote"), true);
  assert.equal(evaluate(p, message("Kappa Kappa")).matches.some(m => m.kind === "emote"), false);
  assert.deepEqual(evaluate(p, message("abc defg")).matches.map(r => [r.kind, r.count]), [["long", 8]]);
});

test("flood and duplicate history is same user, tenant, channel, time and message ID; bounded", () => {
  const p = policy([
    rule("flood", { minMessages: 3, windowSeconds: 10 }),
    rule("duplicate", { minMessages: 3, windowSeconds: 10 }),
  ]);
  const previous = message("ＢＡＤ", { messageId: "a", receivedAt: 50_000 });
  const unrelated = [
    message("bad", { siteId: "other", messageId: "b" }),
    message("bad", { userId: "404", messageId: "c" }),
    message("bad", { broadcasterId: "404", messageId: "d" }),
    message("bad", { sourceBroadcasterId: "404", messageId: "e" }),
    message("bad", { receivedAt: 60_001, messageId: "f" }),
    message("bad", { receivedAt: 49_999, messageId: "g" }),
    message("bad", { botUserId: "404", messageId: "h" }),
    message("bad", { roles: ["moderator"], messageId: "i" }),
  ];
  assert.equal(evaluate(p, message(), { history: [previous, previous, ...unrelated] }).status, "allow");
  assert.deepEqual(evaluate(p, message(), {
    history: [previous, message("different", { messageId: "j", receivedAt: 59_999 }), ...unrelated]
  }).matches.map(m => [m.kind, m.count]), [["flood", 3]]);
  assert.deepEqual(evaluate(p, message(), {
    history: [previous, message(" b\u200bad ", { messageId: "k", receivedAt: 59_999 })]
  }).matches.map(m => [m.kind, m.count]), [["flood", 3], ["duplicate", 3]]);
  assert.equal(evaluate(p, message(), { history: [message()] }).reason, "duplicate_message");
  assert.equal(evaluate(p, message(), { history: Array(101).fill(previous) }).reason, "invalid_history");
  assert.equal(evaluate(p, message(), { history: [null] }).reason, "invalid_history");
});

test("highest severity proposal wins deterministically; confirmed escalation and manual-only ban", () => {
  const p = policy([
    rule("phrase", { terms: ["bad"], action: warning, steps: [
      { minPriorViolations: 2, action: timeout }, { minPriorViolations: 4, action: ban }
    ] }, "first"),
    rule("phrase", { terms: ["bad"], action: removal }, "second"),
    rule("phrase", { terms: ["bad"], action: ban, enabled: false }, "disabled"),
    rule("phrase", { terms: ["bad"], action: removal }, "third"),
  ], { mode: "enforce" });
  const context = { enforcementEnabled: true, grantedActions: ["warn", "delete", "timeout", "ban"] };
  const initial = evaluate(p, message(), context);
  assert.equal(initial.selectedRuleId, "second");
  assert.deepEqual(initial.matches.map(m => m.ruleId), ["first", "second", "third"]);
  assert.deepEqual(initial.eligibleAction, removal);
  assert.deepEqual(evaluate(p, message(), { ...context, priorConfirmedViolations: 2 }).eligibleAction, timeout);
  const review = evaluate(p, message(), { ...context, priorConfirmedViolations: 4 });
  assert.equal(review.reason, "manual_review");
  assert.deepEqual(review.proposedAction, ban);
  assert.equal(review.eligibleAction, null);
  assert.equal(normalizeChatbotModerationPolicy(policy([rule("phrase", {
    terms: ["bad"], action: removal, steps: [{ minPriorViolations: 1, action: warning }]
  })])), null);
  assert.equal(normalizeChatbotModerationPolicy(policy([rule("phrase", {
    terms: ["bad"], steps: [
      { minPriorViolations: 2, action: removal }, { minPriorViolations: 2, action: timeout }
    ]
  })])), null);
});

test("explainable result exposes only IDs, bounded numeric evidence and actions, no chat content", () => {
  const input = "PRIVATE_SECRET bad https://evil.com";
  const result = evaluate(policy([rule("phrase", { terms: ["bad"] })]), message(input));
  assert.deepEqual(result, {
    status: "match", reason: "dry_run", revision: 1,
    matches: [{ ruleId: "phrase", kind: "phrase", count: 1, threshold: 1 }],
    selectedRuleId: "phrase", proposedAction: warning, eligibleAction: null,
  });
  assert.ok(!JSON.stringify(result).includes("PRIVATE_SECRET"));
  assert.ok(!JSON.stringify(result).includes("evil.com"));
});
