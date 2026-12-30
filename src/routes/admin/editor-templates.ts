import {AUTHORED_BREAKPOINTS_READY,authoredBreakpointReadReady,hasAuthoredBreakpointData,verifiedAuthoredBreakpointContext} from '../../core/authored-breakpoint-security.ts';
import { error, ok } from "../../core/response";
import { requireSiteGrant } from "../../core/auth/site-access";
import { editorLibrarySessionFence, type EditorLibrarySessionFence } from "../../core/auth/editor-library-session-fence";
import { normalizeEditorDocument } from "../../core/page-model";
import { validateDraftStructure } from "../../core/editor-validation";
import { collectPublicationAssetIds, hasAbsoluteMediaLibraryUrl, validatePublicationAssets, validatePublicationForms } from "../../core/editor-publication";
import { createSavedTemplateTransfer, validateSavedTemplateTransfer, SAVED_TEMPLATE_TRANSFER_MAX_BYTES, type SavedTemplateTransfer,type AuthoredSavedTemplateTransfer } from "../../../public/editor-v2/core/component-instances.js";
import { mediaUrlOrigins } from "./media";
import type { Env } from "../../types/env";

export const MAX_EDITOR_TEMPLATE_BYTES = 200_000;
const MAX_ACTIVE = 100;
const MAX_TOTAL = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const validSourcePageId = (id: string) => UUID.test(id) || (id.startsWith("page_") && UUID.test(id.slice(5)));
const CATEGORIES = new Set(["page", "landing", "creator", "campaign", "other"]);
const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === "object" && !Array.isArray(value));
const isName = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0 && value.trim().length <= 160 && !/[\u0000-\u001f\u007f<>]/.test(value);
const isDescription = (value: unknown): value is string => typeof value === "string" && value.trim().length <= 500 && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value);
const unavailable = () => error("TEMPLATE_LIBRARY_UNAVAILABLE", 503, "A sablonkönyvtár most nem érhető el.");
const conflict = () => error("TEMPLATE_REVISION_CONFLICT", 409, "A sablon időközben megváltozott. Töltsd be újra a könyvtárat.");
const notFound = () => error("TEMPLATE_NOT_FOUND", 404, "A sablon nem található ezen a webhelyen.");

type TemplateRow = { id: string; siteId: string; ownerUserId: string; visibilityScope: "user" | "site"; name: string; description: string; category: string; templateVersion: number; revision: number; schemaVersion: number; templateJson: string; createdAt: string; updatedAt: string; archivedAt: string | null };
type TemplateMeta = Omit<TemplateRow, "templateJson">;

function safeMetadata(row: TemplateMeta, archived = false): boolean {
  return UUID.test(row.id) && typeof row.siteId === "string" && row.siteId.length > 0 && typeof row.ownerUserId === "string" && row.ownerUserId.length > 0 && ["user", "site"].includes(row.visibilityScope) && isName(row.name) && typeof row.description === "string" && row.description.length <= 500 && CATEGORIES.has(row.category) &&
    Number.isInteger(row.templateVersion) && row.templateVersion > 0 && Number.isInteger(row.revision) && row.revision > 0 && Number.isInteger(row.schemaVersion) && row.schemaVersion > 0 &&
    typeof row.createdAt === "string" && Number.isFinite(Date.parse(row.createdAt)) && typeof row.updatedAt === "string" && Number.isFinite(Date.parse(row.updatedAt)) &&
    (archived ? typeof row.archivedAt === "string" && Number.isFinite(Date.parse(row.archivedAt)) : row.archivedAt === null);
}
function metadata(row: TemplateMeta) {
  // Internal owner IDs are used for isolation but are not exposed to other site members.
  return { id: row.id, siteId: row.siteId, visibilityScope: row.visibilityScope, name: row.name, description: row.description, category: row.category, templateVersion: row.templateVersion, revision: row.revision, schemaVersion: row.schemaVersion, createdAt: row.createdAt, updatedAt: row.updatedAt, archivedAt: row.archivedAt };
}
function expectedContext(owner: unknown, site: unknown, authorizedOwner: string, authorizedSite: string): Response | null {
  if (typeof owner !== "string" || owner !== authorizedOwner) return error("TEMPLATE_OWNER_CHANGED", 409, "A bejelentkezett fiók megváltozott. Töltsd újra a szerkesztőt.");
  if (typeof site !== "string" || site !== authorizedSite) return error("TEMPLATE_SITE_CHANGED", 409, "A megnyitott webhely megváltozott. Töltsd újra a szerkesztőt.");
  return null;
}
function sameOriginJson(request: Request): Response | null {
  const url = new URL(request.url);
  if (request.headers.get("Origin") !== url.origin || request.headers.get("Sec-Fetch-Site") === "cross-site") return error("INVALID_ORIGIN", 403);
  if (!/^application\/json(?:\s*;|\s*$)/i.test(request.headers.get("Content-Type") || "")) return error("INVALID_CONTENT_TYPE", 415);
  return null;
}
async function readJson(request: Request): Promise<Record<string, unknown> | Response> {
  const maxBytes = SAVED_TEMPLATE_TRANSFER_MAX_BYTES + 8_192;
  const declared = request.headers.get("Content-Length");
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > maxBytes)) return error("REQUEST_TOO_LARGE", 413);
  if (!request.body) return error("INVALID_JSON", 400);
  const reader = request.body.getReader(), decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: false });
  let bytes = 0, text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) { await reader.cancel(); return error("REQUEST_TOO_LARGE", 413); }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    const value: unknown = JSON.parse(text);
    if (!isRecord(value)) return error("INVALID_JSON", 400);
    if (value.action !== "import" && bytes > 8_192) return error("REQUEST_TOO_LARGE", 413);
    return value;
  } catch { return error("INVALID_JSON", 400); }
  finally { reader.releaseLock(); }
}
// A page-sourced template must still represent the exact saved source at
// commit time. This closes the race where the page drops its media dependency
// and that asset is archived while the previously-read snapshot is in flight.
type TemplateSource = {id:string;title:string;slug:string;description:string;contentJson:string};
const sourcePageMatches = (siteId:string,source:TemplateSource) => ({
  sql:"EXISTS(SELECT 1 FROM pages source WHERE source.site_id=? AND source.id=? AND source.archived_at IS NULL AND source.content_json=? AND source.title=? AND source.slug=? AND source.description IS ?)",
  args:[siteId,source.id,source.contentJson,source.title,source.slug,source.description]
});
const sourcePageChanged = () => error("TEMPLATE_SOURCE_CHANGED",409,"A forrásoldal időközben megváltozott. Töltsd be újra, majd ismételd meg a műveletet.");
async function sourcePageStillMatches(env:Env, match:ReturnType<typeof sourcePageMatches>):Promise<boolean>{
  const row=await env.DB.prepare(`SELECT ${match.sql} AS matches`).bind(...match.args).first<{matches:number}>();
  return row?.matches===1;
}
const invalidTransfer = () => error("TEMPLATE_TRANSFER_UNSUPPORTED", 400, "A sablonfájl nem ehhez a webhelyhez tartozik, vagy nem támogatott tartalmat, egyedi kódot, illetve privát adatot tartalmaz.");
// Keep the existing public error code; distinguish missing binding from an
// unavailable publication without disclosing whether a foreign form exists.
const templateFormDependencyError = (reason: string) => error("TEMPLATE_DEPENDENCY_UNAVAILABLE", 409,
  reason === "FORM_BINDING_REQUIRED"
    ? "Az oldal egyik látható űrlapjához nincs érvényes űrlap hozzárendelve. A Tartalom panelen válassz ezen a webhelyen publikált űrlapot, mentsd az oldalt, majd próbáld újra."
    : "Az oldal egyik hozzárendelt űrlapja nincs publikálva vagy nem érhető el ezen a webhelyen. Ellenőrizd az űrlap állapotát a Tartalom panelen, szükség esetén publikáld külön az űrlapot, majd próbáld újra. Az oldalt nem kell publikálni.");
const invalidTransferDependency = () => error("TEMPLATE_DEPENDENCY_UNAVAILABLE", 409, "A sablonfájl archivált, nem publikált vagy másik webhelyhez tartozó médiafájlt vagy űrlapot használ.");
/** Authoritative same-site dependency validation and an atomic active-state
 * guard for import, including hidden form bindings and media URLs in links. */
async function transferDependencies(request: Request, env: Env, siteId: string, manifest: SavedTemplateTransfer|AuthoredSavedTemplateTransfer) {
  const mediaIds = new Set(collectPublicationAssetIds(manifest.document));
  const formIds = new Set<string>();
  const pending: unknown[] = [manifest.document];
  const absoluteMedia: {id:string,origin:string,record:Record<string,unknown>,key:string}[] = [];
  while (pending.length) {
    const value = pending.pop();
    if (Array.isArray(value)) { pending.push(...value); continue; }
    if (!isRecord(value)) continue;
    if (value.type === "form" && isRecord(value.props) && value.props.formId) {
      if (typeof value.props.formId !== "string" || !UUID.test(value.props.formId) || value.props.formBindingVersion !== 1) return invalidTransferDependency();
      formIds.add(value.props.formId);
    }
    for (const [key,item] of Object.entries(value)) {
      if (item && typeof item === "object") { pending.push(item); continue; }
      if(typeof item==="string"&&["assetId","backgroundAssetId","imageAssetId","posterAssetId"].includes(key)&&UUID.test(item))mediaIds.add(item.toLowerCase());
      if (typeof item !== "string" || !["href","src","poster","imageSrc","url","actionHref","source"].includes(key)) continue;
      if (!/^(?:https?:|\/)/i.test(item.trim())) continue;
      let url: URL;
      try { url = new URL(item, "https://transfer.invalid"); } catch { return invalidTransferDependency(); }
      let path = url.pathname;
      try { for (let depth=0;depth<10;depth++) { const next=decodeURIComponent(path); if(next===path)break; path=next; if(depth===9)return invalidTransferDependency(); } } catch { return invalidTransferDependency(); }
      if (!/^\/media(?:\/|$)/i.test(path)) continue;
      const match = /^\/media\/([^/]+)\/?$/i.exec(path);
      if (!match || !UUID.test(match[1]) || path !== url.pathname) return invalidTransferDependency();
      const id=match[1].toLowerCase();mediaIds.add(id);
      if (!item.trim().startsWith("/")) absoluteMedia.push({id,origin:url.origin,record:value,key});
    }
  }
  const origins = absoluteMedia.length || hasAbsoluteMediaLibraryUrl(manifest.document) ? await mediaUrlOrigins(env,siteId,new URL(request.url).origin) : new Set<string>();
  if (!origins || absoluteMedia.some(item=>!origins.has(item.origin)) || await validatePublicationAssets(env.DB,siteId,manifest.document,origins) || await validatePublicationForms(env.DB,siteId,manifest.document,manifest.document.activePageId)) return invalidTransferDependency();
  // Portable internal media stays on the current site even if a formerly
  // verified alias changes ownership after export/import. No external fetch.
  for (const item of absoluteMedia) item.record[item.key] = `/media/${item.id}`;
  const media=[...mediaIds], forms=[...formIds];
  for(let offset=0;offset<media.length;offset+=80){
    const chunk=media.slice(offset,offset+80);
    const owned=await env.DB.prepare(`SELECT id FROM media WHERE site_id=? AND archived_at IS NULL AND mime_type IN ('image/png','image/jpeg','image/gif','image/webp','audio/mpeg','audio/ogg','audio/wav','video/webm') AND id IN (${chunk.map(()=>'?').join(',')})`).bind(siteId,...chunk).all<{id:string}>();
    if(owned.results.length!==chunk.length)return invalidTransferDependency();
  }
  for(let offset=0;offset<forms.length;offset+=80){
    const chunk=forms.slice(offset,offset+80);
    const owned=await env.DB.prepare(`SELECT id FROM forms WHERE site_id=? AND status='published' AND published_version IS NOT NULL AND id IN (${chunk.map(()=>'?').join(',')})`).bind(siteId,...chunk).all<{id:string}>();
    if(owned.results.length!==chunk.length)return invalidTransferDependency();
  }
  const sql:string[]=[],args:string[]=[];
  if(media.length){sql.push("NOT EXISTS(SELECT 1 FROM json_each(?) required WHERE NOT EXISTS(SELECT 1 FROM media m WHERE m.id=required.value AND m.site_id=? AND m.archived_at IS NULL AND m.mime_type IN ('image/png','image/jpeg','image/gif','image/webp','audio/mpeg','audio/ogg','audio/wav','video/webm')))");args.push(JSON.stringify(media),siteId);}
  if(forms.length){sql.push("NOT EXISTS(SELECT 1 FROM json_each(?) required WHERE NOT EXISTS(SELECT 1 FROM forms f WHERE f.id=required.value AND f.site_id=? AND f.status='published' AND f.published_version IS NOT NULL))");args.push(JSON.stringify(forms),siteId);}
  return {sql:sql.length?" AND "+sql.join(" AND "):"",args};
}
export async function editorTemplateSchemaReady(env: Env): Promise<boolean> {
  try {
    const row = await env.DB.prepare(`SELECT
      (SELECT group_concat(name,',') FROM (SELECT name FROM pragma_table_info('editor_templates') ORDER BY cid))='id,site_id,owner_user_id,visibility_scope,name,description,category,template_version,revision,schema_version,template_json,created_by,updated_by,created_at,updated_at,archived_at' AS columns_ready,
      EXISTS(SELECT 1 FROM sqlite_master WHERE type='index' AND name='idx_editor_templates_site_active_name' AND tbl_name='editor_templates') AS unique_ready,
      EXISTS(SELECT 1 FROM sqlite_master WHERE type='index' AND name='idx_editor_templates_user_active_name' AND tbl_name='editor_templates') AND EXISTS(SELECT 1 FROM sqlite_master WHERE type='index' AND name='idx_editor_templates_owner_archive_updated' AND tbl_name='editor_templates') AS unique_user_ready,
      EXISTS(SELECT 1 FROM sqlite_master WHERE type='index' AND name='idx_editor_templates_site_archive_updated' AND tbl_name='editor_templates') AS list_ready,
      EXISTS(SELECT 1 FROM d1_migrations WHERE name='0066_editor_site_template_library.sql') AS migration_applied`).first<Record<string, number>>();
    return Boolean(row && ["columns_ready", "unique_ready", "unique_user_ready", "list_ready", "migration_applied"].every(key => Number(row[key]) === 1));
  } catch { return false; }
}
const templateSelect = `SELECT id,site_id AS siteId,owner_user_id AS ownerUserId,visibility_scope AS visibilityScope,name,description,category,template_version AS templateVersion,revision,schema_version AS schemaVersion,template_json AS templateJson,created_at AS createdAt,updated_at AS updatedAt,archived_at AS archivedAt FROM editor_templates`;
const templateRow = (env: Env, siteId: string, id: string, userId: string, fence: EditorLibrarySessionFence, archived = false) => env.DB.prepare(`${templateSelect} WHERE site_id=? AND id=? AND (visibility_scope='site' OR owner_user_id=?) AND archived_at IS ${archived ? "NOT NULL" : "NULL"} AND ${fence.sql} LIMIT 1`).bind(siteId, id, userId, ...fence.args).first<TemplateRow>();
const audit = (env: Env, userId: string, action: string, id: string, siteId: string, revision: number) => env.DB.prepare(`INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes()=1`).bind(crypto.randomUUID(), userId, `editor-template.${action}`, "editor-template", id, JSON.stringify({ siteId, revision }));

/** User-private by default; explicitly site-shared templates and immutable factory templates are distinct. */
export async function adminEditorTemplatesRoute(request: Request, env: Env, siteId: string, scopedAccess?: { user: { id: string }; fence: EditorLibrarySessionFence }): Promise<Response> {
  if (request.method !== "GET" && request.method !== "POST") return error("METHOD_NOT_ALLOWED", 405);
  try {
    const grant = scopedAccess ? { user: scopedAccess.user } : await requireSiteGrant(request, env, siteId, "editor");
    if (grant instanceof Response) return grant;
    const fence = scopedAccess?.fence ?? await editorLibrarySessionFence(request, env, siteId, grant.user.id);
    if (fence instanceof Response) return fence;
    const url = new URL(request.url);
    if (request.method === "GET") {
      if (request.headers.get("Sec-Fetch-Site") === "cross-site" || request.headers.get("Origin") && request.headers.get("Origin") !== url.origin) return error("INVALID_ORIGIN", 403);
      const keys = [...url.searchParams.keys()];
      if (keys.some(key => !["id", "archived", "export", "portable", "expectedOwnerId", "expectedSiteId"].includes(key)) || new Set(keys).size !== keys.length) return error("INVALID_TEMPLATE_QUERY", 400);
      const contextError = expectedContext(url.searchParams.get("expectedOwnerId"), url.searchParams.get("expectedSiteId"), grant.user.id, siteId);
      if (contextError) return contextError;
      if (!await editorTemplateSchemaReady(env)) return unavailable();
      const archivedValue = url.searchParams.get("archived");
      if (archivedValue !== null && archivedValue !== "1") return error("INVALID_TEMPLATE_QUERY", 400);
      const archived = archivedValue === "1", id = url.searchParams.get("id"), exporting=url.searchParams.get("export"),portable=url.searchParams.get("portable");
      if (exporting !== null && (exporting !== "1" || id === null) || portable!==null&&(portable!=="1"||exporting!=="1"||id===null)) return error("INVALID_TEMPLATE_QUERY", 400);
      if (id !== null) {
        if (!UUID.test(id)) return error("INVALID_TEMPLATE_ID", 400);
        const row = await templateRow(env, siteId, id, grant.user.id, fence, archived);
        const denied = await fence.denial(); if (denied) return denied;
        if (!row) return notFound();
        const meta: TemplateMeta = { id: row.id, siteId: row.siteId, ownerUserId: row.ownerUserId, visibilityScope: row.visibilityScope, name: row.name, description: row.description, category: row.category, templateVersion: row.templateVersion, revision: row.revision, schemaVersion: row.schemaVersion, createdAt: row.createdAt, updatedAt: row.updatedAt, archivedAt: row.archivedAt };
        if (!safeMetadata(meta, archived) || new TextEncoder().encode(row.templateJson).byteLength > MAX_EDITOR_TEMPLATE_BYTES) return unavailable();
        let snapshot: unknown; try { snapshot = JSON.parse(row.templateJson); } catch { return unavailable(); }
        if (!isRecord(snapshot) || snapshot.siteId !== siteId || snapshot.schemaVersion !== row.schemaVersion || snapshot.templateVersion !== row.templateVersion || !isRecord(snapshot.document)) return unavailable();
        if (exporting === "1") {
          let manifest:SavedTemplateTransfer|AuthoredSavedTemplateTransfer;
          try { const doc=snapshot.document,sourceId=String(doc.activePageId??''),authored=hasAuthoredBreakpointData(doc,sourceId);if(authored){if(!AUTHORED_BREAKPOINTS_READY||portable==='1')return invalidTransfer();const registry=verifiedAuthoredBreakpointContext(doc,sourceId,siteId);if(!registry)return invalidTransfer();manifest=createSavedTemplateTransfer({...metadata(meta),document:doc},siteId,'site',registry);}else manifest=createSavedTemplateTransfer({...metadata(meta),document:doc},siteId,portable==='1'?'portable':'site'); } catch { return invalidTransfer(); }
          const deps=await transferDependencies(request,env,siteId,manifest);
          const exportDenied=await fence.denial();if(exportDenied)return exportDenied;
          if(deps instanceof Response)return deps;
          const latest=await templateRow(env,siteId,row.id,grant.user.id,fence,archived);
          const latestDenied=await fence.denial();if(latestDenied)return latestDenied;
          if(!latest)return notFound();if(latest.revision!==row.revision)return conflict();
          return ok({id:row.id,siteId,revision:row.revision,transferScope:portable==="1"?"portable":"site",manifest});
        }
        try{const pageId=String(snapshot.document.activePageId??'');if(hasAuthoredBreakpointData(snapshot.document,pageId)&&(!authoredBreakpointReadReady()||!verifiedAuthoredBreakpointContext(snapshot.document,pageId,siteId)))return unavailable();}catch{return unavailable();}
        return ok({ ...metadata(meta), document: snapshot.document });
      }
      const rows = await env.DB.prepare(`${templateSelect.replace(",template_json AS templateJson", "")} WHERE site_id=? AND (visibility_scope='site' OR owner_user_id=?) AND archived_at IS ${archived ? "NOT NULL" : "NULL"} AND ${fence.sql} ORDER BY updated_at DESC,id LIMIT ?`).bind(siteId, grant.user.id, ...fence.args, archived ? MAX_TOTAL * 2 : MAX_ACTIVE * 2).all<TemplateMeta>();
      const denied = await fence.denial(); if (denied) return denied;
      if (rows.results.some(row => !safeMetadata(row, archived))) return unavailable();
      return ok({ items: rows.results.map(metadata) });
    }

    if (url.search) return error("INVALID_TEMPLATE_QUERY", 400);
    const originError = sameOriginJson(request); if (originError) return originError;
    const body = await readJson(request); if (body instanceof Response) return body;
    const contextError = expectedContext(body.expectedOwnerId, body.expectedSiteId, grant.user.id, siteId); if (contextError) return contextError;
    if (!await editorTemplateSchemaReady(env)) return unavailable();
    const action = body.action;
    if (action === "import") {
      if(Object.keys(body).some(key=>!["action","expectedOwnerId","expectedSiteId","name","manifest"].includes(key)))return error("INVALID_TEMPLATE_ACTION",400);
      if(!isName(body.name))return error("INVALID_TEMPLATE_NAME",400);
      const name=body.name.trim();
      let manifest:SavedTemplateTransfer|AuthoredSavedTemplateTransfer;
      try{const input=body.manifest;if(isRecord(input)&&input.version===2){if(!AUTHORED_BREAKPOINTS_READY||!isRecord(input.document))return invalidTransfer();const sourceId=String(input.document.activePageId??''),registry=verifiedAuthoredBreakpointContext(input.document,sourceId,siteId);if(!registry)return invalidTransfer();manifest=validateSavedTemplateTransfer(input,siteId,registry);}else manifest=validateSavedTemplateTransfer(input,siteId);}catch{return invalidTransfer();}
      if('transferScope' in manifest&&manifest.transferScope==="portable")manifest.document.siteId=siteId;
      const deps=await transferDependencies(request,env,siteId,manifest);
      const depsDenied=await fence.denial();if(depsDenied)return depsDenied;
      if(deps instanceof Response)return deps;
      const {description,category,document}=manifest;
      const id=crypto.randomUUID(),now=new Date().toISOString();
      const snapshot=JSON.stringify({siteId,templateVersion:1,schemaVersion:1,document});
      if(new TextEncoder().encode(snapshot).byteLength>MAX_EDITOR_TEMPLATE_BYTES)return error("TEMPLATE_TOO_LARGE",413);
      let insert;
      try{
        insert=await env.DB.batch([
          env.DB.prepare(`INSERT INTO editor_templates(id,site_id,owner_user_id,visibility_scope,name,description,category,template_version,revision,schema_version,template_json,created_by,updated_by,created_at,updated_at)
            SELECT ?,?,?,'user',?,?,?,1,1,1,?,?,?,?,? WHERE ${fence.sql}${deps.sql}
            AND (SELECT COUNT(*) FROM editor_templates WHERE site_id=? AND visibility_scope='user' AND owner_user_id=? AND archived_at IS NULL)<?
            AND (SELECT COUNT(*) FROM editor_templates WHERE site_id=? AND visibility_scope='user' AND owner_user_id=?)<?`).bind(id,siteId,grant.user.id,name,description,category,snapshot,grant.user.id,grant.user.id,now,now,...fence.args,...deps.args,siteId,grant.user.id,MAX_ACTIVE,siteId,grant.user.id,MAX_TOTAL),
          audit(env,grant.user.id,"import",id,siteId,1)
        ]);
      }catch(cause){
        if(String(cause).includes("idx_editor_templates_")&&String(cause).includes("name"))return error("TEMPLATE_NAME_EXISTS",409,"A saját sablonjaid között már van aktív sablon ilyen névvel.");
        throw cause;
      }
      if(Number(insert[0]?.meta?.changes||0)!==1){
        const denied=await fence.denial();if(denied)return denied;
        const latestDeps=await transferDependencies(request,env,siteId,manifest);if(latestDeps instanceof Response)return latestDeps;
        return error("TEMPLATE_LIBRARY_LIMIT",409,"A saját sablonkönyvtár elérte a korlátját.");
      }
      return ok({id,siteId,visibilityScope:"user",name,description,category,templateVersion:1,revision:1,schemaVersion:1,createdAt:now,updatedAt:now,archivedAt:null});
    }
    if (action === "create") {
      if (Object.keys(body).some(key => !["action", "expectedOwnerId", "expectedSiteId", "sourcePageId", "name", "description", "category", "visibilityScope"].includes(key))) return error("INVALID_TEMPLATE_ACTION", 400);
      const name = typeof body.name === "string" ? body.name.trim() : "";
      const description = typeof body.description === "string" ? body.description.trim() : "";
      const category = typeof body.category === "string" ? body.category : "page";
      const visibilityScope = body.visibilityScope === undefined ? "user" : body.visibilityScope;
      if (!isName(name)) return error("INVALID_TEMPLATE_NAME", 400);
      if (!isDescription(description)) return error("INVALID_TEMPLATE_DESCRIPTION", 400);
      if (!CATEGORIES.has(category)) return error("INVALID_TEMPLATE_CATEGORY", 400);
      if (visibilityScope !== "user" && visibilityScope !== "site") return error("INVALID_TEMPLATE_SCOPE", 400);
      if (typeof body.sourcePageId !== "string" || !validSourcePageId(body.sourcePageId)) return error("INVALID_TEMPLATE_SOURCE", 400);
      const source = await env.DB.prepare(`SELECT id,title,slug,description,content_json AS contentJson FROM pages WHERE id=? AND site_id=? AND archived_at IS NULL AND ${fence.sql} LIMIT 1`).bind(body.sourcePageId, siteId, ...fence.args).first<TemplateSource>();
      const sourceDenied = await fence.denial(); if (sourceDenied) return sourceDenied;
      if (!source) return error("TEMPLATE_SOURCE_NOT_FOUND", 404, "A mentendő oldal nem található ezen a webhelyen.");
      let raw: unknown; try { raw = JSON.parse(source.contentJson); } catch { return error("INVALID_TEMPLATE_SOURCE", 409); }
      const document = normalizeEditorDocument(raw, source.id, source.title, source.slug, source.description);
      const page = document?.pages?.[source.id];
      if (!document || !page || validateDraftStructure(document, source.id)) return error("INVALID_TEMPLATE_SOURCE", 409, "Az oldal nem kompatibilis a sablonrendszerrel.");
      document.siteId = siteId;
      page.metadata = { ...(page.metadata || {}), title: source.title, description: source.description || "", canonical: "" };
      delete page.metadata.sanciPublicRoute; delete page.metadata.sanciSiteShell;
      const bytes = new TextEncoder().encode(JSON.stringify(document)).byteLength;
      if (bytes > MAX_EDITOR_TEMPLATE_BYTES) return error("TEMPLATE_TOO_LARGE", 413, "Ez az oldal túl nagy egy sablonhoz.");
      const origins = hasAbsoluteMediaLibraryUrl(document) ? await mediaUrlOrigins(env, siteId, url.origin) : new Set<string>();
      if (!origins || await validatePublicationAssets(env.DB, siteId, document, origins)) return error("TEMPLATE_DEPENDENCY_UNAVAILABLE", 409, "A sablon egy archivált vagy másik webhelyhez tartozó médiafájlt használ.");
      const formDependencyError = await validatePublicationForms(env.DB, siteId, document, source.id);
      if (formDependencyError) return templateFormDependencyError(formDependencyError);
      const id = crypto.randomUUID(), now = new Date().toISOString();
      const snapshot = JSON.stringify({ siteId, templateVersion: 1, schemaVersion: document.schemaVersion, document });
      const sourceMatch=sourcePageMatches(siteId,source);
      let insert;
      try {
        insert = await env.DB.batch([
          env.DB.prepare(`INSERT INTO editor_templates(id,site_id,owner_user_id,visibility_scope,name,description,category,template_version,revision,schema_version,template_json,created_by,updated_by,created_at,updated_at) SELECT ?,?,?,?, ?,?,?,1,1,?,?,?,?,?,? WHERE ${fence.sql} AND ${sourceMatch.sql} AND (SELECT COUNT(*) FROM editor_templates WHERE site_id=? AND visibility_scope=? AND archived_at IS NULL AND (visibility_scope='site' OR owner_user_id=?))<? AND (SELECT COUNT(*) FROM editor_templates WHERE site_id=? AND visibility_scope=? AND (visibility_scope='site' OR owner_user_id=?))<?`).bind(id,siteId,grant.user.id,visibilityScope,name,description,category,document.schemaVersion,snapshot,grant.user.id,grant.user.id,now,now,...fence.args,...sourceMatch.args,siteId,visibilityScope,grant.user.id,MAX_ACTIVE,siteId,visibilityScope,grant.user.id,MAX_TOTAL),
          audit(env,grant.user.id,"create",id,siteId,1)
        ]);
      } catch (cause) {
        if (String(cause).includes("idx_editor_templates_") && String(cause).includes("name")) return error("TEMPLATE_NAME_EXISTS", 409, "Ebben a sablonkönyvtárban már van aktív sablon ilyen névvel.");
        throw cause;
      }
      if (Number(insert[0]?.meta?.changes || 0) !== 1) {
        const denied = await fence.denial(); if (denied) return denied;
        if(!await sourcePageStillMatches(env,sourceMatch))return sourcePageChanged();
        return error("TEMPLATE_LIBRARY_LIMIT", 409, "A webhely elérte a sablonkönyvtár korlátját.");
      }
      return ok({ id, siteId, visibilityScope, name, description, category, templateVersion: 1, revision: 1, schemaVersion: document.schemaVersion, createdAt: now, updatedAt: now, archivedAt: null });
    }
    if (["archive", "restore", "rename", "metadata", "update", "duplicate", "share"].includes(String(action))) {
      const allowedKeys = ["action", "expectedOwnerId", "expectedSiteId", "id", "expectedRevision", ...(action === "metadata" ? ["name", "description", "category"] : ["name", "sourcePageId"])];
      if (Object.keys(body).some(key => !allowedKeys.includes(key))) return error("INVALID_TEMPLATE_ACTION", 400);
      if (typeof body.id !== "string" || !UUID.test(body.id)) return error("INVALID_TEMPLATE_ID", 400);
      if (typeof body.expectedRevision !== "number" || !Number.isSafeInteger(body.expectedRevision) || body.expectedRevision < 1) return error("TEMPLATE_REVISION_REQUIRED", 428);
      const restoring = action === "restore", archived = restoring;
      const current = await templateRow(env, siteId, body.id, grant.user.id, fence, archived);
      const currentDenied = await fence.denial(); if (currentDenied) return currentDenied;
      if (!current) return notFound();
      if (current.revision !== body.expectedRevision) return conflict();
      if(!AUTHORED_BREAKPOINTS_READY){try{const snapshot=JSON.parse(current.templateJson),doc=snapshot?.document;if(hasAuthoredBreakpointData(doc,String(doc?.activePageId??'')))return error('AUTHORED_BREAKPOINTS_FROZEN',409);}catch{return unavailable();}}
      if (action === "duplicate" || action === "share") {
        const sharing = action === "share", targetScope = sharing ? "site" : "user";
        const privateSource = (row: TemplateRow) => row.visibilityScope === "user" && row.ownerUserId === grant.user.id;
        const notPrivate = () => error("TEMPLATE_SOURCE_NOT_PRIVATE",409,"Csak a saját privát sablonodból készíthetsz webhelyi másolatot.");
        if (Object.keys(body).some(key => !["action", "expectedOwnerId", "expectedSiteId", "id", "expectedRevision", "name"].includes(key))) return error("INVALID_TEMPLATE_ACTION", 400);
        if (!isName(body.name)) return error("INVALID_TEMPLATE_NAME", 400);
        if (sharing && !privateSource(current)) return notPrivate();
        if (!safeMetadata(current) || !isDescription(current.description) || new TextEncoder().encode(current.templateJson).byteLength > MAX_EDITOR_TEMPLATE_BYTES) return unavailable();
        let snapshot: unknown;
        try { snapshot = JSON.parse(current.templateJson); } catch { return unavailable(); }
        if (!isRecord(snapshot) || snapshot.siteId !== siteId || snapshot.schemaVersion !== current.schemaVersion || snapshot.templateVersion !== current.templateVersion || !isRecord(snapshot.document)) return unavailable();
        const document = structuredClone(snapshot.document);
        if (document.schemaVersion !== current.schemaVersion || !isRecord(document.pages)) return unavailable();
        document.siteId = siteId;
        // A saved template must never carry a source site's reserved public route
        // or global shell into a new tenant-owned copy.
        for (const page of Object.values(document.pages)) {
          if (!isRecord(page) || !isRecord(page.metadata)) continue;
          delete page.metadata.sanciPublicRoute;
          delete page.metadata.sanciSiteShell;
        }
        const sourcePageId = typeof document.activePageId === "string" && isRecord(document.pages[document.activePageId])
          ? document.activePageId
          : Object.keys(document.pages)[0];
        if (!sourcePageId || validateDraftStructure(document, sourcePageId)) return error("INVALID_TEMPLATE_SOURCE", 409, "A sablon nem kompatibilis ezzel az Editorral.");
        const bytes = new TextEncoder().encode(JSON.stringify(document)).byteLength;
        if (bytes > MAX_EDITOR_TEMPLATE_BYTES) return error("TEMPLATE_TOO_LARGE", 413, "Ez a sablon túl nagy egy másolathoz.");
        const origins = hasAbsoluteMediaLibraryUrl(document) ? await mediaUrlOrigins(env, siteId, url.origin) : new Set<string>();
        if (!origins || await validatePublicationAssets(env.DB, siteId, document, origins)) return error("TEMPLATE_DEPENDENCY_UNAVAILABLE", 409, "A sablon archivált vagy másik webhelyhez tartozó médiafájlt használ.");
        const formDependencyError = await validatePublicationForms(env.DB, siteId, document, sourcePageId);
        if (formDependencyError) return templateFormDependencyError(formDependencyError);
        const id = crypto.randomUUID(), now = new Date().toISOString();
        const newSnapshot = JSON.stringify({ siteId, templateVersion: 1, schemaVersion: document.schemaVersion, document });
        if (new TextEncoder().encode(newSnapshot).byteLength > MAX_EDITOR_TEMPLATE_BYTES) return error("TEMPLATE_TOO_LARGE", 413, "Ez a sablon túl nagy egy másolathoz.");
        // A share is a detached copy, never a change of the source's visibility.
        // Recheck the exact private owner/source revision and destination quota in
        // the atomic insert, not just against the previously loaded source row.
        const sourceScopeSql = sharing ? "visibility_scope='user' AND owner_user_id=?" : "(visibility_scope='site' OR owner_user_id=?)";
        let result;
        try {
          result = await env.DB.batch([
            env.DB.prepare(`INSERT INTO editor_templates(id,site_id,owner_user_id,visibility_scope,name,description,category,template_version,revision,schema_version,template_json,created_by,updated_by,created_at,updated_at)
              SELECT ?,?,?,?,?,?,?,1,1,?,?,?,?,?,?
              WHERE ${fence.sql}
                AND EXISTS(SELECT 1 FROM editor_templates WHERE id=? AND site_id=? AND archived_at IS NULL AND revision=? AND template_json=? AND ${sourceScopeSql})
                AND (SELECT COUNT(*) FROM editor_templates WHERE site_id=? AND visibility_scope=? AND (visibility_scope='site' OR owner_user_id=?) AND archived_at IS NULL)<?
                AND (SELECT COUNT(*) FROM editor_templates WHERE site_id=? AND visibility_scope=? AND (visibility_scope='site' OR owner_user_id=?))<?`)
              .bind(id,siteId,grant.user.id,targetScope,String(body.name).trim(),current.description,current.category,document.schemaVersion,newSnapshot,grant.user.id,grant.user.id,now,now,...fence.args,current.id,siteId,current.revision,current.templateJson,grant.user.id,siteId,targetScope,grant.user.id,MAX_ACTIVE,siteId,targetScope,grant.user.id,MAX_TOTAL),
            audit(env,grant.user.id,action,id,siteId,1)
          ]);
        } catch (cause) {
          if (String(cause).includes("idx_editor_templates_") && String(cause).includes("name")) return error("TEMPLATE_NAME_EXISTS", 409, sharing ? "A webhelyi sablonok között már van aktív sablon ilyen névvel." : "A saját sablonjaid között már van aktív sablon ilyen névvel.");
          throw cause;
        }
        if (Number(result[0]?.meta?.changes || 0) !== 1) {
          const denied = await fence.denial(); if (denied) return denied;
          const latest = await templateRow(env,siteId,current.id,grant.user.id,fence);
          const latestDenied = await fence.denial(); if (latestDenied) return latestDenied;
          if (!latest) return notFound();
          if (latest.revision !== current.revision || latest.templateJson !== current.templateJson) return conflict();
          if (sharing && !privateSource(latest)) return notPrivate();
          return error("TEMPLATE_LIBRARY_LIMIT",409,sharing ? "A webhelyi sablonkönyvtár elérte a korlátját." : "A saját sablonkönyvtár elérte a korlátját.");
        }
        return ok({ id, sourceId: current.id, siteId, visibilityScope: targetScope, name: String(body.name).trim(), description: current.description, category: current.category, templateVersion: 1, revision: 1, schemaVersion: document.schemaVersion, createdAt: now, updatedAt: now, archivedAt: null });
      }
      if (current.revision >= 2_147_483_647) return error("TEMPLATE_REVISION_LIMIT", 409, "A sablon elérte a verziókorlátot. Mentsd új sablonként.");
      const revision = current.revision + 1, now = new Date().toISOString();
      if ((action === "rename" || action === "metadata") && !isName(body.name)) return error("INVALID_TEMPLATE_NAME", 400);
      if (action === "metadata") {
        if (!isDescription(body.description)) return error("INVALID_TEMPLATE_DESCRIPTION", 400);
        if (typeof body.category !== "string" || !CATEGORIES.has(body.category)) return error("INVALID_TEMPLATE_CATEGORY", 400);
      }
      if (action === "update") {
        if (typeof body.sourcePageId !== "string" || !validSourcePageId(body.sourcePageId)) return error("INVALID_TEMPLATE_SOURCE", 400);
        if (current.templateVersion >= 2_147_483_647) return error("TEMPLATE_VERSION_LIMIT", 409, "A sablon elérte a verziókorlátot. Mentsd új sablonként.");
        const source = await env.DB.prepare(`SELECT id,title,slug,description,content_json AS contentJson FROM pages WHERE id=? AND site_id=? AND archived_at IS NULL AND ${fence.sql} LIMIT 1`).bind(body.sourcePageId, siteId, ...fence.args).first<TemplateSource>();
        const sourceDenied = await fence.denial(); if (sourceDenied) return sourceDenied;
        if (!source) return error("TEMPLATE_SOURCE_NOT_FOUND", 404, "A frissítéshez használt oldal nem található ezen a webhelyen.");
        let raw: unknown; try { raw = JSON.parse(source.contentJson); } catch { return error("INVALID_TEMPLATE_SOURCE", 409); }
        const document = normalizeEditorDocument(raw, source.id, source.title, source.slug, source.description);
        const page = document?.pages?.[source.id];
        if (!document || !page || validateDraftStructure(document, source.id)) return error("INVALID_TEMPLATE_SOURCE", 409, "Az oldal nem kompatibilis a sablonrendszerrel.");
        document.siteId = siteId;
        page.metadata = { ...(page.metadata || {}), title: source.title, description: source.description || "", canonical: "" };
        delete page.metadata.sanciPublicRoute; delete page.metadata.sanciSiteShell;
        const bytes = new TextEncoder().encode(JSON.stringify(document)).byteLength;
        if (bytes > MAX_EDITOR_TEMPLATE_BYTES) return error("TEMPLATE_TOO_LARGE", 413, "Ez az oldal túl nagy egy sablonhoz.");
        const origins = hasAbsoluteMediaLibraryUrl(document) ? await mediaUrlOrigins(env, siteId, url.origin) : new Set<string>();
        if (!origins || await validatePublicationAssets(env.DB, siteId, document, origins)) return error("TEMPLATE_DEPENDENCY_UNAVAILABLE", 409, "A sablon egy archivált vagy másik webhelyhez tartozó médiafájlt használ.");
        const formDependencyError = await validatePublicationForms(env.DB, siteId, document, source.id);
      if (formDependencyError) return templateFormDependencyError(formDependencyError);
        const templateVersion = current.templateVersion + 1;
        const snapshot = JSON.stringify({ siteId, templateVersion, schemaVersion: document.schemaVersion, document });
        const sourceMatch=sourcePageMatches(siteId,source);
        let result;
        try {
          result = await env.DB.batch([
            env.DB.prepare(`UPDATE editor_templates SET template_version=?,revision=?,schema_version=?,template_json=?,updated_by=?,updated_at=? WHERE id=? AND site_id=? AND (visibility_scope='site' OR owner_user_id=?) AND archived_at IS NULL AND revision=? AND ${fence.sql} AND ${sourceMatch.sql}`).bind(templateVersion,revision,document.schemaVersion,snapshot,grant.user.id,now,body.id,siteId,grant.user.id,current.revision,...fence.args,...sourceMatch.args),
            audit(env,grant.user.id,"update",body.id,siteId,revision)
          ]);
        } catch { return unavailable(); }
        if (Number(result[0]?.meta?.changes || 0) !== 1) {
          const denied = await fence.denial(); if (denied) return denied;
          if(!await sourcePageStillMatches(env,sourceMatch))return sourcePageChanged();
          return conflict();
        }
        return ok({ id: body.id, siteId, name: current.name, revision, templateVersion, schemaVersion: document.schemaVersion, updatedAt: now, archivedAt: null });
      }
      const nextName = action === "rename" || action === "metadata" ? String(body.name).trim() : current.name;
      const nextDescription = action === "metadata" ? String(body.description).trim() : current.description;
      const nextCategory = action === "metadata" ? String(body.category) : current.category;
      const statement = action === "metadata"
        ? env.DB.prepare(`UPDATE editor_templates SET name=?,description=?,category=?,revision=?,updated_by=?,updated_at=? WHERE id=? AND site_id=? AND (visibility_scope='site' OR owner_user_id=?) AND archived_at IS NULL AND revision=? AND ${fence.sql}`).bind(nextName,nextDescription,nextCategory,revision,grant.user.id,now,body.id,siteId,grant.user.id,current.revision,...fence.args)
        : action === "rename"
        ? env.DB.prepare(`UPDATE editor_templates SET name=?,revision=?,updated_by=?,updated_at=? WHERE id=? AND site_id=? AND (visibility_scope='site' OR owner_user_id=?) AND archived_at IS NULL AND revision=? AND ${fence.sql}`).bind(nextName,revision,grant.user.id,now,body.id,siteId,grant.user.id,current.revision,...fence.args)
        : env.DB.prepare(`UPDATE editor_templates SET archived_at=${restoring ? "NULL" : "?"},revision=?,updated_by=?,updated_at=? WHERE id=? AND site_id=? AND (visibility_scope='site' OR owner_user_id=?) AND archived_at IS ${restoring ? "NOT NULL" : "NULL"} AND revision=?${restoring ? " AND (SELECT COUNT(*) FROM editor_templates WHERE site_id=? AND visibility_scope=? AND archived_at IS NULL AND (visibility_scope='site' OR owner_user_id=?))<" + MAX_ACTIVE : ""} AND ${fence.sql}`).bind(...(restoring ? [revision,grant.user.id,now,body.id,siteId,grant.user.id,current.revision,siteId,current.visibilityScope,current.ownerUserId,...fence.args] : [now,revision,grant.user.id,now,body.id,siteId,grant.user.id,current.revision,...fence.args]));
      let result;
      try { result = await env.DB.batch([statement,audit(env,grant.user.id,String(action),body.id,siteId,revision)]); }
      catch (cause) {
        if (String(cause).includes("idx_editor_templates_") && String(cause).includes("name")) return error("TEMPLATE_NAME_EXISTS", 409, "Ebben a sablonkönyvtárban már van aktív sablon ilyen névvel.");
        throw cause;
      }
      if (Number(result[0]?.meta?.changes || 0) !== 1) {
        const denied = await fence.denial(); if (denied) return denied;
        return conflict();
      }
      const archivedAt = action === "archive" ? now : null;
      return ok(metadata({ ...current, name: nextName, description: nextDescription, category: nextCategory, revision, updatedAt: now, archivedAt }));
    }
    return error("INVALID_TEMPLATE_ACTION", 400);
  } catch {
    // Missing or partially applied manual schema, malformed rows and D1 failures fail closed.
    return unavailable();
  }
}
