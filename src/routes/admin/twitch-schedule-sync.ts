import { error, ok } from "../../core/response";
import { requireSiteAdminAccess } from "../../core/auth/schedule-editor-access";
import { syncTwitchSchedule } from "../../core/schedule/twitch-sync";
import type { Env } from "../../types/env";
import { getCanonicalSiteContext } from "../../core/site-context";

type Body = {
  connectionId?: unknown;
  startAt?: unknown;
  endAt?: unknown;
};

function normalize(body: Body) {
  const connectionId = typeof body.connectionId === "string" ? body.connectionId.trim() : "";
  const startAt = typeof body.startAt === "string" ? body.startAt.trim() : "";
  const endAt = typeof body.endAt === "string" ? body.endAt.trim() : "";
  if (!connectionId || !startAt || !endAt) return null;
  if (!Number.isFinite(Date.parse(startAt)) || !Number.isFinite(Date.parse(endAt)) || Date.parse(endAt) <= Date.parse(startAt)) {
    return null;
  }
  return { connectionId, startAt, endAt };
}

export async function adminTwitchScheduleSyncRoute(request: Request, env: Env,siteId:string): Promise<Response> {
  const user=await requireSiteAdminAccess(request,env,siteId);
  if(user instanceof Response)return user;
  // The legacy imported schedule source uniqueness and sync lock are not yet
  // tenant-aware. Never silently attach another creator's imported rows.
  if(siteId!==getCanonicalSiteContext().siteId)return error("SCHEDULE_SYNC_TENANT_NOT_READY",403);
  if (request.method !== "POST") return error("METHOD_NOT_ALLOWED", 405);
  if(request.headers.get("Origin")!==new URL(request.url).origin||request.headers.get("Sec-Fetch-Site")==="cross-site")return error("INVALID_ORIGIN",403);

  let body: Body;
  try { body = await request.json() as Body; } catch { return error("INVALID_JSON", 400); }
  const data = body&&typeof body==="object"&&!Array.isArray(body)?normalize(body):null;
  if (!data) return error("INVALID_SCHEDULE_SYNC_REQUEST", 400);

  try {
    const result = await syncTwitchSchedule(env, siteId, user.id, data.connectionId, {
      startAt: data.startAt,
      endAt: data.endAt
    });
    return ok(result);
  } catch (e) {
    const code = e instanceof Error ? e.message : "SCHEDULE_SYNC_FAILED";
    if (code === "SCHEDULE_SYNC_ALREADY_RUNNING") return error(code, 409, "Schedule sync is already running");
    if (code === "TWITCH_CONNECTION_NOT_FOUND") return error(code, 404, "Twitch connection not found");
    if (code === "TWITCH_SCHEDULE_REAUTHORIZATION_REQUIRED") return error(code, 401, "Twitch authorization must be renewed");
    if (code === "TWITCH_SCHEDULE_RATE_LIMITED") return error(code, 429, "Twitch schedule rate limited");
    if (code === "TWITCH_SCHEDULE_SOURCE_EMPTY") return ok({
      status: "source_empty",
      seenCount: 0,
      upsertedCount: 0,
      missingCount: 0
    });
    return error("SCHEDULE_SYNC_FAILED", 502, "Twitch schedule sync failed");
  }
}
