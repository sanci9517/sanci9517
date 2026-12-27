-- Review only: private selection of explicitly rights-cleared uploaded media.
-- No content fetch, external URLs, request ingestion, playback or publication.
CREATE TABLE IF NOT EXISTS community_media_request_catalog (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 asset_id TEXT NOT NULL CHECK(length(asset_id)=36 AND asset_id NOT GLOB '*[^a-f0-9-]*'),
 version INTEGER NOT NULL CHECK(typeof(version)='integer' AND version BETWEEN 1 AND 100),
 state TEXT NOT NULL CHECK(state IN ('bound','revoked')),
 request_alias TEXT NOT NULL CHECK(length(request_alias) BETWEEN 2 AND 40 AND request_alias NOT GLOB '*[^a-z0-9_-]*' AND substr(request_alias,1,1) GLOB '[a-z0-9]'),
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 80),
 declared_seconds INTEGER NOT NULL CHECK(typeof(declared_seconds)='integer' AND declared_seconds BETWEEN 1 AND 600),
 object_key TEXT NOT NULL,
 object_etag TEXT NOT NULL CHECK(length(object_etag) BETWEEN 1 AND 128),
 mime_type TEXT NOT NULL CHECK(mime_type IN ('audio/mpeg','audio/ogg','audio/wav','video/webm')),
 size_bytes INTEGER NOT NULL CHECK(typeof(size_bytes)='integer' AND size_bytes BETWEEN 1 AND 52428800),
 rights_hash TEXT NOT NULL CHECK(length(rights_hash)=64 AND rights_hash NOT GLOB '*[^a-f0-9]*'),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 request_id TEXT NOT NULL CHECK(length(request_id)=36 AND request_id NOT GLOB '*[^a-f0-9-]*'),
 recorded_at_ms INTEGER NOT NULL CHECK(typeof(recorded_at_ms)='integer' AND recorded_at_ms>=0),
 PRIMARY KEY(site_id,asset_id,version),UNIQUE(site_id,request_id)
);
CREATE INDEX IF NOT EXISTS community_media_request_catalog_site_time ON community_media_request_catalog(site_id,recorded_at_ms DESC);
CREATE INDEX IF NOT EXISTS community_media_request_catalog_global_time ON community_media_request_catalog(recorded_at_ms);
CREATE TRIGGER IF NOT EXISTS community_media_request_catalog_guard BEFORE INSERT ON community_media_request_catalog BEGIN
 SELECT CASE WHEN NEW.version<>coalesce((SELECT max(v.version) FROM community_media_request_catalog v WHERE v.site_id=NEW.site_id AND v.asset_id=NEW.asset_id),0)+1 OR NOT EXISTS(SELECT 1 FROM sites WHERE id=NEW.site_id AND status='active')
 OR (SELECT count(*) FROM community_media_request_catalog WHERE site_id=NEW.site_id)>=1000
 OR (NEW.version=1 AND (SELECT count(*) FROM community_media_request_catalog WHERE site_id=NEW.site_id AND version=1)>=100)
 OR (SELECT count(*) FROM community_media_request_catalog WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-60000)>=5
 OR (SELECT count(*) FROM community_media_request_catalog WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-86400000)>=50
 OR (SELECT count(*) FROM community_media_request_catalog WHERE recorded_at_ms>=NEW.recorded_at_ms-86400000)>=2000
 THEN RAISE(ABORT,'media_catalog_revision_or_quota') END;
 SELECT CASE WHEN NEW.state='bound' AND (
 NOT EXISTS(SELECT 1 FROM media m WHERE m.site_id=NEW.site_id AND m.id=NEW.asset_id AND m.archived_at IS NULL AND m.source_url='' AND length(trim(m.license))>0 AND length(trim(m.rights_holder))>0 AND m.rights_consent_status IN ('granted','not_required') AND (m.rights_expires_on='' OR date(m.rights_expires_on,'+0 days')=m.rights_expires_on AND m.rights_expires_on>=date(NEW.recorded_at_ms/1000,'unixepoch')) AND m.object_key=NEW.object_key AND m.mime_type=NEW.mime_type AND m.size_bytes=NEW.size_bytes)
 OR EXISTS(SELECT 1 FROM community_media_request_catalog c WHERE c.site_id=NEW.site_id AND c.asset_id<>NEW.asset_id AND c.request_alias=NEW.request_alias AND c.state='bound' AND c.version=(SELECT max(x.version) FROM community_media_request_catalog x WHERE x.site_id=c.site_id AND x.asset_id=c.asset_id))
 OR (SELECT count(*) FROM community_media_request_catalog c WHERE c.site_id=NEW.site_id AND c.asset_id<>NEW.asset_id AND c.state='bound' AND c.version=(SELECT max(x.version) FROM community_media_request_catalog x WHERE x.site_id=c.site_id AND x.asset_id=c.asset_id))>=50)
 THEN RAISE(ABORT,'media_catalog_rights_or_alias') END;
 SELECT CASE WHEN NEW.state='revoked' AND NOT EXISTS(SELECT 1 FROM community_media_request_catalog c WHERE c.site_id=NEW.site_id AND c.asset_id=NEW.asset_id AND c.version=NEW.version-1 AND c.state='bound' AND c.request_alias=NEW.request_alias AND c.title=NEW.title AND c.declared_seconds=NEW.declared_seconds AND c.object_key=NEW.object_key AND c.object_etag=NEW.object_etag AND c.mime_type=NEW.mime_type AND c.size_bytes=NEW.size_bytes AND c.rights_hash=NEW.rights_hash)
 THEN RAISE(ABORT,'media_catalog_invalid_revoke') END;
END;
CREATE TRIGGER IF NOT EXISTS community_media_request_catalog_immutable_update BEFORE UPDATE ON community_media_request_catalog BEGIN SELECT RAISE(ABORT,'media_catalog_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_media_request_catalog_immutable_delete BEFORE DELETE ON community_media_request_catalog WHEN EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id) BEGIN SELECT RAISE(ABORT,'media_catalog_immutable'); END;
