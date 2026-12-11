import { error, json, ok } from "../../core/response";
import { getAuthenticatedUser, sessionLookupHash, type AuthUser } from "../../core/auth/require-auth";
import { requireSiteGrant } from "../../core/auth/site-access";
import { getSessionToken } from "../../core/auth/session";
import { DEFAULT_SITE_ID } from "../../core/site-context";
import { requestHostSiteBinding, resolveRequestSite } from "../../core/site-domain";
import { normalizeAdminUiPreferences, validateAdminUiPreferencePatch } from "../../core/admin-ui-preferences";
import type { Env } from "../../types/env";

const MAX_BODY_BYTES = 4096;
type PreferenceRow = { preferences_json: string; revision: number; updated_at: string };

async function resolveUser(request: Request, env: Env, siteId: string): Promise<AuthUser | Response> {
  if (!siteId?.trim()) return error("SITE_CONTEXT_INVALID", 403);
  if (env.SITE_MEMBERSHIP_ENFORCEMENT === "enabled") {
    const grant = await requireSiteGrant(request, env, siteId, "viewer");
    return grant instanceof Response ? grant : grant.user;
  }
  if (siteId !== DEFAULT_SITE_ID) return error("SITE_ACCESS_DENIED", 403);
  const user = await getAuthenticatedUser(request, env, siteId);
  return user || error("UNAUTHORIZED", 401, "Authentication required");
}

function actorPredicate(membershipEnforced: boolean): string {
  return membershipEnforced
    ? `EXISTS (SELECT 1 FROM sessions sess JOIN users u ON sess.user_id=u.id
      JOIN site_memberships m ON m.user_id=u.id JOIN sites s ON s.id=m.site_id
      WHERE sess.token_hash=? AND sess.expires_at>? AND u.id=? AND u.is_active=1
      AND s.id=? AND s.status='active' AND m.status='active' AND m.role IN ('viewer','editor','admin'))`
    : `EXISTS (SELECT 1 FROM sessions sess JOIN users u ON sess.user_id=u.id
      WHERE sess.token_hash=? AND sess.expires_at>? AND u.id=? AND u.is_active=1 AND u.role IN ('viewer','editor','admin'))`;
}

export async function adminUiPreferencesRoute(request: Request, env: Env, siteId = DEFAULT_SITE_ID): Promise<Response> {
  if (request.method !== "GET" && request.method !== "PUT") return error("METHOD_NOT_ALLOWED", 405);
  const user = await resolveUser(request, env, siteId);
  if (user instanceof Response) return user;
  const token = getSessionToken(request);
  const tokenHash = token ? await sessionLookupHash(request, env, token, siteId) : null;
  if (!tokenHash) return error("UNAUTHORIZED", 401);
  const membershipEnforced = env.SITE_MEMBERSHIP_ENFORCEMENT === "enabled";
  const strictHost = membershipEnforced && env.SITE_TENANT_ADMIN_ENABLED === "enabled";
  const host = strictHost ? requestHostSiteBinding(request, env) : null;
  if (strictHost && (!host || host.siteId !== siteId)) return error("SITE_ACCESS_DENIED", 403);
  const siteFence = host?.requiresVerifiedDomain
    ? " AND EXISTS (SELECT 1 FROM site_domains d WHERE d.hostname=? AND d.site_id=? AND d.status='verified' AND d.verified_at IS NOT NULL)"
    : "";
  const actor = actorPredicate(membershipEnforced) + siteFence;
  const actorArgs = () => [tokenHash, new Date().toISOString(), user.id, ...(membershipEnforced ? [siteId] : []), ...(host?.requiresVerifiedDomain ? [host.hostname, siteId] : [])];
  const verifyCurrentUser = async (): Promise<Response | null> => {
    if (strictHost && (await resolveRequestSite(request, env))?.siteId !== siteId) return error("SITE_ACCESS_DENIED", 403);
    const current = await resolveUser(request, env, siteId);
    if (current instanceof Response) return current;
    return current.id === user.id ? null : error("PREFERENCES_OWNER_CHANGED", 409);
  };

  if (request.method === "GET") {
    try {
      const row = await env.DB.prepare(`SELECT preferences_json, revision, updated_at FROM admin_ui_preferences WHERE user_id=? AND site_id=? AND ${actor} LIMIT 1`)
        .bind(user.id, siteId, ...actorArgs()).first<PreferenceRow>();
      const denied = await verifyCurrentUser();
      if (denied) return denied;
      let parsed: unknown = null;
      try { parsed = row ? JSON.parse(row.preferences_json) as unknown : null; } catch { /* fail closed to defaults */ }
      return ok({ ...normalizeAdminUiPreferences(parsed), revision: Number.isSafeInteger(row?.revision) ? Number(row?.revision) : 0, ownerUserId: user.id, updatedAt: row?.updated_at ?? null });
    } catch {
      return error("ADMIN_PREFERENCES_UNAVAILABLE", 503, "A kezdőlap beállításai most nem tölthetők be.");
    }
  }

  const origin = new URL(request.url).origin;
  if (request.headers.get("Origin") !== origin || ![null, "same-origin", "none"].includes(request.headers.get("Sec-Fetch-Site"))) {
    return error("INVALID_ORIGIN", 403);
  }
  const declaredLength = Number(request.headers.get("Content-Length") || 0);
  if (declaredLength > MAX_BODY_BYTES) return error("REQUEST_TOO_LARGE", 413);
  let text: string;
  try { text = await request.text(); } catch { return error("INVALID_JSON", 400); }
  if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) return error("REQUEST_TOO_LARGE", 413);
  let body: unknown;
  try { body = JSON.parse(text); } catch { return error("INVALID_JSON", 400); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return error("INVALID_PREFERENCES", 400);
  const record = body as Record<string, unknown>;
  const patch = validateAdminUiPreferencePatch(record);
  if (!patch) return error("INVALID_PREFERENCES", 400, "Válassz érvényes kezdő, haladó vagy profi nézetet és legalább egy főoldali munkaterületet.");
  if (record.ownerUserId !== user.id) return error("PREFERENCES_OWNER_CHANGED", 409);
  if (!Number.isSafeInteger(record.baseRevision) || Number(record.baseRevision) < 0 || Number(record.baseRevision) >= Number.MAX_SAFE_INTEGER) {
    return error("PREFERENCES_REVISION_REQUIRED", 428);
  }
  const baseRevision = Number(record.baseRevision);
  try {
    // Older cached Admin tabs may not send `theme`; preserve the current
    // server-side value instead of silently resetting the user's palette.
    let theme = patch.theme;
    if (!theme) {
      const current = await env.DB.prepare(`SELECT preferences_json FROM admin_ui_preferences WHERE user_id=? AND site_id=? AND ${actor} LIMIT 1`)
        .bind(user.id, siteId, ...actorArgs()).first<{ preferences_json: string }>();
      let parsed: unknown = null;
      try { parsed = current ? JSON.parse(current.preferences_json) as unknown : null; } catch { /* use the safe default */ }
      theme = normalizeAdminUiPreferences(parsed).theme;
    }
    const preferencesJson = JSON.stringify({ version: 1, ...patch, theme });
    const result = baseRevision === 0
      ? await env.DB.prepare(`
          INSERT INTO admin_ui_preferences (user_id, site_id, preferences_json, revision, updated_at)
          SELECT ?,?,?,1,CURRENT_TIMESTAMP WHERE ${actor} AND ?=0
          ON CONFLICT(user_id,site_id) DO UPDATE SET preferences_json=excluded.preferences_json,
            revision=admin_ui_preferences.revision+1, updated_at=CURRENT_TIMESTAMP
          WHERE admin_ui_preferences.revision=?
        `).bind(user.id, siteId, preferencesJson, ...actorArgs(), baseRevision, baseRevision).run()
      : await env.DB.prepare(`
          UPDATE admin_ui_preferences SET preferences_json=?, revision=revision+1, updated_at=CURRENT_TIMESTAMP
          WHERE user_id=? AND site_id=? AND revision=? AND ${actor}
        `).bind(preferencesJson, user.id, siteId, baseRevision, ...actorArgs()).run();
    const row = await env.DB.prepare(`SELECT preferences_json, revision, updated_at FROM admin_ui_preferences WHERE user_id=? AND site_id=? AND ${actor} LIMIT 1`)
      .bind(user.id, siteId, ...actorArgs()).first<PreferenceRow>();
    const denied = await verifyCurrentUser();
    if (denied) return denied;
    if (!row || Number(result.meta?.changes ?? 0) !== 1) {
      const current = normalizeAdminUiPreferences(row ? JSON.parse(row.preferences_json) as unknown : null);
      return json({ ok: false, error: { code: "PREFERENCES_CONFLICT", message: "A kezdőlap nézete egy másik munkamenetben közben megváltozott." },
        data: { ...current, revision: Number.isSafeInteger(row?.revision) ? Number(row?.revision) : 0, ownerUserId: user.id } }, 409);
    }
    return ok({ ...normalizeAdminUiPreferences(JSON.parse(row.preferences_json) as unknown), revision: Number(row.revision), ownerUserId: user.id, updatedAt: row.updated_at });
  } catch {
    return error("ADMIN_PREFERENCES_UNAVAILABLE", 503, "A kezdőlap beállításait most nem lehet menteni.");
  }
}
