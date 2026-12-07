import { error, ok } from "../../core/response";
import {DEFAULT_SITE_ID} from "../../core/site-context";
import { managedLifecycleActor, managedLifecycleActorFence } from "../../core/twitch-managed-bot-admin-authorization.ts";
import { requireSiteAdminAccess } from "../../core/auth/schedule-editor-access";
import { auditStatement } from "../../core/audit";
import {
  createTwitchAuthorizationUrl,
  exchangeTwitchCode,
  getTwitchConnection,
  getValidTwitchAccessToken,
  revokeTwitchConnection
} from "../../core/twitch-oauth";
import type { Env } from "../../types/env";
import {parseTwitchPermissionState} from "../../core/twitch-permission-state.ts";
import {isManagementOAuthScopeSelection} from "../../core/twitch-tenant-oauth-policy.ts";
import {twitchTenantManagementOAuthAllowed} from "../../core/tenant-admin-boundary.ts";
import { assertTwitchConnectionOwnership, getOwnedTwitchConnection } from "../../core/twitch-site-ownership.ts";

function redirect(request: Request, status: string, siteId: string, management=false): Response {
  const url = new URL(siteId===DEFAULT_SITE_ID?"/admin/integrations":management?"/admin/twitch":"/admin/chatbot", request.url);
  url.searchParams.set("provider", "twitch");
  url.searchParams.set("status", status);
  return new Response(null, { status: 303, headers: { Location: url.toString(), "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}

export async function twitchConfigDiagnosticRoute(request: Request, env: Env, siteId: string): Promise<Response> {
  if (request.method !== "GET") return error("METHOD_NOT_ALLOWED", 405);
  const auth = await requireSiteAdminAccess(request, env, siteId);
  if (auth instanceof Response) return auth;
  return ok({
    TWITCH_CLIENT_ID: Boolean(env.TWITCH_CLIENT_ID),
    TWITCH_CLIENT_SECRET: Boolean(env.TWITCH_CLIENT_SECRET),
    TWITCH_TOKEN_ENCRYPTION_KEY: Boolean(env.TWITCH_TOKEN_ENCRYPTION_KEY)
  });
}

export async function twitchConnectRoute(request: Request, env: Env, siteId: string): Promise<Response> {
  if (request.method !== "GET") return error("METHOD_NOT_ALLOWED", 405);
  const access = await requireSiteAdminAccess(request, env, siteId);
  if (access instanceof Response) return access.status === 401 ? Response.redirect(new URL("/admin/login", request.url).toString(), 302) : access;
  const user = access;

  try {
    const target = await createTwitchAuthorizationUrl(request, env, user.id, siteId,true);
    return new Response(null, { status: 302, headers: { Location: target, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  } catch (err) {
    if (err instanceof Error && err.message === "TWITCH_OAUTH_STATE_INVALID") return error("TWITCH_OAUTH_STATE_INVALID", 403);
    if (err instanceof Error && err.message === "TWITCH_PERMISSION_SELECTION_INVALID") return error("TWITCH_PERMISSION_SELECTION_INVALID", 400);
    if (err instanceof Error && ["TWITCH_PERMISSION_REDUCTION_UNSUPPORTED", "TWITCH_PERMISSION_ACCOUNT_MISMATCH"].includes(err.message)) return error(err.message, 409);
    if (err instanceof Error && err.message === "TWITCH_INTEGRATION_NOT_CONFIGURED") {
      return error("TWITCH_INTEGRATION_NOT_CONFIGURED", 503);
    }
    return error("TWITCH_OAUTH_START_FAILED", 500);
  }
}

export async function twitchCallbackRoute(request: Request, env: Env, siteId: string): Promise<Response> {
  if (request.method !== "GET") return error("METHOD_NOT_ALLOWED", 405);
  const access = await requireSiteAdminAccess(request, env, siteId);
  if (access instanceof Response) return access.status === 401 ? Response.redirect(new URL("/admin/login", request.url).toString(), 302) : access;
  const user = access;

  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");

  let management=false;
  if(siteId!==DEFAULT_SITE_ID&&state&&state.length<=128&&twitchTenantManagementOAuthAllowed(env,siteId)){
    try{management=isManagementOAuthScopeSelection(parseTwitchPermissionState(state)?.scopes??[]);}catch{/* invalid state cannot affect authorization */}
  }
  if (oauthError) return redirect(request, "denied", siteId,management);
  if (!code || !state || code.length>4096 || state.length>128) return redirect(request, "invalid", siteId,management);

  try {
    const connectionId = await exchangeTwitchCode(request, env, code, state, user.id, siteId, async () => {
      const current = await requireSiteAdminAccess(request,env,siteId);
      if (current instanceof Response || current.id!==user.id) throw Error("TWITCH_OAUTH_STATE_INVALID");
    },true);
    if (!(await assertTwitchConnectionOwnership(env, siteId, user.id, connectionId))) {
      throw new Error("TWITCH_CONNECTION_SITE_BIND_FAILED");
    }
    const connection = await getOwnedTwitchConnection(env, siteId, user.id);
    if (connection) {
      await env.DB.prepare("INSERT INTO audit_log (id,user_id,action,entity_type,entity_id,metadata_json) VALUES (?,?,?,?,?,?)")
        .bind(crypto.randomUUID(), user.id, "integration.twitch.connect", "twitch_connection", connection.id, JSON.stringify({ broadcasterId: connection.broadcasterId }))
        .run();
    }
    return redirect(request, "connected", siteId,management);
  } catch (err) {
    const codeName = err instanceof Error ? err.message : "TWITCH_OAUTH_UNKNOWN";
    const status = codeName === "TWITCH_OAUTH_STATE_INVALID" ? "invalid" : codeName === "TWITCH_PERMISSION_GRANT_MISMATCH" ? "permission-mismatch" : codeName === "TWITCH_PERMISSION_ACCOUNT_MISMATCH" ? "account-mismatch" : codeName === "TWITCH_PERMISSION_REDUCTION_UNSUPPORTED" ? "permission-reduction" : "error";
    return redirect(request, status, siteId,management);
  }
}

type ConnectionProjection={id:string;broadcasterId:string;broadcasterLogin:string;status:string;scopesJson:string;accessTokenExpiresAt:string;lastValidatedAt:string|null};
/** The final private disclosure uses one snapshot of the exact request
 * session, active local administrator grant, site and its connection. This
 * intentionally never selects either encrypted token or refresh lock data. */
export async function readTwitchConnectionProjection(request:Request,env:Env,siteId:string,userId:string):Promise<ConnectionProjection|null|Response>{
  const actor=await managedLifecycleActor(request,env,siteId,userId);
  if(!actor)return error("UNAUTHORIZED",401);
  const membership=env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled";
  if(!membership&&siteId!==DEFAULT_SITE_ID)return error("SITE_ACCESS_DENIED",403);
  const now=Date.now(),expiresAfter=new Date(now).toISOString();
  const grant=membership?managedLifecycleActorFence(siteId,actor,now):{
    sql:`EXISTS(SELECT 1 FROM sessions sess JOIN users u ON u.id=sess.user_id AND u.is_active=1 AND u.role='admin'
         JOIN sites s ON s.id=? AND s.status='active' WHERE sess.token_hash=? AND sess.user_id=? AND sess.expires_at>?)`,
    values:[siteId,actor.sessionHash,actor.userId,expiresAfter]
  };
  try{
    const row=await env.DB.prepare(`SELECT c.id,c.broadcaster_id AS broadcasterId,c.broadcaster_login AS broadcasterLogin,c.status,
      c.scopes_json AS scopesJson,c.access_token_expires_at AS accessTokenExpiresAt,c.last_validated_at AS lastValidatedAt,
      EXISTS(SELECT 1 FROM sessions sess JOIN users u ON u.id=sess.user_id AND u.is_active=1
        WHERE sess.token_hash=? AND sess.user_id=? AND sess.expires_at>?) AS sessionValid,(${grant.sql}) AS grantValid
      FROM (SELECT 1) AS snapshot LEFT JOIN (SELECT id,broadcaster_id,broadcaster_login,status,scopes_json,access_token_expires_at,last_validated_at
        FROM site_twitch_connections WHERE site_id=? AND id IS NOT NULL ORDER BY updated_at DESC LIMIT 1) c ON 1=1`)
      .bind(actor.sessionHash,actor.userId,expiresAfter,...grant.values,siteId).first<ConnectionProjection&{sessionValid:number;grantValid:number}>();
    if(!row||row.sessionValid!==1)return error("UNAUTHORIZED",401);
    if(row.grantValid!==1)return error(membership?"SITE_ACCESS_DENIED":"FORBIDDEN",403);
    if(!row.id)return null;
    const {sessionValid:_,grantValid:__,...projection}=row;return projection;
  }catch{return error("INTEGRATION_CONNECTION_UNAVAILABLE",503);}
}

export async function twitchConnectionRoute(request: Request, env: Env, siteId: string): Promise<Response> {
  if (request.method !== "GET") return error("METHOD_NOT_ALLOWED", 405);
  const auth = await requireSiteAdminAccess(request, env, siteId);
  if (auth instanceof Response) return auth;

  const connection=await readTwitchConnectionProjection(request,env,siteId,auth.id);
  if(connection instanceof Response)return connection;
  if(!connection)return ok({connected:false});
  let scopes:string[]=[];
  try{const parsed=JSON.parse(connection.scopesJson);if(Array.isArray(parsed))scopes=parsed.filter((item):item is string=>typeof item==="string");}catch{}
  return ok({
    connected: connection.status === "connected",
    status: connection.status,
    broadcaster: { id: connection.broadcasterId, login: connection.broadcasterLogin },
    scopes,
    accessTokenExpiresAt: connection.accessTokenExpiresAt,
    lastValidatedAt: connection.lastValidatedAt
  });
}

export async function twitchValidationRoute(request: Request, env: Env, siteId: string): Promise<Response> {
  if (request.method !== "GET") return error("METHOD_NOT_ALLOWED", 405);
  const auth = await requireSiteAdminAccess(request, env, siteId);
  if (auth instanceof Response) return auth;

  const owned = await getOwnedTwitchConnection(env, siteId, auth.id);
  if (!owned) return error("TWITCH_CONNECTION_NOT_FOUND", 404);
  const connection = await getTwitchConnection(env, auth.id, siteId);
  if (!connection || connection.id !== owned.id) return error("TWITCH_CONNECTION_NOT_FOUND", 404);

  try {
    if (!(await assertTwitchConnectionOwnership(env, siteId, auth.id, connection.id))) return error("TWITCH_CONNECTION_NOT_FOUND", 404);
    await getValidTwitchAccessToken(env, siteId, auth.id, connection.id, { forceValidation: true });
    const refreshed=await readTwitchConnectionProjection(request,env,siteId,auth.id);
    if(refreshed instanceof Response)return refreshed;
    if(!refreshed)return error("TWITCH_CONNECTION_NOT_FOUND",404);
    if(refreshed.id!==connection.id||refreshed.broadcasterId!==connection.broadcasterId||refreshed.status!=="connected")return error("TWITCH_CONNECTION_CHANGED",409);

    return ok({
      valid: true,
      status: refreshed.status,
      broadcaster: { id: refreshed.broadcasterId, login: refreshed.broadcasterLogin },
      accessTokenExpiresAt: refreshed.accessTokenExpiresAt,
      lastValidatedAt: refreshed.lastValidatedAt
    });
  } catch (err) {
    if (!(err instanceof Error)) return error("TWITCH_TOKEN_VALIDATION_FAILED", 502);
    switch (err.message) {
      case "TWITCH_CONNECTION_NOT_FOUND":
        return error("TWITCH_CONNECTION_NOT_FOUND", 404);
      case "TWITCH_ACCESS_TOKEN_INVALID":
        return error("TWITCH_ACCESS_TOKEN_INVALID", 401);
      case "TWITCH_REFRESH_FAILED":
        return error("TWITCH_REAUTHORIZATION_REQUIRED", 401);
      case "TWITCH_TOKEN_IDENTITY_MISMATCH":
        return error("TWITCH_TOKEN_IDENTITY_MISMATCH", 502);
      case "TWITCH_INTEGRATION_NOT_CONFIGURED":
        return error("TWITCH_INTEGRATION_NOT_CONFIGURED", 503);
      default:
        return error("TWITCH_TOKEN_VALIDATION_FAILED", 502);
    }
  }
}

export async function twitchDisconnectRoute(request: Request, env: Env, siteId: string): Promise<Response> {
  if (request.method !== "POST") return error("METHOD_NOT_ALLOWED", 405);
  if (request.headers.get("origin") !== new URL(request.url).origin) return error("CSRF_ORIGIN_INVALID", 403);
  const auth = await requireSiteAdminAccess(request, env, siteId);
  if (auth instanceof Response) return auth;

  const connection = await getOwnedTwitchConnection(env, siteId, auth.id);
  if (!connection) return ok({ disconnected: true });

  try {
    if (!(await assertTwitchConnectionOwnership(env, siteId, auth.id, connection.id))) return error("TWITCH_CONNECTION_NOT_FOUND", 404);
    await revokeTwitchConnection(env, siteId, auth.id, connection.id);
    await env.DB.batch([
      auditStatement(env, auth.id, "integration.twitch.disconnect", "twitch_connection", connection.id, {})
    ]);
    return ok({ disconnected: true });
  } catch {
    return error("TWITCH_DISCONNECT_FAILED", 502);
  }
}
