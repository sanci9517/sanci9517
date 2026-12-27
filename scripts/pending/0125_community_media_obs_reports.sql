-- Review-only browser-source observation, not proof of audible output.
CREATE TABLE IF NOT EXISTS community_media_obs_reports (
 site_id TEXT NOT NULL,obs_version INTEGER NOT NULL CHECK(obs_version BETWEEN 1 AND 1000),
 transport_version INTEGER NOT NULL CHECK(transport_version BETWEEN 1 AND 1000),
 report_nonce TEXT NOT NULL CHECK(length(report_nonce)=36 AND report_nonce NOT GLOB '*[^a-f0-9-]*'),
 state TEXT NOT NULL CHECK(state IN ('playing','paused','ended','unavailable')),
 position_ms INTEGER NOT NULL CHECK(typeof(position_ms)='integer' AND position_ms BETWEEN 0 AND 600000),
 recorded_at_ms INTEGER NOT NULL CHECK(typeof(recorded_at_ms)='integer' AND recorded_at_ms>=0),
 PRIMARY KEY(site_id,report_nonce),
 FOREIGN KEY(site_id,obs_version) REFERENCES community_media_obs_grants(site_id,version) ON DELETE CASCADE,
 FOREIGN KEY(site_id,transport_version) REFERENCES community_media_obs_transport(site_id,version) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS community_media_report_site_time ON community_media_obs_reports(site_id,recorded_at_ms DESC,report_nonce);
CREATE INDEX IF NOT EXISTS community_media_report_global_time ON community_media_obs_reports(recorded_at_ms);
CREATE TRIGGER IF NOT EXISTS community_media_report_guard BEFORE INSERT ON community_media_obs_reports BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM community_media_obs_grants g JOIN community_media_obs_transport t ON t.site_id=g.site_id AND t.obs_version=g.version JOIN community_media_playback_grants p ON p.site_id=g.site_id AND p.version=g.private_version JOIN chatbot_overlay_tokens o ON o.site_id=g.site_id AND o.overlay_id=g.overlay_id AND o.token_hash=g.token_hash WHERE g.site_id=NEW.site_id AND g.version=NEW.obs_version AND g.state='prepared' AND g.expires_at_ms>NEW.recorded_at_ms AND g.recorded_at_ms<=NEW.recorded_at_ms AND g.version=(SELECT max(x.version) FROM community_media_obs_grants x WHERE x.site_id=g.site_id) AND p.state='prepared' AND p.expires_at_ms>NEW.recorded_at_ms AND p.version=(SELECT max(x.version) FROM community_media_playback_grants x WHERE x.site_id=p.site_id) AND t.version=NEW.transport_version AND t.version=(SELECT max(x.version) FROM community_media_obs_transport x WHERE x.site_id=t.site_id) AND t.recorded_at_ms<=NEW.recorded_at_ms AND ((t.state='playing' AND NEW.state IN ('playing','ended','unavailable')) OR (t.state='paused' AND NEW.state IN ('paused','unavailable'))) AND o.enabled=1 AND o.revoked_at_ms IS NULL AND o.expires_at_ms>NEW.recorded_at_ms)
 OR (SELECT count(*) FROM community_media_obs_reports WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-60000)>=12
 OR (SELECT count(*) FROM community_media_obs_reports WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-86400000)>=600
 OR (SELECT count(*) FROM community_media_obs_reports WHERE recorded_at_ms>=NEW.recorded_at_ms-86400000)>=6000
 THEN RAISE(ABORT,'media_report_grant_or_quota') END;
END;
CREATE TRIGGER IF NOT EXISTS community_media_report_immutable_update BEFORE UPDATE ON community_media_obs_reports BEGIN SELECT RAISE(ABORT,'media_report_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_media_report_immutable_delete BEFORE DELETE ON community_media_obs_reports WHEN EXISTS(SELECT 1 FROM community_media_obs_grants WHERE site_id=OLD.site_id AND version=OLD.obs_version) AND EXISTS(SELECT 1 FROM community_media_obs_transport WHERE site_id=OLD.site_id AND version=OLD.transport_version) BEGIN SELECT RAISE(ABORT,'media_report_immutable'); END;
