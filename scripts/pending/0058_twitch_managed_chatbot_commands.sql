-- Manual-only additive candidate. Requires 0054/0055/0057. Command-only
-- managed runtime. Existing private chatbot configuration remains untouched.
CREATE TABLE IF NOT EXISTS twitch_managed_chatbot_command_activations (
 site_id TEXT PRIMARY KEY REFERENCES sites(id) ON DELETE RESTRICT,
 attempt_id TEXT NOT NULL REFERENCES twitch_managed_bot_registrations(attempt_id) ON DELETE RESTRICT,
 subscription_id TEXT NOT NULL CHECK(length(subscription_id) BETWEEN 1 AND 128 AND subscription_id NOT GLOB '*[^A-Za-z0-9_-]*'),
 registration_version INTEGER NOT NULL CHECK(typeof(registration_version)='integer' AND registration_version BETWEEN 1 AND 9007199254740991),
 activation_version INTEGER NOT NULL CHECK(typeof(activation_version)='integer' AND activation_version BETWEEN 1 AND 9007199254740991),
 draft_revision INTEGER NOT NULL CHECK(typeof(draft_revision)='integer' AND draft_revision BETWEEN 1 AND 9007199254740991),
 channel_connection_id TEXT NOT NULL,
 channel_user_id TEXT NOT NULL CHECK(length(channel_user_id) BETWEEN 1 AND 32 AND channel_user_id NOT GLOB '*[^0-9]*'),
 channel_generation TEXT NOT NULL CHECK(length(channel_generation)=32 AND channel_generation NOT GLOB '*[^0-9a-f]*'),
 operator_generation TEXT NOT NULL CHECK(length(operator_generation) BETWEEN 1 AND 16 AND operator_generation NOT GLOB '*[^0-9]*' AND CAST(operator_generation AS INTEGER) BETWEEN 1 AND 9007199254740991),
 bot_user_id TEXT NOT NULL CHECK(length(bot_user_id) BETWEEN 1 AND 32 AND bot_user_id NOT GLOB '*[^0-9]*' AND bot_user_id<>channel_user_id),
 client_id TEXT NOT NULL,
 callback TEXT NOT NULL CHECK(length(callback) BETWEEN 1 AND 2048),
 compiled_commands_json TEXT NOT NULL CHECK(length(compiled_commands_json)<=65536 AND json_valid(compiled_commands_json)
   AND json_extract(compiled_commands_json,'$.siteId')=site_id
   AND json_extract(compiled_commands_json,'$.channelId')=channel_user_id
   AND json_extract(compiled_commands_json,'$.botUserId')=bot_user_id
   AND json_extract(compiled_commands_json,'$.platform')='twitch'
   AND json_extract(compiled_commands_json,'$.revision')=draft_revision
   AND json_extract(compiled_commands_json,'$.enabled')=1
   AND json_type(compiled_commands_json,'$.commands')='array'
   AND json_array_length(compiled_commands_json,'$.commands')<=200),
 paused INTEGER NOT NULL CHECK(typeof(paused)='integer' AND paused IN (0,1)),
 activated_at_ms INTEGER NOT NULL CHECK(typeof(activated_at_ms)='integer' AND activated_at_ms BETWEEN 0 AND 9007199254740991),
 updated_at_ms INTEGER NOT NULL CHECK(typeof(updated_at_ms)='integer' AND updated_at_ms BETWEEN activated_at_ms AND 9007199254740991)
);
CREATE TRIGGER IF NOT EXISTS twitch_managed_command_activation_insert_guard
BEFORE INSERT ON twitch_managed_chatbot_command_activations
WHEN (NOT EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_activations a WHERE a.site_id=NEW.site_id) AND NEW.activation_version<>1) OR NEW.paused<>0 OR NEW.updated_at_ms<>NEW.activated_at_ms
BEGIN SELECT RAISE(ABORT,'invalid_managed_command_activation'); END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_command_activation_update_guard
BEFORE UPDATE ON twitch_managed_chatbot_command_activations
WHEN NEW.site_id<>OLD.site_id OR NEW.activation_version<>OLD.activation_version+1 OR NEW.updated_at_ms<OLD.updated_at_ms
  OR (NEW.paused=0 AND NEW.activated_at_ms<>NEW.updated_at_ms)
  OR (NEW.paused=1 AND (NEW.attempt_id<>OLD.attempt_id OR NEW.subscription_id<>OLD.subscription_id OR NEW.registration_version<>OLD.registration_version
    OR NEW.draft_revision<>OLD.draft_revision OR NEW.channel_connection_id<>OLD.channel_connection_id OR NEW.channel_user_id<>OLD.channel_user_id
    OR NEW.channel_generation<>OLD.channel_generation OR NEW.operator_generation<>OLD.operator_generation OR NEW.bot_user_id<>OLD.bot_user_id
    OR NEW.client_id<>OLD.client_id OR NEW.callback<>OLD.callback OR NEW.compiled_commands_json<>OLD.compiled_commands_json OR NEW.activated_at_ms<>OLD.activated_at_ms))
BEGIN SELECT RAISE(ABORT,'invalid_managed_command_activation_transition'); END;

-- Durable receipt + one-shot send reservation. Message/delivery IDs are
-- deduplicated across activation revisions and generations; no raw message,
-- rendered reply, access token, grant or webhook body is persisted.
CREATE TABLE IF NOT EXISTS twitch_managed_chatbot_command_receipts (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE RESTRICT,
 channel_user_id TEXT NOT NULL CHECK(length(channel_user_id) BETWEEN 1 AND 32 AND channel_user_id NOT GLOB '*[^0-9]*'),
 message_id TEXT NOT NULL CHECK(length(message_id) BETWEEN 1 AND 128 AND message_id NOT GLOB '*[^A-Za-z0-9_-]*'),
 delivery_id TEXT NOT NULL CHECK(length(delivery_id) BETWEEN 1 AND 128 AND delivery_id NOT GLOB '*[^A-Za-z0-9_-]*'),
 attempt_id TEXT NOT NULL REFERENCES twitch_managed_bot_registrations(attempt_id) ON DELETE RESTRICT,
 activation_version INTEGER NOT NULL CHECK(typeof(activation_version)='integer' AND activation_version BETWEEN 1 AND 9007199254740991),
 draft_revision INTEGER NOT NULL CHECK(typeof(draft_revision)='integer' AND draft_revision BETWEEN 1 AND 9007199254740991),
 nonce TEXT NOT NULL UNIQUE CHECK(length(nonce)=64 AND nonce NOT GLOB '*[^0-9a-f]*'),
 user_id TEXT NOT NULL CHECK(length(user_id) BETWEEN 1 AND 32 AND user_id NOT GLOB '*[^0-9]*'),
 command_id TEXT CHECK(command_id IS NULL OR (length(command_id) BETWEEN 1 AND 128 AND command_id NOT GLOB '*[^A-Za-z0-9_.:-]*')),
 state TEXT NOT NULL CHECK(state IN ('ignored','reserved','sending','sent','dropped','rejected','rate_limited','uncertain','cancelled')),
 occurred_at_ms INTEGER NOT NULL CHECK(typeof(occurred_at_ms)='integer' AND occurred_at_ms BETWEEN 0 AND 9007199254740991),
 reserved_at_ms INTEGER NOT NULL CHECK(typeof(reserved_at_ms)='integer' AND reserved_at_ms>=occurred_at_ms AND reserved_at_ms<=9007199081940991),
 lease_until_ms INTEGER NOT NULL CHECK(typeof(lease_until_ms)='integer' AND lease_until_ms=reserved_at_ms+30000),
 expires_at_ms INTEGER NOT NULL CHECK(typeof(expires_at_ms)='integer' AND expires_at_ms=reserved_at_ms+172800000),
 finalized_at_ms INTEGER CHECK(finalized_at_ms IS NULL OR (typeof(finalized_at_ms)='integer' AND finalized_at_ms>=reserved_at_ms AND finalized_at_ms<=9007199254740991)),
 PRIMARY KEY(site_id,channel_user_id,message_id), UNIQUE(site_id,delivery_id),
 CHECK((state='ignored' AND command_id IS NULL AND finalized_at_ms=reserved_at_ms) OR
       (state IN ('reserved','sending') AND command_id IS NOT NULL AND finalized_at_ms IS NULL) OR
       (state IN ('sent','dropped','rejected','rate_limited','uncertain','cancelled') AND command_id IS NOT NULL AND finalized_at_ms IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS twitch_managed_command_receipts_budget ON twitch_managed_chatbot_command_receipts(site_id,reserved_at_ms);
CREATE INDEX IF NOT EXISTS twitch_managed_command_receipts_cooldown ON twitch_managed_chatbot_command_receipts(site_id,channel_user_id,command_id,reserved_at_ms);
CREATE INDEX IF NOT EXISTS twitch_managed_command_receipts_user_cooldown ON twitch_managed_chatbot_command_receipts(site_id,channel_user_id,command_id,user_id,reserved_at_ms);
CREATE INDEX IF NOT EXISTS twitch_managed_command_receipts_expiry ON twitch_managed_chatbot_command_receipts(site_id,expires_at_ms);
CREATE TRIGGER IF NOT EXISTS twitch_managed_command_receipt_insert_guard
BEFORE INSERT ON twitch_managed_chatbot_command_receipts
WHEN NEW.state NOT IN ('ignored','reserved') OR NOT EXISTS(
 SELECT 1 FROM twitch_managed_chatbot_command_activations a WHERE a.site_id=NEW.site_id AND a.attempt_id=NEW.attempt_id AND a.activation_version=NEW.activation_version AND a.draft_revision=NEW.draft_revision AND a.channel_user_id=NEW.channel_user_id AND a.paused=0 AND NEW.occurred_at_ms>=a.activated_at_ms)
BEGIN SELECT RAISE(ABORT,'invalid_managed_command_receipt'); END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_command_receipt_update_guard
BEFORE UPDATE ON twitch_managed_chatbot_command_receipts
WHEN NEW.site_id<>OLD.site_id OR NEW.channel_user_id<>OLD.channel_user_id OR NEW.message_id<>OLD.message_id OR NEW.delivery_id<>OLD.delivery_id OR NEW.attempt_id<>OLD.attempt_id OR NEW.activation_version<>OLD.activation_version OR NEW.draft_revision<>OLD.draft_revision OR NEW.nonce<>OLD.nonce OR NEW.user_id<>OLD.user_id OR NEW.command_id IS NOT OLD.command_id OR NEW.occurred_at_ms<>OLD.occurred_at_ms OR NEW.reserved_at_ms<>OLD.reserved_at_ms OR NEW.lease_until_ms<>OLD.lease_until_ms OR NEW.expires_at_ms<>OLD.expires_at_ms OR NOT (
 (OLD.state='reserved' AND NEW.state='sending' AND NEW.finalized_at_ms IS NULL) OR
 (OLD.state='reserved' AND NEW.state IN ('cancelled','uncertain')) OR
 (OLD.state='sending' AND NEW.state IN ('sent','dropped','rejected','rate_limited','uncertain','cancelled')))
BEGIN SELECT RAISE(ABORT,'invalid_managed_command_receipt_transition'); END;
