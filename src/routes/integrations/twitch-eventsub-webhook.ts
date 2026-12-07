import { error } from "../../core/response.ts";
import { requestHostSiteBinding } from "../../core/site-domain.ts";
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
  // A verified, callback-bound revocation is advisory. Acknowledge it even
  // after disconnect; never change the OAuth connection, registrations or
  // stored history in response to a generic EventSub revocation.
  if (message.messageType === "revocation") return new Response(null, { status: 204, headers: NO_STORE });
  try {
    // The signed provider callback includes the exact host; host routing
    // must still match the deployment binding and active verified domain.
    // In particular, a host reassigned/deactivated after Worker ingress
    // resolution must not admit another event into its former tenant.
    const host=requestHostSiteBinding(request,env);
    if(!host||host.siteId!==siteId)return error("TWITCH_EVENTSUB_BROADCASTER_MISMATCH",403);
    const hostFence = `s.status='active' AND (?=0 OR EXISTS (
      SELECT 1 FROM site_domains d WHERE d.site_id=s.id AND d.hostname=? AND d.status='verified' AND d.verified_at IS NOT NULL))`;
    const hostParams = [host.requiresVerifiedDomain?1:0,host.hostname] as const;
    const connection = await env.DB.prepare(`SELECT c.id,c.broadcaster_id FROM site_twitch_connections c
      JOIN sites s ON s.id=c.site_id WHERE c.site_id=? AND c.status='connected' AND ${hostFence} LIMIT 1`)
      .bind(siteId,...hostParams).first<{ id: string; broadcaster_id: string }>();
    if (!connection || typeof connection.id !== "string" || !connection.id || !/^\d{1,32}$/u.test(connection.broadcaster_id)) return error("TWITCH_EVENTSUB_CONNECTION_NOT_FOUND", 404);
    const envelope = message.body.subscription as Record<string, unknown>;
    const condition = envelope.condition && typeof envelope.condition === "object" && !Array.isArray(envelope.condition)
      ? envelope.condition as Record<string, unknown> : null;
    if (!condition || condition.broadcaster_user_id !== connection.broadcaster_id) return error("TWITCH_EVENTSUB_BROADCASTER_MISMATCH", 403);
    if (message.messageType === "webhook_callback_verification") {
      const challenge = message.body.challenge;
      if (typeof challenge !== "string" || challenge.length < 1 || challenge.length > 2048 || /[\r\n\u0000]/u.test(challenge)) return error("TWITCH_EVENTSUB_INVALID_MESSAGE", 400);
      return new Response(challenge, { status: 200, headers: { ...NO_STORE, "Content-Type": "text/plain; charset=utf-8", "Content-Length": String(new TextEncoder().encode(challenge).byteLength) } });
    }
    const projection = projectTwitchEventSubNotification(message, connection.broadcaster_id);
    // The local broadcaster may be replaced during HMAC/SQL admission. Make
    // exact current ownership part of the insertion predicate, rather than a
    // separate precheck. Suppress only the unique message-ID collision, not
    // other invalid constraints/errors a generic INSERT OR IGNORE can hide.
    const eventJson=JSON.stringify(projection.event);
    const insert = await env.DB.prepare(`INSERT INTO twitch_eventsub_events
      (site_id,message_id,event_type,broadcaster_id,occurred_at,received_at,expires_at,event_json)
      SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM site_twitch_connections c JOIN sites s ON s.id=c.site_id
        WHERE c.site_id=? AND c.id=? AND c.broadcaster_id=? AND c.status='connected' AND ${hostFence})
      ON CONFLICT(site_id,message_id) DO NOTHING`)
      .bind(siteId, message.messageId, projection.eventType, projection.broadcasterId, projection.occurredAt,
        new Date(now).toISOString(), now + 30 * 24 * 60 * 60 * 1000, eventJson,
        siteId, connection.id, connection.broadcaster_id,...hostParams).run();
    const changes = insert.meta?.changes;
    if (changes === 1) return new Response(null, { status: 204, headers: NO_STORE });
    if (changes === 0) {
      const existing = await env.DB.prepare(`SELECT 1 AS accepted FROM twitch_eventsub_events e
        JOIN site_twitch_connections c ON c.site_id=e.site_id AND c.broadcaster_id=e.broadcaster_id
        JOIN sites s ON s.id=c.site_id
        WHERE e.site_id=? AND e.message_id=? AND e.event_type=? AND e.broadcaster_id=? AND e.occurred_at=? AND e.event_json=?
          AND c.id=? AND c.status='connected' AND ${hostFence} LIMIT 1`)
        .bind(siteId, message.messageId, projection.eventType, projection.broadcasterId, projection.occurredAt,eventJson,
          connection.id,...hostParams).first<{ accepted: number }>();
      if (existing?.accepted === 1) return new Response(null, { status: 204, headers: NO_STORE });
      return error("TWITCH_EVENTSUB_BROADCASTER_MISMATCH", 403);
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
