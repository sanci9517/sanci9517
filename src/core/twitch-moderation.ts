const BANNED = "https://api.twitch.tv/helix/moderation/banned";
const BANS = "https://api.twitch.tv/helix/moderation/bans";
const USER_ID = /^[1-9]\d{0,31}$/u;
const LOGIN = /^[A-Za-z0-9_]{1,25}$/u;
const CONTROL = /[\u0000-\u001f\u007f]/u;
const MAX_CURSOR_LENGTH = 4096;
const MAX_TIMEOUT_SECONDS = 1_209_600;

export const TWITCH_MODERATION_READ_SCOPE = "moderation:read";
export const TWITCH_MODERATION_MANAGE_BANS_SCOPE = "moderator:manage:banned_users";
export const TWITCH_MODERATION_PAGE_SIZE = 100;

export type TwitchBan = { id: string; login: string; name: string; createdAt: string; expiresAt: string | null };
export type TwitchBanPage = { items: TwitchBan[]; nextCursor: string | null };
export type TwitchBanInput = { userId: string; duration: number | null; reason: string | null };
export type TwitchBanResult = { userId: string; createdAt: string; endTime: string | null };

export function normalizeTwitchModerationCursor(value: unknown): string | null | undefined {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || value.length > MAX_CURSOR_LENGTH || CONTROL.test(value)) return undefined;
  return value;
}

/** Helix exact user lookup for banned users, moderators and VIPs. */
export function normalizeTwitchModerationUserIds(value: unknown): string[] | null {
  if(!Array.isArray(value)||!value.length||value.length>100||value.some(id=>typeof id!=="string"||!USER_ID.test(id))||new Set(value).size!==value.length)return null;
  return value;
}

export function normalizeTwitchBanInput(value: unknown): TwitchBanInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (typeof raw.userId !== "string" || !USER_ID.test(raw.userId)) return null;
  if (raw.duration !== null && (!Number.isSafeInteger(raw.duration) || Number(raw.duration) < 1 || Number(raw.duration) > MAX_TIMEOUT_SECONDS)) return null;
  let reason: string | null = null;
  if (raw.reason !== undefined && raw.reason !== null && raw.reason !== "") {
    if (typeof raw.reason !== "string") return null;
    reason = raw.reason.normalize("NFC").trim();
    if (!reason || [...reason].length > 500 || CONTROL.test(reason)) return null;
  }
  return { userId: raw.userId, duration: raw.duration as number | null, reason };
}

function safeError(status: number): Error {
  if (status === 401) return new Error("TWITCH_MODERATION_AUTHORIZATION_FAILED");
  if (status === 403) return new Error("TWITCH_MODERATION_FORBIDDEN");
  if (status === 404) return new Error("TWITCH_MODERATION_NOT_FOUND");
  if (status === 409) return new Error("TWITCH_MODERATION_CONFLICT");
  if (status === 429) return new Error("TWITCH_MODERATION_RATE_LIMITED");
  if (status === 400 || status === 422) return new Error("TWITCH_MODERATION_PROVIDER_REJECTED");
  return new Error("TWITCH_MODERATION_UNAVAILABLE");
}

function parsePage(value: unknown): TwitchBanPage {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("TWITCH_MODERATION_INVALID_RESPONSE");
  const body = value as Record<string, unknown>;
  if (!Array.isArray(body.data) || body.data.length > TWITCH_MODERATION_PAGE_SIZE) throw new Error("TWITCH_MODERATION_INVALID_RESPONSE");
  const items: TwitchBan[] = [];
  for (const raw of body.data) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("TWITCH_MODERATION_INVALID_RESPONSE");
    const row = raw as Record<string, unknown>;
    if (typeof row.user_id !== "string" || !USER_ID.test(row.user_id) ||
        typeof row.user_login !== "string" || !LOGIN.test(row.user_login) ||
        typeof row.user_name !== "string" || row.user_name.length < 1 || row.user_name.length > 100 || CONTROL.test(row.user_name) ||
        typeof row.created_at !== "string" || !Number.isFinite(Date.parse(row.created_at)) ||
        (row.expires_at !== null && row.expires_at!=="" && (typeof row.expires_at !== "string" || !Number.isFinite(Date.parse(row.expires_at))))) {
      throw new Error("TWITCH_MODERATION_INVALID_RESPONSE");
    }
    items.push({ id: row.user_id, login: row.user_login, name: row.user_name, createdAt: row.created_at, expiresAt: row.expires_at === "" ? null : row.expires_at as string | null });
  }
  if (body.pagination !== undefined && (!body.pagination || typeof body.pagination !== "object" || Array.isArray(body.pagination))) throw new Error("TWITCH_MODERATION_INVALID_RESPONSE");
  const nextCursor = normalizeTwitchModerationCursor((body.pagination as Record<string, unknown> | undefined)?.cursor);
  if (nextCursor === undefined) throw new Error("TWITCH_MODERATION_INVALID_RESPONSE");
  return { items, nextCursor };
}

export async function readTwitchBans(input: { clientId: string; accessToken: string; broadcasterId: string; cursor?: unknown; userIds?:unknown; first?:unknown }): Promise<TwitchBanPage> {
  if (!USER_ID.test(input.broadcasterId)) throw new Error("TWITCH_MODERATION_INVALID_REQUEST");
  const cursor = normalizeTwitchModerationCursor(input.cursor);
  const userIds=input.userIds===undefined?undefined:normalizeTwitchModerationUserIds(input.userIds);
  const first=input.first??TWITCH_MODERATION_PAGE_SIZE;
  if (cursor === undefined || userIds===null || (userIds&&(cursor||input.first!==undefined))|| !Number.isInteger(first)||Number(first)<1||Number(first)>100) throw new Error("TWITCH_MODERATION_INVALID_REQUEST");
  const url = new URL(BANNED);
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  if(userIds){for(const id of userIds)url.searchParams.append("user_id",id);}
  else{url.searchParams.set("first",String(first));if(cursor)url.searchParams.set("after",cursor);}
  const response = await request(url, input.clientId, input.accessToken, "GET");
  if (!response.ok) throw safeError(response.status);
  let body: unknown;
  try { body = await response.json(); } catch { throw new Error("TWITCH_MODERATION_INVALID_RESPONSE"); }
  const page=parsePage(body);
  if(new Set(page.items.map(row=>row.id)).size!==page.items.length|| (userIds?(page.nextCursor!==null||page.items.some(row=>!userIds.includes(row.id))):page.items.length>Number(first)) || (page.nextCursor&&page.nextCursor===cursor))throw new Error("TWITCH_MODERATION_INVALID_RESPONSE");
  return page;
}

export async function banTwitchUser(input: { clientId: string; accessToken: string; broadcasterId: string; moderatorId: string; ban: TwitchBanInput;beforeWrite?:()=>Promise<void> }): Promise<TwitchBanResult> {
  const ban = normalizeTwitchBanInput(input.ban);
  if (!USER_ID.test(input.broadcasterId) || input.moderatorId !== input.broadcasterId || !ban || ban.userId === input.broadcasterId) throw new Error("TWITCH_MODERATION_INVALID_REQUEST");
  const url = new URL(BANS);
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  url.searchParams.set("moderator_id", input.moderatorId);
  await input.beforeWrite?.();
  const response = await request(url, input.clientId, input.accessToken, "POST", {
    data: { user_id: ban.userId, ...(ban.duration === null ? {} : { duration: ban.duration }), ...(ban.reason ? { reason: ban.reason } : {}) }
  });
  if (!response.ok) throw (response.status >= 500 || (response.status>=300&&response.status<400)) ? new Error("TWITCH_MODERATION_RESULT_UNCONFIRMED") : safeError(response.status);
  let body: unknown;
  try { body = await response.json(); } catch { throw new Error("TWITCH_MODERATION_RESULT_UNCONFIRMED"); }
  if (!body || typeof body !== "object" || Array.isArray(body) || !Array.isArray((body as Record<string, unknown>).data) || (body as {data: unknown[]}).data.length !== 1) throw new Error("TWITCH_MODERATION_RESULT_UNCONFIRMED");
  const row = (body as { data: unknown[] }).data[0];
  if (!row || typeof row !== "object" || Array.isArray(row)) throw new Error("TWITCH_MODERATION_RESULT_UNCONFIRMED");
  const result = row as Record<string, unknown>;
  if ((result.broadcaster_id!==undefined&&result.broadcaster_id!==input.broadcasterId)||(result.moderator_id!==undefined&&result.moderator_id!==input.moderatorId)||result.user_id !== ban.userId || typeof result.created_at !== "string" || !Number.isFinite(Date.parse(result.created_at)) ||
      (result.end_time !== null && (typeof result.end_time !== "string" || !Number.isFinite(Date.parse(result.end_time))))) throw new Error("TWITCH_MODERATION_RESULT_UNCONFIRMED");
  return { userId: result.user_id, createdAt: result.created_at, endTime: result.end_time as string | null };
}

export async function unbanTwitchUser(input: { clientId: string; accessToken: string; broadcasterId: string; moderatorId: string; userId: string;beforeWrite?:()=>Promise<void> }): Promise<void> {
  if (!USER_ID.test(input.broadcasterId) || input.moderatorId !== input.broadcasterId || !USER_ID.test(input.userId)||input.userId===input.broadcasterId) throw new Error("TWITCH_MODERATION_INVALID_REQUEST");
  const url = new URL(BANS);
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  url.searchParams.set("moderator_id", input.moderatorId);
  url.searchParams.set("user_id", input.userId);
  await input.beforeWrite?.();
  const response = await request(url, input.clientId, input.accessToken, "DELETE");
  if (!response.ok) throw (response.status >= 500 || (response.status>=300&&response.status<400)) ? new Error("TWITCH_MODERATION_RESULT_UNCONFIRMED") : safeError(response.status);
}

async function request(url: URL, clientId: string, accessToken: string, method: "GET" | "POST" | "DELETE", body?: unknown): Promise<Response> {
  try {
    return await fetch(url, { method, headers: { "Client-Id": clientId, Authorization: `Bearer ${accessToken}`, ...(body ? { "Content-Type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}), redirect: "manual", signal: AbortSignal.timeout(4_000) });
  } catch {
    // Ban/unban writes can succeed before a transport failure; never retry implicitly.
    throw new Error(method === "GET" ? "TWITCH_MODERATION_UNAVAILABLE" : "TWITCH_MODERATION_RESULT_UNCONFIRMED");
  }
}
