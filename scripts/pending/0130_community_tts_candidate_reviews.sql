-- Review-only human review of exact private TTS candidate. No speech or send.
CREATE TABLE IF NOT EXISTS community_tts_candidate_reviews (
 site_id TEXT NOT NULL,candidate_id TEXT NOT NULL,
 version INTEGER NOT NULL CHECK(typeof(version)='integer' AND version IN (1,2)),
 state TEXT NOT NULL CHECK(state IN ('approved','rejected','revoked')),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 request_nonce TEXT NOT NULL CHECK(length(request_nonce)=36 AND request_nonce NOT GLOB '*[^a-f0-9-]*'),
 recorded_at_ms INTEGER NOT NULL CHECK(typeof(recorded_at_ms)='integer' AND recorded_at_ms>=0),
 PRIMARY KEY(site_id,candidate_id,version),UNIQUE(site_id,request_nonce),
 FOREIGN KEY(site_id,candidate_id) REFERENCES community_tts_candidates(site_id,candidate_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS community_tts_review_site_time ON community_tts_candidate_reviews(site_id,recorded_at_ms DESC);
CREATE INDEX IF NOT EXISTS community_tts_review_global_time ON community_tts_candidate_reviews(recorded_at_ms);
CREATE TRIGGER IF NOT EXISTS community_tts_review_guard BEFORE INSERT ON community_tts_candidate_reviews BEGIN
 SELECT CASE WHEN NEW.version<>coalesce((SELECT max(v.version) FROM community_tts_candidate_reviews v WHERE v.site_id=NEW.site_id AND v.candidate_id=NEW.candidate_id),0)+1
 OR NEW.version=1 AND NEW.state NOT IN ('approved','rejected') OR NEW.version=2 AND (NEW.state<>'revoked' OR NOT EXISTS(SELECT 1 FROM community_tts_candidate_reviews v WHERE v.site_id=NEW.site_id AND v.candidate_id=NEW.candidate_id AND v.version=1 AND v.state='approved' AND v.recorded_at_ms<=NEW.recorded_at_ms))
 OR NOT EXISTS(SELECT 1 FROM community_tts_candidates c JOIN community_tts_admission_grants g ON g.site_id=c.site_id AND g.version=c.admission_version WHERE c.site_id=NEW.site_id AND c.candidate_id=NEW.candidate_id AND c.expires_at_ms>NEW.recorded_at_ms AND c.recorded_at_ms<=NEW.recorded_at_ms AND g.state='admitted' AND g.expires_at_ms>NEW.recorded_at_ms AND g.version=(SELECT max(x.version) FROM community_tts_admission_grants x WHERE x.site_id=g.site_id) AND g.draft_version=(SELECT max(d.version) FROM community_tts_profile_drafts d WHERE d.site_id=g.site_id))
 OR (SELECT count(*) FROM community_tts_candidate_reviews WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-60000)>=20
 OR (SELECT count(*) FROM community_tts_candidate_reviews WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-86400000)>=300
 OR (SELECT count(*) FROM community_tts_candidate_reviews WHERE recorded_at_ms>=NEW.recorded_at_ms-86400000)>=3000
 THEN RAISE(ABORT,'tts_review_revision_or_quota') END;
END;
CREATE TRIGGER IF NOT EXISTS community_tts_review_immutable_update BEFORE UPDATE ON community_tts_candidate_reviews BEGIN SELECT RAISE(ABORT,'tts_review_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_tts_review_immutable_delete BEFORE DELETE ON community_tts_candidate_reviews WHEN EXISTS(SELECT 1 FROM community_tts_candidates WHERE site_id=OLD.site_id AND candidate_id=OLD.candidate_id) BEGIN SELECT RAISE(ABORT,'tts_review_immutable'); END;
