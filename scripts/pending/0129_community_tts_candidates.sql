-- Review-only explicit viewer !tts candidates. No speech or provider send.
CREATE TABLE IF NOT EXISTS community_tts_candidates (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 candidate_id TEXT NOT NULL CHECK(length(candidate_id)=36 AND candidate_id NOT GLOB '*[^a-f0-9-]*'),
 admission_version INTEGER NOT NULL CHECK(admission_version BETWEEN 1 AND 1000),
 draft_version INTEGER NOT NULL CHECK(draft_version BETWEEN 1 AND 1000),
 channel_id TEXT NOT NULL CHECK(length(channel_id) BETWEEN 1 AND 32 AND channel_id NOT GLOB '*[^0-9]*'),
 viewer_id TEXT NOT NULL CHECK(length(viewer_id) BETWEEN 1 AND 32 AND viewer_id NOT GLOB '*[^0-9]*'),
 message_id TEXT NOT NULL CHECK(length(message_id) BETWEEN 1 AND 128),
 delivery_hash TEXT NOT NULL CHECK(length(delivery_hash)=64 AND delivery_hash NOT GLOB '*[^a-f0-9]*'),
 source TEXT NOT NULL CHECK(source IN ('command')),
 candidate_text TEXT NOT NULL CHECK(length(candidate_text) BETWEEN 1 AND 160 AND trim(candidate_text)=candidate_text),
 occurred_at_ms INTEGER NOT NULL CHECK(typeof(occurred_at_ms)='integer' AND occurred_at_ms>=0),
 recorded_at_ms INTEGER NOT NULL CHECK(typeof(recorded_at_ms)='integer' AND recorded_at_ms BETWEEN occurred_at_ms AND occurred_at_ms+15000),
 expires_at_ms INTEGER NOT NULL CHECK(typeof(expires_at_ms)='integer' AND expires_at_ms=recorded_at_ms+900000),
 PRIMARY KEY(site_id,candidate_id), UNIQUE(site_id,message_id), UNIQUE(site_id,delivery_hash),
 FOREIGN KEY(site_id,admission_version) REFERENCES community_tts_admission_grants(site_id,version) ON DELETE CASCADE,
 FOREIGN KEY(site_id,draft_version) REFERENCES community_tts_profile_drafts(site_id,version) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS community_tts_candidate_site_time ON community_tts_candidates(site_id,recorded_at_ms DESC);
CREATE INDEX IF NOT EXISTS community_tts_candidate_global_time ON community_tts_candidates(recorded_at_ms);
CREATE INDEX IF NOT EXISTS community_tts_candidate_viewer_time ON community_tts_candidates(site_id,viewer_id,recorded_at_ms DESC);
CREATE TRIGGER IF NOT EXISTS community_tts_candidate_guard BEFORE INSERT ON community_tts_candidates BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM community_tts_admission_grants g JOIN community_tts_profile_drafts d ON d.site_id=g.site_id AND d.version=g.draft_version WHERE g.site_id=NEW.site_id AND g.version=NEW.admission_version AND g.draft_version=NEW.draft_version AND g.state='admitted' AND g.expires_at_ms>NEW.recorded_at_ms AND g.recorded_at_ms<=NEW.occurred_at_ms AND g.version=(SELECT max(x.version) FROM community_tts_admission_grants x WHERE x.site_id=g.site_id) AND d.version=(SELECT max(x.version) FROM community_tts_profile_drafts x WHERE x.site_id=d.site_id) AND d.channel_id=NEW.channel_id AND EXISTS(SELECT 1 FROM json_each(d.profile_json,'$.sources') WHERE value=NEW.source) AND length(NEW.candidate_text)<=json_extract(d.profile_json,'$.maxChars') AND json_extract(d.profile_json,'$.minLevel')=0
 AND (SELECT count(*) FROM community_tts_candidates q WHERE q.site_id=NEW.site_id AND q.admission_version=NEW.admission_version AND q.expires_at_ms>NEW.recorded_at_ms)<json_extract(d.profile_json,'$.queueMax')
 AND NOT EXISTS(SELECT 1 FROM community_tts_candidates q WHERE q.site_id=NEW.site_id AND q.recorded_at_ms>NEW.recorded_at_ms-json_extract(d.profile_json,'$.globalCooldownSeconds')*1000)
 AND NOT EXISTS(SELECT 1 FROM community_tts_candidates q WHERE q.site_id=NEW.site_id AND q.viewer_id=NEW.viewer_id AND q.recorded_at_ms>NEW.recorded_at_ms-json_extract(d.profile_json,'$.userCooldownSeconds')*1000))
 OR (SELECT count(*) FROM community_tts_candidates WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-86400000)>=150
 OR (SELECT count(*) FROM community_tts_candidates WHERE recorded_at_ms>=NEW.recorded_at_ms-86400000)>=1500
 THEN RAISE(ABORT,'tts_candidate_admission_or_quota') END;
END;
CREATE TRIGGER IF NOT EXISTS community_tts_candidate_immutable_update BEFORE UPDATE ON community_tts_candidates BEGIN SELECT RAISE(ABORT,'tts_candidate_immutable'); END;
-- Candidate text can be erased at expiry; no review or speech route may read it after expiry.
CREATE TRIGGER IF NOT EXISTS community_tts_candidate_immutable_delete BEFORE DELETE ON community_tts_candidates WHEN OLD.expires_at_ms>CAST(strftime('%s','now') AS INTEGER)*1000 AND EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id) AND EXISTS(SELECT 1 FROM community_tts_admission_grants WHERE site_id=OLD.site_id AND version=OLD.admission_version) BEGIN SELECT RAISE(ABORT,'tts_candidate_immutable'); END;
