-- 0070 review-only additive managed signed-chat manual SANCI reward requests.
-- Requires 0044/0045/0054-0059/0060/0061/0065/0067/0068/0069.
-- Preserve the exact existing private reservation predicate, ledger, history,
-- refund and admin workflow. No automatic provider fulfillment or real money.
CREATE TABLE IF NOT EXISTS twitch_managed_chatbot_reward_claims (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 redemption_id TEXT NOT NULL CHECK(length(redemption_id)=71 AND substr(redemption_id,1,7)='viewer-' AND substr(redemption_id,8) NOT GLOB '*[^0-9a-f]*'),
 receipt_nonce TEXT NOT NULL CHECK(length(receipt_nonce)=64 AND receipt_nonce NOT GLOB '*[^0-9a-f]*'),
 reward_id TEXT NOT NULL CHECK(length(reward_id) BETWEEN 1 AND 80 AND reward_id NOT GLOB '*[^A-Za-z0-9_-]*'),
 reward_revision INTEGER NOT NULL CHECK(typeof(reward_revision)='integer' AND reward_revision>=1),
 created_at_ms INTEGER NOT NULL CHECK(typeof(created_at_ms)='integer' AND created_at_ms BETWEEN 0 AND 9007199254680991),
 PRIMARY KEY(site_id,redemption_id), UNIQUE(site_id,receipt_nonce)
);
-- The immutable proof is retained with its canonical redemption, independent
-- of short-lived managed chat receipt retention. Identity comes from that
-- exact receipt, never from chat arguments or caller-provided user ID.
CREATE VIEW IF NOT EXISTS twitch_managed_reward_eligible AS
 SELECT req.*,rec.user_id,rec.draft_revision
 FROM twitch_managed_chatbot_reward_claims req
 JOIN twitch_managed_chatbot_command_receipts rec ON rec.site_id=req.site_id AND rec.nonce=req.receipt_nonce
 JOIN twitch_managed_chatbot_command_activations a ON a.site_id=rec.site_id AND a.attempt_id=rec.attempt_id AND a.activation_version=rec.activation_version AND a.draft_revision=rec.draft_revision AND a.channel_user_id=rec.channel_user_id
 JOIN twitch_managed_bot_registrations r ON r.site_id=a.site_id AND r.attempt_id=a.attempt_id AND r.subscription_id=a.subscription_id
 AND r.version=a.registration_version AND r.channel_connection_id=a.channel_connection_id AND r.channel_user_id=a.channel_user_id
 AND r.channel_generation=a.channel_generation AND r.operator_generation=a.operator_generation AND r.bot_user_id=a.bot_user_id AND r.client_id=a.client_id AND r.callback=a.callback
 WHERE rec.command_id='builtin-viewer-reward-redeem' AND rec.state='reserved' AND req.created_at_ms>=rec.reserved_at_ms AND req.created_at_ms<rec.lease_until_ms
 AND rec.occurred_at_ms>=a.activated_at_ms AND rec.user_id<>a.bot_user_id AND a.paused=0
 AND json_type(a.compiled_commands_json,'$.managedViewerRewardsV1.enabled')='true' AND json_type(a.compiled_commands_json,'$.managedLoyaltyV1.enabled')='true'
 AND r.state='verified' AND r.subscription_id IS NOT NULL
 AND EXISTS(SELECT 1 FROM twitch_managed_registration_challenge_proofs p WHERE p.attempt_id=r.attempt_id AND p.site_id=r.site_id AND p.subscription_id=r.subscription_id)
 AND NOT EXISTS(SELECT 1 FROM twitch_managed_registration_revocation_proofs p WHERE p.attempt_id=r.attempt_id)
 AND NOT EXISTS(SELECT 1 FROM twitch_managed_registration_conflicts p WHERE p.attempt_id=r.attempt_id)
 AND EXISTS(SELECT 1 FROM site_twitch_connections t JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id
 JOIN twitch_managed_bot_operator_grant o ON o.id=1 AND o.client_id=r.client_id AND o.bot_user_id=r.bot_user_id
 JOIN sites s ON s.id=t.site_id AND s.status='active'
 WHERE t.site_id=r.site_id AND t.broadcaster_id=r.channel_user_id AND ((t.id=r.channel_connection_id AND o.generation=CAST(r.operator_generation AS INTEGER) AND
 (g.generation=r.channel_generation OR EXISTS(
 SELECT 1 FROM twitch_managed_registration_recovery_proofs p
 WHERE p.attempt_id=r.attempt_id AND p.site_id=r.site_id AND p.registration_version=r.version
 AND p.subscription_id=r.subscription_id AND p.channel_connection_id=r.channel_connection_id
 AND p.current_generation=g.generation AND p.verified_at_ms<=req.created_at_ms)))
 OR (t.id=r.channel_connection_id AND o.generation>CAST(r.operator_generation AS INTEGER) AND EXISTS(
 SELECT 1 FROM twitch_managed_registration_paired_recovery_proofs p
 WHERE p.attempt_id=r.attempt_id AND p.site_id=r.site_id AND p.registration_version=r.version
 AND p.subscription_id=r.subscription_id AND p.channel_connection_id=r.channel_connection_id
 AND p.current_channel_generation=g.generation AND p.current_operator_generation=o.generation AND p.verified_at_ms<=req.created_at_ms))
 OR (t.id<>r.channel_connection_id AND EXISTS(
 SELECT 1 FROM twitch_managed_registration_reconnect_recovery_proofs p
 WHERE p.attempt_id=r.attempt_id AND p.site_id=r.site_id AND p.registration_version=r.version
 AND p.subscription_id=r.subscription_id AND p.original_channel_connection_id=r.channel_connection_id
 AND p.current_channel_connection_id=t.id AND p.current_channel_generation=g.generation
 AND p.current_operator_generation=o.generation AND p.verified_at_ms<=req.created_at_ms)))
 AND t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0
 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER) > CAST((req.created_at_ms+60999)/1000 AS INTEGER)
 AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot')
 AND NOT EXISTS(SELECT 1 FROM bot_connections b WHERE b.site_id=t.site_id AND b.status<>'revoked')
 AND NOT EXISTS(SELECT 1 FROM chatbot_subscriptions s WHERE s.site_id=t.site_id)
 AND o.status='ready' AND o.verified_at<=req.created_at_ms AND o.next_validation_due_at>req.created_at_ms AND o.expires_at>req.created_at_ms+60000);
-- Replace only the named guard, with its previous private branch preserved
-- verbatim. Existing debit and refund/history triggers are not changed.
CREATE TRIGGER IF NOT EXISTS chatbot_reward_reservation_guard_v2 BEFORE INSERT ON chatbot_reward_redemptions BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM chatbot_reward_redemptions WHERE site_id=NEW.site_id AND redemption_id=NEW.redemption_id) THEN RAISE(ABORT,'reward_duplicate') END;
 SELECT CASE WHEN NEW.status<>'reserved' OR NEW.status_revision<>1 OR NEW.updated_at_ms<>NEW.created_at_ms THEN RAISE(ABORT,'reward_invalid_initial_state') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM chatbot_configs c JOIN chatbot_subscriptions s USING(site_id) JOIN bot_connections b USING(site_id) JOIN site_twitch_connections t USING(site_id)
   WHERE c.site_id=NEW.site_id AND c.paused=0 AND c.active_revision=NEW.active_revision AND json_type(c.active_json,'$.loyalty.enabled')='true'
    AND s.status='enabled' AND b.status='connected' AND b.channel_id=s.broadcaster_id AND b.bot_user_id=s.bot_id AND t.status='connected' AND t.broadcaster_id=s.broadcaster_id AND NEW.user_id<>s.bot_id) AND NOT EXISTS(SELECT 1 FROM twitch_managed_reward_eligible e WHERE e.site_id=NEW.site_id AND e.redemption_id=NEW.redemption_id
   AND e.user_id=NEW.user_id AND e.reward_id=NEW.reward_id AND e.reward_revision=NEW.reward_revision AND e.draft_revision=NEW.active_revision AND e.created_at_ms=NEW.created_at_ms
   AND NEW.actor_id='viewer:'||e.user_id) THEN RAISE(ABORT,'reward_inactive') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM chatbot_reward_catalog r WHERE r.site_id=NEW.site_id AND r.reward_id=NEW.reward_id AND r.revision=NEW.reward_revision AND r.enabled=1
   AND r.title=NEW.reward_title AND r.description=NEW.reward_description AND r.cost=NEW.cost
   AND (r.starts_at_ms IS NULL OR r.starts_at_ms<=NEW.created_at_ms) AND (r.ends_at_ms IS NULL OR NEW.created_at_ms<r.ends_at_ms)
   AND (r.stock IS NULL OR (SELECT COUNT(*) FROM chatbot_reward_redemptions x WHERE x.site_id=r.site_id AND x.reward_id=r.reward_id AND x.status IN ('reserved','review_required','fulfilled'))<r.stock)
   AND NOT EXISTS(SELECT 1 FROM chatbot_reward_redemptions x WHERE x.site_id=r.site_id AND x.reward_id=r.reward_id AND x.user_id=NEW.user_id AND x.created_at_ms>NEW.created_at_ms-r.cooldown_seconds*1000)) THEN RAISE(ABORT,'reward_unavailable') END;
 SELECT CASE WHEN (SELECT count(*) FROM chatbot_reward_redemptions x WHERE x.site_id=NEW.site_id AND x.created_at_ms>=NEW.created_at_ms-NEW.created_at_ms%86400000 AND x.created_at_ms<NEW.created_at_ms-NEW.created_at_ms%86400000+86400000)>=100 THEN RAISE(ABORT,'reward_daily_cap') END;
END;

CREATE TRIGGER IF NOT EXISTS twitch_managed_reward_claim_apply
AFTER INSERT ON twitch_managed_chatbot_reward_claims BEGIN
 INSERT INTO chatbot_reward_redemptions(site_id,redemption_id,platform,user_id,reward_id,reward_revision,reward_title,reward_description,cost,active_revision,status,status_revision,actor_id,created_at_ms,updated_at_ms)
 SELECT e.site_id,e.redemption_id,'twitch',e.user_id,r.reward_id,r.revision,r.title,r.description,r.cost,e.draft_revision,'reserved',1,'viewer:'||e.user_id,e.created_at_ms,e.created_at_ms
 FROM twitch_managed_reward_eligible e JOIN chatbot_reward_catalog r ON r.site_id=e.site_id AND r.reward_id=e.reward_id AND r.revision=e.reward_revision
 WHERE e.site_id=NEW.site_id AND e.redemption_id=NEW.redemption_id;
 SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'managed_reward_inactive') END;
END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_reward_claim_no_update BEFORE UPDATE ON twitch_managed_chatbot_reward_claims
BEGIN SELECT RAISE(ABORT,'managed_reward_claim_immutable'); END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_reward_claim_no_delete BEFORE DELETE ON twitch_managed_chatbot_reward_claims WHEN EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id)
BEGIN SELECT RAISE(ABORT,'managed_reward_claim_immutable'); END;
-- Keep the original guard active until every replacement/ancillary object exists.
DROP TRIGGER IF EXISTS chatbot_reward_reservation_guard;
