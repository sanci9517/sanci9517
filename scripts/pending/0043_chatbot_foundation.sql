-- Manual-only. Empty, additive, site-scoped chatbot foundation.
CREATE TABLE IF NOT EXISTS twitch_bot_oauth_states (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL, site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 state_hash TEXT NOT NULL UNIQUE, redirect_uri TEXT NOT NULL, code_verifier_ciphertext TEXT NOT NULL,
 code_verifier_iv TEXT NOT NULL, expires_at TEXT NOT NULL, used_at TEXT
);
CREATE INDEX IF NOT EXISTS twitch_bot_oauth_expiry ON twitch_bot_oauth_states(expires_at);
CREATE TABLE IF NOT EXISTS bot_connections (
 id TEXT PRIMARY KEY, site_id TEXT NOT NULL UNIQUE REFERENCES sites(id) ON DELETE CASCADE,
 connected_by_user_id TEXT NOT NULL, channel_id TEXT NOT NULL, bot_user_id TEXT NOT NULL, bot_login TEXT NOT NULL,
 access_token_ciphertext TEXT NOT NULL, access_token_iv TEXT NOT NULL,
 refresh_token_ciphertext TEXT NOT NULL, refresh_token_iv TEXT NOT NULL, scopes_json TEXT NOT NULL CHECK(json_valid(scopes_json)),
 access_token_expires_at TEXT NOT NULL, status TEXT NOT NULL, last_validated_at TEXT, updated_at TEXT NOT NULL,
 refresh_lock_token TEXT, refresh_lock_until TEXT, CHECK(channel_id<>bot_user_id)
);
CREATE INDEX IF NOT EXISTS chatbot_bot_validation ON bot_connections(status,last_validated_at);
CREATE TABLE IF NOT EXISTS chatbot_configs (
 site_id TEXT PRIMARY KEY REFERENCES sites(id) ON DELETE CASCADE,
 draft_revision INTEGER NOT NULL CHECK(draft_revision>=1), draft_json TEXT NOT NULL CHECK(json_valid(draft_json) AND length(draft_json)<=65536),
 active_revision INTEGER, active_json TEXT CHECK(active_json IS NULL OR (json_valid(active_json) AND length(active_json)<=65536)),
 paused INTEGER NOT NULL DEFAULT 1 CHECK(paused IN (0,1)), updated_at INTEGER NOT NULL,
 CHECK((active_revision IS NULL)=(active_json IS NULL))
);
CREATE TABLE IF NOT EXISTS chatbot_subscriptions (
 site_id TEXT PRIMARY KEY REFERENCES sites(id) ON DELETE CASCADE, subscription_id TEXT UNIQUE,
 broadcaster_id TEXT NOT NULL, bot_id TEXT NOT NULL, callback TEXT NOT NULL, status TEXT NOT NULL,
 updated_at INTEGER NOT NULL, CHECK(broadcaster_id<>bot_id)
);
CREATE TABLE IF NOT EXISTS chatbot_receipts (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE, message_id TEXT NOT NULL, delivery_id TEXT NOT NULL, nonce TEXT NOT NULL,
 received_at INTEGER NOT NULL, PRIMARY KEY(site_id,message_id), UNIQUE(site_id,delivery_id)
);
CREATE INDEX IF NOT EXISTS chatbot_receipt_budget ON chatbot_receipts(site_id,received_at);
CREATE INDEX IF NOT EXISTS chatbot_receipt_expiry ON chatbot_receipts(received_at);
CREATE TABLE IF NOT EXISTS chatbot_outbox (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE, message_id TEXT NOT NULL, revision INTEGER NOT NULL,
 command_id TEXT NOT NULL, user_id TEXT NOT NULL, created_at INTEGER NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('reserved','sent','dropped','rate_limited','rejected','uncertain','cancelled')),
 PRIMARY KEY(site_id,message_id)
);
CREATE INDEX IF NOT EXISTS chatbot_outbox_budget ON chatbot_outbox(site_id,created_at);
CREATE INDEX IF NOT EXISTS chatbot_outbox_cooldown ON chatbot_outbox(site_id,command_id,created_at);
