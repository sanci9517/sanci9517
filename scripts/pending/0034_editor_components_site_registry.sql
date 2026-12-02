-- PENDING MANUAL MIGRATION: DSN-010/011 persistent site-scoped editor component registry.
-- Additive schema only. Keep out of migrations/; never apply through deploy:safe.
-- Existing rows intentionally remain unassigned (site_id NULL) and inaccessible.
-- Do not infer ownership of legacy records or overwrite their original bytes.
-- Use the hash-pinned, statement-by-statement reviewed manual release plan.

ALTER TABLE editor_components ADD COLUMN site_id TEXT REFERENCES sites(id) ON DELETE RESTRICT;

ALTER TABLE editor_components ADD COLUMN revision INTEGER NOT NULL DEFAULT 1 CHECK (typeof(revision)='integer' AND revision BETWEEN 1 AND 2147483647);

ALTER TABLE editor_components ADD COLUMN archived_at TEXT;

CREATE INDEX idx_editor_components_site_archive_updated
  ON editor_components(site_id,archived_at,updated_at DESC,id);
