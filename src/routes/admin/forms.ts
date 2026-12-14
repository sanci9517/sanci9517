import { error, ok } from "../../core/response";
import { getAuthenticatedUser, hasRole, type AuthUser } from "../../core/auth/require-auth";
import { requireSiteGrant } from "../../core/auth/site-access";
import { tenantMutationFence } from "../../core/auth/tenant-mutation-fence";
import { editorLibrarySessionFence, type EditorLibrarySessionFence } from "../../core/auth/editor-library-session-fence";
import { DEFAULT_SITE_ID } from "../../core/site-context";
import { getFormUploadSchemaState } from "../../core/forms-upload-schema";
import { MAX_FORM_FIELDS, normalizeFormDefinition, normalizeFormSubmission, type FormDefinition } from "../../core/forms-contract";
import type { Env } from "../../types/env";

const MAX_FORM_EXPORT_ROWS = 500;
const MAX_FORM_EXPORT_COLUMNS = MAX_FORM_FIELDS * 4;
const MAX_FORM_EXPORT_BYTES = 16 * 1024 * 1024;
const MAX_UPLOAD_METADATA_QUERY_IDS = 80;

type FormUploadMetadata = {
  id: string; submission_id: string; field_id: string; original_name: string;
  mime_type: string; size_bytes: number;
};

type FormRow = {
  id: string; name: string; status: "draft" | "published" | "archived";
  current_version: number; published_version: number | null; retention_days: number;
  created_at: string; updated_at: string;
};

const hasOnlyKeys = (value: Record<string, unknown>, allowed: string[]) =>
  Object.keys(value).every(key => allowed.includes(key));

type ScopedFormsAccess = { user: AuthUser; fence: EditorLibrarySessionFence };

async function authorize(request: Request, env: Env, siteId: string, scopedAccess?: ScopedFormsAccess): Promise<AuthUser | Response> {
  if (!siteId.trim()) return error("SITE_CONTEXT_INVALID", 403);
  if (scopedAccess) {
    if (siteId === DEFAULT_SITE_ID || !siteId.startsWith("creator_") || env.SITE_MEMBERSHIP_ENFORCEMENT !== "enabled") return error("SITE_ACCESS_DENIED", 403);
    const denied = await scopedAccess.fence.denial();
    return denied || scopedAccess.user;
  }
  if (env.SITE_MEMBERSHIP_ENFORCEMENT === "enabled") {
    const grant = await requireSiteGrant(request, env, siteId, "editor");
    if (grant instanceof Response) return grant;
    return grant.user;
  }
  if (siteId !== DEFAULT_SITE_ID) return error("SITE_ACCESS_DENIED", 403);
  const user = await getAuthenticatedUser(request, env);
  if (!user) return error("UNAUTHORIZED", 401, "Authentication required");
  if (!hasRole(user, "editor")) return error("FORBIDDEN", 403, "Editor role required");
  return user;
}

async function authorizeAdmin(request: Request, env: Env, siteId: string, scopedAccess?: ScopedFormsAccess): Promise<AuthUser | Response> {
  if (scopedAccess) {
    if (siteId === DEFAULT_SITE_ID || !siteId.startsWith("creator_") || env.SITE_MEMBERSHIP_ENFORCEMENT !== "enabled") return error("SITE_ACCESS_DENIED", 403);
    const denied = await scopedAccess.fence.denial();
    return denied || scopedAccess.user;
  }
  if (env.SITE_MEMBERSHIP_ENFORCEMENT === "enabled") {
    const grant = await requireSiteGrant(request, env, siteId, "admin");
    if (grant instanceof Response) return grant;
    return grant.user;
  }
  const user = await getAuthenticatedUser(request, env);
  if (!user) return error("UNAUTHORIZED", 401, "Authentication required");
  if (siteId !== DEFAULT_SITE_ID || !hasRole(user, "admin")) return error("FORBIDDEN", 403, "Admin role required");
  return user;
}

function requireSameOriginJson(request: Request): Response | null {
  const url = new URL(request.url);
  if (request.headers.get("Origin") !== url.origin || request.headers.get("Sec-Fetch-Site") === "cross-site") {
    return error("INVALID_ORIGIN", 403);
  }
  if (!/^application\/json(?:\s*;|\s*$)/i.test(request.headers.get("Content-Type") || "")) {
    return error("INVALID_CONTENT_TYPE", 415);
  }
  return null;
}

async function readJson(request: Request, maximumBytes: number): Promise<Record<string, unknown> | Response> {
  const declared = request.headers.get("Content-Length");
  if (declared && (!/^\d+$/.test(declared) || !Number.isSafeInteger(Number(declared)) || Number(declared) > maximumBytes)) return error("REQUEST_TOO_LARGE", 413);
  const reader = request.body?.getReader();
  if (!reader) return error("INVALID_JSON", 400);
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maximumBytes) {
        await reader.cancel().catch(() => undefined);
        return error("REQUEST_TOO_LARGE", 413);
      }
      chunks.push(value);
    }
  } catch {
    return error("INVALID_JSON", 400);
  }
  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  let text: string;
  try { text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bytes); }
  catch { return error("INVALID_JSON", 400); }
  try {
    const value = JSON.parse(text);
    if (!value || typeof value !== "object" || Array.isArray(value)) return error("INVALID_JSON", 400);
    return value as Record<string, unknown>;
  } catch {
    return error("INVALID_JSON", 400);
  }
}

function isResponse(value: unknown): value is Response { return value instanceof Response; }
function auditAfterChange(env: Env, userId: string, action: string, entityType: string, entityId: string, metadata: unknown,
  fence?: { sql: string; args: string[] }) {
  // D1 batches execute in order. `changes()` binds this record to the
  // immediately preceding conditional write, so a stale/no-op mutation never
  // leaves an audit entry that claims it succeeded.
  return env.DB.prepare(`INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json)
    SELECT ?,?,?,?,?,? WHERE changes()=1${fence ? ` AND ${fence.sql}` : ""}`)
    .bind(crypto.randomUUID(), userId, action, entityType, entityId, JSON.stringify(metadata), ...(fence?.args ?? []));
}
function requiredString(value: unknown, maximum: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.trim().length <= maximum;
}

function submissionSearchPattern(query: string): string {
  // Search text is user input, not a LIKE expression. Escape the escape
  // character first so literal percent/underscore characters stay literal.
  return `%${query.replace(/[\\%_]/g, "\\$&")}%`;
}

async function formUploadsEnabled(env: Env): Promise<boolean> {
  return (await getFormUploadSchemaState(env)).ready;
}

async function loadSubmissionUploadMetadata(
  env: Env, siteId: string, formId: string, submissionIds: string[]
): Promise<Map<string, FormUploadMetadata[]>> {
  const result = new Map<string, FormUploadMetadata[]>();
  for (let start = 0; start < submissionIds.length; start += MAX_UPLOAD_METADATA_QUERY_IDS) {
    const ids = submissionIds.slice(start, start + MAX_UPLOAD_METADATA_QUERY_IDS);
    const placeholders = ids.map(() => "?").join(",");
    const rows = await env.DB.prepare(`SELECT id,submission_id,field_id,original_name,mime_type,size_bytes
      FROM form_submission_uploads
      WHERE site_id=? AND form_id=? AND submission_id IN (${placeholders})
        AND expires_at>CURRENT_TIMESTAMP
      ORDER BY submission_id,field_id,id LIMIT ?`)
      .bind(siteId, formId, ...ids, ids.length * 3)
      .all<FormUploadMetadata>();
    for (const row of rows.results) {
      const grouped = result.get(row.submission_id) || [];
      grouped.push(row);
      result.set(row.submission_id, grouped);
    }
  }
  return result;
}

function bindUploadMetadata(
  fields: Array<{ id: string; type: string }>,
  values: Record<string, unknown>,
  uploads: FormUploadMetadata[]
): Array<{ uploadId: string; fieldId: string; displayName: string; mimeType: string; sizeBytes: number }> | null {
  const expected = new Map<string, string>();
  for (const field of fields) {
    if (field.type !== "file") continue;
    const ids = values[field.id];
    if (ids === undefined) continue;
    if (!Array.isArray(ids) || ids.length > 1 || ids.some(id => typeof id !== "string")) return null;
    for (const id of ids as string[]) expected.set(id, field.id);
  }
  if (expected.size !== uploads.length) return null;
  const bound: Array<{ uploadId: string; fieldId: string; displayName: string; mimeType: string; sizeBytes: number }> = [];
  for (const upload of uploads) {
    if (expected.get(upload.id) !== upload.field_id || typeof upload.original_name !== "string" ||
        !Number.isInteger(upload.size_bytes) || upload.size_bytes < 1) return null;
    bound.push({ uploadId: upload.id, fieldId: upload.field_id, displayName: upload.original_name,
      mimeType: upload.mime_type, sizeBytes: upload.size_bytes });
  }
  return bound;
}

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  // Prefix spreadsheet formulas with a literal apostrophe before CSV quoting.
  // Quoting alone does not prevent Excel/Sheets from evaluating user input.
  const isFiniteNumber = typeof value === "number" && Number.isFinite(value);
  const safe = !isFiniteNumber && /^[\u0000-\u0020]*[=+@-]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

const SUBMISSION_STATUSES = new Set(["new", "reviewed", "archived"]);

async function exportSubmissions(env: Env, siteId: string, formId: string, query: string, status: string, userId: string,
  fence: { sql: string; args: string[] }): Promise<Response> {
  if (!/^[0-9a-f-]{36}$/i.test(formId)) return error("INVALID_FORM_ID", 400);
  if (query.length > 100) return error("INVALID_SEARCH", 400);
  if (status && !SUBMISSION_STATUSES.has(status)) return error("INVALID_SUBMISSION_STATUS_FILTER", 400);
  const form = await env.DB.prepare("SELECT id,name FROM forms WHERE id=? AND site_id=? LIMIT 1")
    .bind(formId, siteId).first<{ id: string; name: string }>();
  if (!form) return error("FORM_NOT_FOUND", 404);
  const statusClause = status ? "AND s.status=?" : "";
  const rows = await env.DB.prepare(`SELECT s.id,s.form_version AS formVersion,s.values_json AS valuesJson,
      s.consent_text AS consentText,s.consent_version AS consentVersion,
      s.consent_accepted_at AS consentAcceptedAt,s.status,s.received_at AS receivedAt,
      s.reviewed_at AS reviewedAt,
      r.definition_json AS definitionJson
    FROM form_submissions s
    LEFT JOIN form_revisions r ON r.site_id=s.site_id AND r.form_id=s.form_id AND r.version=s.form_version
    WHERE s.site_id=? AND s.form_id=? AND s.expires_at>CURRENT_TIMESTAMP
      ${statusClause}
      AND (?='' OR lower(s.values_json) LIKE lower(?) ESCAPE '\\')
    ORDER BY s.received_at DESC,s.id DESC LIMIT ?`)
    .bind(siteId, formId, ...(status ? [status] : []), query, submissionSearchPattern(query), MAX_FORM_EXPORT_ROWS + 1)
    .all<Record<string, unknown>>();
  if (rows.results.length > MAX_FORM_EXPORT_ROWS) return error("FORM_EXPORT_TOO_LARGE", 413,
    `Az export legfeljebb ${MAX_FORM_EXPORT_ROWS} aktív beküldést tartalmazhat. Szűkítsd a keresést, és próbáld újra.`);

  const fields = new Map<string, string>();
  const entries: Array<{ row: Record<string, unknown>; definition: FormDefinition; values: Record<string, string | number | boolean | string[]> }> = [];
  for (const row of rows.results) {
    let rawDefinition: unknown;
    let values: unknown;
    try {
      rawDefinition = JSON.parse(String(row.definitionJson || "null"));
      values = JSON.parse(String(row.valuesJson || "null"));
    } catch {
      return error("FORM_EXPORT_DATA_UNAVAILABLE", 503, "Egy beküldés vagy űrlapséma nem olvasható, ezért az exportot megszakítottuk.");
    }
    const definition = normalizeFormDefinition(rawDefinition);
    if (!definition.ok || !values || typeof values !== "object" || Array.isArray(values)) {
      return error("FORM_EXPORT_DATA_UNAVAILABLE", 503, "Egy beküldés vagy űrlapséma nem érvényes, ezért az exportot megszakítottuk.");
    }
    const normalizedSubmission = normalizeFormSubmission(definition.value, { values, consentAccepted: true }, { allowStoredFileIds: true });
    if (!normalizedSubmission.ok) {
      return error("FORM_EXPORT_DATA_UNAVAILABLE", 503, "Egy beküldés vagy űrlapséma nem érvényes, ezért az exportot megszakítottuk.");
    }
    for (const field of definition.value.fields) {
      if (!fields.has(field.id)) fields.set(field.id, field.label);
      if (fields.size > MAX_FORM_EXPORT_COLUMNS) return error("FORM_EXPORT_TOO_WIDE", 413,
        "Az export túl sok korábbi mezőváltozatot tartalmaz. Szűkítsd a keresést, és próbáld újra.");
    }
    entries.push({ row, definition: definition.value, values: normalizedSubmission.value.values });
  }

  if (entries.some(entry => entry.definition.fields.some(field => {
      const value = entry.values[field.id];
      return field.type === "file" && Array.isArray(value) && value.length > 0;
    }))) {
    const uploadsBySubmission = await loadSubmissionUploadMetadata(env, siteId, formId, entries.map(entry => String(entry.row.id)));
    for (const entry of entries) {
      const uploads = uploadsBySubmission.get(String(entry.row.id)) || [];
      const bound = bindUploadMetadata(entry.definition.fields, entry.values, uploads);
      if (!bound) return error("FORM_EXPORT_DATA_UNAVAILABLE", 503, "Egy beküldés csatolmányai nem egyeznek az űrlapmezőkkel.");
      for (const file of bound) entry.values[file.fieldId] = [file.displayName];
    }
  }

  const fixedHeaders = ["Beküldés azonosítója", "Beküldés ideje", "Állapot", "Felülvizsgálat ideje", "Űrlapséma verzió", "Hozzájárulás verzió", "Elfogadva", "Hozzájárulási szöveg"];
  const fieldHeaders = [...fields].map(([id, label]) => `${label} · ${id}`);
  const encoder = new TextEncoder();
  const lines = [[...fixedHeaders, ...fieldHeaders].map(csvCell).join(",")];
  let csvBytes = encoder.encode(lines[0]).byteLength + 2;
  for (const { row, values } of entries) {
    const line = [
      row.id,
      row.receivedAt, row.status, row.reviewedAt, row.formVersion, row.consentVersion,
      row.consentAcceptedAt, row.consentText,
      ...[...fields.keys()].map(id => Array.isArray(values[id]) ? values[id].join("; ") : values[id] ?? "")
    ].map(csvCell).join(",");
    csvBytes += encoder.encode(line).byteLength + 2;
    if (csvBytes > MAX_FORM_EXPORT_BYTES) return error("FORM_EXPORT_TOO_LARGE", 413,
      "Az export fájlmérete meghaladja a 16 MiB-os biztonságos korlátot. Szűkítsd a keresést, és próbáld újra.");
    lines.push(line);
  }
  const csv = `\uFEFF${lines.join("\r\n")}\r\n`;
  const filenameBase = form.name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "urlap";
  const audit = await env.DB.prepare(`INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json)
    SELECT ?,?,'form.submission.export','form',?,? WHERE ${fence.sql}`)
    .bind(crypto.randomUUID(), userId, formId, JSON.stringify({ rows: entries.length, filtered: Boolean(query || status), status: status || null, format: "csv" }), ...fence.args).run();
  if (Number(audit.meta?.changes ?? 0) !== 1) return error("SITE_ACCESS_DENIED", 403, "Nincs megfelelő jogosultság ezen a webhelyen.");
  return new Response(csv, { status: 200, headers: {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="${filenameBase}-${formId.slice(-8)}.csv"`,
    "Cache-Control": "private, no-store",
    "Pragma": "no-cache",
    "X-Content-Type-Options": "nosniff",
    "X-Export-Rows": String(entries.length)
  } });
}

// Scoped Inspector inbox operations must be bound to the exact initiating
// editor session and site. Keep the existing standalone Admin API compatible.
async function inboxScope(request: Request, env: Env, siteId: string, grant: AuthUser,
  scope: { requested: boolean; owner: unknown; site: unknown }, scopedFence?: EditorLibrarySessionFence): Promise<EditorLibrarySessionFence | Response | null> {
  if (!scope.requested) return null;
  if (scope.owner !== grant.id || scope.site !== siteId) return error("FORM_INBOX_CONTEXT_CHANGED", 409,
    "A megnyitott fiók vagy webhely megváltozott. Töltsd újra az űrlapszerkesztőt.");
  return scopedFence ?? await editorLibrarySessionFence(request, env, siteId, grant.id);
}

async function listSubmissions(request: Request, env: Env, siteId: string, grant: AuthUser, scopedFence?: EditorLibrarySessionFence): Promise<Response> {
  const url = new URL(request.url);
  const fence = await inboxScope(request, env, siteId, grant, {
    requested: url.searchParams.has("expectedOwnerId") || url.searchParams.has("expectedSiteId"),
    owner: url.searchParams.get("expectedOwnerId"), site: url.searchParams.get("expectedSiteId")
  }, scopedFence);
  if (fence instanceof Response) return fence;
  const formId = url.searchParams.get("submissions") || "";
  if (!/^[0-9a-f-]{36}$/i.test(formId)) return error("INVALID_FORM_ID", 400);
  const form = await env.DB.prepare(`SELECT id FROM forms WHERE id=? AND site_id=?${fence ? ` AND ${fence.sql}` : ""} LIMIT 1`)
    .bind(formId, siteId, ...(fence?.args ?? [])).first<{ id: string }>();
  if (fence) { const denied = await fence.denial(); if (denied) return denied; }
  if (!form) return error("FORM_NOT_FOUND", 404);
  const query = url.searchParams.get("q")?.trim() || "";
  if (query.length > 100) return error("INVALID_SEARCH", 400);
  const status = url.searchParams.get("status")?.trim() || "";
  if (status && !SUBMISSION_STATUSES.has(status)) return error("INVALID_SUBMISSION_STATUS_FILTER", 400);
  const cursor = url.searchParams.get("before") || "";
  if (cursor && !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\|[0-9a-f-]{36}$/i.test(cursor)) return error("INVALID_CURSOR", 400);
  const [beforeTime, beforeId] = cursor ? cursor.split("|") : ["", ""];
  const requestedLimit = Number(url.searchParams.get("limit") || 50);
  if (!Number.isInteger(requestedLimit)) return error("INVALID_LIMIT", 400);
  const limit = Math.min(100, Math.max(1, requestedLimit));
  const statusClause = status ? "AND s.status=?" : "";
  const rows = await env.DB.prepare(`SELECT s.id,s.form_id AS formId,s.form_version AS formVersion,s.page_id AS pageId,
      s.page_revision_id AS pageRevisionId,s.values_json AS valuesJson,s.consent_text AS consentText,
      s.consent_version AS consentVersion,s.consent_accepted_at AS consentAcceptedAt,s.status,
      s.received_at AS receivedAt,s.expires_at AS expiresAt,s.reviewed_at AS reviewedAt,
      r.definition_json AS definitionJson
    FROM form_submissions s
    LEFT JOIN form_revisions r ON r.site_id=s.site_id AND r.form_id=s.form_id AND r.version=s.form_version
    WHERE s.site_id=? AND s.form_id=? AND s.expires_at>CURRENT_TIMESTAMP
      ${statusClause}
      AND (?='' OR lower(s.values_json) LIKE lower(?) ESCAPE '\\')
      AND (?='' OR s.received_at<? OR (s.received_at=? AND s.id<?))
      ${fence ? `AND ${fence.sql}` : ""}
    ORDER BY s.received_at DESC,s.id DESC LIMIT ?`)
    .bind(siteId, formId, ...(status ? [status] : []), query, submissionSearchPattern(query), beforeTime, beforeTime, beforeTime, beforeId, ...(fence?.args ?? []), limit)
    .all<Record<string, unknown>>();
  const items: Array<Record<string, unknown> & { id: string; receivedAt: string; values: unknown }> = [];
  const definitionsBySubmission = new Map<string, FormDefinition>();
  for (const row of rows.results) {
    let rawDefinition: unknown;
    let values: unknown;
    try {
      rawDefinition = JSON.parse(String(row.definitionJson || "null"));
      values = JSON.parse(String(row.valuesJson || "null"));
    } catch {
      return error("FORM_SUBMISSION_DATA_UNAVAILABLE", 503, "Egy beküldés vagy űrlapséma nem olvasható, ezért a listát nem tudtuk betölteni.");
    }
    const definition = normalizeFormDefinition(rawDefinition);
    if (!definition.ok || !values || typeof values !== "object" || Array.isArray(values)) {
      return error("FORM_SUBMISSION_DATA_UNAVAILABLE", 503, "Egy beküldés vagy űrlapséma nem érvényes, ezért a listát nem tudtuk betölteni.");
    }
    const normalizedSubmission = normalizeFormSubmission(definition.value, { values, consentAccepted: true }, { allowStoredFileIds: true });
    if (!normalizedSubmission.ok) {
      return error("FORM_SUBMISSION_DATA_UNAVAILABLE", 503, "Egy beküldés vagy űrlapséma nem érvényes, ezért a listát nem tudtuk betölteni.");
    }
    const { valuesJson: _valuesJson, definitionJson: _definitionJson, ...submission } = row;
    items.push({
      ...submission,
      id: String(row.id),
      receivedAt: String(row.receivedAt),
      // Keep the display contract bound to the immutable submission revision.
      // Never expose the raw schema JSON to the browser.
      fields: definition.value.fields.map(field => ({ id: field.id, label: field.label })),
      values: normalizedSubmission.value.values,
      uploads: []
    });
    definitionsBySubmission.set(String(row.id), definition.value);
  }
  const uploadsBySubmission = await loadSubmissionUploadMetadata(env, siteId, formId, items.map(item => item.id));
  for (const item of items) {
    const definition = definitionsBySubmission.get(item.id);
    if (!definition) return error("FORM_SUBMISSION_DATA_UNAVAILABLE", 503, "Egy beküldés űrlapsémája nem érvényes, ezért a listát nem tudtuk betölteni.");
    const uploads = uploadsBySubmission.get(item.id) || [];
    const bound = bindUploadMetadata(definition.fields, item.values as Record<string, unknown>, uploads);
    if (!bound) return error("FORM_SUBMISSION_DATA_UNAVAILABLE", 503, "Egy beküldés csatolmányai nem egyeznek az űrlapmezőkkel.");
    item.uploads = bound;
  }
  if (fence) { const denied = await fence.denial(); if (denied) return denied; }
  const last = items.at(-1);
  return ok({ items, nextCursor: items.length === limit && last ? `${last.receivedAt}|${last.id}` : null,
    ...(fence ? { formId, historyContext: { ownerId: grant.id, siteId } } : {}) });
}

async function countNewSubmissions(env: Env, siteId: string, formId: string): Promise<Response> {
  if (!/^[0-9a-f-]{36}$/i.test(formId)) return error("INVALID_FORM_ID", 400);
  const result = await env.DB.prepare(`SELECT
      (SELECT COUNT(*) FROM form_submissions s
        WHERE s.site_id=f.site_id AND s.form_id=f.id AND s.status='new'
          AND s.expires_at>CURRENT_TIMESTAMP) AS count
    FROM forms f WHERE f.id=? AND f.site_id=? LIMIT 1`)
    .bind(formId, siteId).first<{ count: number }>();
  if (!result) return error("FORM_NOT_FOUND", 404);
  return ok({ count: Math.max(0, Number(result.count) || 0) });
}

const FORM_HISTORY_PAGE_SIZE = 25;
const validHistoryVersion = (value: string | null): number | null => {
  if (!value || !/^[1-9][0-9]{0,15}$/.test(value)) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : null;
};

// Read immutable schema revisions, not submissions. A history operation has
// no mutation, no audit side effect, and no authority to alter published data.
// Bind both the actual initiating session and its current active site/editor
// grant to the data SELECT, including the first creator's historical route.
async function readFormHistory(request: Request, env: Env, siteId: string, grant: AuthUser, scopedFence?: EditorLibrarySessionFence): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const keys = [...params.keys()];
  const formId = params.get("formId") || "";
  const isList = params.get("history") === "1" && !params.has("revision");
  const isDetail = !params.has("history") && params.has("revision");
  const allowed = ["formId", "expectedOwnerId", "expectedSiteId", ...(isList ? ["history", "beforeVersion"] : ["revision"])];
  if ((!isList && !isDetail) || new Set(keys).size !== keys.length || keys.some(key => !allowed.includes(key)) || !/^[0-9a-f-]{36}$/i.test(formId)) {
    return error("INVALID_FORM_HISTORY_QUERY", 400);
  }
  if (params.get("expectedOwnerId") !== grant.id || params.get("expectedSiteId") !== siteId) {
    return error("FORM_HISTORY_CONTEXT_CHANGED", 409, "A megnyitott fiók vagy webhely megváltozott. Töltsd újra az űrlapszerkesztőt.");
  }
  const before = params.has("beforeVersion") ? validHistoryVersion(params.get("beforeVersion")) : null;
  const revision = isDetail ? validHistoryVersion(params.get("revision")) : null;
  if (params.has("beforeVersion") && before === null || isDetail && revision === null) return error("INVALID_FORM_HISTORY_VERSION", 400);
  const fence = scopedFence ?? await editorLibrarySessionFence(request, env, siteId, grant.id);
  if (fence instanceof Response) return fence;
  type HistoryRow = { id: string; status: FormRow["status"]; currentVersion: number; publishedVersion: number | null;
    revision: number | null; createdAt: string | null; ownRevision: number; definitionJson?: string | null };
  const versionGuard = isList ? (before === null ? "" : " AND r.version<?") : " AND r.version=?";
  // LEFT JOIN distinguishes a missing form from an empty page or unknown old
  // revision while keeping the parent form version + history in one snapshot.
  const rows = await env.DB.prepare(`SELECT f.id,f.status,f.current_version AS currentVersion,f.published_version AS publishedVersion,
    r.version AS revision,r.created_at AS createdAt,CASE WHEN r.created_by=? THEN 1 ELSE 0 END AS ownRevision
    ${isDetail ? ",r.definition_json AS definitionJson" : ""}
    FROM forms f LEFT JOIN form_revisions r ON r.site_id=f.site_id AND r.form_id=f.id
      AND r.version<=f.current_version${versionGuard}
    WHERE f.site_id=? AND f.id=? AND ${fence.sql}
    ORDER BY r.version DESC LIMIT ?`)
    .bind(grant.id, ...(isList ? (before === null ? [] : [before]) : [revision]), siteId, formId, ...fence.args, isList ? FORM_HISTORY_PAGE_SIZE + 1 : 1)
    .all<HistoryRow>();
  const denied = await fence.denial();
  if (denied) return denied;
  const head = rows.results[0];
  if (!head) return error("FORM_NOT_FOUND", 404);
  const context = { id: head.id, status: head.status, currentVersion: head.currentVersion, publishedVersion: head.publishedVersion,
    historyContext: { ownerId: grant.id, siteId } };
  const revisions = rows.results.filter(row => row.revision !== null);
  if (!Number.isSafeInteger(head.currentVersion) || head.currentVersion < 1 ||
      revisions.some(row => !Number.isSafeInteger(row.revision) || row.revision! < 1 || !row.createdAt || !Number.isFinite(Date.parse(row.createdAt)))) {
    return error("FORM_HISTORY_UNAVAILABLE", 503, "Az űrlap verzióelőzménye nem olvasható.");
  }
  const meta = (row: HistoryRow) => ({ version: row.revision!, createdAt: row.createdAt!, ownRevision: row.ownRevision === 1 });
  if (isList) {
    const expectedFirst = before === null ? head.currentVersion : Math.min(head.currentVersion, before - 1);
    if (revisions.length !== Math.min(FORM_HISTORY_PAGE_SIZE + 1, expectedFirst) ||
        revisions.some((row, index) => row.revision !== expectedFirst - index)) return error("FORM_HISTORY_UNAVAILABLE", 503, "Az űrlap verzióelőzménye hiányos.");
    const items = revisions.slice(0, FORM_HISTORY_PAGE_SIZE).map(meta);
    return ok({ ...context, items, nextBeforeVersion: revisions.length > FORM_HISTORY_PAGE_SIZE ? items.at(-1)!.version : null });
  }
  if (head.revision === null) return error("FORM_HISTORY_VERSION_NOT_FOUND", 404);
  let raw: unknown;
  try { raw = JSON.parse(head.definitionJson || "null"); } catch { return error("FORM_HISTORY_UNAVAILABLE", 503); }
  const definition = normalizeFormDefinition(raw);
  if (!definition.ok) return error("FORM_HISTORY_UNAVAILABLE", 503, "A korábbi űrlapséma már nem érvényes; nem tölthető vissza.");
  return ok({ ...context, ...meta(head), definition: definition.value });
}

export async function adminFormsRoute(request: Request, env: Env, siteId: string, scopedAccess?: ScopedFormsAccess): Promise<Response> {
  const grant = await authorize(request, env, siteId, scopedAccess);
  if (grant instanceof Response) return grant;
  const membershipEnforced = env.SITE_MEMBERSHIP_ENFORCEMENT === "enabled";
  const withScopedFence = (fence: ReturnType<typeof tenantMutationFence>) => scopedAccess ? {
    sql: `(${fence.sql}) AND (${scopedAccess.fence.sql})`, args: [...fence.args, ...scopedAccess.fence.args]
  } : fence;
  const writeFence = withScopedFence(tenantMutationFence(siteId, grant.id, "editor", membershipEnforced));
  const adminWriteFence = withScopedFence(tenantMutationFence(siteId, grant.id, "admin", membershipEnforced));
  const membershipDeniedAfterRace = async (requiredRole: "editor" | "admin"): Promise<Response | null> => {
    if (!membershipEnforced) return null;
    if (scopedAccess) return await scopedAccess.fence.denial();
    const current = await requireSiteGrant(request, env, siteId, requiredRole);
    return current instanceof Response ? current : null;
  };
  try {
    if (request.method === "GET") {
      const url = new URL(request.url);
      if (url.searchParams.has("history") || url.searchParams.has("revision") || url.searchParams.has("beforeVersion")) return await readFormHistory(request, env, siteId, grant, scopedAccess?.fence);
      if (url.searchParams.has("newCount")) return await countNewSubmissions(env, siteId, url.searchParams.get("newCount") || "");
      if (url.searchParams.has("submissions")) return await listSubmissions(request, env, siteId, grant, scopedAccess?.fence);
      const selectedFormId = url.searchParams.get("formId");
      if (selectedFormId !== null) {
        if (!/^[0-9a-f-]{36}$/i.test(selectedFormId)) return error("INVALID_FORM_ID", 400);
        const selected = await env.DB.prepare(`SELECT f.id,f.name,f.status,f.current_version AS currentVersion,
          f.published_version AS publishedVersion,f.retention_days AS retentionDays,r.definition_json AS definitionJson
          FROM forms f LEFT JOIN form_revisions r
            ON r.site_id=f.site_id AND r.form_id=f.id AND r.version=f.current_version
          WHERE f.id=? AND f.site_id=? LIMIT 1`).bind(selectedFormId, siteId)
          .first<Record<string, unknown> & { definitionJson?: string | null }>();
        if (!selected) return error("FORM_NOT_FOUND", 404);
        let raw: unknown;
        try { raw = JSON.parse(String(selected.definitionJson || "null")); } catch { return error("FORM_SCHEMA_UNAVAILABLE", 503); }
        const definition = normalizeFormDefinition(raw);
        if (!definition.ok) return error("FORM_SCHEMA_UNAVAILABLE", 503);
        const { definitionJson: _definitionJson, ...form } = selected;
        return ok({ ...form, definition: definition.value, fileUploadsEnabled: await formUploadsEnabled(env), historyContext: { ownerId: grant.id, siteId } });
      }
      const forms = await env.DB.prepare(`SELECT id,name,status,current_version AS currentVersion,
        published_version AS publishedVersion,retention_days AS retentionDays,created_at AS createdAt,updated_at AS updatedAt
        FROM forms WHERE site_id=? ORDER BY updated_at DESC,id LIMIT 200`).bind(siteId).all<Record<string, unknown>>();
      return ok(forms.results);
    }

    const originError = requireSameOriginJson(request);
    if (originError) return originError;
    const body = await readJson(request, 24_576);
    if (isResponse(body)) return body;

    if (request.method === "POST") {
      const action = body.action;
      if (action === "export") {
        if (!hasOnlyKeys(body, ["action", "formId", "query", "status"])) return error("INVALID_FORM_ACTION", 400);
        const admin = await authorizeAdmin(request, env, siteId, scopedAccess);
        if (admin instanceof Response) return admin;
        const formId = typeof body.formId === "string" ? body.formId : "";
        const query = typeof body.query === "string" ? body.query.trim() : "";
        if (body.query !== undefined && typeof body.query !== "string") return error("INVALID_SEARCH", 400);
        const status = typeof body.status === "string" ? body.status.trim() : "";
        if (body.status !== undefined && typeof body.status !== "string") return error("INVALID_SUBMISSION_STATUS_FILTER", 400);
        return await exportSubmissions(env, siteId, formId, query, status, admin.id, adminWriteFence);
      }
      if (action === "create") {
        if (!hasOnlyKeys(body, ["action", "name", "definition"])) return error("INVALID_FORM_ACTION", 400);
        const definition = normalizeFormDefinition(body.definition);
        if (!definition.ok) return error(definition.code, 400);
        if (definition.value.fields.some(field => field.type === "file") && !await formUploadsEnabled(env)) return error("FORM_UPLOADS_NOT_ENABLED", 503);
        const id = crypto.randomUUID();
        const name = requiredString(body.name, 100) ? body.name.trim() : definition.value.name;
        const nowVersion = 1;
        const insert = await env.DB.batch([
          env.DB.prepare(`INSERT INTO forms(id,site_id,name,status,current_version,published_version,retention_days,created_by,updated_by)
            SELECT ?,?,?, 'draft',?,NULL,?,?,? WHERE ${writeFence.sql}`).bind(id, siteId, name, nowVersion, definition.value.retentionDays, grant.id, grant.id, ...writeFence.args),
          env.DB.prepare(`INSERT INTO form_revisions(site_id,form_id,version,definition_json,created_by)
            SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM forms WHERE id=? AND site_id=?) AND ${writeFence.sql}`)
            .bind(siteId, id, nowVersion, JSON.stringify(definition.value), grant.id, id, siteId, ...writeFence.args),
          auditAfterChange(env, grant.id, "form.create", "form", id, { version: nowVersion }, writeFence)
        ]);
        if (Number(insert[0]?.meta?.changes || 0) !== 1 || Number(insert[1]?.meta?.changes || 0) !== 1) {
          const denied = await membershipDeniedAfterRace("editor");
          if (denied) return denied;
          return error("FORM_SAVE_FAILED", 503);
        }
        return ok({ id, name, status: "draft", currentVersion: nowVersion, publishedVersion: null });
      }
      if (action === "save") {
        if (!hasOnlyKeys(body, ["action", "formId", "expectedVersion", "name", "definition", "expectedOwnerId", "expectedSiteId"])) return error("INVALID_FORM_ACTION", 400);
        const formId = typeof body.formId === "string" ? body.formId : "";
        const expectedVersion = Number(body.expectedVersion);
        if (!/^[0-9a-f-]{36}$/i.test(formId) || !Number.isInteger(expectedVersion) || expectedVersion < 1) return error("INVALID_FORM_REVISION", 400);
        const definition = normalizeFormDefinition(body.definition);
        if (!definition.ok) return error(definition.code, 400);
        if (definition.value.fields.some(field => field.type === "file") && !await formUploadsEnabled(env)) return error("FORM_UPLOADS_NOT_ENABLED", 503);
        // New Inspector requests bind Save to the same account/site that loaded
        // the local draft (including a copied history revision). Legacy clients
        // keep the existing versioned route contract.
        const scopedSave = Object.hasOwn(body, "expectedOwnerId") || Object.hasOwn(body, "expectedSiteId");
        if (scopedSave && (body.expectedOwnerId !== grant.id || body.expectedSiteId !== siteId)) return error("FORM_HISTORY_CONTEXT_CHANGED", 409);
        const saveSessionFence = scopedSave ? (scopedAccess?.fence ?? await editorLibrarySessionFence(request, env, siteId, grant.id)) : null;
        if (saveSessionFence instanceof Response) return saveSessionFence;
        const saveFence = saveSessionFence || writeFence;
        const current = await env.DB.prepare("SELECT current_version AS version,status FROM forms WHERE id=? AND site_id=? LIMIT 1")
          .bind(formId, siteId).first<{ version: number; status: string }>();
        if (!current) return error("FORM_NOT_FOUND", 404);
        if (current.status === "archived") return error("FORM_ARCHIVED", 409);
        if (current.version !== expectedVersion) return error("FORM_REVISION_CONFLICT", 409);
        const version = current.version + 1;
        const name = requiredString(body.name, 100) ? body.name.trim() : definition.value.name;
        const saved = await env.DB.batch([
          env.DB.prepare(`INSERT INTO form_revisions(site_id,form_id,version,definition_json,created_by)
            SELECT ?,?,?,?,? WHERE EXISTS(SELECT 1 FROM forms WHERE id=? AND site_id=? AND current_version=? AND status<>'archived')
              AND ${saveFence.sql}`)
            .bind(siteId, formId, version, JSON.stringify(definition.value), grant.id, formId, siteId, expectedVersion, ...saveFence.args),
          env.DB.prepare(`UPDATE forms SET name=?,current_version=?,retention_days=?,updated_by=?,updated_at=CURRENT_TIMESTAMP
            WHERE id=? AND site_id=? AND current_version=? AND status<>'archived' AND changes()=1 AND EXISTS(SELECT 1 FROM form_revisions WHERE site_id=? AND form_id=? AND version=?)`)
            .bind(name, version, definition.value.retentionDays, grant.id, formId, siteId, expectedVersion, siteId, formId, version),
          // The authorized INSERT, pointer update and audit are one atomic D1
          // batch. Chain only the successful preceding write here: a clock
          // crossing the session expiry between these statements must not
          // leave a committed orphan revision or a missing audit record.
          auditAfterChange(env, grant.id, "form.save", "form", formId, { version })
        ]);
        if (Number(saved[0]?.meta?.changes || 0) !== 1 || Number(saved[1]?.meta?.changes || 0) !== 1) {
          const denied = saveSessionFence ? await saveSessionFence.denial() : await membershipDeniedAfterRace("editor");
          if (denied) return denied;
          return error("FORM_REVISION_CONFLICT", 409);
        }
        return ok({ id: formId, name, status: current.status, currentVersion: version });
      }
      if (action === "publish" || action === "archive") {
        if (!hasOnlyKeys(body, ["action", "formId", "expectedVersion", "expectedOwnerId", "expectedSiteId"])) return error("INVALID_FORM_ACTION", 400);
        const formId = typeof body.formId === "string" ? body.formId : "";
        const expectedVersion = Number(body.expectedVersion);
        if (!/^[0-9a-f-]{36}$/i.test(formId) || !Number.isInteger(expectedVersion) || expectedVersion < 1) return error("INVALID_FORM_REVISION", 400);
        const scopedPublication = Object.hasOwn(body, "expectedOwnerId") || Object.hasOwn(body, "expectedSiteId");
        if (scopedPublication && (body.expectedOwnerId !== grant.id || body.expectedSiteId !== siteId)) return error("FORM_HISTORY_CONTEXT_CHANGED", 409);
        const publicationSessionFence = scopedPublication ? (scopedAccess?.fence ?? await editorLibrarySessionFence(request, env, siteId, grant.id)) : null;
        if (publicationSessionFence instanceof Response) return publicationSessionFence;
        const publicationFence = publicationSessionFence || writeFence;
        const current = await env.DB.prepare(`SELECT f.current_version AS version,f.status,r.definition_json AS definitionJson
          FROM forms f LEFT JOIN form_revisions r ON r.site_id=f.site_id AND r.form_id=f.id AND r.version=f.current_version
          WHERE f.id=? AND f.site_id=? LIMIT 1`)
          .bind(formId, siteId).first<{ version: number; status: string; definitionJson?: string | null }>();
        if (!current) return error("FORM_NOT_FOUND", 404);
        if (current.status === "archived") return error("FORM_ARCHIVED", 409);
        if (current.version !== expectedVersion) return error("FORM_REVISION_CONFLICT", 409);
        if (action === "publish") {
          let rawDefinition: unknown;
          try { rawDefinition = JSON.parse(current.definitionJson || "null"); } catch { return error("FORM_SCHEMA_UNAVAILABLE", 503); }
          const publishDefinition = normalizeFormDefinition(rawDefinition);
          if (!publishDefinition.ok) return error("FORM_SCHEMA_UNAVAILABLE", 503);
          if (publishDefinition.value.fields.some(field => field.type === "file") && !await formUploadsEnabled(env)) return error("FORM_UPLOADS_NOT_ENABLED", 503);
          if (!publishDefinition.value.consent.privacyUrl) return error("FORM_PRIVACY_NOTICE_REQUIRED", 409,
            "Publikálás előtt adj meg HTTPS adatkezelési tájékoztató hivatkozást.");
          const changed = await env.DB.batch([
            env.DB.prepare(`UPDATE forms SET status='published',published_version=current_version,updated_by=?,updated_at=CURRENT_TIMESTAMP
              WHERE id=? AND site_id=? AND status<>'archived'
                AND current_version=?
                AND EXISTS(SELECT 1 FROM form_revisions WHERE site_id=? AND form_id=? AND version=?) AND ${publicationFence.sql}`)
              .bind(grant.id, formId, siteId, expectedVersion, siteId, formId, expectedVersion, ...publicationFence.args),
            auditAfterChange(env, grant.id, "form.publish", "form", formId, { version: current.version })
          ]);
          if (Number(changed[0]?.meta?.changes || 0) !== 1) {
            const denied = publicationSessionFence ? await publicationSessionFence.denial() : await membershipDeniedAfterRace("editor");
            if (denied) return denied;
            return error("FORM_REVISION_CONFLICT", 409);
          }
          return ok({ id: formId, status: "published", publishedVersion: current.version });
        }
        const changed = await env.DB.batch([
          env.DB.prepare(`UPDATE forms SET status='archived',updated_by=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND site_id=? AND current_version=? AND status<>'archived' AND ${publicationFence.sql}`)
            .bind(grant.id, formId, siteId, expectedVersion, ...publicationFence.args),
          auditAfterChange(env, grant.id, "form.archive", "form", formId, {})
        ]);
        if (Number(changed[0]?.meta?.changes || 0) !== 1) {
          const denied = publicationSessionFence ? await publicationSessionFence.denial() : await membershipDeniedAfterRace("editor");
          if (denied) return denied;
          return error("FORM_REVISION_CONFLICT", 409);
        }
        return ok({ id: formId, status: "archived" });
      }
      return error("INVALID_FORM_ACTION", 400);
    }

    if (request.method === "PATCH" || request.method === "DELETE") {
      if (!hasOnlyKeys(body, request.method === "PATCH" ? ["formId", "submissionId", "status", "expectedOwnerId", "expectedSiteId", "expectedStatus"] : ["formId", "submissionId"])) return error("INVALID_FORM_SUBMISSION", 400);
      const formId = typeof body.formId === "string" ? body.formId : "";
      const submissionId = typeof body.submissionId === "string" ? body.submissionId : "";
      if (!/^[0-9a-f-]{36}$/i.test(formId) || !/^[0-9a-f-]{36}$/i.test(submissionId)) return error("INVALID_FORM_SUBMISSION_ID", 400);
      const scopeFence = await inboxScope(request, env, siteId, grant, {
        requested: Object.hasOwn(body, "expectedOwnerId") || Object.hasOwn(body, "expectedSiteId") || Object.hasOwn(body, "expectedStatus"),
        owner: body.expectedOwnerId, site: body.expectedSiteId
      }, scopedAccess?.fence);
      if (scopeFence instanceof Response) return scopeFence;
      if (scopeFence && (typeof body.expectedStatus !== "string" || !SUBMISSION_STATUSES.has(body.expectedStatus))) return error("INVALID_FORM_SUBMISSION_STATUS", 400);
      const existing = await env.DB.prepare(`SELECT id,status FROM form_submissions WHERE id=? AND form_id=? AND site_id=?${scopeFence ? ` AND expires_at>CURRENT_TIMESTAMP AND ${scopeFence.sql}` : ""} LIMIT 1`)
        .bind(submissionId, formId, siteId, ...(scopeFence?.args ?? [])).first<{ id: string; status: string }>();
      if (scopeFence) { const denied = await scopeFence.denial(); if (denied) return denied; }
      if (!existing) return error("FORM_SUBMISSION_NOT_FOUND", 404);
      if (request.method === "DELETE") {
        const admin = await authorizeAdmin(request, env, siteId, scopedAccess);
        if (admin instanceof Response) return admin;
        const hasUploadTable = (await getFormUploadSchemaState(env)).tableExists;
        const deleteStatements = hasUploadTable ? [
          env.DB.prepare(`UPDATE form_submission_uploads SET submission_id=NULL,expires_at=CURRENT_TIMESTAMP
            WHERE submission_id=? AND form_id=? AND site_id=? AND EXISTS(SELECT 1 FROM form_submissions s WHERE s.id=? AND s.form_id=? AND s.site_id=? AND ${adminWriteFence.sql})`)
            .bind(submissionId, formId, siteId, submissionId, formId, siteId, ...adminWriteFence.args),
          env.DB.prepare(`DELETE FROM form_submissions WHERE id=? AND form_id=? AND site_id=? AND ${adminWriteFence.sql}`)
            .bind(submissionId, formId, siteId, ...adminWriteFence.args),
          auditAfterChange(env, admin.id, "form.submission.delete", "form_submission", submissionId, { formId }, adminWriteFence)
        ] : [
          env.DB.prepare(`DELETE FROM form_submissions WHERE id=? AND form_id=? AND site_id=? AND ${adminWriteFence.sql}`)
            .bind(submissionId, formId, siteId, ...adminWriteFence.args),
          auditAfterChange(env, admin.id, "form.submission.delete", "form_submission", submissionId, { formId }, adminWriteFence)
        ];
        const removed = await env.DB.batch(deleteStatements);
        const deleteIndex = hasUploadTable ? 1 : 0;
        if (Number(removed[deleteIndex]?.meta?.changes || 0) !== 1) {
          const denied = await membershipDeniedAfterRace("admin");
          if (denied) return denied;
          return error("FORM_SUBMISSION_NOT_FOUND", 404);
        }
        return ok({ id: submissionId, deleted: true });
      }
      if (!(["new", "reviewed", "archived"] as unknown[]).includes(body.status)) return error("INVALID_FORM_SUBMISSION_STATUS", 400);
      if (scopeFence && (existing.status !== body.expectedStatus || existing.status === "archived" || existing.status === body.status)) return error("FORM_SUBMISSION_CONFLICT", 409);
      const statusFence = scopeFence ?? writeFence;
      const changed = await env.DB.batch([
        env.DB.prepare(`UPDATE form_submissions SET status=?,
          reviewed_by=CASE WHEN ?='reviewed' THEN ? ELSE NULL END,
          reviewed_at=CASE WHEN ?='reviewed' THEN CURRENT_TIMESTAMP ELSE NULL END
          WHERE id=? AND form_id=? AND site_id=? AND status=?${scopeFence ? " AND expires_at>CURRENT_TIMESTAMP" : ""} AND ${statusFence.sql}`)
          .bind(body.status, body.status, grant.id, body.status, submissionId, formId, siteId, existing.status, ...statusFence.args),
        auditAfterChange(env, grant.id, "form.submission.status", "form_submission", submissionId, { formId, status: body.status }, statusFence)
      ]);
      if (Number(changed[0]?.meta?.changes || 0) !== 1) {
        const denied = scopeFence ? await scopeFence.denial() : await membershipDeniedAfterRace("editor");
        if (denied) return denied;
        return error("FORM_SUBMISSION_CONFLICT", 409);
      }
      return ok({ id: submissionId, status: body.status, ...(scopeFence ? { formId, historyContext: { ownerId: grant.id, siteId } } : {}) });
    }

    return error("METHOD_NOT_ALLOWED", 405);
  } catch {
    // Missing or pending Forms schema must fail closed instead of implying a
    // successful save, publish, or submission.
    return error("FORMS_UNAVAILABLE", 503, "Az űrlap szolgáltatás jelenleg nem érhető el.");
  }
}
