-- Review-only explicit exact reviewed-candidate OBS speech preparation.
-- No claim, actual speech, external voice or provider effect in this schema.
CREATE TABLE IF NOT EXISTS community_tts_speech_grants (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 version INTEGER NOT NULL CHECK(typeof(version)='integer' AND version BETWEEN 1 AND 1000),
 grant_id TEXT NOT NULL CHECK(length(grant_id)=36 AND grant_id NOT GLOB '*[^a-f0-9-]*'),
 state TEXT NOT NULL CHECK(state IN ('prepared','revoked')),
 candidate_id TEXT NOT NULL CHECK(length(candidate_id)=36 AND candidate_id NOT GLOB '*[^a-f0-9-]*'),
 admission_version INTEGER NOT NULL CHECK(admission_version BETWEEN 1 AND 1000),
 draft_version INTEGER NOT NULL CHECK(draft_version BETWEEN 1 AND 1000),
 text_digest TEXT NOT NULL CHECK(length(text_digest)=64 AND text_digest NOT GLOB '*[^a-f0-9]*'),
 overlay_id TEXT NOT NULL CHECK(overlay_id='main'),
 token_hash TEXT NOT NULL CHECK(length(token_hash)=64 AND token_hash NOT GLOB '*[^a-f0-9]*'),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 actor_session_hash TEXT NOT NULL CHECK(length(actor_session_hash) BETWEEN 1 AND 128),
 actor_origin TEXT NOT NULL CHECK(length(actor_origin) BETWEEN 1 AND 512),
 request_nonce TEXT NOT NULL CHECK(length(request_nonce)=36 AND request_nonce NOT GLOB '*[^a-f0-9-]*'),
 recorded_at_ms INTEGER NOT NULL CHECK(typeof(recorded_at_ms)='integer' AND recorded_at_ms>=0),
 expires_at_ms INTEGER NOT NULL CHECK(typeof(expires_at_ms)='integer' AND expires_at_ms>=0),
 PRIMARY KEY(site_id,version),UNIQUE(site_id,grant_id),UNIQUE(site_id,request_nonce),
 FOREIGN KEY(site_id,candidate_id) REFERENCES community_tts_candidates(site_id,candidate_id) ON DELETE CASCADE,
 FOREIGN KEY(site_id,admission_version) REFERENCES community_tts_admission_grants(site_id,version) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS community_tts_speech_site_time ON community_tts_speech_grants(site_id,recorded_at_ms DESC);
CREATE INDEX IF NOT EXISTS community_tts_speech_global_time ON community_tts_speech_grants(recorded_at_ms);
CREATE TRIGGER IF NOT EXISTS community_tts_speech_guard BEFORE INSERT ON community_tts_speech_grants BEGIN
 SELECT CASE WHEN NEW.version<>coalesce((SELECT max(v.version) FROM community_tts_speech_grants v WHERE v.site_id=NEW.site_id),0)+1 OR NOT EXISTS(SELECT 1 FROM sites WHERE id=NEW.site_id AND status='active')
 OR (SELECT count(*) FROM community_tts_speech_grants WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-60000)>=10
 OR (SELECT count(*) FROM community_tts_speech_grants WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-86400000)>=150
 OR (SELECT count(*) FROM community_tts_speech_grants WHERE recorded_at_ms>=NEW.recorded_at_ms-86400000)>=1500
 THEN RAISE(ABORT,'tts_speech_revision_or_quota') END;
 SELECT CASE WHEN NEW.state='prepared' AND (NEW.expires_at_ms<=NEW.recorded_at_ms OR NEW.expires_at_ms>NEW.recorded_at_ms+60000 OR EXISTS(SELECT 1 FROM community_tts_speech_grants g WHERE g.site_id=NEW.site_id AND g.state='prepared' AND (g.candidate_id=NEW.candidate_id OR g.version=NEW.version-1 AND g.expires_at_ms>NEW.recorded_at_ms)) OR NOT EXISTS(SELECT 1 FROM community_tts_candidates c JOIN community_tts_candidate_reviews r ON r.site_id=c.site_id AND r.candidate_id=c.candidate_id AND r.version=(SELECT max(x.version) FROM community_tts_candidate_reviews x WHERE x.site_id=r.site_id AND x.candidate_id=r.candidate_id) JOIN community_tts_admission_grants a ON a.site_id=c.site_id AND a.version=c.admission_version JOIN chatbot_overlay_tokens t ON t.site_id=c.site_id AND t.overlay_id=NEW.overlay_id AND t.token_hash=NEW.token_hash WHERE c.site_id=NEW.site_id AND c.candidate_id=NEW.candidate_id AND c.admission_version=NEW.admission_version AND c.draft_version=NEW.draft_version AND c.expires_at_ms>=NEW.expires_at_ms AND r.state='approved' AND r.version=1 AND a.state='admitted' AND a.expires_at_ms>=NEW.expires_at_ms AND a.actor_id=NEW.actor_id AND a.actor_session_hash=NEW.actor_session_hash AND a.actor_origin=NEW.actor_origin AND a.version=(SELECT max(x.version) FROM community_tts_admission_grants x WHERE x.site_id=a.site_id) AND a.draft_version=(SELECT max(d.version) FROM community_tts_profile_drafts d WHERE d.site_id=a.site_id) AND t.enabled=1 AND t.revoked_at_ms IS NULL AND t.expires_at_ms>=NEW.expires_at_ms))
 OR NEW.state='revoked' AND NOT EXISTS(SELECT 1 FROM community_tts_speech_grants g WHERE g.site_id=NEW.site_id AND g.version=NEW.version-1 AND g.state='prepared' AND g.candidate_id=NEW.candidate_id AND g.admission_version=NEW.admission_version AND g.draft_version=NEW.draft_version AND g.text_digest=NEW.text_digest AND g.token_hash=NEW.token_hash AND g.expires_at_ms=NEW.expires_at_ms)
 THEN RAISE(ABORT,'tts_speech_grant') END;
END;
CREATE TRIGGER IF NOT EXISTS community_tts_speech_immutable_update BEFORE UPDATE ON community_tts_speech_grants BEGIN SELECT RAISE(ABORT,'tts_speech_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_tts_speech_immutable_delete BEFORE DELETE ON community_tts_speech_grants WHEN EXISTS(SELECT 1 FROM community_tts_candidates WHERE site_id=OLD.site_id AND candidate_id=OLD.candidate_id) BEGIN SELECT RAISE(ABORT,'tts_speech_immutable'); END;
