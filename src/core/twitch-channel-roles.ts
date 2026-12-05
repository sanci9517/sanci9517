const MODERATORS = "https://api.twitch.tv/helix/moderation/moderators";
const VIPS = "https://api.twitch.tv/helix/channels/vips";
const USER_ID = /^\d{1,32}$/u;
const LOGIN = /^[A-Za-z0-9_]{1,25}$/u;
const MAX_CURSOR_LENGTH = 4096;
const PAGE_SIZE = 100;

export const TWITCH_MODERATOR_READ_SCOPE = "moderation:read";
export const TWITCH_MODERATOR_MANAGE_SCOPE = "channel:manage:moderators";
export const TWITCH_VIP_READ_SCOPE = "channel:read:vips";
export const TWITCH_VIP_MANAGE_SCOPE = "channel:manage:vips";
export type TwitchChannelRoleKind = "moderators" | "vips";
export type TwitchChannelRole = { id: string; login: string; name: string };
export type TwitchChannelRolePage = { items: TwitchChannelRole[]; nextCursor: string | null };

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

export async function readTwitchChannelRoles(input: { clientId: string; accessToken: string; broadcasterId: string; kind: TwitchChannelRoleKind; cursor?: unknown }): Promise<TwitchChannelRolePage> {
  if (!USER_ID.test(input.broadcasterId) || (input.kind !== "moderators" && input.kind !== "vips")) throw new Error("TWITCH_CHANNEL_ROLES_INVALID_REQUEST");
  const cursor = normalizeTwitchChannelRoleCursor(input.cursor);
  if (cursor === undefined) throw new Error("TWITCH_CHANNEL_ROLES_INVALID_REQUEST");
  const url = new URL(input.kind === "moderators" ? MODERATORS : VIPS);
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  url.searchParams.set("first", String(PAGE_SIZE));
  if (cursor) url.searchParams.set("after", cursor);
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
  return parsePage(body);
}
