import {getSessionToken} from "./auth/session.ts";
import {DEFAULT_SITE_ID} from "./site-context.ts";
import { readTwitchPermissionQuery, encodeTwitchPermissionState, parseTwitchPermissionState, assertTwitchPermissionGrant } from "./twitch-permission-state.ts";
import { TWITCH_EXTRA_REQUESTED_SCOPES } from "./twitch-extra-scopes.ts";
import type { Env } from "../types/env.ts";
import { hasManagedChannelGrant, sameManagedChannelGrant, readChannelRenewalGeneration, persistValidatedChannelRenewal } from "./twitch-channel-grant-renewal.ts";
import { decryptTwitchToken, encryptTwitchToken, hashTwitchOAuthState } from "./twitch-crypto.ts";
import { TWITCH_BROADCAST_MANAGE_SCOPE } from "./twitch-broadcast.ts";
import { TWITCH_CLIP_EDIT_SCOPE, TWITCH_CLIP_FROM_VOD_SCOPE } from "./twitch-clips.ts";
import { TWITCH_POLL_MANAGE_SCOPE } from "./twitch-polls.ts";
import { TWITCH_PREDICTION_MANAGE_SCOPE } from "./twitch-predictions.ts";
import { TWITCH_REDEMPTIONS_MANAGE_SCOPE } from "./twitch-channel-points.ts";
import { TWITCH_CHAT_SETTINGS_MANAGE_SCOPE, TWITCH_CHAT_SETTINGS_READ_SCOPE } from "./twitch-chat-settings.ts";
import { TWITCH_CHATTERS_READ_SCOPE } from "./twitch-chatters.ts";
import { TWITCH_MODERATION_MANAGE_BANS_SCOPE, TWITCH_MODERATION_READ_SCOPE } from "./twitch-moderation.ts";
import { TWITCH_MODERATOR_MANAGE_SCOPE, TWITCH_VIP_MANAGE_SCOPE, TWITCH_VIP_READ_SCOPE } from "./twitch-channel-roles.ts";
import { TWITCH_CHAT_PIN_SCOPE, TWITCH_CHAT_WRITE_SCOPE } from "./twitch-chat-message.ts";
import { TWITCH_CHAT_ANNOUNCEMENT_SCOPE } from "./twitch-chat-announcement.ts";
import { TWITCH_COMMERCIAL_SCOPE } from "./twitch-commercial.ts";
import { TWITCH_AD_SCHEDULE_READ_SCOPE, TWITCH_AD_SNOOZE_SCOPE } from "./twitch-ads.ts";
import { TWITCH_BLOCKED_TERMS_MANAGE_SCOPE, TWITCH_BLOCKED_TERMS_READ_SCOPE } from "./twitch-moderation-blocked-terms.ts";
import { TWITCH_UNBAN_REQUESTS_MANAGE_SCOPE, TWITCH_UNBAN_REQUESTS_READ_SCOPE } from "./twitch-unban-requests.ts";

const AUTHORIZE_URL = "https://id.twitch.tv/oauth2/authorize";
const TOKEN_URL = "https://id.twitch.tv/oauth2/token";
const VALIDATE_URL = "https://id.twitch.tv/oauth2/validate";
const REVOKE_URL = "https://id.twitch.tv/oauth2/revoke";

export const TWITCH_OAUTH_STATE_TTL_SECONDS = 600;
const TWITCH_VALIDATION_TTL_SECONDS = 3600;
// A transient validation outage must not discard a previously validated
// connection while its encrypted access token is still within its own expiry.
// Keep this fallback deliberately short and use it only for read-only insights.
const TWITCH_VALIDATION_FALLBACK_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const TWITCH_REFRESH_LOCK_SECONDS = 60;
const TWITCH_REFRESH_WAIT_MS = 250;
const TWITCH_REFRESH_WAIT_ATTEMPTS = 20;

type TokenResponse = {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string[];
};

function requireExpiresIn(value: unknown, errorCode: string): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0 || value > 8_000_000_000_000) {
    throw new Error(errorCode);
  }
  return value;
}

type ValidateResponse = {
  client_id: string;
  scopes: string[] | null;
  expires_in: number;
  login: string;
  user_id: string;
};

type TwitchConnectionRow = {
  id: string;
  broadcasterId: string;
  broadcasterLogin: string;
  accessCiphertext: string;
  accessIv: string;
  refreshCiphertext: string;
  refreshIv: string;
  scopesJson: string;
  accessTokenExpiresAt: string;
  status: string;
  lastValidatedAt: string | null;
};

function requireConfig(env: Env) {
  if (!env.TWITCH_CLIENT_ID || !env.TWITCH_CLIENT_SECRET || !env.TWITCH_TOKEN_ENCRYPTION_KEY) {
    throw new Error("TWITCH_INTEGRATION_NOT_CONFIGURED");
  }
  return {
    clientId: env.TWITCH_CLIENT_ID,
    clientSecret: env.TWITCH_CLIENT_SECRET,
    encryptionKey: env.TWITCH_TOKEN_ENCRYPTION_KEY
  };
}

export function getTwitchRedirectUri(request: Request): string {
  return new URL("/api/integrations/twitch/callback", request.url).toString();
}

function randomState(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function readConnection(
  env: Env,
  siteId: string,
  _userId: string,
  connectionId: string
): Promise<TwitchConnectionRow | null> {
  return env.DB.prepare(
    "SELECT id,broadcaster_id AS broadcasterId,broadcaster_login AS broadcasterLogin," +
    "access_token_ciphertext AS accessCiphertext,access_token_iv AS accessIv," +
    "refresh_token_ciphertext AS refreshCiphertext,refresh_token_iv AS refreshIv," +
    "scopes_json AS scopesJson,access_token_expires_at AS accessTokenExpiresAt,status," +
    "last_validated_at AS lastValidatedAt FROM site_twitch_connections " +
    "WHERE id=? AND site_id=? LIMIT 1"
  ).bind(connectionId, siteId).first<TwitchConnectionRow>();
}

async function updateValidation(
  env: Env, siteId: string, row: TwitchConnectionRow,
  validation: ValidateResponse, generation: string|null
): Promise<void> {
  const expiry = new Date(Date.now() + requireExpiresIn(validation.expires_in, "TWITCH_TOKEN_VALIDATION_INVALID") * 1000).toISOString();
  if (generation && sameManagedChannelGrant(row, validation.scopes)) {
    await persistValidatedChannelRenewal(env.DB, siteId, row, generation, {
      accessCiphertext:row.accessCiphertext,accessIv:row.accessIv,refreshCiphertext:row.refreshCiphertext,refreshIv:row.refreshIv,
      expiresAt:expiry,login:validation.login
    },validation.scopes,null);
    return;
  }
  const saved = await env.DB.prepare(
    "UPDATE site_twitch_connections SET broadcaster_login=?,scopes_json=?,access_token_expires_at=?," +
    "last_validated_at=CURRENT_TIMESTAMP,status='connected',updated_at=CURRENT_TIMESTAMP " +
    "WHERE id=? AND site_id=? AND status='connected' AND access_token_ciphertext=? " +
    "AND broadcaster_id=? AND access_token_iv=? AND scopes_json=? AND refresh_token_ciphertext=? AND refresh_token_iv=? AND access_token_expires_at=? " +
    "AND (refresh_lock_token IS NULL OR julianday(refresh_lock_until)<=julianday('now'))"
  ).bind(validation.login, JSON.stringify(Array.isArray(validation.scopes) ? validation.scopes : []),expiry,
    row.id,siteId,row.accessCiphertext,row.broadcasterId,row.accessIv,row.scopesJson,row.refreshCiphertext,row.refreshIv,row.accessTokenExpiresAt
  ).run();
  // D1 metadata may include trigger side effects; the unique tenant/connection
  // CAS is the direct row boundary, not the aggregated write count.
  if (saved.meta.changes < 1) throw new Error("TWITCH_CONNECTION_CHANGED");
}

async function rejectManagedIdentityMismatch(env:Env,siteId:string,row:TwitchConnectionRow):Promise<never>{
  if(hasManagedChannelGrant(row)){
    const saved=await env.DB.prepare("UPDATE site_twitch_connections SET status='reauthorization_required',updated_at=CURRENT_TIMESTAMP " +
      "WHERE id=? AND site_id=? AND status='connected' AND broadcaster_id=? AND access_token_ciphertext=? AND access_token_iv=? " +
      "AND refresh_token_ciphertext=? AND refresh_token_iv=? AND scopes_json=? AND access_token_expires_at=? " +
      "AND (refresh_lock_token IS NULL OR julianday(refresh_lock_until)<=julianday('now'))")
      .bind(row.id,siteId,row.broadcasterId,row.accessCiphertext,row.accessIv,row.refreshCiphertext,row.refreshIv,row.scopesJson,row.accessTokenExpiresAt).run();
    if(saved.meta.changes<1)throw Error("TWITCH_CONNECTION_CHANGED");
  }
  throw Error("TWITCH_TOKEN_IDENTITY_MISMATCH");
}

type PermissionConnection = Awaited<ReturnType<typeof getTwitchConnection>>;

function assertPermissionTransition(existing: PermissionConnection, selected: readonly string[]) {
  if (!existing || existing.status === "revoked") return;
  if (!["connected", "reauthorization_required"].includes(existing.status)) throw new Error("TWITCH_PERMISSION_ACCOUNT_MISMATCH");
  let previous: unknown;
  try { previous = JSON.parse(existing.scopesJson); } catch { throw new Error("TWITCH_PERMISSION_REDUCTION_UNSUPPORTED"); }
  if (!Array.isArray(previous) || previous.some(scope => typeof scope !== "string" || !selected.includes(scope))) {
    throw new Error("TWITCH_PERMISSION_REDUCTION_UNSUPPORTED");
  }
}

async function permissionConnectionSnapshot(existing: PermissionConnection): Promise<string> {
  return hashTwitchOAuthState(JSON.stringify(existing ? [existing.id, existing.broadcasterId, existing.status, existing.scopesJson] : null));
}

// No migration: a tenant OAuth state is keyed by the exact initiating browser
// session, resolved site and callback origin. Old outstanding states from
// route callers are intentionally invalidated; direct legacy helper callers
// are maintained until the strict tenant stage is enabled.
async function twitchOAuthActor(request:Request,env:Env,siteId:string,userId:string,bindSession:boolean){
  const strict=env.SITE_TENANT_ADMIN_ENABLED==="enabled"&&env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled";
  if(!strict&&!(bindSession&&env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled"))return null;
  // The token lifecycle core is also used by public schedule jobs without a
  // browser session. Keep the route-only authorization graph out of that path.
  const {sessionLookupHash}=await import("./auth/require-auth.ts");
  const token=getSessionToken(request);
  const hash=token?await sessionLookupHash(request,env,token,siteId):null;
  if(!hash)throw Error("TWITCH_OAUTH_STATE_INVALID");
  const sql="EXISTS (SELECT 1 FROM sessions ss JOIN users u ON u.id=ss.user_id JOIN site_memberships m ON m.user_id=u.id JOIN sites s ON s.id=m.site_id WHERE ss.token_hash=? AND ss.user_id=? AND julianday(ss.expires_at)>julianday('now') AND u.is_active=1 AND m.site_id=? AND m.role='admin' AND m.status='active' AND s.status='active')";
  return {hash,origin:new URL(request.url).origin,sql,args:[hash,userId,siteId]};
}
async function assertTwitchOAuthActor(env:Env,actor:Awaited<ReturnType<typeof twitchOAuthActor>>){
  if(actor&&!(await env.DB.prepare(`SELECT 1 AS allowed WHERE ${actor.sql}`).bind(...actor.args).first()))throw Error("TWITCH_OAUTH_STATE_INVALID");
}
async function twitchOAuthBoundStateHash(state:string,actor:Awaited<ReturnType<typeof twitchOAuthActor>>){
  return hashTwitchOAuthState(actor?JSON.stringify(["twitch-oauth-session/v1",actor.hash,actor.origin,state]):state);
}

export async function createTwitchAuthorizationUrl(
  request: Request,
  env: Env,
  userId: string,
  siteId: string,
  bindSession=false
): Promise<string> {
  const { clientId } = requireConfig(env);
  const selected = readTwitchPermissionQuery(new URL(request.url));
  const actor=await twitchOAuthActor(request,env,siteId,userId,bindSession);
  if(env.SITE_TENANT_ADMIN_ENABLED==="enabled"&&actor&&siteId!==DEFAULT_SITE_ID){
    const {tenantTwitchOAuthSelectionAllowed}=await import("./twitch-tenant-oauth-policy.ts");
    const {managedTenantOAuthRedirectConfigured}=await import("./twitch-managed-bot-tenant-policy.ts");
    if(!managedTenantOAuthRedirectConfigured(env,request)||!tenantTwitchOAuthSelectionAllowed(env,siteId,new URL(request.url)))throw Error("TWITCH_PERMISSION_SELECTION_INVALID");
  }
  await assertTwitchOAuthActor(env,actor);
  const nonce = randomState();
  const existing = await getTwitchConnection(env, userId, siteId);
  if (existing?.status === "revocation_pending") throw new Error("TWITCH_PERMISSION_ACCOUNT_MISMATCH");
  if (selected) assertPermissionTransition(existing, selected);
  const state = selected ? encodeTwitchPermissionState(nonce, selected, await permissionConnectionSnapshot(existing)) : nonce;
  const stateHash = await twitchOAuthBoundStateHash(state,actor);
  const expiresAt = new Date(Date.now() + TWITCH_OAUTH_STATE_TTL_SECONDS * 1000).toISOString();

  const stored=await env.DB.batch([
    actor?env.DB.prepare("DELETE FROM twitch_oauth_states WHERE site_id=? AND user_id=? AND julianday(expires_at) <= julianday('now')").bind(siteId,userId):env.DB.prepare("DELETE FROM twitch_oauth_states WHERE julianday(expires_at) <= julianday('now')"),
    env.DB.prepare("INSERT INTO twitch_oauth_states (id,user_id,site_id,state_hash,expires_at) "+(actor?"SELECT ?,?,?,?,? WHERE "+actor.sql:"VALUES (?,?,?,?,?)"))
      .bind(crypto.randomUUID(), userId, siteId, stateHash, expiresAt,...(actor?.args??[]))
  ]);
  if(actor&&stored[1]?.meta.changes!==1)throw Error("TWITCH_OAUTH_STATE_INVALID");

  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", getTwitchRedirectUri(request));
  // Keep schedule/broadcast/ads, poll, live/VOD clip creation, and read scopes explicit.
  // Twitch still requires the account owner to approve each requested scope.
  url.searchParams.set("scope", `channel:manage:schedule ${TWITCH_BROADCAST_MANAGE_SCOPE} ${TWITCH_COMMERCIAL_SCOPE} ${TWITCH_AD_SCHEDULE_READ_SCOPE} ${TWITCH_AD_SNOOZE_SCOPE} ${TWITCH_CLIP_EDIT_SCOPE} ${TWITCH_CLIP_FROM_VOD_SCOPE} moderator:read:followers ${TWITCH_CHATTERS_READ_SCOPE} ${TWITCH_CHAT_WRITE_SCOPE} ${TWITCH_CHAT_PIN_SCOPE} ${TWITCH_CHAT_ANNOUNCEMENT_SCOPE} ${TWITCH_MODERATION_READ_SCOPE} ${TWITCH_MODERATION_MANAGE_BANS_SCOPE} moderator:read:automod_settings moderator:manage:automod_settings moderator:read:shield_mode moderator:manage:shield_mode moderator:manage:warnings ${TWITCH_MODERATOR_MANAGE_SCOPE} ${TWITCH_VIP_READ_SCOPE} ${TWITCH_VIP_MANAGE_SCOPE} ${TWITCH_BLOCKED_TERMS_READ_SCOPE} ${TWITCH_BLOCKED_TERMS_MANAGE_SCOPE} ${TWITCH_UNBAN_REQUESTS_READ_SCOPE} ${TWITCH_UNBAN_REQUESTS_MANAGE_SCOPE} channel:read:subscriptions channel:read:goals ${TWITCH_POLL_MANAGE_SCOPE} ${TWITCH_PREDICTION_MANAGE_SCOPE} ${TWITCH_REDEMPTIONS_MANAGE_SCOPE} ${TWITCH_CHAT_SETTINGS_READ_SCOPE} ${TWITCH_CHAT_SETTINGS_MANAGE_SCOPE} ${TWITCH_EXTRA_REQUESTED_SCOPES.join(" ")}`);
  if (selected) { url.searchParams.set("scope", selected.join(" ")); url.searchParams.set("force_verify", "true"); }
  url.searchParams.set("state", state);
  return url.toString();
}

async function validateAccessToken(env: Env, accessToken: string): Promise<ValidateResponse> {
  let response: Response;
  try {
    response = await fetch(VALIDATE_URL, {
      headers: { Authorization: "OAuth " + accessToken },
      signal: AbortSignal.timeout(4_000)
    });
  } catch (cause) {
    throw new Error(cause instanceof Error && cause.name === "TimeoutError"
      ? "TWITCH_TOKEN_VALIDATION_TIMEOUT"
      : "TWITCH_TOKEN_VALIDATION_UNAVAILABLE");
  }

  if (response.status === 401) throw new Error("TWITCH_ACCESS_TOKEN_INVALID");
  if (response.status === 408 || response.status === 429 || response.status >= 500) {
    throw new Error("TWITCH_TOKEN_VALIDATION_UNAVAILABLE");
  }
  if (!response.ok) throw new Error("TWITCH_TOKEN_VALIDATION_FAILED");

  const validation = await response.json<ValidateResponse>();
  if (
    typeof validation.client_id !== "string" || !validation.client_id ||
    typeof validation.user_id !== "string" || !validation.user_id ||
    typeof validation.login !== "string" || !validation.login ||
    (validation.scopes !== null && (!Array.isArray(validation.scopes) || validation.scopes.some(scope => typeof scope !== "string"))) ||
    typeof validation.expires_in !== "number" ||
    !Number.isFinite(validation.expires_in)
  ) {
    throw new Error("TWITCH_TOKEN_VALIDATION_INVALID");
  }
  return validation;
}

export async function exchangeTwitchCode(
  request: Request,
  env: Env,
  code: string,
  state: string,
  userId: string,
  siteId: string,
  beforeSave?: () => Promise<void>,
  bindSession=false
): Promise<string> {
  const { clientId, clientSecret, encryptionKey } = requireConfig(env);
  const actor=await twitchOAuthActor(request,env,siteId,userId,bindSession);
  await assertTwitchOAuthActor(env,actor);
  const stateHash = await twitchOAuthBoundStateHash(state,actor);

  const stateRow = await env.DB.prepare(
    "SELECT id,user_id AS userId,site_id AS siteId FROM twitch_oauth_states " +
    "WHERE state_hash=? AND user_id=? AND site_id=? AND " +
    "julianday(expires_at)>julianday('now') AND used_at IS NULL LIMIT 1"
  ).bind(stateHash, userId, siteId).first<{ id: string; userId: string; siteId: string }>();

  if (!stateRow || stateRow.userId !== userId || stateRow.siteId !== siteId) {
    throw new Error("TWITCH_OAUTH_STATE_INVALID");
  }

  const claimed = await env.DB.prepare(
    "UPDATE twitch_oauth_states SET used_at=CURRENT_TIMESTAMP " +
    "WHERE id=? AND user_id=? AND site_id=? AND " +
    "julianday(expires_at)>julianday('now') AND used_at IS NULL"+(actor?" AND "+actor.sql:"")
  ).bind(stateRow.id, userId, siteId,...(actor?.args??[])).run();

  if (claimed.meta.changes !== 1) throw new Error("TWITCH_OAUTH_STATE_INVALID");
  const permissionState = parseTwitchPermissionState(state);
  const selected = permissionState?.scopes ?? null;
  if(env.SITE_TENANT_ADMIN_ENABLED==="enabled"&&actor&&siteId!==DEFAULT_SITE_ID){
    const {tenantTwitchOAuthScopesAllowed,isManagementOAuthScopeSelection}=await import("./twitch-tenant-oauth-policy.ts");
    const {managedTenantOAuthRedirectConfigured}=await import("./twitch-managed-bot-tenant-policy.ts");
    if(!selected||!managedTenantOAuthRedirectConfigured(env,request)||!tenantTwitchOAuthScopesAllowed(env,siteId,selected,isManagementOAuthScopeSelection(selected)))throw Error("TWITCH_PERMISSION_SELECTION_INVALID");
  }
  const existing = await getTwitchConnection(env, userId, siteId);
  if (existing?.status === "revocation_pending") throw new Error("TWITCH_PERMISSION_ACCOUNT_MISMATCH");
  if (selected) {
    // Older unbound targeted states cannot safely complete across deployments.
    if (!permissionState?.snapshot || permissionState.snapshot !== await permissionConnectionSnapshot(existing)) {
      throw new Error("TWITCH_PERMISSION_ACCOUNT_MISMATCH");
    }
    assertPermissionTransition(existing, selected);
  }

  await assertTwitchOAuthActor(env,actor);
  const response = await fetch(TOKEN_URL, {
    method: "POST", redirect: "manual", signal: AbortSignal.timeout(6000),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      code,
      grant_type: "authorization_code",
      redirect_uri: getTwitchRedirectUri(request)
    })
  });
  if (!response.ok) throw new Error("TWITCH_TOKEN_EXCHANGE_FAILED");

  const token = await response.json<TokenResponse>();
  if (!token.access_token || !token.refresh_token) {
    throw new Error("TWITCH_TOKEN_RESPONSE_INVALID");
  }
  const expiresIn = requireExpiresIn(token.expires_in, "TWITCH_TOKEN_RESPONSE_INVALID");

  const identity = await validateAccessToken(env, token.access_token);
  if (identity.client_id !== clientId) throw new Error("TWITCH_CLIENT_MISMATCH");
  if (selected) {
    assertTwitchPermissionGrant(selected, identity.scopes);
    requireExpiresIn(identity.expires_in, "TWITCH_TOKEN_VALIDATION_INVALID");
    if (existing && existing.status !== "revoked" && existing.broadcasterId !== identity.user_id) {
      throw new Error("TWITCH_PERMISSION_ACCOUNT_MISMATCH");
    }
  }

  const access = await encryptTwitchToken(encryptionKey, token.access_token);
  const refresh = await encryptTwitchToken(encryptionKey, token.refresh_token);
  // Persist the validated token grants, not an unverified exchange payload.
  // Twitch's validate endpoint is the authoritative view of effective scopes.
  const scopes = Array.isArray(identity.scopes) ? identity.scopes : (Array.isArray(token.scope) ? token.scope : []);
  // OAuth relink rotates the row identity. In-flight refresh/revoke operations
  // are conditional on the old ID and cannot overwrite the newly granted token.
  // The new ID also gives the isolate-local insights cache a new generation key.
  const id = crypto.randomUUID();
  await beforeSave?.();
  // A membership may be revoked while the provider exchanges the code.
  // Keep the site-admin grant inside the same SQL statement as token storage.
  const enforceMembership=env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled";
  const grantGuard="EXISTS (SELECT 1 FROM site_memberships m JOIN sites s ON s.id=m.site_id JOIN users u ON u.id=m.user_id WHERE m.user_id=? AND m.site_id=? AND m.role='admin' AND m.status='active' AND s.status='active' AND u.is_active=1)";
  const snapshotGuard="(? IS NULL OR EXISTS (SELECT 1 FROM site_twitch_connections WHERE site_id=? AND id=? AND broadcaster_id=? AND status=? AND scopes_json=?))";
  const predicate=[...(selected?[snapshotGuard]:[]),...(enforceMembership?[grantGuard]:[]),...(actor?[actor.sql]:[])].join(" AND ");

  const saved = await env.DB.prepare(
    "INSERT INTO site_twitch_connections " +
    "(id,site_id,connected_by_user_id,broadcaster_id,broadcaster_login,access_token_ciphertext,access_token_iv," +
    "refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,status," +
    "last_validated_at,updated_at,refresh_lock_token,refresh_lock_until) " +
    (predicate
      ? "SELECT ?,?,?,?,?,?,?,?,?,?,?,'connected',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,NULL,NULL WHERE " + predicate + " "
      : "VALUES (?,?,?,?,?,?,?,?,?,?,?,'connected',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,NULL,NULL) ") +
    "ON CONFLICT(site_id) DO UPDATE SET " +
    "id=excluded.id," +
    "connected_by_user_id=excluded.connected_by_user_id,broadcaster_id=excluded.broadcaster_id,broadcaster_login=excluded.broadcaster_login," +
    "access_token_ciphertext=excluded.access_token_ciphertext,access_token_iv=excluded.access_token_iv," +
    "refresh_token_ciphertext=excluded.refresh_token_ciphertext,refresh_token_iv=excluded.refresh_token_iv," +
    "scopes_json=excluded.scopes_json,access_token_expires_at=excluded.access_token_expires_at," +
    "status='connected',last_validated_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP," +
    "refresh_lock_token=NULL,refresh_lock_until=NULL" +
    (selected ? " WHERE site_twitch_connections.id=? AND site_twitch_connections.broadcaster_id=? AND site_twitch_connections.status=? AND site_twitch_connections.scopes_json=?" : " WHERE site_twitch_connections.status<>'revocation_pending'")
  ).bind(
    id, siteId, userId, identity.user_id, identity.login,
    access.ciphertext, access.iv, refresh.ciphertext, refresh.iv,
    JSON.stringify(scopes),
    new Date(Date.now() + (selected ? Math.min(expiresIn, identity.expires_in) : expiresIn) * 1000).toISOString(),
    ...(selected ? [existing?.id ?? null, siteId, existing?.id ?? null, existing?.broadcasterId ?? null, existing?.status ?? null, existing?.scopesJson ?? null] : []),
    ...(enforceMembership ? [userId,siteId] : []),
    ...(actor?.args??[]),
    ...(selected ? [existing?.id ?? null, existing?.broadcasterId ?? null, existing?.status ?? null, existing?.scopesJson ?? null] : [])
  ).run();
  if (saved.meta.changes !== 1) throw new Error("TWITCH_PERMISSION_ACCOUNT_MISMATCH");
  return id;
}

export async function getTwitchConnection(env: Env, _userId: string, siteId: string) {
  return env.DB.prepare(
    "SELECT id,broadcaster_id AS broadcasterId,broadcaster_login AS broadcasterLogin," +
    "scopes_json AS scopesJson,access_token_expires_at AS accessTokenExpiresAt,status," +
    "last_validated_at AS lastValidatedAt FROM site_twitch_connections " +
    "WHERE site_id=? ORDER BY updated_at DESC LIMIT 1"
  ).bind(siteId).first<{
    id: string; broadcasterId: string; broadcasterLogin: string; scopesJson: string;
    accessTokenExpiresAt: string; status: string; lastValidatedAt: string | null;
  }>();
}

async function acquireRefreshLock(
  env: Env,
  siteId: string,
  _userId: string,
  connectionId: string,
  lockToken: string
): Promise<boolean> {
  const lockUntil = new Date(Date.now() + TWITCH_REFRESH_LOCK_SECONDS * 1000).toISOString();
  const result = await env.DB.prepare(
    "UPDATE site_twitch_connections SET refresh_lock_token=?,refresh_lock_until=? " +
    "WHERE id=? AND site_id=? AND status='connected' AND " +
    "(refresh_lock_until IS NULL OR julianday(refresh_lock_until)<=julianday('now'))"
  ).bind(lockToken, lockUntil, connectionId, siteId).run();
  return result.meta.changes === 1;
}

async function releaseRefreshLock(
  env: Env,
  siteId: string,
  _userId: string,
  connectionId: string,
  lockToken: string
): Promise<void> {
  await env.DB.prepare(
    "UPDATE site_twitch_connections SET refresh_lock_token=NULL,refresh_lock_until=NULL " +
    "WHERE id=? AND site_id=? AND refresh_lock_token=?"
  ).bind(connectionId, siteId, lockToken).run();
}

export async function refreshTwitchConnection(
  env: Env,
  siteId: string,
  userId: string,
  connectionId: string,
  observedAccessCiphertext?: string
): Promise<string> {
  const { clientId, clientSecret, encryptionKey } = requireConfig(env);
  const lockToken = crypto.randomUUID();

  for (let attempt = 0; attempt < TWITCH_REFRESH_WAIT_ATTEMPTS; attempt++) {
    if (await acquireRefreshLock(env, siteId, userId, connectionId, lockToken)) {
      try {
        const row = await readConnection(env, siteId, userId, connectionId);
        if (!row || row.status !== "connected") throw new Error("TWITCH_CONNECTION_NOT_FOUND");

        if (observedAccessCiphertext && row.accessCiphertext !== observedAccessCiphertext) {
          return decryptTwitchToken(encryptionKey, row.accessCiphertext, row.accessIv);
        }

        const generation = await readChannelRenewalGeneration(env.DB, siteId, row);
        const refreshToken = await decryptTwitchToken(encryptionKey, row.refreshCiphertext, row.refreshIv);
        let response:Response;
        try {
          response=await fetch(TOKEN_URL,{
            method:"POST",redirect:"manual",signal:AbortSignal.timeout(4_000),
            headers:{"Content-Type":"application/x-www-form-urlencoded"},
            body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,grant_type:"refresh_token",refresh_token:refreshToken})
          });
        } catch(cause) {
          throw Error(cause instanceof Error&&cause.name==="TimeoutError"?"TWITCH_TOKEN_VALIDATION_TIMEOUT":"TWITCH_TOKEN_VALIDATION_UNAVAILABLE");
        }
        // An unavailable or rate-limited token service is not evidence that
        // the viewer revoked consent. Preserve the connected credential and
        // do not retry in this invocation (rotation may be uncertain).
        if (!response.ok) {
          if(response.status!==400&&response.status!==401&&response.status!==403)throw Error("TWITCH_TOKEN_VALIDATION_UNAVAILABLE");
          const changed=await env.DB.prepare(
            "UPDATE site_twitch_connections SET status='reauthorization_required',updated_at=CURRENT_TIMESTAMP " +
            "WHERE id=? AND site_id=? AND refresh_lock_token=? AND status='connected' AND access_token_ciphertext=?"
          ).bind(connectionId,siteId,lockToken,row.accessCiphertext).run();
          if(changed.meta.changes<1)throw Error("TWITCH_CONNECTION_CHANGED");
          throw new Error("TWITCH_REFRESH_FAILED");
        }

        const token = await response.json<TokenResponse>();
        if (!token.access_token || !token.refresh_token) {
          throw new Error("TWITCH_REFRESH_RESPONSE_INVALID");
        }
        const expiresIn = requireExpiresIn(token.expires_in, "TWITCH_REFRESH_RESPONSE_INVALID");
        const access = await encryptTwitchToken(encryptionKey, token.access_token);
        const refresh = await encryptTwitchToken(encryptionKey, token.refresh_token);

        // A managed renewal must prove the freshly returned token belongs to
        // the same app, broadcaster and full grant before retaining the epoch.
        // On unavailable validation, persist the new encrypted refresh token
        // without granting continuity; the next read must validate it again.
        let validation:ValidateResponse|null=null, validationFailure:unknown=null;
        if (hasManagedChannelGrant(row)) {
          try {
            validation=await validateAccessToken(env,token.access_token);
            if(validation.client_id!==clientId||validation.user_id!==row.broadcasterId)throw Error("TWITCH_TOKEN_IDENTITY_MISMATCH");
            requireExpiresIn(validation.expires_in,"TWITCH_TOKEN_VALIDATION_INVALID");
          } catch(error) {
            validation=null;validationFailure=error;
            if(error instanceof Error&&!["TWITCH_TOKEN_VALIDATION_UNAVAILABLE","TWITCH_TOKEN_VALIDATION_TIMEOUT"].includes(error.message)){
              const invalidated=await env.DB.prepare("UPDATE site_twitch_connections SET status='reauthorization_required',updated_at=CURRENT_TIMESTAMP WHERE id=? AND site_id=? AND refresh_lock_token=? AND status='connected' AND access_token_ciphertext=?")
                .bind(connectionId,siteId,lockToken,row.accessCiphertext).run();
              if(invalidated.meta.changes<1)throw Error("TWITCH_CONNECTION_CHANGED");
              throw error;
            }
          }
        }
        const expiry=new Date(Date.now() + Math.min(expiresIn,validation?.expires_in??expiresIn) * 1000).toISOString();
        if(generation&&validation&&sameManagedChannelGrant(row,validation.scopes)){
          await persistValidatedChannelRenewal(env.DB,siteId,row,generation,{
            accessCiphertext:access.ciphertext,accessIv:access.iv,refreshCiphertext:refresh.ciphertext,refreshIv:refresh.iv,expiresAt:expiry,login:validation.login
          },validation.scopes,lockToken);
          return token.access_token;
        }
        const saved = await env.DB.prepare(
          "UPDATE site_twitch_connections SET access_token_ciphertext=?,access_token_iv=?," +
          "refresh_token_ciphertext=?,refresh_token_iv=?,scopes_json=?,access_token_expires_at=?," +
          "status='connected',updated_at=CURRENT_TIMESTAMP,refresh_lock_token=NULL,refresh_lock_until=NULL,last_validated_at=NULL " +
          "WHERE id=? AND site_id=? AND refresh_lock_token=? AND status='connected' AND access_token_ciphertext=? " +
          "AND broadcaster_id=? AND access_token_iv=? AND scopes_json=? AND refresh_token_ciphertext=? AND refresh_token_iv=? AND access_token_expires_at=? AND julianday(refresh_lock_until)>julianday('now')"
        ).bind(
          access.ciphertext, access.iv, refresh.ciphertext, refresh.iv,
          JSON.stringify(validation ? (validation.scopes??[]) : validationFailure ? [] : (Array.isArray(token.scope) ? token.scope : [])),
          expiry, connectionId, siteId, lockToken, row.accessCiphertext,
          row.broadcasterId,row.accessIv,row.scopesJson,row.refreshCiphertext,row.refreshIv,row.accessTokenExpiresAt
        ).run();
        if (saved.meta.changes < 1) throw new Error("TWITCH_CONNECTION_CHANGED");
        if (validationFailure) throw validationFailure;

        return token.access_token;
      } finally {
        await releaseRefreshLock(env, siteId, userId, connectionId, lockToken);
      }
    }

    await sleep(TWITCH_REFRESH_WAIT_MS);
  }

  throw new Error("TWITCH_REFRESH_CONCURRENCY_TIMEOUT");
}

export async function getValidTwitchAccessToken(
  env: Env,
  siteId: string,
  userId: string,
  connectionId: string,
  options: { forceValidation?: boolean; allowUnexpiredTokenOnValidationNetworkFailure?: boolean } = {}
): Promise<string> {
  const { encryptionKey, clientId } = requireConfig(env);
  let row = await readConnection(env, siteId, userId, connectionId);
  if (!row || row.status !== "connected") throw new Error("TWITCH_CONNECTION_NOT_FOUND");

  let accessToken = await decryptTwitchToken(encryptionKey, row.accessCiphertext, row.accessIv);
  const expiresAt = Date.parse(row.accessTokenExpiresAt);
  const lastValidatedAt = row.lastValidatedAt ? Date.parse(row.lastValidatedAt) : 0;
  const now = Date.now();

  if (!options.forceValidation &&
      Number.isFinite(expiresAt) && expiresAt > now + 60_000 &&
      Number.isFinite(lastValidatedAt) && now - lastValidatedAt < TWITCH_VALIDATION_TTL_SECONDS * 1000) {
    return accessToken;
  }

  try {
    try {
      const generation = await readChannelRenewalGeneration(env.DB, siteId, row);
      const validation = await validateAccessToken(env, accessToken);
      if (validation.client_id !== clientId || validation.user_id !== row.broadcasterId) {
        return await rejectManagedIdentityMismatch(env,siteId,row);
      }
      await updateValidation(env, siteId, row, validation, generation);
      return accessToken;
    } catch (cause) {
      const transientValidationFailure = cause instanceof Error &&
        ["TWITCH_TOKEN_VALIDATION_UNAVAILABLE", "TWITCH_TOKEN_VALIDATION_TIMEOUT"].includes(cause.message);
      const validatedAt = Date.parse(row.lastValidatedAt ?? "");
      const knownValidatedToken = Number.isFinite(validatedAt) && now - validatedAt >= 0 &&
        now - validatedAt <= TWITCH_VALIDATION_FALLBACK_MAX_AGE_MS;
      const stillUnexpired = Number.isFinite(expiresAt) && expiresAt > now + 60_000;
      if (options.allowUnexpiredTokenOnValidationNetworkFailure && !options.forceValidation &&
          transientValidationFailure && knownValidatedToken && stillUnexpired) {
        // Only the read-only insights route opts in. Helix remains the final
        // authority: a revoked token receives 401 and the UI offers re-consent.
        const current = await readConnection(env, siteId, userId, connectionId);
        if (!current || current.status !== "connected" || current.accessCiphertext !== row.accessCiphertext) throw new Error("TWITCH_CONNECTION_CHANGED");
        return accessToken;
      }
      throw cause;
    }
  } catch (err) {
    if (!(err instanceof Error) || err.message !== "TWITCH_ACCESS_TOKEN_INVALID") throw err;

    accessToken = await refreshTwitchConnection(env, siteId, userId, connectionId, row.accessCiphertext);
    row = await readConnection(env, siteId, userId, connectionId);
    if (!row || row.status !== "connected") throw new Error("TWITCH_CONNECTION_NOT_FOUND");
    if (await decryptTwitchToken(encryptionKey, row.accessCiphertext, row.accessIv) !== accessToken) throw new Error("TWITCH_CONNECTION_CHANGED");

    const generation = await readChannelRenewalGeneration(env.DB, siteId, row);
    const validation = await validateAccessToken(env, accessToken);
    if (validation.client_id !== clientId || validation.user_id !== row.broadcasterId) {
      return await rejectManagedIdentityMismatch(env,siteId,row);
    }
    await updateValidation(env, siteId, row, validation, generation);
    return accessToken;
  }
}

/**
 * Bounded, site-owned broadcaster OAuth maintenance. The existing grant is
 * validated at most hourly (30-min schedule/threshold), and expiring grants
 * are refreshed proactively after validation. No scope expansion, OAuth
 * consent, registration recovery or provider channel mutation. Every refresh
 * uses the existing per-row lock/CAS and preserves a verified identical
 * managed channel generation. The scheduler has no user-supplied target.
 */
export async function validateDueTwitchChannelConnections(env:Env,now=Date.now()):Promise<{attempted:number;success:number;failed:number;remaining:boolean}>{
 const empty={attempted:0,success:0,failed:0,remaining:false};
 if(!env.TWITCH_CLIENT_ID||!env.TWITCH_CLIENT_SECRET||!env.TWITCH_TOKEN_ENCRYPTION_KEY||!Number.isSafeInteger(now)||now<0)return empty;
 const validationCutoff=new Date(Math.max(0,now-30*60_000)).toISOString(),expiryCutoff=new Date(now+35*60_000).toISOString();
 const {results}=await env.DB.prepare(`SELECT site_id,id FROM site_twitch_connections WHERE status='connected'
 AND (refresh_lock_token IS NULL OR julianday(refresh_lock_until)<=julianday(?))
 AND (last_validated_at IS NULL OR julianday(last_validated_at) IS NULL OR julianday(last_validated_at)<=julianday(?)
 OR julianday(access_token_expires_at) IS NULL OR julianday(access_token_expires_at)<=julianday(?))
 ORDER BY CASE WHEN julianday(access_token_expires_at)<=julianday(?) THEN 0 ELSE 1 END,last_validated_at,site_id LIMIT 6`)
 .bind(new Date(now).toISOString(),validationCutoff,expiryCutoff,expiryCutoff).all<{site_id:string;id:string}>();
 const due=results.slice(0,5);let success=0;
 for(const row of due){
  if(typeof row.site_id!=="string"||!row.site_id||typeof row.id!=="string"||!row.id)continue;
  try{
   await getValidTwitchAccessToken(env,row.site_id,"scheduled",row.id,{forceValidation:true});
   const fresh=await readConnection(env,row.site_id,"scheduled",row.id);
   if(!fresh||fresh.status!=="connected")continue;
   if(Date.parse(fresh.accessTokenExpiresAt)<=Date.now()+35*60_000){
    await refreshTwitchConnection(env,row.site_id,"scheduled",row.id,fresh.accessCiphertext);
    await getValidTwitchAccessToken(env,row.site_id,"scheduled",row.id,{forceValidation:true});
   }
   success++;
  }catch{/* No raw token, site identity or provider content in diagnostics. */}
 }
 return {attempted:due.length,success,failed:due.length-success,remaining:results.length>due.length};
}

export async function revokeTwitchConnection(
  env: Env,
  siteId: string,
  _userId: string,
  connectionId: string
): Promise<void> {
  const { clientId, encryptionKey } = requireConfig(env);
  const row = await env.DB.prepare(
    "SELECT access_token_ciphertext AS ciphertext,access_token_iv AS iv FROM site_twitch_connections " +
    "WHERE id=? AND site_id=? LIMIT 1"
  ).bind(connectionId, siteId).first<{ ciphertext: string; iv: string }>();
  if (!row) throw new Error("TWITCH_CONNECTION_NOT_FOUND");

  const pending = await env.DB.prepare(
    "UPDATE site_twitch_connections SET status='revocation_pending',updated_at=CURRENT_TIMESTAMP " +
    "WHERE id=? AND site_id=? AND status='connected' AND access_token_ciphertext=? AND (refresh_lock_token IS NULL OR julianday(refresh_lock_until)<=julianday('now'))"
  ).bind(connectionId, siteId, row.ciphertext).run();

  if (pending.meta.changes !== 1) {
    throw new Error("TWITCH_REVOKE_STATE_TRANSITION_FAILED");
  }

  const token = await decryptTwitchToken(encryptionKey, row.ciphertext, row.iv);
  const response = await fetch(REVOKE_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId, token })
  });
  if (!response.ok && response.status !== 400) {
    throw new Error("TWITCH_REVOKE_FAILED");
  }

  const finalized = await env.DB.prepare(
    "UPDATE site_twitch_connections SET status='revoked',refresh_lock_token=NULL,refresh_lock_until=NULL,updated_at=CURRENT_TIMESTAMP " +
    "WHERE id=? AND site_id=? AND status='revocation_pending'"
  ).bind(connectionId, siteId).run();

  if (finalized.meta.changes !== 1) {
    throw new Error("TWITCH_REVOKE_STATE_UPDATE_FAILED");
  }
}

/** Explicit local cleanup after the owner has manually removed the app in Twitch.
 * Do not contact Twitch or retry an uncertain provider write. The returned state
 * deliberately does not claim that Twitch has confirmed revocation. */
export async function finalizePendingTwitchDisconnect(env: Env, siteId: string, connectionId: string): Promise<boolean> {
  const result = await env.DB.prepare(
    "UPDATE site_twitch_connections SET status='revoked',access_token_ciphertext='',access_token_iv='',refresh_token_ciphertext='',refresh_token_iv='',scopes_json='[]',refresh_lock_token=NULL,refresh_lock_until=NULL,updated_at=CURRENT_TIMESTAMP " +
    "WHERE site_id=? AND id=? AND status='revocation_pending' AND (refresh_lock_token IS NULL OR julianday(refresh_lock_until)<=julianday('now'))"
  ).bind(siteId, connectionId).run();
  return result.meta.changes === 1;
}
