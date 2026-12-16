-- Rights lifecycle metadata stays attached to the canonical site-owned asset.
-- Historical rows start as unknown; the migration makes no rights assumption.
ALTER TABLE media ADD COLUMN rights_expires_on TEXT NOT NULL DEFAULT '';
ALTER TABLE media ADD COLUMN rights_consent_status TEXT NOT NULL DEFAULT 'unknown';

CREATE TRIGGER media_rights_lifecycle_insert_guard
BEFORE INSERT ON media
WHEN NEW.rights_consent_status NOT IN ('unknown','pending','granted','not_required','revoked')
 OR (NEW.rights_expires_on<>'' AND (
   length(NEW.rights_expires_on)<>10
   OR NEW.rights_expires_on NOT GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
   OR date(NEW.rights_expires_on,'+0 days') IS NULL
   OR date(NEW.rights_expires_on,'+0 days')<>NEW.rights_expires_on
 ))
BEGIN
 SELECT RAISE(ABORT,'INVALID_MEDIA_RIGHTS_LIFECYCLE');
END;

CREATE TRIGGER media_rights_lifecycle_update_guard
BEFORE UPDATE OF rights_expires_on,rights_consent_status ON media
WHEN NEW.rights_consent_status NOT IN ('unknown','pending','granted','not_required','revoked')
 OR (NEW.rights_expires_on<>'' AND (
   length(NEW.rights_expires_on)<>10
   OR NEW.rights_expires_on NOT GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'
   OR date(NEW.rights_expires_on,'+0 days') IS NULL
   OR date(NEW.rights_expires_on,'+0 days')<>NEW.rights_expires_on
 ))
BEGIN
 SELECT RAISE(ABORT,'INVALID_MEDIA_RIGHTS_LIFECYCLE');
END;
