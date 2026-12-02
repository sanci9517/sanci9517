import { error, ok } from "../../core/response";
import { getAuthenticatedUser, hasRole } from "../../core/auth/require-auth";
import { normalizeEditorDocument } from "../../core/page-model";
import type { Env } from "../../types/env";
import { getCanonicalSiteContext } from "../../core/site-context";
import { DEFAULT_SITE_ID } from "../../core/site-context";
import { requireSiteGrant } from "../../core/auth/site-access";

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
export async function publicPagesRoute(request:Request,env:Env,siteId=getCanonicalSiteContext().siteId):Promise<Response>{
 const url=new URL(request.url),slug=url.searchParams.get('slug')?.trim().toLowerCase()||'',explicitPreview=url.searchParams.get('preview')==='1';const useDraft=explicitPreview;
 // A bounded metadata-only response for the authored public search control.
 // Never deserialize or return Page Models, internal page IDs, or a draft
 // fallback; the canonical site is resolved by the existing Worker ingress.
 if(url.searchParams.get('catalog')==='1'){
  if(request.method!=='GET')return noStore(error('METHOD_NOT_ALLOWED',405));
  if(explicitPreview||slug)return noStore(error('INVALID_PAGE_CATALOG_REQUEST',400));
  const {results}=await env.DB.prepare('SELECT published_slug,published_title,published_description FROM pages WHERE site_id=? AND archived_at IS NULL AND is_published=1 AND published_content_json IS NOT NULL AND published_content_json<>\'\' AND published_slug IS NOT NULL ORDER BY published_slug ASC LIMIT 101').bind(siteId).all<PublishedPageMetadata>();
  const pages=results.slice(0,PUBLIC_PAGE_CATALOG_LIMIT).flatMap(row=>{
   const slug=row.published_slug;
   if(typeof slug!=='string'||slug.length>80||!pageSlugPattern.test(slug))return [];
   const title=typeof row.published_title==='string'?row.published_title.trim().slice(0,160):'';
   const description=typeof row.published_description==='string'?row.published_description.trim().slice(0,500):'';
   return [{slug,title:title||slug,description}];
  });
  return noStore(ok({pages,truncated:results.length>PUBLIC_PAGE_CATALOG_LIMIT}));
 }
 if(explicitPreview){
  if(env.SITE_MEMBERSHIP_ENFORCEMENT==='enabled'){
   const grant=await requireSiteGrant(request,env,siteId,'editor');
   if(grant instanceof Response)return noStore(grant);
  }else{
   // Legacy global roles have never been valid for a foreign site's drafts.
   if(siteId!==DEFAULT_SITE_ID)return noStore(error('SITE_ACCESS_DENIED',403));
   const user=await getAuthenticatedUser(request,env);
   if(!user)return noStore(error('UNAUTHORIZED',401,'Authentication required'));
   if(!hasRole(user,'editor'))return noStore(error('FORBIDDEN',403,'Editor role required'));
  }
 }
 if(!slug){const result=await env.DB.prepare(`SELECT id,slug,title,description,published_slug,published_title,published_description,published_content_json,content_json,sort_order,updated_at,published_at FROM pages WHERE site_id=? AND archived_at IS NULL AND ${useDraft?'1=1':'is_published=1'} ORDER BY sort_order ASC LIMIT 100`).bind(siteId).all<PageRow>();return noStore(ok(result.results.map(r=>mapPage(r,useDraft)).filter(Boolean)))}
 const row=await env.DB.prepare(`SELECT id,slug,title,description,published_slug,published_title,published_description,published_content_json,content_json,sort_order,updated_at,published_at FROM pages WHERE site_id=?1 AND archived_at IS NULL AND ${useDraft?'slug':'published_slug'}=?2 ${useDraft?'':'AND is_published=1'} LIMIT 1`).bind(siteId,slug).first<PageRow>();if(!row)return noStore(error('PAGE_NOT_FOUND',404));const page=mapPage(row,useDraft);if(!page)return noStore(error('PAGE_NOT_CANONICAL',409,'Az oldal dokumentuma nem alakítható canonical Editor v2 Page Modelre.'));return noStore(ok(page));
}
