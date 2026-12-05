import { DEFAULT_SITE_ID } from "../../core/site-context";
import { normalizeEditorDocument } from "../../core/page-model";
import { validatePublishDocument } from "../../core/editor-validation";
import { SANCI_BRAND_ROUTES, SANCI_SITE_SHELL_SLUG, sanciRouteForPath, sanciRouteForSlug, sanciPageRoute, isSanciSiteShell,
 type SanciBrandRoute } from "../../../public/editor-v2/core/sanci-brand-routes.js";
import type { Env } from "../../types/env";

// One canonical route manifest shared with the Editor. Published opt-in is
// separately gated; the existing static edition remains the fail-safe.
export const SANCI_BRAND_PATHS=Object.freeze(SANCI_BRAND_ROUTES.map(route=>route.path));
export type PublishedSanciRoute=Readonly<{slug:string;path:string;title:string;description:string}>;
type PublishedRow={id:string;published_slug:string;published_title:string|null;published_description:string|null;published_content_json:string|null};

/** One indexed, published-only SELECT. The DB owns the site identity and
 * the public slug; the exact published Page Model must independently match.
 * No draft column or historical revision is read, and a DB/validation failure
 * is indistinguishable from no opt-in. */
async function readPublishedOptIn(env:Env,siteId:string,slug:string){
 if(siteId!==DEFAULT_SITE_ID)return null;
 try{
  const row=await env.DB.prepare(
   "SELECT id,published_slug,published_title,published_description,published_content_json FROM pages WHERE site_id=? AND published_slug=? AND archived_at IS NULL AND is_published=1 LIMIT 1"
  ).bind(siteId,slug).first<PublishedRow>();
  const json=row?.published_content_json;
  if(!row||row.published_slug!==slug||typeof json!=="string"||!json||json.length>180000||new TextEncoder().encode(json).length>180000)return null;
  const raw=JSON.parse(json);
  // Only an explicitly authored v2 document can opt in. Legacy converters
  // are not permitted to manufacture an opt-in from stale metadata.
  if(raw?.type!=="sanci-page-document"||raw.schemaVersion!==1||raw.siteId!==siteId)return null;
  const document=normalizeEditorDocument(raw,row.id,row.published_title??"",row.published_slug,row.published_description??"");
  const page=document?.pages?.[row.id];
  if(!page||page.settings?.access!=="public"||!page.nodes?.[page.rootId]||page.nodes[page.rootId].type!=="root"||validatePublishDocument(document,row.id))return null;
  return {row,page};
 }catch{return null;}
}
export async function publishedSanciRoute(env:Env,siteId:string,route:SanciBrandRoute):Promise<PublishedSanciRoute|null>{
 if(siteId!==DEFAULT_SITE_ID||sanciRouteForSlug(route.slug)!==route)return null;
 const result=await readPublishedOptIn(env,siteId,route.slug);
 if(!result||sanciPageRoute(result.page,siteId)!==route)return null;
 const row=result.row;
 return {slug:route.slug,path:route.path,title:typeof row.published_title==="string"?row.published_title.slice(0,160):"",
  description:typeof row.published_description==="string"?row.published_description.slice(0,500):""};
}
export async function publishedSanciShell(env:Env,siteId:string):Promise<boolean>{
 const result=await readPublishedOptIn(env,siteId,SANCI_SITE_SHELL_SLUG);
 return Boolean(result&&isSanciSiteShell(result.page,siteId));
}
const methodAllowed=(request:Request)=>request.method==="GET"||request.method==="HEAD";
const methodDenied=()=>new Response("Method Not Allowed",{status:405,headers:{Allow:"GET, HEAD"}});
const redirect=(destination:string)=>new Response(null,{status:308,headers:{Location:destination,"Cache-Control":"no-store"}});
type RenderPublished=(projection:PublishedSanciRoute)=>Promise<Response>;
export async function sanciBrandEdition(request:Request,env:Env,siteId:string,preview:boolean,renderPublished?:RenderPublished):Promise<Response|null>{
 const url=new URL(request.url);
 if(url.pathname==="/_sanci-v3-pages"||url.pathname.startsWith("/_sanci-v3-pages/")){
  return new Response("Not Found",{status:404,headers:{"X-Robots-Tag":"noindex","Cache-Control":"no-store"}});
 }
 if(preview||siteId!==DEFAULT_SITE_ID)return null;

 // A published opted-in alias redirects to its single canonical URL. An
 // ordinary page with that slug but without the marker is still /p content.
 const alias=/^\/p\/([^/]+)\/*$/.exec(url.pathname);
 if(alias){
  let slug:string;
  try{slug=decodeURIComponent(alias[1]);}catch{return null;}
  if(slug===SANCI_SITE_SHELL_SLUG){
   if(!await publishedSanciShell(env,siteId))return null;
   if(!methodAllowed(request))return methodDenied();
   return redirect("/"+url.search);
  }
  const route=sanciRouteForSlug(slug);
  if(!route||!await publishedSanciRoute(env,siteId,route))return null;
  if(!methodAllowed(request))return methodDenied();
  return redirect(route.path+url.search);
 }

 const path=url.pathname==="/index.html"?"/":url.pathname.replace(/\/+$/,"")+"/";
 const retiredVideoDirectory=path==="/videok/",route=sanciRouteForPath(path);
 if(!route&&!retiredVideoDirectory)return null;
 if(!methodAllowed(request))return methodDenied();
 // Keep old bookmarks without indexing another, duplicate video destination.
 if(retiredVideoDirectory)return redirect("/twitch/");
 if(url.pathname!==path)return redirect(path+url.search);
 if(route&&renderPublished){
  const projection=await publishedSanciRoute(env,siteId,route);
  if(projection)try{
   const rendered=await renderPublished(projection);
   if(rendered.ok){
    const headers=new Headers(rendered.headers);
    headers.set("X-SANCI-Edition","visual-editor-v2");headers.set("Cache-Control","no-store");
    return new Response(request.method==="HEAD"?null:rendered.body,{status:rendered.status,headers});
   }
  }catch{/* Preserve the proven static edition if the dynamic shell fails. */}
 }
 const assetPath="/_sanci-v3-pages/"+(path==="/"?"home":path.slice(1,-1))+".page";
 const asset=await env.ASSETS.fetch(new Request(new URL(assetPath,url),{method:request.method}));
 if(!asset.ok)return path==="/"?null:new Response("Az oldal átmenetileg nem elérhető.",{status:503,headers:{"Cache-Control":"no-store"}});
 return new Response(request.method==="HEAD"?null:asset.body,{
  headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"public, max-age=60","X-Content-Type-Options":"nosniff","Referrer-Policy":"strict-origin-when-cross-origin","X-SANCI-Edition":"dark-depth-v3"}
 });
}
