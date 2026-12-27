-- Review only. Explicit free-giveaway draw from exactly frozen own eligible set.
-- No wager, points, provider action or winner publication.
CREATE TABLE IF NOT EXISTS community_giveaway_managed_draws (
 site_id TEXT NOT NULL REFERENCES sites(id),
 request_id TEXT NOT NULL CHECK(length(request_id)=36),
 draw_id TEXT NOT NULL UNIQUE CHECK(length(draw_id)=36),
 round_id TEXT NOT NULL REFERENCES community_giveaway_snapshots(round_id),
 snapshot_id TEXT NOT NULL CHECK(length(snapshot_id)=36),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 connection_id TEXT NOT NULL CHECK(length(connection_id) BETWEEN 1 AND 128),
 channel_id TEXT NOT NULL CHECK(length(channel_id) BETWEEN 1 AND 32 AND channel_id NOT GLOB '*[^0-9]*'),
 channel_generation TEXT NOT NULL CHECK(length(channel_generation)=32 AND channel_generation NOT GLOB '*[^0-9a-f]*'),
 participant_id TEXT NOT NULL CHECK(length(participant_id) BETWEEN 1 AND 32 AND participant_id NOT GLOB '*[^0-9]*'),
 draw_number INTEGER NOT NULL CHECK(typeof(draw_number)='integer' AND draw_number BETWEEN 1 AND 500),
 candidate_count INTEGER NOT NULL CHECK(typeof(candidate_count)='integer' AND candidate_count BETWEEN 1 AND 500),
 selected_index INTEGER NOT NULL CHECK(typeof(selected_index)='integer' AND selected_index>=0 AND selected_index<candidate_count),
 seed TEXT NOT NULL CHECK(length(seed)=64 AND seed NOT GLOB '*[^0-9a-f]*'),
 snapshot_digest TEXT NOT NULL CHECK(length(snapshot_digest)=64 AND snapshot_digest NOT GLOB '*[^0-9a-f]*'),
 candidate_digest TEXT NOT NULL CHECK(length(candidate_digest)=64 AND candidate_digest NOT GLOB '*[^0-9a-f]*'),
 binding_hash TEXT NOT NULL CHECK(length(binding_hash)=64 AND binding_hash NOT GLOB '*[^0-9a-f]*'),
 drawn_at INTEGER NOT NULL CHECK(typeof(drawn_at)='integer' AND drawn_at>=0),
 PRIMARY KEY(site_id,request_id),
 UNIQUE(round_id,draw_number),
 UNIQUE(round_id,participant_id)
);
CREATE INDEX IF NOT EXISTS community_giveaway_managed_draws_round ON community_giveaway_managed_draws(site_id,round_id,draw_number DESC);
CREATE TRIGGER IF NOT EXISTS community_giveaway_managed_draws_immutable_update BEFORE UPDATE ON community_giveaway_managed_draws BEGIN SELECT RAISE(ABORT,'managed_draw_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_giveaway_managed_draws_immutable_delete BEFORE DELETE ON community_giveaway_managed_draws BEGIN SELECT RAISE(ABORT,'managed_draw_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_giveaway_managed_draws_apply AFTER INSERT ON community_giveaway_managed_draws BEGIN
 SELECT CASE WHEN NOT EXISTS (
  SELECT 1 FROM community_rounds r JOIN community_round_options o ON o.round_id=r.id JOIN community_giveaway_snapshots s ON s.round_id=r.id
  JOIN community_round_authoring_audit a ON a.site_id=r.site_id AND a.round_id=r.id AND a.action='close' AND a.effect_id=s.snapshot_id
  WHERE r.site_id=NEW.site_id AND r.id=NEW.round_id AND r.kind='giveaway' AND r.rehearsal=0 AND r.status='closed' AND r.opened_at IS NOT NULL AND r.closed_at<=NEW.drawn_at
   AND o.capacity=500 AND o.required_role='all' AND s.snapshot_id=NEW.snapshot_id AND s.closed_at=r.closed_at
   AND a.connection_id=NEW.connection_id AND a.channel_id=NEW.channel_id AND a.channel_generation=NEW.channel_generation
   AND s.eligible_count=(SELECT count(*) FROM community_giveaway_snapshot_entries e WHERE e.round_id=r.id)
   AND NEW.draw_number=1+(SELECT count(*) FROM community_draws d WHERE d.round_id=r.id)
   AND NOT EXISTS(SELECT 1 FROM community_draws d WHERE d.round_id=r.id AND NOT EXISTS(SELECT 1 FROM community_giveaway_managed_draws m JOIN community_giveaway_draw_audit a ON a.draw_id=m.draw_id WHERE m.draw_id=d.id AND m.site_id=r.site_id AND m.round_id=d.round_id AND m.participant_id=d.participant_id AND m.draw_number=a.draw_number AND m.seed=a.seed AND m.snapshot_digest=a.snapshot_digest AND m.candidate_digest=a.candidate_digest AND m.candidate_count=a.candidate_count AND m.selected_index=a.selected_index))
   AND NEW.candidate_count=s.eligible_count-(SELECT count(*) FROM community_draws d WHERE d.round_id=r.id)
   AND NEW.participant_id=(SELECT e.participant_id FROM community_giveaway_snapshot_entries e WHERE e.round_id=r.id AND NOT EXISTS(SELECT 1 FROM community_draws d WHERE d.round_id=r.id AND d.participant_id=e.participant_id) ORDER BY e.participant_id LIMIT 1 OFFSET NEW.selected_index)
 ) THEN RAISE(ABORT,'managed_draw_stale') END;
 INSERT INTO community_draws(id,round_id,participant_id,drawn_at,drawn_by)
 VALUES(NEW.draw_id,NEW.round_id,NEW.participant_id,NEW.drawn_at,NEW.actor_id);
 INSERT INTO community_giveaway_draw_audit(draw_id,round_id,draw_number,algorithm,seed,snapshot_digest,candidate_digest,candidate_count,selected_index)
 VALUES(NEW.draw_id,NEW.round_id,NEW.draw_number,'sha256-rejection-v1',NEW.seed,NEW.snapshot_digest,NEW.candidate_digest,NEW.candidate_count,NEW.selected_index);
END;
