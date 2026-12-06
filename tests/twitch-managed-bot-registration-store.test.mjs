import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {
  readManagedRegistrationAttempt, readCurrentManagedRegistration, readManagedRegistrationChannel,
  reserveManagedRegistration, submitManagedRegistration, persistManagedRegistrationObservation,
  persistManagedRegistrationChallenge, freezeManagedRegistration, cancelExpiredManagedReservation
} from "../src/core/twitch-managed-bot-registration-store.ts";
import {verifyTwitchChatbotEventSub} from "../src/core/twitch-chatbot-eventsub.ts";

const candidate=readFileSync(new URL("../scripts/pending/0054_twitch_managed_bot_registration.sql",import.meta.url),"utf8");
const NOW=Date.parse("2026-12-06T12:00:00Z");
const CALLBACK="https://example.test/api/integrations/twitch/chatbot/webhook";
const SECRET="test-signature-secret";
const attempt=n=>String(n).padStart(32,"a");
const obs=n=>({attemptId:attempt(n),id:"sub-"+n,type:"channel.chat.message",version:"1",broadcasterId:"100",botId:"200",callback:CALLBACK,status:"webhook_callback_verification_pending"});
function adapter(db) {return {prepare(sql){return {bind(...values){return {first:async()=>db.prepare(sql).get(...values)??null,run:async()=>({meta:{changes:Number(db.prepare(sql).run(...values).changes)}})}}}}}}
function setup(){
  const db=new DatabaseSync(":memory:");db.exec("PRAGMA foreign_keys=ON");
  db.exec(`CREATE TABLE sites(id TEXT PRIMARY KEY);INSERT INTO sites VALUES('site-a'),('site-b'),('site-c');
    CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT NOT NULL UNIQUE REFERENCES sites(id),broadcaster_id TEXT NOT NULL,status TEXT NOT NULL,scopes_json TEXT NOT NULL,access_token_ciphertext TEXT NOT NULL,access_token_iv TEXT NOT NULL,refresh_token_ciphertext TEXT NOT NULL,refresh_token_iv TEXT NOT NULL,access_token_expires_at TEXT NOT NULL,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT);
    INSERT INTO site_twitch_connections VALUES('connection-a','site-a','100','connected','["channel:bot"]','encrypted-token-a','iv-a','refresh-a','refresh-iv-a','2026-12-06T13:00:00Z',NULL,NULL,NULL),
    ('connection-b','site-b','100','connected','["channel:bot"]','encrypted-token-b','iv-b','refresh-b','refresh-iv-b','2026-12-06T13:00:00Z',NULL,NULL,NULL),
    ('connection-c','site-c','300','connected','["channel:bot"]','encrypted-token-c','iv-c','refresh-c','refresh-iv-c','2026-12-06T13:00:00Z',NULL,NULL,NULL);
    CREATE TABLE bot_connections(site_id TEXT PRIMARY KEY,status TEXT NOT NULL);
    CREATE TABLE chatbot_subscriptions(site_id TEXT PRIMARY KEY,status TEXT NOT NULL);
    CREATE TABLE twitch_managed_bot_operator_grant(id INTEGER PRIMARY KEY,generation INTEGER NOT NULL,client_id TEXT NOT NULL,bot_user_id TEXT NOT NULL,status TEXT NOT NULL,verified_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,next_validation_due_at INTEGER NOT NULL,ciphertext TEXT,iv TEXT);
    INSERT INTO twitch_managed_bot_operator_grant VALUES(1,1,'client','200','ready',${NOW},${NOW+3600000},${NOW+600000},'encrypted-central','operator-iv');`);
  const original=db.prepare("SELECT * FROM site_twitch_connections ORDER BY id").all();
  db.exec(candidate);assert.deepEqual(db.prepare("SELECT * FROM site_twitch_connections ORDER BY id").all(),original);
  return {db,DB:adapter(db)};
}
async function proof(DB,siteId="site-a",now=NOW){
  const rr=await readManagedRegistrationChannel(DB,siteId);assert.equal(rr.ok,true);const c=rr.channel;assert.ok(c);
  const base={siteId,channelConnectionId:c.connectionId,channelUserId:c.channelUserId,channelGeneration:c.generation,operatorGeneration:"1",botUserId:"200",clientId:"client",callback:CALLBACK};
  return {snapshot:{...base,enabled:true,channelConnected:c.status==="connected",conflict:c.conflict!==0},grant:{...base,validatedAtMs:now,expiresAtMs:now+3600000,channelScopes:["channel:bot"],botScopes:["user:bot","user:read:chat","user:write:chat"]}};
}
async function reserve(DB,n=1,now=NOW,siteId="site-a"){
  const {snapshot,grant}=await proof(DB,siteId,now);
  const p=await reserveManagedRegistration(DB,snapshot,grant,attempt(n),now);assert.equal(p.ok,true);return {...p, snapshot,grant};
}
async function submit(DB,n=1){
  const {record,snapshot,grant}=await reserve(DB,n);
  const r=await submitManagedRegistration(DB,record,snapshot,grant,NOW+1);assert.equal(r.ok,true);return {...r,snapshot,grant};
}
async function challenge({id="sub-1",time=NOW+3,broadcaster="100",bot="200",callback=CALLBACK}={}){
  const stamp=new Date(time).toISOString(),delivery="delivery-a";
  const body=JSON.stringify({challenge:"challenge-a",subscription:{id,status:"webhook_callback_verification_pending",type:"channel.chat.message",version:"1",condition:{broadcaster_user_id:broadcaster,user_id:bot},transport:{method:"webhook",callback}}});
  const enc=new TextEncoder();const key=await crypto.subtle.importKey("raw",enc.encode(SECRET),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const sig=Buffer.from(await crypto.subtle.sign("HMAC",key,enc.encode(delivery+stamp+body))).toString("hex");
  return verifyTwitchChatbotEventSub(new Request(CALLBACK,{method:"POST",headers:{"Twitch-Eventsub-Message-Id":delivery,"Twitch-Eventsub-Message-Timestamp":stamp,"Twitch-Eventsub-Message-Signature":"sha256="+sig,"Twitch-Eventsub-Message-Type":"webhook_callback_verification","Twitch-Eventsub-Subscription-Type":"channel.chat.message","Twitch-Eventsub-Subscription-Version":"1"},body}),SECRET,NOW+3);
}
test("candidate is additive, repeatable; connection generations change only for relevant lineage changes",async()=>{
  const {db,DB}=setup();
  const old=await proof(DB);
  db.exec(candidate);assert.equal((await proof(DB)).snapshot.channelGeneration,old.snapshot.channelGeneration);
  db.exec("UPDATE site_twitch_connections SET last_validated_at='now',updated_at='now' WHERE site_id='site-a'");
  assert.equal((await proof(DB)).snapshot.channelGeneration,old.snapshot.channelGeneration);
  db.exec("UPDATE site_twitch_connections SET access_token_ciphertext='fresh-encrypted' WHERE site_id='site-a'");
  const updated=await proof(DB);assert.notEqual(updated.snapshot.channelGeneration,old.snapshot.channelGeneration);
  db.exec("UPDATE site_twitch_connections SET access_token_ciphertext='encrypted-token-a' WHERE site_id='site-a'");
  const restored=await proof(DB);assert.notEqual(restored.snapshot.channelGeneration,old.snapshot.channelGeneration);assert.notEqual(restored.snapshot.channelGeneration,updated.snapshot.channelGeneration);
  db.exec("DELETE FROM site_twitch_connections WHERE site_id='site-c'");
  assert.equal((await readManagedRegistrationChannel(DB,"site-c")).channel,null);
  assert.equal(db.prepare("PRAGMA foreign_key_check").all().length,0);
});
test("atomic reservation rejects competing site and globally identical app/channel/identity, other site distinct channel is independent",async()=>{
  const {DB}=setup();const {snapshot,grant}=await proof(DB);
  const [a,b]=await Promise.all([reserveManagedRegistration(DB,snapshot,grant,attempt(1),NOW),reserveManagedRegistration(DB,snapshot,grant,attempt(2),NOW)]);
  assert.equal([a,b].filter(x=>x.ok).length,1);const winner=[a,b].find(x=>x.ok).record;
  const other=await proof(DB,"site-b");
  assert.equal((await reserveManagedRegistration(DB,other.snapshot,other.grant,attempt(3),NOW)).code,"storage_conflict");
  assert.equal((await readManagedRegistrationAttempt(DB,"site-b",winner.attemptId)).record,null);
  assert.equal((await readCurrentManagedRegistration(DB,"site-b")).record,null);
  const c=await reserve(DB,4,NOW,"site-c");assert.equal(c.record.siteId,"site-c");
  assert.doesNotMatch(JSON.stringify({a,b,c}),/encrypted-token|encrypted-central|operator-iv/);
});
test("only winning full CAS can dispatch; generation, scope, operator state, legacy conflict are fenced at the DB",async()=>{
  for(const sql of ["UPDATE site_twitch_connections SET scopes_json='[]' WHERE site_id='site-a'","UPDATE site_twitch_connections SET refresh_lock_token='lock' WHERE site_id='site-a'","UPDATE twitch_managed_bot_operator_grant SET generation=2","UPDATE twitch_managed_bot_operator_grant SET status='refreshing'","UPDATE twitch_managed_bot_operator_grant SET next_validation_due_at="+NOW,"INSERT INTO bot_connections VALUES('site-a','active')","INSERT INTO chatbot_subscriptions VALUES('site-a','registering')"]){
    const {db,DB}=setup(), {record,snapshot,grant}=await reserve(DB);db.exec(sql);
    assert.equal((await submitManagedRegistration(DB,record,snapshot,grant,NOW+1)).code,"storage_conflict");
    assert.equal((await readCurrentManagedRegistration(DB,"site-a")).record.state,"reserved");
  }
  const {DB}=setup(),{record,snapshot,grant}=await reserve(DB);
  const forged={...record,updatedAtMs:record.updatedAtMs+1};
  assert.equal((await submitManagedRegistration(DB,forged,snapshot,grant,NOW+1)).code,"storage_conflict");
  const results=await Promise.all([submitManagedRegistration(DB,record,snapshot,grant,NOW+1),submitManagedRegistration(DB,record,snapshot,grant,NOW+1)]);
  assert.equal(results.filter(x=>x.ok).length,1);assert.equal(results.filter(x=>x.intent).length,1);
});
test("only signed, bound challenge delivered after winning version CAS; retries use fresh record",async()=>{
  const {DB}=setup(),{record,snapshot}=await submit(DB);
  const e=await challenge();
  assert.equal((await persistManagedRegistrationChallenge(DB,record,snapshot,e,NOW+3)).code,"challenge_unbound");
  const r=await persistManagedRegistrationObservation(DB,record,snapshot,obs(1),NOW+2);assert.equal(r.ok,true);
  assert.equal((await persistManagedRegistrationChallenge(DB,r.record,snapshot,{...e},NOW+3)).code,"provider_mismatch");
  const writes=await Promise.all([persistManagedRegistrationChallenge(DB,r.record,snapshot,e,NOW+3),persistManagedRegistrationChallenge(DB,r.record,snapshot,e,NOW+3)]);
  const winner=writes.find(x=>x.ok);assert.equal(winner.challenge,"challenge-a");assert.equal(writes.filter(x=>x.challenge).length,1);
  const current=(await readCurrentManagedRegistration(DB,"site-a")).record;
  assert.equal(current.state,"verified");assert.doesNotMatch(JSON.stringify(current),/challenge-a/);
  const retry=await persistManagedRegistrationChallenge(DB,current,snapshot,e,NOW+4);assert.equal(retry.ok,true);
});
test("expired reserved state is safe to cancel and re-reserve; uncertain submitted state never releases unique blocker",async()=>{
  const {db,DB}=setup(),{record,snapshot,grant}=await reserve(DB);
  assert.equal((await cancelExpiredManagedReservation(DB,record,NOW+1)).code,"stale");
  assert.equal((await submitManagedRegistration(DB,record,snapshot,grant,record.expiresAtMs)).code,"stale");
  const cancelled=await cancelExpiredManagedReservation(DB,record,record.expiresAtMs);assert.equal(cancelled.record.state,"cancelled");
  assert.equal((await readCurrentManagedRegistration(DB,"site-a")).record,null);
  assert.equal((await readManagedRegistrationAttempt(DB,"site-a",record.attemptId)).record.state,"cancelled");
  const {record:newRecord,snapshot:newSnapshot,grant:newGrant}=await reserve(DB,2,NOW+120001);
  const sent=await submitManagedRegistration(DB,newRecord,newSnapshot,newGrant,NOW+120002);assert.equal(sent.ok,true);
  db.exec("UPDATE site_twitch_connections SET status='revoked' WHERE site_id='site-a'");
  assert.equal((await cancelExpiredManagedReservation(DB,sent.record,sent.record.expiresAtMs)).code,"state_conflict");
  const frozen=await freezeManagedRegistration(DB,sent.record,sent.record.expiresAtMs);assert.equal(frozen.record.state,"uncertain");
  assert.equal((await readCurrentManagedRegistration(DB,"site-a")).record.state,"uncertain");
  db.exec("UPDATE site_twitch_connections SET status='connected' WHERE site_id='site-a'");
  const latest=await proof(DB,"site-a",NOW+300000);
  assert.equal((await reserveManagedRegistration(DB,latest.snapshot,latest.grant,attempt(3),NOW+300000)).code,"storage_conflict");
});
test("direct SQL cannot rewrite durable binding, skip states, rewrite version, or lift ambiguous blocker",async()=>{
  const {db,DB}=setup(),{record}=await reserve(DB);
  const exec=sql=>assert.throws(()=>db.exec(sql),/invalid_managed_registration_transition|CHECK constraint/);
  exec("UPDATE twitch_managed_bot_registrations SET channel_generation='00000000000000000000000000000000', version=version+1");
  exec("UPDATE twitch_managed_bot_registrations SET state='verified', subscription_id='fake',version=version+1");
  exec("UPDATE twitch_managed_bot_registrations SET state='submitted',version=version+2");
  exec("UPDATE twitch_managed_bot_registrations SET state='submitted',version=version+1,updated_at_ms="+record.expiresAtMs);
  assert.throws(()=>db.exec("DELETE FROM twitch_managed_bot_registrations"),/unresolved_managed_registration/);
  assert.equal((await readCurrentManagedRegistration(DB,"site-a")).record.state,"reserved");
});
