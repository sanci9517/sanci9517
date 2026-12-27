-- Review only. Explicit Creator-owned draft/open/close of a canonical round.
-- No automatic sweep, provider action, winner selection or publication.
CREATE TABLE IF NOT EXISTS community_round_authoring_audit (
 site_id TEXT NOT NULL REFERENCES sites(id),
 request_id TEXT NOT NULL CHECK(length(request_id)=36),
 effect_id TEXT NOT NULL UNIQUE CHECK(length(effect_id)=36),
 round_id TEXT NOT NULL CHECK(length(round_id)=36),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 connection_id TEXT NOT NULL CHECK(length(connection_id) BETWEEN 1 AND 128),
 channel_id TEXT NOT NULL CHECK(length(channel_id) BETWEEN 1 AND 32 AND channel_id NOT GLOB '*[^0-9]*'),
 channel_generation TEXT NOT NULL CHECK(length(channel_generation)=32 AND channel_generation NOT GLOB '*[^0-9a-f]*'),
 action TEXT NOT NULL CHECK(action IN ('create','open','close','cancel')),
 kind TEXT NOT NULL CHECK(kind IN ('game','giveaway')),
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 100),
 rules TEXT NOT NULL CHECK(length(rules)<=2000),
 capacity INTEGER NOT NULL CHECK(typeof(capacity)='integer' AND capacity BETWEEN 1 AND 500),
 required_role TEXT NOT NULL CHECK(required_role IN ('all','subscriber','vip','moderator')),
 deadline_at INTEGER NOT NULL CHECK(typeof(deadline_at)='integer' AND deadline_at>0),
 snapshot_hash TEXT NOT NULL CHECK(length(snapshot_hash)=64 AND snapshot_hash NOT GLOB '*[^0-9a-f]*'),
 recorded_at INTEGER NOT NULL CHECK(typeof(recorded_at)='integer' AND recorded_at>=0),
 PRIMARY KEY(site_id,request_id),
 CHECK(kind='game' OR (capacity=500 AND required_role='all' AND length(rules)>0))
);
CREATE INDEX IF NOT EXISTS community_round_authoring_audit_round ON community_round_authoring_audit(site_id,round_id,recorded_at DESC);
CREATE TRIGGER IF NOT EXISTS community_round_authoring_immutable_update BEFORE UPDATE ON community_round_authoring_audit BEGIN SELECT RAISE(ABORT,'round_authoring_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_round_authoring_immutable_delete BEFORE DELETE ON community_round_authoring_audit BEGIN SELECT RAISE(ABORT,'round_authoring_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_round_authoring_apply AFTER INSERT ON community_round_authoring_audit BEGIN
 SELECT CASE WHEN NEW.action IN ('create','open') AND NEW.deadline_at<=NEW.recorded_at THEN RAISE(ABORT,'round_authoring_deadline') END;
 SELECT CASE WHEN NEW.action='create' AND EXISTS(SELECT 1 FROM community_rounds r WHERE r.site_id=NEW.site_id AND r.kind=NEW.kind AND r.rehearsal=0 AND r.status IN ('draft','open')) THEN RAISE(ABORT,'round_authoring_active') END;
 INSERT INTO community_rounds(id,site_id,kind,rehearsal,title,rules,status,created_at,created_by,deadline_at)
 SELECT NEW.round_id,NEW.site_id,NEW.kind,0,NEW.title,NEW.rules,'draft',NEW.recorded_at,NEW.actor_id,NEW.deadline_at WHERE NEW.action='create';
 INSERT INTO community_round_options(round_id,capacity,required_role)
 SELECT NEW.round_id,NEW.capacity,NEW.required_role WHERE NEW.action='create';
 SELECT CASE WHEN NEW.action<>'create' AND NOT EXISTS(SELECT 1 FROM community_round_authoring_audit a WHERE a.site_id=NEW.site_id AND a.round_id=NEW.round_id AND a.action='create' AND a.connection_id=NEW.connection_id AND a.channel_id=NEW.channel_id AND a.channel_generation=NEW.channel_generation) THEN RAISE(ABORT,'round_authoring_connection_changed') END;
 SELECT CASE WHEN NEW.action<>'create' AND NOT EXISTS(
  SELECT 1 FROM community_rounds r JOIN community_round_options o ON o.round_id=r.id
  WHERE r.id=NEW.round_id AND r.site_id=NEW.site_id AND r.kind=NEW.kind AND r.rehearsal=0 AND r.title=NEW.title AND r.rules=NEW.rules AND r.deadline_at=NEW.deadline_at AND o.capacity=NEW.capacity AND o.required_role=NEW.required_role
    AND ((NEW.action='open' AND r.status='draft' AND r.opened_at IS NULL AND r.closed_at IS NULL AND r.created_at<=NEW.recorded_at
      AND NOT EXISTS(SELECT 1 FROM community_rounds other WHERE other.site_id=r.site_id AND other.kind=r.kind AND other.rehearsal=0 AND other.status='open'))
      OR (NEW.action='close' AND r.status='open' AND r.opened_at<=NEW.recorded_at AND r.closed_at IS NULL)
      OR (NEW.action='cancel' AND r.status='draft' AND r.opened_at IS NULL AND r.closed_at IS NULL))
 ) THEN RAISE(ABORT,'round_authoring_stale') END;
 UPDATE community_rounds SET status='open',opened_at=NEW.recorded_at WHERE NEW.action='open' AND site_id=NEW.site_id AND id=NEW.round_id;
 UPDATE community_rounds SET status='closed',closed_at=min(NEW.deadline_at,NEW.recorded_at) WHERE NEW.action='close' AND site_id=NEW.site_id AND id=NEW.round_id;
 UPDATE community_rounds SET status='closed',closed_at=NEW.recorded_at WHERE NEW.action='cancel' AND site_id=NEW.site_id AND id=NEW.round_id;
 INSERT INTO community_giveaway_snapshots(round_id,snapshot_id,closed_at,eligible_count)
 SELECT r.id,NEW.effect_id,r.closed_at,(SELECT count(*) FROM community_entries e WHERE e.round_id=r.id AND e.status='waiting')
 FROM community_rounds r WHERE NEW.action='close' AND NEW.kind='giveaway' AND r.id=NEW.round_id AND r.site_id=NEW.site_id AND r.status='closed';
 INSERT INTO community_giveaway_snapshot_entries(round_id,participant_id,login,joined_at)
 SELECT e.round_id,e.participant_id,e.login,e.joined_at FROM community_entries e JOIN community_giveaway_snapshots s ON s.round_id=e.round_id AND s.snapshot_id=NEW.effect_id
 WHERE NEW.action='close' AND NEW.kind='giveaway' AND e.round_id=NEW.round_id AND e.status='waiting';
END;
