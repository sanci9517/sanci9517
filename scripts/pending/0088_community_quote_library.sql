-- Review-only Creator-authored literal quote library. Current text only;
-- deletion erases the quote, retaining an opaque tombstone to prevent replay.
CREATE TABLE IF NOT EXISTS community_quote_library (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 quote_id TEXT NOT NULL CHECK(length(quote_id)=36 AND quote_id NOT GLOB '*[^a-f0-9-]*'),
 revision INTEGER NOT NULL CHECK(typeof(revision)='integer' AND revision BETWEEN 1 AND 2147483647),
 quote_text TEXT CHECK(quote_text IS NULL OR (length(quote_text) BETWEEN 1 AND 120 AND substr(quote_text,1,1)<>'/' AND instr(quote_text,'{{')=0 AND instr(quote_text,'}}')=0)),
 state TEXT NOT NULL CHECK(state IN ('active','archived','deleted')),
 last_request_id TEXT NOT NULL CHECK(length(last_request_id)=36 AND last_request_id NOT GLOB '*[^a-f0-9-]*'),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 operation TEXT NOT NULL CHECK(operation IN ('create','update','archive','restore','delete')),
 created_at_ms INTEGER NOT NULL CHECK(typeof(created_at_ms)='integer' AND created_at_ms>=0),
 updated_at_ms INTEGER NOT NULL CHECK(typeof(updated_at_ms)='integer' AND updated_at_ms>=created_at_ms),
 PRIMARY KEY(site_id,quote_id), UNIQUE(site_id,last_request_id),
 CHECK((state='deleted' AND quote_text IS NULL) OR (state<>'deleted' AND quote_text IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS community_quote_quota (
 scope_id TEXT NOT NULL CHECK(scope_id='global' OR (scope_id LIKE 'site:%' AND length(scope_id) BETWEEN 6 AND 140)),
 bucket_kind TEXT NOT NULL CHECK(bucket_kind IN ('day','minute')),
 bucket INTEGER NOT NULL CHECK(typeof(bucket)='integer' AND bucket>=0),
 used INTEGER NOT NULL CHECK(typeof(used)='integer' AND used>=1 AND
  ((scope_id='global' AND bucket_kind='day' AND used<=5000) OR (scope_id<>'global' AND bucket_kind='day' AND used<=200) OR (scope_id<>'global' AND bucket_kind='minute' AND used<=20))),
 PRIMARY KEY(scope_id,bucket_kind,bucket)
);
CREATE TRIGGER IF NOT EXISTS community_quote_create_guard
BEFORE INSERT ON community_quote_library
WHEN NEW.operation<>'create' OR NEW.state<>'active' OR NEW.revision<>1 OR NEW.created_at_ms<>NEW.updated_at_ms
 OR NOT EXISTS(SELECT 1 FROM sites WHERE id=NEW.site_id AND status='active')
 OR (SELECT count(*) FROM community_quote_library WHERE site_id=NEW.site_id AND state<>'deleted')>=100
 OR (SELECT count(*) FROM community_quote_library WHERE site_id=NEW.site_id)>=1000
 OR COALESCE((SELECT used FROM community_quote_quota WHERE scope_id='site:'||NEW.site_id AND bucket_kind='minute' AND bucket=NEW.updated_at_ms/60000),0)>=20
 OR COALESCE((SELECT used FROM community_quote_quota WHERE scope_id='site:'||NEW.site_id AND bucket_kind='day' AND bucket=NEW.updated_at_ms/86400000),0)>=200
 OR COALESCE((SELECT used FROM community_quote_quota WHERE scope_id='global' AND bucket_kind='day' AND bucket=NEW.updated_at_ms/86400000),0)>=5000
BEGIN SELECT RAISE(ABORT,'invalid_quote_create'); END;
CREATE TRIGGER IF NOT EXISTS community_quote_update_guard
BEFORE UPDATE ON community_quote_library
WHEN NEW.site_id<>OLD.site_id OR NEW.quote_id<>OLD.quote_id OR NEW.created_at_ms<>OLD.created_at_ms OR NEW.revision<>OLD.revision+1 OR NEW.updated_at_ms<OLD.updated_at_ms OR NEW.last_request_id=OLD.last_request_id OR OLD.state='deleted'
 OR NOT EXISTS(SELECT 1 FROM sites WHERE id=NEW.site_id AND status='active')
 OR NOT ((NEW.operation='update' AND OLD.state='active' AND NEW.state='active' AND NEW.quote_text<>OLD.quote_text)
  OR (NEW.operation='archive' AND OLD.state='active' AND NEW.state='archived' AND NEW.quote_text=OLD.quote_text)
  OR (NEW.operation='restore' AND OLD.state='archived' AND NEW.state='active' AND NEW.quote_text=OLD.quote_text)
  OR (NEW.operation='delete' AND NEW.state='deleted' AND NEW.quote_text IS NULL))
 OR COALESCE((SELECT used FROM community_quote_quota WHERE scope_id='site:'||NEW.site_id AND bucket_kind='minute' AND bucket=NEW.updated_at_ms/60000),0)>=20
 OR COALESCE((SELECT used FROM community_quote_quota WHERE scope_id='site:'||NEW.site_id AND bucket_kind='day' AND bucket=NEW.updated_at_ms/86400000),0)>=200
 OR COALESCE((SELECT used FROM community_quote_quota WHERE scope_id='global' AND bucket_kind='day' AND bucket=NEW.updated_at_ms/86400000),0)>=5000
BEGIN SELECT RAISE(ABORT,'invalid_quote_transition'); END;
CREATE TRIGGER IF NOT EXISTS community_quote_insert_quota
AFTER INSERT ON community_quote_library
BEGIN
 INSERT INTO community_quote_quota VALUES('site:'||NEW.site_id,'minute',NEW.updated_at_ms/60000,1) ON CONFLICT(scope_id,bucket_kind,bucket) DO UPDATE SET used=used+1;
 INSERT INTO community_quote_quota VALUES('site:'||NEW.site_id,'day',NEW.updated_at_ms/86400000,1) ON CONFLICT(scope_id,bucket_kind,bucket) DO UPDATE SET used=used+1;
 INSERT INTO community_quote_quota VALUES('global','day',NEW.updated_at_ms/86400000,1) ON CONFLICT(scope_id,bucket_kind,bucket) DO UPDATE SET used=used+1;
 DELETE FROM community_quote_quota WHERE scope_id IN ('site:'||NEW.site_id,'global') AND ((bucket_kind='day' AND bucket<NEW.updated_at_ms/86400000-1) OR (bucket_kind='minute' AND bucket<NEW.updated_at_ms/60000-1));
END;
CREATE TRIGGER IF NOT EXISTS community_quote_update_quota
AFTER UPDATE ON community_quote_library
BEGIN
 INSERT INTO community_quote_quota VALUES('site:'||NEW.site_id,'minute',NEW.updated_at_ms/60000,1) ON CONFLICT(scope_id,bucket_kind,bucket) DO UPDATE SET used=used+1;
 INSERT INTO community_quote_quota VALUES('site:'||NEW.site_id,'day',NEW.updated_at_ms/86400000,1) ON CONFLICT(scope_id,bucket_kind,bucket) DO UPDATE SET used=used+1;
 INSERT INTO community_quote_quota VALUES('global','day',NEW.updated_at_ms/86400000,1) ON CONFLICT(scope_id,bucket_kind,bucket) DO UPDATE SET used=used+1;
 DELETE FROM community_quote_quota WHERE scope_id IN ('site:'||NEW.site_id,'global') AND ((bucket_kind='day' AND bucket<NEW.updated_at_ms/86400000-1) OR (bucket_kind='minute' AND bucket<NEW.updated_at_ms/60000-1));
END;
