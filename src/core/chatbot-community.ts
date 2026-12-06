import type { Env } from "../types/env.ts";
import { DEFAULT_SITE_ID } from "./site-context.ts";
import { commands, readCommand } from "./community-participation.ts";
import { acceptVerifiedCommunityChat } from "./community-twitch-bridge.ts";
import { projectTwitchChatbotEventSub, type VerifiedTwitchChatbotEventSub } from "./twitch-chatbot-eventsub.ts";

type CommunityEnv = Env & {
  COMMUNITY_PARTICIPATION_ENABLED?: string;
  COMMUNITY_CHAT_INGRESS_READY?: string;
  COMMUNITY_TWITCH_BROADCASTER_ID?: string;
  COMMUNITY_GIVEAWAYS_ENABLED?: string;
};
type BoundLiveBot = {
  subscriptionId: string; broadcasterId: string; botId: string;
  callback: string; activeRevision: number;
};

/**
 * Server-only CB07 adapter into the existing queue/giveaway domain.
 * Do not pass client JSON or synthetic simulation events here. The runtime
 * EventSub brand and active D1 binding are both verified before domain writes.
 * No network calls, new receipt store, or additional giveaway administration.
 * The existing community admin/public surfaces intentionally remain default-site
 * only; widening this adapter alone would cause hidden/unsupported rounds.
 */
export async function acceptTwitchChatbotCommunityEvent(
  env: CommunityEnv, siteId: string, verified: VerifiedTwitchChatbotEventSub, now = Date.now(), expectedRevision?: number
): Promise<boolean> {
  if (siteId !== DEFAULT_SITE_ID || env.COMMUNITY_PARTICIPATION_ENABLED !== "enabled" ||
      env.COMMUNITY_CHAT_INGRESS_READY !== "enabled" || !verified || verified.kind !== "notification" ||
      (env.COMMUNITY_TWITCH_BROADCASTER_ID !== undefined &&
       (!/^\d{1,32}$/u.test(env.COMMUNITY_TWITCH_BROADCASTER_ID) || verified.broadcasterId !== env.COMMUNITY_TWITCH_BROADCASTER_ID)) ||
      typeof verified.subscriptionId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/u.test(verified.subscriptionId)) return false;
  const command = readCommand(verified.notification?.text);
  if (!command || (commands[command][0] === "giveaway" && env.COMMUNITY_GIVEAWAYS_ENABLED !== "enabled")) return false;

  // Resolve the binding from the actual enabled D1 subscription and current
  // bot/broadcaster connections, not from caller-provided identity strings.
  const binding = await env.DB.prepare(`SELECT s.subscription_id AS subscriptionId,s.broadcaster_id AS broadcasterId,
      s.bot_id AS botId,s.callback,c.active_revision AS activeRevision
    FROM chatbot_subscriptions s JOIN chatbot_configs c ON c.site_id=s.site_id
      JOIN bot_connections b ON b.site_id=s.site_id
      JOIN site_twitch_connections t ON t.site_id=s.site_id AND t.broadcaster_id=s.broadcaster_id
    WHERE s.site_id=? AND s.subscription_id=? AND s.status='enabled' AND c.paused=0
      AND c.active_revision IS NOT NULL AND c.active_json IS NOT NULL
      AND b.bot_user_id=s.bot_id AND b.channel_id=s.broadcaster_id AND b.status='connected' AND s.bot_id<>s.broadcaster_id
      AND t.status='connected' LIMIT 1`).bind(siteId, verified.subscriptionId).first<BoundLiveBot>();
  if (!binding || !Number.isSafeInteger(binding.activeRevision) || binding.activeRevision < 1 ||
      (expectedRevision !== undefined && expectedRevision !== binding.activeRevision)) return false;
  let projection;
  try { projection = projectTwitchChatbotEventSub(verified, { siteId, ...binding }); }
  catch { return false; } // Includes unverified lookalikes and cross-tenant/callback mismatches.
  if (projection.kind !== "event" || !projection.event.login) return false;
  const event = projection.event;
  // The domain has its own durable site/message receipt and rechecks the exact
  // revision, subscription, bot and broadcaster in the same write transaction.
  // Any D1 error propagates so ingress can return 503 rather than lose the event.
  return acceptVerifiedCommunityChat(env, siteId, {
    broadcasterId: event.channelId, chatterId: event.userId, chatterLogin: event.login,
    messageId: event.messageId, text: event.text, occurredAt: event.occurredAtMs, badges: event.badges
  }, now, {
    activeRevision: binding.activeRevision, subscriptionId: binding.subscriptionId,
    channelId: binding.broadcasterId, botId: binding.botId, deliveryId: projection.deliveryId, callback:binding.callback
  });
}
