-- REVIEW ONLY. No managed paid-command activation/runtime is enabled by this
-- candidate. Requires 0044/0054-0055/0057-0059/0065/0068/0069/0070.
-- Final one-shot receipt claim atomically holds virtual points; confirmed send
-- settles once, confirmed no-send releases, uncertain/crash retains for review.
-- Never debit/refund before provider confirmation. No chat text/URL/token.
CREATE TABLE IF NOT EXISTS twitch_managed_chatbot_cost_holds (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 receipt_nonce TEXT NOT NULL CHECK(length(receipt_nonce)=64 AND receipt_nonce NOT GLOB '*[^0-9a-f]*'),
 user_id TEXT NOT NULL CHECK(length(user_id) BETWEEN 1 AND 32 AND user_id NOT GLOB '*[^0-9]*'),
 command_id TEXT NOT NULL CHECK(length(command_id) BETWEEN 1 AND 128 AND command_id NOT GLOB '*[^A-Za-z0-9_.:-]*'),
 cost INTEGER NOT NULL CHECK(typeof(cost)='integer' AND cost BETWEEN 1 AND 1000000),
 state TEXT NOT NULL CHECK(state IN ('held','settled','released','review_required')),
 created_at_ms INTEGER NOT NULL CHECK(typeof(created_at_ms)='integer' AND created_at_ms BETWEEN 0 AND 9007199081940991),
 updated_at_ms INTEGER NOT NULL CHECK(typeof(updated_at_ms)='integer' AND updated_at_ms BETWEEN created_at_ms AND 9007199254740991),
 PRIMARY KEY(site_id,receipt_nonce)
);
CREATE INDEX IF NOT EXISTS twitch_managed_cost_active_account ON twitch_managed_chatbot_cost_holds(site_id,user_id) WHERE state IN ('held','review_required');
CREATE INDEX IF NOT EXISTS twitch_managed_cost_active_site ON twitch_managed_chatbot_cost_holds(site_id) WHERE state IN ('held','review_required');
-- V1 is intentionally conservative: exact original grant/connection epoch
-- only. Restored/recovered generations need separate review before support.
-- The app's verified receipt final SQL remains mandatory; this SQL primitive
-- cannot itself authenticate signed EventSub or make a provider request.
CREATE VIEW IF NOT EXISTS twitch_managed_cost_eligible AS
 SELECT rec.site_id,rec.nonce AS receipt_nonce,rec.user_id,rec.command_id,
        json_extract(c.value,'$.pointsCost') AS cost,rec.reserved_at_ms AS created_at_ms
 FROM twitch_managed_chatbot_command_receipts rec
 JOIN twitch_managed_chatbot_command_activations a ON a.site_id=rec.site_id AND a.attempt_id=rec.attempt_id AND a.activation_version=rec.activation_version AND a.draft_revision=rec.draft_revision AND a.channel_user_id=rec.channel_user_id
 JOIN twitch_managed_bot_registrations r ON r.site_id=a.site_id AND r.attempt_id=a.attempt_id AND r.subscription_id=a.subscription_id
 AND r.version=a.registration_version AND r.channel_connection_id=a.channel_connection_id AND r.channel_user_id=a.channel_user_id AND r.channel_generation=a.channel_generation
 AND r.operator_generation=a.operator_generation AND r.bot_user_id=a.bot_user_id AND r.client_id=a.client_id AND r.callback=a.callback
 JOIN json_each(a.compiled_commands_json,'$.commands') c ON json_extract(c.value,'$.id')=rec.command_id
 WHERE rec.state='sending' AND rec.user_id<>a.bot_user_id AND a.paused=0 AND rec.occurred_at_ms>=a.activated_at_ms
 AND json_type(a.compiled_commands_json,'$.managedCostCommandsV1.enabled')='true' AND json_type(a.compiled_commands_json,'$.managedLoyaltyV1.enabled')='true'
 AND json_type(c.value,'$.enabled')='true' AND json_type(c.value,'$.pointsCost')='integer' AND json_extract(c.value,'$.pointsCost') BETWEEN 1 AND 1000000
 AND json_type(c.value,'$.actionRef')='null' AND json_extract(c.value,'$.replyMode') IN ('chat','reply')
 AND r.state='verified' AND r.subscription_id IS NOT NULL
 AND EXISTS(SELECT 1 FROM twitch_managed_registration_challenge_proofs p WHERE p.attempt_id=r.attempt_id AND p.site_id=r.site_id AND p.subscription_id=r.subscription_id)
 AND NOT EXISTS(SELECT 1 FROM twitch_managed_registration_revocation_proofs p WHERE p.attempt_id=r.attempt_id)
 AND NOT EXISTS(SELECT 1 FROM twitch_managed_registration_conflicts p WHERE p.attempt_id=r.attempt_id)
 AND EXISTS(SELECT 1 FROM site_twitch_connections t JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id
 JOIN twitch_managed_bot_operator_grant o ON o.id=1 AND o.client_id=r.client_id AND o.bot_user_id=r.bot_user_id
 JOIN sites s ON s.id=t.site_id AND s.status='active'
 WHERE t.site_id=r.site_id AND t.id=r.channel_connection_id AND t.broadcaster_id=r.channel_user_id AND g.generation=r.channel_generation
 AND o.generation=CAST(r.operator_generation AS INTEGER) AND t.status='connected' AND t.refresh_lock_token IS NULL
 AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0
 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>CAST((rec.lease_until_ms+60999)/1000 AS INTEGER)
 AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot')
 AND NOT EXISTS(SELECT 1 FROM bot_connections b WHERE b.site_id=t.site_id AND b.status<>'revoked')
 AND NOT EXISTS(SELECT 1 FROM chatbot_subscriptions s WHERE s.site_id=t.site_id)
 AND o.status='ready' AND o.verified_at<=rec.reserved_at_ms AND o.next_validation_due_at>rec.lease_until_ms AND o.expires_at>rec.lease_until_ms+60000);
-- Outstanding holds remain part of the actual canonical balance. Every
-- canonical spend or negative adjustment respects them, including rewards.
-- No hold applies to another site or Twitch viewer with the same numeric ID.
CREATE TRIGGER IF NOT EXISTS twitch_managed_cost_ledger_guard BEFORE INSERT ON chatbot_loyalty_ledger
WHEN NEW.delta<0 AND NEW.balance_after<(SELECT COALESCE(sum(cost),0) FROM twitch_managed_chatbot_cost_holds h WHERE h.site_id=NEW.site_id AND h.user_id=NEW.user_id AND h.state IN ('held','review_required'))
BEGIN SELECT RAISE(ABORT,'managed_cost_unavailable'); END;
-- Protect the dedicated settlement namespace from arbitrary direct debits.
CREATE TRIGGER IF NOT EXISTS twitch_managed_cost_ledger_proof BEFORE INSERT ON chatbot_loyalty_ledger
WHEN (NEW.source_key GLOB 'spend:managedcmd:*' OR NEW.source_key GLOB 'refund:managedcmd:*' OR NEW.reversal_of GLOB 'spend:managedcmd:*') AND NOT EXISTS(
 SELECT 1 FROM twitch_managed_chatbot_cost_holds h WHERE h.site_id=NEW.site_id AND h.user_id=NEW.user_id AND h.state='settled'
 AND NEW.source_key='spend:managedcmd:'||h.receipt_nonce AND NEW.kind='spend' AND NEW.delta=-h.cost AND NEW.created_at_ms=h.updated_at_ms)
BEGIN SELECT RAISE(ABORT,'managed_cost_settlement_invalid'); END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_cost_hold_insert BEFORE INSERT ON twitch_managed_chatbot_cost_holds
WHEN NEW.state<>'held' OR NEW.created_at_ms<>NEW.updated_at_ms
 OR EXISTS(SELECT 1 FROM twitch_managed_chatbot_cost_holds h WHERE h.site_id=NEW.site_id AND h.receipt_nonce=NEW.receipt_nonce)
 OR NOT EXISTS(SELECT 1 FROM twitch_managed_cost_eligible e WHERE e.site_id=NEW.site_id AND e.receipt_nonce=NEW.receipt_nonce
  AND e.user_id=NEW.user_id AND e.command_id=NEW.command_id AND e.cost=NEW.cost AND e.created_at_ms=NEW.created_at_ms)
 OR NEW.cost>COALESCE((SELECT balance FROM chatbot_loyalty_balances WHERE site_id=NEW.site_id AND platform='twitch' AND user_id=NEW.user_id),0)-
  (SELECT COALESCE(sum(cost),0) FROM twitch_managed_chatbot_cost_holds WHERE site_id=NEW.site_id AND user_id=NEW.user_id AND state IN ('held','review_required'))
 OR (SELECT count(*) FROM twitch_managed_chatbot_cost_holds WHERE site_id=NEW.site_id AND user_id=NEW.user_id AND state IN ('held','review_required'))>=4
 OR (SELECT count(*) FROM twitch_managed_chatbot_cost_holds WHERE site_id=NEW.site_id AND state IN ('held','review_required'))>=200
BEGIN SELECT RAISE(ABORT,'managed_cost_hold_invalid'); END;
-- Immutable hold identity, one terminal transition. Ambiguous hold review
-- requires an additional audited authorization design; no resolution via SQL.
CREATE TRIGGER IF NOT EXISTS twitch_managed_cost_hold_update BEFORE UPDATE ON twitch_managed_chatbot_cost_holds
WHEN NEW.site_id<>OLD.site_id OR NEW.receipt_nonce<>OLD.receipt_nonce OR NEW.user_id<>OLD.user_id OR NEW.command_id<>OLD.command_id OR NEW.cost<>OLD.cost
 OR NEW.created_at_ms<>OLD.created_at_ms OR NEW.updated_at_ms<OLD.updated_at_ms OR OLD.state<>'held'
 OR NOT EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_receipts rec WHERE rec.site_id=NEW.site_id AND rec.nonce=NEW.receipt_nonce
   AND ((NEW.state='settled' AND rec.state='sent' AND rec.finalized_at_ms=NEW.updated_at_ms)
    OR (NEW.state='released' AND rec.state IN ('dropped','rejected','rate_limited','cancelled') AND rec.finalized_at_ms=NEW.updated_at_ms)
    OR (NEW.state='review_required' AND ((rec.state='uncertain' AND rec.finalized_at_ms=NEW.updated_at_ms) OR (rec.state='sending' AND rec.expires_at_ms=NEW.updated_at_ms)))))
BEGIN SELECT RAISE(ABORT,'managed_cost_hold_transition_invalid'); END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_cost_hold_delete BEFORE DELETE ON twitch_managed_chatbot_cost_holds
WHEN EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id)
BEGIN SELECT RAISE(ABORT,'managed_cost_hold_immutable'); END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_cost_hold_settle AFTER UPDATE ON twitch_managed_chatbot_cost_holds WHEN NEW.state='settled'
BEGIN
 INSERT INTO chatbot_loyalty_ledger(site_id,platform,user_id,source_key,kind,delta,balance_after,created_at_ms)
 VALUES(NEW.site_id,'twitch',NEW.user_id,'spend:managedcmd:'||NEW.receipt_nonce,'spend',-NEW.cost,
  (SELECT balance FROM chatbot_loyalty_balances WHERE site_id=NEW.site_id AND platform='twitch' AND user_id=NEW.user_id)-NEW.cost,NEW.updated_at_ms);
END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_cost_receipt_finalize AFTER UPDATE ON twitch_managed_chatbot_command_receipts
WHEN OLD.state='sending' AND NEW.state IN ('sent','dropped','rejected','rate_limited','uncertain','cancelled')
BEGIN
 UPDATE twitch_managed_chatbot_cost_holds SET state=CASE NEW.state WHEN 'sent' THEN 'settled' WHEN 'uncertain' THEN 'review_required' ELSE 'released' END,updated_at_ms=NEW.finalized_at_ms
 WHERE site_id=NEW.site_id AND receipt_nonce=NEW.nonce AND state='held';
END;
-- Short-lived receipt purge may never erase a potentially consumed hold.
CREATE TRIGGER IF NOT EXISTS twitch_managed_cost_receipt_purge BEFORE DELETE ON twitch_managed_chatbot_command_receipts WHEN OLD.state='sending'
BEGIN
 UPDATE twitch_managed_chatbot_cost_holds SET state='review_required',updated_at_ms=OLD.expires_at_ms WHERE site_id=OLD.site_id AND receipt_nonce=OLD.nonce AND state='held';
END;

-- Atomic hold acquisition at the existing unique final receipt claim. A
-- missing opt-in/invalid eligibility/insufficient balance aborts the claim.
-- Keep last in migration, after all settlement and protection triggers.
CREATE TRIGGER IF NOT EXISTS twitch_managed_cost_receipt_hold AFTER UPDATE ON twitch_managed_chatbot_command_receipts
WHEN OLD.state='reserved' AND NEW.state='sending' AND EXISTS(
 SELECT 1 FROM twitch_managed_chatbot_command_activations a JOIN json_each(a.compiled_commands_json,'$.commands') c
 WHERE a.site_id=NEW.site_id AND a.activation_version=NEW.activation_version AND a.draft_revision=NEW.draft_revision
 AND json_extract(c.value,'$.id')=NEW.command_id AND json_extract(c.value,'$.pointsCost')>0)
BEGIN
 INSERT INTO twitch_managed_chatbot_cost_holds(site_id,receipt_nonce,user_id,command_id,cost,state,created_at_ms,updated_at_ms)
 SELECT e.site_id,e.receipt_nonce,e.user_id,e.command_id,e.cost,'held',e.created_at_ms,e.created_at_ms FROM twitch_managed_cost_eligible e
 WHERE e.site_id=NEW.site_id AND e.receipt_nonce=NEW.nonce;
 SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'managed_cost_receipt_invalid') END;
END;
