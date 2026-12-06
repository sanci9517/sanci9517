-- Manual-only additive candidate. Requires 0054/0055. No provider writes,
-- no changes to existing rows. A challenge is not activation readiness.
CREATE TABLE IF NOT EXISTS twitch_managed_registration_challenge_proofs (
  attempt_id TEXT PRIMARY KEY REFERENCES twitch_managed_bot_registrations(attempt_id) ON DELETE RESTRICT,
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE RESTRICT,
  subscription_id TEXT NOT NULL UNIQUE CHECK(length(subscription_id) BETWEEN 1 AND 128 AND subscription_id NOT GLOB '*[^A-Za-z0-9_-]*'),
  delivery_id TEXT NOT NULL UNIQUE CHECK(length(delivery_id) BETWEEN 1 AND 128 AND delivery_id NOT GLOB '*[^A-Za-z0-9_-]*'),
  record_version INTEGER NOT NULL CHECK(typeof(record_version)='integer' AND record_version BETWEEN 1 AND 9007199254740991),
  occurred_at_ms INTEGER NOT NULL CHECK(typeof(occurred_at_ms)='integer' AND occurred_at_ms BETWEEN 0 AND 9007199254740991),
  recorded_at_ms INTEGER NOT NULL CHECK(typeof(recorded_at_ms)='integer' AND recorded_at_ms BETWEEN occurred_at_ms AND 9007199254740991)
);
CREATE TABLE IF NOT EXISTS twitch_managed_registration_revocation_proofs (
  attempt_id TEXT PRIMARY KEY REFERENCES twitch_managed_bot_registrations(attempt_id) ON DELETE RESTRICT,
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE RESTRICT,
  subscription_id TEXT NOT NULL UNIQUE CHECK(length(subscription_id) BETWEEN 1 AND 128 AND subscription_id NOT GLOB '*[^A-Za-z0-9_-]*'),
  delivery_id TEXT NOT NULL UNIQUE CHECK(length(delivery_id) BETWEEN 1 AND 128 AND delivery_id NOT GLOB '*[^A-Za-z0-9_-]*'),
  record_version INTEGER NOT NULL CHECK(typeof(record_version)='integer' AND record_version BETWEEN 1 AND 9007199254740991),
  occurred_at_ms INTEGER NOT NULL CHECK(typeof(occurred_at_ms)='integer' AND occurred_at_ms BETWEEN 0 AND 9007199254740991),
  recorded_at_ms INTEGER NOT NULL CHECK(typeof(recorded_at_ms)='integer' AND recorded_at_ms BETWEEN occurred_at_ms AND 9007199254740991)
);
-- Durable conflict marker handles an authenticated duplicate provider ID even
-- if a competing create response has already advanced the base version.
CREATE TABLE IF NOT EXISTS twitch_managed_registration_conflicts (
  attempt_id TEXT PRIMARY KEY REFERENCES twitch_managed_bot_registrations(attempt_id) ON DELETE RESTRICT,
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE RESTRICT,
  expected_subscription_id TEXT NOT NULL CHECK(length(expected_subscription_id) BETWEEN 1 AND 128 AND expected_subscription_id NOT GLOB '*[^A-Za-z0-9_-]*'),
  observed_subscription_id TEXT NOT NULL CHECK(length(observed_subscription_id) BETWEEN 1 AND 128 AND observed_subscription_id NOT GLOB '*[^A-Za-z0-9_-]*' AND observed_subscription_id<>expected_subscription_id),
  source TEXT NOT NULL CHECK(source IN ('challenge','create')),
  recorded_at_ms INTEGER NOT NULL CHECK(typeof(recorded_at_ms)='integer' AND recorded_at_ms BETWEEN 0 AND 9007199254740991)
);
CREATE TRIGGER IF NOT EXISTS twitch_managed_registration_conflict_insert_guard
BEFORE INSERT ON twitch_managed_registration_conflicts
WHEN NOT EXISTS(SELECT 1 FROM twitch_managed_registration_challenge_proofs p
  WHERE p.attempt_id=NEW.attempt_id AND p.site_id=NEW.site_id AND p.subscription_id=NEW.expected_subscription_id AND p.recorded_at_ms<=NEW.recorded_at_ms)
BEGIN SELECT RAISE(ABORT,'invalid_managed_registration_conflict'); END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_registration_conflict_no_update
BEFORE UPDATE ON twitch_managed_registration_conflicts
BEGIN SELECT RAISE(ABORT,'immutable_managed_registration_conflict'); END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_registration_conflict_no_delete
BEFORE DELETE ON twitch_managed_registration_conflicts
BEGIN SELECT RAISE(ABORT,'immutable_managed_registration_conflict'); END;
-- The first proof is immutable. No-op UPSERT permits repeat acknowledgement
-- of the same provider ID, never rebinding it to a new subscription.
CREATE TRIGGER IF NOT EXISTS twitch_managed_registration_challenge_insert_guard
BEFORE INSERT ON twitch_managed_registration_challenge_proofs
WHEN NOT EXISTS(SELECT 1 FROM twitch_managed_bot_registrations r
  WHERE r.attempt_id=NEW.attempt_id AND r.site_id=NEW.site_id AND r.version=NEW.record_version
    AND r.state IN ('submitted','pending_verification','verified')
    AND (r.subscription_id IS NULL OR r.subscription_id=NEW.subscription_id)
    AND NEW.occurred_at_ms>=r.created_at_ms AND NEW.recorded_at_ms>=r.updated_at_ms
    AND (r.state<>'submitted' OR NEW.occurred_at_ms>=r.updated_at_ms)
    AND NEW.recorded_at_ms<r.expires_at_ms)
  OR EXISTS(SELECT 1 FROM twitch_managed_registration_revocation_proofs v WHERE v.attempt_id=NEW.attempt_id)
  OR EXISTS(SELECT 1 FROM twitch_managed_registration_conflicts c WHERE c.attempt_id=NEW.attempt_id)
  OR EXISTS(SELECT 1 FROM twitch_managed_bot_registrations r WHERE r.subscription_id=NEW.subscription_id AND r.attempt_id<>NEW.attempt_id)
BEGIN SELECT RAISE(ABORT,'invalid_managed_challenge_proof'); END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_registration_challenge_update_guard
BEFORE UPDATE ON twitch_managed_registration_challenge_proofs
WHEN NEW.attempt_id IS NOT OLD.attempt_id OR NEW.site_id IS NOT OLD.site_id OR NEW.subscription_id IS NOT OLD.subscription_id OR NEW.delivery_id IS NOT OLD.delivery_id OR NEW.record_version IS NOT OLD.record_version OR NEW.occurred_at_ms IS NOT OLD.occurred_at_ms OR NEW.recorded_at_ms IS NOT OLD.recorded_at_ms
BEGIN SELECT RAISE(ABORT,'immutable_managed_challenge_proof'); END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_registration_challenge_no_delete
BEFORE DELETE ON twitch_managed_registration_challenge_proofs
BEGIN SELECT RAISE(ABORT,'immutable_managed_challenge_proof'); END;
-- A revocation is terminal evidence, not proof of provider deletion. It
-- deliberately preserves the original 0054 uniqueness blocker.
CREATE TRIGGER IF NOT EXISTS twitch_managed_registration_revocation_insert_guard
BEFORE INSERT ON twitch_managed_registration_revocation_proofs
WHEN NOT EXISTS(SELECT 1 FROM twitch_managed_bot_registrations r
  WHERE r.attempt_id=NEW.attempt_id AND r.site_id=NEW.site_id AND r.version>=NEW.record_version
    AND r.state IN ('submitted','pending_verification','verified','uncertain')
    AND (r.subscription_id=NEW.subscription_id OR (r.subscription_id IS NULL AND EXISTS(
      SELECT 1 FROM twitch_managed_registration_challenge_proofs p WHERE p.attempt_id=r.attempt_id AND p.subscription_id=NEW.subscription_id)))
    AND NEW.occurred_at_ms>=r.created_at_ms AND NEW.recorded_at_ms>=r.updated_at_ms)
BEGIN SELECT RAISE(ABORT,'invalid_managed_revocation_proof'); END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_registration_revocation_update_guard
BEFORE UPDATE ON twitch_managed_registration_revocation_proofs
WHEN NEW.attempt_id IS NOT OLD.attempt_id OR NEW.site_id IS NOT OLD.site_id OR NEW.subscription_id IS NOT OLD.subscription_id OR NEW.delivery_id IS NOT OLD.delivery_id OR NEW.record_version IS NOT OLD.record_version OR NEW.occurred_at_ms IS NOT OLD.occurred_at_ms OR NEW.recorded_at_ms IS NOT OLD.recorded_at_ms
BEGIN SELECT RAISE(ABORT,'immutable_managed_revocation_proof'); END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_registration_revocation_no_delete
BEFORE DELETE ON twitch_managed_registration_revocation_proofs
BEGIN SELECT RAISE(ABORT,'immutable_managed_revocation_proof'); END;
-- Existing registration transitions cannot bind a conflicting early proof or
-- complete verification using only a provider create response / shared key.
CREATE TRIGGER IF NOT EXISTS twitch_managed_registration_correlation_guard
BEFORE UPDATE ON twitch_managed_bot_registrations
WHEN NEW.state IN ('pending_verification','verified') AND (
 EXISTS(SELECT 1 FROM twitch_managed_registration_revocation_proofs v WHERE v.attempt_id=NEW.attempt_id)
 OR EXISTS(SELECT 1 FROM twitch_managed_registration_conflicts c WHERE c.attempt_id=NEW.attempt_id)
 OR EXISTS(SELECT 1 FROM twitch_managed_registration_challenge_proofs p
   WHERE (p.attempt_id=NEW.attempt_id AND p.subscription_id<>NEW.subscription_id)
   OR (p.attempt_id<>NEW.attempt_id AND p.subscription_id=NEW.subscription_id))
 OR (NEW.state='verified' AND NOT EXISTS(SELECT 1 FROM twitch_managed_registration_challenge_proofs p
   WHERE p.attempt_id=NEW.attempt_id AND p.site_id=NEW.site_id AND p.subscription_id=NEW.subscription_id))
)
BEGIN SELECT RAISE(ABORT,'managed_registration_correlation_required'); END;
