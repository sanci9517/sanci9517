import type { Env } from "../../types/env";
import { error } from "../response";
import { sessionLookupHash } from "./require-auth";
import { getSessionToken } from "./session";
import { tenantMutationFence } from "./tenant-mutation-fence";
import { requestHostSiteBinding, resolvedRequestSite } from "../site-domain";

export type EditorLibrarySessionFence = { sql: string; args: string[]; denial(): Promise<Response | null> };

/**
 * Saved template and component libraries always require an explicit local editor
 * grant, including the first creator's site. Bind the exact initiating browser
 * session, not merely the actor from the asynchronous route preflight.
 */
export async function editorLibrarySessionFence(request: Request, env: Env, siteId: string, userId: string): Promise<EditorLibrarySessionFence | Response> {
  const token = getSessionToken(request);
  const tokenHash = token ? await sessionLookupHash(request, env, token, siteId) : null;
  if (!tokenHash) return error("UNAUTHORIZED", 401);
  const membership = tenantMutationFence(siteId, userId, "editor", true);
  // The actual Worker dispatch resolves the host first. When that proof is
  // present, a domain revoked/reassigned while this request is in flight must
  // not grant its old browser session access to either library.
  const resolved = resolvedRequestSite(request, env);
  const binding = resolved ? requestHostSiteBinding(request, env) : null;
  if (resolved && (resolved.siteId !== siteId || binding?.siteId !== siteId)) return error("SITE_ACCESS_DENIED", 403);
  const hostSql = binding?.requiresVerifiedDomain
    ? " AND EXISTS(SELECT 1 FROM site_domains WHERE hostname=? AND site_id=? AND status='verified' AND verified_at IS NOT NULL)"
    : "";
  const siteSql = membership.sql + hostSql;
  const siteArgs = [...membership.args, ...(binding?.requiresVerifiedDomain ? [binding.hostname, siteId] : [])];
  // Current user activation is part of the membership fence. Keep the token
  // check separate for unambiguous authentication/authorization denial codes.
  const sessionSql = `EXISTS(SELECT 1 FROM sessions auth_session WHERE auth_session.token_hash=?
    AND auth_session.user_id=? AND julianday(auth_session.expires_at)>julianday('now'))`;
  const sessionArgs = [tokenHash, userId];
  return {
    sql: `(${siteSql}) AND (${sessionSql})`,
    args: [...siteArgs, ...sessionArgs],
    // Observe both predicates in one SQL snapshot immediately before returning
    // private read data or classifying a failed conditional write. Never use a
    // later second authorization check to override a denied snapshot.
    async denial(): Promise<Response | null> {
      const row = await env.DB.prepare(`SELECT (${siteSql}) AS site_allowed, (${sessionSql}) AS session_allowed`)
        .bind(...siteArgs, ...sessionArgs).first<{site_allowed:number;session_allowed:number}>();
      if (!row || row.session_allowed !== 1) return error("UNAUTHORIZED", 401);
      if (row.site_allowed !== 1) return error("SITE_ACCESS_DENIED", 403, "A webhelyhez tartozó jogosultság időközben megszűnt.");
      return null;
    }
  };
}
