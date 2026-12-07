import { isExactTwitchEventSubCondition, normalizeTwitchEventSubCallbackUrl, normalizeTwitchEventSubType, parseTwitchEventSubTimestamp, TWITCH_EVENTSUB_VERSIONS } from "./twitch-eventsub.ts";

const MAX_BODY_BYTES = 64 * 1024;
const MAX_AGE_MS = 10 * 60 * 1000;
// Twitch message IDs are opaque and need not be UUIDs. Bound printable
// header-safe ASCII (no whitespace or joined duplicate header commas).
const MESSAGE_ID = /^[\x21-\x2b\x2d-\x7e]{1,128}$/u;
const SUBSCRIPTION_ID = /^[A-Za-z0-9-]{1,80}$/u;
const REVOKED_STATUSES = new Set(["authorization_revoked", "user_removed", "notification_failures_exceeded", "version_removed", "beta_maintenance", "webhook_callback_verification_failed"]);
const STREAM_TYPES = new Set(["live", "playlist", "watch_party", "premiere", "rerun"]);
const CONTENT_LABEL = /^[A-Za-z0-9_-]{1,64}$/u;
const SIGNATURE = /^sha256=[0-9a-f]{64}$/iu;
const BROADCASTER_ID = /^\d{1,32}$/u;

export type VerifiedTwitchEventSubMessage = {
  messageId: string;
  messageType: "webhook_callback_verification" | "notification" | "revocation";
  subscriptionType: string;
  sentAt: string;
  body: Record<string, unknown>;
  rawBody: string;
};

function safeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index++) difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return difference === 0;
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

async function boundedBody(request: Request): Promise<Uint8Array> {
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) { await reader.cancel(); throw new Error("TWITCH_EVENTSUB_BODY_TOO_LARGE"); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}

export async function verifyTwitchEventSubMessage(request: Request, secret: string, now = Date.now()): Promise<VerifiedTwitchEventSubMessage> {
  if (typeof secret !== "string" || !/^[\x21-\x7e]{10,100}$/u.test(secret)) throw new Error("TWITCH_EVENTSUB_NOT_CONFIGURED");
  const messageId = request.headers.get("Twitch-Eventsub-Message-Id") ?? "";
  const timestamp = request.headers.get("Twitch-Eventsub-Message-Timestamp") ?? "";
  const signature = request.headers.get("Twitch-Eventsub-Message-Signature") ?? "";
  const messageType = request.headers.get("Twitch-Eventsub-Message-Type") ?? "";
  const subscriptionType = request.headers.get("Twitch-Eventsub-Subscription-Type") ?? "";
  const subscriptionVersion = request.headers.get("Twitch-Eventsub-Subscription-Version") ?? "";
  // Strict RFC3339 UTC parsing; truncate nanoseconds without accepting an
  // impossible calendar date silently normalized by Date.parse.
  const sentAt = parseTwitchEventSubTimestamp(timestamp);
  if (!MESSAGE_ID.test(messageId) || !SIGNATURE.test(signature) ||
      sentAt === null || !Number.isSafeInteger(now) ||
      !["webhook_callback_verification", "notification", "revocation"].includes(messageType) ||
      !/^[a-z][a-z0-9_.]{0,100}$/u.test(subscriptionType) || !/^\d{1,4}$/u.test(subscriptionVersion)) throw new Error("TWITCH_EVENTSUB_INVALID_MESSAGE");
  if (Math.abs(now - sentAt) > MAX_AGE_MS) throw new Error("TWITCH_EVENTSUB_STALE_MESSAGE");
  const declaredLength = request.headers.get("Content-Length");
  if (declaredLength && (!/^\d{1,6}$/u.test(declaredLength) || Number(declaredLength) > MAX_BODY_BYTES)) throw new Error("TWITCH_EVENTSUB_BODY_TOO_LARGE");
  const raw = await boundedBody(request);
  const encoder = new TextEncoder();
  const prefix = encoder.encode(messageId + timestamp);
  const signed = new Uint8Array(prefix.length + raw.length);
  signed.set(prefix); signed.set(raw, prefix.length);
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, signed));
  const expected = "sha256=" + Array.from(digest, byte => byte.toString(16).padStart(2, "0")).join("");
  if (!safeEqual(expected.toLowerCase(), signature.toLowerCase())) throw new Error("TWITCH_EVENTSUB_SIGNATURE_INVALID");
  let rawBody: string;
  let body: Record<string, unknown> | null;
  try { rawBody = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(raw); body = record(JSON.parse(rawBody)); }
  catch { throw new Error("TWITCH_EVENTSUB_INVALID_MESSAGE"); }
  if (!body) throw new Error("TWITCH_EVENTSUB_INVALID_MESSAGE");
  const subscription = record(body.subscription);
  const type = normalizeTwitchEventSubType(subscriptionType);
  const condition = record(subscription?.condition), transport = record(subscription?.transport);
  const requestCallback = normalizeTwitchEventSubCallbackUrl(request.url);
  // Header metadata is not included in Twitch's HMAC. Verify it against
  // the signed body, including exact status, transport and callback to stop
  // a captured challenge/revocation from being relabelled as a notification.
  if (!subscription || !type || subscription.type !== type || subscription.version !== subscriptionVersion ||
      (messageType !== "revocation" && subscription.version !== TWITCH_EVENTSUB_VERSIONS[type]) ||
      typeof subscription.id !== "string" || !SUBSCRIPTION_ID.test(subscription.id) ||
      !condition || typeof condition.broadcaster_user_id !== "string" || !BROADCASTER_ID.test(condition.broadcaster_user_id) ||
      !isExactTwitchEventSubCondition(condition, condition.broadcaster_user_id) ||
      !requestCallback || !transport || transport.method !== "webhook" || typeof transport.callback !== "string" ||
      normalizeTwitchEventSubCallbackUrl(transport.callback) !== requestCallback) throw new Error("TWITCH_EVENTSUB_INVALID_MESSAGE");
  if (messageType === "notification") {
    if (subscription.status !== "enabled" || !record(body.event) || Object.hasOwn(body, "challenge")) throw new Error("TWITCH_EVENTSUB_INVALID_MESSAGE");
  } else if (messageType === "webhook_callback_verification") {
    if (subscription.status !== "webhook_callback_verification_pending" || Object.hasOwn(body, "event") ||
        typeof body.challenge !== "string" || body.challenge.length < 1 || body.challenge.length > 2048 || /[\r\n\u0000]/u.test(body.challenge))
      throw new Error("TWITCH_EVENTSUB_INVALID_MESSAGE");
  } else if (typeof subscription.status !== "string" || !REVOKED_STATUSES.has(subscription.status) ||
      Object.hasOwn(body, "event") || Object.hasOwn(body, "challenge")) throw new Error("TWITCH_EVENTSUB_INVALID_MESSAGE");
  return { messageId, messageType: messageType as VerifiedTwitchEventSubMessage["messageType"], subscriptionType, sentAt: new Date(sentAt).toISOString(), body, rawBody };
}

export type TwitchEventSubProjection = {
  eventType: "stream.online" | "stream.offline" | "channel.update";
  broadcasterId: string;
  occurredAt: string;
  event: Record<string, string | number | boolean | null | string[]>;
};

export function projectTwitchEventSubNotification(message: VerifiedTwitchEventSubMessage, expectedBroadcasterId: string): TwitchEventSubProjection {
  if (message.messageType !== "notification" || !normalizeTwitchEventSubType(message.subscriptionType) || !BROADCASTER_ID.test(expectedBroadcasterId)) throw new Error("TWITCH_EVENTSUB_UNSUPPORTED_MESSAGE");
  const subscription = record(message.body.subscription)!;
  const condition = record(subscription.condition);
  const event = record(message.body.event);
  if (!isExactTwitchEventSubCondition(condition, expectedBroadcasterId) || !event || event.broadcaster_user_id !== expectedBroadcasterId) throw new Error("TWITCH_EVENTSUB_BROADCASTER_MISMATCH");
  const broadcasterLogin = typeof event.broadcaster_user_login === "string" && /^[A-Za-z0-9_]{1,25}$/u.test(event.broadcaster_user_login) ? event.broadcaster_user_login.toLowerCase() : "";
  const broadcasterName = typeof event.broadcaster_user_name === "string" ? event.broadcaster_user_name.slice(0, 50) : "";
  const projection: TwitchEventSubProjection["event"] = { broadcasterId: expectedBroadcasterId, broadcasterLogin, broadcasterName };
  if (message.subscriptionType === "stream.online") {
    const started = parseTwitchEventSubTimestamp(event.started_at);
    if (typeof event.id !== "string" || !/^[A-Za-z0-9_-]{1,128}$/u.test(event.id) ||
        typeof event.type !== "string" || !STREAM_TYPES.has(event.type) || started === null || started > Date.parse(message.sentAt))
      throw new Error("TWITCH_EVENTSUB_INVALID_MESSAGE");
    projection.streamId = event.id; projection.streamType = event.type; projection.startedAt = new Date(started).toISOString();
  } else if (message.subscriptionType === "channel.update") {
    for (const key of ["title", "language", "category_id", "category_name"] as const) {
      const value = event[key];
      if (value !== undefined && (typeof value !== "string" || value.length > 300 || /[\x00-\x1f\x7f]/u.test(value))) throw new Error("TWITCH_EVENTSUB_INVALID_MESSAGE");
      if (typeof value === "string") projection[key] = value;
    }
    if (event.is_branded_content !== undefined && typeof event.is_branded_content !== "boolean") throw new Error("TWITCH_EVENTSUB_INVALID_MESSAGE");
    if (typeof event.is_branded_content === "boolean") projection.is_branded_content = event.is_branded_content;
    // channel.update v2 publishes content classification label IDs (not free
    // text). Preserve a small validated array, never the original payload.
    const labels = event.content_classification_labels;
    if (labels !== undefined) {
      if (!Array.isArray(labels) || labels.length > 16 || labels.some(label => typeof label !== "string" || !CONTENT_LABEL.test(label)) || new Set(labels).size !== labels.length)
        throw new Error("TWITCH_EVENTSUB_INVALID_MESSAGE");
      projection.content_classification_labels = labels.slice() as string[];
    }
  }
  if (JSON.stringify(projection).length > 4096) throw new Error("TWITCH_EVENTSUB_INVALID_MESSAGE");
  const occurredAt = message.subscriptionType === "stream.online" ? String(projection.startedAt) : message.sentAt;
  return { eventType: message.subscriptionType as TwitchEventSubProjection["eventType"], broadcasterId: expectedBroadcasterId, occurredAt, event: projection };
}

export { MAX_BODY_BYTES as TWITCH_EVENTSUB_MAX_BODY_BYTES };
