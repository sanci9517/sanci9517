-- Asset provenance and reuse terms stay attached to the canonical, tenant-owned
-- media record. Existing rows are intentionally unknown rather than guessed.
ALTER TABLE media ADD COLUMN source_url TEXT NOT NULL DEFAULT '';
ALTER TABLE media ADD COLUMN license TEXT NOT NULL DEFAULT '';
ALTER TABLE media ADD COLUMN rights_holder TEXT NOT NULL DEFAULT '';

CREATE TRIGGER media_rights_metadata_insert_guard
BEFORE INSERT ON media
WHEN length(NEW.source_url)>2048 OR length(NEW.license)>120 OR length(NEW.rights_holder)>160
 OR (NEW.source_url<>'' AND lower(substr(trim(NEW.source_url),1,8))<>'https://')
BEGIN
 SELECT RAISE(ABORT,'INVALID_MEDIA_RIGHTS_METADATA');
END;

CREATE TRIGGER media_rights_metadata_update_guard
BEFORE UPDATE OF source_url,license,rights_holder ON media
WHEN length(NEW.source_url)>2048 OR length(NEW.license)>120 OR length(NEW.rights_holder)>160
 OR (NEW.source_url<>'' AND lower(substr(trim(NEW.source_url),1,8))<>'https://')
BEGIN
 SELECT RAISE(ABORT,'INVALID_MEDIA_RIGHTS_METADATA');
END;
