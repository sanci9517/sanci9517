import type { Env } from "../types/env";
import { getFormUploadSchemaState } from "./forms-upload-schema";

export const FORMS_RETENTION_BATCH_SIZE = 100;
export const FORMS_RETENTION_MAX_BATCHES = 10;

type DeleteResult = { meta?: { changes?: number } };
type UploadRow = { id: string; site_id: string; object_key: string };
type RowResult<T> = { results?: T[] };

async function deleteBounded(
  env: Env,
  sql: string,
  parameters: number[]
): Promise<number> {
  const result = await env.DB.prepare(sql).bind(...parameters).run() as DeleteResult;
  const changes = Number(result.meta?.changes ?? 0);
  return Number.isFinite(changes) && changes > 0 ? changes : 0;
}

/**
 * Enforce the per-form retention deadline and expire anti-abuse buckets.
 * Work is deliberately capped per daily Cron invocation so an old backlog
 * cannot monopolize a Worker event; a later run resumes from the oldest rows.
 */
export async function purgeExpiredFormData(env: Env, nowSeconds = Math.floor(Date.now() / 1_000)) {
  let submissionsDeleted = 0;
  let rateLimitsDeleted = 0;
  let uploadObjectsDeleted = 0;
  let uploadDeleteFailures = 0;
  const submissionCutoff = "CURRENT_TIMESTAMP";
  const maxBatches = FORMS_RETENTION_MAX_BATCHES;
  const batchSize = FORMS_RETENTION_BATCH_SIZE;

  // 0033 remains review-only until separately authorized. During an
  // interrupted manual migration, preserve any attached rows, but do not run
  // cleanup queries until the complete table/index contract is present.
  const uploadSchema = await getFormUploadSchemaState(env);

  if (uploadSchema.ready) {
    // Keyset pagination ensures one failed R2/D1 row is not retried up to ten
    // times in the same cron invocation. A later invocation starts from the
    // beginning and safely retries the idempotent object deletion.
    let afterId = "";
    for (let batch = 0; batch < maxBatches; batch++) {
      const rows = await env.DB.prepare(`SELECT id,site_id,object_key FROM form_submission_uploads
        WHERE expires_at<=datetime(?,'unixepoch') AND id>?
        ORDER BY id ASC LIMIT ?`).bind(nowSeconds, afterId, batchSize).all<UploadRow>() as RowResult<UploadRow>;
      const expired = rows.results || [];
      if (expired.length === 0) break;
      afterId = expired[expired.length - 1].id;

      for (const upload of expired) {
        try {
          await env.MEDIA.delete(upload.object_key);
          const removed = await env.DB.prepare(`DELETE FROM form_submission_uploads
            WHERE id=? AND site_id=? AND object_key=? AND expires_at<=datetime(?,'unixepoch')`)
            .bind(upload.id, upload.site_id, upload.object_key, nowSeconds).run() as DeleteResult;
          if (Number(removed.meta?.changes || 0) === 1) uploadObjectsDeleted++;
        } catch {
          // Keep D1 metadata (and any linked submission) so the scheduled job
          // can retry. Never report success or orphan the object reference.
          uploadDeleteFailures++;
        }
      }
      if (expired.length < batchSize) break;
    }
  }

  for (let batch = 0; batch < maxBatches; batch++) {
    const uploadGuard = uploadSchema.tableExists
      ? " AND NOT EXISTS (SELECT 1 FROM form_submission_uploads u WHERE u.submission_id=form_submissions.id AND u.site_id=form_submissions.site_id AND u.form_id=form_submissions.form_id AND u.form_version=form_submissions.form_version)"
      : "";
    const deleted = await deleteBounded(env, `DELETE FROM form_submissions
      WHERE rowid IN (
        SELECT rowid FROM form_submissions WHERE expires_at<=${submissionCutoff}${uploadGuard}
        ORDER BY expires_at ASC,id ASC LIMIT ?
      )`, [batchSize]);
    submissionsDeleted += deleted;
    if (deleted < batchSize) break;
  }

  for (let batch = 0; batch < maxBatches; batch++) {
    const deleted = await deleteBounded(env, `DELETE FROM form_submission_rate_limits
      WHERE rowid IN (
        SELECT rowid FROM form_submission_rate_limits WHERE expires_at<=?
        ORDER BY expires_at ASC,site_id ASC,form_id ASC,client_hash ASC,window_start ASC LIMIT ?
      )`, [nowSeconds, batchSize]);
    rateLimitsDeleted += deleted;
    if (deleted < batchSize) break;
  }

  return { submissionsDeleted, rateLimitsDeleted, uploadObjectsDeleted, uploadDeleteFailures, batchSize, maxBatches };
}
