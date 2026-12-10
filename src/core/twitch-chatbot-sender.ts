import { normalizeTwitchChatMessage, readBoundedTwitchChatResponse, twitchChatDropCode, validTwitchChatCredentials, validTwitchChatMessageId } from "./twitch-chat-message";

const HELIX = "https://api.twitch.tv/helix/chat/messages";
const USER_ID = /^\d{1,32}$/u;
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
export async function sendTwitchChatbotMessage(input: TwitchChatbotSendInput, fetcher: typeof fetch = fetch): Promise<TwitchChatbotSendResult> {
  if (!input || !validTwitchChatCredentials(input.clientId, input.accessToken) ||
      typeof input.broadcasterId !== "string" || !USER_ID.test(input.broadcasterId) ||
      typeof input.botId !== "string" || !USER_ID.test(input.botId) ||
      (input.replyParentMessageId !== undefined && !validTwitchChatMessageId(input.replyParentMessageId)))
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
    const payload = record(await readBoundedTwitchChatResponse(response));
    const data = payload?.data;
    if (!Array.isArray(data) || data.length !== 1) return { status: "uncertain" };
    const result = record(data[0]);
    if (!result || (result.broadcaster_id !== undefined && result.broadcaster_id !== input.broadcasterId) ||
        (result.sender_id !== undefined && result.sender_id !== input.botId)) return { status: "uncertain" };
    if (result?.is_sent === true && validTwitchChatMessageId(result.message_id) && result.drop_reason == null)
      return { status: "sent", messageId: result.message_id };
    if (result?.is_sent === false) {
      const code = record(result.drop_reason)?.code;
      return { status: "dropped", dropCode: twitchChatDropCode(code) };
    }
    return { status: "uncertain" };
  } catch {
    // Never log provider response bodies, credentials, or chat messages.
    return { status: "uncertain" };
  }
}
