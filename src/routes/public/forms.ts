import {readableAuthoredBreakpointContext,authoredPublicFormBinding,hasAuthoredBreakpointData} from '../../core/authored-breakpoint-security.ts';
import { error, ok } from "../../core/response";
import { MAX_FORM_SUBMISSION_BYTES, normalizeFormDefinition, normalizeFormSubmission, type FormDefinition } from "../../core/forms-contract";
import { requestHostSiteBinding, resolvedRequestSite } from "../../core/site-domain";
import { DEFAULT_SITE_ID } from "../../core/site-context";
import type { Env } from "../../types/env";

export type PublishedForm = {
  id: string; retention_days: number; version: number; definition_json: string;
};
type PublishedPage = { id: string; published_revision_id: string | null; published_content_json: string | null };
type PublishedFormBinding = { form: PublishedForm; page: PublishedPage; definition: FormDefinition };
type ExistingSubmission = {
  id: string; site_id: string; form_id: string; form_version: number; page_id: string;
  page_revision_id: string | null; values_json: string; consent_text: string; consent_version: string;
};

/** A path-scoped request must retain the exact registered site and platform
 * host at every public read/write boundary. Never derive the site from a
 * submitted page, form, or URL query. */
export type PublicFormScope = { sql: string; args: (string | number | null)[] };
export function creatorFormScope(request: Request, env: Env, siteId: string, slug: string, uploads: boolean): PublicFormScope | null {
  const url = new URL(request.url);
  const binding = requestHostSiteBinding(request, env), resolved = resolvedRequestSite(request, env);
  if (!siteId.startsWith("creator_") || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ||
      env.SITE_MEMBERSHIP_ENFORCEMENT !== "enabled" || env.SITE_SCOPED_SETTINGS_ENABLED !== "enabled" ||
      url.protocol !== "https:" || url.origin !== env.CREATOR_SIGNUP_ORIGIN ||
      url.pathname !== `/creator/${slug}/${uploads ? "published-form-uploads" : "published-forms"}` ||
      !binding || binding.siteId !== DEFAULT_SITE_ID || resolved && resolved.siteId !== DEFAULT_SITE_ID) return null;
  if (!(uploads ? ["POST","DELETE"] : ["GET","POST"]).includes(request.method)) return null;
  const keys = uploads ? (request.method === "DELETE" ? ["formId","pageId","fieldId","uploadId"] : ["formId","pageId","fieldId"]) : ["formId","pageId"];
  if (url.searchParams.size !== keys.length || keys.some(k => url.searchParams.getAll(k).length !== 1)) return null;
  return {
    sql: `EXISTS(SELECT 1 FROM sites s WHERE s.id=? AND s.slug=? AND s.id GLOB 'creator_*' AND s.status='active'
      AND EXISTS(SELECT 1 FROM audit_log WHERE entity_id=s.id AND action='creator.register'))
      AND EXISTS(SELECT 1 FROM sites WHERE id=? AND status='active')${binding.requiresVerifiedDomain ? " AND EXISTS(SELECT 1 FROM site_domains WHERE hostname=? AND site_id=? AND status='verified' AND verified_at IS NOT NULL)" : ""}`,
    args: [siteId, slug, DEFAULT_SITE_ID, ...(binding.requiresVerifiedDomain ? [binding.hostname, DEFAULT_SITE_ID] : [])]
  };
}
function validIdempotencyKey(value: string): boolean {
  // The browser uses crypto.randomUUID(). Keep the key inside the submission
  // primary key so retries need no second index or schema migration.
  return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function sameSubmission(existing: ExistingSubmission, expected: Omit<ExistingSubmission, "id">): boolean {
  return existing.site_id === expected.site_id && existing.form_id === expected.form_id &&
    existing.form_version === expected.form_version && existing.page_id === expected.page_id &&
    existing.page_revision_id === expected.page_revision_id && existing.values_json === expected.values_json &&
    existing.consent_text === expected.consent_text && existing.consent_version === expected.consent_version;
}

async function resolveIdempotencyReplay(
  env: Env, key: string, expected: Omit<ExistingSubmission, "id">,
  successMessage: string, scope?: PublicFormScope
): Promise<Response | null> {
  const existing = await env.DB.prepare(`SELECT id,site_id,form_id,form_version,page_id,page_revision_id,
      values_json,consent_text,consent_version FROM form_submissions WHERE id=?${scope ? " AND "+scope.sql : ""} LIMIT 1`)
    .bind(key, ...(scope?.args || [])).first<ExistingSubmission>();
  if (!existing) return null;
  return sameSubmission(existing, expected)
    ? ok({ submitted: true, message: successMessage })
    : error("IDEMPOTENCY_KEY_REUSED", 409, "A beküldési kulcs már más adatokhoz tartozik. Frissítsd az oldalt, majd próbáld újra.");
}

async function replayAfterConcurrentSubmissionOrError(
  env: Env, key: string | null, expected: Omit<ExistingSubmission, "id">,
  successMessage: string, failureCode: string, failureStatus: number, scope?: PublicFormScope
): Promise<Response> {
  if (key) {
    const replay = await resolveIdempotencyReplay(env, key, expected, successMessage, scope);
    if (replay) return replay;
  }
  return error(failureCode, failureStatus);
}

function safeFormBinding(page: PublishedPage, formId: string,siteId:string): boolean {
  try {
    const document = JSON.parse(page.published_content_json || "null");
    const pageModel = document?.pages?.[page.id];
    if (!pageModel || !pageModel.nodes || typeof pageModel.nodes !== "object" || Array.isArray(pageModel.nodes)) return false;
    const registry=readableAuthoredBreakpointContext(document,page.id,siteId);if(registry)return authoredPublicFormBinding(pageModel,formId,registry);
    return Object.values(pageModel.nodes).some((node: any) =>
      node?.type === "form" && node?.props?.formId === formId && node?.props?.formBindingVersion === 1);
  } catch {
    return false;
  }
}

export async function loadPublishedForm(env: Env, siteId: string, pageId: string, formId: string, scope?: PublicFormScope): Promise<PublishedFormBinding | null> {
  const page = await env.DB.prepare(`SELECT id,published_revision_id,published_content_json FROM pages
    WHERE id=? AND site_id=? AND is_published=1 AND archived_at IS NULL
      AND EXISTS(SELECT 1 FROM sites s WHERE s.id=pages.site_id AND s.status='active')${scope ? ' AND '+scope.sql : ''} LIMIT 1`)
    .bind(pageId, siteId, ...(scope?.args || [])).first<PublishedPage>();
  if (!page || !safeFormBinding(page, formId,siteId)) return null;
  // Authored documents bind the exact stored registry to the same immutable
  // published row. Existing legacy form publication semantics stay unchanged.
  try{const document=JSON.parse(page.published_content_json||'null');if(hasAuthoredBreakpointData(document,page.id)){
    const exact=await env.DB.prepare(`SELECT er.version AS version FROM pages p JOIN editor_revisions er ON er.id=p.published_revision_id AND er.page_id=p.id WHERE p.id=? AND p.site_id=? AND p.is_published=1 AND p.archived_at IS NULL AND p.published_revision_id=? AND p.published_content_json=? AND er.document_json=p.published_content_json LIMIT 1`).bind(page.id,siteId,page.published_revision_id,page.published_content_json).first<{version:number}>();if(!exact||exact.version!==document.revision||exact.version!==document.pages?.[page.id]?.revision)return null;
  }}catch{return null;}
  const form = await env.DB.prepare(`SELECT f.id,f.retention_days,
      r.version,r.definition_json
    FROM forms f JOIN form_revisions r
      ON r.site_id=f.site_id AND r.form_id=f.id AND r.version=f.published_version
    WHERE f.id=? AND f.site_id=? AND f.status='published' AND f.published_version IS NOT NULL${scope ? ' AND '+scope.sql : ''} LIMIT 1`)
    .bind(formId, siteId, ...(scope?.args || [])).first<PublishedForm>();
  if (!form) return null;
  let raw: unknown;
  try { raw = JSON.parse(form.definition_json); } catch { return null; }
  const normalized = normalizeFormDefinition(raw);
  // A database row marked published through an old/manual path must not bypass
  // the current publication gate for a user-visible privacy notice.
  if (!normalized.ok || !normalized.value.consent.privacyUrl) return null;
  return { form, page, definition: normalized.value };
}

/** Use the exact validated public snapshots at the mutation boundary. A
 * draft Save does not change either public snapshot; an archive, withdrawal,
 * republish, or same-revision content repair invalidates this write. */
export function publishedFormWriteFence(siteId: string, published: PublishedFormBinding, scope?: PublicFormScope) {
  return {
    sql: `EXISTS(SELECT 1 FROM sites WHERE id=? AND status='active')
      AND EXISTS(SELECT 1 FROM pages p WHERE p.id=? AND p.site_id=? AND p.is_published=1
        AND p.archived_at IS NULL AND p.published_revision_id IS ? AND p.published_content_json IS ?)
      AND EXISTS(SELECT 1 FROM forms f JOIN form_revisions r
        ON r.site_id=f.site_id AND r.form_id=f.id AND r.version=f.published_version
        WHERE f.id=? AND f.site_id=? AND f.status='published'
          AND f.published_version=? AND r.definition_json IS ?)${scope ? " AND "+scope.sql : ""}`,
    args: [siteId, published.page.id, siteId, published.page.published_revision_id,
      published.page.published_content_json, published.form.id, siteId,
      published.form.version, published.form.definition_json, ...(scope?.args || [])]
  };
}

export async function publishedFormStillCurrent(env: Env, siteId: string, published: PublishedFormBinding, scope?: PublicFormScope): Promise<boolean> {
  const fence = publishedFormWriteFence(siteId, published, scope);
  return Boolean(await env.DB.prepare(`SELECT 1 AS active WHERE ${fence.sql}`).bind(...fence.args).first());
}

export function formPublicationChanged(): Response {
  return error("FORM_PUBLICATION_CHANGED", 409, "Az űrlap vagy az oldal időközben változott. Frissítsd az oldalt, majd próbáld újra.");
}

export function matchesLoadedFormRevision(request: Request, published: PublishedFormBinding): boolean {
  // The actual displayed consent belongs to the revision returned by GET.
  // Old clients without a revision cannot safely claim consent to a newer
  // definition. Fail closed and ask the visitor to reload instead.
  return request.headers.get("X-Form-Version") === String(published.form.version);
}

function sameOriginJson(request: Request): Response | null {
  const url = new URL(request.url);
  if (request.headers.get("Origin") !== url.origin || request.headers.get("Sec-Fetch-Site") === "cross-site") return error("INVALID_ORIGIN", 403);
  if (!/^application\/json(?:\s*;|\s*$)/i.test(request.headers.get("Content-Type") || "")) return error("INVALID_CONTENT_TYPE", 415);
  return null;
}

async function readBody(request: Request): Promise<Record<string, unknown> | Response> {
  const declared = request.headers.get("Content-Length");
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > MAX_FORM_SUBMISSION_BYTES)) return error("REQUEST_TOO_LARGE", 413);
  const reader = request.body?.getReader();
  if (!reader) return error("INVALID_JSON", 400);
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_FORM_SUBMISSION_BYTES) {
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

async function formUploadTokenHash(token: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)));
  return [...digest].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function clientDigest(siteId: string, formId: string, clientIp: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${siteId}\0${formId}\0${clientIp}`)));
  return [...signature].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function publicFormRoute(request: Request, env: Env, siteId: string, scope?: PublicFormScope): Promise<Response> {
  const url = new URL(request.url);
  const formId = url.searchParams.get("formId") || "";
  const pageId = url.searchParams.get("pageId") || "";
  if (!/^[0-9a-f-]{36}$/i.test(formId) || !/^[0-9a-f-]{36}$/i.test(pageId)) return error("INVALID_FORM_REFERENCE", 400);
  try {
    const published = await loadPublishedForm(env, siteId, pageId, formId, scope);
    if (!published) return error("FORM_NOT_FOUND", 404);
    if (request.method === "GET") {
      if (scope && !await publishedFormStillCurrent(env, siteId, published, scope)) return error("FORM_NOT_FOUND", 404);
      return ok({
        id: published.form.id,
        // Form metadata must come from the same immutable revision as the
        // public schema. `forms.name` tracks the latest draft and can change
        // before Form Publish, which would otherwise leak draft metadata.
        name: published.definition.name,
        version: published.form.version,
        definition: published.definition
      });
    }
    if (request.method !== "POST") return error("METHOD_NOT_ALLOWED", 405);
    const originError = sameOriginJson(request);
    if (originError) return originError;
    const body = await readBody(request);
    if (isResponse(body)) return body;
    if (!matchesLoadedFormRevision(request, published)) return formPublicationChanged();
    if (Object.keys(body).some(key => !["values", "consentAccepted", "website", "uploads"].includes(key))) return error("INVALID_FORM_SUBMISSION", 400);
    const suppliedKey = request.headers.get("Idempotency-Key");
    if (suppliedKey !== null && !validIdempotencyKey(suppliedKey)) return error("INVALID_IDEMPOTENCY_KEY", 400);
    const normalized = normalizeFormSubmission(published.definition, body);
    if (!normalized.ok) return error(normalized.code, 400);
    if (normalized.value.spam) return error("FORM_REJECTED", 422, "A beküldést nem tudtuk feldolgozni.");
    const clientIp = request.headers.get("CF-Connecting-IP") || "";
    if (!clientIp || !env.SESSION_SECRET) return error("FORMS_UNAVAILABLE", 503, "A beküldés jelenleg nem érhető el.");

    const nowSeconds = Math.floor(Date.now() / 1000);
    const windowSeconds = 900;
    const windowStart = Math.floor(nowSeconds / windowSeconds) * windowSeconds;
    const clientHash = await clientDigest(siteId, formId, clientIp, env.SESSION_SECRET);
    const submissionId = suppliedKey?.toLowerCase() || crypto.randomUUID();
    const consentAcceptedAt = new Date().toISOString();
    const valuesJson = JSON.stringify(normalized.value.values);
    const replayScope = scope ? publishedFormWriteFence(siteId, published, scope) : undefined;
    const expectedSubmission = {
      site_id: siteId, form_id: formId, form_version: published.form.version, page_id: pageId,
      page_revision_id: published.page.published_revision_id, values_json: valuesJson,
      consent_text: published.definition.consent.text, consent_version: published.definition.consent.version
    };
    if (suppliedKey) {
      const replay = await resolveIdempotencyReplay(env, submissionId, expectedSubmission, published.definition.successMessage, replayScope);
      if (replay) return replay;
    }
    const uploadReferences = Array.isArray(body.uploads)
      ? body.uploads as Array<{ fieldId: string; uploadId: string; uploadToken: string }>
      : [];
    const uploadRows: Array<{ reference: { fieldId: string; uploadId: string; uploadToken: string }; tokenHash: string }> = [];
    for (const reference of uploadReferences) {
      const tokenHash = await formUploadTokenHash(reference.uploadToken);
      const upload = await env.DB.prepare(`SELECT id FROM form_submission_uploads
        WHERE id=? AND token_hash=? AND site_id=? AND form_id=? AND form_version=?
          AND page_id=? AND page_revision_id IS ? AND field_id=?
          AND submission_id IS NULL AND datetime(expires_at)>CURRENT_TIMESTAMP LIMIT 1`)
        .bind(reference.uploadId, tokenHash, siteId, formId, published.form.version, pageId,
          published.page.published_revision_id, reference.fieldId).first<{ id: string }>();
      if (!upload) {
        // A concurrent identical submission may already have consumed this
        // upload after the first idempotency lookup. Resolve its immutable
        // submission before reporting an invalid/consumed upload.
        return replayAfterConcurrentSubmissionOrError(env, suppliedKey, expectedSubmission,
          published.definition.successMessage, "FORM_UPLOAD_NOT_FOUND", 400, replayScope);
      }
      uploadRows.push({ reference, tokenHash });
    }
    const submittedUploadGuards = uploadRows.map(() => ` AND EXISTS(SELECT 1 FROM form_submission_uploads
      WHERE id=? AND token_hash=? AND site_id=? AND form_id=? AND form_version=? AND page_id=?
        AND page_revision_id IS ? AND field_id=? AND submission_id IS NULL AND datetime(expires_at)>CURRENT_TIMESTAMP)`).join("");
    const submittedUploadGuardParameters = uploadRows.flatMap(({ reference, tokenHash }) => [
      reference.uploadId, tokenHash, siteId, formId, published.form.version, pageId,
      published.page.published_revision_id, reference.fieldId
    ]);
    await env.DB.prepare(`DELETE FROM form_submission_rate_limits
      WHERE expires_at<=? AND rowid IN (SELECT rowid FROM form_submission_rate_limits WHERE expires_at<=?${scope ? " AND site_id=? AND "+scope.sql : ""} LIMIT 100)`)
      .bind(nowSeconds, nowSeconds, ...(scope ? [siteId,...scope.args] : [])).run();
    const publicationFence = publishedFormWriteFence(siteId, published, scope);
    const result = await env.DB.batch([
      env.DB.prepare(`INSERT INTO form_submission_rate_limits(site_id,form_id,client_hash,window_start,attempts,expires_at)
        SELECT ?,?,?,?,1,? WHERE NOT EXISTS(SELECT 1 FROM form_submissions WHERE id=?) AND ${publicationFence.sql}
        ON CONFLICT(site_id,form_id,client_hash,window_start) DO UPDATE SET attempts=form_submission_rate_limits.attempts+1
        WHERE form_submission_rate_limits.attempts<5 AND NOT EXISTS(SELECT 1 FROM form_submissions WHERE id=?)`)
        .bind(siteId, formId, clientHash, windowStart, windowStart + windowSeconds * 2, submissionId, ...publicationFence.args, submissionId),
      env.DB.prepare(`INSERT INTO form_submissions
        (id,site_id,form_id,form_version,page_id,page_revision_id,values_json,consent_text,consent_version,consent_accepted_at,received_at,expires_at)
        SELECT ?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP,datetime('now','+' || ? || ' days')
        WHERE changes()=1 AND NOT EXISTS(SELECT 1 FROM form_submissions WHERE id=?)${submittedUploadGuards}
        ON CONFLICT(id) DO NOTHING`)
        .bind(submissionId, siteId, formId, published.form.version, pageId, published.page.published_revision_id,
          valuesJson, published.definition.consent.text, published.definition.consent.version,
          consentAcceptedAt, published.definition.retentionDays, submissionId, ...submittedUploadGuardParameters),
      ...uploadRows.map(({ reference, tokenHash }) => env.DB.prepare(`UPDATE form_submission_uploads
        SET submission_id=?,expires_at=(SELECT expires_at FROM form_submissions WHERE id=?)
        WHERE id=? AND token_hash=? AND site_id=? AND form_id=? AND form_version=? AND page_id=?
          AND page_revision_id IS ? AND field_id=? AND submission_id IS NULL AND datetime(expires_at)>CURRENT_TIMESTAMP
          AND EXISTS(SELECT 1 FROM form_submissions WHERE id=? AND site_id=? AND form_id=? AND form_version=? AND values_json=?)`)
        .bind(submissionId, submissionId, reference.uploadId, tokenHash, siteId, formId, published.form.version,
          pageId, published.page.published_revision_id, reference.fieldId, submissionId, siteId, formId,
          published.form.version, valuesJson))
    ]);
    if (uploadRows.length && uploadRows.some((_, index) => Number(result[2 + index]?.meta?.changes || 0) !== 1)) {
      if (suppliedKey) {
        const replay = await resolveIdempotencyReplay(env, submissionId, expectedSubmission, published.definition.successMessage, replayScope);
        if (replay) return replay;
      }
      if (!await publishedFormStillCurrent(env, siteId, published, scope)) return formPublicationChanged();
      return error("FORM_UPLOAD_NOT_FOUND", 409);
    }
    if (Number(result[1]?.meta?.changes || 0) !== 1) {
      if (suppliedKey) {
        // A concurrent request may have committed the same key after the
        // initial lookup. Resolve it without revealing any other submission.
        const replay = await resolveIdempotencyReplay(env, submissionId, expectedSubmission, published.definition.successMessage, replayScope);
        if (replay) return replay;
      }
    }
    if (Number(result[0]?.meta?.changes || 0) !== 1 || Number(result[1]?.meta?.changes || 0) !== 1) {
      if (!await publishedFormStillCurrent(env, siteId, published, scope)) return formPublicationChanged();
      return error("FORM_RATE_LIMITED", 429, "Túl sok beküldés érkezett. Próbáld újra később.");
    }
    return ok({ submitted: true, message: published.definition.successMessage });
  } catch {
    // In particular, an unapplied review-only D1 migration never produces
    // a fake success response.
    return error("FORMS_UNAVAILABLE", 503, "Az űrlap szolgáltatás jelenleg nem érhető el.");
  }
}
