CREATE TABLE IF NOT EXISTS admin_ui_preferences (
  user_id TEXT NOT NULL,
  site_id TEXT NOT NULL,
  preferences_json TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, site_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (site_id) REFERENCES sites(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_admin_ui_preferences_site_updated
  ON admin_ui_preferences (site_id, updated_at DESC);
