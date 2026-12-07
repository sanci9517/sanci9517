const HELIX = "https://api.twitch.tv/helix/chat/messages";
const PROVIDER_ID = /^\d{1,32}$/u;
const CONTROL = /[\u0000-\u001f\u007f]/u;
const DROP_CODES = new Set([
  "unique_mode", "verified_account", "channel_settings", "automod_held", "msg_rejected",
  "msg_bad_characters", "banned_email_alias", "banned_phone_alias", "verified_phone_number", "channel_suspended"
]);

export const TWITCH_CHAT_WRITE_SCOPE = "user:write:chat";
export const TWITCH_CHAT_PIN_SCOPE = "moderator:manage:chat_messages";
export type TwitchChatMessageResult = { sent: boolean; messageId: string | null; dropCode: string | null; pinned: boolean };

export function normalizeTwitchChatMessage(value: unknown): string | null {
  if (typeof value !== "string") return null;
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
    if (typeof result.message_id !== "string" || !result.message_id || result.message_id.length > 128 || CONTROL.test(result.message_id)) {
      throw new Error("TWITCH_CHAT_MESSAGE_INVALID_RESPONSE");
    }
    return { sent: true, messageId: result.message_id, dropCode: null, pinned: false };
  }
  const dropReason = result.drop_reason;
  const drop = dropReason && typeof dropReason === "object" && !Array.isArray(dropReason)
    ? (dropReason as Record<string, unknown>).code : null;
  return { sent: false, messageId: null, dropCode: typeof drop === "string" && DROP_CODES.has(drop) ? drop : "msg_rejected", pinned: false };
}

export async function sendTwitchChatMessage(input: { clientId: string; accessToken: string; broadcasterId: string; senderId: string; message: string; pin?: boolean;beforeWrite?:()=>Promise<void> }): Promise<TwitchChatMessageResult> {
  if (!PROVIDER_ID.test(input.broadcasterId) || input.senderId !== input.broadcasterId) throw new Error("TWITCH_CHAT_MESSAGE_INVALID_REQUEST");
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
  if (!response.ok) throw safeError(response.status);
  let body: unknown;
  try { body = await response.json(); }
  catch { throw new Error("TWITCH_CHAT_MESSAGE_RESULT_UNCONFIRMED"); }
  try {
    const result = normalizeResult(body,input.broadcasterId,input.senderId);
    return { ...result, pinned: result.sent && input.pin === true };
  }
  catch { throw new Error("TWITCH_CHAT_MESSAGE_RESULT_UNCONFIRMED"); }
}
