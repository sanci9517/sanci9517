import { hasTwitchChatbotGrant } from "./twitch-chatbot-sender.ts";

/**
 * 49.7.A / INT-011: provider-neutral routing foundation. This module is pure:
 * no credential storage, OAuth, database writes, external requests or sends.
 * Callers must materialize the snapshot from authenticated, tenant-scoped
 * server records and verified provider grants, never directly from API JSON.
 */
export const CHATBOT_TARGET_MODEL_VERSION = 1;
export const CHATBOT_TARGET_PROVIDERS = ["twitch", "youtube", "kick", "tiktok", "discord"] as const;
export type ChatbotTargetProvider = typeof CHATBOT_TARGET_PROVIDERS[number];
export const CHATBOT_TARGET_CAPABILITIES = ["chat.receive", "chat.send", "chat.reply", "chat.moderate"] as const;
export type ChatbotTargetCapability = typeof CHATBOT_TARGET_CAPABILITIES[number];
export type ChatbotTargetStatus = "disconnected" | "consent_required" | "checking" | "active" | "paused" | "error";
export type ChatbotAdapterStatus = "available" | "disabled" | "approval_required" | "unsupported";
const CONNECTION_STATUSES = new Set(["disconnected", "consent_required", "checking", "active", "paused", "error"]);
const ADAPTER_STATUSES = new Set(["available", "disabled", "approval_required", "unsupported"]);
const ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/u;
const TWITCH_ID = /^\d{1,32}$/u;
const SCOPE = /^[a-z][a-z0-9_:.-]{1,100}$/u;
const MAX_ROWS = 100;
export const CHATBOT_TARGET_GRANT_MAX_AGE_MS = 60 * 60 * 1000;

export type BotProfile = Readonly<{
  id: string; siteId: string; activeRevision: number; paused: boolean;
  /** Explicit allowlist, not a wildcard for future connections. */
  targetIds: readonly string[]; defaultTargetId: string | null;
}>;
export type BotIdentity = Readonly<{
  id: string; siteId: string; provider: ChatbotTargetProvider;
  kind: "managed" | "custom"; providerUserId: string; generation: number; status: ChatbotTargetStatus;
  /** The managed identity is a site-scoped projection, not a credential copy. */
}>;
export type ChannelConnection = Readonly<{
  id: string; siteId: string; provider: ChatbotTargetProvider; providerChannelId: string;
  generation: number; status: ChatbotTargetStatus;
}>;
export type TwitchTargetGrant = Readonly<{
  siteId: string; provider: "twitch"; channelConnectionId: string; channelGeneration: number;
  identityId: string; identityGeneration: number; broadcasterId: string; botId: string;
  validatedAtMs: number; expiresAtMs: number;
  botScopes: readonly string[]; broadcasterScopes: readonly string[]; botIsModerator: boolean;
}>;
export type TargetBinding = Readonly<{
  id: string; siteId: string; profileId: string; provider: ChatbotTargetProvider;
  identityId: string; channelConnectionId: string; generation: number;
  status: ChatbotTargetStatus; adapterStatus: ChatbotAdapterStatus;
  /** Explicit capability allowlist; never proof that the provider granted it. */
  capabilities: readonly ChatbotTargetCapability[]; grant: TwitchTargetGrant | null;
}>;
export type ChatbotTargetSnapshot = Readonly<{
  version: 1; profile: BotProfile; identities: readonly BotIdentity[];
  channels: readonly ChannelConnection[]; bindings: readonly TargetBinding[];
}>;
export type TargetSelection =
  | Readonly<{ mode: "event"; event: VerifiedTargetEvent }>
  | Readonly<{ mode: "default" }>
  | Readonly<{ mode: "explicit"; targetId: string }>;
/** The verification brand belongs to ingress; this is only its routing projection. */
export type VerifiedTargetEvent = Readonly<{
  verified: true; siteId: string; provider: ChatbotTargetProvider; channelId: string; botUserId: string;
  identityId: string; bindingGeneration: number; eventId: string; senderUserId: string; occurredAtMs: number; sourceChannelId: string | null;
}>;
export type TargetFailure = "invalid_snapshot" | "invalid_selection" | "wrong_site" | "profile_paused" |
  "revision_mismatch" | "no_target" | "target_not_allowed" | "target_conflict" | "target_inactive" |
  "provider_unsupported" | "adapter_unavailable" | "capability_unavailable" | "grant_required" |
  "event_unverified" | "event_stale" | "source_mismatch" | "identity_mismatch" | "bot_loop";
export type ResolvedTarget = Readonly<{
  siteId: string; profileId: string; activeRevision: number; targetId: string; bindingGeneration: number;
  provider: ChatbotTargetProvider; channelId: string; channelConnectionId: string; channelGeneration: number;
  identityId: string; identityKind: BotIdentity["kind"]; botUserId: string; identityGeneration: number;
  capability: ChatbotTargetCapability; eventId: string | null; eventReceiptKey: string | null; sourceOnly: true;
}>;
export type TargetResolution = Readonly<{ ok: true; target: ResolvedTarget }> | Readonly<{ ok: false; reason: TargetFailure }>;

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const id = (value: unknown): value is string => typeof value === "string" && ID.test(value);
const provider = (value: unknown): value is ChatbotTargetProvider => typeof value === "string" && (CHATBOT_TARGET_PROVIDERS as readonly string[]).includes(value);
const capability = (value: unknown): value is ChatbotTargetCapability => typeof value === "string" && (CHATBOT_TARGET_CAPABILITIES as readonly string[]).includes(value);
const generation = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value > 0;
const timestamp = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
const status = (value: unknown): value is ChatbotTargetStatus => typeof value === "string" && CONNECTION_STATUSES.has(value);
const adapter = (value: unknown): value is ChatbotAdapterStatus => typeof value === "string" && ADAPTER_STATUSES.has(value);
const providerId = (value: unknown, p: ChatbotTargetProvider): value is string => id(value) && (p !== "twitch" || TWITCH_ID.test(value));
function uniqueArray<T>(value: unknown, predicate: (value: unknown) => value is T, max = MAX_ROWS): value is readonly T[] {
  return Array.isArray(value) && value.length <= max && Array.from(value).every(predicate) && new Set(value).size === value.length;
}
function validScopeArray(value: unknown): value is readonly string[] {
  return uniqueArray(value, (v): v is string => typeof v === "string" && SCOPE.test(v));
}
function validProfile(v: unknown): v is BotProfile {
  return record(v) && id(v.id) && id(v.siteId) && generation(v.activeRevision) && typeof v.paused === "boolean" &&
    uniqueArray(v.targetIds, id) && (v.defaultTargetId === null || id(v.defaultTargetId) && v.targetIds.includes(v.defaultTargetId));
}
function validIdentity(v: unknown): v is BotIdentity {
  return record(v) && id(v.id) && id(v.siteId) && provider(v.provider) && providerId(v.providerUserId, v.provider) &&
    (v.kind === "custom" || v.kind === "managed") && generation(v.generation) && status(v.status);
}
function validChannel(v: unknown): v is ChannelConnection {
  return record(v) && id(v.id) && id(v.siteId) && provider(v.provider) && providerId(v.providerChannelId, v.provider) && generation(v.generation) && status(v.status);
}
function validGrant(v: unknown): v is TwitchTargetGrant {
  return record(v) && v.provider === "twitch" && id(v.siteId) && id(v.channelConnectionId) && generation(v.channelGeneration) &&
    id(v.identityId) && generation(v.identityGeneration) && providerId(v.broadcasterId, "twitch") && providerId(v.botId, "twitch") &&
    timestamp(v.validatedAtMs) && timestamp(v.expiresAtMs) && v.expiresAtMs > v.validatedAtMs && validScopeArray(v.botScopes) &&
    validScopeArray(v.broadcasterScopes) && typeof v.botIsModerator === "boolean";
}
function validBinding(v: unknown): v is TargetBinding {
  return record(v) && id(v.id) && id(v.siteId) && id(v.profileId) && provider(v.provider) && id(v.identityId) && id(v.channelConnectionId) &&
    generation(v.generation) && status(v.status) && adapter(v.adapterStatus) && uniqueArray(v.capabilities, capability, CHATBOT_TARGET_CAPABILITIES.length) &&
    (v.grant === null || v.provider === "twitch" && validGrant(v.grant));
}
function uniqueRows<T extends { id: string }>(value: unknown, predicate: (value: unknown) => value is T): value is readonly T[] {
  return Array.isArray(value) && value.length <= MAX_ROWS && Array.from(value).every(predicate) && new Set(value.map(v => v.id)).size === value.length;
}
function deny(reason: TargetFailure): TargetResolution { return { ok: false, reason }; }
function isEvent(v: unknown): v is VerifiedTargetEvent {
  return record(v) && v.verified === true && id(v.siteId) && provider(v.provider) && providerId(v.channelId, v.provider) &&
    providerId(v.botUserId, v.provider) && id(v.identityId) && generation(v.bindingGeneration) && id(v.eventId) && providerId(v.senderUserId, v.provider) && timestamp(v.occurredAtMs) &&
    (v.sourceChannelId === null || providerId(v.sourceChannelId, v.provider));
}

/**
 * Resolve exactly one target. Verified provider events can only follow their own
 * channel; explicit/manual and scheduled work must name one target or the
 * profile's explicit default. No fallback, wildcard, or cross-post behavior.
 * A resolved result is an intent, not durable dedup/lease or delivery proof.
 */
export function resolveChatbotTarget(snapshot: unknown, input: Readonly<{
  siteId: string; expectedRevision: number; capability: ChatbotTargetCapability; nowMs: number; selection: TargetSelection;
}>): TargetResolution {
  if (!input || !id(input.siteId) || !generation(input.expectedRevision) || !capability(input.capability) || !timestamp(input.nowMs) || !record(input.selection)) return deny("invalid_selection");
  if (!record(snapshot) || snapshot.version !== CHATBOT_TARGET_MODEL_VERSION || !validProfile(snapshot.profile) ||
    !uniqueRows(snapshot.identities, validIdentity) || !uniqueRows(snapshot.channels, validChannel) || !uniqueRows(snapshot.bindings, validBinding)) return deny("invalid_snapshot");
  const { profile, identities, channels, bindings } = snapshot;
  if (profile.siteId !== input.siteId) return deny("wrong_site");
  if (identities.some(v => v.siteId !== input.siteId) || channels.some(v => v.siteId !== input.siteId) || bindings.some(v => v.siteId !== input.siteId || v.profileId !== profile.id)) return deny("invalid_snapshot");
  const identitiesById = new Map(identities.map(v => [v.id, v]));
  const channelsById = new Map(channels.map(v => [v.id, v]));
  const bindingsById = new Map(bindings.map(v => [v.id, v]));
  if (profile.targetIds.some(targetId => !bindingsById.has(targetId)) || bindings.some(v => {
    const i = identitiesById.get(v.identityId), c = channelsById.get(v.channelConnectionId);
    return !i || !c || i.provider !== v.provider || c.provider !== v.provider;
  })) return deny("invalid_snapshot");
  if (profile.activeRevision !== input.expectedRevision) return deny("revision_mismatch");
  if (profile.paused) return deny("profile_paused");
  const selectedBindings = bindings.filter(v => profile.targetIds.includes(v.id));
  // Duplicate active identities on a channel must be rejected before choosing
  // any, including duplicate channel-connection rows for one provider channel.
  const activeChannelKeys = bindings.filter(v => v.status === "active").map(v => JSON.stringify([v.provider, channelsById.get(v.channelConnectionId)!.providerChannelId]));
  if (new Set(activeChannelKeys).size !== activeChannelKeys.length) return deny("target_conflict");
  const selection = input.selection;
  let binding: TargetBinding | undefined, event: VerifiedTargetEvent | null = null;
  if (selection.mode === "event") {
    if (Object.keys(selection).some(key => key !== "mode" && key !== "event")) return deny("invalid_selection");
    if (!isEvent(selection.event)) return deny("event_unverified");
    event = selection.event;
    if (event.siteId !== input.siteId) return deny("wrong_site");
    if (event.senderUserId === event.botUserId) return deny("bot_loop");
    if (event.sourceChannelId !== null && event.sourceChannelId !== event.channelId) return deny("source_mismatch");
    if (event.occurredAtMs > input.nowMs + 30_000 || input.nowMs - event.occurredAtMs > 10 * 60_000) return deny("event_stale");
    const matching = selectedBindings.filter(v => v.provider === event!.provider && channelsById.get(v.channelConnectionId)!.providerChannelId === event!.channelId);
    if (matching.length === 0) return deny("no_target");
    const active = matching.filter(v => v.status === "active");
    if (active.length !== 1) return deny("target_inactive");
    binding = active[0];
    if (binding.identityId !== event.identityId || binding.generation !== event.bindingGeneration || identitiesById.get(binding.identityId)!.providerUserId !== event.botUserId) return deny("identity_mismatch");
  } else if (selection.mode === "default" || selection.mode === "explicit") {
    if (Object.keys(selection).some(key => key !== "mode" && (selection.mode !== "explicit" || key !== "targetId"))) return deny("invalid_selection");
    const targetId = selection.mode === "default" ? profile.defaultTargetId : selection.targetId;
    if (targetId === null) return deny("no_target");
    if (!id(targetId)) return deny("invalid_selection");
    if (!profile.targetIds.includes(targetId)) return deny("target_not_allowed");
    binding = bindingsById.get(targetId);
  } else return deny("invalid_selection");
  if (!binding) return deny("no_target");
  const identity = identitiesById.get(binding.identityId)!, channel = channelsById.get(binding.channelConnectionId)!;
  if (binding.provider !== "twitch") return deny("provider_unsupported");
  if (binding.adapterStatus !== "available") return deny("adapter_unavailable");
  if (binding.status !== "active" || identity.status !== "active" || channel.status !== "active") return deny("target_inactive");
  // Only the existing Twitch chat transport is represented in v1. A separate
  // provider-specific actor/role policy is needed before moderation can route.
  if (!binding.capabilities.includes(input.capability) || input.capability === "chat.moderate" || ((input.capability === "chat.reply" || input.capability === "chat.receive") && !event) || (event && !binding.capabilities.includes("chat.receive"))) return deny("capability_unavailable");
  const grant = binding.grant;
  if (!grant || grant.siteId !== input.siteId || grant.channelConnectionId !== channel.id || grant.channelGeneration !== channel.generation ||
    grant.identityId !== identity.id || grant.identityGeneration !== identity.generation || grant.broadcasterId !== channel.providerChannelId || grant.botId !== identity.providerUserId ||
    grant.validatedAtMs > input.nowMs || grant.expiresAtMs <= input.nowMs || input.nowMs - grant.validatedAtMs >= CHATBOT_TARGET_GRANT_MAX_AGE_MS ||
    !hasTwitchChatbotGrant(grant, input.capability === "chat.receive" ? "read" : "write")) return deny("grant_required");
  // Chat event processing also requires the read grant, even when the intent's
  // immediate action is a response; a write-only identity cannot reply to input.
  if (event && !hasTwitchChatbotGrant(grant, "read")) return deny("grant_required");
  return { ok: true, target: Object.freeze({ siteId: input.siteId, profileId: profile.id, activeRevision: profile.activeRevision, targetId: binding.id,
    bindingGeneration: binding.generation, provider: binding.provider, channelId: channel.providerChannelId, channelConnectionId: channel.id, channelGeneration: channel.generation,
    identityId: identity.id, identityKind: identity.kind, botUserId: identity.providerUserId, identityGeneration: identity.generation,
    capability: input.capability, eventId: event?.eventId ?? null,
    // Stable across profile revision and identity rotation; durable storage must
    // reserve this receipt atomically before a runtime dispatch. Not a lease.
    eventReceiptKey: event ? JSON.stringify(["chatbot-event-v1", input.siteId, binding.provider, channel.providerChannelId, event.eventId]) : null, sourceOnly: true as const }) };
}
