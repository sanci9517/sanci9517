import { auditStatement } from "../../core/audit.ts";
import { requireSiteAdminAccess } from "../../core/auth/schedule-editor-access.ts";
import { getCanonicalSiteContext } from "../../core/site-context.ts";
import { completeSocialAuthorization, createSocialAuthorizationUrl, getSocialIntegrationsOverview, getSocialProviderConfig, getSocialProviderConnection, getValidSocialProviderAccessToken, isSocialProvider, revokeSocialProviderConnection } from "../../core/social-integrations.ts";
import { getOwnedTwitchConnection, assertTwitchConnectionOwnership } from "../../core/twitch-site-ownership.ts";
import { getTwitchConnection, getValidTwitchAccessToken, revokeTwitchConnection } from "../../core/twitch-oauth.ts";
import { TWITCH_FOLLOWER_READ_SCOPE, TWITCH_GOALS_READ_SCOPE, TWITCH_SUBSCRIPTION_READ_SCOPE, twitchInsightsReader } from "../../core/twitch-insights.ts";
import { error, ok } from "../../core/response.ts";
import type { Env } from "../../types/env.ts";

type Provider = "twitch" | "youtube" | "tiktok";
type OptionalScopeAccess = { status: "permission_required" } | { status: "unavailable" } | { status: "available"; accessToken: string };
const PROVIDERS: Provider[] = ["twitch", "youtube", "tiktok"];
const isProvider = (value: string): value is Provider => PROVIDERS.includes(value as Provider);
const sameOrigin = (request: Request): boolean => request.headers.get("origin") === new URL(request.url).origin;

function callbackRedirect(request: Request, provider: Provider, result: "connected" | "denied" | "invalid" | "scope" | "error"): Response {
  const target = new URL("/admin/integrations", request.url);
  target.searchParams.set("provider", provider);
  target.searchParams.set("status", result);
  return new Response(null, { status: 303, headers: { Location: target.toString(), "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}

async function authorize(request: Request, env: Env) {
  const siteId = getCanonicalSiteContext().siteId;
  const user = await requireSiteAdminAccess(request, env, siteId);
  return user instanceof Response ? user : { user, siteId };
}

export async function integrationsOverviewRoute(request: Request, env: Env): Promise<Response> {
  if (request.method !== "GET") return error("METHOD_NOT_ALLOWED", 405);
  const access = await authorize(request, env);
  if (access instanceof Response) return access;
  try {
    const social = await getSocialIntegrationsOverview(env, access.siteId);
    const twitchOwned = await getOwnedTwitchConnection(env, access.siteId, access.user.id);
    const twitch = twitchOwned && await assertTwitchConnectionOwnership(env, access.siteId, access.user.id, twitchOwned.id)
      ? await getTwitchConnection(env, access.user.id, access.siteId) : null;
    return ok({ schemaReady: social.schemaReady, providers: [
      { provider: "twitch", configured: Boolean(env.TWITCH_CLIENT_ID && env.TWITCH_CLIENT_SECRET && env.TWITCH_TOKEN_ENCRYPTION_KEY),
        requestedScopes: ["channel:manage:schedule", TWITCH_FOLLOWER_READ_SCOPE, TWITCH_SUBSCRIPTION_READ_SCOPE, TWITCH_GOALS_READ_SCOPE], connection: twitch ? { id: twitch.id, provider: "twitch", connected: twitch.status === "connected", status: twitch.status,
          account: { id: twitch.broadcasterId, name: twitch.broadcasterLogin, avatarUrl: null },
          scopes: (() => { try { const parsed = JSON.parse(twitch.scopesJson); return Array.isArray(parsed) ? parsed : []; } catch { return []; } })(),
          accessTokenExpiresAt: twitch.accessTokenExpiresAt, lastValidatedAt: twitch.lastValidatedAt } : null },
      ...social.providers
    ] });
  } catch {
    return error("INTEGRATIONS_STATUS_UNAVAILABLE", 503);
  }
}

export async function socialProviderRoute(request: Request, env: Env, providerParam: string, action: string): Promise<Response> {
  if (!isProvider(providerParam)) return error("INTEGRATION_PROVIDER_NOT_FOUND", 404);
  const provider = providerParam;
  const access = await authorize(request, env);
  if (access instanceof Response) return access;
  const { siteId } = access;
  if (action === "connect") {
    if (request.method !== "GET") return error("METHOD_NOT_ALLOWED", 405);
    try {
      const target = provider === "twitch"
        ? await (await import("../../core/twitch-oauth.ts")).createTwitchAuthorizationUrl(request, env, access.user.id, siteId)
        : await createSocialAuthorizationUrl(request, env, provider, access.user.id, siteId);
      return new Response(null, { status: 302, headers: { Location: target, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
    } catch (cause) {
      if (cause instanceof Error && cause.message === "INTEGRATION_NOT_CONFIGURED") return error("INTEGRATION_NOT_CONFIGURED", 503);
      if (cause instanceof Error && cause.message === "TWITCH_INTEGRATION_NOT_CONFIGURED") return error("INTEGRATION_NOT_CONFIGURED", 503);
      return error("INTEGRATION_CONNECT_START_FAILED", 503);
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
        return twitchCallbackRoute(request, env);
      }
      try {
        await completeSocialAuthorization(request, env, provider, code, state, access.user.id, siteId);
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
        const connection = row && await assertTwitchConnectionOwnership(env, siteId, access.user.id, row.id)
          ? await getTwitchConnection(env, access.user.id, siteId) : null;
        return ok({ provider, configured: Boolean(env.TWITCH_CLIENT_ID && env.TWITCH_CLIENT_SECRET && env.TWITCH_TOKEN_ENCRYPTION_KEY),
          connection: connection ? { connected: connection.status === "connected", status: connection.status,
            account: { id: connection.broadcasterId, name: connection.broadcasterLogin }, scopes: safeScopes(connection.scopesJson),
            lastValidatedAt: connection.lastValidatedAt, accessTokenExpiresAt: connection.accessTokenExpiresAt } : null });
      }
      const connection = await getSocialProviderConnection(env, provider, siteId);
      const config = getSocialProviderConfig(env, provider);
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
      if (!connection || connection.id !== owned.id || connection.status !== "connected") return error("INTEGRATION_CONNECTION_NOT_FOUND", 404);
      const scopes = safeScopes(connection.scopesJson);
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
        if (scopes.includes(TWITCH_FOLLOWER_READ_SCOPE)) followerAccess = { status: "available", accessToken: connectedAccountAccessToken };
        if (scopes.includes(TWITCH_SUBSCRIPTION_READ_SCOPE)) subscriptionAccess = { status: "available", accessToken: connectedAccountAccessToken };
        if (scopes.includes(TWITCH_GOALS_READ_SCOPE)) goalsAccess = { status: "available", accessToken: connectedAccountAccessToken };
      } catch {
        if (scopes.includes(TWITCH_FOLLOWER_READ_SCOPE)) followerAccess = { status: "unavailable" };
        if (scopes.includes(TWITCH_SUBSCRIPTION_READ_SCOPE)) subscriptionAccess = { status: "unavailable" };
        if (scopes.includes(TWITCH_GOALS_READ_SCOPE)) goalsAccess = { status: "unavailable" };
      }
      return ok(await twitchInsightsReader.read({
        clientId: env.TWITCH_CLIENT_ID ?? "", clientSecret: env.TWITCH_CLIENT_SECRET ?? "", siteId, connectionId: connection.id,
        broadcasterId: connection.broadcasterId, connectedAccountAccessToken, followerAccess, subscriptionAccess, goalsAccess,
        forceRefresh: new URL(request.url).searchParams.get("refresh") === "1"
      }));
    } catch { return error("TWITCH_INSIGHTS_UNAVAILABLE", 503); }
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
      const code = cause instanceof Error && ["INTEGRATION_NOT_CONFIGURED", "INTEGRATION_CONNECTION_NOT_FOUND", "INTEGRATION_REAUTHORIZATION_REQUIRED", "INTEGRATION_SCOPES_INSUFFICIENT", "INTEGRATION_REFRESH_BUSY", "TWITCH_CONNECTION_NOT_FOUND", "TWITCH_ACCESS_TOKEN_INVALID", "TWITCH_REFRESH_FAILED"].includes(cause.message)
        ? cause.message : "INTEGRATION_VALIDATION_FAILED";
      const status = code === "INTEGRATION_CONNECTION_NOT_FOUND" || code === "TWITCH_CONNECTION_NOT_FOUND" ? 404 : code === "INTEGRATION_NOT_CONFIGURED" ? 503 : 401;
      return error(code, status);
    }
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
