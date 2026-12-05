import {SANCI_SITE_SHELL_SLUG,sanciPageRoute} from '../../../public/editor-v2/core/sanci-brand-routes.js';
import {validatePublicSanciShell} from '../../../public/editor-v2/core/sanci-site-shell.js';
import { error, ok } from "../../core/response";
import { getAuthenticatedUser, hasRole } from "../../core/auth/require-auth";
import { normalizeEditorDocument } from "../../core/page-model";
import type { Env } from "../../types/env";
import { getCanonicalSiteContext } from "../../core/site-context";
import { DEFAULT_SITE_ID } from "../../core/site-context";
import { requireSiteGrant } from "../../core/auth/site-access";
import {isDraftPreviewRequested,withDraftPreviewHeaders,parseDraftPreviewRequest,savedDraftBinding,invalidDraftPreview,staleDraftPreview} from "../../core/draft-preview";

type PageRow={id:string;slug:string;title:string;description:string;published_content_json:string|null;content_json:string;published_slug:string|null;published_title:string|null;published_description:string|null;sort_order:number;updated_at:string;published_at:string|null};
type PublishedPageMetadata={published_slug:string|null;published_title:string|null;published_description:string|null};
const PUBLIC_PAGE_CATALOG_LIMIT=100;
const pageSlugPattern=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
function noStore(response:Response):Response{const headers=new Headers(response.headers);headers.set('Cache-Control','private, no-store, max-age=0');headers.set('Vary','Cookie');return new Response(response.body,{status:response.status,statusText:response.statusText,headers})}
function parse(value:string|null|undefined):any{try{return JSON.parse(value||'{}')}catch{return null}}
// A component master link is private authoring metadata. The self-contained
// copied nodes render identically without exposing registry IDs, revisions or fingerprints.
function stripAuthoringComponentLinks(nodes:Record<string,any>):Record<string,any>{
 return Object.fromEntries(Object.entries(nodes).map(([id,node])=>[id,node?.component?.kind==='pinned-instance'?{...node,component:null}:node]));
}
function mapPage(row:PageRow,useDraft=false){const raw=parse(useDraft?row.content_json:row.published_content_json);const document=normalizeEditorDocument(raw,row.id,useDraft?row.title:row.published_title??'',useDraft?row.slug:row.published_slug??'',useDraft?row.description:row.published_description??'');if(!document)return null;const content=document.pages[row.id];if(!content)return null;return{id:row.id,slug:useDraft?row.slug:(row.published_slug??''),title:useDraft?row.title:(row.published_title??''),description:useDraft?row.description:(row.published_description??''),content:{...content,nodes:stripAuthoringComponentLinks(content.nodes),type:'sanci-document'},updatedAt:useDraft?row.updated_at:row.published_at}}
// A second, bounded indexed lookup only when the default-site renderer
// requests its common shell. Never read or fall back to content_json (draft).
async function publishedSiteShell(env:Env,siteId:string,slug:string){
 if(siteId!==DEFAULT_SITE_ID||slug===SANCI_SITE_SHELL_SLUG)return null;
 try{
  const row=await env.DB.prepare('SELECT id,published_slug AS slug,published_title AS title,published_description AS description,published_slug,published_title,published_description,published_content_json,published_content_json AS content_json,sort_order,updated_at,published_at FROM pages WHERE site_id=? AND published_slug=? AND archived_at IS NULL AND is_published=1 LIMIT 1').bind(siteId,SANCI_SITE_SHELL_SLUG).first<PageRow>();
  if(!row||row.published_slug!==SANCI_SITE_SHELL_SLUG||typeof row.published_content_json!=='string'||new TextEncoder().encode(row.published_content_json).length>180000)return null;
  const raw=parse(row.published_content_json);if(raw?.type!=='sanci-page-document'||raw.schemaVersion!==1||raw.siteId!==siteId)return null;
  const shell=mapPage(row,false);
  return shell&&shell.slug===SANCI_SITE_SHELL_SLUG&&validatePublicSanciShell(shell.content,{siteId})?shell.content:null;
 }catch{return null}
}
export async function publicPagesRoute(request:Request,env:Env,siteId=getCanonicalSiteContext().siteId):Promise<Response>{
 const url=new URL(request.url),slug=url.searchParams.get('slug')?.trim().toLowerCase()||'',explicitPreview=isDraftPreviewRequested(url);const finish=explicitPreview?withDraftPreviewHeaders:noStore;
 try{
 // A bounded metadata-only response for the authored public search control.
 // Never deserialize or return Page Models, internal page IDs, or a draft
 // fallback; the canonical site is resolved by the existing Worker ingress.
 if(url.searchParams.get('catalog')==='1'){
  if(request.method!=='GET')return finish(error('METHOD_NOT_ALLOWED',405));
  if(explicitPreview||slug)return finish(error('INVALID_PAGE_CATALOG_REQUEST',400));
  const {results}=await env.DB.prepare('SELECT published_slug,published_title,published_description FROM pages WHERE site_id=? AND archived_at IS NULL AND is_published=1 AND published_content_json IS NOT NULL AND published_content_json<>\'\' AND published_slug IS NOT NULL ORDER BY published_slug ASC LIMIT 101').bind(siteId).all<PublishedPageMetadata>();
  const pages=results.slice(0,PUBLIC_PAGE_CATALOG_LIMIT).flatMap(row=>{
   const slug=row.published_slug;
   if(typeof slug!=='string'||slug.length>80||!pageSlugPattern.test(slug)||siteId===DEFAULT_SITE_ID&&slug===SANCI_SITE_SHELL_SLUG)return [];
   const title=typeof row.published_title==='string'?row.published_title.trim().slice(0,160):'';
   const description=typeof row.published_description==='string'?row.published_description.trim().slice(0,500):'';
   return [{slug,title:title||slug,description}];
  });
  return finish(ok({pages,truncated:results.length>PUBLIC_PAGE_CATALOG_LIMIT}));
 }
 if(explicitPreview){
  if(env.SITE_MEMBERSHIP_ENFORCEMENT==='enabled'){
   const grant=await requireSiteGrant(request,env,siteId,'editor');
   if(grant instanceof Response)return finish(grant);
  }else{
   // Legacy global roles have never been valid for a foreign site's drafts.
   if(siteId!==DEFAULT_SITE_ID)return finish(error('SITE_ACCESS_DENIED',403));
   const user=await getAuthenticatedUser(request,env);
   if(!user)return finish(error('UNAUTHORIZED',401,'Authentication required'));
   if(!hasRole(user,'editor'))return finish(error('FORBIDDEN',403,'Editor role required'));
  }
 }
 // The draft endpoint is not an authenticated draft catalog; each request
 // names one concrete, current saved page. No historical snapshot/token path.
 if(request.method!=='GET')return finish(error('METHOD_NOT_ALLOWED',405));
 const previewRequest=explicitPreview?parseDraftPreviewRequest(url):null;
 if(explicitPreview&&!previewRequest)return finish(invalidDraftPreview());
 if(!slug){const result=await env.DB.prepare('SELECT id,slug,title,description,published_slug,published_title,published_description,published_content_json,content_json,sort_order,updated_at,published_at FROM pages WHERE site_id=? AND archived_at IS NULL AND is_published=1 ORDER BY sort_order ASC LIMIT 100').bind(siteId).all<PageRow>();return finish(ok(result.results.map(r=>mapPage(r,false)).filter(Boolean)))}
 const useDraft=explicitPreview;
 const row=await env.DB.prepare(`SELECT id,slug,title,description,published_slug,published_title,published_description,published_content_json,content_json,sort_order,updated_at,published_at FROM pages WHERE site_id=?1 AND archived_at IS NULL AND ${useDraft?'slug':'published_slug'}=?2 ${useDraft?'':'AND is_published=1'} LIMIT 1`).bind(siteId,previewRequest?.slug??slug).first<PageRow>();
 if(!row)return finish(error('PAGE_NOT_FOUND',404));
 if(previewRequest&&previewRequest.pageId!==null&&previewRequest.pageId!==row.id)return finish(staleDraftPreview());
 const page=mapPage(row,useDraft);
 if(!page)return finish(error('PAGE_NOT_CANONICAL',409,'Az oldal dokumentuma nem alakítható canonical Editor v2 Page Modelre.'));
 if(!previewRequest){const shell=url.searchParams.get('siteShell')==='1'?await publishedSiteShell(env,siteId,slug):null;return finish(ok(shell?{...page,siteShell:shell}:page))}
 // Expose the stored revision when present; legacy rows still receive an
 // exact raw snapshot binding. It is not a bearer credential or revision ID.
 const raw=parse(row.content_json),storedRevision=page.content.revision??raw?.revision;
 const revision=Number.isSafeInteger(storedRevision)&&storedRevision>=0?storedRevision:null;
 const binding=await savedDraftBinding(siteId,row);
 if((previewRequest.binding!==null&&previewRequest.binding!==binding)||(previewRequest.revision!==null&&previewRequest.revision!==revision))return finish(staleDraftPreview());
 const shell=sanciPageRoute(page.content,siteId)?await publishedSiteShell(env,siteId,slug):null;
 return finish(ok({...page,...(shell?{siteShell:shell}:{}),preview:{pageId:row.id,revision,binding}}));
 }catch(cause){if(explicitPreview)return finish(error('PREVIEW_UNAVAILABLE',503,'Az előnézet átmenetileg nem tölthető be.'));throw cause;}
}
