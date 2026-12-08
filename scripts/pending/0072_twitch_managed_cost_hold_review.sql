-- REVIEW ONLY. Additive successor to byte-immutable 0071; neither enables
-- managed cost-bearing command admission. Exact authenticated admin request
-- must fence the INSERT SELECT in the caller; no browser-supplied actor ID.
CREATE TABLE IF NOT EXISTS twitch_managed_chatbot_cost_reviews (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 receipt_nonce TEXT NOT NULL CHECK(length(receipt_nonce)=64 AND receipt_nonce NOT GLOB '*[^0-9a-f]*'),
 expected_updated_at_ms INTEGER NOT NULL CHECK(typeof(expected_updated_at_ms)='integer' AND expected_updated_at_ms BETWEEN 0 AND 9007199254740991),
 decision TEXT NOT NULL CHECK(decision IN ('confirmed_sent','confirmed_not_sent')),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 reason TEXT NOT NULL CHECK(length(reason) BETWEEN 1 AND 160 AND reason=trim(reason)),
 reviewed_at_ms INTEGER NOT NULL CHECK(typeof(reviewed_at_ms)='integer' AND reviewed_at_ms BETWEEN expected_updated_at_ms AND 9007199254740991),
 PRIMARY KEY(site_id,receipt_nonce)
);
-- Defense in depth: site-local admin and active user required even for the
-- initial review insert. The app additionally checks exact current session
-- expiry, resolved host/domain, deployment gate, and expected hold version.
CREATE TRIGGER IF NOT EXISTS twitch_managed_cost_review_insert_guard BEFORE INSERT ON twitch_managed_chatbot_cost_reviews
WHEN EXISTS(SELECT 1 FROM twitch_managed_chatbot_cost_reviews x WHERE x.site_id=NEW.site_id AND x.receipt_nonce=NEW.receipt_nonce)
 OR NOT EXISTS(SELECT 1 FROM twitch_managed_chatbot_cost_holds h WHERE h.site_id=NEW.site_id AND h.receipt_nonce=NEW.receipt_nonce AND h.state='review_required' AND h.updated_at_ms=NEW.expected_updated_at_ms)
 OR NOT EXISTS(SELECT 1 FROM site_memberships m JOIN sites s ON s.id=m.site_id AND s.status='active' JOIN users u ON u.id=m.user_id AND u.is_active=1
 WHERE m.site_id=NEW.site_id AND m.user_id=NEW.actor_id AND m.role='admin' AND m.status='active')
BEGIN SELECT RAISE(ABORT,'managed_cost_review_invalid'); END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_cost_review_no_update BEFORE UPDATE ON twitch_managed_chatbot_cost_reviews
BEGIN SELECT RAISE(ABORT,'managed_cost_review_immutable'); END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_cost_review_no_delete BEFORE DELETE ON twitch_managed_chatbot_cost_reviews
WHEN EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id)
BEGIN SELECT RAISE(ABORT,'managed_cost_review_immutable'); END;

-- Preserve every 0071 hold identity/automatic transition predicate, adding
-- only a review_required -> terminal transition with its exact immutable proof.
CREATE TRIGGER IF NOT EXISTS twitch_managed_cost_hold_update_v2 BEFORE UPDATE ON twitch_managed_chatbot_cost_holds
WHEN NEW.site_id<>OLD.site_id OR NEW.receipt_nonce<>OLD.receipt_nonce OR NEW.user_id<>OLD.user_id OR NEW.command_id<>OLD.command_id OR NEW.cost<>OLD.cost
 OR NEW.created_at_ms<>OLD.created_at_ms OR NEW.updated_at_ms<OLD.updated_at_ms
 OR NOT (
  (OLD.state='held' AND EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_receipts rec WHERE rec.site_id=NEW.site_id AND rec.nonce=NEW.receipt_nonce
   AND ((NEW.state='settled' AND rec.state='sent' AND rec.finalized_at_ms=NEW.updated_at_ms)
    OR (NEW.state='released' AND rec.state IN ('dropped','rejected','rate_limited','cancelled') AND rec.finalized_at_ms=NEW.updated_at_ms)
    OR (NEW.state='review_required' AND ((rec.state='uncertain' AND rec.finalized_at_ms=NEW.updated_at_ms) OR (rec.state='sending' AND rec.expires_at_ms=NEW.updated_at_ms))))))
  OR (OLD.state='review_required' AND EXISTS(SELECT 1 FROM twitch_managed_chatbot_cost_reviews x WHERE x.site_id=OLD.site_id AND x.receipt_nonce=OLD.receipt_nonce
   AND x.expected_updated_at_ms=OLD.updated_at_ms AND x.reviewed_at_ms=NEW.updated_at_ms
   AND ((x.decision='confirmed_sent' AND NEW.state='settled') OR (x.decision='confirmed_not_sent' AND NEW.state='released')))))
BEGIN SELECT RAISE(ABORT,'managed_cost_hold_transition_invalid'); END;

CREATE TRIGGER IF NOT EXISTS twitch_managed_cost_review_apply AFTER INSERT ON twitch_managed_chatbot_cost_reviews
BEGIN
 UPDATE twitch_managed_chatbot_cost_holds SET state=CASE NEW.decision WHEN 'confirmed_sent' THEN 'settled' ELSE 'released' END,updated_at_ms=NEW.reviewed_at_ms
 WHERE site_id=NEW.site_id AND receipt_nonce=NEW.receipt_nonce AND state='review_required' AND updated_at_ms=NEW.expected_updated_at_ms;
 SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'managed_cost_review_conflict') END;
END;
-- On a partial sequential apply, the old restrictive guard keeps review
-- blocked until all replacement/proof/settlement objects exist.
DROP TRIGGER IF EXISTS twitch_managed_cost_hold_update;
