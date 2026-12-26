import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readdirSync,readFileSync} from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const path="scripts/pending/0068_twitch_managed_global_send_budget.sql";
const base=2_000_000;
const callback="https://example.test/api/integrations/twitch/chatbot/webhook";
const commandTable="twitch_managed_chatbot_command_receipts";
const timerTable="twitch_managed_chatbot_timer_receipts";
const sites=[
 {id:"site-default",channel:"100",attempt:"a".repeat(32),connection:"connection-a",subscription:"subscription-a"},
 {id:"site-two",channel:"101",attempt:"b".repeat(32),connection:"connection-b",subscription:"subscription-b"}
];
const [a,b]=sites;
let nonce=0;
const key=()=> (++nonce).toString(16).padStart(64,"0");
const rows=(db,table)=>db.prepare("SELECT * FROM "+table+" ORDER BY rowid").all();
const counts=db=>[
 db.prepare("SELECT COUNT(*) AS n FROM "+commandTable+" WHERE command_id IS NOT NULL").get().n,
 db.prepare("SELECT COUNT(*) AS n FROM "+timerTable+" WHERE state<>'skipped'").get().n
];
const commandReceipt=(db,s,id)=>db.prepare("SELECT * FROM "+commandTable+" WHERE site_id=? AND message_id=?").get(s.id,id);
const timerReceipt=(db,s,id)=>db.prepare("SELECT * FROM "+timerTable+" WHERE site_id=? AND occurrence_key=?").get(s.id,id);
const sendCount=(db,s)=>db.prepare("SELECT COUNT(*) AS n FROM "+commandTable+" WHERE site_id=? AND command_id IS NOT NULL").get(s.id).n;

function dbFixture(t,{apply=true,streamRules=false}={}){
 const db=new DatabaseSync(":memory:");
 t.after(()=>db.close());
 db.exec("PRAGMA foreign_keys=ON");
 // Real historical automatic and exact manual schema chain through 0067,
 // including all recovery and timer triggers (not hand-written mock tables).
 for(const file of readdirSync(new URL("../migrations/",import.meta.url)).filter(s=>s.endsWith(".sql")).sort())
  db.exec("BEGIN;"+read("migrations/"+file)+";COMMIT;");
 const manifest=JSON.parse(read("scripts/d1/manual-migrations.json"));
 const migrationIndex=manifest.findIndex(e=>e.path===path);assert.ok(migrationIndex>0);
 const prior=manifest.slice(0,migrationIndex);
 assert.equal(prior.at(-1).name,"0067_twitch_managed_registration_reconnect_recovery.sql");
 for(const entry of prior)db.exec("BEGIN;"+read(entry.path)+";COMMIT;");
 db.prepare("INSERT INTO sites(id,slug,name) VALUES(?,?,?)").run(b.id,b.id,b.id);
 for(const s of sites){
  db.prepare("INSERT INTO site_twitch_connections(id,site_id,broadcaster_id,broadcaster_login,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at) VALUES(?,?,?,?,?,?,?,?,?,?)")
   .run(s.connection,s.id,s.channel,"creator","encrypted","iv","encrypted-refresh","iv",'["channel:bot"]',"2030-01-01T00:00:00Z");
  const generation=db.prepare("SELECT generation FROM twitch_managed_channel_generations WHERE site_id=?").get(s.id).generation;
  db.prepare("INSERT INTO twitch_managed_bot_registrations VALUES(?,?,?,?,?,?,?,?,?,1,'reserved',?,?,?,NULL)")
   .run(s.attempt,s.id,s.connection,s.channel,generation,"1","200","client",callback,base-1000,base+119000,base-1000);
  db.prepare("UPDATE twitch_managed_bot_registrations SET version=2,state='submitted',updated_at_ms=? WHERE attempt_id=?").run(base-900,s.attempt);
  db.prepare("UPDATE twitch_managed_bot_registrations SET version=3,state='pending_verification',subscription_id=?,updated_at_ms=? WHERE attempt_id=?").run(s.subscription,base-800,s.attempt);
  db.prepare("INSERT INTO twitch_managed_registration_challenge_proofs VALUES(?,?,?,?,3,?,?)").run(s.attempt,s.id,s.subscription,"challenge-"+s.id,base-700,base-600);
  db.prepare("UPDATE twitch_managed_bot_registrations SET version=4,state='verified',updated_at_ms=? WHERE attempt_id=?").run(base-500,s.attempt);
  db.prepare("INSERT INTO twitch_managed_chatbot_command_activations VALUES(?,?,?,4,1,1,?,?,?,?,?,?,?,?,0,?,?)")
   .run(s.id,s.attempt,s.subscription,s.connection,s.channel,generation,"1","200","client",callback,
     JSON.stringify({siteId:s.id,channelId:s.channel,botUserId:"200",platform:"twitch",revision:1,enabled:true,commands:[{id:"common-command",enabled:true}],...(streamRules?{managedStreamRulesV1:[{id:"flow:native",type:"stream.online",message:"Greeting"}]}:{})}),base-100,base-100);
  db.prepare("INSERT INTO twitch_managed_chatbot_timer_activations VALUES(?,1,1,1,?,?,?,0,?,?)")
   .run(s.id,s.attempt,s.channel,JSON.stringify([{id:"common-timer",enabled:true}]),base-90,base-90);
 }
 if(apply)db.exec("BEGIN;"+read(path)+";COMMIT;");
 assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(),[]);
 return db;
}

const commandSql="INSERT INTO "+commandTable+"(site_id,channel_user_id,message_id,delivery_id,attempt_id,activation_version,draft_revision,nonce,user_id,command_id,state,occurred_at_ms,reserved_at_ms,lease_until_ms,expires_at_ms,finalized_at_ms) VALUES(?,?,?,?,?,1,1,?,'300','common-command','reserved',?,?,?,?,NULL)";
const commandArgs=(s,id,at)=>[s.id,s.channel,id,"delivery-"+id,s.attempt,key(),at,at,at+30_000,at+172_800_000];
function command(db,s,id,at){
 db.prepare(commandSql).run(...commandArgs(s,id,at));
 return commandReceipt(db,s,id);
}
function timer(db,s,id,at){
 db.prepare("INSERT INTO "+timerTable+" VALUES(?,?,'common-timer',?,?,?,1,1,1,?,'reserved',NULL,?,?,?,NULL,'{}')")
  .run(s.id,s.channel,at,id,s.attempt,key(),at,at+20_000,at+172_800_000);
 return timerReceipt(db,s,id);
}
const claimCommand=(db,s,id)=>db.prepare("UPDATE "+commandTable+" SET state='sending' WHERE site_id=? AND message_id=? AND state='reserved'").run(s.id,id).changes;
const claimTimer=(db,s,id)=>db.prepare("UPDATE "+timerTable+" SET state='sending' WHERE site_id=? AND occurrence_key=? AND state='reserved'").run(s.id,id).changes;
const rateLimitCommand=(db,s,id,at)=>db.prepare("UPDATE "+commandTable+" SET state='rate_limited',finalized_at_ms=? WHERE site_id=? AND message_id=? AND state='sending'").run(at,s.id,id).changes;
const rateLimitTimer=(db,s,id,at)=>db.prepare("UPDATE "+timerTable+" SET state='rate_limited',finalized_at_ms=? WHERE site_id=? AND occurrence_key=? AND state='sending'").run(at,s.id,id).changes;

test("0068 is additive and idempotent on a populated complete 0067 schema; global predicates use partial indexes",t=>{
 const db=dbFixture(t,{apply:false});
 assert.equal(command(db,a,"pre-existing",base).state,"reserved");
 assert.equal(timer(db,b,"pre-existing",base).state,"reserved");
 const before=Object.fromEntries([commandTable,timerTable,"twitch_managed_chatbot_command_activations","twitch_managed_chatbot_timer_activations","twitch_managed_chatbot_timer_states","twitch_managed_bot_registrations"].map(table=>[table,rows(db,table)]));
 const prior=rows(db,"sqlite_master");
 for(let i=0;i<2;i++)db.exec("BEGIN;"+read(path)+";COMMIT;");
 for(const [table,expected] of Object.entries(before))assert.deepEqual(rows(db,table),expected);
 const after=rows(db,"sqlite_master");
 assert.equal(after.length,prior.length+8);
 for(const row of prior)assert.ok(after.some(r=>r.name===row.name&&r.sql===row.sql),row.name);
 for(const [table,clause,index] of [
  [commandTable,"command_id IS NOT NULL AND reserved_at_ms>=?","twitch_managed_command_receipts_global_budget"],
  [timerTable,"state<>'skipped' AND reserved_at_ms>=?","twitch_managed_timer_receipts_global_budget"],
  [commandTable,"state='rate_limited' AND finalized_at_ms>=?","twitch_managed_command_receipts_global_throttle"],
  [timerTable,"state='rate_limited' AND finalized_at_ms>=?","twitch_managed_timer_receipts_global_throttle"],
 ]){
  assert.match(db.prepare("EXPLAIN QUERY PLAN SELECT COUNT(*) FROM "+table+" WHERE "+clause).all(base).map(p=>p.detail).join("\n"),new RegExp(index));
 }
 assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(),[]);
});

test("global 10 per rolling minute counts both tenants and both ledgers; duplicate logical IDs isolated",t=>{
 const db=dbFixture(t);
 // Same logical command ID, user ID, source message ID and delivery ID.
 assert.equal(command(db,a,"colliding",base).state,"reserved");
 assert.equal(command(db,b,"colliding",base).state,"reserved");
 assert.equal(timer(db,a,"colliding-occurrence",base).state,"reserved");
 assert.equal(timer(db,b,"colliding-occurrence",base).state,"reserved");
 for(let i=0;i<3;i++)for(const s of sites)
  assert.equal(command(db,s,"more-"+i,base).state,"reserved");
 assert.deepEqual(counts(db),[8,2]);
 assert.equal(command(db,a,"capped",base+60_000).state,"ignored");
 assert.equal(commandReceipt(db,a,"capped").command_id,null);
 const blocked=timer(db,b,"capped",base+60_000);
 assert.equal(blocked.state,"skipped");
 assert.equal(blocked.reason,"budget-exhausted");
 assert.equal(db.prepare("SELECT last_processed_ms FROM twitch_managed_chatbot_timer_states WHERE site_id=? AND timer_id='common-timer'").get(b.id).last_processed_ms,base+60_000);
 assert.equal(db.prepare("SELECT last_processed_ms FROM twitch_managed_chatbot_timer_states WHERE site_id=? AND timer_id='common-timer'").get(a.id).last_processed_ms,base);
 // The global cap counts ambiguous/cancelled attempts (not just confirmed sends).
 assert.equal(db.prepare("UPDATE "+commandTable+" SET state='uncertain',finalized_at_ms=? WHERE site_id=? AND message_id='colliding'").run(base+1,a.id).changes,1);
 assert.equal(command(db,b,"still-capped",base+60_000).state,"ignored");
 assert.equal(command(db,a,"next-window",base+60_001).state,"reserved");
 assert.equal(command(db,b,"next-window",base+60_001).state,"reserved");
 assert.deepEqual(counts(db),[10,2]);
});

test("same write with two competing tenants at one remaining slot cannot reserve twice",t=>{
 const db=dbFixture(t);
 for(let i=0;i<9;i++)assert.equal(command(db,sites[i%2],"prior-"+i,base).state,"reserved");
 const values=commandSql.split(" VALUES")[1];
 db.prepare(commandSql+","+values).run(...commandArgs(a,"simultaneous",base),...commandArgs(b,"simultaneous",base));
 const receipts=[commandReceipt(db,a,"simultaneous"),commandReceipt(db,b,"simultaneous")];
 assert.deepEqual(receipts.map(r=>r.state).sort(),["ignored","reserved"]);
 assert.deepEqual(counts(db),[10,0]);
});

test("global 500 per rolling day, including timers; each tenant remains below its original site cap",t=>{
 const db=dbFixture(t);
 for(let minute=0;minute<50;minute++){
  const at=base+minute*61_000;
  for(let n=0;n<5;n++)for(const s of sites){
   if(minute===0&&n===0&&s===a)assert.equal(timer(db,s,"first",at).state,"reserved");
   else assert.equal(command(db,s,"minute-"+minute+"-"+n,at).state,"reserved");
  }
 }
 assert.deepEqual(counts(db),[499,1]);
 assert.equal(sendCount(db,a),249);assert.equal(sendCount(db,b),250);
 assert.equal(command(db,a,"daily-cap",base+50*61_000).state,"ignored");
 assert.equal(timer(db,b,"daily-cap",base+50*61_000).state,"skipped");
 assert.equal(command(db,a,"daily-boundary",base+86_400_000).state,"ignored");
 assert.equal(command(db,b,"after-day",base+86_400_001).state,"reserved");
 assert.equal(timer(db,a,"after-day",base+86_400_001).state,"reserved");
});

test("provider 429 on command suppresses reservations and previously reserved sends on other tenant",t=>{
 const db=dbFixture(t);
 assert.equal(command(db,a,"429",base).state,"reserved");
 assert.equal(command(db,b,"reserved-before-429",base).state,"reserved");
 assert.equal(timer(db,b,"reserved-before-429",base).state,"reserved");
 assert.equal(claimCommand(db,a,"429"),1);
 assert.equal(rateLimitCommand(db,a,"429",base+1),1);
 assert.equal(claimCommand(db,b,"reserved-before-429"),0);
 assert.equal(claimTimer(db,b,"reserved-before-429"),0);
 assert.equal(command(db,b,"after-429",base+2).state,"ignored");
 assert.equal(timer(db,b,"after-429",base+2).state,"skipped");
 assert.equal(command(db,b,"restart",base+60_002).state,"reserved");
 assert.equal(claimCommand(db,b,"restart"),1);
});

test("provider 429 on timer suppresses both ledgers on other tenant, but never changes other receipts",t=>{
 const db=dbFixture(t);
 assert.equal(timer(db,a,"429",base).state,"reserved");
 assert.equal(command(db,b,"reserved-before-429",base).state,"reserved");
 assert.equal(timer(db,b,"reserved-before-429",base).state,"reserved");
 assert.equal(claimTimer(db,a,"429"),1);
 assert.equal(rateLimitTimer(db,a,"429",base+1),1);
 assert.equal(claimCommand(db,b,"reserved-before-429"),0);
 assert.equal(claimTimer(db,b,"reserved-before-429"),0);
 assert.equal(commandReceipt(db,b,"reserved-before-429").state,"reserved");
 assert.equal(timerReceipt(db,b,"reserved-before-429").state,"reserved");
 assert.equal(command(db,b,"after-429",base+2).state,"ignored");
 assert.equal(timer(db,b,"after-429",base+2).state,"skipped");
 assert.equal(timer(db,b,"restart",base+60_002).state,"reserved");
 assert.equal(claimTimer(db,b,"restart"),1);
 assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(),[]);
});

test("0081 additive third ledger protects existing command/timer reservations, caps and dispatch throttle",t=>{
 const db=dbFixture(t,{streamRules:true});db.exec(read('scripts/pending/0074_twitch_native_eventsub_correlation.sql'));
 const pre=rows(db,'sqlite_master'),priorCommand=command(db,a,'before-stream',base),priorTimer=timer(db,b,'before-stream',base);
 const migration='scripts/pending/0081_twitch_managed_stream_receipts.sql';
 for(let i=0;i<2;i++)db.exec(read(migration));
 for(const old of pre)assert.ok(rows(db,'sqlite_master').some(r=>r.name===old.name&&r.sql===old.sql),old.name);
 assert.deepEqual(commandReceipt(db,a,'before-stream'),priorCommand);assert.deepEqual(timerReceipt(db,b,'before-stream'),priorTimer);
 const nat='00000000-0000-4000-8000-000000000001',sub='native-sub',at=new Date(base).toISOString();
 db.prepare("INSERT INTO twitch_native_eventsub_attempts VALUES(?,'stream.online',?,?,?,?,?,?,'submitted',?,?,?)").run(a.id,nat,a.connection,a.channel,'https://example.test/api/integrations/twitch/eventsub/webhook','client',base-1000,sub,sub,'native-challenge');
 db.prepare("INSERT INTO twitch_eventsub_events(site_id,message_id,event_type,broadcaster_id,occurred_at,received_at,expires_at,event_json,correlation_attempt_id,correlation_connection_id,correlation_subscription_id) VALUES(?,?,'stream.online',?,?,?,?,?,?,?,?)").run(a.id,'native-event',a.channel,at,at,base+86400000,'{}',nat,a.connection,sub);
 db.prepare("INSERT INTO twitch_managed_stream_receipts VALUES(?,?,'stream.online',?,?,?,?,?,1,1,'flow:native',?,'reserved',?,?,?,?,NULL)").run(a.id,a.channel,'native-event',nat,sub,key(),a.attempt,key(),base,base,base+30000,base+172800000);
 // Global quota now includes the third receipt, without modifying applied 0068.
 for(let i=0;i<7;i++)assert.equal(command(db,sites[i%2],'third-budget-'+i,base).state,'reserved');
 assert.equal(timer(db,b,'third-capped',base+60_000).state,'skipped');assert.equal(command(db,b,'third-capped',base).state,'ignored');
 db.prepare("UPDATE twitch_managed_stream_receipts SET state='sending' WHERE site_id=?").run(a.id);
 db.prepare("UPDATE twitch_managed_stream_receipts SET state='rate_limited',finalized_at_ms=? WHERE site_id=?").run(base+1,a.id);
 assert.equal(claimCommand(db,a,'before-stream'),0);assert.equal(claimTimer(db,b,'before-stream'),0);
 assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(),[]);
});
