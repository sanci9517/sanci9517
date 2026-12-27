import { resolveTwitchPermissionSelection } from "./twitch-permission-catalog.ts";

// v1 index order is frozen; future versions must keep their own decoder.
const V1_SCOPES: readonly string[] = Object.freeze(["bits:read","channel:edit:commercial","channel:manage:ads","channel:manage:broadcast","channel:manage:clips","channel:manage:extensions","channel:manage:guest_star","channel:manage:moderators","channel:manage:polls","channel:manage:predictions","channel:manage:raids","channel:manage:redemptions","channel:manage:schedule","channel:manage:videos","channel:manage:vips","channel:read:ads","channel:read:charity","channel:read:editors","channel:read:goals","channel:read:hype_train","channel:read:subscriptions","channel:read:vips","clips:edit","moderation:read","moderator:manage:announcements","moderator:manage:automod","moderator:manage:automod_settings","moderator:manage:banned_users","moderator:manage:blocked_terms","moderator:manage:chat_messages","moderator:manage:chat_settings","moderator:manage:shield_mode","moderator:manage:shoutouts","moderator:manage:suspicious_users","moderator:manage:unban_requests","moderator:manage:warnings","moderator:read:automod_settings","moderator:read:blocked_terms","moderator:read:chat_settings","moderator:read:chatters","moderator:read:followers","moderator:read:shield_mode","moderator:read:unban_requests","user:edit","user:manage:blocked_users","user:manage:chat_color","user:manage:whispers","user:read:emotes","user:read:follows","user:read:moderated_channels","user:read:subscriptions","user:write:chat"]);
const V2_SCOPES: readonly string[] = Object.freeze([...V1_SCOPES, "channel:bot"]);
const V3_SCOPES: readonly string[] = Object.freeze([...V2_SCOPES, "analytics:read:extensions", "analytics:read:games"]);
const V4_SCOPES: readonly string[] = Object.freeze([...V3_SCOPES, "channel:read:redemptions"]);
const V5_SCOPES: readonly string[] = Object.freeze([...V4_SCOPES, "channel:read:polls", "channel:read:predictions"]);
const V6_SCOPES: readonly string[] = Object.freeze([...V5_SCOPES, "moderator:read:chat_messages", "user:read:broadcast", "user:read:blocked_users", "channel:read:guest_star"]);
const V7_SCOPES: readonly string[] = Object.freeze([...V6_SCOPES, "channel:manage:power_ups"]);
const V8_SCOPES: readonly string[] = Object.freeze([...V7_SCOPES, "moderator:read:shoutouts"]);
const STATE_PATTERN = /^p([12345678])\.([A-Za-z0-9_-]{43})\.([0-9a-f]{13,16})(?:\.([A-Za-z0-9_-]{43}))?$/u;
const invalid = () => new Error("TWITCH_PERMISSION_SELECTION_INVALID");

export function readTwitchPermissionQuery(url: URL): string[] | null {
  const params = url.searchParams;
  if (!params.has("preset") && !params.has("scope")) return null; // legacy flow
  if (params.getAll("preset").length !== 1) throw invalid();
  const preset = params.get("preset");
  const scopes = preset === "custom" ? resolveTwitchPermissionSelection({ preset, scopes: params.getAll("scope") })
    : params.has("scope") ? (() => { throw invalid(); })() : resolveTwitchPermissionSelection({ preset });
  // The documented authorize endpoint requires scope; empty-grant live behavior is not yet verified.
  if (!scopes.length) throw invalid();
  return scopes;
}

export function encodeTwitchPermissionState(random: string, requested: readonly string[], snapshot?: string): string {
  if (!/^[A-Za-z0-9_-]{43}$/u.test(random) || !requested.length || new Set(requested).size !== requested.length) throw invalid();
  const version=requested.includes("moderator:read:shoutouts")?8:7;
  const indexScopes = snapshot === undefined ? V1_SCOPES : version===8?V8_SCOPES:V7_SCOPES;
  let mask = 0n;
  for (const scope of requested) {
    const index = indexScopes.indexOf(scope);
    if (index < 0) throw invalid();
    mask |= 1n << BigInt(index);
  }
  const encoded = mask.toString(16).padStart(snapshot === undefined ? 13 : 16, "0");
  if (snapshot === undefined) return `p1.${random}.${encoded}`;
  if (!/^[A-Za-z0-9_-]{43}$/u.test(snapshot)) throw invalid();
  return `p${version}.${random}.${encoded}.${snapshot}`;
}

// Only call after the existing actor/site-bound state hash was matched and claimed.
export function parseTwitchPermissionState(state: string): { scopes: string[]; snapshot: string | null } | null {
  if (!/^p[0-9]+\./u.test(state)) return null;
  const match = STATE_PATTERN.exec(state);
  if (!match || (match[1] !== "1") !== Boolean(match[4]) || match[3].length !== (match[1] === "1" ? 13 : ["6","7","8"].includes(match[1]) ? 16 : match[1] === "5" ? 15 : 14)) throw invalid();
  const indexScopes = match[1] === "8" ? V8_SCOPES : match[1] === "7" ? V7_SCOPES : match[1] === "6" ? V6_SCOPES : match[1] === "5" ? V5_SCOPES : match[1] === "4" ? V4_SCOPES : match[1] === "3" ? V3_SCOPES : match[1] === "2" ? V2_SCOPES : V1_SCOPES;
  const mask = BigInt(`0x${match[3]}`);
  if (mask === 0n || mask >> BigInt(indexScopes.length)) throw invalid();
  return { scopes: indexScopes.filter((_, i) => (mask & (1n << BigInt(i))) !== 0n), snapshot: match[4] ?? null };
}

export function decodeTwitchPermissionState(state: string): string[] | null {
  return parseTwitchPermissionState(state)?.scopes ?? null;
}

export function assertTwitchPermissionGrant(requested: readonly string[], actual: unknown): void {
  if (!Array.isArray(actual) || actual.some(scope => typeof scope !== "string") ||
    actual.length !== requested.length || new Set(actual).size !== requested.length || requested.some(scope => !actual.includes(scope))) {
    throw new Error("TWITCH_PERMISSION_GRANT_MISMATCH");
  }
}
