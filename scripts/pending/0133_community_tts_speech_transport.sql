-- Review-only desired pause/resume of an already claimed TTS grant.
-- No extension of grant lifetime, replay, additional claim, actual audio or provider call.
CREATE TABLE IF NOT EXISTS community_tts_speech_transport (
 site_id TEXT NOT NULL,grant_version INTEGER NOT NULL CHECK(grant_version BETWEEN 1 AND 1000),
 grant_id TEXT NOT NULL CHECK(length(grant_id)=36 AND grant_id NOT GLOB '*[^a-f0-9-]*'),
 version INTEGER NOT NULL CHECK(typeof(version)='integer' AND version BETWEEN 1 AND 20),
 state TEXT NOT NULL CHECK(state IN ('paused','playing')),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 request_nonce TEXT NOT NULL CHECK(length(request_nonce)=36 AND request_nonce NOT GLOB '*[^a-f0-9-]*'),
 recorded_at_ms INTEGER NOT NULL CHECK(typeof(recorded_at_ms)='integer' AND recorded_at_ms>=0),
 PRIMARY KEY(site_id,grant_id,version),UNIQUE(site_id,request_nonce),
 FOREIGN KEY(site_id,grant_version) REFERENCES community_tts_speech_grants(site_id,version) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS community_tts_transport_site_time ON community_tts_speech_transport(site_id,recorded_at_ms);
CREATE INDEX IF NOT EXISTS community_tts_transport_global_time ON community_tts_speech_transport(recorded_at_ms);
CREATE TRIGGER IF NOT EXISTS community_tts_transport_guard BEFORE INSERT ON community_tts_speech_transport BEGIN
 SELECT CASE WHEN NEW.version<>coalesce((SELECT max(v.version) FROM community_tts_speech_transport v WHERE v.site_id=NEW.site_id AND v.grant_id=NEW.grant_id),0)+1
 OR NEW.state=coalesce((SELECT v.state FROM community_tts_speech_transport v WHERE v.site_id=NEW.site_id AND v.grant_id=NEW.grant_id ORDER BY version DESC LIMIT 1),'playing')
 OR NOT EXISTS(SELECT 1 FROM community_tts_speech_grants g JOIN community_tts_speech_claims c ON c.site_id=g.site_id AND c.grant_id=g.grant_id AND c.grant_version=g.version WHERE g.site_id=NEW.site_id AND g.version=NEW.grant_version AND g.grant_id=NEW.grant_id AND g.state='prepared' AND g.actor_id=NEW.actor_id AND g.expires_at_ms>NEW.recorded_at_ms AND c.claimed_at_ms<=NEW.recorded_at_ms AND g.version=(SELECT max(x.version) FROM community_tts_speech_grants x WHERE x.site_id=g.site_id) AND EXISTS(SELECT 1 FROM community_tts_candidates k JOIN community_tts_candidate_reviews r ON r.site_id=k.site_id AND r.candidate_id=k.candidate_id JOIN community_tts_admission_grants a ON a.site_id=k.site_id AND a.version=k.admission_version JOIN chatbot_overlay_tokens t ON t.site_id=g.site_id AND t.overlay_id=g.overlay_id AND t.token_hash=g.token_hash WHERE k.site_id=g.site_id AND k.candidate_id=g.candidate_id AND k.expires_at_ms>NEW.recorded_at_ms AND r.version=1 AND r.state='approved' AND r.version=(SELECT max(y.version) FROM community_tts_candidate_reviews y WHERE y.site_id=r.site_id AND y.candidate_id=r.candidate_id) AND a.state='admitted' AND a.expires_at_ms>NEW.recorded_at_ms AND a.version=(SELECT max(y.version) FROM community_tts_admission_grants y WHERE y.site_id=a.site_id) AND a.draft_version=(SELECT max(d.version) FROM community_tts_profile_drafts d WHERE d.site_id=a.site_id) AND t.enabled=1 AND t.revoked_at_ms IS NULL AND t.expires_at_ms>NEW.recorded_at_ms))
 OR (SELECT count(*) FROM community_tts_speech_transport WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-60000)>=20
 OR (SELECT count(*) FROM community_tts_speech_transport WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-86400000)>=300
 OR (SELECT count(*) FROM community_tts_speech_transport WHERE recorded_at_ms>=NEW.recorded_at_ms-86400000)>=3000
 THEN RAISE(ABORT,'tts_transport_grant_or_quota') END;
END;
CREATE TRIGGER IF NOT EXISTS community_tts_transport_immutable_update BEFORE UPDATE ON community_tts_speech_transport BEGIN SELECT RAISE(ABORT,'tts_transport_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_tts_transport_immutable_delete BEFORE DELETE ON community_tts_speech_transport WHEN EXISTS(SELECT 1 FROM community_tts_speech_grants WHERE site_id=OLD.site_id AND version=OLD.grant_version AND grant_id=OLD.grant_id) BEGIN SELECT RAISE(ABORT,'tts_transport_immutable'); END;
