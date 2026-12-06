import test from "node:test";
import assert from "node:assert/strict";
import { compileChatbotFlow, planChatbotFlow, CHATBOT_FLOW_LIMITS, CHATBOT_FLOW_TWITCH_SCOPES } from "../src/core/chatbot-flows.ts";

const action = (id, value) => ({ id, kind: "action", action: value });
const edge = (from, to, when = "success") => ({ from, to, when });
const flow = (overrides = {}) => ({
  schemaVersion: 1, siteId: "sanci-site", channelId: "100", platform: "twitch",
  id: "raid-welcome", revision: 3, enabled: true, trigger: { kind: "channel.raid" }, entry: "live",
  nodes: [
    { id: "live", kind: "condition", variable: "stream.live", operator: "eq", value: true },
    action("welcome", { kind: "chat.reply", text: "Welcome {{user.display_name}}!" }),
    action("overlay", { kind: "overlay.emit", event: "raid", overlayId: "main" }),
    action("shoutout", { kind: "twitch.shoutout", target: { variable: "event.source_channel_id" } }),
    { id: "end", kind: "stop" },
  ],
  edges: [edge("live", "welcome", "true"), edge("live", "end", "false"),
    edge("welcome", "overlay"), edge("overlay", "shoutout"), edge("shoutout", "end"), edge("shoutout", "end", "failure")],
  ...overrides,
});
const context = (overrides = {}) => ({
  siteId: "sanci-site", channelId: "100", platform: "twitch", verified: true,
  activeRevision: 3, paused: false, mode: "plan", trigger: { kind: "channel.raid" },
  runId: "run-1", occurrenceId: "event-2", occurredAtMs: 1000, nowMs: 2000, expiresAtMs: 100000,
  capabilities: ["twitch.chat.send", "overlay.emit", "twitch.shoutout"],
  variables: { "stream.live": true, "user.display_name": "Raid Guest", "event.source_channel_id": "101" },
  ...overrides,
});
const checkpoint = (intent, state = "succeeded", atMs = 2000) => ({ effectKey: intent.effectKey, state, atMs });
const ids = plan => plan.intents.map(i => i.nodeId);
const code = config => { const result = compileChatbotFlow(config); assert.equal(result.ok, false); return result.errors[0].code; };

test("compiles versioned graph to independent snapshot and derives capability requirements", () => {
  const given = flow();
  const compiled = compileChatbotFlow(given);
  assert.equal(compiled.ok, true);
  assert.deepEqual(compiled.requiredCapabilities, ["overlay.emit", "twitch.chat.send", "twitch.shoutout"]);
  assert.deepEqual(compiled.topologicalOrder, ["live", "welcome", "overlay", "shoutout", "end"]);
  given.nodes[1].action.text = "Changed";
  assert.equal(compiled.config.nodes[1].action.text, "Welcome {{user.display_name}}!");
  assert.equal(CHATBOT_FLOW_TWITCH_SCOPES["twitch.shoutout"], "moderator:manage:shoutouts");
});

test("rejects graph cycles, dangling references, unreachable nodes and illegal transitions", () => {
  assert.equal(code(flow({ edges: [...flow().edges, edge("shoutout", "live")] })), "CYCLE");
  assert.equal(code(flow({ edges: [...flow().edges, edge("welcome", "missing")] })), "UNKNOWN_NODE");
  assert.equal(code(flow({ nodes: [...flow().nodes, { id: "lost", kind: "stop" }] })), "UNREACHABLE_NODE");
  assert.equal(code(flow({ edges: [...flow().edges, edge("end", "welcome")] })), "INVALID_EDGE_LABEL");
  assert.equal(code(flow({ edges: [...flow().edges, flow().edges[0]] })), "DUPLICATE_EDGE");
  assert.equal(code(flow({ nodes: [...flow().nodes, flow().nodes[0]] })), "DUPLICATE_NODE");
});

test("rejects graph, total action and parallel branch budget excess", () => {
  assert.equal(code(flow({ nodes: Array.from({ length: CHATBOT_FLOW_LIMITS.nodes + 1 }, (_, i) => ({ id: "n" + i, kind: "stop" })) })), "NODE_LIMIT");
  assert.equal(code(flow({ edges: Array(CHATBOT_FLOW_LIMITS.edges + 1).fill(edge("welcome", "end")) })), "EDGE_LIMIT");
  const nodes = Array.from({ length: CHATBOT_FLOW_LIMITS.actions + 1 }, (_, i) => action("n" + i, { kind: "chat.reply", text: "Hello" }));
  assert.equal(code(flow({ entry: "n0", nodes, edges: nodes.slice(1).map((n, i) => edge("n" + i, n.id)) })), "ACTION_LIMIT");
  const branches = Array.from({ length: CHATBOT_FLOW_LIMITS.branches + 1 }, (_, i) => ({ id: "p" + i, kind: "stop" }));
  assert.equal(code(flow({ entry: "root", nodes: [action("root", { kind: "chat.reply", text: "Hi" }), ...branches], edges: branches.map(n => edge("root", n.id)) })), "BRANCH_LIMIT");
});

test("typed nodes reject arbitrary code, provider URLs, prototype keys, unknown variables and injected capabilities", () => {
  const invalid = [
    action("x", { kind: "http.request", url: "https://example.net" }),
    action("x", { kind: "chat.reply", text: "Hi", scope: "anything" }),
    action("x", { kind: "chat.reply", text: "{{secret.token}}" }),
    action("x", { kind: "chat.reply", text: "{{user.id" }),
    action("x", { kind: "chat.reply", text: "Hi\n/announce unsafe" }),
    action("x", { kind: "twitch.shoutout", target: { literal: "https://twitch.tv/anyone" } }),
    action("x", { kind: "loyalty.credit", delta: 5000 }),
    action("x", { kind: "counter.increment", counterId: "__proto__", delta: 1 }),
    { id: "x", kind: "condition", variable: "role.owner", operator: "gt", value: true },
    { id: "x", kind: "condition", variable: "stream.live", operator: "eq", value: "false" },
    { id: "x", kind: "delay", seconds: -1 },
    { id: "x", kind: "javascript", code: "process.exit()" },
  ];
  for (const n of invalid) assert.equal(code(flow({ entry: "x", nodes: [n], edges: [] })), "INVALID_NODE", JSON.stringify(n));
  assert.equal(code(flow({ trigger: { kind: "chat.command" } })), "INVALID_FLOW");
  assert.equal(code(flow({ requiredCapabilities: [] })), "INVALID_SCHEMA");
});

test("plan mode selects frontier with stable effect keys, validates checkpoints, and never repeats prior confirmed actions", () => {
  const first = planChatbotFlow(flow(), context());
  assert.equal(first.status, "ready");
  assert.deepEqual(ids(first), ["welcome"]);
  assert.deepEqual(first.intents[0].action, { kind: "chat.reply", text: "Welcome Raid Guest!" });
  assert.equal(first.intents[0].executable, true);
  assert.equal(first.intents[0].effectKey, "sanci-site:raid-welcome:3:run-1:welcome:event-2");
  assert.equal(planChatbotFlow(flow(), context({ nowMs: 2100 })).intents[0].effectKey, first.intents[0].effectKey);
  const c1 = { welcome: checkpoint(first.intents[0]) };
  const second = planChatbotFlow(flow(), context({ checkpoints: c1 }));
  assert.deepEqual(ids(second), ["overlay"]);
  const c2 = { ...c1, overlay: checkpoint(second.intents[0]) };
  const third = planChatbotFlow(flow(), context({ checkpoints: c2 }));
  assert.deepEqual(ids(third), ["shoutout"]);
  assert.deepEqual(third.intents[0].action, { kind: "twitch.shoutout", targetChannelId: "101" });
  const denied = planChatbotFlow(flow(), context({ checkpoints: c2, capabilities: ["overlay.emit"] }));
  assert.deepEqual(ids(denied), []);
  assert.ok(denied.trace.some(t => t.nodeId === "shoutout" && t.reason === "CAPABILITY_UNAVAILABLE"));
  assert.ok(denied.trace.some(t => t.nodeId === "end" && t.state === "stopped"));
  const c3 = { ...c2, shoutout: checkpoint(third.intents[0], "failed") };
  assert.deepEqual(ids(planChatbotFlow(flow(), context({ checkpoints: c3 }))), []);
  assert.equal(planChatbotFlow(flow(), context({ checkpoints: c3 })).status, "complete");
});

test("uncertain and pending checkpoints block dependents and do not retry an external action", () => {
  const first = planChatbotFlow(flow(), context()).intents[0];
  for (const state of ["pending", "uncertain"]) {
    const plan = planChatbotFlow(flow(), context({ checkpoints: { welcome: checkpoint(first, state) } }));
    assert.equal(plan.status, "waiting");
    assert.deepEqual(plan.intents, []);
    assert.ok(plan.trace.some(t => t.state === "waiting"));
  }
  assert.equal(planChatbotFlow(flow(), context({ checkpoints: { welcome: { ...checkpoint(first), effectKey: "wrong" } } })).reason, "INVALID_CHECKPOINT");
  assert.equal(planChatbotFlow(flow(), context({ checkpoints: { overlay: { ...checkpoint(first), effectKey: first.effectKey.replace(":welcome:", ":overlay:") } } })).reason, "INVALID_CHECKPOINT_ORDER");
});

test("dry-run default uses no executable intent and no live verified event", () => {
  const { mode, ...raw } = context({ verified: false });
  const preview = planChatbotFlow(flow({ enabled: false }), raw);
  assert.equal(preview.mode, "dry-run");
  assert.deepEqual(ids(preview), ["welcome", "overlay", "shoutout"]);
  assert.ok(preview.intents.every(i => !i.executable));
  assert.ok(preview.trace.some(t => t.state === "simulated"));
});

test("guards verified event, tenant/channel, revision, kill switch, trigger, deadline and context variables", () => {
  for (const [changes, reason] of [
    [{ verified: false }, "UNVERIFIED_EVENT"],
    [{ siteId: "other-site" }, "SITE_CHANNEL_MISMATCH"],
    [{ channelId: "101" }, "SITE_CHANNEL_MISMATCH"],
    [{ activeRevision: 2 }, "STALE_REVISION"],
    [{ paused: true }, "KILL_SWITCH"],
    [{ trigger: { kind: "channel.follow" } }, "TRIGGER_MISMATCH"],
    [{ nowMs: 100000 }, "EXPIRED"],
    [{ variables: { "channel.id": "999" } }, "INVALID_CONTEXT"],
    [{ variables: { "role.owner": "true" } }, "INVALID_CONTEXT"],
    [{ capabilities: ["untrusted.scope"] }, "INVALID_CONTEXT"],
  ]) {
    const result = planChatbotFlow(flow(), context(changes));
    assert.equal(result.reason, reason);
    assert.deepEqual(result.intents, []);
  }
  assert.equal(planChatbotFlow(flow({ enabled: false }), context()).reason, "KILL_SWITCH");
  assert.equal(planChatbotFlow(flow({ trigger: { kind: "chat.command", reference: "hello" } }), context({ trigger: { kind: "chat.command", reference: "bye" } })).reason, "TRIGGER_MISMATCH");
  const missing = planChatbotFlow(flow(), context({ variables: {} }));
  assert.deepEqual(missing.intents, []);
  assert.ok(missing.trace.some(t => t.reason === "VARIABLE_UNAVAILABLE"));
  const offline = planChatbotFlow(flow(), context({ variables: { "stream.live": false } }));
  assert.deepEqual(offline.intents, []);
  assert.ok(offline.trace.some(t => t.nodeId === "end" && t.state === "stopped"));
});

test("templates are not recursively evaluated, enforce bounds, and identify missing variables", () => {
  const preview = planChatbotFlow(flow(), context({ variables: { "stream.live": true, "user.display_name": "{{event.source_channel_id}}" } }));
  assert.equal(preview.intents[0].action.text, "Welcome {{event.source_channel_id}}!");
  for (const variables of [{ "stream.live": true }, { "stream.live": true, "user.display_name": "a".repeat(500) }]) {
    const denied = planChatbotFlow(flow(), context({ variables }));
    assert.deepEqual(denied.intents, []);
    assert.ok(denied.trace.some(t => t.reason === "ACTION_INPUT_UNAVAILABLE"));
  }
});

test("parallel joins wait for both branches and delay emits a durable dueAt with no premature completion", () => {
  const f = flow({
    entry: "root",
    nodes: [
      { id: "root", kind: "chance", percent: 100 },
      action("left", { kind: "chat.reply", text: "A" }),
      action("right", { kind: "chat.reply", text: "B" }),
      { id: "wait", kind: "delay", seconds: 5 },
      action("joined", { kind: "chat.reply", text: "C" }),
    ],
    edges: [edge("root", "left", "true"), edge("root", "right", "true"), edge("left", "wait"), edge("right", "wait"), edge("wait", "joined", "next")],
  });
  const ready = planChatbotFlow(f, context());
  assert.deepEqual(ids(ready), ["left", "right"]);
  const c1 = { left: checkpoint(ready.intents[0]) };
  assert.deepEqual(ids(planChatbotFlow(f, context({ checkpoints: c1 }))), ["right"]);
  const c2 = { ...c1, right: checkpoint(ready.intents[1]) };
  const delayed = planChatbotFlow(f, context({ checkpoints: c2 }));
  assert.deepEqual(ids(delayed), ["wait"]);
  assert.equal(delayed.intents[0].kind, "delay");
  assert.equal(delayed.intents[0].dueAtMs, 7000);
  assert.equal(planChatbotFlow(f, context({ checkpoints: { ...c2, wait: checkpoint(delayed.intents[0]) } })).reason, "INVALID_CHECKPOINT_ORDER");
  assert.deepEqual(ids(planChatbotFlow(f, context({ nowMs: 7000, checkpoints: { ...c2, wait: checkpoint(delayed.intents[0], "succeeded", 7000) } }))), ["joined"]);
});

test("rejects sparse arrays, custom array properties and non-enumerable/accessor input fields", () => {
  const given = flow();
  given.nodes = new Array(1);
  assert.equal(code(given), "NODE_LIMIT");
  const extra = flow();
  extra.nodes.toJSON = () => [];
  assert.equal(code(extra), "NODE_LIMIT");
  const hidden = flow();
  Object.defineProperty(hidden, "revision", { enumerable: false, value: 3 });
  assert.equal(code(hidden), "INVALID_SCHEMA");
  const accessor = flow();
  Object.defineProperty(accessor.nodes[1].action, "text", { enumerable: true, get() { throw new Error("must not execute"); } });
  assert.equal(code(accessor), "INVALID_NODE");
});

test("unknown condition data cannot bypass a condition through a parallel join", () => {
  const f = flow({
    entry: "root",
    nodes: [
      { id: "root", kind: "chance", percent: 100 },
      { id: "check", kind: "condition", variable: "role.owner", operator: "eq", value: true },
      action("other", { kind: "chat.reply", text: "Other" }),
      action("joined", { kind: "chat.reply", text: "Protected" }),
    ],
    edges: [edge("root", "check", "true"), edge("root", "other", "true"), edge("check", "joined", "true"), edge("other", "joined")],
  });
  const first = planChatbotFlow(f, context());
  assert.deepEqual(ids(first), ["other"]);
  const second = planChatbotFlow(f, context({ checkpoints: { other: checkpoint(first.intents[0]) } }));
  assert.deepEqual(ids(second), []);
  assert.equal(second.status, "blocked");
  assert.ok(second.trace.some(t => t.nodeId === "joined" && t.state === "waiting"));
});
