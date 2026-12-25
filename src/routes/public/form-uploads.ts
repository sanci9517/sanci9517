import { clientDigest, loadPublishedForm, publishedFormWriteFence, publishedFormStillCurrent, formPublicationChanged, matchesLoadedFormRevision, type PublicFormScope } from "./forms";
import { error, ok } from "../../core/response";
import { validateFormUpload, MAX_FORM_UPLOAD_BYTES } from "../../core/forms-upload-policy";
import type { Env } from "../../types/env";

const MAX_MULTIPART_BYTES = MAX_FORM_UPLOAD_BYTES + 64 * 1024;
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const TOKEN = /^[A-Za-z0-9_-]{32,128}$/;

function sameOrigin(request: Request): Response | null {
  const url = new URL(request.url);
  if (request.headers.get("Origin") !== url.origin || request.headers.get("Sec-Fetch-Site") === "cross-site") {
    return error("INVALID_ORIGIN", 403);
  }
  return null;
}

async function boundedBody(request: Request): Promise<Uint8Array | Response> {
  const declared = request.headers.get("Content-Length");
  if (declared && (!/^\d+$/.test(declared) || !Number.isSafeInteger(Number(declared)) || Number(declared) > MAX_MULTIPART_BYTES)) {
    return error("REQUEST_TOO_LARGE", 413);
  }
  const reader = request.body?.getReader();
  if (!reader) return error("INVALID_UPLOAD", 400);
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_MULTIPART_BYTES) {
        await reader.cancel().catch(() => undefined);
        return error("REQUEST_TOO_LARGE", 413);
      }
      chunks.push(value);
    }
  } catch {
    return error("INVALID_UPLOAD", 400);
  }
  const body = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
  return body;
}

function isResponse(value: unknown): value is Response { return value instanceof Response; }

async function reserveUploadAttempt(env: Env, siteId: string, formId: string, clientHash: string, scope?: PublicFormScope): Promise<boolean> {
  const now = Math.floor(Date.now() / 1_000);
  const windowSeconds = 900;
  const start = Math.floor(now / windowSeconds) * windowSeconds;
  // Expired buckets are reclaimed in a bounded operation. Uploads and normal
  // submissions share the same site/form/IP budget.
  await env.DB.prepare(`DELETE FROM form_submission_rate_limits WHERE expires_at<=?
    AND rowid IN (SELECT rowid FROM form_submission_rate_limits WHERE expires_at<=?${scope ? " AND site_id=? AND "+scope.sql : ""} LIMIT 100)`)
    .bind(now, now, ...(scope ? [siteId,...scope.args] : [])).run();
  const result = await env.DB.prepare(`INSERT INTO form_submission_rate_limits
      (site_id,form_id,client_hash,window_start,attempts,expires_at)
    SELECT ?,?,?,?,1,? WHERE ${scope?.sql || "1=1"}
    ON CONFLICT(site_id,form_id,client_hash,window_start) DO UPDATE
      SET attempts=form_submission_rate_limits.attempts+1
      WHERE form_submission_rate_limits.attempts<5`)
    .bind(siteId, formId, clientHash, start, start + windowSeconds * 2, ...(scope?.args || [])).run();
  return Number(result.meta?.changes || 0) === 1;
}

function uploadToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function hashToken(token: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)));
  return [...digest].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

type PendingUpload = { id: string; object_key: string };

async function discardUpload(request: Request, env: Env, siteId: string, formId: string, pageId: string, fieldId: string, scope?: PublicFormScope): Promise<Response> {
  const originError = sameOrigin(request);
  if (originError) return originError;
  const id = new URL(request.url).searchParams.get("uploadId") || "";
  const token = request.headers.get("X-Form-Upload-Token") || "";
  if (!UUID_V4.test(id) || !TOKEN.test(token)) return error("INVALID_FORM_UPLOAD_REFERENCE", 400);
  try {
    const tokenHash = await hashToken(token);
    // Atomically invalidate a pending token before touching R2. The public
    // submission transaction can no longer attach an expired upload. If the
    // submission already won the race this update returns no row; its object
    // must not be deleted. A matching bearer can safely retry cleanup of an
    // expired, unattached object, and the retention job can also finish it.
    // A withdrawn form may still be cleaned up, but a retired registered
    // Creator path cannot invalidate a pending token or start R2 deletion.
    const row = await env.DB.prepare(`UPDATE form_submission_uploads SET expires_at=CURRENT_TIMESTAMP
      WHERE id=? AND site_id=? AND form_id=? AND page_id=? AND field_id=? AND token_hash=?
        AND submission_id IS NULL${scope ? " AND "+scope.sql : ""} RETURNING id,object_key`)
      .bind(id.toLowerCase(), siteId, formId.toLowerCase(), pageId.toLowerCase(), fieldId, tokenHash, ...(scope?.args || []))
      .first<PendingUpload>();
    if (!row) return error("FORM_UPLOAD_NOT_FOUND", 404);
    // R2 deletion is idempotent. Keep the D1 row if storage fails, so a later
    // client retry or retention pass can safely finish the discard.
    await env.MEDIA.delete(row.object_key);
    await env.DB.prepare(`DELETE FROM form_submission_uploads WHERE id=? AND site_id=?
      AND token_hash=? AND object_key=? AND submission_id IS NULL AND datetime(expires_at)<=CURRENT_TIMESTAMP`)
      .bind(row.id, siteId, tokenHash, row.object_key).run();
    return ok({ discarded: true });
  } catch {
    return error("FORM_UPLOAD_UNAVAILABLE", 503);
  }
}

/**
 * First-party, short-lived private upload for an exact published Forms
 * revision. Upload IDs are opaque; the bearer token is returned once and only
 * its SHA-256 digest is persisted. R2 keys are generated by this route.
 */
export async function publicFormUploadRoute(request: Request, env: Env, siteId: string, scope?: PublicFormScope): Promise<Response> {
  const url = new URL(request.url);
  const formId = url.searchParams.get("formId") || "";
  const pageId = url.searchParams.get("pageId") || "";
  const fieldId = url.searchParams.get("fieldId") || "";
  if (!UUID_V4.test(formId) || !UUID_V4.test(pageId) || !/^[a-z][a-z0-9_-]{0,39}$/.test(fieldId)) {
    return error("INVALID_FORM_REFERENCE", 400);
  }
  if (request.method === "DELETE") return discardUpload(request, env, siteId, formId, pageId, fieldId, scope);
  if (request.method !== "POST") return error("METHOD_NOT_ALLOWED", 405);
  const originError = sameOrigin(request);
  if (originError) return originError;
  if (!/^multipart\/form-data\s*;/i.test(request.headers.get("Content-Type") || "")) return error("INVALID_CONTENT_TYPE", 415);

  try {
    const published = await loadPublishedForm(env, siteId, pageId, formId, scope);
    if (!published) return error("FORM_NOT_FOUND", 404);
    if (!matchesLoadedFormRevision(request, published)) return formPublicationChanged();
    const field = published.definition.fields.find(candidate => candidate.id === fieldId && candidate.type === "file");
    if (!field) return error("FORM_UPLOAD_FIELD_NOT_FOUND", 404);
    if (published.definition.fields.filter(candidate => candidate.type === "file").length > 3) return error("FORM_UPLOAD_UNAVAILABLE", 503);

    const clientIp = request.headers.get("CF-Connecting-IP") || "";
    if (!clientIp || !env.SESSION_SECRET) return error("FORMS_UNAVAILABLE", 503);
    const clientHash = await clientDigest(siteId, formId, clientIp, env.SESSION_SECRET);
    const publicationFence = publishedFormWriteFence(siteId, published, scope);
    if (!await reserveUploadAttempt(env, siteId, formId, clientHash, scope ? publicationFence : undefined)) {
      if (scope && !await publishedFormStillCurrent(env, siteId, published, scope)) return formPublicationChanged();
      return error("FORM_RATE_LIMITED", 429);
    }

    const body = await boundedBody(request);
    if (isResponse(body)) return body;
    let formData: FormData;
    try {
      formData = await new Request(request.url, {
        method: "POST",
        headers: { "Content-Type": request.headers.get("Content-Type") || "" },
        body
      }).formData();
    } catch {
      return error("INVALID_UPLOAD", 400);
    }
    const entries = [...formData.entries()];
    if (entries.length !== 1 || entries[0][0] !== "file" || typeof entries[0][1] === "string") return error("INVALID_UPLOAD", 400);
    const file = entries[0][1] as File;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const validated = validateFormUpload(bytes, file.type, file.name);
    if (!validated.ok) {
      const status = validated.code === "FILE_TOO_LARGE" ? 413 : 400;
      return error(validated.code, status);
    }

    const id = crypto.randomUUID().toLowerCase();
    const token = uploadToken();
    const tokenHash = await hashToken(token);
    const objectKey = `form-uploads/${id}`;

    // Reserve metadata first. A failed/ambiguous object write leaves an
    // expiring row that the bounded retention worker can clean idempotently.
    const inserted = await env.DB.prepare(`INSERT INTO form_submission_uploads
      (id,token_hash,site_id,form_id,form_version,page_id,page_revision_id,field_id,object_key,
       original_name,mime_type,size_bytes,submission_id,expires_at)
      SELECT ?,?,?,?,?,?,?,?,?,?,?,?,NULL,datetime('now','+2 hours') WHERE ${publicationFence.sql}`)
      .bind(id, tokenHash, siteId, formId, published.form.version, pageId, published.page.published_revision_id,
        fieldId, objectKey, validated.value.displayName, validated.value.mimeType, validated.value.sizeBytes, ...publicationFence.args).run();
    if (Number(inserted.meta?.changes || 0) !== 1) {
      if (!await publishedFormStillCurrent(env, siteId, published, scope)) return formPublicationChanged();
      return error("FORM_UPLOAD_UNAVAILABLE", 503);
    }
    try {
      await env.MEDIA.put(objectKey, bytes, { httpMetadata: { contentType: validated.value.mimeType } });
    } catch {
      // Keep the bounded row: a failed/ambiguous R2 write may have created an
      // object before throwing, and expiry cleanup will idempotently remove it.
      return error("FORM_UPLOAD_STORAGE_UNAVAILABLE", 503);
    }
    // A public form may have been withdrawn during the network write. Do not
    // return a stale token. Its row/object remain bounded by the expiry job.
    if (!await publishedFormStillCurrent(env, siteId, published, scope)) return formPublicationChanged();
    return ok({
      uploadId: id,
      uploadToken: token,
      displayName: validated.value.displayName,
      mimeType: validated.value.mimeType,
      sizeBytes: validated.value.sizeBytes
    });
  } catch {
    // This includes the intentionally gated 0033 schema: a pending migration
    // must fail closed rather than pretend a private file was accepted.
    return error("FORM_UPLOAD_UNAVAILABLE", 503);
  }
}
