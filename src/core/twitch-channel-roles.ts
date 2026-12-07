import { normalizeTwitchModerationUserIds } from "./twitch-moderation.ts";
const MODERATORS = "https://api.twitch.tv/helix/moderation/moderators";
const VIPS = "https://api.twitch.tv/helix/channels/vips";
const USER_ID = /^[1-9]\d{0,31}$/u;
const LOGIN = /^[A-Za-z0-9_]{1,25}$/u;
const MAX_CURSOR_LENGTH = 4096;
const PAGE_SIZE = 100;

export const TWITCH_MODERATOR_READ_SCOPE = "moderation:read";
export const TWITCH_MODERATOR_MANAGE_SCOPE = "channel:manage:moderators";
export const TWITCH_VIP_READ_SCOPE = "channel:read:vips";
export const TWITCH_VIP_MANAGE_SCOPE = "channel:manage:vips";
export type TwitchChannelRoleKind = "moderators" | "vips";
export type TwitchChannelRoleOperation = "add" | "remove";
export type TwitchChannelRole = { id: string; login: string; name: string };
export type TwitchChannelRolePage = { items: TwitchChannelRole[]; nextCursor: string | null };

export function normalizeTwitchChannelRoleMutation(value: unknown): { kind: TwitchChannelRoleKind; operation: TwitchChannelRoleOperation; userId: string } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if ((body.kind !== "moderators" && body.kind !== "vips") || (body.operation !== "add" && body.operation !== "remove") || typeof body.userId !== "string" || !USER_ID.test(body.userId)) return null;
  return { kind: body.kind, operation: body.operation, userId: body.userId };
}

export function normalizeTwitchChannelRoleCursor(value: unknown): string | null | undefined {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || value.length > MAX_CURSOR_LENGTH || /[\u0000-\u001f\u007f]/u.test(value)) return undefined;
  return value;
}

function parsePage(value: unknown): TwitchChannelRolePage {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("TWITCH_CHANNEL_ROLES_INVALID_RESPONSE");
  const body = value as Record<string, unknown>;
  if (!Array.isArray(body.data) || body.data.length > PAGE_SIZE) throw new Error("TWITCH_CHANNEL_ROLES_INVALID_RESPONSE");
  const items: TwitchChannelRole[] = [];
  for (const raw of body.data) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("TWITCH_CHANNEL_ROLES_INVALID_RESPONSE");
    const row = raw as Record<string, unknown>;
    if (typeof row.user_id !== "string" || !USER_ID.test(row.user_id) ||
        typeof row.user_login !== "string" || !LOGIN.test(row.user_login) ||
        typeof row.user_name !== "string" || !row.user_name || row.user_name.length > 100 || /[\u0000-\u001f\u007f]/u.test(row.user_name)) {
      throw new Error("TWITCH_CHANNEL_ROLES_INVALID_RESPONSE");
    }
    items.push({ id: row.user_id, login: row.user_login, name: row.user_name });
  }
  if (body.pagination !== undefined && (!body.pagination || typeof body.pagination !== "object" || Array.isArray(body.pagination))) throw new Error("TWITCH_CHANNEL_ROLES_INVALID_RESPONSE");
  const cursor = normalizeTwitchChannelRoleCursor((body.pagination as Record<string, unknown> | undefined)?.cursor);
  if (cursor === undefined) throw new Error("TWITCH_CHANNEL_ROLES_INVALID_RESPONSE");
  return { items, nextCursor: cursor };
}

export async function readTwitchChannelRoles(input: { clientId: string; accessToken: string; broadcasterId: string; kind: TwitchChannelRoleKind; cursor?: unknown; userIds?:unknown; first?:unknown }): Promise<TwitchChannelRolePage> {
  if (!USER_ID.test(input.broadcasterId) || (input.kind !== "moderators" && input.kind !== "vips")) throw new Error("TWITCH_CHANNEL_ROLES_INVALID_REQUEST");
  const cursor = normalizeTwitchChannelRoleCursor(input.cursor);
  const userIds=input.userIds===undefined?undefined:normalizeTwitchModerationUserIds(input.userIds);
  const first=input.first??PAGE_SIZE;
  if (cursor === undefined||userIds===null||(userIds&&(cursor||input.first!==undefined))|| !Number.isInteger(first)||Number(first)<1||Number(first)>100) throw new Error("TWITCH_CHANNEL_ROLES_INVALID_REQUEST");
  const url = new URL(input.kind === "moderators" ? MODERATORS : VIPS);
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  if(userIds){for(const id of userIds)url.searchParams.append("user_id",id);}
  else{url.searchParams.set("first",String(first));if(cursor)url.searchParams.set("after",cursor);}
  let response: Response;
  try {
    response = await fetch(url, { headers: { "Client-Id": input.clientId, Authorization: `Bearer ${input.accessToken}` }, redirect: "manual", signal: AbortSignal.timeout(4_000) });
  } catch { throw new Error("TWITCH_CHANNEL_ROLES_UNAVAILABLE"); }
  if (response.status === 401) throw new Error("TWITCH_CHANNEL_ROLES_AUTHORIZATION_FAILED");
  if (response.status === 403) throw new Error("TWITCH_CHANNEL_ROLES_FORBIDDEN");
  if (response.status === 404) throw new Error("TWITCH_CHANNEL_ROLES_NOT_FOUND");
  if (response.status === 429) throw new Error("TWITCH_CHANNEL_ROLES_RATE_LIMITED");
  if (!response.ok) throw new Error("TWITCH_CHANNEL_ROLES_UNAVAILABLE");
  let body: unknown;
  try { body = await response.json(); } catch { throw new Error("TWITCH_CHANNEL_ROLES_INVALID_RESPONSE"); }
  const page=parsePage(body);
  if(new Set(page.items.map(row=>row.id)).size!==page.items.length||(userIds?(page.nextCursor!==null||page.items.some(row=>!userIds.includes(row.id))):page.items.length>Number(first))||(page.nextCursor&&page.nextCursor===cursor))throw new Error("TWITCH_CHANNEL_ROLES_INVALID_RESPONSE");
  return page;
}

export async function mutateTwitchChannelRole(input: { clientId: string; accessToken: string; broadcasterId: string; kind: TwitchChannelRoleKind; operation: TwitchChannelRoleOperation; userId: string;beforeWrite?:()=>Promise<void> }): Promise<void> {
  if (!USER_ID.test(input.broadcasterId) || !USER_ID.test(input.userId) || input.userId === input.broadcasterId ||
      (input.kind !== "moderators" && input.kind !== "vips") || (input.operation !== "add" && input.operation !== "remove")) {
    throw new Error("TWITCH_CHANNEL_ROLES_INVALID_REQUEST");
  }
  const url = new URL(input.kind === "moderators" ? MODERATORS : VIPS);
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  url.searchParams.set("user_id", input.userId);
  await input.beforeWrite?.();
  let response: Response;
  try {
    response = await fetch(url, {
      method: input.operation === "add" ? "POST" : "DELETE",
      headers: { "Client-Id": input.clientId, Authorization: `Bearer ${input.accessToken}` },
      redirect: "manual",
      signal: AbortSignal.timeout(4_000)
    });
  } catch { throw new Error("TWITCH_CHANNEL_ROLES_RESULT_UNCONFIRMED"); }
  if (response.status === 401) throw new Error("TWITCH_CHANNEL_ROLES_AUTHORIZATION_FAILED");
  if (response.status === 403) throw new Error("TWITCH_CHANNEL_ROLES_FORBIDDEN");
  if (response.status === 404) throw new Error("TWITCH_CHANNEL_ROLES_NOT_FOUND");
  if (response.status === 409 || response.status === 422) throw new Error("TWITCH_CHANNEL_ROLES_CONFLICT");
  if (response.status === 429) throw new Error("TWITCH_CHANNEL_ROLES_RATE_LIMITED");
  if (response.status === 400) throw new Error("TWITCH_CHANNEL_ROLES_PROVIDER_REJECTED");
  if (!response.ok) throw new Error("TWITCH_CHANNEL_ROLES_RESULT_UNCONFIRMED");
}
