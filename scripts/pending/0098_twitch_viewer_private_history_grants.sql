-- Review only. Separate creator opt-in for private balance and own history.
CREATE TABLE IF NOT EXISTS twitch_viewer_history_grants (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 viewer_grant_version INTEGER NOT NULL,
 history_version INTEGER NOT NULL CHECK(typeof(history_version)='integer' AND history_version BETWEEN 1 AND 20),
 state TEXT NOT NULL CHECK(state IN ('enabled','revoked') AND (state='revoked' OR history_version<=19)),
 actor_id TEXT NOT NULL,request_id TEXT NOT NULL UNIQUE,
 created_at_ms INTEGER NOT NULL CHECK(typeof(created_at_ms)='integer' AND created_at_ms>=0),
 PRIMARY KEY(site_id,viewer_grant_version,history_version),
 FOREIGN KEY(site_id,viewer_grant_version) REFERENCES twitch_viewer_auth_grants(site_id,grant_version) ON DELETE CASCADE
);
CREATE TRIGGER IF NOT EXISTS twitch_viewer_history_grants_insert_guard
BEFORE INSERT ON twitch_viewer_history_grants BEGIN
 SELECT CASE WHEN NEW.history_version<>coalesce((SELECT max(history_version) FROM twitch_viewer_history_grants WHERE site_id=NEW.site_id AND viewer_grant_version=NEW.viewer_grant_version),0)+1 THEN RAISE(ABORT,'viewer_history_version') END;
 SELECT CASE WHEN NEW.state='enabled' AND NOT EXISTS(SELECT 1 FROM twitch_viewer_auth_grants g WHERE g.site_id=NEW.site_id AND g.grant_version=NEW.viewer_grant_version AND g.state='enabled' AND g.grant_version=(SELECT max(h.grant_version) FROM twitch_viewer_auth_grants h WHERE h.site_id=g.site_id)) THEN RAISE(ABORT,'viewer_history_viewer_grant') END;
 SELECT CASE WHEN NEW.state='revoked' AND NOT EXISTS(SELECT 1 FROM twitch_viewer_history_grants g WHERE g.site_id=NEW.site_id AND g.viewer_grant_version=NEW.viewer_grant_version AND g.history_version=NEW.history_version-1 AND g.state='enabled') THEN RAISE(ABORT,'viewer_history_revoke') END;
END;
CREATE TRIGGER IF NOT EXISTS twitch_viewer_history_grants_immutable_update
BEFORE UPDATE ON twitch_viewer_history_grants BEGIN SELECT RAISE(ABORT,'viewer_history_immutable'); END;
CREATE TRIGGER IF NOT EXISTS twitch_viewer_history_grants_immutable_delete
BEFORE DELETE ON twitch_viewer_history_grants WHEN EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id) BEGIN SELECT RAISE(ABORT,'viewer_history_immutable'); END;
