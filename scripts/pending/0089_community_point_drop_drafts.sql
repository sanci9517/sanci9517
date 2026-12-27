-- Review-only Creator point-drop draft library. This schema cannot create
-- a live session, award points, send chat, or mutate the canonical ledger.
CREATE TABLE IF NOT EXISTS community_point_drop_drafts (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 drop_id TEXT NOT NULL CHECK(length(drop_id)=36 AND drop_id NOT GLOB '*[^a-f0-9-]*'),
 revision INTEGER NOT NULL CHECK(typeof(revision)='integer' AND revision BETWEEN 1 AND 2147483647),
 channel_connection_id TEXT NOT NULL CHECK(length(channel_connection_id) BETWEEN 1 AND 128),
 broadcaster_id TEXT NOT NULL CHECK(length(broadcaster_id) BETWEEN 1 AND 32 AND broadcaster_id NOT GLOB '*[^0-9]*' AND substr(broadcaster_id,1,1)<>'0'),
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 64),
 claim_trigger TEXT NOT NULL CHECK(length(claim_trigger) BETWEEN 2 AND 24 AND claim_trigger NOT GLOB '*[^a-z0-9_-]*'),
 amount INTEGER NOT NULL CHECK(typeof(amount)='integer' AND amount BETWEEN 1 AND 100),
 duration_seconds INTEGER NOT NULL CHECK(typeof(duration_seconds)='integer' AND duration_seconds BETWEEN 60 AND 600),
 max_claims INTEGER NOT NULL CHECK(typeof(max_claims)='integer' AND max_claims BETWEEN 1 AND 100),
 audience TEXT NOT NULL CHECK(audience IN ('viewer','subscriber')),
 scheduled_at_ms INTEGER CHECK(scheduled_at_ms IS NULL OR (typeof(scheduled_at_ms)='integer' AND scheduled_at_ms>=0 AND scheduled_at_ms%60000=0)),
 state TEXT NOT NULL CHECK(state IN ('draft','cancelled')),
 last_request_id TEXT NOT NULL CHECK(length(last_request_id)=36 AND last_request_id NOT GLOB '*[^a-f0-9-]*'),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 operation TEXT NOT NULL CHECK(operation IN ('create','update','cancel')),
 created_at_ms INTEGER NOT NULL CHECK(typeof(created_at_ms)='integer' AND created_at_ms>=0),
 updated_at_ms INTEGER NOT NULL CHECK(typeof(updated_at_ms)='integer' AND updated_at_ms>=created_at_ms),
 PRIMARY KEY(site_id,drop_id), UNIQUE(site_id,last_request_id)
);
CREATE TABLE IF NOT EXISTS community_point_drop_draft_quota (
 scope_id TEXT NOT NULL CHECK(scope_id='global' OR (scope_id LIKE 'site:%' AND length(scope_id) BETWEEN 6 AND 140)),
 bucket_kind TEXT NOT NULL CHECK(bucket_kind IN ('day','minute')),
 bucket INTEGER NOT NULL CHECK(typeof(bucket)='integer' AND bucket>=0),
 used INTEGER NOT NULL CHECK(typeof(used)='integer' AND used>=1 AND
 ((scope_id='global' AND bucket_kind='day' AND used<=5000) OR (scope_id<>'global' AND bucket_kind='day' AND used<=100) OR (scope_id<>'global' AND bucket_kind='minute' AND used<=10))),
 PRIMARY KEY(scope_id,bucket_kind,bucket)
);
CREATE TRIGGER IF NOT EXISTS community_point_drop_draft_create_guard
BEFORE INSERT ON community_point_drop_drafts
WHEN NEW.operation<>'create' OR NEW.state<>'draft' OR NEW.revision<>1 OR NEW.created_at_ms<>NEW.updated_at_ms
 OR NOT EXISTS(SELECT 1 FROM sites s JOIN site_twitch_connections t ON t.site_id=s.id AND t.status='connected' WHERE s.id=NEW.site_id AND s.status='active' AND t.id=NEW.channel_connection_id AND t.broadcaster_id=NEW.broadcaster_id)
 OR NEW.scheduled_at_ms IS NOT NULL AND NEW.scheduled_at_ms NOT BETWEEN NEW.updated_at_ms-30000 AND NEW.updated_at_ms+604800000
 OR (SELECT count(*) FROM community_point_drop_drafts WHERE site_id=NEW.site_id)>=200
 OR COALESCE((SELECT used FROM community_point_drop_draft_quota WHERE scope_id='site:'||NEW.site_id AND bucket_kind='minute' AND bucket=NEW.updated_at_ms/60000),0)>=10
 OR COALESCE((SELECT used FROM community_point_drop_draft_quota WHERE scope_id='site:'||NEW.site_id AND bucket_kind='day' AND bucket=NEW.updated_at_ms/86400000),0)>=100
 OR COALESCE((SELECT used FROM community_point_drop_draft_quota WHERE scope_id='global' AND bucket_kind='day' AND bucket=NEW.updated_at_ms/86400000),0)>=5000
BEGIN SELECT RAISE(ABORT,'invalid_point_drop_draft_create'); END;
CREATE TRIGGER IF NOT EXISTS community_point_drop_draft_update_guard
BEFORE UPDATE ON community_point_drop_drafts
WHEN NEW.site_id<>OLD.site_id OR NEW.drop_id<>OLD.drop_id OR NEW.channel_connection_id<>OLD.channel_connection_id OR NEW.broadcaster_id<>OLD.broadcaster_id OR NEW.created_at_ms<>OLD.created_at_ms
 OR NEW.revision<>OLD.revision+1 OR NEW.updated_at_ms<OLD.updated_at_ms OR NEW.last_request_id=OLD.last_request_id OR OLD.state<>'draft'
 OR NOT EXISTS(SELECT 1 FROM sites WHERE id=NEW.site_id AND status='active')
 OR NOT((NEW.operation='update' AND NEW.state='draft'
   AND EXISTS(SELECT 1 FROM site_twitch_connections t WHERE t.site_id=NEW.site_id AND t.status='connected' AND t.id=NEW.channel_connection_id AND t.broadcaster_id=NEW.broadcaster_id)
   AND (NEW.scheduled_at_ms IS NULL OR NEW.scheduled_at_ms BETWEEN NEW.updated_at_ms-30000 AND NEW.updated_at_ms+604800000))
   OR (NEW.operation='cancel' AND NEW.state='cancelled' AND NEW.title=OLD.title AND NEW.claim_trigger=OLD.claim_trigger AND NEW.amount=OLD.amount AND NEW.duration_seconds=OLD.duration_seconds AND NEW.max_claims=OLD.max_claims AND NEW.audience=OLD.audience AND NEW.scheduled_at_ms IS OLD.scheduled_at_ms))
 OR COALESCE((SELECT used FROM community_point_drop_draft_quota WHERE scope_id='site:'||NEW.site_id AND bucket_kind='minute' AND bucket=NEW.updated_at_ms/60000),0)>=10
 OR COALESCE((SELECT used FROM community_point_drop_draft_quota WHERE scope_id='site:'||NEW.site_id AND bucket_kind='day' AND bucket=NEW.updated_at_ms/86400000),0)>=100
 OR COALESCE((SELECT used FROM community_point_drop_draft_quota WHERE scope_id='global' AND bucket_kind='day' AND bucket=NEW.updated_at_ms/86400000),0)>=5000
BEGIN SELECT RAISE(ABORT,'invalid_point_drop_draft_transition'); END;
CREATE TRIGGER IF NOT EXISTS community_point_drop_draft_insert_quota
AFTER INSERT ON community_point_drop_drafts
BEGIN
 INSERT INTO community_point_drop_draft_quota VALUES('site:'||NEW.site_id,'minute',NEW.updated_at_ms/60000,1) ON CONFLICT(scope_id,bucket_kind,bucket) DO UPDATE SET used=used+1;
 INSERT INTO community_point_drop_draft_quota VALUES('site:'||NEW.site_id,'day',NEW.updated_at_ms/86400000,1) ON CONFLICT(scope_id,bucket_kind,bucket) DO UPDATE SET used=used+1;
 INSERT INTO community_point_drop_draft_quota VALUES('global','day',NEW.updated_at_ms/86400000,1) ON CONFLICT(scope_id,bucket_kind,bucket) DO UPDATE SET used=used+1;
 DELETE FROM community_point_drop_draft_quota WHERE scope_id IN ('site:'||NEW.site_id,'global') AND ((bucket_kind='day' AND bucket<NEW.updated_at_ms/86400000-1) OR (bucket_kind='minute' AND bucket<NEW.updated_at_ms/60000-1));
END;
CREATE TRIGGER IF NOT EXISTS community_point_drop_draft_update_quota
AFTER UPDATE ON community_point_drop_drafts
BEGIN
 INSERT INTO community_point_drop_draft_quota VALUES('site:'||NEW.site_id,'minute',NEW.updated_at_ms/60000,1) ON CONFLICT(scope_id,bucket_kind,bucket) DO UPDATE SET used=used+1;
 INSERT INTO community_point_drop_draft_quota VALUES('site:'||NEW.site_id,'day',NEW.updated_at_ms/86400000,1) ON CONFLICT(scope_id,bucket_kind,bucket) DO UPDATE SET used=used+1;
 INSERT INTO community_point_drop_draft_quota VALUES('global','day',NEW.updated_at_ms/86400000,1) ON CONFLICT(scope_id,bucket_kind,bucket) DO UPDATE SET used=used+1;
 DELETE FROM community_point_drop_draft_quota WHERE scope_id IN ('site:'||NEW.site_id,'global') AND ((bucket_kind='day' AND bucket<NEW.updated_at_ms/86400000-1) OR (bucket_kind='minute' AND bucket<NEW.updated_at_ms/60000-1));
END;
