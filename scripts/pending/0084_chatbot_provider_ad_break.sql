-- Review-only, additive ad-break observation. No ad creation, billing or user settings.
CREATE TABLE IF NOT EXISTS chatbot_provider_ad_subscriptions (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 event_type TEXT NOT NULL CHECK(event_type='channel.ad_break.begin'),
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
CREATE TABLE IF NOT EXISTS chatbot_provider_ad_receipts (
 site_id TEXT NOT NULL,
 delivery_id TEXT NOT NULL CHECK(length(delivery_id)=69 AND substr(delivery_id,1,5)='adv1_' AND substr(delivery_id,6) NOT GLOB '*[^0-9a-f]*'),
 provider_message_id TEXT NOT NULL CHECK(length(provider_message_id) BETWEEN 1 AND 128),
 duration_seconds INTEGER NOT NULL CHECK(typeof(duration_seconds)='integer' AND duration_seconds BETWEEN 1 AND 3600),
 is_automatic INTEGER NOT NULL CHECK(typeof(is_automatic)='integer' AND is_automatic IN (0,1)),
 PRIMARY KEY(site_id,delivery_id),
 UNIQUE(site_id,provider_message_id),
 FOREIGN KEY(site_id,delivery_id) REFERENCES chatbot_provider_event_receipts(site_id,delivery_id) ON DELETE CASCADE
);
CREATE TRIGGER IF NOT EXISTS chatbot_provider_ad_receipt_immutable
BEFORE UPDATE ON chatbot_provider_ad_receipts
BEGIN SELECT RAISE(ABORT,'AD_BREAK_RECEIPT_IMMUTABLE'); END;
CREATE TRIGGER IF NOT EXISTS chatbot_provider_ad_flow_guard
BEFORE INSERT ON chatbot_flow_runs
WHEN json_extract(NEW.trigger_json,'$.kind')='channel.ad_break.begin'
 AND NOT EXISTS (
   SELECT 1 FROM chatbot_provider_event_receipts r
   JOIN chatbot_provider_ad_receipts n ON n.site_id=r.site_id AND n.delivery_id=r.delivery_id
   JOIN chatbot_provider_ad_subscriptions p ON p.site_id=r.site_id AND p.event_type=r.event_type AND p.provider_subscription_id=r.provider_subscription_id
   JOIN site_twitch_connections t ON t.site_id=p.site_id AND t.id=p.connection_id AND t.broadcaster_id=p.broadcaster_id
   JOIN bot_connections b ON b.site_id=r.site_id AND b.channel_id=r.broadcaster_id AND b.bot_user_id=r.bot_user_id
   JOIN chatbot_subscriptions s ON s.site_id=r.site_id AND s.broadcaster_id=r.broadcaster_id AND s.bot_id=r.bot_user_id
   WHERE r.site_id=NEW.site_id AND r.delivery_id=NEW.occurrence_id AND r.event_type=json_extract(NEW.trigger_json,'$.kind')
     AND r.broadcaster_id=NEW.channel_id AND r.bot_user_id=NEW.bot_user_id AND r.revision=NEW.revision
     AND r.occurred_at=NEW.occurred_at AND p.status='enabled' AND t.status='connected' AND b.status='connected' AND s.status='enabled'
     AND t.broadcaster_id=NEW.channel_id AND json_type(NEW.trigger_json,'$.reference') IS NULL
     AND json_type(NEW.variables_json)='object'
     AND NOT EXISTS(SELECT 1 FROM json_each(NEW.variables_json)
        WHERE COALESCE((key='event.ad_duration_seconds' AND type='integer' AND value=n.duration_seconds) OR
          (key='event.ad_is_automatic' AND type=CASE n.is_automatic WHEN 1 THEN 'true' ELSE 'false' END),0)=0)
     AND json_type(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END)='array'
     AND NOT EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type<>'text')
     AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE value='channel:read:ads')
 )
BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER IF NOT EXISTS chatbot_provider_ad_flow_disable
AFTER UPDATE OF status ON chatbot_provider_ad_subscriptions
WHEN OLD.status='enabled' AND NEW.status<>'enabled'
BEGIN
 UPDATE chatbot_flow_runs SET status='cancelled',lease_token=NULL,lease_until=NULL
 WHERE site_id=OLD.site_id AND status='active' AND json_extract(trigger_json,'$.kind')=OLD.event_type;
END;
CREATE TRIGGER IF NOT EXISTS chatbot_provider_ad_flow_delete
AFTER DELETE ON chatbot_provider_ad_subscriptions
BEGIN
 UPDATE chatbot_flow_runs SET status='cancelled',lease_token=NULL,lease_until=NULL
 WHERE site_id=OLD.site_id AND status='active' AND json_extract(trigger_json,'$.kind')=OLD.event_type;
END;
