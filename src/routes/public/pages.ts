import {isCompiledAuthoredBreakpointRegistry,compareAuthoredBreakpointRegistries,type CompiledAuthoredBreakpoints} from '../../../public/editor-v2/core/authored-breakpoint-registry.js';
import {AUTHORED_BREAKPOINTS_READY,authoredBreakpointReadReady,hasAuthoredBreakpointData,verifiedAuthoredBreakpointContext} from '../../core/authored-breakpoint-security.ts';
import {validatePageMotionChains} from '../../../public/editor-v2/core/motion-keyframes.js';
import {validatePublicSanciShell} from '../../../public/editor-v2/core/sanci-site-shell.js';
import {SANCI_SITE_SHELL_SLUG,sanciPageRoute} from '../../../public/editor-v2/core/sanci-brand-routes.js';
import {publishedSanciShellSnapshot} from './sanci-brand';
import { error, ok } from "../../core/response";
import { pageLifecycleAccess,type PageLifecycleAccess } from "../../core/auth/page-lifecycle-access";
import { normalizeEditorDocument } from "../../core/page-model";
import {normalizeOpenGraphMetadata} from '../../../public/editor-v2/core/seo-metadata.js';
import type { Env } from "../../types/env";
import { getCanonicalSiteContext } from "../../core/site-context";
import { DEFAULT_SITE_ID } from "../../core/site-context";
import {isDraftPreviewRequested,withDraftPreviewHeaders,parseDraftPreviewRequest,savedDraftBinding,invalidDraftPreview,staleDraftPreview} from "../../core/draft-preview";

export type PageRow={id:string;slug:string;title:string;description:string;published_content_json:string|null;content_json:string;published_slug:string|null;published_title:string|null;published_description:string|null;sort_order:number;updated_at:string;published_at:string|null};
type PublishedPageMetadata={published_slug:string|null;published_title:string|null;published_description:string|null};
type MappedPage={id:string;slug:string;title:string;description:string;openGraphTitle:string;openGraphDescription:string;content:Record<string,any>&{nodes:Record<string,any>;type:'sanci-document'};updatedAt:string|null};
const PUBLIC_PAGE_CATALOG_LIMIT=100;
const pageSlugPattern=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
function noStore(response:Response):Response{const headers=new Headers(response.headers);headers.set('Cache-Control','private, no-store, max-age=0');headers.set('Vary','Cookie');return new Response(response.body,{status:response.status,statusText:response.statusText,headers})}
function parse(value:string|null|undefined):any{try{return JSON.parse(value||'{}')}catch{return null}}
const PAGE_PUBLIC_KEYS=['id','name','slug','status','settings','schemaVersion','rootId','nodes','revision','metadata'] as const;
const PAGE_METADATA_PUBLIC_KEYS=['canonical','description','openGraph','sanciPublicRoute','sanciSiteShell','viewTransition','motionChains'] as const;
const NODE_PUBLIC_KEYS=['id','type','name','parentId','children','props','style','responsive','states','visibility','accessibility','interactions','metadata'] as const;
// Preserve only metadata that the public renderer uses to select a versioned
// presentation contract. Dropping these markers made Creator draft previews
// and published projections fall back to legacy markup for Cards, embeds,
// social links, countdowns, snippets and SANCI editorial blocks.
const NODE_METADATA_PUBLIC_KEYS=['contentVersion','a11yVersion','stateVersion','rootStyleVersion','editorRootVersion','layoutVersion','layoutPresetId','motionKeyframes','containerResponsive','decorativeVersion','spacerVersion','cardContentVersion','codeSnippetVersion','countdownVersion','embedContentVersion','socialLinksVersion','heroOverlayVersion','sanciEditorialVersion','sanciShellRegion','sanciShellMenu','sanciShellMenuLabel'] as const;
function pickPublicFields(value:unknown,keys:readonly string[]):Record<string,unknown>{
 if(!value||typeof value!=='object'||Array.isArray(value))return {};
 const record=value as Record<string,unknown>;
 return Object.fromEntries(keys.filter(key=>Object.hasOwn(record,key)).map(key=>[key,record[key]]));
}
export function projectPublicPage(content:Record<string,any>,registry?:CompiledAuthoredBreakpoints):Record<string,any>{
 if(registry!==undefined&&(!isCompiledAuthoredBreakpointRegistry(registry)||content.settings?.authoredBreakpoints===undefined||!compareAuthoredBreakpointRegistries(content.settings.authoredBreakpoints,registry.registry).compatibleForTransfer))throw Error('INVALID_AUTHORED_BREAKPOINT_PROJECTION');
 const page=pickPublicFields(content,PAGE_PUBLIC_KEYS) as Record<string,any>;
 const metadata=pickPublicFields(content.metadata,PAGE_METADATA_PUBLIC_KEYS);
 if(Object.hasOwn(metadata,'openGraph'))metadata.openGraph=pickPublicFields(metadata.openGraph,['title','description']);
 // Only validated local IDs already present in the published node set are
 // exposed. Invalid historical metadata gets a non-sensitive static sentinel
 // rather than leaking unknown keys or silently replaying independent effects.
 if(Object.hasOwn(metadata,'motionChains')){
  try{validatePageMotionChains(content,registry);metadata.motionChains=structuredClone(metadata.motionChains)}
  catch{metadata.motionChains={version:0}}
 }
 if(Object.hasOwn(metadata,'viewTransition')&&!['none','nav-fade'].includes(metadata.viewTransition as string))delete metadata.viewTransition;
 page.metadata=metadata;
 const settings=pickPublicFields(content.settings,['access','templateId','customCode']);
 if(registry)settings.authoredBreakpoints=structuredClone(registry.registry);
 if(Object.hasOwn(settings,'customCode'))settings.customCode=pickPublicFields(settings.customCode,['head','bodyStart','bodyEnd']);
 page.settings=settings;
 const nodes=content.nodes&&typeof content.nodes==='object'&&!Array.isArray(content.nodes)?content.nodes:{};
 page.nodes=Object.fromEntries(Object.entries(nodes).map(([id,node])=>{
  if(!node||typeof node!=='object'||Array.isArray(node))return [id,node];
  const projected=pickPublicFields(node,NODE_PUBLIC_KEYS) as Record<string,any>;
  projected.metadata=pickPublicFields((node as Record<string,unknown>).metadata,NODE_METADATA_PUBLIC_KEYS);
  return [id,projected];
 }));
 return page;
}
/** Pure local projection for the not-yet-admitted authored route. Caller must
 * supply the already authorized exact stored site/page and both revisions.
 * Existing public routes never call this while the feature is unfinished. */
export function projectVerifiedAuthoredPage(document:any,{siteId,pageId,documentRevision,pageRevision}:{siteId:string;pageId:string;documentRevision:number;pageRevision:number}):Record<string,any>{
 if(document?.revision!==documentRevision||document?.pages?.[pageId]?.revision!==pageRevision)throw Error('INVALID_AUTHORED_BREAKPOINT_PROJECTION');
 const registry=verifiedAuthoredBreakpointContext(document,pageId,siteId);if(!registry)throw Error('INVALID_AUTHORED_BREAKPOINT_PROJECTION');
 const projected=projectPublicPage(document.pages[pageId],registry);return {...projected,nodes:stripAuthoringComponentLinks(projected.nodes),type:'sanci-document'};
}
// A component master link is private authoring metadata. The self-contained
// copied nodes render identically without exposing registry IDs, revisions or fingerprints.
function stripAuthoringComponentLinks(nodes:Record<string,any>):Record<string,any>{
 return Object.fromEntries(Object.entries(nodes).map(([id,node])=>[id,node?.component?.kind==='pinned-instance'?{...node,component:null}:node]));
}
export function mapPage(row:PageRow,useDraft=false):MappedPage|null{const raw=parse(useDraft?row.content_json:row.published_content_json);if(hasAuthoredBreakpointData(raw,row.id))return null;const document=normalizeEditorDocument(raw,row.id,useDraft?row.title:row.published_title??'',useDraft?row.slug:row.published_slug??'',useDraft?row.description:row.published_description??'');if(!document||hasAuthoredBreakpointData(document,row.id))return null;const content=document.pages[row.id];if(!content)return null;let openGraph:{title?:string;description?:string}={};try{openGraph=normalizeOpenGraphMetadata(content.metadata?.openGraph)}catch{}const projected=projectPublicPage(content);return{id:row.id,slug:useDraft?row.slug:(row.published_slug??''),title:useDraft?row.title:(row.published_title??''),description:useDraft?row.description:(row.published_description??''),openGraphTitle:openGraph.title||'',openGraphDescription:openGraph.description||'',content:{...projected,nodes:stripAuthoringComponentLinks(projected.nodes),type:'sanci-document'},updatedAt:useDraft?row.updated_at:row.published_at}}
/** Exact same-site DB proof for an authored snapshot. Public requires the
 * active immutable published revision, private requires the current saved
 * latest revision. No draft fallback; legacy rows use the existing corridor. */
export async function projectAuthorizedAuthoredRow(env:Env,siteId:string,row:PageRow,draft:boolean,allowLocalAuthored=false){
 const rawString=draft?row.content_json:row.published_content_json,raw=parse(rawString);if(!authoredBreakpointReadReady()&&!allowLocalAuthored||!hasAuthoredBreakpointData(raw,row.id)||typeof rawString!=='string')return null;
 const proof=draft?await env.DB.prepare('SELECT er.version FROM pages p JOIN editor_revisions er ON er.page_id=p.id AND er.version=(SELECT MAX(version) FROM editor_revisions WHERE page_id=p.id) WHERE p.site_id=? AND p.id=? AND p.archived_at IS NULL AND p.content_json=? AND p.slug IS ? AND p.title IS ? AND p.description IS ? AND er.document_json=p.content_json LIMIT 1').bind(siteId,row.id,rawString,row.slug,row.title,row.description).first<{version:number}>():await env.DB.prepare('SELECT er.version FROM pages p JOIN editor_revisions er ON er.page_id=p.id AND er.id=p.published_revision_id WHERE p.site_id=? AND p.id=? AND p.archived_at IS NULL AND p.is_published=1 AND p.published_content_json=? AND p.published_slug IS ? AND p.published_title IS ? AND p.published_description IS ? AND er.document_json=p.published_content_json LIMIT 1').bind(siteId,row.id,rawString,row.published_slug,row.published_title,row.published_description).first<{version:number}>();
 if(!proof||!Number.isSafeInteger(proof.version)||proof.version<1)return null;
 try{return projectVerifiedAuthoredPage(raw,{siteId,pageId:row.id,documentRevision:proof.version,pageRevision:proof.version});}catch{return null;}
}
export async function mapAuthorizedPage(env:Env,siteId:string,row:PageRow,useDraft=false):Promise<MappedPage|null>{
 const raw=parse(useDraft?row.content_json:row.published_content_json);
 if(!hasAuthoredBreakpointData(raw,row.id))return mapPage(row,useDraft);
 try{const content=await projectAuthorizedAuthoredRow(env,siteId,row,useDraft);if(!content)return null;let openGraph:{title?:string;description?:string}={};try{openGraph=normalizeOpenGraphMetadata(content.metadata?.openGraph)}catch{}return{id:row.id,slug:useDraft?row.slug:(row.published_slug??''),title:useDraft?row.title:(row.published_title??''),description:useDraft?row.description:(row.published_description??''),openGraphTitle:openGraph.title||'',openGraphDescription:openGraph.description||'',content:content as MappedPage['content'],updatedAt:useDraft?row.updated_at:row.published_at};}catch{return null;}
}
// A second, bounded indexed lookup only when the default-site renderer
// requests its common shell. Never read or fall back to content_json (draft).
async function publishedSiteShell(env:Env,siteId:string,slug:string){
 if(siteId!==DEFAULT_SITE_ID||slug===SANCI_SITE_SHELL_SLUG)return null;
 return publishedSanciShellSnapshot(env,siteId);
}
// This reader is reachable only after the body preview's session/grant
// check. It projects the one same-site shared shell, not arbitrary draft IDs.
type ShellDraftRow=Pick<PageRow,'id'|'slug'|'title'|'description'|'content_json'|'updated_at'>;
async function savedSiteShell(env:Env,siteId:string){
 const row=await env.DB.prepare('SELECT id,slug,title,description,content_json,updated_at FROM pages WHERE site_id=? AND slug=? AND archived_at IS NULL LIMIT 1')
   .bind(siteId,SANCI_SITE_SHELL_SLUG).first<ShellDraftRow>();
 if(!row||row.slug!==SANCI_SITE_SHELL_SLUG||typeof row.content_json!=='string'||row.content_json.length>180000||
  new TextEncoder().encode(row.content_json).length>180000)return null;
 const raw=parse(row.content_json);
 if(raw?.type!=='sanci-page-document'||raw.schemaVersion!==1||raw.siteId!==siteId||!authoredBreakpointReadReady()&&hasAuthoredBreakpointData(raw,row.id))return null;
 const document=normalizeEditorDocument(raw,row.id,row.title,row.slug,row.description);
 const page=document?.pages?.[row.id];
 let registry:CompiledAuthoredBreakpoints|undefined;if(hasAuthoredBreakpointData(raw,row.id)){
  const proof=await projectAuthorizedAuthoredRow(env,siteId,{...row,published_slug:null,published_title:null,published_description:null,published_content_json:null,sort_order:0,published_at:null},true);if(!proof)return null;
  registry=verifiedAuthoredBreakpointContext(raw,row.id,siteId);if(!registry)return null;
 }
 // Validate before projecting, so unsafe raw/custom markup cannot be
 // silently removed and mistaken for an eligible native shell draft.
 if(!page||!validatePublicSanciShell(page,{siteId,registry}))return null;
 const snapshot:Record<string,any>={...projectPublicPage(page,registry),type:'sanci-document'};
 if(!validatePublicSanciShell(snapshot,{siteId,registry}))return null;
 return {row,snapshot,binding:await savedDraftBinding(siteId,row)};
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
 let previewAccess:PageLifecycleAccess|null=null;
 if(explicitPreview){const access=await pageLifecycleAccess(request,env,siteId);if(access instanceof Response)return finish(access);previewAccess=access;}
 // The draft endpoint is not an authenticated draft catalog; each request
 // names one concrete, current saved page. No historical snapshot/token path.
 if(request.method!=='GET')return finish(error('METHOD_NOT_ALLOWED',405));
 const previewRequest=explicitPreview?parseDraftPreviewRequest(url):null;
 if(explicitPreview&&!previewRequest)return finish(invalidDraftPreview());
 if(previewRequest?.shellDraft&&siteId!==DEFAULT_SITE_ID)return finish(error('PREVIEW_SHELL_NOT_AVAILABLE',404));
 if(previewRequest?.shellDraft&&previewRequest.slug===SANCI_SITE_SHELL_SLUG)return finish(invalidDraftPreview());
 if(!slug){const result=await env.DB.prepare('SELECT id,slug,title,description,published_slug,published_title,published_description,published_content_json,content_json,sort_order,updated_at,published_at FROM pages WHERE site_id=? AND archived_at IS NULL AND is_published=1 ORDER BY sort_order ASC LIMIT 100').bind(siteId).all<PageRow>();return finish(ok((await Promise.all(result.results.map(r=>mapAuthorizedPage(env,siteId,r,false)))).filter(Boolean)))}
 const useDraft=explicitPreview;
 const row=await env.DB.prepare(`SELECT id,slug,title,description,published_slug,published_title,published_description,published_content_json,content_json,sort_order,updated_at,published_at FROM pages WHERE site_id=?1 AND archived_at IS NULL AND ${useDraft?'slug':'published_slug'}=?2 ${useDraft?'':'AND is_published=1'} LIMIT 1`).bind(siteId,previewRequest?.slug??slug).first<PageRow>();
 if(!row)return finish(error('PAGE_NOT_FOUND',404));
 if(previewRequest&&previewRequest.pageId!==null&&previewRequest.pageId!==row.id)return finish(staleDraftPreview());
 const page=await mapAuthorizedPage(env,siteId,row,useDraft);
 if(!page)return finish(error('PAGE_NOT_CANONICAL',409,'Az oldal dokumentuma nem alakítható canonical Editor v2 Page Modelre.'));
 if(!previewRequest){const shell=url.searchParams.get('siteShell')==='1'?await publishedSiteShell(env,siteId,slug):null;return finish(ok(shell?{...page,siteShell:shell}:page))}
 // Expose the stored revision when present; legacy rows still receive an
 // exact raw snapshot binding. It is not a bearer credential or revision ID.
 const raw=parse(row.content_json),storedRevision=page.content.revision??raw?.revision;
 const revision=Number.isSafeInteger(storedRevision)&&storedRevision>=0?storedRevision:null;
 const binding=await savedDraftBinding(siteId,row);
 if((previewRequest.binding!==null&&previewRequest.binding!==binding)||(previewRequest.revision!==null&&previewRequest.revision!==revision))return finish(staleDraftPreview());
 const box=previewRequest.shellDraft?await savedSiteShell(env,siteId):null;
 if(previewRequest.shellDraft&&(!box||previewRequest.shellBinding!==null&&previewRequest.shellBinding!==box.binding||
  Object.keys(box.snapshot.nodes).some(id=>Object.hasOwn(page.content.nodes,id))))return finish(staleDraftPreview());
 const shell=box?.snapshot??(sanciPageRoute(page.content,siteId)?await publishedSiteShell(env,siteId,slug):null);
 // Hashing/normalizing/shell lookup can yield. Before returning a private
 // payload, prove that the *same* raw row and the initiating session,
 // local role, site and host are still valid in one SQL snapshot.
 const fence=previewAccess!.fence;
 const unchangedShell=box?' AND EXISTS (SELECT 1 FROM pages preview_shell WHERE preview_shell.id=? AND preview_shell.site_id=? AND preview_shell.archived_at IS NULL AND preview_shell.slug=? AND preview_shell.title=? AND preview_shell.description=? AND preview_shell.content_json=?)':'';
 const shellArgs=box?[box.row.id,siteId,box.row.slug,box.row.title,box.row.description,box.row.content_json]:[];
 const current=await env.DB.prepare(`SELECT 1 AS authorized FROM pages WHERE id=? AND site_id=? AND archived_at IS NULL AND slug=? AND title=? AND description=? AND content_json=?${unchangedShell} AND ${fence.sql} LIMIT 1`).bind(row.id,siteId,row.slug,row.title,row.description,row.content_json,...shellArgs,...fence.args).first<{authorized:number}>();
 if(current?.authorized!==1){const denied=await previewAccess!.denial();return finish(denied??staleDraftPreview());}
 return finish(ok({...page,...(shell?{siteShell:shell}:{}),preview:{pageId:row.id,revision,binding,...(box?{shellBinding:box.binding}:{})}}));
 }catch(cause){if(explicitPreview)return finish(error('PREVIEW_UNAVAILABLE',503,'Az előnézet átmenetileg nem tölthető be.'));throw cause;}
}
