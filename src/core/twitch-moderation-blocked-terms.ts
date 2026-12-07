const ENDPOINT = "https://api.twitch.tv/helix/moderation/blocked_terms";
const USER_ID = /^\d{1,32}$/u;
const TERM_ID = /^[A-Za-z0-9_-]{1,128}$/u;
const CONTROL = /[\u0000-\u001f\u007f]/u;
const MAX_CURSOR_LENGTH = 4096;

export const TWITCH_BLOCKED_TERMS_READ_SCOPE = "moderator:read:blocked_terms";
export const TWITCH_BLOCKED_TERMS_MANAGE_SCOPE = "moderator:manage:blocked_terms";
export const TWITCH_BLOCKED_TERMS_PAGE_SIZE = 100;

export type TwitchBlockedTerm = { id: string; text: string; createdAt: string; updatedAt: string; expiresAt: string | null };
export type TwitchBlockedTermPage = { items: TwitchBlockedTerm[]; nextCursor: string | null };

export function normalizeTwitchBlockedTermsCursor(value: unknown): string | null | undefined {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || value.length > MAX_CURSOR_LENGTH || CONTROL.test(value)) return undefined;
  return value;
}

export function normalizeTwitchBlockedTerm(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.normalize("NFC").trim();
  if (!text || [...text].length > 500 || CONTROL.test(text)) return null;
  const wildcardCount = [...text].filter(character => character === "*").length;
  if (wildcardCount > 1 || (wildcardCount === 1 && !text.startsWith("*") && !text.endsWith("*"))) return null;
  const meaningfulLength = [...text].filter(character => character !== "*" && !/\s/u.test(character)).length;
  if (meaningfulLength < (wildcardCount ? 3 : 2)) return null;
  return text;
}

export function normalizeTwitchBlockedTermId(value: unknown): string | null {
  return typeof value === "string" && TERM_ID.test(value) ? value : null;
}

function safeError(status: number): Error {
  if (status === 401) return new Error("TWITCH_BLOCKED_TERMS_AUTHORIZATION_FAILED");
  if (status === 403) return new Error("TWITCH_BLOCKED_TERMS_FORBIDDEN");
  if (status === 404) return new Error("TWITCH_BLOCKED_TERMS_NOT_FOUND");
  if (status === 409) return new Error("TWITCH_BLOCKED_TERMS_CONFLICT");
  if (status === 429) return new Error("TWITCH_BLOCKED_TERMS_RATE_LIMITED");
  if (status === 400 || status === 422) return new Error("TWITCH_BLOCKED_TERMS_PROVIDER_REJECTED");
  return new Error("TWITCH_BLOCKED_TERMS_UNAVAILABLE");
}

async function request(url: URL, clientId: string, accessToken: string, method: string, body?: unknown): Promise<Response> {
  try {
    return await fetch(url, {
      method,
      headers: { "Client-Id": clientId, Authorization: `Bearer ${accessToken}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      redirect: "manual",
      signal: AbortSignal.timeout(6_000)
    });
  } catch (cause) {
    if (method !== "GET") throw new Error("TWITCH_BLOCKED_TERMS_RESULT_UNCONFIRMED");
    throw new Error(cause instanceof Error && cause.name === "TimeoutError" ? "TWITCH_BLOCKED_TERMS_TIMEOUT" : "TWITCH_BLOCKED_TERMS_UNAVAILABLE");
  }
}

function parsePage(value: unknown): TwitchBlockedTermPage {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("TWITCH_BLOCKED_TERMS_INVALID_RESPONSE");
  const body = value as Record<string, unknown>;
  if (!Array.isArray(body.data) || body.data.length > TWITCH_BLOCKED_TERMS_PAGE_SIZE) throw new Error("TWITCH_BLOCKED_TERMS_INVALID_RESPONSE");
  const items: TwitchBlockedTerm[] = [];
  for (const raw of body.data) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("TWITCH_BLOCKED_TERMS_INVALID_RESPONSE");
    const row = raw as Record<string, unknown>;
    if (typeof row.id !== "string" || !TERM_ID.test(row.id) || typeof row.text !== "string" || normalizeTwitchBlockedTerm(row.text) !== row.text ||
        typeof row.created_at !== "string" || !Number.isFinite(Date.parse(row.created_at)) ||
        typeof row.updated_at !== "string" || !Number.isFinite(Date.parse(row.updated_at)) ||
        (row.expires_at !== null && (typeof row.expires_at !== "string" || !Number.isFinite(Date.parse(row.expires_at))))) {
      throw new Error("TWITCH_BLOCKED_TERMS_INVALID_RESPONSE");
    }
    items.push({ id: row.id, text: row.text, createdAt: row.created_at, updatedAt: row.updated_at, expiresAt: row.expires_at as string | null });
  }
  if (body.pagination !== undefined && (!body.pagination || typeof body.pagination !== "object" || Array.isArray(body.pagination))) throw new Error("TWITCH_BLOCKED_TERMS_INVALID_RESPONSE");
  const nextCursor = normalizeTwitchBlockedTermsCursor((body.pagination as Record<string, unknown> | undefined)?.cursor);
  if (nextCursor === undefined) throw new Error("TWITCH_BLOCKED_TERMS_INVALID_RESPONSE");
  return { items, nextCursor };
}

function baseUrl(input: { broadcasterId: string; moderatorId: string }): URL {
  if (!USER_ID.test(input.broadcasterId) || input.moderatorId !== input.broadcasterId) throw new Error("TWITCH_BLOCKED_TERMS_INVALID_REQUEST");
  const url = new URL(ENDPOINT);
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  url.searchParams.set("moderator_id", input.moderatorId);
  return url;
}

export async function readTwitchBlockedTerms(input: { clientId: string; accessToken: string; broadcasterId: string; moderatorId: string; cursor?: unknown }): Promise<TwitchBlockedTermPage> {
  const cursor = normalizeTwitchBlockedTermsCursor(input.cursor);
  if (cursor === undefined) throw new Error("TWITCH_BLOCKED_TERMS_INVALID_REQUEST");
  const url = baseUrl(input);
  url.searchParams.set("first", String(TWITCH_BLOCKED_TERMS_PAGE_SIZE));
  if (cursor) url.searchParams.set("after", cursor);
  const response = await request(url, input.clientId, input.accessToken, "GET");
  if (!response.ok) throw safeError(response.status);
  let body: unknown;
  try { body = await response.json(); } catch { throw new Error("TWITCH_BLOCKED_TERMS_INVALID_RESPONSE"); }
  return parsePage(body);
}

export async function addTwitchBlockedTerm(input: { clientId: string; accessToken: string; broadcasterId: string; moderatorId: string; text: unknown;beforeWrite?:()=>Promise<void> }): Promise<{ id: string }> {
  const text = normalizeTwitchBlockedTerm(input.text);
  if (!text) throw new Error("TWITCH_BLOCKED_TERMS_INVALID_REQUEST");
  await input.beforeWrite?.();
  const response = await request(baseUrl(input), input.clientId, input.accessToken, "POST", { text });
  if (!response.ok) throw (response.status >= 500 || (response.status>=300&&response.status<400)) ? new Error("TWITCH_BLOCKED_TERMS_RESULT_UNCONFIRMED") : safeError(response.status);
  let body: unknown;
  try { body = await response.json(); } catch { throw new Error("TWITCH_BLOCKED_TERMS_RESULT_UNCONFIRMED"); }
  const row = body && typeof body === "object" && !Array.isArray(body) && Array.isArray((body as Record<string, unknown>).data) && ((body as Record<string,unknown>).data as unknown[]).length===1
    ? ((body as Record<string, unknown>).data as unknown[])[0] : null;
  if (!row || typeof row !== "object" || Array.isArray(row) || typeof (row as Record<string, unknown>).id !== "string" || !TERM_ID.test((row as Record<string, unknown>).id as string)) {
    throw new Error("TWITCH_BLOCKED_TERMS_RESULT_UNCONFIRMED");
  }
  const result=row as Record<string,unknown>;
  if((result.broadcaster_id!==undefined&&result.broadcaster_id!==input.broadcasterId)||(result.moderator_id!==undefined&&result.moderator_id!==input.moderatorId))throw new Error("TWITCH_BLOCKED_TERMS_RESULT_UNCONFIRMED");
  return { id: result.id as string };
}

export async function removeTwitchBlockedTerm(input: { clientId: string; accessToken: string; broadcasterId: string; moderatorId: string; id: unknown;beforeWrite?:()=>Promise<void> }): Promise<void> {
  const id = normalizeTwitchBlockedTermId(input.id);
  if (!id) throw new Error("TWITCH_BLOCKED_TERMS_INVALID_REQUEST");
  const url = baseUrl(input);
  url.searchParams.set("id", id);
  await input.beforeWrite?.();
  const response = await request(url, input.clientId, input.accessToken, "DELETE");
  if (response.status === 204) return;
  if (!response.ok) throw (response.status >= 500 || (response.status>=300&&response.status<400)) ? new Error("TWITCH_BLOCKED_TERMS_RESULT_UNCONFIRMED") : safeError(response.status);
}
