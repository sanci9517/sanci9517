-- INT-011: additive native Twitch Channel Points redemption EventSub support.
-- The deployed seven-type table (0046) is unchanged. The new type never
-- creates/redeems/refunds points or retains user input/name/identity.
CREATE TABLE IF NOT EXISTS chatbot_provider_redemption_subscriptions (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 event_type TEXT NOT NULL CHECK(event_type='channel.channel_points_custom_reward_redemption.add'),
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
CREATE VIEW IF NOT EXISTS chatbot_provider_event_subscriptions_all AS
 SELECT site_id,event_type,provider_subscription_id,connection_id,broadcaster_id,callback,generation,status,updated_at,enabled_at
 FROM chatbot_provider_event_subscriptions
 UNION ALL
 SELECT site_id,event_type,provider_subscription_id,connection_id,broadcaster_id,callback,generation,status,updated_at,enabled_at
 FROM chatbot_provider_redemption_subscriptions;

-- Store only the reward identifier and amount against the hashed redemption
-- occurrence. Unique message ID also fences changed deliveries.
CREATE TABLE IF NOT EXISTS chatbot_provider_redemption_receipts (
 site_id TEXT NOT NULL,
 delivery_id TEXT NOT NULL CHECK(length(delivery_id)=71 AND substr(delivery_id,1,7)='redeem_' AND substr(delivery_id,8) NOT GLOB '*[^0-9a-f]*'),
 provider_message_id TEXT NOT NULL CHECK(length(provider_message_id) BETWEEN 1 AND 128),
 reward_id TEXT NOT NULL CHECK(length(reward_id) BETWEEN 1 AND 128 AND reward_id NOT GLOB '*[^A-Za-z0-9_-]*'),
 amount INTEGER NOT NULL CHECK(typeof(amount)='integer' AND amount BETWEEN 1 AND 1000000000),
 PRIMARY KEY(site_id,delivery_id),
 UNIQUE(site_id,provider_message_id),
 FOREIGN KEY(site_id,delivery_id) REFERENCES chatbot_provider_event_receipts(site_id,delivery_id) ON DELETE CASCADE
);

-- Fence the receipt, actual reward reference, exact bounded snapshot, current
-- owner consent and subscription together at durable flow reservation.
CREATE TRIGGER IF NOT EXISTS chatbot_provider_redemption_flow_guard
BEFORE INSERT ON chatbot_flow_runs
WHEN json_extract(NEW.trigger_json,'$.kind')='channel.channel_points_custom_reward_redemption.add'
 AND NOT EXISTS (
   SELECT 1 FROM chatbot_provider_event_receipts r
   JOIN chatbot_provider_redemption_receipts n ON n.site_id=r.site_id AND n.delivery_id=r.delivery_id
   JOIN chatbot_provider_redemption_subscriptions p ON p.site_id=r.site_id AND p.event_type=r.event_type AND p.provider_subscription_id=r.provider_subscription_id
   JOIN site_twitch_connections t ON t.site_id=p.site_id AND t.id=p.connection_id AND t.broadcaster_id=p.broadcaster_id
   JOIN bot_connections b ON b.site_id=r.site_id AND b.channel_id=r.broadcaster_id AND b.bot_user_id=r.bot_user_id
   JOIN chatbot_subscriptions s ON s.site_id=r.site_id AND s.broadcaster_id=r.broadcaster_id AND s.bot_id=r.bot_user_id
   WHERE r.site_id=NEW.site_id AND r.delivery_id=NEW.occurrence_id AND r.event_type=json_extract(NEW.trigger_json,'$.kind')
     AND r.broadcaster_id=NEW.channel_id AND r.bot_user_id=NEW.bot_user_id AND r.revision=NEW.revision
     AND r.occurred_at=NEW.occurred_at AND p.status='enabled' AND t.status='connected' AND b.status='connected' AND s.status='enabled'
     AND t.broadcaster_id=NEW.channel_id
     AND (json_type(NEW.trigger_json,'$.reference') IS NULL OR
          (json_type(NEW.trigger_json,'$.reference')='text' AND json_extract(NEW.trigger_json,'$.reference')=n.reward_id))
     AND json_type(NEW.variables_json)='object'
     AND NOT EXISTS(SELECT 1 FROM json_each(NEW.variables_json)
        WHERE NOT ((key='event.reward_id' AND type='text' AND value=n.reward_id) OR
                   (key='event.amount' AND type='integer' AND value=n.amount)))
     AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END)
        WHERE value IN ('channel:read:redemptions','channel:manage:redemptions'))
 )
BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER IF NOT EXISTS chatbot_provider_redemption_flow_disable
AFTER UPDATE OF status ON chatbot_provider_redemption_subscriptions
WHEN OLD.status='enabled' AND NEW.status<>'enabled'
BEGIN
 UPDATE chatbot_flow_runs SET status='cancelled',lease_token=NULL,lease_until=NULL
 WHERE site_id=OLD.site_id AND status='active' AND json_extract(trigger_json,'$.kind')=OLD.event_type;
END;
CREATE TRIGGER IF NOT EXISTS chatbot_provider_redemption_flow_delete
AFTER DELETE ON chatbot_provider_redemption_subscriptions
BEGIN
 UPDATE chatbot_flow_runs SET status='cancelled',lease_token=NULL,lease_until=NULL
 WHERE site_id=OLD.site_id AND status='active' AND json_extract(trigger_json,'$.kind')=OLD.event_type;
END;
