-- Review only. Isolated short-lived OAuth state and viewer session storage.
-- No creator/admin session, OAuth grant, points ledger or provider mutation.
CREATE TABLE IF NOT EXISTS twitch_viewer_auth_grants (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 grant_version INTEGER NOT NULL CHECK(typeof(grant_version)='integer' AND grant_version BETWEEN 1 AND 100),
 state TEXT NOT NULL CHECK(state IN ('enabled','revoked') AND (state='revoked' OR grant_version<=99)),
 channel_connection_id TEXT NOT NULL,
 broadcaster_id TEXT NOT NULL,
 registration_attempt_id TEXT NOT NULL,
 registration_version INTEGER NOT NULL,
 activation_version INTEGER NOT NULL,
 activation_draft_revision INTEGER NOT NULL,
 actor_id TEXT NOT NULL,
 request_id TEXT NOT NULL UNIQUE,
 created_at_ms INTEGER NOT NULL CHECK(typeof(created_at_ms)='integer' AND created_at_ms>=0),
 PRIMARY KEY(site_id,grant_version)
);
CREATE TRIGGER IF NOT EXISTS twitch_viewer_auth_grants_insert_guard
BEFORE INSERT ON twitch_viewer_auth_grants BEGIN
 SELECT CASE WHEN NEW.grant_version<>coalesce((SELECT max(grant_version) FROM twitch_viewer_auth_grants WHERE site_id=NEW.site_id),0)+1 THEN RAISE(ABORT,'viewer_grant_version') END;
 SELECT CASE WHEN NEW.state='revoked' AND NOT EXISTS(SELECT 1 FROM twitch_viewer_auth_grants g WHERE g.site_id=NEW.site_id AND g.grant_version=NEW.grant_version-1 AND g.state='enabled' AND g.channel_connection_id=NEW.channel_connection_id AND g.broadcaster_id=NEW.broadcaster_id AND g.registration_attempt_id=NEW.registration_attempt_id AND g.registration_version=NEW.registration_version AND g.activation_version=NEW.activation_version AND g.activation_draft_revision=NEW.activation_draft_revision) THEN RAISE(ABORT,'viewer_grant_revoke') END;
END;
CREATE TRIGGER IF NOT EXISTS twitch_viewer_auth_grants_immutable_update
BEFORE UPDATE ON twitch_viewer_auth_grants BEGIN SELECT RAISE(ABORT,'viewer_grant_immutable'); END;
CREATE TRIGGER IF NOT EXISTS twitch_viewer_auth_grants_immutable_delete
BEFORE DELETE ON twitch_viewer_auth_grants WHEN EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id) BEGIN SELECT RAISE(ABORT,'viewer_grant_immutable'); END;
CREATE TABLE IF NOT EXISTS twitch_viewer_oauth_attempts (
 state_hash TEXT PRIMARY KEY CHECK(length(state_hash)=43),
 browser_hash TEXT NOT NULL CHECK(length(browser_hash)=43),
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 grant_version INTEGER NOT NULL CHECK(typeof(grant_version)='integer' AND grant_version BETWEEN 1 AND 100),
 origin TEXT NOT NULL CHECK(length(origin) BETWEEN 10 AND 300),
 client_id TEXT NOT NULL CHECK(length(client_id) BETWEEN 1 AND 128),
 issued_at_ms INTEGER NOT NULL CHECK(typeof(issued_at_ms)='integer' AND issued_at_ms>=0),
 expires_at_ms INTEGER NOT NULL CHECK(typeof(expires_at_ms)='integer' AND expires_at_ms>issued_at_ms AND expires_at_ms-issued_at_ms<=300000),
 consumed_at_ms INTEGER CHECK(consumed_at_ms IS NULL OR typeof(consumed_at_ms)='integer' AND consumed_at_ms>=issued_at_ms AND consumed_at_ms<expires_at_ms),
 FOREIGN KEY(site_id,grant_version) REFERENCES twitch_viewer_auth_grants(site_id,grant_version) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS twitch_viewer_oauth_attempt_site_time ON twitch_viewer_oauth_attempts(site_id,issued_at_ms DESC);
CREATE INDEX IF NOT EXISTS twitch_viewer_oauth_attempt_time ON twitch_viewer_oauth_attempts(issued_at_ms DESC);
CREATE TABLE IF NOT EXISTS twitch_viewer_web_sessions (
 session_hash TEXT PRIMARY KEY CHECK(length(session_hash)=43),
 state_hash TEXT NOT NULL UNIQUE REFERENCES twitch_viewer_oauth_attempts(state_hash) ON DELETE CASCADE,
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 grant_version INTEGER NOT NULL CHECK(typeof(grant_version)='integer' AND grant_version BETWEEN 1 AND 100),
 origin TEXT NOT NULL CHECK(length(origin) BETWEEN 10 AND 300),
 client_id TEXT NOT NULL CHECK(length(client_id) BETWEEN 1 AND 128),
 viewer_id TEXT NOT NULL CHECK(length(viewer_id) BETWEEN 1 AND 32),
 access_ciphertext TEXT NOT NULL CHECK(length(access_ciphertext) BETWEEN 1 AND 4096),
 access_iv TEXT NOT NULL CHECK(length(access_iv)=16),
 validation_count INTEGER NOT NULL DEFAULT 0 CHECK(typeof(validation_count)='integer' AND validation_count BETWEEN 0 AND 10),
 last_validation_at_ms INTEGER CHECK(last_validation_at_ms IS NULL OR typeof(last_validation_at_ms)='integer' AND last_validation_at_ms>=created_at_ms AND last_validation_at_ms<expires_at_ms),
 created_at_ms INTEGER NOT NULL CHECK(typeof(created_at_ms)='integer' AND created_at_ms>=0),
 expires_at_ms INTEGER NOT NULL CHECK(typeof(expires_at_ms)='integer' AND expires_at_ms>created_at_ms AND expires_at_ms-created_at_ms<=900000),
 FOREIGN KEY(site_id,grant_version) REFERENCES twitch_viewer_auth_grants(site_id,grant_version) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS twitch_viewer_web_session_expiry ON twitch_viewer_web_sessions(expires_at_ms);
