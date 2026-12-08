-- Review-only native EventSub correlation. Additive, no backfill or legacy
-- adoption. Existing receipt rows stay intact and are explicitly uncorrelated.
-- OAuth re-link rotates site_twitch_connections.id; ordinary refresh does not.
CREATE TABLE IF NOT EXISTS twitch_native_eventsub_attempts (
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK(event_type IN ('stream.online','stream.offline','channel.update')),
  attempt_id TEXT NOT NULL UNIQUE CHECK(length(attempt_id)=36),
  connection_id TEXT NOT NULL CHECK(length(connection_id) BETWEEN 1 AND 128),
  broadcaster_id TEXT NOT NULL CHECK(length(broadcaster_id) BETWEEN 1 AND 32),
  callback_url TEXT NOT NULL CHECK(length(callback_url) BETWEEN 1 AND 2048),
  client_id TEXT NOT NULL CHECK(length(client_id) BETWEEN 1 AND 2048),
  submitted_at_ms INTEGER NOT NULL CHECK(typeof(submitted_at_ms)='integer' AND submitted_at_ms>=0),
  state TEXT NOT NULL CHECK(state IN ('submitted','blocked','revoked','delete_pending','deleted')),
  create_subscription_id TEXT CHECK(create_subscription_id IS NULL OR (length(create_subscription_id) BETWEEN 1 AND 80 AND create_subscription_id NOT GLOB '*[^A-Za-z0-9-]*')),
  challenge_subscription_id TEXT CHECK(challenge_subscription_id IS NULL OR (length(challenge_subscription_id) BETWEEN 1 AND 80 AND challenge_subscription_id NOT GLOB '*[^A-Za-z0-9-]*')),
  challenge_delivery_id TEXT CHECK(challenge_delivery_id IS NULL OR length(challenge_delivery_id) BETWEEN 1 AND 128),
  PRIMARY KEY(site_id,event_type),
  CHECK((challenge_subscription_id IS NULL)=(challenge_delivery_id IS NULL)),
  CHECK(state<>'submitted' OR create_subscription_id IS NULL OR challenge_subscription_id IS NULL OR create_subscription_id=challenge_subscription_id)
);
ALTER TABLE twitch_eventsub_events ADD COLUMN correlation_attempt_id TEXT;
ALTER TABLE twitch_eventsub_events ADD COLUMN correlation_connection_id TEXT;
ALTER TABLE twitch_eventsub_events ADD COLUMN correlation_subscription_id TEXT;
