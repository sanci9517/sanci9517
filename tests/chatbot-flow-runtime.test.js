import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import {
  createChatbotFlowRun, advanceChatbotFlowRun, listDueChatbotFlowRuns, purgeExpiredChatbotFlowRuns,
  CHATBOT_FLOW_RUNTIME_LIMITS,
} from "../src/core/chatbot-flow-runtime.ts";

const action = (id, value) => ({ id, kind: "action", action: value });
const edge = (from, to, when = "success") => ({ from, to, when });
const flow = (overrides = {}) => ({
  schemaVersion: 1, id: "welcome", revision: 1, enabled: true, trigger: { kind: "chat.command", reference: "hello" }, entry: "chat",
  nodes: [
    action("chat", { kind: "chat.reply", text: "Welcome {{user.display_name}}" }),
    { id: "wait", kind: "delay", seconds: 5 },
    action("show", { kind: "overlay.emit", event: "custom", overlayId: "main" }),
  ],
  edges: [edge("chat", "wait"), edge("wait", "show", "next")], ...overrides,
});
const start = 1_000_000;
const event = (overrides = {}) => ({
  siteId: "site-a", channelId: "100", flowId: "welcome", trigger: { kind: "chat.command", reference: "hello" },
  verified: true, occurrenceId: "event-1", occurredAtMs: start, variables: {
    "user.display_name": "Guest", "message.text": "PRIVATE original chat", "args.text": "PRIVATE argument",
    "user.id": "102",
  }, ...overrides,
});
const migration = name => readFileSync(new URL("../scripts/pending/" + name, import.meta.url), "utf8");

function fixture(t) {
  const sql = new DatabaseSync(":memory:");
  sql.exec("PRAGMA foreign_keys=ON; CREATE TABLE sites(id TEXT PRIMARY KEY);");
  sql.exec(migration("0043_chatbot_foundation.sql"));
  sql.exec(migration("0044_chatbot_automation.sql"));
  t.after(() => sql.close());
  // Run every prepared statement against the real D1-compatible SQLite schema,
  // not a stub that returns success regardless of SQL or bindings.
  const db = {
    beforeRun: null,
    afterRun: null,
    prepare(query) {
      const bound = (args = []) => ({
        bind: (...args) => bound(args),
        async first() { return sql.prepare(query).get(...args) ?? null; },
        async all() { return { results: sql.prepare(query).all(...args) }; },
        async run() {
          db.beforeRun?.(query, args);
          const result = sql.prepare(query).run(...args);
          db.afterRun?.(query, args);
          return { meta: { changes: Number(result.changes) } };
        },
      });
      return bound();
    },
  };
  function seed(site = "site-a", channel = "100", bot = "101", f = flow()) {
    sql.prepare("INSERT INTO sites(id) VALUES(?)").run(site);
    const draft = JSON.stringify({ flows: [f] });
    sql.prepare("INSERT INTO chatbot_configs(site_id,draft_revision,draft_json,active_revision,active_json,paused,updated_at) VALUES(?,1,?,1,?,0,?)")
      .run(site, draft, draft, start);
    sql.prepare(`INSERT INTO bot_connections(id,site_id,connected_by_user_id,channel_id,bot_user_id,bot_login,access_token_ciphertext,access_token_iv,
      refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status,updated_at)
      VALUES(?,?,?,?,?,'bot','encrypted','iv','encrypted','iv','[]','2099-01-01','connected','now')`).run("bot-" + site, site, "owner", channel, bot);
  }
  let now = start;
  const clock = () => now;
  const setTime = ms => { now = ms; };
  const lookup = (siteId, runId) => sql.prepare("SELECT * FROM chatbot_flow_runs WHERE site_id=? AND run_id=?").get(siteId, runId);
  const effects = (siteId, runId) => sql.prepare("SELECT * FROM chatbot_flow_effects WHERE site_id=? AND run_id=? ORDER BY node_id").all(siteId, runId);
  const calls = [];
  const adapter = {
    capabilities: async () => ["twitch.chat.send", "overlay.emit"],
    dispatch: async (who, intent) => { calls.push({ who, intent }); return "succeeded"; },
  };
  async function create(e = event()) {
    const result = await createChatbotFlowRun(db, e, clock());
    assert.equal(result.status, "created", JSON.stringify(result));
    return { siteId: e.siteId, runId: result.runId };
  }
  return { sql, db, seed, clock, setTime, lookup, effects, calls, adapter, create };
}

test("binds exactly one verified fresh occurrence to a published snapshot; isolates tenants and minimizes stored context", async t => {
  const f = fixture(t); f.seed(); f.seed("site-b", "200", "201");
  const key = await f.create();
  const saved = f.lookup(key.siteId, key.runId);
  assert.equal(saved.revision, 1);
  assert.equal(saved.bot_user_id, "101");
  assert.deepEqual(JSON.parse(saved.variables_json), { "user.display_name": "Guest" });
  assert.doesNotMatch(saved.variables_json, /PRIVATE/);
  assert.equal(JSON.parse(saved.flow_json).siteId, "site-a");
  assert.equal((await createChatbotFlowRun(f.db, event(), f.clock())).status, "duplicate");
  assert.equal((await createChatbotFlowRun(f.db, event({ verified: false }), f.clock())).reason, "INVALID_OR_UNVERIFIED_EVENT");
  assert.equal((await createChatbotFlowRun(f.db, event({ channelId: "200" }), f.clock())).reason, "NO_ACTIVE_FLOW");
  assert.equal((await createChatbotFlowRun(f.db, event({ trigger: { kind: "chat.command", reference: "other" } }), f.clock())).reason, "TRIGGER_MISMATCH");
  assert.equal((await createChatbotFlowRun(f.db, event({ occurredAtMs: start - 600001 }), f.clock())).reason, "INVALID_OR_UNVERIFIED_EVENT");
  const cross = await f.create(event({ siteId: "site-b", channelId: "200", occurrenceId: "event-1" }));
  assert.notEqual(cross.runId, key.runId);
  assert.equal((await advanceChatbotFlowRun(f.db, { siteId: "site-b", runId: key.runId }, f.adapter, f.clock)).status, "missing");
  assert.equal(f.calls.length, 0);
});

test("private raw text and argument variables cannot enter the durable live snapshot", async t => {
  const f = fixture(t);
  f.seed("site-a", "100", "101", flow({ entry: "raw", nodes: [action("raw", { kind: "chat.reply", text: "{{message.text}}" })], edges: [] }));
  const result = await createChatbotFlowRun(f.db, event(), f.clock());
  assert.equal(result.reason, "RAW_CHAT_SNAPSHOT_UNSUPPORTED");
  assert.equal(f.sql.prepare("SELECT count(*) n FROM chatbot_flow_runs").get().n, 0);
});

test("real durable delay scheduler executes once, never early, and completes action checkpoint sequence", async t => {
  const f = fixture(t); f.seed();
  const key = await f.create();
  assert.deepEqual(await listDueChatbotFlowRuns(f.db, f.clock()), [key]);
  assert.equal((await advanceChatbotFlowRun(f.db, key, f.adapter, f.clock)).reason, "SUCCEEDED");
  assert.equal(f.calls.length, 1);
  assert.equal(f.calls[0].intent.action.text, "Welcome Guest");
  assert.equal(f.calls[0].who.botUserId, "101");
  const delayed = await advanceChatbotFlowRun(f.db, key, f.adapter, f.clock);
  assert.equal(delayed.reason, "DELAY_SCHEDULED");
  assert.equal(delayed.nextAtMs, start + 5000);
  assert.equal(f.effects(key.siteId, key.runId).find(e => e.node_id === "wait").state, "scheduled");
  assert.deepEqual(await listDueChatbotFlowRuns(f.db, f.clock()), []);
  assert.equal((await advanceChatbotFlowRun(f.db, key, f.adapter, f.clock)).status, "busy");
  f.setTime(start + 4999);
  assert.deepEqual(await listDueChatbotFlowRuns(f.db, f.clock()), []);
  f.setTime(start + 5000);
  assert.deepEqual(await listDueChatbotFlowRuns(f.db, f.clock()), [key]);
  assert.equal((await advanceChatbotFlowRun(f.db, key, f.adapter, f.clock)).reason, "DELAY_COMPLETED");
  assert.equal(f.calls.length, 1);
  assert.equal((await advanceChatbotFlowRun(f.db, key, f.adapter, f.clock)).reason, "SUCCEEDED");
  assert.equal(f.calls.length, 2);
  assert.deepEqual(f.calls[1].intent.action, { kind: "overlay.emit", overlayId: "main", event: "custom" });
  assert.equal((await advanceChatbotFlowRun(f.db, key, f.adapter, f.clock)).status, "complete");
  assert.equal((await advanceChatbotFlowRun(f.db, key, f.adapter, f.clock)).status, "complete");
  assert.equal(f.calls.length, 2);
  assert.ok(f.effects(key.siteId,key.runId).every(e => e.state === "succeeded"));
});

test("concurrent cron workers cannot reserve or dispatch the same effect", async t => {
  const f = fixture(t); f.seed();
  const key = await f.create();
  let resolveEntered, release;
  const entered = new Promise(resolve => { resolveEntered = resolve; });
  const held = new Promise(resolve => { release = resolve; });
  const adapter = { ...f.adapter, async dispatch(who, intent) { f.calls.push({ who, intent }); resolveEntered(); await held; return "succeeded"; } };
  const first = advanceChatbotFlowRun(f.db,key,adapter,f.clock);
  await entered;
  const second = await advanceChatbotFlowRun(f.db,key,adapter,f.clock);
  assert.equal(second.status, "busy");
  assert.equal(f.effects(key.siteId,key.runId).length,1);
  assert.equal(f.effects(key.siteId,key.runId)[0].state,"reserved");
  release();
  assert.equal((await first).reason,"SUCCEEDED");
  assert.equal(f.calls.length,1);
});

test("permission denial is checkpointed before fallback and newly granted scopes never change the selected path", async t => {
  const f = fixture(t);
  f.seed("site-a","100","101",flow({
    entry:"shout", nodes:[
      action("shout",{kind:"twitch.shoutout",target:{literal:"300"}}),
      action("fallback",{kind:"chat.reply",text:"A fallback"}),
    ],edges:[edge("shout","fallback","failure")],
  }));
  const key=await f.create();
  assert.equal((await advanceChatbotFlowRun(f.db,key,f.adapter,f.clock)).reason,"CAPABILITY_UNAVAILABLE");
  const failed=f.effects(key.siteId,key.runId)[0];
  assert.equal(failed.state,"failed");
  assert.equal(failed.reservation_token,null);
  assert.equal(f.calls.length,0);
  const newGrant={...f.adapter,capabilities:async()=>["twitch.chat.send","twitch.shoutout"]};
  assert.equal((await advanceChatbotFlowRun(f.db,key,newGrant,f.clock)).reason,"SUCCEEDED");
  assert.equal(f.calls.length,1);
  assert.equal(f.calls[0].intent.nodeId,"fallback");
  assert.equal((await advanceChatbotFlowRun(f.db,key,newGrant,f.clock)).status,"complete");
});

test("rechecks current provider grant and kill switch immediately before dispatch", async t => {
  const f = fixture(t); f.seed();
  const key=await f.create();
  let reads=0;
  const revoke={...f.adapter,capabilities:async()=>{
    if (++reads===2) f.sql.exec("UPDATE chatbot_configs SET paused=1 WHERE site_id='site-a'");
    return ["twitch.chat.send","overlay.emit"];
  }};
  const result=await advanceChatbotFlowRun(f.db,key,revoke,f.clock);
  assert.equal(result.status,"cancelled");
  assert.equal(f.calls.length,0);
  assert.equal(f.effects(key.siteId,key.runId)[0].state,"failed");
  assert.equal((await createChatbotFlowRun(f.db,event({occurrenceId:"new"}),f.clock())).reason,"NO_ACTIVE_FLOW");
});

test("a delayed run is cancelled on revision, graph, channel, bot identity, or connection change", async t => {
  for (const [label, change] of [
    ["revision", "UPDATE chatbot_configs SET active_revision=2"],
    ["graph", "UPDATE chatbot_configs SET active_json=json_set(active_json,'$.flows[0].nodes[0].action.text','changed')"],
    ["channel", "UPDATE bot_connections SET channel_id='200'"],
    ["bot", "UPDATE bot_connections SET bot_user_id='202'"],
    ["disconnect", "UPDATE bot_connections SET status='disconnected'"],
  ]) {
    await t.test(label,async st=>{
      const f=fixture(st); f.seed();
      const key=await f.create();
      await advanceChatbotFlowRun(f.db,key,f.adapter,f.clock);
      await advanceChatbotFlowRun(f.db,key,f.adapter,f.clock);
      f.sql.exec(change);
      f.setTime(start+5000);
      assert.equal((await advanceChatbotFlowRun(f.db,key,f.adapter,f.clock)).status,"cancelled");
      assert.equal(f.calls.length,1);
    });
  }
});

test("provider exception is uncertain and cannot automatically retry or take definitive failure branch", async t => {
  const f=fixture(t); f.seed();
  const key=await f.create();
  const broken={...f.adapter,dispatch:async(who,intent)=>{f.calls.push({who,intent});throw Error("transport timeout");}};
  const result=await advanceChatbotFlowRun(f.db,key,broken,f.clock);
  assert.equal(result.status,"blocked");
  assert.equal(result.reason,"UNCERTAIN_EFFECT");
  assert.equal(f.effects(key.siteId,key.runId)[0].state,"uncertain");
  f.setTime(start+CHATBOT_FLOW_RUNTIME_LIMITS.staleReservationMs+1);
  assert.equal((await advanceChatbotFlowRun(f.db,key,f.adapter,f.clock)).status,"blocked");
  assert.equal(f.calls.length,1);
});

test("crash after dispatch leaves irreversible reservation; expired lease reconciles as uncertain, not resend", async t => {
  const f=fixture(t); f.seed();
  const key=await f.create();
  f.db.beforeRun=(query)=>{if(query.includes("UPDATE chatbot_flow_effects SET state=?,updated_at=?"))throw Error("D1 lost before settlement");};
  await assert.rejects(advanceChatbotFlowRun(f.db,key,f.adapter,f.clock),/D1 lost/);
  assert.equal(f.calls.length,1);
  assert.equal(f.effects(key.siteId,key.runId)[0].state,"reserved");
  f.db.beforeRun=null;
  f.setTime(start+CHATBOT_FLOW_RUNTIME_LIMITS.leaseMs+1);
  assert.equal((await advanceChatbotFlowRun(f.db,key,f.adapter,f.clock)).reason,"RESERVED_EFFECT");
  f.setTime(start+CHATBOT_FLOW_RUNTIME_LIMITS.staleReservationMs+1);
  assert.equal((await advanceChatbotFlowRun(f.db,key,f.adapter,f.clock)).reason,"STALE_RESERVATION");
  assert.equal(f.effects(key.siteId,key.runId)[0].state,"uncertain");
  assert.equal(f.calls.length,1);
});

test("ambiguous reservation commit never invokes provider", async t => {
  const f=fixture(t); f.seed();
  const key=await f.create();
  f.db.afterRun=(query)=>{if(query.includes("INSERT INTO chatbot_flow_effects"))throw Error("response lost after commit");};
  await assert.rejects(advanceChatbotFlowRun(f.db,key,f.adapter,f.clock),/response lost/);
  assert.equal(f.effects(key.siteId,key.runId)[0].state,"reserved");
  assert.equal(f.calls.length,0);
  f.db.afterRun=null;
  f.setTime(start+CHATBOT_FLOW_RUNTIME_LIMITS.staleReservationMs+1);
  assert.equal((await advanceChatbotFlowRun(f.db,key,f.adapter,f.clock)).reason,"STALE_RESERVATION");
  assert.equal(f.calls.length,0);
});

test("shared provider cooldown blocks reservation; current site budgets do not block another tenant", async t => {
  const f=fixture(t); f.seed(); f.seed("site-b","200","201");
  const key=await f.create(), other=await f.create(event({siteId:"site-b",channelId:"200"}));
  f.sql.prepare("INSERT INTO chatbot_rate_limits(site_id,until_at) VALUES(?,?)").run("site-a",start+30000);
  assert.equal((await advanceChatbotFlowRun(f.db,key,f.adapter,f.clock)).reason,"ACTION_NOT_RESERVED");
  assert.equal(f.effects(key.siteId,key.runId).length,0);
  assert.equal((await advanceChatbotFlowRun(f.db,other,f.adapter,f.clock)).reason,"SUCCEEDED");
  assert.equal(f.calls.length,1);
  f.setTime(start+60000);
  assert.equal((await advanceChatbotFlowRun(f.db,key,f.adapter,f.clock)).reason,"SUCCEEDED");
  assert.equal(f.calls.length,2);
});

test("bounded per-site daily run budget, bounded scheduler, and retention preserve recent dedupe records", async t => {
  const f=fixture(t); f.seed(); f.seed("site-b","200","201");
  const run=await f.create();
  const count=CHATBOT_FLOW_RUNTIME_LIMITS.runsPerSiteDay;
  for(let n=1;n<count;n++) assert.equal((await createChatbotFlowRun(f.db,event({occurrenceId:"ev-"+n}),f.clock())).status,"created");
  assert.equal((await createChatbotFlowRun(f.db,event({occurrenceId:"over-budget"}),f.clock())).reason,"RUN_NOT_RESERVED");
  assert.equal((await createChatbotFlowRun(f.db,event({siteId:"site-b",channelId:"200"}),f.clock())).status,"created");
  assert.deepEqual(await listDueChatbotFlowRuns(f.db,f.clock(),21),[]);
  assert.equal((await listDueChatbotFlowRuns(f.db,f.clock(),20)).length,20);
  assert.equal(await purgeExpiredChatbotFlowRuns(f.db,f.clock()),0);
  f.setTime(start+86400000);
  assert.equal((await advanceChatbotFlowRun(f.db,run,f.adapter,f.clock)).status,"expired");
  assert.equal(f.calls.length,0);
  assert.equal(await purgeExpiredChatbotFlowRuns(f.db,f.clock()),0);
  f.setTime(start+86400000+CHATBOT_FLOW_RUNTIME_LIMITS.retainedMs+1);
  assert.equal(await purgeExpiredChatbotFlowRuns(f.db,f.clock()),1);
  assert.equal(f.lookup(run.siteId,run.runId),undefined);
});

test("minute action budget is atomically consumed by reservations including uncertain attempts", async t => {
  const f=fixture(t); f.seed();
  const limit=CHATBOT_FLOW_RUNTIME_LIMITS.actionsPerSiteMinute;
  for(let n=0;n<limit;n++) {
    const key=await f.create(event({occurrenceId:"action-"+n}));
    const uncertain=n===0?{...f.adapter,dispatch:async()=>"uncertain"}:f.adapter;
    const result=await advanceChatbotFlowRun(f.db,key,uncertain,f.clock);
    assert.ok(["SUCCEEDED","UNCERTAIN_EFFECT"].includes(result.reason));
  }
  const last=await f.create(event({occurrenceId:"over-action"}));
  assert.equal((await advanceChatbotFlowRun(f.db,last,f.adapter,f.clock)).reason,"ACTION_NOT_RESERVED");
  assert.equal(f.effects(last.siteId,last.runId).length,0);
  f.setTime(start+60000);
  assert.equal((await advanceChatbotFlowRun(f.db,last,f.adapter,f.clock)).reason,"ACTION_NOT_RESERVED"); // inclusive cutoff
  f.setTime(start+120000);
  assert.equal((await advanceChatbotFlowRun(f.db,last,f.adapter,f.clock)).reason,"SUCCEEDED");
});

test("a fresh capability revoke after reservation never calls the dispatch adapter", async t => {
  const f=fixture(t); f.seed();
  const key=await f.create();
  let reads=0;
  const revoked={...f.adapter,capabilities:async()=>++reads===1?["twitch.chat.send"]:[]};
  const result=await advanceChatbotFlowRun(f.db,key,revoked,f.clock);
  assert.equal(result.reason,"FAILED");
  assert.equal(f.calls.length,0);
  assert.equal(f.effects(key.siteId,key.runId)[0].state,"failed");
  assert.equal((await advanceChatbotFlowRun(f.db,key,f.adapter,f.clock)).status,"complete");
  assert.equal(f.calls.length,0);
});
