import {assertPrivateTwitchBotAllowed,privateTwitchBotFence} from "./twitch-managed-bot-private-fence.ts";
import type { Env } from "../types/env.ts";
import { decryptTwitchToken, encryptTwitchToken, hashTwitchOAuthState } from "./twitch-crypto.ts";

// The chatbot is deliberately a separate authorization from the broadcaster.
// Twitch's documented confidential-client PKCE exchange uses S256 + client_secret:
// https://dev.twitch.tv/docs/authentication/getting-tokens-oauth/#pkce-enhanced-authorization-code-grant-flow
export const TWITCH_BOT_SCOPES = ["user:read:chat", "user:write:chat", "user:bot"] as const;
/** Additional grants requested only through the explicitly confirmed moderation connection. */
export const TWITCH_BOT_MODERATION_SCOPES = ["user:read:moderated_channels", "moderator:manage:warnings", "moderator:manage:chat_messages", "moderator:manage:banned_users"] as const;
export const TWITCH_BOT_OAUTH_CALLBACK_PATH = "/api/integrations/twitch/chatbot/callback";
export const TWITCH_BOT_EVENTSUB_CALLBACK_PATH = "/api/integrations/twitch/chatbot/webhook";
export const TWITCH_BOT_EVENTSUB_TYPE = "channel.chat.message";
export const TWITCH_BOT_EVENTSUB_VERSION = "1";
const TOKEN_URL = "https://id.twitch.tv/oauth2/token";
const VALIDATE_URL = "https://id.twitch.tv/oauth2/validate";
const SUBSCRIPTIONS_URL = "https://api.twitch.tv/helix/eventsub/subscriptions";
const REVOKE_URL = "https://id.twitch.tv/oauth2/revoke";
const USER_ID = /^\d{1,32}$/u;
const SUBSCRIPTION_ID = /^[a-zA-Z0-9-]{1,80}$/u;
const CREDENTIAL = /^[A-Za-z0-9_.~-]{1,2048}$/u;
const OPAQUE = /^[\x21-\x7e]{1,2048}$/u;
const STATE = /^[A-Za-z0-9_-]{43}$/u;
const LOGIN = /^[A-Za-z0-9_]{1,25}$/u;
const SCOPE = /^[a-z][a-z0-9_:.-]{1,100}$/u;
const SCOPE_TTL_MS = 60 * 60 * 1000;
const OAUTH_STATE_TTL_MS = 10 * 60 * 1000;
const REFRESH_LOCK_MS = 60 * 1000;
function utcTimestamp(value:string):number{return Date.parse(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/u.test(value)?value.replace(" ","T")+"Z":value);}

type BotEnv = Pick<Env, "DB" | "TWITCH_CLIENT_ID" | "TWITCH_CLIENT_SECRET" | "TWITCH_TOKEN_ENCRYPTION_KEY"> & {TWITCH_MANAGED_BOT_SCHEMA_READY?:string};
type AppEnv = Pick<Env, "TWITCH_CLIENT_ID" | "TWITCH_CLIENT_SECRET">;
type Identity = { userId: string; login: string; scopes: string[]; expiresAt: string };
type Token = { access: string; refresh: string; expiresAt: string };
type BotStatus = "connected" | "reauthorization_required" | "revocation_pending" | "revoked";
export type TwitchBotConnection = {
  id: string; siteId: string; broadcasterId: string; channelId: string; botUserId: string; botLogin: string;
  scopes: string[]; status: BotStatus; expiresAt: string; lastValidatedAt: string | null;
};
type BotRow = Omit<TwitchBotConnection, "channelId" | "scopes"> & {
  scopesJson: string; accessCiphertext: string; accessIv: string;
  refreshCiphertext: string; refreshIv: string;
};

function config(env: AppEnv) {
  if (!env.TWITCH_CLIENT_ID || !CREDENTIAL.test(env.TWITCH_CLIENT_ID) ||
      !env.TWITCH_CLIENT_SECRET || !CREDENTIAL.test(env.TWITCH_CLIENT_SECRET)) {
    throw new Error("TWITCH_BOT_NOT_CONFIGURED");
  }
  return { clientId: env.TWITCH_CLIENT_ID, clientSecret: env.TWITCH_CLIENT_SECRET };
}
function encryptionKey(env: BotEnv): string {
  if (!env.TWITCH_TOKEN_ENCRYPTION_KEY) throw new Error("TWITCH_BOT_NOT_CONFIGURED");
  return env.TWITCH_TOKEN_ENCRYPTION_KEY;
}
function randomState(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function keyFor(key: string, siteId: string, id: string, purpose: string) {
  // Domain-separate the bot, OAuth verifier, tenant, row, and credential type.
  return `${key}:chatbot-v1:${JSON.stringify([siteId, id, purpose])}`;
}
function checkedUrl(input: string, path: string): string {
  let url: URL;
  try { url = new URL(input); } catch { throw new Error("TWITCH_BOT_INVALID_CALLBACK"); }
  if (url.protocol !== "https:" || url.username || url.password || url.port || url.search || url.hash || url.pathname !== path) {
    throw new Error("TWITCH_BOT_INVALID_CALLBACK");
  }
  return url.toString();
}
function positiveExpiry(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value <= 0 || value > 365 * 24 * 60 * 60) {
    throw new Error("TWITCH_BOT_INVALID_PROVIDER_RESPONSE");
  }
  return value;
}
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("TWITCH_BOT_INVALID_PROVIDER_RESPONSE");
  return value as Record<string, unknown>;
}
async function json(response: Response): Promise<Record<string, unknown>> {
  let value: unknown;
  try { value = await response.json(); } catch { throw new Error("TWITCH_BOT_INVALID_PROVIDER_RESPONSE"); }
  return record(value);
}
async function providerFetch(url: string | URL, init: RequestInit): Promise<Response> {
  try { return await fetch(url.toString(), { ...init, redirect: "manual", signal: AbortSignal.timeout(4_000) }); }
  catch { throw new Error("TWITCH_BOT_PROVIDER_UNAVAILABLE"); }
}
function userTokenError(response: Response, fallback: string): never {
  if (response.status === 429) throw new Error("TWITCH_BOT_RATE_LIMITED");
  if (response.status >= 500 || response.status === 408) throw new Error("TWITCH_BOT_PROVIDER_UNAVAILABLE");
  throw new Error(fallback);
}
async function getUserToken(env: AppEnv, grant: Record<string, string>, failure: string): Promise<Token> {
  const { clientId, clientSecret } = config(env);
  const response = await providerFetch(TOKEN_URL, {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, ...grant })
  });
  if (!response.ok) userTokenError(response, failure);
  const row = await json(response);
  if (typeof row.access_token !== "string" || !OPAQUE.test(row.access_token) ||
      typeof row.refresh_token !== "string" || !OPAQUE.test(row.refresh_token) ||
      typeof row.token_type !== "string" || row.token_type.toLowerCase() !== "bearer") {
    throw new Error("TWITCH_BOT_INVALID_PROVIDER_RESPONSE");
  }
  return { access: row.access_token, refresh: row.refresh_token,
    expiresAt: new Date(Date.now() + positiveExpiry(row.expires_in) * 1000).toISOString() };
}
export function hasTwitchBotScopes(scopes: unknown): scopes is string[] {
  return Array.isArray(scopes) && scopes.length <= 256 && scopes.every(s => typeof s === "string" && SCOPE.test(s)) &&
    TWITCH_BOT_SCOPES.every(s => scopes.includes(s));
}
async function validateUserToken(env: AppEnv, access: string): Promise<Identity> {
  const response = await providerFetch(VALIDATE_URL, { method: "GET", headers: { Authorization: `OAuth ${access}` } });
  if (response.status === 401) throw new Error("TWITCH_BOT_ACCESS_TOKEN_INVALID");
  if (!response.ok) userTokenError(response, "TWITCH_BOT_VALIDATION_FAILED");
  const row = await json(response);
  if (row.client_id !== config(env).clientId || typeof row.user_id !== "string" || !USER_ID.test(row.user_id) ||
      typeof row.login !== "string" || !LOGIN.test(row.login)) throw new Error("TWITCH_BOT_IDENTITY_MISMATCH");
  if (!hasTwitchBotScopes(row.scopes)) throw new Error("TWITCH_BOT_SCOPE_REQUIRED");
  return { userId: row.user_id, login: row.login, scopes: [...new Set(row.scopes)].sort(),
    expiresAt: new Date(Date.now() + positiveExpiry(row.expires_in) * 1000).toISOString() };
}

type OAuthInput = { env: BotEnv; siteId: string; userId: string; redirectUri: string };
export async function createTwitchBotAuthorizationUrl({ env, siteId, userId, redirectUri, moderation = false }: OAuthInput & { moderation?: boolean }): Promise<string> {
  const { clientId } = config(env);
  const key = encryptionKey(env);
  const redirect = checkedUrl(redirectUri, TWITCH_BOT_OAUTH_CALLBACK_PATH);
  if (!siteId || !userId) throw new Error("TWITCH_BOT_INVALID_STATE");
  await assertPrivateTwitchBotAllowed(env,siteId);
  const fence=privateTwitchBotFence(env,siteId);
  const state = randomState(), verifier = randomState(), id = crypto.randomUUID();
  const [stateHash, challenge, sealed] = await Promise.all([
    hashTwitchOAuthState(state), hashTwitchOAuthState(verifier),
    encryptTwitchToken(keyFor(key, siteId, id, "verifier"), verifier)
  ]);
  const expiresAt = new Date(Date.now() + OAUTH_STATE_TTL_MS).toISOString();
  const inserted = await env.DB.batch([
    env.DB.prepare("DELETE FROM twitch_bot_oauth_states WHERE julianday(expires_at)<=julianday('now')"),
    env.DB.prepare("INSERT INTO twitch_bot_oauth_states (id,user_id,site_id,state_hash,redirect_uri,code_verifier_ciphertext,code_verifier_iv,expires_at) "+(fence.predicate?"SELECT ?,?,?,?,?,?,?,? WHERE "+fence.predicate:"VALUES (?,?,?,?,?,?,?,?)"))
      .bind(id, userId, siteId, stateHash, redirect, sealed.ciphertext, sealed.iv, expiresAt,...fence.bindings)
  ]);
  if(fence.predicate&&inserted[1].meta.changes!==1)throw Error("TWITCH_BOT_MANAGED_BINDING_EXISTS");
  const url = new URL("https://id.twitch.tv/oauth2/authorize");
  url.search = new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: redirect,
    scope: [...TWITCH_BOT_SCOPES, ...(moderation === true ? TWITCH_BOT_MODERATION_SCOPES : [])].join(" "), state, code_challenge: challenge, code_challenge_method: "S256", force_verify: "true" }).toString();
  return url.toString();
}

const READ_ROW = "SELECT id,site_id AS siteId,channel_id AS broadcasterId,bot_user_id AS botUserId,bot_login AS botLogin," +
  "scopes_json AS scopesJson,status,access_token_expires_at AS expiresAt,last_validated_at AS lastValidatedAt," +
  "access_token_ciphertext AS accessCiphertext,access_token_iv AS accessIv,refresh_token_ciphertext AS refreshCiphertext," +
  "refresh_token_iv AS refreshIv FROM bot_connections WHERE site_id=? LIMIT 1";
async function readRow(env: BotEnv, siteId: string): Promise<BotRow | null> {
  return env.DB.prepare(READ_ROW).bind(siteId).first<BotRow>();
}
function publicConnection(row: BotRow): TwitchBotConnection {
  let scopes: unknown;
  try { scopes = JSON.parse(row.scopesJson); } catch { scopes = []; }
  return { id: row.id, siteId: row.siteId, broadcasterId: row.broadcasterId, channelId: row.broadcasterId,
    botUserId: row.botUserId, botLogin: row.botLogin, scopes: Array.isArray(scopes) ? scopes.filter(s => typeof s === "string" && SCOPE.test(s)) : [],
    status: row.status, expiresAt: row.expiresAt, lastValidatedAt: row.lastValidatedAt };
}
export async function readTwitchBotConnection(env: BotEnv, siteId: string): Promise<TwitchBotConnection | null> {
  const row = await readRow(env, siteId);
  return row ? publicConnection(row) : null;
}

/** Callback identity is validated using Twitch's /validate, never token response or client payload. */
export async function exchangeTwitchBotAuthorizationCode(input: OAuthInput & {
  code: string; state: string; broadcasterId: string;
}): Promise<TwitchBotConnection> {
  const { env, siteId, userId, code, state, broadcasterId } = input;
  const key = encryptionKey(env);
  config(env);
  const redirect = checkedUrl(input.redirectUri, TWITCH_BOT_OAUTH_CALLBACK_PATH);
  if (!STATE.test(state) || !OPAQUE.test(code) || !USER_ID.test(broadcasterId)) throw new Error("TWITCH_BOT_INVALID_STATE");
  await assertPrivateTwitchBotAllowed(env,siteId);
  const fence=privateTwitchBotFence(env,siteId);
  const stateHash = await hashTwitchOAuthState(state);
  const pending = await env.DB.prepare("SELECT id,code_verifier_ciphertext AS ciphertext,code_verifier_iv AS iv FROM twitch_bot_oauth_states " +
    "WHERE state_hash=? AND user_id=? AND site_id=? AND redirect_uri=? AND used_at IS NULL AND julianday(expires_at)>julianday('now') LIMIT 1")
    .bind(stateHash, userId, siteId, redirect).first<{ id: string; ciphertext: string; iv: string }>();
  if (!pending) throw new Error("TWITCH_BOT_INVALID_STATE");
  const claimed = await env.DB.prepare("UPDATE twitch_bot_oauth_states SET used_at=CURRENT_TIMESTAMP,code_verifier_ciphertext='',code_verifier_iv='' WHERE id=? AND user_id=? AND site_id=? AND redirect_uri=? " +
    "AND used_at IS NULL AND julianday(expires_at)>julianday('now')"+(fence.predicate?" AND "+fence.predicate:"")).bind(pending.id, userId, siteId, redirect,...fence.bindings).run();
  if (claimed.meta.changes !== 1) throw new Error("TWITCH_BOT_INVALID_STATE");
  const verifier = await decryptTwitchToken(keyFor(key, siteId, pending.id, "verifier"), pending.ciphertext, pending.iv);
  if (!STATE.test(verifier)) throw new Error("TWITCH_BOT_INVALID_STATE");
  const token = await getUserToken(env, { grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: redirect }, "TWITCH_BOT_TOKEN_EXCHANGE_FAILED");
  const identity = await validateUserToken(env, token.access);
  if (identity.userId === broadcasterId) throw new Error("TWITCH_BOT_DISTINCT_ACCOUNT_REQUIRED");
  const id = crypto.randomUUID();
  const [access, refresh] = await Promise.all([
    encryptTwitchToken(keyFor(key, siteId, id, "access"), token.access),
    encryptTwitchToken(keyFor(key, siteId, id, "refresh"), token.refresh)
  ]);
  const expiry = new Date(Math.min(Date.parse(token.expiresAt), Date.parse(identity.expiresAt))).toISOString();
  const saved = await env.DB.prepare("INSERT INTO bot_connections " +
    "(id,site_id,connected_by_user_id,channel_id,bot_user_id,bot_login,access_token_ciphertext,access_token_iv,refresh_token_ciphertext,refresh_token_iv," +
    "scopes_json,access_token_expires_at,status,last_validated_at,updated_at,refresh_lock_token,refresh_lock_until) " +
    (fence.predicate?"SELECT ?,?,?,?,?,?,?,?,?,?,?,?,'connected',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,NULL,NULL WHERE "+fence.predicate+" ":"VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'connected',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP,NULL,NULL) ") +
    "ON CONFLICT(site_id) DO UPDATE SET id=excluded.id,connected_by_user_id=excluded.connected_by_user_id,channel_id=excluded.channel_id," +
    "bot_user_id=excluded.bot_user_id,bot_login=excluded.bot_login,access_token_ciphertext=excluded.access_token_ciphertext,access_token_iv=excluded.access_token_iv," +
    "refresh_token_ciphertext=excluded.refresh_token_ciphertext,refresh_token_iv=excluded.refresh_token_iv,scopes_json=excluded.scopes_json," +
    "access_token_expires_at=excluded.access_token_expires_at,status='connected',last_validated_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP,refresh_lock_token=NULL,refresh_lock_until=NULL " +
    "WHERE bot_connections.status IN ('revoked','reauthorization_required') AND (bot_connections.refresh_lock_until IS NULL OR julianday(bot_connections.refresh_lock_until)<=julianday('now'))")
    .bind(id, siteId, userId, broadcasterId, identity.userId, identity.login, access.ciphertext, access.iv,
      refresh.ciphertext, refresh.iv, JSON.stringify(identity.scopes), expiry,...fence.bindings).run();
  if (saved.meta.changes !== 1) { await assertPrivateTwitchBotAllowed(env,siteId); throw new Error("TWITCH_BOT_ALREADY_CONNECTED"); }
  // Never return the access token, refresh token, encryption material or state.
  return { id, siteId, channelId: broadcasterId, broadcasterId, botUserId: identity.userId, botLogin: identity.login,
    scopes: identity.scopes, status: "connected", expiresAt: expiry, lastValidatedAt: new Date().toISOString() };
}

async function lockRow(env: BotEnv, row: BotRow): Promise<string> {
  const lockToken = crypto.randomUUID();
  const locked = await env.DB.prepare("UPDATE bot_connections SET refresh_lock_token=?,refresh_lock_until=? WHERE id=? AND site_id=? " +
    "AND status=? AND access_token_ciphertext=? AND refresh_token_ciphertext=? AND (refresh_lock_until IS NULL OR julianday(refresh_lock_until)<=julianday('now'))")
    .bind(lockToken, new Date(Date.now() + REFRESH_LOCK_MS).toISOString(), row.id, row.siteId, row.status, row.accessCiphertext, row.refreshCiphertext).run();
  if (locked.meta.changes !== 1) throw new Error("TWITCH_BOT_CONNECTION_BUSY");
  return lockToken;
}
async function releaseLock(env: BotEnv, row: BotRow, lockToken: string): Promise<void> {
  await env.DB.prepare("UPDATE bot_connections SET refresh_lock_token=NULL,refresh_lock_until=NULL WHERE id=? AND site_id=? AND refresh_lock_token=?")
    .bind(row.id, row.siteId, lockToken).run();
}
function errorCode(cause: unknown): string { return cause instanceof Error ? cause.message : ""; }
const PERMANENT_ERRORS = new Set(["TWITCH_BOT_SCOPE_REQUIRED", "TWITCH_BOT_IDENTITY_MISMATCH", "TWITCH_BOT_REFRESH_FAILED", "TWITCH_BOT_ACCESS_TOKEN_INVALID"]);

/** Call before enabling or sending; no permissive stale-token fallback for writes. */
export async function ensureValidTwitchBotConnection(env: BotEnv, siteId: string, force = false): Promise<TwitchBotConnection> {
  const row = await readRow(env, siteId);
  if (!row || row.status !== "connected") throw new Error("TWITCH_BOT_REAUTHORIZATION_REQUIRED");
  const safe = publicConnection(row), now = Date.now();
  if (!force && hasTwitchBotScopes(safe.scopes) && Date.parse(row.expiresAt) > now + 60_000 &&
      row.lastValidatedAt && utcTimestamp(row.lastValidatedAt) > now - SCOPE_TTL_MS) return safe;
  const key = encryptionKey(env), lock = await lockRow(env, row);
  try {
    let identity: Identity | undefined, refreshed: Token | undefined;
    if (Date.parse(row.expiresAt) > now + 60_000) {
      const access = await decryptTwitchToken(keyFor(key, row.siteId, row.id, "access"), row.accessCiphertext, row.accessIv);
      try { identity = await validateUserToken(env, access); }
      catch (cause) { if (errorCode(cause) !== "TWITCH_BOT_ACCESS_TOKEN_INVALID") throw cause; }
    }
    if (!identity) {
      const refresh = await decryptTwitchToken(keyFor(key, row.siteId, row.id, "refresh"), row.refreshCiphertext, row.refreshIv);
      refreshed = await getUserToken(env, { grant_type: "refresh_token", refresh_token: refresh }, "TWITCH_BOT_REFRESH_FAILED");
      identity = await validateUserToken(env, refreshed.access);
    }
    if (identity.userId !== row.botUserId || identity.userId === row.broadcasterId) throw new Error("TWITCH_BOT_IDENTITY_MISMATCH");
    const expiry = refreshed ? new Date(Math.min(Date.parse(refreshed.expiresAt), Date.parse(identity.expiresAt))).toISOString() : identity.expiresAt;
    const access = refreshed ? await encryptTwitchToken(keyFor(key, siteId, row.id, "access"), refreshed.access) : { ciphertext: row.accessCiphertext, iv: row.accessIv };
    const refresh = refreshed ? await encryptTwitchToken(keyFor(key, siteId, row.id, "refresh"), refreshed.refresh) : { ciphertext: row.refreshCiphertext, iv: row.refreshIv };
    const updated = await env.DB.prepare("UPDATE bot_connections SET bot_login=?,scopes_json=?,access_token_expires_at=?,access_token_ciphertext=?,access_token_iv=?," +
      "refresh_token_ciphertext=?,refresh_token_iv=?,last_validated_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP WHERE id=? AND site_id=? AND status='connected' AND refresh_lock_token=?")
      .bind(identity.login, JSON.stringify(identity.scopes), expiry, access.ciphertext, access.iv, refresh.ciphertext, refresh.iv, row.id, siteId, lock).run();
    if (updated.meta.changes !== 1) throw new Error("TWITCH_BOT_CONNECTION_BUSY");
    return { ...safe, botLogin: identity.login, scopes: identity.scopes, expiresAt: expiry, lastValidatedAt: new Date().toISOString() };
  } catch (cause) {
    if (PERMANENT_ERRORS.has(errorCode(cause))) {
      await env.DB.batch([
        env.DB.prepare("UPDATE bot_connections SET status='reauthorization_required',updated_at=CURRENT_TIMESTAMP WHERE id=? AND site_id=? AND status='connected' AND refresh_lock_token=?")
          .bind(row.id, siteId, lock),
        env.DB.prepare("UPDATE chatbot_configs SET paused=1,updated_at=? WHERE site_id=? AND EXISTS (SELECT 1 FROM bot_connections WHERE site_id=? AND id=? AND status='reauthorization_required' AND refresh_lock_token=?)")
          .bind(Date.now(), siteId, siteId, row.id, lock)
      ]);
      throw new Error("TWITCH_BOT_REAUTHORIZATION_REQUIRED");
    }
    throw cause;
  } finally { await releaseLock(env, row, lock); }
}

/** Server-only access for one narrow moderator action; no token is exposed by admin routes.
 * Force provider validation before every write and read the matching encrypted row again. */
export async function getTwitchBotModerationToken(env: BotEnv, siteId: string, exactScope: string): Promise<{connection:TwitchBotConnection;accessToken:string}> {
  if (!TWITCH_BOT_MODERATION_SCOPES.some(s=>s===exactScope)) throw new Error("TWITCH_BOT_SCOPE_REQUIRED");
  const connection=await ensureValidTwitchBotConnection(env,siteId,true);
  if(!connection.scopes.includes(exactScope)||!connection.scopes.includes("user:read:moderated_channels"))throw new Error("TWITCH_BOT_MODERATION_SCOPE_REQUIRED");
  const row=await readRow(env,siteId);
  if(!row||row.status!=="connected"||row.id!==connection.id||row.botUserId!==connection.botUserId||row.broadcasterId!==connection.broadcasterId||Date.parse(row.expiresAt)<=Date.now()+60_000)throw new Error("TWITCH_BOT_CONNECTION_BUSY");
  const fresh=publicConnection(row);
  if(!hasTwitchBotScopes(fresh.scopes)||!fresh.scopes.includes(exactScope)||!fresh.scopes.includes("user:read:moderated_channels"))throw new Error("TWITCH_BOT_MODERATION_SCOPE_REQUIRED");
  const accessToken=await decryptTwitchToken(keyFor(encryptionKey(env),siteId,row.id,"access"),row.accessCiphertext,row.accessIv);
  if(!OPAQUE.test(accessToken))throw new Error("TWITCH_BOT_INVALID_PROVIDER_RESPONSE");
  return {connection:fresh,accessToken};
}

/** Scheduled maintenance: validate oldest eligible connections first. Bounded to ten
 * per invocation (each can consume several subrequests); no credentials in result.
 * Run at least every 30 minutes and monitor `remaining` before growing beyond this budget.
 * The 30-minute threshold plus a 30-minute schedule keeps the idle-session validation
 * within Twitch's requested hourly bound in a healthy, non-overloaded deployment. */
export async function validateDueTwitchBotConnections(env: BotEnv): Promise<{ attempted: number; success: number; failed: number; remaining: boolean }> {
  const cutoff = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  const { results } = await env.DB.prepare("SELECT site_id FROM bot_connections WHERE status='connected' " +
    "AND (last_validated_at IS NULL OR julianday(last_validated_at)<=julianday(?)) " +
    "ORDER BY last_validated_at,site_id LIMIT 11").bind(cutoff).all<{ site_id: string }>();
  const due = results.slice(0, 10);
  const settled = await Promise.allSettled(due.map(row => ensureValidTwitchBotConnection(env, row.site_id, true)));
  const success = settled.filter(result => result.status === "fulfilled").length;
  return { attempted: due.length, success, failed: due.length - success, remaining: results.length > due.length };
}

/** Caller must stop delivery and remove only this tenant's owned subscriptions first. */
export async function revokeTwitchBotConnection(env: BotEnv, siteId: string): Promise<void> {
  const row = await readRow(env, siteId);
  if (!row || row.status === "revoked") return;
  const key = encryptionKey(env), { clientId } = config(env), lock = await lockRow(env, row);
  try {
    const pending = await env.DB.prepare("UPDATE bot_connections SET status='revocation_pending',updated_at=CURRENT_TIMESTAMP WHERE id=? AND site_id=? AND refresh_lock_token=?")
      .bind(row.id, siteId, lock).run();
    if (pending.meta.changes !== 1) throw new Error("TWITCH_BOT_CONNECTION_BUSY");
    const access = await decryptTwitchToken(keyFor(key, siteId, row.id, "access"), row.accessCiphertext, row.accessIv);
    const response = await providerFetch(REVOKE_URL, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: clientId, token: access }) });
    if (!response.ok && response.status !== 400) userTokenError(response, "TWITCH_BOT_REVOKE_FAILED");
    const finalized = await env.DB.prepare("UPDATE bot_connections SET status='revoked',access_token_ciphertext='',access_token_iv='',refresh_token_ciphertext='',refresh_token_iv=''," +
      "scopes_json='[]',updated_at=CURRENT_TIMESTAMP WHERE id=? AND site_id=? AND status='revocation_pending' AND refresh_lock_token=?").bind(row.id, siteId, lock).run();
    if (finalized.meta.changes !== 1) throw new Error("TWITCH_BOT_CONNECTION_BUSY");
  } finally { await releaseLock(env, row, lock); }
}

// Chat is an app-token EventSub webhook; Twitch itself checks the user:bot/user:read:chat grant
// and either broadcaster channel:bot or moderator status. Do not silently add channel:bot to broadcaster OAuth.
// https://dev.twitch.tv/docs/eventsub/reference/chat/#channel-chat-message
export type TwitchBotChatSubscription = { id: string; status: string; type: typeof TWITCH_BOT_EVENTSUB_TYPE; version: typeof TWITCH_BOT_EVENTSUB_VERSION;
  condition: { broadcaster_user_id: string; user_id: string } };
type SubscriptionInput = { env: AppEnv; broadcasterId: string; botUserId: string; callback: string };
function subscriptionCallback(input: SubscriptionInput): string {
  if (!USER_ID.test(input.broadcasterId) || !USER_ID.test(input.botUserId) || input.botUserId === input.broadcasterId) {
    throw new Error("TWITCH_BOT_INVALID_SUBSCRIPTION");
  }
  return checkedUrl(input.callback, TWITCH_BOT_EVENTSUB_CALLBACK_PATH);
}
const appTokens = new Map<string, { token: string; expiresAt: number }>();
const appTokenFlights = new Map<string, Promise<string>>();
async function appToken(env: AppEnv): Promise<string> {
  const { clientId, clientSecret } = config(env);
  const cacheKey = await hashTwitchOAuthState(`${clientId}:${clientSecret}`);
  const existing = appTokens.get(cacheKey);
  if (existing && existing.expiresAt > Date.now()) return existing.token;
  const pending = appTokenFlights.get(cacheKey);
  if (pending) return pending;
  const flight = (async () => {
    const response = await providerFetch(TOKEN_URL, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, grant_type: "client_credentials" }) });
    if (!response.ok) userTokenError(response, "TWITCH_BOT_APP_TOKEN_FAILED");
    const row = await json(response);
    if (typeof row.access_token !== "string" || !OPAQUE.test(row.access_token) || typeof row.token_type !== "string" || row.token_type.toLowerCase() !== "bearer") {
      throw new Error("TWITCH_BOT_INVALID_PROVIDER_RESPONSE");
    }
    const expiresAt = Date.now() + Math.max(0, Math.min(3_600_000, positiveExpiry(row.expires_in) * 1000 - 60_000));
    appTokens.set(cacheKey, { token: row.access_token, expiresAt });
    return row.access_token;
  })();
  appTokenFlights.set(cacheKey, flight);
  try { return await flight; } finally { appTokenFlights.delete(cacheKey); }
}
/** Server-side Helix caller only: never serialize this credential to an admin response. */
export async function getTwitchBotAppToken(env: AppEnv): Promise<string> { return appToken(env); }
async function subscriptionRequest(env: AppEnv, url: URL, init: RequestInit, beforeProviderRequest?:()=>Promise<boolean>): Promise<Response> {
  const { clientId, clientSecret } = config(env);
  const headers = { ...init.headers, "Client-Id": clientId, Authorization: `Bearer ${await appToken(env)}` };
  if(beforeProviderRequest&&!await beforeProviderRequest())throw new Error("TWITCH_BOT_EVENTSUB_AUTHORIZATION_CHANGED");
  const response = await providerFetch(url, { ...init, headers });
  if (response.status === 401) {
    appTokens.delete(await hashTwitchOAuthState(`${clientId}:${clientSecret}`));
    throw new Error("TWITCH_BOT_EVENTSUB_AUTHORIZATION_FAILED");
  }
  if (response.status === 403) throw new Error("TWITCH_BOT_CHANNEL_AUTHORIZATION_REQUIRED");
  if (response.status === 429) throw new Error("TWITCH_BOT_RATE_LIMITED");
  return response;
}
function normalizeSubscription(value: unknown, input: SubscriptionInput, callback: string): TwitchBotChatSubscription {
  const row = record(value), condition = record(row.condition), transport = record(row.transport);
  if (typeof row.id !== "string" || !SUBSCRIPTION_ID.test(row.id) || typeof row.status !== "string" || !/^[a-z_]{1,64}$/u.test(row.status) ||
      row.type !== TWITCH_BOT_EVENTSUB_TYPE || row.version !== TWITCH_BOT_EVENTSUB_VERSION ||
      condition.broadcaster_user_id !== input.broadcasterId || condition.user_id !== input.botUserId || Object.keys(condition).length !== 2 ||
      transport.method !== "webhook" || transport.callback !== callback) throw new Error("TWITCH_BOT_SUBSCRIPTION_MISMATCH");
  return { id: row.id, status: row.status, type: TWITCH_BOT_EVENTSUB_TYPE, version: TWITCH_BOT_EVENTSUB_VERSION,
    condition: { broadcaster_user_id: input.broadcasterId, user_id: input.botUserId } };
}
export async function createTwitchBotChatSubscription(input: SubscriptionInput & { secret: string; beforeProviderRequest?:()=>Promise<boolean> }): Promise<TwitchBotChatSubscription> {
  const callback = subscriptionCallback(input);
  if (!/^[\x21-\x7e]{10,100}$/u.test(input.secret)) throw new Error("TWITCH_BOT_INVALID_SUBSCRIPTION");
  const response = await subscriptionRequest(input.env, new URL(SUBSCRIPTIONS_URL), { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: TWITCH_BOT_EVENTSUB_TYPE, version: TWITCH_BOT_EVENTSUB_VERSION,
      condition: { broadcaster_user_id: input.broadcasterId, user_id: input.botUserId }, transport: { method: "webhook", callback, secret: input.secret } }) },input.beforeProviderRequest);
  if (response.status === 409) throw new Error("TWITCH_BOT_SUBSCRIPTION_ALREADY_EXISTS");
  if (response.status !== 202) throw new Error("TWITCH_BOT_EVENTSUB_CREATE_FAILED");
  const body = await json(response);
  if (!Array.isArray(body.data) || body.data.length !== 1) throw new Error("TWITCH_BOT_INVALID_PROVIDER_RESPONSE");
  const subscription = normalizeSubscription(body.data[0], input, callback);
  if (subscription.status !== "webhook_callback_verification_pending" && subscription.status !== "enabled") throw new Error("TWITCH_BOT_INVALID_PROVIDER_RESPONSE");
  return subscription;
}

/** Exact provider-ID lookup verifies ownership and both identity conditions, not just broadcaster ID. */
export async function readTwitchBotChatSubscription(input: SubscriptionInput & { subscriptionId: string; beforeProviderRequest?:()=>Promise<boolean> }): Promise<TwitchBotChatSubscription | null> {
  const callback = subscriptionCallback(input);
  if (!SUBSCRIPTION_ID.test(input.subscriptionId)) throw new Error("TWITCH_BOT_INVALID_SUBSCRIPTION");
  const url = new URL(SUBSCRIPTIONS_URL); url.searchParams.set("subscription_id", input.subscriptionId);
  const response = await subscriptionRequest(input.env, url, { method: "GET" },input.beforeProviderRequest);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("TWITCH_BOT_EVENTSUB_READ_FAILED");
  const body = await json(response);
  if (!Array.isArray(body.data) || body.data.length > 1) throw new Error("TWITCH_BOT_INVALID_PROVIDER_RESPONSE");
  if (!body.data.length) return null;
  const subscription = normalizeSubscription(body.data[0], input, callback);
  if (subscription.id !== input.subscriptionId) throw new Error("TWITCH_BOT_SUBSCRIPTION_MISMATCH");
  return subscription;
}
export async function deleteTwitchBotChatSubscription(input: SubscriptionInput & { subscriptionId: string }): Promise<void> {
  const target = await readTwitchBotChatSubscription(input);
  if (!target) return;
  const url = new URL(SUBSCRIPTIONS_URL); url.searchParams.set("id", target.id);
  const response = await subscriptionRequest(input.env, url, { method: "DELETE" });
  if (response.status !== 204 && response.status !== 404) throw new Error("TWITCH_BOT_EVENTSUB_DELETE_FAILED");
}
