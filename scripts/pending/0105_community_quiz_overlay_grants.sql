-- Review only: explicit site owner OBS projection of one exact quiz session.
-- Question and closed result are separate consent states; no fallback to
-- older projection following revoke. No viewer data or provider actions.
CREATE TABLE IF NOT EXISTS community_quiz_overlay_grants (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 grant_version INTEGER NOT NULL CHECK(typeof(grant_version)='integer' AND grant_version BETWEEN 1 AND 1000),
 session_id TEXT NOT NULL,
 session_version INTEGER NOT NULL CHECK(session_version IN (1,2)),
 state TEXT NOT NULL CHECK(state IN ('question','results','revoked')),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 request_id TEXT NOT NULL CHECK(length(request_id)=36 AND request_id NOT GLOB '*[^a-f0-9-]*'),
 recorded_at_ms INTEGER NOT NULL CHECK(typeof(recorded_at_ms)='integer' AND recorded_at_ms>=0),
 expires_at_ms INTEGER NOT NULL CHECK(typeof(expires_at_ms)='integer' AND expires_at_ms>=0),
 PRIMARY KEY(site_id,grant_version),UNIQUE(site_id,request_id),
 FOREIGN KEY(site_id,session_id) REFERENCES community_quiz_sessions(site_id,session_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS community_quiz_overlay_grant_time ON community_quiz_overlay_grants(site_id,recorded_at_ms);
CREATE TRIGGER IF NOT EXISTS community_quiz_overlay_grant_guard
BEFORE INSERT ON community_quiz_overlay_grants BEGIN
 SELECT CASE WHEN NEW.grant_version<>coalesce((SELECT max(grant_version) FROM community_quiz_overlay_grants WHERE site_id=NEW.site_id),0)+1 OR NOT EXISTS(SELECT 1 FROM sites WHERE id=NEW.site_id AND status='active') OR
 EXISTS(SELECT 1 FROM community_quiz_overlay_grants p WHERE p.site_id=NEW.site_id AND p.grant_version=NEW.grant_version-1 AND p.recorded_at_ms>NEW.recorded_at_ms)
 OR (SELECT count(*) FROM community_quiz_overlay_grants WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-60000)>=10
 OR (SELECT count(*) FROM community_quiz_overlay_grants WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-86400000)>=100
 THEN RAISE(ABORT,'quiz_overlay_revision_or_quota') END;
 SELECT CASE WHEN NEW.state='revoked' AND NOT EXISTS(SELECT 1 FROM community_quiz_overlay_grants p WHERE p.site_id=NEW.site_id AND p.grant_version=NEW.grant_version-1 AND p.state IN ('question','results') AND p.session_id=NEW.session_id AND p.session_version=NEW.session_version AND p.expires_at_ms=NEW.expires_at_ms)
 THEN RAISE(ABORT,'quiz_overlay_revoke') END;
 SELECT CASE WHEN NEW.state<>'revoked' AND NOT EXISTS(SELECT 1 FROM community_quiz_sessions s JOIN site_twitch_connections t ON t.site_id=s.site_id AND t.id=s.connection_id AND t.broadcaster_id=s.channel_id JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id AND g.generation=s.channel_generation
 WHERE s.site_id=NEW.site_id AND s.session_id=NEW.session_id AND s.version=NEW.session_version AND s.opened_at_ms<=NEW.recorded_at_ms AND
 ((NEW.state='question' AND s.state='open' AND s.version=1 AND s.closes_at_ms>NEW.recorded_at_ms AND NEW.expires_at_ms=s.closes_at_ms) OR (NEW.state='results' AND s.state='closed' AND s.version=2 AND s.closed_at_ms<=NEW.recorded_at_ms AND NEW.expires_at_ms=NEW.recorded_at_ms+3600000))
 AND t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>NEW.recorded_at_ms/1000 AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot'))
 THEN RAISE(ABORT,'quiz_overlay_session_or_grant') END;
END;
CREATE TRIGGER IF NOT EXISTS community_quiz_overlay_grant_immutable_update
BEFORE UPDATE ON community_quiz_overlay_grants BEGIN SELECT RAISE(ABORT,'quiz_overlay_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_quiz_overlay_grant_immutable_delete
BEFORE DELETE ON community_quiz_overlay_grants WHEN EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id) AND EXISTS(SELECT 1 FROM community_quiz_sessions WHERE site_id=OLD.site_id AND session_id=OLD.session_id) BEGIN SELECT RAISE(ABORT,'quiz_overlay_immutable'); END;
