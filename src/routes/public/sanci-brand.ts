import {AUTHORED_BREAKPOINTS_READY,authoredBreakpointReadReady,hasAuthoredBreakpointData,verifiedAuthoredBreakpointContext} from '../../core/authored-breakpoint-security.ts';
import { DEFAULT_SITE_ID } from "../../core/site-context";
import { normalizeEditorDocument } from "../../core/page-model";
import { validatePublishDocument } from "../../core/editor-validation";
import { validatePublicSanciShell } from "../../../public/editor-v2/core/sanci-site-shell.js";
import { SANCI_BRAND_ROUTES, SANCI_SITE_SHELL_SLUG, sanciRouteForPath, sanciRouteForSlug, sanciPageRoute, isSanciSiteShell,
 type SanciBrandRoute } from "../../../public/editor-v2/core/sanci-brand-routes.js";
import { projectPublicPage,projectAuthorizedAuthoredRow } from "./pages";
import type { Env } from "../../types/env";

// One canonical route manifest shared with the Editor. Published opt-in is
// separately gated; the existing static edition remains the fail-safe.
export const SANCI_BRAND_PATHS=Object.freeze(SANCI_BRAND_ROUTES.map(route=>route.path));
export type PublishedSanciRoute=Readonly<{slug:string;path:string;title:string;description:string; snapshot?:Record<string,any>}>;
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
  if(raw?.type!=="sanci-page-document"||raw.schemaVersion!==1||raw.siteId!==siteId||!authoredBreakpointReadReady()&&hasAuthoredBreakpointData(raw,row.id))return null;
  const document=normalizeEditorDocument(raw,row.id,row.published_title??"",row.published_slug,row.published_description??"");
  const page=document?.pages?.[row.id];
  let registry;if(hasAuthoredBreakpointData(raw,row.id)){
    const proof=await projectAuthorizedAuthoredRow(env,siteId,{...row,slug:'',title:'',description:'',content_json:'',sort_order:0,updated_at:'',published_at:null},false);if(!proof)return null;
    registry=verifiedAuthoredBreakpointContext(raw,row.id,siteId);if(!registry)return null;
  }
  if(!page||page.settings?.access!=="public"||!page.nodes?.[page.rootId]||page.nodes[page.rootId].type!=="root"||validatePublishDocument(document,row.id,{allowHistoricalServiceFormChildren:true,immutablePublishedRead:true}))return null;
  return {row,page,registry};
 }catch{return null;}
}
export async function publishedSanciRoute(env:Env,siteId:string,route:SanciBrandRoute,includeSnapshot=false):Promise<PublishedSanciRoute|null>{
 if(siteId!==DEFAULT_SITE_ID||sanciRouteForSlug(route.slug)!==route)return null;
 const result=await readPublishedOptIn(env,siteId,route.slug);
 if(!result||sanciPageRoute(result.page,siteId)!==route)return null;
 const row=result.row;
 return {slug:route.slug,path:route.path,title:typeof row.published_title==="string"?row.published_title.slice(0,160):"",
  description:typeof row.published_description==="string"?row.published_description.slice(0,500):"",
  ...(includeSnapshot?{snapshot:{id:row.id,slug:route.slug,title:row.published_title??"",description:row.published_description??"",content:{...projectPublicPage(result.page,result.registry),type:"sanci-document"}}}:{})};
}
/** Exactly one public shell projection reused by native and fixed routes. */
export async function publishedSanciShellSnapshot(env:Env,siteId:string):Promise<Record<string,any>|null>{
 const result=await readPublishedOptIn(env,siteId,SANCI_SITE_SHELL_SLUG);
 if(!result||!isSanciSiteShell(result.page,siteId)||!validatePublicSanciShell(result.page,{siteId,registry:result.registry}))return null;
 const page=result.page;
 // A pinned component's private registry provenance is not needed to render
 // its self-contained copied nodes. Never emit the document or draft row.
 const nodeMetadataKeys=['contentVersion','a11yVersion','rootStyleVersion','editorRootVersion','layoutVersion','layoutPresetId','stateVersion','motionKeyframes','containerResponsive','sanciShellRegion','sanciShellMenu','sanciShellMenuLabel'];
 const nodes=Object.fromEntries(Object.entries(page.nodes).map(([id,node]:[string,any])=>[id,{
  id:node.id,type:node.type,name:node.name,parentId:node.parentId,children:node.children,
  props:node.props,style:node.style,responsive:node.responsive,states:node.states,visibility:node.visibility,
  accessibility:node.accessibility,interactions:node.interactions,component:null,dataBindings:{},locked:false,
  metadata:Object.fromEntries(nodeMetadataKeys.filter(key=>Object.hasOwn(node.metadata??{},key)).map(key=>[key,node.metadata[key]]))
 }]));
 const snapshot={id:page.id,name:page.name,slug:page.slug,schemaVersion:page.schemaVersion,rootId:page.rootId,nodes,
  settings:{access:'public',...(result.registry?{authoredBreakpoints:structuredClone(result.registry.registry)}:{})},...(result.registry?{revision:page.revision}:{}),metadata:{sanciSiteShell:true},type:'sanci-document'};
 // Strip editor-only document/page metadata, registries and non-rendered
 // node provenance. Revalidate the public projection before emitting it.
 return validatePublicSanciShell(snapshot,{siteId,registry:result.registry})?snapshot:null;
}
export async function publishedSanciShell(env:Env,siteId:string):Promise<boolean>{
 return Boolean(await publishedSanciShellSnapshot(env,siteId));
}

const MAX_SANCI_FIXED_PAGE_BYTES=65536;
const STATIC_SHELL_ASSETS=[
 '<link rel="stylesheet" href="/editor-v2/element-content.css?v=20261226-rive-v1&youtube-feed=v2&visitor-mode=v1&creator-layout=v1&brand-fit=v1&avid-layout=v1&next-type=v1&yts=L&d06-manual-repair=v1">',
 '<link rel="stylesheet" href="/editor-v2/motion-keyframes.css?v=20261208-editor-d-function-v3&yts=L">',
 '<link rel="stylesheet" href="/assets/sanci-native-route.css?v=20261205-route-shell-v1">',
 '<link rel="stylesheet" href="/editor-v2/sanci-site-shell.css?v=20261205-runtime-parity-v1">',
 '<link rel="stylesheet" href="/assets/sanci-static-shell.css?v=20261205-runtime-parity-v1">',
 '<link rel="stylesheet" href="/assets/schedule-compact.css?v=20261215-mobile-week-v1&creator-layout=v1">',
 '<script type="module" src="/assets/page-renderer.js?v=20261226-rive-v1&private-draft-media=v2&visitor-compare=v1&responsive-assets=v1&media-captions=v2&youtube-feed=v2&visitor-mode=v1&hydration=v1&creator-layout=v1&avid-layout=v1&aggregate-view=v1&twitch-adaptive=v7&media-error=v1&checked-choice=v1&creator-forms=v1&yts=L&d06-manual-repair=v1&d06-font-settle=v1&d06-calendar-color=v1&w15-list=v1&site-consent-panel=v1&authored-breakpoints=v1&vector-retry=edt042-v2&compare-dimensions=v1&compare-session-scope=v1&accordion-children=v1"></script>'
].join('');
/** Attach only inert published Page Model data to the repository-owned fixed
 * asset. Original main content, scripts and fallback chrome remain byte-for-
 * byte intact. A changed/unknown asset shape is not eligible. */
export function attachPublishedSanciShell(html:string,route:SanciBrandRoute,shell:Record<string,any>):string|null{
 if(new TextEncoder().encode(html).length>MAX_SANCI_FIXED_PAGE_BYTES||sanciRouteForPath(route.path)!==route)return null;
 const pageMarker=route.path==='/'?'home':route.path.slice(1,-1);
 if(html.includes('sanci-static-shell-snapshot')||html.split('</head>').length!==2||
  html.split('<body data-page="'+pageMarker+'"').length!==2||
  html.split('<header class="mast mast-v3" id="top">').length!==2||
  html.split('<footer class="footer sanci-foot">').length!==2||
  [...html.matchAll(/<main\b[^>]*\bid="main"/g)].length!==1)return null;
 // No HTML/entity decoding is applied to script raw text. Prevent all script
 // parser escapes (including `</script>` and `<!--`) without changing model data.
 const json=JSON.stringify(shell).replace(/[<>&\u2028\u2029]/g,character=>'\\u'+character.charCodeAt(0).toString(16).padStart(4,'0'));
 if(new TextEncoder().encode(json).length>1080000)return null;
 const addition=STATIC_SHELL_ASSETS+'<script type="application/json" id="sanci-static-shell-snapshot" data-sanci-route="'+route.path+'">'+json+'</script>';
 return html.replace('</head>',()=>addition+'</head>');
}
// The repository-owned asset is small. A future accidentally oversized
// asset (or malformed UTF-8) must not be buffered or rewritten.
async function readBoundedStaticAsset(asset:Response):Promise<string|null>{
 const length=asset.headers.get('Content-Length');
 if(length!==null&&Number(length)>MAX_SANCI_FIXED_PAGE_BYTES)return null;
 const reader=asset.clone().body?.getReader();if(!reader)return null;
 const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
 let size=0,html='';
 try{
  while(true){
   const {done,value}=await reader.read();if(done)return html+decoder.decode();
   size+=value.byteLength;if(size>MAX_SANCI_FIXED_PAGE_BYTES)return null;
   html+=decoder.decode(value,{stream:true});
  }
 }finally{void reader.cancel().catch(()=>{});}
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
  const projection=await publishedSanciRoute(env,siteId,route,true);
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
 // The native route already requests its shell through the public pages
 // API. Only a fixed fallback needs this separate indexed lookup.
 const shell=route?await publishedSanciShellSnapshot(env,siteId):null;
 const asset=await env.ASSETS.fetch(new Request(new URL(assetPath,url),{method:shell?"GET":request.method}));
 if(!asset.ok)return path==="/"?null:new Response("Az oldal átmenetileg nem elérhető.",{status:503,headers:{"Cache-Control":"no-store"}});
 const headers={"Content-Type":"text/html; charset=utf-8","Cache-Control":"public, max-age=60","X-Content-Type-Options":"nosniff","Referrer-Policy":"strict-origin-when-cross-origin","X-SANCI-Edition":"dark-depth-v3"};
 if(shell&&route)try{
  const staticHtml=await readBoundedStaticAsset(asset);
  const html=staticHtml===null?null:attachPublishedSanciShell(staticHtml,route,shell);
  if(html!==null){
   // Publication/unpublication changes the response independently of the
   // fixed asset hash. Never cache or conditionally serve an embedded snapshot.
   const dynamicHeaders=new Headers(headers);dynamicHeaders.set("Cache-Control","no-store");dynamicHeaders.set("X-SANCI-Site-Shell","visual-editor-v2");
   const csp=asset.headers.get("Content-Security-Policy");if(csp)dynamicHeaders.set("Content-Security-Policy",csp);
   void asset.body?.cancel().catch(()=>{});
   return new Response(request.method==="HEAD"?null:html,{headers:dynamicHeaders});
  }
 }catch{/* An invalid/failed projection preserves the original response bytes. */}
 return new Response(request.method==="HEAD"?null:asset.body,{headers});
}
