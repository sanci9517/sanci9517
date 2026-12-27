import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
const old=readFileSync(new URL('../scripts/pending/0070_twitch_managed_viewer_rewards.sql',import.meta.url),'utf8'),draft=readFileSync(new URL('../scripts/pending/0099_twitch_viewer_web_reward_redemption.sql',import.meta.url),'utf8');
test('provisional v3 reward guard preserves exact private and signed-chat v2 predicates and adds only web evidence',()=>{
 const extract=(s,n)=>s.slice(s.indexOf('CREATE TRIGGER IF NOT EXISTS '+n),s.indexOf('\nEND;',s.indexOf('CREATE TRIGGER IF NOT EXISTS '+n))+5);
 const v2=extract(old,'chatbot_reward_reservation_guard_v2'),v3=extract(draft,'chatbot_reward_reservation_guard_v3');
 const web=" AND NOT EXISTS(SELECT 1 FROM twitch_viewer_web_reward_eligible e WHERE e.site_id=NEW.site_id AND e.redemption_id=NEW.redemption_id\n   AND e.user_id=NEW.user_id AND e.reward_id=NEW.reward_id AND e.reward_revision=NEW.reward_revision AND e.draft_revision=NEW.active_revision AND e.created_at_ms=NEW.created_at_ms AND e.expected_cost=NEW.cost AND NEW.actor_id='webviewer:'||e.user_id)";
 assert.equal(v3.replace(web,'').replace('chatbot_reward_reservation_guard_v3','chatbot_reward_reservation_guard_v2'),v2);
 assert.ok(draft.lastIndexOf('DROP TRIGGER IF EXISTS chatbot_reward_reservation_guard_v2')>draft.indexOf('CREATE TRIGGER IF NOT EXISTS twitch_viewer_web_reward_claim_apply'));
 assert.match(draft,/UNIQUE\(site_id,user_id,request_id\)/);assert.match(draft,/UNIQUE\(site_id,session_hash,validation_count\)/);
 assert.match(draft,/twitch_managed_chatbot_cost_holds/);assert.doesNotMatch(draft,/DROP TABLE|DELETE FROM|ALTER TABLE/i);
});
test('provisional independent web-redeem consent is exact current history grant and append-only',()=>{
 // This is a structure/consent test only. Full Workerd canonical claim and
 // prior signed-chat/private regressions are mandatory before any release.
 const db=new DatabaseSync(':memory:');db.exec("PRAGMA foreign_keys=ON;CREATE TABLE sites(id TEXT PRIMARY KEY,status TEXT);INSERT INTO sites VALUES('a','active'),('b','active');");
 for(const n of ['0097_twitch_viewer_identity_sessions.sql','0098_twitch_viewer_private_history_grants.sql'])db.exec(readFileSync(new URL('../scripts/pending/'+n,import.meta.url),'utf8'));
 db.exec(draft.slice(0,draft.indexOf('-- Claim is permanent idempotency evidence')));
 db.exec("INSERT INTO twitch_viewer_auth_grants VALUES('a',1,'enabled','con-a','100','attempt-a',4,1,2,'actor','req-a',1),('b',1,'enabled','con-b','101','attempt-b',4,1,2,'actor','req-b',1);");
 assert.throws(()=>db.exec("INSERT INTO twitch_viewer_web_redeem_grants VALUES('a',1,1,1,'enabled','actor','missing',2)"),/viewer_redeem_grant/);
 db.exec("INSERT INTO twitch_viewer_history_grants VALUES('a',1,1,'enabled','actor','hist-a',1);");
 assert.throws(()=>db.exec("INSERT INTO twitch_viewer_web_redeem_grants VALUES('a',1,1,2,'enabled','actor','bad-v',2)"),/viewer_redeem_version/);
 db.exec("INSERT INTO twitch_viewer_web_redeem_grants VALUES('a',1,1,1,'enabled','actor','good',2);");
 assert.throws(()=>db.exec("UPDATE twitch_viewer_web_redeem_grants SET state='revoked' WHERE site_id='a'"),/viewer_redeem_immutable/);
 db.exec("INSERT INTO twitch_viewer_web_redeem_grants VALUES('a',1,1,2,'revoked','actor','revoke',3);");
 db.exec("INSERT INTO twitch_viewer_history_grants VALUES('a',1,2,'revoked','actor','hist-a-revoke',4);");
 assert.throws(()=>db.exec("INSERT INTO twitch_viewer_web_redeem_grants VALUES('a',1,1,3,'enabled','actor','old',5)"),/viewer_redeem_grant/);
 assert.equal(db.prepare("SELECT count(*) n FROM twitch_viewer_web_redeem_grants WHERE site_id='b'").get().n,0);db.close();
});

test('provisional 0099 compiles with exact prior managed reward/identity schema and both eligibility views',()=>{
 const db=new DatabaseSync(':memory:');db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE sites(id TEXT PRIMARY KEY,name TEXT,status TEXT);
 CREATE TABLE site_domains(hostname TEXT PRIMARY KEY,site_id TEXT,status TEXT,verified_at TEXT);
 CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,display_name TEXT,role TEXT,is_active INTEGER);
 CREATE TABLE sessions(user_id TEXT,token_hash TEXT PRIMARY KEY,expires_at TEXT);
 CREATE TABLE schedule_items(id TEXT,site_id TEXT,title TEXT,platform TEXT,starts_at TEXT,status TEXT);
 CREATE TABLE twitch_eventsub_events(site_id TEXT,broadcaster_id TEXT,event_type TEXT,event_json TEXT,received_at TEXT,occurred_at TEXT);
 CREATE TABLE site_twitch_connections(id TEXT PRIMARY KEY,site_id TEXT UNIQUE REFERENCES sites(id),broadcaster_id TEXT,status TEXT,scopes_json TEXT,access_token_ciphertext TEXT,access_token_iv TEXT,refresh_token_ciphertext TEXT,refresh_token_iv TEXT,access_token_expires_at TEXT,last_validated_at TEXT,updated_at TEXT,refresh_lock_token TEXT,broadcaster_login TEXT);
 INSERT INTO users VALUES('admin-a','a@example.invalid','A','admin',1),('admin-b','b@example.invalid','B','admin',1);`);
 const base=['0026_site_memberships','0043_chatbot_foundation','0044_chatbot_automation','0045_chatbot_rewards','0054_twitch_managed_bot_registration','0055_twitch_managed_bot_operator_grant','0057_twitch_managed_bot_registration_correlation','0058_twitch_managed_chatbot_commands','0060_twitch_managed_registration_recovery','0061_twitch_managed_registration_paired_recovery','0067_twitch_managed_registration_reconnect_recovery','0065_twitch_managed_chatbot_loyalty','0059_twitch_managed_chatbot_timers','0068_twitch_managed_global_send_budget','0069_twitch_managed_operator_same_epoch_refresh','0070_twitch_managed_viewer_rewards','0071_twitch_managed_cost_command_escrow','0072_twitch_managed_cost_hold_review','0094_community_reward_web_grants','0096_chatbot_reward_self_status_index','0097_twitch_viewer_identity_sessions','0098_twitch_viewer_private_history_grants','0099_twitch_viewer_web_reward_redemption'];
 for(const n of base)db.exec(readFileSync(new URL('../scripts/pending/'+n+'.sql',import.meta.url),'utf8'));
 assert.deepEqual(db.prepare('SELECT * FROM twitch_viewer_web_reward_eligible LIMIT 0').all(),[]);
 assert.deepEqual(db.prepare('SELECT * FROM twitch_managed_reward_eligible LIMIT 0').all(),[]);
 assert.equal(db.prepare("SELECT name FROM sqlite_master WHERE name LIKE 'chatbot_reward_reservation_guard%'").get().name,'chatbot_reward_reservation_guard_v3');
 assert.equal(db.prepare('PRAGMA quick_check').get().quick_check,'ok');assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);db.close();
});
