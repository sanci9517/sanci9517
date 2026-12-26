import {firstServiceFormWithChildren,introducesServiceFormChildren,SERVICE_FORM_CHILD_MESSAGE} from '../../../public/editor-v2/core/service-form-hierarchy.js';
import { error, ok } from "../../core/response";
import {pageEpochKey,pageEpochSelect,parsePageEpoch,observeEpoch,newPageEpoch,epochFence,rotateEpoch,epochUnavailable,epochConflict} from "../../core/page-lifecycle-epoch";
import { pageLifecycleAccess, type PageLifecycleAccess } from "../../core/auth/page-lifecycle-access";
import { normalizeEditorDocument } from "../../core/page-model";
import { validateDraftStructure, validatePublishDocument } from "../../core/editor-validation";
import { canonicalizePublicationMediaReferences, hasAbsoluteMediaLibraryUrl, validatePublicationAssets, validatePublicationForms, publicationFormCommitGuard, validatePublicationMediaRights, hasAbsoluteCreatorPublicationMediaUrl, publicationMediaRightsCommitGuard, publicationMediaRightsMessage } from "../../core/editor-publication";
import { mediaUrlOrigins } from "./media";
import type { Env } from "../../types/env";
import { DEFAULT_SITE_ID } from "../../core/site-context";
import { hasExcessPageNodes, MAX_PAGE_NODE_COUNT, hasExcessPageChildReferences, MAX_PAGE_CHILD_REFERENCE_COUNT } from "../../../public/editor-v2/core/hierarchy-limits.js";

type EpochRow={lifecycleRaw:string|null};
type PageRow=EpochRow&{id:string;slug:string;title:string;description:string;content_json:string;is_published:number;published_revision_id:string|null;parent_page_id:string|null;published_parent_page_id:string|null;updated_at:string;version:number};
function parse(value:string):any{try{return JSON.parse(value)}catch{return {}}}
function isVersion(value:unknown,minimum=0):value is number{return typeof value==='number'&&Number.isSafeInteger(value)&&value>=minimum}
function canonical(document:any,pageId:string){const page=document?.pages?.[pageId];return Boolean(document&&document.type==='sanci-page-document'&&document.schemaVersion===1&&document.activePageId===pageId&&page?.id===pageId&&page.rootId&&page.nodes&&typeof page.nodes==='object'&&!Array.isArray(page.nodes))}
async function rejectedRevisionWrite(env:Env,siteId:string,pageId:string):Promise<Response>{
 const row=await env.DB.prepare('SELECT archived_at FROM pages WHERE id=? AND site_id=? LIMIT 1').bind(pageId,siteId).first<{archived_at:string|null}>();
 if(row?.archived_at)return error('PAGE_ARCHIVED',409,'Az oldal archiválva van. Először állítsd vissza piszkozatként.');
 return error('REVISION_CONFLICT',409,'Az oldal időközben módosult. Töltsd újra az oldalt.');
}

async function adminEditorRouteImpl(request:Request,env:Env,siteId:string):Promise<Response>{
 const access=await pageLifecycleAccess(request,env,siteId);if(access instanceof Response)return access;
 return executeEditorAction(request,env,siteId,access);
}

// Only called after route-specific authentication. The same SQL authorization
// fence is applied to reads, revisions, publication and withdrawal.
export async function executeEditorAction(request:Request,env:Env,siteId:string,access:Pick<PageLifecycleAccess,'denial'|'fence'>&{user:{id:string}}):Promise<Response>{
 const {user,denial:currentActorDenial}=access,writeFence={sql:` AND (${access.fence.sql})`,args:access.fence.args};
 const key=(id:string)=>pageEpochKey(siteId,id),epochColumn=pageEpochSelect('pages');
 const url=new URL(request.url),pageId=url.searchParams.get('pageId')||'';
 if(request.method==='GET'&&!pageId)return error('INVALID_PAGE_ID',400);
 if(request.method==='GET'){
  const row=await env.DB.prepare(`SELECT id,slug,title,description,content_json,is_published,published_revision_id,updated_at,parent_page_id,published_parent_page_id,${epochColumn} AS lifecycleRaw,COALESCE((SELECT MAX(version) FROM editor_revisions WHERE page_id=pages.id),0) AS version FROM pages WHERE id=? AND site_id=? AND archived_at IS NULL LIMIT 1`).bind(pageId,siteId).first<PageRow>();if(!row)return error('PAGE_NOT_FOUND',404);
  const savedNodes=parse(row.content_json)?.pages?.[row.id]?.nodes;
  if(hasExcessPageNodes(savedNodes))return error('EDITOR_NODE_LIMIT_EXCEEDED',413,`Egy oldalon legfeljebb ${MAX_PAGE_NODE_COUNT} szerkeszthető elem lehet.`);
  if(hasExcessPageChildReferences(savedNodes))return error('EDITOR_CHILD_REFERENCE_LIMIT_EXCEEDED',413,`Egy oldalon legfeljebb ${MAX_PAGE_CHILD_REFERENCE_COUNT} gyermekhivatkozás lehet.`);
  const document=normalizeEditorDocument(parse(row.content_json),row.id,row.title,row.slug,row.description);if(!document)return error('PAGE_NOT_MIGRATED',409,'Az oldal dokumentuma nem alakítható Editor v2 Page Modelre.');
  // The route's site context is authoritative; persisted legacy/client values
  // must never choose the clipboard's cross-page authorization scope.
  const lifecycleToken=parsePageEpoch(row.lifecycleRaw);if(lifecycleToken===null)return epochUnavailable();
  const version=Number(row.version);
  const requestedRevision=url.searchParams.get('revision');
  if(requestedRevision!==null){
   const revisionVersion=Number(requestedRevision);if(!/^[1-9]\d*$/.test(requestedRevision)||!isVersion(revisionVersion,1)||revisionVersion>version)return error('REVISION_NOT_FOUND',404);
   const historical=await env.DB.prepare('SELECT er.document_json FROM editor_revisions er INNER JOIN pages p ON p.id=er.page_id WHERE er.page_id=? AND p.site_id=? AND p.archived_at IS NULL AND er.version=? AND er.version<=? LIMIT 1').bind(pageId,siteId,revisionVersion,version).first<{document_json:string}>();
   if(!historical)return error('REVISION_NOT_FOUND',404);
   const rawHistorical=parse(historical.document_json),historicalNodes=rawHistorical?.pages?.[row.id]?.nodes;if(hasExcessPageNodes(historicalNodes))return error('EDITOR_NODE_LIMIT_EXCEEDED',413,`Egy oldalon legfeljebb ${MAX_PAGE_NODE_COUNT} szerkeszthető elem lehet.`);if(hasExcessPageChildReferences(historicalNodes))return error('EDITOR_CHILD_REFERENCE_LIMIT_EXCEEDED',413,`Egy oldalon legfeljebb ${MAX_PAGE_CHILD_REFERENCE_COUNT} gyermekhivatkozás lehet.`);
   const historicalDocument=normalizeEditorDocument(rawHistorical,row.id,row.title,row.slug,row.description);if(!historicalDocument)return error('INVALID_REVISION',400,'A kiválasztott verzió nem érvényes Editor v2 dokumentum.');
   const activeEpoch=epochFence(key(pageId),lifecycleToken);const active=await env.DB.prepare(`SELECT 1 AS authorized FROM pages WHERE id=? AND site_id=? AND archived_at IS NULL AND ${activeEpoch.sql}${writeFence.sql} LIMIT 1`).bind(pageId,siteId,...activeEpoch.args,...writeFence.args).first<{authorized:number}>();if(active?.authorized!==1){const denied=await currentActorDenial();if(denied)return denied;const existing=await env.DB.prepare('SELECT id FROM pages WHERE id=? AND site_id=? AND archived_at IS NULL LIMIT 1').bind(pageId,siteId).first<{id:string}>();return existing?epochConflict():error('PAGE_NOT_FOUND',404);}
   const scopedHistorical={...historicalDocument,siteId,activePageId:row.id,revision:revisionVersion,pages:{[row.id]:{...historicalDocument.pages[row.id],revision:revisionVersion}}};return ok({ownerUserId:user.id,pageId:row.id,version:revisionVersion,document:scopedHistorical});
  }
  // The head token is read in the very same SQL snapshot as content_json.
  // A concurrent save after this SELECT must not attach its newer revision
  // token to the older document or allow a stale client to overwrite it.
  const scopedDocument={...document,siteId,activePageId:row.id,revision:version,pages:{[row.id]:{...document.pages[row.id],revision:version}}};
  const revisions=await env.DB.prepare(`SELECT er.id,er.version,er.note,COALESCE(NULLIF(TRIM(u.display_name),''),'Szerző nélkül') AS author,er.created_at FROM editor_revisions er INNER JOIN pages p ON p.id=er.page_id LEFT JOIN users u ON u.id=er.created_by WHERE er.page_id=? AND p.site_id=? AND er.version<=? ORDER BY er.version DESC LIMIT 30`).bind(pageId,siteId,version).all();const epoch=epochFence(key(pageId),lifecycleToken);const active=await env.DB.prepare(`SELECT 1 AS authorized FROM pages WHERE id=? AND site_id=? AND archived_at IS NULL AND ${epoch.sql}${writeFence.sql} LIMIT 1`).bind(pageId,siteId,...epoch.args,...writeFence.args).first<{authorized:number}>();if(active?.authorized!==1){const denied=await currentActorDenial();if(denied)return denied;const existing=await env.DB.prepare('SELECT id FROM pages WHERE id=? AND site_id=? AND archived_at IS NULL LIMIT 1').bind(pageId,siteId).first<{id:string}>();return existing?epochConflict():error('PAGE_NOT_FOUND',404);}return ok({ownerUserId:user.id,page:{id:row.id,slug:row.slug,title:row.title,description:row.description,isPublished:Boolean(row.is_published),updatedAt:row.updated_at,publishedRevisionId:row.published_revision_id,parentPageId:row.parent_page_id??null,publishedParentPageId:row.published_parent_page_id??null,version,lifecycleToken,document:scopedDocument},revisions:revisions.results});
 }
 if(request.method==='POST'){
  let body:any;try{body=await request.json()}catch{return error('INVALID_JSON',400)}if(!body||typeof body!=='object'||Array.isArray(body))return error('INVALID_JSON',400);if(Object.hasOwn(body,'expectedOwnerUserId')&&body.expectedOwnerUserId!==user.id)return error('EDITOR_ACCOUNT_CHANGED',409,'A szerkesztés óta másik fiók jelentkezett be. A helyi piszkozatot nem írtuk felül.');const id=typeof body.pageId==='string'?body.pageId:pageId;if(!id|| (pageId&&pageId!==id))return error('INVALID_PAGE_ID',400);
  const action=typeof body.action==='string'?body.action:'';
  if(body.action!==undefined&&action!=='unpublish')return error('INVALID_EDITOR_ACTION',400);
  if(action==='unpublish'){
   const current=await env.DB.prepare(`SELECT is_published,published_revision_id,${epochColumn} AS lifecycleRaw,COALESCE((SELECT MAX(version) FROM editor_revisions WHERE page_id=pages.id),0) AS version FROM pages WHERE id=? AND site_id=? AND archived_at IS NULL LIMIT 1`).bind(id,siteId).first<EpochRow&{is_published:number;published_revision_id:string|null;version:number}>();
   if(!current)return error('PAGE_NOT_FOUND',404);
   if(body.expectedVersion===undefined)return error('EXPECTED_VERSION_REQUIRED',428,'A visszavonáshoz szükséges a betöltött oldal verziója.');
   if(!isVersion(body.expectedVersion))return error('INVALID_EXPECTED_VERSION',400);
   if(current.version!==body.expectedVersion)return error('REVISION_CONFLICT',409,'Az oldal időközben módosult. Töltsd újra az oldalt.');
   const epochError=observeEpoch(current.lifecycleRaw,body.expectedLifecycleToken);if(epochError)return epochError;const oldEpoch=parsePageEpoch(current.lifecycleRaw)!,epoch=epochFence(key(id),oldEpoch),lifecycleToken=newPageEpoch();
   if(!current.is_published){const unchanged=await env.DB.prepare(`SELECT 1 AS current FROM pages WHERE id=? AND site_id=? AND archived_at IS NULL AND is_published=0 AND (SELECT COALESCE(MAX(version),0) FROM editor_revisions WHERE page_id=pages.id)=? AND ${epoch.sql}${writeFence.sql} LIMIT 1`).bind(id,siteId,current.version,...epoch.args,...writeFence.args).first<{current:number}>();if(unchanged?.current!==1){const denied=await currentActorDenial();return denied??epochConflict();}return ok({ownerUserId:user.id,pageId:id,published:false,changed:false,version:current.version,lifecycleToken:oldEpoch});}
   const results=await env.DB.batch([
    env.DB.prepare(`UPDATE pages SET is_published=0,updated_at=CURRENT_TIMESTAMP WHERE id=? AND site_id=? AND archived_at IS NULL AND is_published=1 AND published_revision_id IS ? AND (SELECT COALESCE(MAX(version),0) FROM editor_revisions WHERE page_id=? )=? AND ${epoch.sql}${writeFence.sql}`).bind(id,siteId,current.published_revision_id,id,body.expectedVersion,...epoch.args,...writeFence.args),
    env.DB.prepare('INSERT INTO audit_log (id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE changes()=1').bind(crypto.randomUUID(),user.id,'page.unpublish','page',id,'{}'),rotateEpoch(env,key(id),lifecycleToken)
   ]);
   if(Number(results[0]?.meta?.changes||0)!==1){const denied=await currentActorDenial();if(denied)return denied;return error('REVISION_CONFLICT',409,'Az oldal publikált állapota időközben módosult. Töltsd újra az oldalt.');}
   return ok({ownerUserId:user.id,pageId:id,published:false,changed:true,version:current.version,lifecycleToken,savedAt:new Date().toISOString()});
  }
  if(body.publish!==undefined&&typeof body.publish!=='boolean')return error('INVALID_PUBLISH_MODE',400);
  const document=body.document;if(!document||!canonical(document,id))return error('INVALID_EDITOR_DOCUMENT',400,'A mentett dokumentumnak az Editor v2 Page Modelt kell követnie.');if(document.siteId!==undefined&&document.siteId!==null&&document.siteId!==siteId)return error('SITE_SCOPE_MISMATCH',403,'A szerkesztési dokumentum másik webhelyhez tartozik.');document.siteId=siteId;if(hasExcessPageNodes(document.pages[id].nodes))return error('EDITOR_NODE_LIMIT_EXCEEDED',413,`Egy oldalon legfeljebb ${MAX_PAGE_NODE_COUNT} szerkeszthető elem lehet.`);if(hasExcessPageChildReferences(document.pages[id].nodes))return error('EDITOR_CHILD_REFERENCE_LIMIT_EXCEEDED',413,`Egy oldalon legfeljebb ${MAX_PAGE_CHILD_REFERENCE_COUNT} gyermekhivatkozás lehet.`);
  const row=await env.DB.prepare(`SELECT id,${epochColumn} AS lifecycleRaw FROM pages WHERE id=? AND site_id=? AND archived_at IS NULL LIMIT 1`).bind(id,siteId).first<EpochRow&{id:string}>();if(!row)return error('PAGE_NOT_FOUND',404);
  const latest=await env.DB.prepare('SELECT COALESCE(MAX(version),0) AS version FROM editor_revisions WHERE page_id=?').bind(id).first<{version:number}>();const currentVersion=Number(latest?.version||0);const expectedVersion=body.expectedVersion;if(expectedVersion===undefined)return error('EXPECTED_VERSION_REQUIRED',428,'A mentéshez szükséges a betöltött oldal verziója. Töltsd újra az oldalt.');if(!isVersion(expectedVersion))return error('INVALID_EXPECTED_VERSION',400);if(expectedVersion!==currentVersion)return error('REVISION_CONFLICT',409,'Az oldal időközben módosult. Töltsd újra az oldalt a legfrissebb verzióval.');const epochError=observeEpoch(row.lifecycleRaw,body.expectedLifecycleToken);if(epochError)return epochError;const lifecycleToken=parsePageEpoch(row.lifecycleRaw)!,epoch=epochFence(key(id),lifecycleToken);const version=currentVersion+1;const revId=crypto.randomUUID();const publish=body.publish===true;const structureError=validateDraftStructure(document,id);if(structureError)return error(structureError,publish?409:400,structureError==='UNSUPPORTED_RICH_TEXT_SCHEMA'?'A Rich Text verziója nem támogatott. Nyisd meg az oldalt a friss Editorral, majd próbáld újra.':structureError==='INVALID_RICH_TEXT_TABLE'?'A Rich Text táblázat cellaelrendezése hibás. Javítsd vagy távolítsd el a sérült táblázatot.':structureError==='INVALID_MOTION_KEYFRAMES'?'A kulcskockás animáció beállítása érvénytelen.':structureError==='INVALID_EDITOR_CONTENT'?'Az interaktív állapot beállítása érvénytelen.':'A dokumentum oldalhierarchiája hibás.');const unresolved=firstServiceFormWithChildren(document.pages[id]);let recoveryContent:string|null=null;
  if(unresolved){
   if(publish)return error('FORM_CHILDREN_REQUIRE_REPARENT',409,SERVICE_FORM_CHILD_MESSAGE);
   // A historical draft remains readable and may be saved or repaired; a
   // novel hidden link cannot be introduced through a direct API write.
   // Observe content and version in one SELECT, and retain exact CAS at write.
   const prior=await env.DB.prepare('SELECT content_json,COALESCE((SELECT MAX(version) FROM editor_revisions WHERE page_id=pages.id),0) AS version FROM pages WHERE id=? AND site_id=? AND archived_at IS NULL LIMIT 1').bind(id,siteId).first<{content_json:string;version:number}>();
   if(!prior||Number(prior.version)!==expectedVersion)return error('REVISION_CONFLICT',409,'Az oldal időközben változott. Töltsd újra.');
   if(typeof prior.content_json!=='string'||introducesServiceFormChildren(parse(prior.content_json),document))return error('FORM_CHILDREN_REQUIRE_REPARENT',409,SERVICE_FORM_CHILD_MESSAGE);
   recoveryContent=prior.content_json;
  }
  const note=typeof body.note==='string'?body.note.slice(0,200):publish?'Publikálás':'Editor mentés';const persistedDocument={...document,revision:version,pages:{...document.pages,[id]:{...document.pages[id],revision:version}}};const json=JSON.stringify(persistedDocument);if(new TextEncoder().encode(json).length>180000)return error('DOCUMENT_TOO_LARGE',400);let publishedJson=json;let rightsOrigins:ReadonlySet<string>=new Set();if(publish){const validationError=validatePublishDocument(document,id);if(validationError)return error(validationError,409,validationError==='INVALID_RICH_TEXT_CONTENT'?'A Rich Text blokkja, formázása vagy hivatkozása nem támogatott. Javítsd a piszkozatban, majd próbáld újra.':'A dokumentum publikálás előtt nem felel meg az Editor v2 Page Model ellenőrzésnek.');const formError=await validatePublicationForms(env.DB,siteId,document,id);if(formError)return error(formError,409,'A publikált oldal minden látható űrlapjához válassz publikált, ezen webhelyhez tartozó űrlapot.');const allowedMediaOrigins=(hasAbsoluteMediaLibraryUrl(document)||hasAbsoluteCreatorPublicationMediaUrl(document))?await mediaUrlOrigins(env,siteId,url.origin):new Set<string>();if(!allowedMediaOrigins)return error('MEDIA_NOT_FOUND',409,'A webhely média-domainjei nem ellenőrizhetők.');if(await validatePublicationAssets(env.DB,siteId,document,allowedMediaOrigins))return error('MEDIA_NOT_FOUND',409,'A közzétett oldal valamelyik kiválasztott médiafájlja nem érhető el ehhez a webhelyhez.');rightsOrigins=allowedMediaOrigins;const rightsError=await validatePublicationMediaRights(env.DB,siteId,document,rightsOrigins);if(rightsError)return error(rightsError,409,publicationMediaRightsMessage);publishedJson=JSON.stringify(canonicalizePublicationMediaReferences(persistedDocument,allowedMediaOrigins))}
  const expectedParentPageId=body.expectedParentPageId===undefined?null:body.expectedParentPageId;
  if(publish&&!(expectedParentPageId===null||typeof expectedParentPageId==='string'))return error('INVALID_PAGE_PARENT',400);
  const formCommitGuard=publish?publicationFormCommitGuard(document,id,siteId):{sql:'',params:[]};const rightsCommitGuard=publish?publicationMediaRightsCommitGuard(document,siteId,rightsOrigins):{sql:'',params:[]};
  const statements=[
   env.DB.prepare(`INSERT INTO editor_revisions (id,page_id,version,document_json,created_by,note) SELECT ?,?,?,?,?,? WHERE (SELECT COALESCE(MAX(version),0) FROM editor_revisions WHERE page_id=?)=? AND EXISTS (SELECT 1 FROM pages WHERE id=? AND site_id=? AND archived_at IS NULL${publish?' AND parent_page_id IS ?':''}${recoveryContent===null?'':' AND content_json IS ?'}) AND ${epoch.sql}${formCommitGuard.sql}${rightsCommitGuard.sql}${writeFence.sql}`).bind(revId,id,version,json,user.id,note,id,expectedVersion,id,siteId,...(publish?[expectedParentPageId]:[]),...(recoveryContent===null?[]:[recoveryContent]),...epoch.args,...formCommitGuard.params,...rightsCommitGuard.params,...writeFence.args),
   env.DB.prepare(`UPDATE pages SET content_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND site_id=? AND EXISTS (SELECT 1 FROM editor_revisions WHERE id=?)`).bind(json,id,siteId,revId)
  ];
  if(publish){
   // The entire D1 batch commits together. Reclaiming an alias owned by this
   // page, recording its old live slug, and switching the snapshot are atomic.
   statements.push(
    env.DB.prepare(`DELETE FROM page_slug_redirects WHERE site_id=? AND page_id=? AND from_slug=(SELECT slug FROM pages WHERE id=? AND site_id=?) AND EXISTS (SELECT 1 FROM editor_revisions WHERE id=?)`).bind(siteId,id,id,siteId,revId),
    env.DB.prepare(`INSERT INTO page_slug_redirects (site_id,from_slug,page_id) SELECT site_id,published_slug,id FROM pages WHERE id=? AND site_id=? AND published_slug IS NOT NULL AND published_slug<>slug AND EXISTS (SELECT 1 FROM editor_revisions WHERE id=?)`).bind(id,siteId,revId),
    env.DB.prepare(`UPDATE pages SET published_content_json=?,published_revision_id=?,published_parent_page_id=parent_page_id,published_slug=slug,published_title=title,published_description=description,published_at=CURRENT_TIMESTAMP,is_published=1,updated_at=CURRENT_TIMESTAMP WHERE id=? AND site_id=? AND EXISTS (SELECT 1 FROM editor_revisions WHERE id=?)`).bind(publishedJson,revId,id,siteId,revId),
    env.DB.prepare('INSERT INTO audit_log (id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM editor_revisions WHERE id=?)').bind(crypto.randomUUID(),user.id,'page.publish','page',id,JSON.stringify({version,revisionId:revId}),revId)
   );
  }
  const results=await env.DB.batch(statements);
  if(Number(results[0]?.meta?.changes||0)!==1){
   const denied=await currentActorDenial();if(denied)return denied;
   if(formCommitGuard.sql&&await validatePublicationForms(env.DB,siteId,document,id))return error('FORM_NOT_PUBLISHED',409,'A kiválasztott űrlap időközben már nem publikált vagy nem érhető el ezen a webhelyen.');
   if(rightsCommitGuard.sql&&await validatePublicationMediaRights(env.DB,siteId,document,rightsOrigins))return error('MEDIA_RIGHTS_RESTRICTED',409,publicationMediaRightsMessage);
   return rejectedRevisionWrite(env,siteId,id);
  }
  return ok({ownerUserId:user.id,pageId:id,version,revisionId:revId,lifecycleToken,published:publish,savedAt:new Date().toISOString()});
 }
 if(request.method==='PUT'){
  let body:any;try{body=await request.json()}catch{return error('INVALID_JSON',400)}if(!body||typeof body!=='object'||Array.isArray(body))return error('INVALID_JSON',400);if(Object.hasOwn(body,'expectedOwnerUserId')&&body.expectedOwnerUserId!==user.id)return error('EDITOR_ACCOUNT_CHANGED',409,'A szerkesztés óta másik fiók jelentkezett be. A helyi piszkozatot nem írtuk felül.');const id=typeof body.pageId==='string'?body.pageId:pageId;if(!id|| (pageId&&pageId!==id))return error('INVALID_PAGE_ID',400);const owner=await env.DB.prepare(`SELECT id,${epochColumn} AS lifecycleRaw FROM pages WHERE id=? AND site_id=? AND archived_at IS NULL LIMIT 1`).bind(id,siteId).first<EpochRow&{id:string}>();if(!owner)return error('PAGE_NOT_FOUND',404);const version=body.version;const expectedVersion=body.expectedVersion;if(expectedVersion===undefined)return error('EXPECTED_VERSION_REQUIRED',428,'A visszaállításhoz szükséges a betöltött oldal verziója. Töltsd újra az oldalt.');if(!isVersion(expectedVersion))return error('INVALID_EXPECTED_VERSION',400);if(!isVersion(version,1))return error('INVALID_REVISION',400);const epochError=observeEpoch(owner.lifecycleRaw,body.expectedLifecycleToken);if(epochError)return epochError;const lifecycleToken=parsePageEpoch(owner.lifecycleRaw)!,epoch=epochFence(key(id),lifecycleToken);const rev=await env.DB.prepare('SELECT document_json FROM editor_revisions WHERE page_id=? AND version=? LIMIT 1').bind(id,version).first<{document_json:string}>();if(!rev)return error('REVISION_NOT_FOUND',404);const rawDocument=parse(rev.document_json);const savedNodes=rawDocument?.pages?.[id]?.nodes;if(hasExcessPageNodes(savedNodes))return error('EDITOR_NODE_LIMIT_EXCEEDED',413,`Egy oldalon legfeljebb ${MAX_PAGE_NODE_COUNT} szerkeszthető elem lehet.`);if(hasExcessPageChildReferences(savedNodes))return error('EDITOR_CHILD_REFERENCE_LIMIT_EXCEEDED',413,`Egy oldalon legfeljebb ${MAX_PAGE_CHILD_REFERENCE_COUNT} gyermekhivatkozás lehet.`);const document=normalizeEditorDocument(rawDocument,id);if(!document)return error('INVALID_REVISION',400,'A kiválasztott verzió nem Editor v2 dokumentum.');if(hasExcessPageNodes(document.pages[id].nodes))return error('EDITOR_NODE_LIMIT_EXCEEDED',413,`Egy oldalon legfeljebb ${MAX_PAGE_NODE_COUNT} szerkeszthető elem lehet.`);if(hasExcessPageChildReferences(document.pages[id].nodes))return error('EDITOR_CHILD_REFERENCE_LIMIT_EXCEEDED',413,`Egy oldalon legfeljebb ${MAX_PAGE_CHILD_REFERENCE_COUNT} gyermekhivatkozás lehet.`);const latest=await env.DB.prepare('SELECT COALESCE(MAX(version),0) AS version FROM editor_revisions WHERE page_id=?').bind(id).first<{version:number}>();const currentVersion=Number(latest?.version||0);if(expectedVersion!==currentVersion)return error('REVISION_CONFLICT',409,'Az oldal időközben módosult. Töltsd újra az oldalt a legfrissebb verzióval.');const scopedDocument={...document,siteId,activePageId:id,pages:{[id]:document.pages[id]}};const structureError=validateDraftStructure(scopedDocument,id);if(structureError)return error('INVALID_REVISION',400,structureError==='INVALID_RICH_TEXT_TABLE'?'A kiválasztott verzió Rich Text táblázata sérült.':'A kiválasztott verzió oldalhierarchiája hibás.');const next=currentVersion+1;const persistedDocument={...scopedDocument,revision:next,pages:{[id]:{...scopedDocument.pages[id],revision:next}}};const json=JSON.stringify(persistedDocument);if(new TextEncoder().encode(json).length>180000)return error('DOCUMENT_TOO_LARGE',400);const rollbackId=crypto.randomUUID();const results=await env.DB.batch([env.DB.prepare(`INSERT INTO editor_revisions (id,page_id,version,document_json,created_by,note) SELECT ?,?,?,?,?,? WHERE (SELECT COALESCE(MAX(version),0) FROM editor_revisions WHERE page_id=?)=? AND EXISTS (SELECT 1 FROM pages WHERE id=? AND site_id=? AND archived_at IS NULL) AND ${epoch.sql}${writeFence.sql}`).bind(rollbackId,id,next,json,user.id,`Rollback from v${version}`,id,expectedVersion,id,siteId,...epoch.args,...writeFence.args),env.DB.prepare('UPDATE pages SET content_json=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND site_id=? AND EXISTS (SELECT 1 FROM editor_revisions WHERE id=?)').bind(json,id,siteId,rollbackId),env.DB.prepare('INSERT INTO audit_log (id,user_id,action,entity_type,entity_id,metadata_json) SELECT ?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM editor_revisions WHERE id=?)').bind(crypto.randomUUID(),user.id,'page.rollback','page',id,JSON.stringify({version:next,revisionId:rollbackId,restoredFrom:version}),rollbackId)]);if(Number(results[0]?.meta?.changes||0)!==1){const denied=await currentActorDenial();if(denied)return denied;return rejectedRevisionWrite(env,siteId,id);}return ok({ownerUserId:user.id,pageId:id,version:next,revisionId:rollbackId,restoredFrom:version,lifecycleToken});
 }
 return error('METHOD_NOT_ALLOWED',405);
}

export async function adminEditorRoute(request:Request,env:Env,siteId:string=DEFAULT_SITE_ID):Promise<Response>{
 try{return await adminEditorRouteImpl(request,env,siteId)}catch(e){
  if(String(e).includes('ARCHIVED_MEDIA_REFERENCE'))return error('MEDIA_NOT_FOUND',409,'A kiválasztott médiafájl időközben archiválva lett.');
  if(String(e).includes('INVALID_PUBLISHED_PAGE_PARENT'))return error('INVALID_PUBLISHED_PAGE_PARENT',409,'A szülőoldalt előbb publikálni kell.');
  if(String(e).includes('PAGE_HAS_PUBLISHED_CHILDREN'))return error('PAGE_HAS_PUBLISHED_CHILDREN',409,'Előbb a publikált gyermekoldalakat kell áthelyezni vagy visszavonni.');
  if(String(e).includes('PAGE_HIERARCHY_CYCLE'))return error('PAGE_HIERARCHY_CYCLE',409,'A publikált oldalhierarchiában ciklus keletkezne.');
  if(String(e).includes('PAGE_SLUG_RESERVED')||String(e).toLowerCase().includes('unique'))return error('SLUG_RESERVED',409,'A slug egy másik oldal élő vagy korábbi URL-je. Válassz másikat.');
  if(String(e).includes('PAGE_ARCHIVED'))return error('PAGE_ARCHIVED',409,'Az oldal archiválva van. Először állítsd vissza piszkozatként.');
  throw e;
 }
}
