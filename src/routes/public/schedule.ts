import { error, ok } from "../../core/response";
import { readPublicSchedule } from "../../core/schedule-read";
import type { Env } from "../../types/env";
import { getCanonicalSiteContext } from "../../core/site-context";

const parseList = (value: string | null) => value
  ? value.split(",").map(item => item.trim()).filter(Boolean)
  : undefined;

export async function publicScheduleRoute(request: Request, env: Env, siteId = getCanonicalSiteContext().siteId, options?: {workspacePreview?:boolean;creatorPublished?:boolean}): Promise<Response> {
  const url = new URL(request.url);

  try {
    const items = await readPublicSchedule(env.DB, {
      siteId,
      mode: url.searchParams.get("mode") ?? undefined,
      limit: url.searchParams.has("limit") ? Number(url.searchParams.get("limit")) : undefined,
      statuses: parseList(url.searchParams.get("statuses")),
      platforms: parseList(url.searchParams.get("platforms")),
      order: url.searchParams.get("order") ?? undefined,
      weekStart: url.searchParams.get("weekStart") ?? undefined
    }, options);
    return ok(items);
  } catch {
    return error("INVALID_SCHEDULE_QUERY", 400, "Invalid schedule query");
  }
}
