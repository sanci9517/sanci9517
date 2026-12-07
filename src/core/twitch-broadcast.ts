const HELIX = "https://api.twitch.tv/helix";
const MAX_CATEGORY_QUERY_LENGTH = 80;
const MAX_CATEGORIES = 20;

export const TWITCH_BROADCAST_MANAGE_SCOPE = "channel:manage:broadcast";

export type TwitchBroadcastInfo = {
  title: string;
  categoryId: string;
  categoryName: string;
  tags: string[];
};

export type TwitchCategory = { id: string; name: string };

export type TwitchStreamMarkerInput = { description?: string };
export type TwitchStreamMarker = { id: string; createdAt: string; positionSeconds: number; description: string };

export type TwitchBroadcastUpdate =
  | { title: string }
  | { categoryId: string }
  | { tags: string[] };

const MAX_STREAM_TAGS = 10;
const MAX_STREAM_TAG_LENGTH = 25;

function normalizeStreamTags(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > MAX_STREAM_TAGS) return null;
  const tags: string[] = [];
  const seen = new Set<string>();
  for (const raw of value) {
    if (typeof raw !== "string") return null;
    const tag = raw.normalize("NFC").trim();
    if (!tag || [...tag].length > MAX_STREAM_TAG_LENGTH || !/^[\p{L}\p{N}\p{M}]+$/u.test(tag)) return null;
    const folded = tag.toLowerCase();
    if (seen.has(folded)) return null;
    seen.add(folded);
    tags.push(tag);
  }
  return tags;
}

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
  if (keys[0] === "title" && typeof record.title === "string" && record.title.trim().length > 0 && record.title.length <= 140 && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(record.title)) {
    return { title: record.title };
  }
  if (keys[0] === "categoryId" && typeof record.categoryId === "string" && (record.categoryId === "0" || /^\d{1,32}$/u.test(record.categoryId))) {
    return { categoryId: record.categoryId };
  }
  if (keys[0] === "tags") {
    const tags = normalizeStreamTags(record.tags);
    if (tags) return { tags };
  }
  return null;
}

export function normalizeTwitchStreamMarkerInput(value: unknown): TwitchStreamMarkerInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.some(key => key !== "description") || keys.length > 1) return null;
  if (!keys.length) return {};
  if (typeof record.description !== "string" || record.description.length > 140 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(record.description)) return null;
  const description = record.description.trim();
  return description ? { description } : {};
}

function safeMarkerProviderError(response: Response): Error {
  if (response.status === 400 || response.status === 404) return new Error("TWITCH_MARKER_NOT_AVAILABLE");
  if ((response.status >= 300 && response.status < 400) || response.status >= 500) return new Error("TWITCH_MARKER_RESULT_UNCONFIRMED");
  return safeProviderError(response);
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
    const tags = row.tags === undefined ? [] : normalizeStreamTags(row.tags);
    if (row.broadcaster_id !== input.broadcasterId || typeof row.title !== "string" || row.title.length > 140 ||
        typeof row.game_id !== "string" || (row.game_id !== "" && !/^\d{1,32}$/u.test(row.game_id)) ||
        typeof row.game_name !== "string" || row.game_name.length > 100 || !tags) throw new Error("invalid");
    return { title: row.title, categoryId: row.game_id, categoryName: row.game_name, tags };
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
  beforeWrite?:()=>Promise<void>;
}): Promise<void> {
  const url = new URL(`${HELIX}/channels`);
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  const body = "title" in input.update ? { title: input.update.title } : "categoryId" in input.update ? { game_id: input.update.categoryId } : { tags: input.update.tags };
  await input.beforeWrite?.();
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
  if (response.status !== 204) {
    if ((response.status >= 300 && response.status < 400) || response.status >= 500) throw new Error("TWITCH_BROADCAST_RESULT_UNCONFIRMED");
    throw safeProviderError(response);
  }
}

/**
 * Creates one marker at Twitch's current live position. This endpoint is not
 * idempotent: a lost response may still mean Twitch created the marker, so the
 * caller must surface an unconfirmed result and must not automatically retry.
 */
export async function createTwitchStreamMarker(input: {
  clientId: string;
  accessToken: string;
  broadcasterId: string;
  description?: string;
  beforeWrite?:()=>Promise<void>;
}): Promise<TwitchStreamMarker> {
  if (!/^\d{1,32}$/u.test(input.broadcasterId) || !input.clientId || !/^[A-Za-z0-9_.-]{1,2048}$/u.test(input.accessToken) ||
      (input.description !== undefined && (input.description.length > 140 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(input.description)))) {
    throw new Error("TWITCH_MARKER_INVALID_REQUEST");
  }
  const url = new URL(`${HELIX}/streams/markers`);
  const body: Record<string, string> = { user_id: input.broadcasterId };
  if (input.description) body.description = input.description;
  await input.beforeWrite?.();
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { ...headers(input.clientId, input.accessToken), "Content-Type": "application/json" },
      body: JSON.stringify(body),
      redirect: "manual",
      signal: AbortSignal.timeout(4_000)
    });
  } catch {
    throw new Error("TWITCH_MARKER_RESULT_UNCONFIRMED");
  }
  if (response.status !== 200) throw safeMarkerProviderError(response);
  try {
    const body = await response.json() as { data?: unknown };
    if (!Array.isArray(body.data) || body.data.length !== 1) throw new Error("invalid");
    const row = body.data[0] as Record<string, unknown>;
    const createdAt = typeof row.created_at === "string" && Number.isFinite(Date.parse(row.created_at)) ? new Date(row.created_at).toISOString() : null;
    if (!row || (row.user_id!==undefined&&row.user_id!==input.broadcasterId) || typeof row.id !== "string" || !/^[A-Za-z0-9._:-]{1,120}$/u.test(row.id) || !createdAt ||
        !Number.isSafeInteger(row.position_seconds) || (row.position_seconds as number) < 0) throw new Error("invalid");
    return { id: row.id, createdAt, positionSeconds: row.position_seconds as number, description: input.description ?? "" };
  } catch {
    // Twitch may already have created a marker even if its success payload was
    // malformed or truncated. Never turn this into an automatic retry.
    throw new Error("TWITCH_MARKER_RESULT_UNCONFIRMED");
  }
}
