-- Manual-only additive global provider-effect budget. Requires 0058/0059.
-- One platform-managed bot identity serves every site; the existing per-site
-- budgets remain enforced. Count all non-ignored/non-skipped reservations,
-- including uncertain and cancelled effects, rather than only successes.
-- Partial global indexes bound range scans without reading other site data
-- into application code. No new data, deletion or provider operation.
CREATE INDEX IF NOT EXISTS twitch_managed_command_receipts_global_budget
 ON twitch_managed_chatbot_command_receipts(reserved_at_ms) WHERE command_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS twitch_managed_timer_receipts_global_budget
 ON twitch_managed_chatbot_timer_receipts(reserved_at_ms) WHERE state<>'skipped';
CREATE INDEX IF NOT EXISTS twitch_managed_command_receipts_global_throttle
 ON twitch_managed_chatbot_command_receipts(finalized_at_ms) WHERE state='rate_limited';
CREATE INDEX IF NOT EXISTS twitch_managed_timer_receipts_global_throttle
 ON twitch_managed_chatbot_timer_receipts(finalized_at_ms) WHERE state='rate_limited';

-- SQLite serializes the ledger checks and inserts in the same write
-- transaction. Keep the existing conservative 10/minute and 500/day across
-- BOTH ledgers and ALL sites, without relaxing any tenant's own cap.
-- Preserve the delivery receipt; a denied provider effect is not retryable.
CREATE TRIGGER IF NOT EXISTS twitch_managed_global_command_budget
BEFORE INSERT ON twitch_managed_chatbot_command_receipts
WHEN NEW.command_id IS NOT NULL AND (
 (SELECT count(*) FROM twitch_managed_chatbot_command_receipts WHERE command_id IS NOT NULL AND reserved_at_ms>=NEW.reserved_at_ms-60000)
 +(SELECT count(*) FROM twitch_managed_chatbot_timer_receipts WHERE state<>'skipped' AND reserved_at_ms>=NEW.reserved_at_ms-60000)>=10
 OR (SELECT count(*) FROM twitch_managed_chatbot_command_receipts WHERE command_id IS NOT NULL AND reserved_at_ms>=NEW.reserved_at_ms-86400000)
 +(SELECT count(*) FROM twitch_managed_chatbot_timer_receipts WHERE state<>'skipped' AND reserved_at_ms>=NEW.reserved_at_ms-86400000)>=500
 OR EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_receipts WHERE state='rate_limited' AND finalized_at_ms>=NEW.reserved_at_ms-60000)
 OR EXISTS(SELECT 1 FROM twitch_managed_chatbot_timer_receipts WHERE state='rate_limited' AND finalized_at_ms>=NEW.reserved_at_ms-60000))
BEGIN
 INSERT INTO twitch_managed_chatbot_command_receipts(site_id,channel_user_id,message_id,delivery_id,attempt_id,activation_version,draft_revision,nonce,user_id,command_id,state,occurred_at_ms,reserved_at_ms,lease_until_ms,expires_at_ms,finalized_at_ms)
 VALUES(NEW.site_id,NEW.channel_user_id,NEW.message_id,NEW.delivery_id,NEW.attempt_id,NEW.activation_version,NEW.draft_revision,NEW.nonce,NEW.user_id,NULL,'ignored',NEW.occurred_at_ms,NEW.reserved_at_ms,NEW.lease_until_ms,NEW.expires_at_ms,NEW.reserved_at_ms)
 ON CONFLICT DO NOTHING;
 SELECT RAISE(IGNORE);
END;

-- A blocked timer occurrence is consumed just as a normal skipped decision.
-- The old per-site spacing/cooldown and activation guards remain untouched.
CREATE TRIGGER IF NOT EXISTS twitch_managed_global_timer_budget
BEFORE INSERT ON twitch_managed_chatbot_timer_receipts
WHEN NEW.state='reserved' AND (
 (SELECT count(*) FROM twitch_managed_chatbot_command_receipts WHERE command_id IS NOT NULL AND reserved_at_ms>=NEW.reserved_at_ms-60000)
 +(SELECT count(*) FROM twitch_managed_chatbot_timer_receipts WHERE state<>'skipped' AND reserved_at_ms>=NEW.reserved_at_ms-60000)>=10
 OR (SELECT count(*) FROM twitch_managed_chatbot_command_receipts WHERE command_id IS NOT NULL AND reserved_at_ms>=NEW.reserved_at_ms-86400000)
 +(SELECT count(*) FROM twitch_managed_chatbot_timer_receipts WHERE state<>'skipped' AND reserved_at_ms>=NEW.reserved_at_ms-86400000)>=500
 OR EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_receipts WHERE state='rate_limited' AND finalized_at_ms>=NEW.reserved_at_ms-60000)
 OR EXISTS(SELECT 1 FROM twitch_managed_chatbot_timer_receipts WHERE state='rate_limited' AND finalized_at_ms>=NEW.reserved_at_ms-60000))
BEGIN
 INSERT INTO twitch_managed_chatbot_timer_receipts(site_id,channel_user_id,timer_id,scheduled_at_ms,occurrence_key,attempt_id,command_activation_version,timer_activation_version,draft_revision,nonce,state,reason,reserved_at_ms,lease_until_ms,expires_at_ms,finalized_at_ms,next_rotation_json)
 VALUES(NEW.site_id,NEW.channel_user_id,NEW.timer_id,NEW.scheduled_at_ms,NEW.occurrence_key,NEW.attempt_id,NEW.command_activation_version,NEW.timer_activation_version,NEW.draft_revision,NEW.nonce,'skipped','budget-exhausted',NEW.reserved_at_ms,NEW.lease_until_ms,NEW.expires_at_ms,NEW.reserved_at_ms,NULL)
 ON CONFLICT DO NOTHING;
 SELECT RAISE(IGNORE);
END;

-- A reservation may predate a concurrent 429 in another tenant. Recheck
-- globally at the unique reserved -> sending transition. Use reservation
-- time to conservatively cover the entire short claim lease (20 or 30 s).
CREATE TRIGGER IF NOT EXISTS twitch_managed_global_command_dispatch_throttle
BEFORE UPDATE ON twitch_managed_chatbot_command_receipts
WHEN OLD.state='reserved' AND NEW.state='sending' AND (
 EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_receipts WHERE state='rate_limited' AND finalized_at_ms>=NEW.reserved_at_ms-60000)
 OR EXISTS(SELECT 1 FROM twitch_managed_chatbot_timer_receipts WHERE state='rate_limited' AND finalized_at_ms>=NEW.reserved_at_ms-60000))
BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_global_timer_dispatch_throttle
BEFORE UPDATE ON twitch_managed_chatbot_timer_receipts
WHEN OLD.state='reserved' AND NEW.state='sending' AND (
 EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_receipts WHERE state='rate_limited' AND finalized_at_ms>=NEW.reserved_at_ms-60000)
 OR EXISTS(SELECT 1 FROM twitch_managed_chatbot_timer_receipts WHERE state='rate_limited' AND finalized_at_ms>=NEW.reserved_at_ms-60000))
BEGIN SELECT RAISE(IGNORE); END;
