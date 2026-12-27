-- Review only. Isolated run-specific event time rule consent, not a provider
-- subscription, event receipt, permission to send/pay, or clock mutation.
CREATE TABLE IF NOT EXISTS community_subathon_event_grants (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 event_type TEXT NOT NULL CHECK(event_type IN ('channel.follow','channel.subscribe','channel.subscription.gift','channel.cheer')),
 version INTEGER NOT NULL CHECK(typeof(version)='integer' AND version BETWEEN 1 AND 1000),
 state TEXT NOT NULL CHECK(state IN ('prepared','revoked')),
 connection_id TEXT NOT NULL CHECK(length(connection_id) BETWEEN 1 AND 128),
 channel_id TEXT NOT NULL CHECK(length(channel_id) BETWEEN 1 AND 32 AND channel_id NOT GLOB '*[^0-9]*' AND substr(channel_id,1,1)<>'0'),
 channel_generation TEXT NOT NULL CHECK(length(channel_generation)=32 AND channel_generation NOT GLOB '*[^a-f0-9]*'),
 start_version INTEGER NOT NULL CHECK(typeof(start_version)='integer' AND start_version BETWEEN 1 AND 1000000),
 provider_subscription_id TEXT NOT NULL CHECK(length(provider_subscription_id) BETWEEN 1 AND 128 AND provider_subscription_id NOT GLOB '*[^a-zA-Z0-9_-]*'),
 provider_generation TEXT NOT NULL CHECK(length(provider_generation)=36 AND provider_generation NOT GLOB '*[^a-f0-9-]*'),
 provider_callback TEXT NOT NULL CHECK(length(provider_callback) BETWEEN 9 AND 2048),
 provider_key_hash TEXT NOT NULL CHECK(length(provider_key_hash)=64 AND provider_key_hash NOT GLOB '*[^a-f0-9]*'),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 actor_session_hash TEXT NOT NULL CHECK(length(actor_session_hash) BETWEEN 1 AND 128),
 actor_origin TEXT NOT NULL CHECK(length(actor_origin) BETWEEN 9 AND 300),
 request_id TEXT NOT NULL CHECK(length(request_id)=36 AND request_id NOT GLOB '*[^a-f0-9-]*'),
 rate_seconds INTEGER NOT NULL CHECK(typeof(rate_seconds)='integer' AND rate_seconds BETWEEN 1 AND CASE event_type WHEN 'channel.follow' THEN 300 WHEN 'channel.cheer' THEN 600 ELSE 3600 END),
 recorded_at_ms INTEGER NOT NULL CHECK(typeof(recorded_at_ms)='integer' AND recorded_at_ms BETWEEN 0 AND 9007198649940991),
 expires_at_ms INTEGER NOT NULL CHECK(typeof(expires_at_ms)='integer' AND expires_at_ms BETWEEN 0 AND 9007198649940991),
 PRIMARY KEY(site_id,event_type,version),UNIQUE(site_id,request_id),
 FOREIGN KEY(site_id,connection_id,channel_generation,start_version) REFERENCES community_subathon_clock_events(site_id,connection_id,channel_generation,version) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS community_subathon_event_grant_site_time ON community_subathon_event_grants(site_id,recorded_at_ms DESC);
CREATE INDEX IF NOT EXISTS community_subathon_event_grant_global_time ON community_subathon_event_grants(recorded_at_ms);
CREATE TRIGGER IF NOT EXISTS community_subathon_event_grant_guard
BEFORE INSERT ON community_subathon_event_grants BEGIN
 SELECT CASE WHEN NEW.version<>coalesce((SELECT max(v.version) FROM community_subathon_event_grants v WHERE v.site_id=NEW.site_id AND v.event_type=NEW.event_type),0)+1 OR NOT EXISTS(SELECT 1 FROM sites WHERE id=NEW.site_id AND status='active')
 OR (SELECT count(*) FROM community_subathon_event_grants WHERE site_id=NEW.site_id)>=1000
 OR (SELECT count(*) FROM community_subathon_event_grants WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-60000)>=5
 OR (SELECT count(*) FROM community_subathon_event_grants WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-86400000)>=50
 OR (SELECT count(*) FROM community_subathon_event_grants WHERE recorded_at_ms>=NEW.recorded_at_ms-86400000)>=1000
 THEN RAISE(ABORT,'subathon_event_grant_revision_or_quota') END;
 SELECT CASE WHEN NEW.state='prepared' AND (
 NEW.expires_at_ms<=NEW.recorded_at_ms OR NEW.expires_at_ms>NEW.recorded_at_ms+86400000 OR
 -- Root rotation cannot reset the follow-per-viewer digest within the same
 -- physical run, even after revocation/re-consent. Start a new clock.
 EXISTS(SELECT 1 FROM community_subathon_event_grants v WHERE v.site_id=NEW.site_id AND v.event_type=NEW.event_type AND v.connection_id=NEW.connection_id AND v.channel_generation=NEW.channel_generation AND v.start_version=NEW.start_version AND v.provider_key_hash<>NEW.provider_key_hash) OR
 NOT EXISTS(SELECT 1 FROM site_twitch_connections c JOIN twitch_managed_channel_generations k ON k.site_id=c.site_id AND k.connection_id=c.id
 WHERE c.site_id=NEW.site_id AND c.id=NEW.connection_id AND c.broadcaster_id=NEW.channel_id AND k.generation=NEW.channel_generation AND c.status='connected' AND c.refresh_lock_token IS NULL AND length(c.access_token_ciphertext)>0 AND length(c.access_token_iv)>0 AND CAST(strftime('%s',c.access_token_expires_at) AS INTEGER)>NEW.recorded_at_ms/1000
 AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(c.scopes_json) THEN c.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot')
 AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(c.scopes_json) THEN c.scopes_json ELSE '[]' END) WHERE type='text' AND value=CASE NEW.event_type WHEN 'channel.follow' THEN 'moderator:read:followers' WHEN 'channel.cheer' THEN 'bits:read' ELSE 'channel:read:subscriptions' END)) OR
 NOT EXISTS(SELECT 1 FROM (
  SELECT site_id,event_type,provider_subscription_id,connection_id,broadcaster_id,callback,generation,status,enabled_at FROM chatbot_provider_event_subscriptions
  UNION ALL SELECT site_id,event_type,provider_subscription_id,connection_id,broadcaster_id,callback,generation,status,enabled_at FROM chatbot_provider_aggregate_subscriptions
 ) p WHERE p.site_id=NEW.site_id AND p.event_type=NEW.event_type AND p.provider_subscription_id=NEW.provider_subscription_id AND p.connection_id=NEW.connection_id AND p.broadcaster_id=NEW.channel_id AND p.callback=NEW.provider_callback AND p.generation=NEW.provider_generation AND p.status='enabled' AND p.enabled_at IS NOT NULL AND p.enabled_at<=NEW.recorded_at_ms) OR
 NOT EXISTS(SELECT 1 FROM community_subathon_clock_events e WHERE e.site_id=NEW.site_id AND e.connection_id=NEW.connection_id AND e.channel_generation=NEW.channel_generation AND e.channel_id=NEW.channel_id AND e.version=NEW.start_version AND e.action='start' AND e.recorded_at_ms<=NEW.recorded_at_ms AND e.version=(SELECT max(x.version) FROM community_subathon_clock_events x WHERE x.site_id=e.site_id AND x.connection_id=e.connection_id AND x.channel_generation=e.channel_generation AND x.action='start') AND EXISTS(SELECT 1 FROM community_subathon_clock_events p WHERE p.site_id=e.site_id AND p.connection_id=e.connection_id AND p.channel_generation=e.channel_generation AND p.channel_id=e.channel_id AND p.version=(SELECT max(z.version) FROM community_subathon_clock_events z WHERE z.site_id=e.site_id AND z.connection_id=e.connection_id AND z.channel_generation=e.channel_generation) AND p.recorded_at_ms<=NEW.recorded_at_ms AND (p.state='paused' OR (p.state='running' AND p.deadline_ms>NEW.recorded_at_ms))))
 ) THEN RAISE(ABORT,'subathon_event_grant_scope_or_run') END;
 SELECT CASE WHEN NEW.state='revoked' AND NOT EXISTS(SELECT 1 FROM community_subathon_event_grants v WHERE v.site_id=NEW.site_id AND v.event_type=NEW.event_type AND v.version=NEW.version-1 AND v.state='prepared' AND v.connection_id=NEW.connection_id AND v.channel_id=NEW.channel_id AND v.channel_generation=NEW.channel_generation AND v.start_version=NEW.start_version AND v.provider_subscription_id=NEW.provider_subscription_id AND v.provider_generation=NEW.provider_generation AND v.provider_callback=NEW.provider_callback AND v.provider_key_hash=NEW.provider_key_hash AND v.rate_seconds=NEW.rate_seconds AND v.expires_at_ms=NEW.expires_at_ms AND NEW.recorded_at_ms>=v.recorded_at_ms)
 THEN RAISE(ABORT,'subathon_event_grant_invalid_revoke') END;
END;
CREATE TRIGGER IF NOT EXISTS community_subathon_event_grant_immutable_update BEFORE UPDATE ON community_subathon_event_grants BEGIN SELECT RAISE(ABORT,'subathon_event_grant_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_subathon_event_grant_immutable_delete BEFORE DELETE ON community_subathon_event_grants WHEN EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id) BEGIN SELECT RAISE(ABORT,'subathon_event_grant_immutable'); END;
