import {AUTHORED_BREAKPOINTS_READY,hasAuthoredBreakpointData,admittedAuthoredBreakpointContext} from '../../core/authored-breakpoint-security.ts';
import {remapPageMotionChains} from '../../../public/editor-v2/core/motion-keyframes.js';
import {firstServiceFormWithChildren,SERVICE_FORM_CHILD_MESSAGE} from '../../../public/editor-v2/core/service-form-hierarchy.js';
import {sanciPageRoute,isSanciSiteShell,sanciRouteForSlug,SANCI_SITE_SHELL_SLUG} from '../../../public/editor-v2/core/sanci-brand-routes.js';
import { error, ok, json } from "../../core/response";
import {footerPageReferenceSql} from "../../core/footer-navigation";
import { pageLifecycleAccess, type PageLifecycleAccess } from "../../core/auth/page-lifecycle-access";
import {pageEpochKey,listEpochKey,pageEpochSelect,listEpochSelect,parsePageEpoch,newPageEpoch,validatePageEpochInput,observeEpoch,epochFence,rotateEpoch,readEpoch,epochConflict,epochUnavailable} from "../../core/page-lifecycle-epoch";
import { normalizeEditorDocument } from "../../core/page-model";
import type { Env } from "../../types/env";
import { auditStatement } from "../../core/audit";
import { DEFAULT_SITE_ID } from "../../core/site-context";
import {readCreatorPageLimit,creatorPageLimitMessage} from "../../core/creator-page-capacity";
import { hasExcessPageNodes, MAX_PAGE_NODE_COUNT, hasExcessPageChildReferences, MAX_PAGE_CHILD_REFERENCE_COUNT } from "../../../public/editor-v2/core/hierarchy-limits.js";
import { validateDraftStructure, validatePublishDocument } from "../../core/editor-validation";
import { canonicalizePublicationMediaReferences, hasAbsoluteMediaLibraryUrl, validatePublicationAssets, validatePublicationForms, publicationFormCommitGuard, validatePublicationMediaRights, hasAbsoluteCreatorPublicationMediaUrl, publicationMediaRightsCommitGuard, publicationMediaRightsMessage } from "../../core/editor-publication";
import { mediaUrlOrigins } from "./media";
import { isLinkedComponentInstance } from "../../../public/editor-v2/core/component-instances.js";
import { collectPublishedPageSlugUsages } from "../../../public/editor-v2/core/page-reference-usages.js";

type EpochRow={lifecycleRaw:string|null;listLifecycleRaw:string|null};
type PageRow=EpochRow&{site_id?:string;archived_at?:string|null;parent_page_id?:string|null;published_parent_page_id?:string|null;published_slug?:string|null;id:string;slug:string;title:string;description:string;content_json:string;published_content_json:string|null;is_published:number;published_revision_id:string|null;sort_order:number;created_at:string;updated_at:string;revision?:number;publishedRevisionVersion?:number|null};
type PageBody={expectedOwnerUserId?:unknown;action?:unknown;id?:unknown;parentPageId?:unknown;expectedParentPageId?:unknown;sourcePageId?:unknown;slug?:unknown;title?:unknown;description?:unknown;document?:unknown;isPublished?:unknown;sortOrder?:unknown;expectedVersion?:unknown;expectedLifecycleToken?:unknown;expectedListLifecycleToken?:unknown};
function parse(value:string):any{try{return JSON.parse(value)}catch{return {}}}
function canonical(value:unknown,id:string):boolean{const d:any=value;const p=d?.pages?.[id];return Boolean(d&&d.type==='sanci-page-document'&&d.schemaVersion===1&&d.activePageId===id&&p&&p.id===id&&p.rootId&&p.nodes&&typeof p.nodes==='object'&&!Array.isArray(p.nodes))}
function brandPublicationMeta(row:PageRow,document:any){
 if(row.site_id!==DEFAULT_SITE_ID)return {};
 const draftSlug=sanciRouteForSlug(row.slug)||row.slug===SANCI_SITE_SHELL_SLUG;
 const liveSlug=sanciRouteForSlug(row.published_slug)||row.published_slug===SANCI_SITE_SHELL_SLUG;
 if(!draftSlug&&!liveSlug)return {};
 const current=document?.pages?.[row.id],draftRoute=sanciPageRoute(current,row.site_id);
 const raw=row.is_published&&liveSlug&&row.published_content_json?parse(row.published_content_json??'null'):null;
 const published=raw?.type==='sanci-page-document'&&raw.siteId===row.site_id?raw.pages?.[row.id]:null;
 const liveRoute=published?.slug===row.published_slug?sanciPageRoute(published,row.site_id):null;
 return {draftPublicRoute:current?.slug===row.slug?draftRoute?.path??null:null,
  draftSiteShell:current?.slug===row.slug&&isSanciSiteShell(current,row.site_id),
  publishedPublicRoute:liveRoute?.path??null,publishedSiteShell:published?.slug===row.published_slug&&isSanciSiteShell(published,row.site_id)};
}
function serialize(row:PageRow,includeContent=true){const raw=includeContent?parse(row.content_json):null;const nodes=raw?.pages?.[row.id]?.nodes;const nodeLimitExceeded=Boolean(includeContent&&hasExcessPageNodes(nodes));const childReferenceLimitExceeded=Boolean(includeContent&&!nodeLimitExceeded&&hasExcessPageChildReferences(nodes));const document=includeContent&&!nodeLimitExceeded&&!childReferenceLimitExceeded?normalizeEditorDocument(raw,row.id,row.title,row.slug,row.description):null;const revision=Number(row.revision??document?.revision??document?.pages?.[row.id]?.revision??0);return{id:row.id,lifecycleToken:parsePageEpoch(row.lifecycleRaw),listLifecycleToken:parsePageEpoch(row.listLifecycleRaw),slug:row.slug,title:row.title,description:row.description,sortOrder:row.sort_order,revision,...brandPublicationMeta(row,document),...(includeContent?nodeLimitExceeded?{editorNodeLimitExceeded:true}:childReferenceLimitExceeded?{editorChildReferenceLimitExceeded:true}:{content:document||raw}:{}),isPublished:Boolean(row.is_published),hasUnpublishedChanges:Boolean(row.is_published)&&((row.publishedRevisionVersion==null?row.content_json!==row.published_content_json:revision!==row.publishedRevisionVersion)||row.parent_page_id!==row.published_parent_page_id),parentPageId:row.parent_page_id??null,publishedParentPageId:row.published_parent_page_id??null,publishedSlug:row.published_slug??null,archivedAt:row.archived_at??null,publishedRevisionId:row.published_revision_id??null,publishedRevisionVersion:row.publishedRevisionVersion??null,createdAt:row.created_at,updatedAt:row.updated_at}}
function validSlug(value:string){return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)}
function duplicateDocument(source:PageRow,id:string,title:string,slug:string,description:string,siteId:string){
 const raw=parse(source.content_json);let registry;try{if(hasAuthoredBreakpointData(raw,source.id))registry=admittedAuthoredBreakpointContext(raw,source.id,siteId);}catch{return null;}
 if(hasExcessPageNodes(raw?.pages?.[source.id]?.nodes)||hasExcessPageChildReferences(raw?.pages?.[source.id]?.nodes))return null;
 const document=normalizeEditorDocument(raw,source.id,source.title,source.slug,source.description);
 if(!document||!canonical(document,source.id))return null;
 const page=document.pages[source.id];
 const scopedDocument={...document,activePageId:source.id,siteId,pages:{[source.id]:page}};
 if(validateDraftStructure(scopedDocument,source.id))return null;
 const nodeIds=new Map<string,string>(Object.keys(page.nodes).map((nodeId:string)=>[nodeId,nodeId===page.rootId?`root-${id}`:`node-${crypto.randomUUID()}`] as [string,string]));
 const nodes:Record<string,any>={};
 for(const [oldId,node] of Object.entries<any>(page.nodes)){
  const nextId=nodeIds.get(oldId)!;
  const copy={...structuredClone(node),id:nextId,parentId:node.parentId?nodeIds.get(node.parentId)??null:null,children:node.children.map((childId:string)=>nodeIds.get(childId))};
  // Duplicate creates independently editable nodes; remap safe same-page
  // action references alongside hierarchy IDs and detach component links
  // whose instance fingerprints include the original node IDs.
  if(Array.isArray(copy.interactions))copy.interactions=copy.interactions.map((action:any)=>action&&typeof action==='object'&&nodeIds.has(action.targetId)?{...action,targetId:nodeIds.get(action.targetId)}:action);
  if(isLinkedComponentInstance(copy))copy.component=null;
  nodes[nextId]=copy;
 }
 const nextPage={...structuredClone(page),id,name:title,slug,status:'draft',rootId:nodeIds.get(page.rootId),nodes,revision:1,metadata:{...(page.metadata||{}),title,description,canonical:''}};
 const chains=registry?remapPageMotionChains(page,nodeIds,registry):remapPageMotionChains(page,nodeIds);if(chains)nextPage.metadata.motionChains=chains;
 const nextDocument={...scopedDocument,activePageId:id,revision:1,pages:{[id]:nextPage}};
 return validateDraftStructure(nextDocument,id)?null:nextDocument;
}
type ScopedPageAccess = Omit<PageLifecycleAccess,"user"> & {user:Pick<PageLifecycleAccess["user"],"id">};
async function adminPagesRouteImpl(request:Request,env:Env,siteId:string,context?:ScopedPageAccess):Promise<Response>{
 const access=context??await pageLifecycleAccess(request,env,siteId);if(access instanceof Response)return access;
 if(context){const denied=await context.denial();if(denied)return denied;}
 const {user,fence:writeFence,denial:membershipDeniedAfterRace}=access;
 const listKey=listEpochKey(siteId),pageKey=(id:string)=>pageEpochKey(siteId,id);
 const footerUses=async(id:string)=>Boolean(await env.DB.prepare(`SELECT 1 FROM pages WHERE site_id=? AND id=? AND ${footerPageReferenceSql}`).bind(siteId,id).first());
 const footerInUse=()=>error('PAGE_IN_USE',409,'Az oldal a mentett vagy közzétett láblécben szerepel. Távolítsd el, majd publikáld a lábléc módosítását.');
 const epochColumns=(alias='pages')=>`${pageEpochSelect(alias)} AS lifecycleRaw,${listEpochSelect(`${alias}.site_id`)} AS listLifecycleRaw`;
 if(request.method==='GET'){
  const url=new URL(request.url),metaOnly=url.searchParams.get('meta')==='1',archived=url.searchParams.get('archived')==='1';
  if(url.searchParams.has('publishedRouteUsages')){
   const slug=url.searchParams.get('slug')||'';
   if(url.searchParams.size!==2||url.searchParams.get('publishedRouteUsages')!=='1'||!validSlug(slug)||slug.length>80)
    return error('INVALID_ROUTE_USAGE_QUERY',400,'A publikált útvonal-előnézet kérése hibás.');
   const rows=await env.DB.prepare(`SELECT id,published_slug AS slug,published_title AS title,published_content_json AS document FROM pages WHERE site_id=? AND is_published=1 AND published_content_json IS NOT NULL AND published_slug IS NOT NULL ORDER BY id LIMIT 1001`).bind(siteId).all<{id:string;slug:string;title:string;document:string}>();
   if(rows.results.length>1000)return error('PUBLISHED_ROUTE_CATALOG_INCOMPLETE',409,'A publikált oldalkatalógus mérete miatt a függőségi előnézet nem teljes.');
   let totalBytes=0;const snapshots=[];
   for(const row of rows.results){
    if(typeof row.document!=='string')return error('PUBLISHED_ROUTE_CATALOG_INCOMPLETE',409,'Egy publikált oldal pillanatképe hiányzik.');
    totalBytes+=new TextEncoder().encode(row.document).length;
    if(totalBytes>16_000_000)return error('PUBLISHED_ROUTE_CATALOG_INCOMPLETE',409,'A publikált oldalkatalógus túl nagy a teljes függőségi előnézethez.');
    const document=parse(row.document),nodes=document?.pages?.[row.id]?.nodes;
    if(hasExcessPageNodes(nodes)||hasExcessPageChildReferences(nodes)||validateDraftStructure(document,row.id))
     return error('PUBLISHED_ROUTE_CATALOG_INCOMPLETE',409,'Egy publikált oldal szerkezete nem ellenőrizhető teljesen.');
    snapshots.push({id:row.id,slug:row.slug,title:row.title,document});
   }
   let origins:string[]=[new URL(request.url).origin];
   try{
    const domains=await env.DB.prepare("SELECT hostname FROM site_domains WHERE site_id=? AND status='verified' AND verified_at IS NOT NULL ORDER BY hostname").bind(siteId).all<{hostname:string}>();
    origins=[...new Set([...origins,...domains.results.flatMap(row=>{
     if(typeof row.hostname!=='string'||!/^(?=.{1,253}$)[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(row.hostname))return [];
     try{const trusted=new URL(`https://${row.hostname}`);return trusted.hostname===row.hostname&&trusted.origin===`https://${row.hostname}`?[trusted.origin]:[]}catch{return []}
    })])];
   }catch{return error('PUBLISHED_ROUTE_CATALOG_INCOMPLETE',409,'Az ellenőrzött saját domainek listája nem olvasható; a teljes útvonal-előnézet nem garantálható.');}
   const inventory=collectPublishedPageSlugUsages(snapshots,slug,siteId,origins);
   if(!inventory.complete)return error('PUBLISHED_ROUTE_CATALOG_INCOMPLETE',409,inventory.reason||'A publikált útvonalak teljes leltára nem ellenőrizhető.');
   const denied=await membershipDeniedAfterRace();if(denied)return denied;
   const safeReferences=inventory.references.map(({href,...reference})=>reference);
   return json({ok:true,data:{...inventory,references:safeReferences}},200,{'Cache-Control':'private, no-store'});
  }
  // LEFT JOIN retains one token-only sentinel row even for an empty list,
  // and both epoch values are from the same SQL snapshot as the rows.
  const rows=await env.DB.prepare(`SELECT p.*,${pageEpochSelect('p')} AS lifecycleRaw,${listEpochSelect('s.id')} AS listLifecycleRaw,COALESCE((SELECT MAX(er.version) FROM editor_revisions er WHERE er.page_id=p.id),0) AS revision,(SELECT er.version FROM editor_revisions er WHERE er.id=p.published_revision_id AND er.page_id=p.id) AS publishedRevisionVersion FROM sites s LEFT JOIN pages p ON p.site_id=s.id AND p.archived_at IS ${archived?'NOT ':''}NULL WHERE s.id=? AND ${writeFence.sql} ORDER BY p.sort_order ASC,p.id ASC`).bind(siteId,...writeFence.args).all<PageRow>();
  if(!rows.results.length)return epochConflict();const listLifecycleToken=parsePageEpoch(rows.results[0].listLifecycleRaw);
  if(listLifecycleToken===null||rows.results.some(r=>r.id!==null&&parsePageEpoch(r.lifecycleRaw)===null))return epochUnavailable();
  let verifiedRouteOrigins:string[]=[],verifiedRouteOriginsComplete=true;
  try{
   const domains=await env.DB.prepare("SELECT hostname FROM site_domains WHERE site_id=? AND status='verified' AND verified_at IS NOT NULL ORDER BY hostname").bind(siteId).all<{hostname:string}>();
   verifiedRouteOrigins=[...new Set(domains.results.flatMap(row=>{
    if(typeof row.hostname!=='string'||!/^(?=.{1,253}$)[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(row.hostname))return [];
    try{const url=new URL(`https://${row.hostname}`);return url.hostname===row.hostname&&url.origin===`https://${row.hostname}`?[url.origin]:[]}catch{return []}
   }))];
  }catch{verifiedRouteOriginsComplete=false;}
  const denied=await membershipDeniedAfterRace();if(denied)return denied;
  return json({ok:true,data:rows.results.filter(r=>r.id!==null).map(r=>serialize(r,!metaOnly)),listLifecycleToken,verifiedRouteOrigins,verifiedRouteOriginsComplete});
 }
 let body:PageBody;try{body=await request.json() as PageBody}catch{return error('INVALID_JSON',400)}if(!body||typeof body!=='object'||Array.isArray(body))return error('INVALID_JSON',400);
 if(Object.hasOwn(body,'expectedOwnerUserId')&&body.expectedOwnerUserId!==user.id)return error('EDITOR_ACCOUNT_CHANGED',409,'A szerkesztés óta másik fiók jelentkezett be. Nem történt oldalírás.');
 const checkEpochs=(row:EpochRow,requireList=false):Response|null=>{
  const pageError=observeEpoch(row.lifecycleRaw,body.expectedLifecycleToken);if(pageError)return pageError;
  if(parsePageEpoch(row.listLifecycleRaw)===null)return epochUnavailable();
  return requireList?observeEpoch(row.listLifecycleRaw,body.expectedListLifecycleToken):body.expectedListLifecycleToken!==undefined?observeEpoch(row.listLifecycleRaw,body.expectedListLifecycleToken):null;
 };
 const observedGuards=(id:string,row:EpochRow,includeList=true)=>{
  const page=epochFence(pageKey(id),parsePageEpoch(row.lifecycleRaw)!);if(!includeList)return page;
  const list=epochFence(listKey,parsePageEpoch(row.listLifecycleRaw)!);return {sql:`${page.sql} AND ${list.sql}`,args:[...page.args,...list.args]};
 };
 const verifyNoop=async(id:string,row:EpochRow,version?:number,includeList=true):Promise<Response|null>=>{
  const guard=observedGuards(id,row,includeList),current=await env.DB.prepare(`SELECT 1 AS current FROM pages WHERE id=? AND site_id=? AND ${guard.sql} AND ${writeFence.sql}${version===undefined?'':' AND (SELECT COALESCE(MAX(version),0) FROM editor_revisions WHERE page_id=pages.id)=?'} LIMIT 1`).bind(id,siteId,...guard.args,...writeFence.args,...(version===undefined?[]:[version])).first<{current:number}>();
  if(current?.current===1)return null;return (await membershipDeniedAfterRace())??epochConflict();
 };
 if(request.method==='PATCH'&&body.action!==undefined){
  const id=typeof body.id==='string'?body.id:'';
  if(!id)return error('INVALID_PAGE_ID',400);
  if(body.action==='setParent'){
   if(!('parentPageId' in body)||!('expectedParentPageId' in body)||!(body.parentPageId===null||typeof body.parentPageId==='string')||!(body.expectedParentPageId===null||typeof body.expectedParentPageId==='string'))return error('INVALID_PAGE_PARENT',400);
   const parentPageId=body.parentPageId,expectedParentPageId=body.expectedParentPageId;
   if(typeof parentPageId==='string'&&!parentPageId.trim())return error('INVALID_PAGE_PARENT',400);
   const observed=await env.DB.prepare(`SELECT parent_page_id,content_json,published_content_json,${epochColumns()} FROM pages WHERE id=? AND site_id=? AND archived_at IS NULL`).bind(id,siteId).first<EpochRow&{parent_page_id:string|null;content_json:string;published_content_json:string|null}>();if(!observed)return error('PAGE_NOT_FOUND',404);if(!AUTHORED_BREAKPOINTS_READY&&(hasAuthoredBreakpointData(parse(observed.content_json),id)||hasAuthoredBreakpointData(parse(observed.published_content_json??'null'),id)))return error('AUTHORED_BREAKPOINTS_FROZEN',409);
   const epochError=checkEpochs(observed,true);if(epochError)return epochError;
   if(observed.parent_page_id!==expectedParentPageId)return epochConflict();
   const lifecycleToken=parsePageEpoch(observed.lifecycleRaw)!,oldList=parsePageEpoch(observed.listLifecycleRaw)!;
   if(observed.parent_page_id===parentPageId){const denied=await verifyNoop(id,observed);if(denied)return denied;return ok({id,parentPageId,changed:false,lifecycleToken,listLifecycleToken:oldList});}
   const guard=observedGuards(id,observed),listLifecycleToken=newPageEpoch();
   const result=await env.DB.batch([
    env.DB.prepare(`UPDATE pages SET parent_page_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND site_id=? AND archived_at IS NULL AND parent_page_id IS ? AND parent_page_id IS NOT ? AND ${guard.sql} AND ${writeFence.sql}`).bind(parentPageId,id,siteId,expectedParentPageId,parentPageId,...guard.args,...writeFence.args),
    env.DB.prepare('INSERT INTO audit_log (id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes()=1').bind(crypto.randomUUID(),user.id,'page.parent.update','page',id,JSON.stringify({parentPageId,previousParentPageId:expectedParentPageId})),
    rotateEpoch(env,listKey,listLifecycleToken)
   ]);
   if(Number(result[0]?.meta?.changes??0)!==1){const denied=await membershipDeniedAfterRace();if(denied)return denied;return epochConflict();}
   return ok({id,parentPageId,changed:true,lifecycleToken,listLifecycleToken});
  }
  if(body.action!=='archive'&&body.action!=='restore')return error('INVALID_PAGE_ACTION',400);
  const row=await env.DB.prepare(`SELECT id,archived_at,is_published,published_revision_id,content_json,published_content_json,${epochColumns()},COALESCE((SELECT MAX(version) FROM editor_revisions WHERE page_id=pages.id),0) AS version FROM pages WHERE id=? AND site_id=? LIMIT 1`).bind(id,siteId).first<EpochRow&{id:string;archived_at:string|null;is_published:number;published_revision_id:string|null;version:number;content_json:string;published_content_json:string|null}>();
  if(!row)return error('PAGE_NOT_FOUND',404);if(!AUTHORED_BREAKPOINTS_READY&&(hasAuthoredBreakpointData(parse(row.content_json),id)||hasAuthoredBreakpointData(parse(row.published_content_json??'null'),id)))return error('AUTHORED_BREAKPOINTS_FROZEN',409);
  if(body.expectedVersion===undefined)return error('EXPECTED_VERSION_REQUIRED',428);
  if(!Number.isSafeInteger(body.expectedVersion)||Number(body.expectedVersion)<0)return error('INVALID_EXPECTED_VERSION',400);
  if(body.expectedVersion!==row.version)return error('REVISION_CONFLICT',409,'Az oldal időközben módosult. Töltsd újra az oldallistát.');
  const epochError=checkEpochs(row);if(epochError)return epochError;const guard=observedGuards(id,row);
  const archive=body.action==='archive';const lifecycleToken=newPageEpoch(),listLifecycleToken=newPageEpoch();
  if(archive&&await footerUses(id))return footerInUse();
  if(archive===Boolean(row.archived_at)){const denied=await verifyNoop(id,row,row.version);if(denied)return denied;return ok({id,archivedAt:row.archived_at,isPublished:Boolean(row.is_published),changed:false,lifecycleToken:parsePageEpoch(row.lifecycleRaw),listLifecycleToken:parsePageEpoch(row.listLifecycleRaw)});}
  try{
   const result=await env.DB.batch([
    env.DB.prepare(`UPDATE pages SET archived_at=${archive?'CURRENT_TIMESTAMP':'NULL'},sort_order=${archive?'sort_order':'(SELECT COALESCE(MAX(p.sort_order),-1)+1 FROM pages p WHERE p.site_id=pages.site_id AND p.archived_at IS NULL)'},is_published=0,published_content_json=NULL,published_revision_id=NULL,published_parent_page_id=NULL,published_slug=NULL,published_title=NULL,published_description=NULL,published_at=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND site_id=? AND archived_at IS ? AND is_published=? AND published_revision_id IS ? AND (SELECT COALESCE(MAX(version),0) FROM editor_revisions WHERE page_id=?)=? AND ${guard.sql} AND ${writeFence.sql}${archive?' AND NOT '+footerPageReferenceSql:''}`).bind(id,siteId,row.archived_at,row.is_published,row.published_revision_id,id,row.version,...guard.args,...writeFence.args),
    env.DB.prepare('INSERT INTO audit_log (id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes()=1').bind(crypto.randomUUID(),user.id,archive?'page.archive':'page.restore','page',id,'{}'),
    rotateEpoch(env,pageKey(id),lifecycleToken),rotateEpoch(env,listKey,listLifecycleToken),
    ...(archive?[env.DB.prepare('UPDATE pages SET sort_order=sort_order-1 WHERE site_id=? AND archived_at IS NULL AND changes()=1 AND sort_order>(SELECT sort_order FROM pages WHERE id=?)').bind(siteId,id)]:[])
   ]);
   if(Number(result[0]?.meta?.changes??0)!==1){const denied=await membershipDeniedAfterRace();if(denied)return denied;return error('REVISION_CONFLICT',409,'Az oldal állapota időközben módosult. Töltsd újra az oldallistát.');}
  }catch(e){
   if(String(e).includes('PAGE_HAS_CHILDREN')||String(e).includes('PAGE_HAS_PUBLISHED_CHILDREN'))return error('PAGE_HAS_CHILDREN',409,'Az oldalhoz gyermekoldal tartozik. Előbb helyezd át a gyermekeket, és szükség esetén publikáld őket.');
   if(String(e).includes('PAGE_IN_USE_BY_NAVIGATION'))return error('PAGE_IN_USE',409,'Az oldal a mentett vagy publikált navigációban szerepel. Távolítsd el a menüből, publikáld a menü módosítását, majd archiváld.');
   if(String(e).includes('LAST_ACTIVE_PAGE'))return error('LAST_PAGE',409,'Az utolsó aktív oldal nem archiválható.');
   throw e;
  }
  const committed=epochFence(pageKey(id),lifecycleToken);const updated=await env.DB.prepare(`SELECT archived_at FROM pages WHERE id=? AND site_id=? AND ${committed.sql} AND ${writeFence.sql}`).bind(id,siteId,...committed.args,...writeFence.args).first<{archived_at:string|null}>();if(!updated){const denied=await membershipDeniedAfterRace();return denied??epochConflict();}
  return ok({id,archivedAt:updated.archived_at,isPublished:false,changed:true,lifecycleToken,listLifecycleToken});
 }
 if(request.method==='DELETE'){
  const id=typeof body.id==='string'?body.id:'';if(!id)return error('INVALID_PAGE_ID',400);
  const existing=await env.DB.prepare(`SELECT sort_order,content_json,published_content_json,${epochColumns()},COALESCE((SELECT MAX(version) FROM editor_revisions WHERE page_id=pages.id),0) AS version FROM pages WHERE id=? AND site_id=? AND archived_at IS NULL LIMIT 1`).bind(id,siteId).first<EpochRow&{sort_order:number;version:number;content_json:string;published_content_json:string|null}>();
  if(!existing)return error('PAGE_NOT_FOUND',404);if(!AUTHORED_BREAKPOINTS_READY&&(hasAuthoredBreakpointData(parse(existing.content_json),id)||hasAuthoredBreakpointData(parse(existing.published_content_json??'null'),id)))return error('AUTHORED_BREAKPOINTS_FROZEN',409);
  if(body.expectedVersion===undefined)return error('EXPECTED_VERSION_REQUIRED',428);
  if(!Number.isSafeInteger(body.expectedVersion)||Number(body.expectedVersion)<0)return error('INVALID_EXPECTED_VERSION',400);
  if(body.expectedVersion!==existing.version)return error('REVISION_CONFLICT',409,'Az oldal időközben módosult. Töltsd újra az oldallistát.');
  const epochError=checkEpochs(existing);if(epochError)return epochError;const guard=observedGuards(id,existing),lifecycleToken=newPageEpoch(),listLifecycleToken=newPageEpoch();
  const count=async()=>Number((await env.DB.prepare('SELECT COUNT(*) AS count FROM pages WHERE site_id=? AND archived_at IS NULL').bind(siteId).first<{count:number}>())?.count||0);
  if(await count()<=1)return error('LAST_PAGE',409,'Az utolsó oldal nem törölhető.');
  if(await footerUses(id))return footerInUse();
  // Recheck the active page count and observed revision/order at write time.
  // The audit and compaction run only when this delete wins; a concurrent
  // archive/delete/save must not create accidental secondary writes.
  const statements=[
   env.DB.prepare(`DELETE FROM pages WHERE id=? AND site_id=? AND archived_at IS NULL AND sort_order=? AND (SELECT COALESCE(MAX(version),0) FROM editor_revisions WHERE page_id=?)=? AND (SELECT COUNT(*) FROM pages WHERE site_id=? AND archived_at IS NULL)>1 AND ${guard.sql} AND ${writeFence.sql} AND NOT ${footerPageReferenceSql}`).bind(id,siteId,existing.sort_order,id,existing.version,siteId,...guard.args,...writeFence.args),
   env.DB.prepare('INSERT INTO audit_log (id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes()=1').bind(crypto.randomUUID(),user.id,'page.delete','page',id,'{}'),
   rotateEpoch(env,pageKey(id),lifecycleToken),rotateEpoch(env,listKey,listLifecycleToken),
   env.DB.prepare('UPDATE pages SET sort_order=sort_order-1 WHERE site_id=? AND archived_at IS NULL AND changes()=1 AND sort_order>?').bind(siteId,existing.sort_order)
  ];
  try{
   const results=await env.DB.batch(statements);
   // D1 meta.changes includes cascaded revision-row deletions. The audit
   // row is inserted only when SQL changes() confirms the one target page
   // was deleted; it proves this batch won without misreporting a commit.
   if(Number(results[0]?.meta?.changes??0)<1||Number(results[1]?.meta?.changes??0)!==1){const denied=await membershipDeniedAfterRace();if(denied)return denied;if(await count()<=1)return error('LAST_PAGE',409,'Az utolsó oldal nem törölhető.');return error('REVISION_CONFLICT',409,'Az oldal időközben módosult. Töltsd újra az oldallistát.');}
  }catch(e){if(String(e).includes('PAGE_HAS_REDIRECTS'))return error('PAGE_HAS_REDIRECTS',409,'Az oldalnak korábbi publikus URL-je van. A hivatkozások megőrzése miatt véglegesen nem törölhető.');if(String(e).includes('PAGE_HAS_CHILDREN'))return error('PAGE_HAS_CHILDREN',409,'Az oldalhoz gyermekoldal tartozik. Előbb helyezd át a gyermekeket.');if(String(e).includes('PAGE_IN_USE_BY_NAVIGATION'))return error('PAGE_IN_USE',409,'Az oldal a mentett vagy publikált navigációban szerepel. Távolítsd el a menüből, publikáld a menü módosítását, majd próbáld újra.');throw e}
  return ok({id,deleted:true,lifecycleToken,listLifecycleToken});
 }
 if(request.method==='PATCH'){
  const id=typeof body.id==='string'?body.id:'';const requestedOrder=typeof body.sortOrder==='number'?Math.floor(body.sortOrder):null;const title=typeof body.title==='string'?body.title.trim():'';const requestedSlug=typeof body.slug==='string'?body.slug.trim().toLowerCase():'';const requestedDescription=typeof body.description==='string'?body.description.trim():null;
  if(!id)return error('INVALID_PAGE_ID',400);if(requestedOrder!==null&&requestedOrder<0)return error('INVALID_PAGE_ORDER',400);if(title&&title.length>160)return error('INVALID_PAGE_TITLE',400);if(requestedSlug&&(!validSlug(requestedSlug)||requestedSlug.length>80))return error('INVALID_PAGE_SLUG',400,'A slug csak kisbetűs betűket, számokat és kötőjeleket tartalmazhat.');if(requestedDescription!==null&&requestedDescription.length>500)return error('INVALID_PAGE_DESCRIPTION',400);if(!title&&!requestedSlug&&requestedDescription===null&&requestedOrder===null)return error('INVALID_PAGE_UPDATE',400);
  const existing=await env.DB.prepare(`SELECT id,site_id,slug,title,description,content_json,published_content_json,parent_page_id,published_parent_page_id,published_slug,is_published,published_revision_id,sort_order,created_at,updated_at,${epochColumns()},COALESCE((SELECT MAX(version) FROM editor_revisions WHERE page_id=pages.id),0) AS revision,(SELECT version FROM editor_revisions WHERE id=pages.published_revision_id AND page_id=pages.id) AS publishedRevisionVersion FROM pages WHERE id=? AND site_id=? AND archived_at IS NULL LIMIT 1`).bind(id,siteId).first<PageRow>();if(!existing)return error('PAGE_NOT_FOUND',404);
  const epochError=checkEpochs(existing,requestedOrder!==null);if(epochError)return epochError;
  const guard=observedGuards(id,existing,requestedOrder!==null),listLifecycleToken=requestedOrder!==null?newPageEpoch():parsePageEpoch(existing.listLifecycleRaw)!;
  if(hasExcessPageNodes(parse(existing.content_json)?.pages?.[id]?.nodes))return error('EDITOR_NODE_LIMIT_EXCEEDED',413,`Egy oldalon legfeljebb ${MAX_PAGE_NODE_COUNT} szerkeszthető elem lehet.`);if(hasExcessPageChildReferences(parse(existing.content_json)?.pages?.[id]?.nodes))return error('EDITOR_CHILD_REFERENCE_LIMIT_EXCEEDED',413,`Egy oldalon legfeljebb ${MAX_PAGE_CHILD_REFERENCE_COUNT} gyermekhivatkozás lehet.`);
  if(!AUTHORED_BREAKPOINTS_READY&&('title' in body||'slug' in body||'description' in body)&&(hasAuthoredBreakpointData(parse(existing.content_json),id)||hasAuthoredBreakpointData(parse(existing.published_content_json??'null'),id)))return error('AUTHORED_BREAKPOINTS_FROZEN',409);
  const orderedPages=requestedOrder===null?null:(await env.DB.prepare('SELECT id,sort_order FROM pages WHERE site_id=? AND archived_at IS NULL ORDER BY sort_order ASC,id ASC').bind(siteId).all<{id:string;sort_order:number}>()).results;
  if(requestedOrder!==null&&requestedOrder>=orderedPages!.length)return error('INVALID_PAGE_ORDER',400);
  const nextTitle=title||existing.title;const nextSlug=requestedSlug||existing.slug;const nextDescription=requestedDescription===null?existing.description:requestedDescription;const nextOrder=requestedOrder===null?existing.sort_order:requestedOrder;
  // Observe both the base document and its revision in one read. A second
  // MAX(version) query could attach the winner's new version to stale JSON.
  const currentVersion=Number(existing.revision??0);const hasExpectedVersion=typeof body.expectedVersion==='number'&&Number.isSafeInteger(body.expectedVersion)&&body.expectedVersion>=0;const suppliedExpectedVersion=body.expectedVersion!==undefined;if(suppliedExpectedVersion&&!hasExpectedVersion)return error('INVALID_EXPECTED_VERSION',400);const expectedVersion=hasExpectedVersion?body.expectedVersion as number:null;const metadataRequested='title' in body||'slug' in body||'description' in body;
  const document=normalizeEditorDocument(parse(existing.content_json),id,existing.title,existing.slug,existing.description);if(!document)return error('PAGE_NOT_CANONICAL',409,'Az oldal dokumentuma nem canonical Editor v2 Page Model.');
  const page=document.pages[id];page.name=nextTitle;page.slug=nextSlug;page.metadata=Object.assign({},(page.metadata&&typeof page.metadata==='object')?page.metadata:{}, {title:nextTitle,description:nextDescription});
  const contentChanged=nextTitle!==existing.title||nextSlug!==existing.slug||nextDescription!==existing.description;if(metadataRequested&&expectedVersion===null)return error('EXPECTED_VERSION_REQUIRED',428,'A módosításhoz szükséges a betöltött oldal verziója. Töltsd újra az oldalt.');if(metadataRequested&&expectedVersion!==currentVersion)return error('REVISION_CONFLICT',409,'Az oldal időközben módosult. Töltsd újra az oldalt a legfrissebb verzióval.');const revisionId=contentChanged?crypto.randomUUID():null;const nextVersion=contentChanged?currentVersion+1:currentVersion;const persistedDocument=contentChanged?{...document,siteId,activePageId:id,revision:nextVersion,pages:{[id]:{...document.pages[id],revision:nextVersion}}}:document;if(contentChanged&&validateDraftStructure(persistedDocument,id))return error('PAGE_NOT_CANONICAL',409,'Az oldal dokumentumhierarchiája hibás.');const contentJson=contentChanged?JSON.stringify(persistedDocument):existing.content_json;if(new TextEncoder().encode(contentJson).length>180000)return error('PAGE_TOO_LARGE',400);
  if(!contentChanged&&requestedOrder===null){const denied=await verifyNoop(id,existing,currentVersion,false);if(denied)return denied;return ok(serialize(existing,true));}
  if(!contentChanged&&requestedOrder===existing.sort_order&&orderedPages!.every((page,index)=>page.sort_order===index)){const denied=await verifyNoop(id,existing,currentVersion);if(denied)return denied;return ok(serialize(existing,true));}
  try{
   const statements:D1PreparedStatement[]=[];
   // Reordering a full list must be one compare-and-swap, not individual
   // stale index writes. The first atomic statement proves the exact active
   // tenant list/order observed above; subsequent statements depend on the
   // unique revision/audit ID inserted only by that successful guard.
   const orderGuard=orderedPages?{sql:` AND (SELECT json_group_array(json_array(id,sort_order)) FROM (SELECT id,sort_order FROM pages WHERE site_id=? AND archived_at IS NULL ORDER BY sort_order ASC,id ASC))=?`,args:[siteId,JSON.stringify(orderedPages.map(row=>[row.id,row.sort_order]))]}:{sql:'',args:[]};
   const auditId=crypto.randomUUID(),auditMeta=JSON.stringify({oldTitle:existing.title,title:nextTitle,oldSlug:existing.slug,slug:nextSlug,oldDescription:existing.description,description:nextDescription,oldSortOrder:existing.sort_order,sortOrder:nextOrder,version:contentChanged?nextVersion:null,revisionId});
   if(contentChanged)statements.push(env.DB.prepare(`INSERT INTO editor_revisions (id,page_id,version,document_json,created_by,note) SELECT ?,?,?,?,?,? WHERE (SELECT COALESCE(MAX(version),0) FROM editor_revisions WHERE page_id=?)=? AND EXISTS (SELECT 1 FROM pages WHERE id=? AND site_id=? AND archived_at IS NULL) AND ${guard.sql} AND ${writeFence.sql}${orderGuard.sql}`).bind(revisionId,id,nextVersion,contentJson,user.id,'Oldal metaadat módosítás',id,expectedVersion,id,siteId,...guard.args,...writeFence.args,...orderGuard.args));
   else statements.push(env.DB.prepare(`INSERT INTO audit_log (id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE ${guard.sql} AND ${writeFence.sql}${orderGuard.sql}`).bind(auditId,user.id,'page.update','page',id,auditMeta,...guard.args,...writeFence.args,...orderGuard.args));
   if(orderedPages){const currentIndex=orderedPages.findIndex(page=>page.id===id);if(currentIndex<0)return error('PAGE_NOT_FOUND',404);const [movingPage]=orderedPages.splice(currentIndex,1);orderedPages.splice(requestedOrder!,0,movingPage);orderedPages.forEach((page,index)=>{if(page.sort_order!==index)statements.push(env.DB.prepare(`UPDATE pages SET sort_order=? WHERE id=? AND site_id=? AND archived_at IS NULL AND EXISTS (SELECT 1 FROM ${contentChanged?'editor_revisions':'audit_log'} WHERE id=?)`).bind(index,page.id,siteId,contentChanged?revisionId:auditId))})}
   if(contentChanged){
    statements.push(env.DB.prepare(`UPDATE pages SET title=?,slug=?,description=?,content_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND site_id=? AND archived_at IS NULL AND EXISTS (SELECT 1 FROM editor_revisions WHERE id=?)`).bind(nextTitle,nextSlug,nextDescription,contentJson,id,siteId,revisionId));
    // Metadata edits update draft only; publish remains explicit. Audit is
    // gated by the same committed revision rather than a mutable changes().
    statements.push(env.DB.prepare('INSERT INTO audit_log (id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM editor_revisions WHERE id=?)').bind(auditId,user.id,'page.update','page',id,auditMeta,revisionId));
   }
   if(orderedPages)statements.push(rotateEpoch(env,listKey,listLifecycleToken,{sql:`EXISTS (SELECT 1 FROM ${contentChanged?'editor_revisions':'audit_log'} WHERE id=?)`,args:[(contentChanged?revisionId:auditId)!]}));
   const results=await env.DB.batch(statements);
   if(Number(results[0]?.meta?.changes??0)!==1){const denied=await membershipDeniedAfterRace();if(denied)return denied;return error('REVISION_CONFLICT',409,'Az oldal vagy az oldalsorrend időközben módosult. Töltsd újra az oldallistát.');}
  }catch(e){if(String(e).toLowerCase().includes('unique')){if(String(e).includes('editor_revisions'))return error('REVISION_CONFLICT',409,'Az oldal időközben módosult. Töltsd újra az oldalt a legfrissebb verzióval.');return error('SLUG_EXISTS',409,'Slug already exists')}throw e}
  return ok(serialize({...existing,listLifecycleRaw:listLifecycleToken==='initial'?null:JSON.stringify(listLifecycleToken),title:nextTitle,slug:nextSlug,description:nextDescription,sort_order:nextOrder,revision:nextVersion,content_json:contentJson,published_content_json:existing.published_content_json, published_revision_id:existing.published_revision_id},true))
 }
 if(request.method!=='POST')return error('METHOD_NOT_ALLOWED',405);
 const sourcePageId=typeof body.sourcePageId==='string'?body.sourcePageId.trim():'';
 if(sourcePageId){
  const title=typeof body.title==='string'?body.title.trim():'';
  const slug=typeof body.slug==='string'?body.slug.trim().toLowerCase():'';
  if(!title||title.length>160||!validSlug(slug)||slug.length>80)return error('INVALID_PAGE',400);
  const source=await env.DB.prepare(`SELECT id,slug,title,description,content_json,published_content_json,parent_page_id,published_parent_page_id,published_slug,is_published,published_revision_id,sort_order,created_at,updated_at,${epochColumns()},COALESCE((SELECT MAX(version) FROM editor_revisions WHERE page_id=pages.id),0) AS revision FROM pages WHERE id=? AND site_id=? AND archived_at IS NULL LIMIT 1`).bind(sourcePageId,siteId).first<PageRow>();
  if(!source)return error('PAGE_NOT_FOUND',404);
  if(body.expectedVersion===undefined)return error('EXPECTED_VERSION_REQUIRED',428);if(!Number.isSafeInteger(body.expectedVersion)||Number(body.expectedVersion)<0)return error('INVALID_EXPECTED_VERSION',400);if(body.expectedVersion!==source.revision)return epochConflict();
  const epochError=checkEpochs(source,true);if(epochError)return epochError;const guard=observedGuards(sourcePageId,source),listLifecycleToken=newPageEpoch(),lifecycleToken=newPageEpoch();
  if(hasExcessPageNodes(parse(source.content_json)?.pages?.[source.id]?.nodes))return error('EDITOR_NODE_LIMIT_EXCEEDED',413,`Egy oldalon legfeljebb ${MAX_PAGE_NODE_COUNT} szerkeszthető elem lehet.`);if(hasExcessPageChildReferences(parse(source.content_json)?.pages?.[source.id]?.nodes))return error('EDITOR_CHILD_REFERENCE_LIMIT_EXCEEDED',413,`Egy oldalon legfeljebb ${MAX_PAGE_CHILD_REFERENCE_COUNT} gyermekhivatkozás lehet.`);
  const id=crypto.randomUUID();
  const description=typeof body.description==='string'?body.description.trim():source.description;
  if(description.length>500)return error('INVALID_PAGE_DESCRIPTION',400);
  const document=duplicateDocument(source,id,title,slug,description,siteId);
  if(!document)return error('PAGE_NOT_CANONICAL',409,'Az oldal dokumentuma nem másolható biztonságosan.');
  const contentJson=JSON.stringify(document);
  if(new TextEncoder().encode(contentJson).length>180000)return error('PAGE_TOO_LARGE',400);
  const order=await env.DB.prepare('SELECT COALESCE(MAX(sort_order),-1)+1 AS next FROM pages WHERE site_id=? AND archived_at IS NULL').bind(siteId).first<{next:number}>();
  const sortOrder=Number(order?.next??0),revisionId=crypto.randomUUID();
  try{
   const result=await env.DB.batch([
    env.DB.prepare(`INSERT INTO pages (id,site_id,slug,title,description,content_json,published_content_json,published_revision_id,is_published,sort_order,published_slug,published_title,published_description,published_at,updated_at) SELECT ?,?,?,?,?,?,NULL,NULL,0,?,NULL,NULL,NULL,NULL,CURRENT_TIMESTAMP WHERE ${guard.sql} AND ${writeFence.sql} AND EXISTS (SELECT 1 FROM pages source WHERE source.id=? AND source.site_id=? AND source.archived_at IS NULL AND source.slug=? AND source.title=? AND source.description=? AND source.content_json=? AND (SELECT COALESCE(MAX(version),0) FROM editor_revisions WHERE page_id=source.id)=?)`).bind(id,siteId,slug,title,description,contentJson,sortOrder,...guard.args,...writeFence.args,source.id,siteId,source.slug,source.title,source.description,source.content_json,body.expectedVersion),
    env.DB.prepare('INSERT INTO editor_revisions (id,page_id,version,document_json,created_by,note) SELECT ?,?,?,?,?,? WHERE changes()=1').bind(revisionId,id,1,contentJson,user.id,`Oldal másolata: ${source.id}`),
    env.DB.prepare('INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes()=1').bind(crypto.randomUUID(),user.id,'page.duplicate','page',id,JSON.stringify({sourcePageId:source.id,slug,title,revisionId})),
    rotateEpoch(env,pageKey(id),lifecycleToken),rotateEpoch(env,listKey,listLifecycleToken)
   ]);
   if(Number(result[0]?.meta?.changes??0)!==1){const denied=await membershipDeniedAfterRace();if(denied)return denied;return error('REVISION_CONFLICT',409,'A másolt oldal vagy webhely időközben módosult. Töltsd újra az oldallistát.');}
  }catch(e){if(String(e).toLowerCase().includes('unique'))return error('SLUG_EXISTS',409,'Slug already exists');throw e}
  return ok({id,slug,title,description,content:document,isPublished:false,version:1,revisionId,sourcePageId:source.id,sortOrder,lifecycleToken,listLifecycleToken});
 }
 const title=typeof body.title==='string'?body.title.trim():'';
 const slug=typeof body.slug==='string'?body.slug.trim().toLowerCase():'';
 const description=typeof body.description==='string'?body.description.trim():'';
 const id=typeof body.id==='string'?body.id.trim():crypto.randomUUID();
 const document=body.document;
 if(!title||title.length>160||!validSlug(slug)||slug.length>80||description.length>500)return error('INVALID_PAGE',400);
 if(!canonical(document,id))return error('INVALID_EDITOR_DOCUMENT',400,'Az új oldalnak Editor v2 Page Model dokumentumot kell tartalmaznia.');if(hasExcessPageNodes((document as any).pages[id].nodes))return error('EDITOR_NODE_LIMIT_EXCEEDED',413,`Egy oldalon legfeljebb ${MAX_PAGE_NODE_COUNT} szerkeszthető elem lehet.`);if(hasExcessPageChildReferences((document as any).pages[id].nodes))return error('EDITOR_CHILD_REFERENCE_LIMIT_EXCEEDED',413,`Egy oldalon legfeljebb ${MAX_PAGE_CHILD_REFERENCE_COUNT} gyermekhivatkozás lehet.`);
 const rawDocument=document as Record<string,any>;
 if(rawDocument.siteId!==undefined&&rawDocument.siteId!==null&&rawDocument.siteId!==siteId)return error('SITE_SCOPE_MISMATCH',403,'A szerkesztési dokumentum másik webhelyhez tartozik.');
 if(body.isPublished!==undefined&&typeof body.isPublished!=='boolean')return error('INVALID_PUBLISH_MODE',400);
 const isPublished=body.isPublished===true;
 if(firstServiceFormWithChildren(rawDocument?.pages?.[id]))return error('FORM_CHILDREN_REQUIRE_REPARENT',409,SERVICE_FORM_CHILD_MESSAGE);
 const structureError=validateDraftStructure(rawDocument,id);if(structureError)return error(structureError,isPublished?409:400,structureError==='INVALID_RICH_TEXT_TABLE'?'A Rich Text táblázat cellaelrendezése hibás.':structureError==='INVALID_MOTION_KEYFRAMES'?'A kulcskockás animáció beállítása érvénytelen.':structureError==='INVALID_EDITOR_CONTENT'?'Az interaktív állapot beállítása érvénytelen.':'A dokumentum oldalhierarchiája hibás.');
 let initialDocument={...rawDocument,siteId,revision:1,pages:{[id]:{...rawDocument.pages[id],revision:1}}};
 let initialJson=JSON.stringify(initialDocument);
 if(new TextEncoder().encode(initialJson).length>180000)return error('PAGE_TOO_LARGE',400);
 let publishedInitialJson=initialJson;let rightsOrigins:ReadonlySet<string>=new Set();
 if(isPublished){const validationError=validatePublishDocument(initialDocument,id);if(validationError)return error(validationError,409,'Az új oldal dokumentuma publikálás előtt nem felel meg az Editor v2 Page Model ellenőrzésnek.');const formError=await validatePublicationForms(env.DB,siteId,initialDocument,id);if(formError)return error(formError,409,'A publikált oldal minden látható űrlapjához válassz publikált, ezen webhelyhez tartozó űrlapot.');const allowedMediaOrigins=(hasAbsoluteMediaLibraryUrl(initialDocument)||hasAbsoluteCreatorPublicationMediaUrl(initialDocument))?await mediaUrlOrigins(env,siteId,new URL(request.url).origin):new Set<string>();if(!allowedMediaOrigins)return error('MEDIA_NOT_FOUND',409,'A webhely média-domainjei nem ellenőrizhetők.');if(await validatePublicationAssets(env.DB,siteId,initialDocument,allowedMediaOrigins))return error('MEDIA_NOT_FOUND',409,'A publikált oldal valamelyik kiválasztott médiafájlja nem érhető el ehhez a webhelyhez.');rightsOrigins=allowedMediaOrigins;const rightsError=await validatePublicationMediaRights(env.DB,siteId,initialDocument,rightsOrigins);if(rightsError)return error(rightsError,409,publicationMediaRightsMessage);publishedInitialJson=JSON.stringify(canonicalizePublicationMediaReferences(initialDocument,allowedMediaOrigins));if(hasAuthoredBreakpointData(initialDocument,id)){initialJson=publishedInitialJson;initialDocument=JSON.parse(initialJson);}if(new TextEncoder().encode(publishedInitialJson).length>180000)return error('PAGE_TOO_LARGE',400);}
 const revisionId=crypto.randomUUID();
 const oldList=await readEpoch(env,listKey),oldPage=await readEpoch(env,pageKey(id));if(oldList===null||oldPage===null)return epochUnavailable();if(oldPage!=='initial')return epochConflict();const badList=validatePageEpochInput(body.expectedListLifecycleToken,false);if(badList)return badList;if(body.expectedListLifecycleToken!==undefined&&body.expectedListLifecycleToken!==oldList)return epochConflict();const listGuard=epochFence(listKey,oldList),pageGuard=epochFence(pageKey(id),'initial'),lifecycleToken=newPageEpoch(),listLifecycleToken=newPageEpoch();
 const nextOrderRow=await env.DB.prepare('SELECT COALESCE(MAX(sort_order),-1)+1 AS next FROM pages WHERE site_id=? AND archived_at IS NULL').bind(siteId).first<{next:number}>();
 const nextOrder=Number(nextOrderRow?.next??0);
 try{
  const publicationGuard=isPublished?publicationFormCommitGuard(initialDocument,id,siteId):{sql:'',params:[]};const rightsGuard=isPublished?publicationMediaRightsCommitGuard(initialDocument,siteId,rightsOrigins):{sql:'',params:[]};
  const guard={sql:` AND ${listGuard.sql} AND ${pageGuard.sql} AND ${writeFence.sql}${publicationGuard.sql}${rightsGuard.sql}`,params:[...listGuard.args,...pageGuard.args,...writeFence.args,...publicationGuard.params,...rightsGuard.params]};
  const pageValues='?,?,?,?,?,?,?,?,?,?,?,?,?,CASE WHEN ?=1 THEN CURRENT_TIMESTAMP ELSE NULL END,CURRENT_TIMESTAMP';
  const pageInsert=env.DB.prepare(`INSERT INTO pages (id,site_id,slug,title,description,content_json,published_content_json,published_revision_id,is_published,sort_order,published_slug,published_title,published_description,published_at,updated_at) SELECT ${pageValues} WHERE 1=1${guard.sql}`).bind(id,siteId,slug,title,description,initialJson,isPublished?publishedInitialJson:null,isPublished?revisionId:null,isPublished?1:0,nextOrder,isPublished?slug:null,isPublished?title:null,isPublished?description:null,isPublished?1:0,...guard.params);
  const revisionInsert=env.DB.prepare('INSERT INTO editor_revisions (id,page_id,version,document_json,created_by,note) SELECT ?,?,?,?,?,? WHERE changes()=1').bind(revisionId,id,1,initialJson,user.id,'Oldal létrehozva az Editor v2-ben');
  const audit=env.DB.prepare('INSERT INTO audit_log (id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes()=1').bind(crypto.randomUUID(),user.id,'page.create','page',id,JSON.stringify({slug,title,revisionId}));
  const result=await env.DB.batch([pageInsert,revisionInsert,audit,rotateEpoch(env,pageKey(id),lifecycleToken),rotateEpoch(env,listKey,listLifecycleToken)]);
  if(Number(result[0]?.meta?.changes||0)!==1){const denied=await membershipDeniedAfterRace();if(denied)return denied;if(await readEpoch(env,listKey)!==oldList||await readEpoch(env,pageKey(id))!==oldPage)return epochConflict();if(rightsGuard.sql&&await validatePublicationMediaRights(env.DB,siteId,initialDocument,rightsOrigins))return error('MEDIA_RIGHTS_RESTRICTED',409,publicationMediaRightsMessage);if(publicationGuard.sql)return error('FORM_NOT_PUBLISHED',409,'A kiválasztott űrlap időközben már nem publikált vagy nem érhető el ezen a webhelyen.');if(context){const count=await env.DB.prepare('SELECT COUNT(*) AS count FROM pages WHERE site_id=?').bind(siteId).first<{count:number}>();const stillAllowed=await membershipDeniedAfterRace();if(stillAllowed)return stillAllowed;const limit=await readCreatorPageLimit(env.DB,siteId,user.id);if(Number(count?.count??0)>=limit)return error('PAGE_LIMIT_REACHED',409,creatorPageLimitMessage(limit));}return error('PAGE_CREATE_CONFLICT',409,'A webhely jogosultsága vagy állapota időközben megváltozott.');}
 }catch(e){
  if(String(e).toLowerCase().includes('unique'))return error('SLUG_EXISTS',409,'Slug already exists');
  throw e;
 }
 return ok({id,slug,title,description,content:initialDocument,isPublished,version:1,revisionId,lifecycleToken,listLifecycleToken});
}

export async function adminPagesRoute(request:Request,env:Env,siteId:string=DEFAULT_SITE_ID,context?:ScopedPageAccess):Promise<Response>{
 if(context&&(siteId===DEFAULT_SITE_ID||!siteId.startsWith("creator_")||env.SITE_MEMBERSHIP_ENFORCEMENT!=="enabled"))return error("SITE_ACCESS_DENIED",403);
 try{return await adminPagesRouteImpl(request,env,siteId,context)}catch(e){
  if(String(e).includes('ARCHIVED_MEDIA_REFERENCE'))return error('MEDIA_NOT_FOUND',409,'A kiválasztott médiafájl időközben archiválva lett.');
  if(String(e).includes('PAGE_SLUG_RESERVED'))return error('SLUG_RESERVED',409,'A slug egy másik oldal élő vagy korábbi URL-je. Válassz másikat.');
  if(String(e).includes('PAGE_HIERARCHY_CYCLE'))return error('PAGE_HIERARCHY_CYCLE',409,'Az oldal nem lehet saját maga vagy leszármazottja alá rendezve.');
  if(String(e).includes('INVALID_PAGE_PARENT'))return error('INVALID_PAGE_PARENT',409,'A szülőoldal nem található ezen a webhelyen, vagy archivált.');
  if(String(e).includes('PAGE_ARCHIVED'))return error('PAGE_ARCHIVED',409,'Az oldal archiválva van. Először állítsd vissza piszkozatként.');
  throw e;
 }
}
