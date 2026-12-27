-- Review only. Private manual clock audit, no provider event, pay, reward, overlay or public grant.
CREATE TABLE IF NOT EXISTS community_subathon_clock_events (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 connection_id TEXT NOT NULL CHECK(length(connection_id) BETWEEN 1 AND 128),
 channel_id TEXT NOT NULL CHECK(length(channel_id) BETWEEN 1 AND 32 AND channel_id NOT GLOB '*[^0-9]*' AND substr(channel_id,1,1)<>'0'),
 channel_generation TEXT NOT NULL CHECK(length(channel_generation)=32 AND channel_generation NOT GLOB '*[^a-f0-9]*'),
 request_id TEXT NOT NULL CHECK(length(request_id)=36 AND request_id NOT GLOB '*[^a-f0-9-]*'),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 version INTEGER NOT NULL CHECK(typeof(version)='integer' AND version BETWEEN 1 AND 1000000),
 action TEXT NOT NULL CHECK(action IN ('start','pause','resume','adjust','end')),
 delta_ms INTEGER CHECK((action='adjust' AND typeof(delta_ms)='integer' AND delta_ms BETWEEN -3600000 AND 3600000 AND delta_ms<>0 AND delta_ms%1000=0) OR (action<>'adjust' AND delta_ms IS NULL)),
 state TEXT NOT NULL CHECK(state IN ('running','paused','ended')),
 cap_ms INTEGER NOT NULL CHECK(typeof(cap_ms)='integer' AND cap_ms BETWEEN 60000 AND 604800000 AND cap_ms%1000=0),
 allocated_ms INTEGER NOT NULL CHECK(typeof(allocated_ms)='integer' AND allocated_ms BETWEEN 60000 AND cap_ms AND allocated_ms%1000=0),
 remaining_ms INTEGER NOT NULL CHECK(typeof(remaining_ms)='integer' AND remaining_ms BETWEEN 0 AND allocated_ms),
 recorded_at_ms INTEGER NOT NULL CHECK(typeof(recorded_at_ms)='integer' AND recorded_at_ms BETWEEN 0 AND 9007198649940991),
 deadline_ms INTEGER CHECK((state='running' AND remaining_ms>0 AND typeof(deadline_ms)='integer' AND deadline_ms=recorded_at_ms+remaining_ms) OR (state='paused' AND remaining_ms>0 AND deadline_ms IS NULL) OR (state='ended' AND remaining_ms=0 AND deadline_ms IS NULL)),
 PRIMARY KEY(site_id,connection_id,channel_generation,version),
 UNIQUE(site_id,request_id)
);
CREATE INDEX IF NOT EXISTS community_subathon_clock_site_time ON community_subathon_clock_events(site_id,recorded_at_ms DESC);
CREATE INDEX IF NOT EXISTS community_subathon_clock_global_time ON community_subathon_clock_events(recorded_at_ms);
CREATE TRIGGER IF NOT EXISTS community_subathon_clock_guard
BEFORE INSERT ON community_subathon_clock_events BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM sites WHERE id=NEW.site_id AND status='active') OR
 (SELECT count(*) FROM community_subathon_clock_events WHERE site_id=NEW.site_id)>=5000 OR
 (SELECT count(*) FROM community_subathon_clock_events WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-60000)>=10 OR
 (SELECT count(*) FROM community_subathon_clock_events WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-86400000)>=200 OR
 (SELECT count(*) FROM community_subathon_clock_events WHERE recorded_at_ms>=NEW.recorded_at_ms-86400000)>=5000
 THEN RAISE(ABORT,'subathon_clock_quota') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM site_twitch_connections t JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id WHERE t.site_id=NEW.site_id AND t.id=NEW.connection_id AND t.broadcaster_id=NEW.channel_id AND g.generation=NEW.channel_generation AND t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>NEW.recorded_at_ms/1000 AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot'))
 THEN RAISE(ABORT,'subathon_clock_current_grant') END;
 SELECT CASE WHEN NEW.version<>COALESCE((SELECT max(version) FROM community_subathon_clock_events WHERE site_id=NEW.site_id AND connection_id=NEW.connection_id AND channel_generation=NEW.channel_generation),0)+1 THEN RAISE(ABORT,'subathon_clock_version') END;
 SELECT CASE WHEN NEW.action='start' AND NOT(
 NEW.state='running' AND NEW.remaining_ms=NEW.allocated_ms AND NEW.allocated_ms>=60000 AND
 (NEW.version=1 OR EXISTS(SELECT 1 FROM community_subathon_clock_events p WHERE p.site_id=NEW.site_id AND p.connection_id=NEW.connection_id AND p.channel_generation=NEW.channel_generation AND p.version=NEW.version-1 AND p.channel_id=NEW.channel_id AND NEW.recorded_at_ms>=p.recorded_at_ms AND (p.state='ended' OR (p.state='running' AND p.deadline_ms<=NEW.recorded_at_ms)))))
 THEN RAISE(ABORT,'subathon_clock_start') END;
 SELECT CASE WHEN NEW.action<>'start' AND NOT EXISTS(
 SELECT 1 FROM (
  SELECT p.*,CASE WHEN p.state='running' THEN max(0,p.deadline_ms-NEW.recorded_at_ms) ELSE p.remaining_ms END AS left_ms FROM community_subathon_clock_events p
  WHERE p.site_id=NEW.site_id AND p.connection_id=NEW.connection_id AND p.channel_generation=NEW.channel_generation AND p.version=NEW.version-1 AND p.channel_id=NEW.channel_id AND NEW.recorded_at_ms>=p.recorded_at_ms
 ) p WHERE p.state IN ('running','paused') AND p.left_ms>0 AND NEW.cap_ms=p.cap_ms AND
 (
 (NEW.action='pause' AND p.state='running' AND NEW.state='paused' AND NEW.remaining_ms=p.left_ms AND NEW.allocated_ms=p.allocated_ms) OR
 (NEW.action='resume' AND p.state='paused' AND NEW.state='running' AND NEW.remaining_ms=p.left_ms AND NEW.allocated_ms=p.allocated_ms) OR
 (NEW.action='end' AND NEW.state='ended' AND NEW.remaining_ms=0 AND NEW.allocated_ms=p.allocated_ms) OR
 (NEW.action='adjust' AND NEW.remaining_ms=max(0,p.left_ms+CASE WHEN NEW.delta_ms>0 THEN min(NEW.delta_ms,p.cap_ms-p.allocated_ms) ELSE NEW.delta_ms END) AND NEW.remaining_ms<>p.left_ms AND NEW.allocated_ms=p.allocated_ms+CASE WHEN NEW.delta_ms>0 THEN min(NEW.delta_ms,p.cap_ms-p.allocated_ms) ELSE 0 END AND NEW.state=CASE WHEN NEW.remaining_ms=0 THEN 'ended' ELSE p.state END)
 ))
 THEN RAISE(ABORT,'subathon_clock_transition') END;
END;
CREATE TRIGGER IF NOT EXISTS community_subathon_clock_immutable_update
BEFORE UPDATE ON community_subathon_clock_events BEGIN SELECT RAISE(ABORT,'subathon_clock_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_subathon_clock_immutable_delete
BEFORE DELETE ON community_subathon_clock_events WHEN EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id) BEGIN SELECT RAISE(ABORT,'subathon_clock_immutable'); END;
