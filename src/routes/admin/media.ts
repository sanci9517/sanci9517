import {readableAuthoredBreakpointContext,authoredVisibleScopes,authoredStyleAssetVisible,hasAuthoredBreakpointData} from '../../core/authored-breakpoint-security.ts';
import type {CompiledAuthoredBreakpoints} from '../../../public/editor-v2/core/authored-breakpoint-registry.js';
import { error, ok } from "../../core/response";
import { getAuthenticatedUser, hasRole, type AuthUser } from "../../core/auth/require-auth";
import { requireSiteGrant } from "../../core/auth/site-access";
import { tenantMutationFence } from "../../core/auth/tenant-mutation-fence";
import { editorLibrarySessionFence, type EditorLibrarySessionFence } from "../../core/auth/editor-library-session-fence";
import { DEFAULT_SITE_ID } from "../../core/site-context";
import type { Env } from "../../types/env";
import { normalizeCardContent } from "../../../public/editor-v2/core/card-content.js";
import { lottieIssue } from "../../../public/editor-v2/core/authored-lottie.js";
import { riveIssue } from "../../../public/editor-v2/core/authored-rive.js";
import { CONTENT_TYPES, IMAGE_MIMES, isAuthoredContent, safeMediaUrl, providerPosterAssetId } from "../../../public/editor-v2/core/authored-content.js";
import { creatorWidgetRenderedImageReference } from "../../../public/editor-v2/core/authored-creator-widgets.js";
import { isLeafType } from "../../../public/editor-v2/core/schema.js";
import { richTextTableGrid, MAX_RICH_TEXT_TABLE_ROWS, MAX_RICH_TEXT_TABLE_COLUMNS, MAX_RICH_TEXT_TABLE_CELLS } from "../../../public/editor-v2/core/richtext-table-grid.js";
import { isStructuredType, normalizeElementContent } from "../../../public/editor-v2/core/element-content.js";
import { prepareRetentionRequest, prepareRetentionCancellation } from "../../core/media-retention-request.js";
import { retentionQueries } from "../../core/media-retention-queries.js";
import { mediaReferenceSql, mediaLibraryReferenceSql, mediaLibraryArchiveGuard } from "../../core/media-reference-sql.js";
import { SCHEDULE_ARTWORK_ARCHIVE_GUARD,SCHEDULE_ARTWORK_ASSET_MATCH,SCHEDULE_ARTWORK_MALFORMED_PRESENT } from "../../core/schedule-artwork.ts";
import { parseLottieVector,LOTTIE_VECTOR_LIMITS } from "../../../public/editor-v2/core/lottie-vector.js";
import { importDotLottieVector, dotLottieUploadMime } from "../../core/dotlottie-vector.ts";
import { isRiveAsset } from "../../../public/editor-v2/core/rive-asset.js";
import { sanitizeSvg } from "../../core/sanitize-svg.ts";

// Keep playable uploads inside the existing low-cost, application-level cap.
// This is not a provider billing ceiling and deliberately excludes large video.
const MAX_MEDIA_BYTES = 4 * 1024 * 1024;
const SITE_MEDIA_LIMIT_BYTES = 5 * 1000 * 1000 * 1000;
const MAX_USAGE_SNAPSHOTS = 100;
const MAX_USAGE_REFERENCES = 100;
const MAX_USAGE_SCAN_ENTRIES = 20_000;
const MAX_PUBLIC_MEDIA_SNAPSHOTS = 100;

type MediaRow = {
  id: string; site_id: string; object_key: string; original_name: string;
  mime_type: string; size_bytes: number; alt_text: string; created_at: string; archived_at: string | null;
  source_url?: string; license?: string; rights_holder?: string;
  caption?: string;
  rights_expires_on?: string; rights_consent_status?: string;
  font_weight?: string; font_style?: string;
  folder_id?: string | null; tag_ids_json?: string; collection_ids_json?: string;
};

const PLAYABLE_MIMES = ["audio/mpeg", "audio/ogg", "audio/wav", "video/webm"] as const;
const PUBLIC_MEDIA_MIMES = [...IMAGE_MIMES, "image/svg+xml", ...PLAYABLE_MIMES, "text/vtt", "font/woff2", "application/json", "application/octet-stream"] as const;
const MEDIA_MIMES = PUBLIC_MEDIA_MIMES; // JSON is typed Lottie; octet-stream is a signature-checked Rive file only.
const MEDIA_ASSET_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fontAssetId=(value:unknown):string|null=>typeof value==='string'?value.match(/^media:([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i)?.[1]?.toLowerCase()||null:null;
const WEBVTT_LANGUAGE = /^(?=.{2,35}$)[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/;
const validWebVttLanguage = (value: unknown): value is string => typeof value === "string" && WEBVTT_LANGUAGE.test(value);
async function normalizedMediaFile(input: Uint8Array, allowArchive: boolean, allowRive = false): Promise<{ bytes: Uint8Array; mime: string; archive?: boolean; rive?: boolean } | null> {
  if (allowArchive && input[0]===0x50 && input[1]===0x4b && input[2]===3 && input[3]===4) {
    try { return {bytes:await importDotLottieVector(input),mime:"application/json",archive:true}; } catch { return null; }
  }
  if(allowRive&&isRiveAsset(input))return {bytes:input,mime:"application/octet-stream",rive:true};
  const prefix = new TextDecoder().decode(input.subarray(0,128));
  if (/^(?:\uFEFF)?\s*(?:<svg\b|<\?xml\b)/i.test(prefix)) {
    const bytes = sanitizeSvg(input);
    return bytes ? { bytes, mime: "image/svg+xml" } : null;
  }
  if (isWebVtt(input)) return { bytes: input, mime: "text/vtt" };
  if(/^\s*\{/.test(prefix)){
    if(input.byteLength>LOTTIE_VECTOR_LIMITS.bytes)return null;
    try{return {bytes:new TextEncoder().encode(JSON.stringify(parseLottieVector(input))),mime:"application/json"}}catch{return null}
  }

  const bytes = input;
  const mime = binaryMediaMime(bytes);
  return mime ? { bytes, mime } : null;
}
function isWebVtt(bytes: Uint8Array): boolean {
  try {
    const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes).replace(/^\uFEFF/, "");
    return /^WEBVTT(?:[ \t][^\r\n]*)?(?:\r?\n|$)/.test(text) && !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(text);
  } catch { return false; }
}
function binaryMediaMime(bytes: Uint8Array): string | null {
  if (bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((v,i) => bytes[i] === v)) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
  if (bytes.length >= 6 && /^GIF8[79]a$/.test(String.fromCharCode(...bytes.subarray(0,6)))) return "image/gif";
  if (bytes.length >= 12 && String.fromCharCode(...bytes.subarray(0,4)) === "RIFF" &&
      String.fromCharCode(...bytes.subarray(8,12)) === "WEBP") return "image/webp";
  if (bytes.length >= 12 && String.fromCharCode(...bytes.subarray(0,4)) === "RIFF" &&
      String.fromCharCode(...bytes.subarray(8,12)) === "WAVE") return "audio/wav";
  if (bytes.length >= 4 && String.fromCharCode(...bytes.subarray(0,4)) === "OggS") return "audio/ogg";
  if (bytes.length >= 3 && String.fromCharCode(...bytes.subarray(0,3)) === "ID3") return "audio/mpeg";
  if (bytes.length >= 4 && bytes[0] === 255 && (bytes[1] & 0xe0) === 0xe0) return "audio/mpeg";
  if (bytes.length >= 4 && [0x1a,0x45,0xdf,0xa3].every((v,i)=>bytes[i]===v)) return "video/webm";
  // WOFF2 begins with a fixed 48-byte header. Check its self-reported length,
  // table count and compressed payload bounds before registering a private
  // font asset; a filename or browser-supplied MIME is never sufficient.
  if (bytes.length >= 48 && String.fromCharCode(...bytes.subarray(0,4)) === "wOF2") {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const length = view.getUint32(8, false);
    const tableCount = view.getUint16(12, false);
    const reserved = view.getUint16(14, false);
    const sfntSize = view.getUint32(16, false);
    const compressedSize = view.getUint32(20, false);
    const metadataOffset = view.getUint32(28, false);
    const metadataLength = view.getUint32(32, false);
    const metadataOriginalLength = view.getUint32(36, false);
    const privateOffset = view.getUint32(40, false);
    const privateLength = view.getUint32(44, false);
    const boundedBlock = (offset: number, blockLength: number) =>
      blockLength === 0 ? offset === 0 : offset >= 48 && offset <= length && blockLength <= length - offset;
    if (length === bytes.length && tableCount > 0 && reserved === 0 && sfntSize > 0 &&
        compressedSize > 0 && compressedSize <= length - 48 &&
        ((metadataLength === 0 && metadataOriginalLength === 0) || (metadataLength > 0 && metadataOriginalLength > 0)) &&
        boundedBlock(metadataOffset, metadataLength) && boundedBlock(privateOffset, privateLength)) return "font/woff2";
  }
  return null;
}

async function boundedBody(request: Request): Promise<Uint8Array | null> {
  if (!request.body) return null;
  const length = request.headers.get("Content-Length");
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > MAX_MEDIA_BYTES)) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.byteLength;
      if (size > MAX_MEDIA_BYTES) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(next.value);
    }
  } finally {
    reader.releaseLock();
  }
  if (!size) return null;
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}

// Stable UUIDv4-shaped asset ID from a site-scoped SHA-256 fingerprint.
// Legacy assets retain their randomly generated IDs. Object keys stay random
// so simultaneous retries never delete or overwrite one another's R2 objects.
async function fingerprintId(siteId: string, bytes: Uint8Array): Promise<string> {
  const prefix = new TextEncoder().encode(siteId);
  const material = new Uint8Array(prefix.length + 1 + bytes.length);
  material.set(prefix);
  material.set(bytes, prefix.length + 1);
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", material));
  hash[6] = (hash[6] & 15) | 64;
  hash[8] = (hash[8] & 63) | 128;
  const hex = Array.from(hash.subarray(0, 16), value => value.toString(16).padStart(2,"0")).join("");
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20,32)].join("-");
}

async function sameStoredImage(env: Env, row: MediaRow, bytes: Uint8Array, mime: string): Promise<boolean> {
  if (row.size_bytes !== bytes.byteLength || row.mime_type !== mime) return false;
  const object = await env.MEDIA.get(row.object_key);
  if (!object) return false;
  const stored = new Uint8Array(await new Response(object.body).arrayBuffer());
  return stored.length === bytes.length && stored.every((byte, index) => byte === bytes[index]);
}

function dto(row: MediaRow) {
  return {
    id: row.id, name: row.original_name, mimeType: row.mime_type,
    sizeBytes: row.size_bytes, altText: row.alt_text, caption: row.caption ?? "", sourceUrl: row.source_url ?? "",
    license: row.license ?? "", rightsHolder: row.rights_holder ?? "",
    rightsExpiresOn: row.rights_expires_on ?? "", rightsConsentStatus: row.rights_consent_status ?? "unknown",
    fontWeight: row.font_weight ?? "400", fontStyle: row.font_style ?? "normal",
    createdAt: row.created_at,
    archivedAt: row.archived_at, folderId: row.folder_id ?? null,
    tagIds: parseIdArray(row.tag_ids_json), collectionIds: parseIdArray(row.collection_ids_json),
    previewUrl: "/api/admin/media?id=" + encodeURIComponent(row.id)
  };
}

function parseIdArray(value: string | undefined): string[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string") : [];
  } catch { return []; }
}

const ORGANIZATION_KINDS = {
  folder: "media_folders",
  tag: "media_tags",
  collection: "media_collections"
} as const;
type OrganizationKind = keyof typeof ORGANIZATION_KINDS;

function organizationName(value: unknown): { name: string; key: string } | null {
  if (typeof value !== "string") return null;
  const name = value.normalize("NFC").trim();
  const length = Array.from(name).length;
  if (!length || length > 80 || /[\x00-\x1f\x7f]/.test(name)) return null;
  return { name, key: name.toLowerCase() };
}

function organizationKind(value: unknown): OrganizationKind | null {
  return value === "folder" || value === "tag" || value === "collection" ? value : null;
}

function mediaIds(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > 50) return null;
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== "string" || !MEDIA_ASSET_ID.test(item)) return null;
    const id = item.toLowerCase();
    if (seen.has(id)) return null;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

async function mediaOrganization(request: Request, env: Env, siteId: string, url: URL,
  writeFence: { sql: string; args: string[] }, membershipDeniedAfterRace: () => Promise<Response | null>): Promise<Response> {
  const flag = url.searchParams.getAll("organization");
  if (flag.length !== 1 || flag[0] !== "1") return error("INVALID_MEDIA_ORGANIZATION", 400);
  if (request.method !== "GET" && (request.headers.get("Origin") !== url.origin || request.headers.get("Sec-Fetch-Site") === "cross-site")) return error("INVALID_ORIGIN", 403);
  try {
    if (request.method === "GET") {
      const [folders, tags, collections] = await Promise.all([
        env.DB.prepare("SELECT f.id,f.name,f.created_at,COUNT(m.id) AS asset_count FROM media_folders f LEFT JOIN media m ON m.site_id=f.site_id AND m.folder_id=f.id WHERE f.site_id=? GROUP BY f.id ORDER BY f.name_key,f.id").bind(siteId).all<{id:string;name:string;created_at:string;asset_count:number}>(),
        env.DB.prepare("SELECT t.id,t.name,t.created_at,COUNT(at.asset_id) AS asset_count FROM media_tags t LEFT JOIN media_asset_tags at ON at.site_id=t.site_id AND at.tag_id=t.id WHERE t.site_id=? GROUP BY t.id ORDER BY t.name_key,t.id").bind(siteId).all<{id:string;name:string;created_at:string;asset_count:number}>(),
        env.DB.prepare("SELECT c.id,c.name,c.created_at,COUNT(ca.asset_id) AS asset_count FROM media_collections c LEFT JOIN media_collection_assets ca ON ca.site_id=c.site_id AND ca.collection_id=c.id WHERE c.site_id=? GROUP BY c.id ORDER BY c.name_key,c.id").bind(siteId).all<{id:string;name:string;created_at:string;asset_count:number}>()
      ]);
      return ok({folders:folders.results,tags:tags.results,collections:collections.results});
    }
    if (request.method === "POST") {
      if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type") || "")) return error("INVALID_MEDIA_ORGANIZATION",415);
      let body: unknown; try { body = await request.json(); } catch { return error("INVALID_JSON",400); }
      if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).length !== 2) return error("INVALID_MEDIA_ORGANIZATION",400);
      const record = body as Record<string,unknown>;
      const kind = organizationKind(record.kind), normalized = organizationName(record.name);
      if (!kind || !normalized) return error("INVALID_MEDIA_ORGANIZATION",400);
      const id = crypto.randomUUID();
      const saved=await env.DB.prepare(`INSERT INTO ${ORGANIZATION_KINDS[kind]}(id,site_id,name,name_key)
        SELECT ?,?,?,? WHERE ${writeFence.sql}`)
        .bind(id,siteId,normalized.name,normalized.key,...writeFence.args).run();
      if(Number(saved.meta?.changes??0)!==1){const denied=await membershipDeniedAfterRace();if(denied)return denied;return error("MEDIA_ORGANIZATION_UNAVAILABLE",503);}
      return Response.json({ok:true,data:{id,kind,name:normalized.name,assetCount:0}},{status:201,headers:{"Cache-Control":"no-store"}});
    }
    if (request.method === "PATCH") {
      if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type") || "")) return error("INVALID_MEDIA_ORGANIZATION",415);
      let body: unknown; try { body = await request.json(); } catch { return error("INVALID_JSON",400); }
      if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).length !== 3) return error("INVALID_MEDIA_ORGANIZATION",400);
      const record = body as Record<string,unknown>;
      const kind = organizationKind(record.kind), normalized = organizationName(record.name);
      if (!kind || typeof record.id !== "string" || !MEDIA_ASSET_ID.test(record.id) || !normalized) return error("INVALID_MEDIA_ORGANIZATION",400);
      const result = await env.DB.prepare(`UPDATE ${ORGANIZATION_KINDS[kind]} SET name=?,name_key=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND site_id=? AND ${writeFence.sql}`)
        .bind(normalized.name,normalized.key,record.id.toLowerCase(),siteId,...writeFence.args).run();
      if (Number(result.meta?.changes ?? 0) !== 1) {const denied=await membershipDeniedAfterRace();if(denied)return denied;return error("MEDIA_ORGANIZATION_NOT_FOUND",404);}
      return ok({id:record.id.toLowerCase(),kind,name:normalized.name});
    }
    if (request.method === "DELETE") {
      const kind = organizationKind(url.searchParams.get("kind")), id = url.searchParams.get("id") || "";
      if (!kind || !MEDIA_ASSET_ID.test(id)) return error("INVALID_MEDIA_ORGANIZATION",400);
      const result = await env.DB.prepare(`DELETE FROM ${ORGANIZATION_KINDS[kind]} WHERE id=? AND site_id=? AND ${writeFence.sql}`).bind(id.toLowerCase(),siteId,...writeFence.args).run();
      // The primary key selects at most one group. D1 can count cascading
      // association removals (or SET NULL on folder members) as changes too.
      // Zero still means no authorized group was removed.
      if (!(Number(result.meta?.changes ?? 0) > 0)) {const denied=await membershipDeniedAfterRace();if(denied)return denied;return error("MEDIA_ORGANIZATION_NOT_FOUND",404);}
      return ok({id:id.toLowerCase(),kind,deleted:true});
    }
    return error("METHOD_NOT_ALLOWED",405);
  } catch (cause) {
    if (String(cause).includes("UNIQUE constraint failed")) return error("MEDIA_ORGANIZATION_DUPLICATE",409);
    return error("MEDIA_ORGANIZATION_UNAVAILABLE",503);
  }
}

function escapeLike(value: string): string { return value.replace(/[\^%_]/g, "^$&"); }

type AssetReferenceScanStatus = { complete: boolean; visited: number };

function visitAssetReference(scan: AssetReferenceScanStatus): boolean {
  if (!scan.complete) return false;
  if (scan.visited >= MAX_USAGE_SCAN_ENTRIES) {
    scan.complete = false;
    return false;
  }
  scan.visited++;
  return true;
}

export async function mediaUrlOrigins(env: Env, siteId: string, requestOrigin: string): Promise<Set<string> | null> {
  try {
    const requestUrl = new URL(requestOrigin);
    if (!/^https?:$/.test(requestUrl.protocol)) return null;
    const origins = new Set<string>([requestUrl.origin]);
    const domains = await env.DB.prepare(
      "SELECT hostname FROM site_domains WHERE site_id=? AND status='verified' AND verified_at IS NOT NULL ORDER BY hostname"
    ).bind(siteId).all<{ hostname: string }>();
    for (const row of domains.results) {
      // site_domains is constrained to lower-case DNS hostnames by its
      // migration. Recheck at this trust boundary before constructing origins.
      if (/^(?=.{1,253}$)[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(row.hostname)) {
        origins.add(`https://${row.hostname}`);
      }
    }
    return origins;
  } catch {
    // Without the tenant-domain allowlist the archive/public checks cannot
    // distinguish an internal absolute URL from a foreign host. Fail closed.
    return null;
  }
}

function publicMediaUrlAssetId(value: unknown, allowedOrigins: ReadonlySet<string>): string | null {
  if (typeof value !== "string") return null;
  try {
    // Use the exact renderer validator so normalization cannot authorize a
    // malformed URL (for example, WHATWG backslash-to-slash normalization).
    const normalized = safeMediaUrl(value);
    let url: URL;
    if (normalized.startsWith("/")) {
      if (normalized.startsWith("//") || normalized.startsWith("/\\")) return null;
      url = new URL(normalized, "https://media-reference.invalid");
    } else {
      url = new URL(normalized);
      if (url.protocol !== "https:" || !allowedOrigins.has(url.origin)) return null;
    }
    const pathname = url.pathname.replace(/\/+$/, "");
    const match = pathname.match(/^\/media\/([^/]+)$/);
    return match && MEDIA_ASSET_ID.test(match[1]) ? match[1].toLowerCase() : null;
  } catch {
    return null;
  }
}

function assetPaths(value: unknown, assetId: string, path = "", depth = 0, scan?: AssetReferenceScanStatus, allowedOrigins: ReadonlySet<string> = new Set()): string[] {
  if (!value || typeof value !== "object") return [];
  if (depth > 16) {
    // A bounded scan is useful only when truncation cannot be mistaken for
    // proof that an asset is unused. Retirement and archive checks consume
    // this status and must fail closed if a nested record could not be read.
    if (scan) scan.complete = false;
    return [];
  }
  if (Array.isArray(value)) {
    const paths: string[] = [];
    for (let index = 0; index < value.length; index++) {
      if (scan && !visitAssetReference(scan)) break;
      paths.push(...assetPaths(value[index], assetId, `${path}[${index}]`, depth + 1, scan, allowedOrigins));
    }
    return paths;
  }
  const record = value as Record<string, unknown>;
  const paths: string[] = [];
  for (const key in record) {
    if (!Object.prototype.hasOwnProperty.call(record, key)) continue;
    if (scan && !visitAssetReference(scan)) break;
    const item = record[key];
    const next = path ? `${path}.${key}` : key;
    if (key === "fontFamily" && fontAssetId(item) === assetId) paths.push(next);
    if ((key === "assetId" || key === "backgroundAssetId" || key === "imageAssetId" || key === "posterAssetId" || key === "iconAssetId" || key === "tabletAssetId" || key === "mobileAssetId" || key === "captionsAssetId") && typeof item === "string" && MEDIA_ASSET_ID.test(item) && item.toLowerCase() === assetId) paths.push(next);
    else if ((key === "src" || key === "poster" || key === "imageSrc") && publicMediaUrlAssetId(item, allowedOrigins) === assetId) paths.push(next);
    else if (item && typeof item === "object") paths.push(...assetPaths(item, assetId, next, depth + 1, scan, allowedOrigins));
  }
  return paths;
}

function legacyPageModel(value: Record<string, unknown>, pageId: string, scan: AssetReferenceScanStatus): { rootId: string; nodes: Record<string, any> } | null {
  if (value.type !== "sanci-document" || !Array.isArray(value.pages) || !value.pages.length) return null;
  const pages = value.pages as unknown[];
  let requested: unknown = null;
  for (const page of pages) {
    if (!visitAssetReference(scan)) return null;
    if (page && typeof page === "object" && (page as Record<string, unknown>).id === pageId) { requested = page; break; }
  }
  const legacyPage = (requested || pages[0]) as Record<string, unknown> | null;
  if (!legacyPage || typeof legacyPage !== "object") { scan.complete = false; return null; }
  const sourceRoot = legacyPage.root && typeof legacyPage.root === "object" ? legacyPage.root as Record<string, unknown> : {};
  const rootId = `root-${pageId}`;
  const nodes: Record<string, any> = Object.create(null);
  const root = { id: rootId, type: "root", name: sourceRoot.name || "Oldal gyökér", parentId: null, children: [] as string[], metadata: {}, props: {}, style: {}, responsive: { desktop: {}, tablet: {}, mobile: {} }, visibility: { desktop: true, tablet: true, mobile: true } };
  nodes[rootId] = root;
  const stack: { source: Record<string, unknown>; nodeId: string; depth: number; nextChild: number }[] = [
    { source: sourceRoot, nodeId: rootId, depth: 0, nextChild: 0 }
  ];
  let generatedId = 0;
  while (stack.length) {
    const parent = stack[stack.length - 1];
    const nested = Array.isArray(parent.source.children) ? parent.source.children : [];
    if (parent.nextChild >= nested.length) { stack.pop(); continue; }
    const child = nested[parent.nextChild++];
    const depth = parent.depth + 1;
    if (depth > 16 || !visitAssetReference(scan)) { scan.complete = false; break; }
    const source = child && typeof child === "object" ? child as Record<string, unknown> : {};
    const sourceId = typeof source.id === "string" && source.id ? source.id : `legacy-${++generatedId}`;
    // The canonical legacy adapter flattens into an ordinary object. Refuse
    // ambiguous/prototype-sensitive IDs rather than scanning a different tree.
    if (sourceId === rootId || sourceId === "__proto__" || sourceId === "constructor" || sourceId === "prototype" || Object.prototype.hasOwnProperty.call(nodes, sourceId)) {
      scan.complete = false;
      break;
    }
    const content = source.content && typeof source.content === "object" ? source.content as Record<string, unknown> : {};
    const node = {
      id: sourceId,
      type: typeof source.type === "string" && source.type ? source.type : "custom",
      name: typeof source.name === "string" && source.name ? source.name : typeof content.text === "string" && content.text ? content.text : typeof source.type === "string" && source.type ? source.type : "Elem",
      parentId: parent.nodeId,
      children: [] as string[],
      metadata: source.metadata && typeof source.metadata === "object" ? source.metadata : {},
      props: source.props && typeof source.props === "object" ? source.props : content,
      style: source.style && typeof source.style === "object" ? source.style : {},
      responsive: source.responsive && typeof source.responsive === "object" ? source.responsive : { desktop: {}, tablet: {}, mobile: {} },
      visibility: source.visibility && typeof source.visibility === "object" ? source.visibility : { desktop: source.visibility !== false, tablet: source.visibility !== false, mobile: source.visibility !== false }
    };
    nodes[sourceId] = node;
    nodes[parent.nodeId].children.push(sourceId);
    stack.push({ source, nodeId: sourceId, depth, nextChild: 0 });
  }
  return scan.complete ? { rootId, nodes } : null;
}

function documentAssetReferences(json: string, pageId: string, assetId: string, publicOnly = false, mime = "", scan?: AssetReferenceScanStatus, allowedOrigins: ReadonlySet<string> = new Set(),registry?:CompiledAuthoredBreakpoints): { nodeId: string; nodeName: string; path: string }[] {
  const scanStatus = scan || { complete: true, visited: 0 };
  const parsed = JSON.parse(json) as Record<string, unknown>;
  if(publicOnly&&hasAuthoredBreakpointData(parsed,pageId)&&!registry)return [];
  const model = parsed as { pages?: Record<string, { rootId?: string; nodes?: Record<string, { name?: string; type?: string; metadata?: {cardContentVersion?: number;contentVersion?: number;editorContentVersion?: number;rootStyleVersion?: number;editorRootVersion?: number}; props?: unknown; style?: unknown; responsive?: unknown; visibility?: unknown; children?: string[] }> }> };
  const legacy = legacyPageModel(parsed, pageId, scanStatus);
  const page = legacy || model?.pages?.[pageId];
  if (!page) { scanStatus.complete = false; if (scan) scan.complete = false; return []; }
  const nodes = page?.nodes;
  if (!nodes || typeof nodes !== "object") return [];
  const visibleAt = publicOnly&&registry?authoredVisibleScopes(page,registry):new Map<string, Set<string>>();
  if (publicOnly&&!registry) {
    // The public renderer rejects a document without its root. A media URL
    // must never grant access from a detached node in that invalid snapshot.
    if (!page?.rootId || !nodes[page.rootId]) return [];
    for (const device of ["desktop", "tablet", "mobile"]) {
      const visited = new Set<string>();
      const pending = [page.rootId];
      while (pending.length) {
        if (!visitAssetReference(scanStatus)) break;
        const id = pending.pop()!;
        const node = nodes[id];
        if (visited.has(id) || !node || node.visibility === false ||
            node.visibility && typeof node.visibility === "object" && (node.visibility as Record<string, unknown>)[device] === false) continue;
        visited.add(id);
        if (!visibleAt.has(id)) visibleAt.set(id, new Set());
        visibleAt.get(id)!.add(device);
        // Some saved/legacy snapshots contain children under leaf nodes even
        // though the public renderer discards their HTML. Such descendants
        // must not grant public access to otherwise private media.
        const dropsChildren = isLeafType(node.type || "") || node.type === "schedule" ||
          node.metadata?.contentVersion === 1 && CONTENT_TYPES.includes(node.type || "") && node.type !== "spacer" ||
          isStructuredType(node.type || "") && Boolean((node.props as Record<string, unknown> | undefined)?.contentModel);
        if (node.type === "card" && node.metadata?.cardContentVersion === 1) {
          try { normalizeCardContent((node.props as Record<string, unknown> | undefined)?.cardContent); }
          catch { continue; } // A malformed Card renders only its fallback, without children.
        }
        if (!dropsChildren) for (const child of Array.isArray(node.children) ? node.children : []) {
          if (typeof child !== "string") continue;
          if (!visitAssetReference(scanStatus)) break;
          pending.push(child);
        }
      }
    }
  }
  const references: { nodeId: string; nodeName: string; path: string }[] = [];
  for (const nodeId in nodes) {
    if (!Object.prototype.hasOwnProperty.call(nodes, nodeId)) continue;
    if (!visitAssetReference(scanStatus)) break;
    const node = nodes[nodeId];
    const visibleDevices = visibleAt.get(nodeId);
    if (publicOnly && !visibleDevices?.size) continue;
    if (!node || typeof node !== "object") continue;
    const visibility = node.visibility;
    if (publicOnly && !registry && (visibility === false || visibility && typeof visibility === "object" && ["desktop", "tablet", "mobile"].every(device => (visibility as Record<string, unknown>)[device] === false))) continue;
    const nodeName = typeof node.name === "string" && node.name.trim() ? node.name : node.type || nodeId;
    const props = node.props as Record<string, unknown> | undefined;
    const rendererAssetId = (value: unknown) => typeof value === "string" && MEDIA_ASSET_ID.test(value);
    const compatible = (kind: "image" | "video" | "audio" | "captions") => !mime || (
      kind === "image" ? (IMAGE_MIMES as readonly string[]).includes(mime) :
      kind === "video" ? mime === "video/webm" : kind === "captions" ? mime === "text/vtt" : (PLAYABLE_MIMES as readonly string[]).includes(mime) && mime !== "video/webm"
    );
    const validCardImage = () => {
      try { return normalizeCardContent(props?.cardContent).imageAssetId?.toLowerCase() === assetId; }
      catch { return false; }
    };
    const validCardImageUrl = () => {
      try {
        const card = normalizeCardContent(props?.cardContent);
        return !rendererAssetId(card.imageAssetId) && publicMediaUrlAssetId(card.imageSrc, allowedOrigins) === assetId;
      } catch { return false; }
    };
    const validPlayableSource = () => {
      try { return (typeof props?.assetId === "string" && MEDIA_ASSET_ID.test(props.assetId)) || (typeof props?.src === "string" && Boolean(safeMediaUrl(props.src))); }
      catch { return false; }
    };
    const authoredRepeaterImageSource = (path: string): boolean => {
      const match = path.match(/^props\.items\[(\d+)\]\.src$/);
      if (!match || Number(match[1]) >= 40 || !["gallery", "carousel", "accordion", "dropdown"].includes(node.type || "") || node.metadata?.contentVersion !== 1) return false;
      const items = Array.isArray(props?.items) ? props.items as Record<string, unknown>[] : [];
      return !rendererAssetId(items[Number(match[1])]?.assetId);
    };
    const structuredGallerySource = (path: string): boolean => {
      const match = path.match(/^props\.contentModel\.items\[(\d+)\]\.src$/);
      if (!match || Number(match[1]) >= 40 || !["gallery", "carousel"].includes(node.type || "")) return false;
      try {
        const content = normalizeElementContent(node.type || "", props?.contentModel) as { items?: { src?: string }[] };
        return publicMediaUrlAssetId(content.items?.[Number(match[1])]?.src, allowedOrigins) === assetId;
      } catch { return false; }
    };
    const renderedBackground = (path: string): boolean => {
      if(registry)return authoredStyleAssetVisible(node,visibleDevices||new Set(),path,assetId,"image",registry);
      if (!/^(?:style|responsive\.(?:desktop|tablet|mobile))\.backgroundAssetId$/.test(path)) return false;
      if (nodeId === page.rootId && node.metadata?.rootStyleVersion !== 1 && node.metadata?.editorRootVersion !== 1) return false;
      const style = node.style as Record<string, unknown> | undefined;
      const responsive = node.responsive as Record<string, Record<string, unknown>> | undefined;
      return [...(visibleDevices || [])].some(device => {
        const order = device === "mobile" ? ["mobile", "tablet", "desktop"] : device === "tablet" ? ["tablet", "desktop"] : ["desktop"];
        let effective = style?.backgroundAssetId;
        for (const viewport of order.reverse()) {
          const override = responsive?.[viewport]?.backgroundAssetId;
          if (override !== undefined && override !== null && override !== "") effective = override;
        }
        return typeof effective === "string" && effective.toLowerCase() === assetId;
      });
    };
    // Match the native public Rich Text renderer, not arbitrary nested
    // props that happen to have a styles.fontFamily property. Legacy list
    // and recoverable unmerged table shapes remain supported.
    const richTextFontPaths = (): Set<string> => {
      const paths = new Set<string>();
      const doc = props?.richText as any;
      if (node.type !== "richtext" || node.metadata?.contentVersion === 1 ||
          doc?.type !== "richtext-document" || doc.schemaVersion !== 1 || !Array.isArray(doc.blocks)) return paths;
      let tableSlots = 0;
      const runs = (items: unknown, path: string) => {
        if (!Array.isArray(items)) return;
        for (let i = 0; i < items.length; i++) {
          const run = items[i];
          if (fontAssetId(run?.styles?.fontFamily) === assetId) paths.add(`${path}[${i}].styles.fontFamily`);
        }
      };
      for (let i = 0; i < doc.blocks.length; i++) {
        const block = doc.blocks[i];
        if (!block || typeof block !== "object" || Array.isArray(block)) continue;
        const path = `props.richText.blocks[${i}]`;
        if (block.type === "table") {
          const rows = block.rows;
          let slots: number;
          try { const { width, height } = richTextTableGrid(rows); slots = width * height; }
          catch {
            if (!Array.isArray(rows) || !rows.length || rows.length > MAX_RICH_TEXT_TABLE_ROWS) continue;
            let width = 0, invalid = false;
            for (const row of rows) {
              const cells = Array.isArray(row?.cells) ? row.cells : [];
              if (cells.length > MAX_RICH_TEXT_TABLE_COLUMNS || cells.some((cell: any) => cell && typeof cell === "object" && (Object.hasOwn(cell, "rowSpan") || Object.hasOwn(cell, "colSpan")))) { invalid = true; break; }
              width = Math.max(width, cells.length);
            }
            if (!width || invalid) continue;
            slots = width * rows.length;
          }
          tableSlots += slots;
          if (tableSlots > MAX_RICH_TEXT_TABLE_CELLS) continue;
          for (let r = 0; r < rows.length; r++) {
            const cells = Array.isArray(rows[r]?.cells) ? rows[r].cells : [];
            for (let c = 0; c < cells.length; c++) runs(cells[c]?.children, `${path}.rows[${r}].cells[${c}].children`);
          }
        } else if (block.type === "bulleted-list" || block.type === "numbered-list") {
          if (!Array.isArray(block.items)) continue;
          for (let j = 0; j < block.items.length; j++) {
            const item = block.items[j];
            if (Array.isArray(item)) runs(item, `${path}.items[${j}]`);
            else runs(item?.children, `${path}.items[${j}].children`);
          }
        } else runs(block.children, `${path}.children`);
      }
      return paths;
    };
    let renderedRichTextFontPaths: Set<string> | undefined;
    const renderedFont = (path: string): boolean => {
      if (!mime || mime !== "font/woff2") return false;
      if (nodeId === page.rootId && node.metadata?.rootStyleVersion !== 1 && node.metadata?.editorRootVersion !== 1) return false;
      if(registry&&authoredStyleAssetVisible(node,visibleDevices||new Set(),path,assetId,"font/woff2",registry))return true;
      if (!registry && /^(?:style|responsive\.(?:desktop|tablet|mobile))\.fontFamily$/.test(path)) {
        const style = node.style as Record<string, unknown> | undefined;
        const responsive = node.responsive as Record<string, Record<string, unknown>> | undefined;
        return [...(visibleDevices || [])].some(device => {
          let effective = style?.fontFamily;
          // The Inspector stores desktop typography in responsive.desktop.
          // Mirror the renderer's desktop -> tablet -> mobile cascade; otherwise
          // a valid saved font is denied after Publish (or an overridden base leaks).
          for (const viewport of device === "mobile" ? ["desktop", "tablet", "mobile"] : device === "tablet" ? ["desktop", "tablet"] : ["desktop"]) {
            const override = responsive?.[viewport]?.fontFamily;
            if (override !== undefined && override !== null && override !== "") effective = override;
          }
          return fontAssetId(effective) === assetId;
        });
      }
      return (renderedRichTextFontPaths ??= richTextFontPaths()).has(path);
    };
    const renderedReference = (path: string): boolean => {
      if (!publicOnly) return true;
      if (mime === "application/json") return nodeId !== page.rootId && path === "props.assetId" && node.type === "lottie" && node.metadata?.contentVersion === 1 && !lottieIssue("lottie", props);
      if (mime === "application/octet-stream") return nodeId !== page.rootId && path === "props.assetId" && node.type === "rive" && node.metadata?.contentVersion === 1 && !riveIssue("rive", props);
      if (nodeId === page.rootId) return renderedBackground(path) && compatible("image") || renderedFont(path);
      // Legacy media renderers resolve the same shared asset IDs without a
      // contentVersion marker. Public delivery must match that rendered path,
      // while the node type and stored MIME still constrain the media role.
      const responsiveCandidate = path.match(/^props\.responsiveAssets\[(\d+)\]\.assetId$/);
      const responsiveCandidateIndex = responsiveCandidate ? Number(responsiveCandidate[1]) : -1;
      const responsiveCandidateRow = responsiveCandidateIndex >= 0 && responsiveCandidateIndex < 8 ? (props?.responsiveAssets as Record<string, unknown>[] | undefined)?.[responsiveCandidateIndex] : undefined;
      const validResponsiveCandidate = responsiveCandidateRow && Number.isInteger(responsiveCandidateRow.width) && (responsiveCandidateRow.width as number) >= 320 && (responsiveCandidateRow.width as number) <= 7680 && rendererAssetId(responsiveCandidateRow.assetId);
      const nestedResponsiveCandidate = path.match(/^props\.items\[(\d+)\]\.responsiveAssets\[(\d+)\]\.assetId$/);
      const nestedItemIndex = nestedResponsiveCandidate ? Number(nestedResponsiveCandidate[1]) : -1;
      const nestedCandidateIndex = nestedResponsiveCandidate ? Number(nestedResponsiveCandidate[2]) : -1;
      const nestedItem = nestedItemIndex >= 0 && nestedItemIndex < 40 ? (props?.items as Record<string, unknown>[] | undefined)?.[nestedItemIndex] : undefined;
      const nestedCandidate = nestedCandidateIndex >= 0 && nestedCandidateIndex < 8 ? (nestedItem?.responsiveAssets as Record<string, unknown>[] | undefined)?.[nestedCandidateIndex] : undefined;
      const nestedCandidateId = typeof nestedCandidate?.assetId === "string" && rendererAssetId(nestedCandidate.assetId) ? nestedCandidate.assetId : null;
      const nestedBaseAssetId = typeof nestedItem?.assetId === "string" && rendererAssetId(nestedItem.assetId) ? nestedItem.assetId : null;
      const validNestedResponsiveCandidate = nestedCandidate && Number.isInteger(nestedCandidate.width) && (nestedCandidate.width as number) >= 320 && (nestedCandidate.width as number) <= 7680 && nestedCandidateId !== null && (!nestedBaseAssetId || nestedCandidateId.toLowerCase() !== nestedBaseAssetId.toLowerCase());
      return (path === "props.assetId" || path === "props.tabletAssetId" || path === "props.mobileAssetId" || (Boolean(responsiveCandidate) && Boolean(validResponsiveCandidate))) && node.type === "image" && (node.metadata?.contentVersion === 1 || node.metadata?.contentVersion === undefined) && compatible("image") ||
        path === "props.assetId" && node.type === "video" && compatible("video") ||
        path === "props.assetId" && node.type === "audio" && compatible("audio") ||
        path === "props.src" && (node.metadata?.contentVersion === 1 || node.metadata?.contentVersion === undefined) && node.type === "image" && !rendererAssetId(props?.assetId) && compatible("image") ||
        path === "props.src" && (node.metadata?.contentVersion === 1 || node.metadata?.contentVersion === undefined) && node.type === "video" && !rendererAssetId(props?.assetId) && compatible("video") ||
        path === "props.src" && (node.metadata?.contentVersion === 1 || node.metadata?.contentVersion === undefined) && node.type === "audio" && !rendererAssetId(props?.assetId) && compatible("audio") ||
        path === "props.poster" && (node.metadata?.contentVersion === 1 || node.metadata?.contentVersion === undefined) && node.type === "video" && !rendererAssetId(props?.posterAssetId) && validPlayableSource() && compatible("image") ||
        path === "props.captionsAssetId" && ["video", "audio"].includes(node.type || "") && validPlayableSource() && validWebVttLanguage(props?.captionsLanguage) && compatible("captions") ||
        path === "props.cardContent.imageAssetId" && node.type === "card" && node.metadata?.cardContentVersion === 1 && validCardImage() && compatible("image") ||
        path === "props.cardContent.imageSrc" && node.type === "card" && node.metadata?.cardContentVersion === 1 && validCardImageUrl() && compatible("image") ||
        path === "props.posterAssetId" && node.type === "video" && validPlayableSource() && compatible("image") ||
        path === "props.iconAssetId" && node.type === "icon" && compatible("image") && mime === "image/svg+xml" ||
        path === "props.posterAssetId" && node.metadata?.contentVersion === 1 && providerPosterAssetId(node.type, props) === assetId && compatible("image") ||
        /^props\.items\[\d+\]\.assetId$/.test(path) && Number(path.match(/\[(\d+)\]/)?.[1]) < 40 && ["gallery", "carousel", "accordion", "dropdown"].includes(node.type || "") && node.metadata?.contentVersion === 1 && compatible("image") ||
        Boolean(nestedResponsiveCandidate) && nestedItemIndex < 40 && ["gallery", "carousel"].includes(node.type || "") && node.metadata?.contentVersion === 1 && Boolean(validNestedResponsiveCandidate) && compatible("image") ||
        /^props\.items\[\d+\]\.(?:tabletAssetId|mobileAssetId)$/.test(path) && Number(path.match(/\[(\d+)\]/)?.[1]) < 40 && ["gallery", "carousel"].includes(node.type || "") && node.metadata?.contentVersion === 1 && rendererAssetId((props?.items as Record<string, unknown>[] | undefined)?.[Number(path.match(/\[(\d+)\]/)?.[1])]?.assetId) && compatible("image") ||
        node.metadata?.contentVersion === 1 && creatorWidgetRenderedImageReference(node.type, props, path, assetId) && compatible("image") ||
        authoredRepeaterImageSource(path) && compatible("image") ||
        structuredGallerySource(path) && compatible("image") ||
        renderedBackground(path) && compatible("image") ||
        renderedFont(path);
    };
    for (const field of ["props", "style", "responsive"] as const) {
      const paths = assetPaths(node[field], assetId, field, 0, scanStatus, allowedOrigins);
      for (const path of paths) if (renderedReference(path)) references.push({ nodeId, nodeName, path });
      if (!scanStatus.complete) break;
    }
    if (!scanStatus.complete) break;
  }
  if (scan) scan.complete = scanStatus.complete;
  return references;
}

type PageUsageReference = { pageId: string; pageTitle: string; slug: string; archived: boolean; source: "draft" | "published" | "revision"; version?: number; nodeId: string; nodeName: string; path: string };
type LibraryUsageReference = { source: "template" | "component" | "component-revision"; libraryId: string; libraryName: string; version: number; archived: boolean; candidate: true } | { source: "protected-library"; candidate: true };
type LibraryUsageRow = { id: string; name: string; revision: number; archived_at: string | null; valid: number };

/** Read metadata only, never return any library snapshot bytes. Candidate
 * matching deliberately mirrors the atomic archive/retention guards, including
 * malformed snapshots and references in historical/archived library records.
 * Private templates owned by another user yield a single generic blocker:
 * neither identity, name, revision, number nor snapshot path is disclosed. */
async function libraryUsage(env: Env, siteId: string, userId: string, assetId: string, fence: EditorLibrarySessionFence): Promise<{references:LibraryUsageReference[];complete:boolean}> {
  const references:LibraryUsageReference[]=[];
  let complete=true;
  try {
    const [templates, components, history, privateTemplate] = await Promise.all([
      env.DB.prepare(`SELECT t.id,t.name,t.revision,t.archived_at,json_valid(t.template_json) AS valid FROM editor_templates t
        WHERE t.site_id=? AND (t.visibility_scope='site' OR t.owner_user_id=?) AND ${mediaLibraryReferenceSql('t.template_json','?')} AND ${fence.sql}
        ORDER BY t.id LIMIT ${MAX_USAGE_REFERENCES+1}`).bind(siteId,userId,assetId,assetId,...fence.args).all<LibraryUsageRow>(),
      env.DB.prepare(`SELECT c.id,c.name,c.revision,c.archived_at,json_valid(c.component_json) AS valid FROM editor_components c
        WHERE c.site_id=? AND ${mediaLibraryReferenceSql('c.component_json','?')} AND ${fence.sql}
        ORDER BY c.id LIMIT ${MAX_USAGE_REFERENCES+1}`).bind(siteId,assetId,assetId,...fence.args).all<LibraryUsageRow>(),
      env.DB.prepare(`SELECT h.component_id AS id,h.name,h.revision,h.archived_at,json_valid(h.snapshot_json) AS valid FROM editor_component_revisions h
        WHERE h.site_id=? AND ${mediaLibraryReferenceSql('h.snapshot_json','?')} AND ${fence.sql}
        ORDER BY h.component_id,h.revision DESC LIMIT ${MAX_USAGE_REFERENCES+1}`).bind(siteId,assetId,assetId,...fence.args).all<LibraryUsageRow>(),
      env.DB.prepare(`SELECT 1 AS present FROM editor_templates t
        WHERE t.site_id=? AND t.visibility_scope='user' AND t.owner_user_id<>? AND ${mediaLibraryReferenceSql('t.template_json','?')} AND ${fence.sql}
        LIMIT 1`).bind(siteId,userId,assetId,assetId,...fence.args).first<{present:number}>()
    ]);
    // Put the opaque dependency first; excess visible rows never turn it into
    // a misleading "unused" result. Do not fetch private records to count them.
    if(privateTemplate?.present===1)references.push({source:"protected-library",candidate:true});
    const groups = [["template",templates.results],["component",components.results],["component-revision",history.results]] as const;
    for (const [source,rows] of groups) for(const row of rows){
      if(references.length>=MAX_USAGE_REFERENCES){complete=false;break;}
      if(row.valid!==1)complete=false;
      references.push({source,libraryId:row.id,libraryName:row.name.slice(0,160),version:row.revision,archived:Boolean(row.archived_at),candidate:true});
    }
  } catch {
    // Do not guess absence from a missing/partially installed library schema
    // or a failed query. This also blocks archive and retention preflights.
    complete=false;
  }
  return {references,complete};
}

async function mediaUsage(request: Request, env: Env, siteId: string, assetId: string, userId: string, contextFence?:EditorLibrarySessionFence): Promise<Response> {
  const fence=contextFence??await editorLibrarySessionFence(request,env,siteId,userId);
  if(fence instanceof Response)return fence;
  const allowedOrigins = await mediaUrlOrigins(env, siteId, new URL(request.url).origin);
  if (!allowedOrigins) return error("MEDIA_USAGE_INCOMPLETE", 409);
  const asset = await env.DB.prepare("SELECT id FROM media WHERE id=? AND site_id=? LIMIT 1").bind(assetId, siteId).first<{ id: string }>();
  if (!asset) return error("MEDIA_NOT_FOUND", 404);
  const pages = await env.DB.prepare(
    `SELECT id,title,slug,archived_at,content_json,published_content_json,is_published FROM pages WHERE site_id=? AND (${mediaReferenceSql("content_json","?")} OR ${mediaReferenceSql("published_content_json","?")}) ORDER BY id LIMIT ${MAX_USAGE_SNAPSHOTS + 1}`
  ).bind(siteId, assetId, assetId, assetId, assetId).all<{ id: string; title: string; slug: string; archived_at: string | null; content_json: string; published_content_json: string | null; is_published: number }>();
  const revisions = await env.DB.prepare(
    `SELECT p.id AS page_id,p.title,p.slug,p.archived_at,er.version,er.document_json FROM editor_revisions er JOIN pages p ON p.id=er.page_id WHERE p.site_id=? AND ${mediaReferenceSql("er.document_json","?")} ORDER BY er.version DESC,er.id DESC LIMIT ${MAX_USAGE_SNAPSHOTS + 1}`
  ).bind(siteId, assetId, assetId).all<{ page_id: string; title: string; slug: string; archived_at: string | null; version: number; document_json: string }>();
  const references: (PageUsageReference | LibraryUsageReference)[] = [];
  let complete = pages.results.length <= MAX_USAGE_SNAPSHOTS && revisions.results.length <= MAX_USAGE_SNAPSHOTS;
  const scan: AssetReferenceScanStatus = { complete: true, visited: 0 };
  const add = (json: string | null, page: { id: string; title: string; slug: string; archived_at: string | null }, source: "draft" | "published" | "revision", version?: number) => {
    if (!json || !scan.complete || !(json.toLowerCase().includes(assetId) || json.includes("\\u"))) return;
    try {
      const found = documentAssetReferences(json, page.id, assetId, false, "", scan, allowedOrigins);
      if (!scan.complete) complete = false;
      for (const ref of found) {
        if (references.length >= MAX_USAGE_REFERENCES) { complete = false; return; }
        references.push({ pageId: page.id, pageTitle: page.title, slug: page.slug, archived: Boolean(page.archived_at), source, ...(version === undefined ? {} : { version }), ...ref });
      }
    } catch { complete = false; }
  };
  for (const page of pages.results.slice(0, MAX_USAGE_SNAPSHOTS)) {
    add(page.content_json, page, "draft");
    if (page.is_published) add(page.published_content_json, page, "published");
  }
  for (const revision of revisions.results.slice(0, MAX_USAGE_SNAPSHOTS)) add(revision.document_json, { ...revision, id: revision.page_id }, "revision", revision.version);
  // Protect live schedule cover images against archival/deletion and list them
  // in the same usage report as ordinary page references.
  const scheduleImages = await env.DB.prepare(
    `SELECT e.id,e.title FROM schedule_items e
     INNER JOIN site_settings artwork ON artwork.key=('schedule-artwork:' || e.site_id || ':' || e.id)
     WHERE e.site_id=? AND ${SCHEDULE_ARTWORK_ASSET_MATCH} ORDER BY e.id LIMIT ${MAX_USAGE_REFERENCES + 1}`
  ).bind(siteId, assetId).all<{ id: string; title: string }>();
  const malformedScheduleImages = await env.DB.prepare(
    `SELECT 1 FROM schedule_items e
     INNER JOIN site_settings artwork ON artwork.key=('schedule-artwork:' || e.site_id || ':' || e.id)
     WHERE e.site_id=? AND ${SCHEDULE_ARTWORK_MALFORMED_PRESENT} LIMIT 1`
  ).bind(siteId).all<{ 1: number }>();
  if(malformedScheduleImages.results.length)complete=false;
  if(scheduleImages.results.length>MAX_USAGE_REFERENCES)complete=false;
  for(const item of scheduleImages.results.slice(0,MAX_USAGE_REFERENCES)){
    if(references.length>=MAX_USAGE_REFERENCES){complete=false;break}
    references.push({pageId:"schedule:"+item.id,pageTitle:"Menetrend / "+item.title,
      slug:"schedule",archived:false,source:"published",nodeId:item.id,
      nodeName:"Adás borítóképe",path:"schedule_items.artwork"});
  }
  const library=await libraryUsage(env,siteId,userId,assetId,fence);
  const remaining=MAX_USAGE_REFERENCES-references.length;
  references.push(...library.references.slice(0,remaining));
  if(!library.complete || library.references.length>remaining)complete=false;
  // Recheck the same exact session, membership and verified host before
  // returning any private metadata after the asynchronous reads.
  const denied=await fence.denial();
  if(denied)return denied;
  return ok({ assetId, references, complete });
}

async function grantEditor(request: Request, env: Env, siteId: string): Promise<AuthUser | Response> {
  if (env.SITE_MEMBERSHIP_ENFORCEMENT === "enabled") {
    const grant = await requireSiteGrant(request, env, siteId, "editor");
    return grant instanceof Response ? grant : grant.user;
  }
  if (siteId !== DEFAULT_SITE_ID) return error("SITE_ACCESS_DENIED", 403);
  const user = await getAuthenticatedUser(request, env);
  if (!user) return error("UNAUTHORIZED", 401);
  return hasRole(user, "editor") ? user : error("FORBIDDEN", 403);
}

async function removeOrphan(env: Env, key: string): Promise<void> {
  try { await env.MEDIA.delete(key); }
  catch { console.error("MEDIA_ORPHAN_CLEANUP_FAILED"); }
}

/** Explicit recovery of a missing binary, never a replace/unarchive operation.
 * Only the original site-scoped content fingerprint can repair this asset ID.
 * A new private key plus a fenced compare-and-swap prevents races from
 * overwriting another request's object or exposing a half-completed upload.
 */
async function repairMissingMedia(request: Request, env: Env, siteId: string, url: URL,
  writeFence: ReturnType<typeof tenantMutationFence>, membershipDeniedAfterRace: () => Promise<Response | null>): Promise<Response> {
  if (request.method !== "POST") return error("METHOD_NOT_ALLOWED",405);
  if (request.headers.get("Origin") !== url.origin || request.headers.get("Sec-Fetch-Site") === "cross-site") return error("INVALID_ORIGIN",403);
  const ids = url.searchParams.getAll("repair");
  if (ids.length !== 1 || !MEDIA_ASSET_ID.test(ids[0]) || [...url.searchParams.keys()].some(key => key !== "repair")) return error("INVALID_MEDIA_REPAIR",400);
  const id = ids[0].toLowerCase();
  const readRow = () => env.DB.prepare(
    "SELECT id,site_id,object_key,original_name,mime_type,size_bytes,alt_text,source_url,license,rights_holder,caption,rights_expires_on,rights_consent_status,font_weight,font_style,created_at,archived_at FROM media WHERE id=? AND site_id=? LIMIT 1"
  ).bind(id,siteId).first<MediaRow>();
  let original: MediaRow | null;
  try { original = await readRow(); } catch { return error("MEDIA_METADATA_FAILED",503); }
  if (!original) return error("MEDIA_NOT_FOUND",404);
  if (original.archived_at) return error("MEDIA_ARCHIVED_EXISTS",409);
  const keyPrefix = "sites/" + encodeURIComponent(siteId) + "/media/";
  if (!original.object_key.startsWith(keyPrefix)) return error("MEDIA_REPAIR_CONTENT_MISMATCH",409);
  const body = await boundedBody(request);
  if (!body) return error("MEDIA_SIZE_INVALID",413);
  const file = await normalizedMediaFile(body, original.mime_type === "application/json", original.mime_type === "application/octet-stream");
  if (!file) return error("MEDIA_TYPE_UNSUPPORTED",415);
  const { bytes, mime } = file;
  const declared = request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase();
  if (file.archive ? !dotLottieUploadMime(declared) : declared && declared !== "application/octet-stream" && declared !== mime) return error("MEDIA_TYPE_MISMATCH",415);
  if (original.mime_type !== mime || original.size_bytes !== bytes.byteLength || await fingerprintId(siteId,bytes) !== id) {
    return error("MEDIA_REPAIR_CONTENT_MISMATCH",409);
  }
  const present = async (row: MediaRow): Promise<boolean | null> => {
    if (!await env.MEDIA.head(row.object_key)) return null;
    return sameStoredImage(env,row,bytes,mime);
  };
  const result = (row: MediaRow, repaired: boolean) => ok({id:row.id,repaired,alreadyPresent:!repaired});
  const confirmExisting = async (row: MediaRow, matches: boolean | null): Promise<Response> => {
    let latest: MediaRow | null;
    try { latest = await readRow(); } catch { return error("MEDIA_METADATA_FAILED",503); }
    const denied = await membershipDeniedAfterRace();
    if (denied) return denied;
    if (latest?.archived_at) return error("MEDIA_ARCHIVED_EXISTS",409);
    return matches === true && latest?.object_key === row.object_key && latest.mime_type === mime && latest.size_bytes === bytes.byteLength
      ? result(latest,false) : error("MEDIA_REPAIR_CONFLICT",409);
  };
  const authorizeExisting = async (row: MediaRow): Promise<Response> => {
    if (row.archived_at) return error("MEDIA_ARCHIVED_EXISTS",409);
    if (!row.object_key.startsWith(keyPrefix)) return error("MEDIA_REPAIR_CONTENT_MISMATCH",409);
    let matches: boolean | null;
    try { matches = await present(row); } catch { return error("MEDIA_STORAGE_FAILED",503); }
    return confirmExisting(row,matches);
  };
  try {
    const hasOriginal = await present(original);
    const denied = await membershipDeniedAfterRace();
    if (denied) return denied;
    if (hasOriginal !== null) return confirmExisting(original,hasOriginal);
  } catch { return error("MEDIA_STORAGE_FAILED",503); }
  const key = keyPrefix + crypto.randomUUID();
  try { await env.MEDIA.put(key,bytes,{httpMetadata:{contentType:mime}}); }
  catch { return error("MEDIA_STORAGE_FAILED",503); }
  let confirmedNoWrite = false;
  try {
    const saved = await env.DB.prepare(`UPDATE media SET object_key=? WHERE id=? AND site_id=? AND object_key=? AND archived_at IS NULL AND mime_type=? AND size_bytes=? AND ${writeFence.sql}`)
      .bind(key,id,siteId,original.object_key,mime,bytes.byteLength,...writeFence.args).run();
    confirmedNoWrite = Number(saved.meta?.changes) === 0;
  } catch { /* Reconcile before deleting a possibly committed object. */ }
  let current: MediaRow | null;
  try { current = await readRow(); }
  catch {
    if (confirmedNoWrite) await removeOrphan(env,key);
    return await membershipDeniedAfterRace() ?? error("MEDIA_METADATA_FAILED",503);
  }
  const ownsObject = current?.object_key === key;
  // The key was generated by this request. A confirmed zero-row write or an
  // observed competing key proves it is unused. On ambiguous ownership keep
  // the private object for diagnostics rather than break a published asset.
  if (!ownsObject && (current || confirmedNoWrite)) await removeOrphan(env,key);
  const denied = await membershipDeniedAfterRace();
  if (denied) return denied;
  if (!current) return error("MEDIA_METADATA_FAILED",503);
  if (current.archived_at) return error("MEDIA_ARCHIVED_EXISTS",409);
  if (ownsObject) return result(current,true);
  return authorizeExisting(current);
}

/** Private image storage API. Publication and asset-picker integration are separate gates. */
export async function adminMediaRoute(request: Request, env: Env, siteId: string, context?: {user:{id:string};fence:EditorLibrarySessionFence}): Promise<Response> {
  // The initial Creator rollout reserves 100 MB per new workspace.
  const siteLimitBytes = siteId.startsWith('creator_') ? 100_000_000 : SITE_MEDIA_LIMIT_BYTES;
  const grant = context?.user ?? await grantEditor(request, env, siteId);
  if (grant instanceof Response) return grant;
  const membershipEnforced=env.SITE_MEMBERSHIP_ENFORCEMENT==="enabled";
  const libraryFence=context?.fence;
  const writeFence=libraryFence??tenantMutationFence(siteId,grant.id,"editor",membershipEnforced);
  const membershipDeniedAfterRace=async():Promise<Response|null>=>{
    if(libraryFence)return libraryFence.denial();
    if(!membershipEnforced)return null;
    const current=await requireSiteGrant(request,env,siteId,"editor");
    return current instanceof Response?current:null;
  };
  if (!env.MEDIA) return error("MEDIA_STORAGE_UNAVAILABLE", 503);
  const url = new URL(request.url);
  if (url.searchParams.has("fontDescriptor")) {
    if (request.method !== "GET" || url.searchParams.getAll("fontDescriptor").length !== 1 || url.searchParams.get("fontDescriptor") !== "1") return error("INVALID_MEDIA_FONT_FACE",400);
    const id=url.searchParams.get("id")||"";
    if(!MEDIA_ASSET_ID.test(id)||[...url.searchParams.keys()].some(key=>key!=="id"&&key!=="fontDescriptor"))return error("MEDIA_NOT_FOUND",404);
    const row=await env.DB.prepare("SELECT id,mime_type,font_weight,font_style,archived_at FROM media WHERE id=? AND site_id=? LIMIT 1").bind(id.toLowerCase(),siteId).first<MediaRow>();
    if(!row||row.mime_type!=="font/woff2"||row.archived_at)return error("MEDIA_NOT_FOUND",404);
    return ok({id:row.id,fontWeight:row.font_weight??"400",fontStyle:row.font_style??"normal"});
  }
  if (url.searchParams.has("repair")) return repairMissingMedia(request,env,siteId,url,writeFence,membershipDeniedAfterRace);
  if (url.searchParams.has("organization")) return mediaOrganization(request,env,siteId,url,writeFence,membershipDeniedAfterRace);
  const retentionFlag = url.searchParams.getAll("retentionRequest");
  const retentionStatusFlag = url.searchParams.getAll("retentionStatus");
  if (retentionFlag.length && (retentionFlag.length !== 1 || retentionFlag[0] !== "1")) return error("INVALID_RETENTION_REQUEST",400);
  if (retentionStatusFlag.length && (retentionStatusFlag.length !== 1 || retentionStatusFlag[0] !== "1" || retentionFlag.length)) return error("INVALID_RETENTION_STATUS",400);
  if (request.method === "POST" && retentionFlag[0] === "1") {
    if (request.headers.get("Origin") !== url.origin || request.headers.get("Sec-Fetch-Site") === "cross-site") return error("INVALID_ORIGIN",403);
    const id=url.searchParams.get("id") || "";
    if (!/^[0-9a-f-]{36}$/.test(id) || url.searchParams.has("name")) return error("INVALID_RETENTION_REQUEST",400);
    const asset=await env.DB.prepare("SELECT id,site_id,object_key,original_name,mime_type,size_bytes,alt_text,source_url,license,rights_holder,caption,rights_expires_on,rights_consent_status,font_weight,font_style,created_at,archived_at FROM media WHERE id=? AND site_id=? LIMIT 1").bind(id,siteId).first<MediaRow>();
    if (!asset) return error("MEDIA_NOT_FOUND",404);
    const report=await mediaUsage(request,env,siteId,id,grant.id);
    if (!report.ok) return report.status===401||report.status===403?report:error("MEDIA_USAGE_INCOMPLETE",409);
    const usage=(await report.json() as {data?:{complete?:boolean;references?:unknown[]}}).data;
    let objectPresent:boolean; try { objectPresent=Boolean(await env.MEDIA.head(asset.object_key)); } catch { return error("MEDIA_STORAGE_FAILED",503); }
    const prepared=await prepareRetentionRequest({asset,usage:{complete:usage?.complete===true,references:usage?.references||[]},objectPresent,now:new Date()});
    if (!prepared.ok) return error(prepared.reason,409);
    try {
      const existing=await env.DB.prepare(retentionQueries.getByAsset).bind(id,siteId).first<{id:string;state:string;not_before:string}>();
      if (existing) return ok({id:existing.id,assetId:id,state:existing.state,notBefore:existing.not_before,created:false,permanentDeletionAuthorized:false});
      const requestId=crypto.randomUUID();
      const libraryFence=await editorLibrarySessionFence(request,env,siteId,grant.id);
      if(libraryFence instanceof Response)return libraryFence;
      const saved=await env.DB.prepare(`${retentionQueries.request} AND ${libraryFence.sql}`).bind(requestId,prepared.value.notBefore,id,siteId,...libraryFence.args).run();
      if (Number(saved.meta?.changes??0)!==1) {const denied=await libraryFence.denial();if(denied)return denied;return error("RETENTION_PRECONDITION_CHANGED",409);}
      return Response.json({ok:true,data:{id:requestId,assetId:id,state:"requested",notBefore:prepared.value.notBefore,created:true,permanentDeletionAuthorized:false}},{status:201,headers:{"Cache-Control":"no-store"}});
    } catch { return error("RETENTION_MIGRATION_NOT_ACTIVE",503); }
  }
  if (request.method === "DELETE" && retentionFlag[0] === "1") {
    if (request.headers.get("Origin") !== url.origin || request.headers.get("Sec-Fetch-Site") === "cross-site") return error("INVALID_ORIGIN",403);
    const requestId=url.searchParams.get("requestId") || "";
    if (!/^[0-9a-f-]{36}$/.test(requestId) || url.searchParams.has("id") || url.searchParams.has("name")) return error("INVALID_RETENTION_REQUEST",400);
    try {
      const existing=await env.DB.prepare(retentionQueries.get).bind(requestId,siteId).first<{id:string;site_id:string;state:string}>();
      if (!existing) return error("RETENTION_REQUEST_NOT_FOUND",404);
      if (existing.state === "cancelled") return ok({id:existing.id,state:"cancelled",changed:false,permanentDeletionAuthorized:false});
      const prepared=prepareRetentionCancellation(existing);
      if (!prepared.ok) return error(prepared.reason,409);
      const cancelled=await env.DB.prepare(`${retentionQueries.cancel} AND ${writeFence.sql}`).bind(requestId,siteId,...writeFence.args).run();
      if (Number(cancelled.meta?.changes??0)!==1) {const denied=await membershipDeniedAfterRace();if(denied)return denied;return error("RETENTION_STATE_CONFLICT",409);}
      return ok({id:requestId,state:"cancelled",changed:true,permanentDeletionAuthorized:false});
    } catch { return error("RETENTION_MIGRATION_NOT_ACTIVE",503); }
  }
  // The Editor restores Media Library IDs from saved drafts. For playable
  // assets, the picker has no image load event to detect a missing object, so
  // allow an authenticated metadata-only probe. Never fetch or stream the R2
  // object body for this check.
  if (request.method === "HEAD") {
    const id = url.searchParams.get("id") || "";
    if (!MEDIA_ASSET_ID.test(id)) return new Response(null,{status:404,headers:{"Cache-Control":"private, no-store","Vary":"Cookie","X-Content-Type-Options":"nosniff"}});
    const row = await env.DB.prepare(
      "SELECT id,site_id,object_key,original_name,mime_type,size_bytes,alt_text,source_url,license,rights_holder,caption,rights_expires_on,rights_consent_status,font_weight,font_style,created_at,archived_at FROM media WHERE id=? AND site_id=? AND archived_at IS NULL LIMIT 1"
    ).bind(id,siteId).first<MediaRow>();
    if (!row || context && row.archived_at || !(MEDIA_MIMES as readonly string[]).includes(row.mime_type))
      return new Response(null,{status:404,headers:{"Cache-Control":"private, no-store","Vary":"Cookie","X-Content-Type-Options":"nosniff"}});
    let metadata: Awaited<ReturnType<typeof env.MEDIA.head>>;
    try { metadata = await env.MEDIA.head(row.object_key); }
    catch { return new Response(null,{status:503,headers:{"Cache-Control":"private, no-store","Vary":"Cookie","X-Content-Type-Options":"nosniff"}}); }
    if (!metadata) return new Response(null,{status:404,headers:{"Cache-Control":"private, no-store","Vary":"Cookie","X-Content-Type-Options":"nosniff"}});
    return new Response(null,{status:200,headers:{
      "Content-Type":row.mime_type,
      "Content-Length":String(metadata.size),
      "Cache-Control":"private, no-store",
      "Vary":"Cookie",
      "X-Content-Type-Options":"nosniff",
      "Content-Disposition":"inline"
    }});
  }
  if (request.method === "GET") {
    const id = url.searchParams.get("id");
    if (retentionStatusFlag[0] === "1") {
      if (id !== null || url.searchParams.has("deletePreflight") || url.searchParams.has("usage")) return error("INVALID_RETENTION_STATUS",400);
      try {
        const cursors=url.searchParams.getAll("cursor");
        if(cursors.length>1 || (cursors.length===1 && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cursors[0]))) return error("INVALID_RETENTION_CURSOR",400);
        // UUID syntax is accepted case-insensitively above. Normalize before
        // both the ownership lookup and the keyset comparison because SQLite
        // TEXT equality/order uses the stored byte case by default.
        const cursor=cursors[0]?.toLowerCase();
        const after=cursor ? await env.DB.prepare("SELECT requested_at FROM media_retention_requests WHERE id=? AND site_id=? LIMIT 1").bind(cursor,siteId).first<{requested_at:string}>() : null;
        if(cursor && !after) return error("INVALID_RETENTION_CURSOR",400);
        const rows=cursor
          ? await env.DB.prepare(retentionQueries.listAfter).bind(siteId,after!.requested_at,after!.requested_at,cursor).all<{id:string;asset_id:string;state:string;requested_at:string;not_before:string;updated_at:string;attempt_count:number}>()
          : await env.DB.prepare(retentionQueries.list).bind(siteId).all<{id:string;asset_id:string;state:string;requested_at:string;not_before:string;updated_at:string;attempt_count:number}>();
        const requests=rows.results.slice(0,100).map(row=>({id:row.id,assetId:row.asset_id,state:row.state,requestedAt:row.requested_at,notBefore:row.not_before,updatedAt:row.updated_at,attemptCount:row.attempt_count,permanentDeletionAuthorized:false}));
        const complete=rows.results.length<=100;
        return ok({migrationActive:true,requests,complete,nextCursor:complete?null:requests.at(-1)?.id ?? null,permanentDeletionAuthorized:false});
      } catch { return error("RETENTION_MIGRATION_NOT_ACTIVE",503); }
    }
    const preflightFlags = url.searchParams.getAll("deletePreflight");
    if (preflightFlags.length && (preflightFlags.length !== 1 || preflightFlags[0] !== "1" ||
        url.searchParams.has("usage") || url.searchParams.has("orphanAudit") ||
        url.searchParams.has("missingAudit"))) return error("INVALID_MEDIA_PREFLIGHT",400);
    if (url.searchParams.get("deletePreflight") === "1") {
    const id=url.searchParams.get("id") || "";
    if (!/^[0-9a-f-]{36}$/.test(id)) return error("MEDIA_NOT_FOUND",404);
    const existing=await env.DB.prepare(
      "SELECT id,site_id,object_key,original_name,mime_type,size_bytes,alt_text,source_url,license,rights_holder,caption,rights_expires_on,rights_consent_status,font_weight,font_style,created_at,archived_at FROM media WHERE id=? AND site_id=? LIMIT 1"
    ).bind(id,siteId).first<MediaRow>();
    if(!existing) return error("MEDIA_NOT_FOUND",404);
    const report=await mediaUsage(request,env,siteId,id,grant.id);
    if(!report.ok) return report.status===401||report.status===403?report:error("MEDIA_USAGE_INCOMPLETE",409);
    const payload=await report.json() as {data?:{complete?:boolean;references?:unknown[]}};
    const complete=payload.data?.complete===true;
    const references=payload.data?.references || [];
    let objectPresent: boolean;
    try { objectPresent=Boolean(await env.MEDIA.head(existing.object_key)); }
    catch { return error("MEDIA_STORAGE_FAILED",503); }
    // Advisory, read-only capability check. Never bootstrap a missing schema.
    const preparedRetention=await prepareRetentionRequest({
      asset:existing, usage:{complete,references}, objectPresent, now:new Date()
    });
    let retentionMigrationActive=false;
    let existingRetentionRequest: {id:string;state:string;notBefore:string} | null=null;
    try {
      const row=await env.DB.prepare(retentionQueries.getByAsset).bind(id,siteId).first<{id:string;state:string;not_before:string}>();
      retentionMigrationActive=true;
      if (row) existingRetentionRequest={id:row.id,state:row.state,notBefore:row.not_before};
    } catch { /* Unavailable or incompatible schema: keep request creation disabled. */ }
    const libraryFence=await editorLibrarySessionFence(request,env,siteId,grant.id);
    if(libraryFence instanceof Response)return libraryFence;
    const denied=await libraryFence.denial();if(denied)return denied;
    return ok({
      assetId:id,archived:Boolean(existing.archived_at),objectPresent,
      references:references.length,usageComplete:complete,
      // Advisory only: a second locked recheck and durable retention state
      // are required before an irreversible operation is allowed.
      eligibleForRetention:complete && references.length===0 && Boolean(existing.archived_at) && objectPresent,
      retentionMigrationActive,existingRetentionRequest,
      retentionRequestAvailable:preparedRetention.ok && retentionMigrationActive && existingRetentionRequest===null,
      retentionPreview:preparedRetention.ok ? preparedRetention.value : null,
      retentionPreviewReason:preparedRetention.ok ? null : preparedRetention.reason,
      permanentDeletionAuthorized:false
    });
  }

    const usageId = url.searchParams.get("usage");
    // An audit must have exactly one explicit mode; never silently fall back
    // to a normal media list for malformed diagnostic requests.
    const missingFlags = url.searchParams.getAll("missingAudit");
    const orphanFlags = url.searchParams.getAll("orphanAudit");
    if ((missingFlags.length && (missingFlags.length !== 1 || missingFlags[0] !== "1")) ||
        (orphanFlags.length && (orphanFlags.length !== 1 || orphanFlags[0] !== "1")) ||
        (missingFlags.length && orphanFlags.length)) return error("INVALID_MEDIA_AUDIT", 400);
    // Diagnostic only: never infer that a recently uploaded object is safe
    // to delete merely because its D1 INSERT has not completed yet.
    if (url.searchParams.get("missingAudit") === "1") {
      if (id !== null || usageId !== null || url.searchParams.has("orphanAudit")) return error("INVALID_MEDIA_AUDIT", 400);
      const before = url.searchParams.get("before");
      if (before !== null) {
        if (!MEDIA_ASSET_ID.test(before)) return error("INVALID_MEDIA_CURSOR", 400);
        // A keyset cursor must identify a row in this site's media registry.
        // Otherwise a well-formed but arbitrary UUID could skip earlier rows
        // while the response incorrectly reports the remaining scan complete.
        const cursor = await env.DB.prepare(
          "SELECT id FROM media WHERE id=? AND site_id=? LIMIT 1"
        ).bind(before.toLowerCase(), siteId).first<{ id: string }>();
        if (!cursor) return error("INVALID_MEDIA_CURSOR", 400);
      }
      const rows = await env.DB.prepare(
        "SELECT id,object_key,original_name,archived_at FROM media WHERE site_id=? " +
        (before ? "AND id > ? " : "") + "ORDER BY id ASC LIMIT 101"
      ).bind(...(before !== null ? [siteId,before.toLowerCase()] : [siteId])).all<Pick<MediaRow,"id"|"object_key"|"original_name"|"archived_at">>();
      const batch = rows.results.slice(0,100);
      const missing: { id:string; name:string; archived:boolean }[]=[];
      for (const row of batch) {
        let object;
        try { object = await env.MEDIA.head(row.object_key); }
        catch { return error("MEDIA_STORAGE_FAILED",503); }
        if (!object) missing.push({id:row.id,name:row.original_name,archived:Boolean(row.archived_at)});
      }
      return ok({
        mode:"read-only",checked:batch.length,missing,
        nextCursor:rows.results.length>100 ? batch[batch.length-1]?.id : null,
        complete:rows.results.length<=100,repairAuthorized:false
      });
    }
    if (url.searchParams.get("orphanAudit") === "1") {
      if (id !== null || usageId !== null) return error("INVALID_MEDIA_AUDIT", 400);
      const requestedCursor = url.searchParams.get("cursor");
      if (requestedCursor !== null && (requestedCursor.length > 1024 || !/^[A-Za-z0-9_+\/=:-]+$/.test(requestedCursor)))
        return error("INVALID_MEDIA_CURSOR", 400);
      const prefix = "sites/" + encodeURIComponent(siteId) + "/media/";
      let listing: Awaited<ReturnType<typeof env.MEDIA.list>>;
      try {
        listing = await env.MEDIA.list({
          prefix, limit: 100,
          ...(requestedCursor ? { cursor: requestedCursor } : {})
        });
      } catch { return error("MEDIA_STORAGE_FAILED", 503); }
      const keys = listing.objects.map(item => item.key).filter(key => key.startsWith(prefix));
      const registered = new Set<string>();
      if (keys.length) {
        try {
          // D1 allows 100 bound parameters per query, including siteId.
          // A full 100-object R2 page therefore needs two bounded SELECTs.
          for (let offset=0; offset<keys.length; offset+=99) {
            const batch=keys.slice(offset,offset+99);
            const placeholders = batch.map(() => "?").join(",");
            const rows = await env.DB.prepare(
              `SELECT object_key FROM media WHERE site_id=? AND object_key IN (${placeholders})`
            ).bind(siteId, ...batch).all<{ object_key: string }>();
            for (const row of rows.results) registered.add(row.object_key);
          }
        } catch { return error("MEDIA_METADATA_FAILED", 503); }
      }
      return ok({
        mode: "read-only", siteId,
        checked: keys.length,
        // Only candidates: an in-flight upload may legitimately not have
        // committed its D1 row yet. No deletion is authorized by this report.
        unregisteredCandidates: keys.filter(key => !registered.has(key)),
        // These are informational counts, not a deletion plan.
        registeredCount: keys.filter(key => registered.has(key)).length,
        nextCursor: listing.truncated ? listing.cursor : null,
        complete: !listing.truncated,
        deletionAuthorized: false
      });
    }
    if (usageId !== null) {
      if (id !== null || url.searchParams.getAll("usage").length!==1 || !MEDIA_ASSET_ID.test(usageId)) return error("MEDIA_NOT_FOUND", 404);
      if(request.headers.get("Sec-Fetch-Site")==="cross-site" || request.headers.get("Origin") && request.headers.get("Origin")!==url.origin)return error("INVALID_ORIGIN",403);
      return mediaUsage(request, env, siteId, usageId.toLowerCase(), grant.id,context?.fence);
    }
    if (!id) {
      for(const key of ["collectionId","folderId","tagId"]){
        if(url.searchParams.getAll(key).length>1)return error("INVALID_MEDIA_FILTER",400);
      }
      const collectionId=url.searchParams.get("collectionId"),folderId=url.searchParams.get("folderId"),tagId=url.searchParams.get("tagId");
      if(collectionId!==null&&(!MEDIA_ASSET_ID.test(collectionId)||!await env.DB.prepare("SELECT id FROM media_collections WHERE id=? AND site_id=? LIMIT 1").bind(collectionId.toLowerCase(),siteId).first()))return error("INVALID_MEDIA_FILTER",400);
      if(tagId!==null&&(!MEDIA_ASSET_ID.test(tagId)||!await env.DB.prepare("SELECT id FROM media_tags WHERE id=? AND site_id=? LIMIT 1").bind(tagId.toLowerCase(),siteId).first()))return error("INVALID_MEDIA_FILTER",400);
      if(folderId!==null&&folderId!=="root"&&(!MEDIA_ASSET_ID.test(folderId)||!await env.DB.prepare("SELECT id FROM media_folders WHERE id=? AND site_id=? LIMIT 1").bind(folderId.toLowerCase(),siteId).first()))return error("INVALID_MEDIA_FILTER",400);
      const query = (url.searchParams.get("q") || "").trim().slice(0, 100);
      const mime = url.searchParams.get("mime") || "";
      const allowedMime = ["", ...MEDIA_MIMES, "image", "audio", "video"];
      if (!allowedMime.includes(mime)) return error("INVALID_MEDIA_FILTER", 400);
      const limitRaw = url.searchParams.get("limit") || "50";
      const limit = Number(limitRaw);
      if (!/^\d+$/.test(limitRaw) || limit < 1 || limit > 100) return error("INVALID_MEDIA_LIMIT", 400);
      const state = url.searchParams.get('state') || 'active';
      if (!['active','archived'].includes(state)) return error('INVALID_MEDIA_STATE',400);
      const before = url.searchParams.get('before');
      if (before !== null && !/^[0-9a-f-]{36}$/.test(before)) return error('INVALID_MEDIA_CURSOR',400);
      const clauses = ['site_id=?', state === 'archived' ? 'archived_at IS NOT NULL' : 'archived_at IS NULL'];
      const binds: (string | number)[] = [siteId];
      if(folderId!==null){
        if(folderId==="root")clauses.push("folder_id IS NULL");
        else {clauses.push("folder_id=?");binds.push(folderId.toLowerCase());}
      }
      if(tagId!==null){clauses.push("EXISTS(SELECT 1 FROM media_asset_tags at WHERE at.site_id=media.site_id AND at.asset_id=media.id AND at.tag_id=?)");binds.push(tagId.toLowerCase());}
      if(collectionId!==null){clauses.push("EXISTS(SELECT 1 FROM media_collection_assets ca WHERE ca.site_id=media.site_id AND ca.asset_id=media.id AND ca.collection_id=?)");binds.push(collectionId.toLowerCase());}
      if (query) {
        // Search the metadata that creators use to identify and review an
        // asset. The surrounding query remains constrained by site_id above.
        clauses.push("(original_name LIKE ? ESCAPE '^' OR alt_text LIKE ? ESCAPE '^' OR caption LIKE ? ESCAPE '^' OR source_url LIKE ? ESCAPE '^' OR license LIKE ? ESCAPE '^' OR rights_holder LIKE ? ESCAPE '^' OR rights_expires_on LIKE ? ESCAPE '^' OR rights_consent_status LIKE ? ESCAPE '^')");
        const pattern = `%${escapeLike(query)}%`;
        binds.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern, pattern);
      }
      if (mime === "image") { clauses.push(`mime_type IN (${IMAGE_MIMES.map(() => "?").join(",")})`); binds.push(...IMAGE_MIMES); }
      else if (mime === "audio") clauses.push("mime_type LIKE 'audio/%'");
      else if (mime === "video") clauses.push("mime_type LIKE 'video/%'");
      else if (mime) { clauses.push("mime_type=?"); binds.push(mime); }
      if (before !== null) {
        // Resolve the cursor inside the authorized site and requested archive state.
        // The created_at + id pair exactly matches the stable descending sort,
        // including images uploaded within the same database timestamp.
        const cursor = await env.DB.prepare(
          `SELECT created_at,id FROM media WHERE id=? AND site_id=? AND ${state === 'archived' ? 'archived_at IS NOT NULL' : 'archived_at IS NULL'} LIMIT 1`
        ).bind(before,siteId).first<{ created_at:string; id:string }>();
        if (!cursor) return error('INVALID_MEDIA_CURSOR',400);
        clauses.push('(created_at < ? OR (created_at = ? AND id < ?))');
        binds.push(cursor.created_at,cursor.created_at,cursor.id);
      }
      // Fetch one extra record to distinguish the final page from a full page
      // without exposing quota details or making a separate count query.
      const rows = await env.DB.prepare(
        `SELECT media.id,media.site_id,media.object_key,media.original_name,media.mime_type,media.size_bytes,media.alt_text,media.source_url,media.license,media.rights_holder,media.caption,media.rights_expires_on,media.rights_consent_status,media.created_at,media.archived_at,media.folder_id,`+
        `COALESCE((SELECT json_group_array(tag_id) FROM (SELECT at.tag_id FROM media_asset_tags at WHERE at.site_id=media.site_id AND at.asset_id=media.id ORDER BY at.tag_id)),'[]') AS tag_ids_json,`+
        `COALESCE((SELECT json_group_array(collection_id) FROM (SELECT ca.collection_id FROM media_collection_assets ca WHERE ca.site_id=media.site_id AND ca.asset_id=media.id ORDER BY ca.collection_id)),'[]') AS collection_ids_json `+
        `FROM media WHERE ${clauses.join(" AND ")} ORDER BY created_at DESC,id DESC LIMIT ${limit + 1}`
      ).bind(...binds).all<MediaRow>();
      // All stored objects count against the application quota, including archived
      // assets. This is D1 metadata usage, not provider-side R2 billing.
      const quota = await env.DB.prepare(
        "SELECT COALESCE(SUM(size_bytes),0) AS used, " +
        "COALESCE(SUM(CASE WHEN archived_at IS NOT NULL THEN size_bytes ELSE 0 END),0) AS archived " +
        "FROM media WHERE site_id=?"
      ).bind(siteId).first<{ used: number; archived: number }>();
      const usedBytes = Number(quota?.used ?? 0);
      const archivedBytes = Number(quota?.archived ?? 0);
      if (!Number.isSafeInteger(usedBytes) || usedBytes < 0 ||
          !Number.isSafeInteger(archivedBytes) || archivedBytes < 0 ||
          archivedBytes > usedBytes) return error("MEDIA_QUOTA_UNAVAILABLE", 503);
      return ok({
        assets: rows.results.slice(0,limit).map(dto),
        nextCursor: rows.results.length > limit ? rows.results[limit-1].id : null,
        maxUploadBytes: MAX_MEDIA_BYTES,
        siteQuotaBytes: siteLimitBytes,
        quota: { usedBytes, archivedBytes,
          activeBytes: usedBytes - archivedBytes,
          remainingBytes: Math.max(0, siteLimitBytes - usedBytes) }
      });
    }
    if (!/^[0-9a-f-]{36}$/.test(id)) return error("MEDIA_NOT_FOUND", 404);
    const row = await env.DB.prepare(
      "SELECT id,site_id,object_key,original_name,mime_type,size_bytes,alt_text,source_url,license,rights_holder,caption,rights_expires_on,rights_consent_status,font_weight,font_style,created_at,archived_at FROM media WHERE id=? AND site_id=? LIMIT 1"
    ).bind(id, siteId).first<MediaRow>();
    if (!row || context && row.archived_at || !(MEDIA_MIMES as readonly string[]).includes(row.mime_type)) {
      return error("MEDIA_NOT_FOUND", 404);
    }
    const object = await env.MEDIA.get(row.object_key);
    if (!object) return error("MEDIA_OBJECT_MISSING", 404);
    const headers: Record<string,string> = {
      "Content-Type": row.mime_type,
      "Cache-Control": "private, no-store",
      "Vary": "Cookie",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": "inline"
    };
    if(row.mime_type==="image/svg+xml"||row.mime_type==="application/json"||row.mime_type==="application/octet-stream")headers["Content-Security-Policy"]="default-src 'none'; script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
    return new Response(object.body, { headers });
  }
  if (request.method === "PATCH") {
    if (request.headers.get("Origin") !== url.origin || request.headers.get("Sec-Fetch-Site") === "cross-site") return error("INVALID_ORIGIN", 403);
    const id = url.searchParams.get("id") || "";
    if (!/^[0-9a-f-]{36}$/.test(id)) return error("MEDIA_NOT_FOUND", 404);
    let body: unknown; try { body = await request.json(); } catch { return error("INVALID_JSON", 400); }
    if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body as object).length !== 1) return error("INVALID_MEDIA_METADATA",400);
    if (Object.prototype.hasOwnProperty.call(body,"folderId")) {
      const folderId=(body as {folderId?:unknown}).folderId;
      if(folderId!==null&&(typeof folderId!=="string"||!MEDIA_ASSET_ID.test(folderId)))return error("INVALID_MEDIA_ORGANIZATION",400);
      const normalizedId=id.toLowerCase();
      if(!await env.DB.prepare("SELECT id FROM media WHERE id=? AND site_id=? LIMIT 1").bind(normalizedId,siteId).first())return error("MEDIA_NOT_FOUND",404);
      const normalizedFolder=folderId===null?null:(folderId as string).toLowerCase();
      if(normalizedFolder!==null&&!await env.DB.prepare("SELECT id FROM media_folders WHERE id=? AND site_id=? LIMIT 1").bind(normalizedFolder,siteId).first())return error("MEDIA_ORGANIZATION_NOT_FOUND",404);
      try{
        const changed=await env.DB.prepare(`UPDATE media SET folder_id=? WHERE id=? AND site_id=? AND ${writeFence.sql}`).bind(normalizedFolder,normalizedId,siteId,...writeFence.args).run();
        if(Number(changed.meta?.changes??0)!==1){const denied=await membershipDeniedAfterRace();if(denied)return denied;return error("MEDIA_NOT_FOUND",404);}
        return ok({id:normalizedId,folderId:normalizedFolder});
      }catch{return error("MEDIA_ORGANIZATION_UNAVAILABLE",503);}
    }
    if(Object.prototype.hasOwnProperty.call(body,"tagIds")||Object.prototype.hasOwnProperty.call(body,"collectionIds")){
      const record=body as Record<string,unknown>,key=Object.keys(record)[0],kind=key==="tagIds"?"tag":"collection",ids=mediaIds(record[key]);
      if(!ids)return error("INVALID_MEDIA_ORGANIZATION",400);
      const normalizedId=id.toLowerCase();
      if(!await env.DB.prepare("SELECT id FROM media WHERE id=? AND site_id=? LIMIT 1").bind(normalizedId,siteId).first())return error("MEDIA_NOT_FOUND",404);
      const joinTable=kind==="tag"?"media_asset_tags":"media_collection_assets",targetTable=kind==="tag"?"media_tags":"media_collections";
      const matches=ids.length?await env.DB.prepare(`SELECT id FROM ${targetTable} WHERE site_id=? AND id IN (${ids.map(()=>"?").join(",")})`).bind(siteId,...ids).all<{id:string}>():{results:[]};
      if(matches.results.length!==ids.length)return error("MEDIA_ORGANIZATION_NOT_FOUND",404);
      try{
        const statements=[env.DB.prepare(`DELETE FROM ${joinTable} WHERE site_id=? AND asset_id=? AND ${writeFence.sql}`).bind(siteId,normalizedId,...writeFence.args),...ids.map((groupId,index)=>kind==="tag"
          ?env.DB.prepare(`INSERT INTO media_asset_tags(site_id,asset_id,tag_id) SELECT ?,?,? WHERE ${writeFence.sql}`).bind(siteId,normalizedId,groupId,...writeFence.args)
          :env.DB.prepare(`INSERT INTO media_collection_assets(site_id,collection_id,asset_id,position) SELECT ?,?,?,? WHERE ${writeFence.sql}`).bind(siteId,groupId,normalizedId,index,...writeFence.args))];
        await env.DB.batch(statements);
        const denied=await membershipDeniedAfterRace();if(denied)return denied;
        return ok({id:normalizedId,[key]:ids});
      }catch{return error("MEDIA_ORGANIZATION_UNAVAILABLE",503);}
    }
    if (Object.prototype.hasOwnProperty.call(body,'archived')) {
      const archived=(body as {archived?:unknown}).archived;
      if (typeof archived !== 'boolean') return error('INVALID_MEDIA_METADATA',400);
      const existing=await env.DB.prepare(
        'SELECT id,site_id,object_key,original_name,mime_type,size_bytes,alt_text,source_url,license,rights_holder,caption,rights_expires_on,rights_consent_status,font_weight,font_style,created_at,archived_at FROM media WHERE id=? AND site_id=? LIMIT 1'
      ).bind(id,siteId).first<MediaRow>();
      if (!existing) return error('MEDIA_NOT_FOUND',404);
      if (Boolean(existing.archived_at)===archived) return ok({id,archived,changed:false});
      if (archived) {
        const report=await mediaUsage(request,env,siteId,id,grant.id,context?.fence);
        if (!report.ok) return report.status===401||report.status===403?report:error('MEDIA_USAGE_INCOMPLETE',409);
        const data=await report.json() as {data?:{complete?:boolean;references?:unknown[]}};
        if (!data.data?.complete) return error('MEDIA_USAGE_INCOMPLETE',409);
        if (data.data.references?.length) return error('MEDIA_ASSET_IN_USE',409);
        // Atomic predicates cover both page and library snapshots, including
        // private/archived templates and historical component revisions.
        const libraryFence=context?.fence??await editorLibrarySessionFence(request,env,siteId,grant.id);
        if(libraryFence instanceof Response)return libraryFence;
        let changed;
        try { changed=await env.DB.prepare(
          "UPDATE media SET archived_at=CURRENT_TIMESTAMP WHERE id=? AND site_id=? AND archived_at IS NULL "+
          "AND NOT EXISTS (SELECT 1 FROM pages p WHERE p.site_id=? AND ("+mediaReferenceSql("p.content_json","?")+" OR "+mediaReferenceSql("p.published_content_json","?")+")) "+
          "AND NOT EXISTS (SELECT 1 FROM editor_revisions er JOIN pages p ON p.id=er.page_id WHERE p.site_id=? AND "+mediaReferenceSql("er.document_json","?")+")"+SCHEDULE_ARTWORK_ARCHIVE_GUARD+mediaLibraryArchiveGuard('media')+` AND ${libraryFence.sql}`
        ).bind(id,siteId,siteId,id,id,id,id,siteId,id,id,...libraryFence.args).run(); }
        catch {return error('MEDIA_USAGE_INCOMPLETE',409);}
        if (Number(changed.meta?.changes??0)!==1) {const denied=await libraryFence.denial();if(denied)return denied;return error('MEDIA_ASSET_IN_USE',409);}
      } else {
        let present:unknown;
        try { present=await env.MEDIA.get(existing.object_key); }
        catch { return error('MEDIA_STORAGE_FAILED',503); }
        if (!present) return error('MEDIA_OBJECT_MISSING',409);
        const changed=await env.DB.prepare(
          `UPDATE media SET archived_at=NULL WHERE id=? AND site_id=? AND archived_at IS NOT NULL AND ${writeFence.sql}`
        ).bind(id,siteId,...writeFence.args).run();
        if (Number(changed.meta?.changes??0)!==1) {const denied=await membershipDeniedAfterRace();if(denied)return denied;return error('MEDIA_ARCHIVE_CONFLICT',409);}
      }
      return ok({id,archived,changed:true});
    }
    const field=Object.keys(body as object)[0],value=(body as Record<string,unknown>)[field];
    if(typeof value!=="string")return error('INVALID_MEDIA_METADATA',400);
    const text=value.trim(),invalid=/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(value);
    const columns={altText:{column:"alt_text",max:500,code:"INVALID_ALT_TEXT"},caption:{column:"caption",max:500,code:"INVALID_MEDIA_CAPTION"},license:{column:"license",max:120,code:"INVALID_MEDIA_LICENSE"},rightsHolder:{column:"rights_holder",max:160,code:"INVALID_MEDIA_RIGHTS_HOLDER"},rightsExpiresOn:{column:"rights_expires_on",max:10,code:"INVALID_MEDIA_RIGHTS_EXPIRES_ON"},rightsConsentStatus:{column:"rights_consent_status",max:16,code:"INVALID_MEDIA_RIGHTS_CONSENT_STATUS"},fontWeight:{column:"font_weight",max:9,code:"INVALID_MEDIA_FONT_WEIGHT"},fontStyle:{column:"font_style",max:6,code:"INVALID_MEDIA_FONT_STYLE"}} as const;
    let column:string,maximum:number,code:string;
    if(field==="sourceUrl"){
      column="source_url";maximum=2048;code="INVALID_MEDIA_SOURCE_URL";
      if(text){try{const source=new URL(text);if(source.protocol!=="https:"||!source.hostname||source.username||source.password)throw new Error();}catch{return error(code,400);}}
    }else if(Object.hasOwn(columns,field)){const spec=columns[field as keyof typeof columns];column=spec.column;maximum=spec.max;code=spec.code;}
    else return error('INVALID_MEDIA_METADATA',400);
    if(value.length>maximum||invalid)return error(code,400);
    if(field==="rightsExpiresOn"&&text){
      if(!/^\d{4}-\d{2}-\d{2}$/.test(text))return error(code,400);
      const parsed=new Date(`${text}T00:00:00.000Z`);
      if(Number.isNaN(parsed.valueOf())||parsed.toISOString().slice(0,10)!==text)return error(code,400);
    }
    if(field==="rightsConsentStatus"&&!['unknown','pending','granted','not_required','revoked'].includes(text))return error(code,400);
    if(field==="fontWeight"&&(!/^(?:[1-9]\d{0,2}|1000)(?: (?:[1-9]\d{0,2}|1000))?$/.test(text)||text.includes(" ")&&Number(text.split(" ")[0])>=Number(text.split(" ")[1])))return error(code,400);
    if(field==="fontStyle"&&!['normal','italic'].includes(text))return error(code,400);
    if(field.startsWith("font")&&!await env.DB.prepare("SELECT id FROM media WHERE id=? AND site_id=? AND mime_type='font/woff2' AND archived_at IS NULL LIMIT 1").bind(id.toLowerCase(),siteId).first())return error("MEDIA_NOT_FOUND",404);
    const result=await env.DB.prepare(`UPDATE media SET ${column}=? WHERE id=? AND site_id=? AND ${writeFence.sql}`).bind(text,id,siteId,...writeFence.args).run();
    if(Number(result.meta?.changes??0)!==1){const denied=await membershipDeniedAfterRace();if(denied)return denied;return error("MEDIA_NOT_FOUND",404);}
    return ok({id,[field]:text});
  }
  if(request.method==="POST"&&url.searchParams.has("collectionId")){
    if(request.headers.get("Origin")!==url.origin||request.headers.get("Sec-Fetch-Site")==="cross-site")return error("INVALID_ORIGIN",403);
    if(url.searchParams.getAll("collectionId").length!==1||!/^application\/json(?:\s*;|$)/i.test(request.headers.get("Content-Type")||""))return error("INVALID_MEDIA_ORGANIZATION",400);
    const collectionId=url.searchParams.get("collectionId")||"";
    if(!MEDIA_ASSET_ID.test(collectionId))return error("INVALID_MEDIA_ORGANIZATION",400);
    let body:unknown;try{body=await request.json();}catch{return error("INVALID_JSON",400);}
    if(!body||typeof body!=="object"||Array.isArray(body)||Object.keys(body).length!==2)return error("INVALID_MEDIA_ORGANIZATION",400);
    const record=body as Record<string,unknown>,assetId=record.assetId;
    if(typeof assetId!=="string"||!MEDIA_ASSET_ID.test(assetId)||typeof record.included!=="boolean")return error("INVALID_MEDIA_ORGANIZATION",400);
    const normalizedCollection=collectionId.toLowerCase(),normalizedAsset=assetId.toLowerCase();
    const [collection,asset]=await Promise.all([
      env.DB.prepare("SELECT id FROM media_collections WHERE id=? AND site_id=? LIMIT 1").bind(normalizedCollection,siteId).first(),
      env.DB.prepare("SELECT id FROM media WHERE id=? AND site_id=? LIMIT 1").bind(normalizedAsset,siteId).first()
    ]);
    if(!collection||!asset)return error("MEDIA_ORGANIZATION_NOT_FOUND",404);
    try{
      if(record.included){
        // HAVING is intentional: this SELECT is aggregate-only, so a failed
        // authorization predicate in WHERE would still produce one row.
        await env.DB.prepare(`INSERT INTO media_collection_assets(site_id,collection_id,asset_id,position) SELECT ?,?,?,COALESCE(MAX(position)+1,0) FROM media_collection_assets WHERE site_id=? AND collection_id=? HAVING ${writeFence.sql} ON CONFLICT(site_id,collection_id,asset_id) DO NOTHING`)
          .bind(siteId,normalizedCollection,normalizedAsset,siteId,normalizedCollection,...writeFence.args).run();
      }else await env.DB.prepare(`DELETE FROM media_collection_assets WHERE site_id=? AND collection_id=? AND asset_id=? AND ${writeFence.sql}`).bind(siteId,normalizedCollection,normalizedAsset,...writeFence.args).run();
      const denied=await membershipDeniedAfterRace();if(denied)return denied;
      return ok({collectionId:normalizedCollection,assetId:normalizedAsset,included:record.included});
    }catch{return error("MEDIA_ORGANIZATION_UNAVAILABLE",503);}
  }
  if (request.method !== "POST") return error("METHOD_NOT_ALLOWED", 405);
  if (request.headers.get("Origin") !== url.origin ||
      request.headers.get("Sec-Fetch-Site") === "cross-site") return error("INVALID_ORIGIN", 403);
  const filename = (url.searchParams.get("name") || "").trim()
    .replace(/[/\\\x00-\x1f\x7f]/g, "_").slice(0, 160);
  if (!filename) return error("INVALID_MEDIA_NAME", 400);
  const body = await boundedBody(request);
  if (!body) return error("MEDIA_SIZE_INVALID", 413);
  const archiveName = /\.lottie$/i.test(filename),riveName=/\.riv$/i.test(filename);
  const file = await normalizedMediaFile(body, archiveName, riveName);
  if (!file || (archiveName && !file.archive) || (riveName && !file.rive)) return error("MEDIA_TYPE_UNSUPPORTED", 415);
  const { bytes, mime } = file;
  const declared = request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase();
  if (file.archive ? !dotLottieUploadMime(declared) : file.rive ? Boolean(declared&&declared!=="application/octet-stream") : declared && declared !== "application/octet-stream" && declared !== mime) {
    return error("MEDIA_TYPE_MISMATCH", 415);
  }
  const id = await fingerprintId(siteId, bytes);
  const matching = await env.DB.prepare(
    "SELECT id,site_id,object_key,original_name,mime_type,size_bytes,alt_text,source_url,license,rights_holder,caption,rights_expires_on,rights_consent_status,font_weight,font_style,created_at,archived_at FROM media WHERE id=? AND site_id=? LIMIT 1"
  ).bind(id,siteId).first<MediaRow>();
  if (matching) {
    const denied=await membershipDeniedAfterRace();
    if(denied)return denied;
    if (matching.archived_at) return error('MEDIA_ARCHIVED_EXISTS',409);
    let same:boolean;
    try {
      same=await sameStoredImage(env, matching, bytes, mime);
    } catch { return error("MEDIA_STORAGE_FAILED", 503); }
    const deniedAfterRead=await membershipDeniedAfterRace();
    if(deniedAfterRead)return deniedAfterRead;
    if (!same) return error("MEDIA_DUPLICATE_CONFLICT", 409);
    return Response.json({ok:true,data:{...dto(matching),duplicate:true}}, {status:200,headers:{"Cache-Control":"no-store"}});
  }
  // Never share an R2 key between requests: only the losing request's object
  // may be deleted when a concurrent INSERT collides on the deterministic ID.
  const key = "sites/" + encodeURIComponent(siteId) + "/media/" + crypto.randomUUID();
  try {
    await env.MEDIA.put(key, bytes, { httpMetadata: { contentType: mime } });
  } catch {
    return error("MEDIA_STORAGE_FAILED", 503);
  }
  let inserted = false,confirmedNoInsert = false;
  try {
    const saved = await env.DB.prepare(
      "INSERT INTO media(id,object_key,original_name,mime_type,size_bytes,alt_text,site_id) " +
      "SELECT ?,?,?,?,?,?,? WHERE " +
      "(SELECT COALESCE(SUM(size_bytes),0) FROM media WHERE site_id=?) + ? <= ? AND " + writeFence.sql
    ).bind(id,key,filename,mime,bytes.byteLength,"",siteId,siteId,bytes.byteLength,siteLimitBytes,...writeFence.args).run();
    inserted = saved.meta?.changes === 1;
    confirmedNoInsert = saved.meta?.changes === 0;
  } catch {
    // The same content may belong to a concurrent winner, or this request's
    // INSERT may have committed despite losing its acknowledgement. Resolve
    // object ownership before any cleanup, even when access was revoked.
  }
  if (!inserted) {
    let existing: MediaRow | null = null;
    try {
      existing = await env.DB.prepare(
        "SELECT id,site_id,object_key,original_name,mime_type,size_bytes,alt_text,source_url,license,rights_holder,caption,rights_expires_on,rights_consent_status,font_weight,font_style,created_at,archived_at FROM media WHERE id=? AND site_id=? LIMIT 1"
      ).bind(id,siteId).first<MediaRow>();
    } catch {
      // If the INSERT result and ownership lookup are both uncertain, deleting
      // the object can leave a committed (even published) asset permanently
      // broken. Keep it as a candidate for the existing read-only orphan audit.
      if(confirmedNoInsert)await removeOrphan(env,key);
      return await membershipDeniedAfterRace() ?? error("MEDIA_METADATA_FAILED",503);
    }
    const ownsObject=existing?.object_key===key;
    // An existing row with a different object key is the concurrent winner.
    // A confirmed zero-row write also proves that our unique key is unused.
    // An ambiguous write with no visible row is not evidence for deletion.
    if(!ownsObject&&(existing||confirmedNoInsert))await removeOrphan(env,key);
    const denied=await membershipDeniedAfterRace();
    if(denied)return denied;
    if (existing) {
      // Preserve an owned object even if the asset was concurrently archived.
      if (existing.archived_at) return error('MEDIA_ARCHIVED_EXISTS',409);
      if (ownsObject) {
        return Response.json({ok:true,data:{...dto(existing),duplicate:false}}, {status:201,headers:{"Cache-Control":"no-store"}});
      }
      let same:boolean;
      try {same=await sameStoredImage(env, existing, bytes, mime);}
      catch {return error("MEDIA_METADATA_FAILED",503);}
      const deniedAfterRead=await membershipDeniedAfterRace();
      if(deniedAfterRead)return deniedAfterRead;
      if (!same) return error("MEDIA_DUPLICATE_CONFLICT", 409);
      return Response.json({ok:true,data:{...dto(existing),duplicate:true}}, {status:200,headers:{"Cache-Control":"no-store"}});
    }
    // Either quota rejection or a DB failure. Do not claim quota exhaustion
    // until the condition can actually be verified.
    try {
      const usage=await env.DB.prepare(
        "SELECT COALESCE(SUM(size_bytes),0) AS total FROM media WHERE site_id=?"
      ).bind(siteId).first<{total:number}>();
      if (Number(usage?.total??0)+bytes.byteLength>siteLimitBytes) return error("MEDIA_QUOTA_EXCEEDED",409);
    } catch { /* Report metadata failure below. */ }
    return error("MEDIA_METADATA_FAILED",503);
  }
  const denied=await membershipDeniedAfterRace();
  if(denied)return denied;
  return Response.json({ ok: true, data: {
    id, name: filename, mimeType: mime, sizeBytes: bytes.byteLength, altText: "", fontWeight:"400",fontStyle:"normal",duplicate:false,
    previewUrl: "/api/admin/media?id=" + encodeURIComponent(id)
  } }, { status: 201, headers: { "Cache-Control": "no-store" } });
}

/** Public delivery is granted only while an active published page in this site references the asset. */
export async function publishedMediaRoute(request: Request, env: Env, siteId: string, assetId: string): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") return error("METHOD_NOT_ALLOWED", 405);
  const allowedOrigins = await mediaUrlOrigins(env, siteId, new URL(request.url).origin);
  if (!allowedOrigins) return error("MEDIA_NOT_FOUND", 404);
  // safeMediaUrl and the reference scanner accept a media pathname with a
  // trailing slash. Normalize the route suffix identically before lookup so
  // a renderer-valid reference is not protected from archival but then 404s.
  const normalizedAssetId = assetId.replace(/\/+$/, "").toLowerCase();
  if (!MEDIA_ASSET_ID.test(normalizedAssetId) || !env.MEDIA) return error("MEDIA_NOT_FOUND", 404);
  const row = await env.DB.prepare(
    "SELECT id,site_id,object_key,original_name,mime_type,size_bytes,alt_text,source_url,license,rights_holder,caption,rights_expires_on,rights_consent_status,font_weight,font_style,created_at,archived_at FROM media WHERE id=? AND site_id=? LIMIT 1"
  ).bind(normalizedAssetId, siteId).first<MediaRow>();
  if (!row || row.archived_at || !(PUBLIC_MEDIA_MIMES as readonly string[]).includes(row.mime_type)) return error("MEDIA_NOT_FOUND", 404);
  // The owner's approved SANCI wordmark is a canonical-site public shell asset.
  // It is not page content, so authorizing it cannot depend on a page Publish.
  // Scope the one explicit identity asset to the default site only. All other
  // media retain the existing published-page reference check.
  let allowed = siteId === DEFAULT_SITE_ID && normalizedAssetId === "67045b51-9df7-45b0-a426-6b015ab985f1" && row.mime_type === "image/png";
  if (!allowed && !siteId.startsWith("creator_") && row.mime_type.startsWith("image/")) {
    // Self-service Creator events are admin-only until explicit publication is available.
    // Schedule item media is a live domain record, independent from Page Model
    // publication. Only an active event on this exact site can expose its image.
    const scheduled = await env.DB.prepare(
      `SELECT e.id FROM schedule_items e
       INNER JOIN site_settings artwork ON artwork.key=('schedule-artwork:' || e.site_id || ':' || e.id)
       WHERE e.site_id=? AND ${SCHEDULE_ARTWORK_ASSET_MATCH} LIMIT 1`
    ).bind(siteId, normalizedAssetId).first<{ id: string }>();
    allowed = Boolean(scheduled);
  }
  if (!allowed) {
    const pages = await env.DB.prepare(
      `SELECT id,published_content_json FROM pages WHERE site_id=? AND archived_at IS NULL AND is_published=1 AND published_content_json IS NOT NULL AND ${mediaReferenceSql("published_content_json","?")} ORDER BY id LIMIT ${MAX_PUBLIC_MEDIA_SNAPSHOTS}`
    ).bind(siteId, normalizedAssetId, normalizedAssetId).all<{ id: string; published_content_json: string }>();
    const scan: AssetReferenceScanStatus = { complete: true, visited: 0 };
    for (const page of pages.results) {
      if (!scan.complete) break;
      try {
        const document=JSON.parse(page.published_content_json),registry=readableAuthoredBreakpointContext(document,page.id,siteId);
        if(registry){
          // The exact published registry must belong to the still-live row
          // and immutable revision, not a stale or unrelated snapshot.
          const exact=await env.DB.prepare(`SELECT er.version AS version FROM pages p JOIN editor_revisions er ON er.id=p.published_revision_id AND er.page_id=p.id WHERE p.id=? AND p.site_id=? AND p.is_published=1 AND p.archived_at IS NULL AND p.published_content_json=? AND er.document_json=p.published_content_json LIMIT 1`).bind(page.id,siteId,page.published_content_json).first<{version:number}>();if(!exact||exact.version!==document.revision||exact.version!==document.pages?.[page.id]?.revision)continue;
        }
        if (documentAssetReferences(page.published_content_json, page.id, normalizedAssetId, true, row.mime_type, scan, allowedOrigins,registry).length) {
          allowed = true;
          break;
        }
      } catch { /* Invalid published snapshots never grant media access. */ }
    }
  }
  if (!allowed) return error("MEDIA_NOT_FOUND", 404);
  if (new URL(request.url).searchParams.get("fontDescriptor") === "1") {
    if (new URL(request.url).searchParams.getAll("fontDescriptor").length !== 1 || row.mime_type !== "font/woff2") return error("MEDIA_NOT_FOUND",404);
    return Response.json({ok:true,data:{id:row.id,fontWeight:row.font_weight??"400",fontStyle:row.font_style??"normal"}},{headers:{"Cache-Control":"public, max-age=300, s-maxage=300"}});
  }
  let objectSize = row.size_bytes;
  let body: ReadableStream | null = null;
  if (request.method === "HEAD") {
    const metadata = await env.MEDIA.head(row.object_key);
    if (!metadata) return error("MEDIA_OBJECT_MISSING", 404);
    objectSize = metadata.size;
  } else {
    const object = await env.MEDIA.get(row.object_key);
    if (!object) return error("MEDIA_OBJECT_MISSING", 404);
    objectSize = object.size;
    body = object.body;
  }
  const headers = new Headers({
    "Content-Type": row.mime_type,
    "Cache-Control": "public, max-age=300, s-maxage=300",
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": "inline",
    "Content-Length": String(objectSize)
  });
  if(row.mime_type==="image/svg+xml"||row.mime_type==="application/json"||row.mime_type==="application/octet-stream")headers.set("Content-Security-Policy","default-src 'none'; script-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
  return new Response(body, { headers });
}
