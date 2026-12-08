-- Manual-only repair, INT-011. The production 0062 legacy trigger rejects
-- the currently deployed, independently verified same-epoch refresh CAS.
-- Preserve the observed legacy continuity schema and history. Install the
-- replacement guard BEFORE retiring only the incompatible old trigger.
-- No data update/deletion, credential reuse, or provider operation.
CREATE TABLE IF NOT EXISTS twitch_managed_operator_refresh_continuity (
 current_generation INTEGER PRIMARY KEY CHECK(typeof(current_generation)='integer' AND current_generation BETWEEN 2 AND 9007199254740991),
 previous_generation INTEGER NOT NULL CHECK(typeof(previous_generation)='integer' AND previous_generation=current_generation-1),
 start_generation INTEGER NOT NULL CHECK(typeof(start_generation)='integer' AND start_generation BETWEEN 1 AND previous_generation),
 locked_revision INTEGER NOT NULL CHECK(typeof(locked_revision)='integer' AND locked_revision BETWEEN previous_generation+1 AND 9007199254740990),
 completed_revision INTEGER NOT NULL CHECK(typeof(completed_revision)='integer' AND completed_revision=locked_revision+1),
 client_id TEXT NOT NULL CHECK(length(client_id) BETWEEN 1 AND 128 AND client_id NOT GLOB '*[^A-Za-z0-9_-]*'),
 bot_user_id TEXT NOT NULL CHECK(length(bot_user_id) BETWEEN 1 AND 32 AND bot_user_id NOT GLOB '*[^0-9]*'),
 verified_at_ms INTEGER NOT NULL CHECK(typeof(verified_at_ms)='integer' AND verified_at_ms BETWEEN 0 AND 9007199254620991)
);

CREATE TRIGGER IF NOT EXISTS twitch_managed_operator_grant_no_delete
BEFORE DELETE ON twitch_managed_bot_operator_grant
BEGIN SELECT RAISE(ABORT,'immutable_managed_operator_grant_identity'); END;

CREATE TRIGGER IF NOT EXISTS twitch_managed_operator_refresh_continuity_insert_guard
BEFORE INSERT ON twitch_managed_operator_refresh_continuity
WHEN NOT EXISTS(
 SELECT 1 FROM twitch_managed_bot_operator_grant o
 WHERE o.id=1 AND o.status='refreshing' AND o.generation=NEW.previous_generation
   AND o.revision=NEW.locked_revision AND o.client_id=NEW.client_id AND o.bot_user_id=NEW.bot_user_id
   AND NEW.verified_at_ms>=o.verified_at
   AND NEW.start_generation=COALESCE((SELECT p.start_generation FROM twitch_managed_operator_refresh_continuity p
     WHERE p.current_generation=o.generation AND p.client_id=o.client_id AND p.bot_user_id=o.bot_user_id
       AND p.completed_revision<o.revision AND p.verified_at_ms<=o.verified_at),o.generation)
)
BEGIN SELECT RAISE(ABORT,'invalid_managed_operator_refresh_continuity'); END;

CREATE TRIGGER IF NOT EXISTS twitch_managed_operator_refresh_continuity_no_update
BEFORE UPDATE ON twitch_managed_operator_refresh_continuity
BEGIN SELECT RAISE(ABORT,'immutable_managed_operator_refresh_continuity'); END;

CREATE TRIGGER IF NOT EXISTS twitch_managed_operator_refresh_continuity_no_delete
BEFORE DELETE ON twitch_managed_operator_refresh_continuity
BEGIN SELECT RAISE(ABORT,'immutable_managed_operator_refresh_continuity'); END;

CREATE TRIGGER IF NOT EXISTS twitch_managed_operator_refresh_continuity_transition_v2
BEFORE UPDATE ON twitch_managed_bot_operator_grant
WHEN NEW.generation<>OLD.generation OR (OLD.status<>'ready' AND NEW.status='ready')
BEGIN
 -- Only the live, exact-row refreshing->ready CAS may retain its epoch.
 -- The Worker also requires the unforgeable in-process provider proof.
 -- Never reopen an uncertain/reauthorization-required grant at the same epoch.
 SELECT CASE WHEN NEW.generation=OLD.generation AND NOT (
   OLD.status='refreshing' AND NEW.status='ready'
   AND NEW.revision=OLD.revision+1
   AND NEW.client_id=OLD.client_id AND NEW.bot_user_id=OLD.bot_user_id
   AND NEW.verified_at>OLD.verified_at AND NEW.ciphertext<>OLD.ciphertext
   AND NEW.next_validation_due_at>NEW.verified_at
   AND NEW.expires_at>NEW.verified_at+60000
 ) THEN RAISE(ABORT,'invalid_managed_operator_same_epoch_refresh') END;
 -- Preserve monotonic legacy generation and historical uniqueness guards.
 SELECT CASE WHEN NEW.generation<>OLD.generation AND (
   NEW.generation<=OLD.generation OR EXISTS(
     SELECT 1 FROM twitch_managed_operator_refresh_continuity p WHERE p.current_generation=NEW.generation)
 ) THEN RAISE(ABORT,'invalid_managed_operator_generation_transition') END;
 SELECT CASE WHEN OLD.status='refreshing' AND NEW.status='ready' AND NEW.generation<>OLD.generation AND NOT (
   NEW.generation=OLD.generation+1 AND NEW.revision=OLD.revision+1
   AND NEW.client_id=OLD.client_id AND NEW.bot_user_id=OLD.bot_user_id
   AND NEW.verified_at>=OLD.verified_at AND NEW.ciphertext<>OLD.ciphertext
   AND NEW.next_validation_due_at>NEW.verified_at AND NEW.expires_at>NEW.verified_at+60000
 ) THEN RAISE(ABORT,'invalid_managed_operator_refresh_completion') END;
 -- Same-epoch refreshes must not alter historical generation evidence.
 INSERT INTO twitch_managed_operator_refresh_continuity(current_generation,previous_generation,start_generation,locked_revision,completed_revision,client_id,bot_user_id,verified_at_ms)
 SELECT NEW.generation,OLD.generation,COALESCE((SELECT p.start_generation FROM twitch_managed_operator_refresh_continuity p
   WHERE p.current_generation=OLD.generation AND p.client_id=OLD.client_id AND p.bot_user_id=OLD.bot_user_id
     AND p.completed_revision<OLD.revision AND p.verified_at_ms<=OLD.verified_at),OLD.generation),
   OLD.revision,NEW.revision,NEW.client_id,NEW.bot_user_id,NEW.verified_at
 WHERE OLD.status='refreshing' AND NEW.status='ready' AND NEW.generation<>OLD.generation;
END;

-- The replacement is installed and inspected before applying this statement.
DROP TRIGGER IF EXISTS twitch_managed_operator_refresh_continuity_transition;
