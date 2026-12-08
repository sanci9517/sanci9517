// Server-only Helix adapters. Callers must derive/verify the broadcaster from
// the active site-owned OAuth connection and check the operation's granted
// scope, not from caller-provided identity. See Twitch's Moderation reference:
// https://dev.twitch.tv/docs/api/reference/moderation
const HELIX = "https://api.twitch.tv/helix";
const USER_ID = /^[1-9]\d{0,31}$/u;
const MESSAGE_ID = /^[A-Za-z0-9._:-]{1,128}$/u;
const LOGIN = /^[A-Za-z0-9_]{1,25}$/u;
const CONTROL = /[\u0000-\u001f\u007f]/u;
const MAX_PAGE = 100;
const MAX_CURSOR = 4096;
const MAX_BODY_BYTES = 1_048_576;

export const TWITCH_AUTOMOD_CHECK_SCOPE = "moderation:read";
export const TWITCH_AUTOMOD_HELD_MANAGE_SCOPE = "moderator:manage:automod";
export const TWITCH_SUSPICIOUS_USERS_MANAGE_SCOPE = "moderator:manage:suspicious_users";
export const TWITCH_MODERATED_CHANNELS_READ_SCOPE = "user:read:moderated_channels";

export const TWITCH_SUSPICIOUS_STATUSES = ["ACTIVE_MONITORING", "RESTRICTED", "NO_TREATMENT"] as const;
export type TwitchSuspiciousStatus = typeof TWITCH_SUSPICIOUS_STATUSES[number];
export type TwitchModeratedChannelPage = { items: { id: string; login: string; name: string }[]; nextCursor: string | null };
type Credentials = { clientId: string; accessToken: string; broadcasterId: string; beforeProviderRead?:()=>Promise<void>; beforeProviderWrite?:()=>Promise<void> };
type ModeratorCredentials = Credentials & { moderatorId: string };

const invalidRequest = () => new Error("TWITCH_MODERATION_EXTRA_INVALID_REQUEST");
const invalidResponse = () => new Error("TWITCH_MODERATION_EXTRA_INVALID_RESPONSE");
const uncertain = () => new Error("TWITCH_MODERATION_EXTRA_RESULT_UNCONFIRMED");

export function normalizeTwitchAutoModMessage(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 1000 || CONTROL.test(value)) return null;
  const text = value.normalize("NFC").trim();
  return text && [...text].length <= 500 ? text : null;
}

export function normalizeTwitchSuspiciousStatus(value: unknown): TwitchSuspiciousStatus | null {
  return typeof value === "string" && TWITCH_SUSPICIOUS_STATUSES.includes(value as TwitchSuspiciousStatus) ? value as TwitchSuspiciousStatus : null;
}

export function normalizeTwitchSuspiciousUserId(value: unknown): string | null {
  return typeof value === "string" && USER_ID.test(value) ? value : null;
}

export function normalizeTwitchModeratedChannelsCursor(value: unknown): string | null | undefined {
  if (value === undefined || value === null || value === "") return null;
  return typeof value === "string" && value.length <= MAX_CURSOR && !CONTROL.test(value) ? value : undefined;
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function validateIdentity(input: Credentials): void {
  if (!normalizeTwitchSuspiciousUserId(input.broadcasterId)) throw invalidRequest();
}

function validateModerator(input: ModeratorCredentials): void {
  validateIdentity(input);
  if (input.moderatorId !== input.broadcasterId) throw invalidRequest();
}

function safeError(status: number, write: boolean): Error {
  if (status === 401) return new Error("TWITCH_MODERATION_EXTRA_AUTHORIZATION_FAILED");
  if (status === 403) return new Error("TWITCH_MODERATION_EXTRA_FORBIDDEN");
  if (status === 404) return new Error("TWITCH_MODERATION_EXTRA_NOT_FOUND");
  if (status === 409) return new Error("TWITCH_MODERATION_EXTRA_CONFLICT");
  if (status === 429) return new Error("TWITCH_MODERATION_EXTRA_RATE_LIMITED");
  if (status === 400 || status === 422) return new Error("TWITCH_MODERATION_EXTRA_PROVIDER_REJECTED");
  return write ? uncertain() : new Error("TWITCH_MODERATION_EXTRA_UNAVAILABLE");
}

async function request(url: URL, input: Credentials, method: "GET" | "POST" | "DELETE", write: boolean, body?: unknown): Promise<Response> {
  if(write)await input.beforeProviderWrite?.();
  else await input.beforeProviderRead?.();
  let response: Response;
  try {
    response = await fetch(url, {
      method, redirect: "manual", signal: AbortSignal.timeout(4_000),
      headers: { "Client-Id": input.clientId, Authorization: `Bearer ${input.accessToken}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
  } catch {
    // POST checking AutoMod status is a read operation, while moderation
    // mutations may have occurred even when their response was lost.
    throw write ? uncertain() : new Error("TWITCH_MODERATION_EXTRA_UNAVAILABLE");
  }
  if (!response.ok) throw safeError(response.status, write);
  return response;
}

async function readRecord(response: Response, write: boolean): Promise<Record<string, unknown>> {
  try {
    const reader=response.body?.getReader();
    if(!reader)throw invalidResponse();
    const decoder=new TextDecoder("utf-8",{fatal:true,ignoreBOM:false});
    let size=0,text="";
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>MAX_BODY_BYTES){await reader.cancel();throw invalidResponse();}
      text+=decoder.decode(value,{stream:true});
    }
    const body=record(JSON.parse(text+decoder.decode()));
    if(body)return body;
  } catch { /* use only bounded, static errors */ }
  throw write ? uncertain() : invalidResponse();
}

// A batch is an explicit simulation, not a chat send or a moderation action.
// Twitch applies stricter per-channel checking limits (including per message);
// callers should avoid background polling and never automatically retry.
export async function checkTwitchAutoModMessages(input: Credentials & { messages: unknown }): Promise<{ permitted: boolean }[]> {
  validateIdentity(input);
  if (!Array.isArray(input.messages) || input.messages.length < 1 || input.messages.length > MAX_PAGE) throw invalidRequest();
  const messages = Array.from(input.messages, normalizeTwitchAutoModMessage);
  if (messages.some(text => text === null)) throw invalidRequest();
  const data = messages.map((text, index) => ({ msg_id: String(index + 1), msg_text: text }));
  const url = new URL(HELIX + "/moderation/enforcements/status");
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  const response = await request(url, input, "POST", false, { data });
  if (response.status !== 200) throw invalidResponse();
  const body = await readRecord(response, false);
  if (!Array.isArray(body.data) || body.data.length !== data.length) throw invalidResponse();
  const expected = new Set(data.map(row => row.msg_id));
  const results = new Map<string, boolean>();
  for (const raw of body.data) {
    const row = record(raw);
    if (!row || typeof row.msg_id !== "string" || !expected.has(row.msg_id) || results.has(row.msg_id) || typeof row.is_permitted !== "boolean") {
      throw invalidResponse();
    }
    results.set(row.msg_id, row.is_permitted);
  }
  // Response order is not guaranteed. Correlate by generated ID, not index.
  return data.map(row => ({ permitted: results.get(row.msg_id)! }));
}

export async function checkTwitchAutoModStatus(input: Credentials & { message: unknown }): Promise<{ permitted: boolean }> {
  return (await checkTwitchAutoModMessages({ ...input, messages: [input.message] }))[0];
}

// IMPORTANT: Helix does not accept a broadcaster_id on this endpoint.
// Only pass a held-message record loaded from authenticated, tenant-bound
// EventSub state on the server. An arbitrary browser-supplied message ID is
// insufficient because this moderator could also moderate another channel.
export type VerifiedTwitchHeldAutoModMessage = Readonly<{ broadcasterId: string; moderatorId: string; messageId: string }>;
export async function manageTwitchHeldAutoModMessage(input: ModeratorCredentials & {
  held: VerifiedTwitchHeldAutoModMessage; action: unknown;
}): Promise<void> {
  validateModerator(input);
  if (!input.held || input.held.broadcasterId !== input.broadcasterId || input.held.moderatorId !== input.moderatorId ||
      typeof input.held.messageId !== "string" || !MESSAGE_ID.test(input.held.messageId) || !["ALLOW", "DENY"].includes(input.action as string)) throw invalidRequest();
  const response = await request(new URL(HELIX + "/moderation/automod/message"), input, "POST", true, {
    user_id: input.moderatorId, msg_id: input.held.messageId, action: input.action
  });
  if (response.status !== 204) throw uncertain();
}

// NO_TREATMENT is a removal (DELETE), not a provider POST status.
export async function setTwitchSuspiciousStatus(input: ModeratorCredentials & { userId: unknown; status: unknown }): Promise<{ status: TwitchSuspiciousStatus }> {
  validateModerator(input);
  const userId = normalizeTwitchSuspiciousUserId(input.userId);
  const status = normalizeTwitchSuspiciousStatus(input.status);
  if (!userId || userId === input.broadcasterId || !status) throw invalidRequest();
  const url = new URL(HELIX + "/moderation/suspicious_users");
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  url.searchParams.set("moderator_id", input.moderatorId);
  if (status === "NO_TREATMENT") url.searchParams.set("user_id", userId);
  const response = await request(url, input, status === "NO_TREATMENT" ? "DELETE" : "POST", true,
    status === "NO_TREATMENT" ? undefined : { user_id: userId, status });
  if (response.status !== 200) throw uncertain();
  const body = await readRecord(response, true);
  const row = Array.isArray(body.data) && body.data.length === 1 ? record(body.data[0]) : null;
  if (!row || row.user_id !== userId || row.broadcaster_id !== input.broadcasterId || row.moderator_id !== input.moderatorId || row.status !== status) throw uncertain();
  // No suspicious-user classifications or IDs from the provider in the result.
  return { status };
}

export async function readTwitchModeratedChannels(input: Credentials & { cursor?: unknown }): Promise<TwitchModeratedChannelPage> {
  validateIdentity(input);
  const cursor = normalizeTwitchModeratedChannelsCursor(input.cursor);
  if (cursor === undefined) throw invalidRequest();
  const url = new URL(HELIX + "/moderation/channels");
  url.searchParams.set("user_id", input.broadcasterId);
  url.searchParams.set("first", String(MAX_PAGE));
  if (cursor) url.searchParams.set("after", cursor);
  const response = await request(url, input, "GET", false);
  if (response.status !== 200) throw invalidResponse();
  const body = await readRecord(response, false);
  if (!Array.isArray(body.data) || body.data.length > MAX_PAGE) throw invalidResponse();
  const seen=new Set<string>();
  const items = body.data.map((raw: unknown) => {
    const row = record(raw);
    if (!row || typeof row.broadcaster_id !== "string" || !USER_ID.test(row.broadcaster_id) || row.broadcaster_id === input.broadcasterId || seen.has(row.broadcaster_id) ||
        typeof row.broadcaster_login !== "string" || !LOGIN.test(row.broadcaster_login) ||
        typeof row.broadcaster_name !== "string" || !row.broadcaster_name || row.broadcaster_name.length > 200 ||
        [...row.broadcaster_name].length > 100 || CONTROL.test(row.broadcaster_name)) throw invalidResponse();
    seen.add(row.broadcaster_id);
    return { id: row.broadcaster_id, login: row.broadcaster_login, name: row.broadcaster_name };
  });
  const pagination = body.pagination === undefined ? {} : record(body.pagination);
  if (!pagination) throw invalidResponse();
  const nextCursor = normalizeTwitchModeratedChannelsCursor(pagination.cursor);
  if (nextCursor === undefined || (nextCursor !== null && nextCursor === cursor)) throw invalidResponse();
  return { items, nextCursor };
}
