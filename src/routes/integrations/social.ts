import { TWITCH_PERMISSION_CATALOG_VERSION, TWITCH_PERMISSION_GROUPS, TWITCH_PERMISSION_PRESETS } from "../../core/twitch-permission-catalog.ts";
import { TWITCH_EXTRA_REQUESTED_SCOPES } from "../../core/twitch-extra-scopes.ts";
import { auditStatement } from "../../core/audit.ts";
import { requireSiteAdminAccess } from "../../core/auth/schedule-editor-access.ts";
import { DEFAULT_SITE_ID } from "../../core/site-context.ts";
import { managedLifecycleActor, managedLifecycleActorFence } from "../../core/twitch-managed-bot-admin-authorization.ts";
import { decryptTwitchToken } from "../../core/twitch-crypto.ts";
import { completeSocialAuthorization, createSocialAuthorizationUrl, getSocialIntegrationsOverview, getSocialProviderConfig, getSocialProviderConnection, getValidSocialProviderAccessToken, isSocialProvider, revokeSocialProviderConnection } from "../../core/social-integrations.ts";
import { getOwnedTwitchConnection, assertTwitchConnectionOwnership } from "../../core/twitch-site-ownership.ts";
import { getTwitchConnection, getValidTwitchAccessToken, revokeTwitchConnection, finalizePendingTwitchDisconnect } from "../../core/twitch-oauth.ts";
import { readTwitchBroadcastInfo, searchTwitchCategories, TWITCH_BROADCAST_MANAGE_SCOPE, updateTwitchBroadcast, normalizeTwitchBroadcastUpdate, createTwitchStreamMarker, normalizeTwitchStreamMarkerInput } from "../../core/twitch-broadcast.ts";
import { createTwitchClip, createTwitchVodClip, normalizeTwitchClipInput, normalizeTwitchVodClipInput, TWITCH_CLIP_EDIT_SCOPE, TWITCH_CLIP_FROM_VOD_SCOPE } from "../../core/twitch-clips.ts";
import { TWITCH_FOLLOWER_READ_SCOPE, TWITCH_GOALS_READ_SCOPE, TWITCH_SUBSCRIPTION_READ_SCOPE, twitchInsightsReader } from "../../core/twitch-insights.ts";
import { createTwitchScheduleSegment, deleteTwitchScheduleSegment, isValidTwitchScheduleSegmentId, normalizeTwitchScheduleCreate, normalizeTwitchScheduleUpdate, normalizeTwitchScheduleVacation, readTwitchChannelSchedule, TWITCH_SCHEDULE_MANAGE_SCOPE, updateTwitchScheduleSegment, updateTwitchScheduleVacation } from "../../core/twitch-channel-schedule.ts";
import { createTwitchPoll, endTwitchPoll, normalizeTwitchPollCreate, normalizeTwitchPollEnd, readTwitchPolls, TWITCH_POLL_MANAGE_SCOPE, TWITCH_POLL_READ_SCOPE } from "../../core/twitch-polls.ts";
import { createTwitchPrediction, endTwitchPrediction, normalizeTwitchPredictionCreate, normalizeTwitchPredictionEnd, readTwitchPredictions, TWITCH_PREDICTION_MANAGE_SCOPE, TWITCH_PREDICTION_READ_SCOPE } from "../../core/twitch-predictions.ts";
import { createTwitchCustomReward, deleteTwitchCustomReward, normalizeTwitchRewardSettings, normalizeTwitchRedemptionStatus, normalizeTwitchRedemptionIds, readTwitchChannelPoints, readTwitchRewardRedemptions, updateTwitchCustomReward, updateTwitchRedemptionStatus, updateTwitchRedemptionsBulk, TWITCH_REDEMPTIONS_MANAGE_SCOPE, TWITCH_REDEMPTIONS_READ_SCOPE } from "../../core/twitch-channel-points.ts";
import { normalizeTwitchChatSettingsUpdate, readTwitchChatSettings, updateTwitchChatSettings, TWITCH_CHAT_SETTINGS_MANAGE_SCOPE, TWITCH_CHAT_SETTINGS_READ_SCOPE } from "../../core/twitch-chat-settings.ts";
import { normalizeTwitchChattersCursor, readTwitchChatters, TWITCH_CHATTERS_READ_SCOPE } from "../../core/twitch-chatters.ts";
import { normalizeTwitchChatMessage, sendTwitchChatMessage, TWITCH_CHAT_PIN_SCOPE, TWITCH_CHAT_WRITE_SCOPE } from "../../core/twitch-chat-message.ts";
import { normalizeTwitchChatAnnouncement, sendTwitchChatAnnouncement, TWITCH_CHAT_ANNOUNCEMENT_SCOPE } from "../../core/twitch-chat-announcement.ts";
import { normalizeTwitchCommercialInput, startTwitchCommercial, TWITCH_COMMERCIAL_SCOPE } from "../../core/twitch-commercial.ts";
import { readTwitchAdSchedule, snoozeTwitchNextAd, TWITCH_AD_SCHEDULE_READ_SCOPE, TWITCH_AD_SNOOZE_SCOPE } from "../../core/twitch-ads.ts";
import { banTwitchUser, normalizeTwitchBanInput, normalizeTwitchModerationCursor, normalizeTwitchModerationUserIds, readTwitchBans, TWITCH_MODERATION_MANAGE_BANS_SCOPE, TWITCH_MODERATION_READ_SCOPE, unbanTwitchUser } from "../../core/twitch-moderation.ts";
import { normalizeTwitchAutoModUpdate, normalizeTwitchWarning, readTwitchAutoModSettings, readTwitchShieldMode, TWITCH_AUTOMOD_MANAGE_SCOPE, TWITCH_AUTOMOD_READ_SCOPE, TWITCH_SHIELD_MANAGE_SCOPE, TWITCH_SHIELD_READ_SCOPE, TWITCH_WARNINGS_MANAGE_SCOPE, updateTwitchAutoModSettings, updateTwitchShieldMode, warnTwitchUser } from "../../core/twitch-moderation-controls.ts";
import { mutateTwitchChannelRole, normalizeTwitchChannelRoleCursor, normalizeTwitchChannelRoleMutation, readTwitchChannelRoles, TWITCH_MODERATOR_MANAGE_SCOPE, TWITCH_MODERATOR_READ_SCOPE, TWITCH_VIP_MANAGE_SCOPE, TWITCH_VIP_READ_SCOPE } from "../../core/twitch-channel-roles.ts";
import { addTwitchBlockedTerm, normalizeTwitchBlockedTerm, normalizeTwitchBlockedTermId, normalizeTwitchBlockedTermsCursor, readTwitchBlockedTerms, removeTwitchBlockedTerm, TWITCH_BLOCKED_TERMS_MANAGE_SCOPE, TWITCH_BLOCKED_TERMS_READ_SCOPE } from "../../core/twitch-moderation-blocked-terms.ts";
import { normalizeTwitchUnbanRequestCursor, normalizeTwitchUnbanRequestId, normalizeTwitchUnbanResolution, normalizeTwitchUnbanResolutionText, readTwitchUnbanRequests, resolveTwitchUnbanRequest, TWITCH_UNBAN_REQUESTS_MANAGE_SCOPE, TWITCH_UNBAN_REQUESTS_READ_SCOPE, TWITCH_UNBAN_REQUEST_STATUSES } from "../../core/twitch-unban-requests.ts";
import { createTwitchEventSubSubscription, deleteTwitchEventSubSubscription, normalizeTwitchEventSubType, readTwitchEventSubSubscriptions, TWITCH_EVENTSUB_CALLBACK_PATH, TWITCH_EVENTSUB_LIVE_STATUSES, TWITCH_EVENTSUB_TYPES, TWITCH_EVENTSUB_VERSIONS } from "../../core/twitch-eventsub.ts";
import { fencedTwitchRead, twitchExtraRoute, TWITCH_EXTRA_ROUTES, type TwitchExtraRoute } from "./twitch-extra.ts";
import { error, ok } from "../../core/response.ts";
import type { Env } from "../../types/env.ts";

type Provider = "twitch" | "youtube" | "tiktok";
type OptionalScopeAccess = { status: "permission_required" } | { status: "unavailable" } | { status: "available"; accessToken: string };
const PROVIDERS: Provider[] = ["twitch", "youtube", "tiktok"];
const isProvider = (value: string): value is Provider => PROVIDERS.includes(value as Provider);
const sameOrigin = (request: Request): boolean => request.headers.get("origin") === new URL(request.url).origin;

async function readBoundedJson(request: Request): Promise<{ ok: true; value: unknown } | { ok: false; status: 400 | 413 }> {
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(declaredLength) && declaredLength > 4096) return { ok: false, status: 413 };
  if (!request.body) return { ok: false, status: 400 };
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 4096) { await reader.cancel(); return { ok: false, status: 413 }; }
      chunks.push(value);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    return { ok: true, value: JSON.parse(new TextDecoder().decode(bytes)) };
  } catch {
    return { ok: false, status: 400 };
  } finally {
    reader.releaseLock();
  }
}

function callbackRedirect(request: Request, provider: Provider, result: "connected" | "denied" | "invalid" | "scope" | "error"): Response {
  const target = new URL("/admin/integrations", request.url);
  target.searchParams.set("provider", provider);
  target.searchParams.set("status", result);
  return new Response(null, { status: 303, headers: { Location: target.toString(), "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}

/** siteId is the server-resolved request site, never a request parameter. */
async function authorize(request: Request, env: Env, siteId: string) {
  const user = await requireSiteAdminAccess(request, env, siteId);
  return user instanceof Response ? user : { user, siteId };
}

// Legacy first-site forms already confirm in their existing workflows. Every
// newly exposed secondary mutation requires a bounded explicit confirmation
// and the channel shown on that page. It is a stale-page guard, never a target.
function confirmedNativeWrite(request:Request,siteId:string,value:unknown):{body:Record<string,unknown>;expectedBroadcasterId?:string}|Response{
  if(!sameOrigin(request)||![null,"same-origin","none"].includes(request.headers.get("Sec-Fetch-Site")))return error("CSRF_ORIGIN_INVALID",403);
  const secondary=siteId!==DEFAULT_SITE_ID;
  if(secondary&&(new URL(request.url).protocol!=="https:"||new URL(request.url).search||
    !/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type")??"")))return error("TWITCH_WRITE_INVALID_REQUEST",400);
  if(!value||typeof value!=="object"||Array.isArray(value))return error("TWITCH_WRITE_INVALID_REQUEST",400);
  const {confirmed,expectedBroadcasterId,...body}=value as Record<string,unknown>;
  if((secondary||confirmed!==undefined)&&confirmed!==true)return error("TWITCH_WRITE_CONFIRMATION_REQUIRED",400);
  if((secondary||expectedBroadcasterId!==undefined)&&(typeof expectedBroadcasterId!=="string"||!/^\d{1,32}$/u.test(expectedBroadcasterId)))return error("TWITCH_WRITE_INVALID_REQUEST",400);
  return {body,...(typeof expectedBroadcasterId==="string"?{expectedBroadcasterId}:{})};
}

class NativeTwitchWriteDenied extends Error {
  readonly response:Response;
  constructor(response:Response){super("TWITCH_NATIVE_WRITE_DENIED");this.response=response;}
}
function denyNativeWrite(code:string,status:number):never{throw new NativeTwitchWriteDenied(error(code,status));}
type NativeWriteConnection=NonNullable<Awaited<ReturnType<typeof getTwitchConnection>>>;
type NativeWriteEpoch={sessionValid:number;grantValid:number;id:string;broadcasterId:string;status:string;scopesJson:string;accessCiphertext:string;accessIv:string;refreshCiphertext:string;refreshIv:string;expiresAt:string;refreshLock:string|null;};
function exactScopeSet(value:string):string|null {
  try{const parsed:unknown=JSON.parse(value);return Array.isArray(parsed)&&parsed.every(x=>typeof x==="string")?JSON.stringify([...new Set(parsed)].sort()):null;}catch{return null;}
}
function matchExpectedNativeChannel(connection:NativeWriteConnection,expectedBroadcasterId?:string):void {
  if(expectedBroadcasterId!==undefined&&connection.broadcasterId!==expectedBroadcasterId)denyNativeWrite("TWITCH_CONNECTION_CHANGED",409);
}

/** Exact initiating session, active local admin grant, channel, token bytes
 * and scopes. Capture after validation, including a possible legitimate
 * refresh, but never silently substitute a newly rotated credential. Audit
 * only the bounded intent immediately before each provider effect. A revoked
 * grant during the audit or provider schedule pre-read therefore cannot write. */
async function nativeTwitchWriteGuard(request:Request,env:Env,access:{siteId:string;user:{id:string}},
  connection:NativeWriteConnection,accessToken:string,scope:string,scopeCode:string){
  const originalScopes=exactScopeSet(connection.scopesJson),{siteId,user}=access;
  const actor=await managedLifecycleActor(request,env,siteId,user.id);
  if(!actor)denyNativeWrite("UNAUTHORIZED",401);
  const membership=env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled";
  if(!membership&&siteId!==DEFAULT_SITE_ID)denyNativeWrite("SITE_ACCESS_DENIED",403);
  const readEpoch=async():Promise<NativeWriteEpoch>=>{
    const now=Date.now(),expiresAfter=new Date(now).toISOString();
    const grant=membership?managedLifecycleActorFence(siteId,actor,now):{
      sql:`EXISTS(SELECT 1 FROM sessions sess JOIN users u ON u.id=sess.user_id AND u.is_active=1 AND u.role='admin'
         JOIN sites s ON s.id=? AND s.status='active' WHERE sess.token_hash=? AND sess.user_id=? AND sess.expires_at>?)`,
      values:[siteId,actor.sessionHash,actor.userId,expiresAfter]
    };
    // One SQLite snapshot proves the exact initiating browser session, active
    // site and local admin role, and current encrypted credential epoch. A
    // separate role read followed by a connection read races logout/demotion.
    // The singleton LEFT JOIN preserves denial classification if the connection
    // has disappeared; there is never another awaited auth query on success.
    let current:NativeWriteEpoch|null;
    try{
      current=await env.DB.prepare(
        `SELECT c.id,c.broadcaster_id AS broadcasterId,c.status,c.scopes_json AS scopesJson,
          c.access_token_ciphertext AS accessCiphertext,c.access_token_iv AS accessIv,c.refresh_token_ciphertext AS refreshCiphertext,
          c.refresh_token_iv AS refreshIv,c.access_token_expires_at AS expiresAt,c.refresh_lock_token AS refreshLock,
          EXISTS(SELECT 1 FROM sessions sess JOIN users u ON u.id=sess.user_id AND u.is_active=1
            WHERE sess.token_hash=? AND sess.user_id=? AND sess.expires_at>?) AS sessionValid,
          (${grant.sql}) AS grantValid
          FROM (SELECT 1) AS snapshot LEFT JOIN site_twitch_connections c ON c.id=? AND c.site_id=? LIMIT 1`
      ).bind(actor.sessionHash,actor.userId,expiresAfter,...grant.values,connection.id,siteId).first<NativeWriteEpoch>();
    }catch{denyNativeWrite("SITE_ACCESS_UNAVAILABLE",503);}
    if(!current||current.sessionValid!==1)denyNativeWrite("UNAUTHORIZED",401);
    if(current.grantValid!==1)denyNativeWrite(membership?"SITE_ACCESS_DENIED":"FORBIDDEN",403);
    if(!current||current.id!==connection.id||current.broadcasterId!==connection.broadcasterId||current.status!=="connected")
      denyNativeWrite("TWITCH_CONNECTION_CHANGED",409);
    if(!safeScopes(current.scopesJson).includes(scope))denyNativeWrite(scopeCode,403);
    if(!originalScopes||exactScopeSet(current.scopesJson)!==originalScopes||current.refreshLock!==null||
      !current.accessCiphertext||!current.accessIv||!Number.isFinite(Date.parse(current.expiresAt))||Date.parse(current.expiresAt)<=Date.now())
      denyNativeWrite("TWITCH_CONNECTION_CHANGED",409);
    return current;
  };
  const expected=await readEpoch();
  if(!env.TWITCH_TOKEN_ENCRYPTION_KEY||await decryptTwitchToken(env.TWITCH_TOKEN_ENCRYPTION_KEY,expected.accessCiphertext,expected.accessIv)!==accessToken)
    denyNativeWrite("TWITCH_CONNECTION_CHANGED",409);
  const check=async()=>{
    const now=await readEpoch();
    if(now.accessCiphertext!==expected.accessCiphertext||now.accessIv!==expected.accessIv||
      now.refreshCiphertext!==expected.refreshCiphertext||now.refreshIv!==expected.refreshIv||now.expiresAt!==expected.expiresAt)
      denyNativeWrite("TWITCH_CONNECTION_CHANGED",409);
  };
  return {
    check,
    beforeWrite:(auditAction:string,metadata:Record<string,unknown>)=>async()=>{
      await check();
      try{
        await env.DB.batch([auditStatement(env,user.id,auditAction,"twitch_channel",`${siteId}:${connection.broadcasterId}`,metadata)]);
      }catch{denyNativeWrite("TWITCH_WRITE_AUDIT_UNAVAILABLE",503);}
      await check();
    },
    // Never release private provider response data to a now-revoked actor.
    // The effect may already have occurred: this is not safe to retry.
    afterWrite:async()=>{
      try{await check();}catch{denyNativeWrite("TWITCH_WRITE_RESULT_ACCESS_CHANGED",409);}
    }
  };
}

export async function integrationsOverviewRoute(request: Request, env: Env, siteId: string): Promise<Response> {
  if (request.method !== "GET") return error("METHOD_NOT_ALLOWED", 405);
  const access = await authorize(request, env, siteId);
  if (access instanceof Response) return access;
  try {
    const social = await getSocialIntegrationsOverview(env, access.siteId);
    const twitchOwned = await getOwnedTwitchConnection(env, access.siteId, access.user.id);
    const candidate = twitchOwned && await assertTwitchConnectionOwnership(env, access.siteId, access.user.id, twitchOwned.id)
      ? await getTwitchConnection(env, access.user.id, access.siteId) : null;
    const twitch = candidate?.id===twitchOwned?.id && candidate?.broadcasterId===twitchOwned?.broadcasterId ? candidate : null;
    const actor = await requireSiteAdminAccess(request,env,siteId);
    if(actor instanceof Response)return actor;
    if(actor.id!==access.user.id)return error("SITE_ACCESS_DENIED",403);
    return ok({ schemaReady: social.schemaReady, providers: [
      { provider: "twitch", configured: Boolean(env.TWITCH_CLIENT_ID && env.TWITCH_CLIENT_SECRET && env.TWITCH_TOKEN_ENCRYPTION_KEY),
        permissionCatalog: { version: TWITCH_PERMISSION_CATALOG_VERSION, groups: TWITCH_PERMISSION_GROUPS, presets: TWITCH_PERMISSION_PRESETS },
        requestedScopes: ["channel:manage:schedule", TWITCH_BROADCAST_MANAGE_SCOPE, TWITCH_COMMERCIAL_SCOPE, TWITCH_AD_SCHEDULE_READ_SCOPE, TWITCH_AD_SNOOZE_SCOPE, TWITCH_CLIP_EDIT_SCOPE, TWITCH_CLIP_FROM_VOD_SCOPE, TWITCH_FOLLOWER_READ_SCOPE, TWITCH_SUBSCRIPTION_READ_SCOPE, TWITCH_GOALS_READ_SCOPE, TWITCH_POLL_MANAGE_SCOPE, TWITCH_PREDICTION_MANAGE_SCOPE, TWITCH_REDEMPTIONS_MANAGE_SCOPE, TWITCH_CHAT_SETTINGS_READ_SCOPE, TWITCH_CHAT_SETTINGS_MANAGE_SCOPE, TWITCH_CHATTERS_READ_SCOPE, TWITCH_CHAT_WRITE_SCOPE, TWITCH_CHAT_PIN_SCOPE, TWITCH_CHAT_ANNOUNCEMENT_SCOPE, TWITCH_MODERATION_READ_SCOPE, TWITCH_MODERATION_MANAGE_BANS_SCOPE, TWITCH_AUTOMOD_READ_SCOPE, TWITCH_AUTOMOD_MANAGE_SCOPE, TWITCH_SHIELD_READ_SCOPE, TWITCH_SHIELD_MANAGE_SCOPE, TWITCH_WARNINGS_MANAGE_SCOPE, TWITCH_MODERATOR_MANAGE_SCOPE, TWITCH_VIP_READ_SCOPE, TWITCH_VIP_MANAGE_SCOPE, TWITCH_BLOCKED_TERMS_READ_SCOPE, TWITCH_BLOCKED_TERMS_MANAGE_SCOPE, TWITCH_UNBAN_REQUESTS_READ_SCOPE, TWITCH_UNBAN_REQUESTS_MANAGE_SCOPE, ...TWITCH_EXTRA_REQUESTED_SCOPES], connection: twitch ? { id: twitch.id, provider: "twitch", connected: twitch.status === "connected", status: twitch.status,
          account: { id: twitch.broadcasterId, name: twitch.broadcasterLogin, avatarUrl: null },
          scopes: (() => { try { const parsed = JSON.parse(twitch.scopesJson); return Array.isArray(parsed) ? parsed : []; } catch { return []; } })(),
          accessTokenExpiresAt: twitch.accessTokenExpiresAt, lastValidatedAt: twitch.lastValidatedAt } : null },
      ...social.providers
    ] });
  } catch {
    return error("INTEGRATIONS_STATUS_UNAVAILABLE", 503);
  }
}

export async function socialProviderRoute(request: Request, env: Env, providerParam: string, action: string, siteId: string): Promise<Response> {
  if (!isProvider(providerParam)) return error("INTEGRATION_PROVIDER_NOT_FOUND", 404);
  const provider = providerParam;
  const access = await authorize(request, env, siteId);
  if (access instanceof Response) return access;
  if ((TWITCH_EXTRA_ROUTES as readonly string[]).includes(action)) {
    if (provider !== "twitch") return error("INTEGRATION_ACTION_NOT_FOUND", 404);
    return twitchExtraRoute(request, env, access, action as TwitchExtraRoute, readBoundedJson);
  }
  if (action === "connect") {
    if (request.method !== "GET") return error("METHOD_NOT_ALLOWED", 405);
    try {
      const target = provider === "twitch"
        ? await (await import("../../core/twitch-oauth.ts")).createTwitchAuthorizationUrl(request, env, access.user.id, siteId,true)
        : await createSocialAuthorizationUrl(request, env, provider, access.user.id, siteId);
      return new Response(null, { status: 302, headers: { Location: target, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
    } catch (cause) {
      if (cause instanceof Error && cause.message === "TWITCH_PERMISSION_SELECTION_INVALID") return error("TWITCH_PERMISSION_SELECTION_INVALID", 400);
      if (cause instanceof Error && ["TWITCH_PERMISSION_REDUCTION_UNSUPPORTED", "TWITCH_PERMISSION_ACCOUNT_MISMATCH"].includes(cause.message)) return error(cause.message, 409);
      if (cause instanceof Error && cause.message === "INTEGRATION_NOT_CONFIGURED") return error("INTEGRATION_NOT_CONFIGURED", 503);
      if (cause instanceof Error && cause.message === "TWITCH_INTEGRATION_NOT_CONFIGURED") return error("INTEGRATION_NOT_CONFIGURED", 503);
      return error("INTEGRATION_CONNECT_START_FAILED", 503);
    }
  }
  if (action === "eventsub") {
    if (provider !== "twitch") return error("INTEGRATION_ACTION_NOT_FOUND", 404);
    if (!["GET", "POST", "DELETE"].includes(request.method)) return error("METHOD_NOT_ALLOWED", 405);
    if (request.method !== "GET" && !sameOrigin(request)) return error("CSRF_ORIGIN_INVALID", 403);
    try {
      const owned = await getOwnedTwitchConnection(env, siteId, access.user.id);
      if (!owned || owned.status !== "connected" || !(await assertTwitchConnectionOwnership(env, siteId, access.user.id, owned.id))) return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      const connection = await getTwitchConnection(env, access.user.id, siteId);
      if (!connection || connection.id !== owned.id || connection.broadcasterId !== owned.broadcasterId || connection.status !== "connected") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      // A local site connection can be replaced while a provider GET is in
      // flight. Recheck the actor and exact channel binding immediately before
      // write effects and before exposing any provider/stored account data.
      const assertCurrent = async () => {
        const actor = await requireSiteAdminAccess(request, env, siteId);
        if (actor instanceof Response || actor.id !== access.user.id) throw new Error("TWITCH_EVENTSUB_CONNECTION_CHANGED");
        const current = await getOwnedTwitchConnection(env, siteId, actor.id);
        if (!current || current.id !== connection.id || current.status !== "connected" || current.broadcasterId !== connection.broadcasterId)
          throw new Error("TWITCH_EVENTSUB_CONNECTION_CHANGED");
      };
      const credentials = {
        TWITCH_CLIENT_ID: env.TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET: env.TWITCH_CLIENT_SECRET,
        broadcasterId: connection.broadcasterId
      };
      const callbackUrl = new URL(TWITCH_EVENTSUB_CALLBACK_PATH, new URL(request.url).origin).toString();
      const auditWrite = async (action: string, metadata: Record<string, unknown>) => {
        await assertCurrent();
        try { await env.DB.batch([auditStatement(env, access.user.id, action, "twitch_channel", `${siteId}:${connection.broadcasterId}`, metadata)]); }
        catch { throw new Error("TWITCH_EVENTSUB_AUDIT_UNAVAILABLE"); }
        await assertCurrent();
      };
      if (request.method === "POST") {
        const parsed = await readBoundedJson(request);
        if (!parsed.ok) return error(parsed.status === 413 ? "REQUEST_TOO_LARGE" : "INVALID_JSON", parsed.status);
        const input = parsed.value && typeof parsed.value === "object" && !Array.isArray(parsed.value) ? parsed.value as Record<string, unknown> : null;
        if (input?.confirmed !== true) return error("TWITCH_EVENTSUB_CONFIRMATION_REQUIRED", 400);
        const type = normalizeTwitchEventSubType(input?.type);
        if (!type) return error("TWITCH_EVENTSUB_UNSUPPORTED_MESSAGE", 400);
        if (env.TWITCH_EVENTSUB_DELIVERY_READY !== "enabled" || !env.TWITCH_EVENTSUB_SECRET) return error("TWITCH_EVENTSUB_NOT_CONFIGURED", 503);
        const inspect = async () => {
          const current = await readTwitchEventSubSubscriptions({ ...credentials, callbackUrl });
          await assertCurrent();
          if (current.truncated) throw new Error("TWITCH_EVENTSUB_LIST_INCOMPLETE");
          const candidates = current.subscriptions.filter(item => item.type === type && item.version === TWITCH_EVENTSUB_VERSIONS[type] &&
            item.transportMethod === "webhook" && TWITCH_EVENTSUB_LIVE_STATUSES.has(item.status));
          const owned = candidates.filter(item => item.managedByThisSite);
          if (owned.length > 1) throw new Error("TWITCH_EVENTSUB_INVALID_RESPONSE");
          if (!owned.length && candidates.length) throw new Error("TWITCH_EVENTSUB_CALLBACK_CONFLICT");
          return owned[0] ?? null;
        };
        await assertCurrent();
        const existing = await inspect();
        if (existing) return ok({ created: false, subscription: existing });
        try {
          const subscription = await createTwitchEventSubSubscription({ ...credentials, type, callback: callbackUrl, secret: env.TWITCH_EVENTSUB_SECRET,
            beforeWrite: () => auditWrite("integration.twitch.eventsub.subscription_create_requested", { type }) });
          await assertCurrent();
          return ok({ created: true, subscription });
        } catch (cause) {
          // HTTP 409 is a definitive duplicate response. A concurrent create
          // can be reconciled via one read-only inventory, never a repeated
          // POST and never a guessed ID parsed from provider error text.
          if (!(cause instanceof Error) || cause.message !== "TWITCH_EVENTSUB_ALREADY_EXISTS") throw cause;
          const matched = await inspect();
          if (!matched) throw cause;
          return ok({ created: false, subscription: matched });
        }
      }
      if (request.method === "DELETE") {
        const parsed = await readBoundedJson(request);
        if (!parsed.ok) return error(parsed.status === 413 ? "REQUEST_TOO_LARGE" : "INVALID_JSON", parsed.status);
        const input = parsed.value && typeof parsed.value === "object" && !Array.isArray(parsed.value) ? parsed.value as Record<string, unknown> : null;
        if (input?.confirmed !== true) return error("TWITCH_EVENTSUB_CONFIRMATION_REQUIRED", 400);
        if (typeof input?.id !== "string" || !/^[A-Za-z0-9-]{1,80}$/u.test(input.id)) return error("TWITCH_EVENTSUB_INVALID_REQUEST", 400);
        await assertCurrent();
        await deleteTwitchEventSubSubscription({ ...credentials, subscriptionId: input.id, callbackUrl,
          beforeWrite: () => auditWrite("integration.twitch.eventsub.subscription_delete_requested", {}) });
        await assertCurrent();
        return ok({ deleted: true });
      }
      const subscriptions = await readTwitchEventSubSubscriptions({ ...credentials, callbackUrl });
      await assertCurrent();
      const events = env.TWITCH_EVENTSUB_DELIVERY_READY === "enabled" && Boolean(env.TWITCH_EVENTSUB_SECRET)
        ? await env.DB.prepare(`SELECT message_id,event_type,occurred_at,received_at,event_json
          FROM twitch_eventsub_events WHERE site_id=? AND broadcaster_id=? AND expires_at>? ORDER BY received_at DESC,message_id DESC LIMIT 50`)
          .bind(siteId, connection.broadcasterId, Date.now()).all<{ message_id: string; event_type: string; occurred_at: string; received_at: string; event_json: string }>()
        : { results: [] as Array<{ message_id: string; event_type: string; occurred_at: string; received_at: string; event_json: string }> };
      await assertCurrent();
      return ok({ ...subscriptions, supportedTypes: [...TWITCH_EVENTSUB_TYPES],
        webhookConfigured: env.TWITCH_EVENTSUB_DELIVERY_READY === "enabled" && Boolean(env.TWITCH_EVENTSUB_SECRET),
        events: (events.results ?? []).map(row => {
          let event: unknown = {};
          try { event = JSON.parse(row.event_json); } catch { /* malformed rows are not exposed */ }
          return { id: row.message_id, type: row.event_type, occurredAt: row.occurred_at, receivedAt: row.received_at, event };
        }) });
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : "TWITCH_EVENTSUB_UNAVAILABLE";
      if (code === "INTEGRATION_CONNECTION_NOT_FOUND" || code === "TWITCH_CONNECTION_NOT_FOUND") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      if (code === "TWITCH_EVENTSUB_INVALID_REQUEST") return error(code, 400);
      if (code === "TWITCH_EVENTSUB_UNSUPPORTED_MESSAGE") return error(code, 400);
      if (code === "TWITCH_EVENTSUB_SUBSCRIPTION_NOT_FOUND") return error(code, 404);
      if (["TWITCH_EVENTSUB_CALLBACK_CONFLICT", "TWITCH_EVENTSUB_CONNECTION_CHANGED", "TWITCH_EVENTSUB_ALREADY_EXISTS"].includes(code)) return error(code, 409);
      if (["TWITCH_EVENTSUB_NOT_CONFIGURED", "TWITCH_EVENTSUB_LIST_INCOMPLETE", "TWITCH_EVENTSUB_AUDIT_UNAVAILABLE"].includes(code)) return error(code, 503);
      if (code === "TWITCH_EVENTSUB_WRITE_UNCERTAIN") return error(code, 502);
      if (code === "TWITCH_EVENTSUB_AUTHORIZATION_FAILED") return error(code, 401);
      if (code === "TWITCH_EVENTSUB_FORBIDDEN") return error(code, 403);
      if (code === "TWITCH_EVENTSUB_RATE_LIMITED") return error(code, 429);
      if (code === "TWITCH_EVENTSUB_INVALID_RESPONSE") return error(code, 502);
      return error("TWITCH_EVENTSUB_UNAVAILABLE", 502);
    }
  }
  if (action === "callback") {
    if (request.method !== "GET") return error("METHOD_NOT_ALLOWED", 405);
    const url = new URL(request.url);
    if (url.searchParams.get("error")) return callbackRedirect(request, provider, "denied");
    const code = url.searchParams.get("code"), state = url.searchParams.get("state");
    if (!code || !state || code.length > 4096 || state.length > 128) return callbackRedirect(request, provider, "invalid");
    try {
      if (provider === "twitch") {
        const { twitchCallbackRoute } = await import("./twitch.ts");
        return twitchCallbackRoute(request, env, siteId);
      }
      try {
        await completeSocialAuthorization(request, env, provider, code, state, access.user.id, siteId, async()=>{
          const actor=await requireSiteAdminAccess(request,env,siteId);
          if(actor instanceof Response||actor.id!==access.user.id)throw Error("INTEGRATION_OAUTH_STATE_INVALID");
        });
      } catch (cause) {
        if (cause instanceof Error && cause.message === "INTEGRATION_SCOPES_INSUFFICIENT") return callbackRedirect(request, provider, "scope");
        throw cause;
      }
      await env.DB.batch([auditStatement(env, access.user.id, `integration.${provider}.connect`, "social_provider_connection", `${siteId}:${provider}`, {})]);
      return callbackRedirect(request, provider, "connected");
    } catch {
      return callbackRedirect(request, provider, "error");
    }
  }
  if (action === "connection") {
    if (request.method !== "GET") return error("METHOD_NOT_ALLOWED", 405);
    try {
      if (provider === "twitch") {
        const row = await getOwnedTwitchConnection(env, siteId, access.user.id);
        const candidate = row && await assertTwitchConnectionOwnership(env, siteId, access.user.id, row.id)
          ? await getTwitchConnection(env, access.user.id, siteId) : null;
        const connection = candidate?.id===row?.id && candidate?.broadcasterId===row?.broadcasterId ? candidate : null;
        const actor = await requireSiteAdminAccess(request,env,siteId);
        if(actor instanceof Response)return actor;
        if(actor.id!==access.user.id)return error("SITE_ACCESS_DENIED",403);
        const current=await getTwitchConnection(env,actor.id,siteId);
        if(JSON.stringify(connection)!==JSON.stringify(current))return error("TWITCH_CONNECTION_CHANGED",409);
        return ok({ provider, configured: Boolean(env.TWITCH_CLIENT_ID && env.TWITCH_CLIENT_SECRET && env.TWITCH_TOKEN_ENCRYPTION_KEY),
          connection: connection ? { connected: connection.status === "connected", status: connection.status,
            account: { id: connection.broadcasterId, name: connection.broadcasterLogin }, scopes: safeScopes(connection.scopesJson),
            lastValidatedAt: connection.lastValidatedAt, accessTokenExpiresAt: connection.accessTokenExpiresAt } : null });
      }
      const connection = await getSocialProviderConnection(env, provider, siteId);
      const config = getSocialProviderConfig(env, provider);
      const actor=await requireSiteAdminAccess(request,env,siteId);
      if(actor instanceof Response)return actor;
      if(actor.id!==access.user.id)return error("SITE_ACCESS_DENIED",403);
      return ok({ provider, configured: config.configured, connection });
    } catch {
      return error("INTEGRATION_CONNECTION_UNAVAILABLE", 503);
    }
  }
  if (action === "insights") {
    if (provider !== "twitch") return error("INTEGRATION_ACTION_NOT_FOUND", 404);
    if (request.method !== "GET") return error("METHOD_NOT_ALLOWED", 405);
    try {
      const owned = await getOwnedTwitchConnection(env, siteId, access.user.id);
      if (!owned || !(await assertTwitchConnectionOwnership(env, siteId, access.user.id, owned.id))) return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      const connection = await getTwitchConnection(env, access.user.id, siteId);
      if (!connection || connection.id !== owned.id || connection.broadcasterId !== owned.broadcasterId || connection.status !== "connected") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      let scopes = safeScopes(connection.scopesJson);
      let followerAccess: OptionalScopeAccess = { status: "permission_required" };
      let subscriptionAccess: OptionalScopeAccess = { status: "permission_required" };
      let goalsAccess: OptionalScopeAccess = { status: "permission_required" };
      let connectedAccountAccessToken: string | null = null;
      try {
        // Public streams/videos/clips can use the site's already connected user
        // token even when the owner declined the optional aggregate scopes.
        // Keep the follower/subscription endpoints independently scope-gated.
        connectedAccountAccessToken = await getValidTwitchAccessToken(env, siteId, access.user.id, connection.id, {
          allowUnexpiredTokenOnValidationNetworkFailure: true
        });
        const actual=await getTwitchConnection(env,access.user.id,siteId);
        if(!actual || actual.id!==connection.id || actual.broadcasterId!==connection.broadcasterId || actual.status!=="connected")throw Error("TWITCH_CONNECTION_CHANGED");
        scopes=safeScopes(actual.scopesJson);
        if (scopes.includes(TWITCH_FOLLOWER_READ_SCOPE)) followerAccess = { status: "available", accessToken: connectedAccountAccessToken };
        if (scopes.includes(TWITCH_SUBSCRIPTION_READ_SCOPE)) subscriptionAccess = { status: "available", accessToken: connectedAccountAccessToken };
        if (scopes.includes(TWITCH_GOALS_READ_SCOPE)) goalsAccess = { status: "available", accessToken: connectedAccountAccessToken };
      } catch {
        connectedAccountAccessToken=null;
        if (scopes.includes(TWITCH_FOLLOWER_READ_SCOPE)) followerAccess = { status: "unavailable" };
        if (scopes.includes(TWITCH_SUBSCRIPTION_READ_SCOPE)) subscriptionAccess = { status: "unavailable" };
        if (scopes.includes(TWITCH_GOALS_READ_SCOPE)) goalsAccess = { status: "unavailable" };
      }
      return await fencedTwitchRead(request,env,access,connection,connectedAccountAccessToken,()=>twitchInsightsReader.read({
        clientId: env.TWITCH_CLIENT_ID ?? "", clientSecret: env.TWITCH_CLIENT_SECRET ?? "", siteId, connectionId: connection.id,
        broadcasterId: connection.broadcasterId, connectedAccountAccessToken, followerAccess, subscriptionAccess, goalsAccess,
        forceRefresh: new URL(request.url).searchParams.get("refresh") === "1"
      }),scopes);
    } catch { return error("TWITCH_INSIGHTS_UNAVAILABLE", 503); }
  }
  if (action === "chat-settings") {
    if (provider !== "twitch") return error("INTEGRATION_ACTION_NOT_FOUND", 404);
    if (request.method !== "GET" && request.method !== "PATCH") return error("METHOD_NOT_ALLOWED", 405);
    if (request.method === "PATCH" && !sameOrigin(request)) return error("CSRF_ORIGIN_INVALID", 403);
    let update: ReturnType<typeof normalizeTwitchChatSettingsUpdate> = null;
    let expectedBroadcasterId:string|undefined;
    if (request.method === "PATCH") {
      const parsed = await readBoundedJson(request);
      if (!parsed.ok) return parsed.status === 413 ? error("REQUEST_TOO_LARGE", 413) : error("INVALID_JSON", 400);
      const confirmed=confirmedNativeWrite(request,siteId,parsed.value);if(confirmed instanceof Response)return confirmed;
      expectedBroadcasterId=confirmed.expectedBroadcasterId;
      update = normalizeTwitchChatSettingsUpdate(confirmed.body);
      if (!update) return error("TWITCH_CHAT_SETTINGS_INVALID_REQUEST", 400);
    }
    try {
      const owned = await getOwnedTwitchConnection(env, siteId, access.user.id);
      if (!owned || owned.status !== "connected" || !(await assertTwitchConnectionOwnership(env, siteId, access.user.id, owned.id))) return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      const connection = await getTwitchConnection(env, access.user.id, siteId);
      if (!connection || connection.id !== owned.id || connection.broadcasterId !== owned.broadcasterId || connection.status !== "connected") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      matchExpectedNativeChannel(connection,expectedBroadcasterId);
      const grantedScopes = safeScopes(connection.scopesJson);
      const canManage = grantedScopes.includes(TWITCH_CHAT_SETTINGS_MANAGE_SCOPE);
      const canRead = canManage || grantedScopes.includes(TWITCH_CHAT_SETTINGS_READ_SCOPE);
      if (request.method === "GET" ? !canRead : !canManage) return error("TWITCH_CHAT_SETTINGS_SCOPE_REQUIRED", 403);
      const accessToken = await getValidTwitchAccessToken(env, siteId, access.user.id, connection.id);
      const input = { clientId: env.TWITCH_CLIENT_ID ?? "", accessToken, broadcasterId: connection.broadcasterId };
      if (request.method === "GET") return await fencedTwitchRead(request,env,access,connection,accessToken,async()=>({settings:await readTwitchChatSettings(input)}));
      const changedFields = Object.keys(update ?? {}).sort();
      // Record only bounded field names, never chat messages, tokens, or provider responses.
      const guard=await nativeTwitchWriteGuard(request,env,access,connection,accessToken,TWITCH_CHAT_SETTINGS_MANAGE_SCOPE,"TWITCH_CHAT_SETTINGS_SCOPE_REQUIRED");
      const settings=await updateTwitchChatSettings({...input,update:update!,beforeWrite:guard.beforeWrite("integration.twitch.chat_settings.update_requested",{changedFields})});
      await guard.afterWrite();
      return ok({settings});
    } catch (cause) {
      if(cause instanceof NativeTwitchWriteDenied)return cause.response;
      const code = cause instanceof Error ? cause.message : "TWITCH_CHAT_SETTINGS_UNAVAILABLE";
      if (code === "INTEGRATION_CONNECTION_NOT_FOUND" || code === "TWITCH_CONNECTION_NOT_FOUND") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      if (code === "TWITCH_CHAT_SETTINGS_SCOPE_REQUIRED") return error(code, 403);
      if (code === "TWITCH_CHAT_SETTINGS_INVALID_REQUEST") return error(code, 400);
      if (code === "TWITCH_CHAT_SETTINGS_FORBIDDEN") return error(code, 403);
      if (code === "TWITCH_CHAT_SETTINGS_NOT_FOUND") return error(code, 404);
      if (code === "TWITCH_CHAT_SETTINGS_RATE_LIMITED") return error(code, 429);
      if (code === "TWITCH_CHAT_SETTINGS_PROVIDER_REJECTED") return error(code, 409);
      if (code === "TWITCH_CHAT_SETTINGS_AUTHORIZATION_FAILED" || code === "TWITCH_ACCESS_TOKEN_INVALID" || code === "TWITCH_REAUTHORIZATION_REQUIRED") return error("TWITCH_REAUTHORIZATION_REQUIRED", 401);
      if (code === "TWITCH_CHAT_SETTINGS_RESULT_UNCONFIRMED") return error(code, 502);
      return error(code === "TWITCH_CHAT_SETTINGS_TIMEOUT" ? code : "TWITCH_CHAT_SETTINGS_UNAVAILABLE", code === "TWITCH_CHAT_SETTINGS_TIMEOUT" ? 504 : 502);
    }
  }
  if (action === "chatters") {
    if (provider !== "twitch") return error("INTEGRATION_ACTION_NOT_FOUND", 404);
    if (request.method !== "GET") return error("METHOD_NOT_ALLOWED", 405);
    const url = new URL(request.url);
    const cursors = url.searchParams.getAll("after");
    const cursor = normalizeTwitchChattersCursor(cursors.length === 1 ? cursors[0] : null);
    if (cursors.length > 1 || cursor === undefined) return error("TWITCH_CHATTERS_INVALID_REQUEST", 400);
    try {
      const owned = await getOwnedTwitchConnection(env, siteId, access.user.id);
      if (!owned || owned.status !== "connected" || !(await assertTwitchConnectionOwnership(env, siteId, access.user.id, owned.id))) return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      const connection = await getTwitchConnection(env, access.user.id, siteId);
      if (!connection || connection.id !== owned.id || connection.broadcasterId !== owned.broadcasterId || connection.status !== "connected") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      if (!safeScopes(connection.scopesJson).includes(TWITCH_CHATTERS_READ_SCOPE)) return error("TWITCH_CHATTERS_SCOPE_REQUIRED", 403);
      const accessToken = await getValidTwitchAccessToken(env, siteId, access.user.id, connection.id);
      return await fencedTwitchRead(request,env,access,connection,accessToken,()=>readTwitchChatters({ clientId: env.TWITCH_CLIENT_ID ?? "", accessToken, broadcasterId: connection.broadcasterId, cursor }));
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : "TWITCH_CHATTERS_UNAVAILABLE";
      if (code === "INTEGRATION_CONNECTION_NOT_FOUND" || code === "TWITCH_CONNECTION_NOT_FOUND") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      if (code === "TWITCH_CHATTERS_INVALID_REQUEST") return error(code, 400);
      if (code === "TWITCH_CHATTERS_SCOPE_REQUIRED") return error(code, 403);
      if (code === "TWITCH_CHATTERS_FORBIDDEN") return error(code, 403);
      if (code === "TWITCH_CHATTERS_NOT_FOUND") return error(code, 404);
      if (code === "TWITCH_CHATTERS_RATE_LIMITED") return error(code, 429);
      if (code === "TWITCH_CHATTERS_PROVIDER_REJECTED") return error(code, 409);
      if (code === "TWITCH_CHATTERS_AUTHORIZATION_FAILED" || code === "TWITCH_ACCESS_TOKEN_INVALID" || code === "TWITCH_REAUTHORIZATION_REQUIRED") return error("TWITCH_REAUTHORIZATION_REQUIRED", 401);
      if (code === "TWITCH_CHATTERS_INVALID_RESPONSE") return error(code, 502);
      return error(code === "TWITCH_CHATTERS_TIMEOUT" ? code : "TWITCH_CHATTERS_UNAVAILABLE", code === "TWITCH_CHATTERS_TIMEOUT" ? 504 : 502);
    }
  }
  if (action === "ads") {
    if (provider !== "twitch") return error("INTEGRATION_ACTION_NOT_FOUND", 404);
    const authorizeAds = async (requiredScope: string) => {
      const owned = await getOwnedTwitchConnection(env, siteId, access.user.id);
      if (!owned || owned.status !== "connected" || !(await assertTwitchConnectionOwnership(env, siteId, access.user.id, owned.id))) throw new Error("INTEGRATION_CONNECTION_NOT_FOUND");
      const connection = await getTwitchConnection(env, access.user.id, siteId);
      if (!connection || connection.id !== owned.id || connection.broadcasterId !== owned.broadcasterId || connection.status !== "connected") throw new Error("INTEGRATION_CONNECTION_NOT_FOUND");
      if (!safeScopes(connection.scopesJson).includes(requiredScope)) throw new Error("TWITCH_ADS_SCOPE_REQUIRED");
      return { connection, accessToken: await getValidTwitchAccessToken(env, siteId, access.user.id, connection.id) };
    };
    const mapAdsFailure = (cause: unknown): Response => {
      const code = cause instanceof Error ? cause.message : "TWITCH_ADS_UNAVAILABLE";
      if (code === "INTEGRATION_CONNECTION_NOT_FOUND" || code === "TWITCH_CONNECTION_NOT_FOUND") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      if (code === "TWITCH_ADS_SCOPE_REQUIRED") return error(code, 403);
      if (code === "TWITCH_ADS_INVALID_REQUEST" || code === "TWITCH_AD_SNOOZE_INVALID_REQUEST") return error(code, 400);
      if (code === "TWITCH_ADS_NOT_AVAILABLE") return error(code, 409);
      if (code === "TWITCH_ADS_CHANNEL_NOT_FOUND") return error(code, 404);
      if (code === "TWITCH_ADS_RATE_LIMITED") return error(code, 429);
      if (code === "TWITCH_ADS_AUTHORIZATION_FAILED" || code === "TWITCH_ACCESS_TOKEN_INVALID" || code === "TWITCH_REAUTHORIZATION_REQUIRED") return error("TWITCH_REAUTHORIZATION_REQUIRED", 401);
      if (code === "TWITCH_AD_SNOOZE_RESULT_UNCONFIRMED") return error(code, 502);
      if (code === "TWITCH_ADS_INVALID_RESPONSE") return error(code, 502);
      return error(code === "TWITCH_ADS_TIMEOUT" ? code : "TWITCH_ADS_UNAVAILABLE", code === "TWITCH_ADS_TIMEOUT" ? 504 : 502);
    };
    if (request.method === "GET") {
      try {
        const { connection, accessToken } = await authorizeAds(TWITCH_AD_SCHEDULE_READ_SCOPE);
        return await fencedTwitchRead(request,env,access,connection,accessToken,async()=>({ schedule: await readTwitchAdSchedule({ clientId: env.TWITCH_CLIENT_ID ?? "", accessToken, broadcasterId: connection.broadcasterId }) }));
      } catch (cause) { return mapAdsFailure(cause); }
    }
    if (request.method === "POST") {
      if (!sameOrigin(request)) return error("CSRF_ORIGIN_INVALID", 403);
      const parsedBody = await readBoundedJson(request);
      if (!parsedBody.ok) return parsedBody.status === 413 ? error("REQUEST_TOO_LARGE", 413) : error("INVALID_JSON", 400);
      if (!parsedBody.value || typeof parsedBody.value !== "object" || Array.isArray(parsedBody.value) ||
          Object.keys(parsedBody.value).some(key => key !== "confirmed") || (parsedBody.value as Record<string, unknown>).confirmed !== true) {
        return error("TWITCH_AD_SNOOZE_INVALID_REQUEST", 400);
      }
      try {
        const { connection, accessToken } = await authorizeAds(TWITCH_AD_SNOOZE_SCOPE);
        await env.DB.batch([auditStatement(env, access.user.id, "integration.twitch.ads.snooze_requested", "twitch_channel", `${siteId}:${connection.broadcasterId}`, {})]);
        const snooze = await snoozeTwitchNextAd({ clientId: env.TWITCH_CLIENT_ID ?? "", accessToken, broadcasterId: connection.broadcasterId, confirmed: true });
        return ok({ snooze });
      } catch (cause) { return mapAdsFailure(cause); }
    }
    return error("METHOD_NOT_ALLOWED", 405);
  }
  if (action === "moderation-bans") {
    if (provider !== "twitch") return error("INTEGRATION_ACTION_NOT_FOUND", 404);
    if (request.method !== "GET" && request.method !== "POST") return error("METHOD_NOT_ALLOWED", 405);
    if (request.method === "POST" && !sameOrigin(request)) return error("CSRF_ORIGIN_INVALID", 403);
    let body: Record<string, unknown> | null = null;
    let expectedBroadcasterId:string|undefined;
    let cursor: string | null = null;
    let userIds:string[]|undefined,first:number|undefined;
    if (request.method === "GET") {
      const url = new URL(request.url), cursors = url.searchParams.getAll("after");
      const parsed = normalizeTwitchModerationCursor(cursors.length === 1 ? cursors[0] : null);
      if (cursors.length > 1 || parsed === undefined) return error("TWITCH_MODERATION_INVALID_REQUEST", 400);
      cursor = parsed;
      const ids=url.searchParams.getAll("user_id"),pageSize=url.searchParams.getAll("first");
      if(ids.length){const selected=normalizeTwitchModerationUserIds(ids);if(!selected||cursors.length||pageSize.length)return error("TWITCH_MODERATION_INVALID_REQUEST",400);userIds=selected;}
      if(pageSize.length){if(pageSize.length!==1||!/^\d{1,3}$/u.test(pageSize[0])||Number(pageSize[0])<1||Number(pageSize[0])>100)return error("TWITCH_MODERATION_INVALID_REQUEST",400);first=Number(pageSize[0]);}
    } else {
      const parsed = await readBoundedJson(request);
      if (!parsed.ok) return parsed.status === 413 ? error("REQUEST_TOO_LARGE", 413) : error("INVALID_JSON", 400);
      if (!parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) return error("TWITCH_MODERATION_INVALID_REQUEST", 400);
      if(siteId===DEFAULT_SITE_ID&&(parsed.value as Record<string,unknown>).confirmed!==true)return error("TWITCH_MODERATION_INVALID_REQUEST",400);
      const confirmed=confirmedNativeWrite(request,siteId,parsed.value);if(confirmed instanceof Response)return confirmed;
      expectedBroadcasterId=confirmed.expectedBroadcasterId;
      body=confirmed.body;
      if (body.action === "ban" && (!normalizeTwitchBanInput(body.ban))) return error("TWITCH_MODERATION_INVALID_REQUEST", 400);
      if (body.action === "unban" && (typeof body.userId !== "string" || !/^\d{1,32}$/u.test(body.userId))) return error("TWITCH_MODERATION_INVALID_REQUEST", 400);
      if(siteId!==DEFAULT_SITE_ID&&Object.keys(body).some(key=>!(body!.action==="ban"?["action","ban"]:["action","userId"]).includes(key)))return error("TWITCH_MODERATION_INVALID_REQUEST",400);
      if (body.action !== "ban" && body.action !== "unban") return error("TWITCH_MODERATION_INVALID_REQUEST", 400);
    }
    try {
      const owned = await getOwnedTwitchConnection(env, siteId, access.user.id);
      if (!owned || owned.status !== "connected" || !(await assertTwitchConnectionOwnership(env, siteId, access.user.id, owned.id))) return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      const connection = await getTwitchConnection(env, access.user.id, siteId);
      if (!connection || connection.id !== owned.id || connection.broadcasterId !== owned.broadcasterId || connection.status !== "connected") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      matchExpectedNativeChannel(connection,expectedBroadcasterId);
      const scopes = safeScopes(connection.scopesJson);
      const canManage = scopes.includes(TWITCH_MODERATION_MANAGE_BANS_SCOPE);
      const canRead = canManage || scopes.includes(TWITCH_MODERATION_READ_SCOPE);
      if (request.method === "GET" ? !canRead : !canManage) return error("TWITCH_MODERATION_SCOPE_REQUIRED", 403);
      const accessToken = await getValidTwitchAccessToken(env, siteId, access.user.id, connection.id);
      const apiInput = { clientId: env.TWITCH_CLIENT_ID ?? "", accessToken, broadcasterId: connection.broadcasterId };
      if (request.method === "GET") return await fencedTwitchRead(request,env,access,connection,accessToken,()=>readTwitchBans({ ...apiInput, cursor,userIds,first }));
      const guard=await nativeTwitchWriteGuard(request,env,access,connection,accessToken,TWITCH_MODERATION_MANAGE_BANS_SCOPE,"TWITCH_MODERATION_SCOPE_REQUIRED");
      if (body!.action === "ban") {
        const ban = normalizeTwitchBanInput(body!.ban)!;
        if (ban.userId === connection.broadcasterId) return error("TWITCH_MODERATION_INVALID_REQUEST", 400);
        const result=await banTwitchUser({...apiInput,moderatorId:connection.broadcasterId,ban,beforeWrite:guard.beforeWrite("integration.twitch.moderation.ban_requested",{action:"ban",duration:ban.duration,reasonProvided:Boolean(ban.reason)})});
        await guard.afterWrite();return ok({ban:result});
      }
      const userId = body!.userId as string;
      await unbanTwitchUser({...apiInput,moderatorId:connection.broadcasterId,userId,beforeWrite:guard.beforeWrite("integration.twitch.moderation.unban_requested",{action:"unban"})});
      await guard.afterWrite();
      return ok({ unbanned: true });
    } catch (cause) {
      if(cause instanceof NativeTwitchWriteDenied)return cause.response;
      const code = cause instanceof Error ? cause.message : "TWITCH_MODERATION_UNAVAILABLE";
      if (code === "INTEGRATION_CONNECTION_NOT_FOUND" || code === "TWITCH_CONNECTION_NOT_FOUND") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      if (code === "TWITCH_MODERATION_SCOPE_REQUIRED") return error(code, 403);
      if (code === "TWITCH_MODERATION_INVALID_REQUEST") return error(code, 400);
      if (code === "TWITCH_MODERATION_FORBIDDEN") return error(code, 403);
      if (code === "TWITCH_MODERATION_NOT_FOUND") return error(code, 404);
      if (code === "TWITCH_MODERATION_RATE_LIMITED") return error(code, 429);
      if (code === "TWITCH_MODERATION_CONFLICT") return error(code, 409);
      if (code === "TWITCH_MODERATION_PROVIDER_REJECTED") return error(code, 400);
      if (code === "TWITCH_MODERATION_AUTHORIZATION_FAILED" || code === "TWITCH_ACCESS_TOKEN_INVALID" || code === "TWITCH_REAUTHORIZATION_REQUIRED") return error("TWITCH_REAUTHORIZATION_REQUIRED", 401);
      if (code === "TWITCH_MODERATION_RESULT_UNCONFIRMED") return error(code, 502);
      return error("TWITCH_MODERATION_UNAVAILABLE", 502);
    }
  }
  if (action === "moderation-controls") {
    if (provider !== "twitch") return error("INTEGRATION_ACTION_NOT_FOUND", 404);
    if (request.method !== "GET" && request.method !== "POST") return error("METHOD_NOT_ALLOWED", 405);
    if (request.method === "POST" && !sameOrigin(request)) return error("CSRF_ORIGIN_INVALID", 403);
    let body: Record<string, unknown> | null = null;
    let expectedBroadcasterId:string|undefined;
    if (request.method === "POST") {
      const parsed = await readBoundedJson(request);
      if (!parsed.ok) return parsed.status === 413 ? error("REQUEST_TOO_LARGE", 413) : error("INVALID_JSON", 400);
      if (!parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) return error("TWITCH_MODERATION_CONTROLS_INVALID_REQUEST", 400);
      if(siteId===DEFAULT_SITE_ID&&(parsed.value as Record<string,unknown>).confirmed!==true)return error("TWITCH_MODERATION_CONTROLS_INVALID_REQUEST",400);
      const confirmed=confirmedNativeWrite(request,siteId,parsed.value);if(confirmed instanceof Response)return confirmed;
      expectedBroadcasterId=confirmed.expectedBroadcasterId;
      body=confirmed.body;
      if (body.action === "automod-settings" && (!normalizeTwitchAutoModUpdate(body.settings) || Object.keys(body).some(key => !["action", "settings"].includes(key)))) return error("TWITCH_MODERATION_CONTROLS_INVALID_REQUEST", 400);
      if (body.action === "shield-mode" && (typeof body.active !== "boolean" || Object.keys(body).some(key => !["action", "active"].includes(key)))) return error("TWITCH_MODERATION_CONTROLS_INVALID_REQUEST", 400);
      if (body.action === "warn" && (!normalizeTwitchWarning(body.warning) || Object.keys(body).some(key => !["action", "warning"].includes(key)))) return error("TWITCH_MODERATION_CONTROLS_INVALID_REQUEST", 400);
      if (body.action !== "automod-settings" && body.action !== "shield-mode" && body.action !== "warn") return error("TWITCH_MODERATION_CONTROLS_INVALID_REQUEST", 400);
    }
    try {
      const owned = await getOwnedTwitchConnection(env, siteId, access.user.id);
      if (!owned || owned.status !== "connected" || !(await assertTwitchConnectionOwnership(env, siteId, access.user.id, owned.id))) return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      const connection = await getTwitchConnection(env, access.user.id, siteId);
      if (!connection || connection.id !== owned.id || connection.broadcasterId !== owned.broadcasterId || connection.status !== "connected") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      matchExpectedNativeChannel(connection,expectedBroadcasterId);
      const scopes = safeScopes(connection.scopesJson);
      const canReadAutoMod = scopes.includes(TWITCH_AUTOMOD_READ_SCOPE) || scopes.includes(TWITCH_AUTOMOD_MANAGE_SCOPE);
      const canManageAutoMod = scopes.includes(TWITCH_AUTOMOD_MANAGE_SCOPE);
      const canReadShield = scopes.includes(TWITCH_SHIELD_READ_SCOPE) || scopes.includes(TWITCH_SHIELD_MANAGE_SCOPE);
      const canManageShield = scopes.includes(TWITCH_SHIELD_MANAGE_SCOPE);
      const canWarn = scopes.includes(TWITCH_WARNINGS_MANAGE_SCOPE);
      if (request.method === "GET" && !canReadAutoMod && !canReadShield) return error("TWITCH_MODERATION_CONTROLS_SCOPE_REQUIRED", 403);
      if (request.method === "POST" && (body!.action === "automod-settings" ? !canManageAutoMod : body!.action === "shield-mode" ? !canManageShield : !canWarn)) return error("TWITCH_MODERATION_CONTROLS_SCOPE_REQUIRED", 403);
      const accessToken = await getValidTwitchAccessToken(env, siteId, access.user.id, connection.id);
      const apiInput = { clientId: env.TWITCH_CLIENT_ID ?? "", accessToken, broadcasterId: connection.broadcasterId };
      if (request.method === "GET") return await fencedTwitchRead(request,env,access,connection,accessToken,async()=>{
        const [automod, shield] = await Promise.all([
          canReadAutoMod ? readTwitchAutoModSettings(apiInput) : Promise.resolve(null),
          canReadShield ? readTwitchShieldMode(apiInput) : Promise.resolve(null)
        ]);
        return { automod, shield, permissions: { canReadAutoMod, canManageAutoMod, canReadShield, canManageShield, canWarn } };
      });
      const guard=await nativeTwitchWriteGuard(request,env,access,connection,accessToken,(body!.action==="automod-settings"?TWITCH_AUTOMOD_MANAGE_SCOPE:body!.action==="shield-mode"?TWITCH_SHIELD_MANAGE_SCOPE:TWITCH_WARNINGS_MANAGE_SCOPE),"TWITCH_MODERATION_CONTROLS_SCOPE_REQUIRED");
      if (body!.action === "automod-settings") {
        const update = normalizeTwitchAutoModUpdate(body!.settings)!;
        await updateTwitchAutoModSettings({...apiInput,update,beforeWrite:guard.beforeWrite("integration.twitch.automod.settings_requested",{mode:"overallLevel" in update ? "overall":"categories"})});
        await guard.afterWrite();
        return ok({ updated: true });
      }
      if (body!.action === "shield-mode") {
        await updateTwitchShieldMode({...apiInput,active:body!.active,beforeWrite:guard.beforeWrite("integration.twitch.shield_mode_requested",{active:body!.active})});
        await guard.afterWrite();
        return ok({ updated: true, active: body!.active });
      }
      const warning = normalizeTwitchWarning(body!.warning)!;
      if (warning.userId === connection.broadcasterId) return error("TWITCH_MODERATION_CONTROLS_INVALID_REQUEST", 400);
      await warnTwitchUser({...apiInput,warning,beforeWrite:guard.beforeWrite("integration.twitch.moderation.warning_requested",{reasonProvided:true})});
      await guard.afterWrite();
      return ok({ warned: true });
    } catch (cause) {
      if(cause instanceof NativeTwitchWriteDenied)return cause.response;
      const code = cause instanceof Error ? cause.message : "TWITCH_MODERATION_CONTROLS_UNAVAILABLE";
      if (code === "INTEGRATION_CONNECTION_NOT_FOUND" || code === "TWITCH_CONNECTION_NOT_FOUND") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      if (code === "TWITCH_MODERATION_CONTROLS_SCOPE_REQUIRED") return error(code, 403);
      if (code === "TWITCH_MODERATION_CONTROLS_INVALID_REQUEST") return error(code, 400);
      if (code === "TWITCH_MODERATION_CONTROLS_FORBIDDEN") return error(code, 403);
      if (code === "TWITCH_MODERATION_CONTROLS_NOT_FOUND") return error(code, 404);
      if (code === "TWITCH_MODERATION_CONTROLS_CONFLICT") return error(code, 409);
      if (code === "TWITCH_MODERATION_CONTROLS_RATE_LIMITED") return error(code, 429);
      if (code === "TWITCH_MODERATION_CONTROLS_PROVIDER_REJECTED") return error(code, 400);
      if (code === "TWITCH_MODERATION_CONTROLS_AUTHORIZATION_FAILED" || code === "TWITCH_ACCESS_TOKEN_INVALID" || code === "TWITCH_REAUTHORIZATION_REQUIRED") return error("TWITCH_REAUTHORIZATION_REQUIRED", 401);
      if (code === "TWITCH_MODERATION_CONTROLS_INVALID_RESPONSE" || code === "TWITCH_MODERATION_CONTROLS_RESULT_UNCONFIRMED") return error(code, 502);
      return error("TWITCH_MODERATION_CONTROLS_UNAVAILABLE", 502);
    }
  }
  if (action === "moderation-blocked-terms") {
    if (provider !== "twitch") return error("INTEGRATION_ACTION_NOT_FOUND", 404);
    if (request.method !== "GET" && request.method !== "POST" && request.method !== "DELETE") return error("METHOD_NOT_ALLOWED", 405);
    if (request.method !== "GET") { if (!sameOrigin(request)) return error("CSRF_ORIGIN_INVALID", 403); }
    let expectedBroadcasterId:string|undefined;
    let cursor: string | null = null, term: string | null = null, termId: string | null = null;
    if (request.method === "GET") {
      const url = new URL(request.url), cursors = url.searchParams.getAll("after");
      const parsed = normalizeTwitchBlockedTermsCursor(cursors.length === 1 ? cursors[0] : null);
      if (cursors.length > 1 || parsed === undefined) return error("TWITCH_BLOCKED_TERMS_INVALID_REQUEST", 400);
      cursor = parsed;
    } else {
      const parsed = await readBoundedJson(request);
      if (!parsed.ok) return parsed.status === 413 ? error("REQUEST_TOO_LARGE", 413) : error("INVALID_JSON", 400);
      if (!parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) return error("TWITCH_BLOCKED_TERMS_INVALID_REQUEST", 400);
      if(siteId===DEFAULT_SITE_ID&&(parsed.value as Record<string,unknown>).confirmed!==true)return error("TWITCH_BLOCKED_TERMS_INVALID_REQUEST",400);
      const confirmed=confirmedNativeWrite(request,siteId,parsed.value);if(confirmed instanceof Response)return confirmed;
      expectedBroadcasterId=confirmed.expectedBroadcasterId;
      const body=confirmed.body;
      if (request.method === "POST" && Object.keys(body).some(key => !["text"].includes(key))) return error("TWITCH_BLOCKED_TERMS_INVALID_REQUEST", 400);
      if (request.method === "DELETE" && Object.keys(body).some(key => !["id"].includes(key))) return error("TWITCH_BLOCKED_TERMS_INVALID_REQUEST", 400);
      if (request.method === "POST") term = normalizeTwitchBlockedTerm(body.text);
      else termId = normalizeTwitchBlockedTermId(body.id);
      if ((request.method === "POST" && !term) || (request.method === "DELETE" && !termId)) return error("TWITCH_BLOCKED_TERMS_INVALID_REQUEST", 400);
    }
    try {
      const owned = await getOwnedTwitchConnection(env, siteId, access.user.id);
      if (!owned || owned.status !== "connected" || !(await assertTwitchConnectionOwnership(env, siteId, access.user.id, owned.id))) return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      const connection = await getTwitchConnection(env, access.user.id, siteId);
      if (!connection || connection.id !== owned.id || connection.broadcasterId !== owned.broadcasterId || connection.status !== "connected") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      matchExpectedNativeChannel(connection,expectedBroadcasterId);
      const scopes = safeScopes(connection.scopesJson), canManage = scopes.includes(TWITCH_BLOCKED_TERMS_MANAGE_SCOPE);
      if (request.method === "GET" ? !(canManage || scopes.includes(TWITCH_BLOCKED_TERMS_READ_SCOPE)) : !canManage) return error("TWITCH_BLOCKED_TERMS_SCOPE_REQUIRED", 403);
      const accessToken = await getValidTwitchAccessToken(env, siteId, access.user.id, connection.id);
      const apiInput = { clientId: env.TWITCH_CLIENT_ID ?? "", accessToken, broadcasterId: connection.broadcasterId, moderatorId: connection.broadcasterId };
      if (request.method === "GET") return await fencedTwitchRead(request,env,access,connection,accessToken,()=>readTwitchBlockedTerms({ ...apiInput, cursor }));
      const guard=await nativeTwitchWriteGuard(request,env,access,connection,accessToken,TWITCH_BLOCKED_TERMS_MANAGE_SCOPE,"TWITCH_BLOCKED_TERMS_SCOPE_REQUIRED");
      const beforeWrite=guard.beforeWrite(`integration.twitch.blocked_terms.${request.method==="POST"?"add":"remove"}_requested`,{});
      if(request.method==="POST"){
        const result=await addTwitchBlockedTerm({...apiInput,text:term,beforeWrite});
        await guard.afterWrite();return ok({term:result});
      }
      await removeTwitchBlockedTerm({...apiInput,id:termId,beforeWrite});
      await guard.afterWrite();
      return ok({ removed: true });
    } catch (cause) {
      if(cause instanceof NativeTwitchWriteDenied)return cause.response;
      const code = cause instanceof Error ? cause.message : "TWITCH_BLOCKED_TERMS_UNAVAILABLE";
      if (["INTEGRATION_CONNECTION_NOT_FOUND", "TWITCH_CONNECTION_NOT_FOUND"].includes(code)) return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      if (code === "TWITCH_BLOCKED_TERMS_SCOPE_REQUIRED") return error(code, 403);
      if (code === "TWITCH_BLOCKED_TERMS_INVALID_REQUEST") return error(code, 400);
      if (code === "TWITCH_BLOCKED_TERMS_FORBIDDEN") return error(code, 403);
      if (code === "TWITCH_BLOCKED_TERMS_NOT_FOUND") return error(code, 404);
      if (code === "TWITCH_BLOCKED_TERMS_CONFLICT") return error(code, 409);
      if (code === "TWITCH_BLOCKED_TERMS_RATE_LIMITED") return error(code, 429);
      if (code === "TWITCH_BLOCKED_TERMS_PROVIDER_REJECTED") return error(code, 400);
      if (["TWITCH_BLOCKED_TERMS_AUTHORIZATION_FAILED", "TWITCH_ACCESS_TOKEN_INVALID", "TWITCH_REAUTHORIZATION_REQUIRED"].includes(code)) return error("TWITCH_REAUTHORIZATION_REQUIRED", 401);
      if (code === "TWITCH_BLOCKED_TERMS_RESULT_UNCONFIRMED" || code === "TWITCH_BLOCKED_TERMS_INVALID_RESPONSE") return error(code, 502);
      return error(code === "TWITCH_BLOCKED_TERMS_TIMEOUT" ? code : "TWITCH_BLOCKED_TERMS_UNAVAILABLE", code === "TWITCH_BLOCKED_TERMS_TIMEOUT" ? 504 : 502);
    }
  }
  if (action === "unban-requests") {
    if (provider !== "twitch") return error("INTEGRATION_ACTION_NOT_FOUND", 404);
    if (request.method !== "GET" && request.method !== "PATCH") return error("METHOD_NOT_ALLOWED", 405);
    if (request.method === "PATCH") { if (!sameOrigin(request)) return error("CSRF_ORIGIN_INVALID", 403); }
    let expectedBroadcasterId:string|undefined;
    let cursor: string | null = null, status: string = "pending", id: string | null = null, resolution: "approved" | "denied" | null = null, resolutionText: string | null | undefined = null;
    if (request.method === "GET") {
      const url = new URL(request.url), cursors = url.searchParams.getAll("after"), statuses = url.searchParams.getAll("status");
      const parsed = normalizeTwitchUnbanRequestCursor(cursors.length === 1 ? cursors[0] : null);
      status = statuses.length === 0 ? "pending" : statuses[0];
      if (cursors.length > 1 || parsed === undefined || statuses.length > 1 || !TWITCH_UNBAN_REQUEST_STATUSES.includes(status as typeof TWITCH_UNBAN_REQUEST_STATUSES[number])) return error("TWITCH_UNBAN_REQUESTS_INVALID_REQUEST", 400);
      cursor = parsed;
    } else {
      const parsed = await readBoundedJson(request);
      if (!parsed.ok) return parsed.status === 413 ? error("REQUEST_TOO_LARGE", 413) : error("INVALID_JSON", 400);
      if (!parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) return error("TWITCH_UNBAN_REQUESTS_INVALID_REQUEST", 400);
      if(siteId===DEFAULT_SITE_ID&&(parsed.value as Record<string,unknown>).confirmed!==true)return error("TWITCH_UNBAN_REQUESTS_INVALID_REQUEST",400);
      const confirmed=confirmedNativeWrite(request,siteId,parsed.value);if(confirmed instanceof Response)return confirmed;
      expectedBroadcasterId=confirmed.expectedBroadcasterId;
      const body=confirmed.body;
      if (Object.keys(body).some(key => !["id", "status", "resolutionText"].includes(key))) return error("TWITCH_UNBAN_REQUESTS_INVALID_REQUEST", 400);
      id = normalizeTwitchUnbanRequestId(body.id); resolution = normalizeTwitchUnbanResolution(body.status); resolutionText = normalizeTwitchUnbanResolutionText(body.resolutionText);
      if (!id || !resolution || resolutionText === undefined) return error("TWITCH_UNBAN_REQUESTS_INVALID_REQUEST", 400);
    }
    try {
      const owned = await getOwnedTwitchConnection(env, siteId, access.user.id);
      if (!owned || owned.status !== "connected" || !(await assertTwitchConnectionOwnership(env, siteId, access.user.id, owned.id))) return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      const connection = await getTwitchConnection(env, access.user.id, siteId);
      if (!connection || connection.id !== owned.id || connection.broadcasterId !== owned.broadcasterId || connection.status !== "connected") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      matchExpectedNativeChannel(connection,expectedBroadcasterId);
      const scopes = safeScopes(connection.scopesJson), canManage = scopes.includes(TWITCH_UNBAN_REQUESTS_MANAGE_SCOPE);
      if (request.method === "GET" ? !(canManage || scopes.includes(TWITCH_UNBAN_REQUESTS_READ_SCOPE)) : !canManage) return error("TWITCH_UNBAN_REQUESTS_SCOPE_REQUIRED", 403);
      const accessToken = await getValidTwitchAccessToken(env, siteId, access.user.id, connection.id);
      const apiInput = { clientId: env.TWITCH_CLIENT_ID ?? "", accessToken, broadcasterId: connection.broadcasterId, moderatorId: connection.broadcasterId };
      if (request.method === "GET") return await fencedTwitchRead(request,env,access,connection,accessToken,()=>readTwitchUnbanRequests({ ...apiInput, cursor, status }));
      const guard=await nativeTwitchWriteGuard(request,env,access,connection,accessToken,TWITCH_UNBAN_REQUESTS_MANAGE_SCOPE,"TWITCH_UNBAN_REQUESTS_SCOPE_REQUIRED");
      const result=await resolveTwitchUnbanRequest({...apiInput,id,status:resolution,resolutionText,beforeWrite:guard.beforeWrite("integration.twitch.unban_request.resolve_requested",{status:resolution})});
      await guard.afterWrite();return ok({result});
    } catch (cause) {
      if(cause instanceof NativeTwitchWriteDenied)return cause.response;
      const code = cause instanceof Error ? cause.message : "TWITCH_UNBAN_REQUESTS_UNAVAILABLE";
      if (["INTEGRATION_CONNECTION_NOT_FOUND", "TWITCH_CONNECTION_NOT_FOUND"].includes(code)) return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      if (code === "TWITCH_UNBAN_REQUESTS_SCOPE_REQUIRED") return error(code, 403);
      if (code === "TWITCH_UNBAN_REQUESTS_INVALID_REQUEST") return error(code, 400);
      if (code === "TWITCH_UNBAN_REQUESTS_FORBIDDEN") return error(code, 403);
      if (code === "TWITCH_UNBAN_REQUESTS_NOT_FOUND") return error(code, 404);
      if (code === "TWITCH_UNBAN_REQUESTS_CONFLICT") return error(code, 409);
      if (code === "TWITCH_UNBAN_REQUESTS_RATE_LIMITED") return error(code, 429);
      if (code === "TWITCH_UNBAN_REQUESTS_PROVIDER_REJECTED") return error(code, 400);
      if (["TWITCH_UNBAN_REQUESTS_AUTHORIZATION_FAILED", "TWITCH_ACCESS_TOKEN_INVALID", "TWITCH_REAUTHORIZATION_REQUIRED"].includes(code)) return error("TWITCH_REAUTHORIZATION_REQUIRED", 401);
      if (code === "TWITCH_UNBAN_REQUESTS_RESULT_UNCONFIRMED" || code === "TWITCH_UNBAN_REQUESTS_INVALID_RESPONSE") return error(code, 502);
      return error(code === "TWITCH_UNBAN_REQUESTS_TIMEOUT" ? code : "TWITCH_UNBAN_REQUESTS_UNAVAILABLE", code === "TWITCH_UNBAN_REQUESTS_TIMEOUT" ? 504 : 502);
    }
  }
  if (action === "channel-roles") {
    if (provider !== "twitch") return error("INTEGRATION_ACTION_NOT_FOUND", 404);
    if (request.method !== "GET" && request.method !== "POST" && request.method !== "DELETE") return error("METHOD_NOT_ALLOWED", 405);
    let expectedBroadcasterId:string|undefined;
    let kind: "moderators" | "vips" | null = null, cursor: string | null = null, mutation: ReturnType<typeof normalizeTwitchChannelRoleMutation> = null;
    let userIds:string[]|undefined,first:number|undefined;
    if (request.method === "GET") {
      const url = new URL(request.url);
      const kinds = url.searchParams.getAll("kind"), cursors = url.searchParams.getAll("after");
      kind = kinds.length === 1 && (kinds[0] === "moderators" || kinds[0] === "vips") ? kinds[0] : null;
      const parsedCursor = normalizeTwitchChannelRoleCursor(cursors.length === 1 ? cursors[0] : null);
      cursor = parsedCursor ?? null;
      if (!kind || kinds.length !== 1 || cursors.length > 1 || parsedCursor === undefined) return error("TWITCH_CHANNEL_ROLES_INVALID_REQUEST", 400);
      const ids=url.searchParams.getAll("user_id"),pageSize=url.searchParams.getAll("first");
      if(ids.length){const selected=normalizeTwitchModerationUserIds(ids);if(!selected||cursors.length||pageSize.length)return error("TWITCH_CHANNEL_ROLES_INVALID_REQUEST",400);userIds=selected;}
      if(pageSize.length){if(pageSize.length!==1||!/^\d{1,3}$/u.test(pageSize[0])||Number(pageSize[0])<1||Number(pageSize[0])>100)return error("TWITCH_CHANNEL_ROLES_INVALID_REQUEST",400);first=Number(pageSize[0]);}
    } else {
      if (!sameOrigin(request)) return error("CSRF_ORIGIN_INVALID", 403);
      const parsed = await readBoundedJson(request);
      if (!parsed.ok) return parsed.status === 413 ? error("REQUEST_TOO_LARGE", 413) : error("INVALID_JSON", 400);
      if(!parsed.value||typeof parsed.value!=="object"||Array.isArray(parsed.value))return error("TWITCH_CHANNEL_ROLES_INVALID_REQUEST",400);
      if(siteId===DEFAULT_SITE_ID&&(parsed.value as Record<string,unknown>).confirmed!==true)return error("TWITCH_CHANNEL_ROLES_INVALID_REQUEST",400);
      const confirmed=confirmedNativeWrite(request,siteId,parsed.value);if(confirmed instanceof Response)return confirmed;
      expectedBroadcasterId=confirmed.expectedBroadcasterId;
      const body=confirmed.body;
      mutation = normalizeTwitchChannelRoleMutation({ kind: body?.kind, operation: request.method === "POST" ? "add" : "remove", userId: body?.userId });
      if (!mutation || (siteId!==DEFAULT_SITE_ID&&Object.keys(body).some(key=>!["kind","userId"].includes(key)))) return error("TWITCH_CHANNEL_ROLES_INVALID_REQUEST", 400);
      kind = mutation.kind;
    }
    try {
      const owned = await getOwnedTwitchConnection(env, siteId, access.user.id);
      if (!owned || owned.status !== "connected" || !(await assertTwitchConnectionOwnership(env, siteId, access.user.id, owned.id))) return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      const connection = await getTwitchConnection(env, access.user.id, siteId);
      if (!connection || connection.id !== owned.id || connection.broadcasterId !== owned.broadcasterId || connection.status !== "connected") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      matchExpectedNativeChannel(connection,expectedBroadcasterId);
      const scopes = safeScopes(connection.scopesJson);
      const isModerator = kind === "moderators";
      const canManage = isModerator ? scopes.includes(TWITCH_MODERATOR_MANAGE_SCOPE) : scopes.includes(TWITCH_VIP_MANAGE_SCOPE);
      const canRead = isModerator
        ? scopes.includes(TWITCH_MODERATOR_READ_SCOPE) || canManage
        : scopes.includes(TWITCH_VIP_READ_SCOPE) || canManage;
      if (request.method === "GET" ? !canRead : !canManage) return error("TWITCH_CHANNEL_ROLES_SCOPE_REQUIRED", 403);
      const accessToken = await getValidTwitchAccessToken(env, siteId, access.user.id, connection.id);
      const apiInput = { clientId: env.TWITCH_CLIENT_ID ?? "", accessToken, broadcasterId: connection.broadcasterId };
      if (request.method === "GET") return await fencedTwitchRead(request,env,access,connection,accessToken,()=>readTwitchChannelRoles({ ...apiInput, kind: kind!, cursor,userIds,first }));
      if (mutation!.userId === connection.broadcasterId) return error("TWITCH_CHANNEL_ROLES_INVALID_REQUEST", 400);
      const guard=await nativeTwitchWriteGuard(request,env,access,connection,accessToken,(isModerator?TWITCH_MODERATOR_MANAGE_SCOPE:TWITCH_VIP_MANAGE_SCOPE),"TWITCH_CHANNEL_ROLES_SCOPE_REQUIRED");
      await mutateTwitchChannelRole({...apiInput,...mutation!,beforeWrite:guard.beforeWrite(`integration.twitch.channel_role.${mutation!.kind}.${mutation!.operation}_requested`,{kind:mutation!.kind,operation:mutation!.operation})});
      await guard.afterWrite();
      return ok({ changed: true, kind: mutation!.kind, operation: mutation!.operation });
    } catch (cause) {
      if(cause instanceof NativeTwitchWriteDenied)return cause.response;
      const code = cause instanceof Error ? cause.message : "TWITCH_CHANNEL_ROLES_UNAVAILABLE";
      if (code === "INTEGRATION_CONNECTION_NOT_FOUND" || code === "TWITCH_CONNECTION_NOT_FOUND") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      if (code === "TWITCH_CHANNEL_ROLES_INVALID_REQUEST") return error(code, 400);
      if (code === "TWITCH_CHANNEL_ROLES_SCOPE_REQUIRED") return error(code, 403);
      if (code === "TWITCH_CHANNEL_ROLES_FORBIDDEN") return error(code, 403);
      if (code === "TWITCH_CHANNEL_ROLES_NOT_FOUND") return error(code, 404);
      if (code === "TWITCH_CHANNEL_ROLES_CONFLICT") return error(code, 409);
      if (code === "TWITCH_CHANNEL_ROLES_PROVIDER_REJECTED") return error(code, 400);
      if (code === "TWITCH_CHANNEL_ROLES_RATE_LIMITED") return error(code, 429);
      if (code === "TWITCH_CHANNEL_ROLES_AUTHORIZATION_FAILED" || code === "TWITCH_ACCESS_TOKEN_INVALID" || code === "TWITCH_REAUTHORIZATION_REQUIRED") return error("TWITCH_REAUTHORIZATION_REQUIRED", 401);
      if (code === "TWITCH_CHANNEL_ROLES_INVALID_RESPONSE" || code === "TWITCH_CHANNEL_ROLES_RESULT_UNCONFIRMED") return error(code, 502);
      return error("TWITCH_CHANNEL_ROLES_UNAVAILABLE", 502);
    }
  }
  if (action === "chat-message") {
    if (provider !== "twitch") return error("INTEGRATION_ACTION_NOT_FOUND", 404);
    if (request.method !== "POST") return error("METHOD_NOT_ALLOWED", 405);
    if (!sameOrigin(request)) return error("CSRF_ORIGIN_INVALID", 403);
    const parsed = await readBoundedJson(request);
    if (!parsed.ok) return parsed.status === 413 ? error("REQUEST_TOO_LARGE", 413) : error("INVALID_JSON", 400);
    const input = parsed.value && typeof parsed.value === "object" && !Array.isArray(parsed.value)
      ? normalizeTwitchChatMessage((parsed.value as Record<string, unknown>).message) : null;
    if (!input) return error("TWITCH_CHAT_MESSAGE_INVALID_REQUEST", 400);
    const body = parsed.value as Record<string, unknown>;
    if (body.pin !== undefined && typeof body.pin !== "boolean") return error("TWITCH_CHAT_MESSAGE_INVALID_REQUEST", 400);
    const pin = body.pin === true;
    try {
      const owned = await getOwnedTwitchConnection(env, siteId, access.user.id);
      if (!owned || owned.status !== "connected" || !(await assertTwitchConnectionOwnership(env, siteId, access.user.id, owned.id))) return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      const connection = await getTwitchConnection(env, access.user.id, siteId);
      if (!connection || connection.id !== owned.id || connection.broadcasterId !== owned.broadcasterId || connection.status !== "connected") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      const scopes = safeScopes(connection.scopesJson);
      if (!scopes.includes(TWITCH_CHAT_WRITE_SCOPE)) return error("TWITCH_CHAT_MESSAGE_SCOPE_REQUIRED", 403);
      if (pin && !scopes.includes(TWITCH_CHAT_PIN_SCOPE)) return error("TWITCH_CHAT_PIN_SCOPE_REQUIRED", 403);
      const accessToken = await getValidTwitchAccessToken(env, siteId, access.user.id, connection.id);
      // Audit intent without storing message content; do not retry an uncertain provider write.
      await env.DB.batch([auditStatement(env, access.user.id, pin ? "integration.twitch.chat_message.send_and_pin_requested" : "integration.twitch.chat_message.send_requested", "twitch_channel", `${siteId}:${connection.broadcasterId}`, { messageLength: [...input].length, pinRequested: pin })]);
      return ok(await sendTwitchChatMessage({ clientId: env.TWITCH_CLIENT_ID ?? "", accessToken,
        broadcasterId: connection.broadcasterId, senderId: connection.broadcasterId, message: input, pin }));
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : "TWITCH_CHAT_MESSAGE_UNAVAILABLE";
      if (code === "INTEGRATION_CONNECTION_NOT_FOUND" || code === "TWITCH_CONNECTION_NOT_FOUND") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      if (code === "TWITCH_CHAT_MESSAGE_INVALID_REQUEST") return error(code, 400);
      if (code === "TWITCH_CHAT_MESSAGE_SCOPE_REQUIRED") return error(code, 403);
      if (code === "TWITCH_CHAT_PIN_SCOPE_REQUIRED") return error(code, 403);
      if (code === "TWITCH_CHAT_MESSAGE_FORBIDDEN") return error(code, 403);
      if (code === "TWITCH_CHAT_MESSAGE_NOT_FOUND") return error(code, 404);
      if (code === "TWITCH_CHAT_MESSAGE_RATE_LIMITED") return error(code, 429);
      if (code === "TWITCH_CHAT_MESSAGE_PROVIDER_REJECTED") return error(code, 409);
      if (code === "TWITCH_CHAT_MESSAGE_AUTHORIZATION_FAILED" || code === "TWITCH_ACCESS_TOKEN_INVALID" || code === "TWITCH_REAUTHORIZATION_REQUIRED") return error("TWITCH_REAUTHORIZATION_REQUIRED", 401);
      if (code === "TWITCH_CHAT_MESSAGE_RESULT_UNCONFIRMED") return error(code, 502);
      return error("TWITCH_CHAT_MESSAGE_UNAVAILABLE", 502);
    }
  }
  if (action === "chat-announcement") {
    if (provider !== "twitch") return error("INTEGRATION_ACTION_NOT_FOUND", 404);
    if (request.method !== "POST") return error("METHOD_NOT_ALLOWED", 405);
    if (!sameOrigin(request)) return error("CSRF_ORIGIN_INVALID", 403);
    const parsed = await readBoundedJson(request);
    if (!parsed.ok) return parsed.status === 413 ? error("REQUEST_TOO_LARGE", 413) : error("INVALID_JSON", 400);
    const input = normalizeTwitchChatAnnouncement(parsed.value);
    if (!input) return error("TWITCH_CHAT_ANNOUNCEMENT_INVALID_REQUEST", 400);
    try {
      const owned = await getOwnedTwitchConnection(env, siteId, access.user.id);
      if (!owned || owned.status !== "connected" || !(await assertTwitchConnectionOwnership(env, siteId, access.user.id, owned.id))) return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      const connection = await getTwitchConnection(env, access.user.id, siteId);
      if (!connection || connection.id !== owned.id || connection.broadcasterId !== owned.broadcasterId || connection.status !== "connected") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      if (!safeScopes(connection.scopesJson).includes(TWITCH_CHAT_ANNOUNCEMENT_SCOPE)) return error("TWITCH_CHAT_ANNOUNCEMENT_SCOPE_REQUIRED", 403);
      const accessToken = await getValidTwitchAccessToken(env, siteId, access.user.id, connection.id);
      // Keep an intent-only audit: announcement text and tokens must never enter logs.
      await env.DB.batch([auditStatement(env, access.user.id, "integration.twitch.chat_announcement.send_requested", "twitch_channel", siteId + ":" + connection.broadcasterId, { messageLength: [...input.message].length, color: input.color })]);
      return ok(await sendTwitchChatAnnouncement({ clientId: env.TWITCH_CLIENT_ID ?? "", accessToken,
        broadcasterId: connection.broadcasterId, moderatorId: connection.broadcasterId, ...input }));
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : "TWITCH_CHAT_ANNOUNCEMENT_UNAVAILABLE";
      if (code === "INTEGRATION_CONNECTION_NOT_FOUND" || code === "TWITCH_CONNECTION_NOT_FOUND") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      if (code === "TWITCH_CHAT_ANNOUNCEMENT_INVALID_REQUEST") return error(code, 400);
      if (code === "TWITCH_CHAT_ANNOUNCEMENT_SCOPE_REQUIRED") return error(code, 403);
      if (code === "TWITCH_CHAT_ANNOUNCEMENT_FORBIDDEN") return error(code, 403);
      if (code === "TWITCH_CHAT_ANNOUNCEMENT_RATE_LIMITED") return error(code, 429);
      if (code === "TWITCH_CHAT_ANNOUNCEMENT_PROVIDER_REJECTED") return error(code, 409);
      if (code === "TWITCH_CHAT_ANNOUNCEMENT_AUTHORIZATION_FAILED" || code === "TWITCH_ACCESS_TOKEN_INVALID" || code === "TWITCH_REAUTHORIZATION_REQUIRED") return error("TWITCH_REAUTHORIZATION_REQUIRED", 401);
      if (code === "TWITCH_CHAT_ANNOUNCEMENT_RESULT_UNCONFIRMED") return error(code, 502);
      return error("TWITCH_CHAT_ANNOUNCEMENT_UNAVAILABLE", 502);
    }
  }
  if (action === "channel-points") {
    if (provider !== "twitch") return error("INTEGRATION_ACTION_NOT_FOUND", 404);
    if (request.method !== "GET" && request.method !== "POST") return error("METHOD_NOT_ALLOWED", 405);
    if (request.method === "POST" && !sameOrigin(request)) return error("CSRF_ORIGIN_INVALID", 403);

    let body: Record<string, unknown> | null = null;
    let expectedBroadcasterId:string|undefined;
    if (request.method === "POST") {
      const parsed = await readBoundedJson(request);
      if (!parsed.ok) return parsed.status === 413 ? error("REQUEST_TOO_LARGE", 413) : error("INVALID_JSON", 400);
      if (!parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) return error("TWITCH_REDEMPTIONS_INVALID_REQUEST", 400);
      const confirmed=confirmedNativeWrite(request,siteId,parsed.value);if(confirmed instanceof Response)return confirmed;
      body=confirmed.body;expectedBroadcasterId=confirmed.expectedBroadcasterId;
    }

    try {
      const owned = await getOwnedTwitchConnection(env, siteId, access.user.id);
      if (!owned || owned.status !== "connected" || !(await assertTwitchConnectionOwnership(env, siteId, access.user.id, owned.id))) return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      const connection = await getTwitchConnection(env, access.user.id, siteId);
      if (!connection || connection.id !== owned.id || connection.broadcasterId !== owned.broadcasterId || connection.status !== "connected") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      matchExpectedNativeChannel(connection,expectedBroadcasterId);
      const grantedScopes = safeScopes(connection.scopesJson);
      const canManageRedemptions = grantedScopes.includes(TWITCH_REDEMPTIONS_MANAGE_SCOPE);
      const canReadRedemptions = canManageRedemptions || grantedScopes.includes(TWITCH_REDEMPTIONS_READ_SCOPE);
      if (request.method === "GET" ? !canReadRedemptions : !canManageRedemptions) return error("TWITCH_REDEMPTIONS_SCOPE_REQUIRED", 403);
      const accessToken = await getValidTwitchAccessToken(env, siteId, access.user.id, connection.id);
      const apiInput = { clientId: env.TWITCH_CLIENT_ID ?? "", accessToken, broadcasterId: connection.broadcasterId };

      if (request.method === "GET") {
        const query = new URL(request.url).searchParams;
        for(const key of query.keys())if(!["rewardId","status","after","sort"].includes(key)||query.getAll(key).length!==1)return error("TWITCH_REDEMPTIONS_INVALID_REQUEST",400);
        const rewardId = query.get("rewardId");
        if (!rewardId) { if(query.size)return error("TWITCH_REDEMPTIONS_INVALID_REQUEST",400); return await fencedTwitchRead(request,env,access,connection,accessToken,()=>readTwitchChannelPoints(apiInput)); }
        if(!normalizeTwitchRedemptionIds([rewardId])||(query.has("sort")&&!["OLDEST","NEWEST"].includes(query.get("sort")??"")))return error("TWITCH_REDEMPTIONS_INVALID_REQUEST",400);
        const redemptionStatus = normalizeTwitchRedemptionStatus(query.get("status") ?? "UNFULFILLED");
        if (!redemptionStatus) return error("TWITCH_REDEMPTIONS_INVALID_REQUEST", 400);
        return await fencedTwitchRead(request,env,access,connection,accessToken,async()=>({ redemptions: await readTwitchRewardRedemptions({ ...apiInput, rewardId, status: redemptionStatus,
          after: query.get("after") ?? undefined, sort: query.get("sort") === "NEWEST" ? "NEWEST" : "OLDEST" }) }));
      }

      const guard=await nativeTwitchWriteGuard(request,env,access,connection,accessToken,TWITCH_REDEMPTIONS_MANAGE_SCOPE,"TWITCH_REDEMPTIONS_SCOPE_REQUIRED");
      if (body?.action === "create") {
        const settings = normalizeTwitchRewardSettings(body.settings);
        if (!settings || settings.paused || Object.keys(body).some(key => !["action", "settings"].includes(key))) return error("TWITCH_REDEMPTIONS_INVALID_REQUEST", 400);
        const reward=await createTwitchCustomReward({...apiInput,settings,beforeWrite:guard.beforeWrite("integration.twitch.reward.create_requested", {
          cost: settings.cost, userInputRequired: settings.userInputRequired, maxPerStreamEnabled: settings.maxPerStreamEnabled,
          maxPerUserPerStreamEnabled: settings.maxPerUserPerStreamEnabled, globalCooldownEnabled: settings.globalCooldownEnabled
        })});
        await guard.afterWrite();return ok({reward});
      }

      if (body?.action === "update") {
        const rewardId = typeof body.rewardId === "string" ? body.rewardId : "";
        const settings = normalizeTwitchRewardSettings(body.settings);
        if (!normalizeTwitchRedemptionIds([rewardId]) || !settings || Object.keys(body).some(key => !["action", "rewardId", "settings"].includes(key))) return error("TWITCH_REDEMPTIONS_INVALID_REQUEST", 400);
        const reward=await updateTwitchCustomReward({...apiInput,rewardId,settings,beforeRead:guard.check,beforeWrite:guard.beforeWrite("integration.twitch.reward.update_requested",{rewardId})});
        await guard.afterWrite();return ok({reward});
      }

      if (body?.action === "delete") {
        if (typeof body.rewardId !== "string" || !normalizeTwitchRedemptionIds([body.rewardId]) || body.confirm !== true || Object.keys(body).some(key => !["action", "rewardId", "confirm"].includes(key))) return error("TWITCH_REDEMPTIONS_INVALID_REQUEST", 400);
        await deleteTwitchCustomReward({...apiInput,rewardId:body.rewardId,beforeRead:guard.check,beforeWrite:guard.beforeWrite("integration.twitch.reward.delete_requested",{rewardId:body.rewardId})});
        await guard.afterWrite();
        return ok({ deleted: true });
      }

      if (body?.action === "redemption-bulk-status") {
        const status=body.status,ids=normalizeTwitchRedemptionIds(body.redemptionIds),rewardId=body.rewardId;
        if(typeof rewardId!=="string"||!normalizeTwitchRedemptionIds([rewardId])||!ids||(status!=="FULFILLED"&&status!=="CANCELED")||body.confirm!==true||Object.keys(body).some(key=>!["action","rewardId","redemptionIds","status","confirm"].includes(key)))return error("TWITCH_REDEMPTIONS_INVALID_REQUEST",400);
        const bulk=await updateTwitchRedemptionsBulk({...apiInput,rewardId,redemptionIds:ids,status,beforeRead:guard.check,
          beforeWrite:guard.beforeWrite("integration.twitch.redemption.bulk_status_requested",{status,count:ids.length})});
        await guard.afterWrite();return ok({bulk});
      }
      if (body?.action === "redemption-status") {
        const status = body.status;
        if (typeof body.rewardId !== "string" || typeof body.redemptionId !== "string" || !normalizeTwitchRedemptionIds([body.rewardId]) || !normalizeTwitchRedemptionIds([body.redemptionId]) || (status !== "FULFILLED" && status !== "CANCELED") || body.confirm !== true ||
          Object.keys(body).some(key => !["action", "rewardId", "redemptionId", "status", "confirm"].includes(key))) return error("TWITCH_REDEMPTIONS_INVALID_REQUEST", 400);
        const redemption=await updateTwitchRedemptionStatus({...apiInput,rewardId:body.rewardId,redemptionId:body.redemptionId,status,beforeRead:guard.check,beforeWrite:guard.beforeWrite("integration.twitch.redemption.status_requested",{status})});
        await guard.afterWrite();return ok({redemption});
      }
      return error("TWITCH_REDEMPTIONS_INVALID_REQUEST", 400);
    } catch (cause) {
      if(cause instanceof NativeTwitchWriteDenied)return cause.response;
      const code = cause instanceof Error ? cause.message : "TWITCH_REDEMPTIONS_UNAVAILABLE";
      if (code === "INTEGRATION_CONNECTION_NOT_FOUND" || code === "TWITCH_CONNECTION_NOT_FOUND") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      if (code === "TWITCH_REDEMPTIONS_SCOPE_REQUIRED") return error(code, 403);
      if (code === "TWITCH_REDEMPTIONS_INVALID_REQUEST" || code === "TWITCH_REDEMPTIONS_CURSOR_INVALID") return error(code, 400);
      if (code === "TWITCH_REDEMPTIONS_NOT_MANAGEABLE" || code === "TWITCH_REDEMPTIONS_FORBIDDEN") return error("TWITCH_REDEMPTIONS_NOT_MANAGEABLE", 403);
      if (code === "TWITCH_REDEMPTION_NOT_PENDING") return error(code, 409);
      if (code === "TWITCH_REDEMPTIONS_NOT_FOUND") return error(code, 404);
      if (code === "TWITCH_REDEMPTIONS_PROVIDER_REJECTED") return error(code, 409);
      if (code === "TWITCH_REDEMPTIONS_RATE_LIMITED") return error(code, 429);
      if (code === "TWITCH_REDEMPTIONS_AUTHORIZATION_FAILED" || code === "TWITCH_ACCESS_TOKEN_INVALID" || code === "TWITCH_REAUTHORIZATION_REQUIRED") return error("TWITCH_REAUTHORIZATION_REQUIRED", 401);
      if (code === "TWITCH_REDEMPTIONS_RESULT_UNCONFIRMED") return error(code, 502);
      return error(code === "TWITCH_REDEMPTIONS_TIMEOUT" ? code : "TWITCH_REDEMPTIONS_UNAVAILABLE", 502);
    }
  }
  if (action === "polls") {
    if (provider !== "twitch") return error("INTEGRATION_ACTION_NOT_FOUND", 404);
    if (request.method !== "GET" && request.method !== "POST") return error("METHOD_NOT_ALLOWED", 405);
    if (request.method === "POST" && !sameOrigin(request)) return error("CSRF_ORIGIN_INVALID", 403);

    let body: Record<string, unknown> | null = null;
    let expectedBroadcasterId:string|undefined;
    if (request.method === "POST") {
      const parsed = await readBoundedJson(request);
      if (!parsed.ok) return parsed.status === 413 ? error("REQUEST_TOO_LARGE", 413) : error("INVALID_JSON", 400);
      if (!parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) return error("TWITCH_POLL_INVALID_REQUEST", 400);
      const confirmed=confirmedNativeWrite(request,siteId,parsed.value);if(confirmed instanceof Response)return confirmed;
      body=confirmed.body;expectedBroadcasterId=confirmed.expectedBroadcasterId;
    }

    try {
      const owned = await getOwnedTwitchConnection(env, siteId, access.user.id);
      if (!owned || owned.status !== "connected" || !(await assertTwitchConnectionOwnership(env, siteId, access.user.id, owned.id))) return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      const connection = await getTwitchConnection(env, access.user.id, siteId);
      if (!connection || connection.id !== owned.id || connection.broadcasterId !== owned.broadcasterId || connection.status !== "connected") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      matchExpectedNativeChannel(connection,expectedBroadcasterId);
      const granted=safeScopes(connection.scopesJson);
      if (!(granted.includes(TWITCH_POLL_MANAGE_SCOPE)||(request.method==="GET"&&granted.includes(TWITCH_POLL_READ_SCOPE)))) return error("TWITCH_POLL_SCOPE_REQUIRED", 403);
      const accessToken = await getValidTwitchAccessToken(env, siteId, access.user.id, connection.id);
      const apiInput = { clientId: env.TWITCH_CLIENT_ID ?? "", accessToken, broadcasterId: connection.broadcasterId };

      if (request.method === "GET") {
        const params=new URL(request.url).searchParams;
        for(const key of params.keys())if(!["after","id","first"].includes(key)||(key!=="id"&&params.getAll(key).length!==1))return error("TWITCH_POLL_INVALID_REQUEST",400);
        const cursor=params.get("after")??undefined;
        const ids=params.has("id")?params.getAll("id"):undefined;
        const rawFirst=params.get("first");
        if(rawFirst!==null&&!/^\d{1,2}$/u.test(rawFirst))return error("TWITCH_POLL_INVALID_REQUEST",400);
        const first=rawFirst===null?undefined:Number(rawFirst);
        return await fencedTwitchRead(request,env,access,connection,accessToken,()=>readTwitchPolls({ ...apiInput, after: cursor, ids, first }));
      }

      const guard=await nativeTwitchWriteGuard(request,env,access,connection,accessToken,TWITCH_POLL_MANAGE_SCOPE,"TWITCH_POLL_SCOPE_REQUIRED");
      if (body?.action === "create") {
        const poll = normalizeTwitchPollCreate({
          title: body.title,
          choices: body.choices,
          duration: body.duration,
          channelPointsVotingEnabled: body.channelPointsVotingEnabled,
          channelPointsPerVote: body.channelPointsPerVote
        });
        if (!poll || Object.keys(body).some(key => !["action", "title", "choices", "duration", "channelPointsVotingEnabled", "channelPointsPerVote"].includes(key))) return error("TWITCH_POLL_INVALID_REQUEST", 400);
        // Audit only bounded intent. Poll text and outcome names may contain
        // sensitive community content and are never written to our logs.
        const created=await createTwitchPoll({...apiInput,poll,beforeWrite:guard.beforeWrite("integration.twitch.poll.create_requested",{
          choiceCount: poll.choices.length, duration: poll.duration, channelPointsVotingEnabled: poll.channelPointsVotingEnabled
        })});
        await guard.afterWrite();return ok({poll:created});
      }

      if (body?.action === "end") {
        const poll = normalizeTwitchPollEnd({ id: body.id, status: body.status });
        if (!poll || Object.keys(body).some(key => !["action", "id", "status"].includes(key))) return error("TWITCH_POLL_INVALID_REQUEST", 400);
        const updated=await endTwitchPoll({...apiInput,poll,beforeRead:guard.check,beforeWrite:guard.beforeWrite("integration.twitch.poll.end_requested",{status:poll.status})});
        await guard.afterWrite();return ok({poll:updated});
      }
      return error("TWITCH_POLL_INVALID_REQUEST", 400);
    } catch (cause) {
      if(cause instanceof NativeTwitchWriteDenied)return cause.response;
      const code = cause instanceof Error ? cause.message : "TWITCH_POLL_UNAVAILABLE";
      if (code === "INTEGRATION_CONNECTION_NOT_FOUND" || code === "TWITCH_CONNECTION_NOT_FOUND") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      if (code === "TWITCH_POLL_SCOPE_REQUIRED") return error(code, 403);
      if (code === "TWITCH_POLL_INVALID_REQUEST" || code === "TWITCH_POLL_CURSOR_INVALID") return error(code, 400);
      if (code === "TWITCH_POLL_NOT_ACTIVE") return error(code, 409);
      if (code === "TWITCH_POLL_NOT_FOUND") return error(code, 404);
      if (code === "TWITCH_POLL_PROVIDER_REJECTED") return error(code, 409);
      if (code === "TWITCH_POLL_RATE_LIMITED") return error(code, 429);
      if (code === "TWITCH_POLL_AUTHORIZATION_FAILED" || code === "TWITCH_ACCESS_TOKEN_INVALID" || code === "TWITCH_REAUTHORIZATION_REQUIRED") return error("TWITCH_REAUTHORIZATION_REQUIRED", 401);
      if (code === "TWITCH_POLL_RESULT_UNCONFIRMED") return error(code, 502);
      return error(code === "TWITCH_POLL_TIMEOUT" ? code : "TWITCH_POLL_UNAVAILABLE", 502);
    }
  }
  if (action === "predictions") {
    if (provider !== "twitch") return error("INTEGRATION_ACTION_NOT_FOUND", 404);
    if (request.method !== "GET" && request.method !== "POST") return error("METHOD_NOT_ALLOWED", 405);
    if (request.method === "POST" && !sameOrigin(request)) return error("CSRF_ORIGIN_INVALID", 403);

    let body: Record<string, unknown> | null = null;
    let expectedBroadcasterId:string|undefined;
    if (request.method === "POST") {
      const parsed = await readBoundedJson(request);
      if (!parsed.ok) return parsed.status === 413 ? error("REQUEST_TOO_LARGE", 413) : error("INVALID_JSON", 400);
      if (!parsed.value || typeof parsed.value !== "object" || Array.isArray(parsed.value)) return error("TWITCH_PREDICTION_INVALID_REQUEST", 400);
      const confirmed=confirmedNativeWrite(request,siteId,parsed.value);if(confirmed instanceof Response)return confirmed;
      body=confirmed.body;expectedBroadcasterId=confirmed.expectedBroadcasterId;
    }

    try {
      const owned = await getOwnedTwitchConnection(env, siteId, access.user.id);
      if (!owned || owned.status !== "connected" || !(await assertTwitchConnectionOwnership(env, siteId, access.user.id, owned.id))) return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      const connection = await getTwitchConnection(env, access.user.id, siteId);
      if (!connection || connection.id !== owned.id || connection.broadcasterId !== owned.broadcasterId || connection.status !== "connected") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      matchExpectedNativeChannel(connection,expectedBroadcasterId);
      const granted=safeScopes(connection.scopesJson);
      if (!(granted.includes(TWITCH_PREDICTION_MANAGE_SCOPE)||(request.method==="GET"&&granted.includes(TWITCH_PREDICTION_READ_SCOPE)))) return error("TWITCH_PREDICTION_SCOPE_REQUIRED", 403);
      const accessToken = await getValidTwitchAccessToken(env, siteId, access.user.id, connection.id);
      const apiInput = { clientId: env.TWITCH_CLIENT_ID ?? "", accessToken, broadcasterId: connection.broadcasterId };

      if (request.method === "GET") {
        const params=new URL(request.url).searchParams;
        for(const key of params.keys())if(!["after","id","first"].includes(key)||(key!=="id"&&params.getAll(key).length!==1))return error("TWITCH_PREDICTION_INVALID_REQUEST",400);
        const cursor=params.get("after")??undefined;
        const ids=params.has("id")?params.getAll("id"):undefined;
        const rawFirst=params.get("first");
        if(rawFirst!==null&&!/^\d{1,2}$/u.test(rawFirst))return error("TWITCH_PREDICTION_INVALID_REQUEST",400);
        const first=rawFirst===null?undefined:Number(rawFirst);
        return await fencedTwitchRead(request,env,access,connection,accessToken,()=>readTwitchPredictions({ ...apiInput, after: cursor, ids, first }));
      }

      const guard=await nativeTwitchWriteGuard(request,env,access,connection,accessToken,TWITCH_PREDICTION_MANAGE_SCOPE,"TWITCH_PREDICTION_SCOPE_REQUIRED");
      if (body?.action === "create") {
        const prediction = normalizeTwitchPredictionCreate({ title: body.title, outcomes: body.outcomes, window: body.window });
        if (!prediction || Object.keys(body).some(key => !["action", "title", "outcomes", "window"].includes(key))) return error("TWITCH_PREDICTION_INVALID_REQUEST", 400);
        const created=await createTwitchPrediction({...apiInput,prediction,beforeWrite:guard.beforeWrite("integration.twitch.prediction.create_requested",{
          outcomeCount: prediction.outcomes.length, window: prediction.window
        })});
        await guard.afterWrite();return ok({prediction:created});
      }

      if (body?.action === "end") {
        const prediction = normalizeTwitchPredictionEnd({ id: body.id, status: body.status, ...(body.winningOutcomeId !== undefined ? { winningOutcomeId: body.winningOutcomeId } : {}) });
        if (!prediction || Object.keys(body).some(key => !["action", "id", "status", "winningOutcomeId"].includes(key))) return error("TWITCH_PREDICTION_INVALID_REQUEST", 400);
        const updated=await endTwitchPrediction({...apiInput,prediction,beforeRead:guard.check,beforeWrite:guard.beforeWrite("integration.twitch.prediction.end_requested",{status:prediction.status})});
        await guard.afterWrite();return ok({prediction:updated});
      }
      return error("TWITCH_PREDICTION_INVALID_REQUEST", 400);
    } catch (cause) {
      if(cause instanceof NativeTwitchWriteDenied)return cause.response;
      const code = cause instanceof Error ? cause.message : "TWITCH_PREDICTION_UNAVAILABLE";
      if (code === "INTEGRATION_CONNECTION_NOT_FOUND" || code === "TWITCH_CONNECTION_NOT_FOUND") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      if (code === "TWITCH_PREDICTION_SCOPE_REQUIRED") return error(code, 403);
      if (code === "TWITCH_PREDICTION_INVALID_REQUEST" || code === "TWITCH_PREDICTION_CURSOR_INVALID") return error(code, 400);
      if (code === "TWITCH_PREDICTION_OUTCOME_NOT_FOUND" || code === "TWITCH_PREDICTION_INVALID_TRANSITION") return error(code, 409);
      if (code === "TWITCH_PREDICTION_NOT_FOUND") return error(code, 404);
      if (code === "TWITCH_PREDICTION_PROVIDER_REJECTED") return error(code, 409);
      if (code === "TWITCH_PREDICTION_RATE_LIMITED") return error(code, 429);
      if (code === "TWITCH_REAUTHORIZATION_REQUIRED") return error(code, 401);
      if (code === "TWITCH_PREDICTION_RESULT_UNCONFIRMED") return error(code, 502);
      return error(code === "TWITCH_PREDICTION_TIMEOUT" ? code : "TWITCH_PREDICTION_UNAVAILABLE", 502);
    }
  }
  if (action === "clips") {
    if (provider !== "twitch") return error("INTEGRATION_ACTION_NOT_FOUND", 404);
    if (request.method !== "POST") return error("METHOD_NOT_ALLOWED", 405);
    if (!sameOrigin(request)) return error("CSRF_ORIGIN_INVALID", 403);
    const parsedBody = await readBoundedJson(request);
    if (!parsedBody.ok) return parsedBody.status === 413 ? error("REQUEST_TOO_LARGE", 413) : error("INVALID_JSON", 400);
    const clipInput = normalizeTwitchClipInput(parsedBody.value);
    if (!clipInput) return error("TWITCH_CLIP_INVALID_REQUEST", 400);
    try {
      const owned = await getOwnedTwitchConnection(env, siteId, access.user.id);
      if (!owned || owned.status !== "connected" || !(await assertTwitchConnectionOwnership(env, siteId, access.user.id, owned.id))) return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      const connection = await getTwitchConnection(env, access.user.id, siteId);
      if (!connection || connection.id !== owned.id || connection.broadcasterId !== owned.broadcasterId || connection.status !== "connected") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      if (!safeScopes(connection.scopesJson).includes(TWITCH_CLIP_EDIT_SCOPE)) return error("TWITCH_CLIP_SCOPE_REQUIRED", 403);
      // Unlike the read-only insights fallback, creating a clip requires a
      // freshly validated user token and never an app token.
      const accessToken = await getValidTwitchAccessToken(env, siteId, access.user.id, connection.id);
      // Keep only bounded intent metadata. Titles and Twitch's temporary edit
      // URL are not persisted in audit logs.
      await env.DB.batch([auditStatement(env, access.user.id, "integration.twitch.clip.create_requested", "twitch_channel", `${siteId}:${connection.broadcasterId}`, { titleProvided: Boolean(clipInput.title), duration: clipInput.duration })]);
      const clip = await createTwitchClip({ clientId: env.TWITCH_CLIENT_ID ?? "", accessToken, broadcasterId: connection.broadcasterId, broadcasterLogin: connection.broadcasterLogin, clip: clipInput });
      return ok({ clip });
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : "TWITCH_CLIP_UNAVAILABLE";
      if (code === "INTEGRATION_CONNECTION_NOT_FOUND" || code === "TWITCH_CONNECTION_NOT_FOUND") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      if (code === "TWITCH_CLIP_SCOPE_REQUIRED") return error(code, 403);
      if (code === "TWITCH_CLIP_INVALID_REQUEST") return error(code, 400);
      if (code === "TWITCH_CLIP_AUTHORIZATION_FAILED" || code === "TWITCH_ACCESS_TOKEN_INVALID" || code === "TWITCH_REAUTHORIZATION_REQUIRED") return error("TWITCH_REAUTHORIZATION_REQUIRED", 401);
      if (code === "TWITCH_CLIP_RATE_LIMITED") return error(code, 429);
      if (code === "TWITCH_CLIP_REQUEST_REJECTED") return error(code, 422);
      if (code === "TWITCH_CLIP_NOT_AVAILABLE") return error(code, 409);
      if (code === "TWITCH_CLIP_RESULT_UNCONFIRMED") return error(code, 502);
      return error("TWITCH_CLIP_UNAVAILABLE", 502);
    }
  }
  if (action === "vod-clips") {
    if (provider !== "twitch") return error("INTEGRATION_ACTION_NOT_FOUND", 404);
    if (request.method !== "POST") return error("METHOD_NOT_ALLOWED", 405);
    if (!sameOrigin(request)) return error("CSRF_ORIGIN_INVALID", 403);
    const parsedBody = await readBoundedJson(request);
    if (!parsedBody.ok) return parsedBody.status === 413 ? error("REQUEST_TOO_LARGE", 413) : error("INVALID_JSON", 400);
    const clipInput = normalizeTwitchVodClipInput(parsedBody.value);
    if (!clipInput) return error("TWITCH_VOD_CLIP_INVALID_REQUEST", 400);
    try {
      const owned = await getOwnedTwitchConnection(env, siteId, access.user.id);
      if (!owned || owned.status !== "connected" || !(await assertTwitchConnectionOwnership(env, siteId, access.user.id, owned.id))) return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      const connection = await getTwitchConnection(env, access.user.id, siteId);
      if (!connection || connection.id !== owned.id || connection.broadcasterId !== owned.broadcasterId || connection.status !== "connected") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      if (!safeScopes(connection.scopesJson).includes(TWITCH_CLIP_FROM_VOD_SCOPE)) return error("TWITCH_VOD_CLIP_SCOPE_REQUIRED", 403);
      const accessToken = await getValidTwitchAccessToken(env, siteId, access.user.id, connection.id);
      await env.DB.batch([auditStatement(env, access.user.id, "integration.twitch.vod_clip.create_requested", "twitch_channel", `${siteId}:${connection.broadcasterId}`, { duration: clipInput.duration, vodOffset: clipInput.vodOffset })]);
      const clip = await createTwitchVodClip({ clientId: env.TWITCH_CLIENT_ID ?? "", accessToken, broadcasterId: connection.broadcasterId, broadcasterLogin: connection.broadcasterLogin, vodClip: clipInput });
      return ok({ clip });
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : "TWITCH_VOD_CLIP_UNAVAILABLE";
      if (code === "INTEGRATION_CONNECTION_NOT_FOUND" || code === "TWITCH_CONNECTION_NOT_FOUND") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      if (code === "TWITCH_VOD_CLIP_SCOPE_REQUIRED") return error(code, 403);
      if (code === "TWITCH_VOD_CLIP_INVALID_REQUEST") return error(code, 400);
      if (code === "TWITCH_VOD_CLIP_INVALID_RESPONSE") return error(code, 502);
      if (code === "TWITCH_VOD_CLIP_AUTHORIZATION_FAILED" || code === "TWITCH_ACCESS_TOKEN_INVALID" || code === "TWITCH_REAUTHORIZATION_REQUIRED") return error("TWITCH_REAUTHORIZATION_REQUIRED", 401);
      if (code === "TWITCH_VOD_CLIP_RATE_LIMITED") return error(code, 429);
      if (code === "TWITCH_VOD_CLIP_REQUEST_REJECTED") return error(code, 422);
      if (code === "TWITCH_VOD_CLIP_NOT_AVAILABLE") return error(code, 409);
      if (code === "TWITCH_VOD_CLIP_RESULT_UNCONFIRMED") return error(code, 502);
      return error("TWITCH_VOD_CLIP_UNAVAILABLE", 502);
    }
  }
  if (action === "schedule" || action === "schedule-vacation") {
    if (provider !== "twitch") return error("INTEGRATION_ACTION_NOT_FOUND", 404);
    const authorizeSchedule = async (requireManageScope = false,expectedBroadcasterId?:string) => {
      const owned = await getOwnedTwitchConnection(env, siteId, access.user.id);
      if (!owned || owned.status !== "connected" || !(await assertTwitchConnectionOwnership(env, siteId, access.user.id, owned.id))) throw new Error("INTEGRATION_CONNECTION_NOT_FOUND");
      const connection = await getTwitchConnection(env, access.user.id, siteId);
      if (!connection || connection.id !== owned.id || connection.broadcasterId !== owned.broadcasterId || connection.status !== "connected") throw new Error("INTEGRATION_CONNECTION_NOT_FOUND");
      matchExpectedNativeChannel(connection,expectedBroadcasterId);
      if (requireManageScope && !safeScopes(connection.scopesJson).includes(TWITCH_SCHEDULE_MANAGE_SCOPE)) throw new Error("TWITCH_SCHEDULE_SCOPE_REQUIRED");
      const accessToken = await getValidTwitchAccessToken(env, siteId, access.user.id, connection.id);
      return { connection, accessToken };
    };
    const mapScheduleFailure = (cause: unknown): Response => {
      if(cause instanceof NativeTwitchWriteDenied)return cause.response;
      const code = cause instanceof Error ? cause.message : "TWITCH_SCHEDULE_UNAVAILABLE";
      if (["INTEGRATION_CONNECTION_NOT_FOUND", "TWITCH_CONNECTION_NOT_FOUND"].includes(code)) return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      if (code === "TWITCH_SCHEDULE_SCOPE_REQUIRED") return error(code, 403);
      if (code === "TWITCH_SCHEDULE_FORBIDDEN") return error(code, 403);
      if (code === "TWITCH_SCHEDULE_INVALID_REQUEST") return error(code, 400);
      if (code === "TWITCH_SCHEDULE_NOT_FOUND") return error(code, 404);
      if (code === "TWITCH_SCHEDULE_RECURRING_START_IMMUTABLE" || code === "TWITCH_SCHEDULE_STARTED" || code === "TWITCH_SCHEDULE_RECURRING_CANCEL_CONFIRM_REQUIRED" || code === "TWITCH_SCHEDULE_RECURRING_EDIT_CONFIRM_REQUIRED") return error(code, 409);
      if (code === "TWITCH_SCHEDULE_RATE_LIMITED") return error(code, 429);
      if (["TWITCH_SCHEDULE_AUTHORIZATION_FAILED", "TWITCH_ACCESS_TOKEN_INVALID", "TWITCH_REAUTHORIZATION_REQUIRED"].includes(code)) return error("TWITCH_REAUTHORIZATION_REQUIRED", 401);
      if (code === "TWITCH_SCHEDULE_RESULT_UNCONFIRMED") return error(code, 502);
      if (code === "TWITCH_SCHEDULE_TIMEOUT") return error(code, 504);
      return error(code === "TWITCH_SCHEDULE_INVALID_RESPONSE" ? code : "TWITCH_SCHEDULE_UNAVAILABLE", 502);
    };
    if (action === "schedule" && request.method === "GET") {
      try {
        const { connection, accessToken } = await authorizeSchedule();
        const params=new URL(request.url).searchParams;
        for(const key of params.keys())if(!["cursor","start_time","id","first"].includes(key)||(key!=="id"&&params.getAll(key).length!==1))return error("TWITCH_SCHEDULE_INVALID_REQUEST",400);
        const cursor=params.get("cursor")??undefined,ids=params.has("id")?params.getAll("id"):undefined,startAt=params.get("start_time")??undefined;
        const rawFirst=params.get("first");
        if(rawFirst!==null&&!/^\d{1,2}$/u.test(rawFirst))return error("TWITCH_SCHEDULE_INVALID_REQUEST",400);
        const first=rawFirst===null?undefined:Number(rawFirst);
        return await fencedTwitchRead(request,env,access,connection,accessToken,async()=>({ schedule: await readTwitchChannelSchedule({ clientId: env.TWITCH_CLIENT_ID ?? "", accessToken, broadcasterId: connection.broadcasterId, cursor,ids,startAt,first }) }));
      } catch (cause) { return mapScheduleFailure(cause); }
    }
    if (action === "schedule-vacation" && request.method !== "POST") return error("METHOD_NOT_ALLOWED", 405);
    if (action === "schedule" && !["POST", "PATCH", "DELETE"].includes(request.method)) return error("METHOD_NOT_ALLOWED", 405);
    if (!sameOrigin(request)) return error("CSRF_ORIGIN_INVALID", 403);
    const parsedBody = await readBoundedJson(request);
    if (!parsedBody.ok) return parsedBody.status === 413 ? error("REQUEST_TOO_LARGE", 413) : error("INVALID_JSON", 400);
    const confirmation=confirmedNativeWrite(request,siteId,parsedBody.value);if(confirmation instanceof Response)return confirmation;
    const body=confirmation.body,expectedBroadcasterId=confirmation.expectedBroadcasterId;
    if (action === "schedule-vacation") {
      if (request.method !== "POST") return error("METHOD_NOT_ALLOWED", 405);
      const vacation = normalizeTwitchScheduleVacation(body);
      if (!vacation) return error("TWITCH_SCHEDULE_INVALID_REQUEST", 400);
      try {
        const { connection, accessToken } = await authorizeSchedule(true,expectedBroadcasterId);
        const guard=await nativeTwitchWriteGuard(request,env,access,connection,accessToken,TWITCH_SCHEDULE_MANAGE_SCOPE,"TWITCH_SCHEDULE_SCOPE_REQUIRED");
        await updateTwitchScheduleVacation({clientId:env.TWITCH_CLIENT_ID??"",accessToken,broadcasterId:connection.broadcasterId,vacation,
          beforeWrite:guard.beforeWrite("integration.twitch.schedule.vacation_requested",{enabled:vacation.enabled})});
        await guard.afterWrite();
        return ok({ vacationUpdated: vacation.enabled });
      } catch (cause) { return mapScheduleFailure(cause); }
    }
    if (request.method === "POST") {
      const segment = normalizeTwitchScheduleCreate(body);
      if (!segment) return error("TWITCH_SCHEDULE_INVALID_REQUEST", 400);
      try {
        const { connection, accessToken } = await authorizeSchedule(true,expectedBroadcasterId);
        const guard=await nativeTwitchWriteGuard(request,env,access,connection,accessToken,TWITCH_SCHEDULE_MANAGE_SCOPE,"TWITCH_SCHEDULE_SCOPE_REQUIRED");
        const created=await createTwitchScheduleSegment({clientId:env.TWITCH_CLIENT_ID??"",accessToken,broadcasterId:connection.broadcasterId,segment,
          beforeWrite:guard.beforeWrite("integration.twitch.schedule.segment_create_requested",{recurring:segment.isRecurring,categoryProvided:Boolean(segment.categoryId)})});
        await guard.afterWrite();
        return ok({ segment: created });
      } catch (cause) { return mapScheduleFailure(cause); }
    }
    if (request.method === "PATCH") {
      const update = normalizeTwitchScheduleUpdate(body);
      if (!update) return error("TWITCH_SCHEDULE_INVALID_REQUEST", 400);
      try {
        const { connection, accessToken } = await authorizeSchedule(true,expectedBroadcasterId);
        const guard=await nativeTwitchWriteGuard(request,env,access,connection,accessToken,TWITCH_SCHEDULE_MANAGE_SCOPE,"TWITCH_SCHEDULE_SCOPE_REQUIRED");
        const fields = ["title", "duration", "categoryId", "startAt", "isCanceled"].filter(field => field in update);
        await guard.check();
        await updateTwitchScheduleSegment({clientId:env.TWITCH_CLIENT_ID??"",accessToken,broadcasterId:connection.broadcasterId,update,
          beforeWrite:guard.beforeWrite("integration.twitch.schedule.segment_update_requested",{fields,seriesMayBeAffected:update.confirmRecurringSeriesEdit===true||update.isCanceled===true})});
        await guard.afterWrite();
        return ok({ updated: fields });
      } catch (cause) { return mapScheduleFailure(cause); }
    }
    if (request.method === "DELETE") {
      const record=body;
      const segmentId = record.segmentId;
      if (Object.keys(record).some(key => !["segmentId", "confirmSeriesDeletion"].includes(key)) || !isValidTwitchScheduleSegmentId(segmentId) || record.confirmSeriesDeletion !== true) {
        return error("TWITCH_SCHEDULE_INVALID_REQUEST", 400);
      }
      try {
        const { connection, accessToken } = await authorizeSchedule(true,expectedBroadcasterId);
        const guard=await nativeTwitchWriteGuard(request,env,access,connection,accessToken,TWITCH_SCHEDULE_MANAGE_SCOPE,"TWITCH_SCHEDULE_SCOPE_REQUIRED");
        await guard.check();
        await deleteTwitchScheduleSegment({clientId:env.TWITCH_CLIENT_ID??"",accessToken,broadcasterId:connection.broadcasterId,segmentId,
          verifyOwnedSegment:siteId!==DEFAULT_SITE_ID,beforeWrite:guard.beforeWrite("integration.twitch.schedule.segment_delete_requested",{seriesDeletionConfirmed:true})});
        await guard.afterWrite();
        return ok({ deleted: true });
      } catch (cause) { return mapScheduleFailure(cause); }
    }
    return error("METHOD_NOT_ALLOWED", 405);
  }
  if (action === "categories" || action === "broadcast" || action === "markers" || action === "commercial") {
    if (provider !== "twitch") return error("INTEGRATION_ACTION_NOT_FOUND", 404);
    const authorizeBroadcast = async (expectedBroadcasterId?:string) => {
      const owned = await getOwnedTwitchConnection(env, siteId, access.user.id);
      if (!owned || owned.status !== "connected" || !(await assertTwitchConnectionOwnership(env, siteId, access.user.id, owned.id))) {
        throw new Error("INTEGRATION_CONNECTION_NOT_FOUND");
      }
      const connection = await getTwitchConnection(env, access.user.id, siteId);
      if (!connection || connection.id !== owned.id || connection.broadcasterId !== owned.broadcasterId || connection.status !== "connected") throw new Error("INTEGRATION_CONNECTION_NOT_FOUND");
      matchExpectedNativeChannel(connection,expectedBroadcasterId);
      if (!safeScopes(connection.scopesJson).includes(TWITCH_BROADCAST_MANAGE_SCOPE)) throw new Error("TWITCH_BROADCAST_SCOPE_REQUIRED");
      // Mutation-capable actions always perform strict user-token validation;
      // the insights-only network fallback must never authorize writes.
      const accessToken = await getValidTwitchAccessToken(env, siteId, access.user.id, connection.id);
      return { connection, accessToken };
    };
    const mapBroadcastFailure = (cause: unknown): Response => {
      if(cause instanceof NativeTwitchWriteDenied)return cause.response;
      const code = cause instanceof Error ? cause.message : "TWITCH_BROADCAST_UNAVAILABLE";
      if (code === "INTEGRATION_CONNECTION_NOT_FOUND" || code === "TWITCH_CONNECTION_NOT_FOUND") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      if (code === "TWITCH_BROADCAST_SCOPE_REQUIRED") return error(code, 403);
      if (code === "TWITCH_CATEGORY_QUERY_INVALID" || code === "TWITCH_BROADCAST_INVALID_REQUEST") return error(code, 400);
      if (code === "TWITCH_BROADCAST_RATE_LIMITED") return error(code, 429);
      if (code === "TWITCH_BROADCAST_AUTHORIZATION_FAILED" || code === "TWITCH_ACCESS_TOKEN_INVALID" || code === "TWITCH_REAUTHORIZATION_REQUIRED") return error("TWITCH_REAUTHORIZATION_REQUIRED", 401);
      return error(code === "TWITCH_BROADCAST_TIMEOUT" ? code : "TWITCH_BROADCAST_UNAVAILABLE", 502);
    };
      if (action === "commercial") {
        if (request.method !== "POST") return error("METHOD_NOT_ALLOWED", 405);
        if (!sameOrigin(request)) return error("CSRF_ORIGIN_INVALID", 403);
        const parsedBody = await readBoundedJson(request);
        if (!parsedBody.ok) return parsedBody.status === 413 ? error("REQUEST_TOO_LARGE", 413) : error("INVALID_JSON", 400);
        const commercial = normalizeTwitchCommercialInput(parsedBody.value);
        if (!commercial) return error("TWITCH_COMMERCIAL_CONFIRMATION_OR_LENGTH_REQUIRED", 400);
        try {
          const owned = await getOwnedTwitchConnection(env, siteId, access.user.id);
          if (!owned || owned.status !== "connected" || !(await assertTwitchConnectionOwnership(env, siteId, access.user.id, owned.id))) {
            throw new Error("INTEGRATION_CONNECTION_NOT_FOUND");
          }
          const connection = await getTwitchConnection(env, access.user.id, siteId);
          if (!connection || connection.id !== owned.id || connection.broadcasterId !== owned.broadcasterId || connection.status !== "connected") throw new Error("INTEGRATION_CONNECTION_NOT_FOUND");
          if (!safeScopes(connection.scopesJson).includes(TWITCH_COMMERCIAL_SCOPE)) throw new Error("TWITCH_COMMERCIAL_SCOPE_REQUIRED");
          const accessToken = await getValidTwitchAccessToken(env, siteId, access.user.id, connection.id);
          // Record the bounded explicit intent before a visible, non-idempotent write.
          await env.DB.batch([auditStatement(env, access.user.id, "integration.twitch.commercial.start_requested", "twitch_channel", `${siteId}:${connection.broadcasterId}`, { length: commercial.length })]);
          const result = await startTwitchCommercial({ clientId: env.TWITCH_CLIENT_ID ?? "", accessToken, broadcasterId: connection.broadcasterId, length: commercial.length });
          return ok({ commercial: result });
        } catch (cause) {
          const code = cause instanceof Error ? cause.message : "TWITCH_COMMERCIAL_UNAVAILABLE";
          if (code === "INTEGRATION_CONNECTION_NOT_FOUND" || code === "TWITCH_CONNECTION_NOT_FOUND") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
          if (code === "TWITCH_COMMERCIAL_SCOPE_REQUIRED") return error(code, 403);
          if (code === "TWITCH_COMMERCIAL_INVALID_REQUEST" || code === "TWITCH_COMMERCIAL_CONFIRMATION_OR_LENGTH_REQUIRED") return error(code, 400);
          if (code === "TWITCH_COMMERCIAL_RATE_LIMITED") return error(code, 429);
          if (code === "TWITCH_COMMERCIAL_AUTHORIZATION_FAILED" || code === "TWITCH_ACCESS_TOKEN_INVALID" || code === "TWITCH_REAUTHORIZATION_REQUIRED") return error("TWITCH_REAUTHORIZATION_REQUIRED", 401);
          if (code === "TWITCH_COMMERCIAL_RESULT_UNCONFIRMED") return error(code, 502);
          return error("TWITCH_COMMERCIAL_UNAVAILABLE", 502);
        }
      }
    if (action === "markers") {
      if (request.method !== "POST") return error("METHOD_NOT_ALLOWED", 405);
      if (!sameOrigin(request)) return error("CSRF_ORIGIN_INVALID", 403);
      const parsedBody = await readBoundedJson(request);
      if (!parsedBody.ok) return parsedBody.status === 413 ? error("REQUEST_TOO_LARGE", 413) : error("INVALID_JSON", 400);
      const markerInput = normalizeTwitchStreamMarkerInput(parsedBody.value);
      if (!markerInput) return error("TWITCH_MARKER_INVALID_REQUEST", 400);
      try {
        const { connection, accessToken } = await authorizeBroadcast();
        // Keep only the explicit intent in the audit row; never persist the
        // marker description, token, or Twitch response body.
        await env.DB.batch([auditStatement(env, access.user.id, "integration.twitch.marker.create_requested", "twitch_channel", `${siteId}:${connection.broadcasterId}`, { descriptionProvided: Boolean(markerInput.description) })]);
        const marker = await createTwitchStreamMarker({ clientId: env.TWITCH_CLIENT_ID ?? "", accessToken, broadcasterId: connection.broadcasterId, description: markerInput.description });
        return ok({ marker });
      } catch (cause) {
        const code = cause instanceof Error ? cause.message : "TWITCH_MARKER_UNAVAILABLE";
        if (code === "INTEGRATION_CONNECTION_NOT_FOUND" || code === "TWITCH_CONNECTION_NOT_FOUND") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
        if (code === "TWITCH_BROADCAST_SCOPE_REQUIRED") return error(code, 403);
        if (code === "TWITCH_MARKER_INVALID_REQUEST") return error(code, 400);
        if (code === "TWITCH_MARKER_NOT_AVAILABLE") return error(code, 409);
        if (code === "TWITCH_BROADCAST_RATE_LIMITED") return error(code, 429);
        if (code === "TWITCH_BROADCAST_AUTHORIZATION_FAILED" || code === "TWITCH_ACCESS_TOKEN_INVALID" || code === "TWITCH_REAUTHORIZATION_REQUIRED") return error("TWITCH_REAUTHORIZATION_REQUIRED", 401);
        if (code === "TWITCH_MARKER_RESULT_UNCONFIRMED") return error(code, 502);
        return error("TWITCH_MARKER_UNAVAILABLE", 502);
      }
    }
    if (action === "categories") {
      if (request.method !== "GET") return error("METHOD_NOT_ALLOWED", 405);
      try {
        // Category search is a public-data lookup for the site admin; unlike
        // editing the live broadcast, the Helix search endpoint needs no
        // channel:manage:broadcast consent.
        const owned = await getOwnedTwitchConnection(env, siteId, access.user.id);
        if (!owned || owned.status !== "connected" || !(await assertTwitchConnectionOwnership(env, siteId, access.user.id, owned.id))) return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
        const connection = await getTwitchConnection(env, access.user.id, siteId);
        if (!connection || connection.id !== owned.id || connection.broadcasterId !== owned.broadcasterId || connection.status !== "connected") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
        const accessToken = await getValidTwitchAccessToken(env, siteId, access.user.id, connection.id);
        const query = new URL(request.url).searchParams.get("q") ?? "";
        return await fencedTwitchRead(request,env,access,connection,accessToken,async()=>({items:await searchTwitchCategories({clientId:env.TWITCH_CLIENT_ID??"",accessToken,query}),broadcasterId:connection.broadcasterId}));
      } catch (cause) { return mapBroadcastFailure(cause); }
    }
    if (request.method === "GET") {
      try {
        const { connection, accessToken } = await authorizeBroadcast();
        return await fencedTwitchRead(request,env,access,connection,accessToken,async()=>({ channel: await readTwitchBroadcastInfo({ clientId: env.TWITCH_CLIENT_ID ?? "", accessToken, broadcasterId: connection.broadcasterId }) }));
      } catch (cause) { return mapBroadcastFailure(cause); }
    }
    if (request.method !== "POST") return error("METHOD_NOT_ALLOWED", 405);
    if (!sameOrigin(request)) return error("CSRF_ORIGIN_INVALID", 403);
    const parsedBody = await readBoundedJson(request);
    if (!parsedBody.ok) return parsedBody.status === 413 ? error("REQUEST_TOO_LARGE", 413) : error("INVALID_JSON", 400);
    const confirmation=confirmedNativeWrite(request,siteId,parsedBody.value);if(confirmation instanceof Response)return confirmation;
    const update = normalizeTwitchBroadcastUpdate(confirmation.body);
    if (!update) return error("TWITCH_BROADCAST_INVALID_REQUEST", 400);
    try {
      const { connection, accessToken } = await authorizeBroadcast(confirmation.expectedBroadcasterId);
      const fields = "title" in update ? ["title"] : "categoryId" in update ? ["categoryId"] : ["tags"];
      const guard=await nativeTwitchWriteGuard(request,env,access,connection,accessToken,TWITCH_BROADCAST_MANAGE_SCOPE,"TWITCH_BROADCAST_SCOPE_REQUIRED");
      await updateTwitchBroadcast({clientId:env.TWITCH_CLIENT_ID??"",accessToken,broadcasterId:connection.broadcasterId,update,
        beforeWrite:guard.beforeWrite("integration.twitch.broadcast.update_requested",{fields})});
      await guard.afterWrite();
      return ok({ updated: fields });
    } catch (cause) {
      const code = cause instanceof Error ? cause.message : "";
      // A timeout/network or unexpected upstream 5xx can happen after Twitch
      // applies a PATCH. Never tell the owner it definitely failed and never
      // retry a write automatically; let them reread the authoritative state.
      if (code === "TWITCH_BROADCAST_UNAVAILABLE" || code === "TWITCH_BROADCAST_TIMEOUT" || code === "TWITCH_BROADCAST_RESULT_UNCONFIRMED") return error("TWITCH_BROADCAST_RESULT_UNCONFIRMED", 502);
      return mapBroadcastFailure(cause);
    }
  }
  if (action === "validation") {
    if (request.method !== "POST") return error("METHOD_NOT_ALLOWED", 405);
    if (!sameOrigin(request)) return error("CSRF_ORIGIN_INVALID", 403);
    try {
      if (provider === "twitch") {
        const connection = await getOwnedTwitchConnection(env, siteId, access.user.id);
        if (!connection || !(await assertTwitchConnectionOwnership(env, siteId, access.user.id, connection.id))) return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
        await getValidTwitchAccessToken(env, siteId, access.user.id, connection.id, { forceValidation: true });
      } else {
        await getValidSocialProviderAccessToken(env, provider, siteId);
      }
      await env.DB.batch([auditStatement(env, access.user.id, `integration.${provider}.validate`, `${provider}_connection`, `${siteId}:${provider}`, {})]);
      return ok({ provider, valid: true });
    } catch (cause) {
      const code = cause instanceof Error && ["INTEGRATION_NOT_CONFIGURED", "INTEGRATION_CONNECTION_NOT_FOUND", "INTEGRATION_REAUTHORIZATION_REQUIRED", "INTEGRATION_SCOPES_INSUFFICIENT", "INTEGRATION_REFRESH_BUSY", "TWITCH_CONNECTION_NOT_FOUND", "TWITCH_ACCESS_TOKEN_INVALID", "TWITCH_REFRESH_FAILED", "TWITCH_TOKEN_VALIDATION_TIMEOUT", "TWITCH_TOKEN_VALIDATION_UNAVAILABLE", "TWITCH_REFRESH_CONCURRENCY_TIMEOUT", "TWITCH_CONNECTION_CHANGED", "TWITCH_TOKEN_IDENTITY_MISMATCH"].includes(cause.message)
        ? cause.message : "INTEGRATION_VALIDATION_FAILED";
      const status = code === "INTEGRATION_CONNECTION_NOT_FOUND" || code === "TWITCH_CONNECTION_NOT_FOUND" ? 404 : ["INTEGRATION_NOT_CONFIGURED", "TWITCH_TOKEN_VALIDATION_UNAVAILABLE"].includes(code) ? 503 : code === "TWITCH_TOKEN_VALIDATION_TIMEOUT" ? 504 : ["TWITCH_CONNECTION_CHANGED", "TWITCH_REFRESH_CONCURRENCY_TIMEOUT"].includes(code) ? 409 : 401;
      return error(code, status);
    }
  }
  if (action === "disconnect-reconcile" && provider === "twitch") {
    if (request.method !== "POST") return error("METHOD_NOT_ALLOWED", 405);
    if (!sameOrigin(request)) return error("CSRF_ORIGIN_INVALID", 403);
    const parsed = await readBoundedJson(request);
    if (!parsed.ok) return error("INVALID_JSON", parsed.status);
    const body = parsed.value as { confirmedProviderRemoval?: unknown; connectionId?: unknown } | null;
    if (!body || body.confirmedProviderRemoval !== true || typeof body.connectionId !== "string") return error("CONFIRM_REQUIRED", 400);
    try {
      const connection = await getOwnedTwitchConnection(env, siteId, access.user.id);
      if (!connection || connection.id !== body.connectionId || connection.status !== "revocation_pending" || !(await assertTwitchConnectionOwnership(env, siteId, access.user.id, connection.id))) return error("TWITCH_CONNECTION_CHANGED", 409);
      await env.DB.batch([auditStatement(env, access.user.id, "integration.twitch.disconnect_reconcile_requested", "twitch_connection", connection.id, {})]);
      if (!(await finalizePendingTwitchDisconnect(env, siteId, connection.id))) return error("TWITCH_CONNECTION_CHANGED", 409);
      return ok({ localDisconnected: true, providerRevocationVerified: false });
    } catch { return error("INTEGRATION_DISCONNECT_FAILED", 502); }
  }
  if (action === "disconnect") {
    if (request.method !== "POST") return error("METHOD_NOT_ALLOWED", 405);
    if (!sameOrigin(request)) return error("CSRF_ORIGIN_INVALID", 403);
    try {
      if (provider === "twitch") {
        const connection = await getOwnedTwitchConnection(env, siteId, access.user.id);
        if (connection) {
          if (!(await assertTwitchConnectionOwnership(env, siteId, access.user.id, connection.id))) return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
          await revokeTwitchConnection(env, siteId, access.user.id, connection.id);
        }
      } else {
        await revokeSocialProviderConnection(env, provider, siteId);
      }
      await env.DB.batch([auditStatement(env, access.user.id, `integration.${provider}.disconnect`, `${provider}_connection`, `${siteId}:${provider}`, {})]);
      return ok({ provider, disconnected: true });
    } catch {
      return error("INTEGRATION_DISCONNECT_FAILED", 502);
    }
  }
  return error("INTEGRATION_ACTION_NOT_FOUND", 404);
}

function safeScopes(value: string): string[] {
  try { const scopes = JSON.parse(value); return Array.isArray(scopes) ? scopes.filter((item): item is string => typeof item === "string") : []; } catch { return []; }
}
