-- EDT-041 / 38.2: versioned user-private/site-shared page-template library.
-- Public factory templates remain immutable code-owned catalog entries.
-- A saved template defaults to its creator only; sharing is an explicit site
-- action. Applying any template creates a detached draft.
CREATE TABLE IF NOT EXISTS editor_templates (
  id TEXT NOT NULL PRIMARY KEY CHECK(length(id)=36),
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE RESTRICT,
  owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  visibility_scope TEXT NOT NULL DEFAULT 'user' CHECK(visibility_scope IN ('user','site')),
  name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 160 AND instr(name,char(0))=0),
  description TEXT NOT NULL DEFAULT '' CHECK(length(description)<=500),
  category TEXT NOT NULL CHECK(category IN ('page','landing','creator','campaign','other')),
  template_version INTEGER NOT NULL DEFAULT 1 CHECK(typeof(template_version)='integer' AND template_version BETWEEN 1 AND 2147483647),
  revision INTEGER NOT NULL DEFAULT 1 CHECK(typeof(revision)='integer' AND revision BETWEEN 1 AND 2147483647),
  schema_version INTEGER NOT NULL CHECK(typeof(schema_version)='integer' AND schema_version BETWEEN 1 AND 2147483647),
  template_json TEXT NOT NULL CHECK(json_valid(template_json) AND length(CAST(template_json AS BLOB))<=200000),
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  updated_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  archived_at TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_editor_templates_site_active_name
  ON editor_templates(site_id, lower(name)) WHERE visibility_scope='site' AND archived_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_editor_templates_user_active_name
  ON editor_templates(site_id, owner_user_id, lower(name)) WHERE visibility_scope='user' AND archived_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_editor_templates_site_archive_updated
  ON editor_templates(site_id, visibility_scope, archived_at, updated_at DESC, id);
CREATE INDEX IF NOT EXISTS idx_editor_templates_owner_archive_updated
  ON editor_templates(site_id, owner_user_id, archived_at, updated_at DESC, id);
