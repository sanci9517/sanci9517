const HELIX = "https://api.twitch.tv/helix/chat/settings";
const PROVIDER_ID = /^[A-Za-z0-9_-]{1,64}$/u;
const CONTROL = /[\u0000-\u001f\u007f]/u;
const CHAT_DELAY_SECONDS = new Set([2, 4, 6]);

export const TWITCH_CHAT_SETTINGS_READ_SCOPE = "moderator:read:chat_settings";
export const TWITCH_CHAT_SETTINGS_MANAGE_SCOPE = "moderator:manage:chat_settings";

export type TwitchChatSettings = {
  emoteMode: boolean;
  followerMode: boolean;
  followerModeDuration: number | null;
  subscriberMode: boolean;
  slowMode: boolean;
  slowModeWaitTime: number | null;
  uniqueChatMode: boolean;
  nonModeratorChatDelay: boolean | null;
  nonModeratorChatDelayDuration: number | null;
};

export type TwitchChatSettingsUpdate = Partial<TwitchChatSettings>;

const UPDATE_FIELDS = new Set([
  "emoteMode", "followerMode", "followerModeDuration", "subscriberMode",
  "slowMode", "slowModeWaitTime", "uniqueChatMode", "nonModeratorChatDelay",
  "nonModeratorChatDelayDuration"
]);

function safeError(status: number): Error {
  if (status === 401) return new Error("TWITCH_CHAT_SETTINGS_AUTHORIZATION_FAILED");
  if (status === 403) return new Error("TWITCH_CHAT_SETTINGS_FORBIDDEN");
  if (status === 404) return new Error("TWITCH_CHAT_SETTINGS_NOT_FOUND");
  if (status === 429) return new Error("TWITCH_CHAT_SETTINGS_RATE_LIMITED");
  if (status === 400 || status === 422) return new Error("TWITCH_CHAT_SETTINGS_PROVIDER_REJECTED");
  return new Error("TWITCH_CHAT_SETTINGS_UNAVAILABLE");
}

function boundedInteger(value: unknown, min: number, max: number): value is number {
  return Number.isSafeInteger(value) && Number(value) >= min && Number(value) <= max;
}

export function normalizeTwitchChatSettingsUpdate(value: unknown): TwitchChatSettingsUpdate | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const keys = Object.keys(row);
  if (!keys.length || keys.some(key => !UPDATE_FIELDS.has(key))) return null;

  for (const key of ["emoteMode", "followerMode", "subscriberMode", "slowMode", "uniqueChatMode", "nonModeratorChatDelay"]) {
    if (key in row && typeof row[key] !== "boolean") return null;
  }
  if ("followerModeDuration" in row && (!boundedInteger(row.followerModeDuration, 0, 129_600) || row.followerMode !== true)) return null;
  if (row.followerMode === true && !("followerModeDuration" in row)) return null;
  if ("slowModeWaitTime" in row && (!boundedInteger(row.slowModeWaitTime, 3, 120) || row.slowMode !== true)) return null;
  if (row.slowMode === true && !("slowModeWaitTime" in row)) return null;
  if ("nonModeratorChatDelayDuration" in row && (typeof row.nonModeratorChatDelayDuration !== "number" || !CHAT_DELAY_SECONDS.has(row.nonModeratorChatDelayDuration) || row.nonModeratorChatDelay !== true)) return null;
  if (row.nonModeratorChatDelay === true && (typeof row.nonModeratorChatDelayDuration !== "number" || !CHAT_DELAY_SECONDS.has(row.nonModeratorChatDelayDuration))) return null;

  return { ...row } as TwitchChatSettingsUpdate;
}

function normalizeSettings(value: unknown, broadcasterId: string): TwitchChatSettings | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const known = new Set([
    "broadcaster_id", "moderator_id", "emote_mode", "follower_mode", "follower_mode_duration",
    "subscriber_mode", "slow_mode", "slow_mode_wait_time", "unique_chat_mode",
    "non_moderator_chat_delay", "non_moderator_chat_delay_duration"
  ]);
  if (Object.keys(row).some(key => !known.has(key)) || row.broadcaster_id !== broadcasterId ||
      (row.moderator_id !== undefined && row.moderator_id !== broadcasterId) ||
      typeof row.emote_mode !== "boolean" || typeof row.follower_mode !== "boolean" ||
      typeof row.subscriber_mode !== "boolean" || typeof row.slow_mode !== "boolean" ||
      typeof row.unique_chat_mode !== "boolean") return null;

  const followerDuration = row.follower_mode_duration;
  const slowWait = row.slow_mode_wait_time;
  const delayEnabled = row.non_moderator_chat_delay;
  const delayDuration = row.non_moderator_chat_delay_duration;
  if (followerDuration !== null && followerDuration !== undefined && !boundedInteger(followerDuration, 0, 129_600)) return null;
  if (slowWait !== null && slowWait !== undefined && !boundedInteger(slowWait, 3, 120)) return null;
  if (delayEnabled !== undefined && typeof delayEnabled !== "boolean") return null;
  if (delayDuration !== null && delayDuration !== undefined && (typeof delayDuration !== "number" || !CHAT_DELAY_SECONDS.has(delayDuration))) return null;
  if (row.follower_mode && followerDuration == null) return null;
  if (row.slow_mode && slowWait == null) return null;
  if (delayEnabled === true && delayDuration == null) return null;
  if (delayEnabled === false && delayDuration != null) return null;

  return {
    emoteMode: row.emote_mode,
    followerMode: row.follower_mode,
    followerModeDuration: row.follower_mode ? Number(followerDuration) : null,
    subscriberMode: row.subscriber_mode,
    slowMode: row.slow_mode,
    slowModeWaitTime: row.slow_mode ? Number(slowWait) : null,
    uniqueChatMode: row.unique_chat_mode,
    nonModeratorChatDelay: typeof delayEnabled === "boolean" ? delayEnabled : null,
    nonModeratorChatDelayDuration: delayEnabled === true ? Number(delayDuration) : null
  };
}

async function helix(input: { clientId: string; accessToken: string }, url: URL, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, {
      ...init,
      headers: { "Client-Id": input.clientId, Authorization: `Bearer ${input.accessToken}`, ...(init?.headers ?? {}) },
      redirect: "manual",
      signal: AbortSignal.timeout(4_000)
    });
  } catch (cause) {
    if (cause instanceof Error && cause.name === "TimeoutError") throw new Error("TWITCH_CHAT_SETTINGS_TIMEOUT");
    throw new Error("TWITCH_CHAT_SETTINGS_UNAVAILABLE");
  }
}

async function responseSettings(response: Response, broadcasterId: string): Promise<TwitchChatSettings> {
  let payload: Record<string, unknown>;
  try {
    payload = await response.json() as Record<string, unknown>;
  } catch { throw new Error("TWITCH_CHAT_SETTINGS_INVALID_RESPONSE"); }
  if (!payload || !Array.isArray(payload.data) || payload.data.length !== 1) throw new Error("TWITCH_CHAT_SETTINGS_INVALID_RESPONSE");
  const settings = normalizeSettings(payload.data[0], broadcasterId);
  if (!settings) throw new Error("TWITCH_CHAT_SETTINGS_INVALID_RESPONSE");
  return settings;
}

function requestUrl(broadcasterId: string): URL {
  if (!PROVIDER_ID.test(broadcasterId) || CONTROL.test(broadcasterId)) throw new Error("TWITCH_CHAT_SETTINGS_INVALID_REQUEST");
  const url = new URL(HELIX);
  url.searchParams.set("broadcaster_id", broadcasterId);
  // The OAuth connection is the broadcaster account. Supplying the matching
  // moderator_id also allows Helix to return the optional moderator-only delay.
  url.searchParams.set("moderator_id", broadcasterId);
  return url;
}

export async function readTwitchChatSettings(input: { clientId: string; accessToken: string; broadcasterId: string }): Promise<TwitchChatSettings> {
  const response = await helix(input, requestUrl(input.broadcasterId));
  if (!response.ok) throw safeError(response.status);
  return responseSettings(response, input.broadcasterId);
}

function helixUpdate(update: TwitchChatSettingsUpdate): Record<string, unknown> {
  const names: Record<string, string> = {
    emoteMode: "emote_mode", followerMode: "follower_mode", followerModeDuration: "follower_mode_duration",
    subscriberMode: "subscriber_mode", slowMode: "slow_mode", slowModeWaitTime: "slow_mode_wait_time",
    uniqueChatMode: "unique_chat_mode", nonModeratorChatDelay: "non_moderator_chat_delay",
    nonModeratorChatDelayDuration: "non_moderator_chat_delay_duration"
  };
  return Object.fromEntries(Object.entries(update).map(([key, value]) => [names[key], value]));
}

export async function updateTwitchChatSettings(input: { clientId: string; accessToken: string; broadcasterId: string; update: TwitchChatSettingsUpdate;beforeWrite?:()=>Promise<void> }): Promise<TwitchChatSettings> {
  const update = normalizeTwitchChatSettingsUpdate(input.update);
  if (!update) throw new Error("TWITCH_CHAT_SETTINGS_INVALID_REQUEST");
  const body = JSON.stringify(helixUpdate(update));
  await input.beforeWrite?.();
  let response: Response;
  try {
    response = await helix(input, requestUrl(input.broadcasterId), { method: "PATCH", headers: { "Content-Type": "application/json" }, body });
  } catch (cause) {
    throw new Error(cause instanceof Error && cause.message.startsWith("TWITCH_CHAT_SETTINGS")
      ? "TWITCH_CHAT_SETTINGS_RESULT_UNCONFIRMED" : "TWITCH_CHAT_SETTINGS_UNAVAILABLE");
  }
  if (!response.ok) {
    if ((response.status>=300&&response.status<400)||response.status >= 500) throw new Error("TWITCH_CHAT_SETTINGS_RESULT_UNCONFIRMED");
    throw safeError(response.status);
  }
  try { return await responseSettings(response, input.broadcasterId); }
  catch { throw new Error("TWITCH_CHAT_SETTINGS_RESULT_UNCONFIRMED"); }
}
