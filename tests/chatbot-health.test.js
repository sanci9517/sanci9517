import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { readChatbotHealth, readManagedChatbotHealth, readManagedChatbotHealthSnapshot, CHATBOT_HEALTH_LIMITS } from "../src/core/chatbot-health.ts";
const site="site-default",other="other",now=Date.parse("2026-12-06T12:00:00Z"),day=86400000;
const sentinel="PRIVATE_TEST_SENTINEL_NOT_A_REAL_SECRET";
const states=["queued","leased","processing","done","suppressed","cancelled","uncertain","expired"];
const scope=["user:read:chat","user:write:chat","user:bot"];
const schema=name=>readFileSync(new URL(`../scripts/pending/${name}.sql`,import.meta.url),"utf8");
function fixture(t,optional=true){
 const db=new DatabaseSync(":memory:");db.exec(`CREATE TABLE sites(id TEXT PRIMARY KEY);INSERT INTO sites VALUES('${site}'),('${other}');
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE,broadcaster_id TEXT,status TEXT,scopes_json TEXT,last_validated_at TEXT,access_token_expires_at TEXT);`);
 for(const name of ["0043_chatbot_foundation","0044_chatbot_automation",...(optional?["0046_chatbot_provider_events","0050_chatbot_chat_inbox","0051_chatbot_provider_redemptions","0053_chatbot_provider_aggregates"]:[])])db.exec(schema(name));
 t.after(()=>db.close());const queries=[];const env={TWITCH_CLIENT_ID:sentinel,TWITCH_CLIENT_SECRET:sentinel,TWITCH_TOKEN_ENCRYPTION_KEY:sentinel,TWITCH_CHATBOT_EVENTSUB_SECRET:sentinel,DB:{prepare(sql){assert.match(sql,/^\s*SELECT\b/);assert.doesNotMatch(sql,/sealed_text|sealed_iv|access_token_ciphertext|refresh_token_ciphertext|SELECT\s+\*/i);queries.push(sql);let params=[];return {bind(...args){params=args;assert.ok(params.includes(site)||params.includes(other));return this;},async first(){return db.prepare(sql).get(...params)??null;},async all(){return {results:db.prepare(sql).all(...params)};}};}}};
 return {db,env,queries};
}
function connected(db,s=site){
 const valid=new Date(now-1000).toISOString().replace("T"," ").slice(0,19),expires=new Date(now+7200000).toISOString();
 db.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?)").run(s+sentinel+"channel",s,s+sentinel+"broadcaster","connected",JSON.stringify(["channel:bot","moderator:read:followers",sentinel]),valid,expires);
 db.prepare(`INSERT INTO bot_connections(id,site_id,connected_by_user_id,channel_id,bot_user_id,bot_login,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status,last_validated_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(s+sentinel+"bot",s,sentinel,s+sentinel+"broadcaster",s+sentinel+"botuid",sentinel,sentinel,sentinel,sentinel,sentinel,JSON.stringify([...scope,sentinel]),expires,"connected",valid,valid);
 const draft=JSON.stringify({commands:[{enabled:true}],timers:[{enabled:true,activity:{}}],moderation:{mode:"dry-run",rules:[]},flows:[]});
 db.prepare("INSERT INTO chatbot_configs(site_id,draft_revision,draft_json,active_revision,active_json,paused,updated_at) VALUES(?,?,?,?,?,?,?)").run(s,2,draft,1,draft,0,now);
 db.prepare("INSERT INTO chatbot_subscriptions VALUES(?,?,?,?,?,?,?)").run(s,s+sentinel+"sub",s+sentinel+"broadcaster",s+sentinel+"botuid","https://callback.invalid/"+sentinel,"enabled",now-1000);
}
function inbox(db,s,key,state,at,lease=now+1000){
 const pending=state==="queued"||state==="leased",leased=state==="leased"||state==="processing",terminal=!pending&&state!=="processing";
 db.prepare(`INSERT INTO chatbot_chat_inbox VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(s,key+sentinel,key+sentinel+"delivery",s+sentinel+"sub",sentinel,sentinel,sentinel,sentinel,sentinel,1,at,at+90000,state,leased?sentinel:null,leased?lease:null,terminal?at+100:null,pending?sentinel:null,pending?"abcdefghijklmnop":null);
}
test("read-only never-connected snapshot versus absent optional schema, no fabricated heartbeat or counts",async t=>{
 const {env,queries}=fixture(t);const h=await readChatbotHealth(env,site,now);
 assert.equal(h.readiness,"never_connected");assert.equal(h.ingress.state,"unknown");assert.equal(h.liveProviderCheck,false);assert.equal(h.inbox.available,true);assert.equal(h.inbox.accepted24h,0);assert.equal(h.inbox.lastAcceptedAtMs,null);assert.equal(h.ingress.lastVerifiedAcceptedAtMs,null);assert.equal(h.providerEvents.available,true);assert.deepEqual(h.connection.chatScopesMissing,scope);assert.equal(h.sends.counts24h.sent,0);assert.ok(queries.length<=16);assert.equal(h.managed.reason,"disabled");assert.equal(h.managed.liveProviderCheck,false);
 const noSchema=fixture(t,false);const missing=await readChatbotHealth(noSchema.env,site,now);
 assert.equal(missing.inbox.available,false);assert.equal(missing.inbox.counts24h,null);assert.equal(missing.ingress.verifiedChatAccepted24h,null);assert.equal(missing.providerEvents.available,false);assert.equal(missing.ingress.providerAccepted24h,null);assert.equal(missing.providerEvents.subscriptions[0].state,"unknown");
 assert.ok(!JSON.stringify(h).includes(sentinel));
});
test("connection readiness distinguishes quiet, paused, missing consent, stale grants and provider revocation",async t=>{
 const {db,env}=fixture(t);connected(db);const get=()=>readChatbotHealth(env,site,now);
 const fresh=await get();assert.equal(fresh.readiness,"ready_recorded");assert.equal(fresh.ingress.state,"quiet");assert.equal(fresh.connection.botValidatedAtMs,now-1000);assert.equal(fresh.connection.botValidationFresh,true);assert.equal(fresh.configuration.activeRevision,1);assert.equal(fresh.configuration.draftRevision,2);
 db.exec("UPDATE chatbot_configs SET paused=1");assert.equal((await get()).readiness,"paused");db.exec("UPDATE chatbot_configs SET paused=0");
 db.exec("UPDATE chatbot_subscriptions SET status='revoked'");assert.equal((await get()).readiness,"provider_revoked");db.exec("UPDATE chatbot_subscriptions SET status='enabled'");
 db.exec("UPDATE bot_connections SET scopes_json='[]'");assert.equal((await get()).readiness,"needs_consent");db.prepare("UPDATE bot_connections SET scopes_json=?").run(JSON.stringify(scope));
 db.exec("UPDATE site_twitch_connections SET scopes_json='[]'");assert.equal((await get()).readiness,"grant_unknown");db.exec("UPDATE site_twitch_connections SET scopes_json='[\"channel:bot\"]'");
 db.exec("UPDATE bot_connections SET last_validated_at='2000-01-01 00:00:00'");assert.equal((await get()).readiness,"grant_unknown");db.prepare("UPDATE bot_connections SET last_validated_at=?").run(new Date(now-1000).toISOString());
 db.exec("UPDATE chatbot_subscriptions SET broadcaster_id='not-matching'");assert.equal((await get()).readiness,"binding_mismatch");db.prepare("UPDATE chatbot_subscriptions SET broadcaster_id=?,status='registering',updated_at=?").run(site+sentinel+"broadcaster",now-120001);assert.equal((await get()).readiness,"eventsub_unknown");
});
test("verified inbox counts and times are tenant-bound, privacy preserving and explicitly bounded",async t=>{
 const {db,env}=fixture(t);connected(db);connected(db,other);
 states.forEach((state,i)=>inbox(db,site,state,state,now-10000-i,i===2?now-1:now+1));
 inbox(db,site,"expired-pending","queued",now-91000);inbox(db,site,"past-day","done",now-day-1);inbox(db,site,"future","done",now+1);inbox(db,other,"outside","done",now-1);
 db.prepare("INSERT INTO chatbot_receipts VALUES(?,?,?,?,?)").run(site,sentinel,sentinel,sentinel,now-20000);
 db.prepare("INSERT INTO chatbot_activity VALUES(?,?,?,?,?)").run(site,sentinel,sentinel,sentinel,now-25000);
 db.prepare("INSERT INTO chatbot_moderation_events(site_id,message_id,delivery_id,revision,user_key,received_at,status,nonce) VALUES(?,?,?,?,?,?,?,?)").run(site,sentinel,sentinel,1,sentinel,now-30000,"dry_run",sentinel);
 db.prepare("INSERT INTO chatbot_provider_event_subscriptions VALUES(?,?,?,?,?,?,?,?,?,?)").run(site,"channel.follow",sentinel,site+sentinel+"channel",site+sentinel+"broadcaster",sentinel,sentinel,"enabled",now-40000,now-40000);
 db.prepare("INSERT INTO chatbot_provider_event_receipts VALUES(?,?,?,?,?,?,?,?,?,?)").run(site,sentinel,sentinel,sentinel,sentinel,"channel.follow",1,now-5000,now-4000,sentinel);
 const h=await readChatbotHealth(env,site,now);
 assert.equal(h.ingress.state,"observed_recent");assert.equal(h.ingress.lastObservedAtMs,now-4000);assert.equal(h.ingress.lastVerifiedAcceptedAtMs,now-10000);assert.equal(h.inbox.lastAcceptedAtMs,now-10000);assert.equal(h.inbox.accepted24h,9);assert.equal(h.inbox.minuteAccepted,8);assert.equal(h.inbox.expiredPending24h,1);assert.equal(h.inbox.interruptedProcessing24h,1);assert.equal(h.inbox.projectionTtlMs,90000);
 assert.deepEqual(h.inbox.counts24h,{queued:2,leased:1,processing:1,done:1,suppressed:1,cancelled:1,uncertain:1,expired:1});
 assert.equal(h.ingress.providerAccepted24h,1);assert.equal(h.ingress.commandReceipts24h,1);assert.equal(h.ingress.chatActivity24h,1);assert.equal(h.moderation.counts24h.dry_run,1);assert.equal(h.providerEvents.subscriptions.find(e=>e.type==="channel.follow").state,"enabled_recorded");assert.ok(!JSON.stringify(h).includes(sentinel));
 const h2=await readChatbotHealth(env,other,now);assert.equal(h2.inbox.accepted24h,1);assert.equal(h2.providerEvents.supported,false);assert.equal(h2.privateTimeline,null);assert.equal(h2.ingress.providerAccepted24h,null);assert.equal(h2.ingress.lastVerifiedAcceptedAtMs,now-1);
 // Beyond configured cap (e.g. migrated/corrupt historical rows), the read
 // is a bounded sample, with a saturation flag rather than an exact total.
 for(let k=0;k<CHATBOT_HEALTH_LIMITS.inboxDay+20;k++)inbox(db,site,"cap"+k,"done",now-20000);
 const bounded=await readChatbotHealth(env,site,now);assert.equal(bounded.inbox.accepted24h,CHATBOT_HEALTH_LIMITS.inboxDay+1);assert.equal(bounded.inbox.saturated,true);assert.equal(bounded.inbox.budgetExhausted,true);assert.equal(bounded.readiness,"throttled");
});
test("send reservation and confirmed completion times stay distinct, uncertain actions cannot be mistaken for success",async t=>{
 const {db,env}=fixture(t);connected(db);connected(db,other);
 const insert=db.prepare("INSERT INTO chatbot_outbox VALUES(?,?,?,?,?,?,?)");
 [["sent",now-20000],["dropped",now-10000],["reserved",now-1800001],["uncertain",now-30000],["rate_limited",now-1000]].forEach(([status,at],i)=>insert.run(site,sentinel+i,1,sentinel,sentinel,at,status));insert.run(other,sentinel,1,sentinel,sentinel,now-1,"sent");
 db.prepare("INSERT INTO chatbot_rate_limits VALUES(?,?)").run(site,now+120000);
 db.prepare("INSERT INTO chatbot_timer_state(site_id,timer_id,revision,last_success_at) VALUES(?,?,?,?)").run(site,sentinel,1,now-15000);
 db.prepare(`INSERT INTO chatbot_flow_runs(site_id,run_id,flow_id,revision,channel_id,bot_user_id,occurrence_id,trigger_json,flow_json,variables_json,occurred_at,created_at,expires_at,next_at,status) VALUES(?,?,?,1,?,?,?,'{}','{}','{}',?,?,?,?,'active')`).run(site,sentinel,sentinel,sentinel,sentinel,sentinel,now-100000,now-100000,now+100000,now);
 const effect=db.prepare("INSERT INTO chatbot_flow_effects VALUES(?,?,?,?,?,?,?,?,?,?,?)");
 effect.run(site,sentinel,"sent",sentinel+"sent","action","twitch.chat.send","succeeded",now-10000,now-10000,now-9000,null);
 effect.run(site,sentinel,"overlay",sentinel+"overlay","action","overlay.emit","succeeded",now-8000,now-8000,now-7000,null);
 effect.run(site,sentinel,"uncertain",sentinel+"unknown","action","twitch.chat.send","uncertain",now-1000,now-1000,now-500,null);
 const h=await readChatbotHealth(env,site,now);assert.equal(h.readiness,"throttled");assert.equal(h.sends.lastReservationAtMs,now-1000);assert.equal(h.sends.lastConfirmedSendReservationAtMs,now-20000);assert.equal(h.sends.lastTimerConfirmedAtMs,now-15000);assert.equal(h.sends.lastFlowConfirmedAtMs,now-9000);assert.equal(h.sends.rateLimitedUntilMs,now+120000);assert.equal(h.sends.dayReservations,5);assert.equal(h.sends.minuteReservations,4);assert.equal(h.sends.staleReservations24h,1);assert.equal(h.sends.counts24h.uncertain,1);assert.equal(h.flowUncertainty.uncertain24h,1);assert.ok(!JSON.stringify(h).includes(sentinel));
});

test("managed setup projection makes no DB reads for closed tenant or managed gates",async()=>{
 const DB={prepare(){assert.fail("closed managed diagnostics gate must not read storage");}};
 const result=await readManagedChatbotHealth({DB},site,now);
 assert.deepEqual(result,{source:"stored_managed_setup",liveProviderCheck:false,reason:"disabled",grantCode:null,registration:null,release:null});
 assert.deepEqual(await readManagedChatbotHealth({DB,TWITCH_MANAGED_BOT_ENABLED:"enabled"},other,now),result);
 assert.equal((await readManagedChatbotHealth({DB,TWITCH_MANAGED_BOT_ENABLED:"enabled"},site,now)).reason,"registration_disabled");
});


test("private retained activity timeline is bounded, ordered and redacted across colliding tenant IDs",async t=>{
 const {db,env,queries}=fixture(t);connected(db);connected(db,other);
 const out=db.prepare("INSERT INTO chatbot_outbox VALUES(?,?,?,?,?,?,?)");
 for(let i=0;i<24;i++)out.run(site,"collide"+i,1,sentinel,sentinel,now-i-100,"sent");
 out.run(other,"collide0",1,sentinel,sentinel,now-1,"uncertain");
 inbox(db,site,"same","done",now-80);inbox(db,other,"same","uncertain",now-1);
 // terminal timestamps must not be in the future
 db.exec("UPDATE chatbot_chat_inbox SET finalized_at_ms=accepted_at_ms");
 db.prepare("INSERT INTO chatbot_provider_event_receipts VALUES(?,?,?,?,?,?,?,?,?,?)").run(site,sentinel,sentinel,sentinel,sentinel,"channel.follow",1,now-80,now-70,sentinel);
 db.prepare(`INSERT INTO chatbot_flow_runs(site_id,run_id,flow_id,revision,channel_id,bot_user_id,occurrence_id,trigger_json,flow_json,variables_json,occurred_at,created_at,expires_at,next_at,status) VALUES(?,?,?,1,?,?,?,'{}','{}','{}',?,?,?,?,'active')`).run(site,sentinel,sentinel,sentinel,sentinel,sentinel,now-10000,now-10000,now+1000,now);
 db.prepare("INSERT INTO chatbot_flow_effects VALUES(?,?,?,?,?,?,?,?,?,?,?)").run(site,sentinel,"x",sentinel,"action","twitch.shoutout","uncertain",now-90,now-90,now-85,null);
 const h=await readChatbotHealth(env,site,now),d=h.privateTimeline;
 assert.equal(d.source,"stored_private_activity_timeline");assert.equal(d.historyCorrelated,false);assert.equal(d.liveProviderCheck,false);assert.equal(d.code,"ready");assert.equal(d.limited,true);assert.equal(d.events.length,20);
 assert.equal(d.events[0].kind,"provider");assert.equal(d.events[0].detail,"channel.follow");assert.equal(d.events[1].kind,"inbox");assert.deepEqual(d.events[2],{kind:"flow",code:"uncertain",atMs:now-90,finalizedAtMs:now-85,revision:null,detail:"twitch.shoutout"});assert.ok(d.events.slice(3).every(e=>e.kind==="send"&&e.code==="sent"));
 assert.ok(d.events.every((e,i)=>!i||d.events[i-1].atMs>=e.atMs));assert.doesNotMatch(JSON.stringify(d),/PRIVATE_TEST_SENTINEL|collide|user_id|message_id/);
 assert.equal(queries.filter(q=>q.includes("INDEXED BY")&&q.includes("LIMIT 21")).length,4);
 // No private history on the secondary tenant route snapshot, even for an
 // orphan row whose logical IDs collide with the first site.
 const before=queries.length,secondary=await readManagedChatbotHealthSnapshot(env,other,now);
 assert.deepEqual(Object.keys(secondary).sort(),["liveProviderCheck","managed","managedTimeline","sampledAtMs","source"]);assert.equal(queries.length,before);
 const partial=fixture(t,false);const missing=(await readChatbotHealth(partial.env,site,now)).privateTimeline;
 assert.equal(missing.code,"partial");assert.deepEqual(missing.available,["send","flow"]);assert.deepEqual(missing.events,[]);
 db.prepare("INSERT INTO chatbot_provider_event_receipts VALUES(?,?,?,?,?,?,?,?,?,?)").run(site,"bad"+sentinel,sentinel,sentinel,sentinel,sentinel,1,now-1,now-1,sentinel);
 const malformed=(await readChatbotHealth(env,site,now)).privateTimeline;
 assert.equal(malformed.code,"partial");assert.ok(!malformed.available.includes("provider"));assert.doesNotMatch(JSON.stringify(malformed),/PRIVATE_TEST_SENTINEL/);
});

test("ad break health reports absent schema unknown, exact observed subscription after independent candidate apply",async t=>{
 const {db,env}=fixture(t);connected(db);connected(db,other);
 const kind="channel.ad_break.begin";
 let state=(await readChatbotHealth(env,site,now)).providerEvents.subscriptions.find(e=>e.type===kind);
 assert.equal(state.state,"unknown");
 db.exec(schema("0084_chatbot_provider_ad_break"));
 for(const s of [site,other])db.prepare("INSERT INTO chatbot_provider_ad_subscriptions VALUES(?,?,?,?,?,?,?,?,?,?)").run(s,kind,s+"-sub",s+sentinel+"channel",s+sentinel+"broadcaster",sentinel,sentinel,"enabled",now-40000,now-40000);
 db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?").run(JSON.stringify(["channel:read:ads"]),site);
 const h=await readChatbotHealth(env,site,now);
 state=h.providerEvents.subscriptions.find(e=>e.type===kind);
 assert.equal(state.state,"enabled_recorded");assert.equal(state.scopeRecorded,true);assert.ok(!JSON.stringify(h).includes(sentinel));
 const peer=await readChatbotHealth(env,other,now);assert.equal(peer.providerEvents.supported,false);
});

test("shoutout schema status independent of absent ad and Power-up schema, stored grant alternative displayed",async t=>{
 const {db,env}=fixture(t);connected(db);connected(db,other);
 const kind="channel.shoutout.receive";
 let h=await readChatbotHealth(env,site,now);assert.equal(h.providerEvents.subscriptions.find(e=>e.type===kind).state,"unknown");
 db.exec(schema("0085_chatbot_provider_shoutouts"));
 for(const s of [site,other])db.prepare("INSERT INTO chatbot_provider_shoutout_subscriptions VALUES(?,?,?,?,?,?,?,?,?,?)").run(s,kind,s+"-sub",s+sentinel+"channel",s+sentinel+"broadcaster",sentinel,sentinel,"enabled",now-40000,now-40000);
 db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?").run(JSON.stringify(["moderator:manage:shoutouts"]),site);
 h=await readChatbotHealth(env,site,now);
 const state=h.providerEvents.subscriptions.find(e=>e.type===kind);
 assert.equal(state.state,"enabled_recorded");assert.equal(state.scopeRecorded,true);
 assert.equal(h.providerEvents.subscriptions.find(e=>e.type==="channel.ad_break.begin").state,"unknown");assert.ok(!JSON.stringify(h).includes(sentinel));
});

test("Hype progress schema state remains independent and retains the private read query bound",async t=>{
 const {db,env}=fixture(t);connected(db);connected(db,other);
 const kind="channel.hype_train.progress";
 let h=await readChatbotHealth(env,site,now);assert.equal(h.providerEvents.subscriptions.find(e=>e.type===kind).state,"unknown");
 db.exec(schema("0086_chatbot_provider_hype_progress"));
 db.prepare("INSERT INTO chatbot_provider_hype_progress_subscriptions VALUES(?,?,?,?,?,?,?,?,?,?)").run(site,kind,site+"-sub",site+sentinel+"channel",site+sentinel+"broadcaster",sentinel,sentinel,"enabled",now-40000,now-40000);
 db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?").run(JSON.stringify(["channel:read:hype_train"]),site);
 h=await readChatbotHealth(env,site,now);const state=h.providerEvents.subscriptions.find(e=>e.type===kind);
 assert.equal(state.state,"enabled_recorded");assert.equal(state.scopeRecorded,true);
 assert.equal(h.providerEvents.subscriptions.find(e=>e.type==="channel.shoutout.create").state,"unknown");assert.ok(!JSON.stringify(h).includes(sentinel));
});

test("Creator Goal schema health remains independent from absent Hype and Shoutout schemas",async t=>{
 const {db,env}=fixture(t);connected(db);connected(db,other);
 const kind="channel.goal.progress";
 let h=await readChatbotHealth(env,site,now);assert.equal(h.providerEvents.subscriptions.find(e=>e.type===kind).state,"unknown");
 db.exec(schema("0087_chatbot_provider_goals"));
 db.prepare("INSERT INTO chatbot_provider_goal_subscriptions VALUES(?,?,?,?,?,?,?,?,?,?)").run(site,kind,site+"-sub",site+sentinel+"channel",site+sentinel+"broadcaster",sentinel,sentinel,"enabled",now-40000,now-40000);
 db.prepare("UPDATE site_twitch_connections SET scopes_json=? WHERE site_id=?").run(JSON.stringify(["channel:read:goals"]),site);
 h=await readChatbotHealth(env,site,now);const state=h.providerEvents.subscriptions.find(e=>e.type===kind);
 assert.equal(state.state,"enabled_recorded");assert.equal(state.scopeRecorded,true);
 assert.equal(h.providerEvents.subscriptions.find(e=>e.type==="channel.hype_train.progress").state,"unknown");assert.ok(!JSON.stringify(h).includes(sentinel));
});
