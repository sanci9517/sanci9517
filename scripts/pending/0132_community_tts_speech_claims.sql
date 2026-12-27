-- Review-only one-shot OBS TTS claim; no repeated text delivery after a claim.
CREATE TABLE IF NOT EXISTS community_tts_speech_claims (
 site_id TEXT NOT NULL,grant_version INTEGER NOT NULL CHECK(grant_version BETWEEN 1 AND 1000),
 grant_id TEXT NOT NULL CHECK(length(grant_id)=36 AND grant_id NOT GLOB '*[^a-f0-9-]*'),
 claim_nonce TEXT NOT NULL CHECK(length(claim_nonce)=36 AND claim_nonce NOT GLOB '*[^a-f0-9-]*'),
 claimed_at_ms INTEGER NOT NULL CHECK(typeof(claimed_at_ms)='integer' AND claimed_at_ms>=0),
 PRIMARY KEY(site_id,grant_id),UNIQUE(site_id,claim_nonce),
 FOREIGN KEY(site_id,grant_version) REFERENCES community_tts_speech_grants(site_id,version) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS community_tts_claim_site_time ON community_tts_speech_claims(site_id,claimed_at_ms DESC);
CREATE INDEX IF NOT EXISTS community_tts_claim_global_time ON community_tts_speech_claims(claimed_at_ms);
CREATE TRIGGER IF NOT EXISTS community_tts_claim_guard BEFORE INSERT ON community_tts_speech_claims BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM community_tts_speech_grants g JOIN community_tts_candidates c ON c.site_id=g.site_id AND c.candidate_id=g.candidate_id JOIN community_tts_candidate_reviews r ON r.site_id=c.site_id AND r.candidate_id=c.candidate_id AND r.version=(SELECT max(x.version) FROM community_tts_candidate_reviews x WHERE x.site_id=r.site_id AND x.candidate_id=r.candidate_id) JOIN community_tts_admission_grants a ON a.site_id=c.site_id AND a.version=c.admission_version JOIN chatbot_overlay_tokens t ON t.site_id=g.site_id AND t.overlay_id=g.overlay_id AND t.token_hash=g.token_hash WHERE g.site_id=NEW.site_id AND g.version=NEW.grant_version AND g.grant_id=NEW.grant_id AND g.state='prepared' AND g.expires_at_ms>NEW.claimed_at_ms AND g.recorded_at_ms<=NEW.claimed_at_ms AND g.version=(SELECT max(x.version) FROM community_tts_speech_grants x WHERE x.site_id=g.site_id) AND c.expires_at_ms>NEW.claimed_at_ms AND r.state='approved' AND r.version=1 AND a.state='admitted' AND a.expires_at_ms>NEW.claimed_at_ms AND a.version=(SELECT max(x.version) FROM community_tts_admission_grants x WHERE x.site_id=a.site_id) AND a.draft_version=(SELECT max(d.version) FROM community_tts_profile_drafts d WHERE d.site_id=a.site_id) AND t.enabled=1 AND t.revoked_at_ms IS NULL AND t.expires_at_ms>NEW.claimed_at_ms)
 OR (SELECT count(*) FROM community_tts_speech_claims WHERE site_id=NEW.site_id AND claimed_at_ms>=NEW.claimed_at_ms-60000)>=5
 OR (SELECT count(*) FROM community_tts_speech_claims WHERE site_id=NEW.site_id AND claimed_at_ms>=NEW.claimed_at_ms-86400000)>=100
 OR (SELECT count(*) FROM community_tts_speech_claims WHERE claimed_at_ms>=NEW.claimed_at_ms-86400000)>=1000
 THEN RAISE(ABORT,'tts_claim_grant_or_quota') END;
END;
CREATE TRIGGER IF NOT EXISTS community_tts_claim_immutable_update BEFORE UPDATE ON community_tts_speech_claims BEGIN SELECT RAISE(ABORT,'tts_claim_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_tts_claim_immutable_delete BEFORE DELETE ON community_tts_speech_claims WHEN EXISTS(SELECT 1 FROM community_tts_speech_grants WHERE site_id=OLD.site_id AND version=OLD.grant_version AND grant_id=OLD.grant_id) BEGIN SELECT RAISE(ABORT,'tts_claim_immutable'); END;
