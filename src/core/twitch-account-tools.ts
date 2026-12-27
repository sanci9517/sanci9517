// Site-owned Twitch account helpers. The caller must enforce site-admin access,
// current granted scopes, same-origin writes, explicit confirmation and audit.
// This layer never retries mutations or forwards provider response metadata.
import { normalizeTwitchVideoDeletionTarget,readTwitchVideoDeletionTarget,type TwitchVideoDeletionTarget } from "./twitch-content-library.ts";
import { normalizeTwitchShoutoutLogin, readTwitchShoutoutTarget, readTwitchSharedChatSession, twitchChatTimestamp } from "./twitch-chat-actions.ts";

const HELIX = "https://api.twitch.tv/helix";
const USER_ID = /^\d{1,32}$/u;
const CLIP_ID = /^[A-Za-z0-9_-]{1,120}$/u;
const LOGIN = /^[A-Za-z0-9_]{1,25}$/u;
const CONTROL = /[\u0000-\u001f\u007f]/u;
const PAGE_SIZE = 50;
const COLORS = new Set(["blue", "blue_violet", "cadet_blue", "chocolate", "coral", "dodger_blue", "firebrick", "golden_rod", "green", "hot_pink", "orange_red", "red", "sea_green", "spring_green", "yellow_green"]);

export const TWITCH_ACCOUNT_READ_SCOPES = {
  markers: ["user:read:broadcast", "channel:manage:broadcast"],
  "clip-download": ["channel:manage:clips", "editor:manage:clips"],
  "clip-download-batch": ["channel:manage:clips", "editor:manage:clips"],
  "blocked-users": ["user:read:blocked_users", "user:manage:blocked_users"]
} as const;
export const TWITCH_ACCOUNT_WRITE_SCOPES = {
  "block-user": "user:manage:blocked_users",
  "unblock-user": "user:manage:blocked_users",
  "chat-color": "user:manage:chat_color",
  "update-description": "user:edit",
  "delete-video": "channel:manage:videos",
  "start-raid": "channel:manage:raids",
  "cancel-raid": "channel:manage:raids"
} as const;

export type TwitchAccountReadKind = keyof typeof TWITCH_ACCOUNT_READ_SCOPES;
export type TwitchAccountAction =
  | { action: "block-user" | "unblock-user"; userId: string }
  | { action: "chat-color"; color: string }
  | { action: "update-description"; description: string }
  | { action: "delete-video"; videoId: string }
  | { action: "start-raid"; targetBroadcasterId: string }
  | { action: "cancel-raid" };
export type TwitchAccountPage = { items: Array<Record<string, unknown>>; nextCursor: string | null };
type Context = { clientId: string; accessToken: string; broadcasterId: string; beforeProviderRead?:()=>Promise<void>; beforeProviderWrite?:()=>Promise<void> };
type Method = "GET" | "PUT" | "POST" | "DELETE";

function record(value: unknown): Record<string, unknown> | null { return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null; }
function id(value: unknown): value is string { return typeof value === "string" && USER_ID.test(value); }
function string(value: unknown, max: number, min = 0): value is string {
  return typeof value === "string" && value.length >= min && value.length <= max && !CONTROL.test(value);
}
function stamp(value: unknown): value is string { return string(value, 80, 1) && Number.isFinite(Date.parse(value)); }
function invalid(): never { throw new Error("TWITCH_ACCOUNT_TOOLS_INVALID_REQUEST"); }
function malformed(write = false): never { throw new Error(write ? "TWITCH_ACCOUNT_TOOLS_RESULT_UNCONFIRMED" : "TWITCH_ACCOUNT_TOOLS_INVALID_RESPONSE"); }
function keys(value: Record<string, unknown>, ...allowed: string[]) { return Object.keys(value).every(key => allowed.includes(key)); }

export function normalizeTwitchAccountAction(value: unknown): TwitchAccountAction | null {
  const row = record(value);
  if (!row) return null;
  switch (row.action) {
    case "block-user": case "unblock-user":
      return keys(row, "action", "userId") && id(row.userId) ? { action: row.action, userId: row.userId } : null;
    case "chat-color":
      return keys(row, "action", "color") && typeof row.color === "string" && (COLORS.has(row.color) || /^#[0-9a-f]{6}$/iu.test(row.color)) ? { action: row.action, color: row.color } : null;
    case "update-description": {
      if (!keys(row, "action", "description") || typeof row.description !== "string" || row.description.length > 1200 || CONTROL.test(row.description)) return null;
      const description = row.description.normalize("NFC");
      // Twitch escapes angle brackets before checking its 300-char limit.
      if ([...description.replace(/</g, "&lt;").replace(/>/g, "&gt;")].length > 300) return null;
      return { action: row.action, description };
    }
    case "delete-video":
      return keys(row, "action", "videoId") && id(row.videoId) ? { action: row.action, videoId: row.videoId } : null;
    case "start-raid":
      return keys(row, "action", "targetBroadcasterId") && id(row.targetBroadcasterId) ? { action: row.action, targetBroadcasterId: row.targetBroadcasterId } : null;
    case "cancel-raid":
      return keys(row, "action") ? { action: row.action } : null;
    default: return null;
  }
}

function validateContext(input: Context) {
  if (!string(input.clientId, 512, 1) || typeof input.accessToken !== "string" || !/^[A-Za-z0-9_.-]{1,2048}$/u.test(input.accessToken) || !id(input.broadcasterId)) invalid();
}
function cursor(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (!string(value, 4096, 1)) invalid();
  return value;
}
function next(body: Record<string, unknown>): string | null {
  if (body.pagination === undefined) return null;
  const page = record(body.pagination);
  if (!page) malformed();
  if (page.cursor === undefined || page.cursor === "") return null;
  if (!string(page.cursor, 4096, 1)) malformed();
  return page.cursor;
}
function safeError(status: number, method: Method): Error {
  if (status === 401) return new Error("TWITCH_ACCOUNT_TOOLS_AUTHORIZATION_FAILED");
  if (status === 403) return new Error("TWITCH_ACCOUNT_TOOLS_FORBIDDEN");
  if (status === 404) return new Error("TWITCH_ACCOUNT_TOOLS_NOT_FOUND");
  if (status === 409) return new Error("TWITCH_ACCOUNT_TOOLS_CONFLICT");
  if (status === 429) return new Error("TWITCH_ACCOUNT_TOOLS_RATE_LIMITED");
  if (status === 400 || status === 422) return new Error("TWITCH_ACCOUNT_TOOLS_PROVIDER_REJECTED");
  return new Error(method === "GET" ? "TWITCH_ACCOUNT_TOOLS_UNAVAILABLE" : "TWITCH_ACCOUNT_TOOLS_RESULT_UNCONFIRMED");
}
async function request(input: Context, path: string, method: Method, query: Record<string, string | string[]>, expected: number): Promise<Response> {
  const url = new URL(`${HELIX}/${path}`);
  for (const [key, value] of Object.entries(query)) {
    if (Array.isArray(value)) for (const item of value) url.searchParams.append(key, item);
    else url.searchParams.set(key, value);
  }
  if(method==="GET")await input.beforeProviderRead?.();
  else await input.beforeProviderWrite?.();
  let response: Response;
  try { response = await fetch(url, { method, headers: { "Client-Id": input.clientId, Authorization: `Bearer ${input.accessToken}` }, redirect: "manual", signal: AbortSignal.timeout(4_000) }); }
  catch { throw new Error(method === "GET" ? "TWITCH_ACCOUNT_TOOLS_UNAVAILABLE" : "TWITCH_ACCOUNT_TOOLS_RESULT_UNCONFIRMED"); }
  if (response.status !== expected) throw safeError(response.status, method);
  return response;
}
async function bodyData(response: Response, max: number, write = false): Promise<{body: Record<string, unknown>; rows: unknown[]}> {
  let body: Record<string, unknown> | null;
  try { body = record(await response.json()); } catch { malformed(write); }
  if (!body || !Array.isArray(body.data) || body.data.length > max) malformed(write);
  return { body, rows: body.data };
}
async function requireOwnVideo(input: Context, videoId: string, archiveOnly = false) {
  // The documented Get Videos filters are mutually exclusive. Query by ID,
  // then prove the returned row is owned by this connection's broadcaster.
  const response = await request(input, "videos", "GET", { id: videoId }, 200);
  const { rows } = await bodyData(response, 1);
  const video = record(rows[0]);
  if (!video || video.id !== videoId || video.user_id !== input.broadcasterId || (archiveOnly && video.type !== "archive")) {
    throw new Error("TWITCH_ACCOUNT_TOOLS_FORBIDDEN");
  }
}
function downloadUrl(value: unknown): string | null {
  if (value === null) return null;
  if (!string(value, 4096, 1)) malformed();
  try {
    const url = new URL(value);
    // Temporary provider-signed URLs, never fetched by the Worker. Only the
    // documented Twitch clips CDN and legacy Twitch clips host are accepted.
    if (url.protocol === "https:" && !url.username && !url.password && !url.port && !url.hash &&
        (url.hostname === "production.assets.clips.twitchcdn.net" || url.hostname === "clips-media-assets2.twitch.tv")) return url.href;
  } catch { /* Fail closed on invalid URL. */ }
  return malformed();
}

/** Exact clip ID batch, limited to Twitch's documented 10 IDs. */
export function normalizeTwitchClipDownloadIds(kind: unknown, query: unknown): string[] | null {
  if (typeof query !== "string" || query.length > 1209) return null;
  const ids = kind === "clip-download-batch" ? query.split(",") : [query];
  return ids.length >= 1 && ids.length <= 10 && ids.every(id => CLIP_ID.test(id)) && new Set(ids).size === ids.length ? ids : null;
}

export async function readTwitchAccountTools(input: Context & { kind: unknown; query?: unknown; cursor?: unknown }): Promise<TwitchAccountPage> {
  validateContext(input);
  const after = cursor(input.cursor);
  const query = input.query === undefined || input.query === null || input.query === "" ? null : input.query;
  const page = { first: String(PAGE_SIZE), ...(after ? { after } : {}) };
  if (input.kind === "blocked-users") {
    if (query !== null) invalid();
    const { body, rows } = await bodyData(await request(input, "users/blocks", "GET", { broadcaster_id: input.broadcasterId, ...page }, 200), PAGE_SIZE);
    const items = rows.map(raw => {
      const row = record(raw);
      if (!row || !id(row.user_id) || typeof row.user_login !== "string" || !LOGIN.test(row.user_login) || !string(row.display_name, 100, 1)) malformed();
      return { id: row.user_id, login: row.user_login, name: row.display_name };
    });
    const nextCursor=next(body);
    if(nextCursor!==null&&nextCursor===after)malformed();
    return { items, nextCursor };
  }
  if (input.kind === "clip-download" || input.kind === "clip-download-batch") {
    const ids = normalizeTwitchClipDownloadIds(input.kind, query);
    if (after || !ids) invalid();
    // The download response contains clip IDs/temporary URLs, not their
    // broadcaster. Look up only the explicit bounded IDs and prove ownership
    // before ever asking Twitch to mint download links. Missing/foreign clips
    // remain indistinguishable and are omitted. Never fetch signed URLs.
    const {rows:ownershipRows}=await bodyData(await request(input,"clips","GET",{id:ids},200),ids.length);
    const seen=new Set<string>(),owned=new Set<string>();
    for(const value of ownershipRows){
      const row=record(value);
      if(!row||typeof row.id!=="string"||!ids.includes(row.id)||seen.has(row.id)||!id(row.broadcaster_id))malformed();
      seen.add(row.id);
      if(row.broadcaster_id===input.broadcasterId)owned.add(row.id);
    }
    const ownedIds=ids.filter(id=>owned.has(id));
    if(!ownedIds.length)return {items:[],nextCursor:null};
    const { rows } = await bodyData(await request(input, "clips/downloads", "GET", { broadcaster_id: input.broadcasterId, editor_id: input.broadcasterId, clip_id: ownedIds }, 200), ownedIds.length);
    const found = new Map<string, Record<string, unknown>>();
    for (const value of rows) {
      const row = record(value);
      if (!row || typeof row.clip_id !== "string" || !owned.has(row.clip_id) || found.has(row.clip_id)) malformed();
      found.set(row.clip_id, { clipId: row.clip_id, landscapeDownloadUrl: downloadUrl(row.landscape_download_url), portraitDownloadUrl: downloadUrl(row.portrait_download_url) });
    }
    return { items: ids.flatMap(id => found.has(id) ? [found.get(id)!] : []), nextCursor: null };
  }
  if (input.kind === "markers") {
    if (query !== null && !id(query)) invalid();
    if (query !== null) await requireOwnVideo(input, query);
    const filter: Record<string, string> = query === null ? { user_id: input.broadcasterId } : { video_id: query };
    const { body, rows } = await bodyData(await request(input, "streams/markers", "GET", { ...filter, ...page }, 200), PAGE_SIZE);
    const items: Array<Record<string, unknown>> = [];
    const seen = new Set<string>();
    let pageVideoId: string | null = null;
    for (const raw of rows) {
      const user = record(raw);
      if (!user || !id(user.user_id) || !Array.isArray(user.videos) || user.videos.length !== 1) malformed();
      const video = record(user.videos[0]);
      if (!video || !id(video.video_id) || (query !== null && video.video_id !== query) || (pageVideoId !== null && pageVideoId !== video.video_id) || !Array.isArray(video.markers)) malformed();
      pageVideoId = video.video_id;
      for (const item of video.markers) {
        const mark = record(item);
        if (!mark || typeof mark.id !== "string" || !/^[A-Za-z0-9_-]{1,120}$/u.test(mark.id) || !stamp(mark.created_at) || !string(mark.description, 512) || typeof mark.position_seconds !== "number" || !Number.isSafeInteger(mark.position_seconds) || mark.position_seconds < 0 || items.length >= 1000 || seen.has(mark.id)) malformed();
        seen.add(mark.id);
        items.push({ id: mark.id, videoId: video.video_id, positionSeconds: mark.position_seconds, description: mark.description, createdAt: mark.created_at });
      }
    }
    const nextCursor = next(body);
    if (nextCursor !== null && nextCursor === after) malformed();
    // Marker user_id is the marker author/editor, not reliable VOD owner
    // proof. An implicit latest-video lookup must prove the returned video
    // belongs to this broadcaster before releasing marker descriptions.
    if(query===null&&pageVideoId!==null)await requireOwnVideo(input,pageVideoId,true);
    return { items: items.sort((a,b) => Number(a.positionSeconds)-Number(b.positionSeconds)), nextCursor };
  }
  return invalid();
}

async function boundedExactAccountResponse(res:Response,write=false):Promise<Record<string,unknown>>{
 const limit=16*1024,declared=res.headers.get("content-length");
 if(declared!==null&&(!/^\d{1,8}$/u.test(declared)||Number(declared)>limit)){void res.body?.cancel().catch(()=>undefined);malformed(write);}
 if(!res.body)malformed(write);
 const reader=res.body.getReader(),bytes=new Uint8Array(limit);let used=0,raw:unknown;
 try{for(;;){const {done,value}=await reader.read();if(done)break;if(used+value.byteLength>limit){void reader.cancel().catch(()=>undefined);malformed(write);}bytes.set(value,used);used+=value.byteLength;}raw=JSON.parse(new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(bytes.subarray(0,used)));}catch{malformed(write);}finally{reader.releaseLock();}
 const body=record(raw);if(!body)malformed(write);return body;
}

/** Exact target filter added by Twitch Get User Block List. No list scan,
 * no personal relationship inference from an unfiltered/partial page. */
export async function readTwitchAccountBlockState(input:Context&{targetUserId:string}):Promise<boolean>{
 validateContext(input);
 if(!/^[1-9][0-9]{0,31}$/u.test(input.targetUserId)||input.targetUserId===input.broadcasterId)invalid();
 const res=await request(input,"users/blocks","GET",{broadcaster_id:input.broadcasterId,user_id:input.targetUserId},200);
 const body=await boundedExactAccountResponse(res),pagination=record(body.pagination);
 if(!body||!pagination||Object.keys(pagination).length||!Array.isArray(body.data)||body.data.length>1)malformed();
 if(!body.data.length)return false;
 const row=record(body.data[0]);
 if(!row||row.user_id!==input.targetUserId||typeof row.user_login!=="string"||!LOGIN.test(row.user_login)||!string(row.display_name,100,1))malformed();
 return true;
}

/** Explicit single VOD deletion. Fresh exact own snapshot, one audited
 * provider write at its normal boundary, then exact absence readback. */
export async function executeTwitchConfirmedVideoDeletion(input:Context&{expected:TwitchVideoDeletionTarget}):Promise<{ok:true;videoId:string}>{
 validateContext(input);
 const expected=normalizeTwitchVideoDeletionTarget(input.expected);if(!expected)invalid();
 const current=await readTwitchVideoDeletionTarget({...input,id:expected.id});
 if(!current||JSON.stringify(current)!==JSON.stringify(expected))throw Error("TWITCH_VOD_DELETE_PRECONDITION_FAILED");
 const body=await boundedExactAccountResponse(await request(input,"videos","DELETE",{id:expected.id},200),true),rows=body.data;
 if(!Array.isArray(rows)||rows.length!==1||rows[0]!==expected.id)malformed(true);
 try{if(await readTwitchVideoDeletionTarget({...input,id:expected.id})!==null)malformed(true);}catch{malformed(true);}
 return {ok:true,videoId:expected.id};
}

export async function executeTwitchAccountAction(input: Context & { action: unknown }): Promise<{ok: true; [key: string]: unknown}> {
  validateContext(input);
  const action = normalizeTwitchAccountAction(input.action);
  if (!action) invalid();
  switch (action.action) {
    case "block-user": case "unblock-user":
      if (action.userId === input.broadcasterId) invalid();
      await request(input, "users/blocks", action.action === "block-user" ? "PUT" : "DELETE", { target_user_id: action.userId }, 204);
      return { ok: true };
    case "chat-color":
      await request(input, "chat/color", "PUT", { user_id: input.broadcasterId, color: action.color }, 204);
      return { ok: true };
    case "update-description": {
      const { rows } = await bodyData(await request(input, "users", "PUT", { description: action.description }, 200), 1, true);
      const row = record(rows[0]);
      if (!row || row.id !== input.broadcasterId || !string(row.description, 1200)) malformed(true);
      return { ok: true, description: row.description };
    }
    case "delete-video": {
      await requireOwnVideo(input, action.videoId, true);
      const { rows } = await bodyData(await request(input, "videos", "DELETE", { id: action.videoId }, 200), 1, true);
      if (rows.length !== 1 || rows[0] !== action.videoId) malformed(true);
      return { ok: true, videoId: action.videoId };
    }
    case "start-raid": {
      if (action.targetBroadcasterId === input.broadcasterId) invalid();
      const { rows } = await bodyData(await request(input, "raids", "POST", { from_broadcaster_id: input.broadcasterId, to_broadcaster_id: action.targetBroadcasterId }, 200), 1, true);
      const row = record(rows[0]);
      if (!row || !stamp(row.created_at)) malformed(true);
      // Starting a raid only requests it. A raid is not complete until the
      // Twitch UX confirms it or the countdown expires (EventSub confirms).
      return { ok: true, status: "pending", createdAt: row.created_at };
    }
    case "cancel-raid":
      await request(input, "raids", "DELETE", { broadcaster_id: input.broadcasterId }, 204);
      return { ok: true, status: "canceled" };
  }
}

// A distinct secondary-tenant route admits only manually confirmed own
// raids. Twitch provides no raid-status GET or target-specific cancel token.
// Cancel therefore means *any currently pending raid on this own channel*;
// it cannot be represented as canceling a previously observed target.
export const TWITCH_RAID_SCOPE = "channel:manage:raids";
export const TWITCH_RAID_CANCEL_CONFIRMATION = "RAID TÖRLÉSE";
export type TwitchConfirmedRaidAction =
  | {action:"start-raid";targetLogin:string;targetBroadcasterId:string}
  | {action:"cancel-raid";confirmation:typeof TWITCH_RAID_CANCEL_CONFIRMATION};
export function normalizeTwitchConfirmedRaidAction(value:unknown):TwitchConfirmedRaidAction|null{
  const row=record(value);if(!row)return null;
  if(row.action==="start-raid"){
    const login=normalizeTwitchShoutoutLogin(row.targetLogin);
    return Object.keys(row).length===3&&login&&id(row.targetBroadcasterId)?{action:row.action,targetLogin:login,targetBroadcasterId:row.targetBroadcasterId}:null;
  }
  return row.action==="cancel-raid"&&Object.keys(row).length===2&&row.confirmation===TWITCH_RAID_CANCEL_CONFIRMATION?{action:row.action,confirmation:TWITCH_RAID_CANCEL_CONFIRMATION}:null;
}
export async function executeTwitchConfirmedRaid(input:Context&{action:unknown}):Promise<{ok:true;status:"pending";createdAt:string}|{ok:true;status:"canceled"}>{
  validateContext(input);
  const action=normalizeTwitchConfirmedRaidAction(input.action);
  if(!action)invalid();
  if(action.action==="cancel-raid"){
    // The provider independently checks whether the own-channel pending
    // raid still exists. Do not query or invent another raid's target or ID.
    await executeTwitchAccountAction({...input,action:{action:"cancel-raid"}});
    return {ok:true,status:"canceled"};
  }
  if(action.targetBroadcasterId===input.broadcasterId)invalid();
  const current=await readTwitchShoutoutTarget({...input,targetLogin:action.targetLogin});
  if(!current||current.id!==action.targetBroadcasterId)throw Error("TWITCH_RAID_PRECONDITION_FAILED");
  // Shared Chat behavior and cross-channel effects are not guaranteed by
  // the raid contract. Refuse an active session before a new raid request.
  if(await readTwitchSharedChatSession(input))throw Error("TWITCH_RAID_PRECONDITION_FAILED");
  const result=await executeTwitchAccountAction({...input,action:{action:"start-raid",targetBroadcasterId:current.id}});
  if(result.status!=="pending"||!twitchChatTimestamp(result.createdAt))malformed(true);
  return {ok:true,status:"pending",createdAt:result.createdAt};
}

const MAX_CALENDAR_BYTES = 524_288;
const CALENDAR_PROPERTIES: Record<string, ReadonlySet<string>> = {
  VCALENDAR: new Set(["VERSION", "CALSCALE", "NAME", "X-WR-CALNAME", "X-WR-TIMEZONE"]),
  VEVENT: new Set(["UID", "DTSTAMP", "DTSTART", "DTEND", "DURATION", "SUMMARY", "DESCRIPTION", "CATEGORIES", "STATUS", "RRULE", "RDATE", "EXDATE", "RECURRENCE-ID", "SEQUENCE", "CREATED", "LAST-MODIFIED", "TRANSP"]),
  VTIMEZONE: new Set(["TZID"]),
  STANDARD: new Set(["DTSTART", "TZOFFSETFROM", "TZOFFSETTO", "TZNAME", "RRULE", "RDATE"]),
  DAYLIGHT: new Set(["DTSTART", "TZOFFSETFROM", "TZOFFSETTO", "TZNAME", "RRULE", "RDATE"])
};
const CALENDAR_CHILDREN: Record<string, ReadonlySet<string>> = {
  VCALENDAR: new Set(["VEVENT", "VTIMEZONE"]),
  VTIMEZONE: new Set(["STANDARD", "DAYLIGHT"])
};
const CALENDAR_DATE_PROPERTIES = new Set(["DTSTAMP", "DTSTART", "DTEND", "RDATE", "EXDATE", "RECURRENCE-ID", "CREATED", "LAST-MODIFIED"]);
const CALENDAR_TEXT_PROPERTIES = new Set(["SUMMARY", "DESCRIPTION", "CATEGORIES", "TZNAME", "NAME", "X-WR-CALNAME"]);
const encoder = new TextEncoder();

async function calendarBody(response: Response): Promise<string> {
  const size = response.headers.get("content-length");
  if (size !== null && (!/^\d+$/u.test(size) || Number(size) > MAX_CALENDAR_BYTES)) malformed();
  if (!response.body) malformed();
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false });
  let bytes = 0, content = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_CALENDAR_BYTES) malformed();
      content += decoder.decode(value, { stream: true });
    }
    return content + decoder.decode();
  } catch {
    // A stream with invalid UTF-8 or over-limit content is never exported.
    try { await reader.cancel(); } catch { /* No retry. */ }
    return malformed();
  } finally {
    reader.releaseLock();
  }
}

function calendarDate(value: string) {
  return /^\d{8}(?:T\d{6}Z?)?$/u.test(value);
}
function calendarProperty(name: string, params: string, value: string): string | null {
  // Permit only bounded ordinary calendar parameters. Discard external URI
  // parameters (ALTREP, DIR, etc.) and encoded HTML, never invite or alarm data.
  if (params) {
    const valid = CALENDAR_DATE_PROPERTIES.has(name)
      ? /^(?:;TZID=(?:[A-Za-z0-9_./+\-]+|"[A-Za-z0-9_./+\-]+")|;VALUE=(?:DATE|DATE-TIME))(?:;TZID=(?:[A-Za-z0-9_./+\-]+|"[A-Za-z0-9_./+\-]+")|;VALUE=(?:DATE|DATE-TIME))?$/iu.test(params)
      : CALENDAR_TEXT_PROPERTIES.has(name) && /^;LANGUAGE=[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/iu.test(params);
    if (!valid) return null;
  }
  if (CALENDAR_DATE_PROPERTIES.has(name)) {
    if (!value.split(",").every(calendarDate)) malformed();
  } else if (name === "VERSION" && value !== "2.0") malformed();
  else if (name === "CALSCALE" && value.toUpperCase() !== "GREGORIAN") malformed();
  else if (name === "UID" && !value.length) malformed();
  else if (name === "RRULE" && !/^FREQ=(?:WEEKLY|YEARLY|DAILY|MONTHLY)(?:;[A-Z]+=[A-Z0-9,+\-]+)*$/iu.test(value)) malformed();
  else if (name === "SEQUENCE" && !/^\d{1,10}$/u.test(value)) malformed();
  else if (name === "STATUS" && !/^(?:CONFIRMED|TENTATIVE|CANCELLED)$/iu.test(value)) malformed();
  else if (name === "TRANSP" && !/^(?:OPAQUE|TRANSPARENT)$/iu.test(value)) malformed();
  else if (name === "DURATION" && !/^P(?:\d{1,6}W|(?:\d{1,6}D)?(?:T(?:\d{1,6}H)?(?:\d{1,6}M)?(?:\d{1,6}S)?)?)$/iu.test(value)) malformed();
  else if (name.startsWith("TZOFFSET") && !/^[+-]\d{4}(?:\d{2})?$/u.test(value)) malformed();
  else if ((name === "TZID" || name === "X-WR-TIMEZONE") && !/^[A-Za-z0-9_./+\-]{1,128}$/u.test(value)) malformed();
  // Text may legitimately include escapes and punctuation. Calendar assembly
  // normalizes line endings/folds; no actual LF/CR or HTML rendering is used.
  return `${name}${params}:${value}`;
}

function foldCalendarLine(line: string): string {
  let result = "", bytes = 0;
  for (const point of line) {
    const size = encoder.encode(point).byteLength;
    if (bytes + size > 75) { result += "\r\n "; bytes = 1; }
    result += point;
    bytes += size;
  }
  return result + "\r\n";
}

/** Fetch Twitch's public owner-bound iCalendar, preserving timing/recurrence
 * while stripping external attachments, attendees, alarms, URLs, METHOD and
 * arbitrary components. Return for a user-initiated download, not inline HTML.
 * This documented endpoint takes no Authorization or Client-Id header.
 */
export async function readTwitchChannelICalendar(input: { broadcasterId: unknown; beforeProviderRead?:()=>Promise<void> }): Promise<{ filename: string; calendar: string }> {
  if (!id(input.broadcasterId)) invalid();
  const broadcasterId = input.broadcasterId;
  const url = new URL(`${HELIX}/schedule/icalendar`);
  url.searchParams.set("broadcaster_id", broadcasterId);
  await input.beforeProviderRead?.();
  let response: Response;
  try {
    response = await fetch(url, { method: "GET", headers: { Accept: "text/calendar" }, redirect: "manual", signal: AbortSignal.timeout(4_000) });
  } catch { throw new Error("TWITCH_ACCOUNT_TOOLS_UNAVAILABLE"); }
  if (response.status !== 200) throw safeError(response.status, "GET");
  const content = await calendarBody(response);
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]|\r(?!\n)/u.test(content)) malformed();
  const lines = content.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "").split("\n");
  if (lines.at(-1) === "") lines.pop();
  if (lines.length < 3 || lines[0].toUpperCase() !== "BEGIN:VCALENDAR" || lines.at(-1)?.toUpperCase() !== "END:VCALENDAR") malformed();
  const stack: Array<{name: string; keep: boolean; properties: Set<string>}> = [];
  const output: string[] = [];
  let events = 0;
  for (const line of lines) {
    if (!line || line.length > 4096 || /\t/u.test(line)) malformed();
    const component = /^(BEGIN|END):([A-Z0-9-]{1,64})$/iu.exec(line);
    if (component) {
      const componentName = component[2].toUpperCase();
      const parent = stack.at(-1);
      if (component[1].toUpperCase() === "BEGIN") {
        if (stack.length > 8 || (!parent && output.length) || (parent && componentName === "VCALENDAR")) malformed();
        const keep = parent ? parent.keep && Boolean(CALENDAR_CHILDREN[parent.name]?.has(componentName)) : componentName === "VCALENDAR";
        stack.push({ name: componentName, keep, properties: new Set() });
        if (keep) {
          output.push(`BEGIN:${componentName}`);
          if (componentName === "VCALENDAR") output.push("PRODID:-//SANCI9517//Twitch Schedule//HU");
          if (componentName === "VEVENT" && ++events > 500) malformed();
        }
      } else {
        const scope = stack.pop();
        if (!scope || scope.name !== componentName) malformed();
        if (scope.keep) {
          if (scope.name === "VCALENDAR" && !scope.properties.has("VERSION")) malformed();
          if (scope.name === "VEVENT" && (!scope.properties.has("UID") || !scope.properties.has("DTSTAMP") || !scope.properties.has("DTSTART") || !(scope.properties.has("DTEND") || scope.properties.has("DURATION")))) malformed();
          if (scope.name === "VTIMEZONE" && !scope.properties.has("TZID")) malformed();
          output.push(`END:${componentName}`);
        }
      }
      continue;
    }
    const scope = stack.at(-1);
    if (!scope) malformed();
    if (!scope.keep) continue;
    const property = /^([A-Z0-9-]{1,64})((?:;[^:]*)?):(.*)$/iu.exec(line);
    if (!property) malformed();
    const name = property[1].toUpperCase();
    if (!Object.hasOwn(CALENDAR_PROPERTIES, scope.name) || !CALENDAR_PROPERTIES[scope.name].has(name)) continue;
    const clean = calendarProperty(name, property[2], property[3]);
    if (clean === null) {
      // If a timing field isn't safe to export, fail rather than changing the
      // occurrence silently. Description hyperlink/HTML parameters can be dropped.
      if (CALENDAR_DATE_PROPERTIES.has(name)) malformed();
      continue;
    }
    if (scope.properties.has(name) && !["RDATE", "EXDATE", "CATEGORIES"].includes(name)) malformed();
    scope.properties.add(name);
    output.push(clean);
  }
  if (stack.length) malformed();
  const calendar = output.map(foldCalendarLine).join("");
  if (encoder.encode(calendar).byteLength > MAX_CALENDAR_BYTES) malformed();
  return { filename: `twitch-schedule-${broadcasterId}.ics`, calendar };
}
