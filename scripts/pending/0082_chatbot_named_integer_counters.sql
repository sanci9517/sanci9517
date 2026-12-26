-- Review-only, additive. A bounded immutable per-site revision ledger is
-- authoritative for named integer counters. Only old rows of this newly
-- created ledger are pruned; no existing table is modified.
CREATE TABLE IF NOT EXISTS chatbot_named_counter_history (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 counter_id TEXT NOT NULL CHECK(length(counter_id) BETWEEN 1 AND 40 AND counter_id GLOB '[a-z]*' AND counter_id NOT GLOB '*[^a-z0-9_-]*' AND counter_id NOT IN ('constructor','prototype','__proto__')),
 revision INTEGER NOT NULL CHECK(typeof(revision)='integer' AND revision BETWEEN 1 AND 2147483647),
 request_id TEXT NOT NULL CHECK(length(request_id)=36 AND request_id NOT GLOB '*[^a-f0-9-]*'),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 operation TEXT NOT NULL CHECK(operation IN ('create','set','add','sub','reset','archive','restore')),
 argument INTEGER CHECK(argument IS NULL OR (typeof(argument)='integer' AND argument BETWEEN -1000000000 AND 1000000000)),
 previous_value INTEGER CHECK(previous_value IS NULL OR (typeof(previous_value)='integer' AND previous_value BETWEEN -1000000000 AND 1000000000)),
 value INTEGER NOT NULL CHECK(typeof(value)='integer' AND value BETWEEN -1000000000 AND 1000000000),
 archived INTEGER NOT NULL CHECK(typeof(archived)='integer' AND archived IN (0,1)),
 occurred_at_ms INTEGER NOT NULL CHECK(typeof(occurred_at_ms)='integer' AND occurred_at_ms>=0),
 PRIMARY KEY(site_id,counter_id,revision),
 UNIQUE(site_id,request_id),
 CHECK((operation IN ('create','set','add','sub') AND argument IS NOT NULL) OR (operation IN ('reset','archive','restore') AND argument IS NULL)),
 CHECK(operation NOT IN ('add','sub') OR argument BETWEEN 1 AND 1000000)
);
-- Bounded, independent UTC admission counters survive history truncation.
-- Global daily admission caps free-tier write cost even with many tenants.
CREATE TABLE IF NOT EXISTS chatbot_named_counter_quota (
 scope_id TEXT NOT NULL CHECK(scope_id='global' OR (scope_id LIKE 'site:%' AND length(scope_id) BETWEEN 6 AND 140)),
 bucket_kind TEXT NOT NULL CHECK(bucket_kind IN ('day','minute')),
 bucket INTEGER NOT NULL CHECK(typeof(bucket)='integer' AND bucket>=0),
 used INTEGER NOT NULL CHECK(typeof(used)='integer' AND used>=1 AND
 ((scope_id='global' AND bucket_kind='day' AND used<=5000)
 OR (scope_id<>'global' AND bucket_kind='day' AND used<=200)
 OR (scope_id<>'global' AND bucket_kind='minute' AND used<=20))),
 PRIMARY KEY(scope_id,bucket_kind,bucket)
);
CREATE TRIGGER IF NOT EXISTS chatbot_named_counter_history_guard
BEFORE INSERT ON chatbot_named_counter_history
WHEN NOT EXISTS(SELECT 1 FROM sites WHERE id=NEW.site_id AND status='active')
 OR COALESCE((SELECT used FROM chatbot_named_counter_quota WHERE scope_id='site:'||NEW.site_id AND bucket_kind='minute' AND bucket=NEW.occurred_at_ms/60000),0)>=20
 OR COALESCE((SELECT used FROM chatbot_named_counter_quota WHERE scope_id='site:'||NEW.site_id AND bucket_kind='day' AND bucket=NEW.occurred_at_ms/86400000),0)>=200
 OR COALESCE((SELECT used FROM chatbot_named_counter_quota WHERE scope_id='global' AND bucket_kind='day' AND bucket=NEW.occurred_at_ms/86400000),0)>=5000
 OR (
 NEW.operation='create' AND (NEW.revision<>1 OR NEW.previous_value IS NOT NULL OR NEW.value<>NEW.argument OR NEW.archived<>0
 OR EXISTS(SELECT 1 FROM chatbot_named_counter_history WHERE site_id=NEW.site_id AND counter_id=NEW.counter_id)
 OR (SELECT count(DISTINCT counter_id) FROM chatbot_named_counter_history WHERE site_id=NEW.site_id)>=50)
) OR (NEW.operation<>'create' AND NOT EXISTS(
 SELECT 1 FROM chatbot_named_counter_history h
 WHERE h.site_id=NEW.site_id AND h.counter_id=NEW.counter_id
 AND h.revision=(SELECT max(x.revision) FROM chatbot_named_counter_history x WHERE x.site_id=h.site_id AND x.counter_id=h.counter_id)
 AND NEW.revision=h.revision+1 AND NEW.previous_value=h.value AND NEW.occurred_at_ms>=h.occurred_at_ms
 AND ((h.archived=1 AND NEW.operation='restore' AND NEW.archived=0 AND NEW.value=h.value)
 OR (h.archived=0 AND ((NEW.operation='archive' AND NEW.archived=1 AND NEW.value=h.value)
 OR (NEW.archived=0 AND ((NEW.operation='set' AND NEW.value=NEW.argument)
 OR (NEW.operation='add' AND NEW.value=h.value+NEW.argument)
 OR (NEW.operation='sub' AND NEW.value=h.value-NEW.argument)
 OR (NEW.operation='reset' AND NEW.value=0))))))
))
BEGIN SELECT RAISE(ABORT,'invalid_named_counter_transition'); END;
CREATE TRIGGER IF NOT EXISTS chatbot_named_counter_history_no_update
BEFORE UPDATE ON chatbot_named_counter_history
BEGIN SELECT RAISE(ABORT,'immutable_named_counter_history'); END;
CREATE TRIGGER IF NOT EXISTS chatbot_named_counter_history_retention
AFTER INSERT ON chatbot_named_counter_history
BEGIN
 INSERT INTO chatbot_named_counter_quota VALUES('site:'||NEW.site_id,'minute',NEW.occurred_at_ms/60000,1) ON CONFLICT(scope_id,bucket_kind,bucket) DO UPDATE SET used=used+1;
 INSERT INTO chatbot_named_counter_quota VALUES('site:'||NEW.site_id,'day',NEW.occurred_at_ms/86400000,1) ON CONFLICT(scope_id,bucket_kind,bucket) DO UPDATE SET used=used+1;
 INSERT INTO chatbot_named_counter_quota VALUES('global','day',NEW.occurred_at_ms/86400000,1) ON CONFLICT(scope_id,bucket_kind,bucket) DO UPDATE SET used=used+1;
 DELETE FROM chatbot_named_counter_quota WHERE scope_id IN ('site:'||NEW.site_id,'global') AND (
 (bucket_kind='day' AND bucket<NEW.occurred_at_ms/86400000-1) OR (bucket_kind='minute' AND bucket<NEW.occurred_at_ms/60000-1));
 DELETE FROM chatbot_named_counter_history
 WHERE site_id=NEW.site_id AND counter_id=NEW.counter_id AND revision<NEW.revision-99;
END;
