import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { acceptTwitchChatbotCommunityEvent, handleTwitchChatbotCommunityEvent, readChatbotCommunityOverlay } from "../src/core/chatbot-community.ts";
import { bindPrivateInboxExecutionScope } from "../src/core/chatbot-private-execution-fence.ts";
import { verifyTwitchChatbotEventSub } from "../src/core/twitch-chatbot-eventsub.ts";
import { insertRound, openRound, closeRound, fetchPublicState } from "../src/core/community-participation.ts";

const SITE = "site-default", CHANNEL = "400", BOT = "456", USER = "789";
const CALLBACK = "https://creator.test/api/integrations/twitch/chatbot/webhook";
const SECRET = "verified-community-secret";
const NOW = Date.parse("2026-12-06T12:34:56.789Z");
function setup(t) {
  const sql = new DatabaseSync(":memory:"); t.after(() => sql.close());
  sql.exec(`PRAGMA foreign_keys=ON; CREATE TABLE sites(id TEXT PRIMARY KEY);
    INSERT INTO sites VALUES ('site-default'),('other');
    CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT NOT NULL,broadcaster_id TEXT NOT NULL,status TEXT NOT NULL);
    INSERT INTO site_twitch_connections VALUES ('owner','site-default','400','connected'),('foreign','other','499','connected');`);
  for (const migration of ["0041_community_participation.sql", "0042_twitch_eventsub_delivery_log.sql", "0043_chatbot_foundation.sql", "0044_chatbot_automation.sql", "0047_community_chatbot.sql"])
    sql.exec(readFileSync(new URL(`../scripts/pending/${migration}`, import.meta.url), "utf8"));
  sql.exec(`INSERT INTO chatbot_configs(site_id,draft_revision,draft_json,active_revision,active_json,paused,updated_at)
      VALUES ('site-default',1,'{}',1,'{}',0,0);
    INSERT INTO chatbot_subscriptions VALUES ('site-default','sub-1','400','456','${CALLBACK}','enabled',0);
    INSERT INTO bot_connections(id,site_id,connected_by_user_id,channel_id,bot_user_id,bot_login,access_token_ciphertext,access_token_iv,
      refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status,updated_at)
      VALUES ('bot-conn','site-default','admin','400','456','bot','secret','iv','secret','iv','[]','2099-01-01','connected','2026-12-06');`);
  let beforeBatch,lane=Promise.resolve();
  const db = {
    prepare(query) {
      let args=[];const stmt=sql.prepare(query);
      return {bind(...values){args=values;return this;},async first(){return stmt.get(...args)??null;},async run(){return {meta:{changes:Number(stmt.run(...args).changes)},results:[]};},async all(){
        if(!stmt.columns().length)return this.run();
        return {results:stmt.all(...args),meta:{changes:/^(UPDATE|INSERT|DELETE)/i.test(query.trim())?Number(sql.prepare('SELECT changes() n').get().n):0}};
      }};
    },
    batch(statements){
      const task=lane.then(async()=>{
        if(beforeBatch){const hook=beforeBatch;beforeBatch=undefined;hook();} // simulate concurrent pause/revision change after precheck.
        sql.exec("BEGIN");try{const results=[];for(const stmt of statements)results.push(await stmt.all());sql.exec("COMMIT");return results;}
        catch(cause){sql.exec("ROLLBACK");throw cause;}
      });
      lane=task.catch(()=>{});return task;
    }
  };
  const env = { DB:db, TWITCH_CHATBOT_EVENTSUB_SECRET:SECRET, COMMUNITY_PARTICIPATION_ENABLED:"enabled", COMMUNITY_CHAT_INGRESS_READY:"enabled", COMMUNITY_TWITCH_BROADCASTER_ID:CHANNEL, COMMUNITY_GIVEAWAYS_ENABLED:"enabled" };
  return {sql,db,env,race:fn=>{beforeBatch=fn;}};
}
async function open(db, kind = "game", site=SITE, id=kind, rehearsal=false,options=undefined) {
  await insertRound(db,site,id,"admin",kind,rehearsal,kind,"rules",NOW+60000,NOW-1000,options);
  assert.equal(await openRound(db,site,id,NOW-500),true);
}
async function verified({ id="message-1", delivery="delivery-1", text="!kor", login="Canonical_Viewer", userId=USER, subscriptionId="sub-1", callback=CALLBACK, source=null, at=NOW,badges=["subscriber"] }={}) {
  const body=JSON.stringify({subscription:{id:subscriptionId,status:"enabled",type:"channel.chat.message",version:"1",condition:{broadcaster_user_id:CHANNEL,user_id:BOT},transport:{method:"webhook",callback}},
    event:{broadcaster_user_id:CHANNEL,chatter_user_id:userId,chatter_user_name:"Display Név",chatter_user_login:login,message_id:id,message:{text},badges:badges.map(set_id=>({set_id})),source_broadcaster_user_id:source}});
  const stamp=new Date(at).toISOString();
  const headers={"Twitch-Eventsub-Message-Id":delivery,"Twitch-Eventsub-Message-Timestamp":stamp,"Twitch-Eventsub-Message-Type":"notification","Twitch-Eventsub-Subscription-Type":"channel.chat.message","Twitch-Eventsub-Subscription-Version":"1","Twitch-Eventsub-Message-Signature":"sha256="+createHmac("sha256",SECRET).update(delivery+stamp+body).digest("hex")};
  return verifyTwitchChatbotEventSub(new Request(CALLBACK,{method:"POST",headers,body}),SECRET,NOW);
}
const apply=(env,event,site=SITE,now=NOW)=>acceptTwitchChatbotCommunityEvent(env,site,event,now);
function count(sql,table){return Number(sql.prepare(`SELECT count(*) n FROM ${table}`).get().n);}

test("signed canonical login joins existing live queue only; web projection and durable receipt become consistent",async t=>{
  const {db,env,sql}=setup(t);
  await open(db);await open(db,"game","other","other-game");await open(db,"game",SITE,"practice",true);
  const event=await verified({text:" !KOR "});
  assert.equal(await apply(env,event),true);
  const row=sql.prepare("SELECT round_id,participant_id,login,status FROM community_entries").get();
  assert.deepEqual({...row},{round_id:"game",participant_id:USER,login:"canonical_viewer",status:"waiting"});
  assert.equal((await fetchPublicState(db,SITE,"game",NOW)).count,1);
  assert.equal((await fetchPublicState(db,"other","game",NOW)).count,0);
  assert.equal(await apply(env,await verified({delivery:"delivery-duplicate"})),false);
  assert.equal(await apply(env,await verified({id:"unseen-message-reused-delivery",userId:"999"})),false);
  assert.equal(count(sql,"community_entries"),1);
  assert.equal(count(sql,"community_chat_receipts"),2);
  assert.equal(await apply(env,await verified({id:"leave",delivery:"leave-delivery",text:"!kilep",at:NOW+1}),SITE,NOW+1),true);
  assert.equal((await fetchPublicState(db,SITE,"game",NOW+1)).count,0);
  assert.equal(await closeRound(db,SITE,"game",NOW+2),true);
  assert.equal(await apply(env,await verified({id:"new-join",delivery:"closed-delivery",at:NOW+3}),SITE,NOW+3),false);
  assert.equal(count(sql,"community_entries"),1);
  await insertRound(db,SITE,"new-round","admin","game",false,"Next round","",NOW+60000,NOW+3);
  await openRound(db,SITE,"new-round",NOW+4);
  assert.equal(await apply(env,await verified({id:"late-old",delivery:"late-delivery",at:NOW+1}),SITE,NOW+5),false);
  assert.equal(await apply(env,await verified({id:"fresh-new",delivery:"fresh-delivery",at:NOW+5}),SITE,NOW+5),true);
  assert.equal(sql.prepare("SELECT count(*) n FROM community_entries WHERE round_id='new-round'").get().n,1);
});

test("disabled flags, foreign site/subscription/callback, unexpected role, synthetic or missing login cannot enter rounds",async t=>{
  const {db,env,sql}=setup(t);await open(db);await open(db,"giveaway");
  const event=await verified();
  for(const flags of [{COMMUNITY_PARTICIPATION_ENABLED:"disabled"},{COMMUNITY_CHAT_INGRESS_READY:"disabled"},{COMMUNITY_TWITCH_BROADCASTER_ID:"999"}])
    assert.equal(await apply({...env,...flags},event),false);
  assert.equal(await apply(env,event,"other"),false);
  assert.equal(await apply(env,{...event}),false); // private ingress brand rejects even identical shape.
  for(const overrides of [{text:"!kor argument"},{text:"!draw"},{login:null},{userId:BOT},{userId:CHANNEL},{source:"999"},{callback:"https://other.invalid/callback"},{subscriptionId:"foreign-sub"}])
    assert.equal(await apply(env,await verified(overrides)),false);
  await assert.rejects(verified({login:"invalid login!"}),/INVALID_MESSAGE/);
  assert.equal(await apply({...env,COMMUNITY_GIVEAWAYS_ENABLED:"disabled"},await verified({text:"!nyeremeny"})),false);
  assert.equal(count(sql,"community_entries"),0);
  assert.equal(count(sql,"community_chat_receipts"),0);
  assert.equal(await apply(env,await verified({id:"giveaway-entry",text:"!nyeremeny"})),true);
  assert.equal((await fetchPublicState(db,SITE,"giveaway",NOW)).count,1);
});

test("active revision, enabled subscription, valid bot and owner are rechecked atomically at side-effect time",async t=>{
  const {db,env,sql,race}=setup(t);await open(db);
  const event=await verified();
  for(const transition of [
    ["UPDATE chatbot_configs SET paused=1", "UPDATE chatbot_configs SET paused=0"],
    ["UPDATE chatbot_configs SET active_revision=2", "UPDATE chatbot_configs SET active_revision=1"],
    ["UPDATE chatbot_configs SET updated_at=1", "UPDATE chatbot_configs SET updated_at=0"],
    ["UPDATE chatbot_configs SET active_json='{} '", "UPDATE chatbot_configs SET active_json='{}'"],
    ["UPDATE chatbot_subscriptions SET updated_at=1", "UPDATE chatbot_subscriptions SET updated_at=0"],
    ["UPDATE bot_connections SET id='other-bot-conn'", "UPDATE bot_connections SET id='bot-conn'"],
    ["UPDATE site_twitch_connections SET id='other-owner' WHERE site_id='site-default'", "UPDATE site_twitch_connections SET id='owner' WHERE site_id='site-default'"],
    ["UPDATE chatbot_subscriptions SET status='revoked'", "UPDATE chatbot_subscriptions SET status='enabled'"],
    ["UPDATE chatbot_subscriptions SET callback='https://other.invalid/callback'", "UPDATE chatbot_subscriptions SET callback='"+CALLBACK+"'"],
    ["UPDATE bot_connections SET status='reauthorization_required'", "UPDATE bot_connections SET status='connected'"],
    ["UPDATE site_twitch_connections SET status='revoked' WHERE site_id='site-default'", "UPDATE site_twitch_connections SET status='connected' WHERE site_id='site-default'"]
  ]){
    race(()=>sql.exec(transition[0]));
    assert.equal(await apply(env,event),false);
    assert.equal(count(sql,"community_entries"),0);
    assert.equal(count(sql,"community_chat_receipts"),0);
    sql.exec(transition[1]);
  }
  assert.equal(await apply(env,event),true);
});

test("domain capacity cap does not overbook a full round or write a second participant",async t=>{
  const {db,env,sql}=setup(t);await open(db);
  const stmt=sql.prepare("INSERT INTO community_entries(round_id,participant_id,login,status,joined_at,event_at) VALUES ('game',?,?,'waiting',?,?)");
  sql.exec("BEGIN");for(let i=1000;i<1499;i++)stmt.run(String(i),`user_${i}`,NOW-200,NOW-200);sql.exec("COMMIT");
  assert.equal(await apply(env,await verified({id:"last-seat"})),true);
  assert.equal(await apply(env,await verified({id:"overflow",delivery:"overflow-delivery",userId:"888"})),false);
  assert.equal((await fetchPublicState(db,SITE,"game",NOW)).count,500);
  assert.equal(sql.prepare("SELECT count(*) n FROM community_entries WHERE participant_id='888'").get().n,0);
});

test("signed role restrictions and active revision apply without static broadcaster ID; legacy cannot bypass",async t=>{
 const {env,db,sql}=setup(t);await open(db,"game",SITE,"game",false,{capacity:2,required_role:"subscriber"});
 const dynamic={...env,COMMUNITY_TWITCH_BROADCASTER_ID:undefined};
 const incoming=await verified({badges:[]});
 assert.equal(await apply(dynamic,incoming),false);
 assert.equal(await acceptTwitchChatbotCommunityEvent(dynamic,SITE,await verified({id:"old-rev",delivery:"old-rev-id"}),NOW,2),false);
 assert.equal(await apply(dynamic,await verified({id:"founder",delivery:"founder-id",badges:["founder"]})),true);
 assert.equal(await apply(dynamic,await verified({id:"leave-role",delivery:"leave-role-id",text:"!kilep",at:NOW+1,badges:[]}),SITE,NOW+1),true);
 assert.equal((await fetchPublicState(db,SITE,"game",NOW+1)).count,0);
 assert.equal(await acceptTwitchChatbotCommunityEvent(dynamic,SITE,await verified({id:"sub",delivery:"sub-id",at:NOW+2}),NOW+2,1),true);
 assert.equal(count(sql,"community_entries"),1);
});

test("known signed offline transition pauses game joins until newer online, old epochs do not block and leave remains allowed",async t=>{
 const {db,env,sql}=setup(t);await open(db);
 const transition=(id,kind,at,site=SITE,channel=CHANNEL)=>sql.prepare(`INSERT INTO twitch_eventsub_events
  (site_id,message_id,event_type,broadcaster_id,occurred_at,received_at,expires_at,event_json)
  VALUES (?,?,?,?,?,?,?, '{}')`).run(site,id,kind,channel,new Date(at).toISOString(),new Date(at).toISOString(),NOW+60000);
 transition("old","stream.offline",NOW-1000);
 assert.equal(await apply(env,await verified()),true);
 transition("foreign-offline","stream.offline",NOW+1,"other",CHANNEL);
 assert.equal((await fetchPublicState(db,SITE,"game",NOW+1,CHANNEL)).state,"open");
 transition("offline","stream.offline",NOW+2);
 assert.equal((await fetchPublicState(db,SITE,"game",NOW+2,CHANNEL)).state,"paused");
 const blocked=await verified({id:"offline-join",delivery:"offline-join-id",userId:"999",at:NOW+3});
 assert.equal(await apply(env,blocked,SITE,NOW+3),false);
 assert.equal(await apply(env,await verified({id:"offline-leave",delivery:"offline-leave-id",text:"!kilep",at:NOW+4}),SITE,NOW+4),true);
 transition("online","stream.online",NOW+5);
 assert.equal((await fetchPublicState(db,SITE,"game",NOW+5,CHANNEL)).state,"open");
 assert.equal(await apply(env,blocked,SITE,NOW+5),false,"replay denied at offline time remains consumed");
 assert.equal(await apply(env,await verified({id:"delayed-offline",delivery:"delayed-offline-id",at:NOW+3}),SITE,NOW+5),false,"queued chat from offline time cannot join after newer stream.online");
 assert.equal(await apply(env,await verified({id:"online-join",delivery:"online-join-id",at:NOW+6}),SITE,NOW+6),true);
});

function replyFixture(env){
 const messages=[],auths=[];
 let clock=NOW,authorizeHook,outcome={status:"sent",messageId:"fake-provider-id"};
 const ports={now:()=>clock,authorizeReply:async(_env,event,binding)=>{
  auths.push({site:binding.broadcasterId,user:event.userId,parent:event.messageId});
  if(authorizeHook)await authorizeHook();
  return async message=>{messages.push(message);if(outcome instanceof Error)throw outcome;return outcome;};
 }};
 const handle=async(opts={})=>{
  const event=await verified({at:clock,...opts});
  return handleTwitchChatbotCommunityEvent(env,SITE,event,1,ports);
 };
 const dispatch=async(opts={})=>{const r=await handle(opts);if(r.send)await r.send();return r;};
 return {messages,auths,ports,handle,dispatch,at:ms=>{clock=ms;},onAuthorize:fn=>{authorizeHook=fn;},outcome:value=>{outcome=value;}};
}
test("community replies and !sor show only own current FIFO rank, aggregate seats, and leave promotion",async t=>{
 const {db,env,sql}=setup(t);await open(db,"game",SITE,"game",false,{capacity:1,required_role:"all"});
 const f=replyFixture(env);
 await f.dispatch({id:"join-first",delivery:"join-first-d",userId:"111",login:"SECRET_OTHER_PERSON"});
 assert.match(f.messages[0],/1\. helyen vársz.*1\/1.*várólista: 0/);
 f.at(NOW+3000);
 await f.dispatch({id:"join-second",delivery:"join-second-d",userId:"222",login:"SECRET_THIS_PERSON"});
 assert.match(f.messages[1],/1\. helyen vagy a várólistán.*1\/1.*várólista: 1/);
 f.at(NOW+9000);
 const receipts=count(sql,"community_chat_receipts"),entries=count(sql,"community_entries");
 const status={id:"status-second",delivery:"status-second-d",userId:"222",text:" !SOR "};
 await f.dispatch(status);
 assert.match(f.messages[2],/1\. helyen vagy a várólistán/);
 assert.equal(count(sql,"community_chat_receipts"),receipts);assert.equal(count(sql,"community_entries"),entries);
 assert.equal((await f.dispatch(status)).send,undefined);
 assert.equal((await f.dispatch({...status,id:"new-message-same-delivery"})).send,undefined);
 f.at(NOW+15000);
 await f.dispatch({id:"first-leave",delivery:"first-leave-d",userId:"111",text:"!kilep"});
 assert.match(f.messages[3],/nem szerepelsz a várakozók között.*1\/1.*várólista: 0/);
 f.at(NOW+21000);
 await f.dispatch({id:"promoted",delivery:"promoted-d",userId:"222",text:"!sor"});
 assert.match(f.messages[4],/1\. helyen vársz/);
 assert.deepEqual(f.auths.map(r=>r.site),Array(5).fill(CHANNEL));
 assert.doesNotMatch(f.messages.join(" "),/SECRET_|canonical_viewer|111|222|join-first|<script>/);
 assert.equal(sql.prepare("SELECT count(*) n FROM chatbot_outbox WHERE status='sent'").get().n,5);
});
test("role-denied joins, giveaway entry/withdrawal, closed round and flags retain truthful replies",async t=>{
 const {db,env,sql}=setup(t);
 await open(db,"game",SITE,"game",false,{capacity:2,required_role:"vip"});await open(db,"giveaway");
 const f=replyFixture(env);
 await f.dispatch({id:"denied",delivery:"denied-d",badges:[]});
 assert.match(f.messages[0],/részvételi feltétele nem teljesül/);
 assert.equal(count(sql,"community_entries"),0);
 f.at(NOW+6000);await f.dispatch({id:"prize",delivery:"prize-d",text:"!nyeremeny"});
 assert.match(f.messages[1],/szerepelsz a nevezők között.*Érvényes nevezések: 1/);
 f.at(NOW+12000);await f.dispatch({id:"prize-leave",delivery:"prize-leave-d",text:"!visszavon"});
 assert.match(f.messages[2],/nem szerepelsz a nevezők között.*Érvényes nevezések: 0/);
 await closeRound(db,SITE,"giveaway",NOW+13000);f.at(NOW+18000);
 await f.dispatch({id:"prize-closed",delivery:"prize-closed-d",text:"!nyeremeny"});
 assert.match(f.messages[3],/jelentkezés lezárva.*nem szerepelsz/);
 const disabled=await handleTwitchChatbotCommunityEvent({...env,COMMUNITY_GIVEAWAYS_ENABLED:"disabled"},SITE,await verified({id:"disabled",text:"!nyeremeny"}),1,f.ports);
 assert.deepEqual(disabled,{handled:false});
 const unrelated=await f.handle({text:"!sor extra"});assert.deepEqual(unrelated,{handled:false});
});
test("shared budgets and cooldown suppress replies without losing participation, and replay cannot send later",async t=>{
 const {db,env,sql}=setup(t);await open(db);const f=replyFixture(env);
 const insert=sql.prepare("INSERT INTO chatbot_outbox VALUES (?,?,1,'custom-command',?,?,'sent')");
 for(let i=0;i<10;i++)insert.run(SITE,"custom-"+i,"800"+i,NOW-i);
 const event={id:"budget-join",delivery:"budget-join-d"};
 assert.deepEqual(await f.handle(event),{handled:true});
 assert.equal((await fetchPublicState(db,SITE,"game",NOW)).count,1);
 assert.equal(count(sql,"chatbot_outbox"),10);
 // An owner-approved test fixture clears prior simulated budget usage, not production data.
 sql.exec("DELETE FROM chatbot_outbox");
 assert.deepEqual(await f.handle(event),{handled:true});
 assert.equal(f.messages.length,0);
 f.at(NOW+6000);await f.dispatch({id:"own-status",delivery:"own-status-d",text:"!sor"});
 f.at(NOW+6001);assert.deepEqual(await f.handle({id:"rapid-leave",delivery:"rapid-leave-d",text:"!kilep"}),{handled:true});
 assert.equal((await fetchPublicState(db,SITE,"game",NOW+6001)).count,0);
 assert.equal(f.messages.length,1);
});
test("same live binding fenced during domain, reservation and send; no repeated/uncertain sends",async t=>{
 const {db,env,sql,race}=setup(t);await open(db);const f=replyFixture(env);
 race(()=>sql.exec("UPDATE chatbot_configs SET updated_at=1"));
 assert.deepEqual(await f.handle({id:"stale-domain",delivery:"stale-domain-d"}),{handled:true});
 assert.equal(count(sql,"community_entries"),0);assert.equal(count(sql,"chatbot_outbox"),0);
 sql.exec("UPDATE chatbot_configs SET updated_at=0");
 race(()=>sql.exec("UPDATE bot_connections SET id='rotated-bot'"));
 assert.deepEqual(await f.handle({id:"stale-reserve",delivery:"stale-reserve-d",text:"!sor"}),{handled:true});
 assert.equal(count(sql,"chatbot_outbox"),0);
 sql.exec("UPDATE bot_connections SET id='bot-conn'");
 f.onAuthorize(()=>sql.exec("UPDATE chatbot_subscriptions SET status='revoked'"));
 const reserved=await f.handle({id:"stale-send",delivery:"stale-send-d"});
 assert.ok(reserved.send);await reserved.send();await reserved.send();
 assert.equal(f.messages.length,0);
 assert.equal(sql.prepare("SELECT status FROM chatbot_outbox WHERE message_id='stale-send'").get().status,"cancelled");
 sql.exec("UPDATE chatbot_subscriptions SET status='enabled'");f.onAuthorize(undefined);
 assert.deepEqual(await f.handle({id:"stale-send",delivery:"stale-send-d"}),{handled:true});
 f.at(NOW+6000);f.outcome(new Error("provider outcome unknown"));
 const uncertain=await f.handle({id:"uncertain",delivery:"uncertain-d",text:"!sor"});
 await Promise.all([uncertain.send(),uncertain.send()]);
 assert.equal(f.messages.length,1);
 assert.equal(sql.prepare("SELECT status FROM chatbot_outbox WHERE message_id='uncertain'").get().status,"uncertain");
 assert.deepEqual(await f.handle({id:"uncertain",delivery:"uncertain-d",text:"!sor"}),{handled:true});
 f.at(NOW+12000);f.outcome({status:"rate_limited",retryAfterSeconds:90});
 await f.dispatch({id:"rate-limited",delivery:"rate-d",text:"!sor"});
 assert.equal(sql.prepare("SELECT until_at FROM chatbot_rate_limits WHERE site_id=?").get(SITE).until_at,NOW+102000);
 f.at(NOW+18000);assert.deepEqual(await f.handle({id:"leave-after-rate",delivery:"leave-rate-d",text:"!kilep"}),{handled:true});
 assert.equal((await fetchPublicState(db,SITE,"game",NOW+18000)).count,0);
 assert.equal(f.messages.length,2);
});
test("signature brand, site, callback, shared-chat, bot/self and expected revision guard reply paths",async t=>{
 const {db,env,sql}=setup(t);await open(db);const f=replyFixture(env);
 const event=await verified({text:"!sor"});
 assert.deepEqual(await handleTwitchChatbotCommunityEvent(env,"other",event,1,f.ports),{handled:false});
 assert.deepEqual(await handleTwitchChatbotCommunityEvent(env,SITE,{...event},1,f.ports),{handled:true});
 assert.deepEqual(await handleTwitchChatbotCommunityEvent(env,SITE,event,2,f.ports),{handled:true});
 for(const override of [{userId:BOT},{userId:CHANNEL},{source:"999"},{callback:"https://other.invalid/callback"},{subscriptionId:"foreign"},{login:null}]){
  const bad=await verified({text:"!sor",...override});
  assert.deepEqual(await handleTwitchChatbotCommunityEvent(env,SITE,bad,1,f.ports),{handled:true});
 }
 assert.equal(count(sql,"chatbot_outbox"),0);assert.equal(f.auths.length,0);
 assert.deepEqual(await handleTwitchChatbotCommunityEvent({...env,COMMUNITY_PARTICIPATION_ENABLED:"disabled"},SITE,event,1,f.ports),{handled:false});
});
test("OBS slot projection is tenant-isolated, read-only and excludes all participant/winner/title data",async t=>{
 const {db,env,sql}=setup(t);
 await open(db,"game",SITE,"game",false,{capacity:1,required_role:"all"});
 await open(db,"game",SITE,"practice",true,{capacity:3,required_role:"all"});
 await open(db,"game","other","foreign");
 await open(db,"giveaway");
 await apply(env,await verified({login:"SECRET_VIEWER"}));
 await apply(env,await verified({id:"waitlist",delivery:"waitlist-d",userId:"999",at:NOW+1}),SITE,NOW+1);
 await apply(env,await verified({id:"prize",delivery:"prize-d",text:"!nyeremeny",at:NOW+2}),SITE,NOW+2);
 const expected={game:{state:"open",count:2,capacity:1,seatedCount:1,waitlistCount:1,availableSlots:0},giveaway:{state:"open",count:1}};
 assert.deepEqual(await readChatbotCommunityOverlay(env,SITE,NOW+3),expected);
 assert.equal(await readChatbotCommunityOverlay(env,"other",NOW+3),null);
 assert.equal(await readChatbotCommunityOverlay({...env,COMMUNITY_PARTICIPATION_ENABLED:"off"},SITE,NOW+3),null);
 assert.deepEqual(await readChatbotCommunityOverlay({...env,COMMUNITY_GIVEAWAYS_ENABLED:"off"},SITE,NOW+3),{...expected,giveaway:null});
 const receipts=count(sql,"community_chat_receipts"),entries=count(sql,"community_entries");
 sql.exec("UPDATE chatbot_configs SET paused=1");
 const paused=await readChatbotCommunityOverlay(env,SITE,NOW+3);
 assert.equal(paused.game.state,"paused");assert.equal(paused.giveaway.state,"paused");
 assert.equal(count(sql,"community_chat_receipts"),receipts);assert.equal(count(sql,"community_entries"),entries);
 assert.doesNotMatch(JSON.stringify(paused),/SECRET_VIEWER|participant_id|login|title|rules|winner|game-1|userId/);
});
test("concurrent same signed command produces at most one reply and stale read-only status does not reserve",async t=>{
 const {db,env,sql}=setup(t);await open(db);const f=replyFixture(env);
 const signed=await verified({id:"concurrent",delivery:"concurrent-d"});
 const results=await Promise.all([
  handleTwitchChatbotCommunityEvent(env,SITE,signed,1,f.ports),
  handleTwitchChatbotCommunityEvent(env,SITE,signed,1,f.ports)
 ]);
 assert.equal(results.filter(r=>r.send).length,1);
 await Promise.all(results.filter(r=>r.send).map(r=>r.send()));
 assert.equal(f.messages.length,1);assert.equal(count(sql,"community_entries"),1);
 const stale=await verified({id:"stale-status",delivery:"stale-status-d",text:"!sor",at:NOW-120001});
 assert.deepEqual(await handleTwitchChatbotCommunityEvent(env,SITE,stale,1,f.ports),{handled:true});
 assert.equal(count(sql,"chatbot_outbox"),1);
});
test("overlay projection matches known offline and immutable giveaway closed counts",async t=>{
 const {db,env,sql}=setup(t);await open(db);await open(db,"giveaway");
 await apply(env,await verified({id:"giveaway-join",delivery:"giveaway-join-d",text:"!nyeremeny"}));
 await closeRound(db,SITE,"giveaway",NOW+1);
 sql.exec("UPDATE community_entries SET status='left' WHERE round_id='giveaway'");
 sql.prepare(`INSERT INTO twitch_eventsub_events(site_id,message_id,event_type,broadcaster_id,occurred_at,received_at,expires_at,event_json)
  VALUES (?,?,?,?,?,?,?, '{}')`).run(SITE,"offline","stream.offline",CHANNEL,new Date(NOW+2).toISOString(),new Date(NOW+2).toISOString(),NOW+60000);
 const projection=await readChatbotCommunityOverlay(env,SITE,NOW+3);
 assert.equal(projection.game.state,"paused");assert.deepEqual(projection.giveaway,{state:"closed",count:1});
});


test("accepted inbox community activation stays exact and a managed binding cannot consume private participation or reply reservations",async t=>{
 const {db,env,sql,race}=setup(t);await open(db);await open(db,"game","other","other-game");
 const sub={site_id:SITE,subscription_id:"sub-1",broadcaster_id:CHANNEL,bot_id:BOT,callback:CALLBACK,status:"enabled",updated_at:0};
 const accepted=bindPrivateInboxExecutionScope(sub,{siteId:SITE,revision:1,acceptedAtMs:NOW,botConnectionId:"bot-conn",channelConnectionId:"owner"});
 const f=replyFixture(env),event=await verified({id:"accepted-old",delivery:"accepted-old-d"});
 sql.exec(`UPDATE chatbot_configs SET updated_at=${NOW+1}`);
 assert.deepEqual(await handleTwitchChatbotCommunityEvent(env,SITE,event,1,{...f.ports,acceptedSub:accepted}),{handled:true});
 assert.equal(count(sql,"community_entries"),0);assert.equal(count(sql,"chatbot_receipts"),0);assert.equal(count(sql,"chatbot_outbox"),0);
 sql.exec(`UPDATE chatbot_configs SET updated_at=0; CREATE TABLE twitch_managed_bot_registrations(site_id TEXT PRIMARY KEY,state TEXT);INSERT INTO twitch_managed_bot_registrations VALUES('other','verified')`);
 env.TWITCH_MANAGED_BOT_SCHEMA_READY="enabled";env.TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY="disabled";
 race(()=>sql.exec("INSERT INTO twitch_managed_bot_registrations VALUES('site-default','verified')"));
 assert.deepEqual(await handleTwitchChatbotCommunityEvent(env,SITE,event,1,{...f.ports,acceptedSub:accepted}),{handled:true});
 assert.equal(count(sql,"community_entries"),0);assert.equal(count(sql,"community_chat_receipts"),0);assert.equal(count(sql,"chatbot_receipts"),0);assert.equal(count(sql,"chatbot_outbox"),0);
 sql.exec("UPDATE twitch_managed_bot_registrations SET state='cancelled' WHERE site_id='site-default'");
 const valid=await handleTwitchChatbotCommunityEvent(env,SITE,event,1,{...f.ports,acceptedSub:accepted});
 assert.ok(valid.send);assert.equal(count(sql,"community_entries"),1);
 f.onAuthorize(()=>sql.exec("UPDATE twitch_managed_bot_registrations SET state='verified' WHERE site_id='site-default'"));
 await valid.send();assert.equal(f.messages.length,0);assert.equal(sql.prepare("SELECT status FROM chatbot_outbox WHERE site_id='site-default'").get().status,"cancelled");
 assert.equal((await fetchPublicState(db,"other","game",NOW)).count,0);
});
