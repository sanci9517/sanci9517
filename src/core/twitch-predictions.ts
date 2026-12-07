const HELIX = "https://api.twitch.tv/helix";
const MAX_PAGE_SIZE = 20;
const CONTROL = /[\u0000-\u001f\u007f]/u;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const STATUSES = new Set(["ACTIVE", "LOCKED", "RESOLVED", "CANCELED"]);

export const TWITCH_PREDICTION_READ_SCOPE = "channel:read:predictions";
export const TWITCH_PREDICTION_MANAGE_SCOPE = "channel:manage:predictions";

export type TwitchPredictionOutcome = { id: string; title: string; users: number; channelPoints: number };
export type TwitchPrediction = {
  id: string;
  title: string;
  outcomes: TwitchPredictionOutcome[];
  winningOutcomeId: string | null;
  status: "ACTIVE" | "LOCKED" | "RESOLVED" | "CANCELED";
  window: number;
  createdAt: string;
  endedAt: string | null;
  lockedAt: string | null;
};
export type TwitchPredictionCreate = { title: string; outcomes: Array<{ title: string }>; window: number };
export type TwitchPredictionEnd = { id: string; status: "LOCKED" | "CANCELED" | "RESOLVED"; winningOutcomeId?: string };

function validText(value: unknown, max: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && [...value].length <= max && !CONTROL.test(value);
}

export function normalizeTwitchPredictionCreate(value: unknown): TwitchPredictionCreate | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (Object.keys(record).some(key => !["title", "outcomes", "window"].includes(key)) ||
      !validText(record.title, 45) || !Array.isArray(record.outcomes) || record.outcomes.length < 2 || record.outcomes.length > 10 ||
      !Number.isSafeInteger(record.window) || Number(record.window) < 1 || Number(record.window) > 1800) return null;
  const outcomes: Array<{ title: string }> = [];
  const seen = new Set<string>();
  for (const raw of record.outcomes) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw) || Object.keys(raw).some(key => key !== "title")) return null;
    const title = (raw as Record<string, unknown>).title;
    if (!validText(title, 25)) return null;
    const clean = title.normalize("NFC").trim();
    const key = clean.toLocaleLowerCase("en-US");
    if (seen.has(key)) return null;
    seen.add(key);
    outcomes.push({ title: clean });
  }
  return { title: record.title.normalize("NFC").trim(), outcomes, window: Number(record.window) };
}

export function normalizeTwitchPredictionEnd(value: unknown): TwitchPredictionEnd | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (!UUID.test(String(record.id ?? "")) || !["LOCKED", "CANCELED", "RESOLVED"].includes(String(record.status))) return null;
  if (record.status === "RESOLVED") {
    if (Object.keys(record).length !== 3 || !UUID.test(String(record.winningOutcomeId ?? ""))) return null;
    return { id: String(record.id), status: "RESOLVED", winningOutcomeId: String(record.winningOutcomeId) };
  }
  if (Object.keys(record).length !== 2) return null;
  return { id: String(record.id), status: record.status as "LOCKED" | "CANCELED" };
}

function normalizePrediction(value: unknown, broadcasterId: string): TwitchPrediction | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (row.broadcaster_id !== broadcasterId || !UUID.test(String(row.id ?? "")) || !validText(row.title, 45) ||
      !Array.isArray(row.outcomes) || row.outcomes.length < 2 || row.outcomes.length > 10 || !STATUSES.has(String(row.status)) ||
      !Number.isSafeInteger(row.prediction_window) || Number(row.prediction_window) < 1 || Number(row.prediction_window) > 1800 ||
      typeof row.created_at !== "string") return null;
  const created = Date.parse(row.created_at);
  const ended = row.ended_at === undefined || row.ended_at === null ? null : typeof row.ended_at === "string" ? Date.parse(row.ended_at) : NaN;
  const locked = row.locked_at === undefined || row.locked_at === null ? null : typeof row.locked_at === "string" ? Date.parse(row.locked_at) : NaN;
  if (!Number.isFinite(created) || (ended !== null && !Number.isFinite(ended)) || (locked !== null && !Number.isFinite(locked))) return null;
  const outcomes: TwitchPredictionOutcome[] = [];
  const seen = new Set<string>();
  for (const raw of row.outcomes) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const outcome = raw as Record<string, unknown>;
    const id = String(outcome.id ?? "");
    if (!UUID.test(id) || !validText(outcome.title, 25) || !Number.isSafeInteger(outcome.users) || Number(outcome.users) < 0 ||
        !Number.isSafeInteger(outcome.channel_points) || Number(outcome.channel_points) < 0 || seen.has(id)) return null;
    seen.add(id);
    outcomes.push({ id, title: outcome.title.normalize("NFC"), users: Number(outcome.users), channelPoints: Number(outcome.channel_points) });
  }
  const winning = row.winning_outcome_id === undefined || row.winning_outcome_id === null ? null : String(row.winning_outcome_id);
  if (winning !== null && (!UUID.test(winning) || !seen.has(winning))) return null;
  if ((row.status === "RESOLVED") !== (winning !== null)) return null;
  return {
    id: String(row.id), title: row.title.normalize("NFC"), outcomes, winningOutcomeId: winning,
    status: row.status as TwitchPrediction["status"], window: Number(row.prediction_window),
    createdAt: new Date(created).toISOString(), endedAt: ended === null ? null : new Date(ended).toISOString(),
    lockedAt: locked === null ? null : new Date(locked).toISOString()
  };
}

function normalizeCursor(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || value.length > 512 || CONTROL.test(value)) throw new Error("TWITCH_PREDICTION_CURSOR_INVALID");
  return value;
}

function safeError(response: Response): Error {
  if (response.status === 401 || response.status === 403) return new Error("TWITCH_REAUTHORIZATION_REQUIRED");
  if (response.status === 404) return new Error("TWITCH_PREDICTION_NOT_FOUND");
  if (response.status === 429) return new Error("TWITCH_PREDICTION_RATE_LIMITED");
  if (response.status === 400 || response.status === 422) return new Error("TWITCH_PREDICTION_PROVIDER_REJECTED");
  return new Error("TWITCH_PREDICTION_UNAVAILABLE");
}

async function helix(input: { clientId: string; accessToken: string }, url: URL, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, {
      ...init,
      headers: { "Client-Id": input.clientId, Authorization: `Bearer ${input.accessToken}`, ...(init?.headers ?? {}) },
      redirect: "manual",
      signal: AbortSignal.timeout(4_000)
    });
  } catch (cause) {
    if (cause instanceof Error && cause.name === "TimeoutError") throw new Error("TWITCH_PREDICTION_TIMEOUT");
    throw new Error("TWITCH_PREDICTION_UNAVAILABLE");
  }
}

export async function readTwitchPredictions(input: { clientId: string; accessToken: string; broadcasterId: string; after?: unknown; ids?: unknown; first?: unknown }): Promise<{ items: TwitchPrediction[]; cursor: string | null }> {
  const after = normalizeCursor(input.after);
  const ids = input.ids;
  const first=input.first ?? (Array.isArray(ids)?Math.max(MAX_PAGE_SIZE,ids.length):MAX_PAGE_SIZE);
  if (!Number.isInteger(first)||Number(first)<1||Number(first)>25||
      (ids!==undefined&&(!Array.isArray(ids)||ids.length<1||ids.length>25||
      ids.some(id=>typeof id!=="string"||!UUID.test(id))||new Set(ids).size!==ids.length||after)))throw new Error("TWITCH_PREDICTION_INVALID_REQUEST");
  const url = new URL(`${HELIX}/predictions`);
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  url.searchParams.set("first", String(first));
  if(Array.isArray(ids))for(const id of ids)url.searchParams.append("id",id);
  if (after) url.searchParams.set("after", after);
  const response = await helix(input, url);
  if (!response.ok) throw safeError(response);
  try {
    const body = await response.json() as { data?: unknown; pagination?: { cursor?: unknown } };
    if (!Array.isArray(body.data) || body.data.length > Number(first)) throw new Error("invalid");
    const items = body.data.map(item => normalizePrediction(item, input.broadcasterId));
    if (items.some(item => item === null) || new Set(items.map(item=>item?.id)).size!==items.length ||
        (Array.isArray(ids)&&items.some(item=>!ids.includes(item?.id)))) throw new Error("invalid");
    const cursor=normalizeCursor(body.pagination?.cursor);
    if(cursor&&cursor===after)throw new Error("invalid");
    return { items: items as TwitchPrediction[], cursor };
  } catch (cause) {
    if (cause instanceof Error && cause.message === "TWITCH_PREDICTION_CURSOR_INVALID") throw cause;
    throw new Error("TWITCH_PREDICTION_INVALID_RESPONSE");
  }
}

export async function createTwitchPrediction(input: { clientId: string; accessToken: string; broadcasterId: string; prediction: TwitchPredictionCreate; beforeWrite?:()=>Promise<void> }): Promise<TwitchPrediction> {
  const url = new URL(`${HELIX}/predictions`);
  await input.beforeWrite?.();
  const response = await helix(input, url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
    broadcaster_id: input.broadcasterId, title: input.prediction.title, outcomes: input.prediction.outcomes, prediction_window: input.prediction.window
  }) });
  if ((response.status >= 300 && response.status < 400) || response.status >= 500) throw new Error("TWITCH_PREDICTION_RESULT_UNCONFIRMED");
  if (!response.ok) throw safeError(response);
  try {
    const result = await response.json() as { data?: unknown };
    if (!Array.isArray(result.data) || result.data.length !== 1) throw new Error("invalid");
    const prediction = normalizePrediction(result.data[0], input.broadcasterId);
    if (!prediction || prediction.status !== "ACTIVE") throw new Error("invalid");
    return prediction;
  } catch { throw new Error("TWITCH_PREDICTION_RESULT_UNCONFIRMED"); }
}

export async function endTwitchPrediction(input: { clientId: string; accessToken: string; broadcasterId: string; prediction: TwitchPredictionEnd; beforeWrite?:()=>Promise<void>; beforeRead?:()=>Promise<void> }): Promise<TwitchPrediction> {
  const lookup = new URL(`${HELIX}/predictions`);
  lookup.searchParams.set("broadcaster_id", input.broadcasterId);
  lookup.searchParams.set("id", input.prediction.id);
  await input.beforeRead?.();
  const currentResponse = await helix(input, lookup);
  if (!currentResponse.ok) throw safeError(currentResponse);
  let current: TwitchPrediction;
  try {
    const result = await currentResponse.json() as { data?: unknown };
    if (!Array.isArray(result.data) || result.data.length !== 1) throw new Error("invalid");
    const prediction = normalizePrediction(result.data[0], input.broadcasterId);
    if (!prediction || prediction.id!==input.prediction.id) throw new Error("invalid");
    current = prediction;
  } catch { throw new Error("TWITCH_PREDICTION_INVALID_RESPONSE"); }

  const requested = input.prediction;
  if (requested.status === "LOCKED" && current.status !== "ACTIVE") throw new Error("TWITCH_PREDICTION_INVALID_TRANSITION");
  if (requested.status === "CANCELED" && current.status !== "ACTIVE" && current.status !== "LOCKED") throw new Error("TWITCH_PREDICTION_INVALID_TRANSITION");
  if (requested.status === "RESOLVED") {
    if (current.status !== "LOCKED") throw new Error("TWITCH_PREDICTION_INVALID_TRANSITION");
    if (!current.outcomes.some(outcome => outcome.id === requested.winningOutcomeId)) throw new Error("TWITCH_PREDICTION_OUTCOME_NOT_FOUND");
  }
  const url = new URL(`${HELIX}/predictions`);
  await input.beforeWrite?.();
  const response = await helix(input, url, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
    broadcaster_id: input.broadcasterId, id: requested.id, status: requested.status,
    ...(requested.status === "RESOLVED" ? { winning_outcome_id: requested.winningOutcomeId } : {})
  }) });
  if ((response.status >= 300 && response.status < 400) || response.status >= 500) throw new Error("TWITCH_PREDICTION_RESULT_UNCONFIRMED");
  if (!response.ok) throw safeError(response);
  try {
    const result = await response.json() as { data?: unknown };
    if (!Array.isArray(result.data) || result.data.length !== 1) throw new Error("invalid");
    const prediction = normalizePrediction(result.data[0], input.broadcasterId);
    if (!prediction || prediction.id!==requested.id || prediction.status !== requested.status || (requested.status==="RESOLVED"&&prediction.winningOutcomeId!==requested.winningOutcomeId)) throw new Error("invalid");
    return prediction;
  } catch { throw new Error("TWITCH_PREDICTION_RESULT_UNCONFIRMED"); }
}
