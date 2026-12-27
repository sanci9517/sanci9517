-- Review only: signed no-stakes quiz answers. One choice per viewer and
-- session, exact managed receipt, no wager, score, payout or point ledger.
CREATE TABLE IF NOT EXISTS community_quiz_answers (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 session_id TEXT NOT NULL,
 viewer_id TEXT NOT NULL CHECK(length(viewer_id) BETWEEN 1 AND 32 AND viewer_id NOT GLOB '*[^0-9]*' AND substr(viewer_id,1,1)<>'0'),
 option_index INTEGER NOT NULL CHECK(typeof(option_index)='integer' AND option_index BETWEEN 0 AND 3),
 message_id TEXT NOT NULL CHECK(length(message_id) BETWEEN 1 AND 128),
 delivery_id TEXT NOT NULL CHECK(length(delivery_id) BETWEEN 1 AND 128),
 receipt_nonce TEXT NOT NULL CHECK(length(receipt_nonce) BETWEEN 1 AND 128),
 channel_id TEXT NOT NULL CHECK(length(channel_id) BETWEEN 1 AND 32),
 attempt_id TEXT NOT NULL,
 activation_version INTEGER NOT NULL CHECK(activation_version>=1),
 draft_revision INTEGER NOT NULL CHECK(draft_revision>=1),
 command_id TEXT NOT NULL,
 occurred_at_ms INTEGER NOT NULL CHECK(typeof(occurred_at_ms)='integer' AND occurred_at_ms>=0),
 recorded_at_ms INTEGER NOT NULL CHECK(typeof(recorded_at_ms)='integer' AND recorded_at_ms BETWEEN occurred_at_ms AND occurred_at_ms+15000),
 PRIMARY KEY(site_id,session_id,viewer_id),UNIQUE(site_id,message_id),UNIQUE(site_id,delivery_id),UNIQUE(site_id,receipt_nonce),
 FOREIGN KEY(site_id,session_id) REFERENCES community_quiz_sessions(site_id,session_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS community_quiz_answer_session_options ON community_quiz_answers(site_id,session_id,option_index);
CREATE TRIGGER IF NOT EXISTS community_quiz_answer_guard
BEFORE INSERT ON community_quiz_answers BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM community_quiz_sessions s JOIN community_quiz_draft_revisions p ON p.site_id=s.site_id AND p.quiz_id=s.quiz_id AND p.revision=s.quiz_revision WHERE s.site_id=NEW.site_id AND s.session_id=NEW.session_id AND s.channel_id=NEW.channel_id AND s.state='open' AND s.opened_at_ms<=NEW.occurred_at_ms AND s.closes_at_ms>NEW.recorded_at_ms AND NEW.viewer_id<>s.channel_id AND NEW.option_index<json_array_length(p.options_json)) OR
 (SELECT count(*) FROM community_quiz_answers WHERE site_id=NEW.site_id AND session_id=NEW.session_id)>=500
 THEN RAISE(ABORT,'quiz_answer_session') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_receipts r WHERE r.site_id=NEW.site_id AND r.channel_user_id=NEW.channel_id AND r.message_id=NEW.message_id AND r.delivery_id=NEW.delivery_id AND r.nonce=NEW.receipt_nonce AND r.user_id=NEW.viewer_id AND r.attempt_id=NEW.attempt_id AND r.activation_version=NEW.activation_version AND r.draft_revision=NEW.draft_revision AND r.command_id=NEW.command_id AND r.occurred_at_ms=NEW.occurred_at_ms AND r.state='reserved' AND r.lease_until_ms>NEW.recorded_at_ms)
 THEN RAISE(ABORT,'quiz_answer_receipt') END;
END;
CREATE TRIGGER IF NOT EXISTS community_quiz_answer_claim
AFTER INSERT ON community_quiz_answers BEGIN
 UPDATE twitch_managed_chatbot_command_receipts SET state='sending' WHERE site_id=NEW.site_id AND nonce=NEW.receipt_nonce AND message_id=NEW.message_id AND delivery_id=NEW.delivery_id AND state='reserved' AND lease_until_ms>NEW.recorded_at_ms;
 SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'quiz_answer_claim') END;
END;
CREATE TRIGGER IF NOT EXISTS community_quiz_answer_immutable_update
BEFORE UPDATE ON community_quiz_answers BEGIN SELECT RAISE(ABORT,'quiz_answer_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_quiz_answer_immutable_delete
BEFORE DELETE ON community_quiz_answers WHEN EXISTS(SELECT 1 FROM community_quiz_sessions WHERE site_id=OLD.site_id AND session_id=OLD.session_id) AND EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id) BEGIN SELECT RAISE(ABORT,'quiz_answer_immutable'); END;
