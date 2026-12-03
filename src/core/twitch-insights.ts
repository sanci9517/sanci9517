import type { Env } from "../types/env.ts";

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
export const TWITCH_FOLLOWER_READ_SCOPE = "moderator:read:followers";
export const TWITCH_SUBSCRIPTION_READ_SCOPE = "channel:read:subscriptions";
export type TwitchAggregateStatus =
  | "available"
  | "permission_required"
  | "authorization_failed"
  | "access_denied"
  | "rate_limited"
  | "invalid_response"
  | "unavailable";

type Credentials = Pick<Env, "TWITCH_CLIENT_ID" | "TWITCH_CLIENT_SECRET">;
export type TwitchFollowerAccess =
  | { status: "permission_required" }
  | { status: "unavailable" }
  | { status: "available"; accessToken: string };
export type TwitchSubscriptionAccess = TwitchFollowerAccess;
export type TwitchInsightVideo = {
  id: string;
  title: string;
  url: string;
  thumbnailUrl: string | null;
  views: number;
  createdAt: string;
  duration: string;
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
export type TwitchInsights = {
  freshness: "fresh" | "stale" | "unavailable";
  observedAt: string | null;
  live: { status: "live" | "not_listed" | "unavailable"; viewerCount: number | null; title: string | null; category: string | null; startedAt: string | null };
  videos: { status: "available" | "empty" | "unavailable"; items: TwitchInsightVideo[]; viewsTotal: number | null };
  clips: { status: TwitchAggregateStatus | "empty"; items: TwitchInsightClip[]; viewsTotal: number | null };
  followers: { status: TwitchAggregateStatus; total: number | null };
  subscriptions: { status: TwitchAggregateStatus; total: number | null };
};
type Snapshot = Omit<TwitchInsights, "freshness" | "observedAt"> & { sampledAt: number };
type CacheEntry = { snapshot: Snapshot | null; inFlight: boolean; retryAt: number };
type Token = { clientId: string; value: string; expiresAt: number };
export type TwitchInsightsReader = {
  read(input: { clientId: string; clientSecret: string; siteId: string; connectionId?: string; broadcasterId: string; followerAccess: TwitchFollowerAccess; subscriptionAccess: TwitchSubscriptionAccess; forceRefresh?: boolean }): Promise<TwitchInsights>;
};

const unavailable: TwitchInsights = {
  freshness: "unavailable", observedAt: null,
  live: { status: "unavailable", viewerCount: null, title: null, category: null, startedAt: null },
  videos: { status: "unavailable", items: [], viewsTotal: null },
  clips: { status: "unavailable", items: [], viewsTotal: null },
  followers: { status: "unavailable", total: null },
  subscriptions: { status: "unavailable", total: null }
};

function safeText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
  return text || null;
}
function safeCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
function aggregateFailureStatus(httpStatus: number): TwitchAggregateStatus {
  if (httpStatus === 401) return "authorization_failed";
  if (httpStatus === 403) return "access_denied";
  if (httpStatus === 429) return "rate_limited";
  return "unavailable";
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
function asResult(snapshot: Snapshot | null, now: number, stale: boolean): TwitchInsights {
  if (!snapshot || now < snapshot.sampledAt || now - snapshot.sampledAt > TWITCH_INSIGHTS_STALE_MS) return unavailable;
  return {
    freshness: stale || now - snapshot.sampledAt >= TWITCH_INSIGHTS_FRESH_MS ? "stale" : "fresh",
    observedAt: new Date(snapshot.sampledAt).toISOString(),
    live: snapshot.live,
    videos: snapshot.videos,
    clips: snapshot.clips,
    followers: snapshot.followers,
    subscriptions: snapshot.subscriptions
  };
}

/**
 * Bounded, isolate-local Twitch insight reader. Only the canonical broadcaster
 * is queried. Provider payloads are projected to known public fields, follower
 * identities are discarded, and no credentials/tokens are persisted or logged.
 */
export function createTwitchInsightsReader({ fetchImpl = globalThis.fetch, now = Date.now }: { fetchImpl?: typeof fetch; now?: () => number } = {}): TwitchInsightsReader {
  const cache = new Map<string, CacheEntry>();
  let callStarts: number[] = [];
  let token: Token | null = null;
  let tokenInFlight: { clientId: string; promise: Promise<string | null> } | null = null;
  let tokenRetryAt = 0;
  let inFlight = 0;
  const takeCall = () => {
    const time = now();
    callStarts = callStarts.filter(start => time - start < BUDGET_WINDOW_MS && time >= start);
    if (callStarts.length >= TWITCH_INSIGHTS_REQUEST_BUDGET) return false;
    callStarts.push(time);
    return true;
  };
  async function getAppToken(clientId: string, clientSecret: string): Promise<string | null> {
    const time = now();
    if (token?.clientId === clientId && token.expiresAt > time) return token.value;
    if (tokenInFlight?.clientId === clientId) return tokenInFlight.promise;
    if (tokenInFlight || time < tokenRetryAt || !takeCall()) return null;
    const flight: { clientId: string; promise: Promise<string | null> } = { clientId, promise: Promise.resolve(null) };
    tokenInFlight = flight;
    flight.promise = (async () => {
      try {
        const response = await fetchImpl(TOKEN_URL, {
          method: "POST", redirect: "error", headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, grant_type: "client_credentials" }),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
        });
        if (!response.ok) throw new Error("token request failed");
        const body = await response.json() as { access_token?: unknown; expires_in?: unknown; token_type?: unknown };
        if (typeof body.access_token !== "string" || !/^[A-Za-z0-9_.-]{1,2048}$/.test(body.access_token) ||
            typeof body.expires_in !== "number" || !Number.isFinite(body.expires_in) || body.expires_in <= 0 ||
            typeof body.token_type !== "string" || body.token_type.toLowerCase() !== "bearer") throw new Error("invalid token response");
        token = { clientId, value: body.access_token, expiresAt: now() + Math.max(0, Math.min(3_600_000, body.expires_in * 1000 - 60_000)) };
        tokenRetryAt = 0;
        return body.access_token;
      } catch {
        token = null;
        tokenRetryAt = now() + TWITCH_INSIGHTS_FRESH_MS;
        return null;
      } finally {
        if (tokenInFlight === flight) tokenInFlight = null;
      }
    })();
    return flight.promise;
  }
  async function helix(clientId: string, accessToken: string, url: URL): Promise<Record<string, unknown> | null> {
    if (!takeCall()) return null;
    try {
      const response = await fetchImpl(url.toString(), { method: "GET", redirect: "error", headers: { "Client-Id": clientId, Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
      if (response.status === 401 && token?.value === accessToken) token = null;
      if (!response.ok) return null;
      const data = await response.json() as unknown;
      return data && typeof data === "object" && !Array.isArray(data) ? data as Record<string, unknown> : null;
    } catch { return null; }
  }
  async function readLive(clientId: string, appToken: string, broadcasterId: string): Promise<TwitchInsights["live"]> {
    const url = new URL(STREAMS_URL); url.searchParams.set("user_id", broadcasterId); url.searchParams.set("first", "1");
    const body = await helix(clientId, appToken, url);
    if (!body || !Array.isArray(body.data) || body.data.length > 1) return unavailable.live;
    if (body.data.length === 0) return { status: "not_listed", viewerCount: null, title: null, category: null, startedAt: null };
    const stream = body.data[0] as Record<string, unknown> | null;
    if (!stream || stream.user_id !== broadcasterId || stream.type !== "live" || !safeCount(stream.viewer_count)) return unavailable.live;
    return { status: "live", viewerCount: stream.viewer_count, title: safeText(stream.title, 160), category: safeText(stream.game_name, 100), startedAt: safeDate(stream.started_at) };
  }
  async function readVideos(clientId: string, appToken: string, broadcasterId: string): Promise<TwitchInsights["videos"]> {
    const url = new URL(VIDEOS_URL); url.searchParams.set("user_id", broadcasterId); url.searchParams.set("first", "5"); url.searchParams.set("sort", "time"); url.searchParams.set("type", "archive");
    const body = await helix(clientId, appToken, url);
    if (!body || !Array.isArray(body.data) || body.data.length > 5) return unavailable.videos;
    const items: TwitchInsightVideo[] = [];
    for (const raw of body.data) {
      if (!raw || typeof raw !== "object") return unavailable.videos;
      const video = raw as Record<string, unknown>;
      if (typeof video.user_id !== "string" || video.user_id !== broadcasterId || typeof video.id !== "string" || !/^\d{1,32}$/.test(video.id) ||
          !safeCount(video.view_count) || typeof video.duration !== "string" || video.duration.length > 32) return unavailable.videos;
      const createdAt = safeDate(video.created_at);
      if (!createdAt) return unavailable.videos;
      items.push({ id: video.id, title: safeText(video.title, 180) ?? "Cím nélküli videó", url: `https://www.twitch.tv/videos/${video.id}`,
        thumbnailUrl: safeThumbnail(video.thumbnail_url), views: video.view_count, createdAt, duration: video.duration });
    }
    let viewsTotal = 0;
    for (const item of items) {
      if (!Number.isSafeInteger(viewsTotal + item.views)) return unavailable.videos;
      viewsTotal += item.views;
    }
    return { status: items.length ? "available" : "empty", items, viewsTotal };
  }
  async function readClips(clientId: string, appToken: string, broadcasterId: string): Promise<TwitchInsights["clips"]> {
    const url = new URL(CLIPS_URL); url.searchParams.set("broadcaster_id", broadcasterId); url.searchParams.set("first", "5");
    if (!takeCall()) return unavailable.clips;
    let response: Response;
    try {
      response = await fetchImpl(url.toString(), { method: "GET", redirect: "error", headers: { "Client-Id": clientId, Authorization: `Bearer ${appToken}` }, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    } catch { return unavailable.clips; }
    if (!response.ok) return { status: aggregateFailureStatus(response.status), items: [], viewsTotal: null };
    let body: unknown;
    try { body = await response.json() as unknown; } catch { return { status: "invalid_response", items: [], viewsTotal: null }; }
    if (!body || typeof body !== "object" || Array.isArray(body) || !Array.isArray((body as Record<string, unknown>).data) || (body as { data: unknown[] }).data.length > 5) {
      return { status: "invalid_response", items: [], viewsTotal: null };
    }
    const items: TwitchInsightClip[] = [];
    for (const raw of (body as { data: unknown[] }).data) {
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
        // The API also returns broadcaster/creator identity fields and a URL.
        // Build the canonical host/path from the validated opaque clip id instead.
        url: `https://clips.twitch.tv/${encodeURIComponent(clip.id)}`,
        thumbnailUrl: safeThumbnail(clip.thumbnail_url),
        views: clip.view_count,
        createdAt,
        durationSeconds: clip.duration
      });
    }
    let viewsTotal = 0;
    for (const item of items) {
      if (!Number.isSafeInteger(viewsTotal + item.views)) return unavailable.clips;
      viewsTotal += item.views;
    }
    return { status: items.length ? "available" : "empty", items, viewsTotal };
  }
  async function readFollowers(clientId: string, broadcasterId: string, access: TwitchFollowerAccess): Promise<TwitchInsights["followers"]> {
    if (access.status === "permission_required") return { status: "permission_required", total: null };
    if (access.status !== "available" || !/^[A-Za-z0-9_.-]{1,2048}$/.test(access.accessToken) || !takeCall()) return unavailable.followers;
    const url = new URL(FOLLOWERS_URL); url.searchParams.set("broadcaster_id", broadcasterId); url.searchParams.set("moderator_id", broadcasterId); url.searchParams.set("first", "1");
    let response: Response;
    try {
      response = await fetchImpl(url.toString(), { method: "GET", redirect: "error", headers: { "Client-Id": clientId, Authorization: `Bearer ${access.accessToken}` }, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    } catch { return unavailable.followers; }
    if (!response.ok) return { status: aggregateFailureStatus(response.status), total: null };
    let body: unknown;
    try { body = await response.json() as unknown; } catch { return { status: "invalid_response", total: null }; }
    if (!body || typeof body !== "object" || Array.isArray(body) || !safeCount((body as Record<string, unknown>).total)) return { status: "invalid_response", total: null };
    // Do not read, retain, or return the endpoint's follower identity array.
    return { status: "available", total: (body as { total: number }).total };
  }
  async function readSubscriptions(clientId: string, broadcasterId: string, access: TwitchSubscriptionAccess): Promise<TwitchInsights["subscriptions"]> {
    if (access.status === "permission_required") return { status: "permission_required", total: null };
    if (access.status !== "available" || !/^[A-Za-z0-9_.-]{1,2048}$/.test(access.accessToken) || !takeCall()) return unavailable.subscriptions;
    const url = new URL(SUBSCRIPTIONS_URL); url.searchParams.set("broadcaster_id", broadcasterId); url.searchParams.set("first", "1");
    let response: Response;
    try {
      response = await fetchImpl(url.toString(), { method: "GET", redirect: "error", headers: { "Client-Id": clientId, Authorization: `Bearer ${access.accessToken}` }, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
    } catch { return unavailable.subscriptions; }
    if (!response.ok) return { status: aggregateFailureStatus(response.status), total: null };
    let body: unknown;
    try { body = await response.json() as unknown; } catch { return { status: "invalid_response", total: null }; }
    if (!body || typeof body !== "object" || Array.isArray(body) || !safeCount((body as Record<string, unknown>).total)) return { status: "invalid_response", total: null };
    // The response contains subscriber identities; expose only the aggregate total.
    return { status: "available", total: (body as { total: number }).total };
  }
  return { async read(input) {
    if (!credential(input.clientId) || !input.siteId || input.siteId.length > 180 || !/^\d{1,32}$/.test(input.broadcasterId)) return unavailable;
    const time = now();
    for (const [key, entry] of cache) if (!entry.inFlight && entry.retryAt <= time && (!entry.snapshot || time - entry.snapshot.sampledAt > TWITCH_INSIGHTS_STALE_MS)) cache.delete(key);
    const followerKey = input.followerAccess.status === "available" ? "enabled" : input.followerAccess.status;
    const subscriptionKey = input.subscriptionAccess.status === "available" ? "enabled" : input.subscriptionAccess.status;
    // A site may reauthorize the same broadcaster with the same scopes. Keep
    // that new credential generation from inheriting a cached 401/403 snapshot.
    // The opaque connection ID is safe to use as an isolate-local cache key; no
    // access token or provider response body is retained here.
    const key = JSON.stringify([input.clientId, input.siteId, input.connectionId ?? "", input.broadcasterId, followerKey, subscriptionKey]);
    let entry = cache.get(key);
    if (!input.forceRefresh && entry?.snapshot && time >= entry.snapshot.sampledAt && time - entry.snapshot.sampledAt < TWITCH_INSIGHTS_FRESH_MS) return asResult(entry.snapshot, time, false);
    if (entry?.inFlight || (!input.forceRefresh && entry && time < entry.retryAt) || inFlight >= MAX_IN_FLIGHT) return asResult(entry?.snapshot ?? null, time, true);
    if (!entry) {
      if (cache.size >= TWITCH_INSIGHTS_CACHE_MAX) return unavailable;
      entry = { snapshot: null, inFlight: false, retryAt: 0 }; cache.set(key, entry);
    }
    entry.inFlight = true; inFlight++;
    try {
      const appToken = credential(input.clientSecret) ? await getAppToken(input.clientId, input.clientSecret) : null;
      const [live, videos, clips, followers, subscriptions] = await Promise.all([
        appToken ? readLive(input.clientId, appToken, input.broadcasterId) : Promise.resolve(unavailable.live),
        appToken ? readVideos(input.clientId, appToken, input.broadcasterId) : Promise.resolve(unavailable.videos),
        appToken ? readClips(input.clientId, appToken, input.broadcasterId) : Promise.resolve(unavailable.clips),
        readFollowers(input.clientId, input.broadcasterId, input.followerAccess),
        readSubscriptions(input.clientId, input.broadcasterId, input.subscriptionAccess)
      ]);
      const receivedAnyData = live.status !== "unavailable" || videos.status !== "unavailable" || clips.status !== "unavailable" || followers.status !== "unavailable" || subscriptions.status !== "unavailable";
      if (receivedAnyData) {
        entry.snapshot = { sampledAt: now(), live, videos, clips, followers, subscriptions };
      }
      entry.retryAt = now() + TWITCH_INSIGHTS_FRESH_MS;
      // If every provider read failed, keep the last known snapshot but mark it
      // stale. An explicit refresh must never make old values look newly read.
      return asResult(entry.snapshot, now(), !receivedAnyData);
    } finally { entry.inFlight = false; inFlight--; }
  } };
}

export const twitchInsightsReader = createTwitchInsightsReader();
