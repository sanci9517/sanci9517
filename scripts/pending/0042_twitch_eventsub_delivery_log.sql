-- Manual-only, additive EventSub notification receipt and safe event projection.
-- This is intentionally excluded from automatic Wrangler migrations.
CREATE TABLE IF NOT EXISTS twitch_eventsub_events (
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  message_id TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK (event_type IN ('stream.online','stream.offline','channel.update')),
  broadcaster_id TEXT NOT NULL,
  occurred_at TEXT NOT NULL,
  received_at TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  event_json TEXT NOT NULL CHECK (json_valid(event_json) AND length(event_json) <= 4096),
  PRIMARY KEY (site_id,message_id)
);
CREATE INDEX IF NOT EXISTS twitch_eventsub_events_recent
  ON twitch_eventsub_events(site_id,received_at DESC,message_id DESC);
CREATE INDEX IF NOT EXISTS twitch_eventsub_events_expiry
  ON twitch_eventsub_events(expires_at);
