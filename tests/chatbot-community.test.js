import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { acceptTwitchChatbotCommunityEvent } from "../src/core/chatbot-community.ts";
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
  for (const migration of ["0041_community_participation.sql", "0042_twitch_eventsub_delivery_log.sql", "0043_chatbot_foundation.sql", "0047_community_chatbot.sql"])
    sql.exec(readFileSync(new URL(`../scripts/pending/${migration}`, import.meta.url), "utf8"));
  sql.exec(`INSERT INTO chatbot_configs(site_id,draft_revision,draft_json,active_revision,active_json,paused,updated_at)
      VALUES ('site-default',1,'{}',1,'{}',0,0);
    INSERT INTO chatbot_subscriptions VALUES ('site-default','sub-1','400','456','${CALLBACK}','enabled',0);
    INSERT INTO bot_connections(id,site_id,connected_by_user_id,channel_id,bot_user_id,bot_login,access_token_ciphertext,access_token_iv,
      refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status,updated_at)
      VALUES ('bot-conn','site-default','admin','400','456','bot','secret','iv','secret','iv','[]','2099-01-01','connected','2026-12-06');`);
  let beforeBatch;
  const db = {
    prepare(query) {
      let args=[];const stmt=sql.prepare(query);
      return {bind(...values){args=values;return this;},async first(){return stmt.get(...args)??null;},async run(){return {meta:{changes:Number(stmt.run(...args).changes)},results:[]};},async all(){
        if(!stmt.columns().length)return this.run();
        return {results:stmt.all(...args),meta:{changes:/^(UPDATE|INSERT|DELETE)/i.test(query.trim())?Number(sql.prepare('SELECT changes() n').get().n):0}};
      }};
    },
    async batch(statements){
      if(beforeBatch){const hook=beforeBatch;beforeBatch=undefined;hook();} // simulate concurrent pause/revision change after precheck.
      sql.exec("BEGIN");try{const results=[];for(const stmt of statements)results.push(await stmt.all());sql.exec("COMMIT");return results;}
      catch(cause){sql.exec("ROLLBACK");throw cause;}
    }
  };
  const env = { DB:db, COMMUNITY_PARTICIPATION_ENABLED:"enabled", COMMUNITY_CHAT_INGRESS_READY:"enabled", COMMUNITY_TWITCH_BROADCASTER_ID:CHANNEL, COMMUNITY_GIVEAWAYS_ENABLED:"enabled" };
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
