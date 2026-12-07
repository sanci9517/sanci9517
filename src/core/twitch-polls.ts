const HELIX = "https://api.twitch.tv/helix";
const MAX_PAGE_SIZE = 20;

export const TWITCH_POLL_READ_SCOPE = "channel:read:polls";
export const TWITCH_POLL_MANAGE_SCOPE = "channel:manage:polls";

export type TwitchPollChoice = {
  id: string;
  title: string;
  votes: number;
  channelPointsVotes: number;
};

export type TwitchPoll = {
  id: string;
  title: string;
  choices: TwitchPollChoice[];
  status: "ACTIVE" | "COMPLETED" | "TERMINATED" | "ARCHIVED" | "MODERATED" | "INVALID";
  duration: number;
  startedAt: string;
  endedAt: string | null;
  channelPointsVotingEnabled: boolean;
  channelPointsPerVote: number;
};

export type TwitchPollCreate = {
  title: string;
  choices: Array<{ title: string }>;
  duration: number;
  channelPointsVotingEnabled: boolean;
  channelPointsPerVote: number;
};

export type TwitchPollEnd = { id: string; status: "TERMINATED" | "ARCHIVED" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const STATUSES = new Set<TwitchPoll["status"]>(["ACTIVE", "COMPLETED", "TERMINATED", "ARCHIVED", "MODERATED", "INVALID"]);
const CONTROL = /[\u0000-\u001f\u007f]/u;

function safeError(response: Response): Error {
  if (response.status === 401) return new Error("TWITCH_POLL_AUTHORIZATION_FAILED");
  if (response.status === 403) return new Error("TWITCH_POLL_SCOPE_REQUIRED");
  if (response.status === 429) return new Error("TWITCH_POLL_RATE_LIMITED");
  if (response.status === 400) return new Error("TWITCH_POLL_PROVIDER_REJECTED");
  if (response.status === 404) return new Error("TWITCH_POLL_NOT_FOUND");
  return new Error("TWITCH_POLL_UNAVAILABLE");
}

function apiHeaders(clientId: string, accessToken: string): Record<string, string> {
  return { "Client-Id": clientId, Authorization: `Bearer ${accessToken}` };
}

function validText(value: unknown, max: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && [...value].length <= max && !CONTROL.test(value);
}

export function normalizeTwitchPollCreate(value: unknown): TwitchPollCreate | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const allowed = ["title", "choices", "duration", "channelPointsVotingEnabled", "channelPointsPerVote"];
  if (Object.keys(record).some(key => !allowed.includes(key)) ||
      !validText(record.title, 60) || !Array.isArray(record.choices) || record.choices.length < 2 || record.choices.length > 5 ||
      !Number.isSafeInteger(record.duration) || Number(record.duration) < 15 || Number(record.duration) > 1800) return null;

  const choices: Array<{ title: string }> = [];
  const seen = new Set<string>();
  for (const raw of record.choices) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw) || Object.keys(raw).some(key => key !== "title")) return null;
    const title = (raw as Record<string, unknown>).title;
    if (!validText(title, 25)) return null;
    const clean = title.normalize("NFC").trim();
    const key = clean.toLocaleLowerCase("en-US");
    if (seen.has(key)) return null;
    seen.add(key);
    choices.push({ title: clean });
  }

  if (typeof record.channelPointsVotingEnabled !== "boolean") return null;
  const points = record.channelPointsPerVote;
  if (!Number.isSafeInteger(points) || Number(points) < 0 || Number(points) > 1_000_000) return null;
  if (record.channelPointsVotingEnabled ? Number(points) < 1 : Number(points) !== 0) return null;

  return {
    title: record.title.normalize("NFC").trim(), choices,
    duration: Number(record.duration),
    channelPointsVotingEnabled: record.channelPointsVotingEnabled,
    channelPointsPerVote: Number(points)
  };
}

export function normalizeTwitchPollEnd(value: unknown): TwitchPollEnd | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (Object.keys(record).length !== 2 || !UUID.test(String(record.id ?? "")) ||
      (record.status !== "TERMINATED" && record.status !== "ARCHIVED")) return null;
  return { id: String(record.id), status: record.status };
}

function normalizePoll(value: unknown, broadcasterId: string): TwitchPoll | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (row.broadcaster_id !== broadcasterId || !UUID.test(String(row.id ?? "")) || !validText(row.title, 60) ||
      !Array.isArray(row.choices) || row.choices.length < 2 || row.choices.length > 5 ||
      !STATUSES.has(row.status as TwitchPoll["status"]) || !Number.isSafeInteger(row.duration) || Number(row.duration) < 15 ||
      Number(row.duration) > 1800 || typeof row.channel_points_voting_enabled !== "boolean" ||
      !Number.isSafeInteger(row.channel_points_per_vote) || Number(row.channel_points_per_vote) < 0 ||
      Number(row.channel_points_per_vote) > 1_000_000 || typeof row.started_at !== "string") return null;
  const started = Date.parse(row.started_at);
  // Helix returns `ended_at: null` for a currently active poll. Treat both
  // the documented JSON null and an omitted legacy field as “not ended”.
  const ended = row.ended_at === undefined || row.ended_at === null ? null : typeof row.ended_at === "string" ? Date.parse(row.ended_at) : NaN;
  if (!Number.isFinite(started) || (ended !== null && !Number.isFinite(ended))) return null;

  const choices: TwitchPollChoice[] = [];
  const seen = new Set<string>();
  for (const raw of row.choices) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const choice = raw as Record<string, unknown>;
    if (!UUID.test(String(choice.id ?? "")) || !validText(choice.title, 25) || !Number.isSafeInteger(choice.votes) || Number(choice.votes) < 0 ||
        !Number.isSafeInteger(choice.channel_points_votes) || Number(choice.channel_points_votes) < 0 || Number(choice.channel_points_votes) > Number(choice.votes) || seen.has(String(choice.id))) return null;
    seen.add(String(choice.id));
    choices.push({ id: String(choice.id), title: choice.title, votes: Number(choice.votes), channelPointsVotes: Number(choice.channel_points_votes) });
  }

  return {
    id: String(row.id), title: row.title.normalize("NFC"), choices,
    status: row.status as TwitchPoll["status"], duration: Number(row.duration),
    startedAt: new Date(started).toISOString(), endedAt: ended === null ? null : new Date(ended).toISOString(),
    channelPointsVotingEnabled: row.channel_points_voting_enabled,
    channelPointsPerVote: Number(row.channel_points_per_vote)
  };
}

function normalizeCursor(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || value.length > 512 || CONTROL.test(value)) throw new Error("TWITCH_POLL_CURSOR_INVALID");
  return value;
}

async function helix(input: { clientId: string; accessToken: string }, url: URL, init?: RequestInit): Promise<Response> {
  try {
    return await fetch(url, {
      ...init,
      headers: { ...apiHeaders(input.clientId, input.accessToken), ...(init?.headers ?? {}) },
      redirect: "manual",
      signal: AbortSignal.timeout(4_000)
    });
  } catch (cause) {
    if (cause instanceof Error && cause.name === "TimeoutError") throw new Error("TWITCH_POLL_TIMEOUT");
    throw new Error("TWITCH_POLL_UNAVAILABLE");
  }
}

export async function readTwitchPolls(input: { clientId: string; accessToken: string; broadcasterId: string; after?: unknown; ids?: unknown; first?: unknown }): Promise<{ items: TwitchPoll[]; cursor: string | null }> {
  const after = normalizeCursor(input.after);
  const ids = input.ids;
  const first=input.first ?? (Array.isArray(ids)?Math.max(MAX_PAGE_SIZE,ids.length):MAX_PAGE_SIZE);
  if (!Number.isInteger(first)||Number(first)<1||Number(first)>20||
      (ids!==undefined&&(!Array.isArray(ids)||ids.length<1||ids.length>20||
      ids.some(id=>typeof id!=="string"||!UUID.test(id))||new Set(ids).size!==ids.length||after)))throw new Error("TWITCH_POLL_INVALID_REQUEST");
  const url = new URL(`${HELIX}/polls`);
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  url.searchParams.set("first", String(first));
  if(Array.isArray(ids))for(const id of ids)url.searchParams.append("id",id);
  if (after) url.searchParams.set("after", after);
  const response = await helix(input, url);
  if (!response.ok) throw safeError(response);
  try {
    const body = await response.json() as { data?: unknown; pagination?: { cursor?: unknown } };
    if (!Array.isArray(body.data) || body.data.length > Number(first)) throw new Error("invalid");
    const items = body.data.map(item => normalizePoll(item, input.broadcasterId));
    if (items.some(item => item === null) || new Set(items.map(item=>item?.id)).size!==items.length ||
        (Array.isArray(ids)&&items.some(item=>!ids.includes(item?.id)))) throw new Error("invalid");
    const cursor=normalizeCursor(body.pagination?.cursor);
    if(cursor&&cursor===after)throw new Error("invalid");
    return { items: items as TwitchPoll[], cursor };
  } catch (cause) {
    if (cause instanceof Error && cause.message === "TWITCH_POLL_CURSOR_INVALID") throw cause;
    throw new Error("TWITCH_POLL_INVALID_RESPONSE");
  }
}

export async function createTwitchPoll(input: { clientId: string; accessToken: string; broadcasterId: string; poll: TwitchPollCreate; beforeWrite?:()=>Promise<void> }): Promise<TwitchPoll> {
  const url = new URL(`${HELIX}/polls`);
  const body = {
    broadcaster_id: input.broadcasterId,
    title: input.poll.title,
    choices: input.poll.choices,
    duration: input.poll.duration,
    channel_points_voting_enabled: input.poll.channelPointsVotingEnabled,
    ...(input.poll.channelPointsVotingEnabled ? {channel_points_per_vote:input.poll.channelPointsPerVote} : {})
  };
  await input.beforeWrite?.();
  const response = await helix(input, url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if ((response.status >= 300 && response.status < 400) || response.status >= 500) throw new Error("TWITCH_POLL_RESULT_UNCONFIRMED");
  if (!response.ok) throw safeError(response);
  try {
    const result = await response.json() as { data?: unknown };
    if (!Array.isArray(result.data) || result.data.length !== 1) throw new Error("invalid");
    const poll = normalizePoll(result.data[0], input.broadcasterId);
    if (!poll || poll.status !== "ACTIVE") throw new Error("invalid");
    return poll;
  } catch {
    // Twitch may have created the poll even if its response could not be
    // projected safely. Never retry this non-idempotent POST automatically.
    throw new Error("TWITCH_POLL_RESULT_UNCONFIRMED");
  }
}

export async function endTwitchPoll(input: { clientId: string; accessToken: string; broadcasterId: string; poll: TwitchPollEnd; beforeWrite?:()=>Promise<void>; beforeRead?:()=>Promise<void> }): Promise<TwitchPoll> {
  const lookup = new URL(`${HELIX}/polls`);
  lookup.searchParams.set("broadcaster_id", input.broadcasterId);
  lookup.searchParams.set("id", input.poll.id);
  await input.beforeRead?.();
  const currentResponse = await helix(input, lookup);
  if (!currentResponse.ok) throw safeError(currentResponse);
  let current: TwitchPoll;
  try {
    const result = await currentResponse.json() as { data?: unknown };
    if (!Array.isArray(result.data) || result.data.length !== 1) throw new Error("invalid");
    const poll = normalizePoll(result.data[0], input.broadcasterId);
    if (!poll || poll.id!==input.poll.id) throw new Error("invalid");
    current = poll;
  } catch {
    throw new Error("TWITCH_POLL_INVALID_RESPONSE");
  }
  if (input.poll.status==="TERMINATED" ? current.status!=="ACTIVE" : !["ACTIVE","COMPLETED","TERMINATED"].includes(current.status)) throw new Error("TWITCH_POLL_NOT_ACTIVE");

  const url = new URL(`${HELIX}/polls`);
  await input.beforeWrite?.();
  const response = await helix(input, url, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ broadcaster_id: input.broadcasterId, id: input.poll.id, status: input.poll.status })
  });
  if ((response.status >= 300 && response.status < 400) || response.status >= 500) throw new Error("TWITCH_POLL_RESULT_UNCONFIRMED");
  if (!response.ok) throw safeError(response);
  try {
    const result = await response.json() as { data?: unknown };
    if (!Array.isArray(result.data) || result.data.length !== 1) throw new Error("invalid");
    const poll = normalizePoll(result.data[0], input.broadcasterId);
    if (!poll || poll.id!==input.poll.id || poll.status!==input.poll.status) throw new Error("invalid");
    return poll;
  } catch {
    // The state may have changed despite a malformed response. Refresh before
    // another action; an ambiguous state is never retried automatically.
    throw new Error("TWITCH_POLL_RESULT_UNCONFIRMED");
  }
}
