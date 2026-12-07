const HELIX = "https://api.twitch.tv/helix";

export const TWITCH_COMMERCIAL_SCOPE = "channel:edit:commercial";
export const TWITCH_COMMERCIAL_LENGTHS = [30, 60, 90, 120, 150, 180] as const;

export type TwitchCommercialResult = {
  length: number;
  message: string;
  retryAfter: number;
};

export function normalizeTwitchCommercialInput(value: unknown): { length: number } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (Object.keys(record).some(key => key !== "length" && key !== "confirmed") ||
      record.confirmed !== true || !TWITCH_COMMERCIAL_LENGTHS.includes(record.length as typeof TWITCH_COMMERCIAL_LENGTHS[number])) return null;
  return { length: record.length as number };
}

function safeError(status: number): Error {
  if (status === 401) return new Error("TWITCH_COMMERCIAL_AUTHORIZATION_FAILED");
  if (status === 403) return new Error("TWITCH_COMMERCIAL_SCOPE_REQUIRED");
  if (status === 429) return new Error("TWITCH_COMMERCIAL_RATE_LIMITED");
  if (status === 400) return new Error("TWITCH_COMMERCIAL_INVALID_REQUEST");
  return new Error("TWITCH_COMMERCIAL_UNAVAILABLE");
}

/**
 * Starts one Twitch commercial. This is a non-idempotent, viewer-visible write:
 * a network failure after dispatch is reported as uncertain and never retried.
 */
export async function startTwitchCommercial(input: {
  clientId: string;
  accessToken: string;
  broadcasterId: string;
  length: number;
  beforeWrite?:()=>Promise<void>;
}): Promise<TwitchCommercialResult> {
  if (!input.clientId || !/^[A-Za-z0-9_.-]{1,2048}$/u.test(input.accessToken) ||
      !/^\d{1,32}$/u.test(input.broadcasterId) || !TWITCH_COMMERCIAL_LENGTHS.includes(input.length as typeof TWITCH_COMMERCIAL_LENGTHS[number])) {
    throw new Error("TWITCH_COMMERCIAL_INVALID_REQUEST");
  }
  const url = new URL(`${HELIX}/channels/commercial`);
  await input.beforeWrite?.();
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Client-Id": input.clientId, Authorization: `Bearer ${input.accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ broadcaster_id: input.broadcasterId, length: input.length }),
      redirect: "manual",
      signal: AbortSignal.timeout(4_000)
    });
  } catch {
    throw new Error("TWITCH_COMMERCIAL_RESULT_UNCONFIRMED");
  }
  if (response.status === 429) {
    const error = safeError(response.status) as Error & { retryAfter?: number };
    const retryAfter = Number(response.headers.get("Retry-After"));
    if (Number.isSafeInteger(retryAfter) && retryAfter >= 0 && retryAfter <= 86_400) error.retryAfter = retryAfter;
    throw error;
  }
  if (response.status !== 200) {
    if ((response.status >= 300 && response.status < 400) || response.status >= 500) throw new Error("TWITCH_COMMERCIAL_RESULT_UNCONFIRMED");
    throw safeError(response.status);
  }
  try {
    const body = await response.json() as { data?: unknown };
    if (!Array.isArray(body.data) || body.data.length !== 1) throw new Error("invalid");
    const row = body.data[0] as Record<string, unknown>;
    if (!row||(row.broadcaster_id!==undefined&&row.broadcaster_id!==input.broadcasterId)||!Number.isSafeInteger(row.length) || !TWITCH_COMMERCIAL_LENGTHS.includes(row.length as typeof TWITCH_COMMERCIAL_LENGTHS[number]) ||
        typeof row.message !== "string" || row.message.length > 250 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(row.message) ||
        !Number.isSafeInteger(row.retry_after) || (row.retry_after as number) < 0 || (row.retry_after as number) > 86_400) throw new Error("invalid");
    return { length: row.length as number, message: row.message, retryAfter: row.retry_after as number };
  } catch {
    // Twitch may have started the commercial even if its response was malformed.
    throw new Error("TWITCH_COMMERCIAL_RESULT_UNCONFIRMED");
  }
}
