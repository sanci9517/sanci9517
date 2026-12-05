import type { Env } from "../types/env.ts";

const TOKEN_URL = "https://id.twitch.tv/oauth2/token";
const SUBSCRIPTIONS_URL = "https://api.twitch.tv/helix/eventsub/subscriptions";
export const TWITCH_EVENTSUB_CALLBACK_PATH = "/api/integrations/twitch/eventsub/webhook";
export const TWITCH_EVENTSUB_TYPES = ["stream.online", "stream.offline", "channel.update"] as const;
export const TWITCH_EVENTSUB_VERSIONS: Record<typeof TWITCH_EVENTSUB_TYPES[number], string> = {
  "stream.online": "1",
  "stream.offline": "1",
  "channel.update": "2"
};
const MAX_PAGES = 20;
const MAX_CURSOR = 512;
const CREDENTIAL = /^[A-Za-z0-9_.-]{1,2048}$/u;
const USER_ID = /^\d{1,32}$/u;
const SUBSCRIPTION_ID = /^[A-Za-z0-9-]{1,80}$/u;
const TYPE = /^[a-z][a-z0-9_.]{0,100}$/u;
const VERSION = /^\d{1,4}$/u;
const STATUS = new Set([
  "enabled", "webhook_callback_verification_pending", "webhook_callback_verification_failed",
  "notification_failures_exceeded", "authorization_revoked", "moderator_removed",
  "guest_star_moderator_removed", "user_removed", "chat_user_banned", "version_removed",
  "beta_maintenance", "websocket_disconnected", "websocket_failed_ping_pong",
  "websocket_received_inbound_traffic", "websocket_connection_unused", "websocket_internal_error",
  "websocket_network_timeout", "websocket_network_error", "websocket_failed_to_reconnect", "conduit_deleted"
]);

export type TwitchEventSubSubscription = {
  id: string;
  status: string;
  type: string;
  version: string;
  transportMethod: "webhook" | "websocket" | "conduit";
  /** True only when the webhook points to this deployment's site callback. */
  managedByThisSite: boolean;
  createdAt: string;
  cost: number;
  batchingEnabled: boolean;
};
export type TwitchEventSubResult = {
  subscriptions: TwitchEventSubSubscription[];
  total: number;
  totalCost: number;
  truncated: boolean;
  transportScope: "app_webhook_conduit";
};

export function normalizeTwitchEventSubType(value: unknown): typeof TWITCH_EVENTSUB_TYPES[number] | null {
  return typeof value === "string" && (TWITCH_EVENTSUB_TYPES as readonly string[]).includes(value)
    ? value as typeof TWITCH_EVENTSUB_TYPES[number] : null;
}

type Token = { value: string; expiresAt: number };
const tokens = new Map<string, Token>();
const tokenFlights = new Map<string, Promise<string>>();

function validCursor(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= MAX_CURSOR && !/[\u0000-\u001f\u007f]/u.test(value);
}

async function appToken(clientId: string, clientSecret: string): Promise<string> {
  const cached = tokens.get(clientId);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const pending = tokenFlights.get(clientId);
  if (pending) return pending;
  const flight = (async () => {
    let response: Response;
    try {
      response = await fetch(TOKEN_URL, {
        method: "POST", redirect: "manual", headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, grant_type: "client_credentials" }),
        signal: AbortSignal.timeout(4_000)
      });
    } catch { throw new Error("TWITCH_EVENTSUB_UNAVAILABLE"); }
    if (!response.ok) {
      if (response.status === 401 || response.status === 400) throw new Error("TWITCH_EVENTSUB_AUTHORIZATION_FAILED");
      if (response.status === 429) throw new Error("TWITCH_EVENTSUB_RATE_LIMITED");
      throw new Error("TWITCH_EVENTSUB_UNAVAILABLE");
    }
    let body: unknown;
    try { body = await response.json(); } catch { throw new Error("TWITCH_EVENTSUB_INVALID_RESPONSE"); }
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("TWITCH_EVENTSUB_INVALID_RESPONSE");
    const row = body as Record<string, unknown>;
    if (typeof row.access_token !== "string" || !CREDENTIAL.test(row.access_token) ||
        typeof row.expires_in !== "number" || !Number.isSafeInteger(row.expires_in) || row.expires_in < 1 ||
        typeof row.token_type !== "string" || row.token_type.toLowerCase() !== "bearer") throw new Error("TWITCH_EVENTSUB_INVALID_RESPONSE");
    const expiresAt = Date.now() + Math.max(0, Math.min(3_600_000, row.expires_in * 1000 - 60_000));
    tokens.set(clientId, { value: row.access_token, expiresAt });
    return row.access_token;
  })();
  tokenFlights.set(clientId, flight);
  try { return await flight; }
  finally { if (tokenFlights.get(clientId) === flight) tokenFlights.delete(clientId); }
}

function normalizeCallbackUrl(value: string): string | null {
  try {
    const callback = new URL(value);
    if (callback.protocol !== "https:" || callback.username || callback.password || callback.port ||
        callback.pathname !== TWITCH_EVENTSUB_CALLBACK_PATH || callback.search || callback.hash) return null;
    return callback.toString();
  } catch { return null; }
}

function normalizeSubscription(value: unknown, broadcasterId: string, callbackUrl: string): TwitchEventSubSubscription | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const condition = row.condition;
  const transport = row.transport;
  if (!condition || typeof condition !== "object" || Array.isArray(condition) ||
      !Object.values(condition as Record<string, unknown>).some(item => item === broadcasterId) ||
      !transport || typeof transport !== "object" || Array.isArray(transport)) return null;
  const transportMethod = (transport as Record<string, unknown>).method;
  const callback = (transport as Record<string, unknown>).callback;
  if (typeof row.id !== "string" || !SUBSCRIPTION_ID.test(row.id) || typeof row.status !== "string" || !STATUS.has(row.status) ||
      typeof row.type !== "string" || !TYPE.test(row.type) || typeof row.version !== "string" || !VERSION.test(row.version) ||
      !["webhook", "websocket", "conduit"].includes(String(transportMethod)) || typeof row.created_at !== "string" ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?(?:Z|\+00:00)$/u.test(row.created_at) ||
      !Number.isSafeInteger(row.cost) || Number(row.cost) < 0 || Number(row.cost) > 10_000 ||
      (row.is_batching_enabled !== undefined && typeof row.is_batching_enabled !== "boolean")) return null;
  const created = Date.parse(row.created_at);
  if (!Number.isFinite(created)) return null;
  return {
    id: row.id, status: row.status, type: row.type, version: row.version,
    transportMethod: transportMethod as TwitchEventSubSubscription["transportMethod"],
    managedByThisSite: transportMethod === "webhook" && typeof callback === "string" && normalizeCallbackUrl(callback) === callbackUrl,
    createdAt: new Date(created).toISOString(), cost: Number(row.cost), batchingEnabled: row.is_batching_enabled === true
  };
}

/** Read only this connected broadcaster's subscriptions created by this Twitch client.
 * App tokens list webhook/conduit subscriptions; callbacks, session IDs and conditions
 * are intentionally never returned to the tenant-facing Admin UI.
 */
export async function readTwitchEventSubSubscriptions(input: Pick<Env, "TWITCH_CLIENT_ID" | "TWITCH_CLIENT_SECRET"> & { broadcasterId: string; callbackUrl: string }): Promise<TwitchEventSubResult> {
  const clientId = input.TWITCH_CLIENT_ID ?? "", clientSecret = input.TWITCH_CLIENT_SECRET ?? "";
  const callbackUrl = normalizeCallbackUrl(input.callbackUrl);
  if (!CREDENTIAL.test(clientId) || !CREDENTIAL.test(clientSecret) || !USER_ID.test(input.broadcasterId) || !callbackUrl) throw new Error("TWITCH_EVENTSUB_INVALID_REQUEST");
  const accessToken = await appToken(clientId, clientSecret);
  const subscriptions: TwitchEventSubSubscription[] = [];
  const seenCursors = new Set<string>();
  let cursor: string | null = null;
  let truncated = false;
  for (let page = 0; page < MAX_PAGES; page++) {
    const url = new URL(SUBSCRIPTIONS_URL);
    url.searchParams.set("user_id", input.broadcasterId);
    if (cursor) url.searchParams.set("after", cursor);
    let response: Response;
    try {
      response = await fetch(url, { method: "GET", redirect: "manual", headers: { "Client-Id": clientId, Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(4_000) });
    } catch { throw new Error("TWITCH_EVENTSUB_UNAVAILABLE"); }
    if (!response.ok) {
      if (response.status === 401) throw new Error("TWITCH_EVENTSUB_AUTHORIZATION_FAILED");
      if (response.status === 403) throw new Error("TWITCH_EVENTSUB_FORBIDDEN");
      if (response.status === 429) throw new Error("TWITCH_EVENTSUB_RATE_LIMITED");
      throw new Error("TWITCH_EVENTSUB_UNAVAILABLE");
    }
    let body: unknown;
    try { body = await response.json(); } catch { throw new Error("TWITCH_EVENTSUB_INVALID_RESPONSE"); }
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("TWITCH_EVENTSUB_INVALID_RESPONSE");
    const data = (body as Record<string, unknown>).data;
    const pagination = (body as Record<string, unknown>).pagination;
    if (!Array.isArray(data) || data.length > 100 || !pagination || typeof pagination !== "object" || Array.isArray(pagination)) throw new Error("TWITCH_EVENTSUB_INVALID_RESPONSE");
    const matching = data.filter(item => {
      if (!item || typeof item !== "object" || Array.isArray(item)) return false;
      const condition = (item as Record<string, unknown>).condition;
      return Boolean(condition && typeof condition === "object" && !Array.isArray(condition) &&
        Object.values(condition as Record<string, unknown>).some(value => value === input.broadcasterId));
    });
    const normalized = matching.map(item => normalizeSubscription(item, input.broadcasterId, callbackUrl));
    if (normalized.some(item => item === null)) throw new Error("TWITCH_EVENTSUB_INVALID_RESPONSE");
    subscriptions.push(...normalized as TwitchEventSubSubscription[]);
    const next = (pagination as Record<string, unknown>).cursor;
    if (next === undefined || next === null || next === "") break;
    if (!validCursor(next) || seenCursors.has(next)) throw new Error("TWITCH_EVENTSUB_INVALID_RESPONSE");
    seenCursors.add(next);
    cursor = next;
    if (page === MAX_PAGES - 1) truncated = true;
  }
  subscriptions.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  return {
    subscriptions, total: subscriptions.length, totalCost: subscriptions.reduce((sum, item) => sum + item.cost, 0),
    truncated, transportScope: "app_webhook_conduit"
  };
}

export async function createTwitchEventSubSubscription(input: Pick<Env, "TWITCH_CLIENT_ID" | "TWITCH_CLIENT_SECRET"> & {
  broadcasterId: string; type: typeof TWITCH_EVENTSUB_TYPES[number]; callback: string; secret: string;
}): Promise<TwitchEventSubSubscription> {
  const clientId = input.TWITCH_CLIENT_ID ?? "", clientSecret = input.TWITCH_CLIENT_SECRET ?? "";
  let callback: URL;
  try { callback = new URL(input.callback); } catch { throw new Error("TWITCH_EVENTSUB_INVALID_REQUEST"); }
  if (!CREDENTIAL.test(clientId) || !CREDENTIAL.test(clientSecret) || !USER_ID.test(input.broadcasterId) ||
      !normalizeTwitchEventSubType(input.type) || callback.protocol !== "https:" || callback.username || callback.password || callback.port ||
      callback.pathname !== TWITCH_EVENTSUB_CALLBACK_PATH || callback.search || callback.hash ||
      !/^[\x21-\x7e]{10,100}$/u.test(input.secret)) throw new Error("TWITCH_EVENTSUB_INVALID_REQUEST");
  const accessToken = await appToken(clientId, clientSecret);
  let response: Response;
  try {
    response = await fetch(SUBSCRIPTIONS_URL, {
      method: "POST", redirect: "manual", headers: { "Client-Id": clientId, Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ type: input.type, version: TWITCH_EVENTSUB_VERSIONS[input.type], condition: { broadcaster_user_id: input.broadcasterId }, transport: { method: "webhook", callback: callback.toString(), secret: input.secret } }),
      signal: AbortSignal.timeout(4_000)
    });
  } catch { throw new Error("TWITCH_EVENTSUB_UNAVAILABLE"); }
  if (response.status === 429) throw new Error("TWITCH_EVENTSUB_RATE_LIMITED");
  if (response.status === 401) throw new Error("TWITCH_EVENTSUB_AUTHORIZATION_FAILED");
  if (response.status === 403) throw new Error("TWITCH_EVENTSUB_FORBIDDEN");
  if (response.status !== 202 && !response.ok) throw new Error("TWITCH_EVENTSUB_UNAVAILABLE");
  let body: unknown;
  try { body = await response.json(); } catch { throw new Error("TWITCH_EVENTSUB_INVALID_RESPONSE"); }
  const row = recordValue((body as Record<string, unknown> | null)?.data);
  if (!Array.isArray(row) || row.length !== 1) throw new Error("TWITCH_EVENTSUB_INVALID_RESPONSE");
  const created = normalizeSubscription(row[0], input.broadcasterId, callback.toString());
  if (!created || !created.managedByThisSite || created.type !== input.type || created.version !== TWITCH_EVENTSUB_VERSIONS[input.type] || created.transportMethod !== "webhook") throw new Error("TWITCH_EVENTSUB_INVALID_RESPONSE");
  return created;
}

export async function deleteTwitchEventSubSubscription(input: Pick<Env, "TWITCH_CLIENT_ID" | "TWITCH_CLIENT_SECRET"> & { broadcasterId: string; subscriptionId: string; callbackUrl: string }): Promise<void> {
  if (!USER_ID.test(input.broadcasterId) || !SUBSCRIPTION_ID.test(input.subscriptionId) || !normalizeCallbackUrl(input.callbackUrl)) throw new Error("TWITCH_EVENTSUB_INVALID_REQUEST");
  const listing = await readTwitchEventSubSubscriptions(input);
  const target = listing.subscriptions.find(item => item.id === input.subscriptionId);
  if (!target || !target.managedByThisSite || target.transportMethod !== "webhook" || !normalizeTwitchEventSubType(target.type)) throw new Error("TWITCH_EVENTSUB_SUBSCRIPTION_NOT_FOUND");
  const clientId = input.TWITCH_CLIENT_ID ?? "";
  const accessToken = await appToken(clientId, input.TWITCH_CLIENT_SECRET ?? "");
  const url = new URL(SUBSCRIPTIONS_URL); url.searchParams.set("id", target.id);
  let response: Response;
  try { response = await fetch(url, { method: "DELETE", redirect: "manual", headers: { "Client-Id": clientId, Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(4_000) }); }
  catch { throw new Error("TWITCH_EVENTSUB_UNAVAILABLE"); }
  if (response.status === 429) throw new Error("TWITCH_EVENTSUB_RATE_LIMITED");
  if (response.status === 401) throw new Error("TWITCH_EVENTSUB_AUTHORIZATION_FAILED");
  if (response.status === 403) throw new Error("TWITCH_EVENTSUB_FORBIDDEN");
  if (!response.ok) throw new Error("TWITCH_EVENTSUB_UNAVAILABLE");
}

function recordValue(value: unknown): unknown[] | null { return Array.isArray(value) ? value : null; }
