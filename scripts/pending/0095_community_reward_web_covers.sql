-- Review-only optional raster cover consent bound to exact public reward
-- revision and publication grant. No generic media publication or R2 writes.
CREATE TABLE IF NOT EXISTS community_reward_web_covers (
 site_id TEXT NOT NULL,reward_id TEXT NOT NULL,reward_revision INTEGER NOT NULL,
 grant_version INTEGER NOT NULL,cover_version INTEGER NOT NULL CHECK(typeof(cover_version)='integer' AND cover_version BETWEEN 1 AND 20),
 state TEXT NOT NULL CHECK(state IN ('bound','revoked')),
 asset_id TEXT NOT NULL CHECK(length(asset_id)=36 AND asset_id NOT GLOB '*[^a-f0-9-]*'),
 object_key TEXT NOT NULL,object_etag TEXT NOT NULL CHECK(length(object_etag) BETWEEN 1 AND 128),mime_type TEXT NOT NULL CHECK(mime_type IN ('image/png','image/jpeg','image/webp','image/avif')),
 size_bytes INTEGER NOT NULL CHECK(typeof(size_bytes)='integer' AND size_bytes BETWEEN 1 AND 5242880),
 rights_hash TEXT NOT NULL CHECK(length(rights_hash)=64 AND rights_hash NOT GLOB '*[^a-f0-9]*'),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 request_id TEXT NOT NULL CHECK(length(request_id)=36 AND request_id NOT GLOB '*[^a-f0-9-]*'),
 created_at_ms INTEGER NOT NULL CHECK(typeof(created_at_ms)='integer' AND created_at_ms>=0),
 PRIMARY KEY(site_id,reward_id,reward_revision,grant_version,cover_version),UNIQUE(site_id,request_id),
 FOREIGN KEY(site_id,reward_id,reward_revision,grant_version) REFERENCES community_reward_web_grants(site_id,reward_id,reward_revision,grant_version) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS community_reward_web_covers_site_time ON community_reward_web_covers(site_id,created_at_ms);
CREATE INDEX IF NOT EXISTS community_reward_web_covers_global_time ON community_reward_web_covers(created_at_ms);
CREATE TRIGGER IF NOT EXISTS community_reward_web_covers_insert_guard BEFORE INSERT ON community_reward_web_covers
WHEN NEW.cover_version<>COALESCE((SELECT max(c.cover_version) FROM community_reward_web_covers c WHERE c.site_id=NEW.site_id AND c.reward_id=NEW.reward_id AND c.reward_revision=NEW.reward_revision AND c.grant_version=NEW.grant_version),0)+1
 OR NOT EXISTS(SELECT 1 FROM sites WHERE id=NEW.site_id AND status='active')
 OR (NEW.state='bound' AND ((SELECT count(*) FROM community_reward_web_covers WHERE site_id=NEW.site_id)>=5000 OR (SELECT count(*) FROM community_reward_web_covers WHERE site_id=NEW.site_id AND created_at_ms>=NEW.created_at_ms/86400000*86400000)>=100 OR (SELECT count(*) FROM community_reward_web_covers WHERE created_at_ms>=NEW.created_at_ms/86400000*86400000)>=5000
 OR NOT EXISTS(SELECT 1 FROM community_reward_web_grants g JOIN chatbot_reward_catalog r ON r.site_id=g.site_id AND r.reward_id=g.reward_id AND r.revision=g.reward_revision AND r.enabled=1
 JOIN media m ON m.site_id=g.site_id AND m.id=NEW.asset_id AND m.archived_at IS NULL
 WHERE g.site_id=NEW.site_id AND g.reward_id=NEW.reward_id AND g.reward_revision=NEW.reward_revision AND g.grant_version=NEW.grant_version AND g.state='visible' AND g.grant_version=(SELECT max(x.grant_version) FROM community_reward_web_grants x WHERE x.site_id=g.site_id AND x.reward_id=g.reward_id AND x.reward_revision=g.reward_revision)
 AND m.object_key=NEW.object_key AND m.mime_type=NEW.mime_type AND m.size_bytes=NEW.size_bytes AND m.rights_consent_status IN ('granted','not_required') AND (m.rights_expires_on='' OR date(m.rights_expires_on,'+0 days')=m.rights_expires_on AND m.rights_expires_on>=date(NEW.created_at_ms/1000,'unixepoch')) AND (m.source_url='' OR length(m.license)>0 AND length(m.rights_holder)>0))))
 OR (NEW.state='revoked' AND NOT EXISTS(SELECT 1 FROM community_reward_web_covers c WHERE c.site_id=NEW.site_id AND c.reward_id=NEW.reward_id AND c.reward_revision=NEW.reward_revision AND c.grant_version=NEW.grant_version AND c.cover_version=NEW.cover_version-1 AND c.state='bound' AND c.asset_id=NEW.asset_id AND c.object_key=NEW.object_key AND c.object_etag=NEW.object_etag AND c.mime_type=NEW.mime_type AND c.size_bytes=NEW.size_bytes AND c.rights_hash=NEW.rights_hash))
BEGIN SELECT RAISE(ABORT,'invalid_reward_web_cover'); END;
CREATE TRIGGER IF NOT EXISTS community_reward_web_covers_immutable BEFORE UPDATE ON community_reward_web_covers
BEGIN SELECT RAISE(ABORT,'immutable_reward_web_cover'); END;
