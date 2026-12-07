const ENDPOINT = "https://api.twitch.tv/helix/moderation/unban_requests";
const USER_ID = /^\d{1,32}$/u;
const REQUEST_ID = /^[A-Za-z0-9._:-]{1,128}$/u;
const CONTROL = /[\u0000-\u001f\u007f]/u;
const MAX_CURSOR_LENGTH = 4096;

export const TWITCH_UNBAN_REQUESTS_READ_SCOPE = "moderator:read:unban_requests";
export const TWITCH_UNBAN_REQUESTS_MANAGE_SCOPE = "moderator:manage:unban_requests";
export const TWITCH_UNBAN_REQUESTS_PAGE_SIZE = 100;
export const TWITCH_UNBAN_REQUEST_STATUSES = ["pending", "approved", "denied", "acknowledged", "canceled"] as const;
export type TwitchUnbanRequestStatus = typeof TWITCH_UNBAN_REQUEST_STATUSES[number];
export type TwitchUnbanRequest = { id: string; userId: string; login: string; name: string; text: string; status: TwitchUnbanRequestStatus; createdAt: string };
export type TwitchUnbanRequestPage = { items: TwitchUnbanRequest[]; nextCursor: string | null };

export function normalizeTwitchUnbanRequestCursor(value: unknown): string | null | undefined {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || value.length > MAX_CURSOR_LENGTH || CONTROL.test(value)) return undefined;
  return value;
}

export function normalizeTwitchUnbanRequestId(value: unknown): string | null {
  return typeof value === "string" && REQUEST_ID.test(value) ? value : null;
}

export function normalizeTwitchUnbanResolution(value: unknown): "approved" | "denied" | null {
  return value === "approved" || value === "denied" ? value : null;
}

export function normalizeTwitchUnbanResolutionText(value: unknown): string | null | undefined {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string") return undefined;
  const text = value.normalize("NFC").trim();
  if ([...text].length > 500 || CONTROL.test(text)) return undefined;
  return text || null;
}

function safeError(status: number): Error {
  if (status === 401) return new Error("TWITCH_UNBAN_REQUESTS_AUTHORIZATION_FAILED");
  if (status === 403) return new Error("TWITCH_UNBAN_REQUESTS_FORBIDDEN");
  if (status === 404) return new Error("TWITCH_UNBAN_REQUESTS_NOT_FOUND");
  if (status === 409) return new Error("TWITCH_UNBAN_REQUESTS_CONFLICT");
  if (status === 429) return new Error("TWITCH_UNBAN_REQUESTS_RATE_LIMITED");
  if (status === 400 || status === 422) return new Error("TWITCH_UNBAN_REQUESTS_PROVIDER_REJECTED");
  return new Error("TWITCH_UNBAN_REQUESTS_UNAVAILABLE");
}

function baseUrl(input: { broadcasterId: string; moderatorId: string }): URL {
  if (!USER_ID.test(input.broadcasterId) || input.moderatorId !== input.broadcasterId) throw new Error("TWITCH_UNBAN_REQUESTS_INVALID_REQUEST");
  const url = new URL(ENDPOINT);
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  url.searchParams.set("moderator_id", input.moderatorId);
  return url;
}

async function request(url: URL, clientId: string, accessToken: string, method: string): Promise<Response> {
  try {
    return await fetch(url, { method, headers: { "Client-Id": clientId, Authorization: `Bearer ${accessToken}` }, redirect: "manual", signal: AbortSignal.timeout(6_000) });
  } catch (cause) {
    if (method !== "GET") throw new Error("TWITCH_UNBAN_REQUESTS_RESULT_UNCONFIRMED");
    throw new Error(cause instanceof Error && cause.name === "TimeoutError" ? "TWITCH_UNBAN_REQUESTS_TIMEOUT" : "TWITCH_UNBAN_REQUESTS_UNAVAILABLE");
  }
}

function parsePage(value: unknown): TwitchUnbanRequestPage {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("TWITCH_UNBAN_REQUESTS_INVALID_RESPONSE");
  const body = value as Record<string, unknown>;
  if (!Array.isArray(body.data) || body.data.length > TWITCH_UNBAN_REQUESTS_PAGE_SIZE) throw new Error("TWITCH_UNBAN_REQUESTS_INVALID_RESPONSE");
  const items: TwitchUnbanRequest[] = [];
  for (const raw of body.data) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("TWITCH_UNBAN_REQUESTS_INVALID_RESPONSE");
    const row = raw as Record<string, unknown>;
    if (typeof row.id !== "string" || !REQUEST_ID.test(row.id) || typeof row.user_id !== "string" || !USER_ID.test(row.user_id) ||
        typeof row.user_login !== "string" || !/^[A-Za-z0-9_]{1,25}$/u.test(row.user_login) ||
        typeof row.user_name !== "string" || !row.user_name || [...row.user_name].length > 100 || CONTROL.test(row.user_name) ||
        typeof row.text !== "string" || [...row.text].length > 500 || CONTROL.test(row.text) ||
        !TWITCH_UNBAN_REQUEST_STATUSES.includes(row.status as TwitchUnbanRequestStatus) ||
        typeof row.created_at !== "string" || !Number.isFinite(Date.parse(row.created_at))) throw new Error("TWITCH_UNBAN_REQUESTS_INVALID_RESPONSE");
    items.push({ id: row.id, userId: row.user_id, login: row.user_login, name: row.user_name, text: row.text, status: row.status as TwitchUnbanRequestStatus, createdAt: row.created_at });
  }
  if (body.pagination !== undefined && (!body.pagination || typeof body.pagination !== "object" || Array.isArray(body.pagination))) throw new Error("TWITCH_UNBAN_REQUESTS_INVALID_RESPONSE");
  const nextCursor = normalizeTwitchUnbanRequestCursor((body.pagination as Record<string, unknown> | undefined)?.cursor);
  if (nextCursor === undefined) throw new Error("TWITCH_UNBAN_REQUESTS_INVALID_RESPONSE");
  return { items, nextCursor };
}

export async function readTwitchUnbanRequests(input: { clientId: string; accessToken: string; broadcasterId: string; moderatorId: string; cursor?: unknown; status: unknown }): Promise<TwitchUnbanRequestPage> {
  if (!TWITCH_UNBAN_REQUEST_STATUSES.includes(input.status as TwitchUnbanRequestStatus)) throw new Error("TWITCH_UNBAN_REQUESTS_INVALID_REQUEST");
  const cursor = normalizeTwitchUnbanRequestCursor(input.cursor);
  if (cursor === undefined) throw new Error("TWITCH_UNBAN_REQUESTS_INVALID_REQUEST");
  const url = baseUrl(input);
  url.searchParams.set("status", input.status as string);
  url.searchParams.set("first", String(TWITCH_UNBAN_REQUESTS_PAGE_SIZE));
  if (cursor) url.searchParams.set("after", cursor);
  const response = await request(url, input.clientId, input.accessToken, "GET");
  if (!response.ok) throw safeError(response.status);
  let body: unknown;
  try { body = await response.json(); } catch { throw new Error("TWITCH_UNBAN_REQUESTS_INVALID_RESPONSE"); }
  return parsePage(body);
}

export async function resolveTwitchUnbanRequest(input: { clientId: string; accessToken: string; broadcasterId: string; moderatorId: string; id: unknown; status: unknown; resolutionText?: unknown;beforeWrite?:()=>Promise<void> }): Promise<{ id: string; status: "pending" | "approved" | "denied" }> {
  const id = normalizeTwitchUnbanRequestId(input.id), status = normalizeTwitchUnbanResolution(input.status), resolutionText = normalizeTwitchUnbanResolutionText(input.resolutionText);
  if (!id || !status || resolutionText === undefined) throw new Error("TWITCH_UNBAN_REQUESTS_INVALID_REQUEST");
  const url = baseUrl(input);
  url.searchParams.set("unban_request_id", id);
  url.searchParams.set("status", status);
  if (resolutionText) url.searchParams.set("resolution_text", resolutionText);
  await input.beforeWrite?.();
  const response = await request(url, input.clientId, input.accessToken, "PATCH");
  if (!response.ok) throw (response.status >= 500 || (response.status>=300&&response.status<400)) ? new Error("TWITCH_UNBAN_REQUESTS_RESULT_UNCONFIRMED") : safeError(response.status);
  let body: unknown;
  try { body = await response.json(); } catch { throw new Error("TWITCH_UNBAN_REQUESTS_RESULT_UNCONFIRMED"); }
  const rows = body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>).data : null;
  const row = Array.isArray(rows)&&rows.length===1 ? rows[0] : null;
  if (!row || typeof row !== "object" || Array.isArray(row) || (row as Record<string, unknown>).id !== id ||
      !["pending", status].includes(String((row as Record<string, unknown>).status))) throw new Error("TWITCH_UNBAN_REQUESTS_RESULT_UNCONFIRMED");
  const result=row as Record<string,unknown>;
  if((result.broadcaster_id!==undefined&&result.broadcaster_id!==input.broadcasterId)||(result.moderator_id!==undefined&&result.moderator_id!==input.moderatorId))throw new Error("TWITCH_UNBAN_REQUESTS_RESULT_UNCONFIRMED");
  return { id, status: result.status as "pending"|"approved"|"denied" };
}
