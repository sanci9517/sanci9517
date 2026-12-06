-- Manual-only additive candidate. Requires 0058. Managed timer activation is
-- separately fenced; the private scheduler/config and receipt ledger are untouched.
CREATE TABLE IF NOT EXISTS twitch_managed_chatbot_timer_activations (
 site_id TEXT PRIMARY KEY REFERENCES sites(id) ON DELETE RESTRICT,
 command_activation_version INTEGER NOT NULL CHECK(typeof(command_activation_version)='integer' AND command_activation_version BETWEEN 1 AND 9007199254740991),
 timer_activation_version INTEGER NOT NULL CHECK(typeof(timer_activation_version)='integer' AND timer_activation_version BETWEEN 1 AND 9007199254740991),
 draft_revision INTEGER NOT NULL CHECK(typeof(draft_revision)='integer' AND draft_revision BETWEEN 1 AND 9007199254740991),
 attempt_id TEXT NOT NULL REFERENCES twitch_managed_bot_registrations(attempt_id) ON DELETE RESTRICT,
 channel_user_id TEXT NOT NULL CHECK(length(channel_user_id) BETWEEN 1 AND 32 AND channel_user_id NOT GLOB '*[^0-9]*'),
 timers_json TEXT NOT NULL CHECK(length(timers_json)<=65536 AND json_valid(timers_json) AND json_type(timers_json)='array' AND json_array_length(timers_json) BETWEEN 1 AND 30),
 paused INTEGER NOT NULL CHECK(typeof(paused)='integer' AND paused IN (0,1)),
 activated_at_ms INTEGER NOT NULL CHECK(typeof(activated_at_ms)='integer' AND activated_at_ms BETWEEN 0 AND 9007199254740991),
 updated_at_ms INTEGER NOT NULL CHECK(typeof(updated_at_ms)='integer' AND updated_at_ms BETWEEN activated_at_ms AND 9007199254740991)
);
CREATE TRIGGER IF NOT EXISTS twitch_managed_timer_activation_insert_guard
BEFORE INSERT ON twitch_managed_chatbot_timer_activations
WHEN (NOT EXISTS(SELECT 1 FROM twitch_managed_chatbot_timer_activations WHERE site_id=NEW.site_id) AND NEW.timer_activation_version<>1)
 OR NEW.paused<>0 OR NEW.updated_at_ms<>NEW.activated_at_ms OR NOT EXISTS(
 SELECT 1 FROM twitch_managed_chatbot_command_activations a WHERE a.site_id=NEW.site_id AND a.attempt_id=NEW.attempt_id AND a.channel_user_id=NEW.channel_user_id
 AND a.activation_version=NEW.command_activation_version AND a.draft_revision=NEW.draft_revision AND a.paused=0 AND a.activated_at_ms<=NEW.activated_at_ms)
BEGIN SELECT RAISE(ABORT,'invalid_managed_timer_activation'); END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_timer_activation_update_guard
BEFORE UPDATE ON twitch_managed_chatbot_timer_activations
WHEN NEW.site_id<>OLD.site_id OR NEW.timer_activation_version<>OLD.timer_activation_version+1 OR NEW.updated_at_ms<OLD.updated_at_ms
 OR (NEW.paused=0 AND (NEW.updated_at_ms<>NEW.activated_at_ms OR NOT EXISTS(
 SELECT 1 FROM twitch_managed_chatbot_command_activations a WHERE a.site_id=NEW.site_id AND a.attempt_id=NEW.attempt_id AND a.channel_user_id=NEW.channel_user_id
 AND a.activation_version=NEW.command_activation_version AND a.draft_revision=NEW.draft_revision AND a.paused=0 AND a.activated_at_ms<=NEW.activated_at_ms)))
 OR (NEW.paused=1 AND (OLD.paused<>0 OR NEW.command_activation_version<>OLD.command_activation_version OR NEW.draft_revision<>OLD.draft_revision OR NEW.attempt_id<>OLD.attempt_id
 OR NEW.channel_user_id<>OLD.channel_user_id OR NEW.timers_json<>OLD.timers_json OR NEW.activated_at_ms<>OLD.activated_at_ms))
BEGIN SELECT RAISE(ABORT,'invalid_managed_timer_activation_transition'); END;

CREATE TABLE IF NOT EXISTS twitch_managed_chatbot_timer_states (
 site_id TEXT NOT NULL REFERENCES twitch_managed_chatbot_timer_activations(site_id) ON DELETE RESTRICT,
 timer_id TEXT NOT NULL CHECK(length(timer_id) BETWEEN 1 AND 64 AND timer_id NOT GLOB '*[^A-Za-z0-9_.:-]*'),
 activation_version INTEGER NOT NULL CHECK(typeof(activation_version)='integer' AND activation_version BETWEEN 1 AND 9007199254740991),
 last_processed_ms INTEGER NOT NULL CHECK(typeof(last_processed_ms)='integer' AND last_processed_ms BETWEEN 0 AND 9007199254740991),
 last_success_ms INTEGER CHECK(last_success_ms IS NULL OR (typeof(last_success_ms)='integer' AND last_success_ms BETWEEN 0 AND 9007199254740991)),
 rotation_json TEXT CHECK(rotation_json IS NULL OR (length(rotation_json)<=4096 AND json_valid(rotation_json) AND json_type(rotation_json)='object')),
 PRIMARY KEY(site_id,timer_id)
);
CREATE TRIGGER IF NOT EXISTS twitch_managed_timer_activation_reset_states
AFTER UPDATE ON twitch_managed_chatbot_timer_activations
BEGIN
 DELETE FROM twitch_managed_chatbot_timer_states WHERE site_id=NEW.site_id AND (NEW.channel_user_id<>OLD.channel_user_id OR NOT EXISTS(
  SELECT 1 FROM json_each(NEW.timers_json) e WHERE json_extract(e.value,'$.id')=timer_id));
 UPDATE twitch_managed_chatbot_timer_states SET activation_version=NEW.timer_activation_version WHERE site_id=NEW.site_id;
END;

-- Real timer identifiers and scheduled instants. No fabricated viewer IDs,
-- command IDs, rendered messages, provider payloads or credentials.
CREATE TABLE IF NOT EXISTS twitch_managed_chatbot_timer_receipts (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE RESTRICT,
 channel_user_id TEXT NOT NULL CHECK(length(channel_user_id) BETWEEN 1 AND 32 AND channel_user_id NOT GLOB '*[^0-9]*'),
 timer_id TEXT NOT NULL CHECK(length(timer_id) BETWEEN 1 AND 64 AND timer_id NOT GLOB '*[^A-Za-z0-9_.:-]*'),
 scheduled_at_ms INTEGER NOT NULL CHECK(typeof(scheduled_at_ms)='integer' AND scheduled_at_ms BETWEEN 0 AND 9007199254740991),
 occurrence_key TEXT NOT NULL CHECK(length(occurrence_key) BETWEEN 1 AND 128),
 attempt_id TEXT NOT NULL REFERENCES twitch_managed_bot_registrations(attempt_id) ON DELETE RESTRICT,
 command_activation_version INTEGER NOT NULL CHECK(typeof(command_activation_version)='integer' AND command_activation_version BETWEEN 1 AND 9007199254740991),
 timer_activation_version INTEGER NOT NULL CHECK(typeof(timer_activation_version)='integer' AND timer_activation_version BETWEEN 1 AND 9007199254740991),
 draft_revision INTEGER NOT NULL CHECK(typeof(draft_revision)='integer' AND draft_revision BETWEEN 1 AND 9007199254740991),
 nonce TEXT NOT NULL UNIQUE CHECK(length(nonce)=64 AND nonce NOT GLOB '*[^0-9a-f]*'),
 state TEXT NOT NULL CHECK(state IN ('skipped','reserved','sending','sent','dropped','rejected','rate_limited','uncertain','cancelled')),
 reason TEXT CHECK(reason IS NULL OR (length(reason) BETWEEN 1 AND 64 AND reason NOT GLOB '*[^a-z0-9-]*')),
 reserved_at_ms INTEGER NOT NULL CHECK(typeof(reserved_at_ms)='integer' AND reserved_at_ms>=scheduled_at_ms AND reserved_at_ms<=9007199081940991),
 lease_until_ms INTEGER NOT NULL CHECK(typeof(lease_until_ms)='integer' AND lease_until_ms=reserved_at_ms+20000),
 expires_at_ms INTEGER NOT NULL CHECK(typeof(expires_at_ms)='integer' AND expires_at_ms=reserved_at_ms+172800000),
 finalized_at_ms INTEGER CHECK(finalized_at_ms IS NULL OR (typeof(finalized_at_ms)='integer' AND finalized_at_ms>=reserved_at_ms AND finalized_at_ms<=9007199254740991)),
 next_rotation_json TEXT CHECK(next_rotation_json IS NULL OR (length(next_rotation_json)<=4096 AND json_valid(next_rotation_json) AND json_type(next_rotation_json)='object')),
 PRIMARY KEY(site_id,channel_user_id,timer_id,scheduled_at_ms),
 UNIQUE(site_id,channel_user_id,timer_id,occurrence_key),
 CHECK((state='skipped' AND reason IS NOT NULL AND finalized_at_ms=reserved_at_ms AND next_rotation_json IS NULL) OR
       (state IN ('reserved','sending') AND reason IS NULL AND finalized_at_ms IS NULL AND next_rotation_json IS NOT NULL) OR
       (state IN ('sent','dropped','rejected','rate_limited','uncertain','cancelled') AND reason IS NULL AND finalized_at_ms IS NOT NULL AND next_rotation_json IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS twitch_managed_timer_receipts_budget ON twitch_managed_chatbot_timer_receipts(site_id,reserved_at_ms);
CREATE INDEX IF NOT EXISTS twitch_managed_timer_receipts_cooldown ON twitch_managed_chatbot_timer_receipts(site_id,channel_user_id,timer_id,reserved_at_ms);
CREATE INDEX IF NOT EXISTS twitch_managed_timer_receipts_expiry ON twitch_managed_chatbot_timer_receipts(site_id,expires_at_ms);
CREATE TRIGGER IF NOT EXISTS twitch_managed_timer_receipt_insert_guard
BEFORE INSERT ON twitch_managed_chatbot_timer_receipts
WHEN NEW.state NOT IN ('skipped','reserved') OR NOT EXISTS(
 SELECT 1 FROM twitch_managed_chatbot_timer_activations t JOIN twitch_managed_chatbot_command_activations a ON a.site_id=t.site_id
 WHERE t.site_id=NEW.site_id AND t.attempt_id=NEW.attempt_id AND t.channel_user_id=NEW.channel_user_id AND t.command_activation_version=NEW.command_activation_version AND t.timer_activation_version=NEW.timer_activation_version AND t.draft_revision=NEW.draft_revision AND t.paused=0
 AND a.attempt_id=t.attempt_id AND a.channel_user_id=t.channel_user_id AND a.draft_revision=t.draft_revision AND a.activation_version=t.command_activation_version AND a.paused=0
 AND NEW.scheduled_at_ms>t.activated_at_ms AND EXISTS(SELECT 1 FROM json_each(t.timers_json) e WHERE json_extract(e.value,'$.id')=NEW.timer_id AND json_extract(e.value,'$.enabled')=1)
 ) OR EXISTS(SELECT 1 FROM twitch_managed_chatbot_timer_states s WHERE s.site_id=NEW.site_id AND s.timer_id=NEW.timer_id AND s.last_processed_ms>=NEW.scheduled_at_ms)
BEGIN SELECT RAISE(ABORT,'invalid_managed_timer_receipt'); END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_timer_receipt_update_guard
BEFORE UPDATE ON twitch_managed_chatbot_timer_receipts
WHEN NEW.site_id<>OLD.site_id OR NEW.channel_user_id<>OLD.channel_user_id OR NEW.timer_id<>OLD.timer_id OR NEW.scheduled_at_ms<>OLD.scheduled_at_ms OR NEW.occurrence_key<>OLD.occurrence_key
 OR NEW.attempt_id<>OLD.attempt_id OR NEW.command_activation_version<>OLD.command_activation_version OR NEW.timer_activation_version<>OLD.timer_activation_version OR NEW.draft_revision<>OLD.draft_revision
 OR NEW.nonce<>OLD.nonce OR NEW.reason IS NOT OLD.reason OR NEW.reserved_at_ms<>OLD.reserved_at_ms OR NEW.lease_until_ms<>OLD.lease_until_ms OR NEW.expires_at_ms<>OLD.expires_at_ms OR NEW.next_rotation_json IS NOT OLD.next_rotation_json
 OR NOT ((OLD.state='reserved' AND NEW.state='sending' AND NEW.finalized_at_ms IS NULL)
 OR (OLD.state='reserved' AND NEW.state IN ('cancelled','uncertain'))
 OR (OLD.state='sending' AND NEW.state IN ('sent','dropped','rejected','rate_limited','uncertain','cancelled')))
BEGIN SELECT RAISE(ABORT,'invalid_managed_timer_receipt_transition'); END;
-- A receipt and its processed marker are one SQLite transaction. Rotation only
-- advances on positive delivery, never on a drop, uncertainty or stale version.
CREATE TRIGGER IF NOT EXISTS twitch_managed_timer_receipt_processed
AFTER INSERT ON twitch_managed_chatbot_timer_receipts
BEGIN
 INSERT INTO twitch_managed_chatbot_timer_states(site_id,timer_id,activation_version,last_processed_ms,last_success_ms,rotation_json)
 VALUES(NEW.site_id,NEW.timer_id,NEW.timer_activation_version,NEW.scheduled_at_ms,NULL,NULL)
 ON CONFLICT(site_id,timer_id) DO UPDATE SET last_processed_ms=excluded.last_processed_ms;
END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_timer_receipt_success
AFTER UPDATE ON twitch_managed_chatbot_timer_receipts WHEN NEW.state='sent'
BEGIN
 UPDATE twitch_managed_chatbot_timer_states SET last_success_ms=NEW.finalized_at_ms,rotation_json=NEW.next_rotation_json
 WHERE site_id=NEW.site_id AND timer_id=NEW.timer_id AND activation_version=NEW.timer_activation_version AND last_processed_ms=NEW.scheduled_at_ms;
END;

-- Physical cross-ledger admission, independent of feature gates. The existing
-- 0058 command writer remains compatible even if timer flags are later disabled.
-- At the shared cap, preserve the native incoming delivery as an ignored receipt
-- rather than leaving a retryable command. Nested INSERT has NULL command_id.
CREATE TRIGGER IF NOT EXISTS twitch_managed_combined_command_budget
BEFORE INSERT ON twitch_managed_chatbot_command_receipts
WHEN NEW.command_id IS NOT NULL AND (
 (SELECT count(*) FROM twitch_managed_chatbot_command_receipts WHERE site_id=NEW.site_id AND command_id IS NOT NULL AND reserved_at_ms>=NEW.reserved_at_ms-60000)
 +(SELECT count(*) FROM twitch_managed_chatbot_timer_receipts WHERE site_id=NEW.site_id AND state<>'skipped' AND reserved_at_ms>=NEW.reserved_at_ms-60000)>=10
 OR (SELECT count(*) FROM twitch_managed_chatbot_command_receipts WHERE site_id=NEW.site_id AND command_id IS NOT NULL AND reserved_at_ms>=NEW.reserved_at_ms-86400000)
 +(SELECT count(*) FROM twitch_managed_chatbot_timer_receipts WHERE site_id=NEW.site_id AND state<>'skipped' AND reserved_at_ms>=NEW.reserved_at_ms-86400000)>=500
 OR EXISTS(SELECT 1 FROM twitch_managed_chatbot_timer_receipts WHERE site_id=NEW.site_id AND state='rate_limited' AND finalized_at_ms>=NEW.reserved_at_ms-60000))
BEGIN
 INSERT INTO twitch_managed_chatbot_command_receipts(site_id,channel_user_id,message_id,delivery_id,attempt_id,activation_version,draft_revision,nonce,user_id,command_id,state,occurred_at_ms,reserved_at_ms,lease_until_ms,expires_at_ms,finalized_at_ms)
 VALUES(NEW.site_id,NEW.channel_user_id,NEW.message_id,NEW.delivery_id,NEW.attempt_id,NEW.activation_version,NEW.draft_revision,NEW.nonce,NEW.user_id,NULL,'ignored',NEW.occurred_at_ms,NEW.reserved_at_ms,NEW.lease_until_ms,NEW.expires_at_ms,NEW.reserved_at_ms)
 ON CONFLICT DO NOTHING;
 SELECT RAISE(IGNORE);
END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_combined_timer_budget
BEFORE INSERT ON twitch_managed_chatbot_timer_receipts
WHEN NEW.state='reserved' AND (
 (SELECT count(*) FROM twitch_managed_chatbot_command_receipts WHERE site_id=NEW.site_id AND command_id IS NOT NULL AND reserved_at_ms>=NEW.reserved_at_ms-60000)
 +(SELECT count(*) FROM twitch_managed_chatbot_timer_receipts WHERE site_id=NEW.site_id AND state<>'skipped' AND reserved_at_ms>=NEW.reserved_at_ms-60000)>=10
 OR (SELECT count(*) FROM twitch_managed_chatbot_command_receipts WHERE site_id=NEW.site_id AND command_id IS NOT NULL AND reserved_at_ms>=NEW.reserved_at_ms-86400000)
 +(SELECT count(*) FROM twitch_managed_chatbot_timer_receipts WHERE site_id=NEW.site_id AND state<>'skipped' AND reserved_at_ms>=NEW.reserved_at_ms-86400000)>=500
 OR EXISTS(SELECT 1 FROM twitch_managed_chatbot_timer_receipts WHERE site_id=NEW.site_id AND state<>'skipped' AND reserved_at_ms>=NEW.reserved_at_ms-50000)
 OR EXISTS(SELECT 1 FROM twitch_managed_chatbot_timer_receipts WHERE site_id=NEW.site_id AND state='rate_limited' AND finalized_at_ms>=NEW.reserved_at_ms-60000)
 OR EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_receipts WHERE site_id=NEW.site_id AND state='rate_limited' AND finalized_at_ms>=NEW.reserved_at_ms-60000))
BEGIN SELECT RAISE(IGNORE); END;

-- A command may have reserved before a concurrent timer receives HTTP 429.
-- Fail closed at its one-shot dispatch transition as well. Using reservation
-- time makes the check conservative for the entire (<=30 second) command lease.
CREATE TRIGGER IF NOT EXISTS twitch_managed_combined_command_dispatch_throttle
BEFORE UPDATE ON twitch_managed_chatbot_command_receipts
WHEN OLD.state='reserved' AND NEW.state='sending' AND (
 EXISTS(SELECT 1 FROM twitch_managed_chatbot_timer_receipts WHERE site_id=NEW.site_id AND state='rate_limited' AND finalized_at_ms>=NEW.reserved_at_ms-60000)
 OR EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_receipts WHERE site_id=NEW.site_id AND state='rate_limited' AND finalized_at_ms>=NEW.reserved_at_ms-60000)
)
BEGIN SELECT RAISE(IGNORE); END;
