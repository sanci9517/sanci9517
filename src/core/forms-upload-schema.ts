import type { Env } from "../types/env";

export type FormUploadSchemaState = { tableExists: boolean; migrationApplied: boolean; ready: boolean };

/**
 * Detect the complete manually released upload schema without issuing DDL.
 * The rollout can be interrupted between statements; callers must not
 * advertise uploads until the full table/index contract and its ledger marker
 * are present. Retention also uses tableExists separately to preserve rows.
 */
export async function getFormUploadSchemaState(env: Env): Promise<FormUploadSchemaState> {
  const row = await env.DB.prepare(`SELECT
      EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='form_submission_uploads') AS table_exists,
      (SELECT COUNT(*) FROM sqlite_master WHERE type='index' AND name IN (
        'idx_form_submissions_upload_scope','idx_pages_upload_scope',
        'idx_form_submission_uploads_pending_expiry','idx_form_submission_uploads_submission'
      )) AS required_indexes,
      EXISTS(SELECT 1 FROM d1_migrations WHERE name='0033_forms_submission_uploads.sql') AS migration_applied`)
    .first<{ table_exists: number; required_indexes: number; migration_applied: number }>();
  const tableExists = Number(row?.table_exists) === 1;
  const migrationApplied = Number(row?.migration_applied) === 1;
  return { tableExists, migrationApplied, ready: tableExists && migrationApplied && Number(row?.required_indexes) === 4 };
}
