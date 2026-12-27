-- Review-only, additive Hype Train progress observation. No contributor identity, billing or user settings.
CREATE TABLE IF NOT EXISTS chatbot_provider_hype_progress_subscriptions (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 event_type TEXT NOT NULL CHECK(event_type='channel.hype_train.progress'),
 provider_subscription_id TEXT UNIQUE,
 connection_id TEXT NOT NULL,
 broadcaster_id TEXT NOT NULL,
 callback TEXT NOT NULL,
 generation TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('registering','webhook_callback_verification_pending','enabled','revoked','deleting','uncertain')),
 updated_at INTEGER NOT NULL,
 enabled_at INTEGER,
 PRIMARY KEY(site_id,event_type),
 CHECK(status<>'enabled' OR (provider_subscription_id IS NOT NULL AND enabled_at IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS chatbot_provider_hype_progress_receipts (
 site_id TEXT NOT NULL,
 delivery_id TEXT NOT NULL CHECK(length(delivery_id)=69 AND substr(delivery_id,1,5)='hpv1_' AND substr(delivery_id,6) NOT GLOB '*[^0-9a-f]*'),
 provider_message_id TEXT NOT NULL CHECK(length(provider_message_id) BETWEEN 1 AND 128),
 train_key TEXT NOT NULL CHECK(length(train_key)=69 AND substr(train_key,1,5)='htv1_' AND substr(train_key,6) NOT GLOB '*[^0-9a-f]*'),
 total INTEGER NOT NULL CHECK(typeof(total)='integer' AND total BETWEEN 1 AND 1000000000),
 level INTEGER NOT NULL CHECK(typeof(level)='integer' AND level BETWEEN 1 AND 1000000),
 progress INTEGER NOT NULL CHECK(typeof(progress)='integer' AND progress BETWEEN 0 AND total),
 goal INTEGER NOT NULL CHECK(typeof(goal)='integer' AND goal BETWEEN 1 AND 1000000000),
 is_shared INTEGER NOT NULL CHECK(typeof(is_shared)='integer' AND is_shared IN (0,1)),
 PRIMARY KEY(site_id,delivery_id),
 UNIQUE(site_id,provider_message_id),
 UNIQUE(site_id,train_key,total),
 FOREIGN KEY(site_id,delivery_id) REFERENCES chatbot_provider_event_receipts(site_id,delivery_id) ON DELETE CASCADE
);
CREATE TRIGGER IF NOT EXISTS chatbot_provider_hype_progress_monotonic
BEFORE INSERT ON chatbot_provider_hype_progress_receipts
WHEN EXISTS(SELECT 1 FROM chatbot_provider_hype_progress_receipts
 WHERE site_id=NEW.site_id AND train_key=NEW.train_key AND total>=NEW.total)
BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER IF NOT EXISTS chatbot_provider_hype_progress_receipt_immutable
BEFORE UPDATE ON chatbot_provider_hype_progress_receipts
BEGIN SELECT RAISE(ABORT,'HYPE_PROGRESS_RECEIPT_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS chatbot_provider_hype_progress_flow_guard
BEFORE INSERT ON chatbot_flow_runs
WHEN json_extract(NEW.trigger_json,'$.kind')='channel.hype_train.progress'
 AND NOT EXISTS (
   SELECT 1 FROM chatbot_provider_event_receipts r
   JOIN chatbot_provider_hype_progress_receipts n ON n.site_id=r.site_id AND n.delivery_id=r.delivery_id
   JOIN chatbot_provider_hype_progress_subscriptions p ON p.site_id=r.site_id AND p.event_type=r.event_type AND p.provider_subscription_id=r.provider_subscription_id
   JOIN site_twitch_connections t ON t.site_id=p.site_id AND t.id=p.connection_id AND t.broadcaster_id=p.broadcaster_id
   JOIN bot_connections b ON b.site_id=r.site_id AND b.channel_id=r.broadcaster_id AND b.bot_user_id=r.bot_user_id
   JOIN chatbot_subscriptions s ON s.site_id=r.site_id AND s.broadcaster_id=r.broadcaster_id AND s.bot_id=r.bot_user_id
   WHERE r.site_id=NEW.site_id AND r.delivery_id=NEW.occurrence_id AND r.event_type=json_extract(NEW.trigger_json,'$.kind')
     AND r.broadcaster_id=NEW.channel_id AND r.bot_user_id=NEW.bot_user_id AND r.revision=NEW.revision
     AND r.occurred_at=NEW.occurred_at AND p.status='enabled' AND t.status='connected' AND b.status='connected' AND s.status='enabled'
     AND t.broadcaster_id=NEW.channel_id AND json_type(NEW.trigger_json,'$.reference') IS NULL
     AND json_type(NEW.variables_json)='object'
     AND NOT EXISTS(SELECT 1 FROM json_each(NEW.variables_json)
        WHERE COALESCE((key='event.amount' AND type='integer' AND value=n.total) OR
          (key='event.level' AND type='integer' AND value=n.level) OR
          (key='event.hype_progress' AND type='integer' AND value=n.progress) OR
          (key='event.hype_goal' AND type='integer' AND value=n.goal) OR
          (key='event.hype_is_shared' AND type=CASE n.is_shared WHEN 1 THEN 'true' ELSE 'false' END),0)=0)
     AND json_type(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END)='array'
     AND NOT EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type<>'text')
     AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE value='channel:read:hype_train')
 )
BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER IF NOT EXISTS chatbot_provider_hype_progress_flow_disable
AFTER UPDATE OF status ON chatbot_provider_hype_progress_subscriptions
WHEN OLD.status='enabled' AND NEW.status<>'enabled'
BEGIN
 UPDATE chatbot_flow_runs SET status='cancelled',lease_token=NULL,lease_until=NULL
 WHERE site_id=OLD.site_id AND status='active' AND json_extract(trigger_json,'$.kind')=OLD.event_type;
END;
CREATE TRIGGER IF NOT EXISTS chatbot_provider_hype_progress_flow_delete
AFTER DELETE ON chatbot_provider_hype_progress_subscriptions
BEGIN
 UPDATE chatbot_flow_runs SET status='cancelled',lease_token=NULL,lease_until=NULL
 WHERE site_id=OLD.site_id AND status='active' AND json_extract(trigger_json,'$.kind')=OLD.event_type;
END;
