// Server-only owner account adapters. Site ownership, current grant, same-origin
// confirmation and data-minimized audit must be enforced by the caller. Never
// expose arbitrary user IDs, extension configs, credentials or message contents.
// https://dev.twitch.tv/docs/api/reference/users
// https://dev.twitch.tv/docs/api/reference/whispers
const HELIX = "https://api.twitch.tv/helix";
const TOKEN_URL = "https://id.twitch.tv/oauth2/token";
const USER_ID = /^[1-9]\d{0,31}$/u;
const CREDENTIAL = /^[A-Za-z0-9_.-]{1,2048}$/u;
const EXT_ID = /^[A-Za-z0-9_-]{1,128}$/u;
const VERSION = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,127}$/u;
const CONTROL = /[\u0000-\u001f\u007f]/u;
const SLOT_LIMITS = { panel: 3, overlay: 1, component: 3 } as const;
const TOTAL_EXTENSION_SLOTS = Object.values(SLOT_LIMITS).reduce((sum, limit) => sum + limit, 0);
const KINDS = ["panel", "overlay", "component"] as const;
const INSTALL_TYPES = ["panel", "overlay", "component", "mobile"] as const;
const PREFIX = "TWITCH_USER_EXTRAS_";

export const TWITCH_EXTENSIONS_READ_SCOPE_OPTIONS = ["user:read:broadcast", "user:edit:broadcast", "channel:manage:extensions"] as const;
export const TWITCH_EXTENSIONS_WRITE_SCOPE_OPTIONS = ["user:edit:broadcast", "channel:manage:extensions"] as const;
export const TWITCH_WHISPERS_SCOPE = "user:manage:whispers";

type Context = { clientId: string; accessToken: string; broadcasterId: string; beforeProviderRead?:()=>Promise<void>; beforeProviderWrite?:()=>Promise<void> };
export type TwitchExtensionKind = typeof KINDS[number];
export type TwitchInstalledExtension = { id: string; version: string; name: string; canActivate: boolean; types: (typeof INSTALL_TYPES[number])[] };
type ExpectedExtension = { id: string; version: string; x?: number; y?: number };
export type TwitchExtensionSlot = { kind: TwitchExtensionKind; slot: number } & ({ active: false } | ({ active: true; name: string } & ExpectedExtension));
export type TwitchExtensionUpdate = { kind: TwitchExtensionKind; slot: number; expected: ExpectedExtension; operation: { type: "deactivate" } | { type: "replace"; id: string; version: string } };
export type TwitchUserAuthorization = { hasAuthorized: boolean; scopes: string[] };
type Method = "GET" | "POST" | "PUT";

function record(value: unknown): Record<string, unknown> | null { return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null; }
function ownKeys(value: Record<string, unknown>, ...allowed: string[]) { return Object.keys(value).every(key => allowed.includes(key)); }
function str(value: unknown, max: number): value is string { return typeof value === "string" && value.length > 0 && value.length <= max && !CONTROL.test(value); }
function extensionId(value: unknown): value is string { return typeof value === "string" && EXT_ID.test(value); }
function version(value: unknown): value is string { return typeof value === "string" && VERSION.test(value); }
function userId(value: unknown): value is string { return typeof value === "string" && USER_ID.test(value); }
function credential(value: unknown): value is string { return typeof value === "string" && CREDENTIAL.test(value); }
function kind(value: unknown): value is TwitchExtensionKind { return typeof value === "string" && KINDS.includes(value as TwitchExtensionKind); }
function position(value: unknown): value is number { return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= 2_147_483_647; }
const error = (code: string) => new Error(PREFIX + code);
const invalid = () => error("INVALID_REQUEST");
const malformed = (write = false) => error(write ? "RESULT_UNCONFIRMED" : "INVALID_RESPONSE");
function validateContext(input: Context) {
  if (!credential(input.clientId) || !credential(input.accessToken) || !userId(input.broadcasterId)) throw invalid();
}
function safeError(status: number, write: boolean) {
  if (status === 401) return error("AUTHORIZATION_FAILED");
  if (status === 403) return error("FORBIDDEN");
  if (status === 404) return error("NOT_FOUND");
  if (status === 409) return error("CONFLICT");
  if (status === 429) return error("RATE_LIMITED");
  if (status === 400 || status === 422) return error("PROVIDER_REJECTED");
  return error(write ? "RESULT_UNCONFIRMED" : "UNAVAILABLE");
}
async function request(input: Context, path: string, method: Method, query: Record<string, string>, expected: number, body?: unknown): Promise<Response> {
  const url = new URL(`${HELIX}/${path}`);
  for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
  if(method==="GET")await input.beforeProviderRead?.();
  else await input.beforeProviderWrite?.();
  let response: Response;
  try { response = await fetch(url, {
    method, redirect: "manual", signal: AbortSignal.timeout(4_000),
    headers: { "Client-Id": input.clientId, Authorization: `Bearer ${input.accessToken}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  }); } catch { throw error(method === "GET" ? "UNAVAILABLE" : "RESULT_UNCONFIRMED"); }
  if (response.status !== expected) throw safeError(response.status, method !== "GET");
  return response;
}
async function json(response: Response, write = false): Promise<Record<string, unknown>> {
  try { const body = record(await response.json()); if (body) return body; } catch { /* don't expose provider diagnostics */ }
  throw malformed(write);
}

// Both extension reads omit the user_id parameter. Twitch derives the account
// from the site-owner user token, even where an app token could read other users.
export async function readTwitchInstalledExtensions(input: Context): Promise<{ items: TwitchInstalledExtension[] }> {
  validateContext(input);
  const body = await json(await request(input, "users/extensions/list", "GET", {}, 200));
  if (!Array.isArray(body.data) || body.data.length > 500) throw malformed();
  const ids = new Set<string>();
  const items = body.data.map((value): TwitchInstalledExtension => {
    const row = record(value);
    if (!row || !extensionId(row.id) || !version(row.version) || !str(row.name, 512) || typeof row.can_activate !== "boolean" || !Array.isArray(row.type) || row.type.length < 1 || row.type.length > INSTALL_TYPES.length ||
      row.type.some(type => typeof type !== "string" || !INSTALL_TYPES.includes(type as typeof INSTALL_TYPES[number])) || new Set(row.type).size !== row.type.length) throw malformed();
    const key = `${row.id}:${row.version}`;
    if (ids.has(key)) throw malformed();
    ids.add(key);
    return { id: row.id, version: row.version, name: row.name, canActivate: row.can_activate, types: row.type };
  });
  return { items };
}

function slotsFrom(body: Record<string, unknown>, write = false): TwitchExtensionSlot[] {
  const data = record(body.data);
  if (!data || !ownKeys(data, ...KINDS)) throw malformed(write);
  const slots: TwitchExtensionSlot[] = [];
  for (const k of KINDS) {
    // Missing slot data is not known inactive. Never infer default state from
    // a response that omitted a category or key.
    if (data[k] === undefined) continue;
    const group = record(data[k]);
    if (!group || !ownKeys(group, ...Array.from({ length: SLOT_LIMITS[k] }, (_, i) => String(i + 1)))) throw malformed(write);
    for (let slot = 1; slot <= SLOT_LIMITS[k]; slot++) {
      if (group[String(slot)] === undefined) continue;
      const row = record(group[String(slot)]);
      if (!row || typeof row.active !== "boolean") throw malformed(write);
      if (!row.active) { slots.push({ kind: k, slot, active: false }); continue; }
      if (!extensionId(row.id) || !version(row.version) || !str(row.name, 512)) throw malformed(write);
      if (k === "component" && (!position(row.x) || !position(row.y))) throw malformed(write);
      slots.push({ kind: k, slot, active: true, id: row.id, version: row.version, name: row.name, ...(k === "component" ? { x: row.x as number, y: row.y as number } : {}) });
    }
  }
  return slots;
}
export async function readTwitchActiveExtensions(input: Context): Promise<{ slots: TwitchExtensionSlot[] }> {
  validateContext(input);
  const slots = slotsFrom(await json(await request(input, "users/extensions", "GET", {}, 200)));
  if (slots.length === 0) throw malformed();
  return { slots };
}

export function normalizeTwitchExtensionUpdate(value: unknown): TwitchExtensionUpdate | null {
  const row = record(value);
  if (!row || !ownKeys(row, "kind", "slot", "expected", "operation") || !kind(row.kind) || typeof row.slot !== "number" || !Number.isInteger(row.slot) || row.slot < 1 || row.slot > SLOT_LIMITS[row.kind]) return null;
  const expected = record(row.expected), op = record(row.operation);
  if (!expected || !op || !extensionId(expected.id) || !version(expected.version)) return null;
  const current: ExpectedExtension = { id: expected.id, version: expected.version };
  if (row.kind === "component") {
    if (!ownKeys(expected, "id", "version", "x", "y") || !position(expected.x) || !position(expected.y)) return null;
    current.x = expected.x; current.y = expected.y;
  } else if (!ownKeys(expected, "id", "version")) return null;
  if (op.type === "deactivate" && ownKeys(op, "type")) return { kind: row.kind, slot: row.slot, expected: current, operation: { type: "deactivate" } };
  if (op.type === "replace" && ownKeys(op, "type", "id", "version") && extensionId(op.id) && version(op.version) && (op.id !== current.id || op.version !== current.version))
    return { kind: row.kind, slot: row.slot, expected: current, operation: { type: "replace", id: op.id, version: op.version } };
  return null;
}

// Scoped single-slot update, not arbitrary extension configuration. Twitch's
// active read may hide unpublished extensions, so absent/inactive slots cannot
// be established as unoccupied. Only replace/deactivate a currently visible
// active slot, and only use an extension verified from owner's installed list.
// Twitch offers no conditional PUT: the fresh read narrows, but cannot eliminate,
// concurrent external changes. Never automatically repeat a mutation.
export async function updateTwitchUserExtension(input: Context & { update: unknown; strictTenantReplacement?: boolean }): Promise<{ updated: true; slot: TwitchExtensionSlot }> {
  validateContext(input);
  const update = normalizeTwitchExtensionUpdate(input.update);
  if (!update) throw invalid();
  const { kind: k, slot, expected, operation } = update;
  const { slots } = await readTwitchActiveExtensions(input);
  const exactSlot = (rows:TwitchExtensionSlot[]) => {
    const current = rows.find(row => row.kind === k && row.slot === slot);
    if (!current?.active || current.id !== expected.id || current.version !== expected.version || current.x !== expected.x || current.y !== expected.y) throw error("CONFLICT");
    return current;
  };
  const current = exactSlot(slots);
  let detail: Record<string, unknown> = { active: false };
  if (operation.type === "replace") {
    const { items } = await readTwitchInstalledExtensions(input);
    const installed = items.find(item => item.id === operation.id && item.version === operation.version);
    // Twitch's duplicate activation semantics are last-write-wins. Do not
    // implicitly move an already-active extension out of another slot.
    const replacementAvailable = (rows:TwitchExtensionSlot[]) => {
      // Staged tenant writes must not activate a different ID when any slot
      // may hide an unpublished extension. Twitch duplicate activation could
      // otherwise silently displace that hidden slot. Changing the visible
      // current ID's version does not introduce a new duplicate identity.
      const safeCoverage=input.strictTenantReplacement
        ? operation.id===current.id || rows.length===TOTAL_EXTENSION_SLOTS&&rows.every(row=>row.active)
        : rows.length===TOTAL_EXTENSION_SLOTS;
      return safeCoverage&&!rows.some(row=>row.active&&row.id===operation.id&&(row.kind!==k||row.slot!==slot));
    };
    if (!installed?.canActivate || !installed.types.includes(k) || !replacementAvailable(slots)) throw error("CONFLICT");
    // The exact staged route rechecks the visible slots after the additional
    // installed-list await. Still not a CAS: Twitch has no conditional PUT.
    if(input.strictTenantReplacement){
      const {slots:latest}=await readTwitchActiveExtensions(input);
      exactSlot(latest);
      if(!replacementAvailable(latest))throw error("CONFLICT");
    }
    detail = { active: true, id: installed.id, version: installed.version, ...(k === "component" ? { x: current.x, y: current.y } : {}) };
  }
  const response = await request(input, "users/extensions", "PUT", {}, 200, { data: { [k]: { [String(slot)]: detail } } });
  const result = slotsFrom(await json(response, true), true).find(row => row.kind === k && row.slot === slot);
  if (!result || (operation.type === "deactivate" ? result.active : !result.active || result.id !== operation.id || result.version !== operation.version || result.x !== current.x || result.y !== current.y)) throw malformed(true);
  return { updated: true, slot: result };
}

export function normalizeTwitchWhisper(value: unknown): { targetUserId: string; message: string } | null {
  const row = record(value);
  if (!row || !ownKeys(row, "targetUserId", "message") || !userId(row.targetUserId) || typeof row.message !== "string" || row.message.length > 1000 || CONTROL.test(row.message)) return null;
  const message = row.message.normalize("NFC").trim();
  // 500 chars is the conservative Twitch limit for new contacts. Reject
  // instead of relying on provider truncation; no automatic whisper batches.
  if (!message || [...message].length > 500) return null;
  return { targetUserId: row.targetUserId, message };
}

// Manual, explicitly confirmed private message only. Twitch may silently drop a
// whisper even with HTTP 204, so never claim delivery, retry or echo content.
export async function sendTwitchWhisper(input: Context & { targetUserId: unknown; message: unknown }): Promise<{ accepted: true; deliveryConfirmed: false }> {
  validateContext(input);
  const whisper = normalizeTwitchWhisper({ targetUserId: input.targetUserId, message: input.message });
  if (!whisper || whisper.targetUserId === input.broadcasterId) throw invalid();
  await request(input, "whispers", "POST", { from_user_id: input.broadcasterId, to_user_id: whisper.targetUserId }, 204, { message: whisper.message });
  return { accepted: true, deliveryConfirmed: false };
}

async function boundedAuthorizationJSON(response:Response):Promise<Record<string,unknown>>{
 const limit=64*1024,declared=response.headers.get("content-length");
 if(declared!==null&&(!/^\d{1,8}$/u.test(declared)||Number(declared)>limit)){void response.body?.cancel().catch(()=>undefined);throw malformed();}
 if(!response.body)throw malformed();
 const reader=response.body.getReader(),bytes=new Uint8Array(limit);let used=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;if(used+value.byteLength>limit){void reader.cancel().catch(()=>undefined);throw malformed();}bytes.set(value,used);used+=value.byteLength;}
  const value=record(JSON.parse(new TextDecoder("utf-8",{fatal:true,ignoreBOM:false}).decode(bytes.subarray(0,used))));if(value)return value;
 }catch{throw malformed();}finally{reader.releaseLock();}
 throw malformed();
}

// Read app authorization only for the already-verified owner ID, using server
// app credentials. This is diagnostic information, NOT authorization to bypass
// the existing site-owned user-token grant checks for mutations.
export async function readTwitchUserAuthorization(input: { clientId: string; clientSecret: string; broadcasterId: string; beforeProviderRead?:()=>Promise<void>; siteScopes?:readonly string[] }): Promise<TwitchUserAuthorization> {
  if (!credential(input.clientId) || !credential(input.clientSecret) || !userId(input.broadcasterId)) throw invalid();
  await input.beforeProviderRead?.();
  let response: Response;
  try { response = await fetch(TOKEN_URL, { method: "POST", redirect: "manual", signal: AbortSignal.timeout(4_000),
    headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: input.clientId, client_secret: input.clientSecret, grant_type: "client_credentials" }) }); }
  catch { throw error("UNAVAILABLE"); }
  if (response.status !== 200) {
    if (response.status === 400 || response.status === 401) throw error("AUTHORIZATION_FAILED");
    throw safeError(response.status, false);
  }
  const token = await boundedAuthorizationJSON(response);
  if (!credential(token.access_token) || typeof token.expires_in !== "number" || !Number.isSafeInteger(token.expires_in) || token.expires_in < 1 || typeof token.token_type !== "string" || token.token_type.toLowerCase() !== "bearer") throw malformed();
  const context = { clientId: input.clientId, accessToken: token.access_token, broadcasterId: input.broadcasterId, beforeProviderRead:input.beforeProviderRead };
  const body = await boundedAuthorizationJSON(await request(context, "authorization/users", "GET", { user_id: input.broadcasterId }, 200));
  if (!Array.isArray(body.data) || body.data.length !== 1) throw malformed();
  const row = record(body.data[0]);
  if (!row || row.user_id !== input.broadcasterId || typeof row.has_authorized !== "boolean" || !Array.isArray(row.scopes) || row.scopes.length > 256 || row.scopes.some(scope => typeof scope !== "string" || !/^[a-z0-9_]+(?::[a-z0-9_]+){1,3}$/u.test(scope) || scope.length > 128) || (!row.has_authorized && row.scopes.length)) throw malformed();
  // Twitch's application authorization is app-wide. A tenant-facing
  // diagnostic may show only scopes belonging to its exact local grant.
  const scopes=[...new Set<string>(row.scopes)];
  return { hasAuthorized: row.has_authorized, scopes: input.siteScopes===undefined?scopes:scopes.filter(scope=>input.siteScopes!.includes(scope)) };
}

export type TwitchUserExtraAction = ({ action: "whisper" } & { targetUserId: string; message: string }) | { action: "update-extension"; update: TwitchExtensionUpdate };
export function normalizeTwitchUserExtraAction(value: unknown): TwitchUserExtraAction | null {
  const row = record(value);
  if (!row) return null;
  if (row.action === "whisper" && ownKeys(row, "action", "targetUserId", "message")) {
    const whisper = normalizeTwitchWhisper({ targetUserId: row.targetUserId, message: row.message });
    return whisper ? { action: "whisper", ...whisper } : null;
  }
  if (row.action === "update-extension" && ownKeys(row, "action", "update")) {
    const update = normalizeTwitchExtensionUpdate(row.update);
    return update ? { action: "update-extension", update } : null;
  }
  return null;
}
