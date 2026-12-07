-- Manual-only additive candidate. Requires 0059 (managed timer activations).
-- V2 namespace deliberately preserves the incompatible pre-existing production
-- 0063 activity table and triggers; no legacy reads, updates or data migration.
-- Retain only activation-scoped, domain-separated HMAC pseudonyms and times;
-- no viewer ID, chat text, display name, provider payload or credential.
-- A single O(1) row per site bounds write volume even under repeated capped
-- webhook traffic. Day is UTC; deleting expired events cannot reopen the cap.
CREATE TABLE IF NOT EXISTS twitch_managed_chatbot_timer_activity_v2_limits (
 site_id TEXT PRIMARY KEY REFERENCES sites(id) ON DELETE RESTRICT,
 utc_day INTEGER NOT NULL CHECK(typeof(utc_day)='integer' AND utc_day>=0),
 accepted_count INTEGER NOT NULL CHECK(typeof(accepted_count)='integer' AND accepted_count BETWEEN 1 AND 2000),
 retained_count INTEGER NOT NULL CHECK(typeof(retained_count)='integer' AND retained_count BETWEEN 0 AND 4000)
);
CREATE TABLE IF NOT EXISTS twitch_managed_chatbot_timer_activity_v2 (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE RESTRICT,
 attempt_id TEXT NOT NULL REFERENCES twitch_managed_bot_registrations(attempt_id) ON DELETE RESTRICT,
 command_activation_version INTEGER NOT NULL CHECK(typeof(command_activation_version)='integer' AND command_activation_version BETWEEN 1 AND 9007199254740991),
 timer_activation_version INTEGER NOT NULL CHECK(typeof(timer_activation_version)='integer' AND timer_activation_version BETWEEN 1 AND 9007199254740991),
 draft_revision INTEGER NOT NULL CHECK(typeof(draft_revision)='integer' AND draft_revision BETWEEN 1 AND 9007199254740991),
 scope_hash TEXT NOT NULL CHECK(length(scope_hash)=64 AND scope_hash NOT GLOB '*[^0-9a-f]*'),
 message_hash TEXT NOT NULL CHECK(length(message_hash)=64 AND message_hash NOT GLOB '*[^0-9a-f]*'),
 delivery_hash TEXT NOT NULL CHECK(length(delivery_hash)=64 AND delivery_hash NOT GLOB '*[^0-9a-f]*'),
 contributor_hash TEXT NOT NULL CHECK(length(contributor_hash)=64 AND contributor_hash NOT GLOB '*[^0-9a-f]*'),
 occurred_at_ms INTEGER NOT NULL CHECK(typeof(occurred_at_ms)='integer' AND occurred_at_ms>=0),
 received_at_ms INTEGER NOT NULL CHECK(typeof(received_at_ms)='integer' AND received_at_ms BETWEEN occurred_at_ms AND occurred_at_ms+60000 AND received_at_ms<=9007199164740991),
 expires_at_ms INTEGER NOT NULL CHECK(typeof(expires_at_ms)='integer' AND expires_at_ms=received_at_ms+90000000),
 PRIMARY KEY(site_id,scope_hash,message_hash),
 UNIQUE(site_id,scope_hash,delivery_hash)
);
CREATE INDEX IF NOT EXISTS twitch_managed_timer_activity_v2_window ON twitch_managed_chatbot_timer_activity_v2(site_id,scope_hash,occurred_at_ms);
CREATE INDEX IF NOT EXISTS twitch_managed_timer_activity_v2_expiry ON twitch_managed_chatbot_timer_activity_v2(site_id,expires_at_ms);
CREATE TRIGGER IF NOT EXISTS twitch_managed_timer_activity_v2_insert_guard
BEFORE INSERT ON twitch_managed_chatbot_timer_activity_v2
WHEN NOT EXISTS(SELECT 1 FROM twitch_managed_chatbot_timer_activations t WHERE t.site_id=NEW.site_id AND t.attempt_id=NEW.attempt_id
 AND t.command_activation_version=NEW.command_activation_version AND t.timer_activation_version=NEW.timer_activation_version
 AND t.draft_revision=NEW.draft_revision AND t.paused=0 AND t.activated_at_ms<=NEW.occurred_at_ms
 AND EXISTS(SELECT 1 FROM json_each(t.timers_json) timer WHERE json_type(timer.value,'$.activity')='object'))
 OR NOT EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_activations a WHERE a.site_id=NEW.site_id AND a.attempt_id=NEW.attempt_id
 AND a.activation_version=NEW.command_activation_version AND a.draft_revision=NEW.draft_revision AND a.paused=0 AND a.activated_at_ms<=NEW.occurred_at_ms)
 OR EXISTS(SELECT 1 FROM twitch_managed_chatbot_timer_activity_v2_limits WHERE site_id=NEW.site_id AND
 (retained_count>=4000 OR utc_day>NEW.received_at_ms/86400000 OR (utc_day=NEW.received_at_ms/86400000 AND accepted_count>=2000)))
BEGIN SELECT RAISE(ABORT,'invalid_managed_timer_activity'); END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_timer_activity_v2_immutable
BEFORE UPDATE ON twitch_managed_chatbot_timer_activity_v2
BEGIN SELECT RAISE(ABORT,'immutable_managed_timer_activity'); END;

CREATE TRIGGER IF NOT EXISTS twitch_managed_timer_activity_v2_increment_limit
AFTER INSERT ON twitch_managed_chatbot_timer_activity_v2
BEGIN
 INSERT INTO twitch_managed_chatbot_timer_activity_v2_limits(site_id,utc_day,accepted_count,retained_count) VALUES(NEW.site_id,NEW.received_at_ms/86400000,1,1)
 ON CONFLICT(site_id) DO UPDATE SET accepted_count=CASE WHEN utc_day=excluded.utc_day THEN accepted_count+1 ELSE 1 END,
 utc_day=excluded.utc_day,retained_count=retained_count+1;
END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_timer_activity_v2_decrement_limit
AFTER DELETE ON twitch_managed_chatbot_timer_activity_v2
BEGIN
 UPDATE twitch_managed_chatbot_timer_activity_v2_limits SET retained_count=retained_count-1 WHERE site_id=OLD.site_id;
END;
