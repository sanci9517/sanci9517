-- Review only: bounded usage for an exact private same-session media grant.
-- No public playback grant, download from provider, or production mutation.
CREATE TABLE IF NOT EXISTS community_media_playback_usage (
 site_id TEXT NOT NULL,grant_version INTEGER NOT NULL,
 read_nonce TEXT NOT NULL CHECK(length(read_nonce)=36 AND read_nonce NOT GLOB '*[^a-f0-9-]*'),
 actor_context_hash TEXT NOT NULL CHECK(length(actor_context_hash)=64 AND actor_context_hash NOT GLOB '*[^a-f0-9]*'),
 reserved_bytes INTEGER NOT NULL CHECK(typeof(reserved_bytes)='integer' AND reserved_bytes BETWEEN 0 AND 52428800),
 recorded_at_ms INTEGER NOT NULL CHECK(typeof(recorded_at_ms)='integer' AND recorded_at_ms>=0),
 PRIMARY KEY(site_id,read_nonce),
 FOREIGN KEY(site_id,grant_version) REFERENCES community_media_playback_grants(site_id,version) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS community_media_playback_usage_grant ON community_media_playback_usage(site_id,grant_version,recorded_at_ms);
CREATE INDEX IF NOT EXISTS community_media_playback_usage_site ON community_media_playback_usage(site_id,recorded_at_ms);
CREATE INDEX IF NOT EXISTS community_media_playback_usage_global ON community_media_playback_usage(recorded_at_ms);
CREATE TRIGGER IF NOT EXISTS community_media_playback_usage_guard BEFORE INSERT ON community_media_playback_usage BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM community_media_playback_grants g WHERE g.site_id=NEW.site_id AND g.version=NEW.grant_version AND g.state='prepared' AND g.actor_context_hash=NEW.actor_context_hash AND g.expires_at_ms>NEW.recorded_at_ms AND g.recorded_at_ms<=NEW.recorded_at_ms AND g.version=(SELECT max(x.version) FROM community_media_playback_grants x WHERE x.site_id=g.site_id))
 OR (SELECT count(*) FROM community_media_playback_usage WHERE site_id=NEW.site_id AND grant_version=NEW.grant_version)>=120
 OR coalesce((SELECT sum(reserved_bytes) FROM community_media_playback_usage WHERE site_id=NEW.site_id AND grant_version=NEW.grant_version),0)+NEW.reserved_bytes>104857600
 OR (SELECT count(*) FROM community_media_playback_usage WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-86400000)>=500
 OR coalesce((SELECT sum(reserved_bytes) FROM community_media_playback_usage WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-86400000),0)+NEW.reserved_bytes>262144000
 OR (SELECT count(*) FROM community_media_playback_usage WHERE recorded_at_ms>=NEW.recorded_at_ms-86400000)>=5000
 OR coalesce((SELECT sum(reserved_bytes) FROM community_media_playback_usage WHERE recorded_at_ms>=NEW.recorded_at_ms-86400000),0)+NEW.reserved_bytes>2147483648
 THEN RAISE(ABORT,'media_playback_usage_or_grant') END;
END;
CREATE TRIGGER IF NOT EXISTS community_media_playback_usage_immutable BEFORE UPDATE ON community_media_playback_usage BEGIN SELECT RAISE(ABORT,'media_playback_usage_immutable'); END;
