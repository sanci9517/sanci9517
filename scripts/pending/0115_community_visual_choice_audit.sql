-- Review only: private no-stakes selection among creator-authored labels.
-- No wager, payout, participant identity, provider operation or publication.
CREATE TABLE IF NOT EXISTS community_visual_choice_audit (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 request_id TEXT NOT NULL CHECK(length(request_id)=36 AND request_id NOT GLOB '*[^a-f0-9-]*'),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 connection_id TEXT NOT NULL CHECK(length(connection_id) BETWEEN 1 AND 128),
 channel_id TEXT NOT NULL CHECK(length(channel_id) BETWEEN 1 AND 32 AND channel_id NOT GLOB '*[^0-9]*' AND substr(channel_id,1,1)<>'0'),
 channel_generation TEXT NOT NULL CHECK(length(channel_generation)=32 AND channel_generation NOT GLOB '*[^a-f0-9]*'),
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 80),
 options_json TEXT NOT NULL CHECK(json_valid(options_json) AND json_type(options_json)='array' AND json_array_length(options_json) BETWEEN 2 AND 12 AND length(options_json)<=2400),
 seed TEXT NOT NULL CHECK(length(seed)=64 AND seed NOT GLOB '*[^a-f0-9]*'),
 options_digest TEXT NOT NULL CHECK(length(options_digest)=64 AND options_digest NOT GLOB '*[^a-f0-9]*'),
 selected_index INTEGER NOT NULL CHECK(typeof(selected_index)='integer' AND selected_index>=0 AND selected_index<json_array_length(options_json)),
 recorded_at_ms INTEGER NOT NULL CHECK(typeof(recorded_at_ms)='integer' AND recorded_at_ms>=0),
 PRIMARY KEY(site_id,request_id)
);
CREATE INDEX IF NOT EXISTS community_visual_choice_site_time ON community_visual_choice_audit(site_id,recorded_at_ms DESC);
CREATE INDEX IF NOT EXISTS community_visual_choice_global_time ON community_visual_choice_audit(recorded_at_ms);
CREATE TRIGGER IF NOT EXISTS community_visual_choice_guard
BEFORE INSERT ON community_visual_choice_audit BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM sites WHERE id=NEW.site_id AND status='active') OR
 EXISTS(SELECT 1 FROM json_each(NEW.options_json) WHERE type<>'text' OR length(value) NOT BETWEEN 1 AND 40 OR trim(value)<>value) OR
 (SELECT count(DISTINCT lower(value)) FROM json_each(NEW.options_json))<>json_array_length(NEW.options_json)
 OR (SELECT count(*) FROM community_visual_choice_audit WHERE site_id=NEW.site_id)>=1000
 OR (SELECT count(*) FROM community_visual_choice_audit WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-60000)>=5
 OR (SELECT count(*) FROM community_visual_choice_audit WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-86400000)>=50
 OR (SELECT count(*) FROM community_visual_choice_audit WHERE recorded_at_ms>=NEW.recorded_at_ms-86400000)>=2000
 THEN RAISE(ABORT,'visual_choice_invalid_or_quota') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM site_twitch_connections t JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id WHERE t.site_id=NEW.site_id AND t.id=NEW.connection_id AND t.broadcaster_id=NEW.channel_id AND g.generation=NEW.channel_generation AND t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>NEW.recorded_at_ms/1000 AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot'))
 THEN RAISE(ABORT,'visual_choice_current_grant') END;
END;
CREATE TRIGGER IF NOT EXISTS community_visual_choice_immutable_update
BEFORE UPDATE ON community_visual_choice_audit BEGIN SELECT RAISE(ABORT,'visual_choice_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_visual_choice_immutable_delete
BEFORE DELETE ON community_visual_choice_audit WHEN EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id) BEGIN SELECT RAISE(ABORT,'visual_choice_immutable'); END;
