import { error } from "../../core/response.ts";
import { projectTwitchEventSubNotification, verifyTwitchEventSubMessage } from "../../core/twitch-eventsub-webhook.ts";
import type { Env } from "../../types/env.ts";

const SITE_ID = /^[a-zA-Z0-9_-]{1,80}$/u;
const NO_STORE = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

export async function twitchEventSubWebhookRoute(request: Request, env: Env, siteId: string, now = Date.now()): Promise<Response> {
  if (request.method !== "POST") return error("METHOD_NOT_ALLOWED", 405);
  if (!SITE_ID.test(siteId)) return error("TWITCH_EVENTSUB_INVALID_MESSAGE", 400);
  if (env.TWITCH_EVENTSUB_DELIVERY_READY !== "enabled") return error("TWITCH_EVENTSUB_NOT_CONFIGURED", 503);
  let message;
  try { message = await verifyTwitchEventSubMessage(request, env.TWITCH_EVENTSUB_SECRET ?? "", now); }
  catch (cause) {
    const code = cause instanceof Error ? cause.message : "TWITCH_EVENTSUB_INVALID_MESSAGE";
    if (code === "TWITCH_EVENTSUB_BODY_TOO_LARGE") return error(code, 413);
    if (code === "TWITCH_EVENTSUB_NOT_CONFIGURED") return error(code, 503);
    if (code === "TWITCH_EVENTSUB_STALE_MESSAGE") return error(code, 403);
    if (code === "TWITCH_EVENTSUB_SIGNATURE_INVALID") return error(code, 403);
    return error("TWITCH_EVENTSUB_INVALID_MESSAGE", 400);
  }
  try {
    const connection = await env.DB.prepare("SELECT broadcaster_id FROM site_twitch_connections WHERE site_id=? AND status='connected' LIMIT 1")
      .bind(siteId).first<{ broadcaster_id: string }>();
    if (!connection || !/^\d{1,32}$/u.test(connection.broadcaster_id)) return error("TWITCH_EVENTSUB_CONNECTION_NOT_FOUND", 404);
    const envelope = message.body.subscription as Record<string, unknown>;
    const condition = envelope.condition && typeof envelope.condition === "object" && !Array.isArray(envelope.condition)
      ? envelope.condition as Record<string, unknown> : null;
    if (!condition || condition.broadcaster_user_id !== connection.broadcaster_id) return error("TWITCH_EVENTSUB_BROADCASTER_MISMATCH", 403);
    if (message.messageType === "webhook_callback_verification") {
      const challenge = message.body.challenge;
      if (typeof challenge !== "string" || challenge.length < 1 || challenge.length > 2048 || /[\r\n\u0000]/u.test(challenge)) return error("TWITCH_EVENTSUB_INVALID_MESSAGE", 400);
      return new Response(challenge, { status: 200, headers: { ...NO_STORE, "Content-Type": "text/plain; charset=utf-8", "Content-Length": String(new TextEncoder().encode(challenge).byteLength) } });
    }
    if (message.messageType === "revocation") {
      // Revocations are authenticated but do not mutate connection state until the Admin explicitly reconciles it.
      return new Response(null, { status: 204, headers: NO_STORE });
    }
    const projection = projectTwitchEventSubNotification(message, connection.broadcaster_id);
    const insert = await env.DB.prepare(`INSERT OR IGNORE INTO twitch_eventsub_events
      (site_id,message_id,event_type,broadcaster_id,occurred_at,received_at,expires_at,event_json)
      VALUES (?,?,?,?,?,?,?,?)`)
      .bind(siteId, message.messageId, projection.eventType, projection.broadcasterId, projection.occurredAt,
        new Date(now).toISOString(), now + 30 * 24 * 60 * 60 * 1000, JSON.stringify(projection.event)).run();
    // A duplicate Twitch delivery is successful and cannot create a second event row.
    const changes = insert.meta?.changes;
    if (Number.isSafeInteger(changes) && (changes === 1 || changes === 0)) {
      return new Response(null, { status: 204, headers: NO_STORE });
    }
    return error("TWITCH_EVENTSUB_STORAGE_UNAVAILABLE", 503);
  } catch (cause) {
    const code = cause instanceof Error ? cause.message : "";
    if (code === "TWITCH_EVENTSUB_UNSUPPORTED_MESSAGE" || code === "TWITCH_EVENTSUB_INVALID_MESSAGE") return error(code, 400);
    if (code === "TWITCH_EVENTSUB_BROADCASTER_MISMATCH") return error(code, 403);
    return error("TWITCH_EVENTSUB_STORAGE_UNAVAILABLE", 503);
  }
}

export async function purgeExpiredTwitchEventSubEvents(env: Env, now = Date.now()): Promise<number> {
  const result = await env.DB.prepare("DELETE FROM twitch_eventsub_events WHERE expires_at <= ?").bind(now).run();
  return Number(result.meta?.changes ?? 0);
}
