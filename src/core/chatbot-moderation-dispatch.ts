/**
 * CB-04 provider adapter, deliberately separate from owner-token moderation
 * controls. Every call uses the separately validated bot's USER token; the
 * caller reserves an event durably, verifies the role and rechecks activation.
 * Twitch: https://dev.twitch.tv/docs/api/reference/moderation#get-moderated-channels
 * https://dev.twitch.tv/docs/api/reference/moderation#delete-chat-messages
 * https://dev.twitch.tv/docs/api/reference/moderation#warn-chat-user
 * https://dev.twitch.tv/docs/api/reference/moderation#ban-user
 */
import type { ChatbotModerationAction } from './chatbot-moderation';
import { TWITCH_WARNINGS_MANAGE_SCOPE } from './twitch-moderation-controls';
import { TWITCH_CHAT_ACTIONS_MANAGE_SCOPE, normalizeTwitchChatAction } from './twitch-chat-actions';
import { TWITCH_MODERATION_MANAGE_BANS_SCOPE, normalizeTwitchBanInput } from './twitch-moderation';

export const CHATBOT_MODERATED_CHANNELS_SCOPE = 'user:read:moderated_channels';
export const CHATBOT_AUTOMOD_MAX_TIMEOUT_SECONDS = 600;
const UID = /^[1-9]\d{0,31}$/u;
const CREDENTIAL = /^[\x21-\x7e]{1,2048}$/u;
const HELIX = 'https://api.twitch.tv/helix/moderation';
const REASON = 'SANCI: a csatorna automatikus moderációs szabálya.';
const PAGE_SIZE = 100;
const MAX_ROLE_PAGES = 2;

export const CHATBOT_AUTOMOD_ACTION_SCOPES = {
  warn: TWITCH_WARNINGS_MANAGE_SCOPE,
  delete: TWITCH_CHAT_ACTIONS_MANAGE_SCOPE,
  timeout: TWITCH_MODERATION_MANAGE_BANS_SCOPE,
} as const;
export type ChatbotAutoModScope = typeof CHATBOT_AUTOMOD_ACTION_SCOPES[keyof typeof CHATBOT_AUTOMOD_ACTION_SCOPES];
export type ChatbotModeratorRole = 'verified' | 'role_missing' | 'grant_unverified';
export type ChatbotModerationProviderOutcome = 'executed' | 'provider_rejected' |
  'provider_auth_failed' | 'provider_rate_limited' | 'provider_uncertain';
export type VerifiedModeratorContext = { clientId: string; accessToken: string; botId: string; channelId: string };

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function validContext(c: VerifiedModeratorContext): boolean {
  return typeof c.clientId === 'string' && CREDENTIAL.test(c.clientId) &&
    typeof c.accessToken === 'string' && CREDENTIAL.test(c.accessToken) &&
    typeof c.botId === 'string' && UID.test(c.botId) && typeof c.channelId === 'string' &&
    UID.test(c.channelId) && c.channelId !== c.botId;
}
function request(url: URL, c: VerifiedModeratorContext, method: 'GET' | 'POST' | 'DELETE', body?: unknown) {
  return fetch(url, {
    method, redirect: 'manual', signal: AbortSignal.timeout(4_000),
    headers: { 'Client-Id': c.clientId, Authorization: `Bearer ${c.accessToken}`,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}
function date(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 64 &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/u.test(value) && Number.isFinite(Date.parse(value));
}

/** Never cache role proof for enforcement. Check a maximum of two complete
 * pages (200 channels); incomplete/invalid/paged-out responses fail closed.
 */
export async function verifyChatbotModeratorRole(c: VerifiedModeratorContext,beforeProviderRead?:()=>Promise<boolean>): Promise<ChatbotModeratorRole> {
  if (!validContext(c)) return 'grant_unverified';
  const url = new URL(HELIX + '/channels');
  url.searchParams.set('user_id', c.botId);
  url.searchParams.set('first', String(PAGE_SIZE));
  const cursors = new Set<string>();
  try {
    for (let page = 0; page < MAX_ROLE_PAGES; page++) {
      if(beforeProviderRead&&!await beforeProviderRead())return 'grant_unverified';
      const response = await request(url, c, 'GET');
      if (response.status !== 200) return 'grant_unverified';
      const body: unknown = await response.json();
      if (!record(body) || !Array.isArray(body.data) || body.data.length > PAGE_SIZE || !record(body.pagination) ||
          body.data.some(row => !record(row) || typeof row.broadcaster_id !== 'string' || !UID.test(row.broadcaster_id))) {
        return 'grant_unverified';
      }
      if (body.data.some(row => row.broadcaster_id === c.channelId)) return 'verified';
      const cursor = body.pagination.cursor;
      if (cursor === undefined) return 'role_missing';
      if (typeof cursor !== 'string' || !cursor || cursor.length > 4096 || /[\u0000-\u0020\u007f]/u.test(cursor) || cursors.has(cursor)) return 'grant_unverified';
      cursors.add(cursor);
      url.searchParams.set('after', cursor);
    }
  } catch { /* No provider details or tokens in diagnostic data. */ }
  return 'grant_unverified';
}

/** Called once, only following a durable reservation and a current role+grant
 * recheck. User token must match botId. No broadcaster-token fallback, bulk
 * deletion, permanent ban, retry, or user content in the provider reason. */
export async function dispatchVerifiedChatbotModeration(c: VerifiedModeratorContext & {
  targetUserId: string; messageId: string; action: ChatbotModerationAction;
}): Promise<ChatbotModerationProviderOutcome> {
  if (!validContext(c) || typeof c.targetUserId !== 'string' || !UID.test(c.targetUserId) ||
      c.targetUserId === c.channelId || c.targetUserId === c.botId || !c.action || c.action.kind === 'ban') return 'provider_rejected';
  let url: URL, body: unknown, method: 'DELETE' | 'POST';
  switch (c.action.kind) {
    case 'delete': {
      const action = normalizeTwitchChatAction({ action: 'delete-message', messageId: c.messageId });
      if (!action || action.action !== 'delete-message') return 'provider_rejected';
      url = new URL(HELIX + '/chat'); url.searchParams.set('message_id', action.messageId); method = 'DELETE';
      break;
    }
    case 'warn':
      url = new URL(HELIX + '/warnings'); method = 'POST';
      body = { data: { user_id: c.targetUserId, reason: REASON } };
      break;
    case 'timeout': {
      const ban = normalizeTwitchBanInput({ userId: c.targetUserId, duration: c.action.durationSeconds, reason: REASON });
      if (!ban || ban.duration === null || ban.duration > CHATBOT_AUTOMOD_MAX_TIMEOUT_SECONDS) return 'provider_rejected';
      url = new URL(HELIX + '/bans'); method = 'POST';
      body = { data: { user_id: ban.userId, duration: ban.duration, reason: ban.reason } };
      break;
    }
    default: return 'provider_rejected';
  }
  url.searchParams.set('broadcaster_id', c.channelId);
  url.searchParams.set('moderator_id', c.botId);
  try {
    const response = await request(url, c, method, body);
    if (response.status === 401 || response.status === 403) return 'provider_auth_failed';
    if (response.status === 429) return 'provider_rate_limited';
    if ([400, 404, 409, 422].includes(response.status)) return 'provider_rejected';
    if (c.action.kind === 'delete') return response.status === 204 ? 'executed' : 'provider_uncertain';
    if (response.status !== 200) return 'provider_uncertain';
    const data: unknown = await response.json();
    if (!record(data) || !Array.isArray(data.data) || data.data.length !== 1 || !record(data.data[0])) return 'provider_uncertain';
    const item = data.data[0];
    if (item.user_id !== c.targetUserId || item.broadcaster_id !== c.channelId || item.moderator_id !== c.botId) return 'provider_uncertain';
    if (c.action.kind === 'warn') return item.reason === REASON ? 'executed' : 'provider_uncertain';
    // Timeout response must confirm a finite end-time, never an indefinite ban.
    if (c.action.kind !== 'timeout' || !date(item.created_at) || !date(item.end_time)) return 'provider_uncertain';
    const durationMs = Date.parse(item.end_time) - Date.parse(item.created_at);
    // Provider timestamps may round to seconds; never confirm a materially
    // different duration or an indefinitely applied ban as our timeout.
    return durationMs > 0 && Math.abs(durationMs - c.action.durationSeconds * 1000) <= 1_000
      ? 'executed' : 'provider_uncertain';
  } catch {
    // A transport/read error after a write may mean Twitch applied it. Never
    // retry automatically and never translate this into a successful action.
    return 'provider_uncertain';
  }
}
