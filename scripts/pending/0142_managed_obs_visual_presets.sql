-- Additive, tenant-owned opt-in alert appearance only; existing OBS URL, token,
-- event, sound, TTS, duration, and all other feature state are untouched.
CREATE TABLE IF NOT EXISTS managed_obs_visual_presets (
 site_id TEXT NOT NULL,
 overlay_id TEXT NOT NULL CHECK(overlay_id='main'),
 token_hash TEXT NOT NULL CHECK(length(token_hash)=64 AND token_hash NOT GLOB '*[^a-f0-9]*'),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 preset TEXT NOT NULL CHECK(preset IN ('original','compact-contrast','large-contrast')),
 version INTEGER NOT NULL CHECK(typeof(version)='integer' AND version BETWEEN 1 AND 1000000000),
 updated_at_ms INTEGER NOT NULL CHECK(typeof(updated_at_ms)='integer' AND updated_at_ms>=0),
 PRIMARY KEY(site_id,overlay_id),
 FOREIGN KEY(site_id,overlay_id) REFERENCES chatbot_overlay_tokens(site_id,overlay_id) ON DELETE CASCADE
);
