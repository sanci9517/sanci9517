// Twitch chatbot EventSub uses its own subscription/binding, not the existing
// broadcaster stream webhook. Do not retain or log provider payloads.
const MAX_BODY_BYTES = 64 * 1024;
const MAX_AGE_MS = 10 * 60 * 1000;
const MAX_FUTURE_MS = 30_000;
const ID = /^[A-Za-z0-9_-]{1,128}$/u;
// Twitch's webhook delivery ID is opaque, not necessarily a UUID. Live
// chat notifications use padded base64url (e.g. 43 characters plus '=').
// Bound the raw header, reject whitespace/control/combined duplicate headers,
// and preserve its exact bytes for HMAC before deriving a storage-safe key.
const RAW_DELIVERY_ID = /^[\x21-\x7e]{1,512}$/u;
const OPAQUE_DELIVERY_PREFIX = "twitch-opaque-v1-";
async function deliveryStorageId(raw: string): Promise<string> {
  // Preserve all previously accepted ordinary IDs and their dedup keys.
  // The reserved namespace is hashed too, separating raw safe IDs from
  // derived IDs; the digest covers the exact opaque raw header.
  if (ID.test(raw) && !raw.startsWith(OPAQUE_DELIVERY_PREFIX)) return raw;
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw)));
  return OPAQUE_DELIVERY_PREFIX + Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
}
const USER_ID = /^\d{1,32}$/u;
const SIGNATURE = /^sha256=([0-9a-f]{64})$/iu;
const CONTROL = /[\u0000-\u001f\u007f]/u;
const BADGE = /^[a-z0-9_-]{1,64}$/u;

export const TWITCH_CHATBOT_SUBSCRIPTION_TYPE = "channel.chat.message";
export const TWITCH_CHATBOT_SUBSCRIPTION_VERSION = "1";
const REVOCATION_STATUSES = [
  "webhook_callback_verification_failed", "notification_failures_exceeded",
  "authorization_revoked", "moderator_removed", "user_removed",
  "chat_user_banned", "version_removed", "beta_maintenance"
] as const;
type RevocationStatus = typeof REVOCATION_STATUSES[number];

type ChatbotEventSubIdentity = Readonly<{
  deliveryId: string;
  occurredAtMs: number;
  subscriptionId: string;
  broadcasterId: string;
  botId: string;
  callback: string;
}>;

type ChatbotNotification = Readonly<{
  userId: string;
  messageId: string;
  text: string;
  badges: readonly string[];
  sourceChannelId: string | null;
  displayName: string;
  login: string | null;
  emoteCount?: number;
  firstMentionAscii?: boolean;
}>;

export type VerifiedTwitchChatbotEventSub = ChatbotEventSubIdentity & (
  | Readonly<{ kind: "challenge"; challenge: string }>
  | Readonly<{ kind: "revocation"; reason: RevocationStatus }>
  | Readonly<{ kind: "notification"; notification: ChatbotNotification }>
);
export type TwitchChatbotEventSubBinding = Readonly<{
  siteId: string; subscriptionId: string; broadcasterId: string; botId: string; callback: string;
}>;
export type TwitchChatbotInboundEvent = {
  verified: true;
  siteId: string;
  platform: "twitch";
  channelId: string;
  messageId: string;
  userId: string;
  text: string;
  badges: string[];
  sourceChannelId: string | null;
  displayName: string;
  /** Canonical Twitch login from authenticated payload; never inferred from display name. */
  login?: string;
  /** Count derived only from valid signed Twitch message fragments. */
  emoteCount?: number;
  firstMentionAscii?: boolean;
  occurredAtMs: number;
};
export type TwitchChatbotEventSubProjection = ChatbotEventSubIdentity & (
  | { kind: "challenge"; challenge: string }
  | { kind: "revocation"; reason: RevocationStatus }
  | { kind: "ignored"; reason: "bot_loop" | "shared_chat" }
  | { kind: "event"; event: TwitchChatbotInboundEvent }
);

// A private runtime brand and shallow/deep freezes prevent callers projecting
// unverified or subsequently edited envelopes. Deduplication must be durable
// across isolates: consume deliveryId AND messageId atomically at ingress.
const trusted = new WeakSet<VerifiedTwitchChatbotEventSub>();

function invalid(): never { throw new Error("TWITCH_CHATBOT_EVENTSUB_INVALID_MESSAGE"); }
function verifiedEmoteCount(value:unknown,text:string):number|undefined{
  if(!Array.isArray(value)||!value.length||value.length>500)return undefined;
  let count=0,joined="";
  for(const raw of value){
    if(!raw||typeof raw!=="object"||Array.isArray(raw))return undefined;
    const fragment=raw as Record<string,unknown>;
    if(typeof fragment.text!=="string"||fragment.text.length>1000||!["text","cheermote","emote","mention"].includes(String(fragment.type)))return undefined;
    joined+=fragment.text;if(joined.length>2000)return undefined;
    if(fragment.type==="emote"){
      const emote=fragment.emote as Record<string,unknown>|null;
      if(!emote||typeof emote!=="object"||Array.isArray(emote)||typeof emote.id!=="string"||!ID.test(emote.id))return undefined;
      count++;
    }
  }
  return joined.normalize("NFC")===text?count:undefined;
}
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) invalid();
  return value as Record<string, unknown>;
}
function matched(value: unknown, pattern: RegExp): string {
  if (typeof value !== "string" || !pattern.test(value)) invalid();
  return value;
}
function callbackUrl(value: unknown): string {
  if (typeof value !== "string" || !value || value.length > 2048 || CONTROL.test(value)) invalid();
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.hash) invalid();
  } catch { invalid(); }
  return value;
}
function boundedText(value: unknown, length: number): string {
  if (typeof value !== "string" || !value || value.length > length * 2 || CONTROL.test(value)) invalid();
  const normalized = value.normalize("NFC");
  if ([...normalized].length > length) invalid();
  return normalized;
}
// Only record a boolean for a normalized candidate; retain no additional raw
// chat text. An old sealed envelope has no proof and fails closed for this
// newly added variable. This matters for NFC-folding characters such as K.
const asciiMention = /^@[A-Za-z0-9_]{1,25}$/u;
const firstArgument = (text:string) => text.trim().split(/\s+/u)[1] ?? "";
function mentionProof(raw:string,normalized:string):{firstMentionAscii?:boolean}{
 return asciiMention.test(firstArgument(normalized)) ? {firstMentionAscii:asciiMention.test(firstArgument(raw)) && firstArgument(raw)===firstArgument(normalized)} : {};
}
async function boundedBody(request: Request): Promise<Uint8Array<ArrayBuffer>> {
  const sizeError = () => new Error("TWITCH_CHATBOT_EVENTSUB_BODY_TOO_LARGE");
  const declared = request.headers.get("content-length");
  if (declared !== null && (!/^\d{1,6}$/u.test(declared) || Number(declared) > MAX_BODY_BYTES)) throw sizeError();
  if (!request.body) invalid();
  const reader = request.body.getReader();
  const bytes = new Uint8Array(MAX_BODY_BYTES);
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.byteLength > MAX_BODY_BYTES) {
        void reader.cancel().catch(() => undefined);
        throw sizeError();
      }
      bytes.set(value, length);
      length += value.byteLength;
    }
  } finally { reader.releaseLock(); }
  return bytes.subarray(0, length);
}

export async function verifyTwitchChatbotEventSub(request: Request, secret: string, now = Date.now()): Promise<VerifiedTwitchChatbotEventSub> {
  if (typeof secret !== "string" || !/^[\x21-\x7e]{10,100}$/u.test(secret)) throw new Error("TWITCH_CHATBOT_EVENTSUB_NOT_CONFIGURED");
  if (request.method !== "POST") invalid();
  const header = (name: string) => request.headers.get("Twitch-Eventsub-" + name);
  const rawDeliveryId = matched(header("Message-Id"), RAW_DELIVERY_ID);
  if (rawDeliveryId.includes(",")) invalid();
  const rawTimestamp = header("Message-Timestamp") ?? "";
  const timestamp = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?Z$/u.exec(rawTimestamp);
  const signature = SIGNATURE.exec(header("Message-Signature") ?? "");
  const messageType = header("Message-Type");
  if (!timestamp || !signature ||
      (messageType !== "webhook_callback_verification" && messageType !== "notification" && messageType !== "revocation") ||
      header("Subscription-Type") !== TWITCH_CHATBOT_SUBSCRIPTION_TYPE ||
      header("Subscription-Version") !== TWITCH_CHATBOT_SUBSCRIPTION_VERSION) invalid();
  const truncated = timestamp[1] + "." + (timestamp[2] ?? "").padEnd(3, "0").slice(0, 3) + "Z";
  const occurredAtMs = Date.parse(truncated);
  if (!Number.isFinite(occurredAtMs) || new Date(occurredAtMs).toISOString() !== truncated) invalid();
  if (!Number.isFinite(now) || now - occurredAtMs > MAX_AGE_MS || occurredAtMs - now > MAX_FUTURE_MS) throw new Error("TWITCH_CHATBOT_EVENTSUB_STALE_MESSAGE");

  const bodyBytes = await boundedBody(request);
  const encoder = new TextEncoder();
  const prefix = encoder.encode(rawDeliveryId + rawTimestamp);
  const signed = new Uint8Array(prefix.byteLength + bodyBytes.byteLength);
  signed.set(prefix); signed.set(bodyBytes, prefix.byteLength);
  const expected = new Uint8Array(signature[1].match(/../gu)!.map(pair => parseInt(pair, 16)));
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  if (!await crypto.subtle.verify("HMAC", key, expected, signed)) throw new Error("TWITCH_CHATBOT_EVENTSUB_SIGNATURE_INVALID");

  let body: Record<string, unknown>;
  try { body = record(JSON.parse(new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bodyBytes))); }
  catch { invalid(); }
  const subscription = record(body.subscription);
  if (subscription.type !== TWITCH_CHATBOT_SUBSCRIPTION_TYPE || subscription.version !== TWITCH_CHATBOT_SUBSCRIPTION_VERSION) invalid();
  const condition = record(subscription.condition), transport = record(subscription.transport);
  if (transport.method !== "webhook") invalid();
  const identity = {
    deliveryId: await deliveryStorageId(rawDeliveryId), occurredAtMs, subscriptionId: matched(subscription.id, ID),
    broadcasterId: matched(condition.broadcaster_user_id, USER_ID),
    botId: matched(condition.user_id, USER_ID), callback: callbackUrl(transport.callback)
  };
  let envelope: VerifiedTwitchChatbotEventSub;
  if (messageType === "webhook_callback_verification") {
    if (subscription.status !== "webhook_callback_verification_pending" || "event" in body) invalid();
    envelope = { ...identity, kind: "challenge", challenge: matched(body.challenge, /^[\x21-\x7e]{1,256}$/u) };
  } else if (messageType === "revocation") {
    if ("event" in body || "challenge" in body || !REVOCATION_STATUSES.includes(subscription.status as RevocationStatus)) invalid();
    envelope = { ...identity, kind: "revocation", reason: subscription.status as RevocationStatus };
  } else {
    if (subscription.status !== "enabled" || "challenge" in body) invalid();
    const event = record(body.event), message = record(event.message);
    if (event.broadcaster_user_id !== identity.broadcasterId) invalid();
    if (!Array.isArray(event.badges) || event.badges.length > 64) invalid();
    const badges = [...new Set(event.badges.map(badge => matched(record(badge).set_id, BADGE)))];
    const sourceChannelId = event.source_broadcaster_user_id == null ? null : matched(event.source_broadcaster_user_id, USER_ID);
    // Shared-chat copies must never be treated as local messages, even if a
    // malformed payload omitted the source broadcaster but included source ID.
    if (event.source_message_id != null) {
      matched(event.source_message_id, ID);
      if (sourceChannelId === null) invalid();
    }
    const messageText=boundedText(message.text,500),emoteCount=verifiedEmoteCount(message.fragments,messageText);
    const notification = Object.freeze({
      userId: matched(event.chatter_user_id, USER_ID),
      messageId: matched(event.message_id, ID),
      text: messageText,
      ...mentionProof(message.text as string,messageText),
      badges: Object.freeze(badges),
      sourceChannelId,
      displayName: boundedText(event.chatter_user_name, 128),
      login: event.chatter_user_login == null ? null : matched(event.chatter_user_login, /^[A-Za-z0-9_]{1,25}$/u),
      ...(emoteCount===undefined?{}:{emoteCount})
    });
    envelope = { ...identity, kind: "notification", notification };
  }
  trusted.add(envelope);
  return Object.freeze(envelope);
}

export function projectTwitchChatbotEventSub(message: VerifiedTwitchChatbotEventSub, binding: TwitchChatbotEventSubBinding): TwitchChatbotEventSubProjection {
  if (!trusted.has(message) || !binding || typeof binding.siteId !== "string" || !ID.test(binding.siteId) ||
      binding.subscriptionId !== message.subscriptionId || binding.broadcasterId !== message.broadcasterId ||
      binding.botId !== message.botId || binding.callback !== message.callback) throw new Error("TWITCH_CHATBOT_EVENTSUB_BINDING_MISMATCH");
  const identity: ChatbotEventSubIdentity = {
    deliveryId: message.deliveryId, occurredAtMs: message.occurredAtMs, subscriptionId: message.subscriptionId,
    broadcasterId: message.broadcasterId, botId: message.botId, callback: message.callback
  };
  if (message.kind === "challenge") return { ...identity, kind: "challenge", challenge: message.challenge };
  if (message.kind === "revocation") return { ...identity, kind: "revocation", reason: message.reason };
  const n = message.notification;
  if (n.userId === binding.botId) return { ...identity, kind: "ignored", reason: "bot_loop" };
  if (n.sourceChannelId !== null && n.sourceChannelId !== binding.broadcasterId) return { ...identity, kind: "ignored", reason: "shared_chat" };
  return {
    ...identity, kind: "event",
    event: {
      verified: true, siteId: binding.siteId, platform: "twitch", channelId: binding.broadcasterId,
      messageId: n.messageId, userId: n.userId, text: n.text, ...(n.firstMentionAscii===undefined?{}:{firstMentionAscii:n.firstMentionAscii}), badges: [...n.badges],
      sourceChannelId: n.sourceChannelId, displayName: n.displayName, ...(n.login !== null ? { login: n.login } : {}), ...(n.emoteCount===undefined?{}:{emoteCount:n.emoteCount}), occurredAtMs: message.occurredAtMs
    }
  };
}

// Short-lived recovery projection, not a provider payload/archive. Only a
// previously signature-validated notification may be sealed. The independent
// encryption domain is also bound to the tenant, subscription and revision.
// No ciphertext or decrypted projection is exposed to a public/admin route.
import {encryptIntegrationToken,decryptIntegrationToken} from "./integration-crypto";
export type SealedChatbotBinding = TwitchChatbotEventSubBinding & {revision:number;acceptedAtMs:number;expiresAtMs:number};
function inboxSecret(secret:string,b:SealedChatbotBinding){
 if(typeof secret!=="string"||secret.length<32||!ID.test(b.siteId)||!ID.test(b.subscriptionId)||!Number.isSafeInteger(b.revision)||b.revision<1||!Number.isSafeInteger(b.acceptedAtMs)||b.expiresAtMs!==b.acceptedAtMs+90_000)invalid();
 return JSON.stringify(["sanci:chatbot-inbox:v1",secret,b.siteId,b.subscriptionId,b.broadcasterId,b.botId,b.callback,b.revision,b.acceptedAtMs,b.expiresAtMs]);
}
export async function sealTwitchChatbotNotification(message:VerifiedTwitchChatbotEventSub,b:SealedChatbotBinding,secret:string){
 if(message.kind!=="notification"||projectTwitchChatbotEventSub(message,b).kind!=="event")invalid();
 return encryptIntegrationToken(inboxSecret(secret,b),JSON.stringify(message));
}
export async function openTwitchChatbotNotification(sealed:{ciphertext:string;iv:string},b:SealedChatbotBinding,secret:string,now=Date.now()):Promise<VerifiedTwitchChatbotEventSub>{
 if(!Number.isSafeInteger(now)||now<b.acceptedAtMs||now>=b.expiresAtMs||typeof sealed.ciphertext!=="string"||sealed.ciphertext.length>12_000||typeof sealed.iv!=="string"||sealed.iv.length!==16)invalid();
 const decoded=record(JSON.parse(await decryptIntegrationToken(inboxSecret(secret,b),sealed.ciphertext,sealed.iv)));
 if(decoded.kind!=="notification"||decoded.subscriptionId!==b.subscriptionId||decoded.broadcasterId!==b.broadcasterId||decoded.botId!==b.botId||decoded.callback!==b.callback||
   !Number.isSafeInteger(decoded.occurredAtMs)||Number(decoded.occurredAtMs)>b.acceptedAtMs+MAX_FUTURE_MS||Number(decoded.occurredAtMs)<b.acceptedAtMs-MAX_AGE_MS)invalid();
 const n=record(decoded.notification);
 if(!Array.isArray(n.badges)||n.badges.length>64)invalid();
 const text=boundedText(n.text,500),mentionCandidate=asciiMention.test(firstArgument(text));
 if(n.firstMentionAscii!==undefined&&(typeof n.firstMentionAscii!=="boolean"||!mentionCandidate))invalid();
 const notification=Object.freeze({userId:matched(n.userId,USER_ID),messageId:matched(n.messageId,ID),text,
  ...(mentionCandidate?{firstMentionAscii:n.firstMentionAscii===true}:{}),
  badges:Object.freeze(n.badges.map(x=>matched(x,BADGE))),sourceChannelId:n.sourceChannelId===null?null:matched(n.sourceChannelId,USER_ID),
  displayName:boundedText(n.displayName,128),login:n.login===null?null:matched(n.login,/^[A-Za-z0-9_]{1,25}$/u),
  ...(n.emoteCount===undefined?{}:{emoteCount:Number.isSafeInteger(n.emoteCount)&&Number(n.emoteCount)>=0&&Number(n.emoteCount)<=500?Number(n.emoteCount):invalid()})});
 const message:VerifiedTwitchChatbotEventSub=Object.freeze({kind:"notification",deliveryId:matched(decoded.deliveryId,ID),occurredAtMs:Number(decoded.occurredAtMs),
  subscriptionId:b.subscriptionId,broadcasterId:b.broadcasterId,botId:b.botId,callback:b.callback,notification});
 trusted.add(message);
 if(projectTwitchChatbotEventSub(message,b).kind!=="event")invalid();
 return message;
}
