import type { Env } from "../types/env";

export type FormUploadSchemaState = { tableExists: boolean; ready: boolean };

/**
 * Detect the complete review-only upload schema without issuing DDL. The
 * manual migration can be interrupted between statements; callers must not
 * advertise uploads until every required index is present. Retention also
 * uses tableExists separately so it can preserve any rows during recovery.
 */
export async function getFormUploadSchemaState(env: Env): Promise<FormUploadSchemaState> {
  const row = await env.DB.prepare(`SELECT
      EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='form_submission_uploads') AS table_exists,
      (SELECT COUNT(*) FROM sqlite_master WHERE type='index' AND name IN (
        'idx_form_submissions_upload_scope','idx_pages_upload_scope',
        'idx_form_submission_uploads_pending_expiry','idx_form_submission_uploads_submission'
      )) AS required_indexes`)
    .first<{ table_exists: number; required_indexes: number }>();
  const tableExists = Number(row?.table_exists) === 1;
  return { tableExists, ready: tableExists && Number(row?.required_indexes) === 4 };
}
