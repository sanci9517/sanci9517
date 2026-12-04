import type { Env } from "../types/env.ts";
import { parseTwitchVideoDurationSeconds } from "./twitch-clips.ts";

export const TWITCH_INSIGHTS_FRESH_MS = 60_000;
export const TWITCH_INSIGHTS_STALE_MS = 300_000;
export const TWITCH_INSIGHTS_CACHE_MAX = 48;
export const TWITCH_INSIGHTS_REQUEST_BUDGET = 72;
const BUDGET_WINDOW_MS = 60_000;
const REQUEST_TIMEOUT_MS = 4_000;
const MAX_IN_FLIGHT = 4;
const TWITCH_THUMBNAIL_HOSTS = new Set(["static-cdn.jtvnw.net", "clips-media-assets2.twitch.tv"]);
const TOKEN_URL = "https://id.twitch.tv/oauth2/token";
const STREAMS_URL = "https://api.twitch.tv/helix/streams";
const VIDEOS_URL = "https://api.twitch.tv/helix/videos";
const CLIPS_URL = "https://api.twitch.tv/helix/clips";
const FOLLOWERS_URL = "https://api.twitch.tv/helix/channels/followers";
const SUBSCRIPTIONS_URL = "https://api.twitch.tv/helix/subscriptions";
const GOALS_URL = "https://api.twitch.tv/helix/goals";
export const TWITCH_FOLLOWER_READ_SCOPE = "moderator:read:followers";
export const TWITCH_SUBSCRIPTION_READ_SCOPE = "channel:read:subscriptions";
export const TWITCH_GOALS_READ_SCOPE = "channel:read:goals";
export type TwitchProviderFailure =
  | "authorization_failed"
  | "access_denied"
  | "rate_limited"
  | "invalid_response"
  | "unavailable";
export type TwitchAggregateStatus =
  | "available"
  | "permission_required"
  | "user_token_unavailable"
  | TwitchProviderFailure;
export type TwitchAppAuthStatus =
  | "ready"
  | "missing_client_id"
  | "missing_client_secret"
  | "invalid_configuration"
  | "credentials_rejected"
  | "rate_limited"
  | "invalid_response"
  | "unavailable";
export type TwitchNetworkFailureDetail = "network_timeout" | "network_dns" | "network_route" | "network_refused" | "network_reset" | "network_tls" | "network_error";
export type TwitchAppAuthFailureDetail = TwitchNetworkFailureDetail | "invalid_json" | "invalid_token_response" | `http_${number}`;
export type TwitchInsightProviderFailureDetail = TwitchNetworkFailureDetail | "invalid_json" | "invalid_response" | "request_budget_exhausted" | "app_token_refresh_failed" | `http_${number}`;
type TwitchLiveStatus = "live" | "not_listed" | TwitchProviderFailure;
type TwitchListStatus = "available" | "empty" | TwitchProviderFailure;
type TwitchInsightMetric = "live" | "videos" | "clips" | "followers" | "subscriptions" | "goals";
type TwitchGoalStatus = TwitchAggregateStatus | "empty";
type TwitchTransportFailureEvent = {
  event: "twitch_upstream_transport_failure";
  endpoint: "oauth" | "helix";
  metric?: TwitchInsightMetric;
  detail: TwitchNetworkFailureDetail;
};
export type TwitchInsightDiagnostics = {
  status: "ok" | "partial" | "failed";
  attemptedAt: string | null;
  appAuth: TwitchAppAuthStatus;
  /** Safe failure category only; never includes provider response bodies or credentials. */
  appAuthFailureDetail: TwitchAppAuthFailureDetail | null;
  /** Credential source sent to public live/VOD/clip endpoints; not a success signal. */
  publicDataTokenSource: "app" | "connected_account" | "unavailable";
  /** Safe failure categories per Helix endpoint; never contains response bodies or credentials. */
  providerFailureDetails: Partial<Record<TwitchInsightMetric, TwitchInsightProviderFailureDetail>>;
  metrics: {
    live: TwitchLiveStatus;
    videos: TwitchListStatus;
    clips: TwitchListStatus;
    followers: TwitchAggregateStatus;
    subscriptions: TwitchAggregateStatus;
    goals: TwitchGoalStatus;
  };
};

type Credentials = Pick<Env, "TWITCH_CLIENT_ID" | "TWITCH_CLIENT_SECRET">;
export type TwitchFollowerAccess =
  | { status: "permission_required" }
  | { status: "unavailable" }
  | { status: "available"; accessToken: string };
export type TwitchSubscriptionAccess = TwitchFollowerAccess;
export type TwitchGoalAccess = TwitchFollowerAccess;
export type TwitchInsightVideo = {
  id: string;
  title: string;
  url: string;
  thumbnailUrl: string | null;
  views: number;
  createdAt: string;
  duration: string;
  durationSeconds: number;
};
export type TwitchInsightClip = {
  id: string;
  title: string;
  url: string;
  thumbnailUrl: string | null;
  views: number;
  createdAt: string;
  durationSeconds: number;
};
export type TwitchCreatorGoal = {
  id: string;
  type: "follower" | "subscription" | "subscription_count" | "new_subscription" | "new_subscription_count" | "new_bit" | "new_cheerer";
  description: string;
  currentAmount: number;
  targetAmount: number;
  createdAt: string;
};
export type TwitchInsightGoals = { status: TwitchGoalStatus; items: TwitchCreatorGoal[] };
export type TwitchClipListStatus = "available" | "empty" | TwitchProviderFailure;
export type TwitchInsights = {
  freshness: "fresh" | "stale" | "unavailable";
  observedAt: string | null;
  diagnostics: TwitchInsightDiagnostics;
  live: { status: TwitchLiveStatus; viewerCount: number | null; title: string | null; category: string | null; startedAt: string | null };
  videos: { status: TwitchListStatus; items: TwitchInsightVideo[]; viewsTotal: number | null };
  clips: { status: TwitchClipListStatus; items: TwitchInsightClip[]; viewsTotal: number | null };
  followers: { status: TwitchAggregateStatus; total: number | null };
  subscriptions: { status: TwitchAggregateStatus; total: number | null };
  goals: TwitchInsightGoals;
};
type Snapshot = Omit<TwitchInsights, "freshness" | "observedAt"> & { sampledAt: number };
type CacheEntry = { snapshot: Snapshot | null; lastDiagnostics: TwitchInsightDiagnostics | null; inFlight: boolean; retryAt: number };
type Token = { clientId: string; value: string; expiresAt: number };
type AppTokenResult = { token: string | null; status: TwitchAppAuthStatus; failureDetail?: TwitchAppAuthFailureDetail | null };
type HelixResult = { ok: true; body: Record<string, unknown> } | { ok: false; status: TwitchProviderFailure };
export type TwitchInsightsReader = {
  read(input: { clientId: string; clientSecret: string; siteId: string; connectionId?: string; broadcasterId: string; connectedAccountAccessToken?: string | null; followerAccess: TwitchFollowerAccess; subscriptionAccess: TwitchSubscriptionAccess; goalsAccess?: TwitchGoalAccess; forceRefresh?: boolean }): Promise<TwitchInsights>;
};

const emptyMetricStatuses: TwitchInsightDiagnostics["metrics"] = {
  live: "unavailable", videos: "unavailable", clips: "unavailable", followers: "unavailable", subscriptions: "unavailable", goals: "unavailable"
};
const unavailable: TwitchInsights = {
  freshness: "unavailable", observedAt: null,
  diagnostics: { status: "failed", attemptedAt: null, appAuth: "unavailable", appAuthFailureDetail: null, publicDataTokenSource: "unavailable", providerFailureDetails: {}, metrics: emptyMetricStatuses },
  live: { status: "unavailable", viewerCount: null, title: null, category: null, startedAt: null },
  videos: { status: "unavailable", items: [], viewsTotal: null },
  clips: { status: "unavailable", items: [], viewsTotal: null },
  followers: { status: "unavailable", total: null },
  subscriptions: { status: "unavailable", total: null },
  goals: { status: "unavailable", items: [] }
};

function safeText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
  return text || null;
}
function safeCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
function aggregateFailureStatus(httpStatus: number): TwitchProviderFailure {
  if (httpStatus === 401) return "authorization_failed";
  if (httpStatus === 403) return "access_denied";
  if (httpStatus === 429) return "rate_limited";
  return "unavailable";
}
function appFailureForHttpStatus(httpStatus: number): TwitchAppAuthStatus {
  if (httpStatus === 400 || httpStatus === 401) return "credentials_rejected";
  if (httpStatus === 429) return "rate_limited";
  return "unavailable";
}
/**
 * Turn platform fetch errors into a small allowlist. Workers may wrap the
 * useful transport signal in `cause`; inspect it locally but never return,
 * persist, or log raw messages, URLs, codes, tokens, or provider bodies.
 */
function safeNetworkFailureDetail(error: unknown): TwitchNetworkFailureDetail {
  const signals: string[] = [];
  const seen = new Set<object>();
  let current: unknown = error;
  for (let depth = 0; depth < 4 && current !== null && current !== undefined; depth++) {
    if ((typeof current !== "object" && typeof current !== "function") || seen.has(current as object)) break;
    seen.add(current as object);
    let cause: unknown;
    try {
      const record = current as Record<string, unknown>;
      for (const key of ["name", "code", "errno", "message"]) {
        const value = record[key];
        if (typeof value === "string" && value.length <= 512) signals.push(value);
      }
      cause = record.cause;
    } catch { break; }
    current = cause;
  }
  const signal = signals.join(" ").toLowerCase();
  if (/timeout|timed out|deadline exceeded|aborterror|etimedout|connect_timeout/u.test(signal)) return "network_timeout";
  if (/eai_again|eai_noname|enotfound|dns|name resolution|could not resolve|name or service not known/u.test(signal)) return "network_dns";
  if (/enetunreach|ehostunreach|network unreachable|no route to host|route to host/u.test(signal)) return "network_route";
  if (/econnrefused|connection refused|actively refused/u.test(signal)) return "network_refused";
  if (/econnreset|econnaborted|epipe|und_err_socket|connection reset|broken pipe|socket hang up/u.test(signal)) return "network_reset";
  if (/err_tls|tls|ssl|certificate|handshake/u.test(signal)) return "network_tls";
  return "network_error";
}
function reportTransportFailure(logger: (event: TwitchTransportFailureEvent) => void, event: TwitchTransportFailureEvent): void {
  try { logger(event); } catch { /* diagnostic logging must never affect the provider request */ }
}
function diagnosticsFor(appAuth: TwitchAppAuthStatus, metrics: TwitchInsightDiagnostics["metrics"], attemptedAt: number, appAuthFailureDetail: TwitchAppAuthFailureDetail | null = null, publicDataTokenSource: TwitchInsightDiagnostics["publicDataTokenSource"] = "unavailable", providerFailureDetails: TwitchInsightDiagnostics["providerFailureDetails"] = {}): TwitchInsightDiagnostics {
  const publicOkay = (status: TwitchLiveStatus | TwitchListStatus) => status === "live" || status === "not_listed" || status === "available" || status === "empty";
  const checks = [publicOkay(metrics.live), publicOkay(metrics.videos), publicOkay(metrics.clips)];
  if (metrics.followers !== "permission_required") checks.push(metrics.followers === "available");
  if (metrics.subscriptions !== "permission_required") checks.push(metrics.subscriptions === "available");
  if (metrics.goals !== "permission_required") checks.push(metrics.goals === "available" || metrics.goals === "empty");
  const failed = checks.filter(value => !value).length;
  return {
    // When the app-token endpoint is down but the connected user's token works,
    // the data is recovered but server application auth is still degraded.
    status: failed === 0 ? appAuth === "ready" ? "ok" : "partial" : failed === checks.length ? "failed" : "partial",
    attemptedAt: new Date(attemptedAt).toISOString(), appAuth, appAuthFailureDetail, publicDataTokenSource,
    providerFailureDetails: { ...providerFailureDetails }, metrics
  };
}
function safeDate(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 40) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}
function safeThumbnail(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value.replace(/%?\{width\}/gi, "320").replace(/%?\{height\}/gi, "180"));
    if (url.protocol !== "https:" || !TWITCH_THUMBNAIL_HOSTS.has(url.hostname) || url.username || url.password) return null;
    return url.toString();
  } catch { return null; }
}
function credential(value: string): boolean {
  return value.length > 0 && value.length <= 512 && /^[A-Za-z0-9_-]+$/.test(value);
}
function asResult(snapshot: Snapshot | null, now: number, stale: boolean, lastDiagnostics: TwitchInsightDiagnostics | null = null): TwitchInsights {
  if (!snapshot || now < snapshot.sampledAt || now - snapshot.sampledAt > TWITCH_INSIGHTS_STALE_MS) {
    if (!lastDiagnostics) return unavailable;
    // Do not erase the actual per-endpoint outcome on an all-failed first
    // refresh. The diagnostic map already carries the provider result; the
    // public metric rows must reflect it so the admin can distinguish 401/403,
    // network failures, malformed responses, and a real unavailable result.
    return {
      ...unavailable,
      diagnostics: lastDiagnostics,
      live: { ...unavailable.live, status: lastDiagnostics.metrics.live },
      videos: { ...unavailable.videos, status: lastDiagnostics.metrics.videos },
      clips: { ...unavailable.clips, status: lastDiagnostics.metrics.clips },
      followers: { ...unavailable.followers, status: lastDiagnostics.metrics.followers },
      subscriptions: { ...unavailable.subscriptions, status: lastDiagnostics.metrics.subscriptions },
      goals: { ...unavailable.goals, status: lastDiagnostics.metrics.goals }
    };
  }
  return {
    freshness: stale || now - snapshot.sampledAt >= TWITCH_INSIGHTS_FRESH_MS ? "stale" : "fresh",
    observedAt: new Date(snapshot.sampledAt).toISOString(),
    diagnostics: lastDiagnostics ?? snapshot.diagnostics,
    live: snapshot.live,
    videos: snapshot.videos,
    clips: snapshot.clips,
    followers: snapshot.followers,
    subscriptions: snapshot.subscriptions,
    goals: snapshot.goals
  };
}

/**
 * Bounded, isolate-local Twitch insight reader. Only the canonical broadcaster
 * is queried. Provider payloads are projected to known public fields, follower
 * identities are discarded, and no credentials/tokens are persisted or logged.
 */
export function createTwitchInsightsReader({ fetchImpl = globalThis.fetch, now = Date.now, onTransportFailure = () => {} }: {
  fetchImpl?: typeof fetch;
  now?: () => number;
  onTransportFailure?: (event: TwitchTransportFailureEvent) => void;
} = {}): TwitchInsightsReader {
  const cache = new Map<string, CacheEntry>();
  let callStarts: number[] = [];
  let token: Token | null = null;
  let tokenInFlight: { clientId: string; promise: Promise<AppTokenResult> } | null = null;
  let tokenRetryAt = 0;
  let tokenFailure: TwitchAppAuthStatus | null = null;
  let tokenFailureDetail: TwitchAppAuthFailureDetail | null = null;
  let inFlight = 0;
  const takeCall = () => {
    const time = now();
    callStarts = callStarts.filter(start => time - start < BUDGET_WINDOW_MS && time >= start);
    if (callStarts.length >= TWITCH_INSIGHTS_REQUEST_BUDGET) return false;
    callStarts.push(time);
    return true;
  };
  async function getAppToken(clientId: string, clientSecret: string, retryTransientFailure = false): Promise<AppTokenResult> {
    const time = now();
    if (token?.clientId === clientId && token.expiresAt > time) return { token: token.value, status: "ready" };
    if (tokenInFlight?.clientId === clientId) return tokenInFlight.promise;
    if (tokenInFlight) return { token: null, status: "unavailable" };
    if (time < tokenRetryAt) {
      // The admin's explicit refresh is useful precisely when Twitch has just
      // recovered from a transient OAuth/network failure. Keep the negative
      // cache for bad credentials and 429s so retries cannot hammer Twitch.
      const transientFailure = tokenFailure === "unavailable" || tokenFailure === "invalid_response";
      if (!retryTransientFailure || !transientFailure) return { token: null, status: tokenFailure ?? "unavailable", failureDetail: tokenFailureDetail };
      tokenRetryAt = 0;
      tokenFailure = null;
      tokenFailureDetail = null;
    }
    if (!takeCall()) return { token: null, status: "rate_limited" };
    const flight: { clientId: string; promise: Promise<AppTokenResult> } = { clientId, promise: Promise.resolve({ token: null, status: "unavailable" }) };
    tokenInFlight = flight;
    flight.promise = (async () => {
      let failure: TwitchAppAuthStatus = "unavailable";
      let failureDetail: TwitchAppAuthFailureDetail | null = null;
      try {
        const response = await fetchImpl(TOKEN_URL, {
          // Read redirects as bounded diagnostics, but never follow them with
          // client credentials. `error` hides the provider's 3xx as a fetch error.
          method: "POST", redirect: "manual", headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, grant_type: "client_credentials" }),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
        });
        if (!response.ok) { failure = appFailureForHttpStatus(response.status); failureDetail = `http_${response.status}`; }
        else {
          let body: unknown;
          let invalidJson = false;
          try { body = await response.json() as unknown; } catch { failure = "invalid_response"; failureDetail = "invalid_json"; invalidJson = true; }
          if (!invalidJson && body && typeof body === "object" && !Array.isArray(body)) {
            const result = body as { access_token?: unknown; expires_in?: unknown; token_type?: unknown };
            if (typeof result.access_token === "string" && /^[A-Za-z0-9_.-]{1,2048}$/.test(result.access_token) &&
                typeof result.expires_in === "number" && Number.isFinite(result.expires_in) && result.expires_in > 0 &&
                typeof result.token_type === "string" && result.token_type.toLowerCase() === "bearer") {
              token = { clientId, value: result.access_token, expiresAt: now() + Math.max(0, Math.min(3_600_000, result.expires_in * 1000 - 60_000)) };
              tokenRetryAt = 0;
              tokenFailure = null;
              tokenFailureDetail = null;
              return { token: result.access_token, status: "ready", failureDetail: null };
            }
            failure = "invalid_response";
            failureDetail = "invalid_token_response";
          } else if (!invalidJson) { failure = "invalid_response"; failureDetail = "invalid_token_response"; }
        }
      } catch (cause) {
        failure = "unavailable";
        failureDetail = safeNetworkFailureDetail(cause);
        reportTransportFailure(onTransportFailure, { event: "twitch_upstream_transport_failure", endpoint: "oauth", detail: failureDetail });
      }
      token = null;
      tokenFailure = failure;
      tokenFailureDetail = failureDetail;
      tokenRetryAt = now() + TWITCH_INSIGHTS_FRESH_MS;
      return { token: null, status: failure, failureDetail };
    })();
    try { return await flight.promise; }
    finally { if (tokenInFlight === flight) tokenInFlight = null; }
  }
  async function helix(clientId: string, accessToken: string, url: URL, metric: TwitchInsightMetric, providerFailureDetails: TwitchInsightDiagnostics["providerFailureDetails"], appClientSecret?: string): Promise<HelixResult> {
    const fail = (status: TwitchProviderFailure, detail: TwitchInsightProviderFailureDetail): HelixResult => {
      providerFailureDetails[metric] = detail;
      return { ok: false, status };
    };
    if (!takeCall()) return fail("rate_limited", "request_budget_exhausted");
    const request = (bearer: string) => fetchImpl(url.toString(), {
      // Do not forward app or user bearer tokens to an untrusted redirect target.
      method: "GET", redirect: "manual",
      headers: { "Client-Id": clientId, Authorization: `Bearer ${bearer}` },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
    try {
      let bearer = accessToken;
      let response = await request(bearer);
      if (response.status === 401 && appClientSecret !== undefined) {
        // Client-credentials tokens can be revoked before their local expiry.
        // Reissue at most once and stay within the same isolate-wide request budget.
        if (token?.value === bearer) token = null;
        const renewed = await getAppToken(clientId, appClientSecret);
        if (renewed.token && renewed.token !== bearer) {
          if (!takeCall()) return fail("rate_limited", "request_budget_exhausted");
          bearer = renewed.token;
          response = await request(bearer);
        } else if (renewed.status === "rate_limited" || renewed.status === "invalid_response" || renewed.status === "unavailable") {
          // This retry failed at the OAuth endpoint, not at Helix. Keep that
          // distinction so the admin UI does not misdiagnose the provider API.
          return fail(renewed.status, "app_token_refresh_failed");
        } else return fail("authorization_failed", "http_401");
      }
      if (response.status === 401 && token?.value === bearer) token = null;
      if (!response.ok) return fail(aggregateFailureStatus(response.status), `http_${response.status}`);
      let data: unknown;
      try { data = await response.json() as unknown; } catch { return fail("invalid_response", "invalid_json"); }
      if (data && typeof data === "object" && !Array.isArray(data)) {
        delete providerFailureDetails[metric];
        return { ok: true, body: data as Record<string, unknown> };
      }
      return fail("invalid_response", "invalid_response");
    } catch (cause) {
      const detail = safeNetworkFailureDetail(cause);
      reportTransportFailure(onTransportFailure, { event: "twitch_upstream_transport_failure", endpoint: "helix", metric, detail });
      return fail("unavailable", detail);
    }
  }
  async function readLive(clientId: string, appToken: string, broadcasterId: string, metric: TwitchInsightMetric, failureDetails: TwitchInsightDiagnostics["providerFailureDetails"], appClientSecret?: string): Promise<TwitchInsights["live"]> {
    const url = new URL(STREAMS_URL); url.searchParams.set("user_id", broadcasterId); url.searchParams.set("first", "1");
    const result = await helix(clientId, appToken, url, metric, failureDetails, appClientSecret);
    if (!result.ok) return { status: result.status, viewerCount: null, title: null, category: null, startedAt: null };
    const body = result.body;
    if (!Array.isArray(body.data) || body.data.length > 1) return { status: "invalid_response", viewerCount: null, title: null, category: null, startedAt: null };
    if (body.data.length === 0) return { status: "not_listed", viewerCount: null, title: null, category: null, startedAt: null };
    const stream = body.data[0] as Record<string, unknown> | null;
    if (!stream || stream.user_id !== broadcasterId || stream.type !== "live" || !safeCount(stream.viewer_count)) return { status: "invalid_response", viewerCount: null, title: null, category: null, startedAt: null };
    return { status: "live", viewerCount: stream.viewer_count, title: safeText(stream.title, 160), category: safeText(stream.game_name, 100), startedAt: safeDate(stream.started_at) };
  }
  async function readVideos(clientId: string, appToken: string, broadcasterId: string, metric: TwitchInsightMetric, failureDetails: TwitchInsightDiagnostics["providerFailureDetails"], appClientSecret?: string): Promise<TwitchInsights["videos"]> {
    const url = new URL(VIDEOS_URL); url.searchParams.set("user_id", broadcasterId); url.searchParams.set("first", "5"); url.searchParams.set("sort", "time"); url.searchParams.set("type", "archive");
    const result = await helix(clientId, appToken, url, metric, failureDetails, appClientSecret);
    if (!result.ok) return { status: result.status, items: [], viewsTotal: null };
    const body = result.body;
    if (!Array.isArray(body.data) || body.data.length > 5) return { status: "invalid_response", items: [], viewsTotal: null };
    const items: TwitchInsightVideo[] = [];
    for (const raw of body.data) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { status: "invalid_response", items: [], viewsTotal: null };
      const video = raw as Record<string, unknown>;
      if (typeof video.user_id !== "string" || video.user_id !== broadcasterId || typeof video.id !== "string" || !/^\d{1,32}$/.test(video.id) ||
          !safeCount(video.view_count) || typeof video.duration !== "string" || video.duration.length > 32) return { status: "invalid_response", items: [], viewsTotal: null };
      const createdAt = safeDate(video.created_at);
      const durationSeconds = parseTwitchVideoDurationSeconds(video.duration);
      if (!createdAt || durationSeconds === null) return { status: "invalid_response", items: [], viewsTotal: null };
      items.push({ id: video.id, title: safeText(video.title, 180) ?? "Cím nélküli videó", url: `https://www.twitch.tv/videos/${video.id}`,
        thumbnailUrl: safeThumbnail(video.thumbnail_url), views: video.view_count, createdAt, duration: video.duration, durationSeconds });
    }
    let viewsTotal = 0;
    for (const item of items) {
      if (!Number.isSafeInteger(viewsTotal + item.views)) return { status: "invalid_response", items: [], viewsTotal: null };
      viewsTotal += item.views;
    }
    return { status: items.length ? "available" : "empty", items, viewsTotal };
  }
  async function readClips(clientId: string, appToken: string, broadcasterId: string, metric: TwitchInsightMetric, failureDetails: TwitchInsightDiagnostics["providerFailureDetails"], appClientSecret?: string): Promise<TwitchInsights["clips"]> {
    const url = new URL(CLIPS_URL); url.searchParams.set("broadcaster_id", broadcasterId); url.searchParams.set("first", "5");
    const result = await helix(clientId, appToken, url, metric, failureDetails, appClientSecret);
    if (!result.ok) return { status: result.status, items: [], viewsTotal: null };
    const body = result.body;
    if (!Array.isArray(body.data) || body.data.length > 5) return { status: "invalid_response", items: [], viewsTotal: null };
    const items: TwitchInsightClip[] = [];
    for (const raw of body.data) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { status: "invalid_response", items: [], viewsTotal: null };
      const clip = raw as Record<string, unknown>;
      if (clip.broadcaster_id !== broadcasterId || typeof clip.id !== "string" || !/^[A-Za-z0-9_-]{1,120}$/.test(clip.id) ||
          !safeCount(clip.view_count) || typeof clip.duration !== "number" || !Number.isFinite(clip.duration) || clip.duration < 0 || clip.duration > 86_400) {
        return { status: "invalid_response", items: [], viewsTotal: null };
      }
      const createdAt = safeDate(clip.created_at);
      if (!createdAt) return { status: "invalid_response", items: [], viewsTotal: null };
      items.push({
        id: clip.id,
        title: safeText(clip.title, 180) ?? "Cím nélküli klip",
        url: `https://clips.twitch.tv/${encodeURIComponent(clip.id)}`,
        thumbnailUrl: safeThumbnail(clip.thumbnail_url),
        views: clip.view_count,
        createdAt,
        durationSeconds: clip.duration
      });
    }
    let viewsTotal = 0;
    for (const item of items) {
      if (!Number.isSafeInteger(viewsTotal + item.views)) return { status: "invalid_response", items: [], viewsTotal: null };
      viewsTotal += item.views;
    }
    return { status: items.length ? "available" : "empty", items, viewsTotal };
  }
  async function readFollowers(clientId: string, broadcasterId: string, access: TwitchFollowerAccess, failureDetails: TwitchInsightDiagnostics["providerFailureDetails"]): Promise<TwitchInsights["followers"]> {
    if (access.status === "permission_required") return { status: "permission_required", total: null };
    if (access.status === "unavailable") return { status: "user_token_unavailable", total: null };
    if (!/^[A-Za-z0-9_.-]{1,2048}$/.test(access.accessToken)) return { status: "authorization_failed", total: null };
    const url = new URL(FOLLOWERS_URL); url.searchParams.set("broadcaster_id", broadcasterId); url.searchParams.set("moderator_id", broadcasterId); url.searchParams.set("first", "1");
    const result = await helix(clientId, access.accessToken, url, "followers", failureDetails);
    if (!result.ok) return { status: result.status, total: null };
    if (!safeCount(result.body.total)) return { status: "invalid_response", total: null };
    // Do not read, retain, or return the endpoint's follower identity array.
    return { status: "available", total: result.body.total };
  }
  async function readSubscriptions(clientId: string, broadcasterId: string, access: TwitchSubscriptionAccess, failureDetails: TwitchInsightDiagnostics["providerFailureDetails"]): Promise<TwitchInsights["subscriptions"]> {
    if (access.status === "permission_required") return { status: "permission_required", total: null };
    if (access.status === "unavailable") return { status: "user_token_unavailable", total: null };
    if (!/^[A-Za-z0-9_.-]{1,2048}$/.test(access.accessToken)) return { status: "authorization_failed", total: null };
    const url = new URL(SUBSCRIPTIONS_URL); url.searchParams.set("broadcaster_id", broadcasterId); url.searchParams.set("first", "1");
    const result = await helix(clientId, access.accessToken, url, "subscriptions", failureDetails);
    if (!result.ok) return { status: result.status, total: null };
    if (!safeCount(result.body.total)) return { status: "invalid_response", total: null };
    // The response contains subscriber identities; expose only the aggregate total.
    return { status: "available", total: result.body.total };
  }
  async function readGoals(clientId: string, broadcasterId: string, access: TwitchGoalAccess, failureDetails: TwitchInsightDiagnostics["providerFailureDetails"]): Promise<TwitchInsights["goals"]> {
    if (access.status === "permission_required") return { status: "permission_required", items: [] };
    if (access.status === "unavailable") return { status: "user_token_unavailable", items: [] };
    if (!/^[A-Za-z0-9_.-]{1,2048}$/.test(access.accessToken)) return { status: "authorization_failed", items: [] };
    const url = new URL(GOALS_URL);
    url.searchParams.set("broadcaster_id", broadcasterId);
    // Twitch requires the broadcaster's own user token and channel:read:goals.
    // Never use the app token used by public streams, VODs, or clips.
    const result = await helix(clientId, access.accessToken, url, "goals", failureDetails);
    if (!result.ok) return { status: result.status, items: [] };
    if (!Array.isArray(result.body.data)) return { status: "invalid_response", items: [] };
    const allowedTypes = new Set<TwitchCreatorGoal["type"]>([
      "follower", "subscription", "subscription_count", "new_subscription", "new_subscription_count", "new_bit", "new_cheerer"
    ]);
    const items: TwitchCreatorGoal[] = [];
    for (const raw of result.body.data.slice(0, 10)) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { status: "invalid_response", items: [] };
      const goal = raw as Record<string, unknown>;
      if (typeof goal.broadcaster_id !== "string" || goal.broadcaster_id !== broadcasterId ||
          typeof goal.id !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(goal.id) ||
          typeof goal.type !== "string" || !allowedTypes.has(goal.type as TwitchCreatorGoal["type"]) ||
          !safeCount(goal.current_amount) || !safeCount(goal.target_amount) || goal.target_amount < 1) {
        return { status: "invalid_response", items: [] };
      }
      const createdAt = safeDate(goal.created_at);
      if (!createdAt) return { status: "invalid_response", items: [] };
      items.push({
        id: goal.id,
        type: goal.type as TwitchCreatorGoal["type"],
        description: safeText(goal.description, 180) ?? "Cél leírása nincs megadva.",
        currentAmount: goal.current_amount,
        targetAmount: goal.target_amount,
        createdAt
      });
    }
    return { status: items.length ? "available" : "empty", items };
  }
  return { async read(input) {
    const invalidRequest = !input.siteId || input.siteId.length > 180 || !/^\d{1,32}$/.test(input.broadcasterId);
    const clientIdStatus: TwitchAppAuthStatus = !input.clientId ? "missing_client_id" : !credential(input.clientId) ? "invalid_configuration" : "ready";
    const secretStatus: TwitchAppAuthStatus = !input.clientSecret ? "missing_client_secret" : !credential(input.clientSecret) ? "invalid_configuration" : "ready";
    if (invalidRequest || clientIdStatus !== "ready") {
      const appAuth = invalidRequest ? "invalid_configuration" : clientIdStatus;
      const metrics = { ...emptyMetricStatuses };
      const diagnostics = diagnosticsFor(appAuth, metrics, now());
      return { ...unavailable, diagnostics };
    }
    const time = now();
    for (const [key, entry] of cache) if (!entry.inFlight && entry.retryAt <= time && (!entry.snapshot || time - entry.snapshot.sampledAt > TWITCH_INSIGHTS_STALE_MS)) cache.delete(key);
    const followerKey = input.followerAccess.status === "available" ? "enabled" : input.followerAccess.status;
    const subscriptionKey = input.subscriptionAccess.status === "available" ? "enabled" : input.subscriptionAccess.status;
    const goalsAccess: TwitchGoalAccess = input.goalsAccess ?? { status: "permission_required" };
    const goalsKey = goalsAccess.status === "available" ? "enabled" : goalsAccess.status;
    // A site may reauthorize the same broadcaster with the same scopes. Keep
    // that new credential generation from inheriting a cached 401/403 snapshot.
    const key = JSON.stringify([input.clientId, input.siteId, input.connectionId ?? "", input.broadcasterId, followerKey, subscriptionKey, goalsKey]);
    let entry = cache.get(key);
    if (!input.forceRefresh && entry?.snapshot && time >= entry.snapshot.sampledAt && time - entry.snapshot.sampledAt < TWITCH_INSIGHTS_FRESH_MS) {
      return asResult(entry.snapshot, time, false, entry.lastDiagnostics);
    }
    if (entry?.inFlight || (!input.forceRefresh && entry && time < entry.retryAt) || inFlight >= MAX_IN_FLIGHT) {
      return asResult(entry?.snapshot ?? null, time, true, entry?.lastDiagnostics ?? null);
    }
    if (!entry) {
      if (cache.size >= TWITCH_INSIGHTS_CACHE_MAX) return unavailable;
      entry = { snapshot: null, lastDiagnostics: null, inFlight: false, retryAt: 0 }; cache.set(key, entry);
    }
    entry.inFlight = true; inFlight++;
    try {
      const appToken = secretStatus === "ready" ? await getAppToken(input.clientId, input.clientSecret, input.forceRefresh === true) : { token: null, status: secretStatus } as AppTokenResult;
      const connectedAccountToken = input.connectedAccountAccessToken ?? (input.followerAccess.status === "available"
        ? input.followerAccess.accessToken
        : input.subscriptionAccess.status === "available" ? input.subscriptionAccess.accessToken : null);
      const usableConnectedAccountToken = typeof connectedAccountToken === "string" && /^[A-Za-z0-9_.-]{1,2048}$/.test(connectedAccountToken)
        ? connectedAccountToken : null;
      const publicDataToken: string | null = typeof appToken.token === "string"
        ? appToken.token
        : typeof usableConnectedAccountToken === "string" ? usableConnectedAccountToken : null;
      const publicDataTokenSource: TwitchInsightDiagnostics["publicDataTokenSource"] = appToken.token
        ? "app" : usableConnectedAccountToken ? "connected_account" : "unavailable";
      const publicDataClientSecret = appToken.token ? input.clientSecret : undefined;
      const providerFailureDetails: TwitchInsightDiagnostics["providerFailureDetails"] = {};
      const [live, videos, clips, followers, subscriptions, goals] = await Promise.all([
        publicDataToken ? readLive(input.clientId, publicDataToken, input.broadcasterId, "live", providerFailureDetails, publicDataClientSecret) : Promise.resolve({ status: "unavailable", viewerCount: null, title: null, category: null, startedAt: null } as TwitchInsights["live"]),
        publicDataToken ? readVideos(input.clientId, publicDataToken, input.broadcasterId, "videos", providerFailureDetails, publicDataClientSecret) : Promise.resolve({ status: "unavailable", items: [], viewsTotal: null } as TwitchInsights["videos"]),
        publicDataToken ? readClips(input.clientId, publicDataToken, input.broadcasterId, "clips", providerFailureDetails, publicDataClientSecret) : Promise.resolve({ status: "unavailable", items: [], viewsTotal: null } as TwitchInsights["clips"]),
        readFollowers(input.clientId, input.broadcasterId, input.followerAccess, providerFailureDetails),
        readSubscriptions(input.clientId, input.broadcasterId, input.subscriptionAccess, providerFailureDetails),
        readGoals(input.clientId, input.broadcasterId, goalsAccess, providerFailureDetails)
      ]);
      for (const [metric, status] of Object.entries({ live: live.status, videos: videos.status, clips: clips.status, followers: followers.status, subscriptions: subscriptions.status, goals: goals.status }) as [TwitchInsightMetric, string][]) {
        if (status === "invalid_response" && !providerFailureDetails[metric]) providerFailureDetails[metric] = "invalid_response";
      }
      const currentAppAuth = tokenFailure ?? appToken.status;
      const diagnostics = diagnosticsFor(currentAppAuth, { live: live.status, videos: videos.status, clips: clips.status, followers: followers.status, subscriptions: subscriptions.status, goals: goals.status }, now(), appToken.failureDetail ?? tokenFailureDetail, publicDataTokenSource, providerFailureDetails);
      entry.lastDiagnostics = diagnostics;
      const receivedAnyData = diagnostics.status !== "failed";
      if (receivedAnyData) entry.snapshot = { sampledAt: now(), diagnostics, live, videos, clips, followers, subscriptions, goals };
      entry.retryAt = now() + TWITCH_INSIGHTS_FRESH_MS;
      // A fully failed refresh keeps good data, but its latest safe diagnosis is
      // returned beside the explicitly stale fallback rather than being hidden.
      return asResult(entry.snapshot, now(), !receivedAnyData, diagnostics);
    } finally { entry.inFlight = false; inFlight--; }
  } };
}

export const twitchInsightsReader = createTwitchInsightsReader({
  onTransportFailure: event => console.warn(event.event, {
    endpoint: event.endpoint,
    ...(event.metric ? { metric: event.metric } : {}),
    detail: event.detail
  })
});
