-- Review-only private Creator queue ordering. Priority is not currency,
-- playback, acknowledgement, publication, or provider action.
CREATE TABLE IF NOT EXISTS community_media_queue_priorities (
 site_id TEXT NOT NULL,request_id TEXT NOT NULL,
 version INTEGER NOT NULL CHECK(typeof(version)='integer' AND version BETWEEN 1 AND 100),
 priority INTEGER NOT NULL CHECK(typeof(priority)='integer' AND priority BETWEEN -10 AND 10),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 request_nonce TEXT NOT NULL CHECK(length(request_nonce)=36 AND request_nonce NOT GLOB '*[^a-f0-9-]*'),
 recorded_at_ms INTEGER NOT NULL CHECK(typeof(recorded_at_ms)='integer' AND recorded_at_ms>=0),
 PRIMARY KEY(site_id,request_id,version),UNIQUE(site_id,request_nonce),
 FOREIGN KEY(site_id,request_id) REFERENCES community_media_requests(site_id,request_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS community_media_priority_site_time ON community_media_queue_priorities(site_id,recorded_at_ms DESC);
CREATE INDEX IF NOT EXISTS community_media_priority_global_time ON community_media_queue_priorities(recorded_at_ms);
CREATE TRIGGER IF NOT EXISTS community_media_priority_guard BEFORE INSERT ON community_media_queue_priorities BEGIN
 SELECT CASE WHEN NEW.version<>coalesce((SELECT max(v.version) FROM community_media_queue_priorities v WHERE v.site_id=NEW.site_id AND v.request_id=NEW.request_id),0)+1
 OR NEW.priority=coalesce((SELECT v.priority FROM community_media_queue_priorities v WHERE v.site_id=NEW.site_id AND v.request_id=NEW.request_id ORDER BY v.version DESC LIMIT 1),0)
 OR NOT EXISTS(SELECT 1 FROM community_media_requests r JOIN sites s ON s.id=r.site_id JOIN community_media_request_reviews v ON v.site_id=r.site_id AND v.request_id=r.request_id AND v.version=(SELECT max(x.version) FROM community_media_request_reviews x WHERE x.site_id=v.site_id AND x.request_id=v.request_id) WHERE r.site_id=NEW.site_id AND r.request_id=NEW.request_id AND s.status='active' AND v.state='approved' AND v.version=1 AND r.expires_at_ms>NEW.recorded_at_ms AND r.recorded_at_ms<=NEW.recorded_at_ms)
 OR (SELECT count(*) FROM community_media_queue_priorities WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-60000)>=20
 OR (SELECT count(*) FROM community_media_queue_priorities WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-86400000)>=200
 OR (SELECT count(*) FROM community_media_queue_priorities WHERE recorded_at_ms>=NEW.recorded_at_ms-86400000)>=2000
 THEN RAISE(ABORT,'media_priority_revision_or_quota') END;
END;
CREATE TRIGGER IF NOT EXISTS community_media_priority_immutable_update BEFORE UPDATE ON community_media_queue_priorities BEGIN SELECT RAISE(ABORT,'media_priority_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_media_priority_immutable_delete BEFORE DELETE ON community_media_queue_priorities WHEN EXISTS(SELECT 1 FROM community_media_requests WHERE site_id=OLD.site_id AND request_id=OLD.request_id) BEGIN SELECT RAISE(ABORT,'media_priority_immutable'); END;
