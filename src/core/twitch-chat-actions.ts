// Twitch Helix Chat and Moderation API. This adapter is for the connected
// broadcaster's own user token, not an arbitrary moderator or app token.
// https://dev.twitch.tv/docs/api/reference/chat
// https://dev.twitch.tv/docs/api/reference/moderation
import { readTwitchDiscovery } from "./twitch-discovery.ts";

const HELIX = "https://api.twitch.tv/helix";
const USER_ID = /^\d{1,32}$/u;
const MESSAGE_ID = /^[a-zA-Z0-9_-]{1,128}$/u;
const CONTROL = /[\u0000-\u001f\u007f]/u;

export const TWITCH_CHAT_ACTIONS_READ_SCOPE = "moderator:read:chat_messages";
export const TWITCH_CHAT_ACTIONS_MANAGE_SCOPE = "moderator:manage:chat_messages";
export const TWITCH_SHOUTOUT_SCOPE = "moderator:manage:shoutouts";

export type TwitchChatAction =
  | { action: "pin" | "update-pin"; messageId: string; durationSeconds?: number }
  | { action: "unpin" | "delete-message"; messageId: string }
  | { action: "shoutout"; targetBroadcasterId: string }
  | { action: "clear-chat"; confirmation: "CHAT TÖRLÉSE" };

export type TwitchPinnedChatMessage = {
  messageId: string;
  senderId: string;
  senderLogin: string;
  senderName: string;
  pinnedById: string;
  pinnedByLogin: string;
  pinnedByName: string;
  text: string | null;
  startsAt: string;
  endsAt: string | null;
};

export type TwitchSharedChatSession = {
  sessionId: string;
  hostBroadcasterId: string;
  participantBroadcasterIds: string[];
  createdAt: string;
  updatedAt: string;
};

// The caller must derive broadcasterId and credentials from the authenticated
// site-owned connection. For mutations it must require same-origin writes,
// explicit confirmation and the exact operation's granted OAuth scope.
type TwitchChatContext = { clientId: string; accessToken: string; broadcasterId: string; beforeProviderRead?:()=>Promise<void>; beforeProviderWrite?:()=>Promise<void> };

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function userId(value: unknown): value is string {
  return typeof value === "string" && USER_ID.test(value);
}

function messageId(value: unknown): value is string {
  return typeof value === "string" && MESSAGE_ID.test(value);
}

function text(value: unknown, limit: number, allowEmpty = false): value is string {
  return typeof value === "string" && (allowEmpty || !!value.trim()) &&
    value.length <= limit * 2 && [...value].length <= limit && !CONTROL.test(value);
}

export function twitchChatTimestamp(value: unknown): value is string {
  return typeof value === "string" && value.length <= 64 &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/u.test(value) &&
    Number.isFinite(Date.parse(value));
}

export function normalizeTwitchChatAction(value: unknown): TwitchChatAction | null {
  if (!record(value)) return null;
  if (value.action === "clear-chat") {
    return Object.keys(value).length === 2 && value.confirmation === "CHAT TÖRLÉSE" ? { action: "clear-chat", confirmation: "CHAT TÖRLÉSE" } : null;
  }
  if (value.action === "shoutout") {
    if (Object.keys(value).some(key => key !== "action" && key !== "targetBroadcasterId") ||
        !userId(value.targetBroadcasterId)) return null;
    return { action: value.action, targetBroadcasterId: value.targetBroadcasterId };
  }
  if (value.action === "pin" || value.action === "update-pin") {
    if (Object.keys(value).some(key => !["action", "messageId", "durationSeconds"].includes(key)) ||
        !messageId(value.messageId)) return null;
    if (value.durationSeconds === undefined) return { action: value.action, messageId: value.messageId };
    if (typeof value.durationSeconds !== "number" || !Number.isInteger(value.durationSeconds) ||
        value.durationSeconds < 30 || value.durationSeconds > 1800) return null;
    return { action: value.action, messageId: value.messageId, durationSeconds: value.durationSeconds };
  }
  if (value.action === "unpin" || value.action === "delete-message") {
    // Deleting without an ID clears the whole chat. Never allow an empty or
    // missing ID to turn a single-message operation into a bulk deletion.
    if (Object.keys(value).some(key => key !== "action" && key !== "messageId") ||
        !messageId(value.messageId)) return null;
    return { action: value.action, messageId: value.messageId };
  }
  return null;
}

function safeError(status: number, mutation: boolean): Error {
  if (status === 401) return new Error("TWITCH_CHAT_ACTIONS_AUTHORIZATION_FAILED");
  if (status === 403) return new Error("TWITCH_CHAT_ACTIONS_FORBIDDEN");
  if (status === 404) return new Error("TWITCH_CHAT_ACTIONS_NOT_FOUND");
  if (status === 409) return new Error("TWITCH_CHAT_ACTIONS_CONFLICT");
  if (status === 429) return new Error("TWITCH_CHAT_ACTIONS_RATE_LIMITED");
  if (status === 400 || status === 422) return new Error("TWITCH_CHAT_ACTIONS_PROVIDER_REJECTED");
  return new Error(mutation ? "TWITCH_CHAT_ACTIONS_RESULT_UNCONFIRMED" : "TWITCH_CHAT_ACTIONS_UNAVAILABLE");
}

function validateContext(input: TwitchChatContext): void {
  if (!userId(input.broadcasterId)) throw new Error("TWITCH_CHAT_ACTIONS_INVALID_REQUEST");
}

function ownedUrl(path: "/chat/pins" | "/moderation/chat" | "/shared_chat/session", input: TwitchChatContext): URL {
  validateContext(input);
  const url = new URL(HELIX + path);
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  if (path !== "/shared_chat/session") url.searchParams.set("moderator_id", input.broadcasterId);
  return url;
}

async function request(url: URL, input: TwitchChatContext, method: "GET" | "PUT" | "PATCH" | "POST" | "DELETE"): Promise<Response> {
  const mutation = method !== "GET";
  if(mutation)await input.beforeProviderWrite?.();
  else await input.beforeProviderRead?.();
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: { "Client-Id": input.clientId, Authorization: "Bearer " + input.accessToken },
      redirect: "manual",
      signal: AbortSignal.timeout(4_000)
    });
  } catch {
    // A non-idempotent/uncertain write may have reached Twitch. Never retry
    // it automatically, including after a timeout or transport exception.
    throw new Error(mutation ? "TWITCH_CHAT_ACTIONS_RESULT_UNCONFIRMED" : "TWITCH_CHAT_ACTIONS_UNAVAILABLE");
  }
  if (!response.ok) throw safeError(response.status, mutation);
  if (response.status !== (mutation ? 204 : 200)) {
    throw new Error(mutation ? "TWITCH_CHAT_ACTIONS_RESULT_UNCONFIRMED" : "TWITCH_CHAT_ACTIONS_INVALID_RESPONSE");
  }
  return response;
}

async function readOptionalRow(response: Response): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await response.json();
    if (!record(body) || !Array.isArray(body.data) || body.data.length > 1) throw new Error();
    if (!body.data.length) return null;
    const row: unknown = body.data[0];
    if (!record(row)) throw new Error();
    return row;
  } catch {
    throw new Error("TWITCH_CHAT_ACTIONS_INVALID_RESPONSE");
  }
}

export async function readTwitchPinnedChatMessage(input: TwitchChatContext): Promise<TwitchPinnedChatMessage | null> {
  const row = await readOptionalRow(await request(ownedUrl("/chat/pins", input), input, "GET"));
  if (!row) return null;
  if (row.broadcaster_id !== input.broadcasterId || !messageId(row.message_id) ||
      !userId(row.sender_user_id) || !text(row.sender_user_login, 128) || !text(row.sender_user_name, 128) ||
      !userId(row.pinned_by_user_id) || !text(row.pinned_by_user_login, 128) || !text(row.pinned_by_user_name, 128) ||
      !twitchChatTimestamp(row.starts_at) || (row.ends_at !== null && !twitchChatTimestamp(row.ends_at))) {
    throw new Error("TWITCH_CHAT_ACTIONS_INVALID_RESPONSE");
  }
  let messageText: string | null = null;
  if (row.message !== null) {
    if (!record(row.message) || !text(row.message.text, 500, true)) throw new Error("TWITCH_CHAT_ACTIONS_INVALID_RESPONSE");
    messageText = row.message.text;
  }
  // Project plain text only. Consumers must render this with textContent.
  return {
    messageId: row.message_id, senderId: row.sender_user_id, senderLogin: row.sender_user_login, senderName: row.sender_user_name,
    pinnedById: row.pinned_by_user_id, pinnedByLogin: row.pinned_by_user_login, pinnedByName: row.pinned_by_user_name,
    text: messageText, startsAt: row.starts_at, endsAt: row.ends_at
  };
}

export async function readTwitchSharedChatSession(input: TwitchChatContext): Promise<TwitchSharedChatSession | null> {
  const row = await readOptionalRow(await request(ownedUrl("/shared_chat/session", input), input, "GET"));
  if (!row) return null;
  if (!messageId(row.session_id) || !userId(row.host_broadcaster_id) ||
      !Array.isArray(row.participants) || row.participants.length > 100 ||
      !twitchChatTimestamp(row.created_at) || !twitchChatTimestamp(row.updated_at)) {
    throw new Error("TWITCH_CHAT_ACTIONS_INVALID_RESPONSE");
  }
  const participantBroadcasterIds: string[] = [];
  for (const participant of row.participants) {
    if (!record(participant) || !userId(participant.broadcaster_id) ||
        participantBroadcasterIds.includes(participant.broadcaster_id)) {
      throw new Error("TWITCH_CHAT_ACTIONS_INVALID_RESPONSE");
    }
    participantBroadcasterIds.push(participant.broadcaster_id);
  }
  if (!participantBroadcasterIds.includes(input.broadcasterId) || !participantBroadcasterIds.includes(row.host_broadcaster_id)) {
    throw new Error("TWITCH_CHAT_ACTIONS_INVALID_RESPONSE");
  }
  return {
    sessionId: row.session_id, hostBroadcasterId: row.host_broadcaster_id, participantBroadcasterIds,
    createdAt: row.created_at, updatedAt: row.updated_at
  };
}

export async function executeTwitchChatAction(input: TwitchChatContext & { action: unknown }): Promise<{ ok: true }> {
  validateContext(input);
  const action = normalizeTwitchChatAction(input.action);
  if (!action) throw new Error("TWITCH_CHAT_ACTIONS_INVALID_REQUEST");
  if (action.action === "shoutout") {
    if (input.broadcasterId === action.targetBroadcasterId) throw new Error("TWITCH_CHAT_ACTIONS_INVALID_REQUEST");
    const url = new URL(HELIX + "/chat/shoutouts");
    url.searchParams.set("from_broadcaster_id", input.broadcasterId);
    url.searchParams.set("to_broadcaster_id", action.targetBroadcasterId);
    url.searchParams.set("moderator_id", input.broadcasterId);
    await request(url, input, "POST");
  } else if (action.action === "clear-chat") {
    await request(ownedUrl("/moderation/chat", input), input, "DELETE");
  } else {
    const url = ownedUrl(action.action === "delete-message" ? "/moderation/chat" : "/chat/pins", input);
    url.searchParams.set("message_id", action.messageId);
    if ((action.action === "pin" || action.action === "update-pin") && action.durationSeconds !== undefined) {
      url.searchParams.set("duration_seconds", String(action.durationSeconds));
    }
    await request(url, input, action.action === "pin" ? "PUT" : action.action === "update-pin" ? "PATCH" : "DELETE");
  }
  return { ok: true };
}


/** Exact public account target for a manually confirmed own-channel Shoutout.
 * No general discovery, foreign source actor, profile URLs or email. */
export function normalizeTwitchShoutoutLogin(value:unknown):string|null{
  return typeof value==="string"&&/^[a-z0-9_]{1,25}$/u.test(value)?value:null;
}
export function normalizeTwitchShoutoutTarget(value:unknown):{targetLogin:string;targetBroadcasterId:string}|null{
  if(!record(value)||Object.keys(value).length!==3||value.action!=="shoutout")return null;
  const targetLogin=normalizeTwitchShoutoutLogin(value.targetLogin);
  return targetLogin&&userId(value.targetBroadcasterId)?{targetLogin,targetBroadcasterId:value.targetBroadcasterId}:null;
}
export async function readTwitchShoutoutTarget(input:TwitchChatContext&{targetLogin:string}):Promise<{id:string;login:string;name:string}|null>{
  validateContext(input);
  const login=normalizeTwitchShoutoutLogin(input.targetLogin);
  if(!login)throw Error("TWITCH_CHAT_ACTIONS_INVALID_REQUEST");
  const rows=await readTwitchDiscovery({...input,kind:"users",query:login});
  if(!rows.items.length)return null;
  const target=rows.items[0];
  if(!userId(target.id)||target.login!==login||typeof target.name!=="string")throw Error("TWITCH_CHAT_ACTIONS_INVALID_RESPONSE");
  if(target.id===input.broadcasterId)return null;
  return {id:target.id,login,name:target.name};
}
export async function sendTwitchConfirmedShoutout(input:TwitchChatContext&{targetLogin:string;targetBroadcasterId:string}):Promise<{ok:true}>{
  const target=normalizeTwitchShoutoutTarget({action:"shoutout",targetLogin:input.targetLogin,targetBroadcasterId:input.targetBroadcasterId});
  if(!target||target.targetBroadcasterId===input.broadcasterId)throw Error("TWITCH_CHAT_ACTIONS_INVALID_REQUEST");
  const current=await readTwitchShoutoutTarget({...input,targetLogin:target.targetLogin});
  if(!current||current.id!==target.targetBroadcasterId)throw Error("TWITCH_SHOUTOUT_PRECONDITION_FAILED");
  // Shared Chat behavior is not guaranteed by the Shoutout contract. Refuse an
  // active shared session instead of potentially affecting another channel.
  if(await readTwitchSharedChatSession(input))throw Error("TWITCH_SHOUTOUT_PRECONDITION_FAILED");
  // The provider independently enforces live source channel, recipient
  // eligibility and cooldown; no retry or autonomous dispatch.
  return executeTwitchChatAction({...input,action:{action:"shoutout",targetBroadcasterId:current.id}});
}
