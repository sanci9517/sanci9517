-- Review only. Explicit capability grant for one exact manual clock run.
-- The existing OBS token is never created, rotated or exposed by this table.
CREATE TABLE IF NOT EXISTS community_subathon_obs_grants (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 version INTEGER NOT NULL CHECK(typeof(version)='integer' AND version BETWEEN 1 AND 1000),
 state TEXT NOT NULL CHECK(state IN ('prepared','revoked')),
 connection_id TEXT NOT NULL CHECK(length(connection_id) BETWEEN 1 AND 128),
 channel_id TEXT NOT NULL CHECK(length(channel_id) BETWEEN 1 AND 32 AND channel_id NOT GLOB '*[^0-9]*' AND substr(channel_id,1,1)<>'0'),
 channel_generation TEXT NOT NULL CHECK(length(channel_generation)=32 AND channel_generation NOT GLOB '*[^a-f0-9]*'),
 start_version INTEGER NOT NULL CHECK(typeof(start_version)='integer' AND start_version BETWEEN 1 AND 1000000),
 token_hash TEXT NOT NULL CHECK(length(token_hash)=64 AND token_hash NOT GLOB '*[^a-f0-9]*'),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 actor_session_hash TEXT NOT NULL CHECK(length(actor_session_hash) BETWEEN 1 AND 128),
 actor_origin TEXT NOT NULL CHECK(length(actor_origin) BETWEEN 9 AND 300),
 request_id TEXT NOT NULL CHECK(length(request_id)=36 AND request_id NOT GLOB '*[^a-f0-9-]*'),
 recorded_at_ms INTEGER NOT NULL CHECK(typeof(recorded_at_ms)='integer' AND recorded_at_ms BETWEEN 0 AND 9007198644740991),
 expires_at_ms INTEGER NOT NULL CHECK(typeof(expires_at_ms)='integer' AND expires_at_ms BETWEEN 0 AND 9007198644740991),
 PRIMARY KEY(site_id,version),UNIQUE(site_id,request_id),
 FOREIGN KEY(site_id,connection_id,channel_generation,start_version) REFERENCES community_subathon_clock_events(site_id,connection_id,channel_generation,version) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS community_subathon_obs_site_time ON community_subathon_obs_grants(site_id,recorded_at_ms DESC);
CREATE INDEX IF NOT EXISTS community_subathon_obs_global_time ON community_subathon_obs_grants(recorded_at_ms);
CREATE TRIGGER IF NOT EXISTS community_subathon_obs_guard BEFORE INSERT ON community_subathon_obs_grants BEGIN
 SELECT CASE WHEN NEW.version<>coalesce((SELECT max(v.version) FROM community_subathon_obs_grants v WHERE v.site_id=NEW.site_id),0)+1 OR NOT EXISTS(SELECT 1 FROM sites WHERE id=NEW.site_id AND status='active')
 OR (SELECT count(*) FROM community_subathon_obs_grants WHERE site_id=NEW.site_id)>=1000
 OR (SELECT count(*) FROM community_subathon_obs_grants WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-60000)>=5
 OR (SELECT count(*) FROM community_subathon_obs_grants WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-86400000)>=50
 OR (SELECT count(*) FROM community_subathon_obs_grants WHERE recorded_at_ms>=NEW.recorded_at_ms-86400000)>=1000
 THEN RAISE(ABORT,'subathon_obs_revision_or_quota') END;
 SELECT CASE WHEN NEW.state='prepared' AND (NEW.expires_at_ms<=NEW.recorded_at_ms OR NEW.expires_at_ms>NEW.recorded_at_ms+600000 OR
 NOT EXISTS(SELECT 1 FROM chatbot_overlay_tokens t WHERE t.site_id=NEW.site_id AND t.overlay_id='main' AND t.token_hash=NEW.token_hash AND t.enabled=1 AND t.revoked_at_ms IS NULL AND t.expires_at_ms>=NEW.expires_at_ms) OR
 NOT EXISTS(SELECT 1 FROM site_twitch_connections t JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id WHERE t.site_id=NEW.site_id AND t.id=NEW.connection_id AND t.broadcaster_id=NEW.channel_id AND g.generation=NEW.channel_generation AND t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>NEW.recorded_at_ms/1000 AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot')) OR
 NOT EXISTS(SELECT 1 FROM community_subathon_clock_events e WHERE e.site_id=NEW.site_id AND e.connection_id=NEW.connection_id AND e.channel_generation=NEW.channel_generation AND e.channel_id=NEW.channel_id AND e.version=NEW.start_version AND e.action='start' AND e.recorded_at_ms<=NEW.recorded_at_ms AND e.version=(SELECT max(x.version) FROM community_subathon_clock_events x WHERE x.site_id=e.site_id AND x.connection_id=e.connection_id AND x.channel_generation=e.channel_generation AND x.action='start') AND EXISTS(SELECT 1 FROM community_subathon_clock_events p WHERE p.site_id=e.site_id AND p.connection_id=e.connection_id AND p.channel_generation=e.channel_generation AND p.channel_id=e.channel_id AND p.version=(SELECT max(z.version) FROM community_subathon_clock_events z WHERE z.site_id=e.site_id AND z.connection_id=e.connection_id AND z.channel_generation=e.channel_generation) AND p.recorded_at_ms<=NEW.recorded_at_ms AND (p.state='paused' OR (p.state='running' AND p.deadline_ms>NEW.recorded_at_ms)))))
 THEN RAISE(ABORT,'subathon_obs_clock_or_token') END;
 SELECT CASE WHEN NEW.state='revoked' AND NOT EXISTS(SELECT 1 FROM community_subathon_obs_grants v WHERE v.site_id=NEW.site_id AND v.version=NEW.version-1 AND v.state='prepared' AND v.connection_id=NEW.connection_id AND v.channel_id=NEW.channel_id AND v.channel_generation=NEW.channel_generation AND v.start_version=NEW.start_version AND v.token_hash=NEW.token_hash AND v.expires_at_ms=NEW.expires_at_ms AND NEW.recorded_at_ms>=v.recorded_at_ms)
 THEN RAISE(ABORT,'subathon_obs_invalid_revoke') END;
END;
CREATE TRIGGER IF NOT EXISTS community_subathon_obs_immutable_update BEFORE UPDATE ON community_subathon_obs_grants BEGIN SELECT RAISE(ABORT,'subathon_obs_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_subathon_obs_immutable_delete BEFORE DELETE ON community_subathon_obs_grants WHEN EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id) BEGIN SELECT RAISE(ABORT,'subathon_obs_immutable'); END;
