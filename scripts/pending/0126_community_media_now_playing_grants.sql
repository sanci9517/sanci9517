-- Review-only explicit public title consent for one exact own media grant.
-- Browser observation is not physical playback proof. No public media bytes.
CREATE TABLE IF NOT EXISTS community_media_now_playing_grants (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 version INTEGER NOT NULL CHECK(typeof(version)='integer' AND version BETWEEN 1 AND 1000),
 state TEXT NOT NULL CHECK(state IN ('visible','revoked')),
 obs_version INTEGER NOT NULL CHECK(obs_version BETWEEN 1 AND 1000),
 private_version INTEGER NOT NULL CHECK(private_version BETWEEN 1 AND 1000),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 actor_session_hash TEXT NOT NULL CHECK(length(actor_session_hash) BETWEEN 1 AND 128),
 actor_origin TEXT NOT NULL CHECK(length(actor_origin) BETWEEN 1 AND 512),
 request_nonce TEXT NOT NULL CHECK(length(request_nonce)=36 AND request_nonce NOT GLOB '*[^a-f0-9-]*'),
 recorded_at_ms INTEGER NOT NULL CHECK(typeof(recorded_at_ms)='integer' AND recorded_at_ms>=0),
 expires_at_ms INTEGER NOT NULL CHECK(typeof(expires_at_ms)='integer' AND expires_at_ms>=0),
 PRIMARY KEY(site_id,version),UNIQUE(site_id,request_nonce),
 FOREIGN KEY(site_id,obs_version) REFERENCES community_media_obs_grants(site_id,version) ON DELETE CASCADE,
 FOREIGN KEY(site_id,private_version) REFERENCES community_media_playback_grants(site_id,version) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS community_media_now_playing_site_time ON community_media_now_playing_grants(site_id,recorded_at_ms DESC);
CREATE INDEX IF NOT EXISTS community_media_now_playing_global_time ON community_media_now_playing_grants(recorded_at_ms);
CREATE TRIGGER IF NOT EXISTS community_media_now_playing_guard BEFORE INSERT ON community_media_now_playing_grants BEGIN
 SELECT CASE WHEN NEW.version<>coalesce((SELECT max(v.version) FROM community_media_now_playing_grants v WHERE v.site_id=NEW.site_id),0)+1 OR NOT EXISTS(SELECT 1 FROM sites WHERE id=NEW.site_id AND status='active')
 OR (SELECT count(*) FROM community_media_now_playing_grants WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-60000)>=10
 OR (SELECT count(*) FROM community_media_now_playing_grants WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-86400000)>=100
 OR (SELECT count(*) FROM community_media_now_playing_grants WHERE recorded_at_ms>=NEW.recorded_at_ms-86400000)>=1000
 THEN RAISE(ABORT,'media_now_playing_revision_or_quota') END;
 SELECT CASE WHEN NEW.state='visible' AND (NEW.expires_at_ms<=NEW.recorded_at_ms OR NEW.expires_at_ms>NEW.recorded_at_ms+600000 OR NOT EXISTS(SELECT 1 FROM community_media_obs_grants g JOIN community_media_playback_grants p ON p.site_id=g.site_id AND p.version=g.private_version JOIN chatbot_overlay_tokens o ON o.site_id=g.site_id AND o.overlay_id=g.overlay_id AND o.token_hash=g.token_hash WHERE g.site_id=NEW.site_id AND g.version=NEW.obs_version AND g.private_version=NEW.private_version AND g.actor_id=NEW.actor_id AND g.actor_session_hash=NEW.actor_session_hash AND g.actor_origin=NEW.actor_origin AND g.state='prepared' AND g.expires_at_ms>=NEW.expires_at_ms AND g.recorded_at_ms<=NEW.recorded_at_ms AND g.version=(SELECT max(x.version) FROM community_media_obs_grants x WHERE x.site_id=g.site_id) AND p.state='prepared' AND p.expires_at_ms>=NEW.expires_at_ms AND p.version=(SELECT max(x.version) FROM community_media_playback_grants x WHERE x.site_id=p.site_id) AND o.enabled=1 AND o.revoked_at_ms IS NULL AND o.expires_at_ms>=NEW.expires_at_ms))
 OR NEW.state='revoked' AND NOT EXISTS(SELECT 1 FROM community_media_now_playing_grants g WHERE g.site_id=NEW.site_id AND g.version=NEW.version-1 AND g.state='visible' AND g.obs_version=NEW.obs_version AND g.private_version=NEW.private_version AND g.expires_at_ms=NEW.expires_at_ms)
 THEN RAISE(ABORT,'media_now_playing_grant') END;
END;
CREATE TRIGGER IF NOT EXISTS community_media_now_playing_immutable_update BEFORE UPDATE ON community_media_now_playing_grants BEGIN SELECT RAISE(ABORT,'media_now_playing_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_media_now_playing_immutable_delete BEFORE DELETE ON community_media_now_playing_grants WHEN EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id) AND EXISTS(SELECT 1 FROM community_media_obs_grants WHERE site_id=OLD.site_id AND version=OLD.obs_version) BEGIN SELECT RAISE(ABORT,'media_now_playing_immutable'); END;
