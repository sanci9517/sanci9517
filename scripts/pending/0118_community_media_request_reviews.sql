-- Review only: private Creator moderation of exact queued own-media requests.
-- Approve is not playback, public consent, reward or provider mutation.
CREATE TABLE IF NOT EXISTS community_media_request_reviews (
 site_id TEXT NOT NULL,request_id TEXT NOT NULL,
 version INTEGER NOT NULL CHECK(typeof(version)='integer' AND version IN (1,2)),
 state TEXT NOT NULL CHECK(state IN ('approved','rejected','cancelled')),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 review_id TEXT NOT NULL CHECK(length(review_id)=36 AND review_id NOT GLOB '*[^a-f0-9-]*'),
 recorded_at_ms INTEGER NOT NULL CHECK(typeof(recorded_at_ms)='integer' AND recorded_at_ms>=0),
 PRIMARY KEY(site_id,request_id,version),UNIQUE(site_id,review_id),
 FOREIGN KEY(site_id,request_id) REFERENCES community_media_requests(site_id,request_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS community_media_review_site_time ON community_media_request_reviews(site_id,recorded_at_ms DESC);
CREATE INDEX IF NOT EXISTS community_media_review_global_time ON community_media_request_reviews(recorded_at_ms);
CREATE TRIGGER IF NOT EXISTS community_media_review_guard BEFORE INSERT ON community_media_request_reviews BEGIN
 SELECT CASE WHEN NEW.version<>coalesce((SELECT max(v.version) FROM community_media_request_reviews v WHERE v.site_id=NEW.site_id AND v.request_id=NEW.request_id),0)+1 OR NOT EXISTS(SELECT 1 FROM community_media_requests r WHERE r.site_id=NEW.site_id AND r.request_id=NEW.request_id AND r.recorded_at_ms<=NEW.recorded_at_ms)
 OR (NEW.version=1 AND NEW.state NOT IN ('approved','rejected'))
 OR (NEW.version=2 AND (NEW.state<>'cancelled' OR NOT EXISTS(SELECT 1 FROM community_media_request_reviews r WHERE r.site_id=NEW.site_id AND r.request_id=NEW.request_id AND r.version=1 AND r.state='approved' AND r.recorded_at_ms<=NEW.recorded_at_ms)))
 OR (SELECT count(*) FROM community_media_request_reviews WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-60000)>=10
 OR (SELECT count(*) FROM community_media_request_reviews WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-86400000)>=100
 OR (SELECT count(*) FROM community_media_request_reviews WHERE recorded_at_ms>=NEW.recorded_at_ms-86400000)>=2000
 THEN RAISE(ABORT,'media_review_transition') END;
 SELECT CASE WHEN NEW.state='approved' AND NOT EXISTS(SELECT 1 FROM community_media_requests r JOIN community_media_request_catalog c ON c.site_id=r.site_id AND c.asset_id=r.asset_id AND c.version=r.catalog_version JOIN media m ON m.site_id=c.site_id AND m.id=c.asset_id WHERE r.site_id=NEW.site_id AND r.request_id=NEW.request_id AND r.expires_at_ms>NEW.recorded_at_ms AND c.state='bound' AND c.version=(SELECT max(x.version) FROM community_media_request_catalog x WHERE x.site_id=c.site_id AND x.asset_id=c.asset_id) AND m.archived_at IS NULL AND m.source_url='' AND length(trim(m.license))>0 AND length(trim(m.rights_holder))>0 AND m.rights_consent_status IN ('granted','not_required') AND (m.rights_expires_on='' OR date(m.rights_expires_on,'+0 days')=m.rights_expires_on AND m.rights_expires_on>=date(NEW.recorded_at_ms/1000,'unixepoch')) AND m.object_key=c.object_key AND m.mime_type=c.mime_type AND m.size_bytes=c.size_bytes)
 THEN RAISE(ABORT,'media_review_rights') END;
END;
CREATE TRIGGER IF NOT EXISTS community_media_review_immutable_update BEFORE UPDATE ON community_media_request_reviews BEGIN SELECT RAISE(ABORT,'media_review_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_media_review_immutable_delete BEFORE DELETE ON community_media_request_reviews WHEN EXISTS(SELECT 1 FROM community_media_requests WHERE site_id=OLD.site_id AND request_id=OLD.request_id) AND EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id) BEGIN SELECT RAISE(ABORT,'media_review_immutable'); END;
