const HELIX = "https://api.twitch.tv/helix";
export const TWITCH_SCHEDULE_MANAGE_SCOPE = "channel:manage:schedule";
export function isValidTwitchScheduleSegmentId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_+/-]{1,256}={0,2}$/u.test(value);
}

export type TwitchChannelScheduleSegment = {
  id: string;
  startAt: string;
  endAt: string | null;
  title: string;
  canceledUntil: string | null;
  categoryId: string | null;
  categoryName: string | null;
  isRecurring: boolean;
};

export type TwitchScheduleVacation = { startAt: string; endAt: string; timezone: string | null };
export type TwitchScheduleSnapshot = { segments: TwitchChannelScheduleSegment[]; vacation: TwitchScheduleVacation | null; hasMore: boolean; cursor: string | null };
export type TwitchScheduleCreate = { startAt: string; timezone: string; duration: number; title?: string; categoryId?: string; isRecurring: boolean };
export type TwitchScheduleUpdate = {
  segmentId: string;
  title?: string;
  duration?: number;
  categoryId?: string | null;
  startAt?: string;
  timezone?: string;
  isCanceled?: true;
  confirmNextOccurrenceCancellation?: boolean;
  confirmRecurringSeriesEdit?: boolean;
};
export type TwitchScheduleVacationUpdate = { enabled: boolean; startAt?: string; endAt?: string; timezone?: string };

function safeProviderError(response: Response, mutation: boolean): Error {
  if (response.status === 401) return new Error("TWITCH_SCHEDULE_AUTHORIZATION_FAILED");
  // A 403 can mean the broadcaster is not eligible for a requested one-off
  // schedule segment (Twitch limits those to Affiliates/Partners). Missing
  // manage scope is caught from the locally validated consent before Helix.
  if (response.status === 403) return new Error("TWITCH_SCHEDULE_FORBIDDEN");
  if (response.status === 429) return new Error("TWITCH_SCHEDULE_RATE_LIMITED");
  if (response.status === 400) return new Error("TWITCH_SCHEDULE_INVALID_REQUEST");
  if (response.status === 404) return new Error("TWITCH_SCHEDULE_NOT_FOUND");
  if (mutation && (response.status >= 300 || response.status >= 500)) return new Error("TWITCH_SCHEDULE_RESULT_UNCONFIRMED");
  return new Error("TWITCH_SCHEDULE_UNAVAILABLE");
}

function validDate(value: unknown): value is string {
  return typeof value === "string" && value.length <= 64 && Number.isFinite(Date.parse(value));
}

function validRfc3339(value:unknown):value is string {
  if(!validDate(value))return false;
  const match=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(?:Z|[+-](\d{2}):(\d{2}))$/u.exec(value);
  if(!match)return false;
  const [,y,m,d,h,minutes,seconds,offsetHours,offsetMinutes]=match;
  const calendar=new Date(0);calendar.setUTCFullYear(Number(y),Number(m)-1,Number(d));calendar.setUTCHours(0,0,0,0);
  return calendar.getUTCFullYear()===Number(y)&&calendar.getUTCMonth()===Number(m)-1&&calendar.getUTCDate()===Number(d)&&
    Number(h)<24&&Number(minutes)<60&&Number(seconds)<60&&(!offsetHours||Number(offsetHours)<24)&&(!offsetMinutes||Number(offsetMinutes)<60);
}
function validTimezone(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 80) return false;
  try { new Intl.DateTimeFormat("en", { timeZone: value }); return true; } catch { return false; }
}

function normalizeFutureDate(value: unknown, now: number): value is string {
  return validRfc3339(value) && Date.parse(value) > now + 5 * 60_000 && Date.parse(value) <= now + 366 * 24 * 60 * 60_000;
}

function normalizeTitle(value: unknown): string | null {
  if (typeof value !== "string" || value.trim().length === 0 || [...value].length > 140 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value)) return null;
  return value.trim();
}

export function normalizeTwitchScheduleCreate(value: unknown, now = Date.now()): TwitchScheduleCreate | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (Object.keys(record).some(key => !["startAt", "timezone", "duration", "title", "categoryId", "isRecurring"].includes(key))) return null;
  if (!normalizeFutureDate(record.startAt, now) || !validTimezone(record.timezone) || !Number.isInteger(record.duration) || (record.duration as number) < 30 || (record.duration as number) > 1380 || typeof record.isRecurring !== "boolean") return null;
  const result: TwitchScheduleCreate = { startAt: new Date(record.startAt).toISOString(), timezone: record.timezone, duration: record.duration as number, isRecurring: record.isRecurring };
  if (record.title !== undefined) {
    const title = normalizeTitle(record.title);
    if (!title) return null;
    result.title = title;
  }
  if (record.categoryId !== undefined) {
    if (typeof record.categoryId !== "string" || !/^\d{1,32}$/u.test(record.categoryId)) return null;
    result.categoryId = record.categoryId;
  }
  return result;
}

export function normalizeTwitchScheduleUpdate(value: unknown, now = Date.now()): TwitchScheduleUpdate | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (Object.keys(record).some(key => !["segmentId", "title", "duration", "categoryId", "startAt", "timezone", "isCanceled", "confirmNextOccurrenceCancellation", "confirmRecurringSeriesEdit"].includes(key)) ||
      !isValidTwitchScheduleSegmentId(record.segmentId)) return null;
  const result: TwitchScheduleUpdate = { segmentId: record.segmentId };
  if (record.title !== undefined) {
    const title = normalizeTitle(record.title);
    if (!title) return null;
    result.title = title;
  }
  if (record.duration !== undefined) {
    if (!Number.isInteger(record.duration) || (record.duration as number) < 30 || (record.duration as number) > 1380) return null;
    result.duration = record.duration as number;
  }
  if (record.categoryId !== undefined) {
    if (record.categoryId !== null && (typeof record.categoryId !== "string" || !/^\d{1,32}$/u.test(record.categoryId))) return null;
    result.categoryId = record.categoryId as string | null;
  }
  if (record.startAt !== undefined || record.timezone !== undefined) {
    if (!normalizeFutureDate(record.startAt, now) || !validTimezone(record.timezone)) return null;
    result.startAt = new Date(record.startAt).toISOString();
    result.timezone = record.timezone;
  }
  if (record.isCanceled !== undefined) {
    if (record.isCanceled !== true) return null;
    result.isCanceled = true;
  }
  if (record.confirmNextOccurrenceCancellation !== undefined) {
    if (record.confirmNextOccurrenceCancellation !== true || record.isCanceled !== true) return null;
    result.confirmNextOccurrenceCancellation = true;
  }
  if (record.confirmRecurringSeriesEdit !== undefined) {
    if (record.confirmRecurringSeriesEdit !== true || (result.title===undefined&&result.duration===undefined&&result.categoryId===undefined)) return null;
    result.confirmRecurringSeriesEdit=true;
  }
  return Object.keys(result).length > 1 ? result : null;
}

export function normalizeTwitchScheduleVacation(value: unknown, now = Date.now()): TwitchScheduleVacationUpdate | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (Object.keys(record).some(key => !["enabled", "startAt", "endAt", "timezone"].includes(key)) || typeof record.enabled !== "boolean") return null;
  if (!record.enabled) return Object.keys(record).length === 1 ? { enabled: false } : null;
  if (!normalizeFutureDate(record.startAt, now) || !normalizeFutureDate(record.endAt, now) || !validTimezone(record.timezone)) return null;
  const start = Date.parse(record.startAt as string), end = Date.parse(record.endAt as string);
  if (end <= start || end - start > 90 * 24 * 60 * 60_000) return null;
  return { enabled: true, startAt: new Date(start).toISOString(), endAt: new Date(end).toISOString(), timezone: record.timezone };
}

function normalizeSegment(value: unknown): TwitchChannelScheduleSegment {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid");
  const row = value as Record<string, unknown>;
  const start = Date.parse(String(row.start_time ?? ""));
  const end = row.end_time===null?null:Date.parse(String(row.end_time ?? ""));
  const category = row.category;
  if (!isValidTwitchScheduleSegmentId(row.id) || !Number.isFinite(start) || (end!==null&&(!Number.isFinite(end)||end<=start)) ||
      typeof row.title !== "string" || row.title.length > 140 || typeof row.is_recurring !== "boolean" ||
      (row.canceled_until !== null && row.canceled_until !== undefined && !validDate(row.canceled_until)) ||
      (category !== null && category !== undefined && (typeof category !== "object" || Array.isArray(category)))) throw new Error("invalid");
  const cat = category as Record<string, unknown> | null | undefined;
  if (cat && ((cat.id !== undefined && (typeof cat.id !== "string" || !/^\d{1,32}$/u.test(cat.id))) || (cat.name !== undefined && (typeof cat.name !== "string" || cat.name.length > 100)))) throw new Error("invalid");
  return {
    id: row.id, startAt: new Date(start).toISOString(), endAt: end===null?null:new Date(end).toISOString(), title: row.title,
    canceledUntil: typeof row.canceled_until === "string" ? new Date(row.canceled_until).toISOString() : null,
    categoryId: typeof cat?.id === "string" ? cat.id : null, categoryName: typeof cat?.name === "string" ? cat.name : null,
    isRecurring: row.is_recurring
  };
}

function providerHeaders(clientId: string, accessToken: string): Record<string, string> {
  return { "Client-Id": clientId, Authorization: `Bearer ${accessToken}` };
}

export async function readTwitchChannelSchedule(input: { clientId: string; accessToken: string; broadcasterId: string; cursor?: string; startAt?:unknown; ids?:unknown; first?:unknown; fetchImpl?: typeof fetch }): Promise<TwitchScheduleSnapshot> {
  const url = new URL(`${HELIX}/schedule`);
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  if(!/^[1-9]\d{0,31}$/u.test(input.broadcasterId))throw new Error("TWITCH_SCHEDULE_INVALID_REQUEST");
  const ids=input.ids,first=input.first??25;
  if(!Number.isInteger(first)||Number(first)<1||Number(first)>25||
     (ids!==undefined&&(!Array.isArray(ids)||ids.length<1||ids.length>100||ids.some(id=>!isValidTwitchScheduleSegmentId(id))||new Set(ids).size!==ids.length||input.cursor!==undefined||input.first!==undefined)))throw new Error("TWITCH_SCHEDULE_INVALID_REQUEST");
  if(Array.isArray(ids))for(const id of ids)url.searchParams.append("id",id);
  else url.searchParams.set("first",String(first));
  if(input.startAt!==undefined){
    if(!validRfc3339(input.startAt))throw new Error("TWITCH_SCHEDULE_INVALID_REQUEST");
    url.searchParams.set("start_time",new Date(input.startAt).toISOString());
  }
  if (input.cursor !== undefined) {
    if (input.cursor.length < 1 || input.cursor.length > 512 || /[\u0000-\u001f\u007f]/u.test(input.cursor)) throw new Error("TWITCH_SCHEDULE_INVALID_REQUEST");
    url.searchParams.set("after", input.cursor);
  }
  let response: Response;
  try { response = await (input.fetchImpl ?? fetch)(url, { headers: providerHeaders(input.clientId, input.accessToken), redirect: "manual", signal: AbortSignal.timeout(4_000) }); }
  catch (cause) { throw new Error(cause instanceof Error && cause.name === "TimeoutError" ? "TWITCH_SCHEDULE_TIMEOUT" : "TWITCH_SCHEDULE_UNAVAILABLE"); }
  if (response.status === 404) return { segments: [], vacation: null, hasMore: false, cursor: null };
  if (!response.ok) throw safeProviderError(response, false);
  try {
    const payload = await response.json() as { data?: { segments?: unknown; vacation?: unknown; broadcaster_id?:unknown }; pagination?: { cursor?: unknown } };
    if (!payload.data || !Array.isArray(payload.data.segments) || payload.data.segments.length > (Array.isArray(ids)?ids.length:Number(first)) || (payload.data.broadcaster_id!==undefined&&payload.data.broadcaster_id!==input.broadcasterId)) throw new Error("invalid");
    const vacation = payload.data.vacation;
    let safeVacation: TwitchScheduleVacation | null = null;
    if (vacation !== null && vacation !== undefined) {
      if (!vacation || typeof vacation !== "object" || Array.isArray(vacation)) throw new Error("invalid");
      const item = vacation as Record<string, unknown>;
      if (!validDate(item.start_time) || !validDate(item.end_time) || (item.timezone!==undefined&&item.timezone!==null&&!validTimezone(item.timezone)) || Date.parse(item.end_time) <= Date.parse(item.start_time)) throw new Error("invalid");
      safeVacation = { startAt: new Date(item.start_time).toISOString(), endAt: new Date(item.end_time).toISOString(), timezone: typeof item.timezone==="string"?item.timezone:null };
    }
    const cursor = payload.pagination?.cursor;
    if (cursor !== undefined && cursor !== null && (typeof cursor !== "string" || cursor.length > 512 || /[\u0000-\u001f\u007f]/u.test(cursor))) throw new Error("invalid");
    const safeCursor = typeof cursor === "string" && cursor.length > 0 ? cursor : null;
    const segments=payload.data.segments.map(normalizeSegment);
    if((safeCursor&&safeCursor===input.cursor)||new Set(segments.map(segment=>segment.id+"|"+segment.startAt)).size!==segments.length||
       (Array.isArray(ids)&&(safeCursor!==null||segments.some(segment=>!ids.includes(segment.id)))))throw new Error("invalid");
    return { segments, vacation: safeVacation, hasMore: safeCursor !== null, cursor: safeCursor };
  } catch { throw new Error("TWITCH_SCHEDULE_INVALID_RESPONSE"); }
}

async function mutate(input: { clientId: string; accessToken: string; broadcasterId: string; fetchImpl?: typeof fetch; beforeWrite?:()=>Promise<void> }, path: string, method: string, body?: unknown, id?: string): Promise<Response> {
  const url = new URL(`${HELIX}${path}`);
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  if (id) url.searchParams.set("id", id);
  await input.beforeWrite?.();
  try {
    const response = await (input.fetchImpl ?? fetch)(url, {
      method, headers: body === undefined ? providerHeaders(input.clientId, input.accessToken) : { ...providerHeaders(input.clientId, input.accessToken), "Content-Type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }), redirect: "manual", signal: AbortSignal.timeout(4_000)
    });
    if ((response.status >= 300 && response.status < 400) || response.status >= 500) throw new Error("TWITCH_SCHEDULE_RESULT_UNCONFIRMED");
    if (response.status !== 204 && response.status !== 200) throw safeProviderError(response, true);
    return response;
  } catch (cause) {
    if (cause instanceof Error && cause.message.startsWith("TWITCH_SCHEDULE_")) throw cause;
    throw new Error("TWITCH_SCHEDULE_RESULT_UNCONFIRMED");
  }
}

export async function createTwitchScheduleSegment(input: { clientId: string; accessToken: string; broadcasterId: string; segment: TwitchScheduleCreate; fetchImpl?: typeof fetch; beforeWrite?:()=>Promise<void> }): Promise<TwitchChannelScheduleSegment> {
  const body: Record<string, unknown> = { start_time: input.segment.startAt, timezone: input.segment.timezone, duration: input.segment.duration, is_recurring: input.segment.isRecurring };
  if (input.segment.title) body.title = input.segment.title;
  if (input.segment.categoryId) body.category_id = input.segment.categoryId;
  const response = await mutate(input, "/schedule/segment", "POST", body);
  try {
    const payload = await response.json() as { data?: { segments?: unknown; broadcaster_id?:unknown } };
    if (!Array.isArray(payload.data?.segments) || payload.data.segments.length !== 1 ||
        (payload.data.broadcaster_id!==undefined&&payload.data.broadcaster_id!==input.broadcasterId)) throw new Error("invalid");
    return normalizeSegment(payload.data.segments[0]);
  } catch { throw new Error("TWITCH_SCHEDULE_RESULT_UNCONFIRMED"); }
}

export async function updateTwitchScheduleSegment(input: { clientId: string; accessToken: string; broadcasterId: string; update: TwitchScheduleUpdate; fetchImpl?: typeof fetch; beforeWrite?:()=>Promise<void> }): Promise<void> {
  const body: Record<string, unknown> = {};
  const existing=await readTwitchScheduleSegment({...input,segmentId:input.update.segmentId});
  if(existing.isRecurring&&(input.update.title!==undefined||input.update.duration!==undefined||input.update.categoryId!==undefined)&&input.update.confirmRecurringSeriesEdit!==true)throw new Error("TWITCH_SCHEDULE_RECURRING_EDIT_CONFIRM_REQUIRED");
  if (input.update.title !== undefined) body.title = input.update.title;
  if (input.update.duration !== undefined) body.duration = input.update.duration;
  if (input.update.categoryId !== undefined) body.category_id = input.update.categoryId ?? "";
  if (input.update.startAt !== undefined) {
    // Twitch permits changing a start time only on a future, one-off segment.
    // Re-fetch by broadcaster + opaque segment ID so a forged client flag can
    // never turn a recurring-series mutation into a one-off edit.
    if (existing.isRecurring) throw new Error("TWITCH_SCHEDULE_RECURRING_START_IMMUTABLE");
    if (Date.parse(existing.startAt) <= Date.now()) throw new Error("TWITCH_SCHEDULE_STARTED");
    body.start_time = input.update.startAt;
    body.timezone = input.update.timezone;
  }
  if (input.update.isCanceled === true) {
    if (existing.isRecurring && input.update.confirmNextOccurrenceCancellation !== true) {
      throw new Error("TWITCH_SCHEDULE_RECURRING_CANCEL_CONFIRM_REQUIRED");
    }
    body.is_canceled = true;
  }
  await mutate(input, "/schedule/segment", "PATCH", body, input.update.segmentId);
}

async function readTwitchScheduleSegment(input: { clientId: string; accessToken: string; broadcasterId: string; segmentId: string; fetchImpl?: typeof fetch }): Promise<TwitchChannelScheduleSegment> {
  const snapshot=await readTwitchChannelSchedule({...input,ids:[input.segmentId]});
  if(snapshot.segments.length!==1)throw new Error("TWITCH_SCHEDULE_NOT_FOUND");
  return snapshot.segments[0];
}

export async function deleteTwitchScheduleSegment(input: { clientId: string; accessToken: string; broadcasterId: string; segmentId: string; fetchImpl?: typeof fetch; beforeWrite?:()=>Promise<void>;verifyOwnedSegment?:boolean }): Promise<void> {
  if(input.verifyOwnedSegment)await readTwitchScheduleSegment(input);
  await mutate(input, "/schedule/segment", "DELETE", undefined, input.segmentId);
}

export async function updateTwitchScheduleVacation(input: { clientId: string; accessToken: string; broadcasterId: string; vacation: TwitchScheduleVacationUpdate; fetchImpl?: typeof fetch; beforeWrite?:()=>Promise<void> }): Promise<void> {
  const url = new URL(`${HELIX}/schedule/settings`);
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  url.searchParams.set("is_vacation_enabled", String(input.vacation.enabled));
  if (input.vacation.enabled && input.vacation.startAt && input.vacation.endAt && input.vacation.timezone) {
    url.searchParams.set("vacation_start_time", input.vacation.startAt);
    url.searchParams.set("vacation_end_time", input.vacation.endAt);
    url.searchParams.set("timezone", input.vacation.timezone);
  }
  await input.beforeWrite?.();
  let response: Response;
  try { response = await (input.fetchImpl ?? fetch)(url, { method: "PATCH", headers: providerHeaders(input.clientId, input.accessToken), redirect: "manual", signal: AbortSignal.timeout(4_000) }); }
  catch { throw new Error("TWITCH_SCHEDULE_RESULT_UNCONFIRMED"); }
  if (response.status !== 204) throw safeProviderError(response, true);
}
