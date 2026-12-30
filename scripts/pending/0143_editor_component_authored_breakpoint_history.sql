-- REVIEW-ONLY MANUAL MIGRATION: P2 authored breakpoint component history V2.
-- Exact 0073 active schema and old trigger hash are prerequisites. Replace only
-- the BEFORE INSERT guard via one atomic D1 batch after owner approval. Do not
-- drop/recreate the history table, indexes, update/delete or capture triggers.
-- No row mutation/backfill or quota changes. V1 original checks remain;
-- V2 is admitted only after this migration's ledger marker, recorded last.
-- App's full typed validator remains mandatory; SQL is a narrow defense-in-depth
-- snapshot envelope guard, not a second Page Model compiler.
DROP TRIGGER editor_component_history_insert_guard;

CREATE TRIGGER IF NOT EXISTS editor_component_history_insert_guard
BEFORE INSERT ON editor_component_revisions
BEGIN
  SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM d1_migrations WHERE name='0073_editor_component_revision_history.sql')
    OR EXISTS(SELECT 1 FROM editor_component_revisions h WHERE h.site_id=NEW.site_id AND h.component_id=NEW.component_id AND h.revision=NEW.revision)
    OR NOT EXISTS(SELECT 1 FROM editor_components c WHERE c.id=NEW.component_id AND c.site_id=NEW.site_id AND c.revision=NEW.revision
      AND c.name=NEW.name AND c.component_json=NEW.snapshot_json AND c.updated_at=NEW.updated_at AND c.archived_at IS NEW.archived_at)
    OR json_valid(NEW.snapshot_json)<>1
    OR json_extract(NEW.snapshot_json,'$.format') IS NOT 'sanci-editor-detached-block'
    OR NOT (json_extract(NEW.snapshot_json,'$.version') IS 1 OR (
      json_extract(NEW.snapshot_json,'$.version') IS 2
      AND EXISTS(SELECT 1 FROM d1_migrations WHERE name='0143_editor_component_authored_breakpoint_history.sql')
      AND (SELECT COUNT(*) FROM json_each(NEW.snapshot_json))=4
      AND (SELECT COUNT(*) FROM json_each(NEW.snapshot_json,'$.clipboard'))=9
      AND json_extract(NEW.snapshot_json,'$.clipboard.format') IS 'sanci-editor-node-clipboard'
      AND json_extract(NEW.snapshot_json,'$.clipboard.version') IS 2
      AND json_extract(NEW.snapshot_json,'$.clipboard.pageId') IS 'library-snapshot'
      AND json_extract(NEW.snapshot_json,'$.clipboard.documentRevision') IS 0
      AND json_extract(NEW.snapshot_json,'$.clipboard.pageRevision') IS 0
      AND json_type(NEW.snapshot_json,'$.clipboard.registry') IS 'object'
      AND (SELECT COUNT(*) FROM json_each(NEW.snapshot_json,'$.clipboard.registry'))=2
      AND json_extract(NEW.snapshot_json,'$.clipboard.registry.version') IS 1
      AND json_type(NEW.snapshot_json,'$.clipboard.registry.scopes') IS 'array'
      AND json_array_length(NEW.snapshot_json,'$.clipboard.registry.scopes') BETWEEN 3 AND 6
      AND json_type(NEW.snapshot_json,'$.clipboard.registry.scopes[0].maxWidth') IS 'null'
      AND (SELECT COUNT(*) FROM json_each(NEW.snapshot_json,'$.clipboard.registry.scopes') WHERE json_extract(value,'$.id') IN ('desktop','tablet','mobile'))=3
      AND NOT EXISTS(SELECT 1 FROM json_each(NEW.snapshot_json,'$.clipboard.registry.scopes') j WHERE j.type<>'object' OR (SELECT COUNT(*) FROM json_each(j.value))<>3 OR json_type(j.value,'$.id') IS NOT 'text' OR json_type(j.value,'$.label') IS NOT 'text' OR length(trim(json_extract(j.value,'$.label'))) NOT BETWEEN 1 AND 48 OR json_extract(j.value,'$.label')<>trim(json_extract(j.value,'$.label')) OR (j.key<>0 AND (json_type(j.value,'$.maxWidth') IS NOT 'integer' OR json_extract(j.value,'$.maxWidth') NOT BETWEEN 240 AND 2560)) OR (json_extract(j.value,'$.id') NOT IN ('desktop','tablet','mobile') AND (length(json_extract(j.value,'$.id'))<>39 OR substr(json_extract(j.value,'$.id'),1,3)<>'bp_' OR substr(json_extract(j.value,'$.id'),12,1)<>'-' OR substr(json_extract(j.value,'$.id'),17,1)<>'-' OR substr(json_extract(j.value,'$.id'),22,1)<>'-' OR substr(json_extract(j.value,'$.id'),27,1)<>'-' OR length(replace(substr(json_extract(j.value,'$.id'),4),'-',''))<>32 OR replace(substr(json_extract(j.value,'$.id'),4),'-','') GLOB '*[^0-9a-f]*' OR substr(json_extract(j.value,'$.id'),18,1)<>'4' OR substr(json_extract(j.value,'$.id'),23,1) NOT IN ('8','9','a','b'))))
      AND (SELECT COUNT(DISTINCT json_extract(value,'$.id')) FROM json_each(NEW.snapshot_json,'$.clipboard.registry.scopes'))=json_array_length(NEW.snapshot_json,'$.clipboard.registry.scopes')
      AND (SELECT COUNT(DISTINCT lower(json_extract(value,'$.label'))) FROM json_each(NEW.snapshot_json,'$.clipboard.registry.scopes'))=json_array_length(NEW.snapshot_json,'$.clipboard.registry.scopes')
      AND NOT EXISTS(SELECT 1 FROM json_each(NEW.snapshot_json,'$.clipboard.registry.scopes') a, json_each(NEW.snapshot_json,'$.clipboard.registry.scopes') b WHERE a.key>0 AND b.key=a.key+1 AND json_extract(a.value,'$.maxWidth')<=json_extract(b.value,'$.maxWidth'))
      AND (SELECT key FROM json_each(NEW.snapshot_json,'$.clipboard.registry.scopes') WHERE json_extract(value,'$.id')='desktop') < (SELECT key FROM json_each(NEW.snapshot_json,'$.clipboard.registry.scopes') WHERE json_extract(value,'$.id')='tablet')
      AND (SELECT key FROM json_each(NEW.snapshot_json,'$.clipboard.registry.scopes') WHERE json_extract(value,'$.id')='tablet') < (SELECT key FROM json_each(NEW.snapshot_json,'$.clipboard.registry.scopes') WHERE json_extract(value,'$.id')='mobile')
      AND json_type(NEW.snapshot_json,'$.clipboard.rootIds') IS 'array'
      AND json_array_length(NEW.snapshot_json,'$.clipboard.rootIds')=1
      AND json_type(NEW.snapshot_json,'$.clipboard.rootIds[0]') IS 'text'
      AND json_type(NEW.snapshot_json,'$.clipboard.nodes') IS 'object'
      AND (SELECT COUNT(*) FROM json_each(NEW.snapshot_json,'$.clipboard.nodes')) BETWEEN 1 AND 200
    ))
    OR json_extract(NEW.snapshot_json,'$.clipboard.siteId') IS NOT NEW.site_id
    OR json_extract(NEW.snapshot_json,'$.name') IS NOT NEW.name
    THEN RAISE(ABORT,'COMPONENT_HISTORY_INVALID') END;
  SELECT CASE WHEN (SELECT COUNT(*) FROM editor_component_revisions WHERE site_id=NEW.site_id AND component_id=NEW.component_id)>=100
    OR (SELECT COUNT(*) FROM editor_component_revisions WHERE site_id=NEW.site_id)>=10000
    OR (SELECT COALESCE(SUM(snapshot_bytes),0) FROM editor_component_revisions WHERE site_id=NEW.site_id)+NEW.snapshot_bytes>50000000
    THEN RAISE(ABORT,'COMPONENT_HISTORY_LIMIT') END;
END;
