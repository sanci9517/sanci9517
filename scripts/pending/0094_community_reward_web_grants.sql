-- Review-only explicit public-web catalogue consent, independent of signed
-- chat redeem capability. No user/point/monetary/provider effect.
CREATE TABLE IF NOT EXISTS community_reward_web_grants (
 site_id TEXT NOT NULL,reward_id TEXT NOT NULL,
 reward_revision INTEGER NOT NULL CHECK(typeof(reward_revision)='integer' AND reward_revision>=1),
 grant_version INTEGER NOT NULL CHECK(typeof(grant_version)='integer' AND grant_version BETWEEN 1 AND 20),
 state TEXT NOT NULL CHECK(state IN ('visible','revoked')),
 show_description INTEGER NOT NULL CHECK(show_description IN (0,1)),
 channel_connection_id TEXT NOT NULL,broadcaster_id TEXT NOT NULL,
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 request_id TEXT NOT NULL CHECK(length(request_id)=36 AND request_id NOT GLOB '*[^a-f0-9-]*'),
 created_at_ms INTEGER NOT NULL CHECK(typeof(created_at_ms)='integer' AND created_at_ms>=0),
 PRIMARY KEY(site_id,reward_id,reward_revision,grant_version),UNIQUE(site_id,request_id),
 FOREIGN KEY(site_id,reward_id) REFERENCES chatbot_reward_catalog(site_id,reward_id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS community_reward_web_grants_site_time ON community_reward_web_grants(site_id,created_at_ms);
CREATE INDEX IF NOT EXISTS community_reward_web_grants_global_time ON community_reward_web_grants(created_at_ms);
CREATE TRIGGER IF NOT EXISTS community_reward_web_grants_insert_guard BEFORE INSERT ON community_reward_web_grants
WHEN NEW.grant_version<>COALESCE((SELECT max(grant_version) FROM community_reward_web_grants WHERE site_id=NEW.site_id AND reward_id=NEW.reward_id AND reward_revision=NEW.reward_revision),0)+1
 OR (NEW.state='visible' AND ((SELECT count(*) FROM community_reward_web_grants WHERE site_id=NEW.site_id)>=5000 OR (SELECT count(*) FROM community_reward_web_grants WHERE site_id=NEW.site_id AND created_at_ms>=NEW.created_at_ms/86400000*86400000)>=100 OR (SELECT count(*) FROM community_reward_web_grants WHERE created_at_ms>=NEW.created_at_ms/86400000*86400000)>=5000))
 OR NOT EXISTS(SELECT 1 FROM sites WHERE id=NEW.site_id AND status='active')
 OR (NEW.state='visible' AND (EXISTS(SELECT 1 FROM community_reward_web_grants g WHERE g.site_id=NEW.site_id AND g.reward_id=NEW.reward_id AND g.reward_revision=NEW.reward_revision AND g.grant_version=NEW.grant_version-1 AND g.state='visible') OR
 NOT EXISTS(SELECT 1 FROM chatbot_reward_catalog r JOIN site_twitch_connections t ON t.site_id=r.site_id AND t.id=NEW.channel_connection_id AND t.broadcaster_id=NEW.broadcaster_id AND t.status='connected' WHERE r.site_id=NEW.site_id AND r.reward_id=NEW.reward_id AND r.revision=NEW.reward_revision AND r.enabled=1 AND (r.stock IS NULL OR r.stock BETWEEN 0 AND 1000))))
 OR (NEW.state='revoked' AND (NEW.show_description<>0 OR NOT EXISTS(SELECT 1 FROM community_reward_web_grants g WHERE g.site_id=NEW.site_id AND g.reward_id=NEW.reward_id AND g.reward_revision=NEW.reward_revision AND g.grant_version=NEW.grant_version-1 AND g.state='visible' AND g.channel_connection_id=NEW.channel_connection_id AND g.broadcaster_id=NEW.broadcaster_id)))
BEGIN SELECT RAISE(ABORT,'invalid_reward_web_grant'); END;
CREATE TRIGGER IF NOT EXISTS community_reward_web_grants_immutable BEFORE UPDATE ON community_reward_web_grants
BEGIN SELECT RAISE(ABORT,'immutable_reward_web_grant'); END;
