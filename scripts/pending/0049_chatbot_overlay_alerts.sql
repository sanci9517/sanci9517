-- CB-08: explicit, tenant-scoped browser-source presentation configuration.
-- No credentials, remote media URLs, arbitrary provider payloads or audio files.
CREATE TABLE IF NOT EXISTS chatbot_overlay_settings (
  site_id TEXT NOT NULL,
  overlay_id TEXT NOT NULL,
  sound TEXT NOT NULL DEFAULT 'off' CHECK(sound IN ('off','chime')),
  tts INTEGER NOT NULL DEFAULT 0 CHECK(tts IN (0,1)),
  muted INTEGER NOT NULL DEFAULT 0 CHECK(muted IN (0,1)),
  volume INTEGER NOT NULL DEFAULT 35 CHECK(typeof(volume)='integer' AND volume BETWEEN 0 AND 100),
  duration_ms INTEGER NOT NULL DEFAULT 5000 CHECK(typeof(duration_ms)='integer' AND duration_ms BETWEEN 3000 AND 10000),
  locale TEXT NOT NULL DEFAULT 'hu-HU' CHECK(locale IN ('hu-HU','en-US')),
  updated_at_ms INTEGER NOT NULL,
  PRIMARY KEY(site_id,overlay_id),
  FOREIGN KEY(site_id,overlay_id) REFERENCES chatbot_overlay_tokens(site_id,overlay_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS chatbot_overlay_event_details (
  site_id TEXT NOT NULL,
  overlay_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  display_text TEXT CHECK(display_text IS NULL OR length(display_text) BETWEEN 1 AND 120),
  amount INTEGER CHECK(amount IS NULL OR (typeof(amount)='integer' AND amount BETWEEN 0 AND 1000000000)),
  PRIMARY KEY(site_id,overlay_id,event_id),
  FOREIGN KEY(site_id,overlay_id,event_id) REFERENCES chatbot_overlay_events(site_id,overlay_id,event_id) ON DELETE CASCADE,
  CHECK(display_text IS NOT NULL OR amount IS NOT NULL)
);
