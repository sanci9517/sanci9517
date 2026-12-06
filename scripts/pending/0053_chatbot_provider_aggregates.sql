-- INT-011: privacy-minimal gifted subscription and Hype Train v2 triggers.
-- Keep deployed migrations/tables/views untouched. All new identities are
-- hashed occurrences, and no gifter/contributor names or content is stored.
CREATE TABLE IF NOT EXISTS chatbot_provider_aggregate_subscriptions (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 event_type TEXT NOT NULL CHECK(event_type IN ('channel.subscription.gift','channel.hype_train.begin','channel.hype_train.end')),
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
CREATE VIEW IF NOT EXISTS chatbot_provider_event_subscriptions_v2 AS
 SELECT site_id,event_type,provider_subscription_id,connection_id,broadcaster_id,callback,generation,status,updated_at,enabled_at
 FROM chatbot_provider_event_subscriptions_all
 UNION ALL
 SELECT site_id,event_type,provider_subscription_id,connection_id,broadcaster_id,callback,generation,status,updated_at,enabled_at
 FROM chatbot_provider_aggregate_subscriptions;

CREATE TABLE IF NOT EXISTS chatbot_provider_aggregate_receipts (
 site_id TEXT NOT NULL,
 delivery_id TEXT NOT NULL CHECK(length(delivery_id)=70 AND substr(delivery_id,1,6)='aggv1_' AND substr(delivery_id,7) NOT GLOB '*[^0-9a-f]*'),
 provider_message_id TEXT NOT NULL CHECK(length(provider_message_id) BETWEEN 1 AND 128),
 amount INTEGER NOT NULL CHECK(typeof(amount)='integer' AND amount BETWEEN 0 AND 1000000000),
 level INTEGER CHECK(level IS NULL OR (typeof(level)='integer' AND level BETWEEN 1 AND 1000000)),
 PRIMARY KEY(site_id,delivery_id),
 UNIQUE(site_id,provider_message_id),
 FOREIGN KEY(site_id,delivery_id) REFERENCES chatbot_provider_event_receipts(site_id,delivery_id) ON DELETE CASCADE
);

CREATE TRIGGER IF NOT EXISTS chatbot_provider_aggregate_flow_guard
BEFORE INSERT ON chatbot_flow_runs
WHEN json_extract(NEW.trigger_json,'$.kind') IN ('channel.subscription.gift','channel.hype_train.begin','channel.hype_train.end')
 AND NOT EXISTS (
   SELECT 1 FROM chatbot_provider_event_receipts r
   JOIN chatbot_provider_aggregate_receipts n ON n.site_id=r.site_id AND n.delivery_id=r.delivery_id
   JOIN chatbot_provider_aggregate_subscriptions p ON p.site_id=r.site_id AND p.event_type=r.event_type AND p.provider_subscription_id=r.provider_subscription_id
   JOIN site_twitch_connections t ON t.site_id=p.site_id AND t.id=p.connection_id AND t.broadcaster_id=p.broadcaster_id
   JOIN bot_connections b ON b.site_id=r.site_id AND b.channel_id=r.broadcaster_id AND b.bot_user_id=r.bot_user_id
   JOIN chatbot_subscriptions s ON s.site_id=r.site_id AND s.broadcaster_id=r.broadcaster_id AND s.bot_id=r.bot_user_id
   WHERE r.site_id=NEW.site_id AND r.delivery_id=NEW.occurrence_id AND r.event_type=json_extract(NEW.trigger_json,'$.kind')
     AND r.broadcaster_id=NEW.channel_id AND r.bot_user_id=NEW.bot_user_id AND r.revision=NEW.revision
     AND r.occurred_at=NEW.occurred_at AND p.status='enabled' AND t.status='connected' AND b.status='connected' AND s.status='enabled'
     AND t.broadcaster_id=NEW.channel_id
     AND json_type(NEW.trigger_json,'$.reference') IS NULL
     AND ((p.event_type='channel.subscription.gift' AND n.amount>=1 AND n.level IS NULL) OR
          (p.event_type IN ('channel.hype_train.begin','channel.hype_train.end') AND n.level IS NOT NULL))
     AND json_type(NEW.variables_json)='object'
     AND NOT EXISTS(SELECT 1 FROM json_each(NEW.variables_json)
        WHERE NOT ((key='event.amount' AND type='integer' AND value=n.amount) OR
                   (key='event.level' AND n.level IS NOT NULL AND type='integer' AND value=n.level)))
     AND json_type(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END)='array'
     AND NOT EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type<>'text')
     AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END)
        WHERE value=CASE p.event_type WHEN 'channel.subscription.gift' THEN 'channel:read:subscriptions' ELSE 'channel:read:hype_train' END)
 )
BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER IF NOT EXISTS chatbot_provider_aggregate_flow_disable
AFTER UPDATE OF status ON chatbot_provider_aggregate_subscriptions
WHEN OLD.status='enabled' AND NEW.status<>'enabled'
BEGIN
 UPDATE chatbot_flow_runs SET status='cancelled',lease_token=NULL,lease_until=NULL
 WHERE site_id=OLD.site_id AND status='active' AND json_extract(trigger_json,'$.kind')=OLD.event_type;
END;
CREATE TRIGGER IF NOT EXISTS chatbot_provider_aggregate_flow_delete
AFTER DELETE ON chatbot_provider_aggregate_subscriptions
BEGIN
 UPDATE chatbot_flow_runs SET status='cancelled',lease_token=NULL,lease_until=NULL
 WHERE site_id=OLD.site_id AND status='active' AND json_extract(trigger_json,'$.kind')=OLD.event_type;
END;
