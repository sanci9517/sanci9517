-- Review-only, additive. A signed broadcaster-only counter command effect
-- is committed once with the exact reserved managed send receipt and the
-- existing immutable named counter history. The reply transport outcome is
-- separate; uncertainty after an effect never justifies a second mutation.
CREATE TABLE IF NOT EXISTS chatbot_named_counter_command_effects (
 receipt_nonce TEXT PRIMARY KEY REFERENCES twitch_managed_chatbot_command_receipts(nonce) ON DELETE CASCADE
   CHECK(length(receipt_nonce)=64 AND receipt_nonce NOT GLOB '*[^0-9a-f]*'),
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE RESTRICT,
 channel_user_id TEXT NOT NULL CHECK(length(channel_user_id) BETWEEN 1 AND 32 AND channel_user_id NOT GLOB '*[^0-9]*'),
 attempt_id TEXT NOT NULL REFERENCES twitch_managed_bot_registrations(attempt_id) ON DELETE RESTRICT,
 activation_version INTEGER NOT NULL CHECK(typeof(activation_version)='integer' AND activation_version BETWEEN 1 AND 9007199254740991),
 draft_revision INTEGER NOT NULL CHECK(typeof(draft_revision)='integer' AND draft_revision BETWEEN 1 AND 9007199254740991),
 command_id TEXT NOT NULL CHECK(length(command_id) BETWEEN 1 AND 128 AND command_id NOT GLOB '*[^A-Za-z0-9_.:-]*'),
 counter_id TEXT NOT NULL CHECK(length(counter_id) BETWEEN 1 AND 40 AND counter_id GLOB '[a-z]*' AND counter_id NOT GLOB '*[^a-z0-9_-]*' AND counter_id NOT IN ('constructor','prototype','__proto__')),
 operation TEXT NOT NULL CHECK(operation IN ('add','sub','set','reset')),
 argument INTEGER CHECK(argument IS NULL OR (typeof(argument)='integer' AND argument BETWEEN -1000000000 AND 1000000000)),
 previous_revision INTEGER NOT NULL CHECK(typeof(previous_revision)='integer' AND previous_revision BETWEEN 1 AND 2147483646),
 previous_value INTEGER NOT NULL CHECK(typeof(previous_value)='integer' AND previous_value BETWEEN -1000000000 AND 1000000000),
 result_revision INTEGER NOT NULL CHECK(typeof(result_revision)='integer' AND result_revision=previous_revision+1),
 result_value INTEGER NOT NULL CHECK(typeof(result_value)='integer' AND result_value BETWEEN -1000000000 AND 1000000000),
 applied_at_ms INTEGER NOT NULL CHECK(typeof(applied_at_ms)='integer' AND applied_at_ms BETWEEN 0 AND 9007199254740991),
 CHECK((operation='reset' AND argument IS NULL AND result_value=0)
   OR (operation='set' AND argument IS NOT NULL AND result_value=argument)
   OR (operation='add' AND argument IS NOT NULL AND argument BETWEEN 1 AND 1000000 AND result_value=previous_value+argument)
   OR (operation='sub' AND argument IS NOT NULL AND argument BETWEEN 1 AND 1000000 AND result_value=previous_value-argument))
);
-- The current canonical active release must explicitly allow exactly this
-- broadcaster's own fixed operation on this site counter. A generic admin
-- grant, an alias, a caller-provided counter ID, or an arbitrary flow does
-- not authorize the effect.
CREATE TRIGGER IF NOT EXISTS chatbot_named_counter_command_effect_insert_guard
BEFORE INSERT ON chatbot_named_counter_command_effects
WHEN NOT EXISTS(
 SELECT 1 FROM twitch_managed_chatbot_command_receipts r
 JOIN twitch_managed_chatbot_command_activations a ON a.site_id=r.site_id
 JOIN sites s ON s.id=r.site_id AND s.status='active'
 JOIN json_each(a.compiled_commands_json,'$.commands') j
 WHERE r.nonce=NEW.receipt_nonce AND r.site_id=NEW.site_id AND r.channel_user_id=NEW.channel_user_id
 AND r.attempt_id=NEW.attempt_id AND r.activation_version=NEW.activation_version AND r.draft_revision=NEW.draft_revision
 AND r.command_id=NEW.command_id AND r.user_id=r.channel_user_id AND r.state='reserved'
 AND NEW.applied_at_ms>=r.reserved_at_ms AND NEW.applied_at_ms<r.lease_until_ms
 AND a.paused=0 AND a.attempt_id=r.attempt_id AND a.activation_version=r.activation_version AND a.draft_revision=r.draft_revision
 AND a.channel_user_id=r.channel_user_id AND a.activated_at_ms<=r.occurred_at_ms
 AND json_extract(j.value,'$.id')=r.command_id AND json_type(j.value,'$.enabled')='true'
 AND json_extract(j.value,'$.actionRef')='named-counter:mutate'
 AND json_extract(j.value,'$.pointsCost')=0 AND json_extract(j.value,'$.availability')='always'
 AND json_extract(j.value,'$.replyMode')='chat' AND json_extract(j.value,'$.template')='Számláló módosítva.'
 AND json_type(j.value,'$.counterMutation.confirmed')='true'
 AND json_extract(j.value,'$.counterMutation.counterId')=NEW.counter_id
 AND json_extract(j.value,'$.counterMutation.operation')=NEW.operation
 AND json_extract(j.value,'$.counterMutation.argument') IS NEW.argument
) OR NOT EXISTS(
 SELECT 1 FROM chatbot_named_counter_history h
 WHERE h.site_id=NEW.site_id AND h.counter_id=NEW.counter_id AND h.archived=0
 AND h.revision=NEW.previous_revision AND h.value=NEW.previous_value
 AND h.occurred_at_ms<=NEW.applied_at_ms
 AND h.revision=(SELECT max(x.revision) FROM chatbot_named_counter_history x WHERE x.site_id=h.site_id AND x.counter_id=h.counter_id)
)
BEGIN SELECT RAISE(ABORT,'invalid_named_counter_command_effect'); END;
CREATE TRIGGER IF NOT EXISTS chatbot_named_counter_command_effect_no_update
BEFORE UPDATE ON chatbot_named_counter_command_effects
BEGIN SELECT RAISE(ABORT,'immutable_named_counter_command_effect'); END;
-- Both changes occur inside the same statement/transaction. 0082's own
-- transition and global/site quotas are still authoritative; any failure
-- rolls back the effect receipt and managed send claim alike.
CREATE TRIGGER IF NOT EXISTS chatbot_named_counter_command_effect_apply
AFTER INSERT ON chatbot_named_counter_command_effects
BEGIN
 UPDATE twitch_managed_chatbot_command_receipts SET state='sending'
 WHERE nonce=NEW.receipt_nonce AND site_id=NEW.site_id AND state='reserved'
 AND channel_user_id=NEW.channel_user_id AND user_id=NEW.channel_user_id
 AND attempt_id=NEW.attempt_id AND activation_version=NEW.activation_version AND draft_revision=NEW.draft_revision
 AND command_id=NEW.command_id AND lease_until_ms>NEW.applied_at_ms;
 SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'named_counter_command_claim_changed') END;
 INSERT INTO chatbot_named_counter_history(site_id,counter_id,revision,request_id,actor_id,operation,argument,previous_value,value,archived,occurred_at_ms)
 VALUES(NEW.site_id,NEW.counter_id,NEW.result_revision,
 substr(NEW.receipt_nonce,1,8)||'-'||substr(NEW.receipt_nonce,9,4)||'-'||substr(NEW.receipt_nonce,13,4)||'-'||substr(NEW.receipt_nonce,17,4)||'-'||substr(NEW.receipt_nonce,21,12),
 'twitch_owner:'||NEW.channel_user_id,NEW.operation,NEW.argument,NEW.previous_value,NEW.result_value,0,NEW.applied_at_ms);
END;
