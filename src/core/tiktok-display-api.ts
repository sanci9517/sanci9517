/** Read the official TikTok Display API. No provider HTML, tracking URLs,
 * tokens, account identifiers or private records leave this boundary. */
export type TikTokVideo = { id: string; title: string; publishedAt: string; durationSeconds: number | null; shareUrl: string | null };
export type TikTokVideoPage = { items: TikTokVideo[]; nextCursor: number | null };
const MAX_JSON_BYTES = 131_072;
const VIDEO_ID = /^\d{1,24}$/u;
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const safeText = (value: unknown) => typeof value === 'string' ? [...value.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu,' ').trim()].slice(0,200).join('') : '';
export function safeTikTokShareUrl(value: unknown, id: string): string | null {
  if (typeof value !== 'string' || value.length > 2048) return null;
  try {
    const u = new URL(value);
    if (u.protocol !== 'https:' || !['www.tiktok.com','tiktok.com','m.tiktok.com'].includes(u.hostname) || u.port || u.username || u.password) return null;
    if (!/^\/@[A-Za-z0-9._]{1,24}\/video\/\d{1,24}\/?$/u.test(u.pathname) || u.pathname.split('/')[3] !== id) return null;
    return 'https://www.tiktok.com' + u.pathname.replace(/\/$/u,'');
  } catch { return null; }
}
export function normalizeTikTokCursor(raw: string | null): number | undefined | null {
  if (raw === null) return undefined;
  if (!/^\d{1,16}$/u.test(raw)) return null;
  const cursor = Number(raw);
  return Number.isSafeInteger(cursor) && cursor >= 0 ? cursor : null;
}
export function normalizeTikTokVideoPage(payload: unknown, now = Date.now()): TikTokVideoPage {
  const invalid = () => { throw Error('TIKTOK_VIDEO_LIST_UNAVAILABLE'); };
  if (!record(payload) || !record(payload.error) || payload.error.code !== 'ok' || !record(payload.data)) return invalid();
  const {videos, cursor, has_more: more} = payload.data;
  if (!Array.isArray(videos) || videos.length > 20 || typeof more !== 'boolean') return invalid();
  if (more && (typeof cursor !== 'number' || !Number.isSafeInteger(cursor) || cursor < 0)) return invalid();
  const ids = new Set<string>(); const items: TikTokVideo[] = [];
  for (const raw of videos) {
    if (!record(raw) || typeof raw.id !== 'string' || !VIDEO_ID.test(raw.id) || ids.has(raw.id) ||
      typeof raw.create_time !== 'number' || !Number.isSafeInteger(raw.create_time) || raw.create_time < 0 || raw.create_time * 1000 > now + 60_000) return invalid();
    ids.add(raw.id);
    items.push({ id: raw.id, title: safeText(raw.title) || 'TikTok-videó', publishedAt: new Date(raw.create_time * 1000).toISOString(),
      durationSeconds: typeof raw.duration === 'number' && Number.isSafeInteger(raw.duration) && raw.duration >= 0 && raw.duration <= 86_400 ? raw.duration : null,
      shareUrl: safeTikTokShareUrl(raw.share_url, raw.id) });
  }
  return { items, nextCursor: more ? cursor as number : null };
}
async function readJson(response: Response): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader || Number(response.headers.get('content-length')) > MAX_JSON_BYTES) throw Error('TIKTOK_VIDEO_LIST_UNAVAILABLE');
  const decoder = new TextDecoder(); let text = '', size = 0;
  try { for (;;) { const {value,done} = await reader.read(); if (done) break;
    size += value.byteLength; if (size > MAX_JSON_BYTES) { await reader.cancel(); throw Error('TIKTOK_VIDEO_LIST_UNAVAILABLE'); }
    text += decoder.decode(value,{stream:true});
  } return JSON.parse(text+decoder.decode()); }
  finally { reader.releaseLock(); }
}
export async function fetchTikTokVideoPage(token: string, cursor?: number, fetchImpl: typeof fetch = fetch): Promise<TikTokVideoPage> {
  if (!token || cursor !== undefined && (!Number.isSafeInteger(cursor) || cursor < 0)) throw Error('TIKTOK_VIDEO_LIST_UNAVAILABLE');
  const url = new URL('https://open.tiktokapis.com/v2/video/list/');
  // Minimize fields, no analytics/cover URL or provider HTML required for a native editor embed.
  url.searchParams.set('fields','id,title,create_time,duration,share_url');
  const response = await fetchImpl(url.toString(), {method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10_000),
    headers:{authorization:`Bearer ${token}`,'content-type':'application/json'},body:JSON.stringify({max_count:20,...(cursor===undefined?{}:{cursor})})});
  if (response.status === 429) throw Error('TIKTOK_VIDEO_RATE_LIMITED');
  if (!response.ok) throw Error('TIKTOK_VIDEO_LIST_UNAVAILABLE');
  return normalizeTikTokVideoPage(await readJson(response));
}
