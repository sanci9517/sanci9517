const HELIX = "https://api.twitch.tv/helix";

export const TWITCH_CLIP_EDIT_SCOPE = "clips:edit";
export const TWITCH_CLIP_FROM_VOD_SCOPE = "channel:manage:clips";

export type TwitchClipInput = { title?: string; duration: number };
export type TwitchCreatedClip = { id: string; url: string; editUrl: string | null; duration: number };
export type TwitchVodClipInput = { vodId: string; title: string; duration: number; vodOffset: number };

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

export function normalizeTwitchVodClipInput(value: unknown): TwitchVodClipInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (Object.keys(record).some(key => !["vodId", "title", "duration", "vodOffset"].includes(key)) ||
      typeof record.vodId !== "string" || !/^\d{1,32}$/u.test(record.vodId) ||
      typeof record.title !== "string" || typeof record.duration !== "number" || !Number.isFinite(record.duration) ||
      record.duration < 5 || record.duration > 60 || Math.abs(record.duration * 10 - Math.round(record.duration * 10)) > 1e-8 ||
      typeof record.vodOffset !== "number" || !Number.isSafeInteger(record.vodOffset) || record.vodOffset < Math.ceil(record.duration) || record.vodOffset > 172800) return null;
  const title = record.title.trim();
  if (!title || title.length > 140 || /[\u0000-\u001f\u007f]/u.test(title)) return null;
  return { vodId: record.vodId, title, duration: record.duration, vodOffset: record.vodOffset };
}

/** Twitch returns video duration as compact h/m/s text (for example 1h2m3s). */
export function parseTwitchVideoDurationSeconds(value: unknown): number | null {
  if (typeof value !== "string" || value.length > 32) return null;
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?$/u.exec(value);
  if (!match || !match[0] || (!match[1] && !match[2] && !match[3])) return null;
  const hours = match[1] === undefined ? 0 : Number(match[1]);
  const minutes = match[2] === undefined ? 0 : Number(match[2]);
  const seconds = match[3] === undefined ? 0 : Number(match[3]);
  if (!Number.isSafeInteger(hours) || !Number.isSafeInteger(minutes) || minutes >= 60 && hours > 0 ||
      !Number.isFinite(seconds) || seconds >= 60 && (hours > 0 || minutes > 0)) return null;
  const total = hours * 3600 + minutes * 60 + seconds;
  return Number.isFinite(total) && total > 0 && total <= 172800 ? total : null;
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
  broadcasterLogin?: string;
  clip: TwitchClipInput;
  beforeWrite?:()=>Promise<void>;
}): Promise<TwitchCreatedClip> {
  const clip = normalizeTwitchClipInput(input.clip);
  if (!input.clientId || !/^[A-Za-z0-9_.-]{1,2048}$/u.test(input.accessToken) || !/^\d{1,32}$/u.test(input.broadcasterId) || !clip) {
    throw new Error("TWITCH_CLIP_INVALID_REQUEST");
  }
  const url = new URL(`${HELIX}/clips`);
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  url.searchParams.set("duration", String(clip.duration));
  if (clip.title) url.searchParams.set("title", clip.title);
  await input.beforeWrite?.();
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
    if (!row || (row.broadcaster_id!==undefined&&row.broadcaster_id!==input.broadcasterId) || typeof row.id !== "string" || !/^[A-Za-z0-9_-]{1,120}$/u.test(row.id)) throw new Error("invalid");
    let editUrl: string | null = null;
    if (typeof row.edit_url === "string") {
      try {
        const candidate = new URL(row.edit_url);
        const legacy = candidate.hostname === "clips.twitch.tv" && candidate.pathname === `/${row.id}/edit`;
        const current = typeof input.broadcasterLogin === "string" && /^[A-Za-z0-9_]{1,25}$/u.test(input.broadcasterLogin) &&
          candidate.hostname === "www.twitch.tv" && candidate.pathname === `/${input.broadcasterLogin}/clip/${row.id}`;
        if (candidate.protocol === "https:" && (legacy || current) &&
            !candidate.username && !candidate.password && !candidate.port && !candidate.search && !candidate.hash) {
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

/**
 * Creates one explicitly requested clip from an owner-verified archive VOD.
 * The VOD is fetched using the connected user token and ownership is checked
 * before the non-idempotent clip request is sent. Uncertain writes are never
 * retried automatically.
 */
export async function createTwitchVodClip(input: {
  clientId: string;
  accessToken: string;
  broadcasterId: string;
  broadcasterLogin: string;
  vodClip: TwitchVodClipInput;
  beforeRead?:()=>Promise<void>;
  beforeWrite?:()=>Promise<void>;
}): Promise<TwitchCreatedClip & { vodId: string; vodOffset: number }> {
  const vodClip = normalizeTwitchVodClipInput(input.vodClip);
  if (!input.clientId || !/^[A-Za-z0-9_.-]{1,2048}$/u.test(input.accessToken) || !/^\d{1,32}$/u.test(input.broadcasterId) ||
      !/^[A-Za-z0-9_]{1,25}$/u.test(input.broadcasterLogin) || !vodClip) {
    throw new Error("TWITCH_VOD_CLIP_INVALID_REQUEST");
  }
  const headers = { "Client-Id": input.clientId, Authorization: `Bearer ${input.accessToken}` };
  const videoUrl = new URL(`${HELIX}/videos`);
  videoUrl.searchParams.set("id", vodClip.vodId);
  await input.beforeRead?.();
  let videoResponse: Response;
  try {
    videoResponse = await fetch(videoUrl, { headers, redirect: "manual", signal: AbortSignal.timeout(4_000) });
  } catch {
    throw new Error("TWITCH_VOD_CLIP_UNAVAILABLE");
  }
  if (!videoResponse.ok) throw safeVodClipError(videoResponse);
  let videoDuration: number;
  try {
    const body = await videoResponse.json() as { data?: unknown };
    if (!Array.isArray(body.data) || body.data.length !== 1) throw new Error("invalid");
    const video = body.data[0] as Record<string, unknown> | null;
    if (!video || video.id !== vodClip.vodId || video.user_id !== input.broadcasterId || video.type !== "archive") {
      throw new Error("not_owned_archive");
    }
    const parsedDuration = parseTwitchVideoDurationSeconds(video.duration);
    if (parsedDuration === null) throw new Error("invalid_duration");
    videoDuration = parsedDuration;
  } catch (cause) {
    if (cause instanceof Error && cause.message === "not_owned_archive") throw new Error("TWITCH_VOD_CLIP_NOT_AVAILABLE");
    throw new Error("TWITCH_VOD_CLIP_INVALID_RESPONSE");
  }
  if (vodClip.vodOffset > videoDuration || vodClip.vodOffset < vodClip.duration) throw new Error("TWITCH_VOD_CLIP_INVALID_REQUEST");

  const createUrl = new URL(`${HELIX}/videos/clips`);
  createUrl.searchParams.set("broadcaster_id", input.broadcasterId);
  createUrl.searchParams.set("editor_id", input.broadcasterId);
  createUrl.searchParams.set("vod_id", vodClip.vodId);
  createUrl.searchParams.set("vod_offset", String(vodClip.vodOffset));
  createUrl.searchParams.set("duration", String(vodClip.duration));
  createUrl.searchParams.set("title", vodClip.title);
  await input.beforeWrite?.();
  let response: Response;
  try {
    response = await fetch(createUrl, { method: "POST", headers, redirect: "manual", signal: AbortSignal.timeout(4_000) });
  } catch {
    throw new Error("TWITCH_VOD_CLIP_RESULT_UNCONFIRMED");
  }
  if (response.status !== 202) throw safeVodClipError(response);
  try {
    const body = await response.json() as { data?: unknown };
    if (!Array.isArray(body.data) || body.data.length !== 1) throw new Error("invalid");
    const row = body.data[0] as Record<string, unknown>;
    if (!row || (row.broadcaster_id!==undefined&&row.broadcaster_id!==input.broadcasterId) || (row.editor_id!==undefined&&row.editor_id!==input.broadcasterId) || (row.vod_id!==undefined&&row.vod_id!==vodClip.vodId) || typeof row.id !== "string" || !/^[A-Za-z0-9_-]{1,120}$/u.test(row.id)) throw new Error("invalid");
    let editUrl: string | null = null;
    const publicUrl = `https://www.twitch.tv/${encodeURIComponent(input.broadcasterLogin)}/clip/${encodeURIComponent(row.id)}`;
    if (typeof row.edit_url === "string") {
      try {
        const candidate = new URL(row.edit_url);
        if (candidate.protocol === "https:" && candidate.hostname === "www.twitch.tv" &&
            candidate.pathname === `/${input.broadcasterLogin}/clip/${row.id}` &&
            !candidate.username && !candidate.password && !candidate.port && !candidate.search && !candidate.hash) editUrl = candidate.href;
      } catch { /* The public Twitch URL remains safe. */ }
    }
    return { id: row.id, url: publicUrl, editUrl, duration: vodClip.duration, vodId: vodClip.vodId, vodOffset: vodClip.vodOffset };
  } catch {
    throw new Error("TWITCH_VOD_CLIP_RESULT_UNCONFIRMED");
  }
}

function safeVodClipError(response: Response): Error {
  if (response.status === 401) return new Error("TWITCH_VOD_CLIP_AUTHORIZATION_FAILED");
  if (response.status === 403 || response.status === 404) return new Error("TWITCH_VOD_CLIP_NOT_AVAILABLE");
  if (response.status === 429) return new Error("TWITCH_VOD_CLIP_RATE_LIMITED");
  if (response.status === 400) return new Error("TWITCH_VOD_CLIP_REQUEST_REJECTED");
  if ((response.status >= 300 && response.status < 400) || response.status >= 500) return new Error("TWITCH_VOD_CLIP_RESULT_UNCONFIRMED");
  return new Error("TWITCH_VOD_CLIP_UNAVAILABLE");
}
