-- Review only: private risk-free quiz planning. No live session, answers,
-- wager, prize, points, provider operation or public data.
CREATE TABLE IF NOT EXISTS community_quiz_draft_revisions (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 quiz_id TEXT NOT NULL CHECK(length(quiz_id)=36 AND quiz_id NOT GLOB '*[^a-f0-9-]*'),
 revision INTEGER NOT NULL CHECK(typeof(revision)='integer' AND revision BETWEEN 1 AND 1000),
 connection_id TEXT NOT NULL CHECK(length(connection_id) BETWEEN 1 AND 128),
 channel_id TEXT NOT NULL CHECK(length(channel_id) BETWEEN 1 AND 32 AND channel_id NOT GLOB '*[^0-9]*' AND substr(channel_id,1,1)<>'0'),
 channel_generation TEXT NOT NULL CHECK(length(channel_generation)=32 AND channel_generation NOT GLOB '*[^a-f0-9]*'),
 question TEXT NOT NULL CHECK(length(question) BETWEEN 1 AND 160),
 options_json TEXT NOT NULL CHECK(json_valid(options_json) AND json_type(options_json)='array' AND json_array_length(options_json) BETWEEN 2 AND 4 AND length(options_json)<=1600),
 correct_index INTEGER NOT NULL CHECK(typeof(correct_index)='integer' AND correct_index>=0 AND correct_index<json_array_length(options_json)),
 duration_seconds INTEGER NOT NULL CHECK(typeof(duration_seconds)='integer' AND duration_seconds BETWEEN 15 AND 120),
 state TEXT NOT NULL CHECK(state IN ('draft','cancelled')),
 operation TEXT NOT NULL CHECK(operation IN ('create','revise','cancel')),
 request_id TEXT NOT NULL CHECK(length(request_id)=36 AND request_id NOT GLOB '*[^a-f0-9-]*'),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 recorded_at_ms INTEGER NOT NULL CHECK(typeof(recorded_at_ms)='integer' AND recorded_at_ms>=0),
 PRIMARY KEY(site_id,quiz_id,revision), UNIQUE(site_id,request_id)
);
CREATE INDEX IF NOT EXISTS community_quiz_draft_site_time ON community_quiz_draft_revisions(site_id,recorded_at_ms);
CREATE INDEX IF NOT EXISTS community_quiz_draft_global_time ON community_quiz_draft_revisions(recorded_at_ms);
CREATE TRIGGER IF NOT EXISTS community_quiz_draft_transition
BEFORE INSERT ON community_quiz_draft_revisions BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM sites WHERE id=NEW.site_id AND status='active') OR
 EXISTS(SELECT 1 FROM json_each(NEW.options_json) WHERE type<>'text' OR length(value) NOT BETWEEN 1 AND 80 OR trim(value)<>value) OR
 (SELECT count(DISTINCT lower(value)) FROM json_each(NEW.options_json))<>json_array_length(NEW.options_json)
 THEN RAISE(ABORT,'quiz_invalid_question') END;
 SELECT CASE WHEN NEW.revision<>coalesce((SELECT max(revision) FROM community_quiz_draft_revisions p WHERE p.site_id=NEW.site_id AND p.quiz_id=NEW.quiz_id),0)+1 OR
 (SELECT count(*) FROM community_quiz_draft_revisions WHERE site_id=NEW.site_id)>=1000 OR
 (NEW.revision=1 AND (SELECT count(*) FROM community_quiz_draft_revisions WHERE site_id=NEW.site_id AND revision=1)>=100) OR
 (SELECT count(*) FROM community_quiz_draft_revisions WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-60000)>=10 OR
 (SELECT count(*) FROM community_quiz_draft_revisions WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-86400000)>=100 OR
 (SELECT count(*) FROM community_quiz_draft_revisions WHERE recorded_at_ms>=NEW.recorded_at_ms-86400000)>=5000
 THEN RAISE(ABORT,'quiz_revision_or_quota') END;
 SELECT CASE WHEN NEW.revision=1 AND (NEW.operation<>'create' OR NEW.state<>'draft') OR
 NEW.revision>1 AND NOT EXISTS(SELECT 1 FROM community_quiz_draft_revisions p WHERE p.site_id=NEW.site_id AND p.quiz_id=NEW.quiz_id AND p.revision=NEW.revision-1 AND p.state='draft'
 AND p.connection_id=NEW.connection_id AND p.channel_id=NEW.channel_id AND p.channel_generation=NEW.channel_generation AND p.recorded_at_ms<=NEW.recorded_at_ms
 AND ((NEW.operation='revise' AND NEW.state='draft') OR (NEW.operation='cancel' AND NEW.state='cancelled' AND p.question=NEW.question AND p.options_json=NEW.options_json AND p.correct_index=NEW.correct_index AND p.duration_seconds=NEW.duration_seconds)))
 THEN RAISE(ABORT,'quiz_invalid_transition') END;
 SELECT CASE WHEN NEW.operation<>'cancel' AND NOT EXISTS(SELECT 1 FROM site_twitch_connections t JOIN twitch_managed_channel_generations g ON g.site_id=t.site_id AND g.connection_id=t.id WHERE t.site_id=NEW.site_id AND t.id=NEW.connection_id AND t.broadcaster_id=NEW.channel_id AND g.generation=NEW.channel_generation AND t.status='connected' AND t.refresh_lock_token IS NULL AND length(t.access_token_ciphertext)>0 AND length(t.access_token_iv)>0 AND CAST(strftime('%s',t.access_token_expires_at) AS INTEGER)>NEW.recorded_at_ms/1000 AND EXISTS(SELECT 1 FROM json_each(CASE WHEN json_valid(t.scopes_json) THEN t.scopes_json ELSE '[]' END) WHERE type='text' AND value='channel:bot'))
 THEN RAISE(ABORT,'quiz_current_connection') END;
END;
CREATE TRIGGER IF NOT EXISTS community_quiz_draft_immutable_update
BEFORE UPDATE ON community_quiz_draft_revisions BEGIN SELECT RAISE(ABORT,'quiz_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_quiz_draft_immutable_delete
BEFORE DELETE ON community_quiz_draft_revisions WHEN EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id) BEGIN SELECT RAISE(ABORT,'quiz_immutable'); END;
