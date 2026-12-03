PRAGMA foreign_keys = ON;

-- 0035: site-scoped YouTube/TikTok OAuth connection storage. Tokens are
-- application-encrypted before reaching D1. No credentials or profile rows
-- are migrated from legacy settings.
CREATE TABLE IF NOT EXISTS social_provider_connections (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE RESTRICT,
  connected_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  provider TEXT NOT NULL CHECK (provider IN ('youtube','tiktok')),
  account_id TEXT NOT NULL,
  account_name TEXT NOT NULL,
  avatar_url TEXT,
  access_token_ciphertext TEXT NOT NULL,
  access_token_iv TEXT NOT NULL,
  refresh_token_ciphertext TEXT NOT NULL,
  refresh_token_iv TEXT NOT NULL,
  scopes_json TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(scopes_json) AND json_type(scopes_json)='array'),
  access_token_expires_at TEXT NOT NULL,
  refresh_token_expires_at TEXT,
  status TEXT NOT NULL DEFAULT 'connected' CHECK (status IN ('connected','reauthorization_required','revoked')),
  last_error_code TEXT,
  refresh_lock_token TEXT,
  refresh_lock_until TEXT,
  last_validated_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(site_id,provider)
);
CREATE INDEX IF NOT EXISTS idx_social_provider_connections_site_status
  ON social_provider_connections(site_id,status,provider);

CREATE TABLE IF NOT EXISTS social_provider_oauth_states (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE RESTRICT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('youtube','tiktok')),
  state_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_social_provider_oauth_states_expiry
  ON social_provider_oauth_states(provider,expires_at);
