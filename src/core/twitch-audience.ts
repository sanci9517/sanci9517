/** Private, site-admin audience directory. Official contracts:
 * https://dev.twitch.tv/docs/api/reference/channels#get-channel-followers
 * https://dev.twitch.tv/docs/api/reference/subscriptions#get-broadcaster-subscriptions
 * No public route, unbounded pagination, or arbitrary broadcaster override.
 */
export const TWITCH_AUDIENCE_SCOPES = Object.freeze({
  followers: "moderator:read:followers",
  subscribers: "channel:read:subscriptions"
} as const);
export type TwitchAudienceKind = keyof typeof TWITCH_AUDIENCE_SCOPES;
type Follower = { userId: string; userLogin: string; userName: string; followedAt: string };
type Subscriber = { userId: string; userLogin: string; userName: string; tier: 1 | 2 | 3; isGift: boolean; isFreeTrial?: boolean };
export type TwitchAudiencePage = {
  items: Array<Follower | Subscriber>; total: number | null; points: number | null; nextCursor: string | null;
};
const ID = /^\d{1,32}$/u;
const LOGIN = /^[A-Za-z0-9_]{1,25}$/u;
const CONTROL = /[\u0000-\u001f\u007f]/u;
const PAGE_SIZE = 50;
const MAX_BODY_BYTES = 262_144;
const invalid = () => new Error("TWITCH_AUDIENCE_INVALID_REQUEST");
const malformed = () => new Error("TWITCH_AUDIENCE_INVALID_RESPONSE");
function text(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= limit && !CONTROL.test(value);
}
function id(value: unknown): value is string { return typeof value === "string" && ID.test(value); }
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw malformed();
  return value as Record<string, unknown>;
}
function total(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) throw malformed();
  return value;
}
export function normalizeTwitchAudienceQuery(input: { kind: unknown; query?: unknown; cursor?: unknown }): { kind: TwitchAudienceKind; userId?: string; userIds?: string[]; cursor?: string } | null {
  if (typeof input.kind !== "string" || !Object.hasOwn(TWITCH_AUDIENCE_SCOPES, input.kind)) return null;
  let userIds: string[] | undefined;
  if (input.query !== undefined) {
    if(typeof input.query!=="string"||input.query.length>3299)return null;
    const ids=input.query.split(",");
    if(!ids.every(id)||ids.length>100||new Set(ids).size!==ids.length||input.kind==="followers"&&ids.length!==1)return null;
    userIds=ids;
  }
  if (input.cursor !== undefined && !text(input.cursor, 4096)) return null;
  if (userIds && input.cursor !== undefined) return null;
  return { kind: input.kind as TwitchAudienceKind, ...(userIds?.length===1?{userId:userIds[0]}:userIds?{userIds}:{}), ...(input.cursor !== undefined ? {cursor: input.cursor} : {}) };
}
async function boundedBody(response: Response): Promise<Record<string, unknown>> {
  if (!response.body) throw malformed();
  const length = response.headers.get("content-length");
  if (length && (!/^\d+$/u.test(length) || Number(length) > MAX_BODY_BYTES)) throw malformed();
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", {fatal:true,ignoreBOM:false});
  let size = 0, content = "";
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > MAX_BODY_BYTES) throw malformed();
      content += decoder.decode(chunk.value, {stream:true});
    }
    content += decoder.decode();
    return record(JSON.parse(content));
  } catch { try { await reader.cancel(); } catch {} throw malformed(); }
  finally { reader.releaseLock(); }
}
export async function readTwitchAudience(input: { clientId: string; accessToken: string; broadcasterId: string; beforeProviderRead?:()=>Promise<void>; kind: TwitchAudienceKind; userId?: string; userIds?: string[]; cursor?: string }, fetchImpl = globalThis.fetch): Promise<TwitchAudiencePage> {
  if(input.userIds!==undefined&&(!Array.isArray(input.userIds)||input.userIds.some(value=>!id(value))||input.userId!==undefined))throw invalid();
  const request = normalizeTwitchAudienceQuery({kind:input.kind,query:input.userIds?.join(",")??input.userId,cursor:input.cursor});
  if (!request || !id(input.broadcasterId) || !text(input.clientId,512) || typeof input.accessToken !== "string" || !/^[A-Za-z0-9_.-]{1,2048}$/u.test(input.accessToken)) throw invalid();
  const followers = request.kind === "followers";
  const url = new URL(followers ? "https://api.twitch.tv/helix/channels/followers" : "https://api.twitch.tv/helix/subscriptions");
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  const exact=request.userIds??(request.userId?[request.userId]:null);
  if(exact)for(const userId of exact)url.searchParams.append("user_id",userId);
  else {
    url.searchParams.set("first", String(PAGE_SIZE));
    if (request.cursor) url.searchParams.set("after", request.cursor);
  }
  await input.beforeProviderRead?.();
  let response: Response;
  try {
    response = await fetchImpl(url, {method:"GET",headers:{"Client-Id":input.clientId,Authorization:"Bearer "+input.accessToken},redirect:"manual",signal:AbortSignal.timeout(6000)});
  } catch (cause) {
    throw new Error(cause instanceof Error && (cause.name === "TimeoutError" || cause.name === "AbortError") ? "TWITCH_AUDIENCE_TIMEOUT" : "TWITCH_AUDIENCE_UNAVAILABLE");
  }
  if (response.status !== 200) {
    const code = ({400:"PROVIDER_REJECTED",401:"AUTHORIZATION_FAILED",403:"FORBIDDEN",404:"NOT_FOUND",429:"RATE_LIMITED"} as Record<number,string>)[response.status] || "UNAVAILABLE";
    throw new Error("TWITCH_AUDIENCE_"+code);
  }
  const body = await boundedBody(response);
  if (!Array.isArray(body.data) || body.data.length > (exact ? exact.length : PAGE_SIZE)) throw malformed();
  const seen = new Set<string>();
  const items = body.data.map((value): Follower | Subscriber => {
    const row = record(value);
    if (!id(row.user_id) || (exact && !exact.includes(row.user_id)) || seen.has(row.user_id) || typeof row.user_login !== "string" || !LOGIN.test(row.user_login) || !text(row.user_name,128)) throw malformed();
    seen.add(row.user_id);
    const base = {userId:row.user_id,userLogin:row.user_login,userName:row.user_name};
    if (followers) {
      if (!text(row.followed_at,64) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/u.test(row.followed_at) || !Number.isFinite(Date.parse(row.followed_at))) throw malformed();
      return {...base,followedAt:new Date(row.followed_at).toISOString()};
    }
    if (row.broadcaster_id !== input.broadcasterId || typeof row.is_gift !== "boolean" || !["1000","2000","3000"].includes(String(row.tier)) || typeof row.tier !== "string") throw malformed();
    // Gifter identity and plan names are not required for this view; do not project them.
    // Twitch added is_free_trial on 2026-12-11. A missing legacy field
    // remains unknown; false does not mean a subscriber personally paid.
    if(Object.hasOwn(row,"is_free_trial")&&typeof row.is_free_trial!=="boolean")throw malformed();
    return {...base,tier:Number(row.tier)/1000 as 1|2|3,isGift:row.is_gift,...(typeof row.is_free_trial==="boolean"?{isFreeTrial:row.is_free_trial}:{})};
  });
  const count = exact && !followers ? null : total(body.total);
  const points = followers || exact ? null : total(body.points);
  const page = body.pagination === undefined && exact ? {} : record(body.pagination);
  const nextCursor = page.cursor === undefined || page.cursor === "" ? null : page.cursor;
  if (nextCursor !== null && (!text(nextCursor,4096) || nextCursor === request.cursor || exact)) throw malformed();
  // Twitch can silently return total only if follower access is missing. On an
  // initial full-list request distinguish that response from an actual empty list.
  if (followers && !exact && !request.cursor && count && !items.length && !nextCursor) throw new Error("TWITCH_AUDIENCE_FORBIDDEN");
  return {items:exact?exact.flatMap(id=>items.filter(item=>item.userId===id)):items,total:count,points,nextCursor};
}
