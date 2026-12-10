const HELIX = "https://api.twitch.tv/helix/chat/messages";
const PROVIDER_ID = /^\d{1,32}$/u;
const MESSAGE_ID = /^[A-Za-z0-9_-]{1,128}$/u;
const CLIENT_ID = /^[A-Za-z0-9_-]{1,128}$/u;
const TOKEN = /^[\x21-\x7e]{1,2048}$/u;
const CONTROL = /[\p{Cc}\p{Cs}\u2028\u2029\u202a-\u202e\u2066-\u2069]/u;
const MAX_RESPONSE_BYTES = 16 * 1024;
const DROP_CODES = new Set([
  "unique_mode", "verified_account", "channel_settings", "automod_held", "msg_rejected",
  "msg_bad_characters", "banned_email_alias", "banned_phone_alias", "verified_phone_number", "channel_suspended",
  "user_banned", "user_warned", "user_timed_out", "emote_only_mode", "slow_mode", "followers_only_mode", "subs_only_mode",
  "msg_banned", "msg_channel_suspended", "msg_duplicate", "msg_emoteonly", "msg_followersonly",
  "msg_followersonly_followed", "msg_followersonly_zero", "msg_r9k", "msg_ratelimit", "msg_slowmode",
  "msg_subsonly", "msg_suspended", "msg_timedout", "msg_verified_email", "msg_verified_phone"
]);

// Both transports use the same validated, non-secret result projection.
export function twitchChatDropCode(value: unknown): string {
  return typeof value === "string" && DROP_CODES.has(value) ? value : "msg_rejected";
}
export function validTwitchChatCredentials(clientId: unknown, token: unknown): boolean {
  return typeof clientId === "string" && CLIENT_ID.test(clientId) &&
    typeof token === "string" && TOKEN.test(token);
}
export function validTwitchChatMessageId(value: unknown): value is string {
  return typeof value === "string" && MESSAGE_ID.test(value);
}

export const TWITCH_CHAT_WRITE_SCOPE = "user:write:chat";
export const TWITCH_CHAT_PIN_SCOPE = "moderator:manage:chat_messages";
export type TwitchChatMessageResult = { sent: boolean; messageId: string | null; dropCode: string | null; pinned: boolean };

export function normalizeTwitchChatMessage(value: unknown): string | null {
  if (typeof value !== "string" || CONTROL.test(value)) return null;
  const message = value.normalize("NFC").trim();
  if (!message || [...message].length > 500 || CONTROL.test(message)) return null;
  return message;
}

function safeError(status: number): Error {
  if (status === 401) return new Error("TWITCH_CHAT_MESSAGE_AUTHORIZATION_FAILED");
  if (status === 403) return new Error("TWITCH_CHAT_MESSAGE_FORBIDDEN");
  if (status === 404) return new Error("TWITCH_CHAT_MESSAGE_NOT_FOUND");
  if (status === 429) return new Error("TWITCH_CHAT_MESSAGE_RATE_LIMITED");
  if (status === 400 || status === 422) return new Error("TWITCH_CHAT_MESSAGE_PROVIDER_REJECTED");
  return new Error("TWITCH_CHAT_MESSAGE_RESULT_UNCONFIRMED");
}

export async function readBoundedTwitchChatResponse(response: Response): Promise<unknown> {
  const declared = response.headers.get("content-length");
  if (declared !== null && (!/^\d{1,6}$/u.test(declared) || Number(declared) > MAX_RESPONSE_BYTES)) {
    void response.body?.cancel().catch(() => undefined);
    throw new Error("INVALID_RESPONSE");
  }
  if (!response.body) throw new Error("INVALID_RESPONSE");
  const reader = response.body.getReader(), data = new Uint8Array(MAX_RESPONSE_BYTES);
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.byteLength > MAX_RESPONSE_BYTES) {
        void reader.cancel().catch(() => undefined);
        throw new Error("INVALID_RESPONSE");
      }
      data.set(value, length);
      length += value.byteLength;
    }
  } finally { reader.releaseLock(); }
  return JSON.parse(new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(data.subarray(0, length)));
}

function normalizeResult(value: unknown,broadcasterId:string,senderId:string): TwitchChatMessageResult {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("TWITCH_CHAT_MESSAGE_INVALID_RESPONSE");
  const payload = value as Record<string, unknown>;
  if (!Array.isArray(payload.data) || payload.data.length !== 1) throw new Error("TWITCH_CHAT_MESSAGE_INVALID_RESPONSE");
  const row = payload.data[0];
  if (!row || typeof row !== "object" || Array.isArray(row)) throw new Error("TWITCH_CHAT_MESSAGE_INVALID_RESPONSE");
  const result = row as Record<string, unknown>;
  if((result.broadcaster_id!==undefined&&result.broadcaster_id!==broadcasterId)||(result.sender_id!==undefined&&result.sender_id!==senderId))throw new Error("TWITCH_CHAT_MESSAGE_INVALID_RESPONSE");
  if (typeof result.is_sent !== "boolean") throw new Error("TWITCH_CHAT_MESSAGE_INVALID_RESPONSE");
  if (result.is_sent) {
    if (result.drop_reason != null || !validTwitchChatMessageId(result.message_id)) {
      throw new Error("TWITCH_CHAT_MESSAGE_INVALID_RESPONSE");
    }
    return { sent: true, messageId: result.message_id, dropCode: null, pinned: false };
  }
  const dropReason = result.drop_reason;
  const drop = dropReason && typeof dropReason === "object" && !Array.isArray(dropReason)
    ? (dropReason as Record<string, unknown>).code : null;
  return { sent: false, messageId: null, dropCode: twitchChatDropCode(drop), pinned: false };
}

export async function sendTwitchChatMessage(input: { clientId: string; accessToken: string; broadcasterId: string; senderId: string; message: string; pin?: boolean;beforeWrite?:()=>Promise<void> }): Promise<TwitchChatMessageResult> {
  if (!input || !validTwitchChatCredentials(input.clientId, input.accessToken) ||
      typeof input.broadcasterId !== "string" || !PROVIDER_ID.test(input.broadcasterId) || input.senderId !== input.broadcasterId) throw new Error("TWITCH_CHAT_MESSAGE_INVALID_REQUEST");
  if (input.pin !== undefined && typeof input.pin !== "boolean") throw new Error("TWITCH_CHAT_MESSAGE_INVALID_REQUEST");
  const message = normalizeTwitchChatMessage(input.message);
  if (!message) throw new Error("TWITCH_CHAT_MESSAGE_INVALID_REQUEST");
  await input.beforeWrite?.();
  let response: Response;
  try {
    response = await fetch(HELIX, {
      method: "POST",
      headers: { "Client-Id": input.clientId, Authorization: `Bearer ${input.accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ broadcaster_id: input.broadcasterId, sender_id: input.senderId, message, ...(input.pin ? { pin: true } : {}) }),
      redirect: "manual",
      signal: AbortSignal.timeout(4_000)
    });
  } catch {
    // The provider may have accepted the non-idempotent write before the
    // connection failed. Callers must never retry it automatically.
    throw new Error("TWITCH_CHAT_MESSAGE_RESULT_UNCONFIRMED");
  }
  if (response.status !== 200) {
    void response.body?.cancel().catch(() => undefined);
    throw safeError(response.status);
  }
  let body: unknown;
  try { body = await readBoundedTwitchChatResponse(response); }
  catch { throw new Error("TWITCH_CHAT_MESSAGE_RESULT_UNCONFIRMED"); }
  try {
    const result = normalizeResult(body,input.broadcasterId,input.senderId);
    return { ...result, pinned: result.sent && input.pin === true };
  }
  catch { throw new Error("TWITCH_CHAT_MESSAGE_RESULT_UNCONFIRMED"); }
}
