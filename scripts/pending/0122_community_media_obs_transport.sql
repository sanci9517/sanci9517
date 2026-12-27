-- Review only: explicit desired private OBS transport state. Desired
-- playing is not evidence that a browser played media. No automatic start.
CREATE TABLE IF NOT EXISTS community_media_obs_transport (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 version INTEGER NOT NULL CHECK(typeof(version)='integer' AND version BETWEEN 1 AND 1000),
 obs_version INTEGER NOT NULL CHECK(obs_version BETWEEN 1 AND 1000),
 action TEXT NOT NULL CHECK(action IN ('start','pause','resume','stop','skip','volume')),
 state TEXT NOT NULL CHECK(state IN ('playing','paused','stopped')),
 position_ms INTEGER NOT NULL CHECK(typeof(position_ms)='integer' AND position_ms BETWEEN 0 AND 600000),
 volume INTEGER NOT NULL CHECK(typeof(volume)='integer' AND volume BETWEEN 0 AND 100),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 request_nonce TEXT NOT NULL CHECK(length(request_nonce)=36 AND request_nonce NOT GLOB '*[^a-f0-9-]*'),
 recorded_at_ms INTEGER NOT NULL CHECK(typeof(recorded_at_ms)='integer' AND recorded_at_ms>=0),
 PRIMARY KEY(site_id,version),UNIQUE(site_id,request_nonce),
 FOREIGN KEY(site_id,obs_version) REFERENCES community_media_obs_grants(site_id,version) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS community_media_transport_site_time ON community_media_obs_transport(site_id,recorded_at_ms DESC);
CREATE INDEX IF NOT EXISTS community_media_transport_global_time ON community_media_obs_transport(recorded_at_ms);
CREATE TRIGGER IF NOT EXISTS community_media_transport_guard BEFORE INSERT ON community_media_obs_transport BEGIN
 SELECT CASE WHEN NEW.version<>coalesce((SELECT max(v.version) FROM community_media_obs_transport v WHERE v.site_id=NEW.site_id),0)+1 OR NOT EXISTS(SELECT 1 FROM sites WHERE id=NEW.site_id AND status='active')
 OR (SELECT count(*) FROM community_media_obs_transport WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-60000)>=20
 OR (SELECT count(*) FROM community_media_obs_transport WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-86400000)>=200
 OR (SELECT count(*) FROM community_media_obs_transport WHERE recorded_at_ms>=NEW.recorded_at_ms-86400000)>=2000
 THEN RAISE(ABORT,'media_transport_revision_or_quota') END;
 SELECT CASE WHEN NEW.action='start' AND (NEW.state<>'playing' OR NEW.position_ms<>0 OR EXISTS(SELECT 1 FROM community_media_obs_transport v WHERE v.site_id=NEW.site_id AND v.version=NEW.version-1 AND v.obs_version=NEW.obs_version AND v.state IN ('playing','paused')))
 OR NEW.action<>'start' AND NOT EXISTS(SELECT 1 FROM community_media_obs_transport v WHERE v.site_id=NEW.site_id AND v.version=NEW.version-1 AND v.obs_version=NEW.obs_version AND v.recorded_at_ms<=NEW.recorded_at_ms AND NEW.position_ms=CASE WHEN NEW.action IN ('stop','skip') THEN 0 WHEN v.state='playing' THEN min(600000,v.position_ms+NEW.recorded_at_ms-v.recorded_at_ms) ELSE v.position_ms END
 AND ((NEW.action='pause' AND v.state='playing' AND NEW.state='paused' AND NEW.volume=v.volume)
 OR (NEW.action='resume' AND v.state='paused' AND NEW.state='playing' AND NEW.volume=v.volume)
 OR (NEW.action IN ('stop','skip') AND v.state IN ('playing','paused') AND NEW.state='stopped' AND NEW.volume=v.volume)
 OR (NEW.action='volume' AND v.state IN ('playing','paused') AND NEW.state=v.state)))
 THEN RAISE(ABORT,'media_transport_transition') END;
 SELECT CASE WHEN NEW.action NOT IN ('stop','skip') AND NOT EXISTS(SELECT 1 FROM community_media_obs_grants g JOIN community_media_playback_grants p ON p.site_id=g.site_id AND p.version=g.private_version JOIN chatbot_overlay_tokens t ON t.site_id=g.site_id AND t.overlay_id=g.overlay_id AND t.token_hash=g.token_hash WHERE g.site_id=NEW.site_id AND g.version=NEW.obs_version AND g.state='prepared' AND g.expires_at_ms>NEW.recorded_at_ms AND g.recorded_at_ms<=NEW.recorded_at_ms AND g.version=(SELECT max(x.version) FROM community_media_obs_grants x WHERE x.site_id=g.site_id) AND p.state='prepared' AND p.expires_at_ms>NEW.recorded_at_ms AND p.version=(SELECT max(x.version) FROM community_media_playback_grants x WHERE x.site_id=p.site_id) AND t.enabled=1 AND t.revoked_at_ms IS NULL AND t.expires_at_ms>NEW.recorded_at_ms)
 THEN RAISE(ABORT,'media_transport_grant') END;
END;
CREATE TRIGGER IF NOT EXISTS community_media_transport_immutable_update BEFORE UPDATE ON community_media_obs_transport BEGIN SELECT RAISE(ABORT,'media_transport_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_media_transport_immutable_delete BEFORE DELETE ON community_media_obs_transport WHEN EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id) AND EXISTS(SELECT 1 FROM community_media_obs_grants WHERE site_id=OLD.site_id AND version=OLD.obs_version) BEGIN SELECT RAISE(ABORT,'media_transport_immutable'); END;
