import {expandPrivateAdminReadyPack} from '../src/core/private-admin-ready-pack.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {validNamedCounterMutationStageProof} from '../scripts/d1/named-counter-command-mutation-stage-proof.mjs';
import {validAdminOnlyCommunityStageProof,expectedAdminOnlyCommunitySchema} from '../scripts/d1/admin-only-community-stage-proof.mjs';
import {namedCounterStageExpected,validNamedCounterStageProof} from '../scripts/d1/named-counter-stage-proof.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url));
const readConfig=()=>{const c=JSON.parse(read('wrangler.jsonc'));return {...c,vars:expandPrivateAdminReadyPack(c.vars)};};
function assertPrivateAdminStage(name,path,review,manual,flag){
 const entry={name,path,sha256:createHash('sha256').update(read(path)).digest('hex')};const applied=manual.find(e=>e.name===name),candidate=review.find(e=>e.name===name),config=readConfig();
 assert.equal(entry.sha256,expectedAdminOnlyCommunitySchema(name).migrationSha256);
 if(applied){assert.deepEqual(applied,entry);assert.equal(candidate,undefined);const proof=JSON.parse(read('scripts/d1/admin-only-stage-'+name.slice(0,4)+'-acceptance.json'));assert.ok(validAdminOnlyCommunityStageProof(name,proof));if(Object.hasOwn(config.vars,flag))assert.equal(config.vars[flag],'enabled');}
 else {assert.deepEqual(candidate,entry);assert.ok(!Object.hasOwn(config.vars,flag));}
 assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));
}

test('0054, 0055, 0056, 0057, 0058, 0059, 0060 and 0061 stay exact hash-pinned applied manual and absent from review/automatic chains',()=>{
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json'));
 const names=['0054_twitch_managed_bot_registration.sql','0055_twitch_managed_bot_operator_grant.sql','0056_twitch_managed_bot_operator_oauth.sql','0057_twitch_managed_bot_registration_correlation.sql','0058_twitch_managed_chatbot_commands.sql','0059_twitch_managed_chatbot_timers.sql','0060_twitch_managed_registration_recovery.sql','0061_twitch_managed_registration_paired_recovery.sql'];
 assert.ok(review.every(x=>['0064_twitch_managed_chatbot_timer_activity_v2.sql','0065_twitch_managed_chatbot_loyalty.sql','0066_editor_site_template_library.sql','0067_twitch_managed_registration_reconnect_recovery.sql','0068_twitch_managed_global_send_budget.sql','0069_twitch_managed_operator_same_epoch_refresh.sql','0070_twitch_managed_viewer_rewards.sql','0071_twitch_managed_cost_command_escrow.sql','0072_twitch_managed_cost_hold_review.sql','0073_editor_component_revision_history.sql','0074_twitch_native_eventsub_correlation.sql','0076_media_rights_metadata.sql','0077_media_rights_lifecycle.sql','0078_media_asset_caption.sql','0080_chatbot_provider_power_events.sql','0081_twitch_managed_stream_receipts.sql','0082_chatbot_named_integer_counters.sql','0083_chatbot_named_counter_command_effects.sql','0084_chatbot_provider_ad_break.sql','0085_chatbot_provider_shoutouts.sql','0086_chatbot_provider_hype_progress.sql','0087_chatbot_provider_goals.sql','0088_community_quote_library.sql','0089_community_point_drop_drafts.sql','0090_community_point_drop_sessions.sql','0091_community_point_drop_overlay_grants.sql','0092_community_point_drop_public_grants.sql','0093_community_point_drop_chat_controls.sql','0094_community_reward_web_grants.sql','0095_community_reward_web_covers.sql','0096_chatbot_reward_self_status_index.sql','0097_twitch_viewer_identity_sessions.sql','0098_twitch_viewer_private_history_grants.sql','0099_twitch_viewer_web_reward_redemption.sql','0100_community_queue_maintenance_audit.sql','0101_community_quiz_drafts.sql','0102_community_quiz_sessions.sql','0103_community_quiz_answers.sql','0104_community_quiz_public_grants.sql','0105_community_quiz_overlay_grants.sql','0106_community_round_authoring_audit.sql','0107_community_giveaway_managed_draws.sql','0108_community_giveaway_public_grants.sql','0109_community_giveaway_overlay_grants.sql','0110_community_poll_drafts.sql','0111_community_poll_sessions.sql','0112_community_poll_votes.sql','0113_community_poll_public_grants.sql','0114_community_poll_overlay_grants.sql','0115_community_visual_choice_audit.sql','0116_community_media_request_catalog.sql','0117_community_media_requests.sql','0118_community_media_request_reviews.sql','0119_community_media_playback_grants.sql','0120_community_media_playback_usage.sql','0121_community_media_obs_grants.sql','0122_community_media_obs_transport.sql','0123_community_media_queue_priorities.sql','0124_community_media_queue_public_grants.sql','0125_community_media_obs_reports.sql','0126_community_media_now_playing_grants.sql','0127_community_tts_profile_drafts.sql','0128_community_tts_admission_grants.sql','0129_community_tts_candidates.sql','0130_community_tts_candidate_reviews.sql','0131_community_tts_speech_grants.sql','0132_community_tts_speech_claims.sql','0133_community_tts_speech_transport.sql','0134_community_subathon_clock.sql','0135_community_subathon_obs_grants.sql','0136_community_subathon_event_grants.sql','0137_community_subathon_event_receipts.sql','0138_twitch_managed_provider_source_attempts.sql','0139_managed_obs_test_display_receipts.sql','0140_managed_provider_overlay_alerts.sql','0141_managed_raid_source_and_overlay.sql','0142_managed_obs_visual_presets.sql'].includes(x.name)));
 const entries=manual.filter(x=>names.includes(x.name));assert.deepEqual(entries.map(x=>x.name),names);
 for(const entry of entries){
  assert.equal(entry.path,'scripts/pending/'+entry.name);
  assert.equal(entry.sha256,createHash('sha256').update(read(entry.path)).digest('hex'));
  assert.ok(!review.some(e=>e.name===entry.name));
  assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(entry.name));
 }
});

 test('0064 activity schema stays exact, additive and manual-only; reviewed candidates cannot enable runtime',()=>{
 const name='0064_twitch_managed_chatbot_timer_activity_v2.sql',path='scripts/pending/'+name;
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json')),config=readConfig();
 const candidate=review.find(x=>x.name===name),applied=manual.find(x=>x.name===name);
 assert.notEqual(Boolean(candidate),Boolean(applied));assert.deepEqual(candidate??applied,{name,path,sha256:createHash('sha256').update(read(path)).digest('hex')});
 assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));
 if(candidate)assert.notEqual(config.vars.TWITCH_MANAGED_BOT_TIMER_ACTIVITY_SCHEMA_READY,'enabled');
 else assert.equal(config.vars.TWITCH_MANAGED_BOT_TIMER_ACTIVITY_SCHEMA_READY,'enabled');
 });

test('0065 loyalty schema stays exact, additive and manual-only; reviewed candidates cannot enable runtime',()=>{
 const name='0065_twitch_managed_chatbot_loyalty.sql',path='scripts/pending/'+name;
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json')),config=readConfig();
 const candidate=review.find(x=>x.name===name),applied=manual.find(x=>x.name===name);
 assert.notEqual(Boolean(candidate),Boolean(applied));
 assert.deepEqual(candidate??applied,{name,path,sha256:createHash('sha256').update(read(path)).digest('hex')});
 assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));
 if(candidate)assert.notEqual(config.vars.TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY,'enabled');
 else assert.equal(config.vars.TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY,'enabled');
});

 test("0067 recovery is exact manual-only",()=>{const name="0067_twitch_managed_registration_reconnect_recovery.sql",path="scripts/pending/"+name;const manual=JSON.parse(read("scripts/d1/manual-migrations.json")),review=JSON.parse(read("scripts/d1/review-only-candidates.json"));const entries=[...manual,...review].filter(e=>e.name===name);assert.deepEqual(entries,[{name,path,sha256:createHash("sha256").update(read(path)).digest("hex")}]);assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));});

test("0069 exact manual-only trigger replacement is hash-pinned; no data deletion",()=>{const name="0069_twitch_managed_operator_same_epoch_refresh.sql",path="scripts/pending/"+name;const manual=JSON.parse(read("scripts/d1/manual-migrations.json")),review=JSON.parse(read("scripts/d1/review-only-candidates.json"));const sql=read(path).toString();assert.deepEqual([...manual,...review].filter(e=>e.name===name),[{name,path,sha256:createHash("sha256").update(sql).digest("hex")}]);assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));assert.equal((sql.match(/DROP TRIGGER/g)||[]).length,1);assert.match(sql,/DROP TRIGGER IF EXISTS twitch_managed_operator_refresh_continuity_transition;/);assert.ok(sql.indexOf("CREATE TRIGGER IF NOT EXISTS twitch_managed_operator_refresh_continuity_transition_v2")<sql.indexOf("DROP TRIGGER"));assert.doesNotMatch(sql,/DROP\s+(?:TABLE|INDEX)|DELETE\s+FROM|TRUNCATE|UPDATE\s+twitch_managed_bot_operator_grant\s+SET/i);});

 test('0070 managed viewer rewards is exact manual-only; readiness requires applied ledger',()=>{
 const name='0070_twitch_managed_viewer_rewards.sql',path='scripts/pending/'+name,sql=read(path).toString();
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json')),config=readConfig();
 const candidate=review.find(x=>x.name===name),applied=manual.find(x=>x.name===name);assert.notEqual(Boolean(candidate),Boolean(applied));assert.deepEqual(candidate??applied,{name,path,sha256:createHash('sha256').update(sql).digest('hex')});if(candidate)assert.notEqual(config.vars.TWITCH_MANAGED_BOT_VIEWER_REWARDS_SCHEMA_READY,'enabled');else assert.equal(config.vars.TWITCH_MANAGED_BOT_VIEWER_REWARDS_SCHEMA_READY,'enabled');assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));
 assert.equal((sql.match(/DROP TRIGGER/g)||[]).length,1);assert.match(sql,/DROP TRIGGER IF EXISTS chatbot_reward_reservation_guard;/);assert.ok(sql.indexOf('CREATE TRIGGER IF NOT EXISTS chatbot_reward_reservation_guard_v2')<sql.indexOf('DROP TRIGGER'));assert.doesNotMatch(sql,/DROP\s+(?:TABLE|INDEX)|DELETE\s+FROM|TRUNCATE/i);
 });

test('0071 escrow primitive is verified manual-only, exact and absent from runtime/automatic chains',()=>{
 const name='0071_twitch_managed_cost_command_escrow.sql',path='scripts/pending/'+name,sql=read(path).toString();
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json')),config=readConfig();
 assert.deepEqual(manual.find(x=>x.name===name),{name,path,sha256:createHash('sha256').update(sql).digest('hex')});
 assert.ok(!review.some(x=>x.name===name));assert.notEqual(config.vars.TWITCH_MANAGED_BOT_COST_COMMANDS_SCHEMA_READY,'enabled');
 assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));assert.doesNotMatch(sql,/DROP\s+(?:TABLE|INDEX|TRIGGER)|DELETE\s+FROM|TRUNCATE/i);
});


test('0072 audited cost hold review stays exact verified manual-only, fail-closed and outside automatic migration chain',()=>{
 const name='0072_twitch_managed_cost_hold_review.sql',path='scripts/pending/'+name,sql=read(path).toString();
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json')),config=readConfig();
 assert.deepEqual(manual.find(x=>x.name===name),{name,path,sha256:createHash('sha256').update(sql).digest('hex')});
 assert.ok(!review.some(x=>x.name===name));assert.equal(config.vars.TWITCH_MANAGED_BOT_COST_HOLD_REVIEW_SCHEMA_READY,'enabled');assert.equal(config.vars.TWITCH_MANAGED_BOT_COST_COMMAND_RUNTIME_READY,'enabled');for(const flag of ['SITE_MEMBERSHIP_ENFORCEMENT','TWITCH_MANAGED_BOT_LOYALTY_SCHEMA_READY','TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY','TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY'])assert.equal(config.vars[flag],'enabled');
 assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));
 assert.equal((sql.match(/DROP TRIGGER/g)||[]).length,1);assert.match(sql,/DROP TRIGGER IF EXISTS twitch_managed_cost_hold_update;/);
 assert.ok(sql.indexOf('CREATE TRIGGER IF NOT EXISTS twitch_managed_cost_review_apply')<sql.indexOf('DROP TRIGGER'));
 assert.doesNotMatch(sql,/DROP\s+(?:TABLE|INDEX)|DELETE\s+FROM|TRUNCATE/i);
});

 test('0080 Power-up EventSub is exact manual-only, not applied or automatic',()=>{
 const name='0080_chatbot_provider_power_events.sql',path='scripts/pending/'+name;
 const manual=JSON.parse(read('scripts/d1/manual-migrations.json')),review=JSON.parse(read('scripts/d1/review-only-candidates.json'));
 assert.deepEqual(review.filter(e=>e.name===name),[{name,path,sha256:createHash('sha256').update(read(path)).digest('hex')}]);
 assert.ok(!manual.some(e=>e.name===name));assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));
 assert.doesNotMatch(read(path).toString(),/DROP\s+(?:TABLE|INDEX|VIEW|TRIGGER)|DELETE\s+FROM|ALTER\s+TABLE/i);
 });

test('0081 managed stream receipt is hash-pinned applied manual-only and readiness requires exact stage evidence',()=>{
 const name='0081_twitch_managed_stream_receipts.sql',path='scripts/pending/'+name;
 const manual=JSON.parse(read('scripts/d1/manual-migrations.json')),review=JSON.parse(read('scripts/d1/review-only-candidates.json')),config=readConfig();
 assert.deepEqual(manual.filter(e=>e.name===name),[{name,path,sha256:createHash('sha256').update(read(path)).digest('hex')}]);
 assert.ok(!review.some(e=>e.name===name));assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));if(config.vars.TWITCH_MANAGED_BOT_STREAM_FLOW_READY==='enabled'){
 const proof=JSON.parse(read('scripts/d1/managed-stream-stage-acceptance.json'));
 assert.deepEqual(proof,{migrationSha256:createHash('sha256').update(read(path)).digest('hex'),schemaObjectsVerified:12,ledgerEntriesVerified:1,nativeEventTypes:['stream.offline','stream.online'],providerEnabledCount:2,exactSignedMatches:2,currentConnectedSites:1,activeStreamRules:0,activeStreamReceipts:0,providerCost:0,draftActivationRequired:true,naturalEventAcceptance:'open',actualManagedEffectAcceptance:'open'});
 assert.equal(config.vars.TWITCH_EVENTSUB_CORRELATION_READY,'enabled');
 assert.equal(config.vars.TWITCH_EVENTSUB_DELIVERY_READY,'enabled');
 }
 assert.doesNotMatch(read(path).toString(),/DROP\s+(?:TABLE|INDEX|VIEW|TRIGGER)|DELETE\s+FROM|ALTER\s+TABLE/i);
});

test('0082 exact additive named counter schema is verified manual-only; admin readiness pins direct proof',()=>{
 const name='0082_chatbot_named_integer_counters.sql',path='scripts/pending/'+name;
 const manual=JSON.parse(read('scripts/d1/manual-migrations.json')),review=JSON.parse(read('scripts/d1/review-only-candidates.json')),config=readConfig();
 assert.deepEqual(manual.filter(e=>e.name===name),[{name,path,sha256:createHash('sha256').update(read(path)).digest('hex')}]);
 assert.ok(!review.some(e=>e.name===name));assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));
 const proof=JSON.parse(read('scripts/d1/named-counter-stage-acceptance.json'));assert.ok(validNamedCounterStageProof(proof));assert.equal(proof.migrationSha256,createHash('sha256').update(read(path)).digest('hex'));
 assert.deepEqual(proof,namedCounterStageExpected);
 for(const field of Object.keys(proof)){const missing={...proof};delete missing[field];assert.equal(validNamedCounterStageProof(missing),false,field);const corrupt={...proof,[field]:null};assert.equal(validNamedCounterStageProof(corrupt),false,field);}
 assert.equal(validNamedCounterStageProof({...proof,unverified:true}),false);assert.equal(validNamedCounterStageProof(null),false);assert.equal(validNamedCounterStageProof({...proof,chatMutationReady:true}),false);
 if(config.vars.TWITCH_MANAGED_BOT_NAMED_COUNTER_READY==='enabled'){
  assert.equal(config.vars.SITE_MEMBERSHIP_ENFORCEMENT,'enabled');assert.equal(config.vars.SITE_SCOPED_SETTINGS_ENABLED,'enabled');assert.equal(config.vars.TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY,'enabled');
 }
 const sql=read(path).toString();assert.doesNotMatch(sql,/DROP\s+(?:TABLE|TRIGGER|INDEX)|ALTER\s+TABLE|TRUNCATE/i);assert.equal((sql.match(/DELETE FROM chatbot_named_counter_history/g)||[]).length,1);assert.equal((sql.match(/DELETE FROM chatbot_named_counter_quota/g)||[]).length,1);assert.match(sql,/revision<NEW.revision-99/);
});

test('0083 exact named counter effects manually verified; stage proof and owner-only gate independent',()=>{
 const name='0083_chatbot_named_counter_command_effects.sql',path='scripts/pending/'+name;
 const manual=JSON.parse(read('scripts/d1/manual-migrations.json')),review=JSON.parse(read('scripts/d1/review-only-candidates.json')),config=readConfig(),sql=read(path).toString();
 assert.deepEqual(manual.filter(e=>e.name===name),[{name,path,sha256:createHash('sha256').update(sql).digest('hex')}]);
 assert.equal(review.some(e=>e.name===name),false);assert.equal(readdirSync(new URL('../migrations/',import.meta.url)).includes(name),false);
 const proof=JSON.parse(read('scripts/d1/named-counter-command-mutation-stage-acceptance.json'));assert.ok(validNamedCounterMutationStageProof(proof));
 for(const field of Object.keys(proof)){const missing={...proof};delete missing[field];assert.equal(validNamedCounterMutationStageProof(missing),false,field);assert.equal(validNamedCounterMutationStageProof({...proof,[field]:null}),false,field);}
 assert.equal(validNamedCounterMutationStageProof({...proof,unverified:true}),false);assert.equal(validNamedCounterMutationStageProof({...proof,actualChatMutationAcceptance:"closed"}),false);
 assert.equal(config.vars.TWITCH_MANAGED_BOT_NAMED_COUNTER_COMMAND_MUTATION_READY,'enabled');
 for(const flag of ['TWITCH_MANAGED_BOT_NAMED_COUNTER_READY','TWITCH_MANAGED_BOT_NAMED_COUNTER_COMMAND_READ_READY','TWITCH_MANAGED_BOT_COMMAND_RUNTIME_READY','SITE_MEMBERSHIP_ENFORCEMENT','SITE_SCOPED_SETTINGS_ENABLED','TWITCH_MANAGED_BOT_TENANT_RUNTIME_READY'])assert.equal(config.vars[flag],'enabled');
 assert.equal(config.vars.SITE_TENANT_ADMIN_ENABLED,undefined);
 assert.match(sql,/CREATE TABLE IF NOT EXISTS chatbot_named_counter_command_effects/);assert.match(sql,/CREATE TRIGGER IF NOT EXISTS chatbot_named_counter_command_effect_apply/);assert.doesNotMatch(sql,/DROP\s+(?:TABLE|INDEX|TRIGGER)|DELETE\s+FROM|ALTER\s+TABLE/i);
});

test("0084 ad break observation remains additive review-only and absent from automatic/applied chains",()=>{
 const name="0084_chatbot_provider_ad_break.sql",path="scripts/pending/"+name;
 const review=JSON.parse(read("scripts/d1/review-only-candidates.json")),manual=JSON.parse(read("scripts/d1/manual-migrations.json"));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash("sha256").update(read(path)).digest("hex")});
 assert.ok(!manual.some(x=>x.name===name));
 assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));
 assert.doesNotMatch(read(path).toString(),/\bDROP\s|ALTER\s+TABLE|INSERT\s+INTO/i);
});

test("0085 shoutout observation remains additive review-only and absent from automatic/applied chains",()=>{
 const name="0085_chatbot_provider_shoutouts.sql",path="scripts/pending/"+name;
 const review=JSON.parse(read("scripts/d1/review-only-candidates.json")),manual=JSON.parse(read("scripts/d1/manual-migrations.json"));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash("sha256").update(read(path)).digest("hex")});
 assert.ok(!manual.some(x=>x.name===name));
 assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));
 assert.doesNotMatch(read(path).toString(),/\bDROP\s|ALTER\s+TABLE|INSERT\s+INTO/i);
});

test("0086 Hype Train progress remains additive review-only and absent from automatic/applied chains",()=>{
 const name="0086_chatbot_provider_hype_progress.sql",path="scripts/pending/"+name;
 const review=JSON.parse(read("scripts/d1/review-only-candidates.json")),manual=JSON.parse(read("scripts/d1/manual-migrations.json"));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash("sha256").update(read(path)).digest("hex")});
 assert.ok(!manual.some(x=>x.name===name));
 assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));
 assert.doesNotMatch(read(path).toString(),/\bDROP\s|ALTER\s+TABLE|INSERT\s+INTO/i);
});

test("0087 Creator Goal observation remains additive review-only and absent from automatic/applied chains",()=>{
 const name="0087_chatbot_provider_goals.sql",path="scripts/pending/"+name;
 const review=JSON.parse(read("scripts/d1/review-only-candidates.json")),manual=JSON.parse(read("scripts/d1/manual-migrations.json"));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash("sha256").update(read(path)).digest("hex")});
 assert.ok(!manual.some(x=>x.name===name));
 assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));
 assert.doesNotMatch(read(path).toString(),/\bDROP\s|ALTER\s+TABLE|INSERT\s+INTO/i);
});

test('0088 exact private admin-only schema remains gated by independent manual acceptance',()=>{
 const name="0088_community_quote_library.sql",path="scripts/pending/"+name,sql=read(path).toString();
 const review=JSON.parse(read("scripts/d1/review-only-candidates.json")),manual=JSON.parse(read("scripts/d1/manual-migrations.json"));
 assertPrivateAdminStage(name,path,review,manual,"CREATOR_QUOTE_LIBRARY_READY");


 assert.equal((sql.match(/DELETE FROM community_quote_quota WHERE[^;]*;/g)||[]).length,2);
 assert.doesNotMatch(sql.replace(/DELETE FROM community_quote_quota WHERE[^;]*;/g,""),/\bDROP\s|ALTER\s+TABLE|DELETE\s+FROM|TRUNCATE/i);

 assert.ok(!Object.hasOwn(JSON.parse(read("wrangler.jsonc")).vars,"TWITCH_MANAGED_BOT_QUOTE_COMMAND_READY"));
 assert.ok(!Object.hasOwn(JSON.parse(read("wrangler.jsonc")).vars,"TWITCH_PRIVATE_BOT_QUOTE_COMMAND_READY"));
});

test('0089 exact private admin-only schema remains gated by independent manual acceptance',()=>{
 const name="0089_community_point_drop_drafts.sql",path="scripts/pending/"+name,sql=read(path).toString();
 const review=JSON.parse(read("scripts/d1/review-only-candidates.json")),manual=JSON.parse(read("scripts/d1/manual-migrations.json"));
 assertPrivateAdminStage(name,path,review,manual,"CREATOR_POINT_DROP_DRAFT_READY");
 assert.equal((sql.match(/DELETE FROM community_point_drop_draft_quota WHERE[^;]*;/g)||[]).length,2);
 assert.doesNotMatch(sql.replace(/DELETE FROM community_point_drop_draft_quota WHERE[^;]*;/g,""),/\bDROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|ALTER\s+TABLE|DELETE\s+FROM|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger/i);

});

test("0090 point drop session/claim schema remains reviewed and readiness absent; only canonical virtual ledger append",()=>{
 const name="0090_community_point_drop_sessions.sql",path="scripts/pending/"+name,sql=read(path).toString();
 const review=JSON.parse(read("scripts/d1/review-only-candidates.json")),manual=JSON.parse(read("scripts/d1/manual-migrations.json"));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash("sha256").update(read(path)).digest("hex")});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));assert.doesNotMatch(sql,/\bDROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|ALTER\s+TABLE|DELETE\s+FROM|TRUNCATE/i);assert.equal((sql.match(/INSERT INTO chatbot_loyalty_ledger/g)||[]).length,1);assert.match(sql,/AFTER INSERT ON community_point_drop_claims/);assert.ok(!Object.hasOwn(JSON.parse(read("wrangler.jsonc")).vars,"TWITCH_MANAGED_BOT_POINT_DROP_READY"));
});

test("0091 OBS consent schema is hash-pinned review-only and no provider or ledger write",()=>{
 const name="0091_community_point_drop_overlay_grants.sql",path="scripts/pending/"+name,sql=read(path).toString();
 const review=JSON.parse(read("scripts/d1/review-only-candidates.json")),manual=JSON.parse(read("scripts/d1/manual-migrations.json"));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash("sha256").update(read(path)).digest("hex")});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));assert.doesNotMatch(sql,/\bDROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|ALTER\s+TABLE|DELETE\s+FROM|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger/i);
 assert.ok(!Object.hasOwn(JSON.parse(read("wrangler.jsonc")).vars,"TWITCH_MANAGED_BOT_POINT_DROP_OVERLAY_READY"));
});

test("0092 public display consent schema separate, review-only and no provider or ledger write",()=>{
 const name="0092_community_point_drop_public_grants.sql",path="scripts/pending/"+name,sql=read(path).toString();
 const review=JSON.parse(read("scripts/d1/review-only-candidates.json")),manual=JSON.parse(read("scripts/d1/manual-migrations.json"));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash("sha256").update(read(path)).digest("hex")});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));assert.doesNotMatch(sql,/\bDROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|ALTER\s+TABLE|DELETE\s+FROM|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger/i);
 assert.ok(!Object.hasOwn(JSON.parse(read("wrangler.jsonc")).vars,"TWITCH_MANAGED_BOT_POINT_DROP_PUBLIC_READY"));assert.doesNotMatch(sql,/overlay_grants/);
});

test("0093 signed chat control and receipts review-only, no provider/loyalty write",()=>{
 const name="0093_community_point_drop_chat_controls.sql",path="scripts/pending/"+name,sql=read(path).toString();
 const review=JSON.parse(read("scripts/d1/review-only-candidates.json")),manual=JSON.parse(read("scripts/d1/manual-migrations.json"));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash("sha256").update(read(path)).digest("hex")});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));assert.doesNotMatch(sql,/\bDROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|ALTER\s+TABLE|DELETE\s+FROM|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger/i);
 assert.ok(!Object.hasOwn(JSON.parse(read("wrangler.jsonc")).vars,"TWITCH_MANAGED_BOT_POINT_DROP_CHAT_CONTROL_READY"));
});

test("0094 exact reward web grants append-only review-only and absent readiness",()=>{
 const name="0094_community_reward_web_grants.sql",path="scripts/pending/"+name,sql=read(path).toString();
 const review=JSON.parse(read("scripts/d1/review-only-candidates.json")),manual=JSON.parse(read("scripts/d1/manual-migrations.json"));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash("sha256").update(read(path)).digest("hex")});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));assert.doesNotMatch(sql,/\bDROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|ALTER\s+TABLE|DELETE\s+FROM|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger/i);
 assert.ok(!Object.hasOwn(JSON.parse(read("wrangler.jsonc")).vars,"TWITCH_MANAGED_BOT_REWARD_WEB_READY"));
});

test("0095 reward web raster covers append-only review-only and absent readiness",()=>{
 const name="0095_community_reward_web_covers.sql",path="scripts/pending/"+name,sql=read(path).toString();
 const review=JSON.parse(read("scripts/d1/review-only-candidates.json")),manual=JSON.parse(read("scripts/d1/manual-migrations.json"));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash("sha256").update(read(path)).digest("hex")});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));assert.doesNotMatch(sql,/\bDROP\s+(?:TABLE|TRIGGER|INDEX|VIEW)|ALTER\s+TABLE|DELETE\s+FROM|TRUNCATE|INSERT\s+INTO\s+chatbot_loyalty_ledger/i);
 assert.ok(!Object.hasOwn(JSON.parse(read("wrangler.jsonc")).vars,"TWITCH_MANAGED_BOT_REWARD_WEB_COVER_READY"));
});

test("0096 self-only bounded read index review-only, no flag",()=>{
 const name="0096_chatbot_reward_self_status_index.sql",path="scripts/pending/"+name,sql=read(path).toString();
 const review=JSON.parse(read("scripts/d1/review-only-candidates.json")),manual=JSON.parse(read("scripts/d1/manual-migrations.json"));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash("sha256").update(read(path)).digest("hex")});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));assert.match(sql,/CREATE INDEX IF NOT EXISTS chatbot_reward_self_status_recent/);assert.doesNotMatch(sql,/\b(?:DROP|ALTER|DELETE|INSERT|UPDATE)\b/i);assert.ok(!Object.hasOwn(JSON.parse(read("wrangler.jsonc")).vars,"TWITCH_MANAGED_BOT_REWARD_STATUS_READY"));
});

test("0097 viewer identity review-only and absent production credentials/flags",()=>{
 const name="0097_twitch_viewer_identity_sessions.sql",path="scripts/pending/"+name,sql=read(path).toString();
 const review=JSON.parse(read("scripts/d1/review-only-candidates.json")),manual=JSON.parse(read("scripts/d1/manual-migrations.json"));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash("sha256").update(read(path)).digest("hex")});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));assert.doesNotMatch(sql,/\b(?:DROP\s+TABLE|ALTER\s+TABLE|DELETE\s+FROM|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i);for(const k of ["TWITCH_VIEWER_AUTH_READY","TWITCH_VIEWER_CLIENT_ID","TWITCH_VIEWER_CLIENT_SECRET","TWITCH_VIEWER_REDIRECTS","TWITCH_VIEWER_SESSION_KEY"])assert.ok(!Object.hasOwn(JSON.parse(read("wrangler.jsonc")).vars,k));
});

test("0098 private viewer history grant review-only and absent readiness",()=>{
 const name="0098_twitch_viewer_private_history_grants.sql",path="scripts/pending/"+name,sql=read(path).toString();
 const review=JSON.parse(read("scripts/d1/review-only-candidates.json")),manual=JSON.parse(read("scripts/d1/manual-migrations.json"));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash("sha256").update(read(path)).digest("hex")});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));assert.doesNotMatch(sql,/\b(?:DROP\s+TABLE|ALTER\s+TABLE|DELETE\s+FROM|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i);assert.ok(!Object.hasOwn(JSON.parse(read("wrangler.jsonc")).vars,"TWITCH_VIEWER_REWARD_HISTORY_READY"));
});

test("0099 web viewer reward review-only, exact guard replacement, no readiness",()=>{
 const name="0099_twitch_viewer_web_reward_redemption.sql",path="scripts/pending/"+name,sql=read(path).toString();
 const review=JSON.parse(read("scripts/d1/review-only-candidates.json")),manual=JSON.parse(read("scripts/d1/manual-migrations.json"));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash("sha256").update(read(path)).digest("hex")});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));assert.doesNotMatch(sql,/\b(?:DROP\s+TABLE|ALTER\s+TABLE|DELETE\s+FROM|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i);assert.deepEqual([...sql.matchAll(/DROP\s+TRIGGER\s+IF\s+EXISTS\s+([a-z0-9_]+)/gi)].map(m=>m[1]),["chatbot_reward_reservation_guard_v2"]);assert.ok(!Object.hasOwn(JSON.parse(read("wrangler.jsonc")).vars,"TWITCH_VIEWER_WEB_REDEEM_READY"));
});

test("0100 queue maintenance trigger and audit remain review-only with readiness absent",()=>{
 const name="0100_community_queue_maintenance_audit.sql",path="scripts/pending/"+name,sql=read(path).toString();
 const review=JSON.parse(read("scripts/d1/review-only-candidates.json")),manual=JSON.parse(read("scripts/d1/manual-migrations.json"));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash("sha256").update(read(path)).digest("hex")});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));assert.doesNotMatch(sql,/\b(?:DROP\s+TABLE|ALTER\s+TABLE|DELETE\s+FROM|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i);
 assert.ok(!Object.hasOwn(JSON.parse(read("wrangler.jsonc")).vars,"TWITCH_MANAGED_BOT_QUEUE_MAINTENANCE_READY"));
 assert.match(sql,/changes\(\)<>NEW.expected_count/);assert.match(sql,/status='waiting'/);assert.match(sql,/REFERENCES community_rounds\(id\) ON DELETE CASCADE/);
});

test('0101 exact private admin-only schema remains gated by independent manual acceptance',()=>{
 const name="0101_community_quiz_drafts.sql",path="scripts/pending/"+name,sql=read(path).toString();
 const review=JSON.parse(read("scripts/d1/review-only-candidates.json")),manual=JSON.parse(read("scripts/d1/manual-migrations.json"));
 assertPrivateAdminStage(name,path,review,manual,"CREATOR_QUIZ_DRAFT_READY");
 assert.doesNotMatch(sql,/\b(?:DROP\s+TABLE|ALTER\s+TABLE|DELETE\s+FROM|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i);

 assert.match(sql,/quiz_revision_or_quota/);assert.match(sql,/quiz_immutable/);
});

test("0102 risk-free local quiz session control review-only with readiness absent",()=>{
 const name="0102_community_quiz_sessions.sql",path="scripts/pending/"+name,sql=read(path).toString();
 const review=JSON.parse(read("scripts/d1/review-only-candidates.json")),manual=JSON.parse(read("scripts/d1/manual-migrations.json"));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash("sha256").update(read(path)).digest("hex")});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));assert.doesNotMatch(sql,/\b(?:DROP\s+TABLE|ALTER\s+TABLE|DELETE\s+FROM|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i);assert.ok(!Object.hasOwn(JSON.parse(read("wrangler.jsonc")).vars,"CREATOR_QUIZ_SESSION_READY"));assert.match(sql,/community_quiz_session_one_open/);
});

test("0103 one-answer signed quiz source remains review-only with no point ledger or readiness",()=>{
 const name="0103_community_quiz_answers.sql",path="scripts/pending/"+name,sql=read(path).toString();
 const review=JSON.parse(read("scripts/d1/review-only-candidates.json")),manual=JSON.parse(read("scripts/d1/manual-migrations.json"));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash("sha256").update(read(path)).digest("hex")});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));assert.doesNotMatch(sql,/\b(?:DROP\s+TABLE|ALTER\s+TABLE|DELETE\s+FROM|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i);assert.ok(!Object.hasOwn(JSON.parse(read("wrangler.jsonc")).vars,"CREATOR_QUIZ_ANSWER_READY"));assert.match(sql,/PRIMARY KEY\(site_id,session_id,viewer_id\)/);assert.match(sql,/quiz_answer_claim/);
});

test("0104 exact quiz public grant states review-only and absent readiness",()=>{
 const name="0104_community_quiz_public_grants.sql",path="scripts/pending/"+name,sql=read(path).toString();
 const review=JSON.parse(read("scripts/d1/review-only-candidates.json")),manual=JSON.parse(read("scripts/d1/manual-migrations.json"));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash("sha256").update(read(path)).digest("hex")});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));assert.doesNotMatch(sql,/\b(?:DROP\s+TABLE|ALTER\s+TABLE|DELETE\s+FROM|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i);assert.ok(!Object.hasOwn(JSON.parse(read("wrangler.jsonc")).vars,"CREATOR_QUIZ_PUBLIC_READY"));assert.match(sql,/quiz_public_revoke/);
});

test("0105 exact quiz overlay grant states review-only and absent readiness",()=>{
 const name="0105_community_quiz_overlay_grants.sql",path="scripts/pending/"+name,sql=read(path).toString();
 const review=JSON.parse(read("scripts/d1/review-only-candidates.json")),manual=JSON.parse(read("scripts/d1/manual-migrations.json"));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash("sha256").update(read(path)).digest("hex")});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));assert.doesNotMatch(sql,/\b(?:DROP\s+TABLE|ALTER\s+TABLE|DELETE\s+FROM|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i);assert.ok(!Object.hasOwn(JSON.parse(read("wrangler.jsonc")).vars,"CREATOR_QUIZ_OVERLAY_READY"));assert.match(sql,/quiz_overlay_revoke/);
});

test("0106 canonical free round authoring remains review-only and absent readiness",()=>{
 const name="0106_community_round_authoring_audit.sql",path="scripts/pending/"+name,sql=read(path).toString();
 const review=JSON.parse(read("scripts/d1/review-only-candidates.json")),manual=JSON.parse(read("scripts/d1/manual-migrations.json"));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash("sha256").update(read(path)).digest("hex")});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));assert.doesNotMatch(sql,/\b(?:DROP\s+TABLE|ALTER\s+TABLE|DELETE\s+FROM|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i);assert.ok(!Object.hasOwn(JSON.parse(read("wrangler.jsonc")).vars,"CREATOR_COMMUNITY_ROUND_AUTHORING_READY"));assert.match(sql,/round_authoring_connection_changed/);
});

test("0107 private free giveaway draw remains review-only and absent readiness",()=>{
 const name="0107_community_giveaway_managed_draws.sql",path="scripts/pending/"+name,sql=read(path).toString();
 const review=JSON.parse(read("scripts/d1/review-only-candidates.json")),manual=JSON.parse(read("scripts/d1/manual-migrations.json"));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash("sha256").update(read(path)).digest("hex")});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));assert.doesNotMatch(sql,/\b(?:DROP\s+TABLE|ALTER\s+TABLE|DELETE\s+FROM|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i);assert.ok(!Object.hasOwn(JSON.parse(read("wrangler.jsonc")).vars,"CREATOR_COMMUNITY_GIVEAWAY_DRAW_READY"));assert.match(sql,/managed_draw_stale/);
});

test("0108 anonymous giveaway public grant remains review-only and absent readiness",()=>{
 const name="0108_community_giveaway_public_grants.sql",path="scripts/pending/"+name,sql=read(path).toString();
 const review=JSON.parse(read("scripts/d1/review-only-candidates.json")),manual=JSON.parse(read("scripts/d1/manual-migrations.json"));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash("sha256").update(read(path)).digest("hex")});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));assert.doesNotMatch(sql,/\b(?:DROP\s+TABLE|ALTER\s+TABLE|DELETE\s+FROM|UPDATE\s+community_draws|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i);assert.ok(!Object.hasOwn(JSON.parse(read("wrangler.jsonc")).vars,"CREATOR_COMMUNITY_GIVEAWAY_PUBLIC_READY"));assert.match(sql,/giveaway_public_revoke/);
});

test("0109 anonymous giveaway overlay grant remains review-only and absent readiness",()=>{
 const name="0109_community_giveaway_overlay_grants.sql",path="scripts/pending/"+name,sql=read(path).toString();
 const review=JSON.parse(read("scripts/d1/review-only-candidates.json")),manual=JSON.parse(read("scripts/d1/manual-migrations.json"));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash("sha256").update(read(path)).digest("hex")});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));assert.doesNotMatch(sql,/\b(?:DROP\s+TABLE|ALTER\s+TABLE|DELETE\s+FROM|UPDATE\s+community_draws|INSERT\s+INTO\s+chatbot_loyalty_ledger)\b/i);assert.ok(!Object.hasOwn(JSON.parse(read("wrangler.jsonc")).vars,"CREATOR_COMMUNITY_GIVEAWAY_OVERLAY_READY"));assert.match(sql,/giveaway_overlay_revoke/);
});

test('0110 exact private admin-only schema remains gated by independent manual acceptance',()=>{
 const name='0110_community_poll_drafts.sql',path='scripts/pending/'+name,sql=read(path).toString();
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json'));
 assertPrivateAdminStage(name,path,review,manual,"CREATOR_POLL_DRAFT_READY");

 assert.doesNotMatch(sql,/correct_index|INSERT\s+INTO\s+chatbot_loyalty_ledger/i);
});

test('0111 local poll sessions review-only and absent readiness',()=>{
 const name='0111_community_poll_sessions.sql',path='scripts/pending/'+name,sql=read(path).toString();
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json'));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash('sha256').update(read(path)).digest('hex')});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));assert.ok(!Object.hasOwn(readConfig().vars,'CREATOR_POLL_SESSION_READY'));
 assert.doesNotMatch(sql,/correct_index|INSERT\s+INTO\s+chatbot_loyalty_ledger/i);
 assert.match(sql,/community_poll_session_one_open/);
});

test('0112 local signed poll votes review-only and absent readiness',()=>{
 const name='0112_community_poll_votes.sql',path='scripts/pending/'+name,sql=read(path).toString();
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json'));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash('sha256').update(read(path)).digest('hex')});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));assert.ok(!Object.hasOwn(readConfig().vars,'CREATOR_POLL_VOTE_READY'));
 assert.doesNotMatch(sql,/correct_index|INSERT\s+INTO\s+chatbot_loyalty_ledger/i);
 assert.match(sql,/community_poll_vote_claim/);
});

for(const [kind,id] of [['public','0113'],['overlay','0114']])test(id+' local poll projection review-only and absent readiness',()=>{
 const name=id+'_community_poll_'+kind+'_grants.sql',path='scripts/pending/'+name,sql=read(path).toString();
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json'));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash('sha256').update(read(path)).digest('hex')});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));assert.ok(!Object.hasOwn(readConfig().vars,'CREATOR_POLL_'+kind.toUpperCase()+'_READY'));
 assert.doesNotMatch(sql,/correct_index|INSERT\s+INTO\s+chatbot_loyalty_ledger/i);
 assert.match(sql,new RegExp('community_poll_'+kind+'_grant_guard'));
});

test('0115 exact private admin-only schema remains gated by independent manual acceptance',()=>{
 const name='0115_community_visual_choice_audit.sql',path='scripts/pending/'+name,sql=read(path).toString();
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json'));
 assertPrivateAdminStage(name,path,review,manual,"CREATOR_VISUAL_CHOICE_READY");
 assert.doesNotMatch(sql,/INSERT\s+INTO\s+chatbot_loyalty_ledger/i);
 assert.match(sql,/visual_choice_immutable/);
});

test('0116 private rights-gated media catalogue review-only and absent readiness',()=>{
 const name='0116_community_media_request_catalog.sql',path='scripts/pending/'+name,sql=read(path).toString();
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json'));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash('sha256').update(read(path)).digest('hex')});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));assert.ok(!Object.hasOwn(readConfig().vars,'CREATOR_MEDIA_REQUEST_CATALOG_READY'));
 assert.match(sql,/m.source_url=''/);assert.match(sql,/media_catalog_immutable/);assert.doesNotMatch(sql,/INSERT\s+INTO\s+chatbot_loyalty_ledger/i);
});

test('0117 private signed rights-gated requests review-only and absent readiness',()=>{
 const name='0117_community_media_requests.sql',path='scripts/pending/'+name,sql=read(path).toString();
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json'));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash('sha256').update(read(path)).digest('hex')});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));assert.ok(!Object.hasOwn(readConfig().vars,'CREATOR_MEDIA_REQUEST_CHAT_READY'));
 assert.match(sql,/media_request_claim/);assert.doesNotMatch(sql,/INSERT\s+INTO\s+chatbot_loyalty_ledger/i);
});

test('0118 private media review audit review-only and absent readiness',()=>{
 const name='0118_community_media_request_reviews.sql',path='scripts/pending/'+name,sql=read(path).toString();
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json'));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash('sha256').update(read(path)).digest('hex')});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));assert.ok(!Object.hasOwn(readConfig().vars,'CREATOR_MEDIA_REQUEST_REVIEW_READY'));
 assert.match(sql,/media_review_immutable/);assert.doesNotMatch(sql,/INSERT\s+INTO\s+chatbot_loyalty_ledger/i);
});

test('0119 private exact media playback preparation review-only and absent readiness',()=>{
 const name='0119_community_media_playback_grants.sql',path='scripts/pending/'+name,sql=read(path).toString();
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json'));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash('sha256').update(read(path)).digest('hex')});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));assert.ok(!Object.hasOwn(readConfig().vars,'CREATOR_MEDIA_PLAYBACK_GRANT_READY'));
 assert.match(sql,/media_playback_immutable/);assert.doesNotMatch(sql,/INSERT\s+INTO\s+chatbot_loyalty_ledger/i);
});

test('0120 bounded private playback usage review-only and absent readiness',()=>{
 const name='0120_community_media_playback_usage.sql',path='scripts/pending/'+name,sql=read(path).toString();
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json'));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash('sha256').update(read(path)).digest('hex')});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));assert.ok(!Object.hasOwn(readConfig().vars,'CREATOR_MEDIA_PLAYBACK_STREAM_READY'));
 assert.match(sql,/media_playback_usage_or_grant/);assert.doesNotMatch(sql,/INSERT\s+INTO\s+chatbot_loyalty_ledger/i);
});

test('0121 separate exact OBS media preparation review-only and absent readiness',()=>{
 const name='0121_community_media_obs_grants.sql',path='scripts/pending/'+name,sql=read(path).toString();
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json'));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash('sha256').update(read(path)).digest('hex')});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));assert.ok(!Object.hasOwn(readConfig().vars,'CREATOR_MEDIA_OBS_GRANT_READY'));
 assert.match(sql,/media_obs_private_or_token/);assert.doesNotMatch(sql,/INSERT\s+INTO\s+chatbot_overlay_tokens/i);
});

test('0122 desired OBS transport review-only and absent readiness',()=>{
 const name='0122_community_media_obs_transport.sql',path='scripts/pending/'+name,sql=read(path).toString();
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json'));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash('sha256').update(read(path)).digest('hex')});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));assert.ok(!Object.hasOwn(readConfig().vars,'CREATOR_MEDIA_OBS_TRANSPORT_READY'));assert.ok(!Object.hasOwn(readConfig().vars,'CREATOR_MEDIA_OBS_STREAM_READY'));
 assert.match(sql,/media_transport_transition/);assert.doesNotMatch(sql,/INSERT\s+INTO\s+chatbot_overlay_tokens/i);
});


test('0123 approved media priority review-only and absent readiness',()=>{
 const name='0123_community_media_queue_priorities.sql',path='scripts/pending/'+name,sql=read(path).toString();
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json'));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash('sha256').update(read(path)).digest('hex')});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));assert.ok(!Object.hasOwn(readConfig().vars,'CREATOR_MEDIA_QUEUE_PRIORITY_READY'));
 assert.match(sql,/media_priority_revision_or_quota/);assert.doesNotMatch(sql,/INSERT\s+INTO\s+chatbot_overlay_tokens/i);
});


test('0124 selected queue metadata review-only and absent readiness',()=>{
 const name='0124_community_media_queue_public_grants.sql',path='scripts/pending/'+name,sql=read(path).toString();
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json'));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash('sha256').update(read(path)).digest('hex')});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));assert.ok(!Object.hasOwn(readConfig().vars,'CREATOR_MEDIA_QUEUE_PUBLIC_READY'));
 assert.match(sql,/media_queue_public_selection/);assert.doesNotMatch(sql,/INSERT\s+INTO\s+chatbot_overlay_tokens/i);
});


test('0125 exact OBS browser observation review-only and absent readiness',()=>{
 const name='0125_community_media_obs_reports.sql',path='scripts/pending/'+name,sql=read(path).toString();
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json'));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash('sha256').update(read(path)).digest('hex')});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));assert.ok(!Object.hasOwn(readConfig().vars,'CREATOR_MEDIA_OBS_REPORT_READY'));
 assert.match(sql,/media_report_grant_or_quota/);assert.doesNotMatch(sql,/INSERT\s+INTO\s+chatbot_overlay_tokens/i);
});


test('0126 exact now-playing title consent review-only and absent readiness',()=>{
 const name='0126_community_media_now_playing_grants.sql',path='scripts/pending/'+name,sql=read(path).toString();
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json'));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash('sha256').update(read(path)).digest('hex')});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));assert.ok(!Object.hasOwn(readConfig().vars,'CREATOR_MEDIA_NOW_PLAYING_READY'));
 assert.match(sql,/media_now_playing_grant/);assert.doesNotMatch(sql,/INSERT\s+INTO\s+chatbot_overlay_tokens/i);
});


test('0127 exact private admin-only schema remains gated by independent manual acceptance',()=>{
 const name='0127_community_tts_profile_drafts.sql',path='scripts/pending/'+name,sql=read(path).toString();
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json'));
 assertPrivateAdminStage(name,path,review,manual,"CREATOR_TTS_DRAFT_READY");

 assert.match(sql,/tts_draft_profile/);assert.doesNotMatch(sql,/INSERT\s+INTO\s+chatbot_overlay_tokens/i);
});


test('0128 TTS reviewed admission grant remains review-only with readiness absent',()=>{
 const name='0128_community_tts_admission_grants.sql',path='scripts/pending/'+name,sql=read(path).toString();
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json'));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash('sha256').update(read(path)).digest('hex')});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));assert.ok(!Object.hasOwn(readConfig().vars,'CREATOR_TTS_ADMISSION_READY'));
 assert.match(sql,/tts_admission_grant/);assert.doesNotMatch(sql,/INSERT\s+INTO\s+chatbot_overlay_tokens/i);
});

test('0129 TTS signed candidates review-only and absent readiness',()=>{
 const name='0129_community_tts_candidates.sql',path='scripts/pending/'+name,sql=read(path).toString();
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json'));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash('sha256').update(read(path)).digest('hex')});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));assert.ok(!Object.hasOwn(readConfig().vars,'CREATOR_TTS_COMMAND_CANDIDATE_READY'));
 assert.match(sql,/tts_candidate_admission_or_quota/);assert.doesNotMatch(sql,/INSERT\s+INTO\s+chatbot_overlay_tokens/i);
});


test('0130 TTS candidate review remains review-only with readiness absent',()=>{
 const name='0130_community_tts_candidate_reviews.sql',path='scripts/pending/'+name,sql=read(path).toString();
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json'));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash('sha256').update(read(path)).digest('hex')});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));assert.ok(!Object.hasOwn(readConfig().vars,'CREATOR_TTS_REVIEW_READY'));
 assert.match(sql,/tts_review_revision_or_quota/);assert.doesNotMatch(sql,/INSERT\s+INTO\s+chatbot_overlay_tokens/i);
});


test('0131 exact reviewed TTS speech preparation remains review-only and absent readiness',()=>{
 const name='0131_community_tts_speech_grants.sql',path='scripts/pending/'+name,sql=read(path).toString();
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json'));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash('sha256').update(read(path)).digest('hex')});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));assert.ok(!Object.hasOwn(readConfig().vars,'CREATOR_TTS_SPEECH_GRANT_READY'));
 assert.match(sql,/tts_speech_grant/);assert.doesNotMatch(sql,/INSERT\s+INTO\s+chatbot_overlay_tokens/i);
});


test('0132 one-shot private TTS claim remains review-only and absent readiness',()=>{
 const name='0132_community_tts_speech_claims.sql',path='scripts/pending/'+name,sql=read(path).toString();
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json'));
 assert.deepEqual(review.find(x=>x.name===name),{name,path,sha256:createHash('sha256').update(read(path)).digest('hex')});
 assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));assert.ok(!Object.hasOwn(readConfig().vars,'CREATOR_TTS_SPEECH_CLAIM_READY'));
 assert.match(sql,/tts_claim_grant_or_quota/);assert.doesNotMatch(sql,/INSERT\s+INTO\s+chatbot_overlay_tokens/i);
});
test('0133 TTS desired pause/resume is review-only and absent readiness',()=>{
 const review=JSON.parse(read('scripts/d1/review-only-candidates.json')),manual=JSON.parse(read('scripts/d1/manual-migrations.json'));
 const name='0133_community_tts_speech_transport.sql',path='scripts/pending/'+name,sql=read(path).toString();const entry=review.find(x=>x.name===name);assert.equal(entry?.sha256,createHash('sha256').update(sql).digest('hex'));assert.ok(!manual.some(x=>x.name===name));assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));assert.ok(!Object.hasOwn(readConfig().vars,'CREATOR_TTS_SPEECH_TRANSPORT_READY'));assert.match(sql,/community_tts_speech_claims/);assert.match(sql,/tts_transport_grant_or_quota/);
});

test('0134 exact private subathon clock remains manual review-only and not enabled',()=>{const name='0134_community_subathon_clock.sql',path='scripts/pending/'+name;const manual=JSON.parse(read('scripts/d1/manual-migrations.json')),review=JSON.parse(read('scripts/d1/review-only-candidates.json')),config=readConfig();assert.deepEqual(review.find(e=>e.name===name),{name,path,sha256:'b7efe53a529bf2ced4f1e23295e81392b828034ac6f99d203927aafdc5067bf3'});assert.equal(createHash('sha256').update(read(path)).digest('hex'),review.find(e=>e.name===name).sha256);assert.ok(!manual.some(e=>e.name===name));assert.ok(!readdirSync(new URL('../migrations/',import.meta.url)).includes(name));assert.equal(config.vars.CREATOR_SUBATHON_CLOCK_READY,undefined);});
test('0135 exact subathon OBS consent remains review-only and not enabled',()=>{const name='0135_community_subathon_obs_grants.sql',path='scripts/pending/'+name;const manual=JSON.parse(readFileSync(new URL('../scripts/d1/manual-migrations.json',import.meta.url),'utf8')),review=JSON.parse(readFileSync(new URL('../scripts/d1/review-only-candidates.json',import.meta.url),'utf8'));assert.equal(manual.some(x=>x.name===name),false);const row=review.find(x=>x.name===name);assert.equal(row.path,path);assert.equal(createHash('sha256').update(readFileSync(new URL('../'+path,import.meta.url))).digest('hex'),row.sha256);const cfg=readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8');assert.doesNotMatch(cfg,/"CREATOR_SUBATHON_OBS_READY"\s*:/);});

test("0136/0137 exact subathon provider time rules remain review-only and not enabled",()=>{const manual=JSON.parse(readFileSync(new URL("../scripts/d1/manual-migrations.json",import.meta.url),"utf8")),review=JSON.parse(readFileSync(new URL("../scripts/d1/review-only-candidates.json",import.meta.url),"utf8"));for(const name of ["0136_community_subathon_event_grants.sql","0137_community_subathon_event_receipts.sql"]){const path="scripts/pending/"+name;assert(!manual.some(x=>x.name===name));const row=review.find(x=>x.name===name);assert.equal(row.path,path);assert.equal(createHash("sha256").update(readFileSync(new URL("../"+path,import.meta.url))).digest("hex"),row.sha256);}assert.doesNotMatch(readFileSync(new URL("../wrangler.jsonc",import.meta.url),"utf8"),/"CREATOR_SUBATHON_EVENT_READY"\s*:/);});

test("0138 exact managed source correlation is manually applied with verified schema",()=>{const name="0138_twitch_managed_provider_source_attempts.sql",path="scripts/pending/"+name,manual=JSON.parse(read("scripts/d1/manual-migrations.json")),review=JSON.parse(read("scripts/d1/review-only-candidates.json"));assert(!review.some(x=>x.name===name));const row=manual.find(x=>x.name===name);assert.equal(row.path,path);assert.equal(createHash("sha256").update(read(path)).digest("hex"),row.sha256);assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));assert.equal(readConfig().vars.TWITCH_MANAGED_PROVIDER_SOURCE_READY,"enabled");});

test("0139 managed OBS display receipts exact additive review-only and independent gate absent",()=>{
 const name="0139_managed_obs_test_display_receipts.sql",path="scripts/pending/"+name,manual=JSON.parse(read("scripts/d1/manual-migrations.json")),review=JSON.parse(read("scripts/d1/review-only-candidates.json")),sql=read(path);
 assert.deepEqual(review.find(e=>e.name===name),{name,path,sha256:"fb63e0c0519fae24f1ff075092e480decb1fed8e4e247c77271465e698b0aedc"});assert.equal(createHash("sha256").update(sql).digest("hex"),review.find(e=>e.name===name).sha256);
 assert.ok(!manual.some(e=>e.name===name));assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));assert.equal(readConfig().vars.TWITCH_MANAGED_BOT_OVERLAY_TEST_RECEIPT_READY,undefined);
 assert.match(sql.toString(),/FOREIGN KEY\(site_id,overlay_id,event_id\) REFERENCES chatbot_overlay_events\(site_id,overlay_id,event_id\) ON DELETE CASCADE/);
});

test("0140 managed provider overlay alerts additive and exact manual-only",()=>{
 const name="0140_managed_provider_overlay_alerts.sql",path="scripts/pending/"+name,manual=JSON.parse(read("scripts/d1/manual-migrations.json")),review=JSON.parse(read("scripts/d1/review-only-candidates.json"));
 assert.deepEqual(manual.find(e=>e.name===name),{name,path,sha256:"853232444982422c7e4c947daf75632fc67f9db9c80ba88a81b73aa6e71ac15d"});
 assert.equal(createHash("sha256").update(read(path)).digest("hex"),manual.find(e=>e.name===name).sha256);
 assert.ok(!review.some(e=>e.name===name));assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));assert.equal(readConfig().vars.TWITCH_MANAGED_PROVIDER_OVERLAY_READY,"enabled");
});

 test("0141 raid source and grant additive exact applied manual-only",()=>{const name="0141_managed_raid_source_and_overlay.sql",path="scripts/pending/0141_managed_raid_source_and_overlay.sql",manual=JSON.parse(read("scripts/d1/manual-migrations.json")),review=JSON.parse(read("scripts/d1/review-only-candidates.json"));assert.deepEqual(manual.find(x=>x.name===name),{name,path,sha256:"c1d7891b382599a304b3d7fd9111e7d7b2a853df1fe1625a196eff1d4951dff8"});assert.equal(createHash("sha256").update(read(path)).digest("hex"),manual.find(e=>e.name===name).sha256);assert.ok(!review.some(e=>e.name===name));assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));assert.equal(readConfig().vars.TWITCH_MANAGED_PROVIDER_RAID_READY,"enabled");});

 test("0142 managed OBS visual preset exact additive applied manual-only",()=>{const name="0142_managed_obs_visual_presets.sql",path="scripts/pending/0142_managed_obs_visual_presets.sql",manual=JSON.parse(read("scripts/d1/manual-migrations.json")),review=JSON.parse(read("scripts/d1/review-only-candidates.json"));assert.deepEqual(manual.find(x=>x.name===name),{name,path,sha256:"8fd6ebf3b6836441a74b879def6caf14d6506eda275b09b07bef5ef1655a17a5"});assert.equal(createHash("sha256").update(read(path)).digest("hex"),manual.find(e=>e.name===name).sha256);assert.ok(!review.some(e=>e.name===name));assert.ok(!readdirSync(new URL("../migrations/",import.meta.url)).includes(name));assert.equal(readConfig().vars.TWITCH_MANAGED_BOT_OVERLAY_VISUAL_READY,"enabled");});
