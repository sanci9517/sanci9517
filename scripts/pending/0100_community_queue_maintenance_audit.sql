-- Review only. A confirmed admin operation applies only to the exact open
-- own game queue. No entry deletion, no provider action, no points.
CREATE TABLE IF NOT EXISTS community_queue_maintenance_audit (
 action_id TEXT PRIMARY KEY CHECK(length(action_id)=36),
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 round_id TEXT NOT NULL REFERENCES community_rounds(id) ON DELETE CASCADE,
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 action TEXT NOT NULL CHECK(action IN ('remove','clear')),
 target_participant_id TEXT,
 expected_count INTEGER NOT NULL CHECK(expected_count BETWEEN 1 AND 500),
 snapshot_hash TEXT NOT NULL CHECK(length(snapshot_hash)=64 AND snapshot_hash NOT GLOB '*[^a-f0-9]*'),
 applied_at INTEGER NOT NULL CHECK(applied_at>=0),
 CHECK((action='remove' AND target_participant_id IS NOT NULL AND length(target_participant_id) BETWEEN 1 AND 32 AND target_participant_id NOT GLOB '*[^0-9]*' AND expected_count=1)
    OR (action='clear' AND target_participant_id IS NULL))
);
CREATE INDEX IF NOT EXISTS community_queue_maintenance_round
 ON community_queue_maintenance_audit(site_id,round_id,applied_at);
CREATE TRIGGER IF NOT EXISTS community_queue_maintenance_apply
AFTER INSERT ON community_queue_maintenance_audit BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM community_rounds r WHERE r.id=NEW.round_id AND r.site_id=NEW.site_id AND r.kind='game' AND r.rehearsal=0 AND r.status='open' AND r.opened_at<=NEW.applied_at AND (r.deadline_at IS NULL OR r.deadline_at>NEW.applied_at)) THEN RAISE(ABORT,'queue_maintenance_round') END;
 UPDATE community_entries SET status='left',event_at=NEW.applied_at
 WHERE round_id=NEW.round_id AND status='waiting' AND event_at<=NEW.applied_at
 AND (NEW.action='clear' OR participant_id=NEW.target_participant_id);
 SELECT CASE WHEN changes()<>NEW.expected_count THEN RAISE(ABORT,'queue_maintenance_count') END;
END;
CREATE TRIGGER IF NOT EXISTS community_queue_maintenance_immutable_update
BEFORE UPDATE ON community_queue_maintenance_audit BEGIN SELECT RAISE(ABORT,'queue_maintenance_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_queue_maintenance_immutable_delete
BEFORE DELETE ON community_queue_maintenance_audit WHEN EXISTS(SELECT 1 FROM community_rounds WHERE id=OLD.round_id) AND EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id) BEGIN SELECT RAISE(ABORT,'queue_maintenance_immutable'); END;
