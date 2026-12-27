-- Review only: signed private requests for exact Creator-owned rights-cleared
-- local media catalogue entries. No external URL, playback, download or point.
CREATE TABLE IF NOT EXISTS community_media_requests (
 site_id TEXT NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
 request_id TEXT NOT NULL CHECK(length(request_id)=36 AND request_id NOT GLOB '*[^a-f0-9-]*'),
 asset_id TEXT NOT NULL,catalog_version INTEGER NOT NULL CHECK(catalog_version BETWEEN 1 AND 100),
 viewer_id TEXT NOT NULL CHECK(length(viewer_id) BETWEEN 1 AND 32 AND viewer_id NOT GLOB '*[^0-9]*' AND substr(viewer_id,1,1)<>'0'),
 message_id TEXT NOT NULL CHECK(length(message_id) BETWEEN 1 AND 128),delivery_id TEXT NOT NULL CHECK(length(delivery_id) BETWEEN 1 AND 128),
 receipt_nonce TEXT NOT NULL CHECK(length(receipt_nonce) BETWEEN 1 AND 128),channel_id TEXT NOT NULL CHECK(length(channel_id) BETWEEN 1 AND 32),
 attempt_id TEXT NOT NULL,activation_version INTEGER NOT NULL CHECK(activation_version>=1),draft_revision INTEGER NOT NULL CHECK(draft_revision>=1),command_id TEXT NOT NULL,
 occurred_at_ms INTEGER NOT NULL CHECK(typeof(occurred_at_ms)='integer' AND occurred_at_ms>=0),
 recorded_at_ms INTEGER NOT NULL CHECK(typeof(recorded_at_ms)='integer' AND recorded_at_ms BETWEEN occurred_at_ms AND occurred_at_ms+15000),
 expires_at_ms INTEGER NOT NULL CHECK(expires_at_ms=recorded_at_ms+3600000),
 PRIMARY KEY(site_id,request_id),UNIQUE(site_id,message_id),UNIQUE(site_id,delivery_id),UNIQUE(site_id,receipt_nonce),
 FOREIGN KEY(site_id,asset_id,catalog_version) REFERENCES community_media_request_catalog(site_id,asset_id,version) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS community_media_requests_site_time ON community_media_requests(site_id,recorded_at_ms,viewer_id,asset_id);
CREATE INDEX IF NOT EXISTS community_media_requests_global_time ON community_media_requests(recorded_at_ms);
CREATE TRIGGER IF NOT EXISTS community_media_request_guard BEFORE INSERT ON community_media_requests BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM community_media_request_catalog c JOIN media m ON m.site_id=c.site_id AND m.id=c.asset_id WHERE c.site_id=NEW.site_id AND c.asset_id=NEW.asset_id AND c.version=NEW.catalog_version AND c.state='bound' AND c.version=(SELECT max(x.version) FROM community_media_request_catalog x WHERE x.site_id=c.site_id AND x.asset_id=c.asset_id) AND m.archived_at IS NULL AND m.source_url='' AND length(trim(m.license))>0 AND length(trim(m.rights_holder))>0 AND m.rights_consent_status IN ('granted','not_required') AND (m.rights_expires_on='' OR date(m.rights_expires_on,'+0 days')=m.rights_expires_on AND m.rights_expires_on>=date(NEW.recorded_at_ms/1000,'unixepoch')) AND m.object_key=c.object_key AND m.mime_type=c.mime_type AND m.size_bytes=c.size_bytes)
 OR NEW.viewer_id=NEW.channel_id
 OR (SELECT count(*) FROM community_media_requests WHERE site_id=NEW.site_id AND expires_at_ms>NEW.recorded_at_ms)>=50
 OR (SELECT count(*) FROM community_media_requests WHERE site_id=NEW.site_id AND viewer_id=NEW.viewer_id AND expires_at_ms>NEW.recorded_at_ms)>=3
 OR EXISTS(SELECT 1 FROM community_media_requests WHERE site_id=NEW.site_id AND viewer_id=NEW.viewer_id AND asset_id=NEW.asset_id AND expires_at_ms>NEW.recorded_at_ms)
 OR (SELECT count(*) FROM community_media_requests WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-60000)>=5
 OR (SELECT count(*) FROM community_media_requests WHERE site_id=NEW.site_id AND recorded_at_ms>=NEW.recorded_at_ms-86400000)>=100
 OR (SELECT count(*) FROM community_media_requests WHERE recorded_at_ms>=NEW.recorded_at_ms-86400000)>=2000
 THEN RAISE(ABORT,'media_request_catalog_or_quota') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM twitch_managed_chatbot_command_receipts r WHERE r.site_id=NEW.site_id AND r.channel_user_id=NEW.channel_id AND r.message_id=NEW.message_id AND r.delivery_id=NEW.delivery_id AND r.nonce=NEW.receipt_nonce AND r.user_id=NEW.viewer_id AND r.attempt_id=NEW.attempt_id AND r.activation_version=NEW.activation_version AND r.draft_revision=NEW.draft_revision AND r.command_id=NEW.command_id AND r.occurred_at_ms=NEW.occurred_at_ms AND r.state='reserved' AND r.lease_until_ms>NEW.recorded_at_ms)
 THEN RAISE(ABORT,'media_request_receipt') END;
END;
CREATE TRIGGER IF NOT EXISTS community_media_request_claim AFTER INSERT ON community_media_requests BEGIN
 UPDATE twitch_managed_chatbot_command_receipts SET state='sending' WHERE site_id=NEW.site_id AND nonce=NEW.receipt_nonce AND message_id=NEW.message_id AND delivery_id=NEW.delivery_id AND state='reserved' AND lease_until_ms>NEW.recorded_at_ms;
 SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'media_request_claim') END;
END;
CREATE TRIGGER IF NOT EXISTS community_media_request_immutable_update BEFORE UPDATE ON community_media_requests BEGIN SELECT RAISE(ABORT,'media_request_immutable'); END;
CREATE TRIGGER IF NOT EXISTS community_media_request_immutable_delete BEFORE DELETE ON community_media_requests WHEN EXISTS(SELECT 1 FROM community_media_request_catalog WHERE site_id=OLD.site_id AND asset_id=OLD.asset_id AND version=OLD.catalog_version) AND EXISTS(SELECT 1 FROM sites WHERE id=OLD.site_id) BEGIN SELECT RAISE(ABORT,'media_request_immutable'); END;
