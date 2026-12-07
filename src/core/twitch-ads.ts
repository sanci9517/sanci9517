const HELIX = "https://api.twitch.tv/helix";

export const TWITCH_AD_SCHEDULE_READ_SCOPE = "channel:read:ads";
export const TWITCH_AD_SNOOZE_SCOPE = "channel:manage:ads";

export type TwitchAdSchedule = {
  snoozeCount: number;
  snoozeRefreshAt: number;
  nextAdAt: number;
  duration: number;
  lastAdAt: number;
  prerollFreeTime: number;
};

function validId(value: string): boolean { return /^\d{1,32}$/u.test(value); }
function validCredential(value: string): boolean { return /^[A-Za-z0-9_.-]{1,2048}$/u.test(value); }
function safeError(status: number): Error {
  if (status === 401) return new Error("TWITCH_ADS_AUTHORIZATION_FAILED");
  if (status === 403) return new Error("TWITCH_ADS_SCOPE_REQUIRED");
  if (status === 429) return new Error("TWITCH_ADS_RATE_LIMITED");
  if (status === 400) return new Error("TWITCH_ADS_NOT_AVAILABLE");
  if (status === 404) return new Error("TWITCH_ADS_CHANNEL_NOT_FOUND");
  return new Error("TWITCH_ADS_UNAVAILABLE");
}
function parseScheduleRow(row: unknown): TwitchAdSchedule {
  if (!row || typeof row !== "object" || Array.isArray(row)) throw new Error("invalid");
  const record = row as Record<string, unknown>;
  const fields: Array<[keyof TwitchAdSchedule, string]> = [
    ["snoozeCount", "snooze_count"], ["snoozeRefreshAt", "snooze_refresh_at"],
    ["nextAdAt", "next_ad_at"], ["duration", "duration"], ["lastAdAt", "last_ad_at"],
    ["prerollFreeTime", "preroll_free_time"]
  ];
  const output = {} as TwitchAdSchedule;
  for (const [name, source] of fields) {
    const value = record[source];
    if (!Number.isSafeInteger(value) || (value as number) < 0 || (value as number) > 2_147_483_647) throw new Error("invalid");
    output[name] = value as number;
  }
  return output;
}
async function requestJson(url: URL, clientId: string, accessToken: string, method: "GET" | "POST"): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: { "Client-Id": clientId, Authorization: `Bearer ${accessToken}` },
      redirect: "manual",
      signal: AbortSignal.timeout(4_000)
    });
  } catch (cause) {
    if (method === "POST") throw new Error("TWITCH_AD_SNOOZE_RESULT_UNCONFIRMED");
    throw new Error(cause instanceof Error && cause.name === "TimeoutError" ? "TWITCH_ADS_TIMEOUT" : "TWITCH_ADS_UNAVAILABLE");
  }
  if ((response.status >= 300 && response.status < 400) || (method === "POST" && response.status >= 500)) {
    throw new Error("TWITCH_AD_SNOOZE_RESULT_UNCONFIRMED");
  }
  if (response.status !== 200) throw safeError(response.status);
  try { return await response.json(); }
  catch { throw new Error(method === "POST" ? "TWITCH_AD_SNOOZE_RESULT_UNCONFIRMED" : "TWITCH_ADS_INVALID_RESPONSE"); }
}

export async function readTwitchAdSchedule(input: { clientId: string; accessToken: string; broadcasterId: string }): Promise<TwitchAdSchedule> {
  if (!input.clientId || !validCredential(input.accessToken) || !validId(input.broadcasterId)) throw new Error("TWITCH_ADS_INVALID_REQUEST");
  const url = new URL(`${HELIX}/channels/ads`);
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  const body = await requestJson(url, input.clientId, input.accessToken, "GET") as { data?: unknown };
  if (!Array.isArray(body?.data) || body.data.length !== 1) throw new Error("TWITCH_ADS_INVALID_RESPONSE");
  try {
    const raw=body.data[0] as Record<string,unknown>;
    if(!raw||(raw.broadcaster_id!==undefined&&raw.broadcaster_id!==input.broadcasterId))throw Error();
    return parseScheduleRow(raw);
  }
  catch { throw new Error("TWITCH_ADS_INVALID_RESPONSE"); }
}

/** Snoozes the next auto mid-roll by five minutes; never retry a dispatched write. */
export async function snoozeTwitchNextAd(input: { clientId: string; accessToken: string; broadcasterId: string; confirmed: boolean;beforeWrite?:()=>Promise<void> }): Promise<Pick<TwitchAdSchedule, "snoozeCount" | "snoozeRefreshAt" | "nextAdAt">> {
  if (!input.clientId || !validCredential(input.accessToken) || !validId(input.broadcasterId) || input.confirmed !== true) throw new Error("TWITCH_AD_SNOOZE_INVALID_REQUEST");
  const url = new URL(`${HELIX}/channels/ads/schedule/snooze`);
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  await input.beforeWrite?.();
  const body = await requestJson(url, input.clientId, input.accessToken, "POST") as { data?: unknown };
  if (!Array.isArray(body?.data) || body.data.length !== 1) throw new Error("TWITCH_AD_SNOOZE_RESULT_UNCONFIRMED");
  try {
    const raw=body.data[0] as Record<string,unknown>;
    if(!raw||(raw.broadcaster_id!==undefined&&raw.broadcaster_id!==input.broadcasterId))throw Error();
    const row = parseScheduleRow({ ...raw, duration: 0, last_ad_at: 0, preroll_free_time: 0 });
    return { snoozeCount: row.snoozeCount, snoozeRefreshAt: row.snoozeRefreshAt, nextAdAt: row.nextAdAt };
  } catch { throw new Error("TWITCH_AD_SNOOZE_RESULT_UNCONFIRMED"); }
}
