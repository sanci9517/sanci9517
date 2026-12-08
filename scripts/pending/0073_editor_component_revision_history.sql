-- PENDING MANUAL MIGRATION: DSN-010/011 immutable site-scoped component history.
-- Requires the exact 0034 registry and d1_migrations ledger. Additive only;
-- no backfill or changes to existing rows. Install every statement, verify
-- read-only, then record 0073 last. Until that marker all capture triggers
-- are inert. Existing current revisions become baselines on their next write.
-- Row/snapshot quotas bound growth; over-quota writes roll back, never evict.
CREATE TABLE IF NOT EXISTS editor_component_revisions (
  site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE RESTRICT,
  component_id TEXT NOT NULL REFERENCES editor_components(id) ON DELETE RESTRICT,
  revision INTEGER NOT NULL CHECK(typeof(revision)='integer' AND revision BETWEEN 1 AND 2147483647),
  name TEXT NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 160),
  snapshot_json TEXT NOT NULL CHECK(json_valid(snapshot_json) AND length(CAST(snapshot_json AS BLOB))<=160000),
  snapshot_bytes INTEGER NOT NULL CHECK(typeof(snapshot_bytes)='integer' AND snapshot_bytes=length(CAST(snapshot_json AS BLOB))),
  updated_at TEXT NOT NULL,
  archived_at TEXT,
  capture_kind TEXT NOT NULL CHECK(capture_kind IN ('baseline','create','change','archive','restore')),
  recorded_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(site_id,component_id,revision)
);

CREATE INDEX IF NOT EXISTS idx_editor_component_revisions_component
  ON editor_component_revisions(component_id,site_id,revision DESC);
CREATE INDEX IF NOT EXISTS idx_editor_component_revisions_site_bytes
  ON editor_component_revisions(site_id,snapshot_bytes);

-- Match the actual registry row, not an arbitrary supplied snapshot/site.
-- Reject duplicate insertion explicitly: OR REPLACE cannot erase history,
-- even with SQLite recursive_triggers disabled.
CREATE TRIGGER IF NOT EXISTS editor_component_history_insert_guard
BEFORE INSERT ON editor_component_revisions
BEGIN
  SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM d1_migrations WHERE name='0073_editor_component_revision_history.sql')
    OR EXISTS(SELECT 1 FROM editor_component_revisions h WHERE h.site_id=NEW.site_id AND h.component_id=NEW.component_id AND h.revision=NEW.revision)
    OR NOT EXISTS(SELECT 1 FROM editor_components c WHERE c.id=NEW.component_id AND c.site_id=NEW.site_id AND c.revision=NEW.revision
      AND c.name=NEW.name AND c.component_json=NEW.snapshot_json AND c.updated_at=NEW.updated_at AND c.archived_at IS NEW.archived_at)
    OR json_valid(NEW.snapshot_json)<>1
    OR json_extract(NEW.snapshot_json,'$.format') IS NOT 'sanci-editor-detached-block'
    OR json_extract(NEW.snapshot_json,'$.version') IS NOT 1
    OR json_extract(NEW.snapshot_json,'$.clipboard.siteId') IS NOT NEW.site_id
    OR json_extract(NEW.snapshot_json,'$.name') IS NOT NEW.name
    THEN RAISE(ABORT,'COMPONENT_HISTORY_INVALID') END;
  SELECT CASE WHEN (SELECT COUNT(*) FROM editor_component_revisions WHERE site_id=NEW.site_id AND component_id=NEW.component_id)>=100
    OR (SELECT COUNT(*) FROM editor_component_revisions WHERE site_id=NEW.site_id)>=10000
    OR (SELECT COALESCE(SUM(snapshot_bytes),0) FROM editor_component_revisions WHERE site_id=NEW.site_id)+NEW.snapshot_bytes>50000000
    THEN RAISE(ABORT,'COMPONENT_HISTORY_LIMIT') END;
END;

CREATE TRIGGER IF NOT EXISTS editor_component_history_no_update
BEFORE UPDATE ON editor_component_revisions
BEGIN
  SELECT RAISE(ABORT,'COMPONENT_HISTORY_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS editor_component_history_no_delete
BEFORE DELETE ON editor_component_revisions
BEGIN
  SELECT RAISE(ABORT,'COMPONENT_HISTORY_IMMUTABLE');
END;

CREATE TRIGGER IF NOT EXISTS editor_component_history_master_insert_guard
BEFORE INSERT ON editor_components
WHEN EXISTS(SELECT 1 FROM d1_migrations WHERE name='0073_editor_component_revision_history.sql')
  AND (NEW.site_id IS NOT NULL OR EXISTS(SELECT 1 FROM editor_components c WHERE c.id=NEW.id AND c.site_id IS NOT NULL))
BEGIN
  SELECT CASE WHEN NEW.revision<>1 OR EXISTS(SELECT 1 FROM editor_components c WHERE c.id=NEW.id)
    THEN RAISE(ABORT,'COMPONENT_HISTORY_INVALID') END;
END;

CREATE TRIGGER IF NOT EXISTS editor_component_history_capture_create
AFTER INSERT ON editor_components
WHEN NEW.site_id IS NOT NULL AND EXISTS(SELECT 1 FROM d1_migrations WHERE name='0073_editor_component_revision_history.sql')
BEGIN
  INSERT INTO editor_component_revisions(site_id,component_id,revision,name,snapshot_json,snapshot_bytes,updated_at,archived_at,capture_kind)
  VALUES(NEW.site_id,NEW.id,NEW.revision,NEW.name,NEW.component_json,length(CAST(NEW.component_json AS BLOB)),NEW.updated_at,NEW.archived_at,'create');
END;

CREATE TRIGGER IF NOT EXISTS editor_component_history_capture_baseline
BEFORE UPDATE ON editor_components
WHEN (OLD.site_id IS NOT NULL OR NEW.site_id IS NOT NULL) AND EXISTS(SELECT 1 FROM d1_migrations WHERE name='0073_editor_component_revision_history.sql')
BEGIN
  SELECT CASE WHEN OLD.site_id IS NULL OR NEW.site_id IS NOT OLD.site_id OR NEW.id IS NOT OLD.id OR NEW.revision<>OLD.revision+1
    OR EXISTS(SELECT 1 FROM editor_component_revisions h WHERE h.site_id=OLD.site_id AND h.component_id=OLD.id AND h.revision>OLD.revision)
    THEN RAISE(ABORT,'COMPONENT_HISTORY_INVALID') END;
  -- The only legitimate gap is a component that predates activation. Never
  -- silently fill a missing intermediate revision of an existing history.
  SELECT CASE WHEN EXISTS(SELECT 1 FROM editor_component_revisions h WHERE h.site_id=OLD.site_id AND h.component_id=OLD.id)
    AND NOT EXISTS(SELECT 1 FROM editor_component_revisions h WHERE h.site_id=OLD.site_id AND h.component_id=OLD.id AND h.revision=OLD.revision
      AND h.name=OLD.name AND h.snapshot_json=OLD.component_json AND h.updated_at=OLD.updated_at AND h.archived_at IS OLD.archived_at)
    THEN RAISE(ABORT,'COMPONENT_HISTORY_INVALID') END;
  INSERT INTO editor_component_revisions(site_id,component_id,revision,name,snapshot_json,snapshot_bytes,updated_at,archived_at,capture_kind)
  SELECT OLD.site_id,OLD.id,OLD.revision,OLD.name,OLD.component_json,length(CAST(OLD.component_json AS BLOB)),OLD.updated_at,OLD.archived_at,'baseline'
  WHERE NOT EXISTS(SELECT 1 FROM editor_component_revisions h WHERE h.site_id=OLD.site_id AND h.component_id=OLD.id);
END;

CREATE TRIGGER IF NOT EXISTS editor_component_history_capture_change
AFTER UPDATE ON editor_components
WHEN NEW.site_id IS NOT NULL AND EXISTS(SELECT 1 FROM d1_migrations WHERE name='0073_editor_component_revision_history.sql')
BEGIN
  INSERT INTO editor_component_revisions(site_id,component_id,revision,name,snapshot_json,snapshot_bytes,updated_at,archived_at,capture_kind)
  VALUES(NEW.site_id,NEW.id,NEW.revision,NEW.name,NEW.component_json,length(CAST(NEW.component_json AS BLOB)),NEW.updated_at,NEW.archived_at,
    CASE WHEN OLD.archived_at IS NULL AND NEW.archived_at IS NOT NULL THEN 'archive'
      WHEN OLD.archived_at IS NOT NULL AND NEW.archived_at IS NULL THEN 'restore' ELSE 'change' END);
END;

CREATE TRIGGER IF NOT EXISTS editor_component_history_master_no_delete
BEFORE DELETE ON editor_components
WHEN OLD.site_id IS NOT NULL AND EXISTS(SELECT 1 FROM d1_migrations WHERE name='0073_editor_component_revision_history.sql')
BEGIN
  SELECT RAISE(ABORT,'COMPONENT_HISTORY_IMMUTABLE');
END;
