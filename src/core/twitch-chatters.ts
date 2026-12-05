const HELIX = "https://api.twitch.tv/helix/chat/chatters";
const TWITCH_ID = /^\d{1,32}$/u;
const LOGIN = /^[A-Za-z0-9_]{1,25}$/u;
const MAX_CURSOR_LENGTH = 4096;
const CONTROL = /[\u0000-\u001f\u007f]/u;

export const TWITCH_CHATTERS_READ_SCOPE = "moderator:read:chatters";
export const TWITCH_CHATTERS_PAGE_SIZE = 100;

export type TwitchChatter = { id: string; login: string; name: string };
export type TwitchChattersPage = { items: TwitchChatter[]; total: number; nextCursor: string | null };

function safeError(status: number): Error {
  if (status === 401) return new Error("TWITCH_CHATTERS_AUTHORIZATION_FAILED");
  if (status === 403) return new Error("TWITCH_CHATTERS_FORBIDDEN");
  if (status === 404) return new Error("TWITCH_CHATTERS_NOT_FOUND");
  if (status === 429) return new Error("TWITCH_CHATTERS_RATE_LIMITED");
  if (status === 400 || status === 422) return new Error("TWITCH_CHATTERS_PROVIDER_REJECTED");
  return new Error("TWITCH_CHATTERS_UNAVAILABLE");
}

export function normalizeTwitchChattersCursor(value: unknown): string | null | undefined {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || value.length > MAX_CURSOR_LENGTH || CONTROL.test(value)) return undefined;
  return value;
}

function requestUrl(broadcasterId: string, cursor: string | null): URL {
  if (!TWITCH_ID.test(broadcasterId)) throw new Error("TWITCH_CHATTERS_INVALID_REQUEST");
  const url = new URL(HELIX);
  url.searchParams.set("broadcaster_id", broadcasterId);
  // The token belongs to the broadcaster, so its user ID is also the only
  // moderator identity sent. Browser supplied IDs are never accepted here.
  url.searchParams.set("moderator_id", broadcasterId);
  url.searchParams.set("first", String(TWITCH_CHATTERS_PAGE_SIZE));
  if (cursor !== null) url.searchParams.set("after", cursor);
  return url;
}

function normalizePage(value: unknown): TwitchChattersPage {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("TWITCH_CHATTERS_INVALID_RESPONSE");
  const payload = value as Record<string, unknown>;
  if (!Array.isArray(payload.data) || payload.data.length > TWITCH_CHATTERS_PAGE_SIZE ||
      !Number.isSafeInteger(payload.total) || Number(payload.total) < 0) throw new Error("TWITCH_CHATTERS_INVALID_RESPONSE");

  const items: TwitchChatter[] = [];
  for (const raw of payload.data) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("TWITCH_CHATTERS_INVALID_RESPONSE");
    const row = raw as Record<string, unknown>;
    if (typeof row.user_id !== "string" || !TWITCH_ID.test(row.user_id) ||
        typeof row.user_login !== "string" || !LOGIN.test(row.user_login) ||
        typeof row.user_name !== "string" || row.user_name.length < 1 || row.user_name.length > 100 || CONTROL.test(row.user_name)) {
      throw new Error("TWITCH_CHATTERS_INVALID_RESPONSE");
    }
    items.push({ id: row.user_id, login: row.user_login, name: row.user_name });
  }

  const pagination = payload.pagination;
  if (pagination !== undefined && (!pagination || typeof pagination !== "object" || Array.isArray(pagination))) {
    throw new Error("TWITCH_CHATTERS_INVALID_RESPONSE");
  }
  const rawCursor = (pagination as Record<string, unknown> | undefined)?.cursor;
  const nextCursor = normalizeTwitchChattersCursor(rawCursor);
  if (nextCursor === undefined) throw new Error("TWITCH_CHATTERS_INVALID_RESPONSE");
  return { items, total: Number(payload.total), nextCursor };
}

export async function readTwitchChatters(input: {
  clientId: string; accessToken: string; broadcasterId: string; cursor?: unknown;
}): Promise<TwitchChattersPage> {
  const cursor = normalizeTwitchChattersCursor(input.cursor);
  if (cursor === undefined) throw new Error("TWITCH_CHATTERS_INVALID_REQUEST");
  const url = requestUrl(input.broadcasterId, cursor);
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { "Client-Id": input.clientId, Authorization: `Bearer ${input.accessToken}` },
      redirect: "manual",
      signal: AbortSignal.timeout(4_000)
    });
  } catch (cause) {
    if (cause instanceof Error && cause.name === "TimeoutError") throw new Error("TWITCH_CHATTERS_TIMEOUT");
    throw new Error("TWITCH_CHATTERS_UNAVAILABLE");
  }
  if (!response.ok) throw safeError(response.status);
  let payload: unknown;
  try { payload = await response.json(); }
  catch { throw new Error("TWITCH_CHATTERS_INVALID_RESPONSE"); }
  return normalizePage(payload);
}
