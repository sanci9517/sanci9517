const HELIX = "https://api.twitch.tv/helix/chat/announcements";
const PROVIDER_ID = /^\d{1,32}$/u;
const CONTROL = /[\u0000-\u001f\u007f]/u;
const COLORS = new Set(["blue", "green", "orange", "purple", "primary"]);

export const TWITCH_CHAT_ANNOUNCEMENT_SCOPE = "moderator:manage:announcements";
export type TwitchChatAnnouncementColor = "blue" | "green" | "orange" | "purple" | "primary";
export type TwitchChatAnnouncement = { message: string; color: TwitchChatAnnouncementColor };

export function normalizeTwitchChatAnnouncement(value: unknown): TwitchChatAnnouncement | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some(key => key !== "message" && key !== "color")) return null;
  if (typeof input.message !== "string") return null;
  const message = input.message.normalize("NFC").trim();
  if (!message || [...message].length > 500 || CONTROL.test(message)) return null;
  const color = input.color === undefined ? "primary" : input.color;
  if (typeof color !== "string" || !COLORS.has(color)) return null;
  return { message, color: color as TwitchChatAnnouncementColor };
}

function safeError(status: number): Error {
  if (status === 401) return new Error("TWITCH_CHAT_ANNOUNCEMENT_AUTHORIZATION_FAILED");
  if (status === 403) return new Error("TWITCH_CHAT_ANNOUNCEMENT_FORBIDDEN");
  if (status === 429) return new Error("TWITCH_CHAT_ANNOUNCEMENT_RATE_LIMITED");
  if (status === 400 || status === 422) return new Error("TWITCH_CHAT_ANNOUNCEMENT_PROVIDER_REJECTED");
  return new Error("TWITCH_CHAT_ANNOUNCEMENT_RESULT_UNCONFIRMED");
}

export async function sendTwitchChatAnnouncement(input: {
  clientId: string; accessToken: string; broadcasterId: string; moderatorId: string; message: string; color: TwitchChatAnnouncementColor;beforeWrite?:()=>Promise<void>;
}): Promise<{ sent: true; color: TwitchChatAnnouncementColor }> {
  if (!PROVIDER_ID.test(input.broadcasterId) || input.moderatorId !== input.broadcasterId) {
    throw new Error("TWITCH_CHAT_ANNOUNCEMENT_INVALID_REQUEST");
  }
  const normalized = normalizeTwitchChatAnnouncement({ message: input.message, color: input.color });
  if (!normalized) throw new Error("TWITCH_CHAT_ANNOUNCEMENT_INVALID_REQUEST");

  const url = new URL(HELIX);
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  url.searchParams.set("moderator_id", input.moderatorId);
  await input.beforeWrite?.();
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Client-Id": input.clientId, Authorization: "Bearer " + input.accessToken, "Content-Type": "application/json" },
      body: JSON.stringify({ message: normalized.message, color: normalized.color }),
      redirect: "manual",
      signal: AbortSignal.timeout(4_000)
    });
  } catch {
    // Twitch may accept this non-idempotent write before a connection fails.
    throw new Error("TWITCH_CHAT_ANNOUNCEMENT_RESULT_UNCONFIRMED");
  }
  if (!response.ok) throw safeError(response.status);
  if (response.status !== 204) throw new Error("TWITCH_CHAT_ANNOUNCEMENT_RESULT_UNCONFIRMED");
  return { sent: true, color: normalized.color };
}
