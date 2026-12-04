-- Additive; the default runtime remains disabled until readiness and activation are verified.
CREATE TABLE IF NOT EXISTS community_rounds (
 id TEXT PRIMARY KEY, site_id TEXT NOT NULL REFERENCES sites(id),
 kind TEXT NOT NULL CHECK(kind IN ('game','giveaway')),
 rehearsal INTEGER NOT NULL CHECK(rehearsal IN (0,1)),
 title TEXT NOT NULL, rules TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL CHECK(status IN ('draft','open','closed')),
 created_at INTEGER NOT NULL, created_by TEXT NOT NULL,
 opened_at INTEGER, deadline_at INTEGER, closed_at INTEGER
);
CREATE INDEX IF NOT EXISTS community_rounds_owner
 ON community_rounds(site_id, kind, rehearsal, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS community_rounds_open
 ON community_rounds(site_id, kind, rehearsal) WHERE status='open';

CREATE TABLE IF NOT EXISTS community_entries (
 round_id TEXT NOT NULL REFERENCES community_rounds(id),
 participant_id TEXT NOT NULL, login TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('waiting','left','called')),
 joined_at INTEGER NOT NULL, event_at INTEGER NOT NULL,
 PRIMARY KEY (round_id, participant_id)
);
CREATE INDEX IF NOT EXISTS community_entries_order
 ON community_entries(round_id, status, joined_at, participant_id);

CREATE TABLE IF NOT EXISTS community_draws (
 id TEXT PRIMARY KEY, round_id TEXT NOT NULL,
 participant_id TEXT NOT NULL, drawn_at INTEGER NOT NULL,
 drawn_by TEXT NOT NULL, published_at INTEGER,
 FOREIGN KEY (round_id, participant_id) REFERENCES community_entries(round_id, participant_id),
 UNIQUE(round_id, participant_id)
);
CREATE INDEX IF NOT EXISTS community_draws_audit ON community_draws(round_id, drawn_at DESC);
CREATE TABLE IF NOT EXISTS community_chat_receipts (
 site_id TEXT NOT NULL, message_id TEXT NOT NULL, expires_at INTEGER NOT NULL,
 PRIMARY KEY(site_id,message_id)
);
CREATE INDEX IF NOT EXISTS community_chat_receipts_expiry ON community_chat_receipts(expires_at);
