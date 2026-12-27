-- Review-only explicit public metadata consent for exact selected approved
-- queue items. No viewer identity, media bytes, automatic play or provider.
CREATE TABLE IF NOT EXISTS community_media_queue_public_grants (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 version INTEGER NOT NULL CHECK(typeof(version)='integer' AND version BETWEEN 1 AND 1000),
 state TEXT NOT NULL CHECK(state IN ('visible','revoked')),
 selected_json TEXT NOT NULL CHECK(length(selected_json)<=1200 AND json_valid(selected_json) AND json_type(selected_json)='array' AND json_array_length(selected_json) BETWEEN 1 AND 5),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 actor_session_hash TEXT NOT NULL CHECK(length(actor_session_hash) BETWEEN 1 AND 128),
 actor_origin TEXT NOT NULL CHECK(length(actor_origin) BETWEEN 1 AND 512),
 request_nonce TEXT NOT NULL CHECK(length(request_nonce)=36 AND request_nonce NOT GLOB '*[^a-f0-9-]*'),
 recorded_at_ms INTEGER NOT NULL CHECK(typeof(recorded_at_ms)='integer' AND recorded_at_ms>=0),
 expires_at_ms INTEGER NOT NULL CHECK(typeof(expires_at_ms)='integer' AND expires_at_ms>=0),
 PRIMARY KEY(site_id,version),UNIQUE(site_id,request_nonce)
);
CREATE INDEX IF NOT EXISTS community_media_queue_public_site_time ON community_media_queue_public_grants(site_id,recorded_at_ms DESC);
CREATE INDEX IF NOT EXISTS community_media_queue_public_global_time ON community_media_queue_public_grants(recorded_at_ms);
CREATE TRIGGER IF NOT EXISTS community_media_queue_public_guard BEFORE INSERT ON community_media_queue_public_grants BEGIN
 SELECT CASE WHEN NEW.version<>coalesce((SELECT max(v.version) FROM community_media_queue_public_grants v WHERE v.site_id=NEW.site_id),0)+1 OR NOT EXISTS(SELECT 1 FROM sites WHERE id=NEW.site_id AND status='active')
 OR (SELECT count(*) FROM community_media_queue_public_grants WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-60000)>=10
 OR (SELECT count(*) FROM community_media_queue_public_grants WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-86400000)>=100
 OR (SELECT count(*) FROM community_media_queue_public_grants WHERE recorded_at_ms>=NEW.recorded_at_ms-86400000)>=1000
 THEN RAISE(ABORT,'media_queue_public_revision_or_quota') END;
 SELECT CASE WHEN NEW.state='visible' AND (NEW.expires_at_ms<>NEW.recorded_at_ms+900000 OR EXISTS(SELECT 1 FROM json_each(NEW.selected_json) j WHERE json_type(j.value) IS NOT 'object' OR (SELECT count(*) FROM json_each(j.value))<>3 OR json_type(j.value,'$.requestId') IS NOT 'text' OR length(json_extract(j.value,'$.requestId'))<>36 OR json_type(j.value,'$.catalogVersion') IS NOT 'integer' OR json_type(j.value,'$.version') IS NOT 'integer' OR NOT EXISTS(SELECT 1 FROM community_media_requests r JOIN community_media_request_reviews v ON v.site_id=r.site_id AND v.request_id=r.request_id AND v.version=(SELECT max(x.version) FROM community_media_request_reviews x WHERE x.site_id=v.site_id AND x.request_id=v.request_id) WHERE r.site_id=NEW.site_id AND r.request_id=json_extract(j.value,'$.requestId') AND r.catalog_version=json_extract(j.value,'$.catalogVersion') AND v.state='approved' AND r.expires_at_ms>NEW.recorded_at_ms AND coalesce((SELECT max(p.version) FROM community_media_queue_priorities p WHERE p.site_id=r.site_id AND p.request_id=r.request_id),0)=json_extract(j.value,'$.version'))) OR (SELECT count(DISTINCT json_extract(j.value,'$.requestId')) FROM json_each(NEW.selected_json) j)<>json_array_length(NEW.selected_json))
 OR NEW.state='revoked' AND NOT EXISTS(SELECT 1 FROM community_media_queue_public_grants g WHERE g.site_id=NEW.site_id AND g.version=NEW.version-1 AND g.state='visible' AND g.selected_json=NEW.selected_json AND g.expires_at_ms=NEW.expires_at_ms)
 THEN RAISE(ABORT,'media_queue_public_selection') END;
END;
CREATE TRIGGER IF NOT EXISTS community_media_queue_public_immutable_update BEFORE UPDATE ON community_media_queue_public_grants BEGIN SELECT RAISE(ABORT,'media_queue_public_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_media_queue_public_immutable_delete BEFORE DELETE ON community_media_queue_public_grants WHEN EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id) BEGIN SELECT RAISE(ABORT,'media_queue_public_immutable'); END;
