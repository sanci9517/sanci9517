-- Manual-only additive CB-06 reward catalog and manual redemption lifecycle.
-- Points are SANCI virtual points, never currency or Twitch Channel Points.
CREATE TABLE IF NOT EXISTS chatbot_reward_catalog (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 reward_id TEXT NOT NULL CHECK(length(reward_id) BETWEEN 1 AND 80),
 revision INTEGER NOT NULL CHECK(typeof(revision)='integer' AND revision>=1),
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 100),
 description TEXT NOT NULL CHECK(length(description)<=500),
 cost INTEGER NOT NULL CHECK(typeof(cost)='integer' AND cost BETWEEN 1 AND 1000000),
 enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
 stock INTEGER CHECK(stock IS NULL OR (typeof(stock)='integer' AND stock BETWEEN 0 AND 100000)),
 cooldown_seconds INTEGER NOT NULL CHECK(typeof(cooldown_seconds)='integer' AND cooldown_seconds BETWEEN 0 AND 2592000),
 starts_at_ms INTEGER CHECK(starts_at_ms IS NULL OR (typeof(starts_at_ms)='integer' AND starts_at_ms>=0)),
 ends_at_ms INTEGER CHECK(ends_at_ms IS NULL OR (typeof(ends_at_ms)='integer' AND ends_at_ms>=0)),
 actor_id TEXT NOT NULL,updated_at_ms INTEGER NOT NULL CHECK(typeof(updated_at_ms)='integer' AND updated_at_ms>=0),
 PRIMARY KEY(site_id,reward_id),CHECK(starts_at_ms IS NULL OR ends_at_ms IS NULL OR starts_at_ms<ends_at_ms)
);
CREATE TABLE IF NOT EXISTS chatbot_reward_redemptions (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 redemption_id TEXT NOT NULL CHECK(length(redemption_id) BETWEEN 1 AND 80),
 platform TEXT NOT NULL CHECK(platform='twitch'),user_id TEXT NOT NULL,
 reward_id TEXT NOT NULL,reward_revision INTEGER NOT NULL CHECK(typeof(reward_revision)='integer' AND reward_revision>=1),
 reward_title TEXT NOT NULL CHECK(length(reward_title) BETWEEN 1 AND 100),
 reward_description TEXT NOT NULL CHECK(length(reward_description)<=500),
 cost INTEGER NOT NULL CHECK(typeof(cost)='integer' AND cost BETWEEN 1 AND 1000000),
 active_revision INTEGER NOT NULL CHECK(typeof(active_revision)='integer' AND active_revision>=1),
 status TEXT NOT NULL CHECK(status IN ('reserved','review_required','fulfilled','refunded')),
 status_revision INTEGER NOT NULL CHECK(typeof(status_revision)='integer' AND status_revision>=1),
 actor_id TEXT NOT NULL,reason TEXT CHECK(reason IS NULL OR length(reason) BETWEEN 1 AND 256),
 created_at_ms INTEGER NOT NULL CHECK(typeof(created_at_ms)='integer' AND created_at_ms>=0),
 updated_at_ms INTEGER NOT NULL CHECK(typeof(updated_at_ms)='integer' AND updated_at_ms>=created_at_ms),
 PRIMARY KEY(site_id,redemption_id),
 CHECK((status='reserved' AND status_revision=1 AND reason IS NULL) OR (status<>'reserved' AND status_revision>=2 AND reason IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS chatbot_reward_stock ON chatbot_reward_redemptions(site_id,reward_id,status);
CREATE INDEX IF NOT EXISTS chatbot_reward_cooldown ON chatbot_reward_redemptions(site_id,reward_id,user_id,created_at_ms DESC);
CREATE INDEX IF NOT EXISTS chatbot_reward_recent ON chatbot_reward_redemptions(site_id,created_at_ms DESC,redemption_id DESC);
CREATE INDEX IF NOT EXISTS chatbot_reward_status_recent ON chatbot_reward_redemptions(site_id,status,created_at_ms DESC,redemption_id DESC);
CREATE TABLE IF NOT EXISTS chatbot_reward_history (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 redemption_id TEXT NOT NULL,status_revision INTEGER NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('reserved','review_required','fulfilled','refunded')),
 actor_id TEXT NOT NULL,reason TEXT,created_at_ms INTEGER NOT NULL,
 PRIMARY KEY(site_id,redemption_id,status_revision)
);
-- Prevent forged or overwritten reservation snapshots and bound total award/stock/cooldown.
CREATE TRIGGER IF NOT EXISTS chatbot_reward_reservation_guard BEFORE INSERT ON chatbot_reward_redemptions BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM chatbot_reward_redemptions WHERE site_id=NEW.site_id AND redemption_id=NEW.redemption_id) THEN RAISE(ABORT,'reward_duplicate') END;
 SELECT CASE WHEN NEW.status<>'reserved' OR NEW.status_revision<>1 OR NEW.updated_at_ms<>NEW.created_at_ms THEN RAISE(ABORT,'reward_invalid_initial_state') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM chatbot_configs c JOIN chatbot_subscriptions s USING(site_id) JOIN bot_connections b USING(site_id) JOIN site_twitch_connections t USING(site_id)
   WHERE c.site_id=NEW.site_id AND c.paused=0 AND c.active_revision=NEW.active_revision AND json_type(c.active_json,'$.loyalty.enabled')='true'
    AND s.status='enabled' AND b.status='connected' AND b.channel_id=s.broadcaster_id AND b.bot_user_id=s.bot_id AND t.status='connected' AND t.broadcaster_id=s.broadcaster_id AND NEW.user_id<>s.bot_id) THEN RAISE(ABORT,'reward_inactive') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM chatbot_reward_catalog r WHERE r.site_id=NEW.site_id AND r.reward_id=NEW.reward_id AND r.revision=NEW.reward_revision AND r.enabled=1
   AND r.title=NEW.reward_title AND r.description=NEW.reward_description AND r.cost=NEW.cost
   AND (r.starts_at_ms IS NULL OR r.starts_at_ms<=NEW.created_at_ms) AND (r.ends_at_ms IS NULL OR NEW.created_at_ms<r.ends_at_ms)
   AND (r.stock IS NULL OR (SELECT COUNT(*) FROM chatbot_reward_redemptions x WHERE x.site_id=r.site_id AND x.reward_id=r.reward_id AND x.status IN ('reserved','review_required','fulfilled'))<r.stock)
   AND NOT EXISTS(SELECT 1 FROM chatbot_reward_redemptions x WHERE x.site_id=r.site_id AND x.reward_id=r.reward_id AND x.user_id=NEW.user_id AND x.created_at_ms>NEW.created_at_ms-r.cooldown_seconds*1000)) THEN RAISE(ABORT,'reward_unavailable') END;
 SELECT CASE WHEN (SELECT count(*) FROM chatbot_reward_redemptions x WHERE x.site_id=NEW.site_id AND x.created_at_ms>=NEW.created_at_ms-NEW.created_at_ms%86400000 AND x.created_at_ms<NEW.created_at_ms-NEW.created_at_ms%86400000+86400000)>=100 THEN RAISE(ABORT,'reward_daily_cap') END;
END;
-- One atomic statement debits the existing ledger and appends the history. If
-- either side fails, SQLite rolls the parent redemption insertion back as well.
CREATE TRIGGER IF NOT EXISTS chatbot_reward_debit AFTER INSERT ON chatbot_reward_redemptions BEGIN
 INSERT INTO chatbot_loyalty_ledger(site_id,platform,user_id,source_key,kind,delta,balance_after,created_at_ms)
 VALUES(NEW.site_id,NEW.platform,NEW.user_id,'spend:reward:'||NEW.redemption_id,'spend',-NEW.cost,
  COALESCE((SELECT balance FROM chatbot_loyalty_balances WHERE site_id=NEW.site_id AND platform=NEW.platform AND user_id=NEW.user_id),0)-NEW.cost,NEW.created_at_ms);
 INSERT INTO chatbot_reward_history(site_id,redemption_id,status_revision,status,actor_id,reason,created_at_ms)
 VALUES(NEW.site_id,NEW.redemption_id,NEW.status_revision,NEW.status,NEW.actor_id,NEW.reason,NEW.updated_at_ms);
END;
CREATE TRIGGER IF NOT EXISTS chatbot_reward_transition_guard BEFORE UPDATE ON chatbot_reward_redemptions BEGIN
 SELECT CASE WHEN NEW.site_id<>OLD.site_id OR NEW.redemption_id<>OLD.redemption_id OR NEW.platform<>OLD.platform OR NEW.user_id<>OLD.user_id
  OR NEW.reward_id<>OLD.reward_id OR NEW.reward_revision<>OLD.reward_revision OR NEW.reward_title<>OLD.reward_title OR NEW.reward_description<>OLD.reward_description
  OR NEW.cost<>OLD.cost OR NEW.active_revision<>OLD.active_revision OR NEW.created_at_ms<>OLD.created_at_ms OR NEW.updated_at_ms<OLD.updated_at_ms
  OR NEW.status_revision<>OLD.status_revision+1 OR NOT ((OLD.status='reserved' AND NEW.status IN ('review_required','fulfilled','refunded')) OR (OLD.status='review_required' AND NEW.status IN ('fulfilled','refunded')))
  THEN RAISE(ABORT,'reward_transition_conflict') END;
END;
CREATE TRIGGER IF NOT EXISTS chatbot_reward_transition_apply AFTER UPDATE ON chatbot_reward_redemptions BEGIN
 INSERT INTO chatbot_loyalty_ledger(site_id,platform,user_id,source_key,kind,delta,balance_after,created_at_ms,reversal_of)
 SELECT NEW.site_id,NEW.platform,NEW.user_id,'refund:reward:'||NEW.redemption_id,'refund',NEW.cost,
  COALESCE((SELECT balance FROM chatbot_loyalty_balances WHERE site_id=NEW.site_id AND platform=NEW.platform AND user_id=NEW.user_id),0)+NEW.cost,NEW.updated_at_ms,'spend:reward:'||NEW.redemption_id
 WHERE NEW.status='refunded';
 INSERT INTO chatbot_reward_history(site_id,redemption_id,status_revision,status,actor_id,reason,created_at_ms)
 VALUES(NEW.site_id,NEW.redemption_id,NEW.status_revision,NEW.status,NEW.actor_id,NEW.reason,NEW.updated_at_ms);
END;
-- Only a matching redemption in its correct lifecycle state may use this
-- reserved ledger namespace; generic command compensation cannot refund it.
CREATE TRIGGER IF NOT EXISTS chatbot_reward_ledger_guard BEFORE INSERT ON chatbot_loyalty_ledger
WHEN NEW.source_key GLOB 'spend:reward:*' OR NEW.source_key GLOB 'refund:reward:*' OR NEW.reversal_of GLOB 'spend:reward:*' BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM chatbot_reward_redemptions r WHERE r.site_id=NEW.site_id AND r.platform=NEW.platform AND r.user_id=NEW.user_id
  AND ((NEW.kind='spend' AND NEW.source_key='spend:reward:'||r.redemption_id AND NEW.delta=-r.cost AND r.status='reserved' AND NEW.created_at_ms=r.created_at_ms)
    OR (NEW.kind='refund' AND NEW.source_key='refund:reward:'||r.redemption_id AND NEW.reversal_of='spend:reward:'||r.redemption_id AND NEW.delta=r.cost AND r.status='refunded' AND NEW.created_at_ms=r.updated_at_ms))) THEN RAISE(ABORT,'reward_ledger_state') END;
END;
CREATE TRIGGER IF NOT EXISTS chatbot_reward_no_delete BEFORE DELETE ON chatbot_reward_redemptions WHEN EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id) BEGIN
 SELECT RAISE(ABORT,'reward_immutable');
END;
CREATE TRIGGER IF NOT EXISTS chatbot_reward_history_guard BEFORE INSERT ON chatbot_reward_history BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM chatbot_reward_history WHERE site_id=NEW.site_id AND redemption_id=NEW.redemption_id AND status_revision=NEW.status_revision) OR NOT EXISTS(SELECT 1 FROM chatbot_reward_redemptions r WHERE r.site_id=NEW.site_id AND r.redemption_id=NEW.redemption_id AND r.status_revision=NEW.status_revision AND r.status=NEW.status AND r.actor_id=NEW.actor_id AND r.reason IS NEW.reason AND r.updated_at_ms=NEW.created_at_ms) THEN RAISE(ABORT,'reward_history_invalid') END;
END;
CREATE TRIGGER IF NOT EXISTS chatbot_reward_history_no_update BEFORE UPDATE ON chatbot_reward_history BEGIN
 SELECT RAISE(ABORT,'reward_immutable');
END;
CREATE TRIGGER IF NOT EXISTS chatbot_reward_history_no_delete BEFORE DELETE ON chatbot_reward_history WHEN EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id) BEGIN
 SELECT RAISE(ABORT,'reward_immutable');
END;
