-- Review only: private exact creator playback preparation for an approved,
-- rights-cleared owned upload. Preparing does not read or play media.
CREATE TABLE IF NOT EXISTS community_media_playback_grants (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 version INTEGER NOT NULL CHECK(typeof(version)='integer' AND version BETWEEN 1 AND 1000),
 state TEXT NOT NULL CHECK(state IN ('prepared','revoked')),
 request_id TEXT NOT NULL,review_version INTEGER NOT NULL CHECK(review_version=1),
 asset_id TEXT NOT NULL,catalog_version INTEGER NOT NULL CHECK(catalog_version BETWEEN 1 AND 100),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 actor_context_hash TEXT NOT NULL CHECK(length(actor_context_hash)=64 AND actor_context_hash NOT GLOB '*[^a-f0-9]*'),
 request_nonce TEXT NOT NULL CHECK(length(request_nonce)=36 AND request_nonce NOT GLOB '*[^a-f0-9-]*'),
 object_key TEXT NOT NULL,object_etag TEXT NOT NULL CHECK(length(object_etag) BETWEEN 1 AND 128),
 mime_type TEXT NOT NULL CHECK(mime_type IN ('audio/mpeg','audio/ogg','audio/wav','video/webm')),
 size_bytes INTEGER NOT NULL CHECK(typeof(size_bytes)='integer' AND size_bytes BETWEEN 1 AND 52428800),
 rights_hash TEXT NOT NULL CHECK(length(rights_hash)=64 AND rights_hash NOT GLOB '*[^a-f0-9]*'),
 recorded_at_ms INTEGER NOT NULL CHECK(typeof(recorded_at_ms)='integer' AND recorded_at_ms>=0),
 expires_at_ms INTEGER NOT NULL CHECK(typeof(expires_at_ms)='integer' AND expires_at_ms>=0),
 PRIMARY KEY(site_id,version),UNIQUE(site_id,request_nonce),
 FOREIGN KEY(site_id,request_id,review_version) REFERENCES community_media_request_reviews(site_id,request_id,version) ON DELETE CASCADE,
 FOREIGN KEY(site_id,asset_id,catalog_version) REFERENCES community_media_request_catalog(site_id,asset_id,version) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS community_media_playback_site_time ON community_media_playback_grants(site_id,recorded_at_ms DESC);
CREATE INDEX IF NOT EXISTS community_media_playback_global_time ON community_media_playback_grants(recorded_at_ms);
CREATE TRIGGER IF NOT EXISTS community_media_playback_guard BEFORE INSERT ON community_media_playback_grants BEGIN
 SELECT CASE WHEN NEW.version<>coalesce((SELECT max(v.version) FROM community_media_playback_grants v WHERE v.site_id=NEW.site_id),0)+1 OR NOT EXISTS(SELECT 1 FROM sites WHERE id=NEW.site_id AND status='active')
 OR (SELECT count(*) FROM community_media_playback_grants WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-60000)>=5
 OR (SELECT count(*) FROM community_media_playback_grants WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-86400000)>=50
 OR (SELECT count(*) FROM community_media_playback_grants WHERE recorded_at_ms>=NEW.recorded_at_ms-86400000)>=1000
 THEN RAISE(ABORT,'media_playback_revision_or_quota') END;
 SELECT CASE WHEN NEW.state='prepared' AND (NEW.expires_at_ms<=NEW.recorded_at_ms OR NEW.expires_at_ms>NEW.recorded_at_ms+600000
 OR EXISTS(SELECT 1 FROM community_media_playback_grants g WHERE g.site_id=NEW.site_id AND g.version=NEW.version-1 AND g.state='prepared' AND g.expires_at_ms>NEW.recorded_at_ms)
 OR NOT EXISTS(SELECT 1 FROM community_media_requests r JOIN community_media_request_reviews v ON v.site_id=r.site_id AND v.request_id=r.request_id AND v.version=NEW.review_version AND v.state='approved' JOIN community_media_request_catalog c ON c.site_id=r.site_id AND c.asset_id=r.asset_id AND c.version=r.catalog_version JOIN media m ON m.site_id=c.site_id AND m.id=c.asset_id WHERE r.site_id=NEW.site_id AND r.request_id=NEW.request_id AND r.asset_id=NEW.asset_id AND r.catalog_version=NEW.catalog_version AND r.expires_at_ms>=NEW.expires_at_ms AND v.version=(SELECT max(x.version) FROM community_media_request_reviews x WHERE x.site_id=r.site_id AND x.request_id=r.request_id) AND c.state='bound' AND c.version=(SELECT max(x.version) FROM community_media_request_catalog x WHERE x.site_id=c.site_id AND x.asset_id=c.asset_id) AND c.object_key=NEW.object_key AND c.object_etag=NEW.object_etag AND c.mime_type=NEW.mime_type AND c.size_bytes=NEW.size_bytes AND c.rights_hash=NEW.rights_hash AND m.archived_at IS NULL AND m.source_url='' AND length(trim(m.license))>0 AND length(trim(m.rights_holder))>0 AND m.rights_consent_status IN ('granted','not_required') AND (m.rights_expires_on='' OR date(m.rights_expires_on,'+0 days')=m.rights_expires_on AND m.rights_expires_on>=date(NEW.recorded_at_ms/1000,'unixepoch')) AND m.object_key=c.object_key AND m.mime_type=c.mime_type AND m.size_bytes=c.size_bytes))
 THEN RAISE(ABORT,'media_playback_approval_or_rights') END;
 SELECT CASE WHEN NEW.state='revoked' AND NOT EXISTS(SELECT 1 FROM community_media_playback_grants v WHERE v.site_id=NEW.site_id AND v.version=NEW.version-1 AND v.state='prepared' AND v.request_id=NEW.request_id AND v.review_version=NEW.review_version AND v.asset_id=NEW.asset_id AND v.catalog_version=NEW.catalog_version AND v.object_key=NEW.object_key AND v.object_etag=NEW.object_etag AND v.mime_type=NEW.mime_type AND v.size_bytes=NEW.size_bytes AND v.rights_hash=NEW.rights_hash AND v.expires_at_ms=NEW.expires_at_ms)
 THEN RAISE(ABORT,'media_playback_invalid_revoke') END;
END;
CREATE TRIGGER IF NOT EXISTS community_media_playback_immutable_update BEFORE UPDATE ON community_media_playback_grants BEGIN SELECT RAISE(ABORT,'media_playback_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_media_playback_immutable_delete BEFORE DELETE ON community_media_playback_grants WHEN EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id) AND EXISTS(SELECT 1 FROM community_media_request_reviews WHERE site_id=OLD.site_id AND request_id=OLD.request_id AND version=OLD.review_version) BEGIN SELECT RAISE(ABORT,'media_playback_immutable'); END;
