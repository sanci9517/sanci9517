import { error, ok } from "../../core/response";
import {readFooter} from "../../core/footer-navigation";
import { getCanonicalSiteContext } from "../../core/site-context";
import type { Env } from "../../types/env";

type NavItem = { id: string; type: "page" | "external"; pageId?: string; url?: string; label?: string; children: NavItem[] };
type PageRow = { id: string; published_slug: string; published_title: string };

function noStore(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "no-store");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function parseTree(value: string): NavItem[] | null {
  try {
    const parsed = JSON.parse(value);
    if (!parsed || parsed.schemaVersion !== 1 || !Array.isArray(parsed.items)) return null;
    return parsed.items as NavItem[];
  } catch { return null; }
}

export async function publicNavigationRoute(env: Env, siteId = getCanonicalSiteContext().siteId, creatorSlug?:string,placement:"header"|"footer"="header"): Promise<Response> {
  if(creatorSlug!==undefined&&( !siteId.startsWith('creator_')||!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(creatorSlug)||creatorSlug.length>32))return noStore(error('NAVIGATION_NOT_FOUND',404));
  const footer=placement==='footer'?await readFooter(env,siteId):null;
  if(footer&&!footer.snapshot)return noStore(error("NAVIGATION_INVALID",503));
  const row = footer?{published_json:JSON.stringify(footer.snapshot!.published)}:await env.DB.prepare("SELECT published_json FROM site_navigation WHERE site_id=? LIMIT 1").bind(siteId).first<{ published_json: string }>();
  if (!row) return noStore(error("NAVIGATION_NOT_FOUND", 404));
  const items = parseTree(row.published_json);
  if (!items) return noStore(error("NAVIGATION_INVALID", 503, "A közzétett navigáció jelenleg nem érhető el."));
  const pages = await env.DB.prepare(creatorSlug!==undefined||placement==='footer'
    ?"SELECT p.id,p.published_slug,p.published_title FROM pages p JOIN editor_revisions r ON r.id=p.published_revision_id AND r.page_id=p.id WHERE p.archived_at IS NULL AND p.site_id=? AND p.is_published=1 AND p.published_slug IS NOT NULL AND p.published_content_json IS NOT NULL"
    :"SELECT id,published_slug,published_title FROM pages WHERE archived_at IS NULL AND site_id=? AND is_published=1 AND published_slug IS NOT NULL").bind(siteId).all<PageRow>();
  const byId = new Map(pages.results.map(page => [page.id, page]));

  let count=0;
  const project = (nodes: NavItem[],depth=1): unknown[] => depth>4?[]:nodes.flatMap(item => {
    if(!item||++count>100)return [];
    const children = project(Array.isArray(item.children) ? item.children : [],depth+1);
    if (item.type === "page") {
      const page = typeof item.pageId === "string" ? byId.get(item.pageId) : undefined;
      if (!page) return [];
      if(creatorSlug!==undefined&&(!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(page.published_slug)||page.published_slug.length>48))return [];
      const href=creatorSlug===undefined?`/p/${encodeURIComponent(page.published_slug)}`:'/'+creatorSlug+(page.published_slug==='kezdolap'?'':'/'+encodeURIComponent(page.published_slug));
      return [{ id: item.id, type: "page", href, label: item.label || page.published_title, slug: page.published_slug, children }];
    }
    if (item.type === "external" && typeof item.url === "string" && typeof item.label === "string" && item.url.startsWith("https://")) {
      try{const u=new URL(item.url);if(u.protocol!=="https:"||!u.hostname||u.username||u.password)return [];}catch{return [];}
      return [{ id: item.id, type: "external", href: item.url, label: item.label, children }];
    }
    return [];
  });

  return noStore(ok({ items: project(items) }));
}
