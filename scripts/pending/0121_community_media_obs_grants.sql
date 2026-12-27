-- Review only: explicit Creator consent for exact owned media prepared state
-- on the already-existing OBS capability. No token creation or media bytes.
CREATE TABLE IF NOT EXISTS community_media_obs_grants (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 version INTEGER NOT NULL CHECK(typeof(version)='integer' AND version BETWEEN 1 AND 1000),
 state TEXT NOT NULL CHECK(state IN ('prepared','revoked')),
 private_version INTEGER NOT NULL CHECK(private_version BETWEEN 1 AND 1000),
 overlay_id TEXT NOT NULL CHECK(overlay_id='main'),
 token_hash TEXT NOT NULL CHECK(length(token_hash)=64 AND token_hash NOT GLOB '*[^a-f0-9]*'),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 actor_session_hash TEXT NOT NULL CHECK(length(actor_session_hash) BETWEEN 1 AND 128),
 actor_origin TEXT NOT NULL CHECK(length(actor_origin) BETWEEN 9 AND 300),
 request_nonce TEXT NOT NULL CHECK(length(request_nonce)=36 AND request_nonce NOT GLOB '*[^a-f0-9-]*'),
 recorded_at_ms INTEGER NOT NULL CHECK(typeof(recorded_at_ms)='integer' AND recorded_at_ms>=0),
 expires_at_ms INTEGER NOT NULL CHECK(typeof(expires_at_ms)='integer' AND expires_at_ms>=0),
 PRIMARY KEY(site_id,version),UNIQUE(site_id,request_nonce),
 FOREIGN KEY(site_id,private_version) REFERENCES community_media_playback_grants(site_id,version) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS community_media_obs_site_time ON community_media_obs_grants(site_id,recorded_at_ms DESC);
CREATE INDEX IF NOT EXISTS community_media_obs_global_time ON community_media_obs_grants(recorded_at_ms);
CREATE TRIGGER IF NOT EXISTS community_media_obs_guard BEFORE INSERT ON community_media_obs_grants BEGIN
 SELECT CASE WHEN NEW.version<>coalesce((SELECT max(v.version) FROM community_media_obs_grants v WHERE v.site_id=NEW.site_id),0)+1 OR NOT EXISTS(SELECT 1 FROM sites WHERE id=NEW.site_id AND status='active')
 OR (SELECT count(*) FROM community_media_obs_grants WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-60000)>=5
 OR (SELECT count(*) FROM community_media_obs_grants WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-86400000)>=50
 OR (SELECT count(*) FROM community_media_obs_grants WHERE recorded_at_ms>=NEW.recorded_at_ms-86400000)>=1000
 THEN RAISE(ABORT,'media_obs_revision_or_quota') END;
 SELECT CASE WHEN NEW.state='prepared' AND (NEW.expires_at_ms<=NEW.recorded_at_ms OR NEW.expires_at_ms>NEW.recorded_at_ms+600000
 OR NOT EXISTS(SELECT 1 FROM community_media_playback_grants p JOIN chatbot_overlay_tokens t ON t.site_id=p.site_id AND t.overlay_id=NEW.overlay_id AND t.token_hash=NEW.token_hash AND t.enabled=1 AND t.revoked_at_ms IS NULL WHERE p.site_id=NEW.site_id AND p.version=NEW.private_version AND p.state='prepared' AND p.version=(SELECT max(x.version) FROM community_media_playback_grants x WHERE x.site_id=p.site_id) AND p.expires_at_ms>=NEW.expires_at_ms AND t.expires_at_ms>=NEW.expires_at_ms))
 THEN RAISE(ABORT,'media_obs_private_or_token') END;
 SELECT CASE WHEN NEW.state='revoked' AND NOT EXISTS(SELECT 1 FROM community_media_obs_grants v WHERE v.site_id=NEW.site_id AND v.version=NEW.version-1 AND v.state='prepared' AND v.private_version=NEW.private_version AND v.overlay_id=NEW.overlay_id AND v.token_hash=NEW.token_hash AND v.expires_at_ms=NEW.expires_at_ms)
 THEN RAISE(ABORT,'media_obs_invalid_revoke') END;
END;
CREATE TRIGGER IF NOT EXISTS community_media_obs_immutable_update BEFORE UPDATE ON community_media_obs_grants BEGIN SELECT RAISE(ABORT,'media_obs_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_media_obs_immutable_delete BEFORE DELETE ON community_media_obs_grants WHEN EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id) AND EXISTS(SELECT 1 FROM community_media_playback_grants WHERE site_id=OLD.site_id AND version=OLD.private_version) BEGIN SELECT RAISE(ABORT,'media_obs_immutable'); END;
