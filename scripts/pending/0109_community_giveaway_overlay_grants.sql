-- Review only. Separate Creator OBS consent for an anonymous result summary.
-- Does not mutate canonical published_at or disclose a winning account.
CREATE TABLE IF NOT EXISTS community_giveaway_overlay_grants (
 site_id TEXT NOT NULL REFERENCES sites(id),
 grant_version INTEGER NOT NULL CHECK(typeof(grant_version)='integer' AND grant_version BETWEEN 1 AND 1000),
 round_id TEXT NOT NULL REFERENCES community_giveaway_snapshots(round_id),
 draw_id TEXT NOT NULL REFERENCES community_giveaway_managed_draws(draw_id),
 draw_number INTEGER NOT NULL CHECK(typeof(draw_number)='integer' AND draw_number BETWEEN 1 AND 500),
 state TEXT NOT NULL CHECK(state IN ('show','revoked')),
 actor_id TEXT NOT NULL CHECK(length(actor_id) BETWEEN 1 AND 128),
 request_id TEXT NOT NULL CHECK(length(request_id)=36),
 recorded_at INTEGER NOT NULL CHECK(typeof(recorded_at)='integer' AND recorded_at>=0),
 expires_at INTEGER NOT NULL CHECK(typeof(expires_at)='integer' AND expires_at>=0),
 PRIMARY KEY(site_id,grant_version),
 UNIQUE(site_id,request_id),
 CHECK(state='revoked' OR (expires_at>recorded_at AND expires_at<=recorded_at+3600000))
);
CREATE INDEX IF NOT EXISTS community_giveaway_overlay_grants_time ON community_giveaway_overlay_grants(site_id,recorded_at DESC);
CREATE TRIGGER IF NOT EXISTS community_giveaway_overlay_grants_immutable_update BEFORE UPDATE ON community_giveaway_overlay_grants BEGIN SELECT RAISE(ABORT,'giveaway_overlay_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_giveaway_overlay_grants_immutable_delete BEFORE DELETE ON community_giveaway_overlay_grants BEGIN SELECT RAISE(ABORT,'giveaway_overlay_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_giveaway_overlay_grants_guard BEFORE INSERT ON community_giveaway_overlay_grants BEGIN
 SELECT CASE WHEN NEW.grant_version<>1+COALESCE((SELECT max(grant_version) FROM community_giveaway_overlay_grants WHERE site_id=NEW.site_id),0) THEN RAISE(ABORT,'giveaway_overlay_version') END;
 SELECT CASE WHEN NEW.state='show' AND NOT EXISTS(SELECT 1 FROM community_giveaway_managed_draws d WHERE d.site_id=NEW.site_id AND d.round_id=NEW.round_id AND d.draw_id=NEW.draw_id AND d.draw_number=NEW.draw_number AND d.drawn_at<=NEW.recorded_at AND d.draw_number=(SELECT max(x.draw_number) FROM community_giveaway_managed_draws x WHERE x.round_id=d.round_id)) THEN RAISE(ABORT,'giveaway_overlay_stale') END;
 SELECT CASE WHEN NEW.state='revoked' AND NOT EXISTS(SELECT 1 FROM community_giveaway_overlay_grants g WHERE g.site_id=NEW.site_id AND g.grant_version=NEW.grant_version-1 AND g.state='show' AND g.round_id=NEW.round_id AND g.draw_id=NEW.draw_id AND g.draw_number=NEW.draw_number AND g.expires_at=NEW.expires_at AND g.recorded_at<=NEW.recorded_at) THEN RAISE(ABORT,'giveaway_overlay_revoke') END;
END;
