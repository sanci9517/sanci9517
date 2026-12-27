-- Review-only explicit admission consent; speech remains separately gated.
CREATE TABLE IF NOT EXISTS community_tts_admission_grants (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 version INTEGER NOT NULL CHECK(typeof(version)='integer' AND version BETWEEN 1 AND 1000),
 draft_version INTEGER NOT NULL CHECK(typeof(draft_version)='integer' AND draft_version BETWEEN 1 AND 1000),
 state TEXT NOT NULL CHECK(state IN ('admitted','revoked')),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 actor_session_hash TEXT NOT NULL CHECK(length(actor_session_hash) BETWEEN 1 AND 128),
 actor_origin TEXT NOT NULL CHECK(length(actor_origin) BETWEEN 1 AND 512),
 request_nonce TEXT NOT NULL CHECK(length(request_nonce)=36 AND request_nonce NOT GLOB '*[^a-f0-9-]*'),
 recorded_at_ms INTEGER NOT NULL CHECK(typeof(recorded_at_ms)='integer' AND recorded_at_ms>=0),
 expires_at_ms INTEGER NOT NULL CHECK(typeof(expires_at_ms)='integer' AND expires_at_ms>=0),
 PRIMARY KEY(site_id,version),UNIQUE(site_id,request_nonce),
 FOREIGN KEY(site_id,draft_version) REFERENCES community_tts_profile_drafts(site_id,version) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS community_tts_admission_site_time ON community_tts_admission_grants(site_id,recorded_at_ms DESC);
CREATE INDEX IF NOT EXISTS community_tts_admission_global_time ON community_tts_admission_grants(recorded_at_ms);
CREATE TRIGGER IF NOT EXISTS community_tts_admission_guard BEFORE INSERT ON community_tts_admission_grants BEGIN
 SELECT CASE WHEN NEW.version<>coalesce((SELECT max(v.version) FROM community_tts_admission_grants v WHERE v.site_id=NEW.site_id),0)+1 OR NOT EXISTS(SELECT 1 FROM sites WHERE id=NEW.site_id AND status='active')
 OR (SELECT count(*) FROM community_tts_admission_grants WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-60000)>=10
 OR (SELECT count(*) FROM community_tts_admission_grants WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-86400000)>=100
 OR (SELECT count(*) FROM community_tts_admission_grants WHERE recorded_at_ms>=NEW.recorded_at_ms-86400000)>=1000
 THEN RAISE(ABORT,'tts_admission_revision_or_quota') END;
 SELECT CASE WHEN NEW.state='admitted' AND (NEW.expires_at_ms<>NEW.recorded_at_ms+43200000 OR NOT EXISTS(SELECT 1 FROM community_tts_profile_drafts d JOIN site_twitch_connections t ON t.site_id=d.site_id AND t.id=d.connection_id AND t.broadcaster_id=d.channel_id JOIN twitch_managed_channel_generations g ON g.site_id=d.site_id AND g.connection_id=t.id AND g.generation=d.channel_generation WHERE d.site_id=NEW.site_id AND d.version=NEW.draft_version AND d.version=(SELECT max(x.version) FROM community_tts_profile_drafts x WHERE x.site_id=d.site_id) AND d.recorded_at_ms<=NEW.recorded_at_ms AND json_array_length(d.profile_json,'$.sources')>0 AND t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>NEW.recorded_at_ms/1000 AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot')))
 OR NEW.state='revoked' AND NOT EXISTS(SELECT 1 FROM community_tts_admission_grants g WHERE g.site_id=NEW.site_id AND g.version=NEW.version-1 AND g.state='admitted' AND g.draft_version=NEW.draft_version AND g.expires_at_ms=NEW.expires_at_ms)
 THEN RAISE(ABORT,'tts_admission_grant') END;
END;
CREATE TRIGGER IF NOT EXISTS community_tts_admission_immutable_update BEFORE UPDATE ON community_tts_admission_grants BEGIN SELECT RAISE(ABORT,'tts_admission_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_tts_admission_immutable_delete BEFORE DELETE ON community_tts_admission_grants WHEN EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id) AND EXISTS(SELECT 1 FROM community_tts_profile_drafts WHERE site_id=OLD.site_id AND version=OLD.draft_version) BEGIN SELECT RAISE(ABORT,'tts_admission_immutable'); END;
