-- Review-only private TTS planning, never active voice or chat delivery.
CREATE TABLE IF NOT EXISTS community_tts_profile_drafts (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 version INTEGER NOT NULL CHECK(typeof(version)='integer' AND version BETWEEN 1 AND 1000),
 connection_id TEXT NOT NULL CHECK(length(connection_id) BETWEEN 1 AND 128),
 channel_id TEXT NOT NULL CHECK(length(channel_id) BETWEEN 1 AND 32 AND channel_id NOT GLOB '*[^0-9]*' AND substr(channel_id,1,1)<>'0'),
 channel_generation TEXT NOT NULL CHECK(length(channel_generation)=32 AND channel_generation NOT GLOB '*[^a-f0-9]*'),
 profile_json TEXT NOT NULL CHECK(length(profile_json)<=4096 AND json_valid(profile_json) AND json_type(profile_json)='object'),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 request_nonce TEXT NOT NULL CHECK(length(request_nonce)=36 AND request_nonce NOT GLOB '*[^a-f0-9-]*'),
 recorded_at_ms INTEGER NOT NULL CHECK(typeof(recorded_at_ms)='integer' AND recorded_at_ms>=0),
 PRIMARY KEY(site_id,version),UNIQUE(site_id,request_nonce)
);
CREATE INDEX IF NOT EXISTS community_tts_draft_site_time ON community_tts_profile_drafts(site_id,recorded_at_ms DESC);
CREATE INDEX IF NOT EXISTS community_tts_draft_global_time ON community_tts_profile_drafts(recorded_at_ms);
CREATE TRIGGER IF NOT EXISTS community_tts_draft_guard BEFORE INSERT ON community_tts_profile_drafts BEGIN
 SELECT CASE WHEN NEW.version<>coalesce((SELECT max(v.version) FROM community_tts_profile_drafts v WHERE v.site_id=NEW.site_id),0)+1 OR NOT EXISTS(SELECT 1 FROM sites WHERE id=NEW.site_id AND status='active')
 OR (SELECT count(*) FROM community_tts_profile_drafts WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-60000)>=10
 OR (SELECT count(*) FROM community_tts_profile_drafts WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-86400000)>=100
 OR (SELECT count(*) FROM community_tts_profile_drafts WHERE recorded_at_ms>=NEW.recorded_at_ms-86400000)>=1000
 THEN RAISE(ABORT,'tts_draft_revision_or_quota') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM site_twitch_connections t JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id WHERE t.site_id=NEW.site_id AND t.id=NEW.connection_id AND t.broadcaster_id=NEW.channel_id AND g.generation=NEW.channel_generation AND t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>NEW.recorded_at_ms/1000 AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot'))
 THEN RAISE(ABORT,'tts_draft_connection') END;
 SELECT CASE WHEN (SELECT count(*) FROM json_each(NEW.profile_json))<>14
 OR json_type(NEW.profile_json,'$.sources') IS NOT 'array' OR json_array_length(NEW.profile_json,'$.sources')>4 OR EXISTS(SELECT 1 FROM json_each(NEW.profile_json,'$.sources') WHERE type<>'text' OR value NOT IN ('command','reward','event','chat')) OR (SELECT count(DISTINCT value) FROM json_each(NEW.profile_json,'$.sources'))<>json_array_length(NEW.profile_json,'$.sources')
 OR json_type(NEW.profile_json,'$.roles') IS NOT 'array' OR json_array_length(NEW.profile_json,'$.roles') NOT BETWEEN 1 AND 6 OR EXISTS(SELECT 1 FROM json_each(NEW.profile_json,'$.roles') WHERE type<>'text' OR value NOT IN ('viewer','owner','moderator','subscriber','vip','founder')) OR (SELECT count(DISTINCT value) FROM json_each(NEW.profile_json,'$.roles'))<>json_array_length(NEW.profile_json,'$.roles')
 OR json_type(NEW.profile_json,'$.locale') IS NOT 'text' OR json_extract(NEW.profile_json,'$.locale') NOT IN ('hu-HU','en-US','de-DE','uk-UA')
 OR json_type(NEW.profile_json,'$.voiceName') IS NOT 'text' OR length(json_extract(NEW.profile_json,'$.voiceName'))>80
 OR json_type(NEW.profile_json,'$.rate') IS NOT 'integer' OR json_extract(NEW.profile_json,'$.rate') NOT BETWEEN 50 AND 150
 OR json_type(NEW.profile_json,'$.pitch') IS NOT 'integer' OR json_extract(NEW.profile_json,'$.pitch') NOT BETWEEN 50 AND 150
 OR json_type(NEW.profile_json,'$.volume') IS NOT 'integer' OR json_extract(NEW.profile_json,'$.volume') NOT BETWEEN 0 AND 100
 OR json_type(NEW.profile_json,'$.maxChars') IS NOT 'integer' OR json_extract(NEW.profile_json,'$.maxChars') NOT BETWEEN 20 AND 160
 OR json_type(NEW.profile_json,'$.globalCooldownSeconds') IS NOT 'integer' OR json_extract(NEW.profile_json,'$.globalCooldownSeconds') NOT BETWEEN 5 AND 600
 OR json_type(NEW.profile_json,'$.userCooldownSeconds') IS NOT 'integer' OR json_extract(NEW.profile_json,'$.userCooldownSeconds') NOT BETWEEN 10 AND 600
 OR json_type(NEW.profile_json,'$.queueMax') IS NOT 'integer' OR json_extract(NEW.profile_json,'$.queueMax') NOT BETWEEN 1 AND 20
 OR json_type(NEW.profile_json,'$.minPoints') IS NOT 'integer' OR json_extract(NEW.profile_json,'$.minPoints') NOT BETWEEN 0 AND 1000000
 OR json_type(NEW.profile_json,'$.minLevel') IS NOT 'integer' OR json_extract(NEW.profile_json,'$.minLevel') NOT BETWEEN 0 AND 1000
 OR json_type(NEW.profile_json,'$.blockedTerms') IS NOT 'array' OR json_array_length(NEW.profile_json,'$.blockedTerms')>20 OR EXISTS(SELECT 1 FROM json_each(NEW.profile_json,'$.blockedTerms') WHERE type<>'text' OR length(value) NOT BETWEEN 1 AND 40 OR trim(value)<>value) OR (SELECT count(DISTINCT lower(value)) FROM json_each(NEW.profile_json,'$.blockedTerms'))<>json_array_length(NEW.profile_json,'$.blockedTerms')
 THEN RAISE(ABORT,'tts_draft_profile') END;
END;
CREATE TRIGGER IF NOT EXISTS community_tts_draft_immutable_update BEFORE UPDATE ON community_tts_profile_drafts BEGIN SELECT RAISE(ABORT,'tts_draft_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_tts_draft_immutable_delete BEFORE DELETE ON community_tts_profile_drafts WHEN EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id) BEGIN SELECT RAISE(ABORT,'tts_draft_immutable'); END;
