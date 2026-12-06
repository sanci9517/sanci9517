-- Manual-only additive candidate. Managed chatbot registration storage.
-- No activation, provider write, or legacy bot connection mutation.
-- Requires 0036 and 0043, and store runtime additionally requires 0055.
CREATE TABLE IF NOT EXISTS twitch_managed_channel_generations (
  site_id TEXT PRIMARY KEY REFERENCES sites(id) ON DELETE CASCADE,
  connection_id TEXT NOT NULL,
  generation TEXT NOT NULL UNIQUE CHECK(length(generation)=32 AND generation NOT GLOB '*[^0-9a-f]*')
);

-- Create exactly one epoch for every current connection. Existing connection
-- and credential rows are untouched. Re-running this seed preserves epochs.
INSERT OR IGNORE INTO twitch_managed_channel_generations(site_id,connection_id,generation)
SELECT site_id,id,lower(hex(randomblob(16))) FROM site_twitch_connections;

CREATE TRIGGER IF NOT EXISTS twitch_managed_channel_generation_insert
AFTER INSERT ON site_twitch_connections BEGIN
  INSERT INTO twitch_managed_channel_generations(site_id,connection_id,generation)
  VALUES(NEW.site_id,NEW.id,lower(hex(randomblob(16))))
  ON CONFLICT(site_id) DO UPDATE SET connection_id=excluded.connection_id,generation=excluded.generation;
END;

-- Scope, status, identity or credential change invalidates any old attempt.
-- Mere last_validated_at/refresh-lock/updated_at changes do not rotate epochs.
CREATE TRIGGER IF NOT EXISTS twitch_managed_channel_generation_change
AFTER UPDATE OF id,site_id,broadcaster_id,status,scopes_json,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,access_token_expires_at ON site_twitch_connections
WHEN NEW.id IS NOT OLD.id OR NEW.site_id IS NOT OLD.site_id OR NEW.broadcaster_id IS NOT OLD.broadcaster_id OR NEW.status IS NOT OLD.status OR NEW.scopes_json IS NOT OLD.scopes_json OR NEW.access_token_ciphertext IS NOT OLD.access_token_ciphertext OR NEW.access_token_iv IS NOT OLD.access_token_iv OR NEW.refresh_token_ciphertext IS NOT OLD.refresh_token_ciphertext OR NEW.refresh_token_iv IS NOT OLD.refresh_token_iv OR NEW.access_token_expires_at IS NOT OLD.access_token_expires_at
BEGIN
  DELETE FROM twitch_managed_channel_generations WHERE site_id=OLD.site_id AND connection_id=OLD.id;
  INSERT INTO twitch_managed_channel_generations(site_id,connection_id,generation)
  VALUES(NEW.site_id,NEW.id,lower(hex(randomblob(16))))
  ON CONFLICT(site_id) DO UPDATE SET connection_id=excluded.connection_id,generation=excluded.generation;
END;

CREATE TRIGGER IF NOT EXISTS twitch_managed_channel_generation_delete
AFTER DELETE ON site_twitch_connections BEGIN
  DELETE FROM twitch_managed_channel_generations WHERE site_id=OLD.site_id AND connection_id=OLD.id;
END;

CREATE TABLE IF NOT EXISTS twitch_managed_bot_registrations (
  attempt_id TEXT PRIMARY KEY CHECK(length(attempt_id) BETWEEN 32 AND 128 AND attempt_id NOT GLOB '*[^A-Za-z0-9_-]*'),
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE RESTRICT,
  channel_connection_id TEXT NOT NULL CHECK(length(channel_connection_id) BETWEEN 1 AND 128 AND channel_connection_id NOT GLOB '*[^A-Za-z0-9_-]*'),
  channel_user_id TEXT NOT NULL CHECK(length(channel_user_id) BETWEEN 1 AND 32 AND channel_user_id NOT GLOB '*[^0-9]*'),
  channel_generation TEXT NOT NULL CHECK(length(channel_generation)=32 AND channel_generation NOT GLOB '*[^0-9a-f]*'),
  operator_generation TEXT NOT NULL CHECK(length(operator_generation) BETWEEN 1 AND 16 AND operator_generation NOT GLOB '*[^0-9]*' AND CAST(operator_generation AS INTEGER) BETWEEN 1 AND 9007199254740991 AND CAST(CAST(operator_generation AS INTEGER) AS TEXT)=operator_generation),
  bot_user_id TEXT NOT NULL CHECK(length(bot_user_id) BETWEEN 1 AND 32 AND bot_user_id NOT GLOB '*[^0-9]*' AND bot_user_id<>channel_user_id),
  client_id TEXT NOT NULL CHECK(length(client_id) BETWEEN 1 AND 128 AND client_id NOT GLOB '*[^A-Za-z0-9_-]*'),
  callback TEXT NOT NULL CHECK(length(callback) BETWEEN 1 AND 2048 AND callback LIKE 'https://%/api/integrations/twitch/chatbot/webhook'),
  version INTEGER NOT NULL CHECK(typeof(version)='integer' AND version BETWEEN 1 AND 9007199254740991),
  state TEXT NOT NULL CHECK(state IN ('reserved','submitted','pending_verification','verified','uncertain','revoked','cancelled')),
  created_at_ms INTEGER NOT NULL CHECK(typeof(created_at_ms)='integer' AND created_at_ms BETWEEN 0 AND 9007199254620991),
  expires_at_ms INTEGER NOT NULL CHECK(typeof(expires_at_ms)='integer' AND expires_at_ms=created_at_ms+120000),
  updated_at_ms INTEGER NOT NULL CHECK(typeof(updated_at_ms)='integer' AND updated_at_ms BETWEEN created_at_ms AND 9007199254740991),
  subscription_id TEXT CHECK(subscription_id IS NULL OR (length(subscription_id) BETWEEN 1 AND 128 AND subscription_id NOT GLOB '*[^A-Za-z0-9_-]*')),
  CHECK((state IN ('reserved','submitted','cancelled') AND subscription_id IS NULL)
    OR (state IN ('pending_verification','verified','revoked') AND subscription_id IS NOT NULL)
    OR state='uncertain')
);

-- Uncertain/stale submissions remain live blockers. Only cancelled pre-submit
-- rows or separately reconciled revocations release uniqueness.
CREATE UNIQUE INDEX IF NOT EXISTS twitch_managed_registration_site_active ON twitch_managed_bot_registrations(site_id)
WHERE state NOT IN ('cancelled','revoked');
CREATE UNIQUE INDEX IF NOT EXISTS twitch_managed_registration_pair_active ON twitch_managed_bot_registrations(client_id,channel_user_id,bot_user_id)
WHERE state NOT IN ('cancelled','revoked');
CREATE UNIQUE INDEX IF NOT EXISTS twitch_managed_registration_subscription ON twitch_managed_bot_registrations(subscription_id)
WHERE subscription_id IS NOT NULL;

-- Defence in depth even if a future writer bypasses the repository CAS.
CREATE TRIGGER IF NOT EXISTS twitch_managed_registration_update_guard
BEFORE UPDATE ON twitch_managed_bot_registrations
WHEN NEW.attempt_id<>OLD.attempt_id OR NEW.site_id<>OLD.site_id OR NEW.channel_connection_id<>OLD.channel_connection_id OR NEW.channel_user_id<>OLD.channel_user_id OR NEW.channel_generation<>OLD.channel_generation OR NEW.operator_generation<>OLD.operator_generation OR NEW.bot_user_id<>OLD.bot_user_id OR NEW.client_id<>OLD.client_id OR NEW.callback<>OLD.callback OR NEW.created_at_ms<>OLD.created_at_ms OR NEW.expires_at_ms<>OLD.expires_at_ms OR NEW.version<>OLD.version+1 OR NEW.updated_at_ms<OLD.updated_at_ms OR (OLD.subscription_id IS NOT NULL AND NEW.subscription_id IS NOT OLD.subscription_id)
OR NOT (
 (OLD.state='reserved' AND NEW.state='submitted' AND NEW.updated_at_ms<OLD.expires_at_ms) OR
 (OLD.state='reserved' AND NEW.state='cancelled' AND NEW.updated_at_ms>=OLD.expires_at_ms) OR
 (OLD.state='submitted' AND NEW.state='pending_verification' AND NEW.updated_at_ms<OLD.expires_at_ms) OR
 (OLD.state IN ('pending_verification','verified') AND NEW.state='verified' AND NEW.updated_at_ms<OLD.expires_at_ms) OR
 (OLD.state IN ('submitted','pending_verification') AND NEW.state='uncertain' AND NEW.subscription_id IS OLD.subscription_id)
)
BEGIN
  SELECT RAISE(ABORT,'invalid_managed_registration_transition');
END;

CREATE TRIGGER IF NOT EXISTS twitch_managed_registration_insert_guard
BEFORE INSERT ON twitch_managed_bot_registrations
WHEN NEW.state<>'reserved' OR NEW.version<>1 OR NEW.subscription_id IS NOT NULL OR NEW.created_at_ms<>NEW.updated_at_ms
BEGIN
  SELECT RAISE(ABORT,'invalid_managed_registration_reservation');
END;

-- Do not remove an unresolved provider object by deleting its local fence.
-- Separate audited reconciliation/retirement is still required.
CREATE TRIGGER IF NOT EXISTS twitch_managed_registration_unresolved_no_delete
BEFORE DELETE ON twitch_managed_bot_registrations
WHEN OLD.state NOT IN ('cancelled','revoked')
BEGIN
  SELECT RAISE(ABORT,'unresolved_managed_registration');
END;
