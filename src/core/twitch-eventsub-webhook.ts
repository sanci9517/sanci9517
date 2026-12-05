const MAX_BODY_BYTES = 64 * 1024;
const MAX_AGE_MS = 10 * 60 * 1000;
const SUPPORTED_TYPES = new Set(["stream.online", "stream.offline", "channel.update"]);
const SUPPORTED_VERSIONS: Record<string, string> = { "stream.online": "1", "stream.offline": "1", "channel.update": "2" };
const MESSAGE_ID = /^[A-Za-z0-9-]{1,128}$/u;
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
  const timestampMatch = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?Z$/u.exec(timestamp);
  if (!MESSAGE_ID.test(messageId) || !SIGNATURE.test(signature) ||
      !timestampMatch ||
      !["webhook_callback_verification", "notification", "revocation"].includes(messageType) ||
      !/^[a-z][a-z0-9_.]{0,100}$/u.test(subscriptionType) || !/^\d{1,4}$/u.test(subscriptionVersion)) throw new Error("TWITCH_EVENTSUB_INVALID_MESSAGE");
  // Twitch sends RFC3339 timestamps with up to nanosecond precision. The
  // Worker clock is millisecond based, so truncate (never round) the fraction
  // when calculating replay freshness while preserving the signed raw header.
  const milliseconds = (timestampMatch[2] ?? "").padEnd(3, "0").slice(0, 3);
  const sentAt = Date.parse(`${timestampMatch[1]}.${milliseconds}Z`);
  if (!Number.isFinite(sentAt) || Math.abs(now - sentAt) > MAX_AGE_MS) throw new Error("TWITCH_EVENTSUB_STALE_MESSAGE");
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
  if (!subscription || subscription.type !== subscriptionType || subscription.version !== SUPPORTED_VERSIONS[subscriptionType] || subscription.version !== subscriptionVersion) throw new Error("TWITCH_EVENTSUB_INVALID_MESSAGE");
  if ((messageType === "notification" || messageType === "revocation") && !SUPPORTED_TYPES.has(subscriptionType)) throw new Error("TWITCH_EVENTSUB_UNSUPPORTED_MESSAGE");
  return { messageId, messageType: messageType as VerifiedTwitchEventSubMessage["messageType"], subscriptionType, sentAt: new Date(sentAt).toISOString(), body, rawBody };
}

export type TwitchEventSubProjection = {
  eventType: "stream.online" | "stream.offline" | "channel.update";
  broadcasterId: string;
  occurredAt: string;
  event: Record<string, string | number | boolean | null>;
};

export function projectTwitchEventSubNotification(message: VerifiedTwitchEventSubMessage, expectedBroadcasterId: string): TwitchEventSubProjection {
  if (message.messageType !== "notification" || !SUPPORTED_TYPES.has(message.subscriptionType) || !BROADCASTER_ID.test(expectedBroadcasterId)) throw new Error("TWITCH_EVENTSUB_UNSUPPORTED_MESSAGE");
  const subscription = record(message.body.subscription)!;
  const condition = record(subscription.condition);
  const event = record(message.body.event);
  if (!condition || condition.broadcaster_user_id !== expectedBroadcasterId || !event || event.broadcaster_user_id !== expectedBroadcasterId) throw new Error("TWITCH_EVENTSUB_BROADCASTER_MISMATCH");
  const broadcasterLogin = typeof event.broadcaster_user_login === "string" && /^[A-Za-z0-9_]{1,25}$/u.test(event.broadcaster_user_login) ? event.broadcaster_user_login.toLowerCase() : "";
  const broadcasterName = typeof event.broadcaster_user_name === "string" ? event.broadcaster_user_name.slice(0, 50) : "";
  const projection: TwitchEventSubProjection["event"] = { broadcasterId: expectedBroadcasterId, broadcasterLogin, broadcasterName };
  if (message.subscriptionType === "stream.online") {
    if (typeof event.id !== "string" || event.id.length > 128 || typeof event.type !== "string" || event.type.length > 32 ||
        typeof event.started_at !== "string" || !Number.isFinite(Date.parse(event.started_at))) throw new Error("TWITCH_EVENTSUB_INVALID_MESSAGE");
    projection.streamId = event.id; projection.streamType = event.type; projection.startedAt = new Date(Date.parse(event.started_at)).toISOString();
  } else if (message.subscriptionType === "channel.update") {
    for (const key of ["title", "language", "category_id", "category_name"] as const) {
      const value = event[key];
      if (value !== undefined && (typeof value !== "string" || value.length > 300)) throw new Error("TWITCH_EVENTSUB_INVALID_MESSAGE");
      if (typeof value === "string") projection[key] = value;
    }
    if (event.is_branded_content !== undefined && typeof event.is_branded_content !== "boolean") throw new Error("TWITCH_EVENTSUB_INVALID_MESSAGE");
    if (typeof event.is_branded_content === "boolean") projection.is_branded_content = event.is_branded_content;
  }
  const occurredCandidate = message.subscriptionType === "stream.online" ? event.started_at : message.sentAt;
  const occurredAt = typeof occurredCandidate === "string" && Number.isFinite(Date.parse(occurredCandidate)) ? new Date(Date.parse(occurredCandidate)).toISOString() : message.sentAt;
  return { eventType: message.subscriptionType as TwitchEventSubProjection["eventType"], broadcasterId: expectedBroadcasterId, occurredAt, event: projection };
}

export { MAX_BODY_BYTES as TWITCH_EVENTSUB_MAX_BODY_BYTES };
