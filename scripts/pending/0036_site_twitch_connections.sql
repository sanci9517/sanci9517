PRAGMA foreign_keys = ON;

-- 0036: site-owned Twitch connection lifecycle. Existing per-user rows and
-- ciphertext remain untouched; one selected row per site is copied into the
-- durable site-level table. The initiating admin is nullable and SET NULL.
CREATE TABLE IF NOT EXISTS site_twitch_connections (
  id TEXT PRIMARY KEY,
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE RESTRICT,
  connected_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  broadcaster_id TEXT NOT NULL,
  broadcaster_login TEXT NOT NULL,
  access_token_ciphertext TEXT NOT NULL,
  access_token_iv TEXT NOT NULL,
  refresh_token_ciphertext TEXT NOT NULL,
  refresh_token_iv TEXT NOT NULL,
  scopes_json TEXT NOT NULL DEFAULT '[]',
  access_token_expires_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'connected' CHECK (status IN ('connected','reauthorization_required','revocation_pending','revoked')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_validated_at TEXT,
  refresh_lock_token TEXT,
  refresh_lock_until TEXT,
  UNIQUE(site_id)
);
CREATE INDEX IF NOT EXISTS idx_site_twitch_connections_status
  ON site_twitch_connections(site_id,status);
CREATE INDEX IF NOT EXISTS idx_site_twitch_connections_refresh_lock
  ON site_twitch_connections(refresh_lock_until);

INSERT OR IGNORE INTO site_twitch_connections (
  id,site_id,connected_by_user_id,broadcaster_id,broadcaster_login,
  access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,
  scopes_json,access_token_expires_at,status,created_at,updated_at,last_validated_at,
  refresh_lock_token,refresh_lock_until
)
SELECT id,site_id,user_id,broadcaster_id,broadcaster_login,
  access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,
  scopes_json,access_token_expires_at,status,created_at,updated_at,last_validated_at,
  NULL,NULL
FROM (
  SELECT c.*, ROW_NUMBER() OVER (
    PARTITION BY site_id ORDER BY (status='connected') DESC,updated_at DESC,id ASC
  ) AS site_rank
  FROM twitch_connections c
  WHERE site_id IS NOT NULL
)
WHERE site_rank=1;
