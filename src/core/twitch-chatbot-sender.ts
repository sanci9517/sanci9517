import { normalizeTwitchChatMessage } from "./twitch-chat-message";

const HELIX = "https://api.twitch.tv/helix/chat/messages";
const USER_ID = /^\d{1,32}$/u;
const MESSAGE_ID = /^[A-Za-z0-9_-]{1,128}$/u;
const CLIENT_ID = /^[A-Za-z0-9_-]{1,128}$/u;
const TOKEN = /^[\x21-\x7e]{1,2048}$/u;
const MAX_RESPONSE_BYTES = 16 * 1024;
const DROP_CODES = new Set([
  "unique_mode", "verified_account", "channel_settings", "automod_held", "msg_rejected",
  "msg_bad_characters", "banned_email_alias", "banned_phone_alias", "verified_phone_number", "channel_suspended",
  "user_banned", "user_warned", "user_timed_out", "emote_only_mode", "slow_mode", "followers_only_mode", "subs_only_mode",
  "msg_banned", "msg_channel_suspended", "msg_duplicate", "msg_emoteonly", "msg_followersonly",
  "msg_followersonly_followed", "msg_followersonly_zero", "msg_r9k", "msg_ratelimit", "msg_slowmode",
  "msg_subsonly", "msg_suspended", "msg_timedout", "msg_verified_email", "msg_verified_phone"
]);

export const TWITCH_CHATBOT_READ_SCOPES = ["user:read:chat", "user:bot"] as const;
export const TWITCH_CHATBOT_WRITE_SCOPES = ["user:write:chat", "user:bot"] as const;
export const TWITCH_CHATBOT_CHANNEL_SCOPE = "channel:bot";

type BotGrant = {
  broadcasterId: string; botId: string;
  // Must come from validated provider grants for the same client and identities,
  // never from untrusted API request input.
  botScopes: readonly string[];
  broadcasterScopes: readonly string[];
  botIsModerator?: boolean;
};
export function hasTwitchChatbotGrant(grant: BotGrant, purpose: "read" | "write"): boolean {
  if (!grant || typeof grant.broadcasterId !== "string" || !USER_ID.test(grant.broadcasterId) ||
      typeof grant.botId !== "string" || !USER_ID.test(grant.botId) ||
      (purpose !== "read" && purpose !== "write") ||
      !Array.isArray(grant.botScopes) || !Array.isArray(grant.broadcasterScopes)) return false;
  const required = purpose === "read" ? TWITCH_CHATBOT_READ_SCOPES : TWITCH_CHATBOT_WRITE_SCOPES;
  return required.every(scope => grant.botScopes.includes(scope)) &&
    (grant.broadcasterScopes.includes(TWITCH_CHATBOT_CHANNEL_SCOPE) ||
     grant.botId === grant.broadcasterId || grant.botIsModerator === true);
}

export type TwitchChatbotSendInput = BotGrant & {
  clientId: string;
  /** App access token obtained from Twitch for the same client ID. */
  accessToken: string;
  message: string;
  replyParentMessageId?: string;
};
type RejectionCode = "invalid_request" | "missing_grant" | "authorization_failed" | "forbidden" | "not_found" | "provider_rejected";
export type TwitchChatbotSendResult =
  | { status: "sent"; messageId: string }
  | { status: "dropped"; dropCode: string }
  | { status: "rate_limited"; retryAfterSeconds: number | null }
  | { status: "rejected"; code: RejectionCode }
  | { status: "uncertain" };

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}
function boundedRetryAfter(headers: Headers): number | null {
  const relative = headers.get("Retry-After");
  if (relative !== null && /^\d{1,8}$/u.test(relative)) return Math.min(Number(relative), 86400);
  const reset = headers.get("Ratelimit-Reset");
  if (reset !== null && /^\d{1,12}$/u.test(reset)) return Math.min(Math.max(0, Math.ceil(Number(reset) - Date.now() / 1000)), 86400);
  return null;
}
async function boundedResponse(response: Response): Promise<unknown> {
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

export async function sendTwitchChatbotMessage(input: TwitchChatbotSendInput, fetcher: typeof fetch = fetch): Promise<TwitchChatbotSendResult> {
  if (!input || typeof input.clientId !== "string" || !CLIENT_ID.test(input.clientId) ||
      typeof input.accessToken !== "string" || !TOKEN.test(input.accessToken) ||
      typeof input.broadcasterId !== "string" || !USER_ID.test(input.broadcasterId) ||
      typeof input.botId !== "string" || !USER_ID.test(input.botId) ||
      (input.replyParentMessageId !== undefined && (typeof input.replyParentMessageId !== "string" || !MESSAGE_ID.test(input.replyParentMessageId))))
    return { status: "rejected", code: "invalid_request" };
  const message = normalizeTwitchChatMessage(input.message);
  if (!message) return { status: "rejected", code: "invalid_request" };
  if (!hasTwitchChatbotGrant(input, "write")) return { status: "rejected", code: "missing_grant" };

  try {
    // App token only. Twitch sends user-token messages across all shared
    // channels and rejects for_source_only with a user access token.
    // Exactly one attempt: timeout, transport failure, or ambiguous provider
    // response may already have caused a chat message to be sent.
    const response = await fetcher(HELIX, {
      method: "POST",
      headers: { "Client-Id": input.clientId, Authorization: "Bearer " + input.accessToken, "Content-Type": "application/json" },
      redirect: "manual", signal: AbortSignal.timeout(4000),
      body: JSON.stringify({
        broadcaster_id: input.broadcasterId, sender_id: input.botId, message,
        for_source_only: true, ...(input.replyParentMessageId === undefined ? {} : { reply_parent_message_id: input.replyParentMessageId })
      })
    });
    if (response.status !== 200) {
      void response.body?.cancel().catch(() => undefined);
      if (response.status === 429) return { status: "rate_limited", retryAfterSeconds: boundedRetryAfter(response.headers) };
      if (response.status === 401) return { status: "rejected", code: "authorization_failed" };
      if (response.status === 403) return { status: "rejected", code: "forbidden" };
      if (response.status === 404) return { status: "rejected", code: "not_found" };
      if (response.status === 400 || response.status === 422) return { status: "rejected", code: "provider_rejected" };
      return { status: "uncertain" };
    }
    const payload = record(await boundedResponse(response));
    const data = payload?.data;
    if (!Array.isArray(data) || data.length !== 1) return { status: "uncertain" };
    const result = record(data[0]);
    if (result?.is_sent === true && typeof result.message_id === "string" && MESSAGE_ID.test(result.message_id) && result.drop_reason == null)
      return { status: "sent", messageId: result.message_id };
    if (result?.is_sent === false) {
      const code = record(result.drop_reason)?.code;
      return { status: "dropped", dropCode: typeof code === "string" && DROP_CODES.has(code) ? code : "msg_rejected" };
    }
    return { status: "uncertain" };
  } catch {
    // Never log provider response bodies, credentials, or chat messages.
    return { status: "uncertain" };
  }
}
