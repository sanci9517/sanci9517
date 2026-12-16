ALTER TABLE media ADD COLUMN caption TEXT NOT NULL DEFAULT '';

CREATE TRIGGER media_caption_insert_guard
BEFORE INSERT ON media
WHEN typeof(NEW.caption) <> 'text' OR length(NEW.caption) > 500
BEGIN
  SELECT RAISE(ABORT, 'INVALID_MEDIA_CAPTION');
END;

CREATE TRIGGER media_caption_update_guard
BEFORE UPDATE OF caption ON media
WHEN typeof(NEW.caption) <> 'text' OR length(NEW.caption) > 500
BEGIN
  SELECT RAISE(ABORT, 'INVALID_MEDIA_CAPTION');
END;
