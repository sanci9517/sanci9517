import {AUTHORED_BREAKPOINTS_READY,authoredBreakpointReadReady} from '../../core/authored-breakpoint-security.ts';
import { error, ok } from "../../core/response";
import {readComponentFamilies,saveComponentFamilies,componentFamilyCheckpointFence} from "../../core/component-families";
import {readComponentFamilySlots,saveComponentFamilySlots,importComponentFamilyBlueprintV2,componentFamilySlotCheckpointFence} from "../../core/component-family-slots";
import { requireSiteGrant } from "../../core/auth/site-access";
import { editorLibrarySessionFence, type EditorLibrarySessionFence } from "../../core/auth/editor-library-session-fence";
import { collectPublicationAssetIds, hasAbsoluteMediaLibraryUrl, validatePublicationAssets } from "../../core/editor-publication";
import { mediaUrlOrigins } from "./media";
import { validateLibrarySnapshot, validateStoredLibrarySnapshot, createPortableComponentTransfer, materializePortableComponentTransfer, createComponentCheckpoint, validateComponentCheckpoint, compareComponentCheckpoint, type ComponentCheckpoint } from "../../../public/editor-v2/core/component-instances.js";
import type { Env } from "../../types/env";
import { COMPONENT_USAGE_PAGE_ID, COMPONENT_USAGE_PAGE_LIMIT, COMPONENT_USAGE_HISTORY_LIMIT, COMPONENT_USAGE_SNAPSHOT_BYTES, inspectComponentUsagePage, inspectComponentUsageRevision, type ComponentUsageRow, type ComponentUsageRevisionRow, type ComponentUsageHistoryCursor } from "../../core/component-usage";

export const MAX_COMPONENT_SNAPSHOT_BYTES = 160_000;
const MAX_COMPONENT_REQUEST_BYTES = 164_000;
const MAX_COMPONENT_ACTIVE_PER_SITE = 100;
const MAX_COMPONENT_TOTAL_PER_SITE = 200;
const MAX_COMPONENT_REVISION = 2_147_483_647;
const COMPONENT_HISTORY_MIGRATION='0073_editor_component_revision_history.sql';
const COMPONENT_HISTORY_LIMIT=100;
const HISTORY_TRIGGERS=['editor_component_history_insert_guard','editor_component_history_no_update','editor_component_history_no_delete','editor_component_history_master_insert_guard','editor_component_history_capture_create','editor_component_history_capture_baseline','editor_component_history_capture_change','editor_component_history_master_no_delete'];
const HISTORY_MARKER_SQL=`EXISTS(SELECT 1 FROM d1_migrations WHERE name='${COMPONENT_HISTORY_MIGRATION}')`;
const HISTORY_TRIGGER_SQL=`(SELECT COUNT(*) FROM sqlite_master WHERE type='trigger' AND ((tbl_name='editor_component_revisions' AND name IN (${HISTORY_TRIGGERS.slice(0,3).map(name=>`'${name}'`).join(',')})) OR (tbl_name='editor_components' AND name IN (${HISTORY_TRIGGERS.slice(3).map(name=>`'${name}'`).join(',')}))))=${HISTORY_TRIGGERS.length}`;
const HISTORY_SHAPE_SQL=`(SELECT group_concat(name,',') FROM (SELECT name FROM pragma_table_info('editor_component_revisions') ORDER BY cid))='site_id,component_id,revision,name,snapshot_json,snapshot_bytes,updated_at,archived_at,capture_kind,recorded_at' AND (SELECT group_concat(name,',') FROM (SELECT name FROM pragma_table_info('editor_component_revisions') WHERE pk>0 ORDER BY pk))='site_id,component_id,revision' AND EXISTS(SELECT 1 FROM sqlite_master WHERE type='index' AND name='idx_editor_component_revisions_component' AND tbl_name='editor_component_revisions') AND EXISTS(SELECT 1 FROM sqlite_master WHERE type='index' AND name='idx_editor_component_revisions_site_bytes' AND tbl_name='editor_component_revisions') AND ${HISTORY_TRIGGER_SQL}`;
const COMPONENT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const FORM_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const hasOnlyKeys = (value: Record<string, unknown>, allowed: readonly string[]) => Object.keys(value).every(key => allowed.includes(key));
const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === "object" && !Array.isArray(value));
const isName = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0 && value.trim().length <= 160 && !/[\u0000-\u001f\u007f<>]/.test(value);
const unavailable = () => error("COMPONENT_LIBRARY_UNAVAILABLE", 503, "A webhely komponenskönyvtára most nem érhető el.");
const conflict = () => error("COMPONENT_REVISION_CONFLICT", 409, "A komponens időközben megváltozott. Töltsd be újra a könyvtárat.");
const notFound = () => error("COMPONENT_NOT_FOUND", 404, "A komponens nem található ezen a webhelyen.");
const invalidPortable = () => error("INVALID_PORTABLE_COMPONENT",400,"Csak általános, adathivatkozás- és webhelyfüggőség-mentes komponens vihető át.");
const invalidSnapshot = () => error("INVALID_COMPONENT_SNAPSHOT", 400, "A komponens nem támogatott vagy érvénytelen szerkesztői adatot tartalmaz.");
const historyUnavailable=()=>error('COMPONENT_HISTORY_UNAVAILABLE',503,'A komponens automatikus verzióelőzménye még nem érhető el vagy a séma ellenőrzése sikertelen.');
const historyLimit=()=>error('COMPONENT_HISTORY_LIMIT',409,'A komponens verzióelőzménye elérte a tárolási korlátot. A meglévő verziók nem törlődtek; készíts külön JSON-mentést.');
const historyNotFound=()=>error('COMPONENT_HISTORY_NOT_FOUND',404,'Ez a korábbi rögzített verzió nem található a komponens előzményeiben.');
const usageUnavailable=()=>error('COMPONENT_USAGE_UNAVAILABLE',503,'A komponens használati helyeit nem sikerült teljesen ellenőrizni.');
const usageCursorChanged=()=>error('COMPONENT_USAGE_CURSOR_CHANGED',409,'Az oldallista megváltozott. Indítsd újra a használati helyek ellenőrzését.');
const invalidDependency = () => error("COMPONENT_DEPENDENCY_UNAVAILABLE", 409, "A komponens egyik média- vagy űrlapfüggősége nem érhető el ezen a webhelyen.");

type ComponentMetadata = { id: string; name: string; revision: number; updatedAt: string; archivedAt: string | null };
type ComponentRow = ComponentMetadata & { componentJson: string };
type LibrarySnapshot = ReturnType<typeof validateStoredLibrarySnapshot>;
type HistoryState='disabled'|'ready'|'invalid';
type HistoryRow=ComponentRow&{captureKind:string,recordedAt:string};
type HistoryMetadata=Omit<HistoryRow,'componentJson'>;
async function componentHistoryState(env:Env):Promise<HistoryState>{
  try{
    const marker=await env.DB.prepare(`SELECT ${HISTORY_MARKER_SQL} AS marked`).first<{marked:number}>();
    if(marker?.marked!==1){
      if(marker?.marked!==0)return 'invalid';
      // A wholly absent/unmarked candidate is compatible with the legacy API.
      // If recorded history already exists, removal of its marker is not a
      // license to resume unrecorded mutations.
      const table=await env.DB.prepare("SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='editor_component_revisions') AS present").first<{present:number}>();
      if(table?.present===1){const data=await env.DB.prepare('SELECT EXISTS(SELECT 1 FROM editor_component_revisions LIMIT 1) AS recorded').first<{recorded:number}>();if(data?.recorded!==0)return 'invalid';}
      return table?.present===0||table?.present===1?'disabled':'invalid';
    }
    const shape=await env.DB.prepare(`SELECT (${HISTORY_SHAPE_SQL}) AS ready`).first<{ready:number}>();
    return shape?.ready===1?'ready':'invalid';
  }catch{return 'invalid';}
}
const AUTHORED_HISTORY_MIGRATION='0143_editor_component_authored_breakpoint_history.sql';
const AUTHORED_HISTORY_TRIGGER_SHA='afee9dd298625c80c83bf89626c02639f6562c6611617effbca2b7a7bb299046';
async function authoredHistoryReady(env:Env){
 if(!AUTHORED_BREAKPOINTS_READY)return false;
 try{const row=await env.DB.prepare("SELECT sql FROM sqlite_master WHERE type='trigger' AND name='editor_component_history_insert_guard' AND tbl_name='editor_component_revisions' AND EXISTS(SELECT 1 FROM d1_migrations WHERE name=?)").bind(AUTHORED_HISTORY_MIGRATION).first<{sql:string}>();if(typeof row?.sql!=='string')return false;const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(row.sql))),byte=>byte.toString(16).padStart(2,'0')).join('');return hash===AUTHORED_HISTORY_TRIGGER_SHA&&await componentHistoryState(env)==='ready';}catch{return false;}
}
const historyWriteGuard=(state:HistoryState)=>state==='ready'?` AND ${HISTORY_MARKER_SQL} AND (${HISTORY_SHAPE_SQL})`:'';
const historyAvailability=(state:HistoryState)=>({historyAvailable:state==='ready'});
async function historyFenceFailure(env:Env,state:HistoryState){return state==='ready'&&await componentHistoryState(env)!=='ready'?historyUnavailable():null;}


/** A partially applied manual migration must never turn legacy global rows into a site library. */
export async function componentSchemaReady(env: Env): Promise<boolean> {
  try {
    const row = await env.DB.prepare(`SELECT
      (SELECT COUNT(*) FROM pragma_table_info('editor_components'))=8 AND (SELECT group_concat(name,',') FROM (SELECT name FROM pragma_table_info('editor_components') ORDER BY cid))='id,name,component_json,created_by,updated_at,site_id,revision,archived_at' AS columns_ready,
      EXISTS(SELECT 1 FROM pragma_table_info('editor_components') WHERE cid=5 AND name='site_id' AND type='TEXT' AND "notnull"=0 AND dflt_value IS NULL) AS site_ready,
      EXISTS(SELECT 1 FROM pragma_table_info('editor_components') WHERE cid=6 AND name='revision' AND type='INTEGER' AND "notnull"=1 AND dflt_value='1') AND EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='editor_components' AND instr(sql,'revision INTEGER NOT NULL DEFAULT 1 CHECK (typeof(revision)=''integer'' AND revision BETWEEN 1 AND 2147483647)')>0) AS revision_ready,
      EXISTS(SELECT 1 FROM pragma_table_info('editor_components') WHERE cid=7 AND name='archived_at' AND type='TEXT' AND "notnull"=0 AND dflt_value IS NULL) AS archive_ready,
      EXISTS(SELECT 1 FROM pragma_foreign_key_list('editor_components') WHERE "table"='sites' AND "from"='site_id' AND "to"='id' AND on_delete='RESTRICT') AS site_fk_ready,
      EXISTS(SELECT 1 FROM sqlite_master WHERE type='index' AND name='idx_editor_components_site_archive_updated' AND tbl_name='editor_components') AND (SELECT group_concat(name,',') FROM (SELECT name FROM pragma_index_info('idx_editor_components_site_archive_updated') ORDER BY seqno))='site_id,archived_at,updated_at,id' AND (SELECT COUNT(*) FROM pragma_index_xinfo('idx_editor_components_site_archive_updated') WHERE "key"=1 AND "desc"=1 AND name='updated_at')=1 AND (SELECT COUNT(*) FROM pragma_index_xinfo('idx_editor_components_site_archive_updated') WHERE "key"=1 AND "desc"=1)=1 AS index_ready,
      EXISTS(SELECT 1 FROM d1_migrations WHERE name='0034_editor_components_site_registry.sql') AS migration_applied`).first<Record<string, number>>();
    return Boolean(row && ["columns_ready", "site_ready", "revision_ready", "archive_ready", "site_fk_ready", "index_ready", "migration_applied"].every(key => Number(row[key]) === 1));
  } catch { return false; }
}
function expectedContext(owner: unknown, site: unknown, authorizedOwner: string, authorizedSite: string): Response | null {
  if (typeof owner !== "string" || owner !== authorizedOwner) return error("COMPONENT_OWNER_CHANGED", 409, "A bejelentkezett fiók megváltozott. Töltsd újra a szerkesztőt.");
  if (typeof site !== "string" || site !== authorizedSite) return error("COMPONENT_SITE_CHANGED", 409, "A megnyitott webhely megváltozott. Töltsd újra a szerkesztőt.");
  return null;
}
function requireSameOriginJson(request: Request): Response | null {
  const url = new URL(request.url);
  if (request.headers.get("Origin") !== url.origin || request.headers.get("Sec-Fetch-Site") === "cross-site") return error("INVALID_ORIGIN", 403);
  if (!/^application\/json(?:\s*;|\s*$)/i.test(request.headers.get("Content-Type") || "")) return error("INVALID_CONTENT_TYPE", 415);
  return null;
}
async function readJson(request: Request): Promise<Record<string, unknown> | Response> {
  const declared = request.headers.get("Content-Length");
  if (declared && (!/^\d+$/.test(declared) || !Number.isSafeInteger(Number(declared)) || Number(declared) > MAX_COMPONENT_REQUEST_BYTES)) return error("REQUEST_TOO_LARGE", 413);
  const reader = request.body?.getReader();
  if (!reader) return error("INVALID_JSON", 400);
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_COMPONENT_REQUEST_BYTES) {
        await reader.cancel().catch(() => undefined);
        return error("REQUEST_TOO_LARGE", 413);
      }
      chunks.push(value);
    }
  } catch { return error("INVALID_JSON", 400); }
  try {
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    const value: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true, ignoreBOM: false }).decode(bytes));
    return isRecord(value) ? value : error("INVALID_JSON", 400);
  } catch { return error("INVALID_JSON", 400); }
}
const auditAfterChange = (env: Env, userId: string, action: string, id: string, siteId: string, revision: number, restoredFromRevision?:number) => env.DB.prepare(`INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json)
  SELECT ?,?,?,?,?,? WHERE changes()=1`).bind(crypto.randomUUID(), userId, `editor-component.${action}`, "editor-component", id, JSON.stringify({ siteId, revision, ...(restoredFromRevision===undefined?{}:{restoredFromRevision}) }));
function metadata(row: ComponentMetadata): ComponentMetadata {
  return { id: row.id, name: row.name, revision: row.revision, updatedAt: row.updatedAt, archivedAt: row.archivedAt };
}
function validMetadata(row: ComponentMetadata, archived = false): boolean {
  return typeof row.id === "string" && COMPONENT_ID.test(row.id) && isName(row.name) && Number.isInteger(row.revision) && row.revision >= 1 && row.revision <= MAX_COMPONENT_REVISION &&
    typeof row.updatedAt === "string" && Number.isFinite(Date.parse(row.updatedAt)) && (archived ? typeof row.archivedAt === "string" && Number.isFinite(Date.parse(row.archivedAt)) : row.archivedAt === null);
}
function snapshotBytes(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength;
}
function normalizedSnapshot(value: unknown, siteId: string,readOnly=false): LibrarySnapshot | Response {
  try {
    if (snapshotBytes(value) > MAX_COMPONENT_SNAPSHOT_BYTES) return error("COMPONENT_SNAPSHOT_TOO_LARGE", 413);
    const snapshot = validateStoredLibrarySnapshot(value, siteId,readOnly?authoredBreakpointReadReady():AUTHORED_BREAKPOINTS_READY);
    if (!isName(snapshot.name)) return invalidSnapshot();
    if (snapshotBytes(snapshot) > MAX_COMPONENT_SNAPSHOT_BYTES) return error("COMPONENT_SNAPSHOT_TOO_LARGE", 413);
    return snapshot;
  } catch { return invalidSnapshot(); }
}
function storedSnapshot(row: ComponentRow, siteId: string, archived = false): LibrarySnapshot | Response {
  if (!validMetadata(row, archived)) return unavailable();
  try {
    if (new TextEncoder().encode(row.componentJson).byteLength > MAX_COMPONENT_SNAPSHOT_BYTES) return unavailable();
    const snapshot = normalizedSnapshot(JSON.parse(row.componentJson), siteId,true);
    if (snapshot instanceof Response || snapshot.name !== row.name) return unavailable();
    return snapshot;
  } catch { return unavailable(); }
}
async function verifyDependencies(request: Request, env: Env, siteId: string, snapshot: LibrarySnapshot): Promise<Response | null> {
  // Reuse publication's existing authoritative site/media ownership checks. No external URL fetch.
  const origins = hasAbsoluteMediaLibraryUrl(snapshot) ? await mediaUrlOrigins(env, siteId, new URL(request.url).origin) : new Set<string>();
  if (!origins || await validatePublicationAssets(env.DB, siteId, snapshot, origins)) return invalidDependency();
  // An absolute canonical /media/<UUID> URL from another tenant must not be
  // treated as an ordinary portable public asset. Explicit typed asset IDs
  // remain authoritative and were checked above, even with a legacy src.
  const pending: unknown[] = [snapshot];
  while (pending.length) {
    const value = pending.pop();
    if (Array.isArray(value)) { pending.push(...value); continue; }
    if (!isRecord(value)) continue;
    for (const [key, item] of Object.entries(value)) {
      if (typeof item === "object" && item !== null) { pending.push(item); continue; }
      if (!["src", "poster", "imageSrc"].includes(key) || typeof item !== "string") continue;
      const override = key === "poster" ? "posterAssetId" : key === "imageSrc" ? "imageAssetId" : "assetId";
      if (typeof value[override] === "string" && FORM_ID.test(value[override] as string)) continue;
      let url: URL;
      try { url = new URL(item); } catch { continue; }
      if (url.protocol !== "https:" && url.protocol !== "http:") continue;
      let path = url.pathname;
      try { for (let depth = 0; depth < 10; depth++) { const next = decodeURIComponent(path); if (next === path) break; path = next; } } catch { return invalidDependency(); }
      if (/^\/media\/[0-9a-f-]{36}\/?$/i.test(path) && !origins.has(url.origin)) return invalidDependency();
    }
  }
  const formIds = new Set<string>();
  for (const node of Object.values(snapshot.clipboard.nodes)) {
    if (!isRecord(node) || node.type !== "form") continue;
    const props = node.props;
    if (!isRecord(props) || props.formId === undefined || props.formId === null || props.formId === "") continue;
    if (typeof props.formId !== "string" || !FORM_ID.test(props.formId) || props.formBindingVersion !== 1) return invalidSnapshot();
    formIds.add(props.formId);
  }
  const ids = [...formIds];
  for (let offset = 0; offset < ids.length; offset += 80) {
    const group = ids.slice(offset, offset + 80);
    const rows = await env.DB.prepare(`SELECT id FROM forms WHERE site_id=? AND status<>'archived' AND id IN (${group.map(() => "?").join(",")})`).bind(siteId, ...group).all<{id:string}>();
    if (rows.results.length !== group.length) return invalidDependency();
  }
  return null;
}
const invalidCheckpoint=()=>error("INVALID_COMPONENT_CHECKPOINT",400,"Csak a kiválasztott webhely és komponens érvényes, régebbi mentési pontja állítható vissza.");
const previewRequired=()=>error("COMPONENT_CHECKPOINT_PREVIEW_REQUIRED",409,"A mentési pont vagy a verzió megváltozott. Ellenőrizd újra az előnézetet.");
/** Checkpoint restores use a stricter dependency admission than ordinary
 * editing: all library references in the portable file belong to this site,
 * and active MIME/form status/verified aliases are bound to the atomic CAS. */
async function checkpointDependencies(request:Request,env:Env,siteId:string,snapshot:LibrarySnapshot){
  const rejection=await verifyDependencies(request,env,siteId,snapshot);if(rejection)return rejection;
  const mediaIds=new Set(collectPublicationAssetIds(snapshot)),forms=new Set<string>(),aliases=new Set<string>();
  const origin=new URL(request.url).origin,origins=await mediaUrlOrigins(env,siteId,origin);if(!origins)return invalidDependency();
  const pending:unknown[]=[snapshot];
  while(pending.length){
    const value=pending.pop();if(Array.isArray(value)){pending.push(...value);continue;}if(!isRecord(value))continue;
    if(value.type==="form"&&isRecord(value.props)&&typeof value.props.formId==="string"&&value.props.formId)forms.add(value.props.formId);
    for(const [key,item] of Object.entries(value)){
      if(item&&typeof item==="object"){pending.push(item);continue;}
      if(typeof item!=="string")continue;
      if(["assetId","backgroundAssetId","imageAssetId","posterAssetId"].includes(key)&&FORM_ID.test(item))mediaIds.add(item.toLowerCase());
      if(!["href","src","poster","imageSrc","url","actionHref","source"].includes(key)||!/^(?:https?:|\/)/i.test(item.trim()))continue;
      let url:URL;try{url=new URL(item,origin)}catch{return invalidDependency();}
      let path=url.pathname;try{for(let depth=0;depth<10;depth++){const next=decodeURIComponent(path);if(next===path)break;path=next;if(depth===9)return invalidDependency();}}catch{return invalidDependency();}
      if(!/^\/media(?:\/|$)/i.test(path))continue;
      const match=/^\/media\/([^/]+)\/?$/i.exec(path);
      if(!match||path!==url.pathname||!FORM_ID.test(match[1])||!origins.has(url.origin))return invalidDependency();
      mediaIds.add(match[1].toLowerCase());if(url.origin!==origin)aliases.add(url.hostname);
    }
  }
  const media=[...mediaIds],formIds=[...forms],mimeRows:{id:string,mime_type:string}[]=[];
  for(let offset=0;offset<media.length;offset+=80){
    const group=media.slice(offset,offset+80);
    const rows=await env.DB.prepare(`SELECT id,mime_type FROM media WHERE site_id=? AND archived_at IS NULL AND mime_type IN ('image/png','image/jpeg','image/gif','image/webp','audio/mpeg','audio/ogg','audio/wav','video/webm') AND id IN (${group.map(()=>'?').join(',')})`).bind(siteId,...group).all<{id:string,mime_type:string}>();
    if(rows.results.length!==group.length)return invalidDependency();mimeRows.push(...rows.results);
  }
  const sql:string[]=[],args:string[]=[];
  if(media.length){sql.push(`NOT EXISTS(SELECT 1 FROM json_each(?) required WHERE NOT EXISTS(SELECT 1 FROM media m WHERE m.id=json_extract(required.value,'$.id') AND m.mime_type=json_extract(required.value,'$.mime_type') AND m.site_id=? AND m.archived_at IS NULL))`);args.push(JSON.stringify(mimeRows),siteId);}
  if(formIds.length){sql.push(`NOT EXISTS(SELECT 1 FROM json_each(?) required WHERE NOT EXISTS(SELECT 1 FROM forms f WHERE f.id=required.value AND f.site_id=? AND f.status<>'archived'))`);args.push(JSON.stringify(formIds),siteId);}
  if(aliases.size){sql.push(`NOT EXISTS(SELECT 1 FROM json_each(?) required WHERE NOT EXISTS(SELECT 1 FROM site_domains d WHERE d.hostname=required.value AND d.site_id=? AND d.status='verified' AND d.verified_at IS NOT NULL))`);args.push(JSON.stringify([...aliases]),siteId);}
  return {sql:sql.length?' AND '+sql.join(' AND '):'',args,mediaCount:media.length,formCount:formIds.length};
}
async function checkpointPreviewToken(owner:string,siteId:string,row:ComponentRow,point:ComponentCheckpoint,fence:EditorLibrarySessionFence,kind="file"){
  // Content/revision binding, not an authorization credential or proof of
  // historical provenance. The actual mutation independently checks the grant.
  const bytes=new TextEncoder().encode(JSON.stringify([owner,siteId,row.id,row.revision,row.componentJson,point,fence.args,kind]));
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),byte=>byte.toString(16).padStart(2,'0')).join('');
}
const componentRow = (env: Env, siteId: string, id: string, fence: EditorLibrarySessionFence, archived = false, dependencies?: {sql:string;args:(string|number|null)[]}) => env.DB.prepare(`SELECT id,name,revision,updated_at AS updatedAt,archived_at AS archivedAt,component_json AS componentJson
  FROM editor_components WHERE site_id=? AND id=? AND archived_at IS ${archived ? "NOT NULL" : "NULL"} AND ${fence.sql}${dependencies?.sql??''} LIMIT 1`).bind(siteId, id, ...fence.args, ...(dependencies?.args??[])).first<ComponentRow>();

/** D1 can count automatic history-trigger side effects. A positive
 * auxiliary count alone is not success: the exact scoped master write must
 * still be observable with the expected new revision, bytes and timestamp. */
async function acknowledgeComponentChange(env:Env,siteId:string,id:string,fence:EditorLibrarySessionFence,historyState:HistoryState,changes:number,expected:{
 revision:number;name:string;componentJson:string;updatedAt:string;archivedAt:string|null
}):Promise<boolean|Response>{
 if(changes===1)return true;
 if(!Number.isSafeInteger(changes)||changes<=1)return false;
 const persisted=await componentRow(env,siteId,id,fence,expected.archivedAt!==null);
 const denied=await fence.denial();if(denied)return denied;
 const historyFailure=await historyFenceFailure(env,historyState);if(historyFailure)return historyFailure;
 return Boolean(persisted&&persisted.revision===expected.revision&&persisted.name===expected.name&&persisted.componentJson===expected.componentJson&&persisted.updatedAt===expected.updatedAt&&persisted.archivedAt===expected.archivedAt);
}

const historySelect=`SELECT component_id AS id,revision,name,updated_at AS updatedAt,archived_at AS archivedAt,capture_kind AS captureKind,recorded_at AS recordedAt FROM editor_component_revisions`;
function validHistoryMetadata(row:HistoryMetadata):boolean{
  return validMetadata(row,row.archivedAt!==null)&&['baseline','create','change','archive','restore'].includes(row.captureKind)&&typeof row.recordedAt==='string'&&Number.isFinite(Date.parse(row.recordedAt));
}
async function listComponentHistory(env:Env,siteId:string,current:ComponentRow,fence:EditorLibrarySessionFence){
  const result=await env.DB.prepare(`${historySelect} WHERE site_id=? AND component_id=? AND ${fence.sql} ORDER BY revision DESC LIMIT ?`).bind(siteId,current.id,...fence.args,COMPONENT_HISTORY_LIMIT+1).all<HistoryMetadata>();
  const denied=await fence.denial();if(denied)return denied;
  const items=result.results;
  if(items.length>COMPONENT_HISTORY_LIMIT||items.some((item,index)=>!validHistoryMetadata(item)||item.id!==current.id||item.revision!==current.revision-index))return historyUnavailable();
  if(items.length){
    const first=items[items.length-1];if(!['baseline','create'].includes(first.captureKind)||(first.captureKind==='create'&&first.revision!==1)||items.slice(0,-1).some(item=>['baseline','create'].includes(item.captureKind)))return historyUnavailable();
    const exact=await env.DB.prepare(`SELECT 1 AS matched FROM editor_component_revisions WHERE site_id=? AND component_id=? AND revision=? AND name=? AND snapshot_json=? AND updated_at=? AND archived_at IS ? AND ${fence.sql}`).bind(siteId,current.id,current.revision,current.name,current.componentJson,current.updatedAt,current.archivedAt,...fence.args).first<{matched:number}>();
    const exactDenied=await fence.denial();if(exactDenied)return exactDenied;if(exact?.matched!==1)return historyUnavailable();
  }
  return items;
}
function historyRow(env:Env,siteId:string,id:string,revision:number,fence:EditorLibrarySessionFence){
  return env.DB.prepare(`${historySelect.replace(' FROM editor_component_revisions',',snapshot_json AS componentJson FROM editor_component_revisions')} WHERE site_id=? AND component_id=? AND revision=? AND ${fence.sql} LIMIT 1`).bind(siteId,id,revision,...fence.args).first<HistoryRow>();
}

/** Read a bounded set of saved page snapshots in one authorized SQL read.
 * No write/audit/history mutation and no automatic page refresh occurs. Bind
 * the exact component revision+bytes and initiating actor/session to the scan;
 * if the selected master changes while the scan runs, discard the report. */
async function componentUsage(env:Env,siteId:string,row:ComponentRow,fence:EditorLibrarySessionFence,archived:boolean,afterPageId:string|null){
  if(afterPageId!==null){
    const cursor=await env.DB.prepare(`SELECT 1 AS matched FROM pages WHERE site_id=? AND id=? AND ${fence.sql} LIMIT 1`).bind(siteId,afterPageId,...fence.args).first<{matched:number}>();
    const cursorDenied=await fence.denial();if(cursorDenied)return cursorDenied;
    if(cursor?.matched!==1)return usageCursorChanged();
  }
  const rows=await env.DB.prepare(`SELECT p.id,p.title,p.slug,p.archived_at AS archivedAt,p.is_published AS isPublished,
    COALESCE((SELECT MAX(er.version) FROM editor_revisions er WHERE er.page_id=p.id),0) AS draftVersion,
    (SELECT er.version FROM editor_revisions er WHERE er.id=p.published_revision_id AND er.page_id=p.id) AS publishedVersion,
    (p.published_content_json IS NOT NULL) AS publishedPresent,
    CASE WHEN length(CAST(p.content_json AS BLOB))<=${COMPONENT_USAGE_SNAPSHOT_BYTES} THEN p.content_json ELSE NULL END AS draftJson,
    CASE WHEN length(CAST(p.published_content_json AS BLOB))<=${COMPONENT_USAGE_SNAPSHOT_BYTES} THEN p.published_content_json ELSE NULL END AS publishedJson
    FROM pages p WHERE p.site_id=? AND p.id>? COLLATE BINARY AND ${fence.sql}
    AND EXISTS(SELECT 1 FROM editor_components current WHERE current.site_id=? AND current.id=? AND current.revision=? AND current.component_json=? AND current.archived_at IS ?)
    AND (? IS NULL OR EXISTS(SELECT 1 FROM pages cursor WHERE cursor.site_id=? AND cursor.id=?)) ORDER BY p.id COLLATE BINARY LIMIT ?`)
    .bind(siteId,afterPageId??'',...fence.args,siteId,row.id,row.revision,row.componentJson,row.archivedAt,afterPageId,siteId,afterPageId,COMPONENT_USAGE_PAGE_LIMIT+1).all<ComponentUsageRow>();
  const denied=await fence.denial();if(denied)return denied;
  if(!Array.isArray(rows.results)||rows.results.length>COMPONENT_USAGE_PAGE_LIMIT+1)return usageUnavailable();
  const scanned=rows.results.slice(0,COMPONENT_USAGE_PAGE_LIMIT);
  const pages=scanned.map(page=>inspectComponentUsagePage(page,siteId,row.id));
  if(pages.some(page=>page===null))return usageUnavailable();
  if(afterPageId!==null){const cursor=await env.DB.prepare(`SELECT 1 AS matched FROM pages WHERE site_id=? AND id=? AND ${fence.sql} LIMIT 1`).bind(siteId,afterPageId,...fence.args).first<{matched:number}>();const cursorDenied=await fence.denial();if(cursorDenied)return cursorDenied;if(cursor?.matched!==1)return usageCursorChanged();}
  const latest=await componentRow(env,siteId,row.id,fence,archived);const latestDenied=await fence.denial();if(latestDenied)return latestDenied;
  if(!latest||latest.revision!==row.revision||latest.componentJson!==row.componentJson||latest.archivedAt!==row.archivedAt)return conflict();
  const inspected=pages.filter(page=>page!==null);
  return ok({id:row.id,siteId,currentRevision:row.revision,archived,scannedPages:scanned.length,
    incompleteSnapshots:inspected.reduce((count,page)=>count+Number(!page.draft.complete)+Number(!page.published.complete),0),
    items:inspected.filter(page=>page.draft.items.length>0||page.published.items.length>0||!page.draft.complete||!page.published.complete),
    nextAfterPageId:rows.results.length>COMPONENT_USAGE_PAGE_LIMIT?scanned.at(-1)!.id:null});
}

/** An explicit recorded-revision scan, independent of the current-snapshot
 * report. Page ownership is established by its site row, never by a user-
 * supplied revision ID. Order by page and version; first select bounded keys
 * so a SQL sort need not materialize all historical draft payloads. */
async function historicalComponentUsage(env:Env,siteId:string,row:ComponentRow,fence:EditorLibrarySessionFence,archived:boolean,after:ComponentUsageHistoryCursor|null){
  const cursorRow=()=>env.DB.prepare(`SELECT er.id FROM editor_revisions er JOIN pages p ON p.id=er.page_id WHERE p.site_id=? AND p.id=? AND er.version=? AND ${fence.sql} LIMIT 1`).bind(siteId,after!.pageId,after!.version,...fence.args).first<{id:string}>();
  let cursorId:string|null=null;
  if(after){const cursor=await cursorRow();const denied=await fence.denial();if(denied)return denied;if(!cursor||typeof cursor.id!=='string'||!COMPONENT_USAGE_PAGE_ID.test(cursor.id))return usageCursorChanged();cursorId=cursor.id;}
  // Bound key work as well as payloads. The site-page lookup checks existence
  // via the indexed (page_id,version) range, then selects <=9 pages and <=9
  // revision keys per selected page before sorting <=81 small key records.
  // Only <=9 matched revisions' document bytes are subsequently fetched.
  const limit=COMPONENT_USAGE_HISTORY_LIMIT+1;
  const rows=await env.DB.prepare(`WITH usage_pages AS MATERIALIZED (
    SELECT p.id AS pageId FROM pages p WHERE p.site_id=? AND p.id>=? COLLATE BINARY AND ${fence.sql}
    AND EXISTS(SELECT 1 FROM editor_revisions er WHERE er.page_id=p.id AND er.version>=CASE WHEN p.id=? THEN ? ELSE -9223372036854775808 END)
    AND EXISTS(SELECT 1 FROM editor_components current WHERE current.site_id=? AND current.id=? AND current.revision=? AND current.component_json=? AND current.archived_at IS ?)
    AND (? IS NULL OR EXISTS(SELECT 1 FROM editor_revisions cursor JOIN pages cp ON cp.id=cursor.page_id WHERE cp.site_id=? AND cp.id=? AND cursor.version=? AND cursor.id=?))
    ORDER BY p.id COLLATE BINARY LIMIT ?),
    usage_keys AS MATERIALIZED (SELECT p.pageId,json_extract(j.value,'$.id') AS revisionId,json_extract(j.value,'$.version') AS version
      FROM usage_pages p,json_each((SELECT json_group_array(json_object('id',r.id,'version',r.version)) FROM
        (SELECT er.id,er.version FROM editor_revisions er WHERE er.page_id=p.pageId AND er.version>=CASE WHEN p.pageId=? THEN ? ELSE -9223372036854775808 END ORDER BY er.version LIMIT ?) r)) j
      ORDER BY p.pageId COLLATE BINARY,version LIMIT ?)
    SELECT k.pageId,k.revisionId,k.version,p.title,p.slug,p.archived_at AS archivedAt,
    CASE WHEN length(CAST(er.document_json AS BLOB))<=${COMPONENT_USAGE_SNAPSHOT_BYTES} THEN er.document_json ELSE NULL END AS documentJson
    FROM usage_keys k JOIN pages p ON p.id=k.pageId JOIN editor_revisions er ON er.id=k.revisionId AND er.page_id=p.id AND er.version=k.version
    WHERE p.site_id=? ORDER BY k.pageId COLLATE BINARY,k.version`)
    .bind(siteId,after?.pageId??'',...fence.args,after?.pageId??null,after?after.version+1:0,siteId,row.id,row.revision,row.componentJson,row.archivedAt,cursorId,siteId,after?.pageId??null,after?.version??null,cursorId,limit,after?.pageId??null,after?after.version+1:0,limit,limit,siteId).all<ComponentUsageRevisionRow>();
  const denied=await fence.denial();if(denied)return denied;
  if(!Array.isArray(rows.results)||rows.results.length>COMPONENT_USAGE_HISTORY_LIMIT+1)return usageUnavailable();
  const scanned=rows.results.slice(0,COMPONENT_USAGE_HISTORY_LIMIT);
  const inspected=scanned.map(revision=>inspectComponentUsageRevision(revision,siteId,row.id));
  if(inspected.some(revision=>revision===null))return usageUnavailable();
  // Recheck bounded revision IDs, current page ownership, cursor and exact
  // master bytes in ONE SQL snapshot under the same authorization fence. Do
  // not return an old-site label or a cursor into a removed/replaced revision.
  const proof=await env.DB.prepare(`SELECT
    (SELECT COUNT(*) FROM editor_revisions er JOIN pages p ON p.id=er.page_id WHERE p.site_id=? AND (${scanned.length?scanned.map(()=>'(er.id=? AND p.id=? AND er.version=?)').join(' OR '):'1=0'})) AS matched,
    (? IS NULL OR EXISTS(SELECT 1 FROM editor_revisions cursor JOIN pages cp ON cp.id=cursor.page_id WHERE cp.site_id=? AND cp.id=? AND cursor.version=? AND cursor.id=?)) AS cursorMatched,
    EXISTS(SELECT 1 FROM editor_components current WHERE current.site_id=? AND current.id=? AND current.revision=? AND current.component_json=? AND current.archived_at IS ?) AS masterMatched
    WHERE ${fence.sql}`).bind(siteId,...scanned.flatMap(revision=>[revision.revisionId,revision.pageId,revision.version]),cursorId,siteId,after?.pageId??null,after?.version??null,cursorId,siteId,row.id,row.revision,row.componentJson,row.archivedAt,...fence.args).first<{matched:number;cursorMatched:number;masterMatched:number}>();
  const finalDenied=await fence.denial();if(finalDenied)return finalDenied;
  if(!proof)return usageUnavailable();
  if(proof.matched!==scanned.length||proof.cursorMatched!==1)return usageCursorChanged();
  if(proof.masterMatched!==1)return conflict();
  const revisions=inspected.filter(revision=>revision!==null),last=scanned.at(-1);
  return ok({id:row.id,siteId,currentRevision:row.revision,archived,mode:'history',scannedRevisions:revisions.length,
    incompleteSnapshots:revisions.filter(revision=>!revision.snapshot.complete).length,
    items:revisions.filter(revision=>revision.snapshot.items.length>0||!revision.snapshot.complete),
    nextAfter:rows.results.length>COMPONENT_USAGE_HISTORY_LIMIT&&last?{pageId:last.pageId,version:last.version}:null});
}

/** Site grant and expected context are independent: client IDs only constrain a trusted server grant. */
export async function adminEditorComponentsRoute(request: Request, env: Env, siteId: string, scopedAccess?: { user: { id: string }; fence: EditorLibrarySessionFence }): Promise<Response> {
  if (request.method !== "GET" && request.method !== "POST") return error("METHOD_NOT_ALLOWED", 405);
  if (scopedAccess && (siteId === "site-default" || !siteId.startsWith("creator_") || env.SITE_MEMBERSHIP_ENFORCEMENT !== "enabled")) return error("SITE_ACCESS_DENIED", 403);
  try {
    const grant = scopedAccess ? { user: scopedAccess.user } : await requireSiteGrant(request, env, siteId, "editor");
    if (grant instanceof Response) return grant;
    const fence = scopedAccess?.fence ?? await editorLibrarySessionFence(request, env, siteId, grant.user.id);
    if (fence instanceof Response) return fence;
    const url = new URL(request.url);
    if (request.method === "GET") {
      if (request.headers.get("Sec-Fetch-Site") === "cross-site" || request.headers.get("Origin") && request.headers.get("Origin") !== url.origin) return error("INVALID_ORIGIN", 403);
      const queryKeys = [...url.searchParams.keys()];
      const familyQueryKeys=["familyId","familyRevision","familySourceId","familySourceRevision","familyTargetRevision"];
      const slotQueryKeys=["familySlotRevision","familyPinnedRevision"];
      if (queryKeys.some(key => !["id", "expectedOwnerId", "expectedSiteId", "archived", "checkpoint", "history", "sourceRevision", "expectedRevision", "usage", "usageAfter", "usageAfterRevision", "portable", "families", "familySlots", ...familyQueryKeys, ...slotQueryKeys].includes(key)) || new Set(queryKeys).size !== queryKeys.length) return error("INVALID_COMPONENT_QUERY", 400);
      const contextError = expectedContext(url.searchParams.get("expectedOwnerId"), url.searchParams.get("expectedSiteId"), grant.user.id, siteId);
      if (contextError) return contextError;
      if (!await componentSchemaReady(env)) return unavailable();
      if(url.searchParams.has("families")){if(url.searchParams.get("families")!=="1"||queryKeys.some(key=>!["families","expectedOwnerId","expectedSiteId"].includes(key)))return error("INVALID_COMPONENT_QUERY",400);return await readComponentFamilies(env,siteId,fence);}
      if(url.searchParams.has("familySlots")){if(url.searchParams.get("familySlots")!=="1"||queryKeys.some(key=>!["familySlots","expectedOwnerId","expectedSiteId"].includes(key)))return error("INVALID_COMPONENT_QUERY",400);return await readComponentFamilySlots(env,siteId,fence);}
      const archiveQuery = url.searchParams.get("archived");
      if (archiveQuery !== null && archiveQuery !== "1") return error("INVALID_COMPONENT_QUERY", 400);
      const archived = archiveQuery === "1";
      const id = url.searchParams.get("id"),checkpoint=url.searchParams.get("checkpoint"),history=url.searchParams.get("history");
      const historyRevision=url.searchParams.get("sourceRevision"),expectedRevision=url.searchParams.get("expectedRevision");
      if(history!==null&&(history!=="1"||id===null||checkpoint!==null))return error("INVALID_COMPONENT_QUERY",400);
      if(checkpoint!==null&&(checkpoint!=="1"||id===null))return error("INVALID_COMPONENT_QUERY",400);
      const usage=url.searchParams.get('usage'),usageAfter=url.searchParams.get('usageAfter'),usageAfterRevision=url.searchParams.get('usageAfterRevision');
      const portable=url.searchParams.get('portable');
      const historical=usage===null&&portable===null&&(historyRevision!==null||expectedRevision!==null);
      const validRevision=(value:string|null)=>value!==null&&/^[1-9]\d{0,9}$/.test(value)&&Number(value)<=MAX_COMPONENT_REVISION;
      if(usage!==null&&(!['1','history'].includes(usage)||id===null||checkpoint!==null||history!==null||historyRevision!==null||!validRevision(expectedRevision)||usageAfter!==null&&!COMPONENT_USAGE_PAGE_ID.test(usageAfter))||usage===null&&(usageAfter!==null||usageAfterRevision!==null)||usage==='1'&&usageAfterRevision!==null||usage==='history'&&((usageAfter===null)!==(usageAfterRevision===null)||usageAfterRevision!==null&&!validRevision(usageAfterRevision)))return error('INVALID_COMPONENT_QUERY',400);
      if(portable!==null&&(portable!=='1'||id===null||checkpoint!==null||history!==null||historyRevision!==null||usage!==null||archived||!validRevision(expectedRevision)))return error('INVALID_COMPONENT_QUERY',400);
      if(historical&&(checkpoint!=='1'||!validRevision(historyRevision)||!validRevision(expectedRevision)||Number(historyRevision)>=Number(expectedRevision)))return error('INVALID_COMPONENT_HISTORY_REVISION',400);
      const familyRequested=familyQueryKeys.some(key=>url.searchParams.has(key));
      const familyId=url.searchParams.get("familyId"),familyRevision=url.searchParams.get("familyRevision"),familySourceId=url.searchParams.get("familySourceId"),familySourceRevision=url.searchParams.get("familySourceRevision"),familyTargetRevision=url.searchParams.get("familyTargetRevision");
      if(familyRequested&&(checkpoint!=="1"||id===null||archived||historical||history!==null||usage!==null||portable!==null||
        !familyId||!COMPONENT_ID.test(familyId)||!familySourceId||!COMPONENT_ID.test(familySourceId)||familySourceId===id||
        !validRevision(familyRevision)||!validRevision(familySourceRevision)||!validRevision(familyTargetRevision)))return error("INVALID_COMPONENT_QUERY",400);
      const slotRequested=slotQueryKeys.some(key=>url.searchParams.has(key)),familySlotRevision=url.searchParams.get("familySlotRevision"),familyPinnedRevision=url.searchParams.get("familyPinnedRevision");
      if(slotRequested&&(!familyRequested||!validRevision(familySlotRevision)||!validRevision(familyPinnedRevision)||Number(familyPinnedRevision)>Number(familySourceRevision)))return error("INVALID_COMPONENT_QUERY",400);
      if (id !== null) {
        if (!COMPONENT_ID.test(id)) return error("INVALID_COMPONENT_ID", 400);
        const row = await componentRow(env, siteId, id, fence, archived);
        const denied = await fence.denial(); if (denied) return denied;
        if (!row) return notFound();
        const snapshot = storedSnapshot(row, siteId, archived);
        if(snapshot instanceof Response)return snapshot;
        if(portable==='1'){
          if(row.revision!==Number(expectedRevision))return conflict();
          let manifest:ReturnType<typeof createPortableComponentTransfer>;
          try{manifest=createPortableComponentTransfer(snapshot,siteId);}catch{return invalidPortable();}
          const latest=await componentRow(env,siteId,id,fence);const latestDenied=await fence.denial();if(latestDenied)return latestDenied;
          if(!latest||latest.revision!==row.revision||latest.componentJson!==row.componentJson)return conflict();
          return ok({id,revision:row.revision,manifest});
        }
        if(usage==='1'){if(row.revision!==Number(expectedRevision))return conflict();return await componentUsage(env,siteId,row,fence,archived,usageAfter);}
        if(usage==='history'){if(row.revision!==Number(expectedRevision))return conflict();return await historicalComponentUsage(env,siteId,row,fence,archived,usageAfter===null?null:{pageId:usageAfter,version:Number(usageAfterRevision)});}
        const historyState=await componentHistoryState(env);const historyDenied=await fence.denial();if(historyDenied)return historyDenied;
        if(history==='1'){
          if(historyState!=='ready')return historyUnavailable();
          const items=await listComponentHistory(env,siteId,row,fence);if(items instanceof Response)return items;
          const latest=await componentRow(env,siteId,id,fence,archived);const latestDenied=await fence.denial();if(latestDenied)return latestDenied;
          if(!latest||latest.revision!==row.revision||latest.componentJson!==row.componentJson)return conflict();
          if(await componentHistoryState(env)!=='ready')return historyUnavailable();
          const finalDenied=await fence.denial();if(finalDenied)return finalDenied;
          return ok({id,siteId,currentRevision:row.revision,items:items.map(item=>({revision:item.revision,name:item.name,updatedAt:item.updatedAt,archivedAt:item.archivedAt,captureKind:item.captureKind,recordedAt:item.recordedAt})),historyStart:items.at(-1)?.revision??null,remainingVersions:Math.max(0,COMPONENT_HISTORY_LIMIT-items.length-(items.length?0:1))});
        }
        if(checkpoint==='1'&&historical){
          if(historyState!=='ready')return historyUnavailable();
          if(row.revision!==Number(expectedRevision))return conflict();
          // Only expose a recorded immutable revision of this exact site and
          // master. A fresh exact master+history+dependency SELECT fences races
          // at the authorized read boundary; no audit or registry write occurs.
          const items=await listComponentHistory(env,siteId,row,fence);if(items instanceof Response)return items;
          if(!items.some(item=>item.revision===Number(historyRevision)))return historyNotFound();
          const source=await historyRow(env,siteId,id,Number(historyRevision),fence);
          const sourceDenied=await fence.denial();if(sourceDenied)return sourceDenied;
          if(!source)return historyNotFound();if(!validHistoryMetadata(source))return historyUnavailable();
          const saved=storedSnapshot(source,siteId,source.archivedAt!==null);if(saved instanceof Response)return historyUnavailable();
          let point:ComponentCheckpoint;try{point=createComponentCheckpoint({id,revision:source.revision,snapshot:saved},siteId,AUTHORED_BREAKPOINTS_READY);}catch{return invalidCheckpoint();}
          if(point.snapshot.version===2&&!await authoredHistoryReady(env))return historyUnavailable();
          const deps=await checkpointDependencies(request,env,siteId,point.snapshot);const dependencyDenied=await fence.denial();if(dependencyDenied)return dependencyDenied;
          if(deps instanceof Response)return deps;
          const sourceFence={sql:deps.sql+historyWriteGuard(historyState)+` AND EXISTS(SELECT 1 FROM editor_component_revisions WHERE site_id=? AND component_id=? AND revision=? AND name=? AND snapshot_json=? AND updated_at=? AND archived_at IS ? AND capture_kind=? AND recorded_at=?)`,
            args:[...deps.args,siteId,id,source.revision,source.name,source.componentJson,source.updatedAt,source.archivedAt,source.captureKind,source.recordedAt]};
          const latest=await componentRow(env,siteId,id,fence,archived,sourceFence);const latestDenied=await fence.denial();if(latestDenied)return latestDenied;
          if(!latest){
            if(await componentHistoryState(env)!=='ready')return historyUnavailable();
            const current=await componentRow(env,siteId,id,fence,archived);const currentDenied=await fence.denial();if(currentDenied)return currentDenied;
            if(!current)return notFound();if(current.revision!==row.revision||current.componentJson!==row.componentJson)return conflict();
            return invalidDependency();
          }
          if(latest.revision!==row.revision||latest.componentJson!==row.componentJson)return conflict();
          return ok({id,revision:row.revision,checkpoint:point});
        }
        if(checkpoint==='1'){
          let point:ComponentCheckpoint;try{point=createComponentCheckpoint({...metadata(row),snapshot},siteId,AUTHORED_BREAKPOINTS_READY);}catch{return invalidCheckpoint();}
          const deps=await checkpointDependencies(request,env,siteId,point.snapshot);
          const dependencyDenied=await fence.denial();if(dependencyDenied)return dependencyDenied;
          if(deps instanceof Response)return deps;
          // A fresh checkpoint is also the batch-refresh admission boundary.
          // Recheck the authorized registry row and every dependency in the
          // same SELECT, rather than issuing a new row read after a stale
          // independent dependency result.
          const familyGate=familyRequested?await componentFamilyCheckpointFence(env,siteId,fence,{familyId:familyId!,catalogRevision:Number(familyRevision),sourceId:familySourceId!,sourceRevision:Number(familySourceRevision),targetId:id,targetRevision:Number(familyTargetRevision)}):null;
          if(familyGate instanceof Response)return familyGate;
          let allDeps=familyGate?{sql:deps.sql+familyGate.sql,args:[...deps.args,...familyGate.args]}:deps;
          let familySlotSelection:unknown=null;
          if(slotRequested){
            // Exact current source remains active in the selected family; the
            // actual base may be the current revision or a retained immutable
            // historical checkpoint. Do not recover any missing pin by guess.
            const sourceId=familySourceId!,sourceRevision=Number(familySourceRevision),pinnedRevision=Number(familyPinnedRevision);
            const currentSource=await componentRow(env,siteId,sourceId,fence,false),sourceDenied=await fence.denial();if(sourceDenied)return sourceDenied;
            if(!currentSource||currentSource.revision!==sourceRevision)return conflict();
            let baseRow:ComponentRow|HistoryRow=currentSource;
            let sourceSql=` AND EXISTS(SELECT 1 FROM editor_components source_exact WHERE source_exact.site_id=? AND source_exact.id=? AND source_exact.revision=? AND source_exact.archived_at IS NULL AND source_exact.name=? AND source_exact.component_json=?)`;
            const sourceArgs:(string|number)[]=[siteId,sourceId,sourceRevision,currentSource.name,currentSource.componentJson];
            if(pinnedRevision!==sourceRevision){
              if(historyState!=='ready')return historyUnavailable();
              const historyItems=await listComponentHistory(env,siteId,currentSource,fence);if(historyItems instanceof Response)return historyItems;
              if(!historyItems.some(item=>item.revision===pinnedRevision&&item.archivedAt===null))return historyNotFound();
              const recorded=await historyRow(env,siteId,sourceId,pinnedRevision,fence),historyAuth=await fence.denial();if(historyAuth)return historyAuth;
              if(!recorded||recorded.archivedAt!==null||!validHistoryMetadata(recorded))return historyNotFound();baseRow=recorded;
              sourceSql+=historyWriteGuard(historyState)+` AND EXISTS(SELECT 1 FROM editor_component_revisions pinned_exact WHERE pinned_exact.site_id=? AND pinned_exact.component_id=? AND pinned_exact.revision=? AND pinned_exact.name=? AND pinned_exact.snapshot_json=? AND pinned_exact.archived_at IS NULL AND pinned_exact.updated_at=? AND pinned_exact.capture_kind=? AND pinned_exact.recorded_at=?)`;
              sourceArgs.push(siteId,sourceId,pinnedRevision,recorded.name,recorded.componentJson,recorded.updatedAt,recorded.captureKind,recorded.recordedAt);
            }
            const baseSnapshot=storedSnapshot(baseRow,siteId,false);if(baseSnapshot instanceof Response)return baseSnapshot;
            if(baseRow!==currentSource&&baseSnapshot.version===2&&!await authoredHistoryReady(env))return historyUnavailable();
            let basePoint:ComponentCheckpoint;try{basePoint=createComponentCheckpoint({id:sourceId,revision:pinnedRevision,snapshot:baseSnapshot},siteId,AUTHORED_BREAKPOINTS_READY);}catch{return invalidCheckpoint();}
            const sourceDeps=await checkpointDependencies(request,env,siteId,basePoint.snapshot);const finalSourceDenied=await fence.denial();if(finalSourceDenied)return finalSourceDenied;
            if(sourceDeps instanceof Response)return sourceDeps;
            const slotsGate=await componentFamilySlotCheckpointFence(env,siteId,fence,{familyId:familyId!,catalogRevision:Number(familyRevision),slotRevision:Number(familySlotRevision),
              source:{id:sourceId,name:baseRow.name,revision:pinnedRevision,archivedAt:null,snapshot:basePoint.snapshot},target:{id,name:row.name,revision:row.revision,archivedAt:null,snapshot:point.snapshot}});
            if(slotsGate instanceof Response)return slotsGate;
            allDeps={sql:allDeps.sql+sourceSql+sourceDeps.sql+slotsGate.sql,args:[...allDeps.args,...sourceArgs,...sourceDeps.args,...slotsGate.args]};
            familySlotSelection={...slotsGate.receipt,sourceCheckpoint:basePoint};
          }
          const latest=await componentRow(env,siteId,id,fence,archived,allDeps);const latestDenied=await fence.denial();if(latestDenied)return latestDenied;
          if(!latest){
            const current=await componentRow(env,siteId,id,fence,archived);const currentDenied=await fence.denial();if(currentDenied)return currentDenied;
            if(!current)return notFound();if(current.revision!==row.revision||current.componentJson!==row.componentJson)return conflict();
            if(slotRequested)return error("COMPONENT_FAMILY_SLOTS_CONFLICT",409,"A szöveghely, a család, a pinned vagy aktív mester időközben változott. Hasonlítsd össze újra.");
            if(familyGate)return error("COMPONENT_FAMILIES_CONFLICT",409,"A család, az aktív mester vagy a függőség időközben változott. Hasonlítsd össze újra.");
            return invalidDependency();
          }
          if(latest.revision!==row.revision||latest.componentJson!==row.componentJson)return conflict();
          if(familyGate)return ok({id,revision:row.revision,checkpoint:point,familySelection:familyGate.receipt,...(familySlotSelection?{familySlotSelection}:{})});
          return ok({id,revision:row.revision,checkpoint:point});
        }
        return ok({ ...metadata(row), snapshot, ...historyAvailability(historyState) });
      }
      const rows = await env.DB.prepare(`SELECT id,name,revision,updated_at AS updatedAt,archived_at AS archivedAt
        FROM editor_components WHERE site_id=? AND archived_at IS ${archived ? "NOT NULL" : "NULL"} AND ${fence.sql} ORDER BY updated_at DESC,id LIMIT ?`).bind(siteId, ...fence.args, archived ? MAX_COMPONENT_TOTAL_PER_SITE : MAX_COMPONENT_ACTIVE_PER_SITE).all<ComponentMetadata>();
      const denied = await fence.denial(); if (denied) return denied;
      if (rows.results.some(row => !validMetadata(row, archived))) return unavailable();
      return ok({ items: rows.results.map(metadata) });
    }

    if (url.search) return error("INVALID_COMPONENT_QUERY", 400);
    const originError = requireSameOriginJson(request);
    if (originError) return originError;
    const body = await readJson(request);
    if (body instanceof Response) return body;
    const contextError = expectedContext(body.expectedOwnerId, body.expectedSiteId, grant.user.id, siteId);
    if (contextError) return contextError;
    if (!await componentSchemaReady(env)) return unavailable();
    const context = ["action", "expectedOwnerId", "expectedSiteId"];
    const action = body.action;
    if(action==="family-registry-save"){if(!hasOnlyKeys(body,[...context,"expectedRevision","families"]))return error("INVALID_COMPONENT_ACTION",400);return await saveComponentFamilies(env,siteId,grant.user.id,fence,body.expectedRevision,body.families);}
    const historyState=await componentHistoryState(env);
    const historyEnabled=historyState==='ready',historyGuard=historyWriteGuard(historyState);
    if(action==="family-blueprint-v2-import"){if(!hasOnlyKeys(body,[...context,"expectedFamilyRevision","expectedSlotRevision","blueprint","name"]))return error("INVALID_COMPONENT_ACTION",400);if(historyState!=='ready')return historyUnavailable();return await importComponentFamilyBlueprintV2(env,siteId,grant.user.id,fence,body.expectedFamilyRevision,body.expectedSlotRevision,body.blueprint,body.name,historyGuard);}
    if(action==="family-slots-save"){if(!hasOnlyKeys(body,[...context,"expectedRevision","expectedFamilyRevision","families"]))return error("INVALID_COMPONENT_ACTION",400);if(historyState!=='ready')return historyUnavailable();return await saveComponentFamilySlots(env,siteId,grant.user.id,fence,body.expectedRevision,body.expectedFamilyRevision,body.families,historyGuard);}
    if(historyState==='invalid'&&action!=='checkpoint-preview')return historyUnavailable();
    if (action === "create" || action === "portable-import") {
      if (!hasOnlyKeys(body, [...context, action==='create'?"snapshot":"manifest"])) return error("INVALID_COMPONENT_ACTION", 400);
      let snapshot:LibrarySnapshot|Response;
      if(action==='portable-import'){
        try{snapshot=materializePortableComponentTransfer(body.manifest,siteId);}catch{return invalidPortable();}
      }else snapshot=normalizedSnapshot(body.snapshot,siteId);
      if (snapshot instanceof Response) return snapshot;
      if(snapshot.version===2&&!await authoredHistoryReady(env))return historyUnavailable();
      const dependencyError = await verifyDependencies(request, env, siteId, snapshot);
      if (dependencyError) return dependencyError;
      const id = crypto.randomUUID();
      const name = snapshot.name;
      const updatedAt = new Date().toISOString();
      const result = await env.DB.batch([
        env.DB.prepare(`INSERT INTO editor_components(id,name,component_json,created_by,updated_at,site_id,revision)
          SELECT ?,?,?,?,?,?,1 WHERE ${fence.sql}${historyGuard} AND (SELECT COUNT(*) FROM editor_components WHERE site_id=? AND archived_at IS NULL)<?
          AND (SELECT COUNT(*) FROM editor_components WHERE site_id=?)<?`).bind(id, name, JSON.stringify(snapshot), grant.user.id, updatedAt, siteId, ...fence.args, siteId, MAX_COMPONENT_ACTIVE_PER_SITE, siteId, MAX_COMPONENT_TOTAL_PER_SITE),
        auditAfterChange(env, grant.user.id, action==='portable-import'?'portable-import':'create', id, siteId, 1)
      ]);
      if (Number(result[0]?.meta?.changes || 0) !== 1) {
        // D1 may report auxiliary trigger writes in its change count. Verify
        // the exact generated ID and snapshot under the same tenant/session fence.
        const persisted = await componentRow(env,siteId,id,fence);
        const denied = await fence.denial(); if (denied) return denied;
        const historyFailure=await historyFenceFailure(env,historyState);if(historyFailure)return historyFailure;
        if (persisted && persisted.revision === 1 && persisted.name === name &&
            persisted.updatedAt === updatedAt && persisted.componentJson === JSON.stringify(snapshot)) {
          return ok({ id, name, revision: 1, updatedAt, archivedAt: null, snapshot, ...historyAvailability(historyState) });
        }
        if (persisted) return conflict();
        return error("COMPONENT_LIBRARY_LIMIT", 409, "A webhely komponenskönyvtára elérte a méretkorlátot (100 aktív, 200 összesen).");
      }
      return ok({ id, name, revision: 1, updatedAt, archivedAt: null, snapshot, ...historyAvailability(historyState) });
    }
    if(['checkpoint-preview','checkpoint-restore','history-preview','history-restore'].includes(String(action))){
      const fromHistory=action==='history-preview'||action==='history-restore',restoring=action==='checkpoint-restore'||action==='history-restore';
      if(fromHistory&&!historyEnabled)return historyUnavailable();
      if(!hasOnlyKeys(body,[...context,'id','expectedRevision',fromHistory?'sourceRevision':'checkpoint',...(restoring?['previewToken']:[])]))return error('INVALID_COMPONENT_ACTION',400);
      if(typeof body.id!=='string'||!COMPONENT_ID.test(body.id))return error('INVALID_COMPONENT_ID',400);
      if(typeof body.expectedRevision!=='number'||!Number.isSafeInteger(body.expectedRevision)||body.expectedRevision<1||body.expectedRevision>=MAX_COMPONENT_REVISION)return error('COMPONENT_REVISION_REQUIRED',428);
      const id=body.id,revision=body.expectedRevision;
      const current=await componentRow(env,siteId,id,fence);const currentDenied=await fence.denial();if(currentDenied)return currentDenied;
      if(!current)return notFound();if(current.revision!==revision)return conflict();
      const stored=storedSnapshot(current,siteId);if(stored instanceof Response)return stored;
      let point:ComponentCheckpoint,comparison:ReturnType<typeof compareComponentCheckpoint>,source:HistoryRow|null=null;
      if(fromHistory){
        if(typeof body.sourceRevision!=='number'||!Number.isSafeInteger(body.sourceRevision)||body.sourceRevision<1||body.sourceRevision>=revision)return error('INVALID_COMPONENT_HISTORY_REVISION',400);
        const list=await listComponentHistory(env,siteId,current,fence);if(list instanceof Response)return list;
        source=await historyRow(env,siteId,id,body.sourceRevision,fence);const sourceDenied=await fence.denial();if(sourceDenied)return sourceDenied;
        if(!source)return historyNotFound();if(!validHistoryMetadata(source))return historyUnavailable();
        const saved=storedSnapshot(source,siteId,source.archivedAt!==null);if(saved instanceof Response)return historyUnavailable();
        try{point=createComponentCheckpoint({id,revision:source.revision,snapshot:saved},siteId,AUTHORED_BREAKPOINTS_READY);comparison=compareComponentCheckpoint({...metadata(current),snapshot:stored},point,siteId,AUTHORED_BREAKPOINTS_READY);}catch{return invalidCheckpoint();}
      }else try{point=validateComponentCheckpoint(body.checkpoint,siteId,AUTHORED_BREAKPOINTS_READY);comparison=compareComponentCheckpoint({...metadata(current),snapshot:stored},point,siteId,AUTHORED_BREAKPOINTS_READY);}catch{return invalidCheckpoint();}
      if((point.snapshot.version===2||stored.version===2)&&!await authoredHistoryReady(env))return historyUnavailable();
      const deps=await checkpointDependencies(request,env,siteId,point.snapshot);
      const depsDenied=await fence.denial();if(depsDenied)return depsDenied;if(deps instanceof Response)return deps;
      const previewToken=await checkpointPreviewToken(grant.user.id,siteId,current,point,fence,fromHistory?"history":"file");
      if(!restoring){
        const latest=await componentRow(env,siteId,id,fence);const latestDenied=await fence.denial();if(latestDenied)return latestDenied;
        if(!latest)return notFound();if(latest.revision!==revision||latest.componentJson!==current.componentJson)return conflict();
        if(fromHistory&&await componentHistoryState(env)!=='ready')return historyUnavailable();
        const finalDenied=await fence.denial();if(finalDenied)return finalDenied;
        return ok({id,siteId,currentRevision:revision,sourceRevision:point.sourceRevision,sourceName:point.snapshot.name,comparison,dependencyCounts:{media:deps.mediaCount,forms:deps.formCount},previewToken,automaticPageChanges:0});
      }
      if(body.previewToken!==previewToken)return previewRequired();
      const updatedAt=new Date().toISOString(),nextRevision=revision+1;
      const sourceGuard=source?' AND EXISTS(SELECT 1 FROM editor_component_revisions h WHERE h.site_id=? AND h.component_id=? AND h.revision=? AND h.snapshot_json=?)':'';
      const sourceArgs=source?[siteId,id,source.revision,source.componentJson]:[];
      const result=await env.DB.batch([
        env.DB.prepare(`UPDATE editor_components SET name=?,component_json=?,updated_at=?,revision=? WHERE id=? AND site_id=? AND archived_at IS NULL AND revision=? AND component_json=? AND ${fence.sql}${historyGuard}${deps.sql}${sourceGuard}`).bind(point.snapshot.name,JSON.stringify(point.snapshot),updatedAt,nextRevision,id,siteId,revision,current.componentJson,...fence.args,...deps.args,...sourceArgs),
        auditAfterChange(env,grant.user.id,fromHistory?'history-restore':'checkpoint-restore',id,siteId,nextRevision,point.sourceRevision)
      ]);
      const acknowledged=await acknowledgeComponentChange(env,siteId,id,fence,historyState,Number(result[0]?.meta?.changes||0),{revision:nextRevision,name:point.snapshot.name,componentJson:JSON.stringify(point.snapshot),updatedAt,archivedAt:null});
      if(acknowledged instanceof Response)return acknowledged;
      if(!acknowledged){
        const denied=await fence.denial();if(denied)return denied;
        const historyFailure=await historyFenceFailure(env,historyState);if(historyFailure)return historyFailure;
        const latest=await componentRow(env,siteId,id,fence);const latestDenied=await fence.denial();if(latestDenied)return latestDenied;
        if(!latest||latest.revision!==revision||latest.componentJson!==current.componentJson)return conflict();
        const latestDeps=await checkpointDependencies(request,env,siteId,point.snapshot);if(latestDeps instanceof Response)return latestDeps;
        return previewRequired();
      }
      return ok({id,name:point.snapshot.name,revision:nextRevision,updatedAt,archivedAt:null,snapshot:point.snapshot,restoredFromRevision:point.sourceRevision,...historyAvailability(historyState)});
    }
    if (action !== "update" && action !== "rename" && action !== "archive" && action !== "restore") return error("INVALID_COMPONENT_ACTION", 400);
    const fields = action === "update" ? ["snapshot"] : action === "rename" ? ["name"] : [];
    if (!hasOnlyKeys(body, [...context, "id", "expectedRevision", ...fields])) return error("INVALID_COMPONENT_ACTION", 400);
    const id = body.id;
    if (typeof id !== "string" || !COMPONENT_ID.test(id)) return error("INVALID_COMPONENT_ID", 400);
    const expectedRevision = body.expectedRevision;
    if (typeof expectedRevision !== "number" || !Number.isInteger(expectedRevision) || expectedRevision < 1 || expectedRevision >= MAX_COMPONENT_REVISION) return error("COMPONENT_REVISION_REQUIRED", 428);
    const restoring = action === "restore";
    const current = await componentRow(env, siteId, id, fence, restoring);
    const currentDenied = await fence.denial(); if (currentDenied) return currentDenied;
    if (!current) return notFound();
    if (!validMetadata(current, restoring)) return unavailable();
    if (current.revision !== expectedRevision) return conflict();
    const revision = expectedRevision + 1;
    const updatedAt = new Date().toISOString();
    if (restoring) {
      // Restore only the snapshot retained by the archive. Recheck current
      // site dependencies and atomically reserve an active slot; old pins and
      // pages are never rewritten. The row identity/JSON is kept intact.
      const snapshot = storedSnapshot(current, siteId, true);
      if (snapshot instanceof Response) return snapshot;
      if(snapshot.version===2&&!await authoredHistoryReady(env))return historyUnavailable();
      const dependencyError = await verifyDependencies(request, env, siteId, snapshot);
      if (dependencyError) return dependencyError;
      const result = await env.DB.batch([
        env.DB.prepare(`UPDATE editor_components SET archived_at=NULL,updated_at=?,revision=? WHERE id=? AND site_id=? AND archived_at IS NOT NULL AND revision=?
          AND ${fence.sql}${historyGuard} AND (SELECT COUNT(*) FROM editor_components WHERE site_id=? AND archived_at IS NULL)<?`)
          .bind(updatedAt, revision, id, siteId, expectedRevision, ...fence.args, siteId, MAX_COMPONENT_ACTIVE_PER_SITE),
        auditAfterChange(env, grant.user.id, "restore", id, siteId, revision)
      ]);
      const acknowledged=await acknowledgeComponentChange(env,siteId,id,fence,historyState,Number(result[0]?.meta?.changes||0),{revision,name:current.name,componentJson:current.componentJson,updatedAt,archivedAt:null});
      if(acknowledged instanceof Response)return acknowledged;
      if(!acknowledged){
        const denied = await fence.denial(); if (denied) return denied;
        const historyFailure=await historyFenceFailure(env,historyState);if(historyFailure)return historyFailure;
        const latest = await componentRow(env, siteId, id, fence, true);
        const latestDenied = await fence.denial(); if (latestDenied) return latestDenied;
        if (!latest || latest.revision !== expectedRevision) return conflict();
        const capacity = await env.DB.prepare(`SELECT COUNT(*) AS count FROM editor_components WHERE site_id=? AND archived_at IS NULL AND ${fence.sql}`).bind(siteId, ...fence.args).first<{count:number}>();
        const capacityDenied = await fence.denial(); if (capacityDenied) return capacityDenied;
        if (Number(capacity?.count) >= MAX_COMPONENT_ACTIVE_PER_SITE) return error("COMPONENT_LIBRARY_LIMIT", 409, "A visszaállításhoz először szabadíts fel egy aktív komponenshelyet (100 aktív komponens).");
        return conflict();
      }
      return ok({ id, name: current.name, revision, updatedAt, archivedAt: null, snapshot, ...historyAvailability(historyState) });
    }
    if (action === "archive") {
      try{if(JSON.parse(current.componentJson)?.version===2&&!await authoredHistoryReady(env))return historyUnavailable();}catch{return unavailable();}
      const result = await env.DB.batch([
        env.DB.prepare(`UPDATE editor_components SET archived_at=?,updated_at=?,revision=? WHERE id=? AND site_id=? AND archived_at IS NULL AND revision=? AND ${fence.sql}${historyGuard}`)
          .bind(updatedAt, updatedAt, revision, id, siteId, expectedRevision, ...fence.args),
        auditAfterChange(env, grant.user.id, "archive", id, siteId, revision)
      ]);
      const acknowledged=await acknowledgeComponentChange(env,siteId,id,fence,historyState,Number(result[0]?.meta?.changes||0),{revision,name:current.name,componentJson:current.componentJson,updatedAt,archivedAt:updatedAt});
      if(acknowledged instanceof Response)return acknowledged;
      if(!acknowledged)return (await fence.denial()) ?? (await historyFenceFailure(env,historyState)) ?? conflict();
      return ok({ id, name: current.name, revision, updatedAt, archivedAt: updatedAt });
    }
    let snapshot: LibrarySnapshot | Response;
    if (action === "rename") {
      if (!isName(body.name)) return error("INVALID_COMPONENT_NAME", 400);
      const stored = storedSnapshot(current, siteId);
      if (stored instanceof Response) return stored;
      snapshot = normalizedSnapshot({ ...stored, name: body.name.trim() }, siteId);
    } else snapshot = normalizedSnapshot(body.snapshot, siteId);
    if (snapshot instanceof Response) return snapshot;
    if((snapshot.version===2||JSON.parse(current.componentJson)?.version===2)&&!await authoredHistoryReady(env))return historyUnavailable();
    if (action === "update") {
      const dependencyError = await verifyDependencies(request, env, siteId, snapshot);
      if (dependencyError) return dependencyError;
    }
    const result = await env.DB.batch([
      env.DB.prepare(`UPDATE editor_components SET name=?,component_json=?,updated_at=?,revision=? WHERE id=? AND site_id=? AND archived_at IS NULL AND revision=? AND ${fence.sql}${historyGuard}`)
        .bind(snapshot.name, JSON.stringify(snapshot), updatedAt, revision, id, siteId, expectedRevision, ...fence.args),
      auditAfterChange(env, grant.user.id, action, id, siteId, revision)
    ]);
    const acknowledged=await acknowledgeComponentChange(env,siteId,id,fence,historyState,Number(result[0]?.meta?.changes||0),{revision,name:snapshot.name,componentJson:JSON.stringify(snapshot),updatedAt,archivedAt:null});
    if(acknowledged instanceof Response)return acknowledged;
    if(!acknowledged)return (await fence.denial()) ?? (await historyFenceFailure(env,historyState)) ?? conflict();
    return ok({ id, name: snapshot.name, revision, updatedAt, archivedAt: null, snapshot, ...historyAvailability(historyState) });
  } catch (cause) {
    if(String(cause).includes('COMPONENT_HISTORY_LIMIT'))return historyLimit();
    if(String(cause).includes('COMPONENT_HISTORY_INVALID')||String(cause).includes('COMPONENT_HISTORY_IMMUTABLE'))return historyUnavailable();
    // Missing schema, interrupted migration, malformed legacy data and transient D1 errors fail closed.
    return unavailable();
  }
}
