/** Read-only Helix resources for the connected broadcaster. No caller-supplied
 * URL, token-derived identity, arbitrary path, or automatic pagination. Routes
 * must verify site ownership and granted scope before using this dispatcher.
 * Official contracts: https://dev.twitch.tv/docs/api/reference/{chat,charity,
 * hype-train,channels,games,search,teams,streams,bits,users,subscriptions,ccls,extensions}
 */
const HELIX = "https://api.twitch.tv/helix";
const ID = /^\d{1,32}$/u;
const LOGIN = /^[a-zA-Z0-9_]{1,25}$/u;
const OPAQUE_ID = /^[a-zA-Z0-9._:-]{1,128}$/u;
const EXTENSION_ID = /^[A-Za-z0-9_-]{1,128}$/u;
const EXTENSION_VERSION = /^[A-Za-z0-9][A-Za-z0-9._+-]{0,127}$/u;
const CONTROL = /[\u0000-\u001f\u007f]/u;
const MAX_CURSOR = 4096;
const FIRST = 20;
const MAX_ROWS = 4096;
const MAX_BODY_BYTES = 4_194_304;
export const TWITCH_DISCOVERY_SCOPES = Object.freeze({
  "channel-emotes": null,
  "global-emotes": null,
  "user-emotes": "user:read:emotes",
  "emote-sets": null,
  "channel-badges": null,
  "global-badges": null,
  "chat-color": null,
  charity: "channel:read:charity",
  "charity-donations": "channel:read:charity",
  "hype-train": "channel:read:hype_train",
  "channel-editors": "channel:read:editors",
  "top-games": null,
  games: null,
  "search-channels": null,
  "channel-teams": null,
  team: null,
  "followed-channels": "user:read:follows",
  "followed-streams": "user:read:follows",
  cheermotes: null,
  "bits-leaderboard": "bits:read",
  "custom-power-ups": "bits:read",
  streams: null,
  "streams-by-id": null,
  users: null,
  "users-by-id": null,
  "check-subscription": "user:read:subscriptions",
  "content-labels": null,
  "released-extension": null,
  "extension-live-channels": null
} as const);
export type TwitchDiscoveryKind = keyof typeof TWITCH_DISCOVERY_SCOPES;
const BITS_PERIODS = ["all", "day", "week", "month", "year"] as const;
type BitsPeriod = typeof BITS_PERIODS[number];
type BitsLeaderboardQuery = { period: BitsPeriod; count: string; start?: string; userId?: string };
type BitsLeaderboardSummary = { period: BitsPeriod; windowStart: string | null; windowEnd: string | null; returnedCount: number };
export type TwitchDiscoveryResult = { items: Record<string, unknown>[]; nextCursor: string | null; leaderboard?: BitsLeaderboardSummary };
// Twitch's documented Get Bits Leaderboard filters. Date-only inputs are
// Twitch reporting dates (PST), not the browser/server's local timezone.
export function normalizeTwitchLeaderboardQuery(value: unknown): BitsLeaderboardQuery | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (Object.keys(row).some(key => !["period","count","start","userId"].includes(key))) return null;
  const period = row.period === undefined ? "all" : row.period;
  const count = row.count === undefined ? String(FIRST) : row.count;
  if (typeof period !== "string" || !BITS_PERIODS.includes(period as BitsPeriod) ||
    typeof count !== "string" || !/^(?:[1-9]|[1-9]\d|100)$/u.test(count)) return null;
  if (period === "all" ? row.start !== undefined : typeof row.start !== "string" || !/^\d{4}-\d{2}-\d{2}$/u.test(row.start)) return null;
  if (typeof row.start === "string") {
    const timestamp = new Date(row.start + "T08:00:00Z");
    if (!Number.isFinite(timestamp.getTime()) || timestamp.toISOString().slice(0,10) !== row.start) return null;
  }
  if (row.userId !== undefined && (typeof row.userId !== "string" || !ID.test(row.userId))) return null;
  return {period:period as BitsPeriod,count,...(typeof row.start === "string" ? {start:row.start} : {}),...(typeof row.userId === "string" ? {userId:row.userId} : {})};
}
export function isTwitchDiscoveryKind(value: unknown): value is TwitchDiscoveryKind {
  return typeof value === "string" && Object.hasOwn(TWITCH_DISCOVERY_SCOPES, value);
}
const PAGINATED = new Set<TwitchDiscoveryKind>(["user-emotes", "charity-donations", "top-games", "search-channels", "followed-channels", "followed-streams", "extension-live-channels"]);
const PATHS: Record<TwitchDiscoveryKind, string> = {
  "channel-emotes": "/chat/emotes", "global-emotes": "/chat/emotes/global", "user-emotes": "/chat/emotes/user", "emote-sets": "/chat/emotes/set",
  "channel-badges": "/chat/badges", "global-badges": "/chat/badges/global", "chat-color": "/chat/color", charity: "/charity/campaigns", "charity-donations": "/charity/donations", "hype-train": "/hypetrain/status", "channel-editors": "/channels/editors", "top-games": "/games/top", games: "/games", "search-channels": "/search/channels", "channel-teams": "/teams/channel", team: "/teams", "followed-channels": "/channels/followed", "followed-streams": "/streams/followed", cheermotes: "/bits/cheermotes", "bits-leaderboard": "/bits/leaderboard", "custom-power-ups": "/bits/custom_power_ups", streams: "/streams", "streams-by-id": "/streams", users: "/users", "users-by-id": "/users", "check-subscription": "/subscriptions/user", "content-labels": "/content_classification_labels", "released-extension": "/extensions/released", "extension-live-channels": "/extensions/live"
};
function invalidRequest(): never { throw new Error("TWITCH_DISCOVERY_INVALID_REQUEST"); }
function invalidResponse(): never { throw new Error("TWITCH_DISCOVERY_INVALID_RESPONSE"); }
function cursor(value: unknown): string | null | undefined {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || value.length > MAX_CURSOR || CONTROL.test(value)) return undefined;
  return value;
}
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return invalidResponse();
  return value as Record<string, unknown>;
}
function array(value: unknown, max = MAX_ROWS): unknown[] {
  if (!Array.isArray(value) || value.length > max) return invalidResponse();
  return value;
}
function str(value: unknown, max = 256, empty = false) {
  if (typeof value !== "string" || value.length > max || (!empty && !value.trim()) || CONTROL.test(value)) return invalidResponse();
  return value;
}
// Twitch's documented label descriptions may contain line breaks. Normalize
// display whitespace before validating; other control characters still fail.
function paragraph(value: unknown, max: number) {
  if (typeof value !== "string" || value.length > max) return invalidResponse();
  return str(value.replace(/[\r\n\t ]+/gu, " ").trim(), max, true);
}
function id(value: unknown, pattern = ID): string {
  if (typeof value !== "string" || !pattern.test(value)) return invalidResponse();
  return value;
}
function number(value: unknown, max = Number.MAX_SAFE_INTEGER): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0 || value > max) return invalidResponse();
  return value;
}
function bool(value: unknown): boolean {
  if (typeof value !== "boolean") return invalidResponse();
  return value;
}
function date(value: unknown): string {
  const text = str(value, 48);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/u.test(text) || !Number.isFinite(Date.parse(text))) return invalidResponse();
  return new Date(text).toISOString();
}
function optionalDate(value: unknown) { return value === "" || value === null ? null : date(value); }
function textList(value: unknown, max = 20, length = 64) { return array(value, max).map(x => str(x, length)); }
// Images are safe, display-only Twitch CDN resources. Never fetch a provider URL
// from the Worker; do not project arbitrary external URLs, including team HTML.
function image(value: unknown, template = false, cheer = false): string | null {
  if (value === null || value === "") return null;
  const src = str(value, 2048);
  const candidate = template ? src.replaceAll("{width}", "320").replaceAll("{height}", "440") : src;
  try {
    const url = new URL(candidate);
    if (url.protocol !== "https:" || url.username || url.password || url.port || url.search || url.hash || (url.hostname !== "static-cdn.jtvnw.net" && !(cheer && url.hostname === "d3aqoihi2n8ty8.cloudfront.net" && url.pathname.startsWith("/actions/")))) return null;
    return url.href;
  } catch { return null; }
}
function own(value: unknown, broadcasterId: string) { if (value !== broadcasterId) invalidResponse(); }
function emote(row: Record<string, unknown>, kind: TwitchDiscoveryKind) {
  const emoteId = id(row.id, /^[A-Za-z0-9_-]{1,128}$/u);
  const formats = textList(row.format, 2);
  const themes = textList(row.theme_mode, 2);
  const scales = textList(row.scale, 3);
  if (!formats.length || !themes.length || !scales.length || formats.some(x => !["static", "animated"].includes(x)) || themes.some(x => !["dark", "light"].includes(x)) || scales.some(x => !["1.0", "2.0", "3.0"].includes(x))) return invalidResponse();
  const format = formats.includes("static") ? "static" : "animated";
  const theme = themes.includes("dark") ? "dark" : "light";
  const scale = scales.includes("2.0") ? "2.0" : scales[0];
  return { id: emoteId, name: str(row.name, 128), formats, themes, scales,
    imageUrl: `https://static-cdn.jtvnw.net/emoticons/v2/${emoteId}/${format}/${theme}/${scale}`,
    ...(kind === "global-emotes" ? {} : { emoteType: str(row.emote_type, 64, true), emoteSetId: row.emote_set_id === "" ? null : id(row.emote_set_id, OPAQUE_ID) }),
    ...(row.tier === undefined ? {} : { tier: str(row.tier, 32, true) }),
    ...(row.owner_id === undefined ? {} : { ownerId: row.owner_id === "" ? null : id(row.owner_id) }) };
}
function badge(row: Record<string, unknown>) {
  return { setId: str(row.set_id, 128), versions: array(row.versions, MAX_ROWS).map(value => {
    const v = record(value);
    return { id: str(v.id, 128), title: str(v.title, 256, true), imageUrl: image(v.image_url_2x) };
  }) };
}
function money(value: unknown) {
  const row = record(value);
  return { value: number(row.value), decimalPlaces: number(row.decimal_places, 9), currency: id(row.currency, /^[A-Z]{3}$/u) };
}
function hypeRecord(value: unknown) {
  if (value === null) return null;
  const row = record(value);
  return { level: number(row.level), total: number(row.total), achievedAt: date(row.achieved_at) };
}
function hype(row: Record<string, unknown>, broadcasterId: string) {
  let current = null;
  if (row.current !== null) {
    const c = record(row.current);
    own(c.broadcaster_user_id, broadcasterId);
    current = { id: id(c.id, OPAQUE_ID), level: number(c.level), total: number(c.total), progress: number(c.progress), goal: number(c.goal),
      startedAt: date(c.started_at), expiresAt: date(c.expires_at), type: str(c.type, 64), shared: bool(c.is_shared_train) };
  }
  return { current, allTimeHigh: hypeRecord(row.all_time_high), sharedAllTimeHigh: hypeRecord(row.shared_all_time_high) };
}
function mapRow(kind: TwitchDiscoveryKind, value: unknown, broadcasterId: string, query: string): Record<string, unknown> {
  const row = record(value);
  switch (kind) {
    case "emote-sets": {
      if (!query.split(",").includes(String(row.emote_set_id))) return invalidResponse();
      return emote(row, kind);
    }
    case "channel-emotes": case "global-emotes": case "user-emotes": return emote(row, kind);
    case "channel-badges": case "global-badges": return badge(row);
    case "chat-color": {
      own(row.user_id, broadcasterId);
      return { id: id(row.user_id), name: str(row.user_name, 100), color: row.color === "" ? null : id(row.color, /^#[0-9a-f]{6}$/iu) };
    }
    case "charity": {
      own(row.broadcaster_id, broadcasterId);
      return { id: id(row.id, OPAQUE_ID), name: str(row.charity_name, 256), currentAmount: money(row.current_amount), targetAmount: money(row.target_amount) };
    }
    case "charity-donations": return { id: id(row.id, OPAQUE_ID), campaignId: id(row.campaign_id, OPAQUE_ID), amount: money(row.amount) };
    case "hype-train": return hype(row, broadcasterId);
    case "channel-editors": return { id: id(row.user_id), name: str(row.user_name, 100), createdAt: date(row.created_at) };
    case "games": case "top-games": {
      if (kind === "games") own(row.id, query);
      return { id: id(row.id), name: str(row.name, 256), imageUrl: image(row.box_art_url, true), igdbId: row.igdb_id === "" ? null : id(row.igdb_id) };
    }
    case "search-channels": return { id: id(row.id), login: id(row.broadcaster_login, /^\w{1,25}$/u), name: str(row.display_name, 100), gameId: row.game_id === "" ? null : id(row.game_id), gameName: str(row.game_name, 256, true), live: bool(row.is_live), title: str(row.title, 256, true), startedAt: optionalDate(row.started_at) };
    case "channel-teams": case "team": {
      if (kind === "channel-teams") own(row.broadcaster_id, broadcasterId);
      else own(row.id, query);
      return { id: id(row.id), name: str(row.team_name, 100), displayName: str(row.team_display_name, 256), createdAt: optionalDate(row.created_at), imageUrl: image(row.thumbnail_url) };
    }
    case "followed-channels": return { id: id(row.broadcaster_id), login: id(row.broadcaster_login, /^\w{1,25}$/u), name: str(row.broadcaster_name, 100), followedAt: date(row.followed_at) };
    case "streams": case "streams-by-id": {
      if (kind === "streams-by-id") own(row.user_id, query);
      else if (query) own(id(row.user_login, LOGIN).toLowerCase(), query.toLowerCase());
      else own(row.user_id, broadcasterId);
      // Same public field projection as the connected user's followed streams.
      return mapRow("followed-streams", row, broadcasterId, query);
    }
    case "users": case "users-by-id": {
      if (kind === "users-by-id") own(row.id, query);
      else own(id(row.login, LOGIN).toLowerCase(), query.toLowerCase());
      return { id: id(row.id), login: id(row.login, LOGIN), name: str(row.display_name, 100), broadcasterType: str(row.broadcaster_type, 32, true), createdAt: date(row.created_at), imageUrl: image(row.profile_image_url) };
    }
    case "check-subscription": {
      own(row.broadcaster_id, query);
      return { subscribed: true, broadcasterId: id(row.broadcaster_id), login: id(row.broadcaster_login, LOGIN), name: str(row.broadcaster_name, 100), tier: id(row.tier, /^(1000|2000|3000)$/u), isGift: bool(row.is_gift), ...(Object.hasOwn(row,"is_free_trial")?{isFreeTrial:bool(row.is_free_trial)}:{}) };
    }
    case "released-extension": {
      own(id(row.id, EXTENSION_ID), query);
      if (row.state !== "Released" || typeof row.configuration_location !== "string" || !["none", "hosted", "custom"].includes(row.configuration_location) || typeof row.subscriptions_support_level !== "string" || !["none", "optional"].includes(row.subscriptions_support_level)) return invalidResponse();
      // Only public catalog metadata. Never pass through executable view URLs,
      // privacy/support links, EBS details, secrets, or arbitrary nested data.
      return { id: query, name: str(row.name, 512), authorName: str(row.author_name, 256), version: id(row.version, EXTENSION_VERSION), state: "Released",
        summary: paragraph(row.summary, 1024), description: paragraph(row.description, 4096), bitsEnabled: bool(row.bits_enabled), canInstall: bool(row.can_install),
        configurationLocation: row.configuration_location, chatSupport: bool(row.has_chat_support), requestsIdentityLink: bool(row.request_identity_link), subscriptionsSupport: row.subscriptions_support_level };
    }
    case "extension-live-channels": return { id: id(row.broadcaster_id), name: str(row.broadcaster_name, 100), gameId: row.game_id === "" ? null : id(row.game_id), gameName: paragraph(row.game_name, 256), title: paragraph(row.title, 256) };
    case "content-labels": return { id: id(row.id, OPAQUE_ID), name: str(row.name, 256), description: paragraph(row.description, 4096) };
    case "bits-leaderboard": return { rank: number(row.rank), score: number(row.score), name: str(row.user_name, 100), login: id(row.user_login, LOGIN) };
    case "cheermotes": return { prefix: str(row.prefix, 128), type: str(row.type, 64), order: number(row.order), lastUpdated: date(row.last_updated), isCharitable: bool(row.is_charitable), tiers: array(row.tiers, 20).map(value => {
      const tier = record(value);
      const dark = record(record(tier.images).dark);
      const staticImages = record(dark.static);
      return { id: id(tier.id), minBits: number(tier.min_bits), color: id(tier.color, /^#[0-9a-f]{6}$/iu), canCheer: bool(tier.can_cheer), showInBitsCard: bool(tier.show_in_bits_card), imageUrl: image(staticImages["2"], false, true) };
    }) };
    case "custom-power-ups": {
      own(row.broadcaster_id, broadcasterId);
      const perStream = record(row.max_per_stream_setting), perUser = record(row.max_per_user_per_stream_setting), globalCooldown = record(row.global_cooldown_setting);
      return { id: id(row.id, OPAQUE_ID), title: str(row.title, 256), prompt: paragraph(row.prompt, 1024), bits: number(row.bits), imageUrl: image(record(row.image ?? row.default_image).url_2x), backgroundColor: id(row.background_color, /^#[0-9a-f]{6}$/iu), enabled: bool(row.is_enabled), userInputRequired: bool(row.is_user_input_required),
        maxPerStream: bool(perStream.is_enabled) ? number(perStream.max_per_stream) : null, maxPerUserPerStream: bool(perUser.is_enabled) ? number(perUser.max_per_user_per_stream) : null, cooldownSeconds: bool(globalCooldown.is_enabled) ? number(globalCooldown.global_cooldown_seconds) : null,
        paused: bool(row.is_paused), inStock: bool(row.is_in_stock), redeemedCurrentStream: row.redemptions_redeemed_current_stream === null ? null : number(row.redemptions_redeemed_current_stream), cooldownExpiresAt: optionalDate(row.cooldown_expires_at) };
    }
    case "followed-streams": return { id: id(row.id), userId: id(row.user_id), login: id(row.user_login, /^\w{1,25}$/u), name: str(row.user_name, 100), gameName: str(row.game_name, 256, true), title: str(row.title, 256, true), viewerCount: number(row.viewer_count), startedAt: date(row.started_at) };
  }
}
function errorCode(status: number): string {
  if (status === 401) return "TWITCH_DISCOVERY_AUTHORIZATION_FAILED";
  if (status === 403) return "TWITCH_DISCOVERY_FORBIDDEN";
  if (status === 429) return "TWITCH_DISCOVERY_RATE_LIMITED";
  if (status === 400) return "TWITCH_DISCOVERY_PROVIDER_REJECTED";
  if (status === 404) return "TWITCH_DISCOVERY_NOT_FOUND";
  return "TWITCH_DISCOVERY_UNAVAILABLE";
}
async function boundedBody(response: Response): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader) return invalidResponse();
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false });
  let size = 0, text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) { await reader.cancel(); return invalidResponse(); }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode()) as unknown;
  } catch { return invalidResponse(); }
}
export async function readTwitchDiscovery(input: { clientId: string; accessToken: string; broadcasterId: string; beforeProviderRead?:()=>Promise<void>; kind: TwitchDiscoveryKind; query?: unknown; cursor?: unknown; leaderboard?: unknown }): Promise<TwitchDiscoveryResult> {
  const { broadcasterId, kind } = input;
  if (!isTwitchDiscoveryKind(kind) || typeof broadcasterId !== "string" || !ID.test(broadcasterId)) return invalidRequest();
  const leaderboard = input.leaderboard === undefined ? undefined : normalizeTwitchLeaderboardQuery(input.leaderboard);
  if (input.leaderboard !== undefined && (kind !== "bits-leaderboard" || !leaderboard || input.query !== undefined || input.cursor !== undefined)) return invalidRequest();
  const after = cursor(input.cursor);
  if (after === undefined || (after && !PAGINATED.has(kind))) return invalidRequest();
  if (input.query != null && (typeof input.query !== "string" || input.query.length > 1024 || CONTROL.test(input.query))) return invalidRequest();
  const query = typeof input.query === "string" ? input.query.trim() : "";
  if (query.length > 1024 || CONTROL.test(query)) return invalidRequest();
  const url = new URL(HELIX + PATHS[kind]);
  switch (kind) {
    case "search-channels": if (query.length < 2 || query.length > 80) return invalidRequest(); url.searchParams.set("query", query); break;
    case "games": case "team": if (!ID.test(query)) return invalidRequest(); url.searchParams.set("id", query); break;
    case "streams-by-id": case "users-by-id": if (!ID.test(query)) return invalidRequest(); url.searchParams.set(kind === "streams-by-id" ? "user_id" : "id", query); break;
    case "streams": case "users": {
      if (!query && kind === "streams") url.searchParams.set("user_id", broadcasterId);
      else {
        if (!LOGIN.test(query)) return invalidRequest();
        url.searchParams.set(kind === "streams" ? "user_login" : "login", query.toLowerCase());
      }
      break;
    }
    case "released-extension": case "extension-live-channels": if (!EXTENSION_ID.test(query)) return invalidRequest(); url.searchParams.set("extension_id", query); break;
    case "check-subscription": if (!ID.test(query)) return invalidRequest(); url.searchParams.set("broadcaster_id", query); break;
    case "emote-sets": {
      const ids = query.split(",");
      if (ids.length > 25 || new Set(ids).size !== ids.length || ids.some(x => !ID.test(x))) return invalidRequest();
      for (const setId of ids) url.searchParams.append("emote_set_id", setId);
      break;
    }
    default: if (query !== "") return invalidRequest();
  }
  if (["channel-emotes", "channel-badges", "charity", "charity-donations", "hype-train", "channel-editors", "channel-teams", "cheermotes", "custom-power-ups"].includes(kind)) url.searchParams.set("broadcaster_id", broadcasterId);
  if (["user-emotes", "chat-color", "followed-channels", "followed-streams", "check-subscription"].includes(kind)) url.searchParams.set("user_id", broadcasterId);
  if (kind === "bits-leaderboard") {
    url.searchParams.set("count", leaderboard?.count ?? String(FIRST)); url.searchParams.set("period", leaderboard?.period ?? "all");
    if (leaderboard?.start) url.searchParams.set("started_at", leaderboard.start + "T08:00:00Z");
    if (leaderboard?.userId) url.searchParams.set("user_id", leaderboard.userId);
  }
  if (kind === "content-labels") url.searchParams.set("locale", "hu-HU");
  if (PAGINATED.has(kind) && kind !== "user-emotes") url.searchParams.set("first", String(FIRST));
  if (after) url.searchParams.set("after", after);
  await input.beforeProviderRead?.();
  let response: Response;
  try {
    response = await fetch(url, { method: "GET", headers: { "Client-Id": input.clientId, Authorization: `Bearer ${input.accessToken}` }, redirect: "manual", signal: AbortSignal.timeout(4_000) });
  } catch { throw new Error("TWITCH_DISCOVERY_UNAVAILABLE"); }
  if (response.status === 404 && kind === "check-subscription") return { items: [{ subscribed: false }], nextCursor: null };
  if (!response.ok) throw new Error(errorCode(response.status));
  const body = record(await boundedBody(response));
  const limit = ["chat-color", "charity", "hype-train", "games", "team", "streams", "users", "streams-by-id", "users-by-id", "check-subscription", "released-extension"].includes(kind) ? 1 : kind === "custom-power-ups" ? 50 : kind === "bits-leaderboard" ? Number(leaderboard?.count ?? FIRST) : PAGINATED.has(kind) && kind !== "user-emotes" ? FIRST : MAX_ROWS;
  const data = body.data === null && kind === "chat-color" ? [] : array(body.data, limit);
  // Extension Live Channels is a documented Helix pagination exception:
  // the top-level pagination field is an opaque string, not {cursor: ...}.
  if (kind === "extension-live-channels" && body.pagination !== undefined && typeof body.pagination !== "string") return invalidResponse();
  const nextCursor = cursor(kind === "extension-live-channels" ? body.pagination : body.pagination === undefined ? undefined : record(body.pagination).cursor);
  if (nextCursor === undefined || (nextCursor && !PAGINATED.has(kind))) return invalidResponse();
  if ((kind === "check-subscription" || kind === "released-extension") && data.length !== 1) return invalidResponse();
  if (kind === "extension-live-channels" && new Set(data.map(row => id(record(row).broadcaster_id))).size !== data.length) return invalidResponse();
  const visible = kind === "cheermotes" ? data.filter(row => record(row).type !== "display_only") : data;
  const items = visible.map(row => mapRow(kind, row, broadcasterId, query));
  if (kind === "bits-leaderboard") {
    // Rank is not row index: user-targeted results can be hundreds of places
    // into the leaderboard. Verify provider ordering and exact target locally,
    // but do not expose donor IDs or extra provider fields.
    const ranks = items.map(item => item.rank as number);
    if (ranks.some((rank,index) => rank < 1 || (!leaderboard?.userId && rank > limit) || (index > 0 && rank < ranks[index-1]))) return invalidResponse();
    if (leaderboard) {
      const ids = data.map(row => id(record(row).user_id));
      if (new Set(ids).size !== ids.length || (leaderboard.userId && ids.length && !ids.includes(leaderboard.userId))) return invalidResponse();
      const returnedCount = number(body.total, Number(leaderboard.count));
      if (returnedCount !== items.length) return invalidResponse();
      const range = record(body.date_range);
      const windowStart = optionalDate(range.started_at), windowEnd = optionalDate(range.ended_at);
      if (leaderboard.period === "all" ? windowStart !== null || windowEnd !== null :
          !windowStart || !windowEnd || Date.parse(windowStart) >= Date.parse(windowEnd)) return invalidResponse();
      return {items,nextCursor:null,leaderboard:{period:leaderboard.period,windowStart,windowEnd,returnedCount}};
    }
  }
  return { items, nextCursor };
}

/** Exact, read-only tenant catalog. Actor identity and locale are fixed;
 * only one explicit public lookup target or search term is accepted per read. */
export const TWITCH_TENANT_CATALOG_SCOPES=Object.freeze({
  "content-labels":null,
  cheermotes:null,
  "global-emotes":null,
  "global-badges":null,
  "chat-color":null,
  "emote-sets":null,
  "games":null,
  "top-games":null,
  "search-channels":null,
  "released-extension":null,
  "extension-live-channels":null,
  "channel-teams":null,
  "team":null,
  "check-subscription":"user:read:subscriptions",
  "own-profile":null,
  "followed-channels":"user:read:follows",
  "followed-streams":"user:read:follows"
} as const);
export type TwitchTenantCatalogKind=keyof typeof TWITCH_TENANT_CATALOG_SCOPES;
export function normalizeTwitchTenantCatalogQuery(kind:unknown,after:unknown,query?:unknown):{kind:TwitchTenantCatalogKind;cursor?:string;query?:string}|null{
  if(typeof kind!=="string"||!Object.hasOwn(TWITCH_TENANT_CATALOG_SCOPES,kind))return null;
  if(after!==undefined&&(!["followed-channels","followed-streams","top-games","search-channels","extension-live-channels"].includes(kind)||typeof after!=="string"||!after.length||after.length>MAX_CURSOR||CONTROL.test(after)))return null;
  if(kind==="emote-sets"){if(typeof query!=="string"||!OPAQUE_ID.test(query))return null;}
  else if(["games","team","check-subscription"].includes(kind)){if(typeof query!=="string"||!ID.test(query))return null;}
  else if(kind==="search-channels"){if(typeof query!=="string"||CONTROL.test(query)||query!==query.trim()||query.length<2||query.length>80)return null;}
  else if(kind==="released-extension"||kind==="extension-live-channels"){if(typeof query!=="string"||!EXTENSION_ID.test(query))return null;}
  else if(query!==undefined)return null;
  return {kind:kind as TwitchTenantCatalogKind,...(typeof after==="string"?{cursor:after}:{}),...(typeof query==="string"?{query}:{})};
}
export async function readTwitchTenantCatalog(input:{clientId:string;accessToken:string;broadcasterId:string;beforeProviderRead?:()=>Promise<void>;kind:TwitchTenantCatalogKind;cursor?:string;query?:string}):Promise<TwitchDiscoveryResult>{
  const selected=normalizeTwitchTenantCatalogQuery(input.kind,input.cursor,input.query);
  if(!selected)return invalidRequest();
  if(selected.kind==="own-profile")return {items:[await readTwitchOwnProfile(input)],nextCursor:null};
  if(selected.kind==="emote-sets"){
    const result=await readTwitchChatCatalog({...input,filters:{resource:"emote-sets",ids:selected.query}});
    return {nextCursor:null,items:result.items.map(row=>({id:row.id,name:row.name,formats:row.formats,emoteSetId:row.emoteSetId}))};
  }
  const result=await readTwitchDiscovery({clientId:input.clientId,accessToken:input.accessToken,broadcasterId:input.broadcasterId,beforeProviderRead:input.beforeProviderRead,...selected,kind:selected.kind});
  if(result.nextCursor!==null&&result.nextCursor===selected.cursor)return invalidResponse();
  const unique=new Set<string>();
  const check=(key:string)=>{if(unique.has(key))return invalidResponse();unique.add(key);};
  if(selected.kind==="games"||selected.kind==="top-games"||selected.kind==="team"||selected.kind==="channel-teams")return {nextCursor:result.nextCursor,items:result.items.map(row=>{
    check("id:"+String(row.id));return selected.kind==="games"||selected.kind==="top-games"?{id:row.id,name:row.name,igdbId:row.igdbId}:{id:row.id,name:row.name,displayName:row.displayName,createdAt:row.createdAt};
  })};
  // Global chat assets are a text-only reference, not a way to trigger remote
  // image/link loads or infer the user's chat permissions. Limit cumulative
  // badge versions as well as sets to bound this unpaginated catalog.
  if(selected.kind==="global-emotes")return {nextCursor:null,items:result.items.map(row=>{
    check("emote:"+String(row.id));
    return {id:row.id,name:row.name,formats:row.formats};
  })};
  if(selected.kind==="global-badges"){
    let versionCount=0;
    return {nextCursor:null,items:result.items.map(row=>{
      check("badge:"+String(row.setId));const seen=new Set<string>();
      const versions=array(row.versions,MAX_ROWS).map(value=>{
        const v=record(value),versionId=str(v.id,128);
        if(++versionCount>MAX_ROWS||seen.has(versionId))return invalidResponse();
        seen.add(versionId);return {id:versionId,title:str(v.title,256,true)};
      });
      return {setId:row.setId,versions};
    })};
  }
  if(selected.kind==="cheermotes"){
    // Text-only creator reference. Never expose image URLs or display_only
    // resources, and do not infer eligibility or initiate a Bits transaction.
    if(result.items.length>100)return invalidResponse();
    return {nextCursor:null,items:result.items.map(row=>{
      if(!["global_first_party","global_third_party","channel_custom","sponsored"].includes(String(row.type)))return invalidResponse();
      check(JSON.stringify([row.prefix,row.type]));
      const seen=new Set<string>();
      const tiers=array(row.tiers,20).map(value=>{
        const tier=record(value),tierId=id(tier.id),minBits=number(tier.minBits);
        if(minBits<1||seen.has(tierId))return invalidResponse();
        seen.add(tierId);
        return {id:tierId,minBits,canCheer:bool(tier.canCheer),showInBitsCard:bool(tier.showInBitsCard)};
      });
      return {prefix:row.prefix,type:row.type,order:row.order,lastUpdated:row.lastUpdated,isCharitable:row.isCharitable,tiers};
    })};
  }
  if(selected.kind==="content-labels"&&result.items.length>100)return invalidResponse();
  for(const row of result.items){
    check("id:"+String(row.id));
    // A followed broadcaster cannot describe two distinct current live streams
    // inside one page. Cross-page duplicates are provider-documented, so this
    // uniqueness check deliberately does not span subsequent pages.
    if(selected.kind==="followed-streams")check("user:"+String(row.userId));
  }
  return result;
}

/** Public profile description for exactly the linked account. Never expose
 * email, account type, other private fields or remote image/HTML URLs. */
export async function readTwitchOwnProfile(input:{clientId:string;accessToken:string;broadcasterId:string;beforeProviderRead?:()=>Promise<void>}):Promise<Record<string,unknown>>{
  if(typeof input.broadcasterId!=="string"||!ID.test(input.broadcasterId))return invalidRequest();
  const url=new URL(HELIX+"/users");url.searchParams.set("id",input.broadcasterId);
  await input.beforeProviderRead?.();
  let response:Response;
  try{response=await fetch(url,{method:"GET",headers:{"Client-Id":input.clientId,Authorization:`Bearer ${input.accessToken}`},redirect:"manual",signal:AbortSignal.timeout(4_000)});}catch{throw Error("TWITCH_DISCOVERY_UNAVAILABLE");}
  if(!response.ok)throw Error(errorCode(response.status));
  const body=record(await boundedBody(response)),rows=array(body.data,1);if(rows.length!==1||body.pagination!==undefined&&cursor(record(body.pagination).cursor)!==null)return invalidResponse();
  const row=record(rows[0]);own(row.id,input.broadcasterId);
  if(typeof row.description!=="string"||row.description.length>1200||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(row.description))return invalidResponse();
  return {id:row.id,name:str(row.display_name,100),description:row.description};
}

/** Narrow owner-channel insight surface for secondary creators. The broad
 * legacy discovery dispatcher remains separate; no target or filter override. */
export const TWITCH_COMMUNITY_INSIGHTS_SCOPES=Object.freeze({
  "bits-leaderboard":"bits:read",
  "custom-power-ups":"bits:read",
  charity:"channel:read:charity",
  "charity-donations":"channel:read:charity",
  "hype-train":"channel:read:hype_train"
} as const);
export type TwitchCommunityInsightKind=keyof typeof TWITCH_COMMUNITY_INSIGHTS_SCOPES;
export function normalizeTwitchCommunityInsightQuery(kind:unknown,after:unknown):{kind:TwitchCommunityInsightKind;cursor?:string}|null{
  if(typeof kind!=="string"||!Object.hasOwn(TWITCH_COMMUNITY_INSIGHTS_SCOPES,kind))return null;
  if(after!==undefined&&(kind!=="charity-donations"||typeof after!=="string"||!after.length||after.length>MAX_CURSOR||CONTROL.test(after)))return null;
  return {kind:kind as TwitchCommunityInsightKind,...(typeof after==="string"?{cursor:after}:{})};
}
export async function readTwitchCommunityInsight(input:{clientId:string;accessToken:string;broadcasterId:string;beforeProviderRead?:()=>Promise<void>;kind:TwitchCommunityInsightKind;cursor?:string}):Promise<TwitchDiscoveryResult&{campaignId?:string|null}>{
  const selected=normalizeTwitchCommunityInsightQuery(input.kind,input.cursor);
  if(!selected)return invalidRequest();
  const context={clientId:input.clientId,accessToken:input.accessToken,broadcasterId:input.broadcasterId,beforeProviderRead:input.beforeProviderRead};
  if(selected.kind==="charity-donations"){
    // Donation rows have no broadcaster_id. Bind the page to the independently
    // verified own active campaign, and never project donor identity or ID.
    const campaign=await readTwitchDiscovery({...context,kind:"charity"});
    if(!campaign.items.length)return {items:[],nextCursor:null,campaignId:null};
    const campaignId=id(campaign.items[0].id,OPAQUE_ID);
    const donations=await readTwitchDiscovery({...context,kind:selected.kind,cursor:selected.cursor});
    if(donations.items.some(row=>row.campaignId!==campaignId)||new Set(donations.items.map(row=>row.id)).size!==donations.items.length||
      donations.nextCursor!==null&&donations.nextCursor===selected.cursor)return invalidResponse();
    // A changed active campaign during the donation read is not a continuous
    // page. Re-read only the own campaign before releasing any amounts.
    const finalCampaign=await readTwitchDiscovery({...context,kind:"charity"});
    if(finalCampaign.items.length!==1||finalCampaign.items[0].id!==campaignId)return invalidResponse();
    return {items:donations.items.map(({amount})=>({amount})),nextCursor:donations.nextCursor,campaignId};
  }
  if(selected.kind==="bits-leaderboard"){
    const rows=await readTwitchDiscovery({...context,kind:selected.kind,leaderboard:{period:"all",count:"20"}});
    return {...rows,items:rows.items.map(({rank,score,name})=>({rank,score,name}))};
  }
  const result=await readTwitchDiscovery({...context,kind:selected.kind});
  if(selected.kind==="charity")return {...result,items:result.items.map(({name,currentAmount,targetAmount})=>({name,currentAmount,targetAmount}))};
  if(selected.kind==="custom-power-ups")return {...result,items:result.items.map(({title,bits,enabled,paused,inStock,userInputRequired,maxPerStream,maxPerUserPerStream,cooldownSeconds,redeemedCurrentStream,cooldownExpiresAt})=>({title,bits,enabled,paused,inStock,userInputRequired,maxPerStream,maxPerUserPerStream,cooldownSeconds,redeemedCurrentStream,cooldownExpiresAt}))};
  // Existing Hype Train adapter verifies own broadcaster during active status
  // and projects no shared-participant or contributor identities.
  return result;
}

// Advanced public Get Streams discovery. Existing exact target and own-stream
// reads above intentionally retain their narrower contracts.
export type TwitchLiveDirectoryFilters = {
  userIds: string[]; logins: string[]; gameIds: string[]; languages: string[];
  first: string; type: "all" | "live"; after: string | null; before: string | null;
};
function streamFilterList(value: unknown, pattern: RegExp, normalize: (value: string)=>string = value=>value): string[] | null {
  if (value === undefined) return [];
  if (typeof value !== "string" || value.length > 3600 || CONTROL.test(value)) return null;
  const list=value.split(",").map(value=>normalize(value.trim()));
  if (!list.length || list.length>100 || list.some(value=>!pattern.test(value)) || new Set(list).size!==list.length) return null;
  return list;
}
const STREAM_LANGUAGE=/^(?:[a-z]{2}|other)$/u;
export function normalizeTwitchLiveDirectoryQuery(value: unknown): TwitchLiveDirectoryFilters | null {
  if (!value || typeof value!=="object" || Array.isArray(value)) return null;
  const row=value as Record<string,unknown>;
  if(Object.keys(row).some(key=>!["userIds","logins","gameIds","languages","first","type","after","before"].includes(key)))return null;
  const userIds=streamFilterList(row.userIds,ID), logins=streamFilterList(row.logins,LOGIN,value=>value.replace(/^@/u,"").toLowerCase());
  const gameIds=streamFilterList(row.gameIds,ID),languages=streamFilterList(row.languages,STREAM_LANGUAGE,value=>value.toLowerCase());
  const first=row.first===undefined?String(FIRST):row.first,type=row.type===undefined?"live":row.type;
  // A Twitch page cursor is opaque, and never permit both directions.
  const after=cursor(row.after),before=cursor(row.before);
  if(!userIds||!logins||!gameIds||!languages||typeof first!=="string"||!/^(?:[1-9]|[1-9]\d|100)$/u.test(first)||
    (type!=="all"&&type!=="live")||after===undefined||before===undefined||
    (row.after!==undefined&&!after)||(row.before!==undefined&&!before)||(after&&before))return null;
  return {userIds,logins,gameIds,languages,first,type,after,before};
}
export async function readTwitchLiveDirectory(input: {clientId:string;accessToken:string;broadcasterId:string;beforeProviderRead?:()=>Promise<void>;filters:unknown}): Promise<TwitchDiscoveryResult> {
  const {broadcasterId}=input,filters=normalizeTwitchLiveDirectoryQuery(input.filters);
  if(typeof broadcasterId!=="string"||!ID.test(broadcasterId)||!filters)return invalidRequest();
  const url=new URL(HELIX+"/streams");
  for(const [key,values] of [["user_id",filters.userIds],["user_login",filters.logins],["game_id",filters.gameIds],["language",filters.languages]] as const)for(const value of values)url.searchParams.append(key,value);
  url.searchParams.set("type",filters.type);url.searchParams.set("first",filters.first);
  if(filters.after)url.searchParams.set("after",filters.after);
  if(filters.before)url.searchParams.set("before",filters.before);
  await input.beforeProviderRead?.();
  let response:Response;
  try { response=await fetch(url,{method:"GET",headers:{"Client-Id":input.clientId,Authorization:`Bearer ${input.accessToken}`},redirect:"manual",signal:AbortSignal.timeout(4_000)}); }
  catch { throw new Error("TWITCH_DISCOVERY_UNAVAILABLE"); }
  if(!response.ok)throw new Error(errorCode(response.status));
  const body=record(await boundedBody(response));
  // Twitch explicitly ignores first for targeted user_ids/user_logins.
  const targeted=filters.userIds.length+filters.logins.length;
  const data=array(body.data,targeted||Number(filters.first));
  const nextCursor=cursor(body.pagination===undefined?undefined:record(body.pagination).cursor);
  if(nextCursor===undefined)return invalidResponse();
  const seen=new Set<string>();
  const items=data.map(value=>{
    const row=record(value),userId=id(row.user_id),login=id(row.user_login,LOGIN),gameId=row.game_id===""?null:id(row.game_id);
    const language=id(row.language,STREAM_LANGUAGE);
    if(row.type!=="live"||seen.has(userId)||(targeted&&!filters.userIds.includes(userId)&&!filters.logins.includes(login.toLowerCase()))||
      (filters.gameIds.length&&(!gameId||!filters.gameIds.includes(gameId)))||
      (filters.languages.length&&!filters.languages.includes(language)))return invalidResponse();
    seen.add(userId);
    return {...mapRow("followed-streams",row,broadcasterId,""),gameId,language,tags:row.tags===null?[]:textList(row.tags,50,100)};
  });
  // Response is a current page, not evidence that omitted channels are offline.
  return {items,nextCursor};
}

// Native Twitch chat cosmetics. Public catalog lookups never impersonate a
// target. The optional target for user-emotes is only a follower-emote context:
// the user_id is always derived from the connected token's broadcaster.
const CHAT_CATALOG_PATHS = {
  "channel-emotes":"/chat/emotes","global-emotes":"/chat/emotes/global","user-emotes":"/chat/emotes/user","emote-sets":"/chat/emotes/set",
  "channel-badges":"/chat/badges","global-badges":"/chat/badges/global","channel-cheermotes":"/bits/cheermotes","global-cheermotes":"/bits/cheermotes",
  "chat-colors":"/chat/color"
} as const;
type TwitchChatCatalogResource=keyof typeof CHAT_CATALOG_PATHS;
const TARGET_CATALOG_RESOURCES=new Set<TwitchChatCatalogResource>(["channel-emotes","channel-badges","channel-cheermotes"]);
type TwitchChatCatalogQuery={resource:TwitchChatCatalogResource;target:string|null;ids:string[];after:string|null};
export function normalizeTwitchChatCatalogQuery(value:unknown):TwitchChatCatalogQuery|null {
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const row=value as Record<string,unknown>;
  if(Object.keys(row).some(key=>!["resource","target","ids","after"].includes(key))||typeof row.resource!=="string"||!Object.hasOwn(CHAT_CATALOG_PATHS,row.resource))return null;
  const resource=row.resource as TwitchChatCatalogResource, target=row.target===undefined?null:row.target;
  if(row.target!==undefined&&(typeof target!=="string"||!ID.test(target)||(!TARGET_CATALOG_RESOURCES.has(resource)&&resource!=="user-emotes")))return null;
  const ids=streamFilterList(row.ids,resource==="emote-sets"?OPAQUE_ID:ID);
  if(!ids||(resource==="emote-sets"&&(ids.length<1||ids.length>25))||(row.ids!==undefined&&resource!=="emote-sets"&&resource!=="chat-colors"))return null;
  const after=cursor(row.after);
  if(after===undefined||(row.after!==undefined&&(!after||resource!=="user-emotes")))return null;
  return {resource,target:target as string|null,ids,after};
}
function catalogImages(value:unknown,sizes:readonly string[],cheer=false):Record<string,string>{
  if(value===undefined||value===null)return {};
  const raw=record(value),result:Record<string,string>={};
  for(const size of sizes){
    if(raw[size]===undefined||raw[size]===null||raw[size]==="")continue;
    const url=image(raw[size],false,cheer);if(url)result[size]=url;
  }
  return result;
}
function cheerCatalogImages(value:unknown):Record<string,Record<string,Record<string,string>>>{
  const raw=record(value),result:Record<string,Record<string,Record<string,string>>>={};
  for(const theme of ["dark","light"]){
    if(raw[theme]===undefined||raw[theme]===null)continue;
    const types=record(raw[theme]),formats:Record<string,Record<string,string>>={};
    for(const format of ["static","animated"]){
      const images=catalogImages(types[format],["1","1.5","2","3","4"],true);
      if(Object.keys(images).length)formats[format]=images;
    }
    if(Object.keys(formats).length)result[theme]=formats;
  }
  return result;
}
export async function readTwitchChatCatalog(input:{clientId:string;accessToken:string;broadcasterId:string;beforeProviderRead?:()=>Promise<void>;filters:unknown}):Promise<TwitchDiscoveryResult&{resource:TwitchChatCatalogResource;targetId:string|null}>{
  const {broadcasterId}=input,filters=normalizeTwitchChatCatalogQuery(input.filters);
  if(typeof broadcasterId!=="string"||!ID.test(broadcasterId)||!filters)return invalidRequest();
  const {resource,ids,after}=filters,targetId=TARGET_CATALOG_RESOURCES.has(resource)?filters.target??broadcasterId:filters.target;
  const url=new URL(HELIX+CHAT_CATALOG_PATHS[resource]);
  if(targetId)url.searchParams.set("broadcaster_id",targetId);
  if(resource==="user-emotes")url.searchParams.set("user_id",broadcasterId);
  if(resource==="emote-sets")for(const set of ids)url.searchParams.append("emote_set_id",set);
  const colorIds=resource==="chat-colors"?(ids.length?ids:[broadcasterId]):[];
  for(const id of colorIds)url.searchParams.append("user_id",id);
  if(after)url.searchParams.set("after",after);
  await input.beforeProviderRead?.();
  let response:Response;
  try{response=await fetch(url,{method:"GET",headers:{"Client-Id":input.clientId,Authorization:`Bearer ${input.accessToken}`},redirect:"manual",signal:AbortSignal.timeout(4_000)});}
  catch{throw new Error("TWITCH_DISCOVERY_UNAVAILABLE");}
  if(!response.ok)throw new Error(errorCode(response.status));
  const body=record(await boundedBody(response));
  const rows=body.data===null&&resource==="chat-colors"?[]:array(body.data,resource==="chat-colors"?colorIds.length:MAX_ROWS);
  const nextCursor=cursor(body.pagination===undefined?undefined:record(body.pagination).cursor);
  if(nextCursor===undefined||(nextCursor&&resource!=="user-emotes"))return invalidResponse();
  const items:Record<string,unknown>[]=[],keys=new Set<string>();
  const append=(key:string,item:Record<string,unknown>)=>{if(items.length>=MAX_ROWS||keys.has(key))return invalidResponse();keys.add(key);items.push(item);};
  for(const raw of rows){
    const row=record(raw);
    if(resource==="chat-colors"){
      const userId=id(row.user_id);
      if(!colorIds.includes(userId))return invalidResponse();
      append(userId,{kind:"color",id:userId,name:str(row.user_name,100),login:id(row.user_login,LOGIN),color:row.color===""?null:id(row.color,/^#[0-9a-f]{6}$/iu)});
    }else if(resource==="channel-badges"||resource==="global-badges"){
      const setId=str(row.set_id,128);
      for(const value of array(row.versions,MAX_ROWS)){
        const version=record(value),versionId=str(version.id,128),name=str(version.title,256,true)||setId;
        const images=catalogImages({"1":version.image_url_1x,"2":version.image_url_2x,"4":version.image_url_4x},["1","2","4"]);
        append(JSON.stringify([setId,versionId]),{kind:"badge",id:versionId,name,setId,description:paragraph(version.description,4096),images});
      }
    }else if(resource==="channel-cheermotes"||resource==="global-cheermotes"){
      const type=str(row.type,64);
      if(type==="display_only")continue;
      if(!["global_first_party","global_third_party","channel_custom","sponsored"].includes(type)||(resource==="global-cheermotes"&&type==="channel_custom"))return invalidResponse();
      const prefix=str(row.prefix,128),order=number(row.order),lastUpdated=date(row.last_updated),isCharitable=bool(row.is_charitable);
      for(const value of array(row.tiers,20)){
        const tier=record(value),tierId=id(tier.id),minBits=number(tier.min_bits);
        if(minBits<1)return invalidResponse();
        append(JSON.stringify([prefix,type,tierId]),{kind:"cheermote",id:tierId,name:prefix+String(minBits),prefix,type,minBits,order,lastUpdated,isCharitable,color:id(tier.color,/^#[0-9a-f]{6}$/iu),canCheer:bool(tier.can_cheer),showInBitsCard:bool(tier.show_in_bits_card),images:cheerCatalogImages(tier.images)});
      }
    }else{
      const emoteRow=emote(row,resource);
      if((resource==="emote-sets"&&!ids.includes(String(emoteRow.emoteSetId)))||
        (resource==="channel-emotes"&&emoteRow.ownerId!==undefined&&emoteRow.ownerId!==null&&emoteRow.ownerId!==targetId)||
        (resource==="user-emotes"&&emoteRow.emoteType==="follower"&&(!targetId||emoteRow.ownerId!==targetId)))return invalidResponse();
      append(emoteRow.id,{kind:"emote",...emoteRow});
    }
  }
  return {resource,targetId,items,nextCursor};
}

// Public creator catalog: documented Get Channel Information, Get Games,
// Get Top Games, Search Categories/Channels, and Get Teams/Channel Teams.
// A separate lane preserves the narrower legacy discovery contracts.
const PUBLIC_CATALOG_PATHS = Object.freeze({users:"/users",channels:"/channels",games:"/games","top-games":"/games/top","search-categories":"/search/categories","search-channels":"/search/channels",team:"/teams","channel-teams":"/teams/channel"} as const);
type PublicCatalogResource = keyof typeof PUBLIC_CATALOG_PATHS;
type PublicCatalogQuery = {resource:PublicCatalogResource; ids:string[]; logins:string[]; igdbIds:string[]; names:string[]; query:string|null; target:string|null; teamName:string|null; first:string; liveOnly:boolean; after:string|null};
export function normalizeTwitchPublicCatalogQuery(value:unknown):PublicCatalogQuery|null {
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const row=value as Record<string,unknown>,resource=row.resource;
  if(typeof resource!=="string"||!Object.hasOwn(PUBLIC_CATALOG_PATHS,resource))return null;
  const allowed:Record<PublicCatalogResource,string[]>={users:["ids","logins"],channels:["ids"],games:["ids","igdbIds","names"],"top-games":["first","after"],"search-categories":["query","first","after"],"search-channels":["query","first","after","liveOnly"],team:["target","teamName"],"channel-teams":["target"]};
  if(Object.keys(row).some(key=>key!=="resource"&&!allowed[resource as PublicCatalogResource].includes(key)))return null;
  const ids=streamFilterList(row.ids,ID),igdbIds=streamFilterList(row.igdbIds,ID);
  const logins=streamFilterList(row.logins,LOGIN,value=>value.toLowerCase());
  if(!ids||!igdbIds||!logins)return null;
  let names:string[]=[];
  // Newline delimiter allows exact names containing a comma. Other control
  // characters are prohibited. The entire URL and aggregate count are bounded.
  if(row.names!==undefined){
    if(typeof row.names!=="string"||row.names.length>4096)return null;
    names=row.names.split("\n").map(name=>name.trim());
    if(!names.length||names.some(name=>!name||name.length>256||CONTROL.test(name))||new Set(names.map(x=>x.toLowerCase())).size!==names.length)return null;
  }
  if(ids.length+igdbIds.length+names.length+logins.length>100)return null;
  if(resource==="users"&&!ids.length&&!logins.length)return null;
  if(resource==="games"&&ids.length+igdbIds.length+names.length===0)return null;
  const query=row.query===undefined?null:typeof row.query==="string"&&!CONTROL.test(row.query)&&row.query.trim().length>0&&row.query.length<=256?row.query.trim():null;
  if((resource==="search-categories"||resource==="search-channels")&&!query)return null;
  const target=row.target===undefined?null:typeof row.target==="string"&&ID.test(row.target)?row.target:null;
  const teamName=row.teamName===undefined?null:typeof row.teamName==="string"&&/^[A-Za-z0-9_-]{1,100}$/u.test(row.teamName)?row.teamName.toLowerCase():null;
  if((row.target!==undefined&&!target)||(row.teamName!==undefined&&!teamName)||(resource==="team"&&Boolean(target)===Boolean(teamName)))return null;
  const first=row.first===undefined?String(FIRST):row.first,after=cursor(row.after);
  if(typeof first!=="string"||!/^(?:[1-9]|[1-9]\d|100)$/u.test(first)||after===undefined||(row.after!==undefined&&!after)||(row.liveOnly!==undefined&&row.liveOnly!=="true"&&row.liveOnly!=="false"))return null;
  return {resource:resource as PublicCatalogResource,ids,logins,igdbIds,names,query,target,teamName,first,liveOnly:row.liveOnly==="true",after};
}
export async function readTwitchPublicCatalog(input:{clientId:string;accessToken:string;broadcasterId:string;beforeProviderRead?:()=>Promise<void>;filters:unknown}):Promise<TwitchDiscoveryResult & {resource:PublicCatalogResource}> {
  const filters=normalizeTwitchPublicCatalogQuery(input.filters);
  if(!filters||!ID.test(input.broadcasterId))return invalidRequest();
  const {resource,ids,logins,igdbIds,names,query,target,teamName,first,liveOnly,after}=filters;
  const url=new URL(HELIX+PUBLIC_CATALOG_PATHS[resource]);
  const channelIds=ids.length?ids:[input.broadcasterId],channelTarget=target??input.broadcasterId;
  const paginated=["top-games","search-categories","search-channels"].includes(resource);
  if(resource==="users"){for(const userId of ids)url.searchParams.append("id",userId);for(const login of logins)url.searchParams.append("login",login);}
  if(resource==="channels")for(const channelId of channelIds)url.searchParams.append("broadcaster_id",channelId);
  if(resource==="games")for(const [key,values] of [["id",ids],["igdb_id",igdbIds],["name",names]] as const)for(const value of values)url.searchParams.append(key,value);
  if(resource==="channel-teams")url.searchParams.set("broadcaster_id",channelTarget);
  if(resource==="team")url.searchParams.set(teamName?"name":"id",teamName??target!);
  if(query)url.searchParams.set("query",query);
  if(resource==="search-channels")url.searchParams.set("live_only",String(liveOnly));
  if(paginated){url.searchParams.set("first",first);if(after)url.searchParams.set("after",after);}
  await input.beforeProviderRead?.();
  let response:Response;
  try{response=await fetch(url,{method:"GET",headers:{"Client-Id":input.clientId,Authorization:`Bearer ${input.accessToken}`},redirect:"manual",signal:AbortSignal.timeout(4_000)});}catch{throw new Error("TWITCH_DISCOVERY_UNAVAILABLE");}
  if(!response.ok)throw new Error(errorCode(response.status));
  const body=record(await boundedBody(response));
  const limit=resource==="users"?ids.length+logins.length:resource==="channels"?channelIds.length:resource==="games"?ids.length+igdbIds.length+names.length:resource==="team"?1:paginated?Number(first):MAX_ROWS;
  const data=array(body.data,limit),nextCursor=cursor(body.pagination===undefined?undefined:record(body.pagination).cursor);
  if(nextCursor===undefined||(!paginated&&nextCursor))return invalidResponse();
  const items:Record<string,unknown>[]=[],seen=new Set<string>();
  const append=(key:string,item:Record<string,unknown>)=>{if(items.length>=MAX_ROWS||seen.has(key))return invalidResponse();seen.add(key);items.push(item);};
  for(const raw of data){
    const row=record(raw);
    if(resource==="users"){
      const userId=id(row.id),login=id(row.login,LOGIN);
      if(!ids.includes(userId)&&!logins.includes(login.toLowerCase()))return invalidResponse();
      append(userId,{id:userId,login,name:str(row.display_name,100),broadcasterType:str(row.broadcaster_type,32,true),createdAt:date(row.created_at),imageUrl:image(row.profile_image_url)});
    }else if(resource==="channels"){
      const channelId=id(row.broadcaster_id);
      if(!channelIds.includes(channelId))return invalidResponse();
      append(channelId,{id:channelId,login:id(row.broadcaster_login,LOGIN),name:str(row.broadcaster_name,100),language:str(row.broadcaster_language,32,true),gameId:row.game_id===""?null:id(row.game_id),gameName:str(row.game_name,256,true),title:paragraph(row.title,512),tags:textList(row.tags,100,128),contentClassificationLabels:textList(row.content_classification_labels,100,128),isBrandedContent:bool(row.is_branded_content)});
    }else if(resource==="games"||resource==="top-games"||resource==="search-categories"){
      const gameId=id(row.id),name=str(row.name,256),igdbId=resource==="search-categories"||row.igdb_id===""?null:id(row.igdb_id);
      if(resource==="games"&&!ids.includes(gameId)&&!igdbIds.includes(igdbId??"")&&!names.some(value=>value.toLowerCase()===name.toLowerCase()))return invalidResponse();
      append(gameId,{id:gameId,name,igdbId,imageUrl:image(row.box_art_url,true)});
    }else if(resource==="search-channels"){
      const channel=mapRow("search-channels",row,input.broadcasterId,query??"");
      if(liveOnly&&!channel.live)return invalidResponse();
      append(String(channel.id),{...channel,language:str(row.broadcaster_language,32,true),tags:textList(row.tags,100,128),imageUrl:image(row.thumbnail_url)});
    }else{
      const teamId=id(row.id),name=str(row.team_name,100);
      if(resource==="channel-teams")own(row.broadcaster_id,channelTarget);
      else if(teamName?name.toLowerCase()!==teamName:teamId!==target)return invalidResponse();
      const members=resource==="team"?(row.users===undefined?[]:array(row.users,MAX_ROWS-1)):null;
      append("team:"+teamId,{id:teamId,teamName:name,displayName:str(row.team_display_name,256),createdAt:optionalDate(row.created_at),updatedAt:optionalDate(row.updated_at),imageUrl:image(row.thumbnail_url),...(members?{memberCount:members.length}:{broadcasterId:channelTarget})});
      // Team description can be HTML; omit it rather than render unsafe markup.
      if(members)for(const rawMember of members){const member=record(rawMember),memberId=id(member.user_id);append("member:"+memberId,{id:memberId,login:id(member.user_login,LOGIN),name:str(member.user_name,100),teamName:name});}
    }
  }
  return {resource,items,nextCursor};
}
