const HELIX = "https://api.twitch.tv/helix";
const MAX_CATEGORY_QUERY_LENGTH = 80;
const MAX_CATEGORIES = 20;

export const TWITCH_BROADCAST_MANAGE_SCOPE = "channel:manage:broadcast";

export type TwitchBroadcastInfo = {
  title: string;
  categoryId: string;
  categoryName: string;
};

export type TwitchCategory = { id: string; name: string };

export type TwitchBroadcastUpdate =
  | { title: string }
  | { categoryId: string };

function safeProviderError(response: Response): Error {
  if (response.status === 401) return new Error("TWITCH_BROADCAST_AUTHORIZATION_FAILED");
  if (response.status === 403) return new Error("TWITCH_BROADCAST_SCOPE_REQUIRED");
  if (response.status === 429) return new Error("TWITCH_BROADCAST_RATE_LIMITED");
  if (response.status === 400) return new Error("TWITCH_BROADCAST_INVALID_REQUEST");
  return new Error("TWITCH_BROADCAST_UNAVAILABLE");
}

function headers(clientId: string, accessToken: string): Record<string, string> {
  return { "Client-Id": clientId, Authorization: `Bearer ${accessToken}` };
}

export function normalizeTwitchBroadcastUpdate(value: unknown): TwitchBroadcastUpdate | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.length !== 1) return null;
  if (keys[0] === "title" && typeof record.title === "string" && record.title.length <= 140 && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(record.title)) {
    return { title: record.title };
  }
  if (keys[0] === "categoryId" && typeof record.categoryId === "string" && (record.categoryId === "0" || /^\d{1,32}$/u.test(record.categoryId))) {
    return { categoryId: record.categoryId };
  }
  return null;
}

export async function readTwitchBroadcastInfo(input: {
  clientId: string;
  accessToken: string;
  broadcasterId: string;
}): Promise<TwitchBroadcastInfo> {
  const url = new URL(`${HELIX}/channels`);
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  let response: Response;
  try {
    response = await fetch(url, { headers: headers(input.clientId, input.accessToken), redirect: "manual", signal: AbortSignal.timeout(4_000) });
  } catch (cause) {
    throw new Error(cause instanceof Error && cause.name === "TimeoutError" ? "TWITCH_BROADCAST_TIMEOUT" : "TWITCH_BROADCAST_UNAVAILABLE");
  }
  if (!response.ok) throw safeProviderError(response);
  try {
    const body = await response.json() as { data?: unknown };
    if (!Array.isArray(body.data) || body.data.length !== 1) throw new Error("invalid");
    const row = body.data[0] as Record<string, unknown>;
    if (row.broadcaster_id !== input.broadcasterId || typeof row.title !== "string" || row.title.length > 140 ||
        typeof row.game_id !== "string" || (row.game_id !== "" && !/^\d{1,32}$/u.test(row.game_id)) ||
        typeof row.game_name !== "string" || row.game_name.length > 100) throw new Error("invalid");
    return { title: row.title, categoryId: row.game_id, categoryName: row.game_name };
  } catch {
    throw new Error("TWITCH_BROADCAST_INVALID_RESPONSE");
  }
}

export async function searchTwitchCategories(input: {
  clientId: string;
  accessToken: string;
  query: string;
}): Promise<TwitchCategory[]> {
  const query = input.query.trim();
  if (query.length < 2 || query.length > MAX_CATEGORY_QUERY_LENGTH) throw new Error("TWITCH_CATEGORY_QUERY_INVALID");
  const url = new URL(`${HELIX}/search/categories`);
  url.searchParams.set("query", query);
  url.searchParams.set("first", String(MAX_CATEGORIES));
  let response: Response;
  try {
    response = await fetch(url, { headers: headers(input.clientId, input.accessToken), redirect: "manual", signal: AbortSignal.timeout(4_000) });
  } catch (cause) {
    throw new Error(cause instanceof Error && cause.name === "TimeoutError" ? "TWITCH_BROADCAST_TIMEOUT" : "TWITCH_BROADCAST_UNAVAILABLE");
  }
  if (!response.ok) throw safeProviderError(response);
  try {
    const body = await response.json() as { data?: unknown };
    if (!Array.isArray(body.data) || body.data.length > MAX_CATEGORIES) throw new Error("invalid");
    return body.data.map(value => {
      const row = value as Record<string, unknown>;
      if (!row || typeof row.id !== "string" || !/^\d{1,32}$/u.test(row.id) || typeof row.name !== "string" || !row.name.trim() || row.name.length > 100) throw new Error("invalid");
      return { id: row.id, name: row.name };
    });
  } catch {
    throw new Error("TWITCH_BROADCAST_INVALID_RESPONSE");
  }
}

export async function updateTwitchBroadcast(input: {
  clientId: string;
  accessToken: string;
  broadcasterId: string;
  update: TwitchBroadcastUpdate;
}): Promise<void> {
  const url = new URL(`${HELIX}/channels`);
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  const body = "title" in input.update ? { title: input.update.title } : { game_id: input.update.categoryId };
  let response: Response;
  try {
    response = await fetch(url, {
      method: "PATCH",
      headers: { ...headers(input.clientId, input.accessToken), "Content-Type": "application/json" },
      body: JSON.stringify(body),
      redirect: "manual",
      signal: AbortSignal.timeout(4_000)
    });
  } catch (cause) {
    throw new Error(cause instanceof Error && cause.name === "TimeoutError" ? "TWITCH_BROADCAST_TIMEOUT" : "TWITCH_BROADCAST_UNAVAILABLE");
  }
  if (response.status !== 204) throw safeProviderError(response);
}
