-- Manual-only additive candidate. Requires 0044 canonical SANCI community
-- loyalty ledger and 0058 managed command activations. Points remain virtual
-- site/community points (NOT Twitch Channel Points or inferred watch time).
-- Managed receipts append the SAME canonical earn ledger atomically, never
-- alter prior balances, private activation/configuration or provider state.
CREATE TABLE IF NOT EXISTS twitch_managed_chatbot_loyalty_limits (
 site_id TEXT PRIMARY KEY REFERENCES sites(id) ON DELETE RESTRICT,
 utc_day INTEGER NOT NULL CHECK(typeof(utc_day)='integer' AND utc_day>=0),
 admitted_count INTEGER NOT NULL CHECK(typeof(admitted_count)='integer' AND admitted_count BETWEEN 1 AND 500),
 retained_count INTEGER NOT NULL CHECK(typeof(retained_count)='integer' AND retained_count BETWEEN 0 AND 1500),
 shared_cap INTEGER NOT NULL CHECK(typeof(shared_cap)='integer' AND shared_cap IN (0,1))
);
CREATE TABLE IF NOT EXISTS twitch_managed_chatbot_loyalty_receipts (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE RESTRICT,
 channel_user_id TEXT NOT NULL CHECK(length(channel_user_id) BETWEEN 1 AND 32 AND channel_user_id NOT GLOB '*[^0-9]*'),
 attempt_id TEXT NOT NULL REFERENCES twitch_managed_bot_registrations(attempt_id) ON DELETE RESTRICT,
 activation_version INTEGER NOT NULL CHECK(typeof(activation_version)='integer' AND activation_version BETWEEN 1 AND 9007199254740991),
 draft_revision INTEGER NOT NULL CHECK(typeof(draft_revision)='integer' AND draft_revision BETWEEN 1 AND 9007199254740991),
 user_id TEXT NOT NULL CHECK(length(user_id) BETWEEN 1 AND 32 AND user_id NOT GLOB '*[^0-9]*'),
 message_id TEXT NOT NULL CHECK(length(message_id) BETWEEN 1 AND 128 AND message_id NOT GLOB '*[^A-Za-z0-9_-]*'),
 delivery_hash TEXT NOT NULL CHECK(length(delivery_hash)=64 AND delivery_hash NOT GLOB '*[^0-9a-f]*'),
 occurred_at_ms INTEGER NOT NULL CHECK(typeof(occurred_at_ms)='integer' AND occurred_at_ms>=0),
 received_at_ms INTEGER NOT NULL CHECK(typeof(received_at_ms)='integer' AND received_at_ms BETWEEN occurred_at_ms AND occurred_at_ms+60000 AND received_at_ms<=9007199081940991),
 expires_at_ms INTEGER NOT NULL CHECK(typeof(expires_at_ms)='integer' AND expires_at_ms=received_at_ms+172800000),
 award INTEGER NOT NULL CHECK(typeof(award)='integer' AND award BETWEEN 1 AND 100),
 daily_cap INTEGER NOT NULL CHECK(typeof(daily_cap)='integer' AND daily_cap BETWEEN award AND 1000),
 min_interval_seconds INTEGER NOT NULL CHECK(typeof(min_interval_seconds)='integer' AND min_interval_seconds BETWEEN 30 AND 86400),
 outcome TEXT NOT NULL CHECK(outcome IN ('earned','duplicate','cooldown','user-cap','balance-cap','site-cap')),
 PRIMARY KEY(site_id,channel_user_id,message_id),
 UNIQUE(site_id,delivery_hash)
);
CREATE INDEX IF NOT EXISTS twitch_managed_loyalty_receipt_user ON twitch_managed_chatbot_loyalty_receipts(site_id,user_id,received_at_ms);
CREATE INDEX IF NOT EXISTS twitch_managed_loyalty_receipt_expiry ON twitch_managed_chatbot_loyalty_receipts(site_id,expires_at_ms);
CREATE TRIGGER IF NOT EXISTS twitch_managed_loyalty_receipt_guard
BEFORE INSERT ON twitch_managed_chatbot_loyalty_receipts
WHEN NOT EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_activations a JOIN twitch_managed_bot_registrations r ON r.attempt_id=a.attempt_id
 WHERE a.site_id=NEW.site_id AND a.channel_user_id=NEW.channel_user_id AND a.attempt_id=NEW.attempt_id AND a.activation_version=NEW.activation_version
 AND a.draft_revision=NEW.draft_revision AND a.paused=0 AND a.activated_at_ms<=NEW.occurred_at_ms
 AND a.bot_user_id<>NEW.user_id AND r.site_id=a.site_id AND r.state='verified' AND r.version=a.registration_version AND r.subscription_id=a.subscription_id
 AND json_type(a.compiled_commands_json,'$.managedLoyaltyV1.enabled')='true'
 AND json_extract(a.compiled_commands_json,'$.managedLoyaltyV1.award')=NEW.award
 AND json_extract(a.compiled_commands_json,'$.managedLoyaltyV1.dailyCap')=NEW.daily_cap
 AND json_extract(a.compiled_commands_json,'$.managedLoyaltyV1.minIntervalSeconds')=NEW.min_interval_seconds)
 OR EXISTS(SELECT 1 FROM bot_connections b WHERE b.site_id=NEW.site_id AND b.status<>'revoked')
 OR EXISTS(SELECT 1 FROM chatbot_subscriptions s WHERE s.site_id=NEW.site_id)
 OR EXISTS(SELECT 1 FROM twitch_managed_chatbot_loyalty_limits WHERE site_id=NEW.site_id AND
 (retained_count>=1500 OR utc_day>NEW.received_at_ms/86400000 OR (utc_day=NEW.received_at_ms/86400000 AND (admitted_count>=500 OR shared_cap=1))))
 OR EXISTS(SELECT 1 FROM twitch_managed_chatbot_loyalty_receipts WHERE site_id=NEW.site_id AND user_id=NEW.user_id AND received_at_ms>NEW.received_at_ms-NEW.min_interval_seconds*1000)
 OR (NEW.outcome='earned' AND (
  EXISTS(SELECT 1 FROM chatbot_loyalty_ledger e WHERE e.site_id=NEW.site_id AND e.platform='twitch' AND e.user_id=NEW.user_id AND e.source_key='activity:'||NEW.message_id)
  OR EXISTS(SELECT 1 FROM chatbot_loyalty_ledger e WHERE e.site_id=NEW.site_id AND e.platform='twitch' AND e.user_id=NEW.user_id AND e.kind='earn' AND e.created_at_ms>NEW.received_at_ms-NEW.min_interval_seconds*1000)
  OR COALESCE((SELECT sum(e.delta) FROM chatbot_loyalty_ledger e WHERE e.site_id=NEW.site_id AND e.platform='twitch' AND e.user_id=NEW.user_id AND e.kind='earn' AND e.earn_day=NEW.received_at_ms/86400000),0)+NEW.award>NEW.daily_cap))
BEGIN SELECT RAISE(ABORT,'invalid_managed_loyalty_receipt'); END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_loyalty_append_earn
AFTER INSERT ON twitch_managed_chatbot_loyalty_receipts WHEN NEW.outcome='earned'
BEGIN
 INSERT INTO chatbot_loyalty_ledger(site_id,platform,user_id,source_key,kind,delta,balance_after,created_at_ms,earn_day)
 VALUES(NEW.site_id,'twitch',NEW.user_id,'activity:'||NEW.message_id,'earn',NEW.award,
  COALESCE((SELECT balance FROM chatbot_loyalty_balances WHERE site_id=NEW.site_id AND platform='twitch' AND user_id=NEW.user_id),0)+NEW.award,
  NEW.received_at_ms,NEW.received_at_ms/86400000);
END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_loyalty_receipt_increment_limit
AFTER INSERT ON twitch_managed_chatbot_loyalty_receipts
BEGIN
 INSERT INTO twitch_managed_chatbot_loyalty_limits(site_id,utc_day,admitted_count,retained_count,shared_cap)
 VALUES(NEW.site_id,NEW.received_at_ms/86400000,1,1,CASE WHEN NEW.outcome='site-cap' THEN 1 ELSE 0 END)
 ON CONFLICT(site_id) DO UPDATE SET admitted_count=CASE WHEN utc_day=excluded.utc_day THEN admitted_count+1 ELSE 1 END,
  utc_day=excluded.utc_day,retained_count=retained_count+1,shared_cap=excluded.shared_cap;
END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_loyalty_receipt_decrement_limit
AFTER DELETE ON twitch_managed_chatbot_loyalty_receipts
BEGIN
 UPDATE twitch_managed_chatbot_loyalty_limits SET retained_count=retained_count-1 WHERE site_id=OLD.site_id;
END;
CREATE TRIGGER IF NOT EXISTS twitch_managed_loyalty_receipt_immutable
BEFORE UPDATE ON twitch_managed_chatbot_loyalty_receipts
BEGIN SELECT RAISE(ABORT,'immutable_managed_loyalty_receipt'); END;
