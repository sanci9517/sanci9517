import {mediaReferenceSql,mediaLibraryArchiveGuard} from "./media-reference-sql.js";

// Safe SQL statements for the future media retention adapter. None delete media or R2.
// Stored Page Models may contain upper-case UUIDs; both archived-asset checks
// must normalize case at the SQL commit boundary, not only at API preflight.
// These are inert until the controlled manual D1 migration is verified.
export const retentionQueries = Object.freeze({
  get: `SELECT id,site_id,asset_id,object_key,state,requested_at,not_before,updated_at,attempt_count
       FROM media_retention_requests WHERE id=? AND site_id=? LIMIT 1`,
  getByAsset: `SELECT id,site_id,asset_id,object_key,state,requested_at,not_before,updated_at,attempt_count
       FROM media_retention_requests WHERE asset_id=? AND site_id=? LIMIT 1`,
  list: `SELECT id,asset_id,state,requested_at,not_before,updated_at,attempt_count
       FROM media_retention_requests WHERE site_id=? ORDER BY requested_at DESC,id DESC LIMIT 101`,
  listAfter: `SELECT id,asset_id,state,requested_at,not_before,updated_at,attempt_count
       FROM media_retention_requests
       WHERE site_id=? AND (requested_at < ? OR (requested_at = ? AND id < ?))
       ORDER BY requested_at DESC,id DESC LIMIT 101`,
  request: `INSERT INTO media_retention_requests
       (id,site_id,asset_id,object_key,state,not_before)
       SELECT ?,m.site_id,m.id,m.object_key,'requested',?
       FROM media m
       WHERE m.id=? AND m.site_id=? AND m.archived_at IS NOT NULL
         AND NOT EXISTS (
           SELECT 1 FROM pages p WHERE p.site_id=m.site_id
             AND (${mediaReferenceSql("p.content_json","m.id")} OR ${mediaReferenceSql("p.published_content_json","m.id")}))
         AND NOT EXISTS (
           SELECT 1 FROM editor_revisions r JOIN pages p ON p.id=r.page_id
           WHERE p.site_id=m.site_id AND ${mediaReferenceSql("r.document_json","m.id")}
         )
         -- Guard late/legacy archived rows that still have a live schedule
         -- cover sidecar. Compare the decoded JSON string rather than raw
         -- serialization, so uppercase and Unicode-escaped IDs cannot pass.
         AND NOT EXISTS (
           SELECT 1 FROM schedule_items e
           JOIN site_settings artwork ON artwork.key=('schedule-artwork:' || e.site_id || ':' || e.id)
           WHERE e.site_id=m.site_id
             AND (NOT json_valid(artwork.value_json)
               OR lower(json_extract(artwork.value_json,'$.assetId'))=lower(m.id))
         )${mediaLibraryArchiveGuard('m')}`,
  cancel: `UPDATE media_retention_requests SET state='cancelled',updated_at=CURRENT_TIMESTAMP
       WHERE id=? AND site_id=? AND state IN ('requested','quarantined','revalidated','blocked')`
});
