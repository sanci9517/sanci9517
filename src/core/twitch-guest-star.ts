// Stream Together (Guest Star beta), broadcaster-owned user-token integration.
// https://dev.twitch.tv/docs/api/reference/guest-star
const HELIX = "https://api.twitch.tv/helix/guest_star";
const USER_ID = /^\d{1,32}$/u;
const SESSION_ID = /^[a-zA-Z0-9_-]{1,128}$/u;

export const TWITCH_GUEST_STAR_READ_SCOPE = "channel:read:guest_star";
export const TWITCH_GUEST_STAR_MANAGE_SCOPE = "channel:manage:guest_star";

type GuestStarContext = { clientId: string; accessToken: string; broadcasterId: string; beforeProviderRead?:()=>Promise<void>; beforeProviderWrite?:()=>Promise<void> };
type GroupLayout = "TILED" | "SCREENSHARE";
type SettingsUpdate = {
  isModeratorSendLiveEnabled?: boolean;
  slotCount?: number;
  isBrowserSourceAudioEnabled?: boolean;
  groupLayout?: GroupLayout;
  regenerateBrowserSources?: true;
};
type SlotSettingsUpdate = { isAudioEnabled?: boolean; isVideoEnabled?: boolean; isLive?: boolean };

export type TwitchGuestStarAction =
  | { action: "get-settings" | "get-session" | "create-session" }
  | { action: "get-invites" | "end-session"; sessionId: string }
  | ({ action: "update-settings" } & SettingsUpdate)
  | { action: "send-invite" | "delete-invite"; sessionId: string; guestId: string }
  | { action: "assign-slot"; sessionId: string; guestId: string; slotId: string }
  | { action: "move-slot"; sessionId: string; sourceSlotId: string; destinationSlotId: string }
  | { action: "delete-slot"; sessionId: string; guestId: string; slotId: string; shouldReinviteGuest?: boolean }
  | ({ action: "update-slot-settings"; sessionId: string; slotId: string } & SlotSettingsUpdate);

export type TwitchGuestStarSettings = {
  isModeratorSendLiveEnabled: boolean;
  slotCount: number;
  isBrowserSourceAudioEnabled: boolean;
  groupLayout: GroupLayout;
};
type MediaSettings = { isHostEnabled: boolean; isGuestEnabled: boolean; isAvailable: boolean };
export type TwitchGuestStarGuest = {
  slotId: string; userId: string; isLive: boolean; volume: number; assignedAt: string;
  audio: MediaSettings; video: MediaSettings;
};
export type TwitchGuestStarSession = { id: string; guests: TwitchGuestStarGuest[] };
export type TwitchGuestStarInvite = {
  userId: string; invitedAt: string; status: "INVITED";
  isAudioEnabled: boolean; isVideoEnabled: boolean; isAudioAvailable: boolean; isVideoAvailable: boolean;
};
export type TwitchGuestStarResult =
  | { settings: TwitchGuestStarSettings }
  | { session: TwitchGuestStarSession | null }
  | { invites: TwitchGuestStarInvite[] }
  | { ok: true; session?: TwitchGuestStarSession };

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function exactKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  return Object.keys(value).every(key => keys.includes(key));
}
function userId(value: unknown): value is string { return typeof value === "string" && USER_ID.test(value); }
function sessionId(value: unknown): value is string { return typeof value === "string" && SESSION_ID.test(value); }
function guestSlot(value: unknown): value is string { return typeof value === "string" && /^[1-6]$/u.test(value); }
function anySlot(value: unknown): value is string { return typeof value === "string" && (/^[0-6]$/u.test(value) || value === "SCREENSHARE"); }
function int(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}
function bool(value: unknown): value is boolean { return typeof value === "boolean"; }
function layout(value: unknown): value is GroupLayout { return value === "TILED" || value === "SCREENSHARE"; }
export const TWITCH_GUEST_STAR_SETTINGS_KEYS = ["isModeratorSendLiveEnabled", "slotCount", "isBrowserSourceAudioEnabled", "groupLayout"] as const;
export function normalizeTwitchGuestStarSettingsSnapshot(value:unknown):TwitchGuestStarSettings|null {
  if(!record(value)||!exactKeys(value,TWITCH_GUEST_STAR_SETTINGS_KEYS)||!bool(value.isModeratorSendLiveEnabled)||
    !int(value.slotCount,1,6)||!bool(value.isBrowserSourceAudioEnabled)||!layout(value.groupLayout))return null;
  return {isModeratorSendLiveEnabled:value.isModeratorSendLiveEnabled,slotCount:value.slotCount,isBrowserSourceAudioEnabled:value.isBrowserSourceAudioEnabled,groupLayout:value.groupLayout};
}
function timestamp(value: unknown): value is string {
  return typeof value === "string" && value.length <= 64 &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/u.test(value) && Number.isFinite(Date.parse(value));
}

// Strictly allowlist operations and operation-specific parameters. Credentials,
// broadcaster and moderator identity never come from the action envelope.
export function normalizeTwitchGuestStarAction(value: unknown): TwitchGuestStarAction | null {
  if (!record(value)) return null;
  switch (value.action) {
    case "get-settings":
    case "get-session":
    case "create-session":
      return exactKeys(value, ["action"]) ? { action: value.action } : null;
    case "update-settings": {
      if (!exactKeys(value, ["action", "isModeratorSendLiveEnabled", "slotCount", "isBrowserSourceAudioEnabled", "groupLayout", "regenerateBrowserSources"])) return null;
      const update: SettingsUpdate = {};
      if ("isModeratorSendLiveEnabled" in value) {
        if (!bool(value.isModeratorSendLiveEnabled)) return null;
        update.isModeratorSendLiveEnabled = value.isModeratorSendLiveEnabled;
      }
      if ("slotCount" in value) {
        if (!int(value.slotCount, 1, 6)) return null;
        update.slotCount = value.slotCount;
      }
      if ("isBrowserSourceAudioEnabled" in value) {
        if (!bool(value.isBrowserSourceAudioEnabled)) return null;
        update.isBrowserSourceAudioEnabled = value.isBrowserSourceAudioEnabled;
      }
      if ("groupLayout" in value) {
        if (!layout(value.groupLayout)) return null;
        update.groupLayout = value.groupLayout;
      }
      // Never regenerate browser-source credentials implicitly. True is an
      // explicit opt-in; callers must warn that all old sources become invalid.
      if ("regenerateBrowserSources" in value) {
        if (value.regenerateBrowserSources !== true) return null;
        update.regenerateBrowserSources = true;
      }
      return Object.keys(update).length ? { action: value.action, ...update } : null;
    }
    case "get-invites":
    case "end-session":
      return exactKeys(value, ["action", "sessionId"]) && sessionId(value.sessionId)
        ? { action: value.action, sessionId: value.sessionId } : null;
    case "send-invite":
    case "delete-invite":
      return exactKeys(value, ["action", "sessionId", "guestId"]) && sessionId(value.sessionId) && userId(value.guestId)
        ? { action: value.action, sessionId: value.sessionId, guestId: value.guestId } : null;
    case "assign-slot":
      return exactKeys(value, ["action", "sessionId", "guestId", "slotId"]) && sessionId(value.sessionId) &&
        userId(value.guestId) && guestSlot(value.slotId)
        ? { action: value.action, sessionId: value.sessionId, guestId: value.guestId, slotId: value.slotId } : null;
    case "move-slot":
      return exactKeys(value, ["action", "sessionId", "sourceSlotId", "destinationSlotId"]) && sessionId(value.sessionId) &&
        typeof value.sourceSlotId === "string" && /^[1-5]$/u.test(value.sourceSlotId) &&
        typeof value.destinationSlotId === "string" && /^[1-5]$/u.test(value.destinationSlotId) &&
        value.sourceSlotId !== value.destinationSlotId
        ? { action: value.action, sessionId: value.sessionId, sourceSlotId: value.sourceSlotId, destinationSlotId: value.destinationSlotId } : null;
    case "delete-slot":
      if (!exactKeys(value, ["action", "sessionId", "guestId", "slotId", "shouldReinviteGuest"]) ||
          !sessionId(value.sessionId) || !userId(value.guestId) || !guestSlot(value.slotId) ||
          ("shouldReinviteGuest" in value && !bool(value.shouldReinviteGuest))) return null;
      return { action: value.action, sessionId: value.sessionId, guestId: value.guestId, slotId: value.slotId,
        ...(bool(value.shouldReinviteGuest) ? { shouldReinviteGuest: value.shouldReinviteGuest } : {}) };
    case "update-slot-settings": {
      if (!exactKeys(value, ["action", "sessionId", "slotId", "isAudioEnabled", "isVideoEnabled", "isLive"]) ||
          !sessionId(value.sessionId) || !anySlot(value.slotId)) return null;
      const update: SlotSettingsUpdate = {};
      for (const key of ["isAudioEnabled", "isVideoEnabled", "isLive"] as const) {
        if (key in value) {
          if (!bool(value[key])) return null;
          update[key] = value[key];
        }
      }
      return Object.keys(update).length ? { action: value.action, sessionId: value.sessionId, slotId: value.slotId, ...update } : null;
    }
    default:
      return null;
  }
}
export function isTwitchGuestStarReadAction(action: TwitchGuestStarAction): boolean {
  return action.action === "get-settings" || action.action === "get-session" || action.action === "get-invites";
}

function invalidResponse(): Error { return new Error("TWITCH_GUEST_STAR_INVALID_RESPONSE"); }
function invalidRequest(): Error { return new Error("TWITCH_GUEST_STAR_INVALID_REQUEST"); }
function safeError(status: number, mutation: boolean): Error {
  if (status === 401) return new Error("TWITCH_GUEST_STAR_AUTHORIZATION_FAILED");
  if (status === 403) return new Error("TWITCH_GUEST_STAR_FORBIDDEN");
  if (status === 404) return new Error("TWITCH_GUEST_STAR_NOT_FOUND");
  if (status === 409) return new Error("TWITCH_GUEST_STAR_CONFLICT");
  if (status === 429) return new Error("TWITCH_GUEST_STAR_RATE_LIMITED");
  if (status === 400 || status === 422) return new Error("TWITCH_GUEST_STAR_PROVIDER_REJECTED");
  return mutation ? new Error("TWITCH_GUEST_STAR_RESULT_UNCONFIRMED") : new Error("TWITCH_GUEST_STAR_UNAVAILABLE");
}

async function request(
  input: GuestStarContext, endpoint: "/channel_settings" | "/session" | "/invites" | "/slot" | "/slot_settings",
  method: "GET" | "POST" | "PATCH" | "DELETE", includeModerator: boolean,
  params: Record<string, string>, status: 200 | 204, body?: Record<string, unknown>
): Promise<Response> {
  const url = new URL(HELIX + endpoint);
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  if (includeModerator) url.searchParams.set("moderator_id", input.broadcasterId);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  const mutation = method !== "GET";
  if(mutation)await input.beforeProviderWrite?.();
  else await input.beforeProviderRead?.();
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers: { "Client-Id": input.clientId, Authorization: "Bearer " + input.accessToken,
        ...(body ? { "Content-Type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
      redirect: "manual", signal: AbortSignal.timeout(4_000)
    });
  } catch {
    // An ambiguous write may already have reached Twitch. Do not retry.
    throw safeError(0, mutation);
  }
  if (!response.ok) throw safeError(response.status, mutation);
  if (response.status !== status) throw mutation ? safeError(0, true) : invalidResponse();
  return response;
}
async function rows(response: Response, max: number): Promise<Record<string, unknown>[]> {
  try {
    const body: unknown = await response.json();
    if (!record(body) || !Array.isArray(body.data) || body.data.length > max || !body.data.every(record)) throw invalidResponse();
    return body.data;
  } catch {
    throw invalidResponse();
  }
}
function parseSettings(row: Record<string, unknown>): TwitchGuestStarSettings {
  if (!bool(row.is_moderator_send_live_enabled) || !int(row.slot_count, 1, 6) ||
      !bool(row.is_browser_source_audio_enabled) || !layout(row.group_layout)) throw invalidResponse();
  // Never project browser_source_token, even to the admin. Browser source
  // credential delivery is a separate security-sensitive integration.
  return { isModeratorSendLiveEnabled: row.is_moderator_send_live_enabled, slotCount: row.slot_count,
    isBrowserSourceAudioEnabled: row.is_browser_source_audio_enabled, groupLayout: row.group_layout };
}
function parseMedia(value: unknown): MediaSettings {
  if (!record(value) || !bool(value.is_host_enabled) || !bool(value.is_guest_enabled) || !bool(value.is_available)) throw invalidResponse();
  return { isHostEnabled: value.is_host_enabled, isGuestEnabled: value.is_guest_enabled, isAvailable: value.is_available };
}
function parseSession(row: Record<string, unknown>, broadcasterId: string, expectedId?: string): TwitchGuestStarSession {
  if (!sessionId(row.id) || (expectedId !== undefined && row.id !== expectedId) ||
      !Array.isArray(row.guests) || row.guests.length > 8) throw invalidResponse();
  const guests: TwitchGuestStarGuest[] = [];
  for (const guest of row.guests) {
    if (!record(guest) || !anySlot(guest.slot_id) || !userId(guest.user_id) || !bool(guest.is_live) ||
        !int(guest.volume, 0, 200) || !timestamp(guest.assigned_at) ||
        guests.some(previous => previous.slotId === guest.slot_id) ||
        (guest.slot_id === "0" && guest.user_id !== broadcasterId)) throw invalidResponse();
    guests.push({ slotId: guest.slot_id, userId: guest.user_id, isLive: guest.is_live, volume: guest.volume,
      assignedAt: guest.assigned_at, audio: parseMedia(guest.audio), video: parseMedia(guest.video) });
  }
  return { id: row.id, guests };
}
function parseInvites(data: Record<string, unknown>[]): TwitchGuestStarInvite[] {
  const invites: TwitchGuestStarInvite[] = [];
  for (const row of data) {
    if (!userId(row.user_id) || row.status !== "INVITED" || !timestamp(row.invited_at) ||
        !bool(row.is_audio_enabled) || !bool(row.is_video_enabled) ||
        !bool(row.is_audio_available) || !bool(row.is_video_available) ||
        invites.some(invite => invite.userId === row.user_id)) throw invalidResponse();
    invites.push({ userId: row.user_id, invitedAt: row.invited_at, status: row.status,
      isAudioEnabled: row.is_audio_enabled, isVideoEnabled: row.is_video_enabled,
      isAudioAvailable: row.is_audio_available, isVideoAvailable: row.is_video_available });
  }
  return invites;
}

// The route must derive the credentials/site-owned broadcaster server-side,
// gate reads by read/manage and writes by manage, require confirmation and
// same-origin for writes, and redact operation-specific audit metadata.
export async function executeTwitchGuestStarAction(input: GuestStarContext & { action: unknown }): Promise<TwitchGuestStarResult> {
  const action = normalizeTwitchGuestStarAction(input.action);
  if (!action || !userId(input.broadcasterId) || ("guestId" in action && action.guestId === input.broadcasterId)) throw invalidRequest();
  const { broadcasterId } = input;
  switch (action.action) {
    case "get-settings": {
      const data = await rows(await request(input, "/channel_settings", "GET", true, {}, 200), 1);
      if (data.length !== 1) throw invalidResponse();
      return { settings: parseSettings(data[0]) };
    }
    case "get-session": {
      const data = await rows(await request(input, "/session", "GET", true, {}, 200), 1);
      return { session: data.length ? parseSession(data[0], broadcasterId) : null };
    }
    case "get-invites": {
      const data = await rows(await request(input, "/invites", "GET", true, { session_id: action.sessionId }, 200), 100);
      return { invites: parseInvites(data) };
    }
    case "update-settings": {
      const body: Record<string, unknown> = {};
      if (action.isModeratorSendLiveEnabled !== undefined) body.is_moderator_send_live_enabled = action.isModeratorSendLiveEnabled;
      if (action.slotCount !== undefined) body.slot_count = action.slotCount;
      if (action.isBrowserSourceAudioEnabled !== undefined) body.is_browser_source_audio_enabled = action.isBrowserSourceAudioEnabled;
      if (action.groupLayout !== undefined) body.group_layout = action.groupLayout;
      if (action.regenerateBrowserSources === true) body.regenerate_browser_sources = true;
      await request(input, "/channel_settings", "PATCH", false, {}, 204, body);
      break;
    }
    case "create-session":
    case "end-session": {
      const ending = action.action === "end-session";
      const response = await request(input, "/session", ending ? "DELETE" : "POST", false,
        ending ? { session_id: action.sessionId } : {}, 200);
      try {
        const data = await rows(response, 1);
        if (data.length !== 1) throw invalidResponse();
        const session = parseSession(data[0], broadcasterId, ending ? action.sessionId : undefined);
        // A newly created session initially contains the host in slot zero.
        if (!ending && !session.guests.some(guest => guest.slotId === "0" && guest.userId === broadcasterId)) throw invalidResponse();
        return { ok: true, session };
      } catch {
        throw safeError(0, true);
      }
    }
    case "send-invite":
    case "delete-invite":
      await request(input, "/invites", action.action === "send-invite" ? "POST" : "DELETE", true,
        { session_id: action.sessionId, guest_id: action.guestId }, 204);
      break;
    case "assign-slot":
    case "delete-slot":
      await request(input, "/slot", action.action === "assign-slot" ? "POST" : "DELETE", true,
        { session_id: action.sessionId, guest_id: action.guestId, slot_id: action.slotId,
          ...(action.action === "delete-slot" && action.shouldReinviteGuest !== undefined
            ? { should_reinvite_guest: String(action.shouldReinviteGuest) } : {}) }, 204);
      break;
    case "move-slot":
      await request(input, "/slot", "PATCH", true, { session_id: action.sessionId,
        source_slot_id: action.sourceSlotId, destination_slot_id: action.destinationSlotId }, 204);
      break;
    case "update-slot-settings": {
      const params: Record<string, string> = { session_id: action.sessionId, slot_id: action.slotId };
      if (action.isAudioEnabled !== undefined) params.is_audio_enabled = String(action.isAudioEnabled);
      if (action.isVideoEnabled !== undefined) params.is_video_enabled = String(action.isVideoEnabled);
      if (action.isLive !== undefined) params.is_live = String(action.isLive);
      await request(input, "/slot_settings", "PATCH", true, params, 204);
      break;
    }
  }
  return { ok: true };
}

// Only the broadcaster's current session can supply the invite lookup ID.
// A second exact-session read rejects results that no longer belong to the
// current session. Each request independently crosses the caller's guard.
export async function readTwitchCurrentGuestStarInvites(input: GuestStarContext): Promise<{sessionId:string|null;invites:TwitchGuestStarInvite[]}> {
  const current = await executeTwitchGuestStarAction({...input,action:{action:"get-session"}});
  if (!("session" in current)) throw invalidResponse();
  if (!current.session) return {sessionId:null,invites:[]};
  const id = current.session.id;
  const invites = await executeTwitchGuestStarAction({...input,action:{action:"get-invites",sessionId:id}});
  if (!("invites" in invites)) throw invalidResponse();
  const latest = await executeTwitchGuestStarAction({...input,action:{action:"get-session"}});
  if (!("session" in latest) || latest.session?.id !== id) throw new Error("TWITCH_GUEST_STAR_CONFLICT");
  return {sessionId:id,invites:invites.invites};
}

/** Owner-only removal requests carry the exact snapshot shown to the operator. */
export type TwitchGuestStarOwnedRemoval =
  | { action:"delete-invite"; expectedSessionId:string; guestId:string; expectedInvitedAt:string }
  | { action:"delete-slot"; expectedSessionId:string; guestId:string; slotId:string; expectedAssignedAt:string; shouldReinviteGuest:boolean };
export function normalizeTwitchGuestStarOwnedRemoval(value:unknown):TwitchGuestStarOwnedRemoval|null {
  if(!record(value)||!sessionId(value.expectedSessionId)||!userId(value.guestId))return null;
  if(value.action==="delete-invite"&&exactKeys(value,["action","expectedSessionId","guestId","expectedInvitedAt"])&&timestamp(value.expectedInvitedAt))
    return {action:value.action,expectedSessionId:value.expectedSessionId,guestId:value.guestId,expectedInvitedAt:value.expectedInvitedAt};
  if(value.action==="delete-slot"&&exactKeys(value,["action","expectedSessionId","guestId","slotId","expectedAssignedAt","shouldReinviteGuest"])&&guestSlot(value.slotId)&&timestamp(value.expectedAssignedAt)&&bool(value.shouldReinviteGuest))
    return {action:value.action,expectedSessionId:value.expectedSessionId,guestId:value.guestId,slotId:value.slotId,expectedAssignedAt:value.expectedAssignedAt,shouldReinviteGuest:value.shouldReinviteGuest};
  return null;
}
export async function executeTwitchGuestStarOwnedRemoval(input:GuestStarContext & {removal:unknown}):Promise<{ok:true}> {
  const request=normalizeTwitchGuestStarOwnedRemoval(input.removal);
  if(!request||!userId(input.broadcasterId)||request.guestId===input.broadcasterId)throw invalidRequest();
  if(request.action==="delete-invite"){
    const current=await readTwitchCurrentGuestStarInvites(input);
    if(current.sessionId!==request.expectedSessionId||!current.invites.some(row=>row.userId===request.guestId&&row.invitedAt===request.expectedInvitedAt))
      throw Error("TWITCH_GUEST_STAR_CONFLICT");
    await executeTwitchGuestStarAction({...input,action:{action:"delete-invite",sessionId:current.sessionId,guestId:request.guestId}});
  }else{
    const current=await executeTwitchGuestStarAction({...input,action:{action:"get-session"}});
    if(!("session" in current)||current.session?.id!==request.expectedSessionId||!current.session.guests.some(row=>row.slotId===request.slotId&&row.userId===request.guestId&&row.assignedAt===request.expectedAssignedAt))
      throw Error("TWITCH_GUEST_STAR_CONFLICT");
    await executeTwitchGuestStarAction({...input,action:{action:"delete-slot",sessionId:current.session.id,guestId:request.guestId,slotId:request.slotId,shouldReinviteGuest:request.shouldReinviteGuest}});
  }
  return {ok:true};
}

type GuestOccupant = {guestId:string;assignedAt:string};
type GuestMediaField = "isAudioEnabled"|"isVideoEnabled"|"isLive";
export type TwitchGuestStarOwnedPlacement =
  | {action:"send-invite";expectedSessionId:string;guestId:string}
  | {action:"assign-slot";expectedSessionId:string;guestId:string;slotId:string;expectedSlotCount:number}
  | {action:"move-slot";expectedSessionId:string;sourceSlotId:string;destinationSlotId:string;expectedSource:GuestOccupant;expectedDestination:GuestOccupant|null;expectedSlotCount:number}
  | {action:"update-slot-settings";expectedSessionId:string;slotId:string;expectedSource:GuestOccupant;field:GuestMediaField;expectedValue:boolean};
function occupant(value:unknown):GuestOccupant|null {
  return record(value)&&exactKeys(value,["guestId","assignedAt"])&&userId(value.guestId)&&timestamp(value.assignedAt)?{guestId:value.guestId,assignedAt:value.assignedAt}:null;
}
function matchesOccupant(row:TwitchGuestStarGuest|undefined,expected:GuestOccupant|null):boolean {
  return expected===null?row===undefined:!!row&&row.userId===expected.guestId&&row.assignedAt===expected.assignedAt;
}
function mediaField(value:unknown):value is GuestMediaField {
  return value==="isAudioEnabled"||value==="isVideoEnabled"||value==="isLive";
}
export function normalizeTwitchGuestStarOwnedPlacement(value:unknown):TwitchGuestStarOwnedPlacement|null {
  if(!record(value)||!sessionId(value.expectedSessionId))return null;
  const expectedSessionId=value.expectedSessionId;
  if(value.action==="send-invite"&&exactKeys(value,["action","expectedSessionId","guestId"])&&userId(value.guestId))
    return {action:value.action,expectedSessionId,guestId:value.guestId};
  if(value.action==="assign-slot"&&exactKeys(value,["action","expectedSessionId","guestId","slotId","expectedSlotCount"])&&userId(value.guestId)&&guestSlot(value.slotId)&&int(value.expectedSlotCount,1,6)&&Number(value.slotId)<=value.expectedSlotCount)
    return {action:value.action,expectedSessionId,guestId:value.guestId,slotId:value.slotId,expectedSlotCount:value.expectedSlotCount};
  const source=occupant(value.expectedSource);
  if(!source)return null;
  if(value.action==="move-slot"&&exactKeys(value,["action","expectedSessionId","sourceSlotId","destinationSlotId","expectedSource","expectedDestination","expectedSlotCount"])&&guestSlot(value.sourceSlotId)&&guestSlot(value.destinationSlotId)&&value.sourceSlotId!==value.destinationSlotId&&int(value.expectedSlotCount,1,6)&&Math.max(Number(value.sourceSlotId),Number(value.destinationSlotId))<=Math.min(5,value.expectedSlotCount)){
    const destination=value.expectedDestination===null?null:occupant(value.expectedDestination);
    if(value.expectedDestination!==null&&(!destination||destination.guestId===source.guestId))return null;
    return {action:value.action,expectedSessionId,sourceSlotId:value.sourceSlotId,destinationSlotId:value.destinationSlotId,expectedSource:source,expectedDestination:destination,expectedSlotCount:value.expectedSlotCount};
  }
  if(value.action==="update-slot-settings"&&exactKeys(value,["action","expectedSessionId","slotId","expectedSource","field","expectedValue"])&&guestSlot(value.slotId)&&mediaField(value.field)&&bool(value.expectedValue))
    return {action:value.action,expectedSessionId,slotId:value.slotId,expectedSource:source,field:value.field,expectedValue:value.expectedValue};
  return null;
}
export async function executeTwitchGuestStarOwnedPlacement(input:GuestStarContext & {placement:unknown}):Promise<{ok:true}> {
  const request=normalizeTwitchGuestStarOwnedPlacement(input.placement);
  if(!request||!userId(input.broadcasterId))throw invalidRequest();
  const self=input.broadcasterId;
  if(("guestId" in request&&request.guestId===self)||("expectedSource" in request&&request.expectedSource.guestId===self)||(request.action==="move-slot"&&request.expectedDestination?.guestId===self))throw invalidRequest();
  const conflict=()=>new Error("TWITCH_GUEST_STAR_CONFLICT");
  const session=async():Promise<TwitchGuestStarSession>=>{
    const current=await executeTwitchGuestStarAction({...input,action:{action:"get-session"}});
    if(!("session" in current)||current.session?.id!==request.expectedSessionId)throw conflict();
    return current.session;
  };
  if(request.action==="send-invite"){
    const current=await session();
    if(current.guests.some(row=>row.userId===request.guestId))throw conflict();
    const pending=await executeTwitchGuestStarAction({...input,action:{action:"get-invites",sessionId:current.id}});
    if(!("invites" in pending)||pending.invites.some(row=>row.userId===request.guestId))throw conflict();
    const latest=await session();
    if(latest.guests.some(row=>row.userId===request.guestId))throw conflict();
    await executeTwitchGuestStarAction({...input,action:{action:"send-invite",sessionId:latest.id,guestId:request.guestId}});
  }else if(request.action==="assign-slot"||request.action==="move-slot"){
    const settings=await executeTwitchGuestStarAction({...input,action:{action:"get-settings"}});
    if(!("settings" in settings)||settings.settings.slotCount!==request.expectedSlotCount)throw conflict();
    const current=await session();
    if(request.action==="assign-slot"){
      // Pending invite listing cannot prove the guest is ready; Twitch must
      // enforce that condition. Do not knowingly replace another occupant.
      if(current.guests.some(row=>row.slotId===request.slotId||row.userId===request.guestId))throw conflict();
      await executeTwitchGuestStarAction({...input,action:{action:"assign-slot",sessionId:current.id,guestId:request.guestId,slotId:request.slotId}});
    }else{
      const source=current.guests.find(row=>row.slotId===request.sourceSlotId),destination=current.guests.find(row=>row.slotId===request.destinationSlotId);
      if(!matchesOccupant(source,request.expectedSource)||!matchesOccupant(destination,request.expectedDestination))throw conflict();
      await executeTwitchGuestStarAction({...input,action:{action:"move-slot",sessionId:current.id,sourceSlotId:request.sourceSlotId,destinationSlotId:request.destinationSlotId}});
    }
  }else{
    const current=await session(),source=current.guests.find(row=>row.slotId===request.slotId);
    if(!source||!matchesOccupant(source,request.expectedSource))throw conflict();
    const actual=request.field==="isAudioEnabled"?source.audio.isHostEnabled:request.field==="isVideoEnabled"?source.video.isHostEnabled:source.isLive;
    if(actual!==request.expectedValue)throw conflict();
    await executeTwitchGuestStarAction({...input,action:{action:"update-slot-settings",sessionId:current.id,slotId:request.slotId,[request.field]:!actual}});
  }
  return {ok:true};
}
