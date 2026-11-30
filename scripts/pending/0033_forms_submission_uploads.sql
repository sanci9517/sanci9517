-- PENDING MANUAL MIGRATION: D-06 / WEB-020 private form submission uploads.
-- Additive schema only. Keep out of migrations/; never apply through deploy:safe.
-- tests/review/prepare-0033-release.mjs emits the resumable manual release steps.
-- Production apply requires a fresh SELECT-only preflight and owner approval.

-- The composite target allows a nullable upload submission_id while making an
-- attached upload belong to the exact site/form/revision of its submission.
CREATE UNIQUE INDEX idx_form_submissions_upload_scope
  ON form_submissions(id,site_id,form_id,form_version);

-- pages.id is globally unique, but the composite key also enforces the tenant
-- binding at the storage boundary.
CREATE UNIQUE INDEX idx_pages_upload_scope
  ON pages(id,site_id);

CREATE TABLE form_submission_uploads (
  id TEXT PRIMARY KEY NOT NULL CHECK (
    length(id)=36 AND id GLOB '????????-????-4???-[89ab]???-????????????' AND id NOT GLOB '*[^0-9a-f-]*'
  ),
  token_hash TEXT NOT NULL UNIQUE CHECK (length(token_hash)=64 AND token_hash NOT GLOB '*[^0-9a-f]*'),
  site_id TEXT NOT NULL,
  form_id TEXT NOT NULL,
  form_version INTEGER NOT NULL CHECK (form_version>=1),
  page_id TEXT NOT NULL,
  page_revision_id TEXT,
  field_id TEXT NOT NULL CHECK (length(field_id) BETWEEN 1 AND 40),
  object_key TEXT NOT NULL UNIQUE CHECK (
    object_key LIKE 'form-uploads/%' AND object_key NOT LIKE '%://%' AND instr(object_key,'..')=0
  ),
  original_name TEXT NOT NULL CHECK (length(trim(original_name)) BETWEEN 1 AND 120),
  mime_type TEXT NOT NULL CHECK (mime_type IN ('image/jpeg','image/png','image/webp','application/pdf')),
  size_bytes INTEGER NOT NULL CHECK (size_bytes BETWEEN 1 AND 5242880),
  submission_id TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at TEXT NOT NULL,
  FOREIGN KEY (site_id,form_id) REFERENCES forms(site_id,id) ON DELETE RESTRICT,
  FOREIGN KEY (site_id,form_id,form_version) REFERENCES form_revisions(site_id,form_id,version) ON DELETE RESTRICT,
  FOREIGN KEY (page_id,site_id) REFERENCES pages(id,site_id) ON DELETE RESTRICT,
  FOREIGN KEY (submission_id,site_id,form_id,form_version)
    REFERENCES form_submissions(id,site_id,form_id,form_version) ON DELETE RESTRICT,
  UNIQUE (site_id,form_id,form_version,submission_id,field_id)
);

CREATE INDEX idx_form_submission_uploads_pending_expiry
  ON form_submission_uploads(expires_at,id) WHERE submission_id IS NULL;

CREATE INDEX idx_form_submission_uploads_submission
  ON form_submission_uploads(site_id,form_id,submission_id,field_id,id);
