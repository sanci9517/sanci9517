-- Manual-only additive Power-up subscriptions and minimized, immutable context.
-- No data rewrite, old constraint/view mutation, or monetary/loyalty ledger.
CREATE TABLE IF NOT EXISTS chatbot_provider_power_subscriptions (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 event_type TEXT NOT NULL CHECK(event_type IN ('channel.bits.use','channel.custom_power_up_redemption.add')),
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
CREATE VIEW IF NOT EXISTS chatbot_provider_event_subscriptions_v3 AS
 SELECT site_id,event_type,provider_subscription_id,connection_id,broadcaster_id,callback,generation,status,updated_at,enabled_at
 FROM chatbot_provider_event_subscriptions_v2
 UNION ALL
 SELECT site_id,event_type,provider_subscription_id,connection_id,broadcaster_id,callback,generation,status,updated_at,enabled_at
 FROM chatbot_provider_power_subscriptions;
CREATE TABLE IF NOT EXISTS chatbot_provider_power_receipts (
 site_id TEXT NOT NULL,
 delivery_id TEXT NOT NULL CHECK(length(delivery_id)=70 AND substr(delivery_id,1,6)='powv1_' AND substr(delivery_id,7) NOT GLOB '*[^0-9a-f]*'),
 provider_message_id TEXT NOT NULL CHECK(length(provider_message_id) BETWEEN 1 AND 128),
 amount INTEGER NOT NULL CHECK(typeof(amount)='integer' AND amount BETWEEN 0 AND 1000000000),
 reward_id TEXT CHECK(reward_id IS NULL OR (length(reward_id) BETWEEN 1 AND 128 AND reward_id NOT GLOB '*[^A-Za-z0-9_-]*')),
 power_type TEXT CHECK(power_type IS NULL OR power_type IN ('message_effect','celebration','gigantify_an_emote')),
 is_free INTEGER NOT NULL CHECK(typeof(is_free)='integer' AND is_free IN (0,1)),
 PRIMARY KEY(site_id,delivery_id),
 UNIQUE(site_id,provider_message_id),
 CHECK((reward_id IS NOT NULL AND power_type IS NULL) OR (reward_id IS NULL AND power_type IS NOT NULL AND is_free=0)),
 CHECK((is_free=1 AND amount=0) OR (is_free=0 AND amount>0)),
 FOREIGN KEY(site_id,delivery_id) REFERENCES chatbot_provider_event_receipts(site_id,delivery_id) ON DELETE CASCADE
);
CREATE TRIGGER IF NOT EXISTS chatbot_provider_power_receipt_immutable
BEFORE UPDATE ON chatbot_provider_power_receipts
BEGIN SELECT RAISE(ABORT,'POWER_EVENT_RECEIPT_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS chatbot_provider_power_flow_guard
BEFORE INSERT ON chatbot_flow_runs
WHEN json_extract(NEW.trigger_json,'$.kind') IN ('channel.bits.use','channel.custom_power_up_redemption.add')
 AND NOT EXISTS (
   SELECT 1 FROM chatbot_provider_event_receipts r
   JOIN chatbot_provider_power_receipts n ON n.site_id=r.site_id AND n.delivery_id=r.delivery_id
   JOIN chatbot_provider_power_subscriptions p ON p.site_id=r.site_id AND p.event_type=r.event_type AND p.provider_subscription_id=r.provider_subscription_id
   JOIN site_twitch_connections t ON t.site_id=p.site_id AND t.id=p.connection_id AND t.broadcaster_id=p.broadcaster_id
   JOIN bot_connections b ON b.site_id=r.site_id AND b.channel_id=r.broadcaster_id AND b.bot_user_id=r.bot_user_id
   JOIN chatbot_subscriptions s ON s.site_id=r.site_id AND s.broadcaster_id=r.broadcaster_id AND s.bot_id=r.bot_user_id
   WHERE r.site_id=NEW.site_id AND r.delivery_id=NEW.occurrence_id AND r.event_type=json_extract(NEW.trigger_json,'$.kind')
     AND r.broadcaster_id=NEW.channel_id AND r.bot_user_id=NEW.bot_user_id AND r.revision=NEW.revision
     AND r.occurred_at=NEW.occurred_at AND p.status='enabled' AND t.status='connected' AND b.status='connected' AND s.status='enabled'
     AND t.broadcaster_id=NEW.channel_id
     AND ((p.event_type='channel.bits.use' AND n.power_type IS NOT NULL AND n.reward_id IS NULL AND n.is_free=0 AND json_type(NEW.trigger_json,'$.reference') IS NULL)
        OR (p.event_type='channel.custom_power_up_redemption.add' AND n.reward_id IS NOT NULL AND n.power_type IS NULL AND
          (json_type(NEW.trigger_json,'$.reference') IS NULL OR (json_type(NEW.trigger_json,'$.reference')='text' AND json_extract(NEW.trigger_json,'$.reference')=n.reward_id))))
     AND json_type(NEW.variables_json)='object'
     AND NOT EXISTS(SELECT 1 FROM json_each(NEW.variables_json)
        WHERE NOT ((key='event.amount' AND type='integer' AND value=n.amount) OR
          (key='event.is_free' AND type=CASE n.is_free WHEN 1 THEN 'true' ELSE 'false' END) OR
          (key='event.reward_id' AND n.reward_id IS NOT NULL AND type='text' AND value=n.reward_id) OR
          (key='event.power_up_type' AND n.power_type IS NOT NULL AND type='text' AND value=n.power_type)))
     AND json_type(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END)='array'
     AND NOT EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type<>'text')
     AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END)
        WHERE value='bits:read' OR (p.event_type='channel.custom_power_up_redemption.add' AND value='channel:manage:power_ups'))
 )
BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER IF NOT EXISTS chatbot_provider_power_flow_disable
AFTER UPDATE OF status ON chatbot_provider_power_subscriptions
WHEN OLD.status='enabled' AND NEW.status<>'enabled'
BEGIN
 UPDATE chatbot_flow_runs SET status='cancelled',lease_token=NULL,lease_until=NULL
 WHERE site_id=OLD.site_id AND status='active' AND json_extract(trigger_json,'$.kind')=OLD.event_type;
END;
CREATE TRIGGER IF NOT EXISTS chatbot_provider_power_flow_delete
AFTER DELETE ON chatbot_provider_power_subscriptions
BEGIN
 UPDATE chatbot_flow_runs SET status='cancelled',lease_token=NULL,lease_until=NULL
 WHERE site_id=OLD.site_id AND status='active' AND json_extract(trigger_json,'$.kind')=OLD.event_type;
END;
