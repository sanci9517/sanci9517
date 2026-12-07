const AUTOMOD = "https://api.twitch.tv/helix/moderation/automod/settings";
const SHIELD = "https://api.twitch.tv/helix/moderation/shield_mode";
const WARNINGS = "https://api.twitch.tv/helix/moderation/warnings";
const USER_ID = /^\d{1,32}$/u;
const CONTROL = /[\u0000-\u001f\u007f]/u;

export const TWITCH_AUTOMOD_READ_SCOPE = "moderator:read:automod_settings";
export const TWITCH_AUTOMOD_MANAGE_SCOPE = "moderator:manage:automod_settings";
export const TWITCH_SHIELD_READ_SCOPE = "moderator:read:shield_mode";
export const TWITCH_SHIELD_MANAGE_SCOPE = "moderator:manage:shield_mode";
export const TWITCH_WARNINGS_MANAGE_SCOPE = "moderator:manage:warnings";

export const TWITCH_AUTOMOD_CATEGORIES = [
  "aggression", "bullying", "disability", "misogyny", "race_ethnicity_or_religion",
  "sex_based_terms", "sexuality_sex_or_gender", "swearing"
] as const;
export type TwitchAutoModCategory = typeof TWITCH_AUTOMOD_CATEGORIES[number];
export type TwitchAutoModSettings = { overallLevel: number | null; categories: Record<TwitchAutoModCategory, number> };

export function normalizeTwitchAutoModUpdate(value: unknown): { overallLevel: number } | { categories: Record<TwitchAutoModCategory, number> } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (Object.keys(raw).length === 1 && Number.isInteger(raw.overallLevel) && Number(raw.overallLevel) >= 0 && Number(raw.overallLevel) <= 4) {
    return { overallLevel: Number(raw.overallLevel) };
  }
  if (Object.keys(raw).length !== 1 || !raw.categories || typeof raw.categories !== "object" || Array.isArray(raw.categories)) return null;
  const categories = raw.categories as Record<string, unknown>;
  if (Object.keys(categories).length !== TWITCH_AUTOMOD_CATEGORIES.length || TWITCH_AUTOMOD_CATEGORIES.some(key => !Object.hasOwn(categories, key) || !Number.isInteger(categories[key]) || Number(categories[key]) < 0 || Number(categories[key]) > 4)) return null;
  return { categories: Object.fromEntries(TWITCH_AUTOMOD_CATEGORIES.map(key => [key, Number(categories[key])])) as Record<TwitchAutoModCategory, number> };
}

export function normalizeTwitchWarning(value: unknown): { userId: string; reason: string } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (Object.keys(raw).some(key => !["userId", "reason"].includes(key)) || typeof raw.userId !== "string" || !USER_ID.test(raw.userId) || typeof raw.reason !== "string") return null;
  const reason = raw.reason.normalize("NFC").trim();
  if (!reason || [...reason].length > 500 || CONTROL.test(reason)) return null;
  return { userId: raw.userId, reason };
}

function safeError(status: number): Error {
  if (status === 401) return new Error("TWITCH_MODERATION_CONTROLS_AUTHORIZATION_FAILED");
  if (status === 403) return new Error("TWITCH_MODERATION_CONTROLS_FORBIDDEN");
  if (status === 404) return new Error("TWITCH_MODERATION_CONTROLS_NOT_FOUND");
  if (status === 409) return new Error("TWITCH_MODERATION_CONTROLS_CONFLICT");
  if (status === 429) return new Error("TWITCH_MODERATION_CONTROLS_RATE_LIMITED");
  if (status === 400 || status === 422) return new Error("TWITCH_MODERATION_CONTROLS_PROVIDER_REJECTED");
  return new Error("TWITCH_MODERATION_CONTROLS_UNAVAILABLE");
}

function validLevel(value: unknown): value is number { return Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 4; }

export async function readTwitchAutoModSettings(input: { clientId: string; accessToken: string; broadcasterId: string }): Promise<TwitchAutoModSettings> {
  if (!USER_ID.test(input.broadcasterId)) throw new Error("TWITCH_MODERATION_CONTROLS_INVALID_REQUEST");
  const url = new URL(AUTOMOD); url.searchParams.set("broadcaster_id", input.broadcasterId); url.searchParams.set("moderator_id", input.broadcasterId);
  const response = await request(url, input.clientId, input.accessToken, "GET");
  if (!response.ok) throw safeError(response.status);
  const body = await readBody(response);
  if (!Array.isArray(body.data) || body.data.length !== 1 || !body.data[0] || typeof body.data[0] !== "object") throw new Error("TWITCH_MODERATION_CONTROLS_INVALID_RESPONSE");
  const row = body.data[0] as Record<string, unknown>;
  if (row.broadcaster_id !== input.broadcasterId || row.moderator_id !== input.broadcasterId || (row.overall_level !== null && !validLevel(row.overall_level))) throw new Error("TWITCH_MODERATION_CONTROLS_INVALID_RESPONSE");
  const categories = {} as Record<TwitchAutoModCategory, number>;
  for (const key of TWITCH_AUTOMOD_CATEGORIES) { if (!validLevel(row[key])) throw new Error("TWITCH_MODERATION_CONTROLS_INVALID_RESPONSE"); categories[key] = Number(row[key]); }
  return { overallLevel: row.overall_level as number | null, categories };
}

export async function updateTwitchAutoModSettings(input: { clientId: string; accessToken: string; broadcasterId: string; update: unknown;beforeWrite?:()=>Promise<void> }): Promise<void> {
  const update = normalizeTwitchAutoModUpdate(input.update);
  if (!USER_ID.test(input.broadcasterId) || !update) throw new Error("TWITCH_MODERATION_CONTROLS_INVALID_REQUEST");
  const url = new URL(AUTOMOD); url.searchParams.set("broadcaster_id", input.broadcasterId); url.searchParams.set("moderator_id", input.broadcasterId);
  const body = "overallLevel" in update ? { overall_level: update.overallLevel } : update.categories;
  await input.beforeWrite?.();
  const response = await request(url, input.clientId, input.accessToken, "PUT", body);
  if (!response.ok) throw (response.status >= 500 || (response.status>=300&&response.status<400)) ? new Error("TWITCH_MODERATION_CONTROLS_RESULT_UNCONFIRMED") : safeError(response.status);
  await verifyControlWrite(response,input.broadcasterId,undefined);
}

export async function readTwitchShieldMode(input: { clientId: string; accessToken: string; broadcasterId: string }): Promise<{ active: boolean; lastActivatedAt: string | null }> {
  if (!USER_ID.test(input.broadcasterId)) throw new Error("TWITCH_MODERATION_CONTROLS_INVALID_REQUEST");
  const url = new URL(SHIELD); url.searchParams.set("broadcaster_id", input.broadcasterId); url.searchParams.set("moderator_id", input.broadcasterId);
  const response = await request(url, input.clientId, input.accessToken, "GET");
  if (!response.ok) throw safeError(response.status);
  const body = await readBody(response);
  if (!Array.isArray(body.data) || body.data.length !== 1 || !body.data[0] || typeof body.data[0] !== "object") throw new Error("TWITCH_MODERATION_CONTROLS_INVALID_RESPONSE");
  const row = body.data[0] as Record<string, unknown>;
  if (typeof row.is_active !== "boolean" || (row.last_activated_at !== "" && (typeof row.last_activated_at !== "string" || !Number.isFinite(Date.parse(row.last_activated_at))))) throw new Error("TWITCH_MODERATION_CONTROLS_INVALID_RESPONSE");
  return { active: row.is_active, lastActivatedAt: row.last_activated_at ? row.last_activated_at as string : null };
}

export async function updateTwitchShieldMode(input: { clientId: string; accessToken: string; broadcasterId: string; active: unknown;beforeWrite?:()=>Promise<void> }): Promise<void> {
  if (!USER_ID.test(input.broadcasterId) || typeof input.active !== "boolean") throw new Error("TWITCH_MODERATION_CONTROLS_INVALID_REQUEST");
  const url = new URL(SHIELD); url.searchParams.set("broadcaster_id", input.broadcasterId); url.searchParams.set("moderator_id", input.broadcasterId);
  await input.beforeWrite?.();
  const response = await request(url, input.clientId, input.accessToken, "PUT", { is_active: input.active });
  if (!response.ok) throw (response.status >= 500 || (response.status>=300&&response.status<400)) ? new Error("TWITCH_MODERATION_CONTROLS_RESULT_UNCONFIRMED") : safeError(response.status);
  await verifyControlWrite(response,input.broadcasterId,{is_active:input.active});
}

export async function warnTwitchUser(input: { clientId: string; accessToken: string; broadcasterId: string; warning: unknown;beforeWrite?:()=>Promise<void> }): Promise<void> {
  const warning = normalizeTwitchWarning(input.warning);
  if (!USER_ID.test(input.broadcasterId) || !warning || warning.userId === input.broadcasterId) throw new Error("TWITCH_MODERATION_CONTROLS_INVALID_REQUEST");
  const url = new URL(WARNINGS); url.searchParams.set("broadcaster_id", input.broadcasterId); url.searchParams.set("moderator_id", input.broadcasterId);
  await input.beforeWrite?.();
  const response = await request(url, input.clientId, input.accessToken, "POST", { data: { user_id: warning.userId, reason: warning.reason } });
  if (!response.ok) throw (response.status >= 500 || (response.status>=300&&response.status<400)) ? new Error("TWITCH_MODERATION_CONTROLS_RESULT_UNCONFIRMED") : safeError(response.status);
  await verifyControlWrite(response,input.broadcasterId,{user_id:warning.userId});
}

/** Success snapshots, when present, must not contradict the requested channel
 * or target. Keep the existing no-content success contract. A foreign or
 * malformed snapshot is an unconfirmed effect and must not be blindly retried. */
async function verifyControlWrite(response:Response,broadcasterId:string,expected?:Record<string,unknown>):Promise<void>{
  if(response.status===204)return;
  try{
    const body=await readBody(response);
    if(!Array.isArray(body.data)||body.data.length!==1||!body.data[0]||typeof body.data[0]!=="object"||Array.isArray(body.data[0]))throw Error();
    const row=body.data[0] as Record<string,unknown>;
    if((row.broadcaster_id!==undefined&&row.broadcaster_id!==broadcasterId)||(row.moderator_id!==undefined&&row.moderator_id!==broadcasterId))throw Error();
    if(expected&&Object.entries(expected).some(([key,value])=>row[key]!==undefined&&row[key]!==value))throw Error();
  }catch{throw new Error("TWITCH_MODERATION_CONTROLS_RESULT_UNCONFIRMED");}
}

async function readBody(response: Response): Promise<Record<string, unknown>> {
  try { const body: unknown = await response.json(); if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error(); return body as Record<string, unknown>; }
  catch { throw new Error("TWITCH_MODERATION_CONTROLS_INVALID_RESPONSE"); }
}

async function request(url: URL, clientId: string, accessToken: string, method: "GET" | "PUT" | "POST", body?: unknown): Promise<Response> {
  try { return await fetch(url, { method, headers: { "Client-Id": clientId, Authorization: `Bearer ${accessToken}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), redirect: "manual", signal: AbortSignal.timeout(4_000) }); }
  catch { throw new Error(method === "GET" ? "TWITCH_MODERATION_CONTROLS_UNAVAILABLE" : "TWITCH_MODERATION_CONTROLS_RESULT_UNCONFIRMED"); }
}
