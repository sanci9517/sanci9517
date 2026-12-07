import type { Env } from "../../types/env";
import { getSessionToken,hashSessionToken,hashTenantSessionToken,isVersionedSessionToken } from "./session";
import {DEFAULT_SITE_ID,isSiteId} from '../site-context';
import {resolveRequestSite,resolvedRequestSite} from '../site-domain';

export type AuthUser = {
  id: string;
  email: string;
  displayName: string;
  role: "admin" | "editor" | "viewer";
};

/** Resolve only server-supplied route context, never a cookie/body/header
 * site key. Older global-identity sessions remain usable on the first site's
 * compatibility route; a newly exposed secondary tenant requires v2. */
export async function sessionLookupHash(request:Request,env:Env,token:string,siteId?:string):Promise<string|null>{
  const strict=env.SITE_TENANT_ADMIN_ENABLED==='enabled'&&env.SITE_MEMBERSHIP_ENFORCEMENT==='enabled';
  const cached=resolvedRequestSite(request,env)??(strict?await resolveRequestSite(request,env):null);
  if(siteId!==undefined&&(!isSiteId(siteId)||cached&&cached.siteId!==siteId)||strict&&!cached)return null;
  if(isVersionedSessionToken(token)){
    const target=siteId??cached?.siteId??(await resolveRequestSite(request,env))?.siteId;
    return target?hashTenantSessionToken(token,target,request):null;
  }
  // When staged noncanonical administration is explicitly enabled, even a
  // copied valid old default-site cookie cannot authenticate there.
  if(strict){
    const target=siteId??cached?.siteId??(await resolveRequestSite(request,env))?.siteId;
    if(target!==DEFAULT_SITE_ID)return null;
  }
  return hashSessionToken(token);
}

export async function getAuthenticatedUser(
  request: Request,
  env: Env,
  siteId?:string
): Promise<AuthUser | null> {
  const token = getSessionToken(request);
  if (!token) return null;

  const tokenHash = await sessionLookupHash(request,env,token,siteId);
  if(!tokenHash)return null;
  const row = await env.DB.prepare(
    `SELECT
       u.id,
       u.email,
       u.display_name AS displayName,
       u.role
     FROM sessions s
     INNER JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?
       AND s.expires_at > ?
       AND u.is_active = 1
     LIMIT 1`
  )
    .bind(tokenHash, new Date().toISOString())
    .first<AuthUser>();

  if (!row) return null;

  return row;
}

export async function requireAuthenticatedUser(
  request: Request,
  env: Env,
  siteId?:string
): Promise<AuthUser | Response> {
  const user = await getAuthenticatedUser(request, env,siteId);

  if (!user) {
    return Response.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Authentication required" } },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  return user;
}

export function hasRole(user: AuthUser, minimumRole: AuthUser["role"]): boolean {
  const rank: Record<AuthUser["role"], number> = {
    viewer: 1,
    editor: 2,
    admin: 3
  };

  return Object.hasOwn(rank,user.role)&&Object.hasOwn(rank,minimumRole)&&rank[user.role] >= rank[minimumRole];
}
