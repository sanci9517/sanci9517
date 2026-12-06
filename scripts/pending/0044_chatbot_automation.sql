-- Manual-only additive durable automation state, disabled unless activated.
CREATE TABLE IF NOT EXISTS chatbot_timer_state (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,timer_id TEXT NOT NULL,revision INTEGER NOT NULL,
 next_due_at INTEGER,priority INTEGER NOT NULL DEFAULT 0,last_processed_at INTEGER,last_success_at INTEGER,
 rotation_json TEXT CHECK(rotation_json IS NULL OR json_valid(rotation_json)),lease_token TEXT,lease_until INTEGER,
 PRIMARY KEY(site_id,timer_id)
);
CREATE INDEX IF NOT EXISTS chatbot_timer_due ON chatbot_timer_state(next_due_at,priority DESC,site_id,timer_id) WHERE next_due_at IS NOT NULL;
CREATE TABLE IF NOT EXISTS chatbot_timer_runs (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,timer_id TEXT NOT NULL,occurrence_key TEXT NOT NULL,
 revision INTEGER NOT NULL,scheduled_at INTEGER NOT NULL,created_at INTEGER NOT NULL,status TEXT NOT NULL,
 reason TEXT,PRIMARY KEY(site_id,timer_id,occurrence_key)
);
CREATE INDEX IF NOT EXISTS chatbot_timer_runs_expiry ON chatbot_timer_runs(created_at);
CREATE TABLE IF NOT EXISTS chatbot_activity (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,message_id TEXT NOT NULL,user_id TEXT NOT NULL,subscription_id TEXT NOT NULL,
 received_at INTEGER NOT NULL,PRIMARY KEY(site_id,message_id)
);
CREATE INDEX IF NOT EXISTS chatbot_activity_window ON chatbot_activity(site_id,subscription_id,received_at,user_id);
CREATE INDEX IF NOT EXISTS chatbot_activity_budget ON chatbot_activity(site_id,received_at);
CREATE INDEX IF NOT EXISTS chatbot_activity_expiry ON chatbot_activity(received_at);
CREATE TABLE IF NOT EXISTS chatbot_rate_limits (
 site_id TEXT PRIMARY KEY REFERENCES sites(id) ON DELETE CASCADE,until_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS chatbot_moderation_events (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,message_id TEXT NOT NULL,delivery_id TEXT NOT NULL,
 revision INTEGER NOT NULL,user_key TEXT,body_digest TEXT,received_at INTEGER NOT NULL,rule_id TEXT,
 match_count INTEGER NOT NULL DEFAULT 0,proposed_action TEXT,status TEXT NOT NULL,nonce TEXT NOT NULL,
 PRIMARY KEY(site_id,message_id),UNIQUE(site_id,delivery_id)
);
CREATE INDEX IF NOT EXISTS chatbot_mod_history ON chatbot_moderation_events(site_id,user_key,received_at);
CREATE INDEX IF NOT EXISTS chatbot_mod_budget ON chatbot_moderation_events(site_id,received_at);
CREATE INDEX IF NOT EXISTS chatbot_mod_expiry ON chatbot_moderation_events(received_at);
CREATE TABLE IF NOT EXISTS chatbot_flow_runs (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,run_id TEXT NOT NULL,flow_id TEXT NOT NULL,revision INTEGER NOT NULL,
 channel_id TEXT NOT NULL,bot_user_id TEXT NOT NULL,occurrence_id TEXT NOT NULL,trigger_json TEXT NOT NULL CHECK(json_valid(trigger_json)),
 flow_json TEXT NOT NULL CHECK(json_valid(flow_json) AND length(flow_json)<=65536),
 variables_json TEXT NOT NULL CHECK(json_valid(variables_json) AND length(variables_json)<=16384),
 occurred_at INTEGER NOT NULL,created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,next_at INTEGER NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('active','complete','blocked','cancelled','expired')),lease_token TEXT,lease_until INTEGER,
 PRIMARY KEY(site_id,run_id),UNIQUE(site_id,flow_id,occurrence_id),CHECK((lease_token IS NULL)=(lease_until IS NULL))
);
CREATE INDEX IF NOT EXISTS chatbot_flow_due_site ON chatbot_flow_runs(site_id,status,next_at);
CREATE INDEX IF NOT EXISTS chatbot_flow_due ON chatbot_flow_runs(status,next_at);
CREATE INDEX IF NOT EXISTS chatbot_flow_expiry ON chatbot_flow_runs(expires_at);
CREATE TABLE IF NOT EXISTS chatbot_flow_effects (
 site_id TEXT NOT NULL,run_id TEXT NOT NULL,node_id TEXT NOT NULL,effect_key TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('action','delay')),capability TEXT,
 state TEXT NOT NULL CHECK(state IN ('scheduled','reserved','succeeded','failed','uncertain')),
 due_at INTEGER NOT NULL,created_at INTEGER NOT NULL,updated_at INTEGER NOT NULL,reservation_token TEXT,
 PRIMARY KEY(site_id,run_id,node_id),UNIQUE(site_id,effect_key),
 FOREIGN KEY(site_id,run_id) REFERENCES chatbot_flow_runs(site_id,run_id) ON DELETE CASCADE,
 CHECK((kind='delay' AND capability IS NULL) OR (kind='action' AND capability IS NOT NULL)),CHECK(state!='scheduled' OR kind='delay')
);
CREATE INDEX IF NOT EXISTS chatbot_flow_effect_budget ON chatbot_flow_effects(site_id,created_at);
CREATE INDEX IF NOT EXISTS chatbot_flow_effect_state ON chatbot_flow_effects(site_id,state,updated_at);
CREATE TABLE IF NOT EXISTS chatbot_overlay_tokens (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,overlay_id TEXT NOT NULL,token_hash TEXT NOT NULL UNIQUE,
 enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN(0,1)),expires_at_ms INTEGER NOT NULL,revoked_at_ms INTEGER,
 rate_window_start_ms INTEGER NOT NULL DEFAULT 0,rate_count INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(site_id,overlay_id)
);
CREATE TABLE IF NOT EXISTS chatbot_overlay_events (
 site_id TEXT NOT NULL,overlay_id TEXT NOT NULL,event_id TEXT NOT NULL,kind TEXT NOT NULL,occurred_at_ms INTEGER NOT NULL,expires_at_ms INTEGER NOT NULL,
 PRIMARY KEY(site_id,overlay_id,event_id),FOREIGN KEY(site_id,overlay_id) REFERENCES chatbot_overlay_tokens(site_id,overlay_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS chatbot_overlay_list ON chatbot_overlay_events(site_id,overlay_id,occurred_at_ms,event_id);
CREATE INDEX IF NOT EXISTS chatbot_overlay_expiry ON chatbot_overlay_events(expires_at_ms);
CREATE TABLE IF NOT EXISTS chatbot_loyalty_balances (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,platform TEXT NOT NULL CHECK(platform='twitch'),
 user_id TEXT NOT NULL,balance INTEGER NOT NULL CHECK(typeof(balance)='integer' AND balance BETWEEN 0 AND 1000000),updated_at_ms INTEGER NOT NULL,
 PRIMARY KEY(site_id,platform,user_id)
);
CREATE TABLE IF NOT EXISTS chatbot_loyalty_ledger (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,platform TEXT NOT NULL CHECK(platform='twitch'),user_id TEXT NOT NULL,
 source_key TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('earn','spend','refund','adjust')),
 delta INTEGER NOT NULL CHECK(typeof(delta)='integer' AND delta<>0 AND delta BETWEEN -1000000 AND 1000000),
 balance_after INTEGER NOT NULL CHECK(typeof(balance_after)='integer' AND balance_after BETWEEN 0 AND 1000000),created_at_ms INTEGER NOT NULL CHECK(typeof(created_at_ms)='integer' AND created_at_ms>=0),earn_day INTEGER CHECK(earn_day IS NULL OR typeof(earn_day)='integer'),
 reversal_of TEXT,actor_id TEXT,reason TEXT,PRIMARY KEY(site_id,platform,user_id,source_key),
 CHECK((kind='earn' AND delta BETWEEN 1 AND 100 AND earn_day IS NOT NULL AND reversal_of IS NULL AND actor_id IS NULL AND reason IS NULL)
 OR (kind='spend' AND delta<0 AND earn_day IS NULL AND reversal_of IS NULL AND actor_id IS NULL AND reason IS NULL)
 OR (kind='refund' AND delta>0 AND earn_day IS NULL AND reversal_of IS NOT NULL AND actor_id IS NULL AND reason IS NULL)
 OR (kind='adjust' AND earn_day IS NULL AND reversal_of IS NULL AND actor_id IS NOT NULL AND reason IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS chatbot_loyalty_single_refund ON chatbot_loyalty_ledger(site_id,platform,user_id,reversal_of) WHERE reversal_of IS NOT NULL;
CREATE INDEX IF NOT EXISTS chatbot_loyalty_daily_budget ON chatbot_loyalty_ledger(site_id,platform,earn_day,kind);
CREATE INDEX IF NOT EXISTS chatbot_loyalty_activity ON chatbot_loyalty_ledger(site_id,platform,user_id,earn_day,created_at_ms);
CREATE INDEX IF NOT EXISTS chatbot_loyalty_history ON chatbot_loyalty_ledger(site_id,platform,user_id,created_at_ms,source_key);
CREATE INDEX IF NOT EXISTS chatbot_loyalty_leaderboard ON chatbot_loyalty_balances(site_id,platform,balance DESC,user_id);
CREATE TRIGGER IF NOT EXISTS chatbot_loyalty_verify_insert BEFORE INSERT ON chatbot_loyalty_ledger BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM chatbot_loyalty_ledger WHERE site_id=NEW.site_id AND platform=NEW.platform AND user_id=NEW.user_id AND source_key=NEW.source_key) THEN RAISE(ABORT,'loyalty_duplicate') END;
 SELECT CASE WHEN NEW.balance_after<>COALESCE((SELECT balance FROM chatbot_loyalty_balances WHERE site_id=NEW.site_id AND platform=NEW.platform AND user_id=NEW.user_id),0)+NEW.delta THEN RAISE(ABORT,'loyalty_balance_mismatch') END;
 SELECT CASE WHEN NEW.kind='earn' AND (NEW.earn_day<>CAST(NEW.created_at_ms/86400000 AS INTEGER) OR COALESCE((SELECT sum(delta) FROM chatbot_loyalty_ledger WHERE site_id=NEW.site_id AND platform=NEW.platform AND user_id=NEW.user_id AND kind='earn' AND earn_day=NEW.earn_day),0)+NEW.delta>1000) THEN RAISE(ABORT,'loyalty_daily_cap') END;
 SELECT CASE WHEN NEW.kind='earn' AND (SELECT count(*) FROM chatbot_loyalty_ledger WHERE site_id=NEW.site_id AND platform=NEW.platform AND earn_day=NEW.earn_day AND kind='earn')>=2000 THEN RAISE(ABORT,'loyalty_site_daily_cap') END;
 SELECT CASE WHEN NEW.kind='refund' AND NOT EXISTS(SELECT 1 FROM chatbot_loyalty_ledger WHERE site_id=NEW.site_id AND platform=NEW.platform AND user_id=NEW.user_id AND source_key=NEW.reversal_of AND kind='spend' AND delta=-NEW.delta) THEN RAISE(ABORT,'loyalty_refund_mismatch') END;
END;
CREATE TRIGGER IF NOT EXISTS chatbot_loyalty_apply_insert AFTER INSERT ON chatbot_loyalty_ledger BEGIN
 INSERT INTO chatbot_loyalty_balances(site_id,platform,user_id,balance,updated_at_ms) VALUES(NEW.site_id,NEW.platform,NEW.user_id,NEW.balance_after,NEW.created_at_ms)
 ON CONFLICT(site_id,platform,user_id) DO UPDATE SET balance=excluded.balance,updated_at_ms=excluded.updated_at_ms;
END;
CREATE TRIGGER IF NOT EXISTS chatbot_loyalty_no_update BEFORE UPDATE ON chatbot_loyalty_ledger BEGIN
 SELECT RAISE(ABORT,'loyalty_immutable');
END;
CREATE TRIGGER IF NOT EXISTS chatbot_loyalty_no_delete BEFORE DELETE ON chatbot_loyalty_ledger WHEN EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id) BEGIN
 SELECT RAISE(ABORT,'loyalty_immutable');
END;
