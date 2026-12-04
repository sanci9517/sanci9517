const HELIX = "https://api.twitch.tv/helix";

export const TWITCH_CLIP_EDIT_SCOPE = "clips:edit";

export type TwitchClipInput = { title?: string; duration: number };
export type TwitchCreatedClip = { id: string; url: string; editUrl: string | null; duration: number };

export function normalizeTwitchClipInput(value: unknown): TwitchClipInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (Object.keys(record).some(key => key !== "title" && key !== "duration")) return null;
  let title: string | undefined;
  if (Object.hasOwn(record, "title")) {
    if (typeof record.title !== "string") return null;
    title = record.title.trim();
    if (!title || title.length > 140 || /[\u0000-\u001f\u007f]/u.test(title)) return null;
  }
  const duration = Object.hasOwn(record, "duration") ? record.duration : 30;
  if (typeof duration !== "number" || !Number.isFinite(duration) || duration < 5 || duration > 60 ||
      Math.abs(duration * 10 - Math.round(duration * 10)) > 1e-8) return null;
  return { ...(title ? { title } : {}), duration };
}

function safeClipError(response: Response): Error {
  if (response.status === 401) return new Error("TWITCH_CLIP_AUTHORIZATION_FAILED");
  if (response.status === 403 || response.status === 404) return new Error("TWITCH_CLIP_NOT_AVAILABLE");
  if (response.status === 429) return new Error("TWITCH_CLIP_RATE_LIMITED");
  if (response.status === 400) return new Error("TWITCH_CLIP_REQUEST_REJECTED");
  if ((response.status >= 300 && response.status < 400) || response.status >= 500) return new Error("TWITCH_CLIP_RESULT_UNCONFIRMED");
  return new Error("TWITCH_CLIP_UNAVAILABLE");
}

/**
 * Starts one explicit live-stream clip request. Twitch processes clip creation
 * asynchronously; a lost or malformed success response is therefore
 * unconfirmed and must never be retried automatically.
 */
export async function createTwitchClip(input: {
  clientId: string;
  accessToken: string;
  broadcasterId: string;
  clip: TwitchClipInput;
}): Promise<TwitchCreatedClip> {
  const clip = normalizeTwitchClipInput(input.clip);
  if (!input.clientId || !/^[A-Za-z0-9_.-]{1,2048}$/u.test(input.accessToken) || !/^\d{1,32}$/u.test(input.broadcasterId) || !clip) {
    throw new Error("TWITCH_CLIP_INVALID_REQUEST");
  }
  const url = new URL(`${HELIX}/clips`);
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  url.searchParams.set("duration", String(clip.duration));
  if (clip.title) url.searchParams.set("title", clip.title);
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Client-Id": input.clientId, Authorization: `Bearer ${input.accessToken}` },
      redirect: "manual",
      signal: AbortSignal.timeout(4_000)
    });
  } catch {
    throw new Error("TWITCH_CLIP_RESULT_UNCONFIRMED");
  }
  if (response.status !== 202) throw safeClipError(response);
  try {
    const body = await response.json() as { data?: unknown };
    if (!Array.isArray(body.data) || body.data.length !== 1) throw new Error("invalid");
    const row = body.data[0] as Record<string, unknown>;
    if (!row || typeof row.id !== "string" || !/^[A-Za-z0-9_-]{1,120}$/u.test(row.id)) throw new Error("invalid");
    let editUrl: string | null = null;
    if (typeof row.edit_url === "string") {
      try {
        const candidate = new URL(row.edit_url);
        if (candidate.protocol === "https:" && candidate.hostname === "clips.twitch.tv" && candidate.pathname === `/${row.id}/edit` &&
            !candidate.username && !candidate.password && !candidate.search && !candidate.hash) {
          editUrl = candidate.href;
        }
      } catch { /* The public clip URL remains safe and can still be opened. */ }
    }
    return { id: row.id, url: `https://clips.twitch.tv/${encodeURIComponent(row.id)}`, editUrl, duration: clip.duration };
  } catch {
    // Twitch may already have queued the clip even when its response is
    // malformed. Do not retry a non-idempotent provider write.
    throw new Error("TWITCH_CLIP_RESULT_UNCONFIRMED");
  }
}
