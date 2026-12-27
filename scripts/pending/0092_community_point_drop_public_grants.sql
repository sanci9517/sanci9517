-- Review-only explicit per-session consent to display aggregate virtual point
-- drop state on the public point-drop page. Separate public consent, no provider effects.
CREATE TABLE IF NOT EXISTS community_point_drop_public_grants (
 site_id TEXT NOT NULL, session_id TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('visible','revoked')),
 granted_at_ms INTEGER NOT NULL CHECK(typeof(granted_at_ms)='integer' AND granted_at_ms>=0),
 grant_actor_id TEXT NOT NULL CHECK(length(grant_actor_id) BETWEEN 1 AND 128),
 grant_request_id TEXT NOT NULL CHECK(length(grant_request_id)=36 AND grant_request_id NOT GLOB '*[^a-f0-9-]*'),
 revoked_at_ms INTEGER, revoke_actor_id TEXT, revoke_request_id TEXT,
 PRIMARY KEY(site_id,session_id), UNIQUE(site_id,grant_request_id), UNIQUE(site_id,revoke_request_id),
 FOREIGN KEY(site_id,session_id) REFERENCES community_point_drop_sessions(site_id,session_id) ON DELETE RESTRICT,
 CHECK((state='visible' AND revoked_at_ms IS NULL AND revoke_actor_id IS NULL AND revoke_request_id IS NULL) OR
       (state='revoked' AND revoked_at_ms IS NOT NULL AND typeof(revoked_at_ms)='integer' AND revoked_at_ms>=granted_at_ms AND revoke_actor_id IS NOT NULL AND length(revoke_actor_id) BETWEEN 1 AND 128 AND revoke_request_id IS NOT NULL AND length(revoke_request_id)=36 AND revoke_request_id NOT GLOB '*[^a-f0-9-]*'))
);
CREATE TRIGGER IF NOT EXISTS community_point_drop_public_grant_guard
BEFORE INSERT ON community_point_drop_public_grants
WHEN NEW.state<>'visible' OR NOT EXISTS(
 SELECT 1 FROM community_point_drop_sessions s JOIN sites z ON z.id=s.site_id AND z.status='active'
 WHERE s.site_id=NEW.site_id AND s.session_id=NEW.session_id AND s.state='open' AND s.revision=1 AND s.ends_at_ms>NEW.granted_at_ms AND s.launched_at_ms<=NEW.granted_at_ms)
BEGIN SELECT RAISE(ABORT,'invalid_point_drop_public_grant'); END;
CREATE TRIGGER IF NOT EXISTS community_point_drop_public_revoke_guard
BEFORE UPDATE ON community_point_drop_public_grants
WHEN NEW.site_id<>OLD.site_id OR NEW.session_id<>OLD.session_id OR NEW.granted_at_ms<>OLD.granted_at_ms
 OR NEW.grant_actor_id<>OLD.grant_actor_id OR NEW.grant_request_id<>OLD.grant_request_id OR OLD.state<>'visible' OR NEW.state<>'revoked'
BEGIN SELECT RAISE(ABORT,'invalid_point_drop_public_revoke'); END;
