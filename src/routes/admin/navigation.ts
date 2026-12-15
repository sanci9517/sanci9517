import { error, ok } from "../../core/response";
import { footerNavigationRoute } from "./footer-navigation";
import { auditStatement } from "../../core/audit";
import { getAuthenticatedUser, hasRole, type AuthUser } from "../../core/auth/require-auth";
import { requireSiteGrant } from "../../core/auth/site-access";
import { tenantMutationFence } from "../../core/auth/tenant-mutation-fence";
import { DEFAULT_SITE_ID } from "../../core/site-context";
import type { Env } from "../../types/env";

type NavItem = {
  id: string;
  type: "page" | "external";
  pageId?: string;
  url?: string;
  label?: string;
  children: NavItem[];
};
type NavTree = { schemaVersion: 1; items: NavItem[] };
type PageRow = { id: string; title: string; slug: string; published_title: string | null; published_slug: string | null; is_published: number };
type NavRow = { draft_json: string; published_json: string; revision: number; published_revision: number };

function parse(value: string): unknown {
  try { return JSON.parse(value); } catch { return null; }
}

export function validateTree(value: unknown): { tree?: NavTree; pageIds: string[]; code?: string } {
  if (!value || typeof value !== "object") return { pageIds: [], code: "INVALID_NAVIGATION" };
  const root = value as Record<string, unknown>;
  if (root.schemaVersion !== 1 || !Array.isArray(root.items)) return { pageIds: [], code: "INVALID_NAVIGATION" };
  const ids = new Set<string>();
  const pageIds: string[] = [];
  let count = 0;

  const walk = (items: unknown[], depth: number): NavItem[] | null => {
    if (depth > 5) return null;
    const result: NavItem[] = [];
    for (const candidate of items) {
      if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return null;
      const item = candidate as Record<string, unknown>;
      if (typeof item.id !== "string" || item.id.length < 1 || item.id.length > 128 || ids.has(item.id)) return null;
      if (!Array.isArray(item.children)) return null;
      if (item.label !== undefined && typeof item.label !== "string") return null;
      ids.add(item.id);
      if (++count > 100) return null;
      const children = walk(item.children, depth + 1);
      if (!children) return null;
      const label = typeof item.label === "string" ? item.label.trim() : undefined;
      if (label !== undefined && (!label || label.length > 80)) return null;

      if (item.type === "page") {
        if (typeof item.pageId !== "string" || !item.pageId || item.pageId.length > 128 || item.url !== undefined) return null;
        pageIds.push(item.pageId);
        result.push({ id: item.id, type: "page", pageId: item.pageId, ...(label ? { label } : {}), children });
      } else if (item.type === "external") {
        if (typeof item.url !== "string" || item.url.length > 2048 || typeof item.label !== "string") return null;
        let normalizedUrl = "";
        try {
          const url = new URL(item.url);
          if (url.protocol !== "https:" || !url.hostname || url.username || url.password) return null;
          normalizedUrl = url.href;
        } catch { return null; }
        result.push({ id: item.id, type: "external", url: normalizedUrl, label: label ?? item.label.trim(), children });
        if (!result[result.length - 1].label) return null;
      } else return null;
    }
    return result;
  };

  const items = walk(root.items, 1);
  if (!items) return { pageIds: [], code: "INVALID_NAVIGATION" };
  return { tree: { schemaVersion: 1, items }, pageIds };
}

function parseTree(value: string): NavTree | null {
  const parsed = parse(value);
  return validateTree(parsed).tree ?? null;
}

type CreatorNavigationAccess={user:{id:string};fence:{sql:string;args:string[]};denial:()=>Promise<Response|null>};
const emptyNav=JSON.stringify({schemaVersion:1,items:[]});
const virtualNav=():NavRow=>({draft_json:emptyNav,published_json:emptyNav,revision:1,published_revision:1});
async function adminNavigationRouteImpl(request: Request, env: Env, siteId: string, context?:CreatorNavigationAccess): Promise<Response> {
  if (!siteId || !siteId.trim()) return error("SITE_CONTEXT_INVALID", 403);
  let user: Pick<AuthUser,"id">;
  const membershipEnforced = env.SITE_MEMBERSHIP_ENFORCEMENT === "enabled";
  if(context){
    if(!membershipEnforced||siteId===DEFAULT_SITE_ID||!siteId.startsWith("creator_"))return error("SITE_ACCESS_DENIED",403);
    const denied=await context.denial();if(denied)return denied;
    user=context.user;
  }else if (membershipEnforced) {
    const grant = await requireSiteGrant(request, env, siteId, "editor");
    if (grant instanceof Response) return grant;
    user = grant.user;
  } else {
    // The former global editor role applies only to the original webhely.
    if (siteId !== DEFAULT_SITE_ID) return error("SITE_ACCESS_DENIED", 403);
    const legacyUser = await getAuthenticatedUser(request, env);
    if (!legacyUser) return error("UNAUTHORIZED", 401, "Authentication required");
    if (!hasRole(legacyUser, "editor")) return error("FORBIDDEN", 403, "Editor role required");
    user = legacyUser;
  }
  const writeFence = context?.fence??tenantMutationFence(siteId, user.id, "editor", membershipEnforced);
  const membershipDeniedAfterRace = async (): Promise<Response | null> => {
    if(context)return context.denial();
    if (!membershipEnforced) return null;
    const current = await requireSiteGrant(request, env, siteId, "editor");
    return current instanceof Response ? current : null;
  };

  const placement=new URL(request.url).searchParams;
  if(placement.size){
    if(placement.size!==1||placement.get("placement")!=="footer")return error("INVALID_NAVIGATION_PLACEMENT",400);
    return footerNavigationRoute(request,env,siteId,user.id,writeFence,membershipDeniedAfterRace,validateTree);
  }
  if (request.method === "GET") {
    const stored = await env.DB.prepare("SELECT draft_json,published_json,revision,published_revision FROM site_navigation WHERE site_id=? LIMIT 1").bind(siteId).first<NavRow>();
    const row=stored??(context?virtualNav():null);
    if (!row) return error("NAVIGATION_NOT_INITIALIZED", 503, "A navigációs adattár még nincs inicializálva.");
    const pages = await env.DB.prepare("SELECT id,title,slug,published_title,published_slug,is_published FROM pages WHERE archived_at IS NULL AND site_id=? ORDER BY sort_order,id").bind(siteId).all<PageRow>();
    return ok({ siteId, ownerUserId: user.id, draft: parseTree(row.draft_json), published: parseTree(row.published_json), revision: row.revision, publishedRevision: row.published_revision,
      pages: pages.results.map(page => ({ id: page.id, title: page.title, slug: page.slug, isPublished: Boolean(page.is_published), publishedTitle: page.published_title, publishedSlug: page.published_slug })) });
  }

  if (request.method !== "PUT" && request.method !== "POST") return error("METHOD_NOT_ALLOWED", 405);
  let body: Record<string, unknown>;
  try {
    const value = await request.json();
    if (!value || typeof value !== "object" || Array.isArray(value)) return error("INVALID_JSON", 400);
    body = value as Record<string, unknown>;
  } catch { return error("INVALID_JSON", 400); }

  // Context-aware admin clients must not write a draft loaded by another actor or site.
  if (context || "expectedOwnerId" in body || "expectedSiteId" in body) {
    if (body.expectedOwnerId !== user.id || body.expectedSiteId !== siteId) return error("NAVIGATION_CONTEXT_CHANGED", 409);
    if (request.headers.get("Origin") !== new URL(request.url).origin || request.headers.get("Sec-Fetch-Site") === "cross-site") return error("INVALID_ORIGIN", 403);
  }
  if (request.method === "POST" && body.action !== "publish") return error("INVALID_NAVIGATION_ACTION", 400, "Ismeretlen navigációs művelet.");

  const expectedRevision = Number(body.expectedRevision);
  if (!Number.isInteger(expectedRevision) || expectedRevision < 1) return error("EXPECTED_REVISION_REQUIRED", 428);
  const stored = await env.DB.prepare("SELECT draft_json,published_json,revision,published_revision FROM site_navigation WHERE site_id=? LIMIT 1").bind(siteId).first<NavRow>();
  const row=stored??(context?virtualNav():null);
  if (!row) return error("NAVIGATION_NOT_INITIALIZED", 503, "A navigációs adattár még nincs inicializálva.");
  if (row.revision !== expectedRevision) return error("REVISION_CONFLICT", 409, "A navigáció időközben módosult. Töltsd újra a legfrissebb verziót.");

  if (request.method === "PUT") {
    const checked = validateTree(body.tree);
    if (!checked.tree) return error(checked.code ?? "INVALID_NAVIGATION", 400, "A navigációs fa szerkezete hibás.");
    const pages = await env.DB.prepare("SELECT id FROM pages WHERE archived_at IS NULL AND site_id=?").bind(siteId).all<{ id: string }>();
    const pageIds = new Set(pages.results.map(page => page.id));
    if (checked.pageIds.some(id => !pageIds.has(id))) return error("NAVIGATION_TARGET_NOT_FOUND", 400, "A navigáció olyan oldalt céloz, amely nem ezen a webhelyen található.");
    const nextRevision = expectedRevision + 1;
    if (JSON.stringify(checked.tree).length > 180_000) return error("NAVIGATION_TOO_LARGE", 400, "A navigációs fa túl nagy a mentéshez.");
    const result = await env.DB.batch([
      !stored&&context
        ?env.DB.prepare(`INSERT INTO site_navigation(site_id,draft_json,published_json,revision,published_revision) SELECT ?,?,?,?,1 WHERE ${writeFence.sql} ON CONFLICT(site_id) DO NOTHING`).bind(siteId,JSON.stringify(checked.tree),emptyNav,nextRevision,...writeFence.args)
        :env.DB.prepare(`UPDATE site_navigation SET draft_json=?,revision=?,updated_at=CURRENT_TIMESTAMP WHERE site_id=? AND revision=? AND ${writeFence.sql}`).bind(JSON.stringify(checked.tree), nextRevision, siteId, expectedRevision, ...writeFence.args),
      env.DB.prepare(`INSERT INTO audit_log (id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes()=1 AND ${writeFence.sql}`).bind(crypto.randomUUID(), user.id, "navigation.update", "site", siteId, JSON.stringify({ oldRevision: expectedRevision, revision: nextRevision, itemCount: checked.pageIds.length }), ...writeFence.args)
    ]);
    if (Number(result[0]?.meta?.changes ?? 0) !== 1) { const denied = await membershipDeniedAfterRace(); if (denied) return denied; return error("REVISION_CONFLICT", 409, "A navigáció időközben módosult. Töltsd újra a legfrissebb verziót."); }
    const denied = await membershipDeniedAfterRace(); if (denied) return denied;
    return ok({ draft: checked.tree, revision: nextRevision, publishedRevision: row.published_revision });
  }

  if(context&&!stored)return error("NAVIGATION_NOT_INITIALIZED",409,"Először mentsd a menü piszkozatát.");
  const tree = parseTree(row.draft_json);
  if (!tree) return error("INVALID_NAVIGATION", 409, "A mentett navigációs fa sérült.");
  const references: string[] = [];
  const collect = (items: NavItem[]) => items.forEach(item => { if (item.type === "page" && item.pageId) references.push(item.pageId); collect(item.children); });
  collect(tree.items);
  const pages = await env.DB.prepare("SELECT id,is_published,published_slug FROM pages WHERE archived_at IS NULL AND site_id=?").bind(siteId).all<{ id: string; is_published: number; published_slug: string | null }>();
  const byId = new Map(pages.results.map(page => [page.id, page]));
  if (references.some(id => !byId.get(id)?.is_published || !byId.get(id)?.published_slug)) return error("NAVIGATION_TARGET_UNPUBLISHED", 409, "Csak létező és publikált oldal tehető közzétett navigációba.");

  const result = await env.DB.batch([
    env.DB.prepare(`UPDATE site_navigation SET published_json=draft_json,published_revision=revision,updated_at=CURRENT_TIMESTAMP WHERE site_id=? AND revision=? AND ${writeFence.sql}${context?" AND NOT EXISTS(SELECT 1 FROM json_tree(draft_json) j WHERE j.key='pageId' AND j.type='text' AND NOT EXISTS(SELECT 1 FROM pages p JOIN editor_revisions r ON r.page_id=p.id AND r.id=p.published_revision_id WHERE p.id=j.value AND p.site_id=site_navigation.site_id AND p.archived_at IS NULL AND p.is_published=1 AND p.published_slug IS NOT NULL AND p.published_content_json IS NOT NULL))":""}`).bind(siteId, expectedRevision, ...writeFence.args),
    env.DB.prepare(`INSERT INTO audit_log (id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes()=1 AND ${writeFence.sql}`).bind(crypto.randomUUID(), user.id, "navigation.publish", "site", siteId, JSON.stringify({ revision: expectedRevision }), ...writeFence.args)
  ]);
  if (Number(result[0]?.meta?.changes ?? 0) !== 1) { const denied = await membershipDeniedAfterRace(); if (denied) return denied; return error("REVISION_CONFLICT", 409, "A navigáció időközben módosult. Töltsd újra a legfrissebb verziót."); }
  const denied = await membershipDeniedAfterRace(); if (denied) return denied;
  return ok({ published: true, revision: expectedRevision, publishedRevision: expectedRevision });
}

export async function adminNavigationRoute(request:Request,env:Env,siteId=DEFAULT_SITE_ID,context?:CreatorNavigationAccess):Promise<Response>{
 try{return await adminNavigationRouteImpl(request,env,siteId,context)}catch(e){
  if(String(e).includes('NAVIGATION_TARGET_ARCHIVED'))return error('NAVIGATION_TARGET_ARCHIVED',409,'Archivált oldal nem szerepelhet a navigációban. Töltsd újra az oldallistát.');
  throw e;
 }
}
