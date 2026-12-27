-- OBS-008: one reported visual display per explicitly confirmed synthetic test.
-- Review-only additive migration: does not modify existing events or tokens.
CREATE TABLE IF NOT EXISTS managed_obs_test_display_receipts (
 site_id TEXT NOT NULL,overlay_id TEXT NOT NULL CHECK(overlay_id='main'),event_id TEXT NOT NULL,
 reported_at_ms INTEGER NOT NULL CHECK(typeof(reported_at_ms)='integer' AND reported_at_ms>=0),
 PRIMARY KEY(site_id,overlay_id,event_id),
 FOREIGN KEY(site_id,overlay_id,event_id) REFERENCES chatbot_overlay_events(site_id,overlay_id,event_id) ON DELETE CASCADE
);
