-- REVIEW-ONLY DRAFT: requires exact 0045/0070/0071/0072 and 0094/0096/0097/0098.
-- Separate creator opt-in, exact verified viewer session and published reward
-- snapshot; same canonical debit/refund/history, no Twitch/real-money effect.
CREATE TABLE IF NOT EXISTS twitch_viewer_web_redeem_grants (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 viewer_grant_version INTEGER NOT NULL,
 history_version INTEGER NOT NULL,
 redeem_version INTEGER NOT NULL CHECK(typeof(redeem_version)='integer' AND redeem_version BETWEEN 1 AND 20),
 state TEXT NOT NULL CHECK(state IN ('enabled','revoked') AND (state='revoked' OR redeem_version<=19)),
 actor_id TEXT NOT NULL,request_id TEXT NOT NULL UNIQUE,
 created_at_ms INTEGER NOT NULL CHECK(typeof(created_at_ms)='integer' AND created_at_ms>=0),
 PRIMARY KEY(site_id,viewer_grant_version,history_version,redeem_version),
 FOREIGN KEY(site_id,viewer_grant_version,history_version) REFERENCES twitch_viewer_history_grants(site_id,viewer_grant_version,history_version) ON DELETE CASCADE
);
CREATE TRIGGER IF NOT EXISTS twitch_viewer_web_redeem_grants_insert_guard
BEFORE INSERT ON twitch_viewer_web_redeem_grants BEGIN
 SELECT CASE WHEN NEW.redeem_version<>coalesce((SELECT max(redeem_version) FROM twitch_viewer_web_redeem_grants WHERE site_id=NEW.site_id AND viewer_grant_version=NEW.viewer_grant_version AND history_version=NEW.history_version),0)+1 THEN RAISE(ABORT,'viewer_redeem_version') END;
 SELECT CASE WHEN NEW.state='enabled' AND NOT EXISTS(SELECT 1 FROM twitch_viewer_history_grants h JOIN twitch_viewer_auth_grants g ON g.site_id=h.site_id AND g.grant_version=h.viewer_grant_version WHERE h.site_id=NEW.site_id AND h.viewer_grant_version=NEW.viewer_grant_version AND h.history_version=NEW.history_version AND h.state='enabled' AND g.state='enabled' AND h.history_version=(SELECT max(x.history_version) FROM twitch_viewer_history_grants x WHERE x.site_id=h.site_id AND x.viewer_grant_version=h.viewer_grant_version) AND g.grant_version=(SELECT max(x.grant_version) FROM twitch_viewer_auth_grants x WHERE x.site_id=g.site_id)) THEN RAISE(ABORT,'viewer_redeem_grant') END;
 SELECT CASE WHEN NEW.state='revoked' AND NOT EXISTS(SELECT 1 FROM twitch_viewer_web_redeem_grants g WHERE g.site_id=NEW.site_id AND g.viewer_grant_version=NEW.viewer_grant_version AND g.history_version=NEW.history_version AND g.redeem_version=NEW.redeem_version-1 AND g.state='enabled') THEN RAISE(ABORT,'viewer_redeem_revoke') END;
END;
CREATE TRIGGER IF NOT EXISTS twitch_viewer_web_redeem_grants_immutable_update
BEFORE UPDATE ON twitch_viewer_web_redeem_grants BEGIN SELECT RAISE(ABORT,'viewer_redeem_immutable'); END;
CREATE TRIGGER IF NOT EXISTS twitch_viewer_web_redeem_grants_immutable_delete
BEFORE DELETE ON twitch_viewer_web_redeem_grants WHEN EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id) BEGIN SELECT RAISE(ABORT,'viewer_redeem_immutable'); END;
-- Claim is permanent idempotency evidence; session token itself is never
-- stored here and session cleanup must not remove canonical proof.
CREATE TABLE IF NOT EXISTS twitch_viewer_web_reward_claims (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 redemption_id TEXT NOT NULL CHECK(length(redemption_id)=74 AND substr(redemption_id,1,10)='webviewer-' AND substr(redemption_id,11) NOT GLOB '*[^0-9a-f]*'),
 request_id TEXT NOT NULL CHECK(length(request_id)=36),
 session_hash TEXT NOT NULL CHECK(length(session_hash)=43),
 validation_count INTEGER NOT NULL CHECK(typeof(validation_count)='integer' AND validation_count BETWEEN 1 AND 10),
 user_id TEXT NOT NULL CHECK(length(user_id) BETWEEN 1 AND 32 AND user_id NOT GLOB '*[^0-9]*'),
 origin TEXT NOT NULL CHECK(length(origin) BETWEEN 10 AND 300),
 viewer_grant_version INTEGER NOT NULL,
 history_version INTEGER NOT NULL,
 redeem_version INTEGER NOT NULL,
 reward_id TEXT NOT NULL CHECK(length(reward_id) BETWEEN 1 AND 80 AND reward_id NOT GLOB '*[^A-Za-z0-9_-]*'),
 reward_revision INTEGER NOT NULL CHECK(typeof(reward_revision)='integer' AND reward_revision>=1),
 reward_grant_version INTEGER NOT NULL CHECK(typeof(reward_grant_version)='integer' AND reward_grant_version>=1),
 expected_cost INTEGER NOT NULL CHECK(typeof(expected_cost)='integer' AND expected_cost BETWEEN 1 AND 1000000),
 offer_key TEXT NOT NULL CHECK(length(offer_key)=64 AND offer_key NOT GLOB '*[^0-9a-f]*'),
 created_at_ms INTEGER NOT NULL CHECK(typeof(created_at_ms)='integer' AND created_at_ms BETWEEN 0 AND 9007199254680991),
 PRIMARY KEY(site_id,redemption_id),UNIQUE(site_id,user_id,request_id),UNIQUE(site_id,session_hash,validation_count)
);
CREATE INDEX IF NOT EXISTS twitch_viewer_web_reward_claims_site_time ON twitch_viewer_web_reward_claims(site_id,created_at_ms DESC);
CREATE TRIGGER IF NOT EXISTS twitch_viewer_web_reward_claims_immutable_update
BEFORE UPDATE ON twitch_viewer_web_reward_claims BEGIN SELECT RAISE(ABORT,'viewer_web_claim_immutable'); END;
CREATE TRIGGER IF NOT EXISTS twitch_viewer_web_reward_claims_immutable_delete
BEFORE DELETE ON twitch_viewer_web_reward_claims WHEN EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id) BEGIN SELECT RAISE(ABORT,'viewer_web_claim_immutable'); END;

-- Original epoch only (recovered registration is deliberately excluded from
-- web redemption). Route additionally supplies freshly verified provider
-- identity and exact current creator host, using a one-use in-memory proof.
CREATE VIEW IF NOT EXISTS twitch_viewer_web_reward_eligible AS
 SELECT q.*,a.draft_revision
 FROM twitch_viewer_web_reward_claims q
 JOIN twitch_viewer_web_sessions s ON s.session_hash=q.session_hash AND s.site_id=q.site_id AND s.origin=q.origin AND s.viewer_id=q.user_id AND s.grant_version=q.viewer_grant_version
 JOIN twitch_viewer_auth_grants g ON g.site_id=q.site_id AND g.grant_version=q.viewer_grant_version
 JOIN twitch_viewer_history_grants h ON h.site_id=q.site_id AND h.viewer_grant_version=q.viewer_grant_version AND h.history_version=q.history_version
 JOIN twitch_viewer_web_redeem_grants w ON w.site_id=q.site_id AND w.viewer_grant_version=q.viewer_grant_version AND w.history_version=q.history_version AND w.redeem_version=q.redeem_version
 JOIN chatbot_reward_catalog c ON c.site_id=q.site_id AND c.reward_id=q.reward_id AND c.revision=q.reward_revision
 JOIN community_reward_web_grants pg ON pg.site_id=q.site_id AND pg.reward_id=q.reward_id AND pg.reward_revision=q.reward_revision AND pg.grant_version=q.reward_grant_version
 JOIN twitch_managed_chatbot_command_activations a ON a.site_id=q.site_id AND a.activation_version=g.activation_version AND a.draft_revision=g.activation_draft_revision AND a.attempt_id=g.registration_attempt_id AND a.registration_version=g.registration_version AND a.channel_connection_id=g.channel_connection_id AND a.channel_user_id=g.broadcaster_id
 JOIN twitch_managed_bot_registrations r ON r.site_id=a.site_id AND r.attempt_id=a.attempt_id AND r.subscription_id=a.subscription_id
 AND r.version=a.registration_version AND r.channel_connection_id=a.channel_connection_id AND r.channel_user_id=a.channel_user_id AND r.channel_generation=a.channel_generation AND r.operator_generation=a.operator_generation AND r.bot_user_id=a.bot_user_id AND r.client_id=a.client_id AND r.callback=a.callback
 JOIN site_twitch_connections t ON t.site_id=r.site_id AND t.id=r.channel_connection_id AND t.broadcaster_id=r.channel_user_id
 JOIN twitch_managed_channel_generations cg ON cg.site_id=t.site_id AND cg.connection_id=t.id AND cg.generation=r.channel_generation
 JOIN twitch_managed_bot_operator_grant o ON o.id=1 AND o.client_id=r.client_id AND o.bot_user_id=r.bot_user_id AND o.generation=CAST(r.operator_generation AS INTEGER)
 JOIN sites st ON st.id=q.site_id AND st.status='active'
 WHERE s.created_at_ms<=q.created_at_ms AND s.expires_at_ms>q.created_at_ms AND s.validation_count=q.validation_count AND s.last_validation_at_ms BETWEEN q.created_at_ms-5000 AND q.created_at_ms
 AND g.state='enabled' AND h.state='enabled' AND w.state='enabled' AND pg.state='visible'
 AND g.grant_version=(SELECT max(x.grant_version) FROM twitch_viewer_auth_grants x WHERE x.site_id=q.site_id)
 AND h.history_version=(SELECT max(x.history_version) FROM twitch_viewer_history_grants x WHERE x.site_id=q.site_id AND x.viewer_grant_version=q.viewer_grant_version)
 AND w.redeem_version=(SELECT max(x.redeem_version) FROM twitch_viewer_web_redeem_grants x WHERE x.site_id=q.site_id AND x.viewer_grant_version=q.viewer_grant_version AND x.history_version=q.history_version)
 AND pg.grant_version=(SELECT max(x.grant_version) FROM community_reward_web_grants x WHERE x.site_id=q.site_id AND x.reward_id=q.reward_id AND x.reward_revision=q.reward_revision)
 AND pg.channel_connection_id=a.channel_connection_id AND pg.broadcaster_id=a.channel_user_id
 AND g.created_at_ms<=q.created_at_ms AND h.created_at_ms<=q.created_at_ms AND w.created_at_ms<=q.created_at_ms AND pg.created_at_ms<=q.created_at_ms
 AND c.enabled=1 AND c.cost=q.expected_cost AND (c.starts_at_ms IS NULL OR c.starts_at_ms<=q.created_at_ms) AND (c.ends_at_ms IS NULL OR c.ends_at_ms>q.created_at_ms) AND (c.stock IS NULL OR c.stock BETWEEN 1 AND 1000)
 AND (c.stock IS NULL OR (SELECT COUNT(*) FROM chatbot_reward_redemptions x WHERE x.site_id=c.site_id AND x.reward_id=c.reward_id AND x.status IN ('reserved','review_required','fulfilled'))<c.stock)
 AND NOT EXISTS(SELECT 1 FROM chatbot_reward_redemptions x WHERE x.site_id=c.site_id AND x.reward_id=c.reward_id AND x.user_id=q.user_id AND x.created_at_ms>q.created_at_ms-c.cooldown_seconds*1000)
 AND (SELECT count(*) FROM chatbot_reward_redemptions x WHERE x.site_id=q.site_id AND x.created_at_ms>=q.created_at_ms-q.created_at_ms%86400000 AND x.created_at_ms<q.created_at_ms-q.created_at_ms%86400000+86400000)<100
 AND c.cost<=COALESCE((SELECT balance FROM chatbot_loyalty_balances WHERE site_id=q.site_id AND platform='twitch' AND user_id=q.user_id),0)-COALESCE((SELECT sum(cost) FROM twitch_managed_chatbot_cost_holds WHERE site_id=q.site_id AND user_id=q.user_id AND state IN ('held','review_required')),0)
 AND q.user_id<>a.bot_user_id AND a.paused=0 AND a.activated_at_ms<=q.created_at_ms AND json_type(a.compiled_commands_json,'$.managedViewerRewardsV1.enabled')='true' AND json_type(a.compiled_commands_json,'$.managedLoyaltyV1.enabled')='true'
 AND r.state='verified' AND r.subscription_id IS NOT NULL
 AND EXISTS(SELECT 1 FROM twitch_managed_registration_challenge_proofs p WHERE p.attempt_id=r.attempt_id AND p.site_id=r.site_id AND p.subscription_id=r.subscription_id)
 AND NOT EXISTS(SELECT 1 FROM twitch_managed_registration_revocation_proofs p WHERE p.attempt_id=r.attempt_id)
 AND NOT EXISTS(SELECT 1 FROM twitch_managed_registration_conflicts p WHERE p.attempt_id=r.attempt_id)
 AND t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0
 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>CAST((q.created_at_ms+60999)/1000 AS INTEGER)
 AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot')
 AND NOT EXISTS(SELECT 1 FROM bot_connections b WHERE b.site_id=t.site_id AND b.status<>'revoked')
 AND NOT EXISTS(SELECT 1 FROM chatbot_subscriptions z WHERE z.site_id=t.site_id)
 AND o.status='ready' AND o.verified_at<=q.created_at_ms AND o.next_validation_due_at>q.created_at_ms AND o.expires_at>q.created_at_ms+60000;

-- Existing private and signed-chat branches preserved byte-for-byte; only web proof branch added.
CREATE TRIGGER IF NOT EXISTS chatbot_reward_reservation_guard_v3 BEFORE INSERT ON chatbot_reward_redemptions BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM chatbot_reward_redemptions WHERE site_id=NEW.site_id AND redemption_id=NEW.redemption_id) THEN RAISE(ABORT,'reward_duplicate') END;
 SELECT CASE WHEN NEW.status<>'reserved' OR NEW.status_revision<>1 OR NEW.updated_at_ms<>NEW.created_at_ms THEN RAISE(ABORT,'reward_invalid_initial_state') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM chatbot_configs c JOIN chatbot_subscriptions s USING(site_id) JOIN bot_connections b USING(site_id) JOIN site_twitch_connections t USING(site_id)
   WHERE c.site_id=NEW.site_id AND c.paused=0 AND c.active_revision=NEW.active_revision AND json_type(c.active_json,'$.loyalty.enabled')='true'
    AND s.status='enabled' AND b.status='connected' AND b.channel_id=s.broadcaster_id AND b.bot_user_id=s.bot_id AND t.status='connected' AND t.broadcaster_id=s.broadcaster_id AND NEW.user_id<>s.bot_id) AND NOT EXISTS(SELECT 1 FROM twitch_managed_reward_eligible e WHERE e.site_id=NEW.site_id AND e.redemption_id=NEW.redemption_id
   AND e.user_id=NEW.user_id AND e.reward_id=NEW.reward_id AND e.reward_revision=NEW.reward_revision AND e.draft_revision=NEW.active_revision AND e.created_at_ms=NEW.created_at_ms
   AND NEW.actor_id='viewer:'||e.user_id) AND NOT EXISTS(SELECT 1 FROM twitch_viewer_web_reward_eligible e WHERE e.site_id=NEW.site_id AND e.redemption_id=NEW.redemption_id
   AND e.user_id=NEW.user_id AND e.reward_id=NEW.reward_id AND e.reward_revision=NEW.reward_revision AND e.draft_revision=NEW.active_revision AND e.created_at_ms=NEW.created_at_ms AND e.expected_cost=NEW.cost AND NEW.actor_id='webviewer:'||e.user_id) THEN RAISE(ABORT,'reward_inactive') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM chatbot_reward_catalog r WHERE r.site_id=NEW.site_id AND r.reward_id=NEW.reward_id AND r.revision=NEW.reward_revision AND r.enabled=1
   AND r.title=NEW.reward_title AND r.description=NEW.reward_description AND r.cost=NEW.cost
   AND (r.starts_at_ms IS NULL OR r.starts_at_ms<=NEW.created_at_ms) AND (r.ends_at_ms IS NULL OR NEW.created_at_ms<r.ends_at_ms)
   AND (r.stock IS NULL OR (SELECT COUNT(*) FROM chatbot_reward_redemptions x WHERE x.site_id=r.site_id AND x.reward_id=r.reward_id AND x.status IN ('reserved','review_required','fulfilled'))<r.stock)
   AND NOT EXISTS(SELECT 1 FROM chatbot_reward_redemptions x WHERE x.site_id=r.site_id AND x.reward_id=r.reward_id AND x.user_id=NEW.user_id AND x.created_at_ms>NEW.created_at_ms-r.cooldown_seconds*1000)) THEN RAISE(ABORT,'reward_unavailable') END;
 SELECT CASE WHEN (SELECT count(*) FROM chatbot_reward_redemptions x WHERE x.site_id=NEW.site_id AND x.created_at_ms>=NEW.created_at_ms-NEW.created_at_ms%86400000 AND x.created_at_ms<NEW.created_at_ms-NEW.created_at_ms%86400000+86400000)>=100 THEN RAISE(ABORT,'reward_daily_cap') END;
END;
CREATE TRIGGER IF NOT EXISTS twitch_viewer_web_reward_claim_apply
AFTER INSERT ON twitch_viewer_web_reward_claims BEGIN
 INSERT INTO chatbot_reward_redemptions(site_id,redemption_id,platform,user_id,reward_id,reward_revision,reward_title,reward_description,cost,active_revision,status,status_revision,actor_id,created_at_ms,updated_at_ms)
 SELECT e.site_id,e.redemption_id,'twitch',e.user_id,c.reward_id,c.revision,c.title,c.description,c.cost,e.draft_revision,'reserved',1,'webviewer:'||e.user_id,e.created_at_ms,e.created_at_ms
 FROM twitch_viewer_web_reward_eligible e JOIN chatbot_reward_catalog c ON c.site_id=e.site_id AND c.reward_id=e.reward_id AND c.revision=e.reward_revision
 WHERE e.site_id=NEW.site_id AND e.redemption_id=NEW.redemption_id;
 SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'viewer_web_reward_inactive') END;
END;
-- Keep v2 active until v3 and all new dependencies exist; no data deletion.
DROP TRIGGER IF EXISTS chatbot_reward_reservation_guard_v2;
