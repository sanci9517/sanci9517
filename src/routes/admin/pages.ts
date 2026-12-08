import {sanciPageRoute,isSanciSiteShell,sanciRouteForSlug,SANCI_SITE_SHELL_SLUG} from '../../../public/editor-v2/core/sanci-brand-routes.js';
import { error, ok } from "../../core/response";
import { pageLifecycleAccess } from "../../core/auth/page-lifecycle-access";
import { normalizeEditorDocument } from "../../core/page-model";
import type { Env } from "../../types/env";
import { auditStatement } from "../../core/audit";
import { DEFAULT_SITE_ID } from "../../core/site-context";
import { hasExcessPageNodes, MAX_PAGE_NODE_COUNT, hasExcessPageChildReferences, MAX_PAGE_CHILD_REFERENCE_COUNT } from "../../../public/editor-v2/core/hierarchy-limits.js";
import { validateDraftStructure, validatePublishDocument } from "../../core/editor-validation";
import { canonicalizePublicationMediaReferences, hasAbsoluteMediaLibraryUrl, validatePublicationAssets, validatePublicationForms, publicationFormCommitGuard } from "../../core/editor-publication";
import { mediaUrlOrigins } from "./media";
import { isLinkedComponentInstance } from "../../../public/editor-v2/core/component-instances.js";

type PageRow={site_id?:string;archived_at?:string|null;parent_page_id?:string|null;published_parent_page_id?:string|null;published_slug?:string|null;id:string;slug:string;title:string;description:string;content_json:string;published_content_json:string|null;is_published:number;published_revision_id:string|null;sort_order:number;created_at:string;updated_at:string;revision?:number;publishedRevisionVersion?:number|null};
type PageBody={action?:unknown;id?:unknown;parentPageId?:unknown;expectedParentPageId?:unknown;sourcePageId?:unknown;slug?:unknown;title?:unknown;description?:unknown;document?:unknown;isPublished?:unknown;sortOrder?:unknown;expectedVersion?:unknown};
function parse(value:string):any{try{return JSON.parse(value)}catch{return {}}}
function canonical(value:unknown,id:string):boolean{const d:any=value;const p=d?.pages?.[id];return Boolean(d&&d.type==='sanci-page-document'&&d.schemaVersion===1&&d.activePageId===id&&p&&p.id===id&&p.rootId&&p.nodes&&typeof p.nodes==='object'&&!Array.isArray(p.nodes))}
function brandPublicationMeta(row:PageRow,document:any){
 if(row.site_id!==DEFAULT_SITE_ID)return {};
 const draftSlug=sanciRouteForSlug(row.slug)||row.slug===SANCI_SITE_SHELL_SLUG;
 const liveSlug=sanciRouteForSlug(row.published_slug)||row.published_slug===SANCI_SITE_SHELL_SLUG;
 if(!draftSlug&&!liveSlug)return {};
 const current=document?.pages?.[row.id],draftRoute=sanciPageRoute(current,row.site_id);
 const raw=row.is_published&&liveSlug&&row.published_content_json?parse(row.published_content_json):null;
 const published=raw?.type==='sanci-page-document'&&raw.siteId===row.site_id?raw.pages?.[row.id]:null;
 const liveRoute=published?.slug===row.published_slug?sanciPageRoute(published,row.site_id):null;
 return {draftPublicRoute:current?.slug===row.slug?draftRoute?.path??null:null,
  draftSiteShell:current?.slug===row.slug&&isSanciSiteShell(current,row.site_id),
  publishedPublicRoute:liveRoute?.path??null,publishedSiteShell:published?.slug===row.published_slug&&isSanciSiteShell(published,row.site_id)};
}
function serialize(row:PageRow,includeContent=true){const raw=includeContent?parse(row.content_json):null;const nodes=raw?.pages?.[row.id]?.nodes;const nodeLimitExceeded=Boolean(includeContent&&hasExcessPageNodes(nodes));const childReferenceLimitExceeded=Boolean(includeContent&&!nodeLimitExceeded&&hasExcessPageChildReferences(nodes));const document=includeContent&&!nodeLimitExceeded&&!childReferenceLimitExceeded?normalizeEditorDocument(raw,row.id,row.title,row.slug,row.description):null;const revision=Number(row.revision??document?.revision??document?.pages?.[row.id]?.revision??0);return{id:row.id,slug:row.slug,title:row.title,description:row.description,sortOrder:row.sort_order,revision,...brandPublicationMeta(row,document),...(includeContent?nodeLimitExceeded?{editorNodeLimitExceeded:true}:childReferenceLimitExceeded?{editorChildReferenceLimitExceeded:true}:{content:document||raw}:{}),isPublished:Boolean(row.is_published),hasUnpublishedChanges:Boolean(row.is_published)&&((row.publishedRevisionVersion==null?row.content_json!==row.published_content_json:revision!==row.publishedRevisionVersion)||row.parent_page_id!==row.published_parent_page_id),parentPageId:row.parent_page_id??null,publishedParentPageId:row.published_parent_page_id??null,publishedSlug:row.published_slug??null,archivedAt:row.archived_at??null,publishedRevisionId:row.published_revision_id??null,publishedRevisionVersion:row.publishedRevisionVersion??null,createdAt:row.created_at,updatedAt:row.updated_at}}
function validSlug(value:string){return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)}
function duplicateDocument(source:PageRow,id:string,title:string,slug:string,description:string,siteId:string){
 const raw=parse(source.content_json);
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
 const nextDocument={...scopedDocument,activePageId:id,revision:1,pages:{[id]:nextPage}};
 return validateDraftStructure(nextDocument,id)?null:nextDocument;
}
async function adminPagesRouteImpl(request:Request,env:Env,siteId:string):Promise<Response>{
 const access=await pageLifecycleAccess(request,env,siteId);if(access instanceof Response)return access;
 const {user,fence:writeFence,denial:membershipDeniedAfterRace}=access;
 if(request.method==='GET'){const metaOnly=new URL(request.url).searchParams.get('meta')==='1';const rows=await env.DB.prepare(`SELECT p.*,COALESCE((SELECT MAX(er.version) FROM editor_revisions er WHERE er.page_id=p.id),0) AS revision,(SELECT er.version FROM editor_revisions er WHERE er.id=p.published_revision_id AND er.page_id=p.id) AS publishedRevisionVersion FROM pages p WHERE p.site_id=? AND ${new URL(request.url).searchParams.get('archived')==='1'?'p.archived_at IS NOT NULL':'p.archived_at IS NULL'} AND ${writeFence.sql} ORDER BY p.sort_order ASC`).bind(siteId,...writeFence.args).all<PageRow>();const denied=await membershipDeniedAfterRace();if(denied)return denied;return ok(rows.results.map(r=>serialize(r,!metaOnly)))}
 let body:PageBody;try{body=await request.json() as PageBody}catch{return error('INVALID_JSON',400)}if(!body||typeof body!=='object'||Array.isArray(body))return error('INVALID_JSON',400);
 if(request.method==='PATCH'&&body.action!==undefined){
  const id=typeof body.id==='string'?body.id:'';
  if(!id)return error('INVALID_PAGE_ID',400);
  if(body.action==='setParent'){
   if(!('parentPageId' in body)||!('expectedParentPageId' in body)||!(body.parentPageId===null||typeof body.parentPageId==='string')||!(body.expectedParentPageId===null||typeof body.expectedParentPageId==='string'))return error('INVALID_PAGE_PARENT',400);
   const parentPageId=body.parentPageId,expectedParentPageId=body.expectedParentPageId;
   if(typeof parentPageId==='string'&&!parentPageId.trim())return error('INVALID_PAGE_PARENT',400);
   const result=await env.DB.batch([
    env.DB.prepare(`UPDATE pages SET parent_page_id=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND site_id=? AND archived_at IS NULL AND parent_page_id IS ? AND parent_page_id IS NOT ? AND ${writeFence.sql}`).bind(parentPageId,id,siteId,expectedParentPageId,parentPageId,...writeFence.args),
    env.DB.prepare('INSERT INTO audit_log (id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes()=1').bind(crypto.randomUUID(),user.id,'page.parent.update','page',id,JSON.stringify({parentPageId,previousParentPageId:expectedParentPageId}))
   ]);
   if(Number(result[0]?.meta?.changes??0)!==1){const denied=await membershipDeniedAfterRace();if(denied)return denied;const current=await env.DB.prepare('SELECT parent_page_id FROM pages WHERE id=? AND site_id=? AND archived_at IS NULL').bind(id,siteId).first<{parent_page_id:string|null}>();if(!current)return error('PAGE_NOT_FOUND',404);if(current.parent_page_id===parentPageId)return ok({id,parentPageId,changed:false});return error('REVISION_CONFLICT',409,'Az oldal szülője időközben módosult. Töltsd újra az oldallistát.');}
   return ok({id,parentPageId,changed:true});
  }
  if(body.action!=='archive'&&body.action!=='restore')return error('INVALID_PAGE_ACTION',400);
  const row=await env.DB.prepare('SELECT id,archived_at,is_published,published_revision_id,COALESCE((SELECT MAX(version) FROM editor_revisions WHERE page_id=pages.id),0) AS version FROM pages WHERE id=? AND site_id=? LIMIT 1').bind(id,siteId).first<{id:string;archived_at:string|null;is_published:number;published_revision_id:string|null;version:number}>();
  if(!row)return error('PAGE_NOT_FOUND',404);
  if(body.expectedVersion===undefined)return error('EXPECTED_VERSION_REQUIRED',428);
  if(!Number.isSafeInteger(body.expectedVersion)||Number(body.expectedVersion)<0)return error('INVALID_EXPECTED_VERSION',400);
  if(body.expectedVersion!==row.version)return error('REVISION_CONFLICT',409,'Az oldal időközben módosult. Töltsd újra az oldallistát.');
  const archive=body.action==='archive';
  if(archive===Boolean(row.archived_at)){const denied=await membershipDeniedAfterRace();if(denied)return denied;return ok({id,archivedAt:row.archived_at,isPublished:Boolean(row.is_published),changed:false});}
  try{
   const result=await env.DB.batch([
    env.DB.prepare(`UPDATE pages SET archived_at=${archive?'CURRENT_TIMESTAMP':'NULL'},sort_order=${archive?'sort_order':'(SELECT COALESCE(MAX(p.sort_order),-1)+1 FROM pages p WHERE p.site_id=pages.site_id AND p.archived_at IS NULL)'},is_published=0,published_content_json=NULL,published_revision_id=NULL,published_parent_page_id=NULL,published_slug=NULL,published_title=NULL,published_description=NULL,published_at=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND site_id=? AND archived_at IS ? AND is_published=? AND published_revision_id IS ? AND (SELECT COALESCE(MAX(version),0) FROM editor_revisions WHERE page_id=?)=? AND ${writeFence.sql}`).bind(id,siteId,row.archived_at,row.is_published,row.published_revision_id,id,row.version,...writeFence.args),
    env.DB.prepare('INSERT INTO audit_log (id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes()=1').bind(crypto.randomUUID(),user.id,archive?'page.archive':'page.restore','page',id,'{}'),
    ...(archive?[env.DB.prepare('UPDATE pages SET sort_order=sort_order-1 WHERE site_id=? AND archived_at IS NULL AND changes()=1 AND sort_order>(SELECT sort_order FROM pages WHERE id=?)').bind(siteId,id)]:[])
   ]);
   if(Number(result[0]?.meta?.changes??0)!==1){const denied=await membershipDeniedAfterRace();if(denied)return denied;return error('REVISION_CONFLICT',409,'Az oldal állapota időközben módosult. Töltsd újra az oldallistát.');}
  }catch(e){
   if(String(e).includes('PAGE_HAS_CHILDREN')||String(e).includes('PAGE_HAS_PUBLISHED_CHILDREN'))return error('PAGE_HAS_CHILDREN',409,'Az oldalhoz gyermekoldal tartozik. Előbb helyezd át a gyermekeket, és szükség esetén publikáld őket.');
   if(String(e).includes('PAGE_IN_USE_BY_NAVIGATION'))return error('PAGE_IN_USE',409,'Az oldal a mentett vagy publikált navigációban szerepel. Távolítsd el a menüből, publikáld a menü módosítását, majd archiváld.');
   if(String(e).includes('LAST_ACTIVE_PAGE'))return error('LAST_PAGE',409,'Az utolsó aktív oldal nem archiválható.');
   throw e;
  }
  const updated=await env.DB.prepare('SELECT archived_at FROM pages WHERE id=? AND site_id=?').bind(id,siteId).first<{archived_at:string|null}>();
  return ok({id,archivedAt:updated?.archived_at??null,isPublished:false,changed:true});
 }
 if(request.method==='DELETE'){
  const id=typeof body.id==='string'?body.id:'';if(!id)return error('INVALID_PAGE_ID',400);
  const existing=await env.DB.prepare('SELECT sort_order,COALESCE((SELECT MAX(version) FROM editor_revisions WHERE page_id=pages.id),0) AS version FROM pages WHERE id=? AND site_id=? AND archived_at IS NULL LIMIT 1').bind(id,siteId).first<{sort_order:number;version:number}>();
  if(!existing)return error('PAGE_NOT_FOUND',404);
  if(body.expectedVersion===undefined)return error('EXPECTED_VERSION_REQUIRED',428);
  if(!Number.isSafeInteger(body.expectedVersion)||Number(body.expectedVersion)<0)return error('INVALID_EXPECTED_VERSION',400);
  if(body.expectedVersion!==existing.version)return error('REVISION_CONFLICT',409,'Az oldal időközben módosult. Töltsd újra az oldallistát.');
  const count=async()=>Number((await env.DB.prepare('SELECT COUNT(*) AS count FROM pages WHERE site_id=? AND archived_at IS NULL').bind(siteId).first<{count:number}>())?.count||0);
  if(await count()<=1)return error('LAST_PAGE',409,'Az utolsó oldal nem törölhető.');
  // Recheck the active page count and observed revision/order at write time.
  // The audit and compaction run only when this delete wins; a concurrent
  // archive/delete/save must not create accidental secondary writes.
  const statements=[
   env.DB.prepare(`DELETE FROM pages WHERE id=? AND site_id=? AND archived_at IS NULL AND sort_order=? AND (SELECT COALESCE(MAX(version),0) FROM editor_revisions WHERE page_id=?)=? AND (SELECT COUNT(*) FROM pages WHERE site_id=? AND archived_at IS NULL)>1 AND ${writeFence.sql}`).bind(id,siteId,existing.sort_order,id,existing.version,siteId,...writeFence.args),
   env.DB.prepare('INSERT INTO audit_log (id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes()=1').bind(crypto.randomUUID(),user.id,'page.delete','page',id,'{}'),
   env.DB.prepare('UPDATE pages SET sort_order=sort_order-1 WHERE site_id=? AND archived_at IS NULL AND changes()=1 AND sort_order>?').bind(siteId,existing.sort_order)
  ];
  try{
   const results=await env.DB.batch(statements);
   if(Number(results[0]?.meta?.changes??0)!==1){const denied=await membershipDeniedAfterRace();if(denied)return denied;if(await count()<=1)return error('LAST_PAGE',409,'Az utolsó oldal nem törölhető.');return error('REVISION_CONFLICT',409,'Az oldal időközben módosult. Töltsd újra az oldallistát.');}
  }catch(e){if(String(e).includes('PAGE_HAS_REDIRECTS'))return error('PAGE_HAS_REDIRECTS',409,'Az oldalnak korábbi publikus URL-je van. A hivatkozások megőrzése miatt véglegesen nem törölhető.');if(String(e).includes('PAGE_HAS_CHILDREN'))return error('PAGE_HAS_CHILDREN',409,'Az oldalhoz gyermekoldal tartozik. Előbb helyezd át a gyermekeket.');if(String(e).includes('PAGE_IN_USE_BY_NAVIGATION'))return error('PAGE_IN_USE',409,'Az oldal a mentett vagy publikált navigációban szerepel. Távolítsd el a menüből, publikáld a menü módosítását, majd próbáld újra.');throw e}
  return ok({id,deleted:true});
 }
 if(request.method==='PATCH'){
  const id=typeof body.id==='string'?body.id:'';const requestedOrder=typeof body.sortOrder==='number'?Math.floor(body.sortOrder):null;const title=typeof body.title==='string'?body.title.trim():'';const requestedSlug=typeof body.slug==='string'?body.slug.trim().toLowerCase():'';const requestedDescription=typeof body.description==='string'?body.description.trim():null;
  if(!id)return error('INVALID_PAGE_ID',400);if(requestedOrder!==null&&requestedOrder<0)return error('INVALID_PAGE_ORDER',400);if(title&&title.length>160)return error('INVALID_PAGE_TITLE',400);if(requestedSlug&&(!validSlug(requestedSlug)||requestedSlug.length>80))return error('INVALID_PAGE_SLUG',400,'A slug csak kisbetűs betűket, számokat és kötőjeleket tartalmazhat.');if(requestedDescription!==null&&requestedDescription.length>500)return error('INVALID_PAGE_DESCRIPTION',400);if(!title&&!requestedSlug&&requestedDescription===null&&requestedOrder===null)return error('INVALID_PAGE_UPDATE',400);
  const existing=await env.DB.prepare('SELECT id,slug,title,description,content_json,published_content_json,parent_page_id,published_parent_page_id,published_slug,is_published,published_revision_id,sort_order,created_at,updated_at,COALESCE((SELECT MAX(version) FROM editor_revisions WHERE page_id=pages.id),0) AS revision,(SELECT version FROM editor_revisions WHERE id=pages.published_revision_id AND page_id=pages.id) AS publishedRevisionVersion FROM pages WHERE id=? AND site_id=? AND archived_at IS NULL LIMIT 1').bind(id,siteId).first<PageRow>();if(!existing)return error('PAGE_NOT_FOUND',404);
  if(hasExcessPageNodes(parse(existing.content_json)?.pages?.[id]?.nodes))return error('EDITOR_NODE_LIMIT_EXCEEDED',413,`Egy oldalon legfeljebb ${MAX_PAGE_NODE_COUNT} szerkeszthető elem lehet.`);if(hasExcessPageChildReferences(parse(existing.content_json)?.pages?.[id]?.nodes))return error('EDITOR_CHILD_REFERENCE_LIMIT_EXCEEDED',413,`Egy oldalon legfeljebb ${MAX_PAGE_CHILD_REFERENCE_COUNT} gyermekhivatkozás lehet.`);
  const orderedPages=requestedOrder===null?null:(await env.DB.prepare('SELECT id,sort_order FROM pages WHERE site_id=? AND archived_at IS NULL ORDER BY sort_order ASC,id ASC').bind(siteId).all<{id:string;sort_order:number}>()).results;
  if(requestedOrder!==null&&requestedOrder>=orderedPages!.length)return error('INVALID_PAGE_ORDER',400);
  const nextTitle=title||existing.title;const nextSlug=requestedSlug||existing.slug;const nextDescription=requestedDescription===null?existing.description:requestedDescription;const nextOrder=requestedOrder===null?existing.sort_order:requestedOrder;
  // Observe both the base document and its revision in one read. A second
  // MAX(version) query could attach the winner's new version to stale JSON.
  const currentVersion=Number(existing.revision??0);const hasExpectedVersion=typeof body.expectedVersion==='number'&&Number.isSafeInteger(body.expectedVersion)&&body.expectedVersion>=0;const suppliedExpectedVersion=body.expectedVersion!==undefined;if(suppliedExpectedVersion&&!hasExpectedVersion)return error('INVALID_EXPECTED_VERSION',400);const expectedVersion=hasExpectedVersion?body.expectedVersion as number:null;const metadataRequested='title' in body||'slug' in body||'description' in body;
  const document=normalizeEditorDocument(parse(existing.content_json),id,existing.title,existing.slug,existing.description);if(!document)return error('PAGE_NOT_CANONICAL',409,'Az oldal dokumentuma nem canonical Editor v2 Page Model.');
  const page=document.pages[id];page.name=nextTitle;page.slug=nextSlug;page.metadata=Object.assign({},(page.metadata&&typeof page.metadata==='object')?page.metadata:{}, {title:nextTitle,description:nextDescription});
  const contentChanged=nextTitle!==existing.title||nextSlug!==existing.slug||nextDescription!==existing.description;if(metadataRequested&&expectedVersion===null)return error('EXPECTED_VERSION_REQUIRED',428,'A módosításhoz szükséges a betöltött oldal verziója. Töltsd újra az oldalt.');if(metadataRequested&&expectedVersion!==currentVersion)return error('REVISION_CONFLICT',409,'Az oldal időközben módosult. Töltsd újra az oldalt a legfrissebb verzióval.');const revisionId=contentChanged?crypto.randomUUID():null;const nextVersion=contentChanged?currentVersion+1:currentVersion;const persistedDocument=contentChanged?{...document,siteId,activePageId:id,revision:nextVersion,pages:{[id]:{...document.pages[id],revision:nextVersion}}}:document;if(contentChanged&&validateDraftStructure(persistedDocument,id))return error('PAGE_NOT_CANONICAL',409,'Az oldal dokumentumhierarchiája hibás.');const contentJson=contentChanged?JSON.stringify(persistedDocument):existing.content_json;if(new TextEncoder().encode(contentJson).length>180000)return error('PAGE_TOO_LARGE',400);
  if(!contentChanged&&requestedOrder===null){const denied=await membershipDeniedAfterRace();if(denied)return denied;return ok(serialize(existing,true));}
  if(!contentChanged&&requestedOrder===existing.sort_order&&orderedPages!.every((page,index)=>page.sort_order===index)){const denied=await membershipDeniedAfterRace();if(denied)return denied;return ok(serialize(existing,true));}
  try{
   const statements:D1PreparedStatement[]=[];
   // Reordering a full list must be one compare-and-swap, not individual
   // stale index writes. The first atomic statement proves the exact active
   // tenant list/order observed above; subsequent statements depend on the
   // unique revision/audit ID inserted only by that successful guard.
   const orderGuard=orderedPages?{sql:` AND (SELECT json_group_array(json_array(id,sort_order)) FROM (SELECT id,sort_order FROM pages WHERE site_id=? AND archived_at IS NULL ORDER BY sort_order ASC,id ASC))=?`,args:[siteId,JSON.stringify(orderedPages.map(row=>[row.id,row.sort_order]))]}:{sql:'',args:[]};
   const auditId=crypto.randomUUID(),auditMeta=JSON.stringify({oldTitle:existing.title,title:nextTitle,oldSlug:existing.slug,slug:nextSlug,oldDescription:existing.description,description:nextDescription,oldSortOrder:existing.sort_order,sortOrder:nextOrder,version:contentChanged?nextVersion:null,revisionId});
   if(contentChanged)statements.push(env.DB.prepare(`INSERT INTO editor_revisions (id,page_id,version,document_json,created_by,note) SELECT ?,?,?,?,?,? WHERE (SELECT COALESCE(MAX(version),0) FROM editor_revisions WHERE page_id=?)=? AND EXISTS (SELECT 1 FROM pages WHERE id=? AND site_id=? AND archived_at IS NULL) AND ${writeFence.sql}${orderGuard.sql}`).bind(revisionId,id,nextVersion,contentJson,user.id,'Oldal metaadat módosítás',id,expectedVersion,id,siteId,...writeFence.args,...orderGuard.args));
   else statements.push(env.DB.prepare(`INSERT INTO audit_log (id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE ${writeFence.sql}${orderGuard.sql}`).bind(auditId,user.id,'page.update','page',id,auditMeta,...writeFence.args,...orderGuard.args));
   if(orderedPages){const currentIndex=orderedPages.findIndex(page=>page.id===id);if(currentIndex<0)return error('PAGE_NOT_FOUND',404);const [movingPage]=orderedPages.splice(currentIndex,1);orderedPages.splice(requestedOrder!,0,movingPage);orderedPages.forEach((page,index)=>{if(page.sort_order!==index)statements.push(env.DB.prepare(`UPDATE pages SET sort_order=? WHERE id=? AND site_id=? AND archived_at IS NULL AND EXISTS (SELECT 1 FROM ${contentChanged?'editor_revisions':'audit_log'} WHERE id=?)`).bind(index,page.id,siteId,contentChanged?revisionId:auditId))})}
   if(contentChanged){
    statements.push(env.DB.prepare(`UPDATE pages SET title=?,slug=?,description=?,content_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND site_id=? AND archived_at IS NULL AND EXISTS (SELECT 1 FROM editor_revisions WHERE id=?)`).bind(nextTitle,nextSlug,nextDescription,contentJson,id,siteId,revisionId));
    // Metadata edits update draft only; publish remains explicit. Audit is
    // gated by the same committed revision rather than a mutable changes().
    statements.push(env.DB.prepare('INSERT INTO audit_log (id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM editor_revisions WHERE id=?)').bind(auditId,user.id,'page.update','page',id,auditMeta,revisionId));
   }
   const results=await env.DB.batch(statements);
   if(Number(results[0]?.meta?.changes??0)!==1){const denied=await membershipDeniedAfterRace();if(denied)return denied;return error('REVISION_CONFLICT',409,'Az oldal vagy az oldalsorrend időközben módosult. Töltsd újra az oldallistát.');}
  }catch(e){if(String(e).toLowerCase().includes('unique')){if(String(e).includes('editor_revisions'))return error('REVISION_CONFLICT',409,'Az oldal időközben módosult. Töltsd újra az oldalt a legfrissebb verzióval.');return error('SLUG_EXISTS',409,'Slug already exists')}throw e}
  return ok(serialize({...existing,title:nextTitle,slug:nextSlug,description:nextDescription,sort_order:nextOrder,revision:nextVersion,content_json:contentJson,published_content_json:existing.published_content_json, published_revision_id:existing.published_revision_id},true))
 }
 if(request.method!=='POST')return error('METHOD_NOT_ALLOWED',405);
 const sourcePageId=typeof body.sourcePageId==='string'?body.sourcePageId.trim():'';
 if(sourcePageId){
  const title=typeof body.title==='string'?body.title.trim():'';
  const slug=typeof body.slug==='string'?body.slug.trim().toLowerCase():'';
  if(!title||title.length>160||!validSlug(slug)||slug.length>80)return error('INVALID_PAGE',400);
  const source=await env.DB.prepare('SELECT id,slug,title,description,content_json,published_content_json,parent_page_id,published_parent_page_id,published_slug,is_published,published_revision_id,sort_order,created_at,updated_at FROM pages WHERE id=? AND site_id=? AND archived_at IS NULL LIMIT 1').bind(sourcePageId,siteId).first<PageRow>();
  if(!source)return error('PAGE_NOT_FOUND',404);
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
    env.DB.prepare(`INSERT INTO pages (id,site_id,slug,title,description,content_json,published_content_json,published_revision_id,is_published,sort_order,published_slug,published_title,published_description,published_at,updated_at) SELECT ?,?,?,?,?,?,NULL,NULL,0,?,NULL,NULL,NULL,NULL,CURRENT_TIMESTAMP WHERE ${writeFence.sql} AND EXISTS (SELECT 1 FROM pages source WHERE source.id=? AND source.site_id=? AND source.archived_at IS NULL AND source.slug=? AND source.title=? AND source.description=? AND source.content_json=?)`).bind(id,siteId,slug,title,description,contentJson,sortOrder,...writeFence.args,source.id,siteId,source.slug,source.title,source.description,source.content_json),
    env.DB.prepare('INSERT INTO editor_revisions (id,page_id,version,document_json,created_by,note) SELECT ?,?,?,?,?,? WHERE changes()=1').bind(revisionId,id,1,contentJson,user.id,`Oldal másolata: ${source.id}`),
    env.DB.prepare('INSERT INTO audit_log(id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes()=1').bind(crypto.randomUUID(),user.id,'page.duplicate','page',id,JSON.stringify({sourcePageId:source.id,slug,title,revisionId}))
   ]);
   if(Number(result[0]?.meta?.changes??0)!==1){const denied=await membershipDeniedAfterRace();if(denied)return denied;return error('REVISION_CONFLICT',409,'A másolt oldal vagy webhely időközben módosult. Töltsd újra az oldallistát.');}
  }catch(e){if(String(e).toLowerCase().includes('unique'))return error('SLUG_EXISTS',409,'Slug already exists');throw e}
  return ok({id,slug,title,description,content:document,isPublished:false,version:1,revisionId,sourcePageId:source.id,sortOrder});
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
 const structureError=validateDraftStructure(rawDocument,id);if(structureError)return error(structureError,isPublished?409:400,structureError==='INVALID_RICH_TEXT_TABLE'?'A Rich Text táblázat cellaelrendezése hibás.':structureError==='INVALID_MOTION_KEYFRAMES'?'A kulcskockás animáció beállítása érvénytelen.':structureError==='INVALID_EDITOR_CONTENT'?'Az interaktív állapot beállítása érvénytelen.':'A dokumentum oldalhierarchiája hibás.');
 const initialDocument={...rawDocument,siteId,revision:1,pages:{[id]:{...rawDocument.pages[id],revision:1}}};
 const initialJson=JSON.stringify(initialDocument);
 if(new TextEncoder().encode(initialJson).length>180000)return error('PAGE_TOO_LARGE',400);
 let publishedInitialJson=initialJson;
 if(isPublished){const validationError=validatePublishDocument(initialDocument,id);if(validationError)return error(validationError,409,'Az új oldal dokumentuma publikálás előtt nem felel meg az Editor v2 Page Model ellenőrzésnek.');const formError=await validatePublicationForms(env.DB,siteId,initialDocument,id);if(formError)return error(formError,409,'A publikált oldal minden látható űrlapjához válassz publikált, ezen webhelyhez tartozó űrlapot.');const allowedMediaOrigins=hasAbsoluteMediaLibraryUrl(initialDocument)?await mediaUrlOrigins(env,siteId,new URL(request.url).origin):new Set<string>();if(!allowedMediaOrigins)return error('MEDIA_NOT_FOUND',409,'A webhely média-domainjei nem ellenőrizhetők.');if(await validatePublicationAssets(env.DB,siteId,initialDocument,allowedMediaOrigins))return error('MEDIA_NOT_FOUND',409,'A publikált oldal valamelyik kiválasztott médiafájlja nem érhető el ehhez a webhelyhez.');publishedInitialJson=JSON.stringify(canonicalizePublicationMediaReferences(initialDocument,allowedMediaOrigins))}
 const revisionId=crypto.randomUUID();
 const nextOrderRow=await env.DB.prepare('SELECT COALESCE(MAX(sort_order),-1)+1 AS next FROM pages WHERE site_id=? AND archived_at IS NULL').bind(siteId).first<{next:number}>();
 const nextOrder=Number(nextOrderRow?.next??0);
 try{
  const publicationGuard=isPublished?publicationFormCommitGuard(initialDocument,id,siteId):{sql:'',params:[]};
  const guard={sql:` AND ${writeFence.sql}${publicationGuard.sql}`,params:[...writeFence.args,...publicationGuard.params]};
  const pageValues='?,?,?,?,?,?,?,?,?,?,?,?,?,CASE WHEN ?=1 THEN CURRENT_TIMESTAMP ELSE NULL END,CURRENT_TIMESTAMP';
  const pageInsert=env.DB.prepare(`INSERT INTO pages (id,site_id,slug,title,description,content_json,published_content_json,published_revision_id,is_published,sort_order,published_slug,published_title,published_description,published_at,updated_at) SELECT ${pageValues} WHERE 1=1${guard.sql}`).bind(id,siteId,slug,title,description,initialJson,isPublished?publishedInitialJson:null,isPublished?revisionId:null,isPublished?1:0,nextOrder,isPublished?slug:null,isPublished?title:null,isPublished?description:null,isPublished?1:0,...guard.params);
  const revisionInsert=env.DB.prepare('INSERT INTO editor_revisions (id,page_id,version,document_json,created_by,note) SELECT ?,?,?,?,?,? WHERE changes()=1').bind(revisionId,id,1,initialJson,user.id,'Oldal létrehozva az Editor v2-ben');
  const audit=env.DB.prepare('INSERT INTO audit_log (id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes()=1').bind(crypto.randomUUID(),user.id,'page.create','page',id,JSON.stringify({slug,title,revisionId}));
  const result=await env.DB.batch([pageInsert,revisionInsert,audit]);
  if(Number(result[0]?.meta?.changes||0)!==1){const denied=await membershipDeniedAfterRace();if(denied)return denied;if(publicationGuard.sql)return error('FORM_NOT_PUBLISHED',409,'A kiválasztott űrlap időközben már nem publikált vagy nem érhető el ezen a webhelyen.');return error('PAGE_CREATE_CONFLICT',409,'A webhely jogosultsága vagy állapota időközben megváltozott.');}
 }catch(e){
  if(String(e).toLowerCase().includes('unique'))return error('SLUG_EXISTS',409,'Slug already exists');
  throw e;
 }
 return ok({id,slug,title,description,content:initialDocument,isPublished,version:1,revisionId});
}

export async function adminPagesRoute(request:Request,env:Env,siteId:string=DEFAULT_SITE_ID):Promise<Response>{
 try{return await adminPagesRouteImpl(request,env,siteId)}catch(e){
  if(String(e).includes('ARCHIVED_MEDIA_REFERENCE'))return error('MEDIA_NOT_FOUND',409,'A kiválasztott médiafájl időközben archiválva lett.');
  if(String(e).includes('PAGE_SLUG_RESERVED'))return error('SLUG_RESERVED',409,'A slug egy másik oldal élő vagy korábbi URL-je. Válassz másikat.');
  if(String(e).includes('PAGE_HIERARCHY_CYCLE'))return error('PAGE_HIERARCHY_CYCLE',409,'Az oldal nem lehet saját maga vagy leszármazottja alá rendezve.');
  if(String(e).includes('INVALID_PAGE_PARENT'))return error('INVALID_PAGE_PARENT',409,'A szülőoldal nem található ezen a webhelyen, vagy archivált.');
  if(String(e).includes('PAGE_ARCHIVED'))return error('PAGE_ARCHIVED',409,'Az oldal archiválva van. Először állítsd vissza piszkozatként.');
  throw e;
 }
}
