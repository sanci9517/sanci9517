/** Owner-bound channel policy settings. The route must enforce ownership,
 * granted user scopes, same-origin confirmation and audit intent before writes.
 * Official contract: https://dev.twitch.tv/docs/api/reference/channels/
 */
const HELIX_CHANNELS = "https://api.twitch.tv/helix/channels";
const ID = /^\d{1,32}$/u;
const AUTH_VALUE = /^[A-Za-z0-9_.-]{1,2048}$/u;
const MAX_RESPONSE_BYTES = 131_072;
// ISO 639-1 two-letter codes. Twitch itself only supports a subset; its
// documented 400 response is authoritative for account/service eligibility.
const LANGUAGES = new Set("aa ab ae af ak am an ar as av ay az ba be bg bh bi bm bn bo br bs ca ce ch co cr cs cu cv cy da de dv dz ee el en eo es et eu fa ff fi fj fo fr fy ga gd gl gn gu gv ha he hi ho hr ht hu hy hz ia id ie ig ii ik io is it iu ja jv ka kg ki kj kk kl km kn ko kr ks ku kv kw ky la lb lg li ln lo lt lu lv mg mh mi mk ml mn mr ms mt my na nb nd ne ng nl nn no nr nv ny oc oj om or os pa pi pl ps pt qu rm rn ro ru rw sa sc sd se sg si sk sl sm sn so sq sr ss st su sv sw ta te tg th ti tk tl tn to tr ts tt tw ty ug uk ur uz ve vi vo wa wo xh yi yo za zh zu other".split(" "));

export const TWITCH_CHANNEL_POLICY_WRITE_SCOPES = ["channel:manage:broadcast", "user:edit:broadcast"] as const;
export const TWITCH_MUTABLE_CLASSIFICATION_LABELS = [
  "DebatedSocialIssuesAndPolitics", "DrugsIntoxication", "SexualThemes", "ViolentGraphic", "Gambling", "ProfanityVulgarity"
] as const;
export type TwitchMutableClassificationLabel = typeof TWITCH_MUTABLE_CLASSIFICATION_LABELS[number];
export type TwitchClassificationLabel = TwitchMutableClassificationLabel | "MatureGame";
export type TwitchChannelPolicy = {
  language: string;
  delaySeconds: number;
  classificationLabels: TwitchClassificationLabel[];
  brandedContent: boolean;
};
export type TwitchChannelPolicyAction =
  | { action: "set-language"; language: string }
  | { action: "set-delay"; delaySeconds: number }
  | { action: "set-label"; labelId: TwitchMutableClassificationLabel; enabled: boolean }
  | { action: "set-branded-content"; enabled: boolean };
type Context = { clientId: string; accessToken: string; broadcasterId: string; beforeProviderRead?:()=>Promise<void>; beforeProviderWrite?:()=>Promise<void> };

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}
function only(row: Record<string, unknown>, ...keys: string[]) {
  return Object.keys(row).length === keys.length && keys.every(key => Object.hasOwn(row, key));
}
function language(value: unknown): value is string { return typeof value === "string" && LANGUAGES.has(value); }
function delay(value: unknown): value is number { return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 900; }
function mutableLabel(value: unknown): value is TwitchMutableClassificationLabel {
  return typeof value === "string" && (TWITCH_MUTABLE_CLASSIFICATION_LABELS as readonly string[]).includes(value);
}
function anyLabel(value: unknown): value is TwitchClassificationLabel { return mutableLabel(value) || value === "MatureGame"; }
function invalidRequest(): never { throw new Error("TWITCH_CHANNEL_POLICY_INVALID_REQUEST"); }
function invalidResponse(): never { throw new Error("TWITCH_CHANNEL_POLICY_INVALID_RESPONSE"); }

/** A browser observation is only a compare-and-dispatch precondition,
 * never authority. Exact fields and known provider labels only. */
export function normalizeTwitchChannelPolicySnapshot(value:unknown):TwitchChannelPolicy|null{
  const row=record(value);
  if(!row||!only(row,"language","delaySeconds","classificationLabels","brandedContent")||
     !language(row.language)||!delay(row.delaySeconds)||typeof row.brandedContent!=="boolean"||
     !Array.isArray(row.classificationLabels)||row.classificationLabels.length>7||
     !row.classificationLabels.every(anyLabel)||new Set(row.classificationLabels).size!==row.classificationLabels.length)return null;
  return {language:row.language,delaySeconds:row.delaySeconds,classificationLabels:[...row.classificationLabels],brandedContent:row.brandedContent};
}
export function sameTwitchChannelPolicy(a:TwitchChannelPolicy,b:TwitchChannelPolicy):boolean{
  return a.language===b.language&&a.delaySeconds===b.delaySeconds&&a.brandedContent===b.brandedContent&&
    a.classificationLabels.length===b.classificationLabels.length&&a.classificationLabels.every(label=>b.classificationLabels.includes(label));
}

export function normalizeTwitchChannelPolicyAction(value: unknown): TwitchChannelPolicyAction | null {
  const row = record(value);
  if (!row) return null;
  switch (row.action) {
    case "set-language":
      return only(row, "action", "language") && language(row.language) ? { action: row.action, language: row.language } : null;
    case "set-delay":
      return only(row, "action", "delaySeconds") && delay(row.delaySeconds) ? { action: row.action, delaySeconds: row.delaySeconds } : null;
    case "set-label":
      return only(row, "action", "labelId", "enabled") && mutableLabel(row.labelId) && typeof row.enabled === "boolean" ? { action: row.action, labelId: row.labelId, enabled: row.enabled } : null;
    case "set-branded-content":
      return only(row, "action", "enabled") && typeof row.enabled === "boolean" ? { action: row.action, enabled: row.enabled } : null;
    default: return null;
  }
}

function providerError(status: number, write: boolean): never {
  if (status === 400 || status === 422) throw new Error("TWITCH_CHANNEL_POLICY_PROVIDER_REJECTED");
  if (status === 401) throw new Error("TWITCH_CHANNEL_POLICY_AUTHORIZATION_FAILED");
  if (status === 403) throw new Error("TWITCH_CHANNEL_POLICY_FORBIDDEN");
  if (status === 404) throw new Error("TWITCH_CHANNEL_POLICY_NOT_FOUND");
  if (status === 409) throw new Error("TWITCH_CHANNEL_POLICY_CONFLICT");
  if (status === 429) throw new Error("TWITCH_CHANNEL_POLICY_RATE_LIMITED");
  throw new Error(write ? "TWITCH_CHANNEL_POLICY_RESULT_UNCONFIRMED" : "TWITCH_CHANNEL_POLICY_UNAVAILABLE");
}

async function request(input: Context, writeBody?: Record<string, unknown>): Promise<Response> {
  if (typeof input.broadcasterId !== "string" || !ID.test(input.broadcasterId) ||
      typeof input.clientId !== "string" || !AUTH_VALUE.test(input.clientId) ||
      typeof input.accessToken !== "string" || !AUTH_VALUE.test(input.accessToken)) invalidRequest();
  const url = new URL(HELIX_CHANNELS);
  url.searchParams.set("broadcaster_id", input.broadcasterId);
  if(writeBody)await input.beforeProviderWrite?.();
  else await input.beforeProviderRead?.();
  let response: Response;
  try {
    response = await fetch(url, {
      method: writeBody ? "PATCH" : "GET",
      headers: { "Client-Id": input.clientId, Authorization: `Bearer ${input.accessToken}`, ...(writeBody ? { "Content-Type": "application/json" } : {}) },
      ...(writeBody ? { body: JSON.stringify(writeBody) } : {}),
      redirect: "manual", signal: AbortSignal.timeout(4_000)
    });
  } catch {
    // A transport failure may happen after a mutation was applied. Do not retry.
    throw new Error(writeBody ? "TWITCH_CHANNEL_POLICY_RESULT_UNCONFIRMED" : "TWITCH_CHANNEL_POLICY_UNAVAILABLE");
  }
  if (response.status !== (writeBody ? 204 : 200)) providerError(response.status, Boolean(writeBody));
  return response;
}
async function boundedJSON(response: Response): Promise<unknown> {
  const size = response.headers.get("content-length");
  if (size !== null && (!/^\d+$/u.test(size) || Number(size) > MAX_RESPONSE_BYTES)) invalidResponse();
  if (!response.body) invalidResponse();
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false });
  let bytes = 0, content = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_RESPONSE_BYTES) invalidResponse();
      content += decoder.decode(value, { stream: true });
    }
    return JSON.parse(content + decoder.decode());
  } catch {
    try { await reader.cancel(); } catch { /* No retry. */ }
    return invalidResponse();
  } finally { reader.releaseLock(); }
}

export async function readTwitchChannelPolicy(input: Context): Promise<TwitchChannelPolicy> {
  const body = record(await boundedJSON(await request(input)));
  if (!body || !Array.isArray(body.data) || body.data.length > 1) invalidResponse();
  if (!body.data.length) throw new Error("TWITCH_CHANNEL_POLICY_NOT_FOUND");
  const row = record(body.data[0]);
  if (!row || row.broadcaster_id !== input.broadcasterId || !language(row.broadcaster_language) || !delay(row.delay) ||
      typeof row.is_branded_content !== "boolean" || !Array.isArray(row.content_classification_labels) ||
      row.content_classification_labels.length > 7 || !row.content_classification_labels.every(anyLabel) ||
      new Set(row.content_classification_labels).size !== row.content_classification_labels.length) invalidResponse();
  return {
    language: row.broadcaster_language,
    delaySeconds: row.delay,
    classificationLabels: [...row.content_classification_labels],
    brandedContent: row.is_branded_content
  };
}

export async function executeTwitchChannelPolicyAction(input: Context & { action: unknown }): Promise<{ok: true}> {
  const action = normalizeTwitchChannelPolicyAction(input.action);
  if (!action) invalidRequest();
  switch (action.action) {
    case "set-language": await request(input, { broadcaster_language: action.language }); break;
    // Do not infer eligibility from a zero delay: Twitch checks Partner status.
    case "set-delay": await request(input, { delay: action.delaySeconds }); break;
    // Single-label mutation. MatureGame is explicitly not writable.
    case "set-label": await request(input, { content_classification_labels: [{ id: action.labelId, is_enabled: action.enabled }] }); break;
    case "set-branded-content": await request(input, { is_branded_content: action.enabled }); break;
  }
  return { ok: true };
}
