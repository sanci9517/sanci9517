import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import {
  createChatbotOverlayToken, hashChatbotOverlayToken, createChatbotOverlayEvent, projectChatbotOverlayEvents, readChatbotOverlay,
  DEFAULT_CHATBOT_OVERLAY_SETTINGS, normalizeChatbotOverlaySettings, readChatbotOverlaySettings, writeChatbotOverlaySettings,
  normalizeChatbotOverlayDetails, chatbotOverlayDetailsStatement
} from "../src/core/chatbot-overlay.ts";

const NOW = Math.floor(Date.parse("2026-12-06T15:00:00Z") / 60000) * 60000;
const SITE = "site-alpha", OVERLAY = "stream-overlay";
function fixture(t) {
  const sql = new DatabaseSync(":memory:"); t.after(() => sql.close());
  sql.exec(`
    PRAGMA foreign_keys=ON;
    CREATE TABLE chatbot_overlay_tokens(
      site_id TEXT NOT NULL, overlay_id TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE,
      enabled INTEGER NOT NULL DEFAULT 0, expires_at_ms INTEGER NOT NULL, revoked_at_ms INTEGER,
      rate_window_start_ms INTEGER NOT NULL DEFAULT 0, rate_count INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY(site_id,overlay_id)
    );
    CREATE TABLE chatbot_overlay_events(
      site_id TEXT NOT NULL, overlay_id TEXT NOT NULL, event_id TEXT NOT NULL,
      kind TEXT NOT NULL, occurred_at_ms INTEGER NOT NULL, expires_at_ms INTEGER NOT NULL,
      PRIMARY KEY(site_id,overlay_id,event_id),
      FOREIGN KEY(site_id,overlay_id) REFERENCES chatbot_overlay_tokens(site_id,overlay_id) ON DELETE CASCADE
    );
    CREATE INDEX overlay_event_lookup ON chatbot_overlay_events(site_id,overlay_id,occurred_at_ms,event_id);
  `);
  const migration = readFileSync(new URL("../scripts/pending/0049_chatbot_overlay_alerts.sql", import.meta.url), "utf8");
  sql.exec(migration); sql.exec(migration);
  const db = { prepare(query) {
    const statement = sql.prepare(query); let params = [];
    return {
      bind(...values) { params = values; return this; },
      async run() { return { success: true, meta: { changes: Number(statement.run(...params).changes) } }; },
      async all() { return { success: true, results: statement.all(...params) }; },
      async first() { return statement.get(...params) ?? null; }
    };
  } };
  const provision = async (site = SITE, overlay = OVERLAY) => {
    const result = await createChatbotOverlayToken(NOW);
    sql.prepare("INSERT INTO chatbot_overlay_tokens(site_id,overlay_id,token_hash,expires_at_ms) VALUES(?,?,?,?)").run(site, overlay, result.tokenHash, result.expiresAtMs);
    return result;
  };
  const enable = (site = SITE, overlay = OVERLAY) => sql.prepare("UPDATE chatbot_overlay_tokens SET enabled=1 WHERE site_id=? AND overlay_id=?").run(site, overlay);
  const event = (kind = "sub", time = NOW, ttl = 30000, site = SITE, overlay = OVERLAY) => {
    const row = createChatbotOverlayEvent(kind, time, ttl);
    sql.prepare("INSERT INTO chatbot_overlay_events VALUES(?,?,?,?,?,?)").run(site, overlay, row.id, row.kind, row.occurredAtMs, row.expiresAtMs);
    return row;
  };
  return { sql, db, provision, enable, event };
}
function request(token, method = "GET", suffix = "", authOverride) {
  return new Request("https://example.test/overlay/site-alpha/stream-overlay" + suffix, {
    method, headers: authOverride === undefined ? token ? { Authorization: "Bearer " + token } : {} : authOverride
  });
}
const read = (db, token, site = SITE, overlay = OVERLAY, now = NOW) => readChatbotOverlay(request(token), db, site, overlay, now);

test("generates independent 256-bit token, persistable hash, bounded expiration and local event IDs", async () => {
  const first = await createChatbotOverlayToken(NOW);
  const second = await createChatbotOverlayToken(NOW);
  assert.match(first.token, /^cbov1_[0-9a-f]{64}$/);
  assert.notEqual(first.token, second.token);
  assert.notEqual(first.token, first.tokenHash);
  assert.equal(first.tokenHash, createHash("sha256").update(first.token).digest("hex"));
  assert.equal(await hashChatbotOverlayToken(first.token), first.tokenHash);
  assert.equal(await hashChatbotOverlayToken(first.token + "x"), null);
  assert.equal(await hashChatbotOverlayToken("guess"), null);
  assert.equal(first.expiresAtMs - NOW, 30 * 86400000);
  await assert.rejects(createChatbotOverlayToken(NOW, 90 * 86400000 + 1), /INVALID_TTL/);
  const event = createChatbotOverlayEvent("follow", NOW);
  assert.match(event.id, /^[0-9a-f-]{36}$/);
  assert.notEqual(event.id, createChatbotOverlayEvent("follow", NOW).id);
  assert.deepEqual(Object.keys(event), ["id", "kind", "occurredAtMs", "expiresAtMs"]);
  assert.equal(createChatbotOverlayEvent("untrusted-kind", NOW), null);
  assert.equal(createChatbotOverlayEvent("custom", NOW, 300001), null);
});
test("projection filters tenants, provider IDs, unsupported event types, expired/future rows, duplicates and extra fields", () => {
  const event = createChatbotOverlayEvent("follow", NOW - 1000);
  const row = { site_id: SITE, overlay_id: OVERLAY, event_id: event.id, kind: event.kind,
    occurred_at_ms: event.occurredAtMs, expires_at_ms: event.expiresAtMs,
    twitch_user_id: "7654321", message: "private-message", display_name: "private-name", token_hash: "private-hash" };
  const rows = [
    null, { ...row, site_id: "site-other" }, { ...row, overlay_id: "other" },
    { ...row, event_id: "7654321" }, { ...row, kind: "<script>" },
    { ...row, expires_at_ms: NOW }, { ...row, occurred_at_ms: NOW + 1000 },
    { ...row, expires_at_ms: NOW + 300001 }, row, row
  ];
  assert.deepEqual(projectChatbotOverlayEvents(rows, SITE, OVERLAY, NOW), [event]);
  assert.doesNotMatch(JSON.stringify(projectChatbotOverlayEvents(rows, SITE, OVERLAY, NOW)), /private-|7654321|site-alpha|stream-overlay/);
});
test("fresh token disabled by default; valid token reads only its event scope; credentials absent from query and output", async t => {
  const { db, sql, provision, enable, event } = fixture(t);
  const { token, tokenHash } = await provision();
  const other = await provision("site-other");
  const secondOverlay = await provision(SITE, "other");
  assert.equal((await read(db, token)).status, 404);
  enable(); enable("site-other"); enable(SITE, "other");
  const expected = event("sub", NOW - 10);
  event("follow", NOW, 30000, "site-other"); event("milestone", NOW, 30000, SITE, "other");
  event("cheer", NOW - 300000, 30000); event("sub", NOW + 1000);
  const result = await read(db, token);
  assert.equal(result.status, 200);
  assert.match(result.headers.get("Cache-Control"), /no-store/);
  assert.equal(result.headers.get("CDN-Cache-Control"), "no-store");
  assert.equal(result.headers.get("Referrer-Policy"), "no-referrer");
  assert.equal(result.headers.get("Access-Control-Allow-Origin"), null);
  const payload = await result.text();
  assert.deepEqual(JSON.parse(payload), { ok: true, events: [expected], pollAfterMs: 2000, settings: DEFAULT_CHATBOT_OVERLAY_SETTINGS });
  for (const secret of [token, tokenHash, other.token, secondOverlay.token, SITE, OVERLAY]) assert.equal(payload.includes(secret), false);
  assert.equal((await read(db, token, "site-other")).status, 404);
  assert.equal((await read(db, token, SITE, "other")).status, 404);
  assert.equal((await read(db, other.token)).status, 404);
  assert.equal((await readChatbotOverlay(request(undefined, "GET", "?token=" + token), db, SITE, OVERLAY, NOW)).status, 404);
  assert.equal((await readChatbotOverlay(request(token, "GET", "?token=" + token), db, SITE, OVERLAY, NOW)).status, 404);
  assert.equal((await readChatbotOverlay(request(token, "POST"), db, SITE, OVERLAY, NOW)).status, 405);
  const stored = sql.prepare("SELECT * FROM chatbot_overlay_tokens WHERE site_id=? AND overlay_id=?").get(SITE, OVERLAY);
  assert.equal(stored.token_hash, tokenHash);
  assert.doesNotMatch(JSON.stringify(stored), new RegExp(token));
});
test("disabled, expired, wrong and revoked tokens are indistinguishable and never return event content", async t => {
  const { db, sql, provision, enable, event } = fixture(t);
  const { token } = await provision();
  event();
  const missing = await read(db, null);
  const absentPayload = await missing.text();
  assert.equal(missing.status, 404);
  for (const trial of ["bad-token", (await createChatbotOverlayToken(NOW)).token, token]) {
    const result = await read(db, trial);
    assert.equal(result.status, 404);
    assert.equal(await result.text(), absentPayload);
  }
  enable();
  const expired = await read(db, token, SITE, OVERLAY, NOW + 30 * 86400000);
  assert.equal(expired.status, 404);
  assert.equal(await expired.text(), absentPayload);
  sql.prepare("UPDATE chatbot_overlay_tokens SET revoked_at_ms=? WHERE site_id=? AND overlay_id=?").run(NOW, SITE, OVERLAY);
  const revoked = await read(db, token);
  assert.equal(revoked.status, 404);
  assert.equal(await revoked.text(), absentPayload);
});
test("durably atomically limits concurrent reads, resets next window, returns latest twenty and stable chronological order", async t => {
  const { db, sql, provision, enable, event } = fixture(t);
  const { token } = await provision();
  enable();
  const events = Array.from({ length: 25 }, (_, i) => event("raid", NOW - 25 + i, 120000));
  const results = await Promise.all(Array.from({ length: 40 }, () => read(db, token)));
  const successful = results.filter(r => r.status === 200), limited = results.filter(r => r.status === 429);
  assert.equal(successful.length, 30);
  assert.equal(limited.length, 10);
  const data = await successful[0].json();
  assert.equal(data.events.length, 20);
  assert.deepEqual(data.events, events.slice(-20));
  assert.equal(limited[0].headers.get("Retry-After"), "60");
  const count = sql.prepare("SELECT rate_count FROM chatbot_overlay_tokens WHERE site_id=? AND overlay_id=?").get(SITE, OVERLAY);
  assert.equal(count.rate_count, 30);
  const next = await read(db, token, SITE, OVERLAY, NOW + 60000);
  assert.equal(next.status, 200);
});
test("valid empty overlay succeeds and failures are sanitized without logging credentials", async t => {
  const { db, provision, enable } = fixture(t);
  const { token } = await provision(); enable();
  assert.deepEqual(await (await read(db, token)).json(), { ok: true, events: [], pollAfterMs: 2000, settings: DEFAULT_CHATBOT_OVERLAY_SETTINGS });
  const result = await read({ prepare() { throw Error("database-failed " + token); } }, token);
  assert.equal(result.status, 503);
  assert.deepEqual(await result.json(), { ok: false, code: "OVERLAY_STORAGE_UNAVAILABLE" });
});

test("settings are opt-in, bounded, scoped, persist without credentials, and reject unknown fields", async t => {
  const { db, sql, provision, enable } = fixture(t);
  const { token } = await provision(); enable();
  const other = await provision("site-other"); enable("site-other");
  assert.deepEqual(await readChatbotOverlaySettings(db, SITE, OVERLAY), DEFAULT_CHATBOT_OVERLAY_SETTINGS);
  const config = { sound: "chime", tts: true, muted: false, volume: 20, durationMs: 3000, locale: "en-US" };
  assert.deepEqual(normalizeChatbotOverlaySettings(config), config);
  for (const raw of [null, [], {}, { ...config, tts: 1 }, { ...config, muted: "false" }, { ...config, sound: "https://evil.test/sound.mp3" }, { ...config, volume: 101 }, { ...config, volume: 1.5 }, { ...config, durationMs: 2999 }, { ...config, durationMs: 10001 }, { ...config, locale: "fr-FR" }, { ...config, url: "https://evil.test" }]) {
    assert.equal(normalizeChatbotOverlaySettings(raw), null);
    await assert.rejects(writeChatbotOverlaySettings(db, SITE, OVERLAY, raw, NOW), /CHATBOT_OVERLAY_INVALID_SETTINGS/);
  }
  assert.deepEqual(await writeChatbotOverlaySettings(db, SITE, OVERLAY, config, NOW), config);
  assert.deepEqual(await readChatbotOverlaySettings(db, SITE, OVERLAY), config);
  const data = await (await read(db, token)).json();
  assert.deepEqual(data.settings, config);
  assert.deepEqual((await (await read(db, other.token, "site-other")).json()).settings, DEFAULT_CHATBOT_OVERLAY_SETTINGS);
  assert.equal((await read(db, token, "site-other")).status, 404);
  assert.throws(() => sql.prepare("UPDATE chatbot_overlay_settings SET volume=101").run(), /CHECK constraint/);
  const stored = JSON.stringify(sql.prepare("SELECT * FROM chatbot_overlay_settings").all());
  assert.equal(stored.includes(token), false);
  assert.doesNotMatch(stored, /https:\/\//);
  await assert.rejects(writeChatbotOverlaySettings(db, "missing", OVERLAY, config, NOW), /FOREIGN KEY/);
});

test("typed details retain only vetted short text or a count; unsafe input cannot reach public projection", async t => {
  const { db, sql, provision, enable, event } = fixture(t);
  const { token } = await provision(); enable();
  const otherToken = await provision("site-other"); enable("site-other");
  const kind = "resub";
  const first = createChatbotOverlayEvent(kind, NOW - 100, 30000, { text: "  Nagyon köszönjük!  ", amount: 12 });
  assert.deepEqual(first.details, { text: "Nagyon köszönjük!", amount: 12 });
  assert.equal(createChatbotOverlayEvent("online", NOW, 30000).kind, "online");
  assert.equal(createChatbotOverlayEvent("offline", NOW, 30000).kind, "offline");
  for (const invalid of [{}, { text: "<img src=x onerror=alert(1)>" }, { text: "https://example.test" }, { text: "example.com" }, { text: "www.example.hu" }, { text: "@handle" }, { text: "a\u202Eb" }, { text: "abc\n" }, { text: "x".repeat(121) }, { text: "a", amount: -1 }, { amount: 1000000001 }, { amount: 1.5 }, { amount: "12" }, { rawChat: "private-message" }]) {
    assert.equal(normalizeChatbotOverlayDetails(invalid), null);
    assert.equal(createChatbotOverlayEvent("custom", NOW, 30000, invalid), null);
  }
  assert.deepEqual(normalizeChatbotOverlayDetails({ amount: 0 }), { amount: 0 });
  sql.prepare("INSERT INTO chatbot_overlay_events VALUES(?,?,?,?,?,?)").run(SITE, OVERLAY, first.id, first.kind, first.occurredAtMs, first.expiresAtMs);
  assert.equal((await chatbotOverlayDetailsStatement(db, SITE, OVERLAY, first).run()).meta.changes, 1);
  // A conditional producer that lost its gate writes no orphan detail.
  assert.equal((await chatbotOverlayDetailsStatement(db, "site-other", OVERLAY, first).run()).meta.changes, 0);
  const other = event("sub", NOW, 30000, "site-other");
  sql.prepare("INSERT INTO chatbot_overlay_event_details VALUES(?,?,?,?,?)").run("site-other", OVERLAY, other.id, "Other site private", 8);
  const bad = event("follow", NOW);
  sql.prepare("INSERT INTO chatbot_overlay_event_details VALUES(?,?,?,?,?)").run(SITE, OVERLAY, bad.id, "<script>alert(1)</script>", null);
  const payload = await (await read(db, token)).json();
  assert.deepEqual(payload.events, [first, bad]);
  assert.doesNotMatch(JSON.stringify(payload), /script|Other site private|site-alpha|site-other/);
  assert.deepEqual((await (await read(db, otherToken.token, "site-other")).json()).events, [{ ...other, details: { text: "Other site private", amount: 8 } }]);
  assert.equal(chatbotOverlayDetailsStatement(db, SITE, OVERLAY, bad), null);
  assert.throws(() => sql.prepare("INSERT INTO chatbot_overlay_event_details VALUES(?,?,?,?,?)").run(SITE, OVERLAY, other.id, "wrong scope", 1), /FOREIGN KEY/);
  sql.prepare("DELETE FROM chatbot_overlay_events WHERE site_id=? AND overlay_id=? AND event_id=?").run(SITE, OVERLAY, first.id);
  assert.equal(sql.prepare("SELECT count(*) AS n FROM chatbot_overlay_event_details WHERE event_id=?").get(first.id).n, 0);
});

test("community projection sampled only after authenticated overlay allowance, with privacy and bounded refresh",async t=>{
  const {db, provision, enable}=fixture(t);const {token}=await provision();enable();
  let calls=0;const community=async()=>{calls++;return {game:{state:"open",capacity:4,count:3,seatedCount:3,waitlistCount:0,availableSlots:1},giveaway:null};};
  const get=(credential)=>readChatbotOverlay(request(credential),db,SITE,OVERLAY,NOW,community);
  assert.equal((await get("bad")).status,404);assert.equal(calls,0);
  assert.equal((await (await get(token)).json()).community.game.availableSlots,1);
  for(let i=2;i<=10;i++)assert.equal(Object.hasOwn(await (await get(token)).json(),"community"),false);
  assert.equal(calls,1);assert.equal((await (await get(token)).json()).community.game.count,3);assert.equal(calls,2);
});

test('overlay inherits only its own published typed Brand Kit motion policy in the existing authorized event read',async t=>{
 const {db,sql,provision,enable,event}=fixture(t),other='site-other';
 sql.exec("CREATE TABLE site_scoped_settings(site_id TEXT,key TEXT CHECK(key='site'),value_json TEXT CHECK(json_valid(value_json)),PRIMARY KEY(site_id,key)); CREATE TABLE site_settings(key TEXT PRIMARY KEY,value_json TEXT)");
 const document=(site,published,draft='static')=>({schemaVersion:1,draft:{siteId:site,status:'draft',tokens:{motion:{policy:draft},private:'do-not-project'}},published:published===null?null:{siteId:site,status:'published',tokens:{motion:{policy:published},private:'do-not-project'}}});
 const put=(site,value)=>sql.prepare("INSERT INTO site_scoped_settings VALUES(?,'site',?) ON CONFLICT(site_id,key) DO UPDATE SET value_json=excluded.value_json").run(site,JSON.stringify({siteName:'private-site-name',presentation:value}));
 put(SITE,document(SITE,'subtle'));put(other,document(other,'system'));
 const a=await provision(SITE),b=await provision(other);enable(SITE);enable(other);
 const ownEvent=event('follow',NOW,30000,SITE),otherEvent=event('sub',NOW,30000,other);
 const get=(token,site=SITE,source='scoped')=>readChatbotOverlay(request(token),db,site,OVERLAY,NOW,undefined,source);
 let res=await get(a.token);assert.equal(res.status,200);let body=await res.json();assert.equal(body.motionPolicy,'subtle');assert.deepEqual(body.events,[ownEvent]);assert.deepEqual(body.settings,DEFAULT_CHATBOT_OVERLAY_SETTINGS);assert.doesNotMatch(JSON.stringify(body),/do-not-project|private-site-name|site-alpha|site-other/);
 res=await get(b.token,other);body=await res.json();assert.equal(body.motionPolicy,'system');assert.deepEqual(body.events,[otherEvent]);
 put(SITE,document(SITE,'static'));assert.equal((await(await get(a.token)).json()).motionPolicy,'static');
 put(SITE,document(SITE,'adaptive'));assert.equal((await(await get(a.token)).json()).motionPolicy,'adaptive');
 put(SITE,document(SITE,null));assert.equal((await(await get(a.token)).json()).motionPolicy,'system','draft choice is not public');
 put(SITE,document(other,'subtle'));assert.equal((await(await get(a.token)).json()).motionPolicy,'static','mismatched stored owner fails safe');
 put(SITE,document(SITE,'unsafe-value'));assert.equal((await(await get(a.token)).json()).motionPolicy,'static','invalid value fails safe');
 assert.equal((await get(a.token,other)).status,404);
 sql.prepare('UPDATE chatbot_overlay_tokens SET revoked_at_ms=? WHERE site_id=?').run(NOW,SITE);const denied=await get(a.token);assert.equal(denied.status,404);assert.deepEqual(await denied.json(),{ok:false,code:'OVERLAY_NOT_AVAILABLE'});
 const legacy=await provision('site-default');enable('site-default');sql.prepare("INSERT INTO site_settings VALUES('design-system',?)").run(JSON.stringify(document('site-default','subtle')));
 assert.equal((await(await get(legacy.token,'site-default','legacy')).json()).motionPolicy,'subtle');
 assert.equal(Object.hasOwn(await(await get(b.token,other,'legacy')).json(),'motionPolicy'),false,'legacy never projects another tenant');
});

test('OBS browser source uses the current module and stylesheet cache version and shared site policy',()=>{
 const html=readFileSync(new URL('../public/chatbot-overlay.html',import.meta.url),'utf8'),js=readFileSync(new URL('../public/chatbot-overlay.js',import.meta.url),'utf8');
 assert.match(html,/chatbot-overlay\.css\?v=12/);assert.match(html,/<script type="module" src="\/chatbot-overlay\.js\?v=20-test-receipt"/);assert.match(js,/site-motion-policy\.js\?v=20261225-overlay-motion-v2/);assert.match(js,/chatbot-overlay-labels\.js\?v=1/);
});

test("point-drop sampled projection is field constrained and rechecks token after callback",async t=>{
 const {db,sql,provision,enable}=fixture(t);const {token}=await provision();enable();let calls=0;
 const projection={command:"!ponteso",amount:3,maxClaims:10,claimed:2,audience:"viewer",remainingMs:10000};
 const get=(credential,callback=async()=>{calls++;return {...projection,title:"private",viewerId:"private"};})=>readChatbotOverlay(request(credential),db,SITE,OVERLAY,NOW,undefined,undefined,callback);
 assert.equal((await get("bad")).status,404);assert.equal(calls,0);
 assert.deepEqual((await (await get(token)).json()).pointDrop,projection);
 for(let i=2;i<=5;i++)assert.equal(Object.hasOwn(await (await get(token)).json(),"pointDrop"),false);
 assert.equal(calls,1);assert.deepEqual((await (await get(token)).json()).pointDrop,projection);assert.equal(calls,2);
 for(let i=7;i<=10;i++)await get(token);
 assert.equal((await (await get(token,async()=>({...projection,command:"<script>"}))).json()).pointDrop,null);
 for(let i=12;i<=15;i++)await get(token);
 const revoked=await get(token,async()=>{sql.prepare("UPDATE chatbot_overlay_tokens SET revoked_at_ms=? WHERE site_id=? AND overlay_id=?").run(NOW,SITE,OVERLAY);return projection;});
 assert.equal(revoked.status,404);assert.equal(Object.hasOwn(await revoked.json(),"pointDrop"),false);
});
test("subathon projection consumes only existing authenticated sampled overlay allowance and rechecks token before response",async t=>{
 const f=fixture(t),g=await f.provision();f.enable();let calls=0;
 const projection={version:1,state:"running",remainingMs:60000,clockVersion:2,expiresInMs:15000};
 const readWith=(raw,cb)=>readChatbotOverlay(request(raw),f.db,SITE,OVERLAY,NOW,undefined,undefined,undefined,undefined,undefined,undefined,undefined,false,undefined,cb);
 const cb=async()=>{calls++;return projection;};
 const denied=await readWith("bad",cb);assert.equal(denied.status,404);assert.equal(calls,0);
 for(let i=1;i<=30;i++){const r=await readWith(g.token,cb);assert.equal(r.status,200);const d=await r.json();if([1,6,11,16,21,26].includes(i))assert.deepEqual(d.subathon,projection);else assert.equal(Object.hasOwn(d,"subathon"),false);}
 assert.equal(calls,6);assert.equal((await readWith(g.token,cb)).status,429);assert.equal(calls,6);
 f.sql.prepare("UPDATE chatbot_overlay_tokens SET rate_count=0 WHERE site_id=? AND overlay_id=?").run(SITE,OVERLAY);
 const revoked=await readWith(g.token,async()=>{f.sql.prepare("UPDATE chatbot_overlay_tokens SET enabled=0 WHERE site_id=? AND overlay_id=?").run(SITE,OVERLAY);return projection;});
 assert.equal(revoked.status,404);assert.doesNotMatch(await revoked.text(),/remainingMs/);
});

test("managed test kind only projects with independent read gate, exact TTL and no details",()=>{
 const id="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",row={site_id:SITE,overlay_id:OVERLAY,event_id:id,kind:"managed-test",occurred_at_ms:NOW-10,expires_at_ms:NOW-10+60000,display_text:null,amount:null};
 assert.deepEqual(projectChatbotOverlayEvents([row],SITE,OVERLAY,NOW),[]);
 assert.deepEqual(projectChatbotOverlayEvents([row],SITE,OVERLAY,NOW,true),[{id,kind:"managed-test",occurredAtMs:NOW-10,expiresAtMs:NOW-10+60000}]);
 assert.deepEqual(projectChatbotOverlayEvents([{...row,display_text:"real"},{...row,amount:1},{...row,expires_at_ms:NOW+1000}],SITE,OVERLAY,NOW,true),[]);
 assert.equal(createChatbotOverlayEvent("managed-test",NOW),null);
});
