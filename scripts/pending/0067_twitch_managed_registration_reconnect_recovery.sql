-- 0067 manual-only additive re-attestation after same-account OAuth reconnect.
-- Keep original signed identity immutable. Never compose proofs or restore old IDs.
CREATE TABLE IF NOT EXISTS twitch_managed_registration_reconnect_recovery_proofs (
 attempt_id TEXT NOT NULL REFERENCES twitch_managed_bot_registrations(attempt_id) ON DELETE RESTRICT,
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE RESTRICT,
 registration_version INTEGER NOT NULL CHECK(typeof(registration_version)='integer' AND registration_version BETWEEN 1 AND 9007199254740991),
 subscription_id TEXT NOT NULL CHECK(length(subscription_id) BETWEEN 1 AND 128 AND subscription_id NOT GLOB '*[^A-Za-z0-9_-]*'),
 original_channel_connection_id TEXT NOT NULL CHECK(length(original_channel_connection_id) BETWEEN 1 AND 128 AND original_channel_connection_id NOT GLOB '*[^A-Za-z0-9_-]*'),
 current_channel_connection_id TEXT NOT NULL CHECK(length(current_channel_connection_id) BETWEEN 1 AND 128 AND current_channel_connection_id NOT GLOB '*[^A-Za-z0-9_-]*' AND current_channel_connection_id<>original_channel_connection_id),
 current_channel_generation TEXT NOT NULL CHECK(length(current_channel_generation)=32 AND current_channel_generation NOT GLOB '*[^0-9a-f]*'),
 current_operator_generation INTEGER NOT NULL CHECK(typeof(current_operator_generation)='integer' AND current_operator_generation BETWEEN 1 AND 9007199254740991),
 validated_at_ms INTEGER NOT NULL CHECK(typeof(validated_at_ms)='integer' AND validated_at_ms BETWEEN 0 AND 9007199254620991),
 verified_at_ms INTEGER NOT NULL CHECK(typeof(verified_at_ms)='integer' AND verified_at_ms BETWEEN validated_at_ms AND validated_at_ms+60000),
 grant_expires_at_ms INTEGER NOT NULL CHECK(typeof(grant_expires_at_ms)='integer' AND grant_expires_at_ms>verified_at_ms+60000 AND grant_expires_at_ms<=9007199254740991),
 PRIMARY KEY(attempt_id,current_channel_connection_id,current_channel_generation,current_operator_generation)
);
CREATE TRIGGER IF NOT EXISTS twitch_managed_registration_reconnect_recovery_insert_guard
BEFORE INSERT ON twitch_managed_registration_reconnect_recovery_proofs
WHEN NOT EXISTS(
 SELECT 1 FROM twitch_managed_bot_registrations r
 JOIN site_twitch_connections t ON t.site_id=r.site_id AND t.id=NEW.current_channel_connection_id AND t.broadcaster_id=r.channel_user_id
 JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id
 JOIN twitch_managed_bot_operator_grant o ON o.id=1 AND o.client_id=r.client_id AND o.bot_user_id=r.bot_user_id
 WHERE r.attempt_id=NEW.attempt_id AND r.site_id=NEW.site_id AND r.version=NEW.registration_version
   AND r.state='verified' AND r.subscription_id=NEW.subscription_id AND r.channel_connection_id=NEW.original_channel_connection_id
   AND r.updated_at_ms<=NEW.verified_at_ms
   AND g.generation=NEW.current_channel_generation AND o.generation=NEW.current_operator_generation
   AND o.generation>=CAST(r.operator_generation AS INTEGER)
   AND NEW.grant_expires_at_ms<=o.expires_at AND NEW.grant_expires_at_ms<=o.next_validation_due_at
   AND t.status='connected' AND t.refresh_lock_token IS NULL
   AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0
   AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>CAST((NEW.verified_at_ms+60999)/1000 AS INTEGER)
   AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot')
   AND o.status='ready' AND o.verified_at<=NEW.verified_at_ms AND o.next_validation_due_at>NEW.verified_at_ms AND o.expires_at>NEW.verified_at_ms+60000
   AND EXISTS(SELECT 1 FROM twitch_managed_registration_challenge_proofs p WHERE p.attempt_id=r.attempt_id AND p.site_id=r.site_id AND p.subscription_id=r.subscription_id)
   AND NOT EXISTS(SELECT 1 FROM twitch_managed_registration_revocation_proofs p WHERE p.attempt_id=r.attempt_id)
   AND NOT EXISTS(SELECT 1 FROM twitch_managed_registration_conflicts p WHERE p.attempt_id=r.attempt_id)
   AND NOT EXISTS(SELECT 1 FROM bot_connections b WHERE b.site_id=r.site_id AND b.status<>'revoked')
   AND NOT EXISTS(SELECT 1 FROM chatbot_subscriptions s WHERE s.site_id=r.site_id)
)
BEGIN SELECT RAISE(ABORT,'invalid_managed_registration_reconnect_recovery'); END;
-- Never reanimate the old release: pause + invalidate its version in the
-- same insert, including every pending timer/command/moderation claim.
CREATE TRIGGER IF NOT EXISTS twitch_managed_registration_reconnect_recovery_pause
AFTER INSERT ON twitch_managed_registration_reconnect_recovery_proofs
BEGIN
 UPDATE twitch_managed_chatbot_command_activations
 SET paused=1,activation_version=activation_version+1,updated_at_ms=max(updated_at_ms,NEW.verified_at_ms)
 WHERE site_id=NEW.site_id AND paused=0;
END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_registration_reconnect_recovery_no_update
BEFORE UPDATE ON twitch_managed_registration_reconnect_recovery_proofs
BEGIN SELECT RAISE(ABORT,'immutable_managed_registration_reconnect_recovery'); END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_registration_reconnect_recovery_no_delete
BEFORE DELETE ON twitch_managed_registration_reconnect_recovery_proofs
BEGIN SELECT RAISE(ABORT,'immutable_managed_registration_reconnect_recovery'); END;
