-- Manual-only additive provider EventSub inbox and tenant-bound dispatch fence.
-- Existing native EventSub and chatbot chat subscriptions are left untouched.
CREATE TABLE IF NOT EXISTS chatbot_provider_event_subscriptions (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 event_type TEXT NOT NULL CHECK(event_type IN ('channel.raid','channel.follow','channel.subscribe','channel.subscription.message','channel.cheer','stream.online','stream.offline')),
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
CREATE TABLE IF NOT EXISTS chatbot_provider_event_receipts (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 delivery_id TEXT NOT NULL,
 provider_subscription_id TEXT NOT NULL,
 broadcaster_id TEXT NOT NULL,
 bot_user_id TEXT NOT NULL,
 event_type TEXT NOT NULL,
 revision INTEGER NOT NULL,
 occurred_at INTEGER NOT NULL,
 received_at INTEGER NOT NULL,
 fingerprint TEXT NOT NULL,
 PRIMARY KEY(site_id,delivery_id)
);
CREATE INDEX IF NOT EXISTS chatbot_provider_receipt_budget ON chatbot_provider_event_receipts(site_id,received_at);
CREATE INDEX IF NOT EXISTS chatbot_provider_receipt_expiry ON chatbot_provider_event_receipts(received_at);
-- Do not depend solely on a pre-INSERT check: a concurrent unsubscribe, scope
-- change, pause or publish between inbox admission and reservation must not
-- admit an event into a different published revision or provider connection.
CREATE TRIGGER IF NOT EXISTS chatbot_provider_flow_guard
BEFORE INSERT ON chatbot_flow_runs
WHEN json_extract(NEW.trigger_json,'$.kind') IN ('channel.raid','channel.follow','channel.subscribe','channel.subscription.message','channel.cheer','stream.online','stream.offline')
 AND NOT EXISTS (
   SELECT 1 FROM chatbot_provider_event_receipts r
   JOIN chatbot_provider_event_subscriptions p ON p.site_id=r.site_id AND p.event_type=r.event_type AND p.provider_subscription_id=r.provider_subscription_id
   JOIN site_twitch_connections t ON t.site_id=p.site_id AND t.id=p.connection_id AND t.broadcaster_id=p.broadcaster_id
   JOIN chatbot_subscriptions s ON s.site_id=r.site_id AND s.broadcaster_id=r.broadcaster_id AND s.bot_id=r.bot_user_id
   WHERE r.site_id=NEW.site_id AND r.delivery_id=NEW.occurrence_id AND r.event_type=json_extract(NEW.trigger_json,'$.kind')
     AND r.broadcaster_id=NEW.channel_id AND r.bot_user_id=NEW.bot_user_id AND r.revision=NEW.revision
     AND r.occurred_at=NEW.occurred_at AND p.status='enabled' AND t.status='connected' AND s.status='enabled'
     AND t.broadcaster_id=NEW.channel_id
     AND (p.event_type IN ('channel.raid','stream.online','stream.offline') OR
        EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END)
        WHERE value=CASE p.event_type WHEN 'channel.follow' THEN 'moderator:read:followers' WHEN 'channel.cheer' THEN 'bits:read' ELSE 'channel:read:subscriptions' END))
 )
BEGIN SELECT RAISE(IGNORE); END;
CREATE TRIGGER IF NOT EXISTS chatbot_provider_flow_disable
AFTER UPDATE OF status ON chatbot_provider_event_subscriptions
WHEN OLD.status='enabled' AND NEW.status<>'enabled'
BEGIN
 UPDATE chatbot_flow_runs SET status='cancelled',lease_token=NULL,lease_until=NULL
 WHERE site_id=OLD.site_id AND status='active' AND json_extract(trigger_json,'$.kind')=OLD.event_type;
END;
CREATE TRIGGER IF NOT EXISTS chatbot_provider_flow_delete
AFTER DELETE ON chatbot_provider_event_subscriptions
BEGIN
 UPDATE chatbot_flow_runs SET status='cancelled',lease_token=NULL,lease_until=NULL
 WHERE site_id=OLD.site_id AND status='active' AND json_extract(trigger_json,'$.kind')=OLD.event_type;
END;
