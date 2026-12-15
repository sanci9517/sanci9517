import { error, ok } from "../../core/response";
import { requireScheduleEditorAccess } from "../../core/auth/schedule-editor-access";
import type { Env } from "../../types/env";
import { tenantMutationFence } from "../../core/auth/tenant-mutation-fence";
import { readAuthJson } from "../../core/auth/auth-route-context";
import { DEFAULT_SITE_ID } from "../../core/site-context";
import { scheduleArtworkKey, SCHEDULE_ARTWORK_JOIN, SCHEDULE_ARTWORK_SELECT, validScheduleArtworkId } from "../../core/schedule-artwork.ts";

type ScheduleBody = { id?: unknown; title?: unknown; platform?: unknown; startsAt?: unknown; endsAt?: unknown; status?: unknown; url?: unknown; notes?: unknown };
type PublicationState = 'private' | 'published' | 'modified' | 'invalid';
// Compare only the public snapshot fields; private notes and artwork are excluded.
const SCHEDULE_PUBLICATION_STATE = `COALESCE((SELECT CASE
  WHEN NOT json_valid(p.value_json) THEN 'invalid'
  WHEN json_type(p.value_json,'$.title') IS NOT 'text'
    OR json_type(p.value_json,'$.platform') IS NOT 'text'
    OR json_type(p.value_json,'$.startsAt') IS NOT 'text'
    OR json_type(p.value_json,'$.status') IS NOT 'text'
    OR COALESCE(json_type(p.value_json,'$.endsAt'),'missing') NOT IN ('text','null')
    OR COALESCE(json_type(p.value_json,'$.url'),'missing') NOT IN ('text','null') THEN 'invalid'
  WHEN json_extract(p.value_json,'$.title') IS e.title
    AND json_extract(p.value_json,'$.platform') IS e.platform
    AND json_extract(p.value_json,'$.startsAt') IS e.starts_at
    AND json_extract(p.value_json,'$.endsAt') IS e.ends_at
    AND json_extract(p.value_json,'$.status') IS e.status
    AND json_extract(p.value_json,'$.url') IS e.url THEN 'published'
  ELSE 'modified' END
  FROM site_settings p WHERE p.key=('schedule-publication:' || e.site_id || ':' || e.id)), 'private')`;
type ScheduleRow = { id: string; title: string; platform: string; starts_at: string; ends_at: string | null; status: string; url: string | null; notes: string; image_asset_id: string | null; publication_state?:PublicationState };
const STATUSES = new Set(["scheduled", "live", "completed", "cancelled"]);

function normalize(body: ScheduleBody) {
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const platform = typeof body.platform === "string" ? body.platform.trim() : "";
  const startsAt = typeof body.startsAt === "string" ? body.startsAt.trim() : "";
  const endsAt = typeof body.endsAt === "string" && body.endsAt.trim() ? body.endsAt.trim() : null;
  const status = typeof body.status === "string" ? body.status.trim() : "scheduled";
  const url = typeof body.url === "string" && body.url.trim() ? body.url.trim() : null;
  const notes = typeof body.notes === "string" ? body.notes.trim() : "";

  if (!title || title.length > 160 || !platform || platform.length > 40 || !startsAt || startsAt.length > 40 || !STATUSES.has(status) || (url && url.length > 500) || notes.length > 500) return null;

  if(url){try{const link=new URL(url);if(!["http:","https:"].includes(link.protocol)||link.username||link.password)return null;}catch{return null;}}
  const startMs = Date.parse(startsAt);
  const endMs = endsAt ? Date.parse(endsAt) : null;
  if (!Number.isFinite(startMs)) return null;
  if (endMs !== null && !Number.isFinite(endMs)) return null;
  if (endMs !== null && endMs <= startMs) return null;

  // A live stream cannot be scheduled in the future, and a completed stream cannot start in the future.
  const now = Date.now();
  if (status === "live" && startMs > now) return null;
  if (status === "completed" && startMs > now) return null;

  return { title, platform, startsAt, endsAt, status, url, notes };
}
function mapRow(row: ScheduleRow) { return { id: row.id, title: row.title, platform: row.platform, startsAt: row.starts_at, endsAt: row.ends_at, status: row.status, url: row.url, notes: row.notes, imageAssetId: validScheduleArtworkId(row.image_asset_id) ? row.image_asset_id.toLowerCase() : null }; }

// Only trusted callers that have resolved a path-bound Creator session may
// supply this context. Its fence checks the same session and active membership
// again at the actual database operation.
export type ScopedScheduleAccess = {user:{id:string};fence:{sql:string;args:string[]}};
export async function adminScheduleRoute(request: Request, env: Env, siteId: string, scoped?:ScopedScheduleAccess): Promise<Response> {
  const access=scoped?.user??await requireScheduleEditorAccess(request,env,siteId);
  if(access instanceof Response)return access;
  const user=access;
  const fence=scoped?.fence??tenantMutationFence(siteId,user.id,"editor",env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled");
  const audit=(action:string,id:string,metadata:unknown)=>env.DB.prepare("INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes()=1").bind(crypto.randomUUID(),user.id,action,"schedule_item",id,JSON.stringify(metadata));
  const committed=(results:D1Result[])=>results[0]?.meta.changes===1&&results[1]?.meta.changes===1;
  if (request.method === "GET") {
    const rows = await env.DB.prepare(`SELECT e.id,e.title,e.platform,e.starts_at,e.ends_at,e.status,e.url,e.notes,${SCHEDULE_ARTWORK_SELECT}${scoped?", "+SCHEDULE_PUBLICATION_STATE+" AS publication_state":""} FROM schedule_items e${SCHEDULE_ARTWORK_JOIN} WHERE e.site_id=?${scoped?' AND '+scoped.fence.sql:''} ORDER BY e.starts_at ASC LIMIT 500`).bind(siteId,...(scoped?.fence.args??[])).all<ScheduleRow>();
    return ok(rows.results.map(row=>scoped?{...mapRow(row),published:row.publication_state!=='private',publicationState:row.publication_state??'private'}:mapRow(row)));
  }
  if(request.headers.get("Origin")!==new URL(request.url).origin||request.headers.get("Sec-Fetch-Site")==="cross-site")
    return error("INVALID_ORIGIN",403);
  if(!/^application\/json(?:\s*;|\s*$)/i.test(request.headers.get("Content-Type")||""))
    return error("INVALID_CONTENT_TYPE",415);
  let body: ScheduleBody;
  try { body = (siteId===DEFAULT_SITE_ID?await request.json():await readAuthJson(request)) as ScheduleBody; } catch { return error("INVALID_JSON", 400); }
  if(!body||typeof body!=="object"||Array.isArray(body))return error("INVALID_SCHEDULE_ITEM",400);
  if(scoped){
    const keys=request.method==="DELETE"?["id"]:["title","platform","startsAt","endsAt","status","url","notes",...(request.method==="PUT"?["id"]:[])];
    if(Object.keys(body).some(k=>!keys.includes(k)))return error("INVALID_SCHEDULE_ITEM",400);
    if(request.method!=="POST"&&!validScheduleArtworkId(body.id))return error("INVALID_SCHEDULE_ITEM",400);
  }
  if (request.method === "POST") {
    const data = normalize(body); if (!data) return error("INVALID_SCHEDULE_ITEM", 400);
    const id = crypto.randomUUID();
    const results=await env.DB.batch([
      env.DB.prepare(`INSERT INTO schedule_items (id,site_id,title,platform,starts_at,ends_at,status,url,notes) SELECT ?,?,?,?,?,?,?,?,? WHERE ${fence.sql}`).bind(id, siteId, data.title, data.platform, data.startsAt, data.endsAt, data.status, data.url, data.notes,...fence.args),
      audit("schedule.create",id,{siteId})
    ]);
    if(!committed(results))return error("SCHEDULE_WRITE_CONFLICT",409);
    return ok({ id, ...data });
  }
  if (request.method === "PUT") {
    const id = typeof body.id === "string" ? body.id.trim() : ""; const data = normalize(body);
    if (!id || !data) return error("INVALID_SCHEDULE_ITEM", 400);
    const result = await env.DB.prepare(`SELECT id FROM schedule_items WHERE id=? AND site_id=? LIMIT 1`).bind(id,siteId).first<{id:string}>();
    if (!result) return error("NOT_FOUND", 404, "Schedule item not found");
    const results=await env.DB.batch([
      env.DB.prepare(`UPDATE schedule_items SET title=?,platform=?,starts_at=?,ends_at=?,status=?,url=?,notes=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND site_id=? AND ${fence.sql}`).bind(data.title,data.platform,data.startsAt,data.endsAt,data.status,data.url,data.notes,id,siteId,...fence.args),
      audit("schedule.update",id,{siteId})
    ]);
    if(!committed(results))return error("SCHEDULE_WRITE_CONFLICT",409);
    return ok({ id, ...data });
  }
  if (request.method === "DELETE") {
    const id = typeof body.id === "string" ? body.id.trim() : ""; if (!id) return error("INVALID_SCHEDULE_ITEM", 400);
    const result = await env.DB.prepare("SELECT id FROM schedule_items WHERE id=? AND site_id=? LIMIT 1").bind(id, siteId).first<{id:string}>();
    if (!result) return error("NOT_FOUND", 404, "Schedule item not found");
    const results=await env.DB.batch([
      env.DB.prepare(`DELETE FROM schedule_items WHERE id=? AND site_id=? AND ${fence.sql}`).bind(id,siteId,...fence.args),
      audit("schedule.delete",id,{siteId}),
      scoped
        ?env.DB.prepare("DELETE FROM site_settings WHERE key IN (?,?) AND changes()=1").bind(scheduleArtworkKey(siteId,id),'schedule-publication:'+siteId+':'+id)
        :env.DB.prepare("DELETE FROM site_settings WHERE key=? AND changes()=1").bind(scheduleArtworkKey(siteId,id))
    ]);
    if(!committed(results))return error("SCHEDULE_WRITE_CONFLICT",409);
    return ok({ id, deleted: true });
  }
  return error("METHOD_NOT_ALLOWED", 405);
}
