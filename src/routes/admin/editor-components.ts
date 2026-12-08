import { error, ok } from "../../core/response";
import { requireSiteGrant } from "../../core/auth/site-access";
import { editorLibrarySessionFence, type EditorLibrarySessionFence } from "../../core/auth/editor-library-session-fence";
import { hasAbsoluteMediaLibraryUrl, validatePublicationAssets } from "../../core/editor-publication";
import { mediaUrlOrigins } from "./media";
import { validateLibrarySnapshot } from "../../../public/editor-v2/core/component-instances.js";
import type { Env } from "../../types/env";

export const MAX_COMPONENT_SNAPSHOT_BYTES = 160_000;
const MAX_COMPONENT_REQUEST_BYTES = 164_000;
const MAX_COMPONENT_ACTIVE_PER_SITE = 100;
const MAX_COMPONENT_TOTAL_PER_SITE = 200;
const MAX_COMPONENT_REVISION = 2_147_483_647;
const COMPONENT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const FORM_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const hasOnlyKeys = (value: Record<string, unknown>, allowed: readonly string[]) => Object.keys(value).every(key => allowed.includes(key));
const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === "object" && !Array.isArray(value));
const isName = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0 && value.trim().length <= 160 && !/[\u0000-\u001f\u007f<>]/.test(value);
const unavailable = () => error("COMPONENT_LIBRARY_UNAVAILABLE", 503, "A webhely komponenskönyvtára most nem érhető el.");
const conflict = () => error("COMPONENT_REVISION_CONFLICT", 409, "A komponens időközben megváltozott. Töltsd be újra a könyvtárat.");
const notFound = () => error("COMPONENT_NOT_FOUND", 404, "A komponens nem található ezen a webhelyen.");
const invalidSnapshot = () => error("INVALID_COMPONENT_SNAPSHOT", 400, "A komponens nem támogatott vagy érvénytelen szerkesztői adatot tartalmaz.");
const invalidDependency = () => error("COMPONENT_DEPENDENCY_UNAVAILABLE", 409, "A komponens egyik média- vagy űrlapfüggősége nem érhető el ezen a webhelyen.");

type ComponentMetadata = { id: string; name: string; revision: number; updatedAt: string; archivedAt: string | null };
type ComponentRow = ComponentMetadata & { componentJson: string };
type LibrarySnapshot = ReturnType<typeof validateLibrarySnapshot>;

/** A partially applied manual migration must never turn legacy global rows into a site library. */
async function componentSchemaReady(env: Env): Promise<boolean> {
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
const auditAfterChange = (env: Env, userId: string, action: string, id: string, siteId: string, revision: number) => env.DB.prepare(`INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json)
  SELECT ?,?,?,?,?,? WHERE changes()=1`).bind(crypto.randomUUID(), userId, `editor-component.${action}`, "editor-component", id, JSON.stringify({ siteId, revision }));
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
function normalizedSnapshot(value: unknown, siteId: string): LibrarySnapshot | Response {
  try {
    if (snapshotBytes(value) > MAX_COMPONENT_SNAPSHOT_BYTES) return error("COMPONENT_SNAPSHOT_TOO_LARGE", 413);
    const snapshot = validateLibrarySnapshot(value, siteId);
    if (!isName(snapshot.name)) return invalidSnapshot();
    if (snapshotBytes(snapshot) > MAX_COMPONENT_SNAPSHOT_BYTES) return error("COMPONENT_SNAPSHOT_TOO_LARGE", 413);
    return snapshot;
  } catch { return invalidSnapshot(); }
}
function storedSnapshot(row: ComponentRow, siteId: string, archived = false): LibrarySnapshot | Response {
  if (!validMetadata(row, archived)) return unavailable();
  try {
    if (new TextEncoder().encode(row.componentJson).byteLength > MAX_COMPONENT_SNAPSHOT_BYTES) return unavailable();
    const snapshot = normalizedSnapshot(JSON.parse(row.componentJson), siteId);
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
const componentRow = (env: Env, siteId: string, id: string, fence: EditorLibrarySessionFence, archived = false) => env.DB.prepare(`SELECT id,name,revision,updated_at AS updatedAt,archived_at AS archivedAt,component_json AS componentJson
  FROM editor_components WHERE site_id=? AND id=? AND archived_at IS ${archived ? "NOT NULL" : "NULL"} AND ${fence.sql} LIMIT 1`).bind(siteId, id, ...fence.args).first<ComponentRow>();

/** Site grant and expected context are independent: client IDs only constrain a trusted server grant. */
export async function adminEditorComponentsRoute(request: Request, env: Env, siteId: string): Promise<Response> {
  if (request.method !== "GET" && request.method !== "POST") return error("METHOD_NOT_ALLOWED", 405);
  try {
    const grant = await requireSiteGrant(request, env, siteId, "editor");
    if (grant instanceof Response) return grant;
    const fence = await editorLibrarySessionFence(request, env, siteId, grant.user.id);
    if (fence instanceof Response) return fence;
    const url = new URL(request.url);
    if (request.method === "GET") {
      if (request.headers.get("Sec-Fetch-Site") === "cross-site" || request.headers.get("Origin") && request.headers.get("Origin") !== url.origin) return error("INVALID_ORIGIN", 403);
      const queryKeys = [...url.searchParams.keys()];
      if (queryKeys.some(key => !["id", "expectedOwnerId", "expectedSiteId", "archived"].includes(key)) || new Set(queryKeys).size !== queryKeys.length) return error("INVALID_COMPONENT_QUERY", 400);
      const contextError = expectedContext(url.searchParams.get("expectedOwnerId"), url.searchParams.get("expectedSiteId"), grant.user.id, siteId);
      if (contextError) return contextError;
      if (!await componentSchemaReady(env)) return unavailable();
      const archiveQuery = url.searchParams.get("archived");
      if (archiveQuery !== null && archiveQuery !== "1") return error("INVALID_COMPONENT_QUERY", 400);
      const archived = archiveQuery === "1";
      const id = url.searchParams.get("id");
      if (id !== null) {
        if (!COMPONENT_ID.test(id)) return error("INVALID_COMPONENT_ID", 400);
        const row = await componentRow(env, siteId, id, fence, archived);
        const denied = await fence.denial(); if (denied) return denied;
        if (!row) return notFound();
        const snapshot = storedSnapshot(row, siteId, archived);
        return snapshot instanceof Response ? snapshot : ok({ ...metadata(row), snapshot });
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
    if (action === "create") {
      if (!hasOnlyKeys(body, [...context, "snapshot"])) return error("INVALID_COMPONENT_ACTION", 400);
      const snapshot = normalizedSnapshot(body.snapshot, siteId);
      if (snapshot instanceof Response) return snapshot;
      const dependencyError = await verifyDependencies(request, env, siteId, snapshot);
      if (dependencyError) return dependencyError;
      const id = crypto.randomUUID();
      const name = snapshot.name;
      const updatedAt = new Date().toISOString();
      const result = await env.DB.batch([
        env.DB.prepare(`INSERT INTO editor_components(id,name,component_json,created_by,updated_at,site_id,revision)
          SELECT ?,?,?,?,?,?,1 WHERE ${fence.sql} AND (SELECT COUNT(*) FROM editor_components WHERE site_id=? AND archived_at IS NULL)<?
          AND (SELECT COUNT(*) FROM editor_components WHERE site_id=?)<?`).bind(id, name, JSON.stringify(snapshot), grant.user.id, updatedAt, siteId, ...fence.args, siteId, MAX_COMPONENT_ACTIVE_PER_SITE, siteId, MAX_COMPONENT_TOTAL_PER_SITE),
        auditAfterChange(env, grant.user.id, "create", id, siteId, 1)
      ]);
      if (Number(result[0]?.meta?.changes || 0) !== 1) {
        const denied = await fence.denial(); if (denied) return denied;
        return error("COMPONENT_LIBRARY_LIMIT", 409, "A webhely komponenskönyvtára elérte a méretkorlátot (100 aktív, 200 összesen).");
      }
      return ok({ id, name, revision: 1, updatedAt, archivedAt: null, snapshot });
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
      const dependencyError = await verifyDependencies(request, env, siteId, snapshot);
      if (dependencyError) return dependencyError;
      const result = await env.DB.batch([
        env.DB.prepare(`UPDATE editor_components SET archived_at=NULL,updated_at=?,revision=? WHERE id=? AND site_id=? AND archived_at IS NOT NULL AND revision=?
          AND ${fence.sql} AND (SELECT COUNT(*) FROM editor_components WHERE site_id=? AND archived_at IS NULL)<?`)
          .bind(updatedAt, revision, id, siteId, expectedRevision, ...fence.args, siteId, MAX_COMPONENT_ACTIVE_PER_SITE),
        auditAfterChange(env, grant.user.id, "restore", id, siteId, revision)
      ]);
      if (Number(result[0]?.meta?.changes || 0) !== 1) {
        const denied = await fence.denial(); if (denied) return denied;
        const latest = await componentRow(env, siteId, id, fence, true);
        const latestDenied = await fence.denial(); if (latestDenied) return latestDenied;
        if (!latest || latest.revision !== expectedRevision) return conflict();
        const capacity = await env.DB.prepare(`SELECT COUNT(*) AS count FROM editor_components WHERE site_id=? AND archived_at IS NULL AND ${fence.sql}`).bind(siteId, ...fence.args).first<{count:number}>();
        const capacityDenied = await fence.denial(); if (capacityDenied) return capacityDenied;
        if (Number(capacity?.count) >= MAX_COMPONENT_ACTIVE_PER_SITE) return error("COMPONENT_LIBRARY_LIMIT", 409, "A visszaállításhoz először szabadíts fel egy aktív komponenshelyet (100 aktív komponens).");
        return conflict();
      }
      return ok({ id, name: current.name, revision, updatedAt, archivedAt: null, snapshot });
    }
    if (action === "archive") {
      const result = await env.DB.batch([
        env.DB.prepare(`UPDATE editor_components SET archived_at=?,updated_at=?,revision=? WHERE id=? AND site_id=? AND archived_at IS NULL AND revision=? AND ${fence.sql}`)
          .bind(updatedAt, updatedAt, revision, id, siteId, expectedRevision, ...fence.args),
        auditAfterChange(env, grant.user.id, "archive", id, siteId, revision)
      ]);
      if (Number(result[0]?.meta?.changes || 0) !== 1) return (await fence.denial()) ?? conflict();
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
    if (action === "update") {
      const dependencyError = await verifyDependencies(request, env, siteId, snapshot);
      if (dependencyError) return dependencyError;
    }
    const result = await env.DB.batch([
      env.DB.prepare(`UPDATE editor_components SET name=?,component_json=?,updated_at=?,revision=? WHERE id=? AND site_id=? AND archived_at IS NULL AND revision=? AND ${fence.sql}`)
        .bind(snapshot.name, JSON.stringify(snapshot), updatedAt, revision, id, siteId, expectedRevision, ...fence.args),
      auditAfterChange(env, grant.user.id, action, id, siteId, revision)
    ]);
    if (Number(result[0]?.meta?.changes || 0) !== 1) return (await fence.denial()) ?? conflict();
    return ok({ id, name: snapshot.name, revision, updatedAt, archivedAt: null, snapshot });
  } catch {
    // Missing schema, interrupted migration, malformed legacy data and transient D1 errors fail closed.
    return unavailable();
  }
}
