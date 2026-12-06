-- Additive, review-only. Requires 0041 and 0042 before applying. Do not enable feature flags
-- until the runtime and both schemas are verified.
CREATE TABLE IF NOT EXISTS community_round_options (
 round_id TEXT PRIMARY KEY REFERENCES community_rounds(id),
 capacity INTEGER NOT NULL CHECK(capacity BETWEEN 1 AND 500),
 required_role TEXT NOT NULL CHECK(required_role IN ('all','subscriber','vip','moderator'))
);
CREATE TABLE IF NOT EXISTS community_giveaway_snapshots (
 round_id TEXT PRIMARY KEY REFERENCES community_rounds(id),
 snapshot_id TEXT NOT NULL UNIQUE,
 closed_at INTEGER NOT NULL,
 eligible_count INTEGER NOT NULL CHECK(eligible_count BETWEEN 0 AND 500)
);
CREATE TABLE IF NOT EXISTS community_giveaway_snapshot_entries (
 round_id TEXT NOT NULL REFERENCES community_giveaway_snapshots(round_id),
 participant_id TEXT NOT NULL,
 login TEXT NOT NULL,
 joined_at INTEGER NOT NULL,
 PRIMARY KEY(round_id,participant_id)
);
CREATE TABLE IF NOT EXISTS community_giveaway_draw_audit (
 draw_id TEXT PRIMARY KEY REFERENCES community_draws(id),
 round_id TEXT NOT NULL REFERENCES community_giveaway_snapshots(round_id),
 draw_number INTEGER NOT NULL CHECK(draw_number BETWEEN 1 AND 500),
 algorithm TEXT NOT NULL CHECK(algorithm='sha256-rejection-v1'),
 seed TEXT NOT NULL,
 snapshot_digest TEXT NOT NULL,
 candidate_digest TEXT NOT NULL,
 candidate_count INTEGER NOT NULL CHECK(candidate_count BETWEEN 1 AND 500),
 selected_index INTEGER NOT NULL CHECK(selected_index>=0 AND selected_index<candidate_count),
 published_by TEXT,
 UNIQUE(round_id,draw_number)
);
CREATE INDEX IF NOT EXISTS community_giveaway_draw_audit_round
 ON community_giveaway_draw_audit(round_id,draw_number);
-- 0042's bounded signed transition log is used only for the current channel/open epoch.
CREATE INDEX IF NOT EXISTS twitch_eventsub_events_community_stream
 ON twitch_eventsub_events(site_id,broadcaster_id,occurred_at DESC,received_at DESC)
 WHERE event_type IN ('stream.online','stream.offline');
