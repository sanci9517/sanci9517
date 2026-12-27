-- Review only. One signed delivery has one immutable bounded clock outcome.
-- The application must supply a verified envelope, current original actor
-- + host + provider key epoch and exact schema fence in the INSERT.
CREATE TABLE IF NOT EXISTS community_subathon_event_receipts (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 event_type TEXT NOT NULL CHECK(event_type IN ('channel.follow','channel.subscribe','channel.subscription.gift','channel.cheer')),
 provider_message_id TEXT NOT NULL CHECK(length(provider_message_id) BETWEEN 1 AND 128 AND provider_message_id NOT GLOB '*[^a-zA-Z0-9_-]*'),
 fingerprint TEXT NOT NULL CHECK(length(fingerprint)=64 AND fingerprint NOT GLOB '*[^a-f0-9]*'),
 grant_version INTEGER NOT NULL CHECK(typeof(grant_version)='integer' AND grant_version BETWEEN 1 AND 1000),
 connection_id TEXT NOT NULL CHECK(length(connection_id) BETWEEN 1 AND 128),
 channel_id TEXT NOT NULL CHECK(length(channel_id) BETWEEN 1 AND 32 AND channel_id NOT GLOB '*[^0-9]*' AND substr(channel_id,1,1)<>'0'),
 channel_generation TEXT NOT NULL CHECK(length(channel_generation)=32 AND channel_generation NOT GLOB '*[^a-f0-9]*'),
 start_version INTEGER NOT NULL CHECK(typeof(start_version)='integer' AND start_version BETWEEN 1 AND 1000000),
 provider_subscription_id TEXT NOT NULL CHECK(length(provider_subscription_id) BETWEEN 1 AND 128 AND provider_subscription_id NOT GLOB '*[^a-zA-Z0-9_-]*'),
 provider_generation TEXT NOT NULL CHECK(length(provider_generation)=36 AND provider_generation NOT GLOB '*[^a-f0-9-]*'),
 provider_key_hash TEXT NOT NULL CHECK(length(provider_key_hash)=64 AND provider_key_hash NOT GLOB '*[^a-f0-9]*'),
 viewer_key TEXT CHECK((event_type='channel.follow' AND viewer_key IS NOT NULL AND length(viewer_key)=64 AND viewer_key NOT GLOB '*[^a-f0-9]*') OR (event_type<>'channel.follow' AND viewer_key IS NULL)),
 followed_at_ms INTEGER CHECK((event_type='channel.follow' AND typeof(followed_at_ms)='integer' AND followed_at_ms BETWEEN 0 AND 9007198644740991) OR (event_type<>'channel.follow' AND followed_at_ms IS NULL)),
 units INTEGER NOT NULL CHECK(typeof(units)='integer' AND ((event_type='channel.follow' AND units=1) OR (event_type='channel.subscribe' AND units BETWEEN 0 AND 1) OR (event_type IN ('channel.subscription.gift','channel.cheer') AND units BETWEEN 1 AND 1000000000))),
 occurred_at_ms INTEGER NOT NULL CHECK(typeof(occurred_at_ms)='integer' AND occurred_at_ms BETWEEN 0 AND 9007198644740991),
 received_at_ms INTEGER NOT NULL CHECK(typeof(received_at_ms)='integer' AND received_at_ms BETWEEN occurred_at_ms AND occurred_at_ms+59999 AND received_at_ms<=9007198644740991),
 expected_clock_version INTEGER NOT NULL CHECK(typeof(expected_clock_version)='integer' AND expected_clock_version BETWEEN start_version AND 999999),
 clock_request_id TEXT NOT NULL CHECK(length(clock_request_id)=36 AND clock_request_id NOT GLOB '*[^a-f0-9-]*'),
 applied_seconds INTEGER NOT NULL CHECK(typeof(applied_seconds)='integer' AND applied_seconds BETWEEN 0 AND 3600),
 PRIMARY KEY(site_id,provider_message_id),UNIQUE(site_id,clock_request_id),
 FOREIGN KEY(site_id,event_type,grant_version) REFERENCES community_subathon_event_grants(site_id,event_type,version) ON DELETE CASCADE,
 FOREIGN KEY(site_id,connection_id,channel_generation,expected_clock_version) REFERENCES community_subathon_clock_events(site_id,connection_id,channel_generation,version) ON DELETE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS community_subathon_event_receipt_follow_once ON community_subathon_event_receipts(site_id,connection_id,channel_generation,start_version,viewer_key) WHERE event_type='channel.follow';
CREATE INDEX IF NOT EXISTS community_subathon_event_receipt_site_time ON community_subathon_event_receipts(site_id,received_at_ms DESC);
CREATE INDEX IF NOT EXISTS community_subathon_event_receipt_global_time ON community_subathon_event_receipts(received_at_ms);
CREATE TRIGGER IF NOT EXISTS community_subathon_event_receipt_guard
BEFORE INSERT ON community_subathon_event_receipts BEGIN
 SELECT CASE WHEN (SELECT count(*) FROM community_subathon_event_receipts WHERE site_id=NEW.site_id)>=5000
 OR (SELECT count(*) FROM community_subathon_event_receipts WHERE site_id=NEW.site_id AND received_at_ms>=NEW.received_at_ms-60000)>=30
 OR (SELECT count(*) FROM community_subathon_event_receipts WHERE site_id=NEW.site_id AND received_at_ms>=NEW.received_at_ms-86400000)>=300
 OR (SELECT count(*) FROM community_subathon_event_receipts WHERE received_at_ms>=NEW.received_at_ms-86400000)>=5000
 THEN RAISE(ABORT,'subathon_event_receipt_quota') END;
 SELECT CASE WHEN NOT EXISTS(
  SELECT 1 FROM community_subathon_event_grants g JOIN sites s ON s.id=g.site_id AND s.status='active'
  JOIN site_twitch_connections c ON c.site_id=g.site_id AND c.id=g.connection_id AND c.broadcaster_id=g.channel_id
  JOIN twitch_managed_channel_generations k ON k.site_id=c.site_id AND k.connection_id=c.id AND k.generation=g.channel_generation
  JOIN community_subathon_clock_events p ON p.site_id=g.site_id AND p.connection_id=g.connection_id AND p.channel_generation=g.channel_generation AND p.channel_id=g.channel_id
  WHERE g.site_id=NEW.site_id AND g.event_type=NEW.event_type AND g.version=NEW.grant_version AND g.state='prepared'
   AND g.version=(SELECT max(x.version) FROM community_subathon_event_grants x WHERE x.site_id=g.site_id AND x.event_type=g.event_type)
   AND g.connection_id=NEW.connection_id AND g.channel_id=NEW.channel_id AND g.channel_generation=NEW.channel_generation AND g.start_version=NEW.start_version
   AND g.provider_subscription_id=NEW.provider_subscription_id AND g.provider_generation=NEW.provider_generation AND g.provider_key_hash=NEW.provider_key_hash
   AND g.recorded_at_ms<=NEW.occurred_at_ms AND g.expires_at_ms>NEW.received_at_ms
   AND (NEW.event_type<>'channel.follow' OR (NEW.followed_at_ms BETWEEN g.recorded_at_ms AND NEW.occurred_at_ms AND NEW.received_at_ms-NEW.followed_at_ms<60000))
   AND p.version=NEW.expected_clock_version
   AND p.version=(SELECT max(v.version) FROM community_subathon_clock_events v WHERE v.site_id=g.site_id AND v.connection_id=g.connection_id AND v.channel_generation=g.channel_generation)
   AND p.recorded_at_ms<=NEW.received_at_ms
   AND g.start_version=(SELECT max(v.version) FROM community_subathon_clock_events v WHERE v.site_id=g.site_id AND v.connection_id=g.connection_id AND v.channel_generation=g.channel_generation AND v.action='start')
   AND c.status='connected' AND c.refresh_lock_token IS NULL AND length(c.access_token_ciphertext)>0 AND length(c.access_token_iv)>0 AND CAST(strftime('%s',c.access_token_expires_at) AS INTEGER)>NEW.received_at_ms/1000
   AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(c.scopes_json) THEN c.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot')
   AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(c.scopes_json) THEN c.scopes_json ELSE '[]' END) WHERE type='text' AND value=CASE NEW.event_type WHEN 'channel.follow' THEN 'moderator:read:followers' WHEN 'channel.cheer' THEN 'bits:read' ELSE 'channel:read:subscriptions' END)
   AND EXISTS(SELECT 1 FROM site_memberships m JOIN users u ON u.id=m.user_id AND u.is_active=1 JOIN sessions se ON se.user_id=u.id WHERE m.site_id=g.site_id AND m.user_id=g.actor_id AND m.role='admin' AND m.status='active' AND se.token_hash=g.actor_session_hash AND julianday(se.expires_at)>julianday(NEW.received_at_ms/1000.0,'unixepoch'))
   AND EXISTS(SELECT 1 FROM (
    SELECT site_id,event_type,provider_subscription_id,connection_id,broadcaster_id,callback,generation,status,enabled_at FROM chatbot_provider_event_subscriptions
    UNION ALL SELECT site_id,event_type,provider_subscription_id,connection_id,broadcaster_id,callback,generation,status,enabled_at FROM chatbot_provider_aggregate_subscriptions
   ) x WHERE x.site_id=g.site_id AND x.event_type=g.event_type AND x.provider_subscription_id=g.provider_subscription_id AND x.connection_id=g.connection_id AND x.broadcaster_id=g.channel_id AND x.callback=g.provider_callback AND x.generation=g.provider_generation AND x.status='enabled' AND x.enabled_at IS NOT NULL AND x.enabled_at<=NEW.occurred_at_ms)
   -- Paused, ended or elapsed clocks don't revive. A notification from
   -- before the latest start/resume cannot gain time after a pause.
   AND NEW.applied_seconds=CASE WHEN p.state='running' AND p.deadline_ms>NEW.received_at_ms AND NEW.occurred_at_ms>=(SELECT max(v.recorded_at_ms) FROM community_subathon_clock_events v WHERE v.site_id=g.site_id AND v.connection_id=g.connection_id AND v.channel_generation=g.channel_generation AND v.version>=g.start_version AND v.action IN ('start','pause','resume'))
    THEN min(3600,(p.cap_ms-p.allocated_ms)/1000,g.rate_seconds*min(3600,CASE WHEN NEW.event_type='channel.cheer' THEN NEW.units/100 ELSE NEW.units END)) ELSE 0 END
 ) THEN RAISE(ABORT,'subathon_event_receipt_context') END;
END;
CREATE TRIGGER IF NOT EXISTS community_subathon_event_receipt_clock
AFTER INSERT ON community_subathon_event_receipts WHEN NEW.applied_seconds>0 BEGIN
 INSERT INTO community_subathon_clock_events(site_id,connection_id,channel_id,channel_generation,request_id,actor_id,version,action,delta_ms,state,cap_ms,allocated_ms,remaining_ms,recorded_at_ms,deadline_ms)
 SELECT p.site_id,p.connection_id,p.channel_id,p.channel_generation,NEW.clock_request_id,g.actor_id,p.version+1,'adjust',NEW.applied_seconds*1000,'running',p.cap_ms,p.allocated_ms+NEW.applied_seconds*1000,p.deadline_ms-NEW.received_at_ms+NEW.applied_seconds*1000,NEW.received_at_ms,p.deadline_ms+NEW.applied_seconds*1000
 FROM community_subathon_clock_events p JOIN community_subathon_event_grants g ON g.site_id=p.site_id AND g.connection_id=p.connection_id AND g.channel_generation=p.channel_generation
 WHERE p.site_id=NEW.site_id AND p.connection_id=NEW.connection_id AND p.channel_generation=NEW.channel_generation AND p.version=NEW.expected_clock_version AND g.event_type=NEW.event_type AND g.version=NEW.grant_version;
 SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'subathon_event_receipt_clock_missing') END;
END;
CREATE TRIGGER IF NOT EXISTS community_subathon_event_receipt_immutable_update BEFORE UPDATE ON community_subathon_event_receipts BEGIN SELECT RAISE(ABORT,'subathon_event_receipt_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_subathon_event_receipt_immutable_delete BEFORE DELETE ON community_subathon_event_receipts WHEN EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id) BEGIN SELECT RAISE(ABORT,'subathon_event_receipt_immutable'); END;
