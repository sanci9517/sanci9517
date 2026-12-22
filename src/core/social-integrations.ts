import type { Env } from "../types/env.ts";
import { fetchTikTokVideoPage, type TikTokVideoPage } from "./tiktok-display-api.ts";
import { decryptIntegrationToken, encryptIntegrationToken, hashIntegrationOAuthState } from "./integration-crypto.ts";

export type SocialProvider = "youtube" | "tiktok";
export const YOUTUBE_MANAGEMENT_SCOPE = "https://www.googleapis.com/auth/youtube.force-ssl";
export const YOUTUBE_ANALYTICS_SCOPE = "https://www.googleapis.com/auth/yt-analytics.readonly";
const STATE_TTL_SECONDS = 600;
const REFRESH_LOCK_SECONDS = 45;
const REFRESH_WAIT_MS = 150;
const REFRESH_WAIT_ATTEMPTS = 8;
const PROVIDERS: SocialProvider[] = ["youtube", "tiktok"];

type OAuthTokens = { access_token?: string; refresh_token?: string; expires_in?: number; refresh_expires_in?: number; scope?: string | string[]; open_id?: string; error?: string; error_description?: string };
type ProviderProfile = { id: string; name: string; avatarUrl: string | null };
type JsonRecord = Record<string, unknown>;
type ConnectionRow = {
  id: string; siteId: string; connectedByUserId: string | null; provider: SocialProvider; accountId: string; accountName: string;
  avatarUrl: string | null; accessCiphertext: string; accessIv: string; refreshCiphertext: string; refreshIv: string;
  scopesJson: string; expiresAt: string; refreshExpiresAt: string | null; status: string;
  refreshLockToken: string | null; refreshLockUntil: string | null; lastValidatedAt: string | null; lastErrorCode: string | null;
};
type ConnectionSummaryRow = Pick<ConnectionRow, "id" | "provider" | "accountId" | "accountName" | "avatarUrl" | "scopesJson" | "expiresAt" | "refreshExpiresAt" | "status" | "lastValidatedAt" | "lastErrorCode">;

export const SOCIAL_PROVIDER_SCOPES: Record<SocialProvider, { baseline: string[]; optional: string[] }> = {
  youtube: { baseline: ["https://www.googleapis.com/auth/youtube.readonly"], optional: [] },
  tiktok: { baseline: ["user.info.basic"], optional: ["video.list"] }
};

export function isSocialProvider(value: string): value is SocialProvider {
  return PROVIDERS.includes(value as SocialProvider);
}

export function isSocialProviderConfigured(provider: SocialProvider, env: Env): boolean {
  const credentials = provider === "youtube"
    ? Boolean(env.YOUTUBE_CLIENT_ID && env.YOUTUBE_CLIENT_SECRET)
    : Boolean(env.TIKTOK_CLIENT_KEY && env.TIKTOK_CLIENT_SECRET);
  return credentials && Boolean(env.INTEGRATIONS_TOKEN_ENCRYPTION_KEY && env.INTEGRATIONS_TOKEN_ENCRYPTION_KEY.length >= 32);
}

export function getSocialProviderScopes(provider: SocialProvider, env: Env): string[] {
  const configuredOptional = provider === "tiktok" && env.TIKTOK_VIDEO_LIST_APPROVED === "enabled"
    ? SOCIAL_PROVIDER_SCOPES.tiktok.optional : [];
  return [...SOCIAL_PROVIDER_SCOPES[provider].baseline, ...configuredOptional];
}

export function getSocialProviderRedirectUri(request: Request, provider: SocialProvider): string {
  return new URL(`/api/integrations/${provider}/callback`, request.url).toString();
}

function randomState(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export async function createSocialAuthorizationUrl(request: Request, env: Env, provider: SocialProvider, userId: string, siteId: string): Promise<string> {
  if (!isSocialProviderConfigured(provider, env)) throw new Error("INTEGRATION_NOT_CONFIGURED");
  const query = new URL(request.url).searchParams;
  const management = provider === "youtube" && query.get("management") === "1";
  const analytics = management && query.get("analytics") === "1";
  const previous = management ? await readConnection(env, provider, siteId) : null;
  if (management && (!previous || !["connected","reauthorization_required"].includes(previous.status))) throw new Error("INTEGRATION_CONNECTION_NOT_FOUND");
  // Bind the existing connection identity to the one-use OAuth state without a new schema.
  const stateId = previous ? `${analytics?"youtube-analytics":"youtube-management"}:${previous.id}:${crypto.randomUUID()}` : crypto.randomUUID();
  const state = randomState();
  const stateHash = await hashIntegrationOAuthState(state);
  const expiresAt = new Date(Date.now() + STATE_TTL_SECONDS * 1000).toISOString();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM social_provider_oauth_states WHERE julianday(expires_at)<=julianday('now')"),
    env.DB.prepare("INSERT INTO social_provider_oauth_states(id,site_id,user_id,provider,state_hash,expires_at) VALUES(?,?,?,?,?,?)")
      .bind(stateId, siteId, userId, provider, stateHash, expiresAt)
  ]);
  const url = new URL(provider === "youtube" ? "https://accounts.google.com/o/oauth2/v2/auth" : "https://www.tiktok.com/v2/auth/authorize/");
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", getSocialProviderRedirectUri(request, provider));
  url.searchParams.set("state", state);
  if (provider === "youtube") {
    url.searchParams.set("client_id", env.YOUTUBE_CLIENT_ID!);
    // An explicitly selected management reconnect requests additional consent; ordinary read-only connections remain unchanged.
    const scopes = getSocialProviderScopes(provider, env);
    if (management) scopes.push(YOUTUBE_MANAGEMENT_SCOPE);
    if (analytics) scopes.push(YOUTUBE_ANALYTICS_SCOPE);
    url.searchParams.set("scope", scopes.join(" "));
    url.searchParams.set("access_type", "offline");
    url.searchParams.set("include_granted_scopes", "true");
    url.searchParams.set("prompt", "consent");
  } else {
    url.searchParams.set("client_key", env.TIKTOK_CLIENT_KEY!);
    url.searchParams.set("scope", getSocialProviderScopes(provider, env).join(","));
  }
  return url.toString();
}

async function postForm(url: string, body: URLSearchParams): Promise<Response> {
  return fetch(url, { method: "POST", redirect:"manual", headers: { "content-type": "application/x-www-form-urlencoded", "cache-control": "no-store" }, body, signal: AbortSignal.timeout(10_000) });
}

async function exchangeCode(request: Request, env: Env, provider: SocialProvider, code: string): Promise<OAuthTokens> {
  const redirectUri = getSocialProviderRedirectUri(request, provider);
  const body = new URLSearchParams({
    grant_type: "authorization_code", code, redirect_uri: redirectUri,
    ...(provider === "youtube" ? { client_id: env.YOUTUBE_CLIENT_ID!, client_secret: env.YOUTUBE_CLIENT_SECRET! } : { client_key: env.TIKTOK_CLIENT_KEY!, client_secret: env.TIKTOK_CLIENT_SECRET! })
  });
  const response = await postForm(provider === "youtube" ? "https://oauth2.googleapis.com/token" : "https://open.tiktokapis.com/v2/oauth/token/", body);
  if (!response.ok) throw new Error("INTEGRATION_TOKEN_EXCHANGE_FAILED");
  const result: unknown = await response.json();
  // TikTok OAuth v2 returns token fields at the top level, unlike its user-info API.
  const tokens = provider === "tiktok" ? readTikTokOAuthTokens(result) : result as OAuthTokens;
  if (!tokens?.access_token || !tokens.refresh_token || !Number.isFinite(tokens.expires_in) || Number(tokens.expires_in) <= 0) {
    throw new Error("INTEGRATION_TOKEN_RESPONSE_INVALID");
  }
  return tokens;
}

async function fetchProfile(provider: SocialProvider, accessToken: string): Promise<ProviderProfile> {
  const response = provider === "youtube"
    ? await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", { redirect:"manual", headers: { authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(10_000) })
    : await fetch("https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,avatar_url", { redirect:"manual", headers: { authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error("INTEGRATION_PROFILE_LOOKUP_FAILED");
  const result = await response.json() as unknown;
  if (!isRecord(result)) throw new Error("INTEGRATION_PROFILE_LOOKUP_FAILED");
  if (provider === "youtube") {
    const items = result.items;
    const channel = Array.isArray(items) ? items[0] : null;
    if (!isRecord(channel) || typeof channel.id !== "string" || !channel.id || !isRecord(channel.snippet) || typeof channel.snippet.title !== "string" || !channel.snippet.title) {
      throw new Error("INTEGRATION_PROFILE_LOOKUP_FAILED");
    }
    const thumbnails = channel.snippet.thumbnails;
    const defaultThumbnail = isRecord(thumbnails) ? thumbnails.default : null;
    return { id: channel.id.slice(0, 200), name: channel.snippet.title.slice(0, 200), avatarUrl: safeAvatar(isRecord(defaultThumbnail) ? defaultThumbnail.url : null) };
  }
  if (isRecord(result.error) && typeof result.error.code === "string" && result.error.code !== "ok") throw new Error("INTEGRATION_PROFILE_LOOKUP_FAILED");
  const data = result.data;
  const user = isRecord(data) ? data.user : null;
  if (!isRecord(user) || typeof user.open_id !== "string" || !user.open_id || typeof user.display_name !== "string" || !user.display_name) {
    throw new Error("INTEGRATION_PROFILE_LOOKUP_FAILED");
  }
  return { id: user.open_id.slice(0, 200), name: user.display_name.slice(0, 200), avatarUrl: safeAvatar(user.avatar_url) };
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// Token endpoint v2 has a top-level success/error contract. Never accept tokens
// from a provider error envelope, an unrelated identity, or a legacy data wrapper.
function readTikTokOAuthTokens(result: unknown): OAuthTokens | undefined {
  if (!isRecord(result) || (result.error !== undefined && result.error !== "ok" && result.error !== "")) return undefined;
  if (typeof result.access_token !== "string" || !result.access_token ||
      typeof result.refresh_token !== "string" || !result.refresh_token ||
      typeof result.open_id !== "string" || !result.open_id || result.open_id.length > 200 ||
      typeof result.token_type !== "string" || result.token_type.toLowerCase() !== "bearer" ||
      typeof result.expires_in !== "number" || !Number.isSafeInteger(result.expires_in) || result.expires_in <= 0 || result.expires_in > 365 * 86400 ||
      typeof result.refresh_expires_in !== "number" || !Number.isSafeInteger(result.refresh_expires_in) || result.refresh_expires_in <= 0 || result.refresh_expires_in > 10 * 365 * 86400 ||
      typeof result.scope !== "string" || !result.scope.trim()) return undefined;
  return { access_token: result.access_token, refresh_token: result.refresh_token, open_id: result.open_id,
    expires_in: result.expires_in, refresh_expires_in: result.refresh_expires_in, scope: result.scope };
}

function normalizeScopes(value: OAuthTokens["scope"]): string[] {
  const source = Array.isArray(value) ? value : typeof value === "string" ? value.split(/[ ,]+/) : [];
  return [...new Set(source.filter((scope): scope is string => typeof scope === "string" && scope.length <= 256))];
}

function connectionHasRequiredScopes(provider: SocialProvider, scopesJson: string): boolean {
  try {
    const scopes: unknown = JSON.parse(scopesJson);
    return Array.isArray(scopes) && SOCIAL_PROVIDER_SCOPES[provider].baseline.every(scope => scopes.includes(scope));
  } catch { return false; }
}

function safeAvatar(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try { const url = new URL(value); return url.protocol === "https:" ? url.toString().slice(0, 2048) : null; } catch { return null; }
}

export async function completeSocialAuthorization(request: Request, env: Env, provider: SocialProvider, code: string, state: string, userId: string, siteId: string, beforeSave?: () => Promise<void>): Promise<void> {
  if (!isSocialProviderConfigured(provider, env)) throw new Error("INTEGRATION_NOT_CONFIGURED");
  const stateHash = await hashIntegrationOAuthState(state);
  const stateRow = await env.DB.prepare("SELECT id FROM social_provider_oauth_states WHERE state_hash=? AND provider=? AND user_id=? AND site_id=? AND julianday(expires_at)>julianday('now') AND used_at IS NULL LIMIT 1")
    .bind(stateHash, provider, userId, siteId).first<{ id: string }>();
  if (!stateRow) throw new Error("INTEGRATION_OAUTH_STATE_INVALID");
  const consumed = await env.DB.prepare("UPDATE social_provider_oauth_states SET used_at=CURRENT_TIMESTAMP WHERE id=? AND provider=? AND user_id=? AND site_id=? AND used_at IS NULL AND julianday(expires_at)>julianday('now')")
    .bind(stateRow.id, provider, userId, siteId).run();
  if (consumed.meta.changes !== 1) throw new Error("INTEGRATION_OAUTH_STATE_INVALID");

  const tokens = await exchangeCode(request, env, provider, code);
  const scopes = normalizeScopes(tokens.scope);
  if (!SOCIAL_PROVIDER_SCOPES[provider].baseline.every(scope => scopes.includes(scope))) {
    throw new Error("INTEGRATION_SCOPES_INSUFFICIENT");
  }
  const analyticsUpgrade = provider === "youtube" && stateRow.id.startsWith("youtube-analytics:");
  const managementId = provider === "youtube" && (analyticsUpgrade || stateRow.id.startsWith("youtube-management:")) ? stateRow.id.split(":")[1] : null;
  const previous = managementId ? await readConnection(env, provider, siteId) : null;
  if (managementId && (!previous || previous.id !== managementId || !["connected","reauthorization_required"].includes(previous.status))) throw new Error("INTEGRATION_OAUTH_STATE_INVALID");
  if (previous && (!scopes.includes(YOUTUBE_MANAGEMENT_SCOPE) || analyticsUpgrade && !scopes.includes(YOUTUBE_ANALYTICS_SCOPE) || !normalizeScopes(JSON.parse(previous.scopesJson)).every(scope => scopes.includes(scope)))) throw new Error("INTEGRATION_SCOPES_INSUFFICIENT");
  const profile = await fetchProfile(provider, tokens.access_token!);
  if (provider === "tiktok" && tokens.open_id !== profile.id) throw new Error("INTEGRATION_ACCOUNT_MISMATCH");
  if (previous && profile.id !== previous.accountId) throw new Error("INTEGRATION_ACCOUNT_MISMATCH");
  const access = await encryptIntegrationToken(env.INTEGRATIONS_TOKEN_ENCRYPTION_KEY!, tokens.access_token!);
  const refresh = await encryptIntegrationToken(env.INTEGRATIONS_TOKEN_ENCRYPTION_KEY!, tokens.refresh_token!);
  const expiry = new Date(Date.now() + Number(tokens.expires_in) * 1000).toISOString();
  const refreshExpiry = Number.isFinite(tokens.refresh_expires_in) && Number(tokens.refresh_expires_in) > 0
    ? new Date(Date.now() + Number(tokens.refresh_expires_in) * 1000).toISOString() : null;
  await beforeSave?.();
  const enforceMembership = env.SITE_MEMBERSHIP_ENFORCEMENT === "enabled";
  if (previous) {
    // Replace only the exact existing connection, never insert or overwrite a concurrent relink.
    const membership = enforceMembership ? " AND EXISTS (SELECT 1 FROM site_memberships m JOIN sites s ON s.id=m.site_id JOIN users u ON u.id=m.user_id WHERE m.user_id=? AND m.site_id=? AND m.role='admin' AND m.status='active' AND s.status='active' AND u.is_active=1)" : "";
    const upgraded = await env.DB.prepare("UPDATE social_provider_connections SET id=?,connected_by_user_id=?,account_name=?,avatar_url=?,access_token_ciphertext=?,access_token_iv=?,refresh_token_ciphertext=?,refresh_token_iv=?,scopes_json=?,access_token_expires_at=?,refresh_token_expires_at=?,status='connected',last_error_code=NULL,refresh_lock_token=NULL,refresh_lock_until=NULL,last_validated_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE site_id=? AND provider='youtube' AND id=? AND account_id=? AND status IN ('connected','reauthorization_required') AND scopes_json=? AND refresh_lock_token IS NULL"+membership)
      .bind(crypto.randomUUID(),userId,profile.name,profile.avatarUrl,access.ciphertext,access.iv,refresh.ciphertext,refresh.iv,JSON.stringify(scopes),expiry,refreshExpiry,siteId,previous.id,previous.accountId,previous.scopesJson,...(enforceMembership?[userId,siteId]:[])).run();
    if(upgraded.meta.changes!==1)throw new Error("INTEGRATION_OAUTH_STATE_INVALID");
    return;
  }
  const saved = await env.DB.prepare(`INSERT INTO social_provider_connections
    (id,site_id,connected_by_user_id,provider,account_id,account_name,avatar_url,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv,scopes_json,access_token_expires_at,refresh_token_expires_at,status,last_error_code,last_validated_at)
    ${enforceMembership ? "SELECT ?,?,?,?,?,?,?,?,?,?,?,?,?,?,'connected',NULL,CURRENT_TIMESTAMP WHERE EXISTS (SELECT 1 FROM site_memberships m JOIN sites s ON s.id=m.site_id JOIN users u ON u.id=m.user_id WHERE m.user_id=? AND m.site_id=? AND m.role='admin' AND m.status='active' AND s.status='active' AND u.is_active=1)" : "VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,'connected',NULL,CURRENT_TIMESTAMP)"}
    ON CONFLICT(site_id,provider) DO UPDATE SET id=excluded.id,connected_by_user_id=excluded.connected_by_user_id,account_id=excluded.account_id,account_name=excluded.account_name,avatar_url=excluded.avatar_url,
      access_token_ciphertext=excluded.access_token_ciphertext,access_token_iv=excluded.access_token_iv,
      refresh_token_ciphertext=excluded.refresh_token_ciphertext,refresh_token_iv=excluded.refresh_token_iv,
      scopes_json=excluded.scopes_json,access_token_expires_at=excluded.access_token_expires_at,
      refresh_token_expires_at=excluded.refresh_token_expires_at,status='connected',last_error_code=NULL,
      refresh_lock_token=NULL,refresh_lock_until=NULL,last_validated_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP`)
    .bind(crypto.randomUUID(), siteId, userId, provider, profile.id, profile.name, profile.avatarUrl,
      access.ciphertext, access.iv, refresh.ciphertext, refresh.iv, JSON.stringify(scopes), expiry, refreshExpiry, ...(enforceMembership?[userId,siteId]:[])).run();
  if (saved.meta.changes!==1) throw Error("INTEGRATION_OAUTH_STATE_INVALID");
}

function mapConnection(row: ConnectionSummaryRow | null): Record<string, unknown> | null {
  if (!row) return null;
  let scopes: string[] = [];
  try { const parsed = JSON.parse(row.scopesJson); if (Array.isArray(parsed)) scopes = parsed.filter((s): s is string => typeof s === "string"); } catch {}
  return { id: row.id, provider: row.provider, connected: row.status === "connected", status: row.status,
    account: { id: row.accountId, name: row.accountName, avatarUrl: row.avatarUrl }, scopes,
    accessTokenExpiresAt: row.expiresAt, refreshTokenExpiresAt: row.refreshExpiresAt,
    lastValidatedAt: row.lastValidatedAt, lastErrorCode: row.lastErrorCode };
}

async function readConnection(env: Env, provider: SocialProvider, siteId: string): Promise<ConnectionRow | null> {
  return env.DB.prepare(`SELECT id,site_id AS siteId,connected_by_user_id AS connectedByUserId,provider,account_id AS accountId,account_name AS accountName,avatar_url AS avatarUrl,
    access_token_ciphertext AS accessCiphertext,access_token_iv AS accessIv,refresh_token_ciphertext AS refreshCiphertext,refresh_token_iv AS refreshIv,
    scopes_json AS scopesJson,access_token_expires_at AS expiresAt,refresh_token_expires_at AS refreshExpiresAt,status,
    refresh_lock_token AS refreshLockToken,refresh_lock_until AS refreshLockUntil,last_validated_at AS lastValidatedAt,last_error_code AS lastErrorCode
    FROM social_provider_connections WHERE provider=? AND site_id=? LIMIT 1`).bind(provider, siteId).first<ConnectionRow>();
}

async function readConnectionSummary(env: Env, provider: SocialProvider, siteId: string): Promise<ConnectionSummaryRow | null> {
  return env.DB.prepare(`SELECT id,provider,account_id AS accountId,account_name AS accountName,avatar_url AS avatarUrl,
    scopes_json AS scopesJson,access_token_expires_at AS expiresAt,refresh_token_expires_at AS refreshExpiresAt,status,
    last_validated_at AS lastValidatedAt,last_error_code AS lastErrorCode
    FROM social_provider_connections WHERE provider=? AND site_id=? LIMIT 1`).bind(provider, siteId).first<ConnectionSummaryRow>();
}

export async function getSocialProviderConnection(env: Env, provider: SocialProvider, siteId: string): Promise<Record<string, unknown> | null> {
  return mapConnection(await readConnectionSummary(env, provider, siteId));
}

function isMissingConnectionSchema(error: unknown): boolean {
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  return message.includes("no such table") && (message.includes("social_provider_connections") || message.includes("social_provider_oauth_states"));
}

export async function getSocialIntegrationsOverview(env: Env, siteId: string): Promise<{ providers: Record<string, unknown>[]; schemaReady: boolean }> {
  try {
    const rows = await env.DB.prepare(`SELECT id,provider,account_id AS accountId,account_name AS accountName,avatar_url AS avatarUrl,
      scopes_json AS scopesJson,access_token_expires_at AS expiresAt,refresh_token_expires_at AS refreshExpiresAt,status,
      last_validated_at AS lastValidatedAt,last_error_code AS lastErrorCode
      FROM social_provider_connections WHERE site_id=? ORDER BY provider`).bind(siteId).all<ConnectionSummaryRow>();
    const byProvider = new Map((rows.results || []).map(row => [row.provider, row]));
    return { schemaReady: true, providers: PROVIDERS.map(provider => ({ provider, configured: isSocialProviderConfigured(provider, env),
      requestedScopes: getSocialProviderScopes(provider, env), connection: mapConnection(byProvider.get(provider) || null) })) };
  } catch (error) {
    if (!isMissingConnectionSchema(error)) throw error;
    return { schemaReady: false, providers: PROVIDERS.map(provider => ({ provider, configured: isSocialProviderConfigured(provider, env),
      requestedScopes: getSocialProviderScopes(provider, env), connection: null })) };
  }
}

async function refreshAccessToken(env: Env, provider: SocialProvider, refreshToken: string): Promise<OAuthTokens> {
  const body = new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken,
    ...(provider === "youtube" ? { client_id: env.YOUTUBE_CLIENT_ID!, client_secret: env.YOUTUBE_CLIENT_SECRET! } : { client_key: env.TIKTOK_CLIENT_KEY!, client_secret: env.TIKTOK_CLIENT_SECRET! }) });
  const response = await postForm(provider === "youtube" ? "https://oauth2.googleapis.com/token" : "https://open.tiktokapis.com/v2/oauth/token/", body);
  if (!response.ok) throw new Error("INTEGRATION_REAUTHORIZATION_REQUIRED");
  const json: unknown = await response.json();
  const tokens = provider === "tiktok" ? readTikTokOAuthTokens(json) : json as OAuthTokens;
  if (!tokens?.access_token || !Number.isFinite(tokens.expires_in) || Number(tokens.expires_in) <= 0 || provider === "tiktok" && !tokens.refresh_token) {
    throw new Error("INTEGRATION_REAUTHORIZATION_REQUIRED");
  }
  return tokens;
}

export async function getValidSocialProviderAccessToken(env: Env, provider: SocialProvider, siteId: string): Promise<string> {
  if (!isSocialProviderConfigured(provider, env)) throw new Error("INTEGRATION_NOT_CONFIGURED");
  let connection = await readConnection(env, provider, siteId);
  if (!connection) throw new Error("INTEGRATION_CONNECTION_NOT_FOUND");
  if (connection.status !== "connected") throw new Error("INTEGRATION_REAUTHORIZATION_REQUIRED");
  if (!connectionHasRequiredScopes(provider, connection.scopesJson)) throw new Error("INTEGRATION_SCOPES_INSUFFICIENT");
  if (Date.parse(connection.expiresAt) > Date.now() + 60_000) return decryptIntegrationToken(env.INTEGRATIONS_TOKEN_ENCRYPTION_KEY!, connection.accessCiphertext, connection.accessIv);

  const lockToken = crypto.randomUUID();
  const lockUntil = new Date(Date.now() + REFRESH_LOCK_SECONDS * 1000).toISOString();
  const lock = await env.DB.prepare(`UPDATE social_provider_connections SET refresh_lock_token=?,refresh_lock_until=?
    WHERE id=? AND site_id=? AND status='connected'
    AND (refresh_lock_token IS NULL OR julianday(refresh_lock_until)<=julianday('now'))`).bind(lockToken, lockUntil, connection.id, siteId).run();
  if (lock.meta.changes !== 1) {
    for (let attempt = 0; attempt < REFRESH_WAIT_ATTEMPTS; attempt++) {
      await new Promise(resolve => setTimeout(resolve, REFRESH_WAIT_MS));
      connection = await readConnection(env, provider, siteId);
      if (!connection || connection.status !== "connected") throw new Error("INTEGRATION_REAUTHORIZATION_REQUIRED");
      if (Date.parse(connection.expiresAt) > Date.now() + 60_000) return decryptIntegrationToken(env.INTEGRATIONS_TOKEN_ENCRYPTION_KEY!, connection.accessCiphertext, connection.accessIv);
    }
    throw new Error("INTEGRATION_REFRESH_BUSY");
  }
  try {
    const refreshToken = await decryptIntegrationToken(env.INTEGRATIONS_TOKEN_ENCRYPTION_KEY!, connection.refreshCiphertext, connection.refreshIv);
    const tokens = await refreshAccessToken(env, provider, refreshToken);
    if (provider === "tiktok" && tokens.open_id !== connection.accountId) throw new Error("INTEGRATION_REAUTHORIZATION_REQUIRED");
    const access = await encryptIntegrationToken(env.INTEGRATIONS_TOKEN_ENCRYPTION_KEY!, tokens.access_token!);
    const nextRefresh = tokens.refresh_token ? await encryptIntegrationToken(env.INTEGRATIONS_TOKEN_ENCRYPTION_KEY!, tokens.refresh_token) : null;
    const refreshedScopes = normalizeScopes(tokens.scope);
    const scopes = refreshedScopes.length ? refreshedScopes : JSON.parse(connection.scopesJson);
    if (!connectionHasRequiredScopes(provider, JSON.stringify(scopes))) throw new Error("INTEGRATION_SCOPES_INSUFFICIENT");
    const expiresAt = new Date(Date.now() + Number(tokens.expires_in) * 1000).toISOString();
    const refreshExpiresAt = Number.isFinite(tokens.refresh_expires_in) && Number(tokens.refresh_expires_in) > 0
      ? new Date(Date.now() + Number(tokens.refresh_expires_in) * 1000).toISOString() : connection.refreshExpiresAt;
    const updated = await env.DB.prepare(`UPDATE social_provider_connections SET access_token_ciphertext=?,access_token_iv=?,
      refresh_token_ciphertext=COALESCE(?,refresh_token_ciphertext),refresh_token_iv=COALESCE(?,refresh_token_iv),scopes_json=?,
      access_token_expires_at=?,refresh_token_expires_at=?,last_validated_at=CURRENT_TIMESTAMP,last_error_code=NULL,
      refresh_lock_token=NULL,refresh_lock_until=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND site_id=? AND refresh_lock_token=?`)
      .bind(access.ciphertext, access.iv, nextRefresh?.ciphertext || null, nextRefresh?.iv || null, JSON.stringify(scopes), expiresAt, refreshExpiresAt, connection.id, siteId, lockToken).run();
    if (updated.meta.changes !== 1) throw new Error("INTEGRATION_REFRESH_RACE");
    return tokens.access_token!;
  } catch (error) {
    const code = error instanceof Error && ["INTEGRATION_REAUTHORIZATION_REQUIRED", "INTEGRATION_SCOPES_INSUFFICIENT"].includes(error.message) ? "reauthorization_required" : "connected";
    await env.DB.prepare(`UPDATE social_provider_connections SET status=?,last_error_code=?,refresh_lock_token=NULL,refresh_lock_until=NULL,updated_at=CURRENT_TIMESTAMP
      WHERE id=? AND site_id=? AND refresh_lock_token=?`).bind(code, code === "reauthorization_required" ? code : "refresh_failed", connection.id, siteId, lockToken).run();
    throw error;
  }
}

export async function revokeSocialProviderConnection(env: Env, provider: SocialProvider, siteId: string): Promise<void> {
  const connection = await readConnection(env, provider, siteId);
  if (!connection) return;
  if (!isSocialProviderConfigured(provider, env)) throw new Error("INTEGRATION_NOT_CONFIGURED");
  if (connection.status === "revoked") return;
  let response: Response;
  if (provider === "youtube") {
    const refreshToken = await decryptIntegrationToken(env.INTEGRATIONS_TOKEN_ENCRYPTION_KEY!, connection.refreshCiphertext, connection.refreshIv);
    response = await postForm("https://oauth2.googleapis.com/revoke", new URLSearchParams({ token: refreshToken }));
  } else {
    // TikTok v2 revokes an access token, not a refresh token. Refresh only
    // when required, then verify the exact initiating connection still owns it.
    const token = Date.parse(connection.expiresAt) > Date.now()
      ? await decryptIntegrationToken(env.INTEGRATIONS_TOKEN_ENCRYPTION_KEY!, connection.accessCiphertext, connection.accessIv)
      : await getValidSocialProviderAccessToken(env, provider, siteId);
    const current = await readConnection(env, provider, siteId);
    if (!current || current.id !== connection.id || current.accountId !== connection.accountId || current.status === "revoked" ||
        current.refreshLockToken || await decryptIntegrationToken(env.INTEGRATIONS_TOKEN_ENCRYPTION_KEY!, current.accessCiphertext, current.accessIv) !== token)
      throw new Error("INTEGRATION_REVOCATION_FAILED");
    response = await postForm("https://open.tiktokapis.com/v2/oauth/revoke/", new URLSearchParams({ client_key: env.TIKTOK_CLIENT_KEY!, client_secret: env.TIKTOK_CLIENT_SECRET!, token }));
  }
  if (!response.ok) throw new Error("INTEGRATION_REVOCATION_FAILED");
  if (provider === "tiktok") {
    // The documented success response is empty or {}. An HTTP 200 carrying
    // an error must not be reported as a successful provider revocation.
    const raw = (await response.text()).trim();
    if (raw) {
      let body: unknown;
      try { body = JSON.parse(raw); } catch { throw new Error("INTEGRATION_REVOCATION_FAILED"); }
      if (!isRecord(body) || Object.keys(body).length !== 0) throw new Error("INTEGRATION_REVOCATION_FAILED");
    }
  }
  const revoked = await env.DB.prepare(`UPDATE social_provider_connections SET status='revoked',access_token_ciphertext='',access_token_iv='',refresh_token_ciphertext='',refresh_token_iv='',
    last_error_code=NULL,refresh_lock_token=NULL,refresh_lock_until=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND site_id=?`)
    .bind(connection.id, siteId).run();
  if (provider === "tiktok" && revoked.meta.changes !== 1) throw Error("INTEGRATION_REVOCATION_FAILED");
}

/** Admin-only, permission-gated read. The caller must fence the request's
 * current site administrator before and after the provider request. */
export async function listConnectedTikTokVideos(env: Env, siteId: string, cursor: number | undefined, checkActor: () => Promise<void>): Promise<TikTokVideoPage> {
  if (env.TIKTOK_VIDEO_LIST_APPROVED !== "enabled") throw Error("TIKTOK_VIDEO_SCOPE_REQUIRED");
  const original = await readConnection(env, "tiktok", siteId);
  if (!original || original.status !== "connected") throw Error("INTEGRATION_CONNECTION_NOT_FOUND");
  const hasScope = (row: ConnectionRow) => { try { return connectionHasRequiredScopes("tiktok",row.scopesJson) && normalizeScopes(JSON.parse(row.scopesJson)).includes("video.list"); } catch { return false; } };
  if (!hasScope(original)) throw Error("TIKTOK_VIDEO_SCOPE_REQUIRED");
  await checkActor();
  const token = await getValidSocialProviderAccessToken(env,"tiktok",siteId);
  const current = await readConnection(env,"tiktok",siteId);
  if (!current || current.id !== original.id || current.accountId !== original.accountId || current.status !== "connected" || !hasScope(current) ||
    current.refreshLockToken || await decryptIntegrationToken(env.INTEGRATIONS_TOKEN_ENCRYPTION_KEY!,current.accessCiphertext,current.accessIv) !== token)
    throw Error("TIKTOK_CONNECTION_CHANGED");
  await checkActor();
  const result = await fetchTikTokVideoPage(token,cursor);
  const after = await readConnection(env,"tiktok",siteId);
  if (env.TIKTOK_VIDEO_LIST_APPROVED !== "enabled" || !after || after.id !== current.id || after.accountId !== current.accountId || after.status !== "connected" ||
    !hasScope(after) || after.accessCiphertext !== current.accessCiphertext || after.accessIv !== current.accessIv || after.refreshLockToken) throw Error("TIKTOK_CONNECTION_CHANGED");
  await checkActor();
  return result;
}

export function getSocialProviderConfig(env: Env, provider: SocialProvider) {
  return { configured: isSocialProviderConfigured(provider, env), scopes: getSocialProviderScopes(provider, env),
    credentialsConfigured: provider === "youtube" ? Boolean(env.YOUTUBE_CLIENT_ID && env.YOUTUBE_CLIENT_SECRET) : Boolean(env.TIKTOK_CLIENT_KEY && env.TIKTOK_CLIENT_SECRET),
    encryptionConfigured: Boolean(env.INTEGRATIONS_TOKEN_ENCRYPTION_KEY && env.INTEGRATIONS_TOKEN_ENCRYPTION_KEY.length >= 32) };
}
