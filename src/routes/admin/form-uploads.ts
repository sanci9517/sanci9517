import { getAuthenticatedUser, hasRole, type AuthUser } from "../../core/auth/require-auth";
import { requireSiteGrant } from "../../core/auth/site-access";
import { editorLibrarySessionFence } from "../../core/auth/editor-library-session-fence";
import { DEFAULT_SITE_ID } from "../../core/site-context";
import { error } from "../../core/response";
import { FORM_UPLOAD_MIME_TYPES, MAX_FORM_UPLOAD_BYTES, normalizeFormUploadDisplayName } from "../../core/forms-upload-policy";
import type { Env } from "../../types/env";

type UploadRow = {
  object_key: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
};

function validId(value: string | null): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

async function authorize(request: Request, env: Env, siteId: string): Promise<AuthUser | Response> {
  if (!siteId.trim()) return error("SITE_CONTEXT_INVALID", 403);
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

function encodeRfc5987(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

/**
 * Authenticated, tenant-scoped download for a previously submitted form file.
 * The public client only receives opaque upload ids; R2 keys remain server-only.
 */
export async function adminFormUploadRoute(request: Request, env: Env, siteId: string): Promise<Response> {
  if (request.method !== "GET") return error("METHOD_NOT_ALLOWED", 405);
  const url = new URL(request.url);
  const rawUploadId = url.searchParams.get("uploadId");
  const rawFormId = url.searchParams.get("formId");
  const rawSubmissionId = url.searchParams.get("submissionId");
  if (!validId(rawUploadId) || !validId(rawFormId) || !validId(rawSubmissionId)) {
    return error("INVALID_FORM_UPLOAD_REFERENCE", 400);
  }

  try {
    const user = await authorize(request, env, siteId);
    if (user instanceof Response) return user;
    const scoped = url.searchParams.has("expectedOwnerId") || url.searchParams.has("expectedSiteId");
    if (scoped && (url.searchParams.get("expectedOwnerId") !== user.id || url.searchParams.get("expectedSiteId") !== siteId)) {
      return error("FORM_INBOX_CONTEXT_CHANGED", 409, "A megnyitott fiók vagy webhely megváltozott. Töltsd újra az űrlapszerkesztőt.");
    }
    const fence = scoped ? await editorLibrarySessionFence(request, env, siteId, user.id) : null;
    if (fence instanceof Response) return fence;

    const row = await env.DB.prepare(`SELECT u.object_key,u.original_name,u.mime_type,u.size_bytes
      FROM form_submission_uploads u
      INNER JOIN form_submissions s
        ON s.id=u.submission_id AND s.site_id=u.site_id AND s.form_id=u.form_id AND s.form_version=u.form_version
      WHERE u.id=? AND u.site_id=? AND u.form_id=? AND u.submission_id=?
        AND u.expires_at>CURRENT_TIMESTAMP AND s.expires_at>CURRENT_TIMESTAMP
        ${fence ? `AND ${fence.sql}` : ""}
      LIMIT 1`)
      .bind(rawUploadId.toLowerCase(), siteId, rawFormId.toLowerCase(), rawSubmissionId.toLowerCase(), ...(fence?.args ?? []))
      .first<UploadRow>();
    if (fence) { const denied = await fence.denial(); if (denied) return denied; }
    if (!row) return error("FORM_UPLOAD_NOT_FOUND", 404);

    if (!(FORM_UPLOAD_MIME_TYPES as readonly string[]).includes(row.mime_type) ||
        !Number.isInteger(row.size_bytes) || row.size_bytes < 1 || row.size_bytes > MAX_FORM_UPLOAD_BYTES ||
        !row.object_key.startsWith("form-uploads/") || row.object_key.includes("..") || row.object_key.includes("://")) {
      return error("FORM_UPLOAD_NOT_FOUND", 404);
    }
    const displayName = normalizeFormUploadDisplayName(row.original_name);
    if (!displayName) return error("FORM_UPLOAD_NOT_FOUND", 404);

    let object: R2ObjectBody | null;
    try { object = await env.MEDIA.get(row.object_key); }
    catch { return error("FORM_UPLOAD_STORAGE_UNAVAILABLE", 503); }
    if (fence) { const denied = await fence.denial(); if (denied) return denied; }
    if (!object || object.size !== row.size_bytes || !object.body) return error("FORM_UPLOAD_NOT_FOUND", 404);

    return new Response(object.body, { status: 200, headers: {
      "Cache-Control": "no-store",
      "Content-Disposition": `attachment; filename="download"; filename*=UTF-8''${encodeRfc5987(displayName)}`,
      "Content-Length": String(object.size),
      "Content-Security-Policy": "sandbox; default-src 'none'",
      "Content-Type": row.mime_type,
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff"
    } });
  } catch {
    return error("FORM_UPLOAD_UNAVAILABLE", 503);
  }
}
