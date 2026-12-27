import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
const migration=name=>readFileSync(new URL("../scripts/pending/"+name+".sql",import.meta.url),"utf8");
const id=()=>crypto.randomUUID();
test("review-only signed event receipt atomically adds exact clock seconds, deduplicates delivery/follow, rejects cap, stale scope and paused replay",t=>{
 const db=new DatabaseSync(":memory:");t.after(()=>db.close());
 db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT);
 CREATE TABLE users(id TEXT PRIMARY KEY,is_active INTEGER);
 CREATE TABLE sessions(user_id TEXT,token_hash TEXT,expires_at TEXT);
 CREATE TABLE site_memberships(site_id TEXT,user_id TEXT,role TEXT,status TEXT);
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT,broadcaster_id TEXT,status TEXT,refresh_lock_token TEXT,access_token_ciphertext TEXT,access_token_iv TEXT,access_token_expires_at TEXT,scopes_json TEXT);
 CREATE TABLE twitch_managed_channel_generations(site_id TEXT,connection_id TEXT,generation TEXT);
 CREATE TABLE chatbot_provider_event_subscriptions(site_id TEXT,event_type TEXT,provider_subscription_id TEXT,connection_id TEXT,broadcaster_id TEXT,callback TEXT,generation TEXT,status TEXT,enabled_at INTEGER);
 CREATE TABLE chatbot_provider_aggregate_subscriptions(site_id TEXT,event_type TEXT,provider_subscription_id TEXT,connection_id TEXT,broadcaster_id TEXT,callback TEXT,generation TEXT,status TEXT,enabled_at INTEGER);
 INSERT INTO sites VALUES('a','active'),('b','active');INSERT INTO users VALUES('a',1),('b',1);
 INSERT INTO sessions VALUES('a','sa','2999-01-01'),('b','sb','2999-01-01');
 INSERT INTO site_memberships VALUES('a','a','admin','active'),('b','b','admin','active');`);
 db.exec(migration("0134_community_subathon_clock"));db.exec(migration("0136_community_subathon_event_grants"));db.exec(migration("0137_community_subathon_event_receipts"));db.exec(migration("0137_community_subathon_event_receipts"));
 const now=100000,generation="a".repeat(32),key="b".repeat(64),pg="00000000-0000-4000-8000-000000000001";
 const scopes=JSON.stringify(["channel:bot","moderator:read:followers","channel:read:subscriptions","bits:read"]);
 const addClock=(site,version,action,state,at,remaining,deadline,allocated=60000)=>db.prepare("INSERT INTO community_subathon_clock_events VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run(site,"conn-"+site,"100",generation,id(),site,version,action,null,state,120000,allocated,remaining,at,deadline);
 const types=["channel.follow","channel.subscribe","channel.subscription.gift","channel.cheer"];
 const subId=(site,type)=>"sub-"+site+"-"+type.replaceAll(".","-");
 const cb=site=>"https://"+site+".test/api/integrations/twitch/chatbot/events/webhook?generation="+pg;
 for(const site of ["a","b"]){
  db.prepare("INSERT INTO site_twitch_connections VALUES(?,?,?,?,?,?,?,?,?)").run("conn-"+site,site,"100","connected",null,"cipher","iv","2999-01-01",scopes);
  db.prepare("INSERT INTO twitch_managed_channel_generations VALUES(?,?,?)").run(site,"conn-"+site,generation);
  addClock(site,1,"start","running",now,60000,now+60000);
  for(const type of types){
   const table=type==="channel.subscription.gift"?"chatbot_provider_aggregate_subscriptions":"chatbot_provider_event_subscriptions";
   db.prepare("INSERT INTO "+table+" VALUES(?,?,?,?,?,?,?,?,?)").run(site,type,subId(site,type),"conn-"+site,"100",cb(site),pg,"enabled",now-1000);
   db.prepare("INSERT INTO community_subathon_event_grants VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run(site,type,1,"prepared","conn-"+site,"100",generation,1,subId(site,type),pg,cb(site),key,site,"s"+site,"https://"+site+".test",id(),10,now+1,now+300000);
  }
 }
 const clock=(site)=>db.prepare("SELECT * FROM community_subathon_clock_events WHERE site_id=? ORDER BY version DESC LIMIT 1").get(site);
 const base=(site,type="channel.follow",at=now+1000,units=1,seconds=10)=>({site_id:site,event_type:type,provider_message_id:id(),fingerprint:"d".repeat(64),grant_version:1,connection_id:"conn-"+site,channel_id:"100",channel_generation:generation,start_version:1,provider_subscription_id:subId(site,type),provider_generation:pg,provider_key_hash:key,viewer_key:type==="channel.follow"?"e".repeat(64):null,followed_at_ms:type==="channel.follow"?at-10:null,units,occurred_at_ms:at,received_at_ms:at+10,expected_clock_version:clock(site).version,clock_request_id:id(),applied_seconds:seconds});
 const insert=(v,conflict="")=>db.prepare("INSERT INTO community_subathon_event_receipts VALUES("+Object.keys(v).map(()=>"?").join(",")+") "+conflict).run(...Object.values(v));
 const a=base("a"),b={...base("b"),provider_message_id:a.provider_message_id};
 for(const bad of [{...a,connection_id:"conn-b"},{...a,provider_subscription_id:b.provider_subscription_id},{...a,provider_key_hash:"f".repeat(64)},{...a,applied_seconds:11},{...a,viewer_key:null},{...a,followed_at_ms:now}])assert.throws(()=>insert(bad),/subathon_event_receipt_context|CHECK|FOREIGN KEY/);
 insert(a);insert(b);assert.equal(clock("a").allocated_ms,70000);assert.equal(clock("b").allocated_ms,70000);assert.equal(clock("a").request_id,a.clock_request_id);
 // An old exact receipt can be detected by caller before INSERT; a
 // different delivery from the same follower cannot add again.
 assert.throws(()=>insert({...base("a"),provider_message_id:a.provider_message_id}),/UNIQUE/);
 assert.throws(()=>insert(base("a")),/UNIQUE/);
 const nonGift=base("a","channel.subscribe",now+2000,1,10);insert(nonGift);
 insert(base("a","channel.subscribe",now+2100,0,0));assert.equal(clock("a").allocated_ms,80000);
 insert(base("a","channel.subscription.gift",now+2200,3,30));assert.equal(clock("a").allocated_ms,110000);
 insert(base("a","channel.cheer",now+3000,500,10));assert.equal(clock("a").allocated_ms,120000);
 insert(base("a","channel.cheer",now+3100,500,0));assert.equal(clock("a").version,5);
 db.exec("UPDATE site_memberships SET role='viewer' WHERE site_id='a'");
 assert.throws(()=>insert(base("a","channel.cheer",now+3200,100,0)),/subathon_event_receipt_context/);
 db.exec("UPDATE site_memberships SET role='admin' WHERE site_id='a'");
 db.exec("UPDATE chatbot_provider_event_subscriptions SET status='revoked' WHERE site_id='a' AND event_type='channel.cheer'");
 assert.throws(()=>insert(base("a","channel.cheer",now+3300,100,0)),/subathon_event_receipt_context/);
 // b has capacity. Ignore while paused; replay cannot later revive it.
 const cbClock=clock("b");addClock("b",cbClock.version+1,"pause","paused",now+4000,cbClock.deadline_ms-now-4000,null,cbClock.allocated_ms);
 const paused={...base("b","channel.cheer",now+4100,100,0)};insert(paused);
 const bp=clock("b");addClock("b",bp.version+1,"resume","running",now+5000,bp.remaining_ms,now+5000+bp.remaining_ms,bp.allocated_ms);
 assert.throws(()=>insert({...paused,expected_clock_version:clock("b").version,received_at_ms:now+5100,applied_seconds:10}),/subathon_event_receipt_context/);
 insert({...base("b","channel.cheer",now+4200,100,0),received_at_ms:now+5100});
 assert.equal(clock("b").allocated_ms,70000);
 assert.throws(()=>db.exec("UPDATE community_subathon_event_receipts SET applied_seconds=100"),/subathon_event_receipt_immutable/);
 assert.throws(()=>db.exec("DELETE FROM community_subathon_event_receipts"),/subathon_event_receipt_immutable/);
 assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(),[]);
});
