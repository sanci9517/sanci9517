-- Review-only exact signed moderator/owner point-drop controls and dedup.
-- No chat sends, provider effects, cash, wagers or real points.
CREATE TABLE IF NOT EXISTS community_point_drop_chat_controls (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE RESTRICT,
 control_id TEXT NOT NULL CHECK(length(control_id)=36 AND control_id NOT GLOB '*[^a-f0-9-]*'),
 draft_id TEXT NOT NULL, draft_revision INTEGER NOT NULL CHECK(typeof(draft_revision)='integer' AND draft_revision>=1),
 state TEXT NOT NULL CHECK(state IN ('armed','revoked')),
 channel_connection_id TEXT NOT NULL,broadcaster_id TEXT NOT NULL,bot_user_id TEXT NOT NULL,
 attempt_id TEXT NOT NULL REFERENCES twitch_managed_bot_registrations(attempt_id) ON DELETE RESTRICT,
 registration_version INTEGER NOT NULL,activation_version INTEGER NOT NULL,activation_draft_revision INTEGER NOT NULL,
 channel_generation TEXT NOT NULL,operator_generation TEXT NOT NULL,
 prefix TEXT NOT NULL CHECK(length(prefix)=1 AND instr('!?.#$%&*+:-',prefix)>0),
 start_trigger TEXT NOT NULL CHECK(length(start_trigger) BETWEEN 2 AND 24 AND start_trigger NOT GLOB '*[^a-z0-9_-]*'),
 stop_trigger TEXT NOT NULL CHECK(length(stop_trigger) BETWEEN 2 AND 24 AND stop_trigger NOT GLOB '*[^a-z0-9_-]*' AND stop_trigger<>start_trigger),
 moderators INTEGER NOT NULL CHECK(moderators IN (0,1)),
 armed_at_ms INTEGER NOT NULL CHECK(typeof(armed_at_ms)='integer' AND armed_at_ms>=0),
 arm_actor_id TEXT NOT NULL CHECK(length(arm_actor_id) BETWEEN 1 AND 128),
 arm_request_id TEXT NOT NULL CHECK(length(arm_request_id)=36 AND arm_request_id NOT GLOB '*[^a-f0-9-]*'),
 revoked_at_ms INTEGER,revoke_actor_id TEXT,revoke_request_id TEXT,
 PRIMARY KEY(site_id,control_id),UNIQUE(site_id,arm_request_id),UNIQUE(site_id,revoke_request_id),
 FOREIGN KEY(site_id,draft_id) REFERENCES community_point_drop_drafts(site_id,drop_id) ON DELETE RESTRICT,
 CHECK((state='armed' AND revoked_at_ms IS NULL AND revoke_actor_id IS NULL AND revoke_request_id IS NULL) OR
       (state='revoked' AND revoked_at_ms IS NOT NULL AND typeof(revoked_at_ms)='integer' AND revoked_at_ms>=armed_at_ms AND revoke_actor_id IS NOT NULL AND length(revoke_actor_id) BETWEEN 1 AND 128 AND revoke_request_id IS NOT NULL AND length(revoke_request_id)=36 AND revoke_request_id NOT GLOB '*[^a-f0-9-]*'))
);
CREATE UNIQUE INDEX IF NOT EXISTS community_point_drop_chat_one_armed ON community_point_drop_chat_controls(site_id) WHERE state='armed';
CREATE INDEX IF NOT EXISTS community_point_drop_chat_control_global_time ON community_point_drop_chat_controls(armed_at_ms);
CREATE TRIGGER IF NOT EXISTS community_point_drop_chat_arm_guard
BEFORE INSERT ON community_point_drop_chat_controls
WHEN NEW.state<>'armed' OR (SELECT count(*) FROM community_point_drop_chat_controls WHERE site_id=NEW.site_id)>=200 OR
 (SELECT count(*) FROM community_point_drop_chat_controls WHERE site_id=NEW.site_id AND armed_at_ms>=NEW.armed_at_ms/86400000*86400000)>=10 OR
 (SELECT count(*) FROM community_point_drop_chat_controls WHERE armed_at_ms>=NEW.armed_at_ms/86400000*86400000)>=1000 OR
 NOT EXISTS(SELECT 1 FROM sites z JOIN community_point_drop_drafts d ON d.site_id=z.id JOIN site_twitch_connections t ON t.id=d.channel_connection_id AND t.site_id=d.site_id AND t.broadcaster_id=d.broadcaster_id AND t.status='connected'
 JOIN twitch_managed_chatbot_command_activations a ON a.site_id=d.site_id AND a.paused=0
 JOIN twitch_managed_bot_registrations r ON r.site_id=a.site_id AND r.attempt_id=a.attempt_id AND r.state='verified'
 WHERE z.id=NEW.site_id AND z.status='active' AND d.drop_id=NEW.draft_id AND d.revision=NEW.draft_revision AND d.state='draft'
 AND d.channel_connection_id=NEW.channel_connection_id AND d.broadcaster_id=NEW.broadcaster_id AND d.claim_trigger NOT IN (NEW.start_trigger,NEW.stop_trigger)
 AND a.attempt_id=NEW.attempt_id AND a.registration_version=NEW.registration_version AND a.activation_version=NEW.activation_version AND a.draft_revision=NEW.activation_draft_revision
 AND a.channel_connection_id=NEW.channel_connection_id AND a.channel_user_id=NEW.broadcaster_id AND a.bot_user_id=NEW.bot_user_id AND a.channel_generation=NEW.channel_generation AND a.operator_generation=NEW.operator_generation
 AND r.version=a.registration_version AND r.channel_generation=a.channel_generation AND r.operator_generation=a.operator_generation AND json_extract(a.compiled_commands_json,'$.prefix')=NEW.prefix
 AND json_extract(a.compiled_commands_json,'$.managedLoyaltyV1.enabled')=1)
BEGIN SELECT RAISE(ABORT,'invalid_point_drop_chat_arm'); END;
CREATE TRIGGER IF NOT EXISTS community_point_drop_chat_revoke_guard
BEFORE UPDATE ON community_point_drop_chat_controls
WHEN NEW.site_id<>OLD.site_id OR NEW.control_id<>OLD.control_id OR NEW.draft_id<>OLD.draft_id OR NEW.draft_revision<>OLD.draft_revision OR NEW.channel_connection_id<>OLD.channel_connection_id OR NEW.broadcaster_id<>OLD.broadcaster_id OR NEW.bot_user_id<>OLD.bot_user_id
 OR NEW.attempt_id<>OLD.attempt_id OR NEW.registration_version<>OLD.registration_version OR NEW.activation_version<>OLD.activation_version OR NEW.activation_draft_revision<>OLD.activation_draft_revision OR NEW.channel_generation<>OLD.channel_generation OR NEW.operator_generation<>OLD.operator_generation OR NEW.prefix<>OLD.prefix OR NEW.start_trigger<>OLD.start_trigger OR NEW.stop_trigger<>OLD.stop_trigger OR NEW.moderators<>OLD.moderators OR NEW.armed_at_ms<>OLD.armed_at_ms OR NEW.arm_actor_id<>OLD.arm_actor_id OR NEW.arm_request_id<>OLD.arm_request_id OR OLD.state<>'armed' OR NEW.state<>'revoked'
BEGIN SELECT RAISE(ABORT,'invalid_point_drop_chat_revoke'); END;
CREATE TABLE IF NOT EXISTS community_point_drop_chat_receipts (
 site_id TEXT NOT NULL,control_id TEXT NOT NULL,
 message_id TEXT NOT NULL CHECK(length(message_id) BETWEEN 1 AND 128 AND message_id NOT GLOB '*[^A-Za-z0-9_-]*'),
 delivery_hash TEXT NOT NULL CHECK(length(delivery_hash)=64 AND delivery_hash NOT GLOB '*[^a-f0-9]*'),
 nonce TEXT NOT NULL CHECK(length(nonce)=36 AND nonce NOT GLOB '*[^a-f0-9-]*'),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 32 AND actor_id NOT GLOB '*[^0-9]*'),
 actor_role TEXT NOT NULL CHECK(actor_role IN ('owner','moderator')),
 operation TEXT NOT NULL CHECK(operation IN ('start','stop')),
 outcome TEXT NOT NULL CHECK(outcome IN ('reserved','applied','ignored')),
 occurred_at_ms INTEGER NOT NULL CHECK(typeof(occurred_at_ms)='integer' AND occurred_at_ms>=0),
 received_at_ms INTEGER NOT NULL CHECK(typeof(received_at_ms)='integer' AND received_at_ms BETWEEN occurred_at_ms AND occurred_at_ms+60000),
 PRIMARY KEY(site_id,message_id),UNIQUE(site_id,delivery_hash),UNIQUE(site_id,nonce),
 FOREIGN KEY(site_id,control_id) REFERENCES community_point_drop_chat_controls(site_id,control_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS community_point_drop_chat_receipt_site_time ON community_point_drop_chat_receipts(site_id,received_at_ms);
CREATE INDEX IF NOT EXISTS community_point_drop_chat_receipt_global_time ON community_point_drop_chat_receipts(received_at_ms);
CREATE TRIGGER IF NOT EXISTS community_point_drop_chat_receipt_guard
BEFORE INSERT ON community_point_drop_chat_receipts
WHEN NEW.outcome<>'reserved' OR NOT EXISTS(SELECT 1 FROM community_point_drop_chat_controls c WHERE c.site_id=NEW.site_id AND c.control_id=NEW.control_id AND c.state='armed' AND c.armed_at_ms<=NEW.occurred_at_ms AND NEW.actor_id<>c.bot_user_id AND ((NEW.actor_role='owner' AND NEW.actor_id=c.broadcaster_id) OR (NEW.actor_role='moderator' AND c.moderators=1 AND NEW.actor_id<>c.broadcaster_id)))
BEGIN SELECT RAISE(ABORT,'invalid_point_drop_chat_receipt'); END;
CREATE TRIGGER IF NOT EXISTS community_point_drop_chat_receipt_finish
BEFORE UPDATE ON community_point_drop_chat_receipts
WHEN NEW.site_id<>OLD.site_id OR NEW.control_id<>OLD.control_id OR NEW.message_id<>OLD.message_id OR NEW.delivery_hash<>OLD.delivery_hash OR NEW.nonce<>OLD.nonce OR NEW.actor_id<>OLD.actor_id OR NEW.actor_role<>OLD.actor_role OR NEW.operation<>OLD.operation OR NEW.occurred_at_ms<>OLD.occurred_at_ms OR NEW.received_at_ms<>OLD.received_at_ms OR OLD.outcome<>'reserved' OR NEW.outcome NOT IN ('applied','ignored')
BEGIN SELECT RAISE(ABORT,'invalid_point_drop_chat_receipt_finish'); END;
