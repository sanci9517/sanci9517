-- Review-only, additive. Requires 0058/0059/0068 and correlated native 0074.
-- Separate provider-event receipts: never fabricate a chat user or timer.
CREATE TABLE IF NOT EXISTS twitch_managed_stream_receipts (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 channel_user_id TEXT NOT NULL CHECK(length(channel_user_id) BETWEEN 1 AND 32),
 event_type TEXT NOT NULL CHECK(event_type IN ('stream.online','stream.offline')),
 native_message_id TEXT NOT NULL CHECK(length(native_message_id) BETWEEN 1 AND 128),
 native_attempt_id TEXT NOT NULL CHECK(length(native_attempt_id)=36),
 native_subscription_id TEXT NOT NULL CHECK(length(native_subscription_id) BETWEEN 1 AND 80),
 occurrence_key TEXT NOT NULL CHECK(length(occurrence_key)=64 AND occurrence_key NOT GLOB '*[^0-9a-f]*'),
 attempt_id TEXT NOT NULL CHECK(length(attempt_id)=32),
 activation_version INTEGER NOT NULL CHECK(activation_version>0),
 draft_revision INTEGER NOT NULL CHECK(draft_revision>0),
 rule_id TEXT NOT NULL CHECK(length(rule_id) BETWEEN 6 AND 128),
 nonce TEXT NOT NULL UNIQUE CHECK(length(nonce)=64),
 state TEXT NOT NULL CHECK(state IN ('ignored','reserved','sending','sent','dropped','rejected','rate_limited','uncertain','cancelled')),
 occurred_at_ms INTEGER NOT NULL CHECK(typeof(occurred_at_ms)='integer' AND occurred_at_ms>=0),
 reserved_at_ms INTEGER NOT NULL CHECK(typeof(reserved_at_ms)='integer' AND reserved_at_ms>=occurred_at_ms),
 lease_until_ms INTEGER NOT NULL CHECK(lease_until_ms=reserved_at_ms+30000),
 expires_at_ms INTEGER NOT NULL CHECK(expires_at_ms=reserved_at_ms+172800000),
 finalized_at_ms INTEGER CHECK(finalized_at_ms IS NULL OR finalized_at_ms>=reserved_at_ms),
 PRIMARY KEY(site_id,channel_user_id,event_type,occurrence_key),
 UNIQUE(site_id,native_message_id),
 CHECK((state IN ('reserved','sending') AND finalized_at_ms IS NULL) OR
       (state NOT IN ('reserved','sending') AND finalized_at_ms IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS twitch_managed_stream_budget ON twitch_managed_stream_receipts(reserved_at_ms) WHERE state<>'ignored';
CREATE INDEX IF NOT EXISTS twitch_managed_stream_site_expiry ON twitch_managed_stream_receipts(site_id,expires_at_ms);
CREATE INDEX IF NOT EXISTS twitch_managed_stream_throttle ON twitch_managed_stream_receipts(finalized_at_ms) WHERE state='rate_limited';
CREATE TRIGGER IF NOT EXISTS twitch_managed_stream_guard BEFORE INSERT ON twitch_managed_stream_receipts
WHEN NEW.state NOT IN ('ignored','reserved') OR NOT EXISTS(
 SELECT 1 FROM twitch_managed_chatbot_command_activations a JOIN twitch_native_eventsub_attempts n
 ON n.site_id=a.site_id AND n.connection_id=a.channel_connection_id AND n.broadcaster_id=a.channel_user_id AND n.client_id=a.client_id
 JOIN twitch_eventsub_events e ON e.site_id=n.site_id AND e.correlation_attempt_id=n.attempt_id AND e.correlation_connection_id=n.connection_id AND e.correlation_subscription_id=n.create_subscription_id
 WHERE a.site_id=NEW.site_id AND a.channel_user_id=NEW.channel_user_id AND a.attempt_id=NEW.attempt_id
 AND a.activation_version=NEW.activation_version AND a.draft_revision=NEW.draft_revision AND a.paused=0 AND NEW.occurred_at_ms>=a.activated_at_ms
 AND n.event_type=NEW.event_type AND n.attempt_id=NEW.native_attempt_id AND n.state='submitted'
 AND n.create_subscription_id=NEW.native_subscription_id AND n.challenge_subscription_id=n.create_subscription_id AND n.challenge_delivery_id IS NOT NULL
 AND e.message_id=NEW.native_message_id AND e.event_type=NEW.event_type AND e.broadcaster_id=NEW.channel_user_id
 AND e.occurred_at=strftime('%Y-%m-%dT%H:%M:%fZ',NEW.occurred_at_ms/1000.0,'unixepoch')
 AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(a.compiled_commands_json) THEN a.compiled_commands_json ELSE '{}' END,'$.managedStreamRulesV1') j
 WHERE json_extract(j.value,'$.id')=NEW.rule_id AND json_extract(j.value,'$.type')=NEW.event_type))
BEGIN SELECT RAISE(ABORT,'invalid_managed_stream_receipt'); END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_stream_state_guard BEFORE UPDATE ON twitch_managed_stream_receipts
WHEN NEW.site_id<>OLD.site_id OR NEW.channel_user_id<>OLD.channel_user_id OR NEW.event_type<>OLD.event_type OR NEW.native_message_id<>OLD.native_message_id OR NEW.native_attempt_id<>OLD.native_attempt_id OR NEW.native_subscription_id<>OLD.native_subscription_id OR NEW.occurrence_key<>OLD.occurrence_key OR NEW.attempt_id<>OLD.attempt_id OR NEW.activation_version<>OLD.activation_version OR NEW.draft_revision<>OLD.draft_revision OR NEW.rule_id<>OLD.rule_id OR NEW.nonce<>OLD.nonce OR NEW.occurred_at_ms<>OLD.occurred_at_ms OR NEW.reserved_at_ms<>OLD.reserved_at_ms OR NEW.lease_until_ms<>OLD.lease_until_ms OR NEW.expires_at_ms<>OLD.expires_at_ms OR NOT (
 (OLD.state='reserved' AND NEW.state='sending' AND NEW.finalized_at_ms IS NULL) OR
 (OLD.state='reserved' AND NEW.state IN ('cancelled','uncertain')) OR
 (OLD.state='sending' AND NEW.state IN ('sent','dropped','rejected','rate_limited','uncertain','cancelled')))
BEGIN SELECT RAISE(ABORT,'invalid_managed_stream_receipt_transition'); END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_stream_command_budget BEFORE INSERT ON twitch_managed_chatbot_command_receipts
WHEN NEW.command_id IS NOT NULL AND ((SELECT count(*) FROM twitch_managed_chatbot_command_receipts WHERE command_id IS NOT NULL AND reserved_at_ms>=NEW.reserved_at_ms-60000) + (SELECT count(*) FROM twitch_managed_chatbot_timer_receipts WHERE state<>'skipped' AND reserved_at_ms>=NEW.reserved_at_ms-60000) + (SELECT count(*) FROM twitch_managed_stream_receipts WHERE state<>'ignored' AND reserved_at_ms>=NEW.reserved_at_ms-60000)>=10 OR (SELECT count(*) FROM twitch_managed_chatbot_command_receipts WHERE command_id IS NOT NULL AND reserved_at_ms>=NEW.reserved_at_ms-86400000) + (SELECT count(*) FROM twitch_managed_chatbot_timer_receipts WHERE state<>'skipped' AND reserved_at_ms>=NEW.reserved_at_ms-86400000) + (SELECT count(*) FROM twitch_managed_stream_receipts WHERE state<>'ignored' AND reserved_at_ms>=NEW.reserved_at_ms-86400000)>=500 OR EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_receipts WHERE state='rate_limited' AND finalized_at_ms>=NEW.reserved_at_ms-60000) OR EXISTS(SELECT 1 FROM twitch_managed_chatbot_timer_receipts WHERE state='rate_limited' AND finalized_at_ms>=NEW.reserved_at_ms-60000) OR EXISTS(SELECT 1 FROM twitch_managed_stream_receipts WHERE state='rate_limited' AND finalized_at_ms>=NEW.reserved_at_ms-60000))
BEGIN
 INSERT INTO twitch_managed_chatbot_command_receipts(site_id,channel_user_id,message_id,delivery_id,attempt_id,activation_version,draft_revision,nonce,user_id,command_id,state,occurred_at_ms,reserved_at_ms,lease_until_ms,expires_at_ms,finalized_at_ms)
 VALUES(NEW.site_id,NEW.channel_user_id,NEW.message_id,NEW.delivery_id,NEW.attempt_id,NEW.activation_version,NEW.draft_revision,NEW.nonce,NEW.user_id,NULL,'ignored',NEW.occurred_at_ms,NEW.reserved_at_ms,NEW.lease_until_ms,NEW.expires_at_ms,NEW.reserved_at_ms) ON CONFLICT DO NOTHING;
 SELECT RAISE(IGNORE);
END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_stream_timer_budget BEFORE INSERT ON twitch_managed_chatbot_timer_receipts
WHEN NEW.state='reserved' AND ((SELECT count(*) FROM twitch_managed_chatbot_command_receipts WHERE command_id IS NOT NULL AND reserved_at_ms>=NEW.reserved_at_ms-60000) + (SELECT count(*) FROM twitch_managed_chatbot_timer_receipts WHERE state<>'skipped' AND reserved_at_ms>=NEW.reserved_at_ms-60000) + (SELECT count(*) FROM twitch_managed_stream_receipts WHERE state<>'ignored' AND reserved_at_ms>=NEW.reserved_at_ms-60000)>=10 OR (SELECT count(*) FROM twitch_managed_chatbot_command_receipts WHERE command_id IS NOT NULL AND reserved_at_ms>=NEW.reserved_at_ms-86400000) + (SELECT count(*) FROM twitch_managed_chatbot_timer_receipts WHERE state<>'skipped' AND reserved_at_ms>=NEW.reserved_at_ms-86400000) + (SELECT count(*) FROM twitch_managed_stream_receipts WHERE state<>'ignored' AND reserved_at_ms>=NEW.reserved_at_ms-86400000)>=500 OR EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_receipts WHERE state='rate_limited' AND finalized_at_ms>=NEW.reserved_at_ms-60000) OR EXISTS(SELECT 1 FROM twitch_managed_chatbot_timer_receipts WHERE state='rate_limited' AND finalized_at_ms>=NEW.reserved_at_ms-60000) OR EXISTS(SELECT 1 FROM twitch_managed_stream_receipts WHERE state='rate_limited' AND finalized_at_ms>=NEW.reserved_at_ms-60000))
BEGIN
 INSERT INTO twitch_managed_chatbot_timer_receipts(site_id,channel_user_id,timer_id,scheduled_at_ms,occurrence_key,attempt_id,command_activation_version,timer_activation_version,draft_revision,nonce,state,reason,reserved_at_ms,lease_until_ms,expires_at_ms,finalized_at_ms,next_rotation_json)
 VALUES(NEW.site_id,NEW.channel_user_id,NEW.timer_id,NEW.scheduled_at_ms,NEW.occurrence_key,NEW.attempt_id,NEW.command_activation_version,NEW.timer_activation_version,NEW.draft_revision,NEW.nonce,'skipped','budget-exhausted',NEW.reserved_at_ms,NEW.lease_until_ms,NEW.expires_at_ms,NEW.reserved_at_ms,NULL) ON CONFLICT DO NOTHING;
 SELECT RAISE(IGNORE);
END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_stream_global_budget BEFORE INSERT ON twitch_managed_stream_receipts
WHEN NEW.state='reserved' AND ((SELECT count(*) FROM twitch_managed_chatbot_command_receipts WHERE command_id IS NOT NULL AND reserved_at_ms>=NEW.reserved_at_ms-60000) + (SELECT count(*) FROM twitch_managed_chatbot_timer_receipts WHERE state<>'skipped' AND reserved_at_ms>=NEW.reserved_at_ms-60000) + (SELECT count(*) FROM twitch_managed_stream_receipts WHERE state<>'ignored' AND reserved_at_ms>=NEW.reserved_at_ms-60000)>=10 OR (SELECT count(*) FROM twitch_managed_chatbot_command_receipts WHERE command_id IS NOT NULL AND reserved_at_ms>=NEW.reserved_at_ms-86400000) + (SELECT count(*) FROM twitch_managed_chatbot_timer_receipts WHERE state<>'skipped' AND reserved_at_ms>=NEW.reserved_at_ms-86400000) + (SELECT count(*) FROM twitch_managed_stream_receipts WHERE state<>'ignored' AND reserved_at_ms>=NEW.reserved_at_ms-86400000)>=500 OR EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_receipts WHERE state='rate_limited' AND finalized_at_ms>=NEW.reserved_at_ms-60000) OR EXISTS(SELECT 1 FROM twitch_managed_chatbot_timer_receipts WHERE state='rate_limited' AND finalized_at_ms>=NEW.reserved_at_ms-60000) OR EXISTS(SELECT 1 FROM twitch_managed_stream_receipts WHERE state='rate_limited' AND finalized_at_ms>=NEW.reserved_at_ms-60000))
BEGIN
 INSERT INTO twitch_managed_stream_receipts(site_id,channel_user_id,event_type,native_message_id,native_attempt_id,native_subscription_id,occurrence_key,attempt_id,activation_version,draft_revision,rule_id,nonce,occurred_at_ms,reserved_at_ms,lease_until_ms,expires_at_ms,state,finalized_at_ms)
 VALUES(NEW.site_id,NEW.channel_user_id,NEW.event_type,NEW.native_message_id,NEW.native_attempt_id,NEW.native_subscription_id,NEW.occurrence_key,NEW.attempt_id,NEW.activation_version,NEW.draft_revision,NEW.rule_id,NEW.nonce,NEW.occurred_at_ms,NEW.reserved_at_ms,NEW.lease_until_ms,NEW.expires_at_ms,'ignored',NEW.reserved_at_ms) ON CONFLICT DO NOTHING;
 SELECT RAISE(IGNORE);
END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_stream_command_throttle BEFORE UPDATE ON twitch_managed_chatbot_command_receipts
WHEN OLD.state='reserved' AND NEW.state='sending' AND (EXISTS(SELECT 1 FROM twitch_managed_stream_receipts WHERE state='rate_limited' AND finalized_at_ms>=NEW.reserved_at_ms-60000))
BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_stream_timer_throttle BEFORE UPDATE ON twitch_managed_chatbot_timer_receipts
WHEN OLD.state='reserved' AND NEW.state='sending' AND (EXISTS(SELECT 1 FROM twitch_managed_stream_receipts WHERE state='rate_limited' AND finalized_at_ms>=NEW.reserved_at_ms-60000))
BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_stream_dispatch_throttle BEFORE UPDATE ON twitch_managed_stream_receipts
WHEN OLD.state='reserved' AND NEW.state='sending' AND (EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_receipts WHERE state='rate_limited' AND finalized_at_ms>=NEW.reserved_at_ms-60000) OR EXISTS(SELECT 1 FROM twitch_managed_chatbot_timer_receipts WHERE state='rate_limited' AND finalized_at_ms>=NEW.reserved_at_ms-60000) OR EXISTS(SELECT 1 FROM twitch_managed_stream_receipts WHERE state='rate_limited' AND finalized_at_ms>=NEW.reserved_at_ms-60000))
BEGIN SELECT RAISE(IGNORE); END;
