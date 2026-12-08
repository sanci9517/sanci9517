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

export const TWITCH_EVENTSUB_LIVE_STATUSES: ReadonlySet<string> = new Set(["enabled", "webhook_callback_verification_pending"]);

export type TwitchEventSubSubscription = {
  id: string;
  status: string;
  type: string;
  version: string;
  transportMethod: "webhook" | "websocket" | "conduit";
  /** True only for a locally supported, exact channel-condition webhook pointing to this site callback. */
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

/** Bound provider bytes before parsing, not just the decoded array length.
 * The app-token and inventory responses may never allocate arbitrary JSON. */
async function boundedResponseJson(response:Response,limit:number):Promise<unknown>{
 const declared=response.headers.get("content-length");
 if(declared!==null&&(!/^\d{1,8}$/u.test(declared)||Number(declared)>limit)){
  void response.body?.cancel().catch(()=>undefined);throw Error("TWITCH_EVENTSUB_INVALID_RESPONSE");
 }
 if(!response.body)throw Error("TWITCH_EVENTSUB_INVALID_RESPONSE");
 const reader=response.body.getReader(),bytes=new Uint8Array(limit);
 let used=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;
   if(used+value.byteLength>limit){void reader.cancel().catch(()=>undefined);throw Error("TWITCH_EVENTSUB_INVALID_RESPONSE");}
   bytes.set(value,used);used+=value.byteLength;
  }
 }finally{reader.releaseLock();}
 return JSON.parse(new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(bytes.subarray(0,used)));
}

function validCursor(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= MAX_CURSOR && !/[\u0000-\u001f\u007f]/u.test(value);
}

// Cache/flight identity includes the secret generation. A new app secret
// must never borrow a cached token or pending exchange from the old secret.
async function appCredentialKey(clientId:string,clientSecret:string):Promise<string>{
  const bytes=new TextEncoder().encode(JSON.stringify([clientId,clientSecret]));
  const digest=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
  return Array.from(digest,byte=>byte.toString(16).padStart(2,"0")).join("");
}
async function appToken(clientId: string, clientSecret: string): Promise<string> {
  const key=await appCredentialKey(clientId,clientSecret);
  const cached = tokens.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  const pending = tokenFlights.get(key);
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
    try { body = await boundedResponseJson(response,16*1024); } catch { throw new Error("TWITCH_EVENTSUB_INVALID_RESPONSE"); }
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("TWITCH_EVENTSUB_INVALID_RESPONSE");
    const row = body as Record<string, unknown>;
    if (typeof row.access_token !== "string" || !CREDENTIAL.test(row.access_token) ||
        typeof row.expires_in !== "number" || !Number.isSafeInteger(row.expires_in) || row.expires_in < 1 ||
        typeof row.token_type !== "string" || row.token_type.toLowerCase() !== "bearer") throw new Error("TWITCH_EVENTSUB_INVALID_RESPONSE");
    const expiresAt = Date.now() + Math.max(0, Math.min(3_600_000, row.expires_in * 1000 - 60_000));
    tokens.set(key, { value: row.access_token, expiresAt });
    return row.access_token;
  })();
  tokenFlights.set(key, flight);
  try { return await flight; }
  finally { if (tokenFlights.get(key) === flight) tokenFlights.delete(key); }
}

export function normalizeTwitchEventSubCallbackUrl(value: string): string | null {
  try {
    const callback = new URL(value);
    if (callback.protocol !== "https:" || callback.username || callback.password || callback.port ||
        callback.pathname !== TWITCH_EVENTSUB_CALLBACK_PATH || callback.search || callback.hash) return null;
    return callback.toString();
  } catch { return null; }
}

/** Twitch's user_id listing filter matches any user in a subscription condition,
 * including another channel's moderator or chat recipient. Never use arbitrary
 * condition values as ownership evidence. A direct user-only subscription is
 * visible only for explicitly known user-owned types. */
function isBroadcasterOwned(value: unknown, broadcasterId: string): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  const condition = row.condition;
  if (!condition || typeof condition !== "object" || Array.isArray(condition)) return false;
  const c = condition as Record<string, unknown>;
  if (Object.hasOwn(c, "broadcaster_user_id")) return c.broadcaster_user_id === broadcasterId;
  if (row.type === "channel.raid") {
    // Twitch defines exactly one of these two directional conditions.
    return (Object.hasOwn(c, "from_broadcaster_user_id") !== Object.hasOwn(c, "to_broadcaster_user_id")) &&
      (c.from_broadcaster_user_id === broadcasterId || c.to_broadcaster_user_id === broadcasterId);
  }
  return (row.type === "user.update" || row.type === "user.whisper.message") &&
    Object.keys(c).length === 1 && c.user_id === broadcasterId;
}

/** Only the three generic-delivery types accept the exact channel-only
 * condition. A callback match on an unrelated product's subscription does not
 * grant management authority. */
export function isExactTwitchEventSubCondition(value: unknown, broadcasterId: string): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const condition = value as Record<string, unknown>;
  return Object.keys(condition).length === 1 && condition.broadcaster_user_id === broadcasterId;
}

/** Twitch sends RFC3339 UTC with up to 9 fractional digits. Truncate to
 * Worker precision and reject dates silently normalized by Date.parse. */
export function parseTwitchEventSubTimestamp(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?(?:Z|\+00:00)$/u.exec(value);
  if (!match) return null;
  const milliseconds = (match[2] ?? "").padEnd(3, "0").slice(0, 3);
  const normalized = `${match[1]}.${milliseconds}Z`;
  const stamp = Date.parse(normalized);
  return Number.isFinite(stamp) && new Date(stamp).toISOString() === normalized ? stamp : null;
}

function normalizeSubscription(value: unknown, broadcasterId: string, callbackUrl: string): TwitchEventSubSubscription | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const condition = row.condition;
  const transport = row.transport;
  if (!isBroadcasterOwned(row, broadcasterId) ||
      !transport || typeof transport !== "object" || Array.isArray(transport)) return null;
  const transportMethod = (transport as Record<string, unknown>).method;
  const callback = (transport as Record<string, unknown>).callback;
  if (typeof row.id !== "string" || !SUBSCRIPTION_ID.test(row.id) || typeof row.status !== "string" || !STATUS.has(row.status) ||
      typeof row.type !== "string" || !TYPE.test(row.type) || typeof row.version !== "string" || !VERSION.test(row.version) ||
      typeof transportMethod !== "string" || !["webhook", "websocket", "conduit"].includes(transportMethod) ||
      !Number.isSafeInteger(row.cost) || Number(row.cost) < 0 || Number(row.cost) > 10_000 ||
      (row.is_batching_enabled !== undefined && typeof row.is_batching_enabled !== "boolean")) return null;
  const created = parseTwitchEventSubTimestamp(row.created_at);
  if (created === null) return null;
  return {
    id: row.id, status: row.status, type: row.type, version: row.version,
    transportMethod: transportMethod as TwitchEventSubSubscription["transportMethod"],
    managedByThisSite: transportMethod === "webhook" && typeof callback === "string" &&
      normalizeTwitchEventSubCallbackUrl(callback) === callbackUrl && normalizeTwitchEventSubType(row.type) !== null &&
      isExactTwitchEventSubCondition(condition, broadcasterId) && row.is_batching_enabled !== true,
    createdAt: new Date(created).toISOString(), cost: Number(row.cost), batchingEnabled: row.is_batching_enabled === true
  };
}

async function invalidateAppToken(clientId:string,clientSecret:string,value:string):Promise<void>{
  const key=await appCredentialKey(clientId,clientSecret);
  if(tokens.get(key)?.value===value)tokens.delete(key);
}

type EventSubCredentials = Pick<Env, "TWITCH_CLIENT_ID" | "TWITCH_CLIENT_SECRET">;
function eventSubCredentials(input: EventSubCredentials): {clientId: string; clientSecret: string} {
  const clientId = input.TWITCH_CLIENT_ID ?? "", clientSecret = input.TWITCH_CLIENT_SECRET ?? "";
  if (!CREDENTIAL.test(clientId) || !CREDENTIAL.test(clientSecret)) throw new Error("TWITCH_EVENTSUB_INVALID_REQUEST");
  return { clientId, clientSecret };
}

/** A bounded read-only GET may renew the cached app token once after a 401.
 * Mutations never use this retry path. */
async function readSubscriptionPage(clientId: string, clientSecret: string, url: URL,
  renewalBudget = {remaining:1},beforeRead?:OwnershipFence): Promise<{data:unknown[]; cursor:unknown}> {
  let response:Response;
  for(;;) {
    await beforeRead?.();
    const token = await appToken(clientId, clientSecret);
    // The app exchange itself may have crossed a session/site/credential
    // change. Re-fence the actual Helix call, outside the transport catch.
    await beforeRead?.();
    try {
      response = await fetch(url, { method: "GET", redirect: "manual", headers: { "Client-Id": clientId, Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(4_000) });
    } catch { throw new Error("TWITCH_EVENTSUB_UNAVAILABLE"); }
    if(response.status !== 401) break;
    await invalidateAppToken(clientId,clientSecret,token);
    if(renewalBudget.remaining <= 0) throw new Error("TWITCH_EVENTSUB_AUTHORIZATION_FAILED");
    renewalBudget.remaining--;
  }
  if (response.status !== 200) {
    if (response.status === 403) throw new Error("TWITCH_EVENTSUB_FORBIDDEN");
    if (response.status === 429) throw new Error("TWITCH_EVENTSUB_RATE_LIMITED");
    throw new Error("TWITCH_EVENTSUB_UNAVAILABLE");
  }
  let body:unknown;
  try { body = await boundedResponseJson(response,512*1024); } catch { throw new Error("TWITCH_EVENTSUB_INVALID_RESPONSE"); }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("TWITCH_EVENTSUB_INVALID_RESPONSE");
  const data = (body as Record<string,unknown>).data;
  const pagination = (body as Record<string,unknown>).pagination;
  if (!Array.isArray(data) || data.length > 100 || !pagination || typeof pagination !== "object" || Array.isArray(pagination)) throw new Error("TWITCH_EVENTSUB_INVALID_RESPONSE");
  return {data, cursor:(pagination as Record<string,unknown>).cursor};
}

/** Read only this connected broadcaster's subscriptions created by this Twitch client.
 * App tokens list webhook/conduit subscriptions; callbacks, session IDs and conditions
 * are intentionally never returned to the tenant-facing Admin UI.
 */
export async function readTwitchEventSubSubscriptions(input: Pick<Env, "TWITCH_CLIENT_ID" | "TWITCH_CLIENT_SECRET"> & { broadcasterId: string; callbackUrl: string; beforeRead?:OwnershipFence }): Promise<TwitchEventSubResult> {
  const {clientId, clientSecret} = eventSubCredentials(input);
  const callbackUrl = normalizeTwitchEventSubCallbackUrl(input.callbackUrl);
  if (!USER_ID.test(input.broadcasterId) || !callbackUrl) throw new Error("TWITCH_EVENTSUB_INVALID_REQUEST");
  const subscriptions: TwitchEventSubSubscription[] = [];
  const seenCursors = new Set<string>(), seenIds = new Set<string>();
  const renewalBudget = {remaining:1};
  let cursor: string | null = null;
  let truncated = false;
  for (let page = 0; page < MAX_PAGES; page++) {
    const url = new URL(SUBSCRIPTIONS_URL);
    url.searchParams.set("user_id", input.broadcasterId);
    if (cursor) url.searchParams.set("after", cursor);
    const {data,cursor:next} = await readSubscriptionPage(clientId, clientSecret, url, renewalBudget,input.beforeRead);
    for (const item of data) {
      if (!isBroadcasterOwned(item, input.broadcasterId)) continue;
      const normalized = normalizeSubscription(item, input.broadcasterId, callbackUrl);
      if (!normalized || seenIds.has(normalized.id)) throw new Error("TWITCH_EVENTSUB_INVALID_RESPONSE");
      seenIds.add(normalized.id);
      subscriptions.push(normalized);
    }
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

type OwnershipFence = () => Promise<void>;

/** Explicit provider receipt only; no automatic retry on an uncertain POST. */
export async function createTwitchEventSubSubscription(input: EventSubCredentials & {
  broadcasterId: string; type: typeof TWITCH_EVENTSUB_TYPES[number]; callback: string; secret: string; beforeRead?: OwnershipFence; beforeWrite?: OwnershipFence;
}): Promise<TwitchEventSubSubscription> {
  const {clientId, clientSecret} = eventSubCredentials(input);
  const callback = normalizeTwitchEventSubCallbackUrl(input.callback);
  if (!USER_ID.test(input.broadcasterId) || !normalizeTwitchEventSubType(input.type) || !callback ||
      !/^[\x21-\x7e]{10,100}$/u.test(input.secret)) throw new Error("TWITCH_EVENTSUB_INVALID_REQUEST");
  await input.beforeRead?.();
  const accessToken = await appToken(clientId, clientSecret);
  await input.beforeWrite?.();
  let response: Response;
  try {
    response = await fetch(SUBSCRIPTIONS_URL, {
      method: "POST", redirect: "manual", headers: { "Client-Id": clientId, Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ type: input.type, version: TWITCH_EVENTSUB_VERSIONS[input.type], condition: { broadcaster_user_id: input.broadcasterId }, transport: { method: "webhook", callback, secret: input.secret } }),
      signal: AbortSignal.timeout(4_000)
    });
  } catch { throw new Error("TWITCH_EVENTSUB_WRITE_UNCERTAIN"); }
  if (response.status === 429) throw new Error("TWITCH_EVENTSUB_RATE_LIMITED");
  if (response.status === 401) { await invalidateAppToken(clientId,clientSecret,accessToken); throw new Error("TWITCH_EVENTSUB_AUTHORIZATION_FAILED"); }
  if (response.status === 403) throw new Error("TWITCH_EVENTSUB_FORBIDDEN");
  if (response.status === 409) throw new Error("TWITCH_EVENTSUB_ALREADY_EXISTS");
  if (response.status === 400 || response.status === 410) throw new Error("TWITCH_EVENTSUB_INVALID_REQUEST");
  if (response.status !== 202) throw new Error("TWITCH_EVENTSUB_WRITE_UNCERTAIN");
  let body:unknown;
  try { body = await boundedResponseJson(response,64*1024); } catch { throw new Error("TWITCH_EVENTSUB_WRITE_UNCERTAIN"); }
  const data = (body as Record<string,unknown> | null)?.data;
  if (!Array.isArray(data) || data.length !== 1) throw new Error("TWITCH_EVENTSUB_WRITE_UNCERTAIN");
  const created = normalizeSubscription(data[0], input.broadcasterId, callback);
  if (!created || !created.managedByThisSite || created.type !== input.type || created.version !== TWITCH_EVENTSUB_VERSIONS[input.type] ||
      created.transportMethod !== "webhook" || !TWITCH_EVENTSUB_LIVE_STATUSES.has(created.status)) throw new Error("TWITCH_EVENTSUB_WRITE_UNCERTAIN");
  return created;
}

/** Resolve deletion with the documented exact subscription_id GET filter.
 * Never delete merely because a broad app-token list contains the same ID. */
type ExactSubscriptionRead = EventSubCredentials & {
  broadcasterId: string; subscriptionId: string; callbackUrl: string; beforeRead?:OwnershipFence;
};
/** Only a successful, complete, explicitly empty exact-ID response proves
 * absence for this Twitch app. A nonempty foreign/malformed response,
 * provider error or cursor is not absence. The caller must separately prove
 * the local current grant and signed subscription provenance. */
export async function readExactTwitchEventSubSubscription(input: ExactSubscriptionRead): Promise<TwitchEventSubSubscription|null> {
  const {clientId, clientSecret} = eventSubCredentials(input);
  const callbackUrl = normalizeTwitchEventSubCallbackUrl(input.callbackUrl);
  if (!USER_ID.test(input.broadcasterId) || !SUBSCRIPTION_ID.test(input.subscriptionId) || !callbackUrl) throw new Error("TWITCH_EVENTSUB_INVALID_REQUEST");
  const url = new URL(SUBSCRIPTIONS_URL);
  url.searchParams.set("subscription_id", input.subscriptionId);
  const {data,cursor} = await readSubscriptionPage(clientId, clientSecret, url,undefined,input.beforeRead);
  if (data.length > 1 || (cursor !== undefined && cursor !== null && cursor !== "")) throw new Error("TWITCH_EVENTSUB_INVALID_RESPONSE");
  if (data.length === 0) return null;
  const target = normalizeSubscription(data[0], input.broadcasterId, callbackUrl);
  // Missing, unrelated callback, foreign channel and non-managed subscription
  // are intentionally indistinguishable to the administrator.
  if (!target || target.id !== input.subscriptionId || !target.managedByThisSite) throw new Error("TWITCH_EVENTSUB_SUBSCRIPTION_NOT_FOUND");
  return target;
}
export async function readOwnedTwitchEventSubSubscription(input: ExactSubscriptionRead): Promise<TwitchEventSubSubscription> {
  const target=await readExactTwitchEventSubSubscription(input);
  if(!target)throw new Error("TWITCH_EVENTSUB_SUBSCRIPTION_NOT_FOUND");
  return target;
}

export async function deleteTwitchEventSubSubscription(input: EventSubCredentials & {
  broadcasterId: string; subscriptionId: string; callbackUrl: string; beforeRead?:OwnershipFence; beforeWrite?: (target:TwitchEventSubSubscription)=>Promise<void>;
}): Promise<void> {
  const target = await readOwnedTwitchEventSubSubscription(input);
  const {clientId, clientSecret} = eventSubCredentials(input);
  await input.beforeRead?.();
  const accessToken = await appToken(clientId, clientSecret);
  await input.beforeWrite?.(target);
  const url = new URL(SUBSCRIPTIONS_URL); url.searchParams.set("id", target.id);
  let response:Response;
  try { response = await fetch(url, { method: "DELETE", redirect: "manual", headers: { "Client-Id": clientId, Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(4_000) }); }
  catch { throw new Error("TWITCH_EVENTSUB_WRITE_UNCERTAIN"); }
  if (response.status === 429) throw new Error("TWITCH_EVENTSUB_RATE_LIMITED");
  if (response.status === 401) { await invalidateAppToken(clientId,clientSecret,accessToken); throw new Error("TWITCH_EVENTSUB_AUTHORIZATION_FAILED"); }
  if (response.status === 403) throw new Error("TWITCH_EVENTSUB_FORBIDDEN");
  if (response.status === 404) throw new Error("TWITCH_EVENTSUB_SUBSCRIPTION_NOT_FOUND");
  if (response.status === 400) throw new Error("TWITCH_EVENTSUB_INVALID_REQUEST");
  if (response.status !== 204) throw new Error("TWITCH_EVENTSUB_WRITE_UNCERTAIN");
}
