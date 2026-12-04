import { DEFAULT_SITE_ID } from "../../core/site-context";
import type { Env } from "../../types/env";

// Published design edition: fixed assets only, not a way to resolve arbitrary
// pages or read unpublished Visual Editor content. The old /p/* URLs remain.
export const SANCI_BRAND_PATHS = Object.freeze([
 "/", "/twitch/", "/youtube/", "/tiktok/", "/adasrend/",
 "/kozosseg/", "/rolam/", "/musorok/", "/naplo/", "/egyuttmukodes/", "/kapcsolat/",
 "/shop/", "/shop/kapucnis/", "/shop/polo/", "/shop/sapka/", "/shop/egerpad/",
 "/shop/matrica/", "/shop/jelveny/", "/shop/bogre/", "/shop/aszi-pluss/",
 "/merch/", "/jatekter/", "/nyeremenyjatek/", "/huseg/",
 "/naplo/egy-valtoztatas/", "/naplo/harom-masodperc/", "/naplo/hearthstone-elso-pakli/",
 "/naplo/indie-elso-este/", "/naplo/duo-jelzes/",
]);
const paths = new Set(SANCI_BRAND_PATHS);
export async function sanciBrandEdition(request: Request, env: Env, siteId: string, preview: boolean): Promise<Response | null> {
 const url = new URL(request.url);
 if (url.pathname === "/_sanci-v3-pages" || url.pathname.startsWith("/_sanci-v3-pages/")) {
  return new Response("Not Found", { status: 404, headers: { "X-Robots-Tag": "noindex", "Cache-Control": "no-store" } });
 }
 if (preview || siteId !== DEFAULT_SITE_ID) return null;
 const path = url.pathname === "/index.html" ? "/" : url.pathname.replace(/\/+$/, "") + "/";
 const retiredVideoDirectory = path === "/videok/";
 if (!paths.has(path) && !retiredVideoDirectory) return null;
 if (request.method !== "GET" && request.method !== "HEAD") {
  return new Response("Method Not Allowed", {status:405,headers:{Allow:"GET, HEAD"}});
 }
 // Keep old bookmarks without indexing another, duplicate video destination.
 if (retiredVideoDirectory) return new Response(null,{status:308,headers:{Location:"/twitch/","Cache-Control":"no-store"}});
 if (url.pathname !== path) return new Response(null,{status:308,headers:{Location:path+url.search,"Cache-Control":"no-store"}});
 const assetPath = "/_sanci-v3-pages/" + (path === "/" ? "home" : path.slice(1,-1)) + ".page";
 const asset = await env.ASSETS.fetch(new Request(new URL(assetPath,url),{method:request.method}));
 if (!asset.ok) return path === "/" ? null : new Response("Az oldal átmenetileg nem elérhető.",{status:503,headers:{"Cache-Control":"no-store"}});
 return new Response(request.method==="HEAD"?null:asset.body,{
  headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"public, max-age=60","X-Content-Type-Options":"nosniff","Referrer-Policy":"strict-origin-when-cross-origin","X-SANCI-Edition":"dark-depth-v3"}
 });
}
