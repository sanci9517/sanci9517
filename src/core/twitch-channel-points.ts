const HELIX = "https://api.twitch.tv/helix";
const MAX_REWARDS = 50;
const MAX_PAGE_SIZE = 50;
// Helix IDs are opaque provider strings. Twitch user and broadcaster IDs are
// decimal strings, while other Helix resources may use UUID-like values.
const PROVIDER_ID = /^[A-Za-z0-9_-]{1,64}$/u;
const CONTROL = /[\u0000-\u001f\u007f]/u;
const REDEMPTION_STATUSES = new Set(["UNFULFILLED", "FULFILLED", "CANCELED"]);

export const TWITCH_REDEMPTIONS_MANAGE_SCOPE = "channel:manage:redemptions";
export const TWITCH_REDEMPTIONS_READ_SCOPE = "channel:read:redemptions";

export type TwitchRewardSettings = {
  title: string;
  cost: number;
  prompt: string;
  backgroundColor: string;
  enabled: boolean;
  userInputRequired: boolean;
  maxPerStreamEnabled: boolean;
  maxPerStream: number;
  maxPerUserPerStreamEnabled: boolean;
  maxPerUserPerStream: number;
  globalCooldownEnabled: boolean;
  globalCooldownSeconds: number;
  paused: boolean;
  skipRequestQueue: boolean;
};

export type TwitchReward = TwitchRewardSettings & {
  id: string;
  manageable: boolean;
  inStock: boolean;
  redemptionsRedeemedCurrentStream: number | null;
  cooldownExpiresAt: string | null;
};

export type TwitchRedemption = {
  id: string;
  userName: string;
  userLogin: string;
  userInput: string;
  status: "UNFULFILLED" | "FULFILLED" | "CANCELED";
  redeemedAt: string;
  rewardId: string;
  rewardTitle: string;
  rewardCost: number;
};

export type TwitchRedemptionStatus = "UNFULFILLED" | "FULFILLED" | "CANCELED";

function validText(value: unknown, max: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && [...value].length <= max && !CONTROL.test(value);
}

function safeError(response: Response): Error {
  if (response.status === 401) return new Error("TWITCH_REDEMPTIONS_AUTHORIZATION_FAILED");
  if (response.status === 403) return new Error("TWITCH_REDEMPTIONS_FORBIDDEN");
  if (response.status === 404) return new Error("TWITCH_REDEMPTIONS_NOT_FOUND");
  if (response.status === 429) return new Error("TWITCH_REDEMPTIONS_RATE_LIMITED");
  if (response.status === 400 || response.status === 422) return new Error("TWITCH_REDEMPTIONS_PROVIDER_REJECTED");
  return new Error("TWITCH_REDEMPTIONS_UNAVAILABLE");
}

function normalizeCursor(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || value.length > 512 || CONTROL.test(value)) throw new Error("TWITCH_REDEMPTIONS_CURSOR_INVALID");
  return value;
}

export function normalizeTwitchRedemptionIds(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_PAGE_SIZE || value.some(id => typeof id !== "string" || !PROVIDER_ID.test(id)) || new Set(value).size !== value.length) return null;
  return [...value] as string[];
}

function normalizeId(value: unknown, code = "TWITCH_REDEMPTIONS_INVALID_REQUEST"): string {
  if (typeof value !== "string" || !PROVIDER_ID.test(value)) throw new Error(code);
  return value;
}

export function normalizeTwitchRewardSettings(value: unknown): TwitchRewardSettings | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const allowed = ["title", "cost", "prompt", "backgroundColor", "enabled", "userInputRequired", "maxPerStreamEnabled", "maxPerStream",
    "maxPerUserPerStreamEnabled", "maxPerUserPerStream", "globalCooldownEnabled", "globalCooldownSeconds", "paused", "skipRequestQueue"];
  if (Object.keys(row).some(key => !allowed.includes(key)) || !validText(row.title, 45) ||
      !Number.isSafeInteger(row.cost) || Number(row.cost) < 1 || Number(row.cost) > 1_000_000_000 ||
      (row.prompt !== undefined && (typeof row.prompt !== "string" || [...row.prompt].length > 2000 || CONTROL.test(row.prompt))) ||
      (row.backgroundColor !== undefined && (typeof row.backgroundColor !== "string" || !/^#[0-9a-f]{6}$/iu.test(row.backgroundColor))) ||
      typeof row.enabled !== "boolean" || typeof row.userInputRequired !== "boolean" ||
      typeof row.maxPerStreamEnabled !== "boolean" || !Number.isSafeInteger(row.maxPerStream) || Number(row.maxPerStream) < 0 ||
      typeof row.maxPerUserPerStreamEnabled !== "boolean" || !Number.isSafeInteger(row.maxPerUserPerStream) || Number(row.maxPerUserPerStream) < 0 ||
      typeof row.globalCooldownEnabled !== "boolean" || !Number.isSafeInteger(row.globalCooldownSeconds) || Number(row.globalCooldownSeconds) < 0 || Number(row.globalCooldownSeconds) > 86_400 ||
      (row.paused !== undefined && typeof row.paused !== "boolean") ||
      (row.skipRequestQueue !== undefined && typeof row.skipRequestQueue !== "boolean")) return null;
  const prompt = String(row.prompt ?? "").normalize("NFC");
  if (row.userInputRequired && !prompt.trim()) return null;
  if (row.maxPerStreamEnabled && Number(row.maxPerStream) < 1) return null;
  if (row.maxPerUserPerStreamEnabled && Number(row.maxPerUserPerStream) < 1) return null;
  if (row.globalCooldownEnabled && Number(row.globalCooldownSeconds) < 1) return null;
  return {
    title: row.title.normalize("NFC").trim(), cost: Number(row.cost), prompt,
    backgroundColor: String(row.backgroundColor ?? "#9147FF").toUpperCase(),
    enabled: row.enabled, userInputRequired: row.userInputRequired,
    maxPerStreamEnabled: row.maxPerStreamEnabled, maxPerStream: Number(row.maxPerStream),
    maxPerUserPerStreamEnabled: row.maxPerUserPerStreamEnabled, maxPerUserPerStream: Number(row.maxPerUserPerStream),
    globalCooldownEnabled: row.globalCooldownEnabled, globalCooldownSeconds: Number(row.globalCooldownSeconds),
    paused: row.paused === true, skipRequestQueue: row.skipRequestQueue === true
  };
}

export function normalizeTwitchRedemptionStatus(value: unknown): TwitchRedemptionStatus | null {
  return typeof value === "string" && REDEMPTION_STATUSES.has(value) ? value as TwitchRedemptionStatus : null;
}

function numberField(value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): value is number {
  return Number.isSafeInteger(value) && Number(value) >= min && Number(value) <= max;
}

function normalizeReward(value: unknown, broadcasterId: string, manageable: boolean): TwitchReward | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const maxStream = row.max_per_stream_setting as Record<string, unknown> | null;
  const maxUser = row.max_per_user_per_stream_setting as Record<string, unknown> | null;
  const cooldown = row.global_cooldown_setting as Record<string, unknown> | null;
  const currentCount = row.redemptions_redeemed_current_stream;
  const cooldownExpires = row.cooldown_expires_at;
  if (row.broadcaster_id !== broadcasterId || (typeof row.id !== "string" || !PROVIDER_ID.test(row.id)) || !validText(row.title, 45) ||
      !Number.isSafeInteger(row.cost) || Number(row.cost) < 1 || Number(row.cost) > 1_000_000_000 ||
      typeof row.prompt !== "string" || [...row.prompt].length > 2000 || CONTROL.test(row.prompt) ||
      typeof row.background_color !== "string" || !/^#[0-9a-f]{6}$/iu.test(row.background_color) ||
      typeof row.is_enabled !== "boolean" || typeof row.is_user_input_required !== "boolean" || typeof row.is_paused !== "boolean" ||
      typeof row.is_in_stock !== "boolean" || typeof row.should_redemptions_skip_request_queue !== "boolean" ||
      !maxStream || typeof maxStream.is_enabled !== "boolean" || !numberField(maxStream.max_per_stream) ||
      !maxUser || typeof maxUser.is_enabled !== "boolean" || !numberField(maxUser.max_per_user_per_stream) ||
      !cooldown || typeof cooldown.is_enabled !== "boolean" || !numberField(cooldown.global_cooldown_seconds, 0, 86_400) ||
      (currentCount !== null && !numberField(currentCount)) ||
      (cooldownExpires !== null && (typeof cooldownExpires !== "string" || !Number.isFinite(Date.parse(cooldownExpires)))) ||
      (row.image !== null && row.image !== undefined && typeof row.image !== "object")) return null;
  return {
    id: String(row.id), title: row.title.normalize("NFC"), cost: Number(row.cost), prompt: row.prompt.normalize("NFC"),
    backgroundColor: row.background_color.toUpperCase(), enabled: row.is_enabled, userInputRequired: row.is_user_input_required,
    maxPerStreamEnabled: maxStream.is_enabled, maxPerStream: Number(maxStream.max_per_stream),
    maxPerUserPerStreamEnabled: maxUser.is_enabled, maxPerUserPerStream: Number(maxUser.max_per_user_per_stream),
    globalCooldownEnabled: cooldown.is_enabled, globalCooldownSeconds: Number(cooldown.global_cooldown_seconds),
    paused: row.is_paused, skipRequestQueue: row.should_redemptions_skip_request_queue,
    manageable, inStock: row.is_in_stock,
    redemptionsRedeemedCurrentStream: currentCount === null ? null : Number(currentCount),
    cooldownExpiresAt: cooldownExpires === null ? null : new Date(Date.parse(cooldownExpires as string)).toISOString()
  };
}

function normalizeRedemption(value: unknown, broadcasterId: string, rewardId: string): TwitchRedemption | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const reward = row.reward;
  if (!reward || typeof reward !== "object" || Array.isArray(reward)) return null;
  const rewardRow = reward as Record<string, unknown>;
  if (row.broadcaster_id !== broadcasterId || (typeof row.id !== "string" || !PROVIDER_ID.test(row.id)) ||
      (typeof row.user_id !== "string" || !PROVIDER_ID.test(row.user_id)) || !validText(row.user_name, 100) || !validText(row.user_login, 100) ||
      typeof row.user_input !== "string" || [...row.user_input].length > 2000 || CONTROL.test(row.user_input) ||
      !REDEMPTION_STATUSES.has(String(row.status)) || typeof row.redeemed_at !== "string" || !Number.isFinite(Date.parse(row.redeemed_at)) ||
      rewardRow.id !== rewardId || !validText(rewardRow.title, 45) || typeof rewardRow.prompt !== "string" ||
      !numberField(rewardRow.cost, 1, 1_000_000_000)) return null;
  return {
    id: String(row.id), userName: row.user_name.normalize("NFC"), userLogin: row.user_login.normalize("NFC"),
    userInput: row.user_input.normalize("NFC"), status: row.status as TwitchRedemptionStatus,
    redeemedAt: new Date(Date.parse(row.redeemed_at)).toISOString(), rewardId,
    rewardTitle: rewardRow.title.normalize("NFC"), rewardCost: Number(rewardRow.cost)
  };
}

async function helix(input: { clientId: string; accessToken: string }, url: URL, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, { ...init, headers: { "Client-Id": input.clientId, Authorization: `Bearer ${input.accessToken}`, ...(init?.headers ?? {}) }, redirect: "manual", signal: AbortSignal.timeout(4_000) });
  } catch (cause) {
    if (cause instanceof Error && cause.name === "TimeoutError") throw new Error("TWITCH_REDEMPTIONS_TIMEOUT");
    throw new Error("TWITCH_REDEMPTIONS_UNAVAILABLE");
  }
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  try {
    const body = await response.json() as Record<string, unknown>;
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error("invalid");
    return body;
  } catch { throw new Error("TWITCH_REDEMPTIONS_INVALID_RESPONSE"); }
}

async function getRewards(input: { clientId: string; accessToken: string; broadcasterId: string }, manageableOnly: boolean): Promise<TwitchReward[]> {
  const url = new URL(`${HELIX}/channel_points/custom_rewards`);
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  url.searchParams.set("only_manageable_rewards", String(manageableOnly));
  const response = await helix(input, url);
  if (!response.ok) throw safeError(response);
  const body = await readJson(response);
  if (!Array.isArray(body.data) || body.data.length > MAX_REWARDS) throw new Error("TWITCH_REDEMPTIONS_INVALID_RESPONSE");
  const rewards = body.data.map(value => normalizeReward(value, input.broadcasterId, manageableOnly));
  if (rewards.some(value => value === null)) throw new Error("TWITCH_REDEMPTIONS_INVALID_RESPONSE");
  return rewards as TwitchReward[];
}

export async function readTwitchChannelPoints(input: { clientId: string; accessToken: string; broadcasterId: string }): Promise<{ rewards: TwitchReward[]; total: number }> {
  const [all, manageable] = await Promise.all([getRewards(input, false), getRewards(input, true)]);
  const manageableIds = new Set(manageable.map(reward => reward.id));
  return { rewards: all.map(reward => ({ ...reward, manageable: manageableIds.has(reward.id) })), total: all.length };
}

function rewardBody(settings: TwitchRewardSettings, create: boolean): Record<string, unknown> {
  return {
    title: settings.title, cost: settings.cost, prompt: settings.prompt,
    background_color: settings.backgroundColor, is_enabled: settings.enabled, is_user_input_required: settings.userInputRequired,
    is_max_per_stream_enabled: settings.maxPerStreamEnabled, max_per_stream: settings.maxPerStream,
    is_max_per_user_per_stream_enabled: settings.maxPerUserPerStreamEnabled, max_per_user_per_stream: settings.maxPerUserPerStream,
    is_global_cooldown_enabled: settings.globalCooldownEnabled, global_cooldown_seconds: settings.globalCooldownSeconds,
    ...(create ? {} : { is_paused: settings.paused }),
    should_redemptions_skip_request_queue: settings.skipRequestQueue
  };
}

function rewardUrl(input: { broadcasterId: string }, id?: string): URL {
  const url = new URL(`${HELIX}/channel_points/custom_rewards`);
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  if (id) url.searchParams.set("id", id);
  return url;
}

export async function createTwitchCustomReward(input: { clientId: string; accessToken: string; broadcasterId: string; settings: TwitchRewardSettings;beforeWrite?:()=>Promise<void> }): Promise<TwitchReward> {
  await input.beforeWrite?.();
  const response = await helix(input, rewardUrl(input), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(rewardBody(input.settings, true)) });
  if ((response.status >= 300 && response.status < 400) || response.status >= 500) throw new Error("TWITCH_REDEMPTIONS_RESULT_UNCONFIRMED");
  if (!response.ok) throw safeError(response);
  let body:Record<string,unknown>;try{body=await readJson(response);}catch{throw new Error("TWITCH_REDEMPTIONS_RESULT_UNCONFIRMED");}
  if (!Array.isArray(body.data) || body.data.length !== 1) throw new Error("TWITCH_REDEMPTIONS_RESULT_UNCONFIRMED");
  const reward = normalizeReward(body.data[0], input.broadcasterId, true);
  if (!reward) throw new Error("TWITCH_REDEMPTIONS_RESULT_UNCONFIRMED");
  return reward;
}

async function ensureManageable(input: { clientId: string; accessToken: string; broadcasterId: string;beforeRead?:()=>Promise<void> }, rewardId: string): Promise<TwitchReward> {
  const url = rewardUrl(input, rewardId);
  url.searchParams.set("only_manageable_rewards", "true");
  await input.beforeRead?.();
  const response = await helix(input, url);
  if (!response.ok) throw safeError(response);
  const body = await readJson(response);
  if (!Array.isArray(body.data) || body.data.length !== 1) throw new Error("TWITCH_REDEMPTIONS_NOT_MANAGEABLE");
  const reward = normalizeReward(body.data[0], input.broadcasterId, true);
  if (!reward || reward.id !== rewardId) throw new Error("TWITCH_REDEMPTIONS_INVALID_RESPONSE");
  return reward;
}

export async function updateTwitchCustomReward(input: { clientId: string; accessToken: string; broadcasterId: string; rewardId: string; settings: TwitchRewardSettings;beforeRead?:()=>Promise<void>;beforeWrite?:()=>Promise<void> }): Promise<TwitchReward> {
  const rewardId = normalizeId(input.rewardId);
  await ensureManageable(input, rewardId);
  await input.beforeWrite?.();
  const response = await helix(input, rewardUrl(input, rewardId), { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(rewardBody(input.settings, false)) });
  if ((response.status >= 300 && response.status < 400) || response.status >= 500) throw new Error("TWITCH_REDEMPTIONS_RESULT_UNCONFIRMED");
  if (!response.ok) throw safeError(response);
  let body:Record<string,unknown>;try{body=await readJson(response);}catch{throw new Error("TWITCH_REDEMPTIONS_RESULT_UNCONFIRMED");}
  if (!Array.isArray(body.data) || body.data.length !== 1) throw new Error("TWITCH_REDEMPTIONS_RESULT_UNCONFIRMED");
  const reward = normalizeReward(body.data[0], input.broadcasterId, true);
  if (!reward || reward.id!==rewardId) throw new Error("TWITCH_REDEMPTIONS_RESULT_UNCONFIRMED");
  return reward;
}

export async function deleteTwitchCustomReward(input: { clientId: string; accessToken: string; broadcasterId: string; rewardId: string;beforeRead?:()=>Promise<void>;beforeWrite?:()=>Promise<void> }): Promise<void> {
  const rewardId = normalizeId(input.rewardId);
  await ensureManageable(input, rewardId);
  await input.beforeWrite?.();
  const response = await helix(input, rewardUrl(input, rewardId), { method: "DELETE" });
  if ((response.status >= 300 && response.status < 400) || response.status >= 500) throw new Error("TWITCH_REDEMPTIONS_RESULT_UNCONFIRMED");
  if (!response.ok) throw safeError(response);
  if (response.status !== 204) throw new Error("TWITCH_REDEMPTIONS_RESULT_UNCONFIRMED");
}

export async function readTwitchRewardRedemptions(input: {
  clientId: string; accessToken: string; broadcasterId: string; rewardId: string; status: TwitchRedemptionStatus; after?: unknown; sort?: "OLDEST" | "NEWEST";
}): Promise<{ items: TwitchRedemption[]; cursor: string | null }> {
  const rewardId = normalizeId(input.rewardId);
  await ensureManageable(input, rewardId);
  const after = normalizeCursor(input.after);
  const url = new URL(`${HELIX}/channel_points/custom_rewards/redemptions`);
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  url.searchParams.set("reward_id", rewardId);
  url.searchParams.set("status", input.status);
  url.searchParams.set("sort", input.sort === "NEWEST" ? "NEWEST" : "OLDEST");
  url.searchParams.set("first", String(MAX_PAGE_SIZE));
  if (after) url.searchParams.set("after", after);
  const response = await helix(input, url);
  if (!response.ok) throw safeError(response);
  const body = await readJson(response);
  if (!Array.isArray(body.data) || body.data.length > MAX_PAGE_SIZE) throw new Error("TWITCH_REDEMPTIONS_INVALID_RESPONSE");
  const items = body.data.map(value => normalizeRedemption(value, input.broadcasterId, rewardId));
  if (items.some(value => value === null || value.status !== input.status) || new Set(items.map(item=>item?.id)).size!==items.length) throw new Error("TWITCH_REDEMPTIONS_INVALID_RESPONSE");
  const pagination = body.pagination === undefined ? null : body.pagination as Record<string, unknown> | null;
  if (pagination && (typeof pagination !== "object" || Array.isArray(pagination))) throw new Error("TWITCH_REDEMPTIONS_INVALID_RESPONSE");
  const cursor = normalizeCursor(pagination?.cursor);
  if (after && cursor===after) throw new Error("TWITCH_REDEMPTIONS_INVALID_RESPONSE");
  return { items: items as TwitchRedemption[], cursor };
}

export async function updateTwitchRedemptionStatus(input: {
  clientId: string; accessToken: string; broadcasterId: string; rewardId: string; redemptionId: string; status: "FULFILLED" | "CANCELED";beforeRead?:()=>Promise<void>;beforeWrite?:()=>Promise<void>;
}): Promise<TwitchRedemption> {
  const rewardId = normalizeId(input.rewardId), redemptionId = normalizeId(input.redemptionId);
  if (input.status !== "FULFILLED" && input.status !== "CANCELED") throw new Error("TWITCH_REDEMPTIONS_INVALID_REQUEST");
  await ensureManageable(input, rewardId);
  const lookup = new URL(`${HELIX}/channel_points/custom_rewards/redemptions`);
  lookup.searchParams.set("broadcaster_id", input.broadcasterId);
  lookup.searchParams.set("reward_id", rewardId);
  lookup.searchParams.set("id", redemptionId);
  await input.beforeRead?.();
  const currentResponse = await helix(input, lookup);
  if (!currentResponse.ok) throw safeError(currentResponse);
  const currentBody = await readJson(currentResponse);
  if (!Array.isArray(currentBody.data) || currentBody.data.length !== 1) throw new Error("TWITCH_REDEMPTIONS_NOT_FOUND");
  const current = normalizeRedemption(currentBody.data[0], input.broadcasterId, rewardId);
  if (!current || current.id !== redemptionId) throw new Error("TWITCH_REDEMPTIONS_INVALID_RESPONSE");
  if (current.status !== "UNFULFILLED") throw new Error("TWITCH_REDEMPTION_NOT_PENDING");

  const url = new URL(`${HELIX}/channel_points/custom_rewards/redemptions`);
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  url.searchParams.set("reward_id", rewardId);
  url.searchParams.set("id", redemptionId);
  await input.beforeWrite?.();
  const response = await helix(input, url, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: input.status }) });
  if ((response.status >= 300 && response.status < 400) || response.status >= 500) throw new Error("TWITCH_REDEMPTIONS_RESULT_UNCONFIRMED");
  if (!response.ok) throw safeError(response);
  let body:Record<string,unknown>;try{body=await readJson(response);}catch{throw new Error("TWITCH_REDEMPTIONS_RESULT_UNCONFIRMED");}
  if (!Array.isArray(body.data) || body.data.length !== 1) throw new Error("TWITCH_REDEMPTIONS_RESULT_UNCONFIRMED");
  const updated = normalizeRedemption(body.data[0], input.broadcasterId, rewardId);
  if (!updated || updated.id !== redemptionId || updated.status !== input.status) throw new Error("TWITCH_REDEMPTIONS_RESULT_UNCONFIRMED");
  return updated;
}


/** Official Helix permits up to 50 repeated id values for one reward. Confirm
 * every exact pending ID first; a partial PATCH response is never retried. */
export async function updateTwitchRedemptionsBulk(input: {
  clientId:string;accessToken:string;broadcasterId:string;rewardId:string;redemptionIds:unknown;status:"FULFILLED"|"CANCELED";beforeRead?:()=>Promise<void>;beforeWrite?:()=>Promise<void>
}):Promise<{updatedIds:string[];unconfirmedIds:string[];complete:boolean}> {
  const rewardId=normalizeId(input.rewardId),ids=normalizeTwitchRedemptionIds(input.redemptionIds);
  if(!ids || (input.status!=="FULFILLED"&&input.status!=="CANCELED"))throw new Error("TWITCH_REDEMPTIONS_INVALID_REQUEST");
  await ensureManageable(input,rewardId);
  const url=new URL(`${HELIX}/channel_points/custom_rewards/redemptions`);
  url.searchParams.set("broadcaster_id",input.broadcasterId);url.searchParams.set("reward_id",rewardId);for(const id of ids)url.searchParams.append("id",id);
  const requested=new Set(ids);
  await input.beforeRead?.();
  const preflight=await helix(input,url);if(!preflight.ok)throw safeError(preflight);
  const before=await readJson(preflight);
  if(!Array.isArray(before.data)||before.data.length>ids.length)throw new Error("TWITCH_REDEMPTIONS_INVALID_RESPONSE");
  const pending=new Set<string>();
  for(const raw of before.data){const row=normalizeRedemption(raw,input.broadcasterId,rewardId);
    if(!row||!requested.has(row.id)||pending.has(row.id))throw new Error("TWITCH_REDEMPTIONS_INVALID_RESPONSE");
    if(row.status!=="UNFULFILLED")throw new Error("TWITCH_REDEMPTION_NOT_PENDING");pending.add(row.id);
  }
  if(pending.size!==ids.length)throw new Error("TWITCH_REDEMPTION_NOT_PENDING");
  await input.beforeWrite?.();
  let response:Response;try{response=await helix(input,url,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({status:input.status})});}
  catch{throw new Error("TWITCH_REDEMPTIONS_RESULT_UNCONFIRMED");}
  if((response.status>=300&&response.status<400)||response.status>=500)throw new Error("TWITCH_REDEMPTIONS_RESULT_UNCONFIRMED");
  if(!response.ok)throw safeError(response);
  let body:Record<string,unknown>;try{body=await readJson(response);}catch{throw new Error("TWITCH_REDEMPTIONS_RESULT_UNCONFIRMED");}
  if(!Array.isArray(body.data)||body.data.length>ids.length)throw new Error("TWITCH_REDEMPTIONS_RESULT_UNCONFIRMED");
  const confirmed=new Set<string>();
  for(const raw of body.data){const row=normalizeRedemption(raw,input.broadcasterId,rewardId);if(!row||!requested.has(row.id)||confirmed.has(row.id)||row.status!==input.status)throw new Error("TWITCH_REDEMPTIONS_RESULT_UNCONFIRMED");confirmed.add(row.id);}
  return {updatedIds:ids.filter(id=>confirmed.has(id)),unconfirmedIds:ids.filter(id=>!confirmed.has(id)),complete:confirmed.size===ids.length};
}
