import { SANCI_BRAND_PATHS, publishedSanciRoute, publishedSanciShell } from "./sanci-brand";
import { SANCI_SITE_SHELL_SLUG, sanciRouteForSlug } from "../../../public/editor-v2/core/sanci-brand-routes.js";
import type { Env } from "../../types/env";
import { getCanonicalSiteContext } from "../../core/site-context";

const validSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const creatorSlug = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const xmlEscape = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

export async function sitemapRoute(request: Request, env: Env, siteId = getCanonicalSiteContext().siteId): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method Not Allowed", { status: 405 });
  const origin = new URL(request.url).origin;
  try {
    const locations = siteId === getCanonicalSiteContext().siteId ? SANCI_BRAND_PATHS.map(path=>origin+path) : [origin + "/"];
    let afterSlug = "";
    let complete = false;
    // Keyset pagination keeps the sitemap complete beyond the first 1000 pages.
    // The sitemap protocol permits at most 50,000 URLs, including the home page.
    for (let batch = 0; batch < 50; batch++) {
      const pages = await env.DB.prepare(
        "SELECT published_slug FROM pages WHERE site_id=? AND archived_at IS NULL AND is_published=1 AND published_slug IS NOT NULL AND published_slug>? ORDER BY published_slug ASC LIMIT 1000"
      ).bind(siteId, afterSlug).all<{ published_slug: string }>();
      for (const page of pages.results) {
        if (!validSlug.test(page.published_slug)) continue;
        // The 29 fixed paths are already listed once. Only genuinely published
        // opt-in aliases (and the private-to-renderer site shell) are redirects.
        // Ordinary/invalid reserved slugs keep their normal /p/ sitemap entries.
        if(siteId===getCanonicalSiteContext().siteId){
          const route=sanciRouteForSlug(page.published_slug);
          if(route&&await publishedSanciRoute(env,siteId,route))continue;
          if(page.published_slug===SANCI_SITE_SHELL_SLUG&&await publishedSanciShell(env,siteId))continue;
        }
        locations.push(origin + "/p/" + encodeURIComponent(page.published_slug));
      }
      if (pages.results.length < 1000) { complete = true; break; }
      afterSlug = pages.results[pages.results.length - 1].published_slug;
    }
    if (!complete || locations.length > 50000) throw new Error("SITEMAP_LIMIT_EXCEEDED");
    if(siteId===getCanonicalSiteContext().siteId&&origin===env.CREATOR_SIGNUP_ORIGIN){
      const available=50000-locations.length;
      const creatorPages=await env.DB.prepare(`
        SELECT s.slug AS creator_slug,p.published_slug FROM pages p
        JOIN sites s ON s.id=p.site_id AND s.status='active'
        JOIN editor_revisions r ON r.page_id=p.id AND r.id=p.published_revision_id
        WHERE s.id GLOB 'creator_*' AND p.archived_at IS NULL AND p.is_published=1
          AND p.published_slug IS NOT NULL AND p.published_content_json IS NOT NULL
          AND EXISTS(SELECT 1 FROM audit_log a WHERE a.entity_id=s.id AND a.action='creator.register')
        ORDER BY s.slug,p.published_slug LIMIT ?
      `).bind(available+1).all<{creator_slug:string;published_slug:string}>();
      if(creatorPages.results.length>available)throw new Error("SITEMAP_LIMIT_EXCEEDED");
      for(const row of creatorPages.results){
        if(!creatorSlug.test(row.creator_slug)||row.creator_slug.length<3||row.creator_slug.length>32||
           !creatorSlug.test(row.published_slug)||row.published_slug.length>48)continue;
        locations.push(origin+'/'+row.creator_slug+(row.published_slug==='kezdolap'?'':'/'+row.published_slug));
      }
    }

    const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      locations.map(location => "  <url><loc>" + xmlEscape(location) + "</loc></url>").join("\n") +
      "\n</urlset>\n";
    return new Response(request.method === "HEAD" ? null : xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=300" } });
  } catch {
    return new Response("Sitemap temporarily unavailable", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}

export function robotsRoute(request: Request): Response {
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method Not Allowed", { status: 405 });
  const origin = new URL(request.url).origin;
  const body = "User-agent: *\nDisallow: /admin\nDisallow: /api/\nSitemap: " + origin + "/sitemap.xml\n";
  return new Response(request.method === "HEAD" ? null : body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=300" } });
}
