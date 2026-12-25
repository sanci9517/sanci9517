-- Font face declarations are asset metadata, scoped to the owning media row.
-- Existing WOFF2 files receive the conservative static regular face default.
ALTER TABLE media ADD COLUMN font_weight TEXT NOT NULL DEFAULT '400';
ALTER TABLE media ADD COLUMN font_style TEXT NOT NULL DEFAULT 'normal';

CREATE TRIGGER media_font_face_insert_guard
BEFORE INSERT ON media
WHEN (NEW.mime_type<>'font/woff2' AND (NEW.font_weight<>'400' OR NEW.font_style<>'normal'))
 OR NEW.font_weight GLOB '*[^0-9 ]*'
 OR (instr(NEW.font_weight,' ')=0 AND (NEW.font_weight NOT GLOB '[1-9]' AND NEW.font_weight NOT GLOB '[1-9][0-9]' AND NEW.font_weight NOT GLOB '[1-9][0-9][0-9]' AND NEW.font_weight<>'1000'))
 OR (instr(NEW.font_weight,' ')>0 AND (NEW.font_weight NOT GLOB '[1-9]* [1-9]*' OR instr(substr(NEW.font_weight,instr(NEW.font_weight,' ')+1),' ')>0 OR CAST(substr(NEW.font_weight,1,instr(NEW.font_weight,' ')-1) AS INTEGER)<1 OR CAST(substr(NEW.font_weight,1,instr(NEW.font_weight,' ')-1) AS INTEGER)>1000 OR CAST(substr(NEW.font_weight,instr(NEW.font_weight,' ')+1) AS INTEGER)<1 OR CAST(substr(NEW.font_weight,instr(NEW.font_weight,' ')+1) AS INTEGER)>1000 OR CAST(substr(NEW.font_weight,1,instr(NEW.font_weight,' ')-1) AS INTEGER)>=CAST(substr(NEW.font_weight,instr(NEW.font_weight,' ')+1) AS INTEGER)))
 OR NEW.font_style NOT IN ('normal','italic')
BEGIN
 SELECT RAISE(ABORT,'INVALID_MEDIA_FONT_FACE');
END;

CREATE TRIGGER media_font_face_update_guard
BEFORE UPDATE OF font_weight,font_style ON media
WHEN (NEW.mime_type<>'font/woff2' AND (NEW.font_weight<>'400' OR NEW.font_style<>'normal'))
 OR NEW.font_weight GLOB '*[^0-9 ]*'
 OR (instr(NEW.font_weight,' ')=0 AND (NEW.font_weight NOT GLOB '[1-9]' AND NEW.font_weight NOT GLOB '[1-9][0-9]' AND NEW.font_weight NOT GLOB '[1-9][0-9][0-9]' AND NEW.font_weight<>'1000'))
 OR (instr(NEW.font_weight,' ')>0 AND (NEW.font_weight NOT GLOB '[1-9]* [1-9]*' OR instr(substr(NEW.font_weight,instr(NEW.font_weight,' ')+1),' ')>0 OR CAST(substr(NEW.font_weight,1,instr(NEW.font_weight,' ')-1) AS INTEGER)<1 OR CAST(substr(NEW.font_weight,1,instr(NEW.font_weight,' ')-1) AS INTEGER)>1000 OR CAST(substr(NEW.font_weight,instr(NEW.font_weight,' ')+1) AS INTEGER)<1 OR CAST(substr(NEW.font_weight,instr(NEW.font_weight,' ')+1) AS INTEGER)>1000 OR CAST(substr(NEW.font_weight,1,instr(NEW.font_weight,' ')-1) AS INTEGER)>=CAST(substr(NEW.font_weight,instr(NEW.font_weight,' ')+1) AS INTEGER)))
 OR NEW.font_style NOT IN ('normal','italic')
BEGIN
 SELECT RAISE(ABORT,'INVALID_MEDIA_FONT_FACE');
END;
