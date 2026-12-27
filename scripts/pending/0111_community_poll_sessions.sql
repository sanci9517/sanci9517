-- Review only: local risk-free poll session lifecycle. No chat delivery,
-- public publication, votes, prizes, wagers, scores or points.
CREATE TABLE IF NOT EXISTS community_poll_sessions (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 session_id TEXT NOT NULL CHECK(length(session_id)=36 AND session_id NOT GLOB '*[^a-f0-9-]*'),
 poll_id TEXT NOT NULL,
 poll_revision INTEGER NOT NULL CHECK(typeof(poll_revision)='integer' AND poll_revision BETWEEN 1 AND 1000),
 connection_id TEXT NOT NULL CHECK(length(connection_id) BETWEEN 1 AND 128),
 channel_id TEXT NOT NULL CHECK(length(channel_id) BETWEEN 1 AND 32 AND channel_id NOT GLOB '*[^0-9]*' AND substr(channel_id,1,1)<>'0'),
 channel_generation TEXT NOT NULL CHECK(length(channel_generation)=32 AND channel_generation NOT GLOB '*[^a-f0-9]*'),
 version INTEGER NOT NULL CHECK(version IN (1,2)),
 state TEXT NOT NULL CHECK(state IN ('open','closed')),
 opened_at_ms INTEGER NOT NULL CHECK(typeof(opened_at_ms)='integer' AND opened_at_ms>=0),
 closes_at_ms INTEGER NOT NULL CHECK(typeof(closes_at_ms)='integer' AND closes_at_ms BETWEEN opened_at_ms+15000 AND opened_at_ms+600000),
 closed_at_ms INTEGER CHECK(closed_at_ms IS NULL OR (typeof(closed_at_ms)='integer' AND closed_at_ms BETWEEN opened_at_ms AND closes_at_ms)),
 opened_by TEXT NOT NULL CHECK(length(opened_by) BETWEEN 1 AND 128),
 closed_by TEXT CHECK(closed_by IS NULL OR length(closed_by) BETWEEN 1 AND 128),
 start_request_id TEXT NOT NULL CHECK(length(start_request_id)=36 AND start_request_id NOT GLOB '*[^a-f0-9-]*'),
 close_request_id TEXT CHECK(close_request_id IS NULL OR (length(close_request_id)=36 AND close_request_id NOT GLOB '*[^a-f0-9-]*')),
 PRIMARY KEY(site_id,session_id), UNIQUE(site_id,start_request_id), UNIQUE(site_id,close_request_id),
 FOREIGN KEY(site_id,poll_id,poll_revision) REFERENCES community_poll_draft_revisions(site_id,poll_id,revision) ON DELETE CASCADE,
 CHECK((state='open' AND version=1 AND closed_at_ms IS NULL AND closed_by IS NULL AND close_request_id IS NULL) OR (state='closed' AND version=2 AND closed_at_ms IS NOT NULL AND closed_by IS NOT NULL AND close_request_id IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS community_poll_session_one_open ON community_poll_sessions(site_id) WHERE state='open';
CREATE INDEX IF NOT EXISTS community_poll_session_site_time ON community_poll_sessions(site_id,opened_at_ms DESC);
CREATE INDEX IF NOT EXISTS community_poll_session_global_time ON community_poll_sessions(opened_at_ms);
CREATE TRIGGER IF NOT EXISTS community_poll_session_start_guard
BEFORE INSERT ON community_poll_sessions BEGIN
 SELECT CASE WHEN NEW.state<>'open' OR NEW.version<>1 OR NOT EXISTS(SELECT 1 FROM sites WHERE id=NEW.site_id AND status='active')
 OR (SELECT count(*) FROM community_poll_sessions WHERE site_id=NEW.site_id)>=300
 OR (SELECT count(*) FROM community_poll_sessions WHERE site_id=NEW.site_id AND opened_at_ms>=NEW.opened_at_ms-60000)>=3
 OR (SELECT count(*) FROM community_poll_sessions WHERE site_id=NEW.site_id AND opened_at_ms>=NEW.opened_at_ms-86400000)>=30
 OR (SELECT count(*) FROM community_poll_sessions WHERE opened_at_ms>=NEW.opened_at_ms-86400000)>=1000
 THEN RAISE(ABORT,'poll_session_quota_or_state') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM community_poll_draft_revisions p JOIN site_twitch_connections t ON t.site_id=p.site_id AND t.id=p.connection_id AND t.broadcaster_id=p.channel_id JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id AND g.generation=p.channel_generation
 WHERE p.site_id=NEW.site_id AND p.poll_id=NEW.poll_id AND p.revision=NEW.poll_revision AND p.revision=(SELECT max(x.revision) FROM community_poll_draft_revisions x WHERE x.site_id=p.site_id AND x.poll_id=p.poll_id) AND p.state='draft'
 AND p.connection_id=NEW.connection_id AND p.channel_id=NEW.channel_id AND p.channel_generation=NEW.channel_generation AND p.recorded_at_ms<=NEW.opened_at_ms AND NEW.closes_at_ms=NEW.opened_at_ms+1000*p.duration_seconds
 AND t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>NEW.opened_at_ms/1000 AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot'))
 THEN RAISE(ABORT,'poll_session_draft_or_grant') END;
END;
CREATE TRIGGER IF NOT EXISTS community_poll_session_close_guard
BEFORE UPDATE ON community_poll_sessions
WHEN OLD.state<>'open' OR NEW.state<>'closed' OR NEW.version<>2 OR OLD.version<>1 OR NEW.site_id<>OLD.site_id OR NEW.session_id<>OLD.session_id OR NEW.poll_id<>OLD.poll_id OR NEW.poll_revision<>OLD.poll_revision OR NEW.connection_id<>OLD.connection_id OR NEW.channel_id<>OLD.channel_id OR NEW.channel_generation<>OLD.channel_generation OR NEW.opened_at_ms<>OLD.opened_at_ms OR NEW.closes_at_ms<>OLD.closes_at_ms OR NEW.opened_by<>OLD.opened_by OR NEW.start_request_id<>OLD.start_request_id OR NEW.close_request_id=OLD.start_request_id
BEGIN SELECT RAISE(ABORT,'poll_session_invalid_close'); END;
CREATE TRIGGER IF NOT EXISTS community_poll_session_immutable_delete
BEFORE DELETE ON community_poll_sessions WHEN EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id) BEGIN SELECT RAISE(ABORT,'poll_session_immutable'); END;
