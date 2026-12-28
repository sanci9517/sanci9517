-- Additive, review-only. Explicit per-source OBS consent; no provider or chat effect.
CREATE TABLE IF NOT EXISTS managed_provider_overlay_grants (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 event_type TEXT NOT NULL CHECK(event_type IN ('channel.follow','channel.subscribe','channel.subscription.gift','channel.cheer')),
 source_attempt_id TEXT NOT NULL,
 actor_id TEXT NOT NULL,
 enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
 version INTEGER NOT NULL CHECK(typeof(version)='integer' AND version>=1),
 changed_at_ms INTEGER NOT NULL CHECK(typeof(changed_at_ms)='integer' AND changed_at_ms>=0),
 PRIMARY KEY(site_id,event_type)
);
CREATE TABLE IF NOT EXISTS managed_provider_overlay_receipts (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 delivery_hash TEXT NOT NULL CHECK(length(delivery_hash)=64),
 event_id TEXT NOT NULL UNIQUE,
 received_at_ms INTEGER NOT NULL CHECK(typeof(received_at_ms)='integer' AND received_at_ms>=0),
 PRIMARY KEY(site_id,delivery_hash)
);
CREATE INDEX IF NOT EXISTS managed_provider_overlay_receipt_site_time ON managed_provider_overlay_receipts(site_id,received_at_ms);
CREATE INDEX IF NOT EXISTS managed_provider_overlay_receipt_time ON managed_provider_overlay_receipts(received_at_ms);
